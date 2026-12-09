// @ts-check

/**
 * Hands-free "play again": lean left and right, alternating, a few times. The player has the
 * phone between their feet and can't tap, and for a child with cerebral palsy one sweep left
 * and right may be an involuntary movement, so the gesture asks for clear intent:
 * - nothing counts for `delay` seconds after the finish (a child still leaning at the end);
 * - each lean must stay past the threshold for `hold` seconds (a brief jerk doesn't count);
 * - leans must alternate sides, `steps` in all (either side first);
 * - if the next lean doesn't come within `stall` seconds, progress goes back to zero, so
 *   scattered leans over a minute don't add up to a restart.
 *
 * No DOM: update() it every frame with the lean, and draw from its getters.
 *
 * @typedef {-1 | 1} Side  -1 left, +1 right
 */

export class LeanToContinue {
  /** Leans completed so far. */
  done = 0;
  /** Side of the last completed lean; the next must be the other one. @type {Side | 0} */
  lastSide = 0;
  /** 0 to 1: how far the current lean is towards counting (reaching the threshold, then holding). */
  progress = 0;
  /** Side the current lean is on, or 0 while centred or leaning to the wrong side. @type {Side | 0} */
  leaning = 0;

  #steps;
  #hold;
  #stall;
  #delay;
  #sinceFinish = 0;
  #held = 0;
  #sinceStep = 0;

  constructor({ steps = 4, hold = 0.3, stall = 4, delay = 2 } = {}) {
    this.#steps = steps;
    this.#hold = hold;
    this.#stall = stall;
    this.#delay = delay;
  }

  get steps() {
    return this.#steps;
  }

  /** The pause after the finish is over and leans count. */
  get ready() {
    return this.#sinceFinish >= this.#delay;
  }

  /** Start over, as at the finish. */
  reset() {
    this.#sinceFinish = 0;
    this.#clearProgress();
  }

  /**
   * @param {number} delta seconds
   * @param {number} leftRight  the lean, -1 to 1
   * @param {number} threshold  how far a lean must go to count, 0 to 1
   * @returns {boolean} true once the last lean has counted
   */
  update(delta, leftRight, threshold) {
    if (!this.ready) {
      this.#sinceFinish += delta;
      return false;
    }
    if (this.done > 0) {
      this.#sinceStep += delta;
      if (this.#sinceStep > this.#stall) this.#clearProgress();
    }

    const side = leftRight < 0 ? -1 : 1;
    const wanted = side !== this.lastSide && leftRight !== 0;
    this.leaning = wanted ? side : 0;
    const reach = wanted ? Math.min(Math.abs(leftRight) / threshold, 1) : 0;
    this.#held = reach >= 1 ? this.#held + delta : 0;
    this.progress = 0.7 * reach + 0.3 * Math.min(this.#held / this.#hold, 1);

    if (this.#held >= this.#hold) {
      this.done += 1;
      this.lastSide = side;
      this.leaning = 0;
      this.progress = 0;
      this.#held = 0;
      this.#sinceStep = 0;
      return this.done >= this.#steps;
    }
    return false;
  }

  #clearProgress() {
    this.done = 0;
    this.lastSide = 0;
    this.progress = 0;
    this.leaning = 0;
    this.#held = 0;
    this.#sinceStep = 0;
  }
}
