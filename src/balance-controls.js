export const BALANCE_EVENTS = Object.freeze({
  LEFT_RIGHT: "left-right",
  FORWARD_BACK: "forward-back",
});

export class BalanceControls extends EventTarget {
  constructor({
    motionRange = 3.5,
    smoothing = 0.18,
    calibration = { x: 0, y: 0 },
    sensitivity = 1,
  } = {}) {
    super();

    this.motionRange = motionRange;
    this.smoothing = smoothing;
    this.calibration = {
      x: Number.isFinite(calibration.x) ? calibration.x : 0,
      y: Number.isFinite(calibration.y) ? calibration.y : 0,
    };
    this.sensitivity = sensitivity;
  }

  get sensitivity() {
    return this.#sensitivity;
  }

  set sensitivity(value) {
    this.#sensitivity = this.#clamp(Number(value) || 1, 0.5, 4);
  }

  calibrate() {
    if (!this.#latestAcceleration) {
      return null;
    }

    this.calibration = { ...this.#latestAcceleration };
    this.#leftRight = 0;
    this.#forwardBack = 0;
    this.#setLeftRight(0, "motion", true);
    this.#setForwardBack(0, "motion", true);

    return this.calibration;
  }

  get motionAvailable() {
    return "DeviceMotionEvent" in window;
  }

  get motionPermissionRequired() {
    return (
      this.motionAvailable &&
      typeof DeviceMotionEvent.requestPermission === "function"
    );
  }

  async startMotion() {
    if (!this.motionAvailable) {
      return false;
    }

    if (this.motionPermissionRequired) {
      const permission = await DeviceMotionEvent.requestPermission();

      if (permission !== "granted") {
        return false;
      }
    }

    if (!this.#motionStarted) {
      window.addEventListener(
        "devicemotion",
        this.#motionListener,
        { passive: true },
      );
      this.#motionStarted = true;
    }

    return true;
  }

  startKeyboardSimulation() {
    if (this.#keyboardStarted) {
      return;
    }

    window.addEventListener("keydown", this.#keyDownListener);
    window.addEventListener("keyup", this.#keyUpListener);
    this.#keyboardStarted = true;

    this.#animationFrame = requestAnimationFrame(this.#keyboardFrame);
  }

  stopMotion() {
    if (!this.#motionStarted) {
      return;
    }

    window.removeEventListener("devicemotion", this.#motionListener);
    this.#motionStarted = false;
  }

  stopKeyboardSimulation() {
    if (!this.#keyboardStarted) {
      return;
    }

    window.removeEventListener("keydown", this.#keyDownListener);
    window.removeEventListener("keyup", this.#keyUpListener);
    cancelAnimationFrame(this.#animationFrame);

    this.#pressedKeys.clear();
    this.#keyboardStarted = false;
    this.#animationFrame = null;
  }

  destroy() {
    this.stopMotion();
    this.stopKeyboardSimulation();
  }

  #leftRight = 0;
  #forwardBack = 0;
  #keyboardLeftRight = 0;
  #keyboardForwardBack = 0;
  #pressedKeys = new Set();
  #motionStarted = false;
  #keyboardStarted = false;
  #animationFrame = null;
  #latestAcceleration = null;
  #sensitivity = 1;
  #motionListener = (event) => {
    this.#handleMotion(event);
  };
  #keyDownListener = (event) => {
    this.#handleKeyDown(event);
  };
  #keyUpListener = (event) => {
    this.#handleKeyUp(event);
  };
  #keyboardFrame = () => {
    this.#updateKeyboard();
  };

  #handleMotion(event) {
    const acceleration = event.accelerationIncludingGravity;

    if (!acceleration) {
      return;
    }

    this.#latestAcceleration = {
      x: acceleration.x ?? 0,
      y: acceleration.y ?? 0,
    };

    const adjusted = this.#orientationAdjusted({
      x: this.#latestAcceleration.x - this.calibration.x,
      y: this.#latestAcceleration.y - this.calibration.y,
    });
    const leftRight =
      this.#leftRight +
      (this.#clamp(
        (adjusted.x * this.sensitivity) / this.motionRange,
      ) -
        this.#leftRight) *
        this.smoothing;
    const forwardBack =
      this.#forwardBack +
      (this.#clamp(
        (adjusted.y * this.sensitivity) / this.motionRange,
      ) -
        this.#forwardBack) *
        this.smoothing;

    this.#setLeftRight(leftRight, "motion");
    this.#setForwardBack(forwardBack, "motion");
  }

  #handleKeyDown(event) {
    if (!event.key.startsWith("Arrow")) {
      return;
    }

    event.preventDefault();
    this.#pressedKeys.add(event.key);
  }

  #handleKeyUp(event) {
    this.#pressedKeys.delete(event.key);
  }

  #updateKeyboard() {
    if (!this.#keyboardStarted) {
      return;
    }

    const horizontal =
      Number(this.#pressedKeys.has("ArrowRight")) -
      Number(this.#pressedKeys.has("ArrowLeft"));
    const vertical =
      Number(this.#pressedKeys.has("ArrowDown")) -
      Number(this.#pressedKeys.has("ArrowUp"));

    if (horizontal) {
      this.#keyboardLeftRight = this.#clamp(
        this.#keyboardLeftRight + horizontal * 0.075,
      );
    } else {
      this.#keyboardLeftRight = this.#returnToCentre(
        this.#keyboardLeftRight,
      );
    }

    if (vertical) {
      this.#keyboardForwardBack = this.#clamp(
        this.#keyboardForwardBack + vertical * 0.075,
      );
    } else {
      this.#keyboardForwardBack = this.#returnToCentre(
        this.#keyboardForwardBack,
      );
    }

    const keyboardIsActive =
      this.#pressedKeys.size > 0 ||
      this.#keyboardLeftRight !== 0 ||
      this.#keyboardForwardBack !== 0;

    if (keyboardIsActive) {
      this.#setLeftRight(this.#keyboardLeftRight, "keyboard");
      this.#setForwardBack(this.#keyboardForwardBack, "keyboard");
    }

    this.#animationFrame = requestAnimationFrame(this.#keyboardFrame);
  }

  #setLeftRight(value, source, force = false) {
    if (!force && value === this.#leftRight) {
      return;
    }

    this.#leftRight = value;
    this.dispatchEvent(
      new CustomEvent(BALANCE_EVENTS.LEFT_RIGHT, {
        detail: { value, source },
      }),
    );
  }

  #setForwardBack(value, source, force = false) {
    if (!force && value === this.#forwardBack) {
      return;
    }

    this.#forwardBack = value;
    this.dispatchEvent(
      new CustomEvent(BALANCE_EVENTS.FORWARD_BACK, {
        detail: { value, source },
      }),
    );
  }

  #orientationAdjusted(acceleration) {
    const angle = screen.orientation?.angle ?? window.orientation ?? 0;
    const x = acceleration.x ?? 0;
    const y = acceleration.y ?? 0;

    if (angle === 90) {
      return { x: -y, y: x };
    }

    if (angle === 270 || angle === -90) {
      return { x: y, y: -x };
    }

    if (angle === 180) {
      return { x: -x, y: -y };
    }

    return { x, y };
  }

  #returnToCentre(value) {
    const nextValue = value * 0.955;

    if (Math.abs(nextValue) < 0.001) {
      return 0;
    }

    return nextValue;
  }

  #clamp(value, min = -1, max = 1) {
    return Math.min(max, Math.max(min, value));
  }
}
