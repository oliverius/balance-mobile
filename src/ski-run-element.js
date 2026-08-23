import * as THREE from "three";

const SECTION_LENGTH = 42;
const SECTION_COUNT = 7;
const COURSE_LENGTH = SECTION_LENGTH * SECTION_COUNT;

export class SkiRunElement extends HTMLElement {
  constructor() {
    super();

    this.#scene = new THREE.Scene();
    this.#scene.background = new THREE.Color(0xb9daf2);
    this.#scene.fog = new THREE.Fog(0xb9daf2, 35, 185);

    this.#camera = new THREE.PerspectiveCamera(58, 1, 0.1, 250);
    this.#camera.position.set(0, 7, 13);
    this.#camera.lookAt(0, 0, -24);

    this.#renderer = new THREE.WebGLRenderer({ antialias: true });
    this.#renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    this.#renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.append(this.#renderer.domElement);

    this.#scene.add(new THREE.HemisphereLight(0xf4fbff, 0x6686a2, 2.4));
    const sunlight = new THREE.DirectionalLight(0xfff1cf, 2.8);
    sunlight.position.set(-20, 35, 15);
    this.#scene.add(sunlight);

    for (let index = 0; index < SECTION_COUNT; index += 1) {
      const section = this.#createSection(index);
      section.position.z = -index * SECTION_LENGTH;
      this.#sections.push(section);
      this.#scene.add(section);
    }

    this.#resizeObserver = new ResizeObserver(() => this.#resize());
  }

  connectedCallback() {
    this.#resizeObserver.observe(this);
    this.#resize();
  }

  disconnectedCallback() {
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
  }

  set forwardBack(value) {
    this.#forwardBack = THREE.MathUtils.clamp(value, -1, 1);
  }

  #active = false;
  #camera;
  #forwardBack = 0;
  #lastTime = 0;
  #leftRight = 0;
  #renderer;
  #resizeObserver;
  #scene;
  #sections = [];
  #speed = 0;

  #animate = (time) => {
    const delta = Math.min((time - this.#lastTime) / 1000 || 0, 0.05);
    this.#lastTime = time;

    // Arrow Up produces a negative value, matching a forward lean.
    const forwardLean = Math.max(0, -this.#forwardBack);
    const targetSpeed = forwardLean * 27;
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

  #createSection(index) {
    const section = new THREE.Group();
    let geometry = new THREE.PlaneGeometry(42, SECTION_LENGTH, 14, 14);
    geometry.rotateX(-Math.PI / 2);

    const positions = geometry.attributes.position;
    for (let vertex = 0; vertex < positions.count; vertex += 1) {
      const x = positions.getX(vertex);
      const courseZ = positions.getZ(vertex) - index * SECTION_LENGTH;
      const coursePhase = (courseZ / COURSE_LENGTH) * Math.PI * 2;
      const height =
        Math.abs(x / 21) ** 1.7 * 2.1 +
        Math.sin(coursePhase * 7 + x * 0.22) * 0.38 +
        Math.cos(coursePhase * 11 - x * 0.36) * 0.22 +
        Math.sin(coursePhase * 3 + x * 0.7) * 0.12;
      positions.setY(vertex, height);
    }

    // Non-indexed geometry gives every triangle its own normal and colour,
    // emphasizing the facets without using an image texture.
    geometry = geometry.toNonIndexed();
    geometry.computeVertexNormals();

    const triangleColors = [
      new THREE.Color(0xf3fbff),
      new THREE.Color(0xdceef7),
      new THREE.Color(0xc9e2ef),
      new THREE.Color(0xe7f4fa),
    ];
    const colors = new Float32Array(geometry.attributes.position.count * 3);
    for (
      let triangle = 0;
      triangle < geometry.attributes.position.count / 3;
      triangle += 1
    ) {
      const color =
        triangleColors[(triangle * 7 + index * 3) % triangleColors.length];
      for (let corner = 0; corner < 3; corner += 1) {
        color.toArray(colors, (triangle * 3 + corner) * 3);
      }
    }
    geometry.setAttribute("color", new THREE.BufferAttribute(colors, 3));

    const snow = new THREE.MeshLambertMaterial({
      color: 0xffffff,
      flatShading: true,
      vertexColors: true,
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

  #resize() {
    const width = this.clientWidth;
    const height = this.clientHeight;
    if (!width || !height) return;

    this.#camera.aspect = width / height;
    this.#camera.updateProjectionMatrix();
    this.#renderer.setSize(width, height, false);
  }
}

customElements.define("ski-run-element", SkiRunElement);
