// @ts-check

/**
 * What the app remembers, as one JSON object in localStorage. Every getter checks what it
 * reads and falls back to the default, so old or hand-edited data can't break the game,
 * and private browsing (no storage) just means nothing is remembered.
 *
 * @typedef {"character-balance" | "ski-run" | "racing"} GameId
 * @typedef {"ski-run" | "racing"} RunGameId
 * @typedef {"claudia" | "taylor" | "olivia"} CharacterId
 * @typedef {{ id: CharacterId, imagePath: string, backdropPath: string }} Character
 * @typedef {"low" | "medium" | "high"} SensitivityBand
 * @typedef {{ band: SensitivityBand, value: number }} Sensitivity  value 1-10 within the band
 * @typedef {import("./MotionInput.js").HorizontalDirection} HorizontalDirection
 * @typedef {import("./MotionInput.js").Vector} Vector
 * @typedef {{ speedMode: string, runSeconds: string, reach: string }} RunOptionValues
 * @typedef {keyof RunOptionValues} RunOptionKey
 */

/** @type {readonly GameId[]} */
export const GAME_IDS = ["character-balance", "ski-run", "racing"];

/** @type {readonly RunGameId[]} */
export const RUN_GAME_IDS = ["ski-run", "racing"];

/** @type {Record<CharacterId, Character>} */
export const CHARACTERS = {
  claudia: character("claudia"),
  taylor: character("taylor"),
  olivia: character("olivia"),
};

/**
 * The choices Ski Run and Racing offer in the menu (defaults below). Short runs on purpose:
 * the games are simple, and a short run that ends well feels better than a long one that
 * gets boring.
 * @type {Record<RunOptionKey, readonly string[]>}
 */
export const RUN_OPTIONS = {
  speedMode: ["constant", "forward-lean"],
  runSeconds: ["30", "60", "90"],
  reach: ["small", "medium", "large"],
};

/** @type {RunOptionValues} */
const DEFAULT_RUN_OPTIONS = { speedMode: "constant", runSeconds: "60", reach: "medium" };

const DEFAULTS = {
  calibration: { x: 0, y: 0 },
  /** @type {Sensitivity} */
  sensitivity: { band: "medium", value: 5 },
  /** @type {HorizontalDirection} */
  horizontalDirection: "right-left",
  /** @type {GameId} */
  game: "character-balance",
  /** @type {CharacterId} */
  character: "claudia",
};

export class Settings {
  #storageKey;
  #storage;

  /** @param {string} storageKey @param {Pick<Storage, "getItem" | "setItem">} storage */
  constructor(storageKey, storage = localStorage) {
    this.#storageKey = storageKey;
    this.#storage = storage;
  }

  /** @returns {Vector} */
  get calibration() {
    const value = this.#load().motion?.calibration;
    return Number.isFinite(value?.x) && Number.isFinite(value?.y) ? value : { ...DEFAULTS.calibration };
  }

  set calibration(value) {
    if (Number.isFinite(value?.x) && Number.isFinite(value?.y)) this.#saveIn("motion", { calibration: value });
  }

  /** @returns {Sensitivity} */
  get sensitivity() {
    const value = this.#load().motion?.sensitivity;
    return isSensitivity(value) ? value : { ...DEFAULTS.sensitivity };
  }

  set sensitivity(value) {
    if (isSensitivity(value)) this.#saveIn("motion", { sensitivity: { band: value.band, value: value.value } });
  }

  /** @returns {HorizontalDirection} */
  get horizontalSensorDirection() {
    const value = this.#load().motion?.horizontalDirection;
    return value === "left-right" || value === "right-left" ? value : DEFAULTS.horizontalDirection;
  }

  set horizontalSensorDirection(value) {
    if (value === "left-right" || value === "right-left") this.#saveIn("motion", { horizontalDirection: value });
  }

  /** @returns {GameId} */
  get game() {
    const value = this.#load().games?.selected;
    return GAME_IDS.includes(value) ? value : DEFAULTS.game;
  }

  set game(value) {
    if (GAME_IDS.includes(value)) this.#saveIn("games", { selected: value });
  }

  /** @returns {CharacterId} */
  get character() {
    const value = this.#load().games?.["character-balance"]?.character;
    return Object.hasOwn(CHARACTERS, value) ? value : DEFAULTS.character;
  }

  set character(value) {
    if (Object.hasOwn(CHARACTERS, value)) this.#saveGame("character-balance", { character: value });
  }

  get selectedCharacter() {
    return CHARACTERS[this.character];
  }

  /** @param {RunGameId} gameId @param {RunOptionKey} key */
  runOption(gameId, key) {
    const value = this.#load().games?.[gameId]?.[key];
    return RUN_OPTIONS[key].includes(value) ? value : DEFAULT_RUN_OPTIONS[key];
  }

  /** @param {RunGameId} gameId @param {RunOptionKey} key @param {string} value */
  setRunOption(gameId, key, value) {
    if (RUN_OPTIONS[key]?.includes(value)) this.#saveGame(gameId, { [key]: value });
  }

  get muted() {
    return this.#load().muted === true;
  }

  set muted(value) {
    this.#save({ muted: Boolean(value) });
  }

  /** @returns {Record<string, any>} */
  #load() {
    try {
      return JSON.parse(this.#storage.getItem(this.#storageKey) ?? "{}") ?? {};
    } catch {
      return {};
    }
  }

  /** @param {Record<string, unknown>} changes */
  #save(changes) {
    try {
      this.#storage.setItem(this.#storageKey, JSON.stringify({ ...this.#load(), ...changes }));
    } catch {
      // not remembered; still applies for this session
    }
  }

  /** @param {"motion" | "games"} section @param {Record<string, unknown>} changes */
  #saveIn(section, changes) {
    this.#save({ [section]: { ...this.#load()[section], ...changes } });
  }

  /** @param {GameId} gameId @param {Record<string, unknown>} changes */
  #saveGame(gameId, changes) {
    this.#saveIn("games", { [gameId]: { ...this.#load().games?.[gameId], ...changes } });
  }
}

/** @param {CharacterId} id @returns {Character} */
function character(id) {
  return {
    id,
    imagePath: `media/games/character-balance/characters/${id}.png`,
    backdropPath: `media/games/character-balance/backdrops/${id}-backdrop.jpg`,
  };
}

/** @param {any} value @returns {value is Sensitivity} */
function isSensitivity(value) {
  return ["low", "medium", "high"].includes(value?.band) &&
    Number.isInteger(value.value) && value.value >= 1 && value.value <= 10;
}
