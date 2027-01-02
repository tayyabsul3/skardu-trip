// Small parts shared by every vehicle: wheels, plates, bars and luggage
import * as THREE from 'three';

export const IDENTITY = new THREE.Matrix4();
export const GLASS = '#0d1419';
export const CHROME = '#c9ccd0';
export const TRIM = '#1c1e20';
export const pick = (R, list) => list[Math.floor(R() * list.length)];

/** Cross-sections from the centre outwards: [distance from the axle, across the wheel], as shares of the size. */
const TYRE = [
  [0.64, -0.5],
  [0.9, -0.5],
  [0.98, -0.42],
  [1, -0.3],
  [1, 0.3],
  [0.98, 0.42],
  [0.9, 0.5],
  [0.64, 0.5],
];
const RIM = [
  [0.68, 0.48],
  [0.64, 0.5],
  [0.61, 0.42],
  [0.58, 0.05],
  [0.001, 0.05],
];
const COVER = [
  [0.62, 0.38],
  [0.56, 0.43],
  [0.24, 0.43],
  [0.16, 0.5],
  [0.001, 0.51],
];
const STEEL_DISC = [
  [0.6, 0.3],
  [0.46, 0.22],
  [0.4, 0.34],
  [0.24, 0.36],
  [0.2, 0.44],
  [0.001, 0.46],
];

/** style: 'steel' (pressed disc), 'cover' (plastic wheel cover), 'alloy' (spokes) or 'truck' (steel with big nuts). */
/** rims: colour of alloy spokes. */
export function vwheel(kit, x, z, radius, width, style = 'steel', rims = '#c9ccd0') {
  const side = Math.sign(x) || 1;
  const centre = new THREE.Matrix4().makeTranslation(x, radius, z);
  const turn = (profile, segments) => {
    const points = profile.map(([out, across]) => new THREE.Vector2(out * radius, across * width));
    return new THREE.LatheGeometry(points, segments).rotateZ((-Math.PI / 2) * side);
  };
  /** A part at a clock angle on the outer face. */
  const onFace = (angle, distance, depth) =>
    centre
      .clone()
      .multiply(new THREE.Matrix4().makeRotationX(angle))
      .multiply(new THREE.Matrix4().makeTranslation(side * width * depth, radius * distance, 0));
  const disc = (radius, depth, thickness, color, group) =>
    kit.add(
      new THREE.CylinderGeometry(radius, radius, thickness, 24).rotateZ(Math.PI / 2),
      color,
      centre.clone().multiply(new THREE.Matrix4().makeTranslation(side * width * depth, 0, 0)),
      group,
    );

  kit.add(turn(TYRE, 30), '#141414', centre);
  if (style === 'alloy') {
    kit.add(turn(RIM, 30), '#3a3d40', centre, 'm');
    disc(radius * 0.4, 0.12, 0.012, '#6a6d70', 'm'); // brake disc
    const spokes = 5;
    for (let i = 0; i < spokes; i++)
      for (const spread of [-0.13, 0.13]) {
        const spoke = new THREE.BoxGeometry(width * 0.14, radius * 0.5, radius * 0.085);
        kit.add(spoke, rims, onFace((i / spokes) * Math.PI * 2 + spread, 0.37, 0.38), 'm');
      }
    disc(radius * 0.15, 0.42, 0.02, rims, 'm');
    disc(radius * 0.08, 0.47, 0.012, '#26282b');
  } else if (style === 'cover') {
    kit.add(turn(RIM, 28), '#8d9194', centre, 'm');
    kit.add(turn(COVER, 28), '#c3c6c9', centre, 'c');
    const slots = 8;
    for (let i = 0; i < slots; i++) {
      const slot = new THREE.BoxGeometry(width * 0.05, radius * 0.17, radius * 0.1);
      kit.add(slot, '#1a1c1e', onFace((i / slots) * Math.PI * 2, 0.44, 0.435));
    }
    return;
  } else {
    kit.add(turn(RIM, 26), '#a9acae', centre, 'm');
    kit.add(turn(STEEL_DISC, 26), '#c4c6c8', centre, 'm');
    const holes = 8;
    for (let i = 0; i < holes; i++) {
      const hole = new THREE.CylinderGeometry(radius * 0.05, radius * 0.05, 0.012, 8).rotateZ(Math.PI / 2);
      kit.add(hole, '#101112', onFace((i / holes) * Math.PI * 2, 0.49, 0.25));
    }
  }
  const nuts = style === 'truck' ? 8 : 5;
  const nutSize = radius * (style === 'truck' ? 0.045 : 0.03);
  for (let i = 0; i < nuts; i++) {
    const nut = new THREE.CylinderGeometry(nutSize, nutSize, width * 0.1, 6).rotateZ(Math.PI / 2);
    kit.add(nut, '#85888b', onFace((i / nuts) * Math.PI * 2, style === 'truck' ? 0.31 : 0.22, 0.42), 'm');
  }
}
/** A bar between two points, thicker at one end if needed. */
export function bar(kit, from, to, startRadius, endRadius, color, group = 0, sides = 8) {
  const start = new THREE.Vector3(...from);
  const end = new THREE.Vector3(...to);
  const direction = end.clone().sub(start);
  const matrix = new THREE.Matrix4().compose(
    start.clone().add(end).multiplyScalar(0.5),
    new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), direction.clone().normalize()),
    new THREE.Vector3(1, 1, 1),
  );
  kit.add(
    new THREE.CylinderGeometry(endRadius, startRadius, direction.length(), sides),
    color,
    matrix,
    group,
  );
}

/** Pakistani plates: white with a green strip. */
export function plate(kit, y, z) {
  kit.box(0.42, 0.12, 0.015, '#f1f1ea', IDENTITY, 0, y, z);
  kit.box(0.07, 0.12, 0.018, '#0f6b3c', IDENTITY, -0.175, y, z);
}

/** Cylinder axis turned to point forwards. */
export const turned = (x, y, z) =>
  new THREE.Matrix4().makeTranslation(x, y, z).multiply(new THREE.Matrix4().makeRotationX(Math.PI / 2));

export function luggage(kit, R, roof, from, to, half) {
  for (const x of [-half + 0.08, half - 0.08])
    kit.box(0.03, 0.04, to - from, '#b9bcc0', IDENTITY, x, roof + 0.05, (from + to) / 2, 0, 'm');
  for (let z = from + 0.2; z < to; z += 0.42)
    kit.box(
      half * (1.1 + R() * 0.4),
      0.22 + R() * 0.14,
      0.38,
      pick(R, ['#8e2f2a', '#2f5688', '#5a7a3a', '#a8763a', '#4a4a50']),
      IDENTITY,
      (R() - 0.5) * 0.14,
      roof + 0.2,
      z,
      R() * 0.15,
    );
}
