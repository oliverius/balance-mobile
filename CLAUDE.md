# balance-mobile

Balance games for a child with cerebral palsy. A phone lies on a cardboard plate on a physio foam mat, between the player's feet, reads its tilt from the motion sensor, and is cast to a TV. Served from GitHub Pages (`src/` is the site). Its sibling, balance-board (Wii Balance Board, Python server, laptop on HDMI), has the same games; lessons go both ways.

**Browser only.** The audience won't install Python or anything else: no build step, no packages, no server code. Python appears only as a local test server.

## Layout

- `src/`: plain ES modules, `// @ts-check` with terse JSDoc types (the style for all code here).
  - `MotionInput.js`: the sensor as leftRight/forwardBack, with calibration (median of the last 0.5 s, plus a deadband), sensitivity and the left/right direction. Smoothing and the calibration window are measured in time, because phones report at 50-200 Hz.
  - `KeyboardInput.js`: arrow keys, ramp and ease per second (not per frame).
  - `GameControls.js`: **what games read**: sensor plus keys, summed and clamped, with a "change" event at most once a frame. The sum lets a helper nudge with the keys while the child balances.
  - `views/GameControlsView.js`: the balance panel (gauges, sensor button, status) and the Configuration controls (calibrate, direction, sensitivity bands).
  - `Settings.js`: everything remembered, one JSON object in localStorage under `oliverius.balance-mobile`. Getters validate and fall back to defaults.
  - `Sound.js`, `GameRun.js`, `scenery/sky.js`: shared by Ski Run and Racing (synthesized sound, the timed run and HUD, sky and sun). `GameRun.#setState` is the only place that writes the big message; the countdown digit and "Go!" are derived from the phase time.
  - `LeanToContinue.js`: the hands-free "play again" gesture, without DOM so it's unit-tested. Four alternating leans past the threshold, each held 0.3 s, none counted in the first 2 s after the finish, progress reset after 4 s without a lean. Deliberately strict: for a child with cerebral palsy one sweep left and right may be involuntary, and the restart should be the child's decision. The threshold is 75% of the run's reach, the nearest a gate or star is placed.
  - `games/`: one folder per game: `practice/` (a tilting picture, for getting used to the phone, with its images), `ski/` and `racing/` (three.js, each with its 3D characters in their own files).
  - `vendor/three/`: three.js 0.179.1 (MIT), mapped by the import map in `index.html`, so there's no CDN to depend on.
- `app.js` keeps the `GAMES` list. A game is a class with `element`, `start()`, `stop()` and optionally `load()`. It's built the first time it's played and then kept, so an unused 3D game never holds a WebGL renderer. Adding a game: the class, a line in `GAMES`, a radio in `index.html`, and its id in `GAME_IDS` in `Settings.js`.
- `tests/`: `node:test`, no packages: Node imports the modules directly. Keep browser globals out of module top level so this keeps working.

## Input contract and the forwardBack sign

Games read `leftRight` and `forwardBack` from `GameControls`, each in [-1, 1]. +leftRight is right. **A forward lean is negative** (Arrow Up = -1, as in the Gamepad API).

**balance-board is the opposite: there, + is forward.** Flip the sign of forward/back when moving code between the two repositories: "Lean forward to speed up" uses `Math.max(0, -forwardBack)` here.

## Ski Run and Racing

Ported from balance-board, with changes because the phone is the controller and also the screen: no presence signal, so the countdown starts when the game opens, tapping the game (or Space) pauses, resumes and restarts, and after the finish leaning left and right restarts too (`LeanToContinue.js`). The menu's choices (speed mode, how far to lean, run length) are read when a game starts. With "Lean forward to speed up" the run is a distance: `GameRun.update(delta, pace)` advances the clock by `pace` (speed / normal speed), so finish lines and placement that use SPEED × seconds stay right.

## Checks

- `node --test "tests/*.test.js"` (the glob is needed: Node 24 treats a bare folder as a file). The deploy workflow runs it before publishing.
- Typecheck: tsc against `src/jsconfig.json`, 0 errors expected. Install `typescript` and `@types/three@0.179` in a scratch folder (no package.json here) and map `three` to the types with a scratch tsconfig that extends `jsconfig.json`. tsc doesn't catch a `const` used before its line runs (as in `app.js` start-up code), so also load the page.
- Locally: `py -m http.server 8000 --directory src`. Python's server lets browsers cache modules, so reload hard after edits. The sensor needs HTTPS on a phone: test that on the GitHub Pages site.
