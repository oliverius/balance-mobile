// Run with: node --test "tests/*.test.js"
import { test } from "node:test";
import assert from "node:assert/strict";
import { GameControls } from "../src/GameControls.js";
import { KeyboardInput } from "../src/KeyboardInput.js";
import { MotionInput, median, rotate } from "../src/MotionInput.js";

/** Feed a steady reading at `hz` for `seconds`, starting at time `from` (ms). */
function feed(motion, reading, hz, seconds, from = 0) {
  const step = 1000 / hz;
  let time = from;
  for (let i = 0; i < seconds * hz; i += 1) motion.reading(reading, (time += step), 0);
  return time;
}

test("median ignores one outlier, and handles even counts", () => {
  assert.equal(median([1, 2, 100]), 2);
  assert.equal(median([4, 1, 3, 2]), 2.5);
});

test("rotate maps the device's axes to the screen's for each rotation", () => {
  assert.deepEqual(rotate({ x: 1, y: 2 }, 0), { x: 1, y: 2 });
  assert.deepEqual(rotate({ x: 1, y: 2 }, 90), { x: -2, y: 1 });
  assert.deepEqual(rotate({ x: 1, y: 2 }, 270), { x: 2, y: -1 });
  assert.deepEqual(rotate({ x: 1, y: 2 }, -90), { x: 2, y: -1 });
  assert.deepEqual(rotate({ x: 1, y: 2 }, 180), { x: -1, y: -2 });
});

test("a full tilt reaches ±1, and the direction setting flips left/right only", () => {
  const motion = new MotionInput({ sensitivity: 1, direction: "left-right" });
  feed(motion, { x: 3.5, y: 3.5 }, 60, 2);
  assert.ok(motion.leftRight > 0.99 && motion.forwardBack > 0.99);

  const swapped = new MotionInput({ sensitivity: 1, direction: "right-left" });
  feed(swapped, { x: 3.5, y: 3.5 }, 60, 2);
  assert.ok(swapped.leftRight < -0.99 && swapped.forwardBack > 0.99);
});

test("tilt is measured from the calibration and clamped", () => {
  const motion = new MotionInput({ calibration: { x: 1, y: -1 }, direction: "left-right" });
  feed(motion, { x: 1, y: -1 }, 60, 1);
  assert.equal(motion.leftRight, 0);
  assert.equal(motion.forwardBack, 0);
  feed(motion, { x: 50, y: 0 }, 60, 2, 2000);
  assert.ok(motion.leftRight <= 1 && motion.leftRight > 0.99);
});

test("smoothing feels the same whether the phone reports at 50, 60 or 200 Hz", () => {
  const after = (hz) => {
    const motion = new MotionInput({ direction: "left-right" });
    feed(motion, { x: 1.75, y: 0 }, hz, 0.1); // half a full tilt, for a tenth of a second
    return motion.leftRight;
  };
  const at60 = after(60);
  assert.ok(at60 > 0.2 && at60 < 0.45, `partly there after 0.1 s (${at60})`);
  for (const hz of [50, 200]) assert.ok(Math.abs(after(hz) - at60) < 0.03, `${hz} Hz ≈ 60 Hz`);
});

test("calibrate takes the median of the last half second, whatever the rate", () => {
  const motion = new MotionInput();
  assert.equal(motion.calibrate(), null, "nothing to measure yet");
  let time = feed(motion, { x: 5, y: 5 }, 200, 1); // an old position
  time = feed(motion, { x: 2, y: -1 }, 200, 0.5, time); // settled here for the last half second
  motion.reading({ x: 9, y: 9 }, time + 1, 0); // one bump
  assert.deepEqual(motion.calibrate(), { x: 2, y: -1 });
  assert.equal(motion.leftRight, 0, "the value restarts from the new centre");
});

test("recalibrating within the deadband keeps the stored centre", () => {
  const motion = new MotionInput({ calibration: { x: 2, y: -1 } });
  feed(motion, { x: 2.02, y: -1.5 }, 60, 1);
  assert.deepEqual(motion.calibrate(), { x: 2, y: -1.5 });
});

test("keyboard: a held key ramps to ±1 in about a quarter second, at any frame rate", () => {
  for (const fps of [60, 120]) {
    const keys = new KeyboardInput();
    keys.key("ArrowRight", true);
    keys.key("ArrowUp", true);
    for (let i = 0; i < fps * 0.1; i += 1) keys.tick(1 / fps);
    assert.ok(Math.abs(keys.leftRight - 0.45) < 1e-9, `${fps} fps: 0.45 after 0.1 s`);
    for (let i = 0; i < fps * 0.2; i += 1) keys.tick(1 / fps);
    assert.equal(keys.leftRight, 1);
    assert.equal(keys.forwardBack, -1, "Arrow Up is a forward lean: negative");
  }
});

test("keyboard: a released key eases back to exactly 0, and other keys are ignored", () => {
  const keys = new KeyboardInput();
  assert.equal(keys.key("a", true), false);
  keys.key("ArrowLeft", true);
  keys.tick(0.5);
  keys.key("ArrowLeft", false);
  keys.tick(0.1);
  assert.ok(keys.leftRight > -1 && keys.leftRight < 0 && keys.active);
  keys.tick(10);
  assert.equal(keys.leftRight, 0);
  assert.equal(keys.active, false);
});

test("controls add the sensor and the keys, clamped, with one change event per move", () => {
  const motion = new MotionInput({ direction: "left-right" });
  const keys = new KeyboardInput();
  const controls = new GameControls(motion, keys);
  let changes = 0;
  controls.addEventListener("change", () => (changes += 1));

  motion.leftRight = 0.3;
  keys.leftRight = 0.2;
  controls.tick(0);
  assert.ok(Math.abs(controls.leftRight - 0.5) < 1e-9, "a helper's nudge adds to the child's lean");
  assert.equal(changes, 1);
  controls.tick(0);
  assert.equal(changes, 1, "no event when nothing moved");

  keys.key("ArrowRight", true);
  controls.tick(1);
  assert.equal(controls.leftRight, 1, "clamped");
  motion.forwardBack = -0.4;
  keys.key("ArrowRight", false);
  keys.key("ArrowDown", true);
  controls.tick(0.05);
  assert.ok(controls.forwardBack < 0 && controls.forwardBack > -0.4, "keys can push against the sensor");
});
