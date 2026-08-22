import "./balance-sensor-element.js";
import "./balance-character-element.js";
import { BALANCE_EVENTS } from "./balance-sensor.js";

const screen = document.querySelector(".screen");
const character = document.querySelector("balance-character");

screen.addEventListener(BALANCE_EVENTS.LEFT_RIGHT, (event) => {
  character.leftRight = event.detail.value;
});

screen.addEventListener(BALANCE_EVENTS.FORWARD_BACK, (event) => {
  character.forwardBack = event.detail.value;
});
