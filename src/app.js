const sidewaysMarker = document.querySelector(
  '[data-gauge="sideways"] .marker',
);
const forwardMarker = document.querySelector(
  '[data-gauge="forward"] .marker',
);
const motionButton = document.querySelector("#motion-button");
const status = document.querySelector("#status");

const state = {
  x: 0,
  y: 0,
  keyboardX: 0,
  keyboardY: 0,
};

const pressedKeys = new Set();

function clamp(value, min = -1, max = 1) {
  return Math.min(max, Math.max(min, value));
}

function render() {
  sidewaysMarker.style.transform = `translateX(${state.x * 300}%)`;
  forwardMarker.style.transform = `translateY(${state.y * 300}%)`;
}

function orientationAdjusted(acceleration) {
  const angle = screen.orientation?.angle ?? window.orientation ?? 0;
  const x = acceleration.x ?? 0;
  const y = acceleration.y ?? 0;

  if (angle === 90) {
    return { x: -y, y: x };
  }

  if (angle === 270 || angle === -90) {
    return { x: y, y: -x };
  }

  if (angle === 180) {
    return { x: -x, y: -y };
  }

  return { x, y };
}

function handleMotion(event) {
  const acceleration = event.accelerationIncludingGravity;

  if (!acceleration) {
    return;
  }

  const adjusted = orientationAdjusted(acceleration);

  state.x += (clamp(adjusted.x / 3.5) - state.x) * 0.18;
  state.y += (clamp(adjusted.y / 3.5) - state.y) * 0.18;

  status.textContent = "Motion sensor active";
  render();
}

function startMotion() {
  window.addEventListener("devicemotion", handleMotion, { passive: true });
  motionButton.hidden = true;
  status.textContent = "Waiting for movement…";
}

async function requestMotion() {
  try {
    const permission = await DeviceMotionEvent.requestPermission();

    if (permission === "granted") {
      startMotion();
    } else {
      status.textContent = "Motion access was not allowed";
    }
  } catch {
    status.textContent = "Motion sensor is unavailable";
  }
}

function updateKeyboard() {
  const horizontal =
    Number(pressedKeys.has("ArrowRight")) -
    Number(pressedKeys.has("ArrowLeft"));
  const vertical =
    Number(pressedKeys.has("ArrowDown")) -
    Number(pressedKeys.has("ArrowUp"));

  state.keyboardX = horizontal
    ? clamp(state.keyboardX + horizontal * 0.075)
    : state.keyboardX * 0.955;
  state.keyboardY = vertical
    ? clamp(state.keyboardY + vertical * 0.075)
    : state.keyboardY * 0.955;

  const keyboardIsActive =
    pressedKeys.size ||
    Math.abs(state.keyboardX) > 0.001 ||
    Math.abs(state.keyboardY) > 0.001;

  if (keyboardIsActive) {
    state.x = state.keyboardX;
    state.y = state.keyboardY;
    render();
  }

  requestAnimationFrame(updateKeyboard);
}

window.addEventListener("keydown", (event) => {
  if (!event.key.startsWith("Arrow")) {
    return;
  }

  event.preventDefault();
  pressedKeys.add(event.key);
  status.textContent = "Keyboard simulation active";
});

window.addEventListener("keyup", (event) => {
  pressedKeys.delete(event.key);
});

motionButton.addEventListener("click", requestMotion);

if ("DeviceMotionEvent" in window) {
  if (typeof DeviceMotionEvent.requestPermission === "function") {
    motionButton.hidden = false;
    status.textContent = "Tap to use the motion sensor";
  } else {
    startMotion();
  }
}

render();
requestAnimationFrame(updateKeyboard);
