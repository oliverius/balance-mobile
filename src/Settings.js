const DEFAULTS = {
  motion: {
    calibration: { x: 0, y: 0 },
    sensitivity: { band: "medium", value: 5 },
    horizontalDirection: "right-left",
  },
  games: {
    selected: "character-balance",
    "character-balance": { character: "claudia" },
    "ski-run": { speedMode: "constant" },
    racing: { speedMode: "constant" },
  },
};

const GAME_CATALOG = {
  "character-balance": {
    characters: {
      claudia: {
        id: "claudia",
        imagePath: "media/games/character-balance/characters/claudia.png",
        backdropPath:
          "media/games/character-balance/backdrops/claudia-backdrop.jpg",
      },
      taylor: {
        id: "taylor",
        imagePath: "media/games/character-balance/characters/taylor.png",
        backdropPath:
          "media/games/character-balance/backdrops/taylor-backdrop.jpg",
      },
      olivia: {
        id: "olivia",
        imagePath: "media/games/character-balance/characters/olivia.png",
        backdropPath:
          "media/games/character-balance/backdrops/olivia-backdrop.jpg",
      },
    },
  },
  "ski-run": {},
  racing: {},
};

export class Settings {
  constructor(storageKey, storage = localStorage) {
    if (!storageKey) {
      throw new TypeError("Settings requires a storage key.");
    }

    this.#storageKey = storageKey;
    this.#storage = storage;
  }

  get calibration() {
    const calibration = this.#load().motion?.calibration;
    return calibration &&
      Number.isFinite(calibration.x) &&
      Number.isFinite(calibration.y)
      ? calibration
      : { ...DEFAULTS.motion.calibration };
  }

  set calibration(value) {
    if (value && Number.isFinite(value.x) && Number.isFinite(value.y)) {
      this.#saveMotionChanges({ calibration: value });
    }
  }

  get sensitivity() {
    const value = this.#load().motion?.sensitivity;

    if (this.#isSensitivity(value)) {
      return value;
    }

    return { ...DEFAULTS.motion.sensitivity };
  }

  set sensitivity(value) {
    if (this.#isSensitivity(value)) {
      this.#saveMotionChanges({
        sensitivity: { band: value.band, value: value.value },
      });
    }
  }

  get game() {
    const value = this.#load().games?.selected;
    return this.#hasGame(value) ? value : DEFAULTS.games.selected;
  }

  set game(value) {
    if (this.#hasGame(value)) {
      this.#saveGameChanges({ selected: value });
    }
  }

  get character() {
    const value = this.#load().games?.["character-balance"]?.character;
    return this.#hasCharacter(value)
      ? value
      : DEFAULTS.games["character-balance"].character;
  }

  set character(value) {
    if (this.#hasCharacter(value)) {
      const games = this.#load().games ?? {};
      this.#saveGameChanges({
        "character-balance": {
          ...games["character-balance"],
          character: value,
        },
      });
    }
  }

  get selectedCharacter() {
    return GAME_CATALOG["character-balance"].characters[this.character];
  }

  get speedMode() {
    return this.speedModeFor(this.game);
  }

  speedModeFor(gameId) {
    const stored = this.#load();
    const value = stored.games?.[gameId]?.speedMode;
    return value === "constant" || value === "forward-lean"
      ? value
      : (DEFAULTS.games[gameId]?.speedMode ?? "constant");
  }

  set speedMode(value) {
    this.setSpeedModeFor(this.game, value);
  }

  setSpeedModeFor(gameId, value) {
    if (value === "constant" || value === "forward-lean") {
      const games = this.#load().games ?? {};
      this.#saveGameChanges({
        [gameId]: { ...games[gameId], speedMode: value },
      });
    }
  }

  get horizontalSensorDirection() {
    const value = this.#load().motion?.horizontalDirection;

    if (value === "left-right" || value === "right-left") {
      return value;
    }

    return DEFAULTS.motion.horizontalDirection;
  }

  set horizontalSensorDirection(value) {
    if (value === "left-right" || value === "right-left") {
      this.#saveMotionChanges({ horizontalDirection: value });
    }
  }

  #storageKey;
  #storage;

  #hasGame(id) {
    return Object.hasOwn(GAME_CATALOG, id);
  }

  #hasCharacter(id) {
    return Object.hasOwn(
      GAME_CATALOG["character-balance"].characters,
      id,
    );
  }

  #isSensitivity(value) {
    return (
      value &&
      ["low", "medium", "high"].includes(value.band) &&
      Number.isInteger(value.value) &&
      value.value >= 1 &&
      value.value <= 10
    );
  }

  #load() {
    try {
      return JSON.parse(this.#storage.getItem(this.#storageKey)) ?? {};
    } catch {
      return {};
    }
  }

  #save(changes) {
    try {
      this.#storage.setItem(
        this.#storageKey,
        JSON.stringify({ ...this.#load(), ...changes }),
      );
    } catch {
      // The game remains usable if private browsing blocks local storage.
    }
  }

  #saveGameChanges(changes) {
    this.#save({ games: { ...(this.#load().games ?? {}), ...changes } });
  }

  #saveMotionChanges(changes) {
    this.#save({ motion: { ...(this.#load().motion ?? {}), ...changes } });
  }
}
