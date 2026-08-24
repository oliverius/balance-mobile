export class SpriteView {
  constructor(imagePath = "") {
    this.#imagePath = imagePath;
    this.#element = document.createElement("div");
    this.#element.className = "sprite";
    this.#element.innerHTML = `
      <div class="sprite-stage">
        <div class="sprite-shadow" aria-hidden="true"></div>
        <img class="sprite-image" alt="Selected game sprite" />
      </div>
    `;
    this.#image = this.#element.querySelector(".sprite-image");
    this.#updateImage();
    this.#updateTransform();
  }

  get element() {
    return this.#element;
  }

  get imagePath() {
    return this.#imagePath;
  }

  set imagePath(value) {
    this.#imagePath = value ?? "";
    this.#updateImage();
  }

  get leftRight() {
    return this.#leftRight;
  }

  set leftRight(value) {
    this.#leftRight = this.#clamp(value);
    this.#updateTransform();
  }

  get forwardBack() {
    return this.#forwardBack;
  }

  set forwardBack(value) {
    this.#forwardBack = this.#clamp(value);
    this.#updateTransform();
  }

  #leftRight = 0;
  #forwardBack = 0;
  #imagePath;
  #element;
  #image;

  #updateImage() {
    this.#image.src = this.#imagePath;
  }

  #updateTransform() {
    const sidewaysAngle = this.#leftRight * 18;
    const depthAngle = this.#forwardBack * 24;
    const shadowOffset = this.#forwardBack * 12;

    this.#element.style.setProperty("--sideways-angle", `${sidewaysAngle}deg`);
    this.#element.style.setProperty("--depth-angle", `${depthAngle}deg`);
    this.#element.style.setProperty("--shadow-offset", `${shadowOffset}px`);
  }

  #clamp(value, min = -1, max = 1) {
    return Math.min(max, Math.max(min, Number(value) || 0));
  }
}
