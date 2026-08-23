export class CharacterElement extends HTMLElement {
  constructor(imagePath = "") {
    super();
    this.#imagePath = imagePath;
  }

  connectedCallback() {
    this.#render();
    this.#updateImage();
    this.#updateTransform();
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
  #image;
  #rendered = false;

  #render() {
    if (this.#rendered) {
      return;
    }

    this.innerHTML = `
      <div class="character-stage">
        <div class="character-shadow" aria-hidden="true"></div>
        <img class="character-image" alt="Selected game character" />
      </div>
    `;

    this.#image = this.querySelector(".character-image");
    this.#rendered = true;
  }

  #updateImage() {
    if (this.#image) {
      this.#image.src = this.#imagePath;
    }
  }

  #updateTransform() {
    const sidewaysAngle = this.#leftRight * 18;
    const depthAngle = this.#forwardBack * 24;
    const shadowOffset = this.#forwardBack * 12;

    this.style.setProperty("--sideways-angle", `${sidewaysAngle}deg`);
    this.style.setProperty("--depth-angle", `${depthAngle}deg`);
    this.style.setProperty("--shadow-offset", `${shadowOffset}px`);
  }

  #clamp(value, min = -1, max = 1) {
    return Math.min(max, Math.max(min, Number(value) || 0));
  }
}

customElements.define("character-element", CharacterElement);
