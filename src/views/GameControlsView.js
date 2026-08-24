import { GAME_CONTROL_EVENTS, GameControls } from "../GameControls.js";

// Every band occupies the full slider width. This gives coarse control over
// the type of balance board, followed by fine control within that useful range.
const SENSITIVITY_RANGES = Object.freeze({
  low: { min: 1, max: 10 },
  medium: { min: 11, max: 20 },
  high: { min: 21, max: 30 },
});

export class GameControlsView {
  constructor(settings) {
    if (!settings) {
      throw new TypeError("GameControlsView requires settings.");
    }

    this.#settings = settings;
    this.#controls = new GameControls({
      calibration: settings.calibration,
      sensitivity: settings.sensitivity,
      reverseLeftRight: settings.reverseLeftRight,
    });
    this.#element = document.createElement("section");
    this.#render();
    this.#connectUi();
  }

  get element() {
    return this.#element;
  }

  get configurationElement() {
    return this.#configurationControls;
  }

  connect() {
    if (this.#connected) {
      return;
    }

    this.#connected = true;
    this.#updateReverseButtons();

    this.#controls.addEventListener(
      GAME_CONTROL_EVENTS.LEFT_RIGHT,
      this.#leftRightListener,
    );
    this.#controls.addEventListener(
      GAME_CONTROL_EVENTS.FORWARD_BACK,
      this.#forwardBackListener,
    );
    this.#motionButton.addEventListener("click", this.#motionButtonListener);
    this.#calibrateButton.addEventListener("click", this.#calibrateListener);
    this.#reverseButtons.forEach((button) => {
      button.addEventListener("click", this.#reverseListener);
    });
    this.#sensitivityInput.addEventListener(
      "input",
      this.#sensitivityInputListener,
    );
    this.#sensitivityInput.addEventListener(
      "change",
      this.#sensitivityChangeListener,
    );
    this.#sensitivityButtons.forEach((button) => {
      button.addEventListener("click", this.#sensitivityBandListener);
    });

    this.#controls.startKeyboardSimulation();

    if (this.#controls.motionAvailable) {
      if (this.#controls.motionPermissionRequired) {
        this.#motionButton.hidden = false;
        this.#status.textContent = "Tap to use the motion sensor";
      } else {
        this.#enableMotion();
      }
    }
  }

  destroy() {
    if (!this.#connected) {
      return;
    }

    this.#connected = false;
    clearTimeout(this.#calibrationTimer);
    this.#controls.removeEventListener(
      GAME_CONTROL_EVENTS.LEFT_RIGHT,
      this.#leftRightListener,
    );
    this.#controls.removeEventListener(
      GAME_CONTROL_EVENTS.FORWARD_BACK,
      this.#forwardBackListener,
    );
    this.#motionButton.removeEventListener(
      "click",
      this.#motionButtonListener,
    );
    this.#calibrateButton.removeEventListener(
      "click",
      this.#calibrateListener,
    );
    this.#reverseButtons.forEach((button) => {
      button.removeEventListener("click", this.#reverseListener);
    });
    this.#sensitivityInput.removeEventListener(
      "input",
      this.#sensitivityInputListener,
    );
    this.#sensitivityInput.removeEventListener(
      "change",
      this.#sensitivityChangeListener,
    );
    this.#sensitivityButtons.forEach((button) => {
      button.removeEventListener("click", this.#sensitivityBandListener);
    });
    this.#controls.destroy();
  }

  #settings;
  #controls;
  #element;
  #sidewaysMarker;
  #forwardMarker;
  #motionButton;
  #status;
  #calibrateButton;
  #reverseButtons;
  #sensitivityInput;
  #sensitivityButtons;
  #settingStatus;
  #configurationControls;
  #calibrationTimer = null;
  #connected = false;

  #leftRightListener = (event) => {
    this.#sidewaysMarker.style.transform =
      `translateX(${event.detail.value * 300}%)`;
    this.#showActiveInput(event.detail.source);
    this.#raiseBalanceEvent(GAME_CONTROL_EVENTS.LEFT_RIGHT, event.detail);
  };

  #forwardBackListener = (event) => {
    this.#forwardMarker.style.transform =
      `translateY(${event.detail.value * 300}%)`;
    this.#showActiveInput(event.detail.source);
    this.#raiseBalanceEvent(GAME_CONTROL_EVENTS.FORWARD_BACK, event.detail);
  };

  #motionButtonListener = () => {
    this.#enableMotion();
  };

  #calibrateListener = () => {
    this.#calibrate("Current position is now the centre.");
  };

  #reverseListener = (event) => {
    this.#controls.reverseLeftRight =
      event.currentTarget.dataset.reversed === "true";
    this.#settings.reverseLeftRight = this.#controls.reverseLeftRight;
    this.#updateReverseButtons();
  };

  #sensitivityInputListener = (event) => {
    this.#controls.sensitivity = Number(event.target.value);
    this.#settingStatus.textContent = "Sensitivity adjusted.";
  };

  #sensitivityChangeListener = () => {
    this.#settings.sensitivity = this.#controls.sensitivity;
    this.#calibrate("Sensitivity saved and current position calibrated.");
  };

  #sensitivityBandListener = (event) => {
    const currentRange = this.#activeSensitivityRange();
    const nextRange = SENSITIVITY_RANGES[event.currentTarget.dataset.band];
    const position =
      (this.#controls.sensitivity - currentRange.min) /
      (currentRange.max - currentRange.min);
    const sensitivity =
      nextRange.min + position * (nextRange.max - nextRange.min);

    // Retain the thumb's relative position so changing bands changes scale,
    // rather than unexpectedly jumping from gentle to responsive within it.
    this.#sensitivityInput.min = nextRange.min;
    this.#sensitivityInput.max = nextRange.max;
    this.#sensitivityInput.value = sensitivity.toFixed(1);
    this.#controls.sensitivity = sensitivity;
    this.#updateSensitivityButtons(event.currentTarget.dataset.band);
    this.#settings.sensitivity = this.#controls.sensitivity;
    this.#calibrate("Sensitivity saved and current position calibrated.");
  };

  #render() {
    this.#element.classList.add("balance-panel");
    this.#element.setAttribute("aria-label", "Balance feedback");
    const activeBand = this.#activeSensitivityBand();
    const activeRange = SENSITIVITY_RANGES[activeBand];

    this.#element.innerHTML = `
      <header>
        <p class="eyebrow">Balance</p>
        <h1>Stay in the middle</h1>
      </header>

      <div class="gauges">
        <figure class="gauge" data-gauge="sideways">
          <div class="crosshair" aria-hidden="true">
            <span class="line horizontal"></span>
            <span class="line vertical"></span>
            <span class="centre-ring"></span>
            <span class="marker"></span>
          </div>
          <figcaption>Left &middot; Right</figcaption>
        </figure>

        <figure class="gauge" data-gauge="forward">
          <div class="crosshair" aria-hidden="true">
            <span class="line horizontal"></span>
            <span class="line vertical"></span>
            <span class="centre-ring"></span>
            <span class="marker"></span>
          </div>
          <figcaption>Forward &middot; Back</figcaption>
        </figure>
      </div>

      <div class="controls">
        <button class="menu-button motion-button" type="button" hidden>
          Enable motion
        </button>
        <p class="status" role="status">Use the arrow keys to try it</p>
      </div>

      <section class="configuration-controls" aria-label="Configuration settings">
        <div class="calibration-control">
          <button class="menu-button calibrate-button" type="button">Calibrate</button>
          <p>Place the phone in its normal resting position, then calibrate.</p>
        </div>

        <div class="reverse-control">
          <div class="direction-buttons" role="group" aria-label="Left and right direction">
            <button
              class="menu-button direction-button"
              type="button"
              data-reversed="false"
              aria-pressed="false"
            >Left &ndash; Right</button>
            <button
              class="menu-button direction-button"
              type="button"
              data-reversed="true"
              aria-pressed="true"
            >Right &ndash; Left</button>
          </div>
          <p>
            Left &ndash; Right follows the sensor's direction. Right &ndash;
            Left swaps it, so lifting the phone's left side (pressing the
            right foot down) moves the marker and character right.
          </p>
        </div>

        <div class="sensitivity-control">
          <span id="sensitivity-label">Sensitivity</span>
          <div class="sensitivity-bands" role="group" aria-label="Sensitivity range">
            ${Object.keys(SENSITIVITY_RANGES)
              .map(
                (band) => `
                  <button
                    class="menu-button sensitivity-band"
                    type="button"
                    data-band="${band}"
                    aria-pressed="${band === activeBand}"
                  >${band[0].toUpperCase() + band.slice(1)}</button>
                `,
              )
              .join("")}
          </div>
          <input
            class="sensitivity-input"
            type="range"
            min="${activeRange.min}"
            max="${activeRange.max}"
            step="0.1"
            value="${this.#controls.sensitivity}"
            aria-labelledby="sensitivity-label"
          />
          <span class="sensitivity-labels" aria-hidden="true">
            <span>Gentle</span>
            <span>Responsive</span>
          </span>
        </div>
        <p class="setting-status" role="status"></p>
      </section>
    `;
  }

  #connectUi() {
    this.#sidewaysMarker = this.#element.querySelector(
      '[data-gauge="sideways"] .marker',
    );
    this.#forwardMarker = this.#element.querySelector(
      '[data-gauge="forward"] .marker',
    );
    this.#motionButton = this.#element.querySelector(".motion-button");
    this.#status = this.#element.querySelector(".status");
    this.#calibrateButton = this.#element.querySelector(".calibrate-button");
    this.#reverseButtons = this.#element.querySelectorAll(".direction-button");
    this.#sensitivityInput = this.#element.querySelector(".sensitivity-input");
    this.#sensitivityButtons = this.#element.querySelectorAll(".sensitivity-band");
    this.#settingStatus = this.#element.querySelector(".setting-status");
    this.#configurationControls = this.#element.querySelector(
      ".configuration-controls",
    );
  }

  #activeSensitivityBand() {
    if (this.#controls.sensitivity >= SENSITIVITY_RANGES.high.min) {
      return "high";
    }

    if (this.#controls.sensitivity >= SENSITIVITY_RANGES.medium.min) {
      return "medium";
    }

    return "low";
  }

  #activeSensitivityRange() {
    return SENSITIVITY_RANGES[this.#activeSensitivityBand()];
  }

  #updateSensitivityButtons(activeBand) {
    this.#sensitivityButtons.forEach((button) => {
      button.setAttribute(
        "aria-pressed",
        String(button.dataset.band === activeBand),
      );
    });
  }

  #updateReverseButtons() {
    const isReversed = this.#controls.reverseLeftRight;
    this.#reverseButtons.forEach((button) => {
      button.setAttribute(
        "aria-pressed",
        String((button.dataset.reversed === "true") === isReversed),
      );
    });
  }

  #calibrate(successMessage) {
    clearTimeout(this.#calibrationTimer);
    this.#calibrateButton.disabled = true;
    this.#settingStatus.textContent = "Release the phone and hold still";

    // Pressing the on-screen button tilts the phone when it rests on foam. Wait
    // until the finger is released and fresh, settled readings fill the rolling
    // calibration window before choosing the new centre.
    this.#calibrationTimer = setTimeout(() => {
      const calibration = this.#controls.calibrate();
      this.#calibrateButton.disabled = false;
      this.#calibrationTimer = null;

      if (!calibration) {
        this.#settingStatus.textContent =
          "Move the phone once before calibrating.";
        return;
      }

      this.#settings.calibration = calibration;
      this.#settingStatus.textContent = successMessage;
    }, 750);
  }

  async #enableMotion() {
    try {
      const started = await this.#controls.startMotion();

      if (started) {
        this.#motionButton.hidden = true;
        this.#status.textContent = "Waiting for movement…";
      } else {
        this.#status.textContent = "Motion access was not allowed";
      }
    } catch {
      this.#status.textContent = "Motion sensor is unavailable";
    }
  }

  #showActiveInput(source) {
    if (source === "keyboard") {
      this.#status.textContent = "Keyboard simulation active";
    } else {
      this.#status.textContent = "Motion sensor active";
    }
  }

  #raiseBalanceEvent(type, detail) {
    this.#element.dispatchEvent(
      new CustomEvent(type, {
        detail,
        bubbles: true,
        composed: true,
      }),
    );
  }
}
