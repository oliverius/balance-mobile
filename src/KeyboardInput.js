// @ts-check

/**
 * Arrow keys as leftRight and forwardBack in [-1, 1]: a held key ramps towards ±1, a
 * released one eases back to 0. Arrow Up is -forwardBack (a forward lean), as in MotionInput.
 *
 * GameControls adds this to the motion sensor, so a helper can nudge the game while the
 * child balances, or play without the sensor on a computer. Rates are per second, so a
 * 120 Hz screen ramps no faster than a 60 Hz one.
 */

const RAMP_PER_SECOND = 4.5; // 0.075 a frame at 60 fps: a full lean in about a quarter second
const KEEP_PER_SECOND = 0.955 ** 60; // keeps 95.5% each 60 fps frame

export class KeyboardInput {
  leftRight = 0;
  forwardBack = 0;
  /** @type {Set<string>} */
  #pressed = new Set();

  start() {
    addEventListener("keydown", (e) => this.#onKey(e, true));
    addEventListener("keyup", (e) => this.#onKey(e, false));
    addEventListener("blur", () => this.#pressed.clear());
  }

  /** True while a key is held or its effect is still easing off. */
  get active() {
    return this.#pressed.size > 0 || this.leftRight !== 0 || this.forwardBack !== 0;
  }

  /** @param {string} key @param {boolean} down @returns {boolean} whether it's an arrow key */
  key(key, down) {
    if (!key.startsWith("Arrow")) return false;
    if (down) this.#pressed.add(key);
    else this.#pressed.delete(key);
    return true;
  }

  /** @param {number} elapsed seconds since the last tick */
  tick(elapsed) {
    const has = (/** @type {string} */ key) => Number(this.#pressed.has(key));
    this.leftRight = this.#follow(this.leftRight, has("ArrowRight") - has("ArrowLeft"), elapsed);
    this.forwardBack = this.#follow(this.forwardBack, has("ArrowDown") - has("ArrowUp"), elapsed);
  }

  /** @param {number} value @param {number} direction -1, 0 or 1 @param {number} elapsed */
  #follow(value, direction, elapsed) {
    if (direction) return Math.min(1, Math.max(-1, value + direction * RAMP_PER_SECOND * elapsed));
    const eased = value * KEEP_PER_SECOND ** elapsed;
    return Math.abs(eased) < 0.001 ? 0 : eased;
  }

  /** @param {KeyboardEvent} e @param {boolean} down */
  #onKey(e, down) {
    if (this.key(e.key, down)) e.preventDefault();
  }
}
