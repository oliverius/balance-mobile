// @ts-check

/**
 * Small synthesized sound effects (Web Audio), so there are no audio files to ship.
 * Browsers only allow audio after the user has interacted with the page; the first
 * click, tap or key press unlocks it. `blocked` says when sound is still held back, and a
 * "change" event fires when it flips, so a game can ask for a tap.
 *
 * Every sound goes through one output node that mute silences. A game with sounds of its
 * own (games/ski/wind.js) builds them on `output` rather than opening its own context, so
 * the unlock, the "Tap for sound" prompt and mute work the same everywhere.
 */

export class Sound extends EventTarget {
  #settings;
  /** @type {AudioContext | null} */
  #context = null;
  /** @type {GainNode | null} */
  #output = null;

  /** @param {{ muted: boolean }} settings  where the mute choice is kept */
  constructor(settings) {
    super();
    this.#settings = settings;
    const unlock = () => this.#ensureContext()?.resume();
    addEventListener("pointerdown", unlock);
    addEventListener("keydown", unlock);
  }

  /** True while the browser is holding sound back until a click or key press. */
  get blocked() {
    return this.#context?.state === "suspended";
  }

  get muted() {
    return this.#settings.muted;
  }

  toggleMute() {
    this.#settings.muted = !this.muted;
    const output = this.#output;
    if (output) output.gain.setTargetAtTime(this.muted ? 0 : 1, output.context.currentTime, 0.05);
  }

  /** Where a game connects its own sounds; null if the browser has no Web Audio. */
  get output() {
    this.#ensureContext();
    return this.#output;
  }

  /** A bright two-note chime for a collected gate. */
  chime() {
    this.#tone(880, 0, 0.18, "triangle", 0.25);
    this.#tone(1320, 0.08, 0.3, "triangle", 0.2);
  }

  /** Countdown tick; `go` is the higher final one. @param {boolean} go */
  beep(go = false) {
    this.#tone(go ? 1046 : 523, 0, go ? 0.45 : 0.18, "sine", 0.25);
  }

  /** Rising arpeggio at the finish line. */
  fanfare() {
    [523, 659, 784, 1046].forEach((f, i) => this.#tone(f, i * 0.14, 0.35, "triangle", 0.22));
  }

  /**
   * @param {number} frequency @param {number} delay seconds from now
   * @param {number} duration @param {OscillatorType} type @param {number} volume
   */
  #tone(frequency, delay, duration, type, volume) {
    const ctx = this.#ensureContext();
    const output = this.#output;
    if (!ctx || !output || this.muted) return;
    const start = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    osc.type = type;
    osc.frequency.value = frequency;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0, start);
    gain.gain.linearRampToValueAtTime(volume, start + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
    osc.connect(gain).connect(output);
    osc.start(start);
    osc.stop(start + duration + 0.05);
  }

  #ensureContext() {
    if (!this.#context && typeof AudioContext !== "undefined") {
      this.#context = new AudioContext();
      this.#output = this.#context.createGain();
      this.#output.gain.value = this.muted ? 0 : 1;
      this.#output.connect(this.#context.destination);
      this.#context.addEventListener("statechange", () => this.dispatchEvent(new Event("change")));
      this.dispatchEvent(new Event("change"));
    }
    return this.#context;
  }
}
