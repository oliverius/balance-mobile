import { BALANCE_EVENTS, BalanceControls } from "./balance-controls.js";
import {
  loadCalibration,
  loadSensitivity,
  saveCalibration,
  saveSensitivity,
} from "./settings.js";

export class BalanceSensorElement extends HTMLElement {
  connectedCallback() {
    this.#render();
    this.#connectUi();

    this.#sensor.addEventListener(
      BALANCE_EVENTS.LEFT_RIGHT,
      this.#leftRightListener,
    );
    this.#sensor.addEventListener(
      BALANCE_EVENTS.FORWARD_BACK,
      this.#forwardBackListener,
    );
    this.#motionButton.addEventListener("click", this.#motionButtonListener);
    this.#calibrateButton.addEventListener("click", this.#calibrateListener);
    this.#sensitivityInput.addEventListener(
      "input",
      this.#sensitivityInputListener,
    );
    this.#sensitivityInput.addEventListener(
      "change",
      this.#sensitivityChangeListener,
    );

    this.#sensor.startKeyboardSimulation();

    if (this.#sensor.motionAvailable) {
      if (this.#sensor.motionPermissionRequired) {
        this.#motionButton.hidden = false;
        this.#status.textContent = "Tap to use the motion sensor";
      } else {
        this.#enableMotion();
      }
    }
  }

  disconnectedCallback() {
    this.#sensor.removeEventListener(
      BALANCE_EVENTS.LEFT_RIGHT,
      this.#leftRightListener,
    );
    this.#sensor.removeEventListener(
      BALANCE_EVENTS.FORWARD_BACK,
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
    this.#sensitivityInput.removeEventListener(
      "input",
      this.#sensitivityInputListener,
    );
    this.#sensitivityInput.removeEventListener(
      "change",
      this.#sensitivityChangeListener,
    );
    this.#sensor.destroy();
  }

  #sensor = new BalanceControls({
    calibration: loadCalibration(),
    sensitivity: loadSensitivity(),
  });
  #sidewaysMarker;
  #forwardMarker;
  #motionButton;
  #status;
  #calibrateButton;
  #sensitivityInput;
  #settingStatus;
  #rendered = false;

  #leftRightListener = (event) => {
    this.#sidewaysMarker.style.transform =
      `translateX(${event.detail.value * 300}%)`;
    this.#showActiveInput(event.detail.source);
    this.#raiseBalanceEvent(BALANCE_EVENTS.LEFT_RIGHT, event.detail);
  };

  #forwardBackListener = (event) => {
    this.#forwardMarker.style.transform =
      `translateY(${event.detail.value * 300}%)`;
    this.#showActiveInput(event.detail.source);
    this.#raiseBalanceEvent(BALANCE_EVENTS.FORWARD_BACK, event.detail);
  };

  #motionButtonListener = () => {
    this.#enableMotion();
  };

  #calibrateListener = () => {
    this.#calibrate("Current position is now the centre.");
  };

  #sensitivityInputListener = (event) => {
    this.#sensor.sensitivity = Number(event.target.value);
    this.#settingStatus.textContent =
      `Sensitivity: ${event.target.value}`;
  };

  #sensitivityChangeListener = () => {
    saveSensitivity(this.#sensor.sensitivity);
    this.#calibrate("Sensitivity saved and current position calibrated.");
  };

  #render() {
    if (this.#rendered) {
      return;
    }

    this.classList.add("balance-panel");
    this.setAttribute("aria-label", "Balance feedback");
    this.innerHTML = `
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
        <button class="motion-button" type="button" hidden>
          Enable motion
        </button>
        <p class="status" role="status">Use the arrow keys to try it</p>
      </div>

      <section class="practice-controls" aria-label="Practice settings">
        <div class="calibration-control">
          <button class="calibrate-button" type="button">Calibrate</button>
          <p>Place the phone in its normal resting position, then calibrate.</p>
        </div>

        <label class="sensitivity-control">
          <span>Sensitivity</span>
          <input
            class="sensitivity-input"
            type="range"
            min="0.5"
            max="4"
            step="0.1"
            value="${this.#sensor.sensitivity}"
          />
          <span class="sensitivity-labels" aria-hidden="true">
            <span>Gentle</span>
            <span>Responsive</span>
          </span>
        </label>
        <p class="setting-status" role="status"></p>
      </section>
    `;
    this.#rendered = true;
  }

  #connectUi() {
    this.#sidewaysMarker = this.querySelector(
      '[data-gauge="sideways"] .marker',
    );
    this.#forwardMarker = this.querySelector(
      '[data-gauge="forward"] .marker',
    );
    this.#motionButton = this.querySelector(".motion-button");
    this.#status = this.querySelector(".status");
    this.#calibrateButton = this.querySelector(".calibrate-button");
    this.#sensitivityInput = this.querySelector(".sensitivity-input");
    this.#settingStatus = this.querySelector(".setting-status");
  }

  #calibrate(successMessage) {
    const calibration = this.#sensor.calibrate();

    if (!calibration) {
      this.#settingStatus.textContent =
        "Move the phone once before calibrating.";
      return;
    }

    saveCalibration(calibration);
    this.#settingStatus.textContent = successMessage;
  }

  async #enableMotion() {
    try {
      const started = await this.#sensor.startMotion();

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
    this.dispatchEvent(
      new CustomEvent(type, {
        detail,
        bubbles: true,
        composed: true,
      }),
    );
  }
}

customElements.define("balance-sensor", BalanceSensorElement);
