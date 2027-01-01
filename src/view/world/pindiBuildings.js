// The first stretch of the ride: housing societies on the edge of Pindi, then the cantonment around Qasim Base.
// Same rules as townBuildings.js: each one takes a site and faces +z
import * as THREE from 'three';
import { person } from './people.js';
import { at, gableRoof, parkedBike, pick, rebar, waterTank, window3d } from './townParts.js';

const FLOOR = 3.2;
const FOOTING = '#7d7568';
const PAINT = ['#e9e2d2', '#d9d3c4', '#cfc4b0', '#e4d4b8', '#c9cfd0'];
const CONCRETE = '#a7a399';

/** Metres of street each building takes: [least, most]. */
export const PINDI_WIDTHS = {
  kothi: [13, 17],
  shell: [11, 15],
  emptyPlot: [12, 17],
  propertyOffice: [9, 12],
  canttWall: [26, 34],
  bungalow: [22, 28],
};

/** A new house behind its own wall: big gate, balcony, tinted glass. */
function kothi({ kit, base, width, R }) {
  const wall = pick(R, PAINT);
  const trim = pick(R, ['#8a5a3c', '#5b5f63', '#7a3b2c', '#3f4a52']);
  const gate = pick(R, ['#2a2d30', '#5a3a22', '#7b7f82']);
  const depth = 9;
  const back = -4 - depth / 2;
  kit.box(width, 2.4, depth + 4.4, FOOTING, base, 0, -1.12, -(depth + 4) / 2);
  const side = width - 4.4;
  kit.box(side, 1.9, 0.25, wall, base, -2.2, 0.95, 0);
  kit.box(side, 0.14, 0.4, trim, base, -2.2, 1.95, 0);
  for (const x of [width / 2 - 4.2, width / 2 - 0.2]) kit.box(0.45, 2.6, 0.45, trim, base, x, 1.3, 0);
  kit.box(3.6, 2.1, 0.1, gate, base, width / 2 - 2.2, 1.1, 0);
  for (let x = 0; x < 3.4; x += 0.4) kit.box(0.05, 2, 0.05, '#c9a55a', base, width / 2 - 3.9 + x, 1.1, 0.08);
  const inner = width - 1.6;
  kit.box(inner, FLOOR * 2, depth, wall, base, 0, FLOOR, back);
  kit.box(inner + 0.8, 0.25, depth + 1.2, trim, base, 0, FLOOR, back + 0.4);
  kit.box(inner + 0.5, 0.3, depth + 0.6, trim, base, 0, FLOOR * 2, back);
  kit.box(inner, 0.7, 0.16, wall, base, 0, FLOOR * 2 + 0.5, back + depth / 2);
  for (const x of [-0.42, 0.05]) kit.cyl(0.2, FLOOR, wall, base, x * inner, FLOOR / 2, -3, 0.2, 10);
  for (const x of [-0.3, 0.24]) {
    window3d(kit, base, x * inner, 1.7, -3.97, 1.9, 1.5, R, { frame: trim });
    window3d(kit, base, x * inner, FLOOR + 1.7, -3.97, 1.9, 1.7, R, { frame: trim });
  }
  kit.box(1.3, 4.8, 0.1, '#48647e', base, 0, FLOOR + 0.2, -3.93);
  waterTank(kit, base, inner * 0.28, FLOOR * 2 + 0.2, back, R);
}

/** A plaza that is still columns and slabs, with bricks and gravel in front. */
function shell({ kit, base, width, R }) {
  const floors = 2 + Math.floor(R() * 2);
  const depth = 9;
  kit.box(width, 2.4, depth, FOOTING, base, 0, -1.1, -depth / 2 - 1);
  for (let floor = 0; floor < floors; floor++) {
    const y = floor * FLOOR;
    for (const x of [-0.46, -0.15, 0.15, 0.46])
      for (const z of [-1.4, -5.4, -9.4])
        kit.box(0.4, FLOOR, 0.4, CONCRETE, base, x * width, y + FLOOR / 2, z);
    kit.box(width, 0.26, depth, '#b3afa4', base, 0, y + FLOOR, -depth / 2 - 0.9);
    kit.box(width - 0.6, FLOOR * 0.9, 0.2, '#9a5a40', base, 0, y + FLOOR / 2, -9.6);
    if (floor < floors - 1)
      kit.box(width * 0.3, FLOOR * 0.9, 0.2, '#9a5a40', base, width * 0.31, y + FLOOR / 2, -1.4);
  }
  rebar(kit, base, width, depth, floors * FLOOR + 0.1, -depth / 2 - 0.9);
  for (let i = 0; i < 3; i++)
    kit.box(1.5, 0.7 + R() * 0.6, 1, '#a5553a', base, -width * 0.35 + i * 1.8, 0.5, 0.2);
  kit.add(new THREE.ConeGeometry(1.7, 1.2, 12), '#b5a78d', at(base, width * 0.28, 0.5, 0));
  person(kit, at(base, width * 0.05, 0, 0.6, R() * 6), R);
}

/** Bare ground behind a low wall, waiting for a buyer. */
function emptyPlot({ kit, base, width, R }) {
  for (const side of [-1, 1]) kit.box(0.22, 1.1, 9, '#a5553a', base, (side * width) / 2, 0.4, -5);
  kit.box(width * 0.55, 1.1, 0.22, '#a5553a', base, -width * 0.22, 0.4, -0.5);
  kit.box(width, 1.1, 0.22, '#a5553a', base, 0, 0.4, -9.5);
  if (R() > 0.6) return;
  for (const x of [-1.5, 1.5]) kit.box(0.1, 2.8, 0.1, '#55585a', base, x + width * 0.2, 1.2, -1.6);
  kit.box(3.7, 1.1, 0.08, '#2c2c2a', base, width * 0.2, 2.4, -1.6);
  kit.painted(base, 33, 3.5, 1, width * 0.2, 2.4, -1.54);
}

/** Property dealer: one glass-fronted floor under a very large board. */
function propertyOffice({ kit, base, width, R, boards }) {
  const wall = pick(R, PAINT);
  kit.box(width, 2.4, 7, FOOTING, base, 0, -1.1, -3.5);
  kit.box(width, 3.6, 7, wall, base, 0, 1.8, -3.5);
  kit.box(width * 0.86, 2.4, 0.08, '#5f8296', base, 0, 1.4, 0.03);
  kit.box(width * 0.8, 2, 0.06, '#ffd9a0', base, 0, 1.4, 0.05, 0, 1);
  for (let x = -0.43; x <= 0.44; x += 0.215) kit.box(0.08, 2.4, 0.1, '#dfe4e6', base, x * width, 1.4, 0.08);
  kit.box(width, 1.7, 0.14, '#2c2c2a', base, 0, 3.7, 0.12);
  kit.painted(base, R() < 0.6 ? 32 : pick(R, boards), width - 0.3, 1.55, 0, 3.7, 0.2);
  for (let i = 0; i < 2; i++) parkedBike(kit, at(base, -width * 0.3 + i, 0, 1.5, Math.PI / 2), R);
}

/** Whitewashed cantonment wall with a red band and wire along the top. */
function wallRun(kit, base, width) {
  kit.box(width, 2.5, 0.28, '#ece6d8', base, 0, 1.1, 0);
  kit.box(width, 0.45, 0.32, '#9c3a2a', base, 0, 0.2, 0);
  kit.box(width, 0.14, 0.42, '#9c3a2a', base, 0, 2.4, 0);
  for (let x = -width / 2 + 1.5; x < width / 2; x += 3) {
    kit.box(0.42, 2.7, 0.42, '#ece6d8', base, x, 1.2, 0);
    kit.box(0.05, 0.7, 0.05, '#5a5a58', base, x, 2.8, 0, 0, 0, 0.4);
  }
  for (const y of [2.65, 2.85, 3.05]) kit.box(width, 0.02, 0.02, '#5a5a58', base, 0, y, (y - 2.6) * 0.4);
}

function canttWall({ kit, base, width, R }) {
  wallRun(kit, base, width);
  if (R() > 0.4) return;
  // sentry post
  for (const x of [-1, 1]) for (const z of [-3, -1.2]) kit.box(0.18, 4.4, 0.18, '#6d7368', base, x, 2.1, z);
  kit.box(2.5, 1, 2.3, '#77806c', base, 0, 4.6, -2.1);
  for (const x of [-1.1, 1.1])
    for (const z of [-3.1, -1.1]) kit.box(0.1, 1.2, 0.1, '#6d7368', base, x, 5.6, z);
  kit.box(3, 0.16, 2.8, '#5a6350', base, 0, 6.3, -2.1);
}

/** Old brick bungalow with a deep verandah and a red roof. */
function bungalow({ kit, base, width, R }) {
  wallRun(kit, base, width);
  const house = at(base, 0, 0, -11);
  const long = width * 0.62;
  kit.box(long, 1.8, 9, FOOTING, house, 0, -0.7, 0);
  kit.box(long, 4, 7, '#a8573c', house, 0, 2, -1);
  kit.box(long + 0.1, 0.3, 7.1, '#ece6d8', house, 0, 3.8, -1);
  gableRoof(kit, house, long, 7, 4, -1, 2.3, '#9c3a2a', '#a8573c');
  kit.box(long, 0.12, 2.6, '#9c3a2a', house, 0, 3.5, 3.6, 0, 0, 0.16);
  for (let x = -long / 2 + 0.3; x <= long / 2; x += 2.6)
    kit.cyl(0.17, 3.4, '#ece6d8', house, x, 1.6, 4.5, 0.17, 10);
  for (let x = -long / 2 + 2; x < long / 2 - 1; x += 3.4) window3d(kit, house, x, 1.9, 2.52, 1.1, 1.7, R);
}

export const PINDI_BUILDERS = { kothi, shell, emptyPlot, propertyOffice, canttWall, bungalow };

// ---------- one-off places, used by landmarks.js
/** The arch every new housing society has at its entrance. */
export function societyGate({ kit, base, R }) {
  const stone = '#d8c7a4';
  for (const x of [-9, 9]) {
    kit.box(2.6, 9, 2.6, stone, base, x, 4, -3);
    kit.box(3.1, 0.5, 3.1, '#8a5a3c', base, x, 8.6, -3);
    kit.box(0.5, 7, 0.1, '#ffd9a0', base, x, 4, -1.66, 0, 1);
  }
  kit.box(20.6, 2.6, 1.6, stone, base, 0, 9.9, -3);
  kit.box(21.4, 0.3, 2.1, '#8a5a3c', base, 0, 11.3, -3);
  kit.painted(base, 36, 13, 2.3, 0, 9.9, -2.18);
  kit.box(5, 2.8, 3, '#e9e2d2', base, 0, 1.4, -4); // guard room between the two roads
  window3d(kit, base, 0, 1.6, -2.48, 2.4, 1.2, R);
  for (const x of [-5.2, 5.2]) {
    kit.box(5.6, 0.12, 14, '#3b3b3a', base, x, 0.02, -7);
    kit.box(5, 0.12, 0.12, '#c0392b', base, x, 1, -2.6);
  }
  for (const x of [-15, 15]) kit.box(9.4, 2.2, 0.3, stone, base, x, 1, -3);
  person(kit, at(base, 3, 0, -1.6), R);
}

/** Qasim Base is home to army helicopters, so one stands on a plinth. */
export function helicopter({ kit, base }) {
  const green = '#4d5a3a';
  kit.box(9, 1.6, 6, '#ece6d8', base, 0, 0.5, -6);
  kit.box(9.3, 0.3, 6.3, '#9c3a2a', base, 0, 1.4, -6);
  kit.cyl(0.35, 3, '#8f999d', base, 0, 2.8, -6, 0.3, 10);
  const craft = at(base, 0, 5.4, -6, 0.35);
  kit.sph(1.5, green, craft, 0, 0, 0, 0.85, 0.8);
  kit.sph(1.15, '#2d3f4a', craft, -0.95, 0.1, 0, 0.8, 0.86);
  kit.box(5, 0.5, 0.42, green, craft, 3.4, 0.35, 0, 0, 0, 0, 0.05);
  kit.box(0.7, 1.7, 0.14, green, craft, 5.8, 1.1, 0, 0, 0, 0, -0.35);
  kit.box(0.1, 1.9, 0.12, '#25282a', craft, 5.9, 1.1, 0.2, 0, 0, 0, 0.6);
  kit.cyl(0.13, 0.8, '#25282a', craft, 0, 1.5, 0);
  for (const turn of [0.4, 0.4 + Math.PI / 2]) kit.box(11, 0.05, 0.3, '#25282a', craft, 0, 1.9, 0, turn);
  for (const z of [-0.95, 0.95]) {
    kit.box(3.6, 0.09, 0.09, '#25282a', craft, 0, -1.65, z);
    for (const x of [-0.8, 0.8]) kit.box(0.08, 0.8, 0.08, '#25282a', craft, x, -1.25, z);
  }
  for (const x of [-6.5, 6.5]) kit.cyl(0.07, 9, '#d8d8d4', base, x, 4.3, -3);
  kit.box(1.9, 1.2, 0.04, '#0b5a34', base, -5.5, 8.1, -3);
  kit.box(0.5, 1.2, 0.05, '#ffffff', base, -6.2, 8.1, -3);
}

/** The old granite obelisk on its rock at Margalla Pass, just before Taxila. */
export function margallaObelisk({ kit, base, R }) {
  const rocks = ['#8f8676', '#7d7466', '#9d9483'];
  for (let i = 0; i < 16; i++) {
    const angle = R() * 6.28;
    const out = R() * 6;
    const size = 2.4 + R() * 1.8;
    kit.add(
      new THREE.DodecahedronGeometry(size, 0),
      pick(R, rocks),
      at(base, Math.sin(angle) * out, 1.6 - out * 0.35, -9 + Math.cos(angle) * out, R() * 6),
    );
  }
  kit.box(5, 1.2, 5, '#a9a296', base, 0, 4, -9);
  kit.box(3.6, 1.6, 3.6, '#b7b0a3', base, 0, 5.2, -9);
  kit.add(
    new THREE.CylinderGeometry(0.75, 1.5, 13, 4).rotateY(Math.PI / 4),
    '#b0a99b',
    at(base, 0, 12.4, -9),
  );
  kit.add(new THREE.ConeGeometry(0.75, 1.5, 4).rotateY(Math.PI / 4), '#a59e90', at(base, 0, 19.6, -9));
  for (let i = 0; i < 7; i++) kit.box(2, 0.3, 0.7, '#a9a296', base, 0, 0.4 + i * 0.5, -1.6 - i * 0.65);
}
