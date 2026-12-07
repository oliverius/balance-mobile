// @ts-check
import * as THREE from "three";

/**
 * A low-poly skier in an athletic stance (knees bent, hands forward, poles back) who carves
 * into turns: the skis tip onto their edges and point into the turn, the whole body
 * inclines towards the inside, and the upper body stays more level, like a real skier.
 *
 * The origin is on the snow between the boots; forward is -z. Legs and arms are re-stretched
 * between their joints every pose, so the boots stay in the bindings whatever the body does.
 */

const COLOURS = {
  jacket: 0x7a4fd6,
  jacketDark: 0x4e2f96,
  trim: 0xf2c14e,
  trousers: 0x2c3036,
  boots: 0x15191c,
  gloves: 0x15191c,
  helmet: 0x1b1e23,
  goggles: 0xf08a24,
  skis: 0xe8553a,
  poles: 0xc9cfd6,
};

const HIP_HEIGHT = 0.86;
const TORSO_FORWARD = 0.5; // radians the back tips forward from upright
const STANCE = 0.16; // half the distance between the skis
const UP = new THREE.Vector3(0, 1, 0);

/** @typedef {{ upper: THREE.Mesh, lower: THREE.Mesh, joint: THREE.Mesh }} Limb */

export class Skier extends THREE.Group {
  #skis = new THREE.Group();
  /** @type {THREE.Group[]} */
  #skiPair = [];
  #boots = [new THREE.Object3D(), new THREE.Object3D()];
  /** Everything above the boots; it inclines about the feet. */
  #body = new THREE.Group();
  #hips = new THREE.Group();
  #torso = new THREE.Group();
  #head = new THREE.Group();
  #shoulders = [new THREE.Object3D(), new THREE.Object3D()];
  #hands = [new THREE.Group(), new THREE.Group()];
  #hipJoints = [new THREE.Object3D(), new THREE.Object3D()];
  /** @type {Limb[]} */
  #arms = [];
  /** @type {Limb[]} */
  #legs = [];
  #lean = 0;

  constructor() {
    super();
    const m = materials();

    // Skis, each with a boot on it
    this.add(this.#skis);
    for (const [i, x] of [-STANCE, STANCE].entries()) {
      const ski = new THREE.Group();
      ski.position.x = x;
      const board = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.03, 1.6), m.skis);
      board.position.set(0, 0.015, 0.05);
      ski.add(board);
      const tip = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.03, 0.26), m.skis);
      tip.position.set(0, 0.06, -0.85);
      tip.rotation.x = 0.45;
      ski.add(tip);
      const boot = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.22, 0.34), m.boots);
      boot.position.set(0, 0.13, 0.02);
      ski.add(boot);
      this.#boots[i].position.set(0, 0.24, 0.02);
      ski.add(this.#boots[i]);
      this.#skiPair.push(ski);
      this.#skis.add(ski);
    }

    this.add(this.#body);
    this.#hips.position.set(0, HIP_HEIGHT, 0.12);
    this.#body.add(this.#hips);
    const seat = new THREE.Mesh(new THREE.SphereGeometry(0.19, 10, 8), m.trousers);
    seat.scale.set(1.3, 0.8, 1);
    this.#hips.add(seat);
    for (const [i, x] of [-0.13, 0.13].entries()) {
      this.#hipJoints[i].position.set(x, -0.03, 0);
      this.#hips.add(this.#hipJoints[i]);
    }

    // Torso: a padded ski jacket, broad at the chest, tipping forward from the hips. +z is the back.
    this.#torso.rotation.x = -TORSO_FORWARD;
    this.#hips.add(this.#torso);
    const jacket = new THREE.Mesh(new THREE.CapsuleGeometry(0.21, 0.26, 4, 12), m.jacket);
    jacket.position.y = 0.3;
    jacket.scale.set(1.2, 1, 0.85);
    this.#torso.add(jacket);
    // A darker yoke over the shoulders: from behind it reads as the back curving away under
    // a head that looks down the slope, instead of a flat, narrow back.
    const yoke = new THREE.Mesh(new THREE.SphereGeometry(0.218, 12, 6, 0, Math.PI * 2, 0, Math.PI * 0.42), m.jacketDark);
    yoke.position.y = 0.43;
    yoke.scale.set(1.2, 1, 0.85);
    this.#torso.add(yoke);
    const hem = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.23, 0.07, 14), m.trim);
    hem.position.y = 0.08;
    hem.scale.set(1.15, 1, 0.85);
    this.#torso.add(hem);
    for (const [i, x] of [-0.21, 0.21].entries()) {
      this.#shoulders[i].position.set(x, 0.45, 0);
      this.#torso.add(this.#shoulders[i]);
    }

    // Head: helmet and goggles, counter-tipped to look down the slope.
    this.#head.position.set(0, 0.7, -0.03);
    this.#head.rotation.x = TORSO_FORWARD * 0.8;
    this.#torso.add(this.#head);
    // A dark neck gaiter between the jacket and the helmet, so there's a visible neck.
    const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.13, 0.16, 10), m.trousers);
    collar.position.y = -0.04;
    this.#head.add(collar);
    const helmet = new THREE.Mesh(new THREE.SphereGeometry(0.19, 10, 7, 0, Math.PI * 2, 0, Math.PI * 0.62), m.helmet);
    helmet.position.y = 0.1;
    helmet.scale.set(0.95, 1, 1.08);
    this.#head.add(helmet);
    const face = new THREE.Mesh(new THREE.SphereGeometry(0.15, 8, 6), m.trousers);
    face.position.y = 0.1;
    this.#head.add(face);
    const strap = new THREE.Mesh(new THREE.CylinderGeometry(0.185, 0.185, 0.055, 12, 1, true), m.goggles);
    strap.position.y = 0.11;
    strap.scale.set(0.95, 1, 1.08);
    this.#head.add(strap);
    const lens = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.09, 0.05), m.goggles);
    lens.position.set(0, 0.11, -0.185);
    this.#head.add(lens);

    // Hands hold the poles; the poles point down and back, baskets near the snow.
    for (const [i, side] of [-1, 1].entries()) {
      const hand = this.#hands[i];
      this.#body.add(hand);
      hand.add(new THREE.Mesh(new THREE.IcosahedronGeometry(0.07, 0), m.gloves));
      const pole = new THREE.Group();
      pole.rotation.set(-0.55, 0, side * 0.12);
      const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 1.15, 5), m.poles);
      shaft.position.y = -0.5;
      pole.add(shaft);
      const basket = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.01, 8), m.boots);
      basket.position.y = -0.98;
      pole.add(basket);
      hand.add(pole);

      // Padded sleeves and ski trousers: thick, so the skier looks dressed for the snow.
      this.#arms.push(this.#limb(this.#body, 0.075, 0.068, m.jacket, m.jacket));
      this.#legs.push(this.#limb(this, 0.11, 0.095, m.trousers, m.trousers));
    }
    this.pose(0, 0, 0);
  }

  /**
   * @param {number} lean   -1 fully left .. 1 fully right
   * @param {number} time   seconds, for the pole swing
   * @param {number} effort 0 standing still .. 1 skiing at full speed
   */
  pose(lean, time, effort) {
    this.#lean = lean;
    // Carving: skis on their edges and pointing into the turn, the body inclined inwards,
    // hips a little further in, shoulders and head kept nearer level.
    for (const ski of this.#skiPair) ski.rotation.z = -lean * 0.45;
    this.#skis.rotation.y = -lean * 0.3;
    this.#skiPair[0].position.z = lean < 0 ? lean * 0.12 : 0; // inside ski slightly ahead
    this.#skiPair[1].position.z = lean > 0 ? -lean * 0.12 : 0;
    this.#body.rotation.z = -lean * 0.35;
    this.#body.rotation.y = -lean * 0.15;
    this.#hips.position.x = lean * 0.08;
    this.#torso.rotation.z = lean * 0.15;
    this.#head.rotation.y = -lean * 0.25;
    this.#head.rotation.z = lean * 0.15;

    for (const [i, side] of [-1, 1].entries()) {
      const swing = Math.sin(time * 2.6 + i * Math.PI) * 0.07 * effort;
      this.#hands[i].position.set(side * 0.4, HIP_HEIGHT - 0.02, -0.22 + swing);
    }
    this.#placeLimbs();
  }

  #placeLimbs() {
    this.updateMatrixWorld(true);
    const v = new THREE.Vector3();
    for (const [i, side] of [-1, 1].entries()) {
      // Arms live in the body's space, so they move with its inclination.
      const shoulder = this.#body.worldToLocal(this.#shoulders[i].getWorldPosition(v.set(0, 0, 0))).clone();
      const hand = this.#hands[i].position;
      const elbow = shoulder.clone().lerp(hand, 0.5).add(new THREE.Vector3(side * 0.1, -0.05, 0.06));
      setLimb(this.#arms[i], shoulder, elbow, hand);

      // Legs live in the skier's space: from the hip to the boot on its ski.
      const hip = this.worldToLocal(this.#hipJoints[i].getWorldPosition(v.set(0, 0, 0))).clone();
      const boot = this.worldToLocal(this.#boots[i].getWorldPosition(new THREE.Vector3()));
      const inside = Math.sign(this.#lean) === side ? Math.abs(this.#lean) : 0;
      const knee = hip.clone().lerp(boot, 0.5).add(new THREE.Vector3(side * 0.03 + this.#lean * 0.1 - inside * side * 0.02, 0, -0.26));
      setLimb(this.#legs[i], hip, knee, boot);
    }
  }

  /**
   * Two segments with a ball at the joint, added to parent.
   * @param {THREE.Object3D} parent @param {number} upperRadius @param {number} lowerRadius
   * @param {THREE.Material} upperMaterial @param {THREE.Material} lowerMaterial
   * @returns {Limb}
   */
  #limb(parent, upperRadius, lowerRadius, upperMaterial, lowerMaterial) {
    const limb = {
      upper: new THREE.Mesh(new THREE.CylinderGeometry(upperRadius, upperRadius * 0.9, 1, 7), upperMaterial),
      lower: new THREE.Mesh(new THREE.CylinderGeometry(lowerRadius, lowerRadius * 0.9, 1, 7), lowerMaterial),
      joint: new THREE.Mesh(new THREE.IcosahedronGeometry(upperRadius * 1.05, 0), upperMaterial),
    };
    parent.add(limb.upper, limb.lower, limb.joint);
    return limb;
  }
}

/** @param {Limb} limb @param {THREE.Vector3} from @param {THREE.Vector3} joint @param {THREE.Vector3} to */
function setLimb(limb, from, joint, to) {
  stretch(limb.upper, from, joint);
  stretch(limb.lower, joint, to);
  limb.joint.position.copy(joint);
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
    jacket: flat(COLOURS.jacket),
    jacketDark: flat(COLOURS.jacketDark),
    trim: flat(COLOURS.trim),
    trousers: flat(COLOURS.trousers),
    boots: flat(COLOURS.boots),
    gloves: flat(COLOURS.gloves),
    helmet: flat(COLOURS.helmet),
    goggles: flat(COLOURS.goggles),
    skis: flat(COLOURS.skis),
    poles: new THREE.MeshLambertMaterial({ color: COLOURS.poles }),
  };
}
