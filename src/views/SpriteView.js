// @ts-check

/** A picture that tilts sideways and in depth, with a shadow that follows. */
export class SpriteView {
  element = document.createElement("div");
  #image;
  #leftRight = 0;
  #forwardBack = 0;

  constructor() {
    this.element.className = "sprite";
    this.element.innerHTML = `
      <div class="sprite-stage">
        <div class="sprite-shadow" aria-hidden="true"></div>
        <img class="sprite-image" alt="Selected game sprite" />
      </div>`;
    this.#image = /** @type {HTMLImageElement} */ (this.element.querySelector(".sprite-image"));
  }

  get imagePath() {
    return this.#image.getAttribute("src") ?? "";
  }

  set imagePath(value) {
    this.#image.src = value;
  }

  /** [-1, 1], +1 = right. */
  get leftRight() {
    return this.#leftRight;
  }

  set leftRight(value) {
    this.#leftRight = clamp(value);
    this.element.style.setProperty("--sideways-angle", `${this.#leftRight * 18}deg`);
  }

  /** [-1, 1], -1 = forward. */
  get forwardBack() {
    return this.#forwardBack;
  }

  set forwardBack(value) {
    this.#forwardBack = clamp(value);
    this.element.style.setProperty("--depth-angle", `${this.#forwardBack * 24}deg`);
    this.element.style.setProperty("--shadow-offset", `${this.#forwardBack * 12}px`);
  }
}

/** @param {number} value */
function clamp(value) {
  return Math.min(1, Math.max(-1, Number(value) || 0));
}
