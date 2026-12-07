// Run with: node --test "tests/*.test.js"
import { test } from "node:test";
import assert from "node:assert/strict";
import { Settings } from "../src/Settings.js";

/** A Settings over an in-memory store, optionally starting from `stored`. */
function setup(stored) {
  const data = new Map(stored === undefined ? [] : [["key", JSON.stringify(stored)]]);
  const storage = { getItem: (k) => data.get(k) ?? null, setItem: (k, v) => data.set(k, v) };
  return { settings: new Settings("key", storage), data };
}

test("defaults when nothing is stored", () => {
  const { settings } = setup();
  assert.deepEqual(settings.calibration, { x: 0, y: 0 });
  assert.deepEqual(settings.sensitivity, { band: "medium", value: 5 });
  assert.equal(settings.horizontalSensorDirection, "right-left");
  assert.equal(settings.game, "character-balance");
  assert.equal(settings.character, "claudia");
  assert.equal(settings.runOption("racing", "runSeconds"), "60");
  assert.equal(settings.runOption("racing", "reach"), "medium");
  assert.equal(settings.runOption("racing", "speedMode"), "constant");
  assert.equal(settings.muted, false);
});

test("values round-trip and each game keeps its own run options", () => {
  const { settings } = setup();
  settings.calibration = { x: 1.5, y: -2 };
  settings.sensitivity = { band: "high", value: 9 };
  settings.game = "ski-run";
  settings.character = "olivia";
  settings.setRunOption("ski-run", "runSeconds", "30");
  settings.setRunOption("racing", "reach", "large");
  settings.muted = true;
  assert.deepEqual(settings.calibration, { x: 1.5, y: -2 });
  assert.deepEqual(settings.sensitivity, { band: "high", value: 9 });
  assert.equal(settings.game, "ski-run");
  assert.equal(settings.character, "olivia");
  assert.equal(settings.runOption("ski-run", "runSeconds"), "30");
  assert.equal(settings.runOption("racing", "runSeconds"), "60");
  assert.equal(settings.runOption("racing", "reach"), "large");
  assert.equal(settings.runOption("ski-run", "reach"), "medium");
  assert.equal(settings.muted, true);
});

test("invalid values are refused, and bad stored data falls back to defaults", () => {
  const { settings } = setup({
    motion: { calibration: { x: "a" }, sensitivity: { band: "huge", value: 3 }, horizontalDirection: "up" },
    games: { selected: "chess", "character-balance": { character: "bob" }, racing: { runSeconds: "45" } },
  });
  assert.deepEqual(settings.calibration, { x: 0, y: 0 });
  assert.deepEqual(settings.sensitivity, { band: "medium", value: 5 });
  assert.equal(settings.horizontalSensorDirection, "right-left");
  assert.equal(settings.game, "character-balance");
  assert.equal(settings.character, "claudia");
  assert.equal(settings.runOption("racing", "runSeconds"), "60");

  settings.setRunOption("racing", "runSeconds", "45");
  settings.sensitivity = { band: "low", value: 11 };
  assert.equal(settings.runOption("racing", "runSeconds"), "60");
  assert.deepEqual(settings.sensitivity, { band: "medium", value: 5 });
});

test("unreadable storage is treated as empty", () => {
  const data = new Map([["key", "{not json"]]);
  const settings = new Settings("key", { getItem: (k) => data.get(k) ?? null, setItem: (k, v) => data.set(k, v) });
  assert.equal(settings.game, "character-balance");
  settings.game = "racing";
  assert.equal(settings.game, "racing");
});

test("existing data from before the run options still loads", () => {
  const { settings } = setup({
    motion: { calibration: { x: 0.4, y: 9.7 }, sensitivity: { band: "low", value: 7 }, horizontalDirection: "left-right" },
    games: { selected: "racing", racing: { speedMode: "forward-lean" } },
  });
  assert.deepEqual(settings.calibration, { x: 0.4, y: 9.7 });
  assert.equal(settings.runOption("racing", "speedMode"), "forward-lean");
  assert.equal(settings.runOption("racing", "runSeconds"), "60");
});
