// @ts-check

/**
 * What Ski Run and Racing share around their 3D scene: the HUD (stars, time bar, sound),
 * a big message, and a timed run:
 *   the game opens -> 3, 2, 1 -> run -> finish
 * Tapping the game or pressing Space pauses and resumes the run, and starts another one
 * after the finish. M toggles sound.
 *
 * The game calls update(delta, pace) every frame, reads `state` and `remaining`, reports
 * each thing it judges with judge(hit), and reacts to the events. Its scene is its own
 * business.
 *
 * `pace` is the game's speed as a share of its normal speed, so with "Lean forward to speed
 * up" the run lasts a distance rather than a time: `runTime` and `remaining` are in seconds
 * at normal speed, and a game that places things by distance (SPEED × seconds) stays right.
 *
 * Events: "countdown" (a new run is coming: clear the course), "go" (the run starts),
 * "finish" (the run is over).
 *
 * @typedef {import("./Sound.js").Sound} Sound
 * @typedef {"countdown" | "running" | "paused" | "finished"} RunState
 * @typedef {object} RunOptions
 * @property {() => number} seconds  the run length, read when a run starts
 * @property {string} verb     for the messages: "ski", "ride"
 * @property {string} gerund   "skiing", "riding"
 */

export class GameRun extends EventTarget {
  /** @type {RunState} */
  state = "countdown";
  runTime = 0;
  collected = 0;
  judged = 0;

  #root;
  #sound;
  #options;
  #stars;
  #timeFill;
  #big;
  #small;
  #muteButton;
  #unlockButton;
  #phaseTime = 0;
  #active = false;
  #seconds = 60;

  /** @param {HTMLElement} root @param {Sound} sound @param {RunOptions} options */
  constructor(root, sound, options) {
    super();
    this.#root = root;
    this.#sound = sound;
    this.#options = options;

    root.classList.add("game-screen");
    root.insertAdjacentHTML("beforeend", `
      <div class="game-hud">
        <p class="game-stars" aria-live="polite">★ 0</p>
        <div class="game-time" aria-hidden="true"><div class="game-time-fill"></div></div>
        <div class="game-buttons">
          <button type="button" class="game-unmute" data-action="unlock" hidden>🔈 Tap for sound</button>
          <button type="button" data-action="mute"></button>
        </div>
      </div>
      <div class="game-message"><p class="game-big"></p><p class="game-small"></p></div>`);
    const find = (/** @type {string} */ selector) => /** @type {HTMLElement} */ (root.querySelector(selector));
    this.#stars = find(".game-stars");
    this.#timeFill = find(".game-time-fill");
    this.#big = find(".game-big");
    this.#small = find(".game-small");
    this.#muteButton = /** @type {HTMLButtonElement} */ (find('[data-action="mute"]'));
    this.#unlockButton = /** @type {HTMLButtonElement} */ (find('[data-action="unlock"]'));

    root.addEventListener("click", (e) => {
      const action = /** @type {HTMLElement} */ (e.target).closest("button")?.dataset.action;
      // "unlock" needs no code: the tap itself lets the browser play sound (see Sound.js).
      if (action === "mute") this.#toggleMute();
      else if (!action) this.#togglePause();
    });
    this.#showMute();
    sound.addEventListener("change", () => this.#showMute());
    addEventListener("keydown", (e) => this.#onKey(e));
  }

  /** Length of the current run; read when a run starts. */
  get seconds() {
    return this.#seconds;
  }

  /** Seconds left in the run, at normal speed. */
  get remaining() {
    return Math.max(this.#seconds - this.runTime, 0);
  }

  /** The game's screen opened: count down to a new run. */
  start() {
    this.#active = true;
    this.#beginCountdown();
  }

  /** The game's screen closed. */
  stop() {
    this.#active = false;
  }

  /**
   * Advance the countdown and the run's clock.
   * @param {number} delta seconds
   * @param {number} pace  the game's speed as a share of its normal speed
   */
  update(delta, pace = 1) {
    if (this.state === "countdown") {
      const before = Math.floor(this.#phaseTime);
      this.#phaseTime += delta;
      const after = Math.floor(this.#phaseTime);
      if (after !== before) {
        if (after < 3) this.#countdownStep(3 - after);
        else this.#go();
      }
    } else if (this.state === "running") {
      this.runTime += delta * pace;
      this.#timeFill.style.width = `${Math.min(this.runTime / this.#seconds, 1) * 100}%`;
      if (this.runTime >= this.#seconds) this.#finish();
    }
  }

  /** Count a gate, star or similar as passed; `hit` means collected. @param {boolean} hit */
  judge(hit) {
    this.judged += 1;
    if (!hit) return;
    this.collected += 1;
    this.#stars.textContent = `★ ${this.collected}`;
    this.#sound.chime();
    const pop = document.createElement("span");
    pop.className = "game-pop";
    pop.textContent = "★";
    this.#root.append(pop);
    pop.addEventListener("animationend", () => pop.remove());
    setTimeout(() => pop.remove(), 1500); // in case animations are disabled
  }

  /** @param {KeyboardEvent} e */
  #onKey(e) {
    if (!this.#active) return;
    if (e.key === " ") {
      e.preventDefault();
      this.#togglePause();
    } else if (e.key === "m" || e.key === "M") {
      this.#toggleMute();
    }
  }

  #togglePause() {
    if (!this.#active) return;
    if (this.state === "finished") this.#beginCountdown();
    else if (this.state === "running") this.#setState("paused");
    else if (this.state === "paused") this.#setState("running");
  }

  #beginCountdown() {
    this.#phaseTime = 0;
    this.dispatchEvent(new Event("countdown"));
    this.#setState("countdown");
    this.#countdownStep(3);
  }

  /** @param {number} n */
  #countdownStep(n) {
    this.#big.textContent = String(n);
    this.#sound.beep();
  }

  #go() {
    this.#seconds = this.#options.seconds();
    this.runTime = 0;
    this.collected = 0;
    this.judged = 0;
    this.#stars.textContent = "★ 0";
    this.#timeFill.style.width = "0%";
    this.#big.textContent = "Go!";
    this.#sound.beep(true);
    this.#setState("running");
    this.dispatchEvent(new Event("go"));
    setTimeout(() => {
      if (this.state === "running" && this.#big.textContent === "Go!") this.#big.textContent = "";
    }, 800);
  }

  #finish() {
    this.#sound.fanfare();
    this.#setState("finished");
    this.dispatchEvent(new Event("finish"));
  }

  /** @param {RunState} state */
  #setState(state) {
    this.state = state;
    this.#root.dataset.state = state;
    const { verb, gerund } = this.#options;
    const messages = {
      countdown: [this.#big.textContent ?? "", "Get ready…"],
      running: ["", ""],
      paused: ["Paused", `Tap the game or press Space to keep ${gerund}`],
      finished: [`★ ${this.collected} of ${this.judged}`, `Well done! Tap the game or press Space to ${verb} again`],
    };
    const [big, small] = messages[state];
    if (state !== "running") this.#big.textContent = big;
    this.#small.textContent = small;
  }

  #toggleMute() {
    this.#sound.toggleMute();
    this.#showMute();
  }

  #showMute() {
    this.#muteButton.textContent = this.#sound.muted ? "🔇" : "🔊";
    this.#muteButton.title = this.#sound.muted ? "Sound off (M)" : "Sound on (M)";
    this.#unlockButton.hidden = !this.#sound.blocked || this.#sound.muted;
  }
}
