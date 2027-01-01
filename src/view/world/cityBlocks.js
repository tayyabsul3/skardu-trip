// The rest of each town: rows of plain houses behind the streets you ride through. Packed in the plains,
// scattered under tin roofs in the hills, low and flat in the desert and Baltistan.
// They are never seen up close, so each one is only a few boxes
import * as THREE from 'three';
import { WIDE, rng } from '../../model/world.js';
import { regionAt } from '../../model/regions.js';
import { onSideStreet } from './sideStreets.js';
import { gableRoof, pick } from './townParts.js';

const PLAINS = ['#8d887d', '#97917f', '#a89f8b', 'b#8a5a45', '#9b9a8f', '#7d776b', '#b0a48c'];
const HILL_WALLS = ['p#cfcabd', 'p#b9b09c', 's#8a8272', 'w#7d5f42', 'p#c4c8c0'];
const DRY_WALLS = ['p#a5987f', 's#958a74', 'p#b3a68b', 'p#8f887b'];
const TIN = ['t#8a3f32', 't#7d8589', 't#4b6d5c', 't#7a7570'];
const ROWS = [37, 50, 64, 79, 96]; // distance of each row from the road
const CITY = 0.45; // `town` above this is city
const CLEAR_OF_ROAD = 33; // the houses that face the road stand closer than this

function house(kit, base, width, depth, R) {
  const wall = pick(R, PLAINS);
  const height = 3.1 * (1 + Math.floor(R() * 3.2)) + 0.6;
  kit.box(width, height + 3, depth, wall, base, 0, height / 2 - 1.5, 0);
  kit.box(width + 0.2, 0.7, 0.2, wall, base, 0, height + 0.3, depth / 2);
  for (let y = 1.8; y < height - 0.8; y += 3.1)
    for (const x of [-0.28, 0.24])
      if (R() < 0.8)
        kit.box(
          1.1,
          1.2,
          0.1,
          R() < 0.25 ? '#ffbe6b' : '#2e3032',
          base,
          x * width,
          y,
          depth / 2 + 0.02,
          0,
          1,
        );
  for (const side of [-1, 1])
    for (let y = 1.8; y < height - 0.8; y += 3.1)
      if (R() < 0.6)
        kit.box(0.1, 1.2, 1.1, '#2e3032', base, side * (width / 2 + 0.02), y, (R() - 0.5) * depth * 0.5);
  if (R() < 0.45) kit.box(2.4, 2.2, 2.6, wall, base, width * 0.2, height + 1, -depth * 0.2); // stair head
  if (R() < 0.5)
    kit.cyl(
      0.55,
      1.1,
      pick(R, ['#3a5f86', '#7f8a90', '#2c2f31']),
      base,
      -width * 0.25,
      height + 0.7,
      -1,
      0.55,
      8,
    );
}

/** Village house: one or two floors, under tin in the hills and a flat mud roof further north. */
function cottage(kit, base, width, depth, R, tin) {
  const wall = pick(R, tin ? HILL_WALLS : DRY_WALLS);
  const height = R() < 0.4 ? 5.8 : 3;
  kit.box(width, height + 4, depth, wall, base, 0, height / 2 - 2, 0);
  for (let y = 1.6; y < height; y += 2.8)
    for (const x of [-0.3, 0.05, 0.32])
      if (R() < 0.8) kit.box(0.9, 1.1, 0.1, '#33393b', base, x * width, y, depth / 2 + 0.02);
  if (tin) gableRoof(kit, base, width, depth, height, 0, 1.7, pick(R, TIN), wall);
  else kit.box(width + 0.7, 0.24, depth + 0.7, '#8b7c62', base, 0, height + 0.1, 0);
}

export function* buildCityBlocks(road, kit, start, end) {
  const { w: world } = road;
  if (world.at(start).town < CITY && world.at(end).town < CITY) return;
  const R = rng(Math.round(start) * 7 + 13);
  const { style, name } = regionAt(world, start);
  const tin = ['hill', 'resort'].includes(style);
  const village = tin || ['desert', 'balti'].includes(style);
  const bare = village ? (['Kaghan', 'Balakot', 'Naran'].includes(name) ? 0.72 : 0.42) : 0.13;
  const bevel = kit.bev;
  kit.bev = 0;
  for (const side of [-1, 1])
    for (const row of ROWS) {
      yield;
      for (let s = start + R() * 6; s < end; s += 9.5 + R() * 4) {
        if (R() < bare) continue;
        const spot = world.at(s, side * (row + R() * 3 + WIDE));
        if (spot.town < CITY) continue;
        const nearest = world.road(spot.x, spot.z, 2);
        if (nearest && nearest.d < Math.min(CLEAR_OF_ROAD, row - 3)) continue;
        if (onSideStreet(road.sideStreets, spot.x, spot.z, 11)) continue;
        const river = world.river(spot.x, spot.z);
        if (river && river.d < river.rw + 9) continue;
        const base = new THREE.Matrix4()
          .makeRotationY(Math.atan2(spot.tz * side, -spot.tx * side) + Math.PI / 2 + (R() - 0.5) * 0.12)
          .setPosition(spot.x - road.ox, world.height(spot.x, spot.z, 3), spot.z - road.oz);
        if (village) cottage(kit, base, 7 + R() * 3, 6 + R() * 2, R, tin);
        else house(kit, base, 8 + R() * 2.5, 8 + R() * 3, R);
      }
    }
  kit.bev = bevel;
}
