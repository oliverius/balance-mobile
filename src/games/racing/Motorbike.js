// @ts-check
import * as THREE from "three";

/**
 * A low-poly red sports motorbike, seen mostly from behind. Built from simple shapes in the
 * same style as the scenery. The origin is on the ground under the middle of the bike, so
 * rotating it about z leans it on its tyres. Forward is -z.
 *
 * `grips` and `pegs` (left, right) are where a rider's hands and feet go, in the bike's
 * own coordinates. See Rider.js.
 */

const WHEEL_RADIUS = 0.34;

const COLOURS = {
  body: 0xd62f2f,
  bodyDark: 0x9e1f22,
  black: 0x1d2226,
  metal: 0x5b6066,
  chrome: 0xc9cfd6,
  tailLight: 0xff2a2a,
  indicator: 0xffa21f,
  glass: 0x2a3440,
};

export class Motorbike extends THREE.Group {
  grips = [new THREE.Vector3(-0.36, 1.12, -0.44), new THREE.Vector3(0.36, 1.12, -0.44)];
  pegs = [new THREE.Vector3(-0.2, 0.44, 0.14), new THREE.Vector3(0.2, 0.44, 0.14)];
  /** @type {THREE.Group[]} */
  #wheels = [];

  constructor() {
    super();
    const m = materials();

    /** @param {THREE.BufferGeometry} geometry @param {THREE.Material} material @param {[number, number, number]} position */
    const part = (geometry, material, position, rotationX = 0) => {
      const mesh = new THREE.Mesh(geometry, material);
      mesh.position.set(...position);
      mesh.rotation.x = rotationX;
      this.add(mesh);
      return mesh;
    };
    const box = (/** @type {number[]} */ [w, h, d]) => new THREE.BoxGeometry(w, h, d);

    for (const z of [0.7, -0.7]) this.#wheels.push(this.#wheel(z, m));

    // Frame and engine
    part(box([0.34, 0.32, 0.62]), m.metal, [0, 0.52, -0.05]);
    for (const x of [-0.13, 0.13]) part(box([0.05, 0.06, 0.72]), m.metal, [x, 0.38, 0.36], 0.08);

    // Bodywork: tank, front fairing, seat, a tail that rises towards the back
    part(box([0.46, 0.26, 0.5]), m.body, [0, 0.92, -0.2]);
    part(box([0.52, 0.42, 0.3]), m.body, [0, 0.9, -0.56]);
    part(box([0.4, 0.24, 0.06]), m.glass, [0, 1.2, -0.66], -0.55);
    part(box([0.36, 0.08, 0.5]), m.black, [0, 1.02, 0.2]);
    part(box([0.32, 0.2, 0.44]), m.body, [0, 1.02, 0.6], -0.22);
    part(box([0.33, 0.06, 0.3]), m.bodyDark, [0, 0.9, 0.62], -0.22);
    part(box([0.22, 0.07, 0.04]), m.tailLight, [0, 1.1, 0.83], -0.22);
    for (const x of [-0.19, 0.19]) part(box([0.07, 0.05, 0.05]), m.indicator, [x, 0.9, 0.86]);
    part(box([0.24, 0.04, 0.32]), m.black, [0, 0.72, 0.76], 0.25);
    part(box([0.22, 0.14, 0.02]), m.black, [0, 0.8, 0.95], 0.3);

    // Exhaust on the right
    part(new THREE.CylinderGeometry(0.08, 0.1, 0.52, 10), m.chrome, [0.25, 0.56, 0.5], Math.PI / 2 - 0.3);
    part(new THREE.CylinderGeometry(0.065, 0.065, 0.02, 10), m.black, [0.25, 0.64, 0.75], Math.PI / 2 - 0.3);

    // Fork, handlebar, grips and mirrors
    for (const x of [-0.12, 0.12]) part(new THREE.CylinderGeometry(0.035, 0.035, 0.85, 6), m.chrome, [x, 0.72, -0.62], 0.35);
    const bar = part(new THREE.CylinderGeometry(0.025, 0.025, 0.64, 6), m.black, [0, 1.12, -0.44]);
    bar.rotation.z = Math.PI / 2;
    for (const grip of this.grips) {
      const handle = part(new THREE.CylinderGeometry(0.035, 0.035, 0.12, 6), m.black, [grip.x, grip.y, grip.z]);
      handle.rotation.z = Math.PI / 2;
      part(new THREE.CylinderGeometry(0.012, 0.012, 0.2, 4), m.black, [grip.x * 0.85, 1.22, -0.5]);
      part(box([0.14, 0.08, 0.03]), m.body, [grip.x * 0.92, 1.33, -0.5]);
    }
    for (const peg of this.pegs) {
      const footrest = part(new THREE.CylinderGeometry(0.02, 0.02, 0.12, 5), m.chrome, [peg.x * 1.1, peg.y - 0.04, peg.z]);
      footrest.rotation.z = Math.PI / 2;
    }
  }

  /** Turn the wheels for the distance travelled (in the bike's own units). @param {number} distance */
  roll(distance) {
    for (const wheel of this.#wheels) wheel.rotation.x -= distance / WHEEL_RADIUS;
  }

  /** @param {number} z @param {ReturnType<typeof materials>} m */
  #wheel(z, m) {
    const wheel = new THREE.Group();
    wheel.position.set(0, WHEEL_RADIUS, z);
    const tyre = new THREE.Mesh(new THREE.CylinderGeometry(WHEEL_RADIUS, WHEEL_RADIUS, 0.2, 18), m.black);
    tyre.rotation.z = Math.PI / 2;
    wheel.add(tyre);
    const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.23, 0.23, 0.21, 18), m.metal);
    rim.rotation.z = Math.PI / 2;
    wheel.add(rim);
    // Spokes, so the turning shows
    for (let i = 0; i < 3; i += 1) {
      const spoke = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.42, 0.05), m.body);
      spoke.rotation.x = (i / 3) * Math.PI;
      wheel.add(spoke);
    }
    this.add(wheel);
    return wheel;
  }
}

function materials() {
  /** @param {number} color */
  const flat = (color) => new THREE.MeshLambertMaterial({ color, flatShading: true });
  /** @param {number} color */
  const glowing = (color) => new THREE.MeshLambertMaterial({ color, emissive: color, emissiveIntensity: 0.8 });
  return {
    body: flat(COLOURS.body),
    bodyDark: flat(COLOURS.bodyDark),
    black: flat(COLOURS.black),
    metal: flat(COLOURS.metal),
    chrome: new THREE.MeshLambertMaterial({ color: COLOURS.chrome }),
    glass: new THREE.MeshLambertMaterial({ color: COLOURS.glass, transparent: true, opacity: 0.75 }),
    tailLight: glowing(COLOURS.tailLight),
    indicator: glowing(COLOURS.indicator),
  };
}
