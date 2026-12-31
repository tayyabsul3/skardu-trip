// The rough side of the road: raw plaster shops, shacks, scaffolding, brick walls and rubbish plots,
// modelled after street photos of Chakri Road, Dhamial Road, Saddar and GT Road.
// Same rules as townBuildings.js: each one takes a site and faces +z
import * as THREE from 'three';
import { person } from './people.js';
import { at, parkedBike, pick, rebar, shop, washing, waterTank, window3d } from './townParts.js';

const FLOOR = 3.1;
const FOOTING = '#6d675c';
const RAW = ['#8d887d', '#97917f', '#837d72', '#a19a89', '#8a8478']; // cement plaster, never painted
const TIRED = ['#a89f8b', '#9b9a8f', '#b0a48c', '#8f9a94']; // paint that has given up
const BRICK = ['#8a4f3a', '#7d4834', '#935a43'];
const TIN = ['#7d8184', '#6f6a63', '#8a6a52', '#5f6b70'];
const TARP = ['#3d5f7d', '#5b6d52', '#6e5a48', '#4c6470', '#7a7568'];

/** Metres of street each building takes: [least, most]. */
export const GRITTY_WIDTHS = {
  rawShops: [7, 13],
  shacks: [9, 14],
  scaffoldPlaza: [13, 17],
  adWall: [14, 24],
  rubbishPlot: [11, 17],
  darkPlaza: [15, 20],
};

/** A heap of sand, gravel or bricks. */
export function heap(kit, base, x, z, R, size = 1) {
  const kind = R();
  if (kind < 0.62)
    kit.add(
      new THREE.ConeGeometry(1.5 * size, 1 * size, 9),
      kind < 0.3 ? '#a3967c' : '#77736b',
      at(base, x, 0.4 * size, z, R() * 6),
    );
  else
    for (let row = 0; row < 3; row++)
      kit.box((1.8 - row * 0.3) * size, 0.34, 0.9, pick(R, BRICK), base, x, 0.17 + row * 0.33, z, 0.1);
}

/** Paper, bags and broken bricks lying about. */
export function litter(kit, base, width, depth, count, R) {
  for (let i = 0; i < count; i++) {
    const size = 0.1 + R() * 0.24;
    const color = pick(R, ['#b9b4a6', '#8f8a7e', '#5d6e7d', '#7d4a3c', '#6a655b', '#98907c']);
    kit.box(
      size,
      0.03 + R() * 0.09,
      size * (0.5 + R()),
      color,
      base,
      (R() - 0.5) * width,
      0.04,
      R() * depth,
      R() * 6,
      0,
      0,
      (R() - 0.5) * 0.5,
    );
  }
}

/** Square columns with steel growing out of a flat roof, for the floor that comes "next year". */
function unfinishedRoof(kit, base, width, depth, roof, wall, R) {
  kit.box(width + 0.7, 0.2, depth + 1, '#7f7a6f', base, 0, roof, -depth / 2 + 0.4);
  if (R() < 0.7) rebar(kit, base, width, depth, roof + 0.1, -depth / 2);
  if (R() < 0.45)
    for (const x of [-0.46, 0.46]) kit.box(0.36, 1.5, 0.36, wall, base, x * width, roof + 0.8, -0.3);
  if (R() < 0.5) waterTank(kit, base, width * 0.25, roof + 0.1, -depth / 2, R);
  if (R() < 0.3) washing(kit, base, 0, roof + 1.8, -1.6, width - 2, R);
}

/** One or two storeys of bare plaster: shutters below, a room or two above. */
export function rawShops({ kit, base, width, R, boards }) {
  const floors = R() < 0.45 ? 1 : 2;
  const depth = 7 + R() * 3;
  const wall = R() < 0.24 ? pick(R, BRICK) : R() < 0.7 ? pick(R, RAW) : pick(R, TIRED);
  const height = floors * FLOOR + 0.6;
  kit.box(width, 2.4, depth, FOOTING, base, 0, -1.1, -depth / 2);
  kit.box(width - 0.05, height, depth, wall, base, 0, height / 2, -depth / 2);
  const count = Math.max(2, Math.round(width / 3.3));
  const each = width / count;
  for (let i = 0; i < count; i++) {
    const x = (i - (count - 1) / 2) * each;
    shop(kit, base, x, each, R, {
      board: R() < 0.55 ? pick(R, boards) : undefined,
      open: R() < 0.4,
      height: 2.4,
    });
    kit.box(0.28, FLOOR + 0.3, 0.2, wall, base, x - each / 2, FLOOR / 2, 0.08);
  }
  // the slab hangs over the pavement and is stained below
  kit.box(width + 0.2, 0.2, 1.5, '#7f7a6f', base, 0, FLOOR + 0.62, 0.6);
  if (floors === 2) {
    for (let i = 0; i < count; i++) {
      const x = (i - (count - 1) / 2) * each;
      if (R() < 0.3)
        kit.box(1.1, 1.3, 0.05, '#2c2a27', base, x, FLOOR + 2, 0.02); // never got its window
      else window3d(kit, base, x, FLOOR + 2, 0.02, 1, 1.2, R, { grille: true });
    }
    if (R() < 0.6) kit.box(width, 0.75, 0.12, wall, base, 0, FLOOR + 1.05, 1.28);
  }
  unfinishedRoof(kit, base, width, depth, height, wall, R);
  if (R() < 0.35) heap(kit, base, (R() - 0.5) * width * 0.7, 2, R, 0.7);
}

/** Homes of loose brick, tin and tarpaulin, held down with tyres and bricks. */
export function shacks({ kit, base, width, R }) {
  let x = -width / 2;
  while (x < width / 2 - 2) {
    const wide = Math.min(2.8 + R() * 2.2, width / 2 - x);
    const tall = 2 + R() * 0.7;
    const deep = 3.5 + R() * 2.5;
    const middle = x + wide / 2;
    const setBack = -R() * 1.3;
    const wall = R() < 0.55 ? pick(R, BRICK) : R() < 0.5 ? pick(R, RAW) : pick(R, TIN);
    kit.box(wide - 0.1, 1.6, deep, FOOTING, base, middle, -0.78, setBack - deep / 2);
    kit.box(wide - 0.1, tall, deep, wall, base, middle, tall / 2, setBack - deep / 2);
    const roof = R() < 0.6 ? pick(R, TIN) : pick(R, TARP);
    kit.box(
      wide + 0.5,
      0.07,
      deep + 1.3,
      roof,
      base,
      middle,
      tall + 0.14,
      setBack - deep / 2 + 0.3,
      0,
      0,
      0.09,
    );
    for (let i = 0; i < 4; i++)
      kit.box(
        0.24,
        0.14,
        0.14,
        pick(R, BRICK),
        base,
        middle + (R() - 0.5) * wide,
        tall + 0.26,
        setBack - R() * deep,
        R() * 3,
      );
    if (R() < 0.5)
      kit.add(
        new THREE.TorusGeometry(0.3, 0.11, 6, 12).rotateX(Math.PI / 2),
        '#1e1d1c',
        at(base, middle, tall + 0.3, setBack - deep * 0.6),
      );
    // a curtain or a plank for a door
    kit.box(
      0.9,
      1.75,
      0.06,
      pick(R, ['#5a4632', '#6b3f38', '#4a5a5f', '#7a6a50']),
      base,
      middle - wide * 0.15,
      0.88,
      setBack + 0.03,
    );
    if (R() < 0.5) kit.box(0.6, 0.5, 0.06, '#ffb866', base, middle + wide * 0.28, 1.35, setBack + 0.03, 0, 1);
    if (R() < 0.45) {
      kit.box(wide, 0.04, 2, pick(R, TARP), base, middle, tall - 0.25, setBack + 1.1, 0, 0, 0.2);
      for (const side of [-1, 1])
        kit.cyl(
          0.035,
          tall - 0.4,
          '#5a4a38',
          base,
          middle + side * (wide / 2 - 0.1),
          tall / 2 - 0.2,
          setBack + 2,
          0.035,
          5,
        );
    }
    x += wide + R() * 0.5;
  }
  if (R() < 0.6) washing(kit, base, 0, 1.9, 1.6, width * 0.6, R);
  litter(kit, base, width, 2.4, 14, R);
  if (R() < 0.7) person(kit, at(base, (R() - 0.5) * width, 0, 1.8, R() * 6), R);
}

/** A plaza being built: concrete behind a cage of bamboo, with a tin fence round the site. */
export function scaffoldPlaza({ kit, base, width, R }) {
  const floors = 3 + Math.floor(R() * 2);
  const depth = 10;
  const height = floors * FLOOR;
  kit.box(width, 2.4, depth, FOOTING, base, 0, -1.1, -depth / 2 - 1.5);
  kit.box(width - 0.8, height, depth - 0.5, pick(R, RAW), base, 0, height / 2, -depth / 2 - 1.8);
  for (let floor = 0; floor < floors; floor++) {
    kit.box(width, 0.24, depth, '#7f7a6f', base, 0, (floor + 1) * FLOOR, -depth / 2 - 1.5);
    for (let x = -0.36; x < 0.4; x += 0.24)
      kit.box(1.7, 1.7, 0.1, '#23211f', base, x * width, floor * FLOOR + 1.6, -1.98);
  }
  const pole = '#7d6846';
  for (let x = -width / 2; x <= width / 2 + 0.01; x += width / 7)
    kit.cyl(0.05, height + 1.6, pole, base, x + (R() - 0.5) * 0.2, height / 2 + 0.6, -0.6, 0.045, 5);
  for (let y = 1.6; y < height + 1; y += 1.55)
    kit.box(width + 0.8, 0.08, 0.08, pole, base, 0, y, -0.6, 0, 0, 0, (R() - 0.5) * 0.02);
  for (let i = 0; i < 4; i++)
    kit.box(
      2.4,
      0.06,
      0.8,
      '#8a7452',
      base,
      (R() - 0.5) * (width - 3),
      1.7 + Math.floor(R() * floors * 1.8) * 1.55,
      -1,
    );
  kit.box(width * 0.4, FLOOR * 1.6, 0.04, '#4f6b52', base, width * 0.24, height * 0.6, -0.5); // green dust net
  for (let x = -width / 2 + 0.6; x < width / 2 - 2.6; x += 1.22)
    kit.box(1.2, 2.1, 0.05, pick(R, TIN), base, x, 1.05, 0.4, 0, 0, (R() - 0.5) * 0.08);
  for (const x of [-0.25, 0.22]) heap(kit, base, x * width, 2, R, 1);
  person(kit, at(base, width * 0.42, 0, 1, R() * 6), R);
}

/** A long brick wall, painted over with advertisements again and again. */
export function adWall({ kit, base, width, R, boards }) {
  const wall = R() < 0.6 ? pick(R, BRICK) : pick(R, RAW);
  const tall = 2 + R() * 0.5;
  kit.box(width, tall + 0.8, 0.26, wall, base, 0, tall / 2 - 0.4, 0);
  for (let x = -width / 2; x <= width / 2 + 0.1; x += width / 5)
    kit.box(0.42, tall + 0.2, 0.42, wall, base, x, tall / 2, 0);
  for (let x = -width / 2 + 2.4; x < width / 2 - 2; x += 4.3)
    if (R() < 0.7) {
      kit.box(3.8, 1.15, 0.03, pick(R, ['#c9c3b2', '#a9a48f', '#b7ae92']), base, x, tall * 0.52, 0.14);
      kit.painted(base, pick(R, boards), 3.6, 1, x, tall * 0.52, 0.17);
    }
  // open ground, a half-built room and a dead tree behind it
  if (R() < 0.6) {
    const x = (R() - 0.5) * width * 0.5;
    kit.box(5, 3, 4, pick(R, BRICK), base, x, 1.3, -7);
    kit.box(5.5, 0.18, 4.6, '#7f7a6f', base, x, 2.9, -7);
  }
  if (R() < 0.6) bareTree(kit, at(base, (R() - 0.5) * width * 0.8, 0, -2.6), R);
  litter(kit, base, width, 2.6, 16, R);
}

/** An empty plot that the street uses as a dump. */
export function rubbishPlot({ kit, base, width, R }) {
  kit.box(width, 1, 0.22, pick(R, BRICK), base, 0, 0.35, -9);
  for (const side of [-1, 1])
    if (R() < 0.6) kit.box(0.22, 1.2, 6, pick(R, BRICK), base, (side * width) / 2, 0.4, -6);
  for (let i = 0; i < 5; i++)
    kit.add(
      new THREE.DodecahedronGeometry(0.9 + R() * 0.8, 0),
      pick(R, ['#6b655a', '#7a7262', '#5b574f']),
      at(base, (R() - 0.5) * (width - 3), 0, -2 - R() * 5, R() * 6),
    );
  litter(kit, at(base, 0, 0.1, -7), width - 1, 9, 60, R);
  heap(kit, base, (R() - 0.5) * width * 0.6, -1, R, 1.2);
  if (R() < 0.5) bareTree(kit, at(base, width * 0.36, 0, -6), R);
}

/** Leafless winter tree. */
export function bareTree(kit, base, R) {
  const bark = pick(R, ['#5d5244', '#6b6052', '#514739']);
  const height = 2.6 + R() * 1.2;
  kit.cyl(0.15, height, bark, base, 0, height / 2, 0, 0.09, 6);
  for (let i = 0; i < 9; i++) {
    const turn = R() * 6.28;
    const long = 1.2 + R() * 1.5;
    const branch = at(base, 0, height * (0.6 + R() * 0.4), 0, turn).multiply(
      new THREE.Matrix4().makeRotationZ(0.45 + R() * 0.6),
    );
    kit.cyl(0.05, long, bark, branch, 0, long / 2, 0, 0.018, 4);
    for (const lean of [-0.6, 0.5])
      kit.cyl(
        0.022,
        long * 0.7,
        bark,
        at(branch, 0, long * 0.8, 0).multiply(new THREE.Matrix4().makeRotationZ(lean)),
        0,
        long * 0.3,
        0,
        0.008,
        3,
      );
  }
}

/** Saddar's commercial blocks: stained concrete, dark glass, hoardings, and bright shops at street level. */
export function darkPlaza({ kit, base, width, R, boards }) {
  const depth = 13;
  const floors = 4 + Math.floor(R() * 3);
  const height = floors * FLOOR + 1;
  const wall = pick(R, ['#7f7b73', '#6f6d69', '#8c8577', '#757f80']);
  kit.box(width, 2.4, depth, FOOTING, base, 0, -1.1, -depth / 2);
  kit.box(width, height, depth, wall, base, 0, height / 2, -depth / 2);
  const count = Math.round(width / 3.6);
  for (let i = 0; i < count; i++)
    shop(kit, base, (i - (count - 1) / 2) * (width / count), width / count, R, {
      board: pick(R, boards),
      open: R() < 0.85,
    });
  kit.box(width + 0.2, 0.3, 1.5, '#5f5c56', base, 0, 3.75, 0.6);
  // bands of dark windows between concrete strips, a few rooms lit
  for (let floor = 1; floor < floors; floor++) {
    const y = floor * FLOOR + 2.1;
    kit.box(width * 0.94, 1.5, 0.08, '#2a3238', base, 0, y, 0.03);
    for (let x = -0.44; x < 0.45; x += 0.11) {
      kit.box(0.14, 1.6, 0.16, wall, base, x * width, y, 0.08);
      if (R() < 0.16) kit.box(width * 0.09, 1.3, 0.05, '#ffd9a0', base, (x + 0.055) * width, y, 0.06, 0, 1);
      if (R() < 0.3) kit.box(0.8, 0.5, 0.4, '#a5a49c', base, (x + 0.055) * width, y - 1.05, 0.25);
    }
  }
  // billboards tied to the front and the roof
  const poster = width * (0.4 + R() * 0.25);
  const side = (R() < 0.5 ? -1 : 1) * width * 0.16;
  kit.box(poster + 0.3, 3.3, 0.16, '#232527', base, side, FLOOR * 2.4, 0.3);
  kit.painted(base, pick(R, boards), poster, 3, side, FLOOR * 2.4, 0.4);
  for (const x of [-width * 0.3, width * 0.3]) kit.box(0.14, 2, 0.14, '#4a4c4e', base, x, height + 1, -1.2);
  kit.box(width * 0.84, 3, 0.14, '#232527', base, 0, height + 2.8, -1.2);
  kit.painted(base, pick(R, boards), width * 0.82, 2.8, 0, height + 2.8, -1.1);
  if (R() < 0.6)
    for (let i = 0; i < 3; i++) parkedBike(kit, at(base, -width * 0.3 + i * 0.95, 0, 1.5, Math.PI / 2), R);
}

export const GRITTY_BUILDERS = { rawShops, shacks, scaffoldPlaza, adWall, rubbishPlot, darkPlaza };
