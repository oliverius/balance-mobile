import { SpriteView } from "../views/SpriteView.js";

export class BalancingGame {
  constructor(imagePath = "") {
    this.#spriteView = new SpriteView(imagePath);
  }

  get element() {
    return this.#spriteView.element;
  }

  get imagePath() {
    return this.#spriteView.imagePath;
  }

  set imagePath(value) {
    this.#spriteView.imagePath = value;
  }

  set leftRight(value) {
    this.#spriteView.leftRight = value;
  }

  set forwardBack(value) {
    this.#spriteView.forwardBack = value;
  }

  #spriteView;
}
