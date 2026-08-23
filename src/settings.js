const CHARACTER_NAMES = new Set(["claudia", "taylor", "olivia"]);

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
      : { x: 0, y: 0 };
  }

  set calibration(value) {
    if (value && Number.isFinite(value.x) && Number.isFinite(value.y)) {
      this.#save({ calibration: value });
    }
  }

  get sensitivity() {
    const value = this.#load().sensitivity;
    return Number.isFinite(value) ? value : 1;
  }

  set sensitivity(value) {
    if (Number.isFinite(value)) {
      this.#save({ sensitivity: value });
    }
  }

  get character() {
    const value = this.#load().character;
    return CHARACTER_NAMES.has(value) ? value : "claudia";
  }

  set character(value) {
    if (CHARACTER_NAMES.has(value)) {
      this.#save({ character: value });
    }
  }

  get reverseLeftRight() {
    const value = this.#load().reverseLeftRight;
    return typeof value === "boolean" ? value : true;
  }

  set reverseLeftRight(value) {
    this.#save({ reverseLeftRight: Boolean(value) });
  }

  #storageKey;
  #storage;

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
