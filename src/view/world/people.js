// Villagers and goats
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

const KAMEEZ = ['#e8e2d2', '#7b93a8', '#5a6b52', '#8a6f55', '#30343c', '#c9b893', '#a34b3a'];
const SCARF = ['#d9d2c0', '#8c8475', '#a33b2e', '#4a4f52', '#c2a878', '#5d6b57'];
const VEST = ['#2e2a28', '#4b3a2c', '#39424a'];
const CAP = ['#c9bda2', '#6b5a45', '#ece6d6'];
const one = (R, list) => list[Math.floor(R() * list.length)];
const rgb = (color) => new THREE.Color(color).toArray();

/** Lists of people who belong to no stretch of road, such as those at a landslide. */
export const gatherings = new Set();

/** Somebody beside the road. They live in crowd.js. walks: free to stroll up and down, nothing keeps them here. */
export function person(kit, base, R, sitting = false, walks = false) {
  const cloth = one(R, KAMEEZ);
  const look = {
    cloth: rgb(cloth),
    vest: rgb(R() < 0.55 ? one(R, VEST) : cloth),
    skin: R(),
    size: 0.94 + R() * 0.1,
    beat: R() * 6.28,
  };
  const hat = R();
  look.hat = hat < 0.5 ? 0 : hat < 0.85 ? 1 : 2; // wrapped, cap, bare
  look.scarf = rgb(one(R, look.hat ? CAP : SCARF));
  const e = base.elements;
  const still = { phase: look.beat, stride: 0, wave: 0, head: 0, talk: 0, scared: 0 };
  kit.people.push({
    ...look,
    ...still,
    sits: sitting,
    walks,
    x: e[12],
    y: e[13],
    z: e[14],
    yaw: Math.atan2(e[8], e[10]),
  });
}

// ---------- their shape. Every corner knows its limb and its colour, see pose() in crowd.js
const LIMB = { body: 0, leg: 1, arm: 3, fore: 5, head: 7 }; // + 1 on the right side
const TONE = { cloth: 0, vest: 1, skin: 2, dark: 3, scarf: 4, cap: 5, hair: 6 };

/** rough: for people further away. */
function shape(sitting, rough = false) {
  const sides = (count) => (rough ? Math.max(4, Math.ceil(count / 2)) : count);
  const y = sitting ? -0.42 : 0;
  const parts = [];
  const add = (
    geometry,
    limb,
    tone,
    [x, height, z],
    [turnX, turnZ] = [0, 0],
    [wide, tall, deep] = [1, 1, 1],
  ) => {
    const part = geometry.index ? geometry.toNonIndexed() : geometry;
    for (const name of ['uv', 'uv1']) part.deleteAttribute(name);
    part.applyMatrix4(
      new THREE.Matrix4().compose(
        new THREE.Vector3(x, height, z),
        new THREE.Quaternion().setFromEuler(new THREE.Euler(turnX, 0, turnZ)),
        new THREE.Vector3(wide, tall, deep),
      ),
    );
    const marks = new Float32Array(part.attributes.position.count * 2).map((_, i) => (i % 2 ? tone : limb));
    parts.push(part.setAttribute('aPart', new THREE.BufferAttribute(marks, 2)));
  };
  /** A tube without ends. low and high are its radius at the bottom and at the top. */
  const tube = (low, high, height, sides = 7) =>
    new THREE.CylinderGeometry(high, low, height, sides, 1, true);
  const ball = (around, rows) => new THREE.SphereGeometry(1, sides(around), rough ? 4 : rows);
  const { body, leg, arm, fore, head } = LIMB;
  for (const side of [-1, 1]) {
    const right = side > 0 ? 1 : 0;
    const shoe = () => new THREE.BoxGeometry(0.09, 0.07, 0.25);
    if (sitting) {
      add(tube(0.085, 0.1, 0.46), body, TONE.cloth, [side * 0.1, 0.6, 0.23], [Math.PI / 2, 0]);
      add(tube(0.06, 0.09, 0.5), body, TONE.cloth, [side * 0.1, 0.33, 0.46]);
      add(shoe(), body, TONE.dark, [side * 0.1, 0.05, 0.5]);
    } else {
      add(tube(0.065, 0.12, 0.8, 8), leg + right, TONE.cloth, [side * 0.1, 0.48, 0]);
      add(shoe(), leg + right, TONE.dark, [side * 0.1, 0.045, 0.04]);
    }
    const reach = sitting ? 0.06 : 0;
    add(tube(0.058, 0.074, 0.34), arm + right, TONE.cloth, [side * 0.255, 1.27 + y, 0], [0, side * 0.13]);
    add(
      tube(0.046, 0.06, 0.3),
      fore + right,
      TONE.cloth,
      [side * 0.285, 1 + y, 0.02 + reach],
      [-0.12, side * 0.05],
    );
    add(
      ball(7, 5),
      fore + right,
      TONE.skin,
      [side * 0.29, 0.83 + y, 0.05 + reach],
      [0, 0],
      [0.045, 0.062, 0.04],
    );
  }
  // one smooth outline from hem to neck: the long shirt, and a waistcoat over its upper half
  const outline = (points) =>
    new THREE.LatheGeometry(
      points.map(([r, h]) => new THREE.Vector2(r, h)),
      sides(14),
    );
  const hem = sitting ? 0.9 : 0.55;
  const shirt = outline([
    [sitting ? 0.235 : 0.262, hem],
    [sitting ? 0.215 : 0.232, hem + 0.16],
    [0.19, 1.0],
    [0.186, 1.06],
  ]);
  add(shirt, body, TONE.cloth, [0, y, 0], [0, 0], [1, 1, 0.68]);
  const chest = outline([
    [0.199, 0.96],
    [0.19, 1.06],
    [0.205, 1.22],
    [0.22, 1.36],
    [0.205, 1.44],
    [0.14, 1.495],
    [0.058, 1.53],
  ]);
  add(chest, body, TONE.vest, [0, y, 0], [0, 0], [1, 1, 0.66]);
  add(new THREE.BoxGeometry(0.05, 0.42, 0.014), body, TONE.cloth, [0, 1.25 + y, 0.138], [0.03, 0]);
  add(tube(0.066, 0.05, 0.14), body, TONE.skin, [0, 1.55 + y, 0]);

  // faces are never drawn: heads are plain and round, or wrapped in a scarf
  const top = 1.665 + y;
  const ring = (radius, thick) =>
    new THREE.TorusGeometry(radius, thick, rough ? 3 : 5, sides(12)).rotateX(Math.PI / 2);
  add(ball(12, 9), head, TONE.scarf, [0, top + 0.012, 0], [0, 0], [0.118, 0.142, 0.126]);
  if (!rough) add(ring(0.106, 0.022), head, TONE.scarf, [0, top + 0.072, -0.004], [0.18, 0]);
  if (!rough) add(ring(0.112, 0.02), head, TONE.scarf, [0, top + 0.02, 0], [-0.2, 0]);
  add(ring(0.1, 0.034), head, TONE.scarf, [0, top - 0.105, 0], [0.1, 0]);
  add(new THREE.BoxGeometry(0.15, 0.3, 0.03), head, TONE.scarf, [0.03, top - 0.2, -0.135], [0.08, 0]);
  add(ball(12, 9), head, 7, [0, top, 0.004], [0, 0], [0.1, 0.122, 0.106]);
  add(ball(11, 7), head, TONE.hair, [0, top + 0.026, -0.024], [0, 0], [0.098, 0.104, 0.096]);
  add(new THREE.CylinderGeometry(0.098, 0.112, 0.06, sides(12)), head, TONE.cap, [0, top + 0.092, -0.006]);
  return mergeGeometries(parts);
}
export const standingShape = () => shape(false);
export const farShape = () => shape(false, true);
export const sittingShape = () => shape(true);

export function goat(kit, base, R) {
  kit.solidKind = 2;
  buildGoat(kit, base, R);
  kit.solidKind = 0;
}
function buildGoat(kit, base, R) {
  const coatColor = ['#2b241f', '#e6ddcb', '#7a5236', '#4d3a2b'][(R() * 4) | 0];
  kit.box(0.32, 0.36, 0.8, coatColor, base, 0, 0.62, 0);
  for (const [legX, legZ] of [
    [-0.11, -0.3],
    [0.11, -0.3],
    [-0.11, 0.3],
    [0.11, 0.3],
  ])
    kit.box(0.07, 0.48, 0.07, coatColor, base, legX, 0.24, legZ);
  const grazing = R() < 0.5;
  kit.box(0.15, 0.18, 0.32, coatColor, base, 0, grazing ? 0.38 : 0.98, 0.55, 0, 0, grazing ? 0.9 : 0.3);
  kit.box(0.03, 0.2, 0.04, '#1a1613', base, -0.05, grazing ? 0.5 : 1.13, 0.48, 0, 0, -0.5);
  kit.box(0.03, 0.2, 0.04, '#1a1613', base, 0.05, grazing ? 0.5 : 1.13, 0.48, 0, 0, -0.5);
}
