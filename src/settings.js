const STORAGE_KEY = "oliverius.balancegame";

export function loadCalibration() {
  const calibration = loadStoredSettings().calibration;

  if (
    calibration &&
    Number.isFinite(calibration.x) &&
    Number.isFinite(calibration.y)
  ) {
    return calibration;
  }

  return { x: 0, y: 0 };
}

export function saveCalibration(calibration) {
  saveStoredSettings({ calibration });
}

export function loadSensitivity() {
  const sensitivity = loadStoredSettings().sensitivity;
  return Number.isFinite(sensitivity) ? sensitivity : 1;
}

export function saveSensitivity(sensitivity) {
  saveStoredSettings({ sensitivity });
}

function loadStoredSettings() {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY)) ?? {};
  } catch {
    return {};
  }
}

function saveStoredSettings(changes) {
  try {
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({ ...loadStoredSettings(), ...changes }),
    );
  } catch {
    // The game remains usable if private browsing blocks local storage.
  }
}
