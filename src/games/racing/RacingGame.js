import * as THREE from "three";

const SECTION_LENGTH = 42;
const SECTION_COUNT = 7;
const COURSE_LENGTH = SECTION_LENGTH * SECTION_COUNT;
const CONSTANT_SPEED = 20;

export class RacingGame {
  constructor() {
    this.#element = document.createElement("div");
    this.#element.className = "racing-game-view";

    this.#scene = new THREE.Scene();
    this.#scene.background = new THREE.Color(0x129bea);
    this.#scene.fog = new THREE.Fog(0x129bea, 65, 210);

    this.#camera = new THREE.PerspectiveCamera(58, 1, 0.1, 250);
    this.#camera.position.set(0, 5.5, 13);
    this.#camera.lookAt(0, 0, -30);

    this.#renderer = new THREE.WebGLRenderer({ antialias: true });
    this.#renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    this.#renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.#element.append(this.#renderer.domElement);

    this.#rider = document.createElement("img");
    this.#rider.className = "game-rider motorbike-rider";
    this.#rider.src = "media/games/racing/motorbike.png";
    this.#rider.alt = "";
    this.#rider.setAttribute("aria-hidden", "true");
    this.#element.append(this.#rider);

    this.#scene.add(new THREE.HemisphereLight(0xffd3ba, 0x493d78, 2.6));
    const sunlight = new THREE.DirectionalLight(0xffefb0, 3.2);
    sunlight.position.set(-20, 35, 15);
    this.#scene.add(sunlight);
    this.#createClouds();

    for (let index = 0; index < SECTION_COUNT; index += 1) {
      const section = this.#createSection();
      section.position.z = -index * SECTION_LENGTH;
      this.#sections.push(section);
      this.#scene.add(section);
    }

    this.#resizeObserver = new ResizeObserver(() => this.#resize());
  }

  get element() {
    return this.#element;
  }

  connect() {
    if (this.#connected) return;

    this.#connected = true;
    this.#resizeObserver.observe(this.#element);
    this.#resize();
  }

  destroy() {
    if (!this.#connected) return;

    this.#connected = false;
    this.active = false;
    this.#resizeObserver.disconnect();
    this.#renderer.dispose();
  }

  set active(value) {
    const active = Boolean(value);
    if (active === this.#active) return;

    this.#active = active;
    this.#lastTime = 0;
    this.#renderer.setAnimationLoop(active ? this.#animate : null);
    if (active) this.#resize();
  }

  set leftRight(value) {
    this.#leftRight = THREE.MathUtils.clamp(value, -1, 1);
    this.#rider.style.setProperty("--rider-lean", `${this.#leftRight * 7}deg`);
  }

  set forwardBack(value) {
    this.#forwardBack = THREE.MathUtils.clamp(value, -1, 1);
  }

  set speedMode(value) {
    if (value === "constant" || value === "forward-lean") {
      this.#speedMode = value;
    }
  }

  #active = false;
  #camera;
  #connected = false;
  #element;
  #forwardBack = 0;
  #lastTime = 0;
  #leftRight = 0;
  #renderer;
  #resizeObserver;
  #rider;
  #scene;
  #sections = [];
  #speed = 0;
  #speedMode = "constant";

  #animate = (time) => {
    const delta = Math.min((time - this.#lastTime) / 1000 || 0, 0.05);
    this.#lastTime = time;

    const forwardLean = Math.max(0, -this.#forwardBack);
    const targetSpeed =
      this.#speedMode === "constant" ? CONSTANT_SPEED : forwardLean * 34;
    this.#speed += (targetSpeed - this.#speed) * Math.min(1, delta * 3);

    for (const section of this.#sections) {
      section.position.z += this.#speed * delta;
      if (section.position.z > SECTION_LENGTH) {
        section.position.z -= COURSE_LENGTH;
        this.#populateSection(section);
      }
    }

    const targetX = this.#leftRight * 4;
    this.#camera.position.x += (targetX - this.#camera.position.x) * delta * 3;
    this.#camera.rotation.z +=
      (-this.#leftRight * 0.09 - this.#camera.rotation.z) * delta * 4;
    this.#renderer.render(this.#scene, this.#camera);
  };

  #createSection() {
    const section = new THREE.Group();
    const vergeMaterial = new THREE.MeshLambertMaterial({ color: 0x427a64 });
    const roadMaterial = new THREE.MeshLambertMaterial({ color: 0x686c71 });
    const roadBandMaterial = new THREE.MeshLambertMaterial({ color: 0x7b7e82 });
    const lineMaterial = new THREE.MeshBasicMaterial({ color: 0xf7f4dd });
    const edgeMaterial = new THREE.MeshBasicMaterial({ color: 0xffd95a });
    const dashPositions = [-16, -8, 0, 8, 16];
    const dashLength = 3.8;

    const verge = new THREE.Mesh(
      new THREE.PlaneGeometry(42, SECTION_LENGTH),
      vergeMaterial,
    );
    verge.rotation.x = -Math.PI / 2;
    section.add(verge);

    const road = new THREE.Mesh(
      new THREE.PlaneGeometry(24, SECTION_LENGTH),
      roadMaterial,
    );
    road.rotation.x = -Math.PI / 2;
    road.position.y = 0.03;
    section.add(road);

    for (const z of dashPositions) {
      const roadBand = new THREE.Mesh(
        new THREE.PlaneGeometry(24, dashLength),
        roadBandMaterial,
      );
      roadBand.rotation.x = -Math.PI / 2;
      roadBand.position.set(0, 0.04, z);
      section.add(roadBand);
    }

    for (const x of [-6, 0, 6]) {
      for (const z of dashPositions) {
        const line = new THREE.Mesh(
          new THREE.PlaneGeometry(0.24, dashLength),
          lineMaterial,
        );
        line.rotation.x = -Math.PI / 2;
        line.position.set(x, 0.055, z);
        section.add(line);
      }
    }

    for (const x of [-11.65, 11.65]) {
      const edge = new THREE.Mesh(
        new THREE.PlaneGeometry(0.22, SECTION_LENGTH),
        edgeMaterial,
      );
      edge.rotation.x = -Math.PI / 2;
      edge.position.set(x, 0.06, 0);
      section.add(edge);
    }

    this.#populateSection(section);
    return section;
  }

  #populateSection(section) {
    const oldScenery = section.getObjectByName("scenery");
    if (oldScenery) {
      const materials = new Set();
      oldScenery.traverse((object) => {
        object.geometry?.dispose();
        if (object.material) materials.add(object.material);
      });
      materials.forEach((material) => material.dispose());
      section.remove(oldScenery);
    }

    const scenery = new THREE.Group();
    scenery.name = "scenery";
    const leafColors = [0x087f5b, 0x12a05c, 0x38b764];

    for (let index = 0; index < 10; index += 1) {
      const side = index % 2 ? 1 : -1;
      const palm = new THREE.Group();
      const height = 5.5 + Math.random() * 4;
      const trunk = new THREE.Mesh(
        new THREE.CylinderGeometry(0.22, 0.42, height, 6),
        new THREE.MeshLambertMaterial({
          color: 0xb87845,
          flatShading: true,
        }),
      );
      trunk.position.y = height / 2;
      palm.add(trunk);

      const crown = new THREE.Group();
      crown.position.y = height;
      const leafMaterial = new THREE.MeshLambertMaterial({
        color: leafColors[Math.floor(Math.random() * leafColors.length)],
        flatShading: true,
        side: THREE.DoubleSide,
      });
      for (let leafIndex = 0; leafIndex < 7; leafIndex += 1) {
        const leafPivot = new THREE.Group();
        const leaf = new THREE.Mesh(
          new THREE.ConeGeometry(0.75, 4.8, 3),
          leafMaterial,
        );
        leaf.rotation.z = Math.PI / 2;
        leaf.position.x = 1.8;
        leafPivot.rotation.y = (leafIndex / 7) * Math.PI * 2;
        leafPivot.rotation.z = -0.12 - Math.random() * 0.18;
        leafPivot.add(leaf);
        crown.add(leafPivot);
      }
      const crownCentre = new THREE.Mesh(
        new THREE.IcosahedronGeometry(0.55, 0),
        new THREE.MeshLambertMaterial({ color: 0x65452f }),
      );
      crown.add(crownCentre);
      palm.add(crown);

      palm.position.set(
        side * (14.5 + Math.random() * 5),
        0,
        (Math.random() - 0.5) * (SECTION_LENGTH - 5),
      );
      palm.rotation.y = Math.random() * Math.PI;
      palm.rotation.z = (Math.random() - 0.5) * 0.08;
      scenery.add(palm);
    }
    section.add(scenery);
  }

  #createClouds() {
    const cloudMaterial = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      fog: false,
    });
    const cloudPositions = [
      [-25, 22, -105, 1.15],
      [1, 27, -145, 1.55],
      [28, 20, -95, 1.05],
      [-8, 16, -72, 0.8],
    ];

    for (const [x, y, z, scale] of cloudPositions) {
      const cloud = new THREE.Group();
      const puffs = [
        [-5, 0, 0, 4.8],
        [-1.5, 1.8, 0, 6.2],
        [3, 0.7, 0, 5.4],
        [7, -0.3, 0, 3.8],
        [0, -1.7, 0, 5.2],
      ];
      for (const [puffX, puffY, puffZ, radius] of puffs) {
        const puff = new THREE.Mesh(
          new THREE.IcosahedronGeometry(radius, 1),
          cloudMaterial,
        );
        puff.position.set(puffX, puffY, puffZ);
        cloud.add(puff);
      }
      cloud.position.set(x, y, z);
      cloud.scale.setScalar(scale);
      this.#scene.add(cloud);
    }
  }

  #resize() {
    const width = this.#element.clientWidth;
    const height = this.#element.clientHeight;
    if (!width || !height) return;

    this.#camera.aspect = width / height;
    this.#camera.updateProjectionMatrix();
    this.#renderer.setSize(width, height, false);
  }
}
