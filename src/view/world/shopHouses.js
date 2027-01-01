// The shops you can use. Each has its own front, so you know from the saddle what it sells
import * as THREE from 'three';
import { WIDE } from '../../model/world.js';
import { SHOP_KINDS } from '../../model/shops.js';
import { person } from './people.js';
import { URDU_FONT } from './signs.js';
import { at, awning, pick, plot, shop as shopFront, window3d } from './townParts.js';

const FRONT = 9.4;
const WIDTH = 6.2;
const DEPTH = 5;
const TYRE = new THREE.TorusGeometry(0.3, 0.095, 7, 16);

const paintSign =
  ({ color, name, urdu }) =>
  (ctx, width, height) => {
    ctx.fillStyle = color;
    ctx.fillRect(0, 0, width, height);
    ctx.strokeStyle = '#f6d98a';
    ctx.lineWidth = 7;
    ctx.strokeRect(8, 8, width - 16, height - 16);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#fff8e6';
    ctx.font = `bold ${height * 0.36}px ${URDU_FONT}`;
    ctx.fillText(urdu, width / 2, height * 0.38, width * 0.86);
    ctx.font = `bold ${height * 0.2}px "Avenir Next Condensed", "Arial Narrow", Arial`;
    ctx.fillText(name.toUpperCase(), width / 2, height * 0.76, width * 0.8);
  };

/** Things that stand in front of the shop. Local axes: +x along the street, +z towards the road. */
const WARES = {
  workshop(kit, base, R) {
    for (let i = 0; i < 4; i++)
      kit.add(TYRE.clone().rotateX(Math.PI / 2), '#1a1a1a', at(base, -2.5, 0.1 + i * 0.18, 1.2));
    for (let i = 0; i < 3; i++) kit.add(TYRE, '#1d1d1d', at(base, -2.2 + i * 0.28, 1.95, 0.24));
    kit.cyl(
      0.24,
      0.95,
      '#b8321f',
      at(base, 2.4, 0.62, 1.1).multiply(new THREE.Matrix4().makeRotationZ(Math.PI / 2)),
      0,
      0,
      0,
      0.24,
      12,
    );
    kit.box(0.4, 0.34, 0.34, '#3b3f42', base, 2.4, 1, 1.1);
    for (const x of [2.1, 2.7]) kit.box(0.06, 0.4, 0.3, '#2a2a2a', base, x, 0.2, 1.1);
    kit.box(1.1, 0.7, 0.5, '#4f6f8c', base, 0.4, 0.35, 0.8);
    kit.box(1, 0.04, 0.42, '#2b2b2b', base, 0.4, 0.72, 0.8);
    for (let i = 0; i < 5; i++)
      kit.box(0.05, 0.05, 0.3, pick(R, ['#c9ccd0', '#a33']), base, i * 0.2, 0.77, 0.8);
  },
  store(kit, base, R) {
    const colors = ['#d8352b', '#2f7fd0', '#f2b21c', '#2f9a56', '#e86aa0', '#f4f0e2'];
    for (let x = -2.6; x < 2.7; x += 0.26)
      for (let row = 0; row < 3; row++)
        kit.box(0.2, 0.26, 0.05, pick(R, colors), base, x, 2.3 - row * 0.3, 0.34, 0, 0, 0.1); // strings of crisps
    kit.box(0.75, 1.75, 0.7, '#c4151c', base, 2.4, 0.95, 0.75);
    kit.box(0.6, 1.3, 0.02, '#dff1f5', base, 2.4, 1.05, 1.11, 0, 1);
    for (const x of [-2.3, -1.5])
      kit.box(0.6, 0.4, 0.5, pick(R, ['#c33', '#36c', '#2a8']), base, x, 0.25, 0.9);
  },
  fruit(kit, base, R) {
    const heaps = [
      ['#e8891c', 0.085],
      ['#c62f2b', 0.08],
      ['#e7c33a', 0.09],
      ['#7aa63a', 0.085],
      ['#6b2d55', 0.07],
    ];
    heaps.forEach(([color, size], i) => {
      const x = -2.2 + i * 1.1;
      kit.box(1, 0.1, 1.1, '#8a5f38', base, x, 0.75, 1.05, 0, 0, 0.35);
      kit.box(1, 0.6, 0.8, '#6e4a2b', base, x, 0.35, 0.95);
      for (let row = 0; row < 4; row++)
        for (let k = 0; k < 5; k++)
          kit.sph(
            size,
            color,
            base,
            x - 0.38 + k * 0.19 + (R() - 0.5) * 0.04,
            1.03 - row * 0.085,
            0.68 + row * 0.25,
            1,
          );
    });
    for (let i = 0; i < 6; i++) kit.sph(0.1, '#f0cf3f', base, -2 + i * 0.8, 2.1 - R() * 0.25, 0.9, 1.9, 0.7); // hanging bananas
  },
  tandoor(kit, base, R) {
    kit.cyl(0.62, 0.95, '#a5673c', base, -1.9, 0.5, 1.1, 0.5, 14);
    kit.cyl(0.36, 0.05, '#ff7a2a', base, -1.9, 0.98, 1.1, 0.36, 12, 1);
    kit.box(2, 0.75, 0.7, '#9c9a93', base, 1, 0.4, 1.05);
    kit.box(1.8, 0.04, 0.5, '#2b1a12', base, 1, 0.8, 1.05);
    kit.box(1.7, 0.02, 0.36, '#ff5a1c', base, 1, 0.83, 1.05, 0, 1);
    for (let i = 0; i < 8; i++)
      kit.cyl(
        0.035,
        0.5,
        '#6e3420',
        at(base, 0.3 + i * 0.2, 0.9, 1.05).multiply(new THREE.Matrix4().makeRotationX(Math.PI / 2)),
        0,
        0,
        0,
        0.035,
        6,
      );
    for (let i = 0; i < 6; i++)
      kit.cyl(0.19, 0.03, '#d9a861', base, 2.5, 0.85 + i * 0.03, 0.5 + R() * 0.05, 0.19, 10);
  },
  barber(kit, base) {
    for (const x of [-1.5, 0.9]) {
      kit.box(1.2, 1, 0.04, '#cfe3ea', base, x, 1.75, 0.2, 0, 1);
      kit.box(1.3, 1.1, 0.05, '#7c2b2b', base, x, 1.75, 0.16);
      kit.cyl(0.06, 0.5, '#888', base, x, 0.25, 1, 0.06, 8);
      kit.box(0.55, 0.12, 0.55, '#8c1f22', base, x, 0.55, 1);
      kit.box(0.55, 0.75, 0.12, '#8c1f22', base, x, 0.95, 1.28);
    }
    for (let i = 0; i < 9; i++)
      kit.cyl(0.1, 0.13, ['#d22', '#f4f4f4', '#2450a8'][i % 3], base, 2.85, 1.2 + i * 0.13, 0.5, 0.1, 10);
  },
  wool(kit, base, R) {
    const shawls = ['#7c2434', '#c9a45c', '#2f4a63', '#e6dcc4', '#5a3a68', '#3f6048'];
    for (let i = 0; i < 8; i++)
      kit.box(
        0.52,
        1.35,
        0.05,
        pick(R, shawls),
        base,
        -2.45 + i * 0.6,
        1.5,
        0.75 + (i % 2) * 0.1,
        0,
        0,
        0.05,
      );
    kit.cyl(
      0.02,
      5.2,
      '#777',
      at(base, -0.3, 2.2, 0.8).multiply(new THREE.Matrix4().makeRotationZ(Math.PI / 2)),
      0,
      0,
      0,
      0.02,
      6,
    );
    for (let i = 0; i < 6; i++) {
      kit.cyl(
        0.13,
        0.05,
        pick(R, ['#8a7a62', '#d9cdb4', '#5c5146']),
        base,
        -2.2 + i * 0.5,
        0.86,
        1.2,
        0.13,
        10,
      );
      kit.cyl(0.11, 0.06, '#9b8a70', base, -2.2 + i * 0.5, 0.91, 1.2, 0.1, 10);
    }
    kit.box(3.3, 0.8, 0.5, '#7b5535', base, -0.9, 0.42, 1.2);
  },
};

export function shopHouse(road, kit, group, shop, R) {
  const kind = SHOP_KINDS[shop.kind];
  const base = plot(road, shop.s, -1, FRONT);
  shop.park = { s: shop.s, d: -5.7 - WIDE };
  const wall = pick(R, ['p#c9b48f', 'p#b9c2b4', 'p#d2c3a8', 'p#a9b7bf']);
  kit.box(WIDTH + 1, 0.9, DEPTH + 3.4, '#8f897d', base, 0, -0.38, -1);
  kit.box(WIDTH, 3.9, DEPTH, wall, base, 0, 1.95, -DEPTH / 2 - 0.05);
  kit.box(WIDTH + 0.5, 0.2, DEPTH + 0.5, '#8a8478', base, 0, 3.95, -DEPTH / 2);
  for (const x of [-WIDTH / 2, WIDTH / 2]) kit.box(0.3, 3.9, 0.35, kind.color, base, x, 1.95, 0);
  shopFront(kit, base, 0, WIDTH - 0.5, R, { open: true });
  for (const x of [-1.6, 1.6]) window3d(kit, at(base, 0, 0, -DEPTH - 0.05, Math.PI), x, 2.4, 0, 0.9, 0.9, R);
  awning(kit, base, 0, WIDTH, 2.75, 0.05, R, { depth: 1.5, striped: true });
  WARES[shop.kind](kit, base, R);
  road.board(group, base, 'shop-' + shop.kind, WIDTH - 0.3, 1.15, 3.5, 0.2, 1024, 190, paintSign(kind));
  // a second board across the pavement, readable while you ride towards it
  const pole = at(base, WIDTH / 2 + 0.1, 0, 1.5);
  kit.cyl(0.05, 4.3, '#4b4b48', pole, 0, 2.15, 0, 0.05, 7);
  kit.box(0.1, 1.15, 1.7, '#2a2a28', pole, 0, 3.9, 0.9);
  for (const side of [-1, 1])
    road.board(
      group,
      at(pole, side * 0.06, 0, 0.9, (side * Math.PI) / 2),
      'blade-' + shop.kind,
      1.6,
      1.05,
      3.9,
      0,
      384,
      252,
      paintSign(kind),
    );
  kit.pool(base, 0, 0.14, 2.4, 9, 8, '#ffcf8a', 1);
  person(kit, at(base, 0.9, 0.1, 1.9, 0), R); // the shopkeeper, looking out for customers
}
