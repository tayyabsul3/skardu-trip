// Buildings for each part of the route, modelled after photos of the real towns.
// Each one takes a site: { kit, base, width, R, boards, road, group } and faces +z
import * as THREE from 'three';
import { person } from './people.js';
import {
  at,
  awning,
  balcony,
  barrow,
  gableRoof,
  hipRoof,
  parkedBike,
  pick,
  rebar,
  shop,
  stoneFace,
  washing,
  waterTank,
  window3d,
} from './townParts.js';

import { PINDI_BUILDERS, PINDI_WIDTHS } from './pindiBuildings.js';
import { GRITTY_BUILDERS, GRITTY_WIDTHS } from './grittyBuildings.js';
import { AREA_BUILDERS, AREA_WIDTHS } from './areaBuildings.js';

const FLOOR = 3.2;
const FOOTING = '#7d7568';

/** Metres of street each building takes: [least, most]. */
export const WIDTHS = {
  bazaarBlock: [6.5, 10],
  plaza: [13, 17],
  flats: [9, 12],
  stoneCraft: [10, 13],
  factory: [30, 40],
  workshop: [11, 16],
  hillShops: [8.5, 13],
  hillHouse: [9, 12],
  hotel: [14, 19],
  stalls: [9, 14],
  mudShops: [9, 15],
  stoneHouse: [8, 11],
  woodShops: [8, 12],
  baltiHouse: [8, 11],
  ...PINDI_WIDTHS,
  ...GRITTY_WIDTHS,
  ...AREA_WIDTHS,
};

function shopRow(site, z = 0, options = {}) {
  const { kit, base, width, R, boards } = site;
  const count = Math.max(1, Math.round(width / 3.6));
  const each = width / count;
  for (let i = 0; i < count; i++)
    shop(kit, base, (i - (count - 1) / 2) * each, each, R, { board: pick(R, boards), z, ...options });
}

// ---------- the plains: Saddar, Taxila, Haripur
const PLASTER = [
  '#d9cfbf',
  '#cdbfa4',
  '#e2c9a0',
  '#b7c4bf',
  '#d8b8a2',
  '#c9c6bd',
  '#e6ddc6',
  '#b99f7e',
  '#9fb4c0',
];

/** Tall, narrow and packed: shops below, families above, wires and washing everywhere. */
export function bazaarBlock(site) {
  const { kit, base, width, R } = site;
  const depth = 8 + R() * 3;
  const floors = 1 + Math.floor(R() * 3.4);
  const wall = R() < 0.22 ? '#9a5a40' : pick(R, PLASTER); // some are left as bare brick
  const back = -depth / 2;
  kit.box(width, 2.4, depth, FOOTING, base, 0, -1.1, back);
  kit.box(width - 0.06, floors * FLOOR + 0.5, depth, wall, base, 0, (floors * FLOOR + 0.5) / 2, back);
  shopRow(site);
  awning(kit, base, 0, width - 0.2, 2.62, 0.1, R, { depth: 1.5 + R() * 0.7, posts: R() < 0.4 });
  for (let floor = 1; floor < floors; floor++) {
    const y = floor * FLOOR + 0.5;
    kit.box(width + 0.1, 0.18, 0.5, '#8b8375', base, 0, y, 0.12);
    const style = R();
    if (style < 0.5) {
      const color = pick(R, ['#2f5f5a', '#6a4a2d', '#a33b2c', '#33404a']);
      balcony(kit, base, 0, y, 0, width - 0.3, 1.1, R() < 0.7 ? 'iron' : 'wall', color);
      if (R() < 0.6) washing(kit, base, 0, y + 1.9, 0.95, width - 1, R);
      kit.box(0.95, 2.1, 0.1, '#5b4630', base, 0, y + 1.15, 0.03);
    }
    const openings = Math.max(2, Math.round(width / 3));
    for (let i = 0; i < openings; i++) {
      const x = (i - (openings - 1) / 2) * (width / openings);
      if (style < 0.5 && Math.abs(x) < 0.9) continue;
      window3d(kit, base, x, y + 1.6, 0.02, 1.05, 1.3, R, { grille: R() < 0.5 });
      if (R() < 0.3) kit.box(0.8, 0.5, 0.35, '#d9d9d2', base, x, y + 0.55, 0.22);
    }
  }
  const roof = floors * FLOOR + 0.5;
  for (const [w, d, x, z] of [
    [width, 0.14, 0, -0.07],
    [width, 0.14, 0, -depth + 0.07],
    [0.14, depth, width / 2 - 0.07, back],
    [0.14, depth, -width / 2 + 0.07, back],
  ])
    kit.box(w, 0.8, d, wall, base, x, roof + 0.4, z);
  if (R() < 0.65) waterTank(kit, base, width * 0.22, roof, back, R);
  if (R() < 0.55) rebar(kit, base, width, depth, roof + 0.7, back);
  if (R() < 0.3) kit.box(2.4, 2.3, 2.4, wall, base, -width * 0.2, roof + 1.15, back); // stair head
}

/** Modern shopping plaza with a glass front and a hoarding on the roof. */
export function plaza(site) {
  const { kit, base, width, R, boards } = site;
  const depth = 13;
  const floors = 4 + Math.floor(R() * 2);
  const height = floors * FLOOR + 0.6;
  const wall = pick(R, ['#d6d2c8', '#b9b3a6', '#c7b299']);
  kit.box(width, 2.4, depth, FOOTING, base, 0, -1.1, -depth / 2);
  kit.box(width, height, depth, wall, base, 0, height / 2, -depth / 2);
  shopRow(site);
  const glass = pick(R, ['#3f7f9c', '#4f8f8a', '#48647e']);
  kit.box(width * 0.62, height - 4.6, 0.12, glass, base, 0, height / 2 + 2, 0.05);
  for (let y = 4.4; y < height - 0.4; y += 1.05)
    kit.box(width * 0.62, 0.06, 0.08, '#dfe4e6', base, 0, y, 0.12);
  for (let x = -width * 0.31; x <= width * 0.31; x += 1.3)
    kit.box(0.06, height - 4.6, 0.08, '#dfe4e6', base, x, height / 2 + 2, 0.12);
  for (let floor = 1; floor < floors; floor++)
    for (const side of [-1, 1])
      window3d(kit, base, side * width * 0.41, floor * FLOOR + 1.9, 0.02, 1.2, 1.4, R);
  kit.box(width + 0.4, 0.35, 0.8, '#efece4', base, 0, 3.75, 0.3);
  for (const x of [-width * 0.3, width * 0.3]) kit.box(0.12, 2, 0.12, '#55585a', base, x, height + 1, -1.2);
  kit.box(width * 0.8, 2.5, 0.12, '#33363a', base, 0, height + 2.6, -1.2);
  kit.painted(base, pick(R, boards), width * 0.78, 2.35, 0, height + 2.6, -1.13);
}

/** Plain homes behind the shops, painted in tired pastels. */
export function flats(site) {
  const { kit, base, width, R } = site;
  const depth = 8;
  const floors = 2 + Math.floor(R() * 2.6);
  const wall = pick(R, PLASTER);
  const height = floors * FLOOR;
  kit.box(width, height + 2, depth, wall, base, 0, height / 2 - 1, -depth / 2);
  for (let floor = 0; floor < floors; floor++) {
    kit.box(width + 0.3, 0.16, depth + 0.3, '#8b8375', base, 0, (floor + 1) * FLOOR, -depth / 2);
    for (const x of [-0.3, 0.3]) window3d(kit, base, x * width, floor * FLOOR + 1.8, 0.02, 1.1, 1.2, R);
  }
  kit.box(width, 0.7, 0.14, wall, base, 0, height + 0.4, -0.07);
  if (R() < 0.7) waterTank(kit, base, -width * 0.25, height, -depth / 2, R);
  if (R() < 0.6) washing(kit, base, 0, height + 1.9, -2, width - 2, R);
}

/** Taxila's stone carvers: mortars, headstones, pots and garden fountains in the yard. */
export function stoneCraft(site) {
  const { kit, base, width, R } = site;
  kit.box(width, 1.6, 6, FOOTING, base, 0, -0.72, -5);
  kit.box(width, 3, 0.25, '#b9a48a', base, 0, 1.5, -7.6);
  for (const side of [-1, 1]) kit.box(0.25, 3, 4.6, '#b9a48a', base, (side * width) / 2, 1.5, -5.4);
  kit.box(width + 0.6, 0.12, 5.6, '#8d9296', base, 0, 3.2, -5.2, 0, 0, 0.07);
  for (const x of [-0.46, 0.46]) kit.cyl(0.08, 3.2, '#6b4a2d', base, x * width, 1.5, -2.7);
  kit.box(width * 0.7, 0.95, 0.1, '#2c2c2a', base, 0, 3.75, -2.5);
  kit.painted(base, 8, width * 0.7, 0.9, 0, 3.75, -2.43);
  const stone = ['#d8d3c6', '#bdb6a6', '#8f8b84', '#c9b79a', '#e6e1d6'];
  for (let x = -width / 2 + 0.7; x < width / 2 - 0.4; x += 1.15)
    for (const z of [-0.4, -1.7]) {
      const color = pick(R, stone);
      const spot = at(base, x + R() * 0.3, 0, z, (R() - 0.5) * 0.6);
      const kind = R();
      if (kind < 0.28) {
        // headstone with a rounded top
        kit.box(0.62, 0.95, 0.12, color, spot, 0, 0.5, 0);
        kit.add(
          new THREE.CylinderGeometry(0.31, 0.31, 0.12, 14).rotateX(Math.PI / 2),
          color,
          at(spot, 0, 0.97, 0),
        );
      } else if (kind < 0.52) {
        kit.cyl(0.2, 0.18, color, spot, 0, 0.09, 0, 0.2, 10);
        kit.cyl(0.16, 0.5, color, spot, 0, 0.42, 0, 0.36, 12); // pot
        kit.cyl(0.38, 0.07, color, spot, 0, 0.69, 0, 0.38, 12);
      } else if (kind < 0.74) {
        // garden fountain: two bowls on a foot
        kit.cyl(0.3, 0.12, color, spot, 0, 0.06, 0, 0.24, 8);
        kit.cyl(0.09, 0.5, color, spot, 0, 0.36, 0, 0.12, 8);
        kit.cyl(0.14, 0.14, color, spot, 0, 0.66, 0, 0.42, 14);
        kit.cyl(0.05, 0.34, color, spot, 0, 0.88, 0, 0.06, 8);
        kit.cyl(0.07, 0.1, color, spot, 0, 1.08, 0, 0.22, 12);
      } else {
        kit.cyl(0.26, 0.42, color, spot, 0, 0.21, 0, 0.3, 10); // mortar and pestle
        kit.cyl(0.05, 0.6, '#77716a', spot, 0.06, 0.55, 0, 0.07, 7);
      }
    }
  for (let i = 0; i < 5; i++)
    kit.box(
      0.9 + R(),
      0.5 + R() * 0.5,
      0.8,
      pick(R, stone),
      base,
      (R() - 0.5) * width * 0.8,
      0.4,
      -4 - R() * 2,
      R(),
    );
  person(kit, at(base, -width * 0.2, 0, -3), R, true);
}

// ---------- industry: Hasan Abdal and Hattar
const TIN = ['#3f7fae', '#8a9298', '#5f8f86', '#a06a4c', '#4a86b8', '#9aa3a8'];

function boundaryWall(kit, base, width, z, gate, color) {
  const half = (width - gate) / 2;
  for (const side of [-1, 1]) {
    const x = side * (gate / 2 + half / 2);
    kit.box(half, 2.3, 0.25, color, base, x, 1.05, z);
    kit.box(half, 0.14, 0.42, '#8b8375', base, x, 2.26, z);
    for (let post = -half / 2 + 0.2; post < half / 2; post += 3)
      kit.box(0.4, 2.5, 0.4, '#8f8676', base, x + post, 1.1, z);
    // barbed wire
    for (const y of [2.55, 2.75]) kit.box(half, 0.02, 0.02, '#5a5a58', base, x, y, z);
    kit.box(0.7, 3.1, 0.7, '#9a5a40', base, side * (gate / 2 + 0.35), 1.45, z);
    kit.box(gate / 2 - 0.1, 2, 0.08, '#2f5f7a', base, side * (gate / 4), 1.15, z - 0.1);
    for (let bar = 0.3; bar < gate / 2; bar += 0.55)
      kit.box(0.05, 2, 0.05, '#1c2f3a', base, side * bar, 1.15, z - 0.02);
  }
}

/** Banded brick or steel stack. Returns nothing: smoke comes from landmarks only. */
export function chimney(kit, base, x, z, height, radius, brick) {
  kit.cyl(radius, height, brick ? '#9a5238' : '#b9b4aa', base, x, height / 2 - 0.5, z, radius * 0.62, 14);
  for (const [share, color] of [
    [0.97, '#b3261e'],
    [0.91, '#efe9dc'],
    [0.85, '#b3261e'],
  ])
    kit.cyl(radius * 0.76, height * 0.055, color, base, x, height * share - 0.5, z, radius * 0.72, 14);
}

/** Tin sheds behind a wall and gate, with a stack, silos and stock in the yard. */
export function factory(site) {
  const { kit, base, width, R, boards } = site;
  const color = pick(R, ['#c9bfa8', '#b8b0a2', '#d6cdb8']);
  boundaryWall(kit, base, width, 0, 6.5, color);
  const sheds = R() < 0.5 ? 2 : 1;
  const usable = width * 0.68;
  const shedWidth = usable / sheds;
  const tin = pick(R, TIN);
  for (let i = 0; i < sheds; i++) {
    const shed = at(base, -width / 2 + shedWidth * (i + 0.5) + 0.6, 0, -15);
    const inner = shedWidth - 1;
    const depth = 17;
    const high = 5.6 + R() * 1.6;
    kit.box(inner, high + 1.5, depth, color, shed, 0, high / 2 - 0.75, 0);
    // tin cladding with ribs over a masonry base
    kit.box(inner + 0.1, high * 0.55, depth + 0.1, tin, shed, 0, high * 0.72, 0);
    const rib = new THREE.Color(tin).multiplyScalar(0.8);
    for (let x = -inner / 2 + 0.4; x < inner / 2; x += 0.9)
      kit.box(0.08, high * 0.55, 0.06, rib, shed, x, high * 0.72, depth / 2 + 0.07);
    gableRoof(kit, shed, inner, depth, high, 0, 2.1, tin, color);
    kit.box(inner * 0.7, 0.7, 1.3, '#b9bdbf', shed, 0, high + 2.55, 0); // ridge vent
    kit.box(4, 4, 0.12, '#4a5560', shed, 0, 2, depth / 2 + 0.1);
    for (let y = 0.4; y < 4; y += 0.45) kit.box(4, 0.05, 0.08, '#333c44', shed, 0, y, depth / 2 + 0.17);
    for (const side of [-1, 1])
      for (let z = -depth / 2 + 2; z < depth / 2; z += 3)
        kit.box(0.08, 0.9, 1.7, '#ffcf8a', shed, side * (inner / 2 + 0.06), high * 0.42, z, 0, 1);
  }
  const yard = width * 0.33;
  if (R() < 0.75) chimney(kit, base, yard + 2, -21, 17 + R() * 9, 1.15, R() < 0.55);
  if (R() < 0.6)
    for (const z of [-11, -15.2]) {
      const height = 8 + R() * 2;
      kit.cyl(1.9, height, '#c3c7c8', base, yard, height / 2 + 0.8, z, 1.9, 18);
      kit.add(new THREE.ConeGeometry(2, 1.3, 18), '#a9aeb0', at(base, yard, height + 1.45, z));
      for (let y = 2; y < height; y += 1.6) kit.cyl(1.94, 0.08, '#8f9597', base, yard, y + 0.8, z, 1.94, 18);
      kit.box(0.5, height, 0.06, '#d9a214', base, yard - 1.95, height / 2 + 0.8, z, Math.PI / 2);
    }
  else stock(kit, at(base, yard, 0, -9), R);
  stock(kit, at(base, yard * 0.6, 0, -4), R);
  kit.box(3, 2.8, 2.6, '#d6cdb8', base, 5.2, 1.4, -2.2); // guard room
  window3d(kit, base, 5.2, 1.6, -0.88, 1.1, 0.9, R);
  for (const x of [-3.6, 3.6]) kit.box(0.14, 5, 0.14, '#55585a', base, x, 2.5, 0.15);
  kit.box(7.4, 1.65, 0.12, '#2c2c2a', base, 0, 4.4, 0.15);
  kit.painted(
    base,
    pick(
      R,
      boards.filter((board) => board < 14),
    ),
    7.2,
    1.5,
    0,
    4.4,
    0.23,
  );
}

/** Pipes, bricks, sacks or drums. */
function stock(kit, base, R) {
  const kind = R();
  if (kind < 0.3)
    for (let row = 0; row < 3; row++)
      for (let i = 0; i < 5 - row; i++) {
        const pipe = at(base, 0, 0.3 + row * 0.5, (i - (4 - row) / 2) * 0.58).multiply(
          new THREE.Matrix4().makeRotationZ(Math.PI / 2),
        );
        kit.cyl(0.27, 5, '#8a8f92', pipe, 0, 0, 0, 0.27, 10);
        kit.cyl(0.21, 5.04, '#22262a', pipe, 0, 0, 0, 0.21, 10);
      }
  else if (kind < 0.6)
    for (let i = 0; i < 4; i++) {
      const height = 0.9 + R() * 0.8;
      const x = (i - 1.5) * 1.35;
      kit.box(1.2, height, 1.1, '#a5553a', base, x, height / 2, 0);
      for (let y = 0.2; y < height; y += 0.2) kit.box(1.22, 0.025, 1.12, '#6d3423', base, x, y, 0);
    }
  else if (kind < 0.8)
    for (let row = 0; row < 3; row++)
      for (let i = 0; i < 4; i++)
        kit.box(0.9, 0.3, 0.6, '#d9d3c2', base, (i - 1.5) * 0.95, 0.16 + row * 0.31, 0, (R() - 0.5) * 0.14);
  else
    for (let i = 0; i < 7; i++) {
      const drum = pick(R, ['#1f5f94', '#a33b2c', '#2f7a4a']);
      kit.cyl(0.3, 0.9, drum, base, (i % 4) * 0.68 - 1, 0.46, Math.floor(i / 4) * 0.7, 0.3, 12);
      kit.cyl(0.31, 0.05, '#2a2c2e', base, (i % 4) * 0.68 - 1, 0.6, Math.floor(i / 4) * 0.7, 0.31, 12);
    }
}

/** Open-fronted garage: tyres, a welding bench and grease. */
export function workshop(site) {
  const { kit, base, width, R, boards } = site;
  const depth = 9;
  const wall = pick(R, ['#b9b0a0', '#c4b698', '#a9a39a']);
  kit.box(width, 1.6, depth, FOOTING, base, 0, -0.72, -depth / 2);
  kit.box(width, 4.4, 0.25, wall, base, 0, 2.2, -depth);
  for (const side of [-1, 1]) kit.box(0.25, 4.4, depth, wall, base, (side * width) / 2, 2.2, -depth / 2);
  kit.box(width + 0.8, 0.12, depth + 1.6, pick(R, TIN), base, 0, 4.7, -depth / 2 + 0.3, 0, 0, 0.06);
  for (let x = -width / 2; x <= width / 2 + 0.1; x += width / 3)
    kit.cyl(0.09, 4.5, '#4d5357', base, x, 2.2, 0.2);
  kit.box(width * 0.62, 1.05, 0.1, '#2c2c2a', base, 0, 4.05, 0.42);
  kit.painted(base, pick(R, boards), width * 0.6, 0.98, 0, 4.05, 0.48);
  kit.box(width * 0.8, 0.05, 0.05, '#fff0c8', base, 0, 4.3, -3, 0, 'n');
  // tyre towers outside
  for (let pile = 0; pile < 3; pile++) {
    const x = -width / 2 + 0.7 + pile * 0.95;
    for (let i = 0; i < 2 + R() * 5; i++)
      kit.add(
        new THREE.TorusGeometry(0.3, 0.115, 6, 14).rotateX(Math.PI / 2),
        '#1b1b1b',
        at(base, x, 0.13 + i * 0.22, 0.75),
      );
  }
  kit.box(2.4, 0.9, 0.9, '#5a4632', base, width * 0.2, 0.45, -7);
  kit.box(1.6, 1.5, 1, '#a33b2c', base, -width * 0.25, 0.75, -7.6);
  stock(kit, at(base, width * 0.24, 0, -3), R);
  person(kit, at(base, width * 0.05, 0, -2.4, R() * 6), R);
  if (R() < 0.7) parkedBike(kit, at(base, width * 0.3, 0, 1.1, R() * 0.6 + 1.2), R);
}

// ---------- the green hills: Abbottabad, Mansehra, Balakot
const HILL_ROOFS = ['#a33a2a', '#2f7d5b', '#8a9298', '#b04a34', '#2f6f9a', '#7d3f30'];
const HILL_WALLS = ['#ece7da', '#e6d9bd', '#d8dcd6', '#e9d3c4', '#c9d6d2'];

/** Two floors of shops and rooms under a coloured tin roof. */
export function hillShops(site) {
  const { kit, base, width, R } = site;
  const depth = 8;
  const floors = R() < 0.65 ? 2 : 1;
  const wall = pick(R, HILL_WALLS);
  const height = floors * FLOOR + 0.5;
  kit.box(width, 3.4, depth, FOOTING, base, 0, -1.6, -depth / 2);
  kit.box(width - 0.1, height, depth, wall, base, 0, height / 2, -depth / 2);
  shopRow(site);
  if (floors > 1) {
    balcony(
      kit,
      base,
      0,
      FLOOR + 0.55,
      0,
      width - 0.2,
      1.3,
      'iron',
      pick(R, ['#2f6b58', '#8a3a2a', '#33506a']),
    );
    const rooms = Math.round(width / 2.8);
    for (let i = 0; i < rooms; i++)
      window3d(kit, base, (i - (rooms - 1) / 2) * 2.7, FLOOR + 2.1, 0.02, 1.2, 1.35, R, { frame: '#efece2' });
    for (const x of [-1, 0, 1])
      kit.cyl(0.06, height, '#e6e1d4', base, (x * (width - 0.4)) / 2, height / 2, 1.25, 0.06, 6);
  } else awning(kit, base, 0, width, 2.6, 0.1, R, { posts: true });
  gableRoof(
    kit,
    base,
    width,
    depth + (floors > 1 ? 2.6 : 0),
    height,
    -depth / 2 + (floors > 1 ? 1.3 : 0) - 0.6,
    1.9 + R(),
    pick(R, HILL_ROOFS),
    wall,
  );
}

/** Bungalow from the old hill-station days: stone below, white walls, steep red or green roof. */
export function hillHouse(site) {
  const { kit, base, width, R } = site;
  const depth = 7.5;
  const wall = pick(R, HILL_WALLS);
  const roof = pick(R, HILL_ROOFS);
  const floors = R() < 0.45 ? 2 : 1;
  const height = floors * FLOOR + 0.4;
  const set = at(base, 0, 0, -2.6);
  kit.box(width, 4.6, depth, '#7b7467', set, 0, -1.7, -depth / 2);
  kit.box(width - 0.2, height, depth - 0.2, wall, set, 0, height / 2, -depth / 2);
  stoneFace(kit, set, width - 0.2, 0.9, 0, 0.01, R);
  // veranda
  kit.box(width, 0.35, 2, '#8d8577', set, 0, 0.1, 1);
  kit.box(width + 0.4, 0.09, 2.5, roof, set, 0, 2.95, 1.05, 0, 0, 0.2);
  for (let i = 0; i < 5; i++)
    kit.box(0.14, 2.7, 0.14, '#efece2', set, ((i - 2) * (width - 0.4)) / 4, 1.45, 1.85);
  kit.box(1.05, 2.1, 0.12, '#5a3a24', set, 0, 1.35, 0.02);
  for (const x of [-0.32, 0.32]) {
    window3d(kit, set, x * width, 1.75, 0.02, 1.3, 1.25, R, { frame: '#efece2' });
    if (floors > 1) window3d(kit, set, x * width, FLOOR + 1.9, 0.02, 1.2, 1.25, R, { frame: '#efece2' });
  }
  if (R() < 0.6) hipRoof(kit, set, width, depth, height, -depth / 2, 2.6, roof);
  else gableRoof(kit, set, width, depth, height, -depth / 2, 2.7, roof, wall);
  kit.box(0.6, 2, 0.6, '#8f6a55', set, width * 0.3, height + 1.9, -depth * 0.7);
  if (R() < 0.6) {
    // garden hedge and gate posts
    for (const side of [-1, 1]) {
      kit.box(width * 0.36, 0.8, 0.5, '#3f6b34', base, side * width * 0.3, 0.35, 0.3);
      kit.box(0.4, 1.5, 0.4, '#d8d2c4', base, side * width * 0.1, 0.7, 0.3);
    }
  }
}

// ---------- Kaghan and Naran: a street of hotels
/** Four floors of balconies in stone and timber with a bright roof. */
export function hotel(site) {
  const { kit, base, width, R, boards } = site;
  const depth = 10;
  const floors = 3 + Math.floor(R() * 2);
  const height = floors * FLOOR + 0.5;
  const roof = pick(R, ['#2f8a5a', '#b0392c', '#d9a62a', '#2f6fa8', '#7a3f6a']);
  const wall = pick(R, ['#e8e0cc', '#d8cbb0', '#cfd6d2', '#e6cfae']);
  const timber = pick(R, ['#7a4a26', '#8d5a30', '#5f3a20']);
  kit.box(width, 4, depth, '#7b7467', base, 0, -1.9, -depth / 2);
  kit.box(width - 0.1, height, depth, wall, base, 0, height / 2, -depth / 2);
  shopRow(site);
  for (const side of [-1, 1])
    for (let y = 0.2; y < height; y += 0.46)
      kit.box(
        0.85 + (Math.round(y / 0.46) % 2) * 0.3,
        0.4,
        0.3,
        pick(R, ['#8d8474', '#7a7163', '#9d9482']),
        base,
        side * (width / 2 - 0.45),
        y,
        0.06,
      );
  const rooms = Math.round((width - 2) / 3);
  for (let floor = 1; floor < floors; floor++) {
    const y = floor * FLOOR + 0.5;
    balcony(kit, base, 0, y, 0, width - 0.4, 1.5, 'wood', timber);
    for (let i = 0; i < rooms; i++) {
      const x = (i - (rooms - 1) / 2) * 3;
      kit.box(0.95, 2.1, 0.1, timber, base, x - 0.7, y + 1.15, 0.03);
      window3d(kit, base, x + 0.55, y + 1.5, 0.02, 1.1, 1.2, R, { frame: timber });
    }
    for (let i = 0; i <= rooms; i++)
      kit.box(0.16, FLOOR, 0.16, timber, base, (i / rooms - 0.5) * (width - 0.6), y + FLOOR / 2, 1.42);
  }
  if (R() < 0.5) hipRoof(kit, base, width, depth + 3, height, -depth / 2 + 0.9, 3, roof);
  else gableRoof(kit, base, width, depth + 3, height, -depth / 2 + 0.9, 3.1, roof, wall);
  const board = pick(R, boards);
  kit.box(5.4, 1.35, 0.12, '#2c2c2a', base, 0, height + 0.1, 2.75);
  kit.painted(base, board, 5.3, 1.25, 0, height + 0.1, 2.83);
  kit.box(5.5, 0.05, 0.05, '#ffb35c', base, 0, height + 0.8, 2.8, 0, 'n');
}

/** Low souvenir stalls: shawls on rails, dry fruit in trays, striped awnings. */
export function stalls(site) {
  const { kit, base, width, R, boards } = site;
  const count = Math.round(width / 3.2);
  const each = width / count;
  kit.box(width, 1.6, 4.4, FOOTING, base, 0, -0.72, -2.2);
  kit.box(width, 2.7, 0.15, '#7a5b3c', base, 0, 1.35, -4.2);
  kit.box(width + 0.4, 0.1, 5, pick(R, ['#2f8a5a', '#2f6fa8', '#b0392c']), base, 0, 3, -2, 0, 0, 0.12);
  for (let i = 0; i < count; i++) {
    const x = (i - (count - 1) / 2) * each;
    for (const side of [-1, 1]) kit.cyl(0.05, 2.8, '#5a4129', base, x + (side * each) / 2, 1.4, 0, 0.05, 5);
    awning(kit, base, x, each - 0.1, 2.5, 0, R, { striped: true, depth: 1.6 });
    kit.painted(base, pick(R, boards), each - 0.3, 0.6, x, 2.72, 0.06);
    if (R() < 0.55) {
      kit.box(each - 0.5, 0.03, 0.03, '#888', base, x, 2.15, -0.1);
      for (let cloth = -each / 2 + 0.4; cloth < each / 2 - 0.3; cloth += 0.36)
        kit.box(
          0.3,
          1.25,
          0.05,
          pick(R, ['#a3213f', '#d98a1f', '#2f5f94', '#3f7a4a', '#6d3a7a', '#e6dcc4']),
          base,
          x + cloth,
          1.5,
          -0.1,
        );
    } else {
      kit.box(each - 0.4, 0.75, 1, '#7a5232', base, x, 0.4, -0.3);
      for (let tray = -each / 2 + 0.5; tray < each / 2 - 0.3; tray += 0.5)
        kit.add(
          new THREE.ConeGeometry(0.23, 0.22, 9),
          pick(R, ['#c78a3a', '#8a5128', '#d9b27a', '#5a2f1c', '#e08a1c']),
          at(base, x + tray, 0.88, -0.2),
        );
    }
    kit.sph(0.07, '#ffe0a0', base, x, 2.35, -0.6, 1, 1, 'n');
    kit.pool(base, x, 0.14, 1.4, 4.5, 4.5, '#ffb765', 0.8);
    if (R() < 0.6) person(kit, at(base, x + 0.4, 0, -1.5), R);
  }
}

// ---------- Kohistan and Chilas: stone, mud and heat
const MUD = ['#b09a78', '#a38a68', '#bda98a', '#98876f', '#c4b294'];

/** Single-storey shops of rough stone and mud with a brushwood shade. */
export function mudShops(site) {
  const { kit, base, width, R, boards } = site;
  const wall = pick(R, MUD);
  const depth = 6.5;
  kit.box(width, 2.2, depth, FOOTING, base, 0, -1, -depth / 2);
  kit.box(width, 3.3, depth, wall, base, 0, 1.65, -depth / 2);
  const count = Math.round(width / 3.4);
  const each = width / count;
  for (let i = 0; i < count; i++) {
    const x = (i - (count - 1) / 2) * each;
    if (R() < 0.35) {
      // plank doors in a blue or green frame
      const paint = pick(R, ['#2f6b78', '#3d6b4a', '#6e3f22']);
      kit.box(2, 2.2, 0.08, paint, base, x, 1.15, 0.03);
      for (let plank = -0.8; plank < 1; plank += 0.4)
        kit.box(0.04, 2.2, 0.05, '#2a2019', base, x + plank, 1.15, 0.08);
    } else shop(kit, base, x, each, R, { height: 2.2, open: true });
    if (R() < 0.75) kit.painted(base, pick(R, boards), each - 0.6, 0.62, x, 2.86, 0.06);
  }
  // roof poles, then a flat earth roof
  for (let x = -width / 2 + 0.3; x < width / 2; x += 0.7)
    kit.box(0.13, 0.13, depth + 1.1, '#5a4129', base, x, 3.38, -depth / 2 + 0.2);
  kit.box(width + 0.6, 0.26, depth + 0.7, '#8b7657', base, 0, 3.55, -depth / 2 + 0.1);
  kit.box(width, 0.14, 2.3, '#8a7a52', base, 0, 2.55, 1.15, 0, 0, 0.1);
  for (let i = 0; i <= count; i++)
    kit.cyl(0.07, 2.5, '#5f4630', base, (i / count - 0.5) * (width - 0.3), 1.2, 2.1, 0.06, 6);
  if (R() < 0.4) waterTank(kit, base, width * 0.25, 3.7, -depth / 2, R);
  if (R() < 0.5) {
    // a second storey added in raw concrete block
    kit.box(width * 0.5, 2.7, depth * 0.7, '#9b978f', base, -width * 0.2, 5, -depth * 0.6);
    window3d(kit, base, -width * 0.2, 5.1, -depth * 0.25 + 0.02, 1.3, 1.1, R);
    rebar(kit, at(base, -width * 0.2, 0, 0), width * 0.5, depth * 0.7, 6.3, -depth * 0.6);
  }
}

/** Fort-like home: thick stone, tiny windows, a corner tower on some. */
export function stoneHouse(site) {
  const { kit, base, width, R } = site;
  const depth = 7;
  const wall = pick(R, MUD);
  const set = at(base, 0, 0, -1.5);
  kit.box(width, 7, depth, wall, set, 0, 0.1, -depth / 2);
  stoneFace(kit, set, width, 2.4, 0, 0.02, R, ['#8f8068', '#7d705c', '#a29277', '#6f6453']);
  kit.box(width + 0.5, 0.25, depth + 0.6, '#8b7657', set, 0, 3.7, -depth / 2);
  for (let x = -width / 2 + 0.4; x < width / 2; x += 0.8)
    kit.box(0.14, 0.14, 0.5, '#5a4129', set, x, 3.48, 0.2);
  kit.box(1.1, 2, 0.14, '#5a3a24', set, 0, 1, 0.1);
  for (const x of [-0.32, 0.32]) window3d(kit, set, x * width, 2.2, 0.1, 0.65, 0.65, R);
  if (R() < 0.35) {
    kit.box(2.8, 8.4, 2.8, wall, set, width / 2 - 1.2, 3.2, -depth + 1.2);
    for (const y of [2, 4, 6]) kit.box(2.95, 0.16, 2.95, '#5a4129', set, width / 2 - 1.2, y, -depth + 1.2);
    window3d(kit, set, width / 2 - 1.2, 6.6, -depth + 2.62, 0.5, 0.6, R);
  }
  kit.cyl(0.6, 1.2, '#a98744', set, -width * 0.25, 4.4, -depth * 0.6, 0.35, 9); // fodder on the roof
}

// ---------- Baltistan: Kachura and Skardu
const JALI = ['#7d5430', '#8a5f38', '#69452a'];

/** Carved wooden lattice, as on the old houses of Shigar and Skardu. */
function lattice(kit, base, x, y, z, width, height, color) {
  kit.box(width, height, 0.05, '#2b2119', base, x, y, z);
  for (let bar = -width / 2; bar <= width / 2 + 0.01; bar += 0.26)
    kit.box(0.06, height, 0.05, color, base, x + bar, y, z + 0.04);
  for (let bar = -height / 2; bar <= height / 2 + 0.01; bar += 0.26)
    kit.box(width, 0.06, 0.05, color, base, x, y + bar, z + 0.05);
}

/** Stone ground floor, white upper floor, wooden balcony, apricots drying on the flat roof. */
export function baltiHouse(site) {
  const { kit, base, width, R } = site;
  const depth = 7.5;
  const timber = pick(R, JALI);
  const set = at(base, 0, 0, -1.6);
  kit.box(width, 5.6, depth, '#857b6b', set, 0, 0.1, -depth / 2);
  stoneFace(kit, set, width, 2.8, 0, 0.01, R);
  for (const y of [1, 2, 2.95]) kit.box(width + 0.12, 0.16, 0.2, timber, set, 0, y, 0.08); // timber bands against earthquakes
  kit.box(width - 0.2, 2.8, depth - 0.2, pick(R, ['#e6dfcf', '#d9cbae', '#ece8dd']), set, 0, 4.4, -depth / 2);
  const wide = width * 0.55;
  kit.box(wide, 0.18, 1.5, timber, set, 0, 3, 0.75);
  kit.box(wide, 2.5, 1.35, timber, set, 0, 4.3, 0.66);
  lattice(kit, set, 0, 3.75, 1.36, wide - 0.2, 1.05, timber);
  for (let i = 0; i < 3; i++)
    kit.box(wide / 3 - 0.35, 0.95, 0.06, '#ffbe6b', set, ((i - 1) * wide) / 3, 4.85, 1.36, 0, 1);
  for (const x of [-0.4, 0.4]) window3d(kit, set, x * width, 4.5, 0, 0.9, 1.1, R, { frame: timber });
  kit.box(1.1, 2.05, 0.14, '#5a3a24', set, -width * 0.22, 1.05, 0.12);
  kit.box(width + 0.9, 0.22, depth + 1, timber, set, 0, 5.95, -depth / 2 + 0.1);
  kit.box(width + 0.7, 0.25, depth + 0.8, '#9a8a6c', set, 0, 6.15, -depth / 2 + 0.1);
  for (let tray = 0; tray < 3; tray++) {
    kit.box(1.5, 0.06, 2, '#b08a55', set, (tray - 1) * 2, 6.32, -depth / 2);
    kit.box(
      1.35,
      0.06,
      1.85,
      pick(R, ['#e58a1f', '#d9741a', '#edaa3c']),
      set,
      (tray - 1) * 2,
      6.37,
      -depth / 2,
    );
  }
  for (let log = 0; log < 7; log++)
    kit.box(
      0.14,
      0.14,
      1,
      '#7a5a3a',
      set,
      width * 0.36 + (log % 4) * 0.16,
      0.1 + Math.floor(log / 4) * 0.15,
      0.55,
    );
}

/** Skardu's bazaar: wooden shop fronts in a row, some with a low upper room. */
export function woodShops(site) {
  const { kit, base, width, R } = site;
  const depth = 7;
  const timber = pick(R, JALI);
  const upper = R() < 0.55;
  const wall = pick(R, ['#d6c8aa', '#c9bca2', '#dcd4c0', '#b9ab90']);
  const height = upper ? 6.1 : 3.6;
  kit.box(width, 2.4, depth, '#857b6b', base, 0, -1.1, -depth / 2);
  kit.box(width - 0.1, height, depth, wall, base, 0, height / 2, -depth / 2);
  shopRow(site);
  const count = Math.max(1, Math.round(width / 3.6));
  for (let i = 0; i <= count; i++)
    kit.box(0.2, 2.7, 0.2, timber, base, (i / count - 0.5) * (width - 0.2), 1.35, 0.12);
  awning(kit, base, 0, width, 2.55, 0.15, R, { depth: 1.6, posts: true });
  if (upper) {
    kit.box(width, 0.2, 1, timber, base, 0, 3.75, 0.3);
    lattice(kit, base, 0, 4.25, 0.72, width - 0.4, 0.8, timber);
    const rooms = Math.round(width / 2.4);
    for (let i = 0; i < rooms; i++)
      window3d(kit, base, (i - (rooms - 1) / 2) * 2.3, 5, 0.02, 1.1, 1, R, { frame: timber });
  }
  kit.box(width + 0.6, 0.24, depth + 1.2, '#8a6a48', base, 0, height + 0.1, -depth / 2 + 0.3);
  if (R() < 0.3)
    gableRoof(
      kit,
      base,
      width,
      depth,
      height + 0.2,
      -depth / 2,
      1.4,
      pick(R, ['#8a9298', '#a33a2a', '#2f6f9a']),
      wall,
    );
}

export const BUILDERS = {
  bazaarBlock,
  plaza,
  flats,
  stoneCraft,
  factory,
  workshop,
  hillShops,
  hillHouse,
  hotel,
  stalls,
  mudShops,
  stoneHouse,
  woodShops,
  baltiHouse,
  ...PINDI_BUILDERS,
  ...GRITTY_BUILDERS,
  ...AREA_BUILDERS,
};
export { barrow, parkedBike };
