// Low-poly villagers and goats
import * as THREE from 'three';

const KAMEEZ = ['#e8e2d2', '#7b93a8', '#5a6b52', '#8a6f55', '#30343c', '#c9b893', '#a34b3a'];
const SCARF = ['#d9d2c0', '#8c8475', '#a33b2e', '#4a4f52', '#c2a878', '#5d6b57'];
const SKIN = ['#8d5f42', '#a3714f', '#77492f'];
export function person(kit, base, R, sitting) {
  kit.solidKind = 1;
  buildPerson(kit, base, R, sitting);
  kit.solidKind = 0;
}
function buildPerson(kit, base, R, sitting) {
  // shalwar kameez, waistcoat, pakol or topi
  const cloth = KAMEEZ[(R() * KAMEEZ.length) | 0];
  const skin = SKIN[(R() * 3) | 0];
  const y = sitting ? -0.42 : 0;
  const waistcoat = R() < 0.55 ? ['#2e2a28', '#4b3a2c', '#39424a'][(R() * 3) | 0] : null;
  const swing = (R() - 0.5) * 0.3;
  const hatChance = R();
  const Matrix4 = THREE.Matrix4;
  const placed = (x, height, z, turnX = 0, turnZ = 0, scaleX = 1, scaleZ = 1) =>
    base
      .clone()
      .multiply(
        new Matrix4().compose(
          new THREE.Vector3(x, height, z),
          new THREE.Quaternion().setFromEuler(new THREE.Euler(turnX, 0, turnZ)),
          new THREE.Vector3(scaleX, 1, scaleZ),
        ),
      );
  const taper = (topRadius, bottomRadius, height, color, matrix, segments = 10) =>
    kit.add(new THREE.CylinderGeometry(bottomRadius, topRadius, height, segments, 1), color, matrix);
  for (const side of [-1, 1]) {
    if (sitting) {
      taper(0.085, 0.1, 0.46, cloth, placed(side * 0.1, 0.6, 0.23, Math.PI / 2));
      taper(0.055, 0.09, 0.5, cloth, placed(side * 0.1, 0.33, 0.46));
      kit.box(0.09, 0.07, 0.24, '#2a1d15', base, side * 0.1, 0.05, 0.5);
    } else {
      const footZ = side * swing * 0.3;
      taper(0.06, 0.12, 0.8, cloth, placed(side * 0.1, 0.48, footZ * 0.5, -footZ));
      kit.box(0.09, 0.07, 0.25, '#2a1d15', base, side * 0.1, 0.045, footZ + 0.04);
    }
    const armSwing = sitting ? -0.5 : -side * swing * 0.6;
    const shoulderX = side * 0.235;
    taper(
      0.055,
      0.07,
      0.32,
      cloth,
      placed(shoulderX + side * 0.02, 1.27 + y, Math.sin(-armSwing) * 0.14, armSwing, side * 0.13),
    );
    taper(
      0.05,
      0.056,
      0.3,
      cloth,
      placed(
        shoulderX + side * 0.05,
        1.0 + y,
        Math.sin(-armSwing) * 0.36 + 0.02,
        armSwing - 0.2,
        side * 0.06,
      ),
    );
    kit.sph(
      0.048,
      skin,
      base,
      shoulderX + side * 0.055,
      0.83 + y,
      Math.sin(-armSwing) * 0.5 + 0.06,
      1.3,
      0.8,
    );
  }
  taper(0.27, 0.19, sitting ? 0.36 : 0.62, cloth, placed(0, sitting ? 0.66 : 0.86, 0, 0, 0, 1, 0.68), 14);
  taper(0.185, 0.215, 0.36, waistcoat || cloth, placed(0, 1.28 + y, 0, 0, 0, 1, 0.62), 14);
  kit.sph(0.215, waistcoat || cloth, base, 0, 1.45 + y, 0, 0.38, 0.62);
  if (waistcoat) {
    taper(0.2, 0.195, 0.16, waistcoat, placed(0, 1.05 + y, 0, 0, 0, 1, 0.7), 14);
    kit.box(0.05, 0.42, 0.012, cloth, base, 0, 1.26 + y, 0.136);
  }
  taper(0.055, 0.052, 0.12, skin, placed(0, 1.54 + y, 0));
  head(kit, base, 1.665 + y, { skin, scarf: hatChance < 0.5 ? SCARF[(hatChance * 12) | 0] : null, R });
}

/** Faces are never drawn: heads are plain and round, or wrapped in a scarf. */
function head(kit, base, y, { skin, scarf, R }) {
  const ball = (color, height, z, width, tall, deep) =>
    kit.add(
      new THREE.SphereGeometry(1, 16, 12),
      color,
      base.clone().multiply(new THREE.Matrix4().makeScale(width, tall, deep).setPosition(0, height, z)),
    );
  const ring = (radius, thickness, height, z, tilt) =>
    kit.add(
      new THREE.TorusGeometry(radius, thickness, 6, 18).rotateX(Math.PI / 2 + tilt),
      scarf,
      base.clone().multiply(new THREE.Matrix4().makeTranslation(0, height, z)),
    );
  if (scarf) {
    // wound right round the head like desert travellers wear it, with a tail down the back
    ball(scarf, y + 0.012, 0, 0.118, 0.142, 0.126);
    ring(0.106, 0.022, y + 0.072, -0.004, 0.18);
    ring(0.112, 0.02, y + 0.02, 0, -0.2);
    ring(0.1, 0.034, y - 0.105, 0, 0.1);
    kit.box(0.15, 0.3, 0.03, scarf, base, 0.03, y - 0.2, -0.135, 0, 0, 0.08);
    return;
  }
  ball(skin, y, 0.004, 0.1, 0.122, 0.106);
  ball('#1b1410', y + 0.026, -0.024, 0.098, 0.104, 0.096); // hair, only on top and at the back
  if (R() < 0.7) {
    const cap = ['#c9bda2', '#6b5a45', '#ece6d6'][(R() * 3) | 0];
    kit.cyl(0.112, 0.06, cap, base, 0, y + 0.092, -0.006, 0.098, 16);
  }
}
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
