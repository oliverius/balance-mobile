# Balance Game

[![Open live demo](https://img.shields.io/badge/Open-Live_Demo-4f7c82?style=for-the-badge)](https://oliverius.github.io/balancegame/)

Balance Game is a browser-based collection of three activities intended to help my daughter, who has cerebral palsy, practise her balance through immediate visual feedback.

A mobile phone is placed horizontally at the front of a slightly compressible physio foam board, with the screen cast to a television. When she shifts her weight between her legs, the foam tilts the phone slightly. The game reads that movement from the phone's motion sensor and displays it on the larger screen.

The display is divided into two areas:

- The left third contains left/right and forward/back balance gauges. Red markers show the movement detected by the phone.
- The remaining two thirds show the selected game and respond immediately to the player's movement.

Three games are included:

- **Characters** — balance one of three characters against a colourful backdrop.
- **Ski Run** — steer a skier down a snowy course.
- **Racing** — guide a motorbike along a road.

Ski Run and Racing can move at a constant speed or use a forward lean to control speed. A loading message is displayed while each game prepares its images and graphics.

Arrow keys simulate sensor movement when testing on a desktop computer.

## Adjust the motion controls

Place the phone in its normal resting position, tap **Calibrate**, then release
the phone and hold it still while the centre is measured.

Choose a sensitivity range to suit the amount of tilt produced by the setup:

- **Low** for a platform with larger, more noticeable movement.
- **Medium** for moderate movement.
- **High** for very small movements, such as a firm or lightly compressible
  platform.

The slider provides the full adjustment range within the selected level. Start
gently and increase the sensitivity only as needed.

This is designed as a supervised activity, with an adult close enough to provide support if the player loses balance. It is not a medical device or a replacement for professional advice.

## Run locally

```sh
python -m http.server 8000 --directory src
```

Open <http://localhost:8000> and use the arrow keys to simulate movement. On a phone, allow motion access if prompted. Phone sensor access generally requires the site to be served over HTTPS.

For phone testing, the [live demo](https://oliverius.github.io/balancegame/) is served securely through GitHub Pages.
