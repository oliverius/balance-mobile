// @ts-check
import * as THREE from "three";
import { GameRun } from "../../GameRun.js";
import { skyTexture, sunSprite } from "../../scenery/sky.js";
import { Skier } from "./Skier.js";
import { Wind } from "./wind.js";

/**
 * Downhill skiing: lean left and right to ski through gates, in a timed run (see GameRun).
 * There's nothing to crash into: a missed gate simply doesn't give a star. The 3D skier,
 * alpine scenery, gates, wind and run come from the balance-board repository's version of
 * this game.
 *
 * @typedef {import("../../Sound.js").Sound} Sound
 * @typedef {import("../../GameControls.js").GameControls} GameControls
 * @typedef {{ speedMode: "constant" | "forward-lean", runSeconds: number, reach: number }} RunOptions
 *   reach: how far out the gates are, as a share of a full lean
 * @typedef {{ x: number, judged: boolean, prevZ: number, flags: THREE.Mesh[] }} GateData
 */

const SECTION_LENGTH = 42;
const SECTION_COUNT = 7;
const COURSE_LENGTH = SECTION_LENGTH * SECTION_COUNT;
// Steep enough that the run visibly falls away: with the camera looking down the fall line,
// the slope converges below the far mountains, which is what reads as "downhill".
const DOWNHILL_ANGLE = Math.atan(0.34);
const PISTE_HALF_WIDTH = 14; // smooth snow in the middle; the valley walls rise beyond it
const SPEED = 16; // one gate per section: a gate every ~2.6 s at normal speed
const LEAN_TOP_SPEED = 27; // with "Lean forward to speed up", at a full forward lean
const LANE = 6; // world units the skier moves at full lean
const GATE_HALF_WIDTH = 1.8;
const GATE_HEIGHT = 4.2;
const SKIER_Z = -3; // world z under the skier's feet, where gates are judged
const SKIER_SCALE = 2.5; // the skier is life-size in its own units; this makes it read well on screen

const COLOURS = { horizon: 0xe3f1fa, flag: 0xdf3f4c, collected: 0xf2c14e, missed: 0xc5d3d6, pole: 0x24333b };
const SUN_POSITION = new THREE.Vector3(-60, 18, -200); // inside the camera's far plane (250)
const SNOWFLAKES = 700;
const VALLEY_WIDTH = 200;
const VALLEY_COLUMNS = 50;

export class SkiRunGame {
  #controls;
  #getOptions;
  /** The menu's choices, read when the game starts. @type {RunOptions} */
  #options = { speedMode: "constant", runSeconds: 60, reach: 0.5 };
  #run;
  #wind;
  #root = document.createElement("div");
  #scene = new THREE.Scene();
  #camera = new THREE.PerspectiveCamera(68, 1, 0.1, 250);
  #renderer = new THREE.WebGLRenderer({ antialias: true });
  /** @type {THREE.Group[]} */
  #sections = [];
  #resizeObserver;
  #gateParts = {
    pole: new THREE.CylinderGeometry(0.14, 0.14, GATE_HEIGHT, 8),
    banner: new THREE.BoxGeometry(GATE_HALF_WIDTH * 2 + 0.3, 0.9, 0.12),
    flag: flagGeometry(),
    poleMaterial: new THREE.MeshLambertMaterial({ color: COLOURS.pole }),
    flagMaterial: new THREE.MeshLambertMaterial({ color: COLOURS.flag, side: THREE.DoubleSide }),
    collectedMaterial: new THREE.MeshLambertMaterial({ color: COLOURS.collected, side: THREE.DoubleSide }),
    missedMaterial: new THREE.MeshLambertMaterial({ color: COLOURS.missed, side: THREE.DoubleSide }),
  };

  #skier = new Skier();
  /** @type {THREE.Points | null} */
  #snowfall = null;
  #skierX = 0;
  #skierY = 0;
  #lean = 0;

  #speed = 0;
  #lastTime = 0;
  #gateSide = 1;

  /** @param {GameControls} controls @param {Sound} sound @param {() => RunOptions} options */
  constructor(controls, sound, options) {
    this.#controls = controls;
    this.#getOptions = options;
    const root = this.#root;
    root.className = "ski-run-game-view";
    this.#wind = new Wind(sound);
    this.#renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    this.#renderer.outputColorSpace = THREE.SRGBColorSpace;
    root.prepend(this.#renderer.domElement);
    this.#run = new GameRun(root, sound, {
      seconds: () => this.#options.runSeconds,
      verb: "ski",
      gerund: "skiing",
      leftRight: () => this.#controls.leftRight,
      // The nearest a gate is placed (#placeGate), so it's a lean the player has made all run.
      continueLean: () => this.#options.reach * 0.75,
    });
    this.#run.addEventListener("countdown", () => this.#clearGates());
    this.#run.addEventListener("go", () => {
      for (const section of this.#sections) {
        if (section.userData.coursePosition < -SECTION_LENGTH) this.#placeGate(section);
      }
    });
    this.#run.addEventListener("finish", () => this.#clearGates());

    this.#buildScene();
    this.#resizeObserver = new ResizeObserver(() => this.#resize());
  }

  get element() {
    return this.#root;
  }

  start() {
    this.#options = this.#getOptions();
    this.#resizeObserver.observe(this.#root);
    this.#resize();
    this.#lastTime = 0;
    this.#speed = 0;
    this.#renderer.setAnimationLoop(this.#animate);
    this.#run.start();
  }

  stop() {
    this.#run.stop();
    this.#renderer.setAnimationLoop(null);
    this.#resizeObserver.disconnect();
    this.#wind.set(0);
    this.#clearGates();
  }

  // ---- loop ----

  /** @param {number} time */
  #animate = (time) => {
    const delta = Math.min((time - this.#lastTime) / 1000 || 0, 0.05);
    this.#lastTime = time;

    this.#run.update(delta, this.#speed / SPEED);

    const cruising = this.#options.speedMode === "constant" ? SPEED : Math.max(0, -this.#controls.forwardBack) * LEAN_TOP_SPEED;
    const targetSpeed = this.#run.state === "running" ? cruising : 0;
    this.#speed += (targetSpeed - this.#speed) * Math.min(1, delta * 2);
    const effort = Math.min(1, this.#speed / SPEED);
    this.#wind.set(effort, Math.abs(this.#lean) * effort);

    for (const section of this.#sections) {
      section.userData.coursePosition += this.#speed * delta;
      if (section.userData.coursePosition > SECTION_LENGTH) {
        section.userData.coursePosition -= COURSE_LENGTH;
        this.#populateScenery(section);
        this.#removeGate(section);
        if (this.#run.state === "running" && this.#gateFitsInRun(section)) this.#placeGate(section);
      }
      this.#positionSection(section);
    }

    // The skier carves first and drifts towards the lean; the camera follows a little behind.
    const leftRight = this.#controls.leftRight;
    this.#lean += (leftRight - this.#lean) * Math.min(1, delta * 6);
    this.#skierX += (leftRight * LANE - this.#skierX) * Math.min(1, delta * 3);
    // A little above the exact surface: the snow mesh is coarser than terrainHeight, so skis would dip into it.
    // Glide over the snow rather than following every facet: ease towards the surface height.
    const snowY = this.#snowHeight(this.#skierX, SKIER_Z) + 0.15;
    this.#skierY = this.#skierY === 0 ? snowY : this.#skierY + (snowY - this.#skierY) * Math.min(1, delta * 4);
    this.#skier.position.set(this.#skierX, this.#skierY, SKIER_Z);
    this.#skier.pose(this.#lean, time / 1000, effort);
    this.#camera.position.x += (this.#skierX * 0.8 - this.#camera.position.x) * Math.min(1, delta * 2.5);
    this.#camera.rotation.z += (-this.#lean * 0.05 - this.#camera.rotation.z) * Math.min(1, delta * 4);

    this.#moveSnowfall(delta);
    if (this.#run.state === "running") this.#judgeGates();
    this.#renderer.render(this.#scene, this.#camera);
  };

  #judgeGates() {
    for (const section of this.#sections) {
      const gate = /** @type {THREE.Group | undefined} */ (section.getObjectByName("gate"));
      if (!gate) continue;
      const data = /** @type {GateData} */ (gate.userData);
      const z = section.position.z;
      if (!data.judged && data.prevZ < SKIER_Z && z >= SKIER_Z) {
        data.judged = true;
        const hit = Math.abs(data.x - this.#skierX) <= GATE_HALF_WIDTH;
        for (const flag of data.flags) {
          flag.material = hit ? this.#gateParts.collectedMaterial : this.#gateParts.missedMaterial;
        }
        this.#run.judge(hit);
      }
      data.prevZ = z;
    }
  }

  // ---- gates ----

  /** Would a gate on this freshly recycled section reach the skier before time is up? @param {THREE.Group} section */
  #gateFitsInRun(section) {
    const secondsToReach = (SKIER_Z - section.userData.coursePosition) / SPEED;
    return this.#run.runTime + secondsToReach < this.#run.seconds - 0.5;
  }

  /** @param {THREE.Group} section */
  #placeGate(section) {
    this.#removeGate(section);
    const parts = this.#gateParts;
    // Mostly alternate sides so gates ask for a weight shift; repeat a side now and then.
    if (Math.random() > 0.25) this.#gateSide = -this.#gateSide;
    const side = this.#gateSide;
    const reach = this.#options.reach * (0.75 + Math.random() * 0.25);
    const x = side * reach * LANE;

    // An arch: two poles with a banner across the top, big enough to see from afar.
    const gate = new THREE.Group();
    gate.name = "gate";
    const banner = new THREE.Mesh(parts.banner, parts.flagMaterial);
    banner.position.set(0, GATE_HEIGHT - 0.3, 0);
    gate.add(banner);
    /** @type {THREE.Mesh[]} */
    const flags = [banner];
    for (const poleX of [-GATE_HALF_WIDTH, GATE_HALF_WIDTH]) {
      const pole = new THREE.Mesh(parts.pole, parts.poleMaterial);
      pole.position.set(poleX, GATE_HEIGHT / 2, 0);
      const flag = new THREE.Mesh(parts.flag, parts.flagMaterial);
      flag.position.set(poleX, GATE_HEIGHT - 0.8, 0);
      flag.scale.x = poleX < 0 ? -1 : 1; // pennants point outwards, keeping the opening clear
      gate.add(pole, flag);
      flags.push(flag);
    }
    gate.position.set(x, terrainHeight(x, -section.userData.index * SECTION_LENGTH), 0);
    gate.rotation.x = DOWNHILL_ANGLE; // upright, not tilted with the slope
    /** @type {GateData} */
    const data = { x, judged: false, prevZ: section.position.z, flags };
    gate.userData = data;
    section.add(gate);
  }

  /** @param {THREE.Group} section */
  #removeGate(section) {
    const gate = section.getObjectByName("gate");
    if (gate) section.remove(gate); // geometries and materials are shared, nothing to dispose
  }

  #clearGates() {
    for (const section of this.#sections) this.#removeGate(section);
  }

  // ---- scene ----

  #buildScene() {
    this.#scene.background = skyTexture([[0, "#2f7fd0"], [0.16, "#8cc4ee"], [0.3, "#e3f1fa"], [1, "#e3f1fa"]]);
    this.#scene.fog = new THREE.Fog(COLOURS.horizon, 40, 190);
    // About 7 above the snow, looking down the fall line 7° less steeply than the slope:
    // the run then converges a little below the top third of the screen, with the mountains beyond and
    // above it. (Steeper than the slope makes the ground seem to rise; much flatter, it looks flat.)
    const cameraY = 13 * Math.tan(DOWNHILL_ANGLE) + 7;
    const pitch = DOWNHILL_ANGLE - THREE.MathUtils.degToRad(7);
    this.#camera.position.set(0, cameraY, 13);
    this.#camera.lookAt(0, cameraY - 65 * Math.tan(pitch), -52);

    // Light from the visible sun; a bluish sky light gives the snow its cool shadows.
    this.#scene.add(new THREE.AmbientLight(0xffffff, 0.5));
    this.#scene.add(new THREE.HemisphereLight(0xffffff, 0xaec6de, 1.7));
    const sunlight = new THREE.DirectionalLight(0xfff1d6, 1.6);
    sunlight.position.copy(SUN_POSITION);
    this.#scene.add(sunlight);
    this.#scene.add(sunSprite(SUN_POSITION, 48));
    this.#createMountains();
    this.#createSnowfall();

    this.#skier.scale.setScalar(SKIER_SCALE);
    this.#skier.rotation.x = -DOWNHILL_ANGLE; // skis along the slope
    const shadow = new THREE.Mesh(
      new THREE.CircleGeometry(1, 20),
      new THREE.MeshBasicMaterial({ color: 0x5d7f99, transparent: true, opacity: 0.22, depthWrite: false }),
    );
    shadow.rotation.x = -Math.PI / 2;
    shadow.scale.set(0.4, 0.95, 1);
    shadow.position.y = 0.02;
    this.#skier.add(shadow);
    this.#scene.add(this.#skier);

    for (let index = 0; index < SECTION_COUNT; index += 1) {
      const section = this.#createSection(index);
      section.userData.index = index;
      section.userData.coursePosition = -index * SECTION_LENGTH;
      section.rotation.x = -DOWNHILL_ANGLE;
      this.#positionSection(section);
      this.#sections.push(section);
      this.#scene.add(section);
    }
  }

  /** @param {number} index */
  #createSection(index) {
    const section = new THREE.Group();
    section.userData.index = index; // #populateScenery needs it
    /** @type {THREE.BufferGeometry} */
    // Wide enough to fill the screen: the run is the bottom of a valley whose sides rise
    // (see terrainHeight), not a strip with visible edges.
    let geometry = new THREE.PlaneGeometry(VALLEY_WIDTH, SECTION_LENGTH, VALLEY_COLUMNS, 16);
    /** @type {number[]} */
    const indices = [];
    const rowLength = VALLEY_COLUMNS + 1;
    for (let row = 0; row < 16; row += 1) {
      for (let column = 0; column < VALLEY_COLUMNS; column += 1) {
        const topLeft = column + row * rowLength;
        const bottomLeft = topLeft + rowLength;
        const bottomRight = bottomLeft + 1;
        const topRight = topLeft + 1;
        if ((row + column) % 2 === 0) {
          indices.push(topLeft, bottomLeft, topRight, bottomLeft, bottomRight, topRight);
        } else {
          indices.push(topLeft, bottomLeft, bottomRight, topLeft, bottomRight, topRight);
        }
      }
    }
    geometry.setIndex(indices);
    geometry.rotateX(-Math.PI / 2);

    const positions = geometry.attributes.position;
    for (let vertex = 0; vertex < positions.count; vertex += 1) {
      const courseZ = positions.getZ(vertex) - index * SECTION_LENGTH;
      positions.setY(vertex, terrainHeight(positions.getX(vertex), courseZ));
    }

    // Non-indexed geometry gives every triangle its own normal, allowing the
    // lighting to reveal the facets without painting a pattern onto the snow.
    geometry = geometry.toNonIndexed();
    geometry.computeVertexNormals();
    const snow = new THREE.MeshLambertMaterial({ color: 0xf8fbfd, flatShading: true });
    section.add(new THREE.Mesh(geometry, snow));
    this.#populateScenery(section);
    return section;
  }

  /** @param {THREE.Group} section */
  #populateScenery(section) {
    // Geometries and materials are shared (see #parts), so old scenery just goes.
    const oldScenery = section.getObjectByName("scenery");
    if (oldScenery) section.remove(oldScenery);

    const scenery = new THREE.Group();
    scenery.name = "scenery";
    const offset = section.userData.index * SECTION_LENGTH;
    /** @param {THREE.Object3D} object @param {number} x @param {number} z @param {number} sink */
    const place = (object, x, z, sink = 0) => {
      object.position.set(x, terrainHeight(x, z - offset) - sink, z);
      object.rotation.x = DOWNHILL_ANGLE; // the section is tilted with the slope; things stand upright
      scenery.add(object);
    };
    const z = () => (Math.random() - 0.5) * (SECTION_LENGTH - 3);
    const side = (/** @type {number} */ i) => (i % 2 ? 1 : -1);

    // Trees thick near the run and thinning out up the valley sides.
    for (let i = 0; i < 24; i += 1) place(this.#fir(), side(i) * (PISTE_HALF_WIDTH + 2 + Math.random() ** 1.6 * 70), z(), 0.15);
    for (let i = 0; i < 3; i += 1) place(this.#rock(), side(i) * (PISTE_HALF_WIDTH + Math.random() * 8), z(), 0.25);
    // Orange piste markers along both edges of the run
    for (const x of [-PISTE_HALF_WIDTH + 2, PISTE_HALF_WIDTH - 2]) place(this.#marker(), x, -SECTION_LENGTH / 4 + Math.random() * 2);
    section.add(scenery);
  }

  #parts = {
    trunk: new THREE.CylinderGeometry(0.12, 0.18, 1, 6),
    tier: tierGeometry(),
    rock: new THREE.DodecahedronGeometry(0.7, 0),
    pole: new THREE.CylinderGeometry(0.05, 0.05, 1.6, 6),
    band: new THREE.CylinderGeometry(0.055, 0.055, 0.25, 6),
    trunkMaterial: new THREE.MeshLambertMaterial({ color: 0x6b4935, flatShading: true }),
    // Three tree greens, each in four shades (bottom tier darkest), so the tiers read as separate ledges.
    needles: [0x4a7651, 0x55835a, 0x416b4a].map((color) => [0, 1, 2, 3].map((tier) =>
      new THREE.MeshLambertMaterial({ color: new THREE.Color(color).offsetHSL(0, 0, tier * 0.035), flatShading: true }))),
    rockMaterial: new THREE.MeshLambertMaterial({ color: 0x7d8794, flatShading: true }),
    orange: new THREE.MeshLambertMaterial({ color: 0xf08a24 }),
    black: new THREE.MeshLambertMaterial({ color: 0x24333b }),
  };

  /** A fir of four overlapping tiers with drooping, uneven edges, tallest and pointiest on top. */
  #fir() {
    const parts = this.#parts;
    const tree = new THREE.Group();
    const height = 3.2 + Math.random() * 3.4;
    const width = height * (0.3 + Math.random() * 0.05);
    const needles = parts.needles[Math.floor(Math.random() * parts.needles.length)];
    const trunk = new THREE.Mesh(parts.trunk, parts.trunkMaterial);
    trunk.scale.set(1.2, height * 0.22, 1.2);
    trunk.position.y = height * 0.11;
    tree.add(trunk);
    for (let tier = 0; tier < 4; tier += 1) {
      const radius = width * (1 - tier * 0.2);
      const tierHeight = height * (tier === 3 ? 0.42 : 0.26);
      const base = height * (0.16 + tier * 0.17);
      const green = new THREE.Mesh(parts.tier, needles[tier]);
      green.scale.set(radius, tierHeight, radius);
      green.position.y = base + tierHeight / 2;
      green.rotation.y = tier * 0.7; // so the uneven edges don't line up
      tree.add(green);
    }
    tree.rotation.y = Math.random() * Math.PI;
    return tree;
  }


  #rock() {
    const rock = new THREE.Mesh(this.#parts.rock, this.#parts.rockMaterial);
    rock.scale.set(1 + Math.random() * 0.8, 0.6 + Math.random() * 0.4, 1 + Math.random() * 0.6);
    rock.rotation.set(Math.random(), Math.random() * Math.PI, Math.random() * 0.3);
    return rock;
  }

  #marker() {
    const marker = new THREE.Group();
    const pole = new THREE.Mesh(this.#parts.pole, this.#parts.orange);
    pole.position.y = 0.8;
    marker.add(pole);
    const band = new THREE.Mesh(this.#parts.band, this.#parts.black);
    band.position.y = 1.35;
    marker.add(band);
    return marker;
  }

  /**
   * Snow-capped peaks on the horizon, below and beyond the end of the run. Unlit: the sun is
   * in front of them, so lit they showed a dark shaded band. Instead they're painted the way far
   * mountains look, pale blue fading into the haze at the base, with a slight tone per face.
   */
  #createMountains() {
    const haze = new THREE.Color(COLOURS.horizon);
    const material = new THREE.MeshBasicMaterial({ vertexColors: true, fog: false });
    for (const [distance, rockColour, height] of [[238, 0xb4c6da, 120], [215, 0xa9bdd3, 88]]) {
      const rock = new THREE.Color(rockColour);
      for (let x = -220; x < 220; x += 30 + Math.random() * 30) {
        const h = height * (0.6 + Math.random() * 0.5);
        const radius = h * (0.75 + Math.random() * 0.3);
        const mountain = new THREE.Mesh(mountainGeometry(radius, h, rock, haze), material);
        // Base below the far end of the slope (which drops by tan(angle) per unit).
        mountain.position.set(x, h / 2 - distance * Math.tan(DOWNHILL_ANGLE) - 18, -distance - Math.random() * 8);
        mountain.rotation.y = Math.random() * Math.PI;
        this.#scene.add(mountain);
      }
    }
  }


  /** Gentle falling snow in a box in front of the camera; it streams past with the speed. */
  #createSnowfall() {
    const positions = new Float32Array(SNOWFLAKES * 3);
    for (let i = 0; i < SNOWFLAKES; i += 1) {
      positions[i * 3] = (Math.random() - 0.5) * 50;
      positions[i * 3 + 1] = (Math.random() - 0.5) * 30;
      positions[i * 3 + 2] = -Math.random() * 60;
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    const material = new THREE.PointsMaterial({
      map: flakeTexture(), color: 0xffffff, size: 0.22, transparent: true, opacity: 0.9, depthWrite: false, fog: false,
    });
    this.#snowfall = new THREE.Points(geometry, material);
    this.#camera.add(this.#snowfall); // in camera space, so it always fills the view
    this.#scene.add(this.#camera);
  }

  /** @param {number} delta */
  #moveSnowfall(delta) {
    if (!this.#snowfall) return;
    const positions = /** @type {THREE.BufferAttribute} */ (this.#snowfall.geometry.getAttribute("position"));
    const array = /** @type {Float32Array} */ (positions.array);
    const time = this.#lastTime / 1000;
    for (let i = 0; i < SNOWFLAKES; i += 1) {
      let y = array[i * 3 + 1] - delta * 1.6;
      let z = array[i * 3 + 2] + delta * this.#speed;
      array[i * 3] += Math.sin(time + i) * delta * 0.3;
      if (y < -15) y += 30;
      if (z > 0) z -= 60;
      array[i * 3 + 1] = y;
      array[i * 3 + 2] = z;
    }
    positions.needsUpdate = true;
  }


  /** @param {THREE.Group} section */
  #positionSection(section) {
    const distance = section.userData.coursePosition;
    section.position.y = distance * Math.sin(DOWNHILL_ANGLE);
    section.position.z = distance * Math.cos(DOWNHILL_ANGLE);
  }

  /** World height of the snow at (x, z), bumps included, so the skier stands on it. @param {number} x @param {number} z */
  #snowHeight(x, z) {
    const along = z / Math.cos(DOWNHILL_ANGLE); // distance along the slope
    for (const section of this.#sections) {
      const local = along - section.userData.coursePosition;
      if (Math.abs(local) <= SECTION_LENGTH / 2) {
        const bump = terrainHeight(x, local - section.userData.index * SECTION_LENGTH);
        return along * Math.sin(DOWNHILL_ANGLE) + bump * Math.cos(DOWNHILL_ANGLE);
      }
    }
    return z * Math.tan(DOWNHILL_ANGLE);
  }

  #resize() {
    const width = this.#root.clientWidth;
    const height = this.#root.clientHeight;
    if (!width || !height) return;
    this.#camera.aspect = width / height;
    this.#camera.updateProjectionMatrix();
    this.#renderer.setSize(width, height, false);
  }
}

/**
 * Snow surface height; gates use it to stand on the snow.
 * @param {number} x @param {number} courseZ
 */
function terrainHeight(x, courseZ) {
  const coursePhase = (courseZ / COURSE_LENGTH) * Math.PI * 2;
  // A smooth piste between walls that rise more and more steeply: from the camera the walls
  // converge towards the far end of the run.
  // softplus: ~0 on the piste and |x| - PISTE_HALF_WIDTH beyond it, with a rounded join
  // instead of a crease where the walls start.
  const wall = 5 * Math.log1p(Math.exp((Math.abs(x) - PISTE_HALF_WIDTH) / 5));
  const valley = wall * 0.32 + wall * wall * 0.004;
  // Gentle undulation on the piste (so the skier doesn't bob), rougher snow up the walls.
  const roughness = 0.2 + 0.8 * Math.min(1, wall / 10);
  return (
    valley +
    roughness * (
      Math.sin(coursePhase * 7 + x * 0.22) * 0.5 +
      Math.cos(coursePhase * 11 - x * 0.36) * 0.32 +
      Math.sin(coursePhase * 3 + x * 0.7) * 0.19 +
      Math.sin(coursePhase * 19 + x * 1.15) * 0.28 +
      Math.cos(coursePhase * 23 - x * 1.45) * 0.18
    )
  );
}

/** A triangular pennant hanging off the top of a pole, pointing +x. */
function flagGeometry() {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute([0, 0, 0, 1.3, -0.45, 0, 0, -0.9, 0], 3));
  geometry.computeVertexNormals();
  return geometry;
}

/** A soft round dot, so snowflakes aren't squares. */
function flakeTexture() {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 32;
  const context = /** @type {CanvasRenderingContext2D} */ (canvas.getContext("2d"));
  const gradient = context.createRadialGradient(16, 16, 0, 16, 16, 16);
  gradient.addColorStop(0, "rgba(255, 255, 255, 1)");
  gradient.addColorStop(0.5, "rgba(255, 255, 255, 0.8)");
  gradient.addColorStop(1, "rgba(255, 255, 255, 0)");
  context.fillStyle = gradient;
  context.fillRect(0, 0, 32, 32);
  return new THREE.CanvasTexture(canvas);
}

/**
 * A faceted cone coloured per face: haze at the base, rock above, snow on the top 45%.
 * @param {number} radius @param {number} height @param {THREE.Color} rock @param {THREE.Color} haze
 */
function mountainGeometry(radius, height, rock, haze) {
  const geometry = new THREE.ConeGeometry(radius, height, 7, 3).toNonIndexed();
  const position = geometry.getAttribute("position");
  const colours = new Float32Array(position.count * 3);
  const snow = new THREE.Color(0xf7fafc);
  const colour = new THREE.Color();
  for (let face = 0; face < position.count; face += 3) {
    let y = 0;
    for (let v = 0; v < 3; v += 1) y += position.getY(face + v) / 3;
    const up = y / height + 0.5; // 0 at the base, 1 at the peak
    if (up > 0.55) colour.copy(snow);
    else colour.copy(haze).lerp(rock, Math.min(1, up / 0.35));
    colour.offsetHSL(0, 0, (Math.random() - 0.5) * 0.05);
    for (let v = 0; v < 3; v += 1) colour.toArray(colours, (face + v) * 3);
  }
  geometry.setAttribute("color", new THREE.BufferAttribute(colours, 3));
  return geometry;
}

/** A unit cone whose rim droops unevenly, like the tiers of a low-poly fir. */
function tierGeometry() {
  // Two height segments: the lower band droops more steeply, so it shades darker and marks the edge.
  const geometry = new THREE.ConeGeometry(1, 1, 9, 2, true);
  const position = geometry.getAttribute("position");
  for (let i = 0; i < position.count; i += 1) {
    if (position.getY(i) > -0.5 + 1e-6) continue; // only the rim
    const angle = Math.atan2(position.getZ(i), position.getX(i));
    const droop = 0.2 + 0.08 * Math.sin(angle * 3) + 0.05 * Math.cos(angle * 5);
    position.setY(i, -0.5 - droop);
    position.setX(i, position.getX(i) * 0.92);
    position.setZ(i, position.getZ(i) * 0.92);
  }
  const faceted = geometry.toNonIndexed();
  faceted.computeVertexNormals();
  return faceted;
}
