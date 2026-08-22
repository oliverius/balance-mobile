import { BALANCE_EVENTS, BalanceSensor } from "./balance-sensor.js";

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
    this.#fullscreenButton.addEventListener(
      "click",
      this.#fullscreenButtonListener,
    );
    document.addEventListener("fullscreenchange", this.#fullscreenChangeListener);
    document.addEventListener(
      "webkitfullscreenchange",
      this.#fullscreenChangeListener,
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
    this.#fullscreenButton.removeEventListener(
      "click",
      this.#fullscreenButtonListener,
    );
    document.removeEventListener(
      "fullscreenchange",
      this.#fullscreenChangeListener,
    );
    document.removeEventListener(
      "webkitfullscreenchange",
      this.#fullscreenChangeListener,
    );
    this.#sensor.destroy();
  }

  #sensor = new BalanceSensor();
  #sidewaysMarker;
  #forwardMarker;
  #motionButton;
  #fullscreenButton;
  #fullscreenStatus;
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

  #fullscreenButtonListener = () => {
    this.#toggleFullscreen();
  };

  #fullscreenChangeListener = () => {
    this.#updateFullscreenButton();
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
        <button class="fullscreen-button" type="button">
          Full screen
        </button>
        <p class="fullscreen-status" role="status"></p>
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
    this.#fullscreenButton = this.querySelector(".fullscreen-button");
    this.#fullscreenStatus = this.querySelector(".fullscreen-status");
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

  async #toggleFullscreen() {
    if (this.#fullscreenElement()) {
      await this.#exitFullscreen();
      return;
    }

    const root = document.documentElement;
    const requestFullscreen =
      root.requestFullscreen ?? root.webkitRequestFullscreen;

    if (!requestFullscreen) {
      this.#fullscreenStatus.textContent =
        "Full screen is not supported by this browser. Rotate the phone manually.";
      return;
    }

    try {
      await requestFullscreen.call(root);
      const landscapeLocked = await this.#lockLandscape();

      if (landscapeLocked) {
        this.#fullscreenStatus.textContent = "Landscape mode locked";
      } else {
        this.#fullscreenStatus.textContent =
          "Full screen active. Rotate the phone to landscape.";
      }
    } catch {
      this.#fullscreenStatus.textContent =
        "Full screen could not be started by this browser.";
    }
  }

  async #exitFullscreen() {
    const exitFullscreen =
      document.exitFullscreen ?? document.webkitExitFullscreen;

    if (exitFullscreen) {
      await exitFullscreen.call(document);
    }

    if (screen.orientation?.unlock) {
      screen.orientation.unlock();
    }
  }

  async #lockLandscape() {
    if (!screen.orientation?.lock) {
      return false;
    }

    try {
      await screen.orientation.lock("landscape");
      return true;
    } catch {
      return false;
    }
  }

  #fullscreenElement() {
    return document.fullscreenElement ?? document.webkitFullscreenElement;
  }

  #updateFullscreenButton() {
    if (this.#fullscreenElement()) {
      this.#fullscreenButton.textContent = "Exit full screen";
    } else {
      this.#fullscreenButton.textContent = "Full screen";
      this.#fullscreenStatus.textContent = "";

      if (screen.orientation?.unlock) {
        screen.orientation.unlock();
      }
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
