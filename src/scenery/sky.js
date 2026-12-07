// @ts-check
import * as THREE from "three";

/**
 * Sky pieces shared by the games: a gradient background and a soft sun sprite.
 * Drawn on small canvases, so there are no image files.
 */

/**
 * A vertical gradient for scene.background: `stops` run from the top of the screen (0) to
 * the bottom (1). Make the last colour the fog colour so the ground fades into the sky.
 * @param {[number, string][]} stops
 */
export function skyTexture(stops) {
  const canvas = document.createElement("canvas");
  canvas.width = 2;
  canvas.height = 256;
  const context = /** @type {CanvasRenderingContext2D} */ (canvas.getContext("2d"));
  const gradient = context.createLinearGradient(0, 0, 0, 256);
  for (const [offset, colour] of stops) gradient.addColorStop(offset, colour);
  context.fillStyle = gradient;
  context.fillRect(0, 0, 2, 256);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

/**
 * A soft sun: a bright core fading into a glow. Keep it inside the camera's far plane.
 * @param {THREE.Vector3} position @param {number} size
 */
export function sunSprite(position, size) {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 128;
  const context = /** @type {CanvasRenderingContext2D} */ (canvas.getContext("2d"));
  const gradient = context.createRadialGradient(64, 64, 0, 64, 64, 64);
  gradient.addColorStop(0, "rgba(255, 253, 235, 1)");
  gradient.addColorStop(0.22, "rgba(255, 244, 196, 1)");
  gradient.addColorStop(0.3, "rgba(255, 236, 170, 0.45)");
  gradient.addColorStop(1, "rgba(255, 236, 170, 0)");
  context.fillStyle = gradient;
  context.fillRect(0, 0, 128, 128);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  const sun = new THREE.Sprite(new THREE.SpriteMaterial({ map: texture, fog: false, depthWrite: false }));
  sun.position.copy(position);
  sun.scale.setScalar(size);
  return sun;
}
