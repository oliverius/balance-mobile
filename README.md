# Balance Mobile

[![Open live demo](https://img.shields.io/badge/Open-Live_Demo-4f7c82?style=for-the-badge)](https://oliverius.github.io/balance-mobile/)

Balance Mobile is a browser-based collection of three activities intended to help my daughter, who has cerebral palsy, practise her balance through immediate visual feedback.

A mobile phone lies flat on a sheet of thick, rigid cardboard on top of a physio foam mat, between her feet, with the screen cast to a television. The foam on its own only dents under each foot, so a phone lying on it barely moves; the cardboard turns that into a tilt of a few degrees when she shifts her weight between her legs. The game reads that movement from the phone's motion sensor and displays it on the larger screen.

The display is divided into two areas:

- The left third contains left/right and forward/back balance gauges. Red markers show the movement detected by the phone.
- The remaining two thirds show the selected game and respond immediately to the player's movement.

Three games are included:

- **Practice** — get used to balancing on the phone: one of three characters tilts with you against a colourful backdrop.
- **Ski Run** — steer a 3D skier down an alpine valley and through gates.
- **Racing** — ride a 3D motorbike along a coast road and pick up stars.

Ski Run and Racing are timed runs: a 3-2-1 countdown, a time bar, a star for every gate or star reached, and a score at the finish (a finish arch in Racing). Nothing can be crashed into; a missed gate or star simply gives no point. Sounds are synthesized in the browser (chimes, countdown, fanfare, and wind on the ski run), and the 🔊 button or the M key turns them off.

In the menu, each of the two games has its own choices, which are remembered:

- **Movement** — constant speed, or lean forward to speed up. With a forward lean the run lasts a distance rather than a time, so it only moves on while the player leans.
- **How far to lean** — small, medium or big: how far out the gates and stars are placed.
- **Run length** — 30, 60 or 90 seconds.

Tap the game (or press Space) to pause and resume. After the finish, the player goes again hands-free by leaning left and right, alternating, four times (arrows over the game fill up as they lean). Each lean has to be held briefly, and progress starts over if the next lean doesn't come within a few seconds, so an involuntary movement doesn't restart the game. Tapping or Space also goes again. A loading message is displayed while each game prepares its images and graphics.

Arrow keys simulate sensor movement when testing on a desktop computer. They add to the sensor rather than replacing it, so a helper with a keyboard can nudge the game while the player balances.

Everything runs in the browser with nothing to install. [three.js](https://threejs.org/) (MIT) is included in `src/vendor/three`, so the games don't depend on a CDN.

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

This is designed as a supervised activity, with an adult close enough to provide support if the player loses balance. It is not a medical device or a replacement for professional advice. Play safely and at your own risk.

## Run locally

```sh
python -m http.server 8000 --directory src
```

Open <http://localhost:8000> and use the arrow keys to simulate movement. On a phone, allow motion access if prompted. Phone sensor access generally requires the site to be served over HTTPS.

For phone testing, the [live demo](https://oliverius.github.io/balance-mobile/) is served securely through GitHub Pages.

## Tests

```sh
node --test "tests/*.test.js"
```

The tests cover the motion and keyboard input and the saved settings. They need Node but nothing else, and the deploy to GitHub Pages runs them first.
