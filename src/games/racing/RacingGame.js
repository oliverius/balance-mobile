// @ts-check
import * as THREE from "three";
import { GameRun } from "../../GameRun.js";
import { skyTexture, sunSprite } from "../../scenery/sky.js";
import { Motorbike } from "./Motorbike.js";
import { Rider } from "./Rider.js";

/**
 * Motorbike racing: lean left and right to ride along the coast road and pick up stars,
 * in a timed run (see GameRun) that ends under a finish banner. Nothing to crash into: a
 * missed star just isn't collected. The 3D bike, rider, scenery, stars and run come from
 * the balance-board repository's version of this game.
 *
 * @typedef {import("../../Sound.js").Sound} Sound
 * @typedef {import("../../GameControls.js").GameControls} GameControls
 * @typedef {{ speedMode: "constant" | "forward-lean", runSeconds: number, reach: number }} RunOptions
 *   reach: how far out the stars are, as a share of a full lean
 * @typedef {{ x: number, judged: boolean, star: THREE.Mesh }} StarData
 */

const SECTION_LENGTH = 42;
const SECTION_COUNT = 7;
const COURSE_LENGTH = SECTION_LENGTH * SECTION_COUNT;
const SPEED = 20; // normal speed: always with "Constant speed", at about 60% of a full forward lean otherwise
const LEAN_TOP_SPEED = 34; // with "Lean forward to speed up", at a full forward lean
const LANE = 4; // world units the bike moves at full lean
const LAND_EDGE = 21; // the road is 24 wide; beach to the left, meadow to the right, out to here
const COLOURS = { horizon: 0xcfe9f5, sea: 0x2fb3c6, sand: 0xf1dca6, grass: 0x6bb35c };
const BIKE_SCALE = 2.4; // the bike is life-size in its own units; this makes it read well on screen
const BIKE_Z = 1;
const MAX_LEAN = 0.45; // radians the bike tips over at full lean
const SUN_POSITION = new THREE.Vector3(-125, 62, -225); // inside the camera's far plane (250)
const STAR_HEIGHT = 2.2;
const STAR_CATCH = 1.3; // how far (sideways) from the bike a star still counts as collected
const FINISH_VISIBLE = 220; // how far ahead the finish banner appears

export class RacingGame {
  #controls;
  #getOptions;
  /** The menu's choices, read when the game starts. @type {RunOptions} */
  #options = { speedMode: "constant", runSeconds: 60, reach: 0.5 };
  #run;
  #root = document.createElement("div");
  #scene = new THREE.Scene();
  #camera = new THREE.PerspectiveCamera(58, 1, 0.1, 250);
  #renderer = new THREE.WebGLRenderer({ antialias: true });
  /** @type {THREE.Group[]} */
  #sections = [];
  #resizeObserver;
  #bike = new Motorbike();
  #rider = new Rider(this.#bike.grips, this.#bike.pegs);
  #shadow;
  #lean = 0;
  #bikeX = 0;
  /** @type {THREE.Group[]} */
  #clouds = [];
  #speed = 0;
  #lastTime = 0;
  #starSide = 1;
  #finish = finishBanner();
  #starParts = {
    star: starGeometry(),
    shadow: new THREE.CircleGeometry(1, 16),
    gold: new THREE.MeshLambertMaterial({ color: 0xf5c518, emissive: 0x7a5200, flatShading: true }),
    missed: new THREE.MeshLambertMaterial({ color: 0xc5d3d6, flatShading: true }),
    shadowMaterial: new THREE.MeshBasicMaterial({ color: 0x1d2226, transparent: true, opacity: 0.16, depthWrite: false }),
  };

  /** @param {GameControls} controls @param {Sound} sound @param {() => RunOptions} options */
  constructor(controls, sound, options) {
    this.#controls = controls;
    this.#getOptions = options;
    const root = this.#root;
    root.className = "racing-game-view";
    this.#renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    this.#renderer.outputColorSpace = THREE.SRGBColorSpace;
    root.prepend(this.#renderer.domElement);
    this.#run = new GameRun(root, sound, {
      seconds: () => this.#options.runSeconds,
      verb: "ride",
      gerund: "riding",
      leftRight: () => this.#controls.leftRight,
      // The nearest a star is placed (#placeStar), so it's a lean the player has made all run.
      continueLean: () => this.#options.reach * 0.75,
    });
    this.#run.addEventListener("countdown", () => {
      this.#clearStars();
      this.#finish.visible = false;
    });
    this.#run.addEventListener("go", () => {
      for (const section of this.#sections) {
        if (section.position.z < BIKE_Z - SECTION_LENGTH) this.#placeStar(section);
      }
    });
    this.#run.addEventListener("finish", () => this.#clearStars());

    this.#scene.background = skyTexture([[0, "#2a7fd4"], [0.3, "#7cc0ee"], [0.42, "#cfe9f5"], [1, "#cfe9f5"]]);
    this.#scene.fog = new THREE.Fog(COLOURS.horizon, 70, 230);
    this.#camera.position.set(0, 5.5, 13);
    this.#camera.lookAt(0, 0, -30);
    // The light comes from the sun you can see, ahead and to the left, so the bike and rider
    // are lit from the front; the sky light keeps their backs from going dark.
    this.#scene.add(new THREE.HemisphereLight(0xfff1dc, 0x7d8ea6, 3));
    const sunlight = new THREE.DirectionalLight(0xfff0c8, 2.6);
    sunlight.position.copy(SUN_POSITION);
    this.#scene.add(sunlight);
    this.#createBackdrop();

    this.#bike.add(this.#rider);
    this.#bike.scale.setScalar(BIKE_SCALE);
    this.#bike.position.z = BIKE_Z;
    this.#scene.add(this.#bike);
    this.#shadow = new THREE.Mesh(
      new THREE.CircleGeometry(1, 20),
      new THREE.MeshBasicMaterial({ color: 0x1d2226, transparent: true, opacity: 0.18, depthWrite: false }),
    );
    this.#shadow.rotation.x = -Math.PI / 2;
    this.#shadow.scale.set(0.3 * BIKE_SCALE, 0.95 * BIKE_SCALE, 1);
    this.#shadow.position.set(0, 0.07, BIKE_Z);
    this.#scene.add(this.#shadow);
    this.#createClouds();
    this.#finish.visible = false;
    this.#scene.add(this.#finish);

    for (let index = 0; index < SECTION_COUNT; index += 1) {
      const section = this.#createSection();
      section.position.z = -index * SECTION_LENGTH;
      this.#sections.push(section);
      this.#scene.add(section);
    }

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
    this.#clearStars();
    this.#finish.visible = false;
  }

  /** @param {number} time */
  #animate = (time) => {
    const delta = Math.min((time - this.#lastTime) / 1000 || 0, 0.05);
    this.#lastTime = time;

    this.#run.update(delta, this.#speed / SPEED);
    const running = this.#run.state === "running";
    const cruising = this.#options.speedMode === "constant" ? SPEED : Math.max(0, -this.#controls.forwardBack) * LEAN_TOP_SPEED;
    // After the finish the bike coasts to a stop (about 25 units), so it rolls on under the
    // banner rather than parking beneath it.
    const braking = this.#run.state === "finished" ? 0.8 : 3;
    this.#speed += ((running ? cruising : 0) - this.#speed) * Math.min(1, delta * braking);
    for (const section of this.#sections) {
      section.position.z += this.#speed * delta;
      if (section.position.z > SECTION_LENGTH) {
        section.position.z -= COURSE_LENGTH;
        this.#populateSection(section);
        this.#removeStar(section);
        if (running && this.#starFitsInRun(section)) this.#placeStar(section);
      }
    }
    this.#moveFinish(delta);

    // The bike leans first and drifts towards the lean; the camera follows a little behind.
    const leftRight = this.#controls.leftRight;
    this.#lean += (leftRight - this.#lean) * Math.min(1, delta * 6);
    this.#bikeX += (leftRight * LANE - this.#bikeX) * Math.min(1, delta * 3);
    this.#bike.position.x = this.#bikeX;
    this.#bike.rotation.z = -this.#lean * MAX_LEAN;
    this.#bike.roll((this.#speed * delta) / BIKE_SCALE);
    this.#rider.lean(this.#lean);
    this.#shadow.position.x = this.#bikeX + this.#lean * 0.5;
    this.#camera.position.x += (this.#bikeX * 0.8 - this.#camera.position.x) * Math.min(1, delta * 2.5);
    this.#camera.rotation.z += (-this.#lean * 0.05 - this.#camera.rotation.z) * Math.min(1, delta * 4);
    for (const cloud of this.#clouds) {
      cloud.position.x += delta * 1.2;
      if (cloud.position.x > 120) cloud.position.x -= 240;
    }
    this.#spinStars(delta, running);
    this.#renderer.render(this.#scene, this.#camera);
  };

  // ---- stars and the finish ----

  /** Would a star on this freshly recycled section reach the bike well before the finish? @param {THREE.Group} section */
  #starFitsInRun(section) {
    const secondsToReach = (BIKE_Z - section.position.z) / SPEED;
    return this.#run.runTime + secondsToReach < this.#run.seconds - 2;
  }

  /** @param {THREE.Group} section */
  #placeStar(section) {
    this.#removeStar(section);
    const parts = this.#starParts;
    // Mostly alternate sides so stars ask for a weight shift; repeat a side now and then.
    if (Math.random() > 0.25) this.#starSide = -this.#starSide;
    const reach = this.#options.reach * (0.75 + Math.random() * 0.25);
    const x = this.#starSide * reach * LANE;

    const holder = new THREE.Group();
    holder.name = "star";
    holder.position.x = x;
    const star = new THREE.Mesh(parts.star, parts.gold);
    star.position.y = STAR_HEIGHT;
    star.scale.setScalar(1.35);
    star.rotation.y = Math.random() * Math.PI;
    const shadow = new THREE.Mesh(parts.shadow, parts.shadowMaterial);
    shadow.rotation.x = -Math.PI / 2;
    shadow.position.y = 0.07;
    holder.add(star, shadow);
    /** @type {StarData} */
    const data = { x, judged: false, star };
    holder.userData = data;
    section.add(holder);
  }

  /** @param {THREE.Group} section */
  #removeStar(section) {
    const star = section.getObjectByName("star");
    if (star) section.remove(star); // geometries and materials are shared
  }

  #clearStars() {
    for (const section of this.#sections) this.#removeStar(section);
  }

  /** Spin the stars, and judge each one as it reaches the bike. @param {number} delta @param {boolean} running */
  #spinStars(delta, running) {
    for (const section of this.#sections) {
      const holder = section.getObjectByName("star");
      if (!holder) continue;
      const data = /** @type {StarData} */ (holder.userData);
      data.star.rotation.y += delta * 2.5;
      data.star.position.y = STAR_HEIGHT + Math.sin(data.star.rotation.y * 1.3) * 0.15;
      if (running && !data.judged && section.position.z >= BIKE_Z) {
        data.judged = true;
        const hit = Math.abs(data.x - this.#bikeX) <= STAR_CATCH;
        this.#run.judge(hit);
        if (hit) section.remove(holder);
        else data.star.material = this.#starParts.missed;
      }
    }
  }

  /** The banner reaches the bike just as time runs out, then drifts past as the bike stops. @param {number} delta */
  #moveFinish(delta) {
    const banner = this.#finish;
    if (this.#run.state === "running" || this.#run.state === "paused") {
      const distance = SPEED * this.#run.remaining;
      banner.visible = distance < FINISH_VISIBLE;
      banner.position.z = BIKE_Z - distance;
    } else if (banner.visible) {
      banner.position.z += this.#speed * delta;
      if (banner.position.z > 30) banner.visible = false;
    }
  }

  #createSection() {
    const section = new THREE.Group();
    const sandMaterial = new THREE.MeshLambertMaterial({ color: COLOURS.sand });
    const grassMaterial = new THREE.MeshLambertMaterial({ color: COLOURS.grass });
    const foamMaterial = new THREE.MeshBasicMaterial({ color: 0xf4fbfb });
    const roadMaterial = new THREE.MeshLambertMaterial({ color: 0x686c71 });
    const roadBandMaterial = new THREE.MeshLambertMaterial({ color: 0x7b7e82 });
    const lineMaterial = new THREE.MeshBasicMaterial({ color: 0xf7f4dd });
    const edgeMaterial = new THREE.MeshBasicMaterial({ color: 0xffd95a });
    const dashPositions = [-16, -8, 0, 8, 16];
    const dashLength = 3.8;

    /** @param {number} width @param {number} length @param {THREE.Material} material */
    const flat = (width, length, material) => {
      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(width, length), material);
      mesh.rotation.x = -Math.PI / 2;
      return mesh;
    };

    const beach = flat(LAND_EDGE - 12, SECTION_LENGTH, sandMaterial);
    beach.position.x = -(LAND_EDGE + 12) / 2;
    section.add(beach);
    const verge = flat(LAND_EDGE - 12, SECTION_LENGTH, grassMaterial);
    verge.position.x = (LAND_EDGE + 12) / 2;
    section.add(verge);
    // Broken surf along the shore; it moves with the road, so it shows the speed.
    for (const z of [-15, -3, 9]) {
      const foam = flat(1.2, 7 + Math.random() * 4, foamMaterial);
      foam.position.set(-LAND_EDGE - 0.4, 0.01, z + Math.random() * 3);
      section.add(foam);
    }
    const road = flat(24, SECTION_LENGTH, roadMaterial);
    road.position.y = 0.03;
    section.add(road);

    for (const z of dashPositions) {
      const roadBand = flat(24, dashLength, roadBandMaterial);
      roadBand.position.set(0, 0.04, z);
      section.add(roadBand);
    }
    for (const x of [-6, 0, 6]) {
      for (const z of dashPositions) {
        const line = flat(0.24, dashLength, lineMaterial);
        line.position.set(x, 0.055, z);
        section.add(line);
      }
    }
    for (const x of [-11.65, 11.65]) {
      const edge = flat(0.22, SECTION_LENGTH, edgeMaterial);
      edge.position.set(x, 0.06, 0);
      section.add(edge);
    }

    this.#populateSection(section);
    return section;
  }

  /** @param {THREE.Group} section */
  #populateSection(section) {
    // Geometries and materials are shared (see #parts), so old scenery just goes.
    const oldScenery = section.getObjectByName("scenery");
    if (oldScenery) section.remove(oldScenery);

    const scenery = new THREE.Group();
    scenery.name = "scenery";
    const z = () => (Math.random() - 0.5) * (SECTION_LENGTH - 4);

    // The beach: palms and the odd sunshade.
    for (let i = 0; i < 4; i += 1) scenery.add(this.#palm(-(14 + Math.random() * 6), z()));
    if (Math.random() < 0.5) scenery.add(this.#sunshade(-(15 + Math.random() * 4), z()));

    // The meadow: round trees, bushes, a palm now and then, and flowers.
    for (let i = 0; i < 3; i += 1) scenery.add(this.#tree(15 + Math.random() * 9, z()));
    if (Math.random() < 0.5) scenery.add(this.#palm(14.5 + Math.random() * 3, z()));
    for (let i = 0; i < 5; i += 1) scenery.add(this.#bush(13.5 + Math.random() * 10, z()));
    for (let i = 0; i < 14; i += 1) {
      const flower = new THREE.Mesh(this.#parts.flower, pick(this.#parts.flowers));
      flower.position.set(12.8 + Math.random() * 12, 0.2, z());
      scenery.add(flower);
    }
    section.add(scenery);
  }

  #parts = {
    trunk: new THREE.CylinderGeometry(0.22, 0.42, 1, 6),
    leaf: new THREE.ConeGeometry(0.75, 4.8, 3),
    nut: new THREE.IcosahedronGeometry(0.55, 0),
    canopy: new THREE.IcosahedronGeometry(2.6, 0),
    bush: new THREE.IcosahedronGeometry(1.1, 0),
    flower: new THREE.IcosahedronGeometry(0.22, 0),
    pole: new THREE.CylinderGeometry(0.08, 0.08, 3, 5),
    shade: new THREE.ConeGeometry(2.1, 0.9, 8),
    trunkMaterial: new THREE.MeshLambertMaterial({ color: 0xb87845, flatShading: true }),
    nutMaterial: new THREE.MeshLambertMaterial({ color: 0x65452f }),
    poleMaterial: new THREE.MeshLambertMaterial({ color: 0xf4f1e8 }),
    leaves: [0x087f5b, 0x12a05c, 0x38b764].map((color) =>
      new THREE.MeshLambertMaterial({ color, flatShading: true, side: THREE.DoubleSide })),
    canopies: [0x2f9e5a, 0x47b36b, 0x6cc070].map((color) => new THREE.MeshLambertMaterial({ color, flatShading: true })),
    flowers: [0xffffff, 0xffd447, 0xff7aa8, 0xb48cff].map((color) => new THREE.MeshLambertMaterial({ color })),
    shades: [0xdf3f4c, 0xf2c14e, 0x3fa7d6].map((color) => new THREE.MeshLambertMaterial({ color, flatShading: true })),
  };

  /** @param {number} x @param {number} z */
  #palm(x, z) {
    const parts = this.#parts;
    const palm = new THREE.Group();
    const height = 5.5 + Math.random() * 4;
    const trunk = new THREE.Mesh(parts.trunk, parts.trunkMaterial);
    trunk.scale.y = height;
    trunk.position.y = height / 2;
    palm.add(trunk);

    const crown = new THREE.Group();
    crown.position.y = height;
    const leafMaterial = pick(parts.leaves);
    for (let i = 0; i < 7; i += 1) {
      const pivot = new THREE.Group();
      const leaf = new THREE.Mesh(parts.leaf, leafMaterial);
      leaf.rotation.z = Math.PI / 2;
      leaf.position.x = 1.8;
      pivot.rotation.y = (i / 7) * Math.PI * 2;
      pivot.rotation.z = -0.12 - Math.random() * 0.18;
      pivot.add(leaf);
      crown.add(pivot);
    }
    crown.add(new THREE.Mesh(parts.nut, parts.nutMaterial));
    palm.add(crown);
    palm.position.set(x, 0, z);
    palm.rotation.y = Math.random() * Math.PI;
    palm.rotation.z = (Math.random() - 0.5) * 0.1;
    return palm;
  }

  /** @param {number} x @param {number} z */
  #tree(x, z) {
    const parts = this.#parts;
    const tree = new THREE.Group();
    const trunk = new THREE.Mesh(parts.trunk, parts.trunkMaterial);
    trunk.scale.y = 2.6;
    trunk.position.y = 1.3;
    tree.add(trunk);
    const canopy = new THREE.Mesh(parts.canopy, pick(parts.canopies));
    canopy.position.y = 4;
    canopy.scale.set(1, 0.85 + Math.random() * 0.3, 1);
    tree.add(canopy);
    tree.position.set(x, 0, z);
    tree.scale.setScalar(0.8 + Math.random() * 0.5);
    tree.rotation.y = Math.random() * Math.PI;
    return tree;
  }

  /** @param {number} x @param {number} z */
  #bush(x, z) {
    const bush = new THREE.Mesh(this.#parts.bush, pick(this.#parts.canopies));
    bush.position.set(x, 0.5, z);
    bush.scale.set(1 + Math.random() * 0.6, 0.7 + Math.random() * 0.3, 1 + Math.random() * 0.6);
    bush.rotation.y = Math.random() * Math.PI;
    return bush;
  }

  /** @param {number} x @param {number} z */
  #sunshade(x, z) {
    const sunshade = new THREE.Group();
    const pole = new THREE.Mesh(this.#parts.pole, this.#parts.poleMaterial);
    pole.position.y = 1.5;
    sunshade.add(pole);
    const shade = new THREE.Mesh(this.#parts.shade, pick(this.#parts.shades));
    shade.position.y = 3.1;
    sunshade.add(shade);
    sunshade.position.set(x, 0, z);
    sunshade.rotation.z = (Math.random() - 0.5) * 0.3;
    return sunshade;
  }

  /** The things that don't scroll: sea, land, far hills and the sun. */
  #createBackdrop() {
    const sea = new THREE.Mesh(new THREE.PlaneGeometry(600, 700), new THREE.MeshLambertMaterial({ color: COLOURS.sea }));
    sea.rotation.x = -Math.PI / 2;
    sea.position.set(-LAND_EDGE - 300, -0.05, -300);
    this.#scene.add(sea);
    const land = new THREE.Mesh(new THREE.PlaneGeometry(600, 700), new THREE.MeshLambertMaterial({ color: COLOURS.grass }));
    land.rotation.x = -Math.PI / 2;
    land.position.set(LAND_EDGE + 300, -0.02, -300);
    this.#scene.add(land);

    // Two rows of hills, the far one paler, drawn without fog so they stay on the horizon.
    for (const [distance, colour, height] of [[215, 0x9cc7c4, 40], [185, 0x79b393, 26]]) {
      const material = new THREE.MeshLambertMaterial({ color: colour, flatShading: true, fog: false });
      for (let x = -40; x < 260; x += 22 + Math.random() * 18) {
        const h = height * (0.6 + Math.random() * 0.6);
        const hill = new THREE.Mesh(new THREE.ConeGeometry(h * 1.4, h, 7), material);
        hill.position.set(x, h / 2 - 2, -distance - Math.random() * 15);
        hill.rotation.y = Math.random() * Math.PI;
        this.#scene.add(hill);
      }
    }

    this.#scene.add(sunSprite(SUN_POSITION, 55));
  }

  #createClouds() {
    const cloudMaterial = new THREE.MeshLambertMaterial({ color: 0xffffff, emissive: 0xbcd4e6, fog: false });
    const cloudPositions = [
      [-25, 24, -115, 1.15],
      [1, 30, -160, 1.55],
      [32, 22, -105, 1.05],
      [-50, 28, -150, 1.3],
      [60, 34, -170, 1.4],
    ];
    const puffs = [
      [-5, 0, 0, 4.8],
      [-1.5, 1.8, 0, 6.2],
      [3, 0.7, 0, 5.4],
      [7, -0.3, 0, 3.8],
      [0, -1.7, 0, 5.2],
    ];
    for (const [x, y, z, scale] of cloudPositions) {
      const cloud = new THREE.Group();
      for (const [puffX, puffY, puffZ, radius] of puffs) {
        const puff = new THREE.Mesh(new THREE.IcosahedronGeometry(radius, 1), cloudMaterial);
        puff.position.set(puffX, puffY, puffZ);
        cloud.add(puff);
      }
      cloud.position.set(x, y, z);
      cloud.scale.set(scale, scale * 0.7, scale * 0.6);
      this.#clouds.push(cloud);
      this.#scene.add(cloud);
    }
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

/** @template T @param {readonly T[]} items @returns {T} */
function pick(items) {
  return items[Math.floor(Math.random() * items.length)];
}

/** A chunky five-pointed star, about 2 across, centred on its origin. */
function starGeometry() {
  const shape = new THREE.Shape();
  for (let i = 0; i < 10; i += 1) {
    const radius = i % 2 ? 0.45 : 1;
    const angle = Math.PI / 2 + (i * Math.PI) / 5;
    const [x, y] = [Math.cos(angle) * radius, Math.sin(angle) * radius];
    if (i === 0) shape.moveTo(x, y);
    else shape.lineTo(x, y);
  }
  shape.closePath();
  const geometry = new THREE.ExtrudeGeometry(shape, {
    depth: 0.22, bevelEnabled: true, bevelThickness: 0.08, bevelSize: 0.06, bevelSegments: 1,
  });
  geometry.center();
  return geometry;
}

/** A finish arch across the road: two posts and a chequered FINISH banner. */
function finishBanner() {
  const canvas = document.createElement("canvas");
  canvas.width = 1024;
  canvas.height = 128;
  const context = /** @type {CanvasRenderingContext2D} */ (canvas.getContext("2d"));
  const square = 32;
  for (let x = 0; x < canvas.width; x += square) {
    for (let y = 0; y < canvas.height; y += square) {
      context.fillStyle = (x + y) / square % 2 ? "#1d2226" : "#ffffff";
      context.fillRect(x, y, square, square);
    }
  }
  context.fillStyle = "#df3f4c";
  context.fillRect(288, 16, 448, 96);
  context.fillStyle = "#ffffff";
  context.font = "bold 80px system-ui, sans-serif";
  context.textAlign = "center";
  context.textBaseline = "middle";
  context.fillText("FINISH", 512, 68);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;

  const arch = new THREE.Group();
  const width = 26;
  const banner = new THREE.Mesh(new THREE.BoxGeometry(width, width / 8, 0.3), [
    ...Array(4).fill(new THREE.MeshLambertMaterial({ color: 0x1d2226 })),
    new THREE.MeshLambertMaterial({ map: texture }),
    new THREE.MeshLambertMaterial({ map: texture }),
  ]);
  banner.position.y = 8;
  arch.add(banner);
  const postMaterial = new THREE.MeshLambertMaterial({ color: 0xdf3f4c, flatShading: true });
  for (const x of [-width / 2, width / 2]) {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.45, 9.6, 8), postMaterial);
    post.position.set(x, 4.8, 0);
    arch.add(post);
  }
  return arch;
}
