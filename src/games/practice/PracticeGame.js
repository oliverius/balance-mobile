// @ts-check
import { SpriteView } from "../../views/SpriteView.js";

/**
 * Practice, for getting used to balancing on the phone: the chosen character tilts with
 * the player's balance against its backdrop.
 *
 * @typedef {import("../../GameControls.js").GameControls} GameControls
 * @typedef {import("../../Settings.js").Character} Character
 */

export class PracticeGame {
  #controls;
  #character;
  #sprite = new SpriteView();
  #follow = () => {
    this.#sprite.leftRight = this.#controls.leftRight;
    this.#sprite.forwardBack = this.#controls.forwardBack;
  };

  /** @param {GameControls} controls @param {() => Character} character  read when the game starts */
  constructor(controls, character) {
    this.#controls = controls;
    this.#character = character;
  }

  get element() {
    return this.#sprite.element;
  }

  /** Load the chosen character's images, so they appear at once. */
  async load() {
    const { imagePath, backdropPath } = this.#character();
    await Promise.all([imagePath, backdropPath].map(loadImage));
  }

  start() {
    const { imagePath, backdropPath } = this.#character();
    this.#sprite.imagePath = imagePath;
    this.element.style.setProperty("--game-backdrop", `url("${backdropPath}")`);
    this.#follow();
    this.#controls.addEventListener("change", this.#follow);
  }

  stop() {
    this.#controls.removeEventListener("change", this.#follow);
  }
}

/** Resolves when the image has loaded, or failed to: the game goes on either way. @param {string} path */
function loadImage(path) {
  return new Promise((resolve) => {
    const image = new Image();
    image.addEventListener("load", resolve, { once: true });
    image.addEventListener("error", resolve, { once: true });
    image.src = path;
  });
}
