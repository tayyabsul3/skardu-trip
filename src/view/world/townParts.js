// Pieces shared by the town buildings: shop fronts, roofs, windows, street clutter.
// Local axes: +x runs along the street, +z faces the road, the front wall is at z = 0
import { shading } from '../engine/gfx.js';
import * as THREE from 'three';
import { paintOf } from '../engine/kit.js';

export const pick = (R, list) => list[Math.floor(R() * list.length)];
export const at = (base, x, y, z, turnY = 0) =>
  base.clone().multiply(new THREE.Matrix4().makeRotationY(turnY).setPosition(x, y, z));

/** Ground position facing the road. `front` is the distance from the tarmac line to the front wall. */
export function plot(road, distance, side, front) {
  const turn = side > 0 ? -Math.PI / 2 : Math.PI / 2;
  return road.frame(distance, side * front, true).multiply(new THREE.Matrix4().makeRotationY(turn));
}

const SHUTTERS = ['#51707e', '#4f7a5a', '#8a4436', '#6c6f72', '#2f5f8a', '#8d8f8c'];
const GOODS = [
  '#7d3b30',
  '#a88448',
  '#4a6350',
  '#b9b2a0',
  '#4a5f73',
  '#94683f',
  '#6f5f58',
  '#c8bfa8',
  '#5a4a3a',
];

/** One shop: open with goods outside, or a closed roller shutter. x is its middle. */
export function shop(kit, base, x, width, R, { board, z = 0, height = 2.5, open = R() < 0.72 } = {}) {
  if (open) {
    kit.box(width - 0.3, height, 0.08, '#3a2c20', base, x, height / 2 + 0.12, z + 0.02);
    kit.box(width - 0.7, height - 0.8, 0.06, '#ffc97a', base, x, height / 2 + 0.35, z + 0.05, 0, 1);
    // shelves of stock at the back, crates and sacks out front
    for (const shelf of [0.95, 1.5, 2.05])
      for (let along = -width / 2 + 0.5; along < width / 2 - 0.3; along += 0.42)
        kit.box(0.3, 0.26 + R() * 0.16, 0.12, pick(R, GOODS), base, x + along, shelf + 0.1, z + 0.12);
    for (let along = -width / 2 + 0.5; along < width / 2 - 0.4; along += 0.62)
      if (R() < 0.75) {
        const size = 0.34 + R() * 0.2;
        kit.box(0.5, size, 0.5, pick(R, GOODS), base, x + along, 0.12 + size / 2, z + 0.5 + R() * 0.25);
      }
    kit.pool(base, x, 0.14, z + 2, 5, 5.5, '#ffb765', 0.7);
  } else {
    const color = pick(R, SHUTTERS);
    kit.box(width - 0.3, height, 0.08, color, base, x, height / 2 + 0.12, z + 0.03);
    for (let y = 0.4; y < height; y += 0.32)
      kit.box(width - 0.3, 0.035, 0.05, '#3d4448', base, x, y, z + 0.08);
  }
  if (board === undefined) return;
  kit.box(width - 0.1, 0.92, 0.1, '#2c2c2a', base, x, height + 0.62, z + 0.12);
  kit.painted(base, board, width - 0.2, 0.84, x, height + 0.62, z + 0.18);
}

/** Cloth or tin shade over the pavement. */
export function awning(
  kit,
  base,
  x,
  width,
  y,
  z,
  R,
  { depth = 1.7, striped = R() < 0.5, posts = false } = {},
) {
  const color = pick(R, ['#a5482f', '#2f6f5a', '#2f5f94', '#b98a3a', '#7d3350', '#8a8f92']);
  const strips = striped ? Math.max(4, Math.round(width / 0.55)) : 1;
  const step = width / strips;
  for (let i = 0; i < strips; i++)
    kit.box(
      step,
      0.05,
      depth,
      i % 2 ? '#efe6d0' : color,
      base,
      x - width / 2 + step * (i + 0.5),
      y,
      z + depth / 2 - 0.05,
      0,
      0,
      0.24,
    );
  if (posts)
    for (const side of [-1, 1])
      kit.cyl(
        0.045,
        y,
        '#54483a',
        base,
        x + side * (width / 2 - 0.12),
        y / 2 - 0.15,
        z + depth - 0.2,
        0.045,
        5,
      );
}

/** Window with a frame, a sill and sometimes a grille or an air conditioner. */
export function window3d(kit, base, x, y, z, width, height, R, { frame = '#5b4630', grille = false } = {}) {
  kit.box(width + 0.2, height + 0.2, 0.1, frame, base, x, y, z);
  kit.box(width, height, 0.12, R() < 0.45 ? '#ffbe6b' : '#3a4650', base, x, y, z + 0.01, 0, 1);
  kit.box(0.05, height, 0.06, frame, base, x, y, z + 0.06);
  kit.box(width + 0.4, 0.09, 0.3, '#a39b8c', base, x, y - height / 2 - 0.12, z + 0.1);
  if (grille)
    for (let bar = -width / 2 + 0.15; bar < width / 2; bar += 0.22)
      kit.box(0.025, height, 0.03, '#2b2723', base, x + bar, y, z + 0.13);
}

/** Railed balcony. style: 'iron' bars, 'wood' lattice, or 'wall' concrete. */
export function balcony(kit, base, x, y, z, width, depth, style, color) {
  kit.box(width, 0.16, depth, '#97907f', base, x, y, z + depth / 2);
  const front = z + depth - 0.06;
  if (style === 'wall') return kit.box(width, 0.85, 0.1, color, base, x, y + 0.5, front);
  kit.box(width, 0.07, 0.08, color, base, x, y + 0.98, front);
  const gap = (style === 'wood' ? 0.24 : 0.18) * (shading.lite ? 1.5 : 1);
  const thick = style === 'wood' ? 0.09 : 0.03;
  for (let bar = -width / 2 + 0.06; bar < width / 2; bar += gap)
    kit.box(thick, 0.9, 0.04, color, base, x + bar, y + 0.53, front);
  for (const side of [-1, 1])
    kit.box(0.05, 0.07, depth, color, base, x + (side * width) / 2, y + 0.98, z + depth / 2);
}

function solidFrom(points, faces) {
  const positions = faces.flatMap((face) => face.flatMap((corner) => points[corner]));
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.computeVertexNormals();
  return geometry;
}

/** Pitched tin roof with ribs. The ridge runs along x and the gable ends are walled in. */
export function gableRoof(kit, base, width, depth, y, z, rise, color, wall) {
  const over = 0.6;
  const run = depth / 2 + over;
  const slope = Math.atan(rise / (depth / 2));
  const length = run / Math.cos(slope);
  const rib = paintOf(color).multiplyScalar(0.72);
  for (const way of [-1, 1]) {
    const middle = y + rise - (Math.tan(slope) * run) / 2;
    kit.box(width + 1, 0.09, length, color, base, 0, middle + 0.06, z + (way * run) / 2, 0, 0, way * slope);
    for (let x = -width / 2; x <= width / 2 + 0.01; x += shading.lite ? 1.65 : 1.1)
      kit.box(0.07, 0.06, length, rib, base, x, middle + 0.13, z + (way * run) / 2, 0, 0, way * slope);
  }
  kit.box(width + 1.05, 0.12, 0.34, rib, base, 0, y + rise + 0.12, z);
  const [w, d] = [width / 2, depth / 2];
  const ends = [-w, w].flatMap((x) => [
    [x, 0, -d],
    [x, 0, d],
    [x, rise, 0],
  ]);
  kit.add(
    solidFrom(ends, [
      [0, 1, 2],
      [5, 4, 3],
    ]),
    wall,
    at(base, 0, y, z),
  );
}

/** Roof that slopes on all four sides. */
export function hipRoof(kit, base, width, depth, y, z, rise, color) {
  const [w, d] = [width / 2 + 0.7, depth / 2 + 0.7];
  const ridge = Math.max(0.01, w - d);
  const points = [
    [-w, 0, -d],
    [w, 0, -d],
    [w, 0, d],
    [-w, 0, d],
    [-ridge, rise, 0],
    [ridge, rise, 0],
  ];
  const faces = [
    [3, 2, 5],
    [3, 5, 4],
    [1, 0, 4],
    [1, 4, 5],
    [2, 1, 5],
    [0, 3, 4],
  ];
  kit.add(solidFrom(points, faces), color, at(base, 0, y, z));
  kit.box(w * 2, 0.14, d * 2, paintOf(color).multiplyScalar(0.7), base, 0, y - 0.05, z);
}

export function waterTank(kit, base, x, y, z, R) {
  const color = pick(R, ['#1f5f94', '#22262a', '#1f5f94', '#d7d3c6']);
  for (const side of [-0.4, 0.4]) kit.box(0.1, 0.5, 0.9, '#77706a', base, x + side, y + 0.25, z);
  kit.cyl(0.6, 1.1, color, base, x, y + 1.05, z, 0.6, 12);
  kit.cyl(0.24, 0.14, color, base, x, y + 1.66, z, 0.2, 10);
}

/** Iron bars left sticking out for the next floor. */
export function rebar(kit, base, width, depth, y, z) {
  for (const x of [-1, 1])
    for (const back of [-1, 1])
      for (const near of [-0.09, 0.09])
        kit.box(
          0.03,
          0.9,
          0.03,
          '#7a4a30',
          base,
          x * (width / 2 - 0.25) + near,
          y + 0.45,
          z + back * (depth / 2 - 0.25),
        );
}

export function washing(kit, base, x, y, z, width, R) {
  kit.box(width, 0.015, 0.015, '#ddd', base, x, y, z);
  for (let along = -width / 2 + 0.3; along < width / 2 - 0.2; along += 0.55)
    if (R() < 0.8) {
      const drop = 0.45 + R() * 0.4;
      const cloth = pick(R, ['#e8e2d2', '#a34b3a', '#4f7fa8', '#d9a03a', '#6d4a7a', '#7fa87a']);
      kit.box(0.4, drop, 0.02, cloth, base, x + along, y - drop / 2, z);
    }
}

/** A wall in courses of uneven stones, cheap enough to use everywhere. */
export function stoneFace(
  kit,
  base,
  width,
  height,
  y,
  z,
  R,
  colors = ['#8d8474', '#7a7163', '#9d9482', '#6c6558'],
) {
  for (let row = 0; row < height; row += 0.42) {
    let x = -width / 2 + (R() - 0.5) * 0.1;
    while (x < width / 2 - 0.1) {
      const length = Math.min(0.5 + R() * 0.7, width / 2 - x);
      kit.box(length - 0.05, 0.36, 0.1, pick(R, colors), base, x + length / 2, y + row + 0.2, z + R() * 0.03);
      x += length;
    }
  }
}

/** Fruit and vegetable barrow on bicycle wheels. */
export function barrow(kit, base, R) {
  kit.box(2, 0.09, 1.05, '#7a5232', base, 0, 0.85, 0);
  for (const z of [-0.52, 0.52])
    kit.box(2, 0.16, 0.05, pick(R, ['#2f7a6a', '#a33b2c', '#d9a214']), base, 0, 0.94, z);
  for (const x of [-0.62, 0.62])
    for (const z of [-0.5, 0.5]) {
      const wheel = at(base, x, 0.33, z).multiply(new THREE.Matrix4().makeRotationX(Math.PI / 2));
      kit.add(new THREE.TorusGeometry(0.29, 0.035, 4, 12), '#1c1c1c', at(base, x, 0.33, z));
      kit.cyl(0.05, 0.08, '#8a8a86', wheel, 0, 0, 0, 0.05, 6);
      kit.box(0.05, 0.5, 0.05, '#5c3f28', base, x, 0.6, z * 0.9);
    }
  const heaps = [
    pick(R, ['#e07a1f', '#e0a030']),
    pick(R, ['#b3262a', '#c4362c']),
    pick(R, ['#7fa83a', '#e2c044']),
  ];
  heaps.forEach((color, i) => {
    const x = -0.64 + i * 0.64;
    for (const [dx, dy, dz, size] of [
      [0, 0, 0, 0.23],
      [-0.12, -0.04, 0.2, 0.17],
      [0.12, -0.04, -0.2, 0.17],
      [0.1, -0.04, 0.18, 0.16],
      [-0.1, -0.05, -0.2, 0.16],
    ])
      kit.add(new THREE.IcosahedronGeometry(size, 1), color, at(base, x + dx, 0.98 + dy, dz));
  });
  if (R() < 0.6) {
    kit.cyl(0.025, 1.9, '#8a8a86', base, 0.2, 1.75, -0.3, 0.025, 5);
    kit.add(
      new THREE.ConeGeometry(1.3, 0.45, 9),
      pick(R, ['#b3412e', '#2f6f8a', '#c9952c', '#3f7a4a']),
      at(base, 0.2, 2.75, -0.3),
    );
  }
}

/** A small motorcycle left on its side stand, pointing along +x. */
export function parkedBike(kit, base, R) {
  const lean = base.clone().multiply(new THREE.Matrix4().makeRotationX(0.16));
  const paint = pick(R, ['#a80f14', '#16181b', '#a80f14', '#1c3f8a']);
  for (const x of [-0.6, 0.62]) {
    kit.add(new THREE.TorusGeometry(0.27, 0.045, 5, 13), '#161616', at(lean, x, 0.31, 0));
    kit.add(new THREE.TorusGeometry(0.21, 0.012, 3, 11), '#b9bcc0', at(lean, x, 0.31, 0));
    kit.box(0.4, 0.05, 0.13, x > 0 ? paint : '#c9ccd0', lean, x, 0.61, 0);
  }
  kit.box(0.5, 0.2, 0.24, paint, lean, 0.18, 0.84, 0);
  kit.box(0.72, 0.1, 0.25, '#1b1a19', lean, -0.36, 0.82, 0);
  kit.box(0.34, 0.32, 0.22, '#8d9296', lean, 0.06, 0.45, 0);
  kit.box(0.75, 0.06, 0.07, '#b9bcc0', lean, -0.35, 0.34, 0.14);
  kit.box(0.05, 0.62, 0.12, '#b9bcc0', lean, 0.54, 0.66, 0, 0, 0, 0, 0.3);
  kit.box(0.05, 0.05, 0.66, '#b9bcc0', lean, 0.42, 1.04, 0);
  kit.box(0.12, 0.17, 0.18, '#e9edf0', lean, 0.62, 0.88, 0);
}

/** A sagging cable between two points in chunk space. */
export function cable(kit, from, to, sag, thick = 0.03, color = '#1b1a18', pieces = 6) {
  const point = (t) => {
    const p = from.clone().lerp(to, t);
    p.y -= sag * 4 * t * (1 - t);
    return p;
  };
  for (let i = 0; i < pieces; i++) {
    const [a, b] = [point(i / pieces), point((i + 1) / pieces)];
    const matrix = new THREE.Matrix4().lookAt(a, b, new THREE.Vector3(0, 1, 0));
    matrix.setPosition(a.clone().add(b).multiplyScalar(0.5));
    kit.box(thick, thick, a.distanceTo(b), color, matrix, 0, 0, 0, 0, 'c');
  }
}
