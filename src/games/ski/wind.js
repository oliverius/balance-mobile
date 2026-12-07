// @ts-check

/**
 * The ski run's wind, as heard on a helmet camera: a low roar that swells in gusts and
 * brightens with speed, a faint whistle, and a snow hiss from the skis while carving.
 * Synthesized, built on the shared Sound's output so mute and the audio unlock apply.
 *
 * @typedef {import("../../Sound.js").Sound} Sound
 * @typedef {{ master: GainNode, roarFilter: BiquadFilterNode, carve: GainNode }} Nodes
 */

export class Wind {
  #sound;
  /** @type {Nodes | null} */
  #nodes = null;

  /** @param {Sound} sound */
  constructor(sound) {
    this.#sound = sound;
  }

  /**
   * @param {number} speed 0 standing still .. 1 full speed
   * @param {number} carve 0 running straight .. 1 hard on the edges
   */
  set(speed, carve = 0) {
    const output = this.#sound.output;
    if (!output) return;
    const ctx = /** @type {AudioContext} */ (output.context);
    this.#nodes ??= build(ctx, output);
    const level = clamp01(speed);
    const now = ctx.currentTime;
    this.#nodes.master.gain.setTargetAtTime(level * 0.22, now, 0.3);
    // Faster means a brighter rush, not just a louder one.
    this.#nodes.roarFilter.frequency.setTargetAtTime(220 + 380 * level, now, 0.4);
    this.#nodes.carve.gain.setTargetAtTime(clamp01(carve) * 0.2, now, 0.08);
  }
}

/** @param {number} value */
function clamp01(value) {
  return Math.min(Math.max(value, 0), 1);
}

/** @param {AudioContext} ctx @param {boolean} brown */
function noise(ctx, brown) {
  const length = ctx.sampleRate * 4;
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  let last = 0;
  for (let i = 0; i < length; i++) {
    const white = Math.random() * 2 - 1;
    // Brown noise (integrated white noise) has the deep rumble of wind on a microphone.
    last = (last + 0.02 * white) / 1.02;
    data[i] = brown ? last * 3.5 : white;
  }
  const source = ctx.createBufferSource();
  source.buffer = buffer;
  source.loop = true;
  source.start();
  return source;
}

/**
 * Slow swells added to `param`. A few oscillators at unrelated rates never line up the same
 * way twice, so the gusts don't sound like a loop.
 * @param {AudioContext} ctx @param {AudioParam} param @param {[number, number][]} rates [Hz, depth]
 */
function gusts(ctx, param, rates) {
  for (const [frequency, depth] of rates) {
    const lfo = ctx.createOscillator();
    lfo.frequency.value = frequency;
    const amount = ctx.createGain();
    amount.gain.value = depth;
    lfo.connect(amount).connect(param);
    lfo.start(ctx.currentTime + Math.random() * 5);
  }
}

/** @param {AudioContext} ctx @param {AudioNode} output @returns {Nodes} */
function build(ctx, output) {
  const master = ctx.createGain();
  master.gain.value = 0;
  master.connect(output);

  const roarFilter = ctx.createBiquadFilter();
  roarFilter.type = "lowpass";
  roarFilter.frequency.value = 220;
  roarFilter.Q.value = 0.7;
  const roar = ctx.createGain();
  roar.gain.value = 0.7;
  noise(ctx, true).connect(roarFilter).connect(roar).connect(master);
  gusts(ctx, roar.gain, [[0.09, 0.2], [0.23, 0.14], [0.51, 0.06]]);
  gusts(ctx, roarFilter.detune, [[0.13, 300], [0.31, 150]]);

  const whistleFilter = ctx.createBiquadFilter();
  whistleFilter.type = "bandpass";
  whistleFilter.frequency.value = 850;
  whistleFilter.Q.value = 7;
  const whistle = ctx.createGain();
  whistle.gain.value = 0.05;
  noise(ctx, false).connect(whistleFilter).connect(whistle).connect(master);
  gusts(ctx, whistleFilter.frequency, [[0.07, 220], [0.19, 120]]);
  gusts(ctx, whistle.gain, [[0.11, 0.035]]);

  // The skis on snow: a soft, high hiss, only while carving.
  const carveFilter = ctx.createBiquadFilter();
  carveFilter.type = "bandpass";
  carveFilter.frequency.value = 3200;
  carveFilter.Q.value = 0.7;
  const carve = ctx.createGain();
  carve.gain.value = 0;
  noise(ctx, false).connect(carveFilter).connect(carve).connect(master);
  gusts(ctx, carveFilter.detune, [[0.8, 200]]);

  return { master, roarFilter, carve };
}
