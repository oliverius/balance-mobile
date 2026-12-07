import * as THREE from "three";

const SECTION_LENGTH = 42;
const SECTION_COUNT = 7;
const COURSE_LENGTH = SECTION_LENGTH * SECTION_COUNT;
const DOWNHILL_GRADE = 0.2;
const DOWNHILL_ANGLE = Math.atan(DOWNHILL_GRADE);
const CONSTANT_SPEED = 20;

export class SkiRunGame {
  constructor() {
    this.#element = document.createElement("div");
    this.#element.className = "ski-run-game-view";

    this.#scene = new THREE.Scene();
    this.#scene.background = new THREE.Color(0xb9daf2);
    this.#scene.fog = new THREE.Fog(0xb9daf2, 35, 185);

    this.#camera = new THREE.PerspectiveCamera(68, 1, 0.1, 250);
    this.#camera.position.set(0, 8, 13);
    // Look along the fall line rather than into the snow. A downward camera
    // angle steeper than the piste makes the ground appear to rise uphill.
    this.#camera.lookAt(0, -4, -52);

    this.#renderer = new THREE.WebGLRenderer({ antialias: true });
    this.#renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    this.#renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.#element.append(this.#renderer.domElement);

    this.#rider = document.createElement("img");
    this.#rider.className = "game-rider skier-rider";
    this.#rider.src = "media/games/skirun/skier.png";
    this.#rider.alt = "";
    this.#rider.setAttribute("aria-hidden", "true");
    this.#element.append(this.#rider);

    this.#scene.add(new THREE.AmbientLight(0xffffff, 0.75));
    this.#scene.add(new THREE.HemisphereLight(0xffffff, 0xe5eff4, 1.8));
    const sunlight = new THREE.DirectionalLight(0xfff4dc, 1.25);
    sunlight.position.set(-18, 28, 12);
    this.#scene.add(sunlight);

    for (let index = 0; index < SECTION_COUNT; index += 1) {
      const section = this.#createSection(index);
      section.userData.coursePosition = -index * SECTION_LENGTH;
      section.rotation.x = -DOWNHILL_ANGLE;
      this.#positionSection(section);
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

    // Arrow Up produces a negative value, matching a forward lean.
    const forwardLean = Math.max(0, -this.#forwardBack);
    const targetSpeed =
      this.#speedMode === "constant" ? CONSTANT_SPEED : forwardLean * 34;
    this.#speed += (targetSpeed - this.#speed) * Math.min(1, delta * 3);

    for (const section of this.#sections) {
      section.userData.coursePosition += this.#speed * delta;
      if (section.userData.coursePosition > SECTION_LENGTH) {
        section.userData.coursePosition -= COURSE_LENGTH;
        this.#populateSection(section);
      }
      this.#positionSection(section);
    }

    const targetX = this.#leftRight * 4;
    this.#camera.position.x += (targetX - this.#camera.position.x) * delta * 3;
    this.#camera.rotation.z +=
      (-this.#leftRight * 0.09 - this.#camera.rotation.z) * delta * 4;
    this.#renderer.render(this.#scene, this.#camera);
  };

  #createSection(index) {
    const section = new THREE.Group();
    let geometry = new THREE.PlaneGeometry(42, SECTION_LENGTH, 16, 16);
    const indices = [];
    const rowLength = 17;
    for (let row = 0; row < 16; row += 1) {
      for (let column = 0; column < 16; column += 1) {
        const topLeft = column + row * rowLength;
        const bottomLeft = topLeft + rowLength;
        const bottomRight = bottomLeft + 1;
        const topRight = topLeft + 1;

        if ((row + column) % 2 === 0) {
          indices.push(topLeft, bottomLeft, topRight);
          indices.push(bottomLeft, bottomRight, topRight);
        } else {
          indices.push(topLeft, bottomLeft, bottomRight);
          indices.push(topLeft, bottomRight, topRight);
        }
      }
    }
    geometry.setIndex(indices);
    geometry.rotateX(-Math.PI / 2);

    const positions = geometry.attributes.position;
    for (let vertex = 0; vertex < positions.count; vertex += 1) {
      const x = positions.getX(vertex);
      const courseZ = positions.getZ(vertex) - index * SECTION_LENGTH;
      const coursePhase = (courseZ / COURSE_LENGTH) * Math.PI * 2;
      const height =
        Math.abs(x / 21) ** 1.7 * 2.1 +
        Math.sin(coursePhase * 7 + x * 0.22) * 0.5 +
        Math.cos(coursePhase * 11 - x * 0.36) * 0.32 +
        Math.sin(coursePhase * 3 + x * 0.7) * 0.19 +
        Math.sin(coursePhase * 19 + x * 1.15) * 0.28 +
        Math.cos(coursePhase * 23 - x * 1.45) * 0.18;
      positions.setY(vertex, height);
    }

    // Non-indexed geometry gives every triangle its own normal, allowing the
    // lighting to reveal the facets without painting a pattern onto the snow.
    geometry = geometry.toNonIndexed();
    geometry.computeVertexNormals();

    const snow = new THREE.MeshLambertMaterial({
      color: 0xf8fbfd,
      flatShading: true,
    });
    section.add(new THREE.Mesh(geometry, snow));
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
    const treeMaterial = new THREE.MeshLambertMaterial({
      color: 0x194f4a,
      flatShading: true,
    });
    const trunkMaterial = new THREE.MeshLambertMaterial({ color: 0x6b4935 });

    for (let index = 0; index < 12; index += 1) {
      const side = index % 2 ? 1 : -1;
      const tree = new THREE.Group();
      const height = 2.6 + Math.random() * 2.8;
      const crown = new THREE.Mesh(
        new THREE.ConeGeometry(height * 0.42, height, 5),
        treeMaterial,
      );
      crown.position.y = height * 0.55;
      const trunk = new THREE.Mesh(
        new THREE.CylinderGeometry(0.12, 0.17, 0.8, 5),
        trunkMaterial,
      );
      trunk.position.y = 0.25;
      tree.add(trunk, crown);
      tree.position.set(
        side * (10 + Math.random() * 9),
        0.5,
        (Math.random() - 0.5) * (SECTION_LENGTH - 3),
      );
      tree.rotation.y = Math.random() * Math.PI;
      scenery.add(tree);
    }
    section.add(scenery);
  }

  #positionSection(section) {
    const distance = section.userData.coursePosition;
    section.position.y = distance * Math.sin(DOWNHILL_ANGLE);
    section.position.z = distance * Math.cos(DOWNHILL_ANGLE);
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
