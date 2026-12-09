// Run with: node --test "tests/*.test.js"
import { test } from "node:test";
import assert from "node:assert/strict";
import { LeanToContinue } from "../src/LeanToContinue.js";

const FRAME = 1 / 60;
const THRESHOLD = 0.4;

/** Hold `leftRight` for `seconds`; true if the gesture completed meanwhile. */
function hold(lean, leftRight, seconds) {
  let finished = false;
  for (let t = 0; t < seconds; t += FRAME) finished = lean.update(FRAME, leftRight, THRESHOLD) || finished;
  return finished;
}

/** A finished LeanToContinue whose pause is over. */
function ready() {
  const lean = new LeanToContinue();
  hold(lean, 0, 2.05);
  assert.ok(lean.ready);
  return lean;
}

test("nothing counts during the pause after the finish", () => {
  const lean = new LeanToContinue();
  hold(lean, -1, 1.9);
  assert.equal(lean.ready, false);
  assert.equal(lean.done, 0);
});

test("four held leans, alternating, starting either side, play again", () => {
  for (const first of [-1, 1]) {
    const lean = ready();
    assert.equal(hold(lean, first, 0.4), false);
    assert.equal(hold(lean, -first, 0.4), false);
    assert.equal(hold(lean, first, 0.4), false);
    assert.equal(hold(lean, -first, 0.4), true);
  }
});

test("a brief jerk past the threshold doesn't count", () => {
  const lean = ready();
  hold(lean, -1, 0.2);
  hold(lean, 0, 0.2);
  assert.equal(lean.done, 0);
});

test("a lean short of the threshold doesn't count, however long", () => {
  const lean = ready();
  hold(lean, -THRESHOLD * 0.9, 3);
  assert.equal(lean.done, 0);
  assert.ok(lean.progress > 0.6 && lean.progress < 0.7);
});

test("leaning the same way twice counts once", () => {
  const lean = ready();
  hold(lean, -1, 0.4);
  hold(lean, 0, 0.2);
  hold(lean, -1, 0.4);
  assert.equal(lean.done, 1);
  assert.equal(lean.progress, 0);
});

test("progress goes back to zero when the next lean doesn't come in time", () => {
  const lean = ready();
  hold(lean, -1, 0.4);
  hold(lean, 1, 0.4);
  assert.equal(lean.done, 2);
  hold(lean, 0, 4.1);
  assert.equal(lean.done, 0);
  assert.equal(lean.lastSide, 0);
});

test("reset starts the pause again", () => {
  const lean = ready();
  hold(lean, -1, 0.4);
  lean.reset();
  assert.equal(lean.ready, false);
  assert.equal(lean.done, 0);
});
