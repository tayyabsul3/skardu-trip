// Gloved hands on the grips, and the sleeves you see through the rider's eyes
import * as THREE from 'three';

const vec = (x, y, z) => new THREE.Vector3(x, y, z);
const INDEX_TO_LITTLE = [
  { across: 0.0315, radius: 0.0108, reach: 1 },
  { across: 0.0105, radius: 0.0113, reach: 1.08 },
  { across: -0.0105, radius: 0.0108, reach: 1.03 },
  { across: -0.0305, radius: 0.0095, reach: 0.9 },
];

/** A finger: a tube that narrows to the tip, thicker at the joints and pinched between them. */
function fingerShape(points, radius, joints) {
  const curve = new THREE.CatmullRomCurve3(points);
  const rings = 26;
  const sides = 12;
  const geometry = new THREE.TubeGeometry(curve, rings, 1, sides);
  const { position } = geometry.attributes;
  const point = new THREE.Vector3();
  for (let ring = 0; ring <= rings; ring++) {
    const along = ring / rings;
    const centre = curve.getPointAt(along);
    let size = radius * (1 - along * 0.2);
    for (const joint of joints) {
      size += radius * 0.1 * Math.exp(-(((along - joint) / 0.07) ** 2));
      size -= radius * 0.07 * Math.exp(-(((along - joint - 0.13) / 0.05) ** 2));
    }
    // round off the tip
    if (along > 0.88) size *= Math.sqrt(Math.max(0, 1 - ((along - 0.88) / 0.12) ** 2));
    for (let side = 0; side <= sides; side++) {
      const i = ring * (sides + 1) + side;
      point.fromBufferAttribute(position, i).sub(centre).multiplyScalar(size).add(centre);
      position.setXYZ(i, point.x, point.y, point.z);
    }
  }
  geometry.computeVertexNormals();
  return geometry;
}

/** Hand space: x runs along the grip, y is up, z points back to the rider. The grip is at the origin. */
export const WRIST = vec(0, 0.03, 0.09);

/** Returns the parts of a gloved fist. side: -1 left, 1 right. */
export function grippingHand(side, { mesh, loft, rbox, glove, panel, armour, stitch }) {
  const parts = [];
  // back of the hand, from the wrist to the knuckles
  const back = loft(
    [
      [-0.012, 0.001],
      [-0.008, 0.026, 0.02],
      [0.012, 0.03, 0.0205],
      [0.04, 0.038, 0.0195, 0, 0.002, 2.4],
      [0.068, 0.0425, 0.0175, 0, 0.002, 2.6],
      [0.086, 0.0415, 0.0145, 0, -0.001, 2.6],
      [0.098, 0.036, 0.009, 0, -0.006, 2.4],
      [0.102, 0.001],
    ],
    { seg: 30, sub: 5 },
  ).rotateX(-Math.PI / 2);
  parts.push(mesh(back, glove, 0, WRIST.y, WRIST.z));

  // a softer panel and two seams on top
  parts.push(mesh(rbox(0.046, 0.008, 0.044, 0.004, 4), panel, 0, 0.0475, 0.042, 0.02));
  for (const x of [-0.0265, 0.0265]) {
    const seam = new THREE.CatmullRomCurve3([
      vec(x * 0.8, 0.0475, 0.076),
      vec(x, 0.0495, 0.05),
      vec(x * 1.05, 0.0475, 0.016),
    ]);
    parts.push(mesh(new THREE.TubeGeometry(seam, 12, 0.0009, 5), stitch));
  }

  for (const { across, radius, reach } of INDEX_TO_LITTLE) {
    const x = -side * across; // the index finger is next to the switches
    const finger = [
      vec(x, 0.033, 0.012),
      vec(x, 0.0345, -0.006),
      vec(x, 0.0285, -0.0245 * reach),
      vec(x, 0.009, -0.0345 * reach),
      vec(x, -0.0125, -0.029 * reach),
      vec(x, -0.0265, -0.012),
      vec(x, -0.0255, 0.007),
    ];
    parts.push(mesh(fingerShape(finger, radius, [0.12, 0.42, 0.7]), glove));
    // knuckle guard, and a flex panel on the first bone
    parts.push(mesh(rbox(0.0175, 0.009, 0.019, 0.004, 4), armour, x, 0.0445, 0.0015, -0.12));
    parts.push(mesh(rbox(radius * 1.5, 0.005, 0.012, 0.002, 3), panel, x, 0.0375, -0.0195 * reach, -0.62));
  }

  // thumb, round the inside of the grip
  const thumb = [
    vec(-side * 0.026, 0.026, 0.06),
    vec(-side * 0.042, 0.02, 0.041),
    vec(-side * 0.0535, 0.006, 0.026),
    vec(-side * 0.0545, -0.012, 0.0115),
    vec(-side * 0.0485, -0.025, -0.004),
  ];
  parts.push(mesh(fingerShape(thumb, 0.0135, [0.45, 0.72]), glove));
  return parts;
}

export const EYE_VIEW_ARM = { upper: 0.37, lower: 0.35 };

/** Folds that run round a sleeve, deepest near the elbow and the cuff. */
const sleeveFolds = (elbow, cuff, seed) => (y, angle) => {
  const near = (place, width) => Math.exp(-(((y - place) / width) ** 2));
  const depth = 0.022 + 0.055 * near(elbow, 0.09) + 0.045 * near(cuff, 0.06);
  return (
    Math.sin(y * 88 + Math.sin(angle + seed) * 2.4 + Math.sin(angle * 2 - seed)) * depth +
    Math.sin(angle * 2 + y * 9 + seed) * 0.012
  );
};

/** Forearm for the rider's own view. y runs from the elbow to the wrist. */
export function sleeveForearm(side, { mesh, loft, rbox, cloth, dark, glove, panel, metal, stitch }) {
  const length = EYE_VIEW_ARM.lower;
  const end = length - 0.07;
  const parts = [
    mesh(
      loft(
        [
          [-0.05, 0.001],
          [-0.035, 0.036],
          [0, 0.05, 0.052],
          [0.07, 0.0515, 0.053],
          [0.15, 0.0455, 0.047],
          [end - 0.045, 0.0395, 0.04],
          [end - 0.012, 0.0385, 0.0385],
          [end, 0.036],
          [end + 0.001, 0.03],
        ],
        { seg: 40, sub: 12, tile: 7, fold: sleeveFolds(0, end - 0.03, side * 2) },
      ),
      cloth,
    ),
    // cuff band with a press stud
    mesh(
      loft(
        [
          [end - 0.02, 0.034],
          [end - 0.018, 0.0405],
          [end + 0.004, 0.0398],
          [end + 0.006, 0.03],
        ],
        { seg: 32, sub: 3 },
      ),
      dark,
    ),
    // glove gauntlet, narrowing into the wrist
    mesh(
      loft(
        [
          [end - 0.004, 0.026],
          [end + 0.001, 0.0355, 0.034],
          [end + 0.022, 0.0325, 0.0295],
          [length - 0.018, 0.0275, 0.0235],
          [length, 0.0275, 0.0215],
          [length + 0.012, 0.022, 0.018],
          [length + 0.02, 0.001],
        ],
        { seg: 30, sub: 5 },
      ),
      glove,
    ),
    // wrist strap
    mesh(
      loft(
        [
          [length - 0.034, 0.024],
          [length - 0.033, 0.0318, 0.0282],
          [length - 0.018, 0.0298, 0.026],
          [length - 0.017, 0.022],
        ],
        { seg: 30, sub: 2 },
      ),
      panel,
    ),
  ];
  // zip and seam along the top of the sleeve (its -z side)
  for (const [angle, radius, material] of [
    [-Math.PI * 0.5 + side * 0.55, 0.002, metal],
    [-Math.PI * 0.5 - side * 0.5, 0.0013, stitch],
  ]) {
    const line = [0.02, 0.08, 0.15, 0.21, end - 0.02].map((y) => {
      const out = y < 0.1 ? 0.0535 : y < 0.18 ? 0.0482 : y < 0.22 ? 0.0432 : 0.041;
      return vec(Math.cos(angle) * out, y, Math.sin(angle) * out);
    });
    parts.push(mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(line), 20, radius, 5), material));
  }
  return parts;
}

/** Upper arm for the rider's own view. It leaves the picture before the shoulder. */
export function sleeveUpperArm(side, { mesh, loft, cloth }) {
  const length = EYE_VIEW_ARM.upper;
  const shape = loft(
    [
      [0.06, 0.001],
      [0.075, 0.05],
      [0.16, 0.057, 0.06],
      [length - 0.06, 0.053, 0.055],
      [length, 0.05, 0.052],
      [length + 0.035, 0.036],
      [length + 0.05, 0.001],
    ],
    { seg: 40, sub: 8, tile: 7, fold: sleeveFolds(length, 0.1, side * 3) },
  );
  return [mesh(shape, cloth)];
}
