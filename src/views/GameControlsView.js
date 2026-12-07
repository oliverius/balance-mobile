// @ts-check

/**
 * The balance panel (two gauges, the sensor button and status) and the Configuration
 * controls (calibrate, left/right direction, sensitivity). app.js places the two parts.
 *
 * @typedef {import("../GameControls.js").GameControls} GameControls
 * @typedef {import("../Settings.js").Settings} Settings
 * @typedef {import("../Settings.js").Sensitivity} Sensitivity
 * @typedef {import("../Settings.js").SensitivityBand} SensitivityBand
 * @typedef {import("../MotionInput.js").HorizontalDirection} HorizontalDirection
 */

/** @type {readonly SensitivityBand[]} */
const SENSITIVITY_BANDS = ["low", "medium", "high"];

/** The sensor's 1-30 range in three ten-step bands: low 1-10, medium 11-20, high 21-30. @param {Sensitivity} sensitivity */
export function effectiveSensitivity({ band, value }) {
  return SENSITIVITY_BANDS.indexOf(band) * 10 + value;
}

export class GameControlsView {
  element = document.createElement("section");
  /** The Configuration controls, for app.js to place in the game panel. */
  configurationElement;
  #settings;
  #controls;
  #sensitivity;
  /** @type {ReturnType<typeof setTimeout> | undefined} */
  #calibrationTimer;
  #sidewaysMarker;
  #forwardMarker;
  #motionButton;
  #status;
  #calibrateButton;
  #directionButtons;
  #sensitivityInput;
  #sensitivityButtons;
  #settingStatus;

  /** @param {Settings} settings @param {GameControls} controls */
  constructor(settings, controls) {
    this.#settings = settings;
    this.#controls = controls;
    this.#sensitivity = settings.sensitivity;
    controls.motion.sensitivity = effectiveSensitivity(this.#sensitivity);
    this.#render();

    const find = (/** @type {string} */ selector) => /** @type {HTMLElement} */ (this.element.querySelector(selector));
    this.#sidewaysMarker = find('[data-gauge="sideways"] .marker');
    this.#forwardMarker = find('[data-gauge="forward"] .marker');
    this.#motionButton = find(".motion-button");
    this.#status = find(".status");
    this.#calibrateButton = /** @type {HTMLButtonElement} */ (find(".calibrate-button"));
    this.#directionButtons = /** @type {NodeListOf<HTMLButtonElement>} */ (this.element.querySelectorAll(".direction-button"));
    this.#sensitivityInput = /** @type {HTMLInputElement} */ (find(".sensitivity-input"));
    this.#sensitivityButtons = /** @type {NodeListOf<HTMLButtonElement>} */ (this.element.querySelectorAll(".sensitivity-band"));
    this.#settingStatus = find(".setting-status");
    this.configurationElement = find(".configuration-controls");

    controls.addEventListener("change", () => this.#show());
    this.#motionButton.addEventListener("click", () => this.#enableMotion());
    this.#calibrateButton.addEventListener("click", () => this.#calibrate("Current position is now the centre."));
    for (const button of this.#directionButtons) {
      button.addEventListener("click", () => {
        const direction = /** @type {HorizontalDirection} */ (button.dataset.sensorDirection);
        controls.motion.direction = direction;
        settings.horizontalSensorDirection = direction;
        this.#updateDirectionButtons();
      });
    }
    this.#sensitivityInput.addEventListener("input", () => {
      this.#setSensitivity({ ...this.#sensitivity, value: Number(this.#sensitivityInput.value) });
      this.#settingStatus.textContent = "Sensitivity adjusted.";
    });
    this.#sensitivityInput.addEventListener("change", () => this.#saveSensitivity());
    for (const button of this.#sensitivityButtons) {
      button.addEventListener("click", () => {
        this.#setSensitivity({ ...this.#sensitivity, band: /** @type {SensitivityBand} */ (button.dataset.band) });
        this.#saveSensitivity();
      });
    }
    this.#updateDirectionButtons();
    this.#updateSensitivityButtons();

    if (controls.motion.available) {
      if (controls.motion.permissionRequired) {
        this.#motionButton.hidden = false;
        this.#status.textContent = "Tap to use the motion sensor";
      } else {
        this.#enableMotion();
      }
    }
  }

  #show() {
    const { leftRight, forwardBack, motion, keyboard } = this.#controls;
    this.#sidewaysMarker.style.transform = `translateX(${leftRight * 300}%)`;
    this.#forwardMarker.style.transform = `translateY(${forwardBack * 300}%)`;
    this.#status.textContent = keyboard.active
      ? (motion.hasReading ? "Motion sensor and keyboard" : "Keyboard simulation active")
      : (motion.hasReading ? "Motion sensor active" : this.#status.textContent);
  }

  /** @param {Sensitivity} sensitivity */
  #setSensitivity(sensitivity) {
    this.#sensitivity = sensitivity;
    this.#controls.motion.sensitivity = effectiveSensitivity(sensitivity);
    this.#updateSensitivityButtons();
  }

  #saveSensitivity() {
    this.#settings.sensitivity = this.#sensitivity;
    this.#calibrate("Sensitivity saved and current position calibrated.");
  }

  #updateSensitivityButtons() {
    for (const button of this.#sensitivityButtons) {
      button.setAttribute("aria-pressed", String(button.dataset.band === this.#sensitivity.band));
    }
  }

  #updateDirectionButtons() {
    for (const button of this.#directionButtons) {
      button.setAttribute("aria-pressed", String(button.dataset.sensorDirection === this.#controls.motion.direction));
    }
  }

  /** @param {string} successMessage */
  #calibrate(successMessage) {
    clearTimeout(this.#calibrationTimer);
    this.#calibrateButton.disabled = true;
    this.#settingStatus.textContent = "Release the phone and hold still";
    // Pressing the button tilts a phone resting on foam. Wait until the finger is off and
    // the calibration window holds only settled readings.
    this.#calibrationTimer = setTimeout(() => {
      const calibration = this.#controls.motion.calibrate();
      this.#calibrateButton.disabled = false;
      if (!calibration) {
        this.#settingStatus.textContent = "Move the phone once before calibrating.";
        return;
      }
      this.#settings.calibration = calibration;
      this.#settingStatus.textContent = successMessage;
    }, 750);
  }

  async #enableMotion() {
    try {
      if (await this.#controls.motion.start()) {
        this.#motionButton.hidden = true;
        this.#status.textContent = "Waiting for movement…";
      } else {
        this.#status.textContent = "Motion access was not allowed";
      }
    } catch {
      this.#status.textContent = "Motion sensor is unavailable";
    }
  }

  #render() {
    this.element.classList.add("balance-panel");
    this.element.setAttribute("aria-label", "Balance feedback");
    const gauge = (/** @type {string} */ name, /** @type {string} */ caption) => `
      <figure class="gauge" data-gauge="${name}">
        <div class="crosshair" aria-hidden="true">
          <span class="line horizontal"></span>
          <span class="line vertical"></span>
          <span class="centre-ring"></span>
          <span class="marker"></span>
        </div>
        <figcaption>${caption}</figcaption>
      </figure>`;
    const band = (/** @type {SensitivityBand} */ name) => `
      <button class="menu-button sensitivity-band" type="button" data-band="${name}"
              aria-pressed="false">${name[0].toUpperCase() + name.slice(1)}</button>`;

    this.element.innerHTML = `
      <header>
        <p class="eyebrow">Balance</p>
        <h1>Stay in the middle</h1>
      </header>

      <div class="gauges">
        ${gauge("sideways", "Left &middot; Right")}
        ${gauge("forward", "Forward &middot; Back")}
      </div>

      <div class="controls">
        <button class="menu-button motion-button" type="button" hidden>Enable motion</button>
        <p class="status" role="status">Use the arrow keys to try it</p>
      </div>

      <section class="configuration-controls" aria-label="Configuration settings">
        <div class="calibration-control">
          <button class="menu-button calibrate-button" type="button">Calibrate</button>
          <p>Place the phone in its normal resting position, then calibrate.</p>
        </div>

        <div class="reverse-control">
          <div class="direction-buttons" role="group" aria-label="Left and right direction">
            <button class="menu-button direction-button" type="button" data-sensor-direction="left-right"
                    aria-pressed="false">Left &ndash; Right</button>
            <button class="menu-button direction-button" type="button" data-sensor-direction="right-left"
                    aria-pressed="false">Right &ndash; Left</button>
          </div>
          <p>
            Left &ndash; Right follows the sensor's direction. Right &ndash; Left swaps it, so lifting
            the phone's left side (pressing the right foot down) moves the marker and character right.
          </p>
        </div>

        <div class="sensitivity-control">
          <span id="sensitivity-label">Sensitivity</span>
          <div class="sensitivity-bands" role="group" aria-label="Sensitivity range">
            ${SENSITIVITY_BANDS.map(band).join("")}
          </div>
          <input class="sensitivity-input" type="range" min="1" max="10" step="1"
                 value="${this.#sensitivity.value}" aria-labelledby="sensitivity-label" />
          <span class="sensitivity-labels" aria-hidden="true">
            <span>Gentle</span>
            <span>Responsive</span>
          </span>
        </div>
        <p class="setting-status" role="status"></p>
      </section>`;
  }
}
