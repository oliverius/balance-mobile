const CONFIGURATION = {
  defaults: {
    calibration: { x: 0, y: 0 },
    sensitivity: 1,
    game: "character-balance",
    character: "claudia",
    speedMode: "forward-lean",
    reverseLeftRight: true,
  },
  games: {
    "character-balance": {
      characters: {
        claudia: {
          id: "claudia",
          imagePath: "media/character-balance/characters/claudia.png",
          backdropPath:
            "media/character-balance/backdrops/claudia-backdrop.jpg",
        },
        taylor: {
          id: "taylor",
          imagePath: "media/character-balance/characters/taylor.png",
          backdropPath:
            "media/character-balance/backdrops/taylor-backdrop.jpg",
        },
        olivia: {
          id: "olivia",
          imagePath: "media/character-balance/characters/olivia.png",
          backdropPath:
            "media/character-balance/backdrops/olivia-backdrop.jpg",
        },
      },
    },
    "ski-run": {},
    racing: {},
  },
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
    const calibration = this.#load().calibration;
    return calibration &&
      Number.isFinite(calibration.x) &&
      Number.isFinite(calibration.y)
      ? calibration
      : { ...CONFIGURATION.defaults.calibration };
  }

  set calibration(value) {
    if (value && Number.isFinite(value.x) && Number.isFinite(value.y)) {
      this.#save({ calibration: value });
    }
  }

  get sensitivity() {
    const value = this.#load().sensitivity;
    return Number.isFinite(value)
      ? value
      : CONFIGURATION.defaults.sensitivity;
  }

  set sensitivity(value) {
    if (Number.isFinite(value)) {
      this.#save({ sensitivity: value });
    }
  }

  get game() {
    const value = this.#load().game;
    return this.#hasGame(value) ? value : CONFIGURATION.defaults.game;
  }

  set game(value) {
    if (this.#hasGame(value)) {
      this.#save({ game: value });
    }
  }

  get character() {
    const value = this.#load().character;
    return this.#hasCharacter(value)
      ? value
      : CONFIGURATION.defaults.character;
  }

  set character(value) {
    if (this.#hasCharacter(value)) {
      this.#save({ character: value });
    }
  }

  get selectedCharacter() {
    return CONFIGURATION.games["character-balance"].characters[this.character];
  }

  get speedMode() {
    const value = this.#load().speedMode;
    return value === "constant" || value === "forward-lean"
      ? value
      : CONFIGURATION.defaults.speedMode;
  }

  set speedMode(value) {
    if (value === "constant" || value === "forward-lean") {
      this.#save({ speedMode: value });
    }
  }

  get reverseLeftRight() {
    const value = this.#load().reverseLeftRight;
    return typeof value === "boolean"
      ? value
      : CONFIGURATION.defaults.reverseLeftRight;
  }

  set reverseLeftRight(value) {
    this.#save({ reverseLeftRight: Boolean(value) });
  }

  #storageKey;
  #storage;

  #hasGame(id) {
    return Object.hasOwn(CONFIGURATION.games, id);
  }

  #hasCharacter(id) {
    return Object.hasOwn(
      CONFIGURATION.games["character-balance"].characters,
      id,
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
}
