import { GameControlsView } from "./views/GameControlsView.js";
import { GAME_CONTROL_EVENTS } from "./GameControls.js";
import { Settings } from "./Settings.js";
import { BalancingGame } from "./games/BalancingGame.js";
import { SkiRunGame } from "./games/SkiRunGame.js";
import { RacingGame } from "./games/RacingGame.js";

const settings = new Settings("oliverius.balancegame");

const screen = document.querySelector(".screen");
const gamePanel = document.querySelector(".game-panel");
const menuScreen = document.querySelector(".menu-screen");
const loadingOverlay = document.querySelector(".loading-overlay");
const characterPicker = document.querySelector(".character-picker");
const speedPicker = document.querySelector(".speed-picker");
const startButton = document.querySelector(".start-button");
const configurationButton = document.querySelector(".configuration-button");
const menuButton = document.querySelector("#return-to-menu");
const instructionsButton = document.querySelector(".instructions-button");
const instructionsDialog = document.querySelector(".instructions-dialog");
const closeInstructionsButton = document.querySelector(
  ".close-instructions-button",
);
const controlsView = new GameControlsView(settings);

screen.prepend(controlsView.element);
controlsView.element.append(menuButton);
gamePanel.prepend(controlsView.configurationElement);
controlsView.connect();
restoreGameSelection();
restoreCharacterSelection();
restoreSpeedModeSelection();
const balancingGame = new BalancingGame(selectedCharacterPath());
const skiRunGame = new SkiRunGame();
const racingGame = new RacingGame();
const games = [balancingGame, skiRunGame, racingGame];
skiRunGame.speedMode = settings.speedModeFor("ski-run");
racingGame.speedMode = settings.speedModeFor("racing");

gamePanel.append(...games.map((game) => game.element));
skiRunGame.connect();
racingGame.connect();
updateBackdrop();

screen.addEventListener(GAME_CONTROL_EVENTS.LEFT_RIGHT, (event) => {
  games.forEach((game) => {
    game.leftRight = event.detail.value;
  });
});

screen.addEventListener(GAME_CONTROL_EVENTS.FORWARD_BACK, (event) => {
  games.forEach((game) => {
    game.forwardBack = event.detail.value;
  });
});

startButton.addEventListener("click", () => {
  startActivity("game");
});

configurationButton.addEventListener("click", () => {
  startActivity("configuration");
});

document.querySelectorAll('input[name="game"]').forEach((option) => {
  option.addEventListener("change", () => {
    settings.game = option.value;
    updateGameOptions();
    restoreSpeedModeSelection();
    updateBackdrop();
  });
});

document.querySelectorAll('input[name="speed-mode"]').forEach((option) => {
  option.addEventListener("change", () => {
    settings.speedMode = option.value;
    if (settings.game === "ski-run") {
      skiRunGame.speedMode = settings.speedMode;
    } else if (settings.game === "racing") {
      racingGame.speedMode = settings.speedMode;
    }
  });
});

document.querySelectorAll('input[name="character"]').forEach((option) => {
  option.addEventListener("change", () => {
    settings.character = option.dataset.character;
    balancingGame.imagePath = selectedCharacterPath();
    updateBackdrop();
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

async function startActivity(mode) {
  const isGame = mode === "game";
  screen.classList.toggle("configuration-mode", mode === "configuration");
  screen.classList.toggle("game-mode", isGame);
  screen.classList.toggle(
    "character-balance-game",
    isGame && settings.game === "character-balance",
  );
  screen.classList.toggle(
    "ski-run-game",
    isGame && settings.game === "ski-run",
  );
  screen.classList.toggle(
    "racing-game",
    isGame && settings.game === "racing",
  );
  skiRunGame.active = false;
  racingGame.active = false;
  loadingOverlay.hidden = !isGame;
  gamePanel.setAttribute("aria-busy", String(isGame));
  menuScreen.hidden = true;
  screen.hidden = false;

  const fullscreenRequest = enterFullscreen();

  if (isGame) {
    await nextPaint();
    await Promise.all(selectedGameAssetPaths().map(loadImage));
    skiRunGame.active = settings.game === "ski-run";
    racingGame.active = settings.game === "racing";
    await nextPaint();
    loadingOverlay.hidden = true;
    gamePanel.setAttribute("aria-busy", "false");
  }

  await fullscreenRequest;
}

function showMenu() {
  skiRunGame.active = false;
  racingGame.active = false;
  screen.hidden = true;
  menuScreen.hidden = false;

  if (globalThis.screen.orientation?.unlock) {
    globalThis.screen.orientation.unlock();
  }
}

function updateGameOptions() {
  characterPicker.hidden = settings.game !== "character-balance";
  speedPicker.hidden = !["ski-run", "racing"].includes(settings.game);
}

function selectedCharacterPath() {
  return settings.selectedCharacter.imagePath;
}

function selectedGameAssetPaths() {
  if (settings.game === "character-balance") {
    return [
      settings.selectedCharacter.backdropPath,
      settings.selectedCharacter.imagePath,
    ];
  }

  return settings.game === "ski-run"
    ? ["media/games/skirun/skier.png"]
    : ["media/games/racing/motorbike.png"];
}

function loadImage(path) {
  return new Promise((resolve) => {
    const image = new Image();
    image.addEventListener("load", resolve, { once: true });
    image.addEventListener("error", resolve, { once: true });
    image.src = path;
  });
}

function nextPaint() {
  return new Promise((resolve) => {
    requestAnimationFrame(() => requestAnimationFrame(resolve));
  });
}

function updateBackdrop() {
  const path =
    settings.game === "character-balance"
      ? `url("${settings.selectedCharacter.backdropPath}")`
      : "none";
  gamePanel.style.setProperty("--game-backdrop", path);
}

function restoreCharacterSelection() {
  const savedCharacter = settings.character;
  const option = document.querySelector(
    `input[name="character"][data-character="${savedCharacter}"]`,
  );
  option.checked = true;
}

function restoreSpeedModeSelection() {
  const option = document.querySelector(
    `input[name="speed-mode"][value="${settings.speedMode}"]`,
  );
  option.checked = true;
}

function restoreGameSelection() {
  const option = document.querySelector(
    `input[name="game"][value="${settings.game}"]`,
  );
  option.checked = true;
  updateGameOptions();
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
