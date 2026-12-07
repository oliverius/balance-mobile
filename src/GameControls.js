// @ts-check

/**
 * What games read: the motion sensor plus the arrow keys, added together and clamped to
 * [-1, 1]. Adding rather than taking turns lets a helper nudge with the keys while the
 * child balances; taking turns made the value jump between the two.
 *
 * Read `leftRight` and `forwardBack` at any time; a "change" event fires at most once a
 * frame when either moves. See MotionInput for the signs.
 *
 * @typedef {import("./MotionInput.js").MotionInput} MotionInput
 * @typedef {import("./KeyboardInput.js").KeyboardInput} KeyboardInput
 */

export class GameControls extends EventTarget {
  leftRight = 0;
  forwardBack = 0;
  motion;
  keyboard;
  /** @type {number | null} */
  #lastFrame = null;

  /** @param {MotionInput} motion @param {KeyboardInput} keyboard */
  constructor(motion, keyboard) {
    super();
    this.motion = motion;
    this.keyboard = keyboard;
  }

  /** Listen to the keys and follow both inputs every frame. The sensor starts separately (it may need a tap). */
  start() {
    this.keyboard.start();
    const frame = (/** @type {number} */ time) => {
      this.tick(this.#lastFrame === null ? 0 : Math.min((time - this.#lastFrame) / 1000, 0.1));
      this.#lastFrame = time;
      requestAnimationFrame(frame);
    };
    requestAnimationFrame(frame);
  }

  /** @param {number} elapsed seconds since the last frame */
  tick(elapsed) {
    this.keyboard.tick(elapsed);
    const leftRight = clamp(this.motion.leftRight + this.keyboard.leftRight);
    const forwardBack = clamp(this.motion.forwardBack + this.keyboard.forwardBack);
    if (leftRight === this.leftRight && forwardBack === this.forwardBack) return;
    this.leftRight = leftRight;
    this.forwardBack = forwardBack;
    this.dispatchEvent(new Event("change"));
  }
}

/** @param {number} value */
function clamp(value) {
  return Math.min(1, Math.max(-1, value));
}
