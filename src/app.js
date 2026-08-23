import { BalanceSensorElement } from "./balance-sensor-element.js";
import { CharacterElement } from "./character-element.js";
import { BALANCE_EVENTS } from "./balance-controls.js";
import { Settings } from "./settings.js";

const settings = new Settings("oliverius.balancegame");

const screen = document.querySelector(".screen");
const gamePanel = document.querySelector(".game-panel");
const menuScreen = document.querySelector(".menu-screen");
const characterPicker = document.querySelector(".character-picker");
const startButton = document.querySelector(".start-button");
const menuButton = document.querySelector(".menu-button");
const instructionsButton = document.querySelector(".instructions-button");
const instructionsDialog = document.querySelector(".instructions-dialog");
const closeInstructionsButton = document.querySelector(
  ".close-instructions-button",
);
const sensor = new BalanceSensorElement(settings);

screen.prepend(sensor);
restoreCharacterSelection();
const character = new CharacterElement(selectedCharacterPath());

gamePanel.append(character);
updateBackdrop();

screen.addEventListener(BALANCE_EVENTS.LEFT_RIGHT, (event) => {
  character.leftRight = event.detail.value;
});

screen.addEventListener(BALANCE_EVENTS.FORWARD_BACK, (event) => {
  character.forwardBack = event.detail.value;
});

startButton.addEventListener("click", () => {
  startActivity();
});

document.querySelectorAll('input[name="mode"]').forEach((option) => {
  option.addEventListener("change", updateCharacterPicker);
});

document.querySelectorAll('input[name="character"]').forEach((option) => {
  option.addEventListener("change", () => {
    character.imagePath = selectedCharacterPath();
    updateBackdrop();
    settings.character = option.value;
  });
});

menuButton.addEventListener("click", () => {
  showMenu();
  exitFullscreen();
});

instructionsButton.addEventListener("click", () => {
  instructionsDialog.showModal();
});

closeInstructionsButton.addEventListener("click", () => {
  instructionsDialog.close();
});

instructionsDialog.addEventListener("click", (event) => {
  if (event.target === instructionsDialog) {
    instructionsDialog.close();
  }
});

document.addEventListener("fullscreenchange", () => {
  handleFullscreenChange();
});

document.addEventListener("webkitfullscreenchange", () => {
  handleFullscreenChange();
});

async function startActivity() {
  const selectedMode = document.querySelector('input[name="mode"]:checked');

  screen.classList.toggle("practice-mode", selectedMode.value === "practice");
  screen.classList.toggle("game-mode", selectedMode.value === "game");
  menuScreen.hidden = true;
  screen.hidden = false;

  await enterFullscreen();
}

function showMenu() {
  screen.hidden = true;
  menuScreen.hidden = false;

  if (globalThis.screen.orientation?.unlock) {
    globalThis.screen.orientation.unlock();
  }
}

function updateCharacterPicker() {
  const selectedMode = document.querySelector('input[name="mode"]:checked');
  characterPicker.hidden = selectedMode.value !== "game";
}

function selectedCharacterPath() {
  return `media/characters/${selectedCharacterName()}.png`;
}

function updateBackdrop() {
  const path = `media/backdrops/${selectedCharacterName()}-backdrop.jpg`;
  gamePanel.style.setProperty("--game-backdrop", `url("${path}")`);
}

function selectedCharacterName() {
  return document.querySelector('input[name="character"]:checked').value;
}

function restoreCharacterSelection() {
  const savedCharacter = settings.character;
  const option = document.querySelector(
    `input[name="character"][value="${savedCharacter}"]`,
  );
  option.checked = true;
}

async function enterFullscreen() {
  const root = document.documentElement;
  const requestFullscreen =
    root.requestFullscreen ?? root.webkitRequestFullscreen;

  if (!requestFullscreen) {
    return;
  }

  try {
    await requestFullscreen.call(root);
    await lockLandscape();
  } catch {
    // The activity remains usable when fullscreen or orientation lock is denied.
  }
}

async function exitFullscreen() {
  const fullscreenElement =
    document.fullscreenElement ?? document.webkitFullscreenElement;
  const exit = document.exitFullscreen ?? document.webkitExitFullscreen;

  if (fullscreenElement && exit) {
    await exit.call(document);
  }

  if (globalThis.screen.orientation?.unlock) {
    globalThis.screen.orientation.unlock();
  }
}

async function lockLandscape() {
  if (!globalThis.screen.orientation?.lock) {
    return;
  }

  try {
    await globalThis.screen.orientation.lock("landscape");
  } catch {
    // Some mobile browsers allow fullscreen but not orientation locking.
  }
}

function handleFullscreenChange() {
  const fullscreenElement =
    document.fullscreenElement ?? document.webkitFullscreenElement;

  if (!fullscreenElement && !screen.hidden) {
    showMenu();
  }
}
