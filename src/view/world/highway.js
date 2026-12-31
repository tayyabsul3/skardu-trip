// What makes an open highway look like one: overhead signs, a toll plaza, steel rails and striped barriers
// on the bends, reflectors on the centre line and speed signs
import * as THREE from 'three';
import { WIDE } from '../../model/world.js';
import { medianAt, roadDamage } from '../../model/regions.js';
import { URDU, URDU_FONT } from './signs.js';
import { person } from './people.js';

const STEEL = '#8d9396';
const GREEN = '#0b5a34';
const SIGN_BEFORE = 620; // the overhead sign stands this far before a town
const TOLL = { town: 'Tarnol', offset: 2740 }; // Sangjani, on the way to Taxila
const PIECE = 4;
const GENTLE = 1 / 230; // rails stand on the outside of bends sharper than this
const SHARP = 1 / 62; // and striped concrete on these
const REFLECTOR_GAP = 9;
const SPEED_SIGN_GAP = 1500;

/** Town name in both languages with its distance, white on green. */
function drawDirections(rows) {
  return (ctx, width, height) => {
    ctx.fillStyle = GREEN;
    ctx.fillRect(0, 0, width, height);
    ctx.strokeStyle = '#f1f1ea';
    ctx.lineWidth = 7;
    ctx.strokeRect(12, 12, width - 24, height - 24);
    ctx.fillStyle = '#f4f4ee';
    rows.forEach(([name, km], i) => {
      const y = (height / rows.length) * (i + 0.5);
      ctx.textAlign = 'left';
      ctx.font = 'bold 54px Arial';
      ctx.fillText(name, 44, y + 22);
      ctx.textAlign = 'right';
      ctx.font = 'bold 58px Arial';
      ctx.fillText(km, width - 44, y + 22);
      ctx.font = `bold 50px ${URDU_FONT}`;
      ctx.fillText(URDU[name] || '', width - 160, y + 20);
    });
  };
}

function gantry(road, kit, group, s, town) {
  const base = road.frame(s);
  const half = 5.2 + WIDE;
  for (const x of [-half, half]) {
    kit.cyl(0.2, 7.4, STEEL, base, x, 3.4, 0, 0.16, 10);
    kit.box(0.8, 0.3, 0.8, '#a19c90', base, x, 0.1, 0);
  }
  for (const y of [5.9, 6.9]) kit.box(half * 2, 0.12, 0.12, STEEL, base, 0, y, 0);
  for (let x = -half; x < half - 0.5; x += 1.3)
    kit.box(
      0.07,
      1.5,
      0.07,
      STEEL,
      base,
      x + 0.65,
      6.4,
      0,
      0,
      0,
      0,
      (Math.round(x / 1.3) % 2 ? 1 : -1) * 0.85,
    );
  const { towns } = road.w.r;
  const at = towns.indexOf(town);
  const here = road.w.at(s).km;
  const rows = [town, towns[at + 1], towns.at(-1)]
    .filter((entry, i, all) => entry && all.indexOf(entry) === i)
    .map((entry) => [entry.n, String(Math.max(1, Math.round(entry.km - here)))]);
  const sign = new THREE.Matrix4().makeTranslation(-half * 0.45, 0, 0);
  kit.box(6.5, 2.9, 0.08, '#6d7275', base, -half * 0.45, 6.4, 0.08);
  road.board(
    group,
    base.clone().multiply(sign),
    'way' + town.n,
    6.4,
    2.8,
    6.4,
    0.14,
    768,
    336,
    drawDirections(rows),
  );
}

function tollPlaza(road, kit, group, s, R) {
  const base = road.frame(s);
  const half = 5.6 + WIDE;
  kit.box(half * 2 + 3, 0.7, 9, '#d9d4c6', base, 0, 6.2, 0);
  kit.box(half * 2 + 3.1, 0.22, 9.1, '#1c6b45', base, 0, 5.95, 0);
  for (const x of [-half, half])
    for (const z of [-3.4, 3.4]) {
      kit.cyl(0.24, 6, '#cfcabc', base, x, 3, z, 0.24, 12);
      kit.box(0.7, 0.8, 0.7, '#d6a51e', base, x, 0.4, z);
    }
  for (const side of [-1, 1]) {
    // the booth, with a clerk behind the window
    const x = side * half;
    kit.box(1.3, 1.1, 2.6, '#e6e1d3', base, x, 0.65, 0);
    kit.box(1.3, 0.16, 2.6, '#1c6b45', base, x, 2.75, 0);
    for (const z of [-1.2, 1.2])
      for (const edge of [-0.58, 0.58]) kit.box(0.09, 1.5, 0.09, '#e6e1d3', base, x + edge, 1.95, z);
    person(kit, road.frame(s, side * (half - WIDE + 0.1), false, side > 0 ? 1.57 : -1.57), R);
    for (let z = 3; z < 15; z += 1.5)
      for (const way of [-1, 1]) {
        kit.cyl(0.11, 0.9, '#d6a51e', base, side * (half - 0.7), 0.42, z * way, 0.09, 8);
        kit.cyl(0.115, 0.2, '#1b1b1b', base, side * (half - 0.7), 0.55, z * way, 0.105, 8);
      }
    for (const lane of [1.7, 5.1]) {
      kit.box(1, 0.6, 0.16, '#16181a', base, side * lane, 5.5, 4.55);
      kit.box(0.55, 0.12, 0.05, '#37ff7a', base, side * lane, 5.5, 4.66, 0, 'n');
      kit.pool(base, side * lane, 0.12, 0, 8, 12, '#fff1cf', 0.8);
    }
  }
  road.board(group, base, 'toll', 13, 1.5, 7.3, 4.4, 1024, 118, (ctx, width, height) => {
    ctx.fillStyle = GREEN;
    ctx.fillRect(0, 0, width, height);
    ctx.fillStyle = '#f7f3e4';
    ctx.textAlign = 'center';
    ctx.font = 'bold 50px Arial';
    ctx.fillText('SANGJANI TOLL PLAZA', width * 0.32, height * 0.66);
    ctx.font = `bold 54px ${URDU_FONT}`;
    ctx.fillText('سنگجانی ٹول پلازہ', width * 0.78, height * 0.64);
  });
}

/** One length of W-beam rail on its posts. */
function railPiece(kit, base, side) {
  kit.box(0.13, 0.85, 0.13, '#7b8184', base, 0, 0.36, 0);
  for (const y of [0.52, 0.72]) kit.box(0.09, 0.13, PIECE + 0.1, '#a9afb1', base, -side * 0.09, y, 0);
  kit.box(0.04, 0.09, PIECE + 0.1, '#878d90', base, -side * 0.08, 0.62, 0);
}

/** Concrete barrier painted yellow with black slashes. */
function stripedPiece(kit, base, side) {
  kit.box(0.6, 0.3, PIECE - 0.1, '#b98f1c', base, 0, 0.13, 0);
  kit.box(0.3, 0.6, PIECE - 0.1, '#d9a71d', base, 0, 0.56, 0);
  for (let z = -1.5; z < 1.9; z += 1)
    kit.box(0.02, 0.68, 0.34, '#17181a', base, -side * 0.155, 0.56, z, 0, 0, 0.6);
}

function bendRails(road, kit, start, end, inBridge) {
  for (let s = start + PIECE / 2; s < end; s += PIECE) {
    const { curv, town } = road.w.at(s);
    if (Math.abs(curv) < GENTLE || town > 0.05 || medianAt(road.w, s) || inBridge(s)) continue;
    const side = curv > 0 ? -1 : 1; // the outside
    if (road.hasParapet(s, side)) continue;
    if (road.stops.some((stop) => Math.abs(stop.s - s) < 60)) continue;
    if (road.sideStreets.some((street) => Math.abs(street.s - s) < 30)) continue;
    const base = road.frame(s, side * 4.95);
    // where the ground climbs away the hill itself is the barrier
    const spot = road.w.at(s, side * 14);
    if (road.w.height(spot.x, spot.z) > spot.y + 2.5) continue;
    if (Math.abs(curv) > SHARP) stripedPiece(kit, base, side);
    else railPiece(kit, base, side);
  }
}

function reflectors(road, kit, start, end) {
  for (let s = Math.ceil(start / REFLECTOR_GAP) * REFLECTOR_GAP; s < end; s += REFLECTOR_GAP) {
    if (medianAt(road.w, s) || roadDamage(road.w, s) > 0.25) continue;
    const base = road.frame(s);
    kit.box(0.09, 0.03, 0.12, '#ffcf4a', base, 0, 0.085, 0, 0, 'n');
  }
}

function speedSign(road, kit, group, s, limit, obstacle) {
  const base = road.frame(s, -5.7);
  obstacle(s, -5.7, 0.15, 'pole');
  kit.cyl(0.05, 2.5, STEEL, base, 0, 1.05, 0);
  road.board(group, base, 'limit' + limit, 0.95, 0.95, 2.4, 0.07, 128, 128, (ctx, width) => {
    ctx.fillStyle = '#e9e7de';
    ctx.fillRect(0, 0, width, width);
    ctx.strokeStyle = '#b3261e';
    ctx.lineWidth = 15;
    ctx.beginPath();
    ctx.arc(width / 2, width / 2, 49, 0, 7);
    ctx.stroke();
    ctx.fillStyle = '#17181a';
    ctx.textAlign = 'center';
    ctx.font = 'bold 56px Arial';
    ctx.fillText(limit, width / 2, width / 2 + 20);
  });
}

export function buildHighway(road, kit, group, start, end, R, inBridge, obstacle) {
  const { world, bevel } = { world: road.w, bevel: kit.bev };
  kit.bev = 0;
  bendRails(road, kit, start, end, inBridge);
  reflectors(road, kit, start, end);
  const inside = (s) => s >= start && s < end && !inBridge(s);
  for (const town of world.r.towns.slice(1)) {
    const s = town.i * world.step - SIGN_BEFORE;
    if (town.sz >= 0.5 && s > 200 && inside(s) && Math.abs(world.at(s).curv) < 1 / 90)
      gantry(road, kit, group, s, town);
  }
  const tollTown = world.r.towns.find((town) => town.n === TOLL.town);
  const toll = tollTown && tollTown.i * world.step + TOLL.offset;
  if (toll && inside(toll)) tollPlaza(road, kit, group, toll, R);
  const sign = Math.ceil(start / SPEED_SIGN_GAP) * SPEED_SIGN_GAP;
  const { town, curv, el } = world.at(sign);
  if (inside(sign) && town < 0.05 && Math.abs(curv) < 1 / 150)
    speedSign(road, kit, group, sign, el > 1400 ? '50' : '80', obstacle);
  kit.bev = bevel;
}
