// @ts-check

/**
 * The phone's motion sensor as leftRight and forwardBack, each in [-1, 1]: how far the
 * phone tilts from its calibrated centre, scaled by the sensitivity.
 *
 * Sign: +leftRight is right (after `direction`), and a forward lean is -forwardBack, like
 * Arrow Up and the Gamepad API. balance-board uses + for forward; see CLAUDE.md.
 *
 * Smoothing and the calibration window are measured in time, not in readings, because
 * phones report motion anywhere from about 50 to 200 times a second: counting readings
 * made the same settings feel different from one phone to the next.
 *
 * @typedef {{ x: number, y: number }} Vector
 * @typedef {"left-right" | "right-left"} HorizontalDirection
 */

// Acceleration in m/s² that gives a full deflection at sensitivity 1.
const MOTION_RANGE = 3.5;
// Each 1/60 s, move this share of the way towards the latest reading.
const SMOOTHING_PER_60TH = 0.18;
// Long enough to reject a brief wobble without making calibration feel slow.
const CALIBRATION_WINDOW_MS = 500;
// Differences this small are sensor noise or foam settling, not a new resting position.
const CALIBRATION_DEADBAND = 0.03;

export class MotionInput {
  leftRight = 0;
  forwardBack = 0;
  /** Raw acceleration of the resting position, in the device's own axes. @type {Vector} */
  calibration;
  /** @type {HorizontalDirection} */
  direction;
  #sensitivity = 1;
  /** Recent raw readings, for calibration. @type {(Vector & { time: number })[]} */
  #recent = [];
  /** @type {number | null} */
  #lastTime = null;
  #listening = false;

  /** @param {{ calibration?: Vector, sensitivity?: number, direction?: HorizontalDirection }} options */
  constructor({ calibration = { x: 0, y: 0 }, sensitivity = 1, direction = "right-left" } = {}) {
    this.calibration = {
      x: Number.isFinite(calibration.x) ? calibration.x : 0,
      y: Number.isFinite(calibration.y) ? calibration.y : 0,
    };
    this.sensitivity = sensitivity;
    this.direction = direction;
  }

  /** 1 (gentle) .. 30 (responsive). */
  get sensitivity() {
    return this.#sensitivity;
  }

  set sensitivity(value) {
    this.#sensitivity = clamp(Number(value) || 1, 1, 30);
  }

  get available() {
    return "DeviceMotionEvent" in globalThis;
  }

  /** iOS asks the user before a page may read the sensor, and only from a tap. */
  get permissionRequired() {
    return this.available && typeof (/** @type {any} */ (DeviceMotionEvent).requestPermission) === "function";
  }

  /** True once the sensor has reported anything. */
  get hasReading() {
    return this.#lastTime !== null;
  }

  /** Start listening to the sensor; resolves false if it's missing or not allowed. */
  async start() {
    if (!this.available) return false;
    if (this.permissionRequired) {
      const permission = await /** @type {any} */ (DeviceMotionEvent).requestPermission();
      if (permission !== "granted") return false;
    }
    if (!this.#listening) {
      addEventListener("devicemotion", this.#onMotion, { passive: true });
      this.#listening = true;
    }
    return true;
  }

  stop() {
    removeEventListener("devicemotion", this.#onMotion);
    this.#listening = false;
  }

  /**
   * One sensor reading.
   * @param {Vector} acceleration  including gravity, in the device's axes
   * @param {number} time          ms, as event.timeStamp
   * @param {number} angle         the screen's rotation: 0, 90, 180 or 270 (or -90)
   */
  reading(acceleration, time, angle = 0) {
    const elapsed = this.#lastTime === null ? 1 / 60 : clamp((time - this.#lastTime) / 1000, 0, 0.1);
    this.#lastTime = time;
    this.#recent.push({ ...acceleration, time });
    while (this.#recent[0].time < time - CALIBRATION_WINDOW_MS) this.#recent.shift();

    const tilt = rotate({ x: acceleration.x - this.calibration.x, y: acceleration.y - this.calibration.y }, angle);
    const sideways = this.direction === "right-left" ? -tilt.x : tilt.x;
    const scale = this.sensitivity / MOTION_RANGE;
    const follow = 1 - (1 - SMOOTHING_PER_60TH) ** (elapsed * 60);
    this.leftRight += (clamp(sideways * scale) - this.leftRight) * follow;
    this.forwardBack += (clamp(tilt.y * scale) - this.forwardBack) * follow;
  }

  /**
   * Take the recent resting position as the centre. Returns the new calibration, or null
   * if the sensor hasn't reported yet.
   */
  calibrate() {
    if (this.#recent.length === 0) return null;
    // Keep the old centre when the new one differs only by noise, so recalibrating in the
    // same position stores the same result.
    const settle = (/** @type {number} */ current, /** @type {number} */ measured) =>
      Math.abs(measured - current) <= CALIBRATION_DEADBAND ? current : measured;
    this.calibration = {
      x: settle(this.calibration.x, median(this.#recent.map((r) => r.x))),
      y: settle(this.calibration.y, median(this.#recent.map((r) => r.y))),
    };
    this.leftRight = 0;
    this.forwardBack = 0;
    return this.calibration;
  }

  #onMotion = (/** @type {DeviceMotionEvent} */ event) => {
    const a = event.accelerationIncludingGravity;
    if (!a) return;
    const angle = screen.orientation?.angle ?? Number(/** @type {any} */ (globalThis).orientation ?? 0);
    this.reading({ x: a.x ?? 0, y: a.y ?? 0 }, event.timeStamp, angle);
  };
}

/** The tilt in the screen's axes rather than the device's. @param {Vector} v @param {number} angle */
export function rotate({ x, y }, angle) {
  if (angle === 90) return { x: -y, y: x };
  if (angle === 270 || angle === -90) return { x: y, y: -x };
  if (angle === 180) return { x: -x, y: -y };
  return { x, y };
}

/** The median rather than the mean: one bump from touching the screen can't pull it. @param {number[]} values */
export function median(values) {
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
}

/** @param {number} value */
function clamp(value, min = -1, max = 1) {
  return Math.min(max, Math.max(min, value));
}
