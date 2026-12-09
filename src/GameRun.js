// @ts-check
import { LeanToContinue } from "./LeanToContinue.js";

/**
 * What Ski Run and Racing share around their 3D scene: the HUD (stars, time bar, sound),
 * a big message, and a timed run:
 *   the game opens -> 3, 2, 1 -> run -> finish
 * Tapping the game or pressing Space pauses and resumes the run, and starts another one
 * after the finish. After the finish the player can also lean left and right to play again,
 * hands-free (see LeanToContinue.js), with arrows over the game to show it. M toggles sound.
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
 * @property {() => number} leftRight  the player's lean, -1 to 1
 * @property {() => number} continueLean  how far a lean must go to count for "play again", 0 to 1
 */

/** How long "Go!" stays up once the run starts, in seconds. */
const GO_SECONDS = 0.8;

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
  #continue = new LeanToContinue();
  #arrows;
  /** @type {HTMLElement[]} */
  #pips;
  /** Seconds since the countdown or the run started (not counting pauses): the countdown digit and "Go!" come from it. */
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
      <div class="game-message"><p class="game-big"></p><p class="game-small"></p></div>
      <div class="game-continue" aria-hidden="true" hidden>
        <div class="game-arrow" data-side="-1"><span class="game-arrow-fill"></span><span class="game-arrow-sign">◀</span><span class="game-pips"></span></div>
        <div class="game-arrow" data-side="1"><span class="game-arrow-fill"></span><span class="game-arrow-sign">▶</span><span class="game-pips"></span></div>
      </div>`);
    const find = (/** @type {string} */ selector) => /** @type {HTMLElement} */ (root.querySelector(selector));
    this.#stars = find(".game-stars");
    this.#timeFill = find(".game-time-fill");
    this.#big = find(".game-big");
    this.#small = find(".game-small");
    this.#muteButton = /** @type {HTMLButtonElement} */ (find('[data-action="mute"]'));
    this.#unlockButton = /** @type {HTMLButtonElement} */ (find('[data-action="unlock"]'));
    this.#arrows = find(".game-continue");
    // A pip per lean on each side: half the leans go each way, as they alternate.
    for (const pips of root.querySelectorAll(".game-pips")) {
      pips.innerHTML = "<span></span>".repeat(Math.ceil(this.#continue.steps / 2));
    }
    this.#pips = [...root.querySelectorAll(".game-pips span")].map((e) => /** @type {HTMLElement} */ (e));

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
        if (after < 3) {
          this.#sound.beep();
          this.#setState("countdown");
        } else {
          this.#go();
        }
      }
    } else if (this.state === "running") {
      const showingGo = this.#phaseTime < GO_SECONDS;
      this.#phaseTime += delta;
      if (showingGo && this.#phaseTime >= GO_SECONDS) this.#setState("running");
      this.runTime += delta * pace;
      this.#timeFill.style.width = `${Math.min(this.runTime / this.#seconds, 1) * 100}%`;
      if (this.runTime >= this.#seconds) this.#finish();
    } else if (this.state === "finished") {
      this.#updateContinue(delta);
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
    this.#sound.beep();
    this.#setState("countdown");
  }

  #go() {
    this.#seconds = this.#options.seconds();
    this.#phaseTime = 0;
    this.runTime = 0;
    this.collected = 0;
    this.judged = 0;
    this.#stars.textContent = "★ 0";
    this.#timeFill.style.width = "0%";
    this.#sound.beep(true);
    this.#setState("running");
    this.dispatchEvent(new Event("go"));
  }

  /** @param {number} delta */
  #updateContinue(delta) {
    const lean = this.#continue;
    const wasReady = lean.ready;
    const before = lean.done;
    const finished = lean.update(delta, this.#options.leftRight(), this.#options.continueLean());
    if (finished) {
      this.#beginCountdown();
      return;
    }
    if (lean.done > before) this.#sound.chime();
    if (!wasReady && lean.ready) this.#setState("finished");
    this.#drawContinue();
  }

  /** Light the pips for the leans done, and fill the arrow being leant towards. */
  #drawContinue() {
    const lean = this.#continue;
    this.#arrows.hidden = this.state !== "finished" || !lean.ready;
    const perSide = this.#pips.length / 2;
    // Leans alternate, so the first side has the extra one when the count is odd.
    const doneOn = (/** @type {number} */ side) => {
      const first = lean.done % 2 === 1 ? lean.lastSide : -lean.lastSide;
      return Math.floor(lean.done / 2) + (lean.done % 2 === 1 && side === first ? 1 : 0);
    };
    for (const arrow of this.#arrows.querySelectorAll(".game-arrow")) {
      const element = /** @type {HTMLElement} */ (arrow);
      const side = Number(element.dataset.side);
      const next = lean.lastSide === 0 || side !== lean.lastSide;
      element.classList.toggle("game-arrow-next", next);
      element.style.setProperty("--fill", String(lean.leaning === side ? lean.progress : 0));
      const done = doneOn(side);
      const pips = this.#pips.slice(side < 0 ? 0 : perSide, side < 0 ? perSide : perSide * 2);
      pips.forEach((pip, i) => pip.classList.toggle("game-pip-done", i < done));
    }
  }

  #finish() {
    this.#continue.reset();
    this.#sound.fanfare();
    this.#setState("finished");
    this.dispatchEvent(new Event("finish"));
  }

  /** Enter `state` (or show it again), and write its message: the only place the message is written. @param {RunState} state */
  #setState(state) {
    this.state = state;
    this.#root.dataset.state = state;
    const { verb, gerund } = this.#options;
    const messages = {
      countdown: [String(3 - Math.floor(this.#phaseTime)), "Get ready…"],
      running: [this.#phaseTime < GO_SECONDS ? "Go!" : "", ""],
      paused: ["Paused", `Tap the game or press Space to keep ${gerund}`],
      finished: [
        `★ ${this.collected} of ${this.judged}`,
        this.#continue.ready ? `Lean left and right, or tap, to ${verb} again` : "Well done!",
      ],
    };
    [this.#big.textContent, this.#small.textContent] = messages[state];
    this.#drawContinue();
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
