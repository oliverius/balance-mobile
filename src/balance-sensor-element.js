import { BALANCE_EVENTS, BalanceControls } from "./balance-controls.js";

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
    this.#sensor.destroy();
  }

  #sensor = new BalanceControls();
  #sidewaysMarker;
  #forwardMarker;
  #motionButton;
  #status;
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
