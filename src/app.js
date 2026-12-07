// @ts-check
import { GameControls } from "./GameControls.js";
import { KeyboardInput } from "./KeyboardInput.js";
import { MotionInput } from "./MotionInput.js";
import { GAME_IDS, RUN_GAME_IDS, RUN_OPTIONS, Settings } from "./Settings.js";
import { Sound } from "./Sound.js";
import { BalancingGame } from "./games/BalancingGame.js";
import { RacingGame } from "./games/racing/RacingGame.js";
import { SkiRunGame } from "./games/ski/SkiRunGame.js";
import { GameControlsView } from "./views/GameControlsView.js";

/**
 * @typedef {import("./Settings.js").GameId} GameId
 * @typedef {import("./Settings.js").RunGameId} RunGameId
 * @typedef {import("./Settings.js").CharacterId} CharacterId
 * @typedef {import("./Settings.js").RunOptionKey} RunOptionKey
 * @typedef {import("./games/ski/SkiRunGame.js").RunOptions} RunOptions
 * @typedef {object} Game
 * @property {HTMLElement} element  shown in the game panel while the game runs
 * @property {() => Promise<void>} [load]  fetch what it needs before it starts, behind the loading message
 * @property {() => void} start  the game's screen opened: read the menu's choices and go
 * @property {() => void} stop
 */

const settings = new Settings("oliverius.balance-mobile");
const sound = new Sound(settings);
const controls = new GameControls(
  new MotionInput({ calibration: settings.calibration, direction: settings.horizontalSensorDirection }),
  new KeyboardInput(),
);
const controlsView = new GameControlsView(settings, controls);
controls.start();

/** How far out stars and gates are, as a share of a full lean. @type {Record<string, number>} */
const REACH = { small: 0.35, medium: 0.5, large: 0.7 };

/**
 * Every game, by the id the menu and Settings use. Adding one: its class (with
 * element/start/stop), a line here, a radio in index.html and its id in Settings' GAME_IDS.
 * @type {Record<GameId, () => Game>}
 */
const GAMES = {
  "character-balance": () => new BalancingGame(controls, () => settings.selectedCharacter),
  "ski-run": () => new SkiRunGame(controls, sound, () => runOptions("ski-run")),
  racing: () => new RacingGame(controls, sound, () => runOptions("racing")),
};

/**
 * Games are built the first time they're played and then kept: a 3D game holds a WebGL
 * renderer and its whole scene, which an older phone shouldn't carry for a game nobody plays.
 * @type {Partial<Record<GameId, Game>>}
 */
const created = {};
/** @type {Game | null} */
let current = null;
/** Counts activity starts, so a slow load can tell that the player has moved on. */
let activityCount = 0;

const activityScreen = byQuery(".screen");
const gamePanel = byQuery(".game-panel");
const menuScreen = byQuery(".menu-screen");
const loadingOverlay = byQuery(".loading-overlay");
const characterPicker = byQuery(".character-picker");
const runOptionsElement = byQuery(".run-options");
const fullscreenButton = byQuery("#fullscreen-button");
const instructionsDialog = /** @type {HTMLDialogElement} */ (byQuery(".instructions-dialog"));
/** Older Safari only has the webkit-prefixed API. */
const doc = /** @type {Document & { webkitFullscreenElement?: Element, webkitExitFullscreen?: () => Promise<void> }} */ (document);
const root = /** @type {HTMLElement & { webkitRequestFullscreen?: () => Promise<void> }} */ (document.documentElement);

activityScreen.prepend(controlsView.element);
controlsView.element.append(byQuery(".screen-actions"));
gamePanel.prepend(controlsView.configurationElement);
restoreMenu();
updateFullscreenButton();

// ---- menu ----

byQuery(".start-button").addEventListener("click", () => startActivity("game"));
byQuery(".configuration-button").addEventListener("click", () => startActivity("configuration"));

for (const option of radios("game")) {
  option.addEventListener("change", () => {
    settings.game = /** @type {GameId} */ (option.value);
    restoreMenu();
  });
}

for (const option of radios("character")) {
  option.addEventListener("change", () => (settings.character = /** @type {CharacterId} */ (option.dataset.character)));
}

for (const option of runOptionsElement.querySelectorAll("input")) {
  option.addEventListener("change", () => {
    const game = settings.game;
    if (isRunGame(game)) settings.setRunOption(game, /** @type {RunOptionKey} */ (option.name), option.value);
  });
}

byQuery("#return-to-menu").addEventListener("click", () => {
  showMenu();
  exitFullscreen();
});

byQuery(".instructions-button").addEventListener("click", () => instructionsDialog.showModal());
byQuery(".close-instructions-button").addEventListener("click", () => instructionsDialog.close());
instructionsDialog.addEventListener("click", (event) => {
  if (event.target === instructionsDialog) instructionsDialog.close();
});

/** Show the saved choices, and only the options that belong to the selected game. */
function restoreMenu() {
  const game = settings.game;
  radioFor("game", game).checked = true;
  byQuery(`input[name="character"][data-character="${settings.character}"]`, HTMLInputElement).checked = true;
  characterPicker.hidden = game !== "character-balance";
  runOptionsElement.hidden = !isRunGame(game);
  if (isRunGame(game)) {
    for (const key of /** @type {RunOptionKey[]} */ (Object.keys(RUN_OPTIONS))) {
      radioFor(key, settings.runOption(game, key)).checked = true;
    }
  }
}

/** @param {RunGameId} gameId @returns {RunOptions} */
function runOptions(gameId) {
  return {
    speedMode: settings.runOption(gameId, "speedMode") === "forward-lean" ? "forward-lean" : "constant",
    runSeconds: Number(settings.runOption(gameId, "runSeconds")),
    reach: REACH[settings.runOption(gameId, "reach")],
  };
}

/** @param {GameId} gameId @returns {gameId is RunGameId} */
function isRunGame(gameId) {
  return RUN_GAME_IDS.includes(/** @type {RunGameId} */ (gameId));
}

// ---- activities ----

/** @param {"game" | "configuration"} mode */
async function startActivity(mode) {
  const count = ++activityCount;
  const gameId = mode === "game" && GAME_IDS.includes(settings.game) ? settings.game : null;
  stopGame();
  activityScreen.classList.toggle("configuration-mode", !gameId);
  activityScreen.classList.toggle("game-mode", Boolean(gameId));
  showGame(null);
  loadingOverlay.hidden = !gameId;
  gamePanel.setAttribute("aria-busy", String(Boolean(gameId)));
  menuScreen.hidden = true;
  activityScreen.hidden = false;
  // Space pauses a run, so it mustn't also press whichever button kept the focus.
  /** @type {HTMLElement | null} */ (document.activeElement)?.blur();

  const fullscreenRequest = enterFullscreen();
  if (gameId) {
    await nextPaint(); // let the loading message show before the work starts
    const game = (created[gameId] ??= createGame(gameId));
    await game.load?.();
    if (count !== activityCount) return; // back at the menu, or another activity, meanwhile
    showGame(game);
    current = game;
    game.start();
    await nextPaint();
    loadingOverlay.hidden = true;
    gamePanel.setAttribute("aria-busy", "false");
  }
  await fullscreenRequest;
}

/** @param {GameId} gameId */
function createGame(gameId) {
  const game = GAMES[gameId]();
  game.element.hidden = true;
  gamePanel.append(game.element);
  return game;
}

/** Show this game's element alone, or none. @param {Game | null} game */
function showGame(game) {
  for (const other of Object.values(created)) other.element.hidden = other !== game;
}

function stopGame() {
  current?.stop();
  current = null;
}

function showMenu() {
  activityCount += 1;
  stopGame();
  activityScreen.hidden = true;
  menuScreen.hidden = false;
  globalThis.screen.orientation?.unlock?.();
}

// ---- full screen ----

// Starting an activity asks for full screen, but a phone browser may refuse or miss it,
// so the button offers it again. Leaving full screen goes back to the menu (see
// onFullscreenChange), which the Menu button already does, so it only enters.
fullscreenButton.addEventListener("click", () => enterFullscreen());
addEventListener("keydown", (event) => {
  if ((event.key === "f" || event.key === "F") && !activityScreen.hidden) enterFullscreen();
});
document.addEventListener("fullscreenchange", onFullscreenChange);
document.addEventListener("webkitfullscreenchange", onFullscreenChange);

function fullscreenElement() {
  return doc.fullscreenElement ?? doc.webkitFullscreenElement ?? null;
}

function onFullscreenChange() {
  updateFullscreenButton();
  if (!fullscreenElement() && !activityScreen.hidden) showMenu();
}

function updateFullscreenButton() {
  const supported = Boolean(root.requestFullscreen ?? root.webkitRequestFullscreen);
  fullscreenButton.hidden = !supported || Boolean(fullscreenElement());
}

async function enterFullscreen() {
  const request = root.requestFullscreen ?? root.webkitRequestFullscreen;
  if (!request) return;
  try {
    await request.call(root);
    // Some mobile browsers allow full screen but not locking the orientation.
    await /** @type {any} */ (globalThis.screen.orientation)?.lock?.("landscape");
  } catch {
    // The activity remains usable when full screen or the orientation lock is denied.
  }
}

async function exitFullscreen() {
  const exit = doc.exitFullscreen ?? doc.webkitExitFullscreen;
  if (fullscreenElement() && exit) await exit.call(doc);
  globalThis.screen.orientation?.unlock?.();
}

// ---- helpers ----

function nextPaint() {
  return new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
}

/** @param {string} name */
function radios(name) {
  return /** @type {NodeListOf<HTMLInputElement>} */ (document.querySelectorAll(`input[name="${name}"]`));
}

/** @param {string} name @param {string} value */
function radioFor(name, value) {
  return byQuery(`input[name="${name}"][value="${value}"]`, HTMLInputElement);
}

/**
 * @template {Element} [T=HTMLElement]
 * @param {string} selector @param {new () => T} [type] @returns {T}
 */
function byQuery(selector, type) {
  const element = document.querySelector(selector);
  if (!element || (type && !(element instanceof type))) throw new Error(`${selector} missing from the page`);
  return /** @type {T} */ (element);
}
