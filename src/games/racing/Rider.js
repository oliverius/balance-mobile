// @ts-check
import * as THREE from "three";

/**
 * A low-poly rider who sits on a motorbike and leans into turns like a racer: hips slide
 * towards the inside, the body tips further than the bike, the inside knee comes out, and
 * the head stays nearer level and looks where the bike is going.
 *
 * Add it to the bike with no transform of its own, so its coordinates are the bike's. Arms
 * and legs are recomputed every pose from the joints to the bike's grips and pegs, so the
 * hands stay on the bars and the feet on the pegs whatever the body does.
 */

// Racing leathers: charcoal, with blue shoulders and side panels.
const COLOURS = {
  leathers: 0x2c3036,
  accent: 0x2f6fd6,
  boots: 0x15191c,
  gloves: 0x15191c,
  helmet: 0x1b1e23,
  visor: 0x3a4652,
};

const HIP_HEIGHT = 1.07;
const HIP_Z = 0.22;
const TORSO_FORWARD = 0.62; // radians the back tips forward from upright
const UP = new THREE.Vector3(0, 1, 0);

export class Rider extends THREE.Group {
  #grips;
  #pegs;
  #hips = new THREE.Group();
  #torso = new THREE.Group();
  #head = new THREE.Group();
  /** Joint markers on the body; limbs are stretched from these. */
  #shoulders = [new THREE.Object3D(), new THREE.Object3D()];
  #hipJoints = [new THREE.Object3D(), new THREE.Object3D()];
  /** @type {{ upper: THREE.Mesh, lower: THREE.Mesh, joint: THREE.Mesh, end: THREE.Mesh }[]} */
  #arms = [];
  /** @type {{ upper: THREE.Mesh, lower: THREE.Mesh, joint: THREE.Mesh, end: THREE.Mesh }[]} */
  #legs = [];
  #lean = 0;

  /**
   * @param {THREE.Vector3[]} grips  left and right hand positions on the bike
   * @param {THREE.Vector3[]} pegs   left and right foot positions on the bike
   */
  constructor(grips, pegs) {
    super();
    this.#grips = grips;
    this.#pegs = pegs;
    const m = materials();

    this.#hips.position.set(0, HIP_HEIGHT, HIP_Z);
    this.add(this.#hips);
    const seatPad = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.14, 0.3), m.leathers);
    seatPad.position.y = -0.02;
    this.#hips.add(seatPad);

    // Torso: pivots at the hips and tips forward. Its +z face is the back, towards the camera.
    this.#torso.rotation.x = -TORSO_FORWARD;
    this.#hips.add(this.#torso);
    // A rounded body (a squashed capsule) with ball shoulders, so it doesn't read as a backpack.
    const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.19, 0.3, 4, 10), m.leathers);
    body.position.y = 0.3;
    body.scale.set(1.1, 1, 0.72);
    this.#torso.add(body);
    for (const x of [-0.2, 0.2]) {
      const panel = new THREE.Mesh(new THREE.CapsuleGeometry(0.05, 0.3, 3, 6), m.accent);
      panel.position.set(x * 0.98, 0.26, 0);
      this.#torso.add(panel);
      const shoulder = new THREE.Mesh(new THREE.SphereGeometry(0.1, 10, 8), m.accent);
      shoulder.position.set(x, 0.5, -0.02);
      this.#torso.add(shoulder);
    }
    for (const [i, x] of [-0.25, 0.25].entries()) {
      this.#shoulders[i].position.set(x, 0.52, -0.02);
      this.#torso.add(this.#shoulders[i]);
    }
    for (const [i, x] of [-0.13, 0.13].entries()) {
      this.#hipJoints[i].position.set(x, -0.02, -0.04);
      this.#hips.add(this.#hipJoints[i]);
    }

    // Head: counter-tipped so the visor faces the road.
    this.#head.position.y = 0.62;
    this.#head.rotation.x = TORSO_FORWARD * 0.75;
    this.#torso.add(this.#head);
    // A helmet rather than a ball: a faceted shell, longer than it is wide, with a chin bar,
    // a small spoiler at the back and a collar where it meets the leathers.
    const shell = new THREE.Mesh(new THREE.SphereGeometry(0.2, 10, 7), m.helmet);
    shell.position.y = 0.15;
    shell.scale.set(0.88, 0.86, 1.14);
    shell.rotation.x = -0.15;
    this.#head.add(shell);
    const chin = new THREE.Mesh(new THREE.SphereGeometry(0.12, 8, 6), m.helmet);
    chin.position.set(0, 0.05, -0.12);
    chin.scale.set(1.25, 0.75, 1);
    this.#head.add(chin);
    const spoiler = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.03, 0.09), m.helmet);
    spoiler.position.set(0, 0.27, 0.17);
    spoiler.rotation.x = 0.45;
    this.#head.add(spoiler);
    const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.11, 0.08, 8), m.leathers);
    collar.position.y = -0.02;
    this.#head.add(collar);
    const visor = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.11, 0.06), m.visor);
    visor.position.set(0, 0.15, -0.18);
    this.#head.add(visor);

    for (let i = 0; i < 2; i += 1) {
      this.#arms.push(this.#limb(0.06, 0.05, m.leathers, m.leathers, m.gloves, 0.055));
      this.#legs.push(this.#limb(0.085, 0.065, m.leathers, m.leathers, m.boots, 0.08));
    }
    this.lean(0);
  }

  /** Lean into a turn: -1 is fully left, 1 fully right. @param {number} amount */
  lean(amount) {
    this.#lean = amount;
    this.#hips.position.x = amount * 0.14;
    this.#hips.rotation.z = -amount * 0.12;
    this.#torso.rotation.z = -amount * 0.22;
    this.#head.rotation.y = -amount * 0.35;
    this.#head.rotation.z = amount * 0.45;
    this.#pose();
  }

  #pose() {
    this.updateMatrixWorld(true);
    const shoulder = new THREE.Vector3();
    const hip = new THREE.Vector3();
    for (let i = 0; i < 2; i += 1) {
      const side = i === 0 ? -1 : 1;
      const inside = Math.sign(this.#lean) === side ? Math.abs(this.#lean) : 0;

      this.worldToLocal(this.#shoulders[i].getWorldPosition(shoulder));
      const grip = this.#grips[i];
      const elbow = shoulder.clone().lerp(grip, 0.5).add(new THREE.Vector3(side * 0.12, -0.08, 0.04));
      setLimb(this.#arms[i], shoulder, elbow, grip);

      this.worldToLocal(this.#hipJoints[i].getWorldPosition(hip));
      const peg = this.#pegs[i];
      const knee = new THREE.Vector3(hip.x + side * (0.14 + inside * 0.3), 0.78 - inside * 0.12, hip.z - 0.4);
      setLimb(this.#legs[i], hip, knee, peg);
    }
  }

  /**
   * Two segments with a ball at the joint and at the end (hand or boot).
   * @param {number} upperRadius @param {number} lowerRadius
   * @param {THREE.Material} upperMaterial @param {THREE.Material} lowerMaterial @param {THREE.Material} endMaterial
   * @param {number} endRadius
   */
  #limb(upperRadius, lowerRadius, upperMaterial, lowerMaterial, endMaterial, endRadius) {
    const limb = {
      upper: new THREE.Mesh(new THREE.CylinderGeometry(upperRadius, upperRadius * 0.9, 1, 7), upperMaterial),
      lower: new THREE.Mesh(new THREE.CylinderGeometry(lowerRadius, lowerRadius * 0.9, 1, 7), lowerMaterial),
      joint: new THREE.Mesh(new THREE.IcosahedronGeometry(upperRadius * 1.05, 0), upperMaterial),
      end: new THREE.Mesh(new THREE.IcosahedronGeometry(endRadius, 0), endMaterial),
    };
    this.add(limb.upper, limb.lower, limb.joint, limb.end);
    return limb;
  }
}

/**
 * @param {{ upper: THREE.Mesh, lower: THREE.Mesh, joint: THREE.Mesh, end: THREE.Mesh }} limb
 * @param {THREE.Vector3} from @param {THREE.Vector3} joint @param {THREE.Vector3} to
 */
function setLimb(limb, from, joint, to) {
  stretch(limb.upper, from, joint);
  stretch(limb.lower, joint, to);
  limb.joint.position.copy(joint);
  limb.end.position.copy(to);
}

/** Place a unit-height cylinder so it runs from a to b. @param {THREE.Mesh} mesh @param {THREE.Vector3} a @param {THREE.Vector3} b */
function stretch(mesh, a, b) {
  const direction = b.clone().sub(a);
  mesh.position.copy(a).addScaledVector(direction, 0.5);
  mesh.scale.set(1, direction.length(), 1);
  mesh.quaternion.setFromUnitVectors(UP, direction.normalize());
}

function materials() {
  /** @param {number} color */
  const flat = (color) => new THREE.MeshLambertMaterial({ color, flatShading: true });
  return {
    leathers: flat(COLOURS.leathers),
    accent: flat(COLOURS.accent),
    boots: flat(COLOURS.boots),
    gloves: flat(COLOURS.gloves),
    helmet: flat(COLOURS.helmet),
    visor: new THREE.MeshPhongMaterial({ color: COLOURS.visor, shininess: 120, specular: 0xcfe9f5 }),
  };
}
