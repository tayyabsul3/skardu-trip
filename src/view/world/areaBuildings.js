// Buildings that belong to one place, studied from photos of the real streets: the plazas of Pindi, colonial
// Saddar, stone-chip Taxila, the hill bazaars, Kaghan's huts, Naran's hotels, raw concrete Chilas, low Skardu.
// Same rules as townBuildings.js: each one takes a site and faces +z
import * as THREE from 'three';
import {
  at,
  awning,
  balcony,
  gableRoof,
  hipRoof,
  parkedBike,
  pick,
  rebar,
  shop,
  washing,
  waterTank,
  window3d,
} from './townParts.js';

const FLOOR = 3.2;
const FOOTING = '#7d7568';
const { PI } = Math;

/** Metres of street each building takes: [least, most]. */
export const AREA_WIDTHS = {
  bandPlaza: [16, 21],
  finPlaza: [14, 19],
  colonialBlock: [13, 18],
  arcade: [15, 22],
  chipShop: [9, 13],
  jharokaHouse: [7.5, 10],
  serai: [17, 23],
  signTower: [5.5, 8],
  gableFront: [11, 15],
  brickTinShop: [10, 15],
  ornateBlock: [11, 15],
  pillarHotel: [16, 21],
  aframes: [15, 21],
  pagodaHotel: [14, 18],
  chaletHotel: [15, 20],
  signShops: [10, 14],
  timberLodge: [17, 22],
  rawFrame: [10, 15],
  slabStalls: [10, 15],
  lowArcade: [12, 20],
  motel: [19, 23],
  hutRow: [16, 22],
  redLodge: [12, 16],
};

// ---------- pieces
const spread = (count, width) =>
  Array.from({ length: count }, (_, i) => ((i - (count - 1) / 2) * width) / count);

function shops({ kit, base, width, R, boards }, options = {}) {
  const count = Math.max(1, Math.round(width / 3.6));
  for (const x of spread(count, width))
    shop(kit, base, x, width / count, R, { board: pick(R, boards), ...options });
}

/** A board on the wall in a dark frame. */
function board({ kit, base, R, boards }, width, height, x, y, z, turnY = 0, which = pick(R, boards)) {
  kit.box(width + 0.16, height + 0.16, 0.1, '#2a2b2b', base, x, y, z, turnY);
  const out = 0.07;
  kit.painted(base, which, width, height, x + Math.sin(turnY) * out, y, z + Math.cos(turnY) * out, turnY);
}

/** Half a disc standing up, for the head of an arch. */
function archHead(radius, thick) {
  const geometry = new THREE.CylinderGeometry(radius, radius, thick, 12, 1, false, PI / 2, PI);
  const [rim, front] = geometry.groups;
  geometry.setIndex([...geometry.index.array.slice(0, rim.count + front.count)]); // its back is against the wall
  return geometry.rotateX(PI / 2);
}

function archWindow(kit, base, x, y, z, width, height, frame, pane = '#2d3438') {
  const straight = height - width / 2;
  kit.box(width + 0.3, straight, 0.12, frame, base, x, y, z);
  kit.add(archHead(width / 2 + 0.15, 0.12), frame, at(base, x, y + straight / 2, z));
  kit.box(width, straight, 0.14, pane, base, x, y, z + 0.02);
  kit.add(archHead(width / 2, 0.14), pane, at(base, x, y + straight / 2, z + 0.02));
  kit.box(0.06, height, 0.05, frame, base, x, y + width / 4, z + 0.1);
  kit.box(width, 0.06, 0.05, frame, base, x, y + straight / 2, z + 0.1);
  kit.box(width + 0.5, 0.12, 0.28, frame, base, x, y - straight / 2 - 0.05, z + 0.08);
}

/** A row of round arches on square piers, with a dark arcade behind. */
function arches(kit, base, count, width, height, z, color) {
  const each = width / count;
  const radius = each * 0.36;
  const spring = height - radius - 0.45;
  for (let i = 0; i <= count; i++)
    kit.box(each - radius * 2, spring, 0.5, color, base, (i / count - 0.5) * width, spring / 2, z);
  for (const x of spread(count, width)) {
    const shape = new THREE.Shape();
    shape.moveTo(-each / 2, 0);
    shape.lineTo(-radius, 0);
    shape.absarc(0, 0, radius, PI, 0, true);
    shape.lineTo(each / 2, 0);
    shape.lineTo(each / 2, height - spring);
    shape.lineTo(-each / 2, height - spring);
    kit.add(
      new THREE.ExtrudeGeometry(shape, { depth: 0.5, bevelEnabled: false, curveSegments: 7 }),
      color,
      at(base, x, spring, z - 0.25),
    );
  }
}

const cornice = (kit, base, width, y, color, out = 0.35) => {
  kit.box(width + 0.2, 0.16, out + 0.12, color, base, 0, y, out / 2);
  kit.box(width + 0.1, 0.12, out * 0.6, color, base, 0, y - 0.15, out * 0.3);
};

/** Solar panels leaning south on a flat roof: every town has them now. */
function solar(kit, base, x, y, z, count) {
  for (let i = 0; i < count; i++) {
    const at0 = x + (i - (count - 1) / 2) * 1.12;
    kit.box(1.05, 0.05, 1.9, '#18233a', base, at0, y + 0.75, z, 0, 0, 0.42);
    kit.box(1.09, 0.03, 1.94, '#a9b0b4', base, at0, y + 0.72, z, 0, 0, 0.42);
    kit.box(0.05, 0.9, 0.05, '#8a8f92', base, at0, y + 0.45, z - 0.8);
  }
}

function roofClutter({ kit, base, width, R }, roof, depth) {
  if (R() < 0.6) waterTank(kit, base, width * 0.25, roof, -depth * 0.55, R);
  if (R() < 0.45) solar(kit, base, -width * 0.15, roof, -depth * 0.4, 2 + Math.floor(R() * 4));
  if (R() < 0.35) washing(kit, base, 0, roof + 1.7, -1.4, width * 0.6, R);
  if (R() < 0.4) kit.cyl(0.04, 2.8, '#8a8f92', base, -width * 0.38, roof + 1.4, -depth * 0.7, 0.03, 4);
}

function block({ kit, base, width }, depth, height, wall) {
  kit.box(width, 3, depth, FOOTING, base, 0, -1.4, -depth / 2);
  kit.box(width - 0.06, height, depth, wall, base, 0, height / 2, -depth / 2);
}

// ---------- Pindi
/** Tan plaza with red bands round the balconies and a red-framed glass tower on one side. */
function bandPlaza(site) {
  const { kit, base, width, R } = site;
  const floors = 4 + Math.floor(R() * 2);
  const height = floors * FLOOR + 0.5;
  const depth = 12;
  const red = pick(R, ['#96281f', '#8a2f26', '#a03a22', '#355a72']);
  const side = R() < 0.5 ? -1 : 1;
  block(site, depth, height, pick(R, ['p#c2ab84', 'p#b9a27d', 'p#c9b79a']));
  shops(site);
  const wing = width * 0.68;
  const middle = -side * width * 0.16;
  for (let floor = 1; floor < floors; floor++) {
    const y = floor * FLOOR + 0.5;
    kit.box(wing, 0.22, 1.5, '#8f887a', base, middle, y, 0.7);
    kit.box(wing, 0.62, 0.14, red, base, middle, y + 0.4, 1.4);
    kit.box(wing, 0.07, 0.07, '#c9ccd0', base, middle, y + 1.0, 1.4);
    for (const x of spread(3, wing))
      window3d(kit, base, middle + x, y + 1.65, 0.02, 1.9, 1.5, R, { frame: '#5a5148' });
  }
  const tower = side * width * 0.34;
  const wide = width * 0.3;
  kit.box(wide, height + 1.4, 1.5, red, base, tower, height / 2 + 0.7, 0.2);
  kit.box(wide - 0.9, height - 4.4, 0.1, '#33424c', base, tower, height / 2 + 2, 0.98);
  for (let y = 4.6; y < height; y += 0.95) kit.box(wide - 0.9, 0.07, 0.08, red, base, tower, y, 1.04);
  for (const x of [-0.17, 0.17])
    kit.box(0.07, height - 4.4, 0.08, red, base, tower + x * wide, height / 2 + 2, 1.04);
  kit.box(width, 0.8, 0.16, red, base, 0, height + 0.3, -0.05);
  board(site, wing * 0.7, 1.7, middle, height + 1.7, -0.4);
  roofClutter(site, height, depth);
}

/** Dark plaza clad in stone chips, with tall fins between the small windows. */
function finPlaza(site) {
  const { kit, base, width, R } = site;
  const floors = 4;
  const height = floors * FLOOR + 1.2;
  const depth = 12;
  const clad = pick(R, ['c#77716a', 'c#857a6c', 'c#6d6f70', 'c#8d8069']);
  block(site, depth, height, clad);
  shops(site);
  kit.box(width + 0.3, 0.3, 1.8, '#6c675e', base, 0, 3.75, 0.8);
  const bays = Math.round(width / 3);
  for (let i = 0; i <= bays; i++) {
    const tall = height - 4 + (i % 2) * 1.1;
    kit.box(
      0.5,
      tall,
      0.8,
      i % 2 ? clad : 'p#a39c8d',
      base,
      (i / bays - 0.5) * (width - 0.5),
      4 + tall / 2,
      0.3,
    );
  }
  for (const x of spread(bays, width))
    for (let floor = 1; floor < floors; floor++) {
      window3d(kit, base, x, floor * FLOOR + 2.2, 0.02, 1.15, 1.35, R, { frame: '#d2cfc6' });
      if (R() < 0.45) kit.box(0.8, 0.52, 0.36, '#c9c9c2', base, x, floor * FLOOR + 1.1, 0.24);
    }
  roofClutter(site, height, depth);
}

// ---------- Saddar
/** Brick from the time of the cantonment: arched windows, stone bands, a bay in the middle. */
function colonialBlock(site) {
  const { kit, base, width, R } = site;
  const floors = R() < 0.6 ? 3 : 2;
  const height = floors * 3.7 + 0.4;
  const depth = 11;
  const brick = pick(R, ['b#8f5a3c', 'b#8a4f38', 'b#9a6a48']);
  const trim = pick(R, ['p#cdbf9f', 'p#d8cfb8']);
  block(site, depth, height, brick);
  shops(site, { height: 2.7 });
  kit.box(width * 0.3, height - 3.9, 1.1, brick, base, 0, 3.9 + (height - 3.9) / 2, 0.5);
  for (let floor = 1; floor < floors; floor++) {
    const y = floor * 3.7 + 0.2;
    cornice(kit, base, width, y, trim, 0.4);
    const count = Math.round(width / 2.4);
    for (const x of spread(count, width))
      archWindow(
        kit,
        base,
        x,
        y + 1.7,
        Math.abs(x) < width * 0.15 ? 1.08 : 0.04,
        1.05,
        2.1,
        trim,
        R() < 0.3 ? '#8a7a55' : '#2d3438',
      );
  }
  cornice(kit, base, width, height, trim, 0.7);
  for (const x of spread(Math.round(width / 1.1), width))
    kit.box(0.26, 0.8, 0.26, trim, base, x, height + 0.4, 0.05);
  kit.box(width, 0.14, 0.4, trim, base, 0, height + 0.85, 0.05);
  board(site, 3.4, 1.1, -width * 0.32, 4.6, 0.3);
  roofClutter(site, height, depth);
}

/** White colonnade with louvred doors in blue. */
function arcade(site) {
  const { kit, base, width, R } = site;
  const paint = pick(R, ['w#2f5f9c', 'w#3a6a86', 'w#4d6b4a']);
  const wall = pick(R, ['p#ddd6c6', 'p#d6cbb2', 'p#cfd0c8']);
  const depth = 10;
  const front = at(base, 0, 0, -2.4);
  kit.box(width, 3, depth + 2.4, FOOTING, base, 0, -1.4, -(depth + 2.4) / 2);
  kit.box(width, 5, depth, wall, front, 0, 2.5, -depth / 2);
  const count = Math.round(width / 3.2);
  for (const x of spread(count, width)) {
    if (R() < 0.6) shop(kit, front, x, width / count, R, { height: 2.6 });
    else {
      for (const half of [-0.42, 0.42]) kit.box(0.8, 2.7, 0.1, paint, front, x + half, 1.45, 0.05);
      kit.add(archHead(0.85, 0.1), '#5f7f94', at(front, x, 2.8, 0.05));
    }
  }
  for (let i = 0; i <= count; i++) {
    const x = (i / count - 0.5) * (width - 0.6);
    kit.cyl(0.24, 3.5, wall, base, x, 1.9, -0.2, 0.2, 12);
    kit.box(0.66, 0.24, 0.66, wall, base, x, 0.1, -0.2);
    kit.box(0.6, 0.2, 0.6, wall, base, x, 3.7, -0.2);
  }
  kit.box(width + 0.3, 1.1, 3.1, wall, base, 0, 4.35, -1.4);
  cornice(kit, base, width, 5, wall, 0.4);
  for (let i = 0; i < count; i += 2) board(site, 2.8, 0.75, spread(count, width)[i], 4.35, 0.2);
}

// ---------- Taxila, Hasan Abdal, Haripur, Havelian
/** Two floors clad in stone chips, shutters below and solar panels on top. */
function chipShop(site) {
  const { kit, base, width, R } = site;
  const depth = 9;
  const height = 7.2;
  block(site, depth, height, pick(R, ['c#8f7f68', 'c#9a8b74', 'c#85786a']));
  shops(site, { open: undefined });
  for (const y of [3.75, height]) kit.box(width + 0.3, 0.22, 1, 'p#b3a68d', base, 0, y, 0.4);
  for (const x of [-0.5, 0, 0.5])
    kit.box(0.36, height + 0.9, 0.3, 'c#6f6252', base, x * (width - 0.4), height / 2 + 0.45, 0.12);
  for (const x of [-0.25, 0.25]) {
    kit.box(2, 1.25, 0.1, '#d9dcd9', base, x * width, 5.5, 0.04);
    for (const pane of [-0.47, 0.47]) kit.box(0.86, 1.08, 0.12, '#5f7f94', base, x * width + pane, 5.5, 0.05);
  }
  kit.box(width, 0.8, 0.14, 'c#8f7f68', base, 0, height + 0.45, -0.07);
  roofClutter(site, height, depth);
}

/** Old family house of thin bricks, with a carved wooden room hanging over the street. */
function jharokaHouse(site) {
  const { kit, base, width, R } = site;
  const depth = 9;
  const height = 10.4;
  const timber = pick(R, ['w#6b4529', 'w#7a5232', 'w#4f3a28']);
  block(site, depth, height, pick(R, ['b#94593c', 'b#8a5238', 'b#a0684a']));
  shops(site);
  for (const [y, wide] of [
    [3.9, width * 0.62],
    [7.2, width * 0.44],
  ]) {
    kit.box(wide, 0.2, 1.5, timber, base, 0, y, 0.75);
    kit.box(wide, 2.6, 1.3, timber, base, 0, y + 1.4, 0.65);
    kit.box(wide + 0.5, 0.14, 1.9, timber, base, 0, y + 2.8, 0.85, 0, 0, 0.12);
    const count = Math.round(wide / 1.1);
    for (const x of spread(count, wide)) {
      archWindow(kit, base, x, y + 1.55, 1.32, 0.62, 1.5, timber, R() < 0.4 ? '#b8894a' : '#29221c');
      kit.box(0.7, 0.5, 0.06, timber, base, x, y + 0.4, 1.34);
    }
    for (const x of [-0.42, 0.42]) kit.box(0.16, 0.9, 0.9, timber, base, x * wide, y - 0.5, 0.45, 0, 0, 0.7);
  }
  for (const x of [-0.41, 0.41]) archWindow(kit, base, x * width, 5.6, 0.04, 0.8, 1.9, 'p#b9a888');
  cornice(kit, base, width, height, 'p#b9a888', 0.5);
  if (R() < 0.5) roofClutter(site, height, depth);
}

/** Long yellow inn for pilgrims: two floors of arches. */
function serai(site) {
  const { kit, base, width, R } = site;
  const wall = pick(R, ['p#c9a24a', 'p#c4a463', 'p#d0b27a']);
  kit.box(width, 3, 12, FOOTING, base, 0, -1.4, -6);
  kit.box(width, 7.4, 9.5, wall, base, 0, 3.7, -7.2);
  const count = Math.round(width / 3);
  for (const y of [0, 3.6]) {
    arches(kit, at(base, 0, y, 0), count, width, 3.5, -0.3, wall);
    kit.box(width + 0.3, 0.22, 2.9, 'p#b0a184', base, 0, y + 3.6, -1.2);
    for (const x of spread(count, width)) kit.box(1.1, 2.2, 0.1, 'w#5a3d26', base, x, y + 1.2, -2.42);
  }
  balcony(kit, base, 0, 3.62, -1.2, width - 0.4, 1.05, 'iron', '#4d3a2a');
  kit.box(width, 0.7, 0.2, wall, base, 0, 7.6, -0.1);
  board(site, 5, 1.1, 0, 8.1, 0.12);
}

/** Narrow concrete house with signs hanging one above the other over the street. */
function signTower(site) {
  const { kit, base, width, R } = site;
  const floors = 3 + Math.floor(R() * 2);
  const height = floors * 3.1 + 0.5;
  const depth = 9;
  block(site, depth, height, pick(R, ['p#8f8b82', 'p#a29b8c', 'p#b3a78e', 'b#94583f']));
  shops(site);
  awning(kit, base, 0, width, 2.65, 0.1, R, { depth: 1.9, striped: false });
  for (let floor = 1; floor < floors; floor++) {
    const y = floor * 3.1 + 0.5;
    kit.box(width, 0.16, 0.9, '#807a6e', base, 0, y, 0.4);
    if (R() < 0.5) balcony(kit, base, 0, y, 0, width - 0.2, 0.95, 'iron', '#3a3a38');
    for (const x of [-0.24, 0.24])
      window3d(kit, base, x * width, y + 1.6, 0.02, 1, 1.25, R, { grille: true });
  }
  const side = R() < 0.5 ? -1 : 1;
  for (let i = 0; i < floors - 1; i++)
    if (R() < 0.8) {
      const y = 4.6 + i * 1.75;
      const x = side * (width / 2 - 0.2);
      kit.box(0.14, 1.5, 1.9, '#2a2b2b', base, x, y, 1.15);
      for (const way of [-1, 1])
        kit.painted(base, pick(R, site.boards), 1.8, 1.4, x + way * 0.09, y, 1.15, (way * PI) / 2);
    }
  rebar(kit, base, width, depth, height, -depth / 2);
  roofClutter(site, height, depth);
}

// ---------- Abbottabad, Mansehra, Balakot
/** White front with a pointed gable that hides the tin roof behind it. */
function gableFront(site) {
  const { kit, base, width, R } = site;
  const wall = pick(R, ['p#dcd8cc', 'p#d6cfbb', 'p#c8cfca']);
  const depth = 10;
  const height = 6.8;
  block(site, depth, height, wall);
  shops(site);
  gableRoof(
    kit,
    at(base, 0, 0, 0),
    width,
    depth - 1,
    height,
    -depth / 2 - 0.6,
    1.8,
    pick(R, ['t#8b3a2e', 't#7f868a', 't#45695a']),
    wall,
  );
  const rise = new THREE.Shape();
  const half = width * 0.27;
  rise.moveTo(-half, 0);
  rise.lineTo(half, 0);
  rise.lineTo(half, 0.5);
  rise.lineTo(0, 2.6);
  rise.lineTo(-half, 0.5);
  kit.add(
    new THREE.ExtrudeGeometry(rise, { depth: 0.4, bevelEnabled: false }),
    wall,
    at(base, 0, height, -0.2),
  );
  for (const way of [-1, 1])
    kit.box(
      half * 1.32,
      0.16,
      0.7,
      '#7d3f30',
      base,
      (way * half) / 2,
      height + 1.62,
      0.05,
      0,
      0,
      0,
      -way * Math.atan(2.1 / half),
    );
  kit.cyl(
    0.42,
    0.1,
    '#6d7a80',
    at(base, 0, height + 1, 0.24).multiply(new THREE.Matrix4().makeRotationX(PI / 2)),
    0,
    0,
    0,
    0.42,
    14,
  );
  board(site, width * 0.5, 1.2, 0, 4.4, 0.14);
  for (const x of [-0.38, 0.38]) window3d(kit, base, x * width, 5, 0.02, 1.4, 1.4, R, { frame: '#e6e2d6' });
  window3d(kit, base, 0, 5.9, 0.02, 1.8, 0.9, R, { frame: '#e6e2d6' });
}

/** Old brick bazaar under rusty tin: arched windows above, cloth shades below. */
function brickTinShop(site) {
  const { kit, base, width, R } = site;
  const depth = 9;
  const height = 6.9;
  const brick = pick(R, ['b#8a4f3b', 'b#7f4a38', 'b#95603f']);
  block(site, depth, height, brick);
  shops(site);
  const count = Math.round(width / 2.6);
  for (const x of spread(count, width)) archWindow(kit, base, x, 5.1, 0.04, 0.95, 1.9, 'w#4d5f55');
  kit.box(width + 0.1, 0.25, 0.3, 'p#b3a68d', base, 0, 3.75, 0.1);
  gableRoof(
    kit,
    base,
    width,
    depth,
    height,
    -depth / 2,
    1.7,
    pick(R, ['t#77706a', 't#84513c', 't#7d8589']),
    brick,
  );
  // tarpaulins tied from the wall to poles at the kerb
  const red = pick(R, ['#8f2620', '#8f2620', '#2d5b78', '#5d6b45']);
  for (const x of spread(2, width))
    if (R() < 0.8) {
      kit.box(
        width / 2 - 0.4,
        0.04,
        3,
        red,
        base,
        x,
        3.05,
        1.45,
        (R() - 0.5) * 0.12,
        0,
        0.17,
        (R() - 0.5) * 0.1,
      );
      for (const way of [-1, 1])
        kit.cyl(0.035, 2.8, '#5f4b36', base, x + way * (width / 4 - 0.3), 1.35, 2.8, 0.035, 5);
    }
}

/** Mansehra's old merchants' houses: rows of arches and half-columns to the top. */
function ornateBlock(site) {
  const { kit, base, width, R } = site;
  const depth = 10;
  const height = 11.4;
  const wall = pick(R, ['p#a89c83', 'p#b8a888', 'p#958d7e']);
  block(site, depth, height, wall);
  shops(site);
  const count = Math.round(width / 2.5);
  for (const y of [3.8, 7.6]) {
    cornice(kit, base, width, y, 'p#c4b89d', 0.6);
    balcony(kit, base, 0, y + 0.05, 0, width - 0.2, 0.95, 'iron', '#3c3a36');
    for (const x of spread(count, width)) {
      archWindow(kit, base, x, y + 1.8, 0.05, 1.15, 2.3, 'p#c4b89d', R() < 0.25 ? '#7a6a48' : '#2b2f31');
      kit.cyl(0.13, 3.2, 'p#c4b89d', base, x - width / count / 2 + 0.1, y + 1.8, 0.16, 0.11, 8);
    }
  }
  cornice(kit, base, width, height, 'p#c4b89d', 0.9);
  for (const x of spread(count * 2, width)) kit.box(0.3, 0.7, 0.24, 'p#c4b89d', base, x, height + 0.4, 0);
  kit.box(width * 0.3, 1.5, 0.3, 'p#c4b89d', base, 0, height + 0.8, 0.05);
  roofClutter(site, height, depth);
}

/** New hotel on the river road: white, with double pillars and a long balcony. */
function pillarHotel(site) {
  const { kit, base, width, R } = site;
  const floors = 2 + Math.floor(R() * 2);
  const height = floors * 3.5 + 0.4;
  const depth = 10;
  const trim = pick(R, ['#7d2f2a', '#2f5f4a', '#3d4850']);
  kit.box(width, 4, depth + 3, 's#7b7467', base, 0, -1.9, -(depth + 3) / 2);
  kit.box(width, height, depth, 'p#e0ddd3', base, 0, height / 2, -depth / 2 - 2.6);
  const rooms = Math.round(width / 3.2);
  for (let floor = 0; floor < floors; floor++) {
    const y = floor * 3.5;
    kit.box(width + 0.4, 0.28, 3, '#d3cfc4', base, 0, y + 3.45, -1.2);
    kit.box(width + 0.44, 0.1, 3.04, trim, base, 0, y + 3.36, -1.2);
    if (floor) balcony(kit, base, 0, y + 0.05, -1.2, width - 0.3, 1.3, 'iron', trim);
    for (const x of spread(rooms, width)) {
      kit.box(1, 2.2, 0.1, 'w#5e3f28', base, x - 0.7, y + 1.25, -2.54);
      window3d(kit, base, x + 0.65, y + 1.7, -2.56, 1.3, 1.4, R, { frame: '#efece2' });
    }
  }
  for (let i = 0; i <= Math.round(rooms / 2); i++)
    for (const pair of [-0.24, 0.24])
      kit.cyl(
        0.15,
        height,
        '#e6e3da',
        base,
        (i / Math.round(rooms / 2) - 0.5) * (width - 0.9) + pair,
        height / 2,
        0.05,
        0.15,
        10,
      );
  board(site, width * 0.42, 1.4, 0, height + 0.9, 0.2);
  if (R() < 0.5) hipRoof(kit, base, width, depth + 2, height + 0.1, -depth / 2 - 1.4, 2, 't#46705a');
}

// ---------- Kaghan and Naran
/** Wooden A-shaped huts on stone feet, with a railed deck. */
function aframes(site) {
  const { kit, base, width, R } = site;
  const count = Math.round(width / 5.6);
  const roof = pick(R, ['t#4c5558', 't#8a3a2c', 't#2f6a58']);
  for (const x of spread(count, width)) {
    const hut = at(base, x, 0, -3.4);
    const [half, tall, deep] = [2.35, 5.2, 6];
    const slope = Math.atan(tall / half);
    const long = Math.hypot(tall, half) + 0.6;
    kit.box(5, 2.8, deep + 2, 's#7a7365', hut, 0, -0.75, -deep / 2 + 0.6);
    for (const way of [-1, 1])
      kit.box(
        long,
        0.16,
        deep + 1,
        roof,
        hut,
        (way * half) / 2,
        tall / 2 + 0.75,
        -deep / 2 + 0.2,
        0,
        0,
        0,
        -way * slope,
      );
    const face = new THREE.Shape();
    face.moveTo(-half + 0.15, 0);
    face.lineTo(half - 0.15, 0);
    face.lineTo(0, tall - 0.3);
    kit.add(
      new THREE.ExtrudeGeometry(face, { depth: deep, bevelEnabled: false }),
      'w#a8703c',
      at(hut, 0, 0.65, -deep),
    );
    kit.box(1, 2, 0.1, 'w#5f3a20', hut, -0.55, 1.7, 0.06);
    kit.box(1.1, 1.2, 0.1, '#33424a', hut, 0.75, 1.9, 0.06);
    kit.box(1.1, 0.9, 0.1, '#33424a', hut, 0, 3.8, 0.06);
    kit.box(4.6, 0.12, 1.5, 'w#8a5f38', hut, 0, 0.7, 0.85);
    for (const side of [-1, 1]) kit.box(1.7, 0.07, 0.07, 'w#9a6b40', hut, side * 1.45, 1.55, 1.5);
    for (const post of [-2.2, -1.4, -0.65, 0.65, 1.4, 2.2])
      kit.box(0.09, 0.95, 0.09, 'w#9a6b40', hut, post, 1.15, 1.5);
    for (let step = 0; step < 3; step++)
      kit.box(1.2, 0.2, 0.35, 's#8b8474', hut, 0, 0.5 - step * 0.22, 1.8 + step * 0.33);
  }
}

/** Yellow boarded inn with one red roof above another. */
function pagodaHotel(site) {
  const { kit, base, width, R } = site;
  const depth = 9;
  const wall = pick(R, ['w#c9a35c', 'w#bf9a62', 'w#cdb98e']);
  const roof = pick(R, ['t#a23d2c', 't#96392c', 't#2f6b57']);
  kit.box(width, 4.6, depth, 's#7a7365', base, 0, -0.7, -depth / 2 - 1);
  let size = width;
  let deep = depth;
  for (let floor = 0; floor < 3; floor++) {
    const y = 1.6 + floor * 3.1;
    kit.box(size - 0.8, 3, deep - 0.6, wall, base, 0, y + 1.5, -depth / 2 - 1);
    const front = -depth / 2 - 1 + deep / 2 - 0.28;
    for (const x of spread(Math.max(2, Math.round(size / 3)), size - 1)) {
      kit.box(1.7, 1.6, 0.1, '#e6e2d6', base, x, y + 1.6, front);
      for (const pane of [-0.4, 0.4])
        kit.box(0.68, 1.38, 0.12, '#3a4a52', base, x + pane, y + 1.6, front + 0.02);
    }
    hipRoof(kit, base, size, deep, y + 2.95, -depth / 2 - 1, floor === 2 ? 2.6 : 1.1, roof);
    size *= 0.72;
    deep *= 0.78;
  }
  kit.box(2.2, 0.25, 2.4, 's#8b8474', base, 0, 0.9, 0);
  for (let step = 0; step < 4; step++)
    kit.box(2, 0.2, 0.36, 's#8b8474', base, 0, 0.7 - step * 0.2, 1.1 + step * 0.32);
  board(site, 4.2, 1.1, 0, 1.2, -0.35);
}

/** Tall Naran hotel: plastered floors of balconies under a steep red roof with little gabled windows. */
function chaletHotel(site) {
  const { kit, base, width, R } = site;
  const floors = 3 + Math.floor(R() * 2);
  const height = floors * FLOOR + 0.5;
  const depth = 11;
  const wall = pick(R, ['p#d8d3c6', 'p#cbb98f', 'p#b9b4a8', 'p#d9c7a4']);
  const roof = pick(R, ['t#a8322a', 't#a8322a', 't#2f7a5a', 't#4b6a86']);
  kit.box(width, 4, depth, 's#7b7467', base, 0, -1.9, -depth / 2);
  kit.box(width, height, depth, wall, base, 0, height / 2, -depth / 2);
  shops(site);
  const rooms = Math.round(width / 3);
  for (let floor = 1; floor < floors; floor++) {
    const y = floor * FLOOR + 0.5;
    balcony(
      kit,
      base,
      0,
      y,
      0,
      width - 0.3,
      1.2,
      R() < 0.5 ? 'iron' : 'wall',
      pick(R, ['#5a4632', '#c9c4b6', '#7a2f2a']),
    );
    for (const x of spread(rooms, width)) {
      kit.box(0.9, 2.1, 0.1, 'w#5e4029', base, x - 0.62, y + 1.15, 0.03);
      window3d(kit, base, x + 0.55, y + 1.55, 0.02, 1.1, 1.25, R, { frame: '#e2ded2' });
    }
  }
  const rise = 4;
  gableRoof(kit, base, width, depth + 2, height, -depth / 2 + 0.4, rise, roof, wall);
  for (const x of spread(Math.round(width / 4.4), width)) {
    const dormer = at(base, x, height + 0.5, -0.3);
    kit.box(1.7, 1.9, 3, wall, dormer, 0, 0.95, -1.2);
    kit.box(1.1, 1.2, 0.1, '#33424a', dormer, 0, 1, 0.34);
    for (const way of [-1, 1])
      kit.box(1.4, 0.1, 3.4, roof, dormer, way * 0.52, 2.25, -1.1, 0, 0, 0, -way * 0.72);
  }
  board(site, width * 0.36, 1.2, 0, height - 0.2, 1.5);
}

/** Naran bazaar: two low floors nearly hidden by a wall of signboards. */
function signShops(site) {
  const { kit, base, width, R } = site;
  const depth = 8;
  const wall = pick(R, ['p#b9ab90', 'w#8a623c', 'p#a59f92']);
  block(site, depth, 6.6, wall);
  shops(site, { open: R() < 0.9 });
  awning(kit, base, 0, width, 2.55, 0.1, R, { depth: 1.7, posts: true });
  let x = -width / 2 + 1.2;
  while (x < width / 2 - 1) {
    const wide = 1.8 + R() * 1.8;
    const high = 0.9 + R() * 1.1;
    if (R() < 0.85) board(site, wide, high, x + wide / 2 - 0.5, 4.5 + R() * 1.3, 0.35 + R() * 0.3);
    x += wide + 0.25;
  }
  for (const side of [-0.5, 0.5]) {
    kit.box(0.12, 9.4, 0.12, '#55585a', base, side * width, 4.7, 0.8);
    for (let i = 0; i < 3; i++)
      if (R() < 0.75) {
        const y = 6.2 + i * 1.15;
        kit.box(0.1, 1.05, 1.8, '#2a2b2b', base, side * width, y, 1.6);
        for (const way of [-1, 1])
          kit.painted(
            base,
            pick(R, site.boards),
            1.7,
            0.95,
            side * width + way * 0.07,
            y,
            1.6,
            (way * PI) / 2,
          );
      }
  }
  gableRoof(
    kit,
    base,
    width,
    depth,
    6.6,
    -depth / 2,
    1.5,
    pick(R, ['t#a8322a', 't#7d8589', 't#2f6f9a']),
    wall,
  );
}

/** Dark timber lodge with a stone foot and white window frames, set back behind a small lawn. */
function timberLodge(site) {
  const { kit, base, width, R } = site;
  const set = at(base, 0, 0, -4.5);
  const depth = 9;
  const timber = pick(R, ['w#3b3029', 'w#5b3d28', 'w#8a5a32']);
  kit.box(width, 3, 5, '#4d6a38', base, 0, -1.45, -2.4);
  for (const side of [-1, 1]) kit.box(width * 0.36, 0.6, 0.5, '#3a5a2e', base, side * width * 0.3, 0.3, -0.4);
  kit.box(width, 5, depth, 's#77705f', set, 0, -0.9, -depth / 2);
  kit.box(width - 0.3, 6.2, depth - 0.3, timber, set, 0, 4.6, -depth / 2);
  for (const y of [1.6, 4.7])
    for (const x of spread(Math.round(width / 2.8), width - 1)) {
      kit.box(1.3, 2, 0.1, '#e6e2d6', set, x, y + 1.35, 0);
      for (const pane of [-0.3, 0.3])
        kit.box(0.5, 1.8, 0.12, R() < 0.35 ? '#c9984e' : '#33424a', set, x + pane, y + 1.35, 0.02);
    }
  balcony(kit, set, 0, 4.7, 0, width - 0.4, 1.4, 'wood', 'w#8a5f38');
  for (let i = 0; i <= 4; i++) kit.box(0.2, 7, 0.2, 'w#6b4529', set, (i / 4 - 0.5) * (width - 0.7), 4.2, 1.3);
  gableRoof(
    kit,
    set,
    width,
    depth + 3,
    7.7,
    -depth / 2 + 0.7,
    2.6,
    pick(R, ['t#4c5558', 't#6a3a2c', 't#46705a']),
    timber,
  );
  board(site, 4.4, 1.2, 0, 8.4, -2.3);
}

// ---------- the Indus road: Besham, Dasu, Chilas, Jaglot
/** Grey concrete frame that grows a floor whenever there is money. Shops are already open at the bottom. */
function rawFrame(site) {
  const { kit, base, width, R } = site;
  const floors = 2 + Math.floor(R() * 4);
  const depth = 9;
  const grey = pick(R, ['p#8d8980', 'p#9a9488', 'p#85817a']);
  kit.box(width, 3, depth, FOOTING, base, 0, -1.4, -depth / 2);
  kit.box(width, 3.5, depth - 1, grey, base, 0, 1.75, -depth / 2 - 0.4);
  shops(site, { height: 2.4 });
  for (let floor = 1; floor <= floors; floor++) {
    const y = floor * FLOOR + 0.3;
    kit.box(width + 0.7, 0.26, depth + 1.1, grey, base, 0, y, -depth / 2 + 0.4);
    if (floor === floors) break;
    const walled = R() < 0.5;
    if (walled) {
      kit.box(
        width - 0.3,
        FLOOR,
        depth - 1.4,
        R() < 0.5 ? 'p#a8a194' : 'b#98694c',
        base,
        0,
        y + FLOOR / 2,
        -depth / 2 - 0.4,
      );
      for (const x of spread(3, width))
        kit.box(1.3, 1.4, 0.08, R() < 0.5 ? '#25282a' : '#4f6470', base, x, y + 1.7, -1.08);
    }
    for (const x of [-0.47, -0.16, 0.16, 0.47])
      for (const z of walled ? [0.3] : [0.3, -4, -8.4])
        kit.box(0.36, FLOOR, 0.36, grey, base, x * width, y + FLOOR / 2, z);
    if (R() < 0.5) balcony(kit, base, 0, y + 0.1, -0.3, width, 1.05, 'iron', '#4a4f52');
  }
  rebar(kit, base, width, depth, floors * FLOOR + 0.4, -depth / 2 + 0.4);
  if (R() < 0.6) waterTank(kit, base, width * 0.2, floors * FLOOR + 0.4, -5, R);
}

/** Cloth sellers under a wooden upper floor on props, as in Besham. */
function slabStalls(site) {
  const { kit, base, width, R } = site;
  const timber = pick(R, ['w#6d5138', 'w#7d6244', 'w#57432f']);
  const depth = 7;
  kit.box(width, 3, depth, FOOTING, base, 0, -1.4, -depth / 2);
  kit.box(width, 3.2, depth, 's#857a68', base, 0, 1.6, -depth / 2 - 0.6);
  kit.box(width + 0.6, 0.24, depth + 2.6, timber, base, 0, 3.3, -depth / 2 + 0.7);
  kit.box(width, 2.7, depth, pick(R, [timber, 'p#a3947a']), base, 0, 4.75, -depth / 2 + 0.4);
  for (const x of spread(Math.round(width / 2.4), width))
    window3d(kit, base, x, 4.9, 0.42, 0.9, 1, R, { frame: timber });
  for (let i = 0; i <= 4; i++)
    kit.cyl(0.09, 3.2, timber, base, (i / 4 - 0.5) * (width - 0.4), 1.6, 1.6, 0.08, 6);
  kit.box(
    width + 1.2,
    0.1,
    depth + 2.6,
    pick(R, ['t#7d8286', 't#7d5a44']),
    base,
    0,
    6.35,
    -depth / 2 + 0.6,
    0,
    0,
    0.09,
  );
  const count = Math.round(width / 3.4);
  for (const x of spread(count, width))
    if (R() < 0.6)
      for (const [y, z] of [
        [2.2, 1.35],
        [2.3, 0.4],
      ])
        for (let along = -1.4; along < 1.5; along += 0.34)
          kit.box(
            0.3,
            0.8 + R() * 0.45,
            0.07,
            pick(R, ['#8a2f3a', '#2f4f78', '#b98a3a', '#3f6a52', '#6a3f66', '#c9c0aa', '#24262a']),
            base,
            x + along,
            y,
            z,
          );
    else
      shop(kit, base, x, width / count, R, {
        board: pick(R, site.boards),
        z: -0.55,
        height: 2.2,
        open: true,
      });
}

// ---------- Baltistan
/** Skardu's long low market: a flat roof on square pillars, shop after shop. */
function lowArcade(site) {
  const { kit, base, width, R } = site;
  const wall = pick(R, ['p#b8a888', 'p#c9bda3', 's#8f846f', 'p#a59a84']);
  const depth = 8;
  const back = at(base, 0, 0, -1.9);
  kit.box(width, 2.6, depth + 1.9, FOOTING, base, 0, -1.2, -(depth + 1.9) / 2);
  kit.box(width, 3.6, depth, wall, back, 0, 1.8, -depth / 2);
  const count = Math.round(width / 3.5);
  for (const x of spread(count, width))
    shop(kit, back, x, width / count, R, { height: 2.4, board: undefined });
  for (let i = 0; i <= count; i++) {
    const x = (i / count - 0.5) * (width - 0.45);
    kit.box(0.42, 2.9, 0.42, wall, base, x, 1.45, -0.2);
    kit.box(0.8, 0.22, 0.5, 'w#7a5638', base, x, 2.95, -0.2);
  }
  kit.box(width + 0.3, 0.75, 0.24, wall, base, 0, 3.4, -0.1);
  kit.box(width + 0.7, 0.2, depth + 2.8, '#9a8d73', base, 0, 3.85, -depth / 2 - 0.8);
  for (const x of spread(count, width)) if (R() < 0.75) board(site, width / count - 0.5, 0.62, x, 3.4, 0.06);
  if (R() < 0.4) {
    const wide = width * 0.5;
    const up = at(base, (R() - 0.5) * width * 0.4, 3.9, -3);
    kit.box(wide, 2.7, 5, 'p#cfc5ae', up, 0, 1.35, -2.5);
    for (const x of spread(3, wide)) window3d(kit, up, x, 1.5, 0.02, 1, 1.1, R, { frame: 'w#6b4a2e' });
    kit.box(wide + 0.7, 0.18, 5.8, '#8d8068', up, 0, 2.8, -2.4);
  } else if (R() < 0.6) solar(kit, base, 0, 3.95, -4, 4);
  for (let i = 0; i < 5; i++)
    kit.cyl(0.16, 1.1, 'w#7a5a3a', at(base, -width * 0.3 + i * 0.3, 4.1, -6), 0, 0, 0, 0.16, 6);
}

/** White motel by the stream at Astak: two eight-sided pavilions with grey hats and a porch between them. */
function motel(site) {
  const { kit, base, width, R } = site;
  const set = at(base, 0, 0, -8.5);
  kit.box(width, 2.4, 14, '#55703f', base, 0, -1.15, -7);
  const hat = (radius, height, x, y, z) => kit.cyl(radius, height, 't#8d9499', set, x, y, z, 0.25, 8);
  for (const x of [-width * 0.32, width * 0.32]) {
    kit.cyl(4, 1.2, 's#7f7868', set, x, 0, 0, 4, 8);
    kit.cyl(3.7, 3.2, 'p#e4e2da', set, x, 2.1, 0, 3.7, 8);
    for (let i = 0; i < 8; i++) {
      const wall = at(set, x, 0, 0, (i * PI) / 4 + PI / 8);
      kit.box(2, 1.5, 0.12, '#3d4d55', wall, 0, 2.3, 3.42);
      kit.box(0.09, 1.5, 0.16, '#efeee8', wall, 0, 2.3, 3.44);
      kit.box(2.6, 0.12, 0.2, '#efeee8', wall, 0, 1.45, 3.44);
    }
    hat(5, 1.9, x, 4.6, 0);
    hat(1.5, 0.9, x, 5.7, 0);
  }
  kit.box(width * 0.4, 3.4, 5, 'p#e4e2da', set, 0, 1.7, -1.4);
  kit.box(1.5, 2.4, 0.12, 'w#5e4029', set, 0, 1.4, 1.15);
  gableRoof(
    kit,
    at(set, 0, 0, -1).multiply(new THREE.Matrix4().makeRotationY(PI / 2)),
    7,
    5,
    3.4,
    0,
    1.7,
    't#8d9499',
    'p#e4e2da',
  );
  for (const x of [-1.6, 1.6]) kit.cyl(0.16, 3, '#efeee8', set, x, 1.7, 2.3, 0.16, 10);
  kit.box(1.8, 0.1, 7, 's#8b8474', base, 0, 0.06, -3.2);
  if (R() < 0.7) board(site, 3.4, 0.9, -width * 0.36, 1.7, -0.5);
}

/** A row of holiday huts in round stones, orange roof edges and white doors. */
function hutRow(site) {
  const { kit, base, width, R } = site;
  const edge = pick(R, ['#b8622a', '#a8402c', '#3f7a52']);
  const count = Math.round(width / 5.4);
  for (const x of spread(count, width)) {
    const hut = at(base, x, 0, -4.5);
    kit.box(4.8, 4.2, 5, 's#94886f', hut, 0, 0.9, -2.5);
    kit.box(4.4, 1.1, 0.12, 'p#e2ddd0', hut, 0, 2.3, 0.02);
    kit.box(1, 2.1, 0.12, '#efece2', hut, 0, 1.25, 0.06);
    for (const side of [-1.5, 1.5]) window3d(kit, hut, side, 1.8, 0.04, 0.95, 1, R, { frame: '#efece2' });
    const roof = at(hut, 0, 0, -2.2).multiply(new THREE.Matrix4().makeRotationY(PI / 2));
    gableRoof(kit, roof, 6.6, 4.8, 3, 0, 1.2, 't#8b8f90', 'p#e2ddd0');
    for (const way of [-1, 1])
      kit.box(3.2, 0.3, 0.14, edge, hut, way * 1.45, 3.68, 1.65, 0, 0, 0, -way * 0.46);
    for (const side of [-2.1, 2.1]) kit.box(0.16, 2.8, 0.16, '#efece2', hut, side, 1.6, 1.4);
    kit.box(4.8, 0.2, 1.9, 's#8b8474', hut, 0, 0.1, 0.9);
  }
}

/** Lodge like those around the Kachura lakes: low, whitewashed, under a very red roof. */
function redLodge(site) {
  const { kit, base, width, R } = site;
  const set = at(base, 0, 0, -5);
  const roof = pick(R, ['t#a3231f', 't#a3231f', 't#7f2a24']);
  kit.box(width, 2.4, 13, '#58743f', base, 0, -1.15, -6.5);
  kit.box(width - 1, 3.6, 8, 'p#e0dccf', set, 0, 1.6, -4);
  kit.box(width - 0.9, 0.9, 8.1, 's#857b6b', set, 0, 0.3, -4);
  for (const x of spread(3, width - 2)) window3d(kit, set, x, 2, 0.04, 1.3, 1.2, R, { frame: 'w#7a4a26' });
  hipRoof(kit, set, width - 0.6, 9, 3.4, -3.8, 2.8, roof);
  const porch = at(set, 0, 0, 1).multiply(new THREE.Matrix4().makeRotationY(PI / 2));
  gableRoof(kit, porch, 3, 3.4, 3, 0, 1.3, roof, 'w#8a5f38');
  for (const x of [-1.5, 1.5]) kit.box(0.18, 3, 0.18, 'w#7a4a26', set, x, 1.5, 2.2);
  for (let i = 0; i < 8; i++)
    kit.sph(
      0.34,
      pick(R, ['#8f3f52', '#c98f3a', '#b9b0a0', '#4a6a3a']),
      base,
      (R() - 0.5) * width * 0.9,
      0.25,
      -1.5 - R() * 2,
      0.8,
    );
  if (R() < 0.5) parkedBike(kit, at(base, width * 0.3, 0, 0.8, R() * 3), R);
}

export const AREA_BUILDERS = {
  bandPlaza,
  finPlaza,
  colonialBlock,
  arcade,
  chipShop,
  jharokaHouse,
  serai,
  signTower,
  gableFront,
  brickTinShop,
  ornateBlock,
  pillarHotel,
  aframes,
  pagodaHotel,
  chaletHotel,
  signShops,
  timberLodge,
  rawFrame,
  slabStalls,
  lowArcade,
  motel,
  hutRow,
  redLodge,
};

// ---------- one-off places, set out by landmarks.js
/** Hasan Abdal: white gate to the Gurdwara lane, with carved screens and small domes. */
export function panjaGate({ kit, base }) {
  const white = 'p#e6e2d8';
  for (const side of [-1, 1]) {
    kit.box(1.9, 6.4, 1.9, white, base, side * 4.3, 3.1, -1);
    kit.box(2.3, 0.4, 2.3, '#d6d1c4', base, side * 4.3, 0.2, -1);
    kit.box(1.2, 1.5, 0.1, '#8d8878', base, side * 4.3, 5, 0);
    for (let bar = -0.45; bar <= 0.46; bar += 0.18) {
      kit.box(0.05, 1.5, 0.08, white, base, side * 4.3 + bar, 5, 0.06);
      kit.box(1.2, 0.05, 0.08, white, base, side * 4.3, 5 + bar * 1.5, 0.07);
    }
  }
  const span = new THREE.Shape();
  span.moveTo(-3.4, 0);
  for (let i = 0; i <= 28; i++) {
    const turn = PI - (i / 28) * PI;
    const ripple = 3.4 - Math.abs(Math.sin(turn * 4.5)) * 0.35; // scalloped edge
    span.lineTo(Math.cos(turn) * ripple, Math.sin(turn) * ripple * 0.72);
  }
  span.lineTo(3.4, 0);
  span.lineTo(3.4, 4);
  span.lineTo(-3.4, 4);
  kit.add(
    new THREE.ExtrudeGeometry(span, { depth: 1.3, bevelEnabled: false }),
    white,
    at(base, 0, 4.2, -1.65),
  );
  kit.box(11.2, 0.45, 2.4, white, base, 0, 8.4, -1);
  for (const [x, size] of [
    [-4.3, 0.75],
    [0, 1.15],
    [4.3, 0.75],
  ]) {
    kit.cyl(size, size * 1.1, white, base, x, 8.6 + size * 0.55, -1, size, 12);
    kit.sph(size * 1.12, white, base, x, 8.6 + size * 1.5, -1);
    kit.cyl(0.05, size, '#c9a040', base, x, 8.6 + size * 3, -1, 0.02, 5);
  }
}

/** Skardu: the white memorial column of Yadgar Chowk. */
export function yadgar({ kit, base }) {
  const white = 'p#e3e0d6';
  const middle = at(base, 0, 0, -5);
  kit.cyl(4.6, 1.2, '#3f6f56', middle, 0, 0.4, 0, 4.6, 8);
  kit.cyl(3.9, 0.5, white, middle, 0, 1.1, 0, 3.9, 8);
  for (let i = 0; i < 16; i++) {
    const turn = (i * PI) / 8;
    kit.box(0.08, 0.9, 0.08, white, middle, Math.sin(turn) * 4.3, 1.4, Math.cos(turn) * 4.3);
  }
  kit.box(2.7, 2, 2.7, white, middle, 0, 2.2, 0);
  for (const turn of [0, PI / 2]) kit.box(1.5, 1.1, 2.76, '#3c4440', middle, 0, 2.3, 0, turn);
  kit.cyl(1.35, 9, white, middle, 0, 7.6, 0, 0.72, 8);
  for (const y of [4.4, 6.6, 8.8])
    kit.cyl(1.32 - (y - 4) * 0.07, 0.16, '#b7ad92', middle, 0, y, 0, 1.3 - (y - 4) * 0.07, 8);
  kit.cyl(1.15, 0.4, white, middle, 0, 12.2, 0, 1.15, 8);
  kit.cyl(0.55, 1.3, white, middle, 0, 13, 0, 0.1, 8);
}

/** Raikot Bridge: the post of plank signs where jeeps leave for the meadows, and a tin-roofed hotel. */
export function jeepStand({ kit, base, R }) {
  const post = at(base, -5, 0, -1.4);
  for (let i = 0; i < 9; i++)
    kit.add(
      new THREE.DodecahedronGeometry(0.4 + R() * 0.35, 0),
      's#8b8272',
      at(post, Math.cos(i) * 0.9, 0.2, Math.sin(i) * 0.7, i),
    );
  kit.cyl(0.13, 5, 'w#5f452e', post, 0, 2.5, 0, 0.1, 7);
  for (let i = 0; i < 6; i++)
    kit.box(
      2.5 - (i % 3) * 0.3,
      0.42,
      0.07,
      'w#7d5a3a',
      post,
      (i % 2 ? 1 : -1) * 0.35,
      4.7 - i * 0.55,
      0.14,
      0,
      0,
      0,
      (R() - 0.5) * 0.2,
    );
  const hotel = at(base, 5, 0, -4);
  kit.box(12, 3.6, 6, 's#8f846f', hotel, 0, 1.5, -3);
  kit.box(12.8, 0.12, 8.6, 't#8a5a44', hotel, 0, 3.5, -1.9, 0, 0, 0.09);
  for (const x of [-5.8, -2, 2, 5.8]) kit.cyl(0.1, 3, 'w#6b4e35', hotel, x, 1.4, 2, 0.09, 6);
  for (const x of [-3.6, 0, 3.6]) {
    kit.box(1, 2.1, 0.1, 'w#3d6a78', hotel, x, 1.2, 0.04);
    window3d(kit, hotel, x + 1.4, 1.7, 0.04, 0.8, 0.8, R);
    kit.box(1.9, 0.4, 0.95, 'w#7a5b3c', hotel, x, 0.5, 2.8); // charpai
  }
  kit.painted(hotel, 46, 4, 1, 0, 3.3, 2.5);
}

/** Besham: white arcade with a green name board. */
export function silkPlaza({ kit, base, R }) {
  const wall = 'p#dcdcd4';
  kit.box(24, 3, 13, FOOTING, base, 0, -1.4, -6.5);
  kit.box(24, 4.6, 9, wall, base, 0, 2.3, -8);
  for (let i = 0; i <= 8; i++)
    for (const lean of [-0.3, 0.3])
      kit.cyl(0.12, 3.5, '#e8e8e2', base, (i - 4) * 2.9 + lean, 1.9, -0.6, 0.12, 8);
  kit.box(24.8, 1, 4.4, wall, base, 0, 4.1, -2);
  kit.box(9, 1.5, 0.2, '#1f6a48', base, 0, 5.4, -0.2);
  kit.painted(base, 43, 5.4, 1.3, 0, 5.4, -0.08);
  for (const x of [-9, -5.4, 5.4, 9]) shop(kit, at(base, 0, 0, -3.5), x, 3.4, R, { height: 2.6 });
}
