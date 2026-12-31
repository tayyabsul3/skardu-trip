// What you see between the towns: hoardings, brick kilns, hillside hamlets, stone walls and rope bridges
import * as THREE from 'three';
import { WIDE, rng } from '../../model/world.js';
import { person } from './people.js';
import { regionAt } from '../../model/regions.js';
import { URDU_FONT } from './signs.js';
import { BUILDERS, WIDTHS, chimney } from './townBuildings.js';
import { at, cable, pick, plot } from './townParts.js';

const PLAINS = ['society', 'mohalla', 'gtroad', 'cantt', 'city', 'bazaar', 'industrial', 'workshops'];

const HOARDINGS = [
  ['سفر بخیر', 'HAVE A SAFE JOURNEY', '#0b5a34', '#fff4c2'],
  ['ہیلمٹ پہنیں، زندہ رہیں', 'WEAR A HELMET', '#174a86', '#ffffff'],
  ['درخت لگائیں', 'PLANT A TREE', '#3f7a2c', '#fdf6d8'],
  ['رفتار کم، زندگی زیادہ', 'SPEED KILLS', '#a3261b', '#ffffff'],
];

function hoarding(road, kit, group, distance, side, R) {
  const base = road.frame(distance, side * 13, true, side * -0.35);
  const [urdu, english, background, letters] = pick(R, HOARDINGS);
  for (const x of [-3, 3]) kit.box(0.3, 8, 0.3, '#5c6265', base, x, 3.2, -0.2);
  for (const y of [4.6, 7]) kit.box(8.6, 0.14, 0.14, '#5c6265', base, 0, y, -0.16);
  kit.box(9.2, 4, 0.14, '#3a3d40', base, 0, 6.4, 0);
  road.board(group, base, 'ad' + english, 9, 3.8, 6.4, 0.09, 1024, 432, (ctx, width, height) => {
    const sky = ctx.createLinearGradient(0, 0, 0, height);
    sky.addColorStop(0, background);
    sky.addColorStop(1, '#101a18');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, width, height);
    // mountains along the bottom
    ctx.fillStyle = 'rgba(255,255,255,.14)';
    ctx.beginPath();
    ctx.moveTo(0, height);
    for (let i = 0; i <= 12; i++) ctx.lineTo((i / 12) * width, height - (i % 2 ? 150 : 50) - (i % 3) * 22);
    ctx.lineTo(width, height);
    ctx.fill();
    ctx.fillStyle = letters;
    ctx.textAlign = 'center';
    ctx.font = `bold 112px ${URDU_FONT}`;
    ctx.fillText(urdu, width / 2, 190, width - 80);
    ctx.font = '800 72px "Avenir Next Condensed","Arial Narrow",Arial,sans-serif';
    ctx.fillText(english, width / 2, 340, width - 80);
  });
}

/** Bull's trench kiln: a long low oval, one tall stack and rows of drying bricks. */
function brickKiln(kit, base, R) {
  const brick = '#a5553a';
  kit.box(26, 4, 12, '#8f4a34', base, 0, 0.1, -10);
  for (const x of [-13, 13]) kit.cyl(6, 4, '#8f4a34', base, x, 0.1, -10, 5.6, 18);
  kit.box(24, 0.3, 8, '#b39a78', base, 0, 2.2, -10);
  chimney(kit, base, 0, -10, 27, 1.7, true);
  for (let row = 0; row < 4; row++)
    for (let i = 0; i < 7; i++) {
      const height = 0.7 + R() * 0.7;
      kit.box(
        2.6,
        height,
        0.55,
        row < 2 ? '#b8a585' : brick,
        base,
        (i - 3) * 3.4,
        height / 2,
        -0.6 + row * 1.15,
      );
    }
  for (let i = 0; i < 3; i++) person(kit, at(base, (R() - 0.5) * 16, 0, 3.6 + R(), R() * 6), R);
}

/** A few houses standing on a slope or a green terrace away from the road. */
function hamlet(road, kit, distance, side, kind, R) {
  const { w: world } = road;
  const homes = 3 + Math.floor(R() * 4);
  const start = 30 + R() * 30;
  for (let i = 0; i < homes; i++) {
    const s = distance + (R() - 0.5) * 70;
    const offset = side * (start + i * 9 + R() * 8);
    const p = world.at(s, offset + side * WIDE);
    const nearest = world.road(p.x, p.z);
    const river = world.river(p.x, p.z);
    const lake = world.lake(p.x, p.z);
    if ((nearest && nearest.d < 22) || (river && river.d < river.rw + 12) || (lake && lake.d < 14)) continue;
    const y = world.height(p.x, p.z);
    const steep = Math.max(
      Math.abs(world.height(p.x + 6, p.z) - y),
      Math.abs(world.height(p.x, p.z + 6) - y),
      Math.abs(world.height(p.x - 6, p.z) - y),
      Math.abs(world.height(p.x, p.z - 6) - y),
    );
    if (steep > 3.4) continue;
    const base = plot(road, s, side, Math.abs(offset)).multiply(
      new THREE.Matrix4().makeRotationY((R() - 0.5) * 0.9),
    );
    base.elements[13] += steep * 0.45;
    const [least, most] = WIDTHS[kind];
    kit.box(most + 1, steep * 2 + 2, 11, '#7f7566', base, 0, -steep - 1.02, -4.5); // terrace wall
    BUILDERS[kind]({ kit, base, width: least + R() * (most - least), R, road, boards: [0] });
  }
}

/** Dry stone wall along the verge, as beside the orchards of Baltistan. */
function orchardWall(road, kit, from, to, side, R) {
  for (let distance = from; distance < to; distance += 1.25) {
    const base = road.frame(distance, side * 6.6, true);
    for (const [y, size] of [
      [0.18, 0.5],
      [0.52, 0.42],
      [0.8, 0.32],
    ])
      kit.box(
        size,
        0.36,
        1.2 - R() * 0.15,
        pick(R, ['#9a8f7c', '#857a69', '#aa9f8a', '#776d5f']),
        base,
        (R() - 0.5) * 0.08,
        y,
        0,
        (R() - 0.5) * 0.12,
      );
  }
}

/** Suspension footbridge over the river, with stone towers and a plank deck. */
function ropeBridge(road, kit, distance) {
  const { w: world } = road;
  for (const side of [-1, 1])
    for (let offset = 16; offset < 90; offset += 5) {
      const p = world.at(distance, side * offset);
      const river = world.river(p.x, p.z);
      if (!river || river.d > 3) continue;
      const half = river.rw + 7;
      const across = { x: -river.tz, z: river.tx };
      const ends = [-1, 1].map((way) => {
        const x = p.x + across.x * half * way;
        const z = p.z + across.z * half * way;
        return { x, z, y: world.height(x, z), road: world.road(x, z)?.d ?? 99 };
      });
      const deck = Math.max(river.h + 4.5, ends[0].y + 0.5, ends[1].y + 0.5);
      if (ends.some((end) => end.road < 11 || deck - end.y > 9)) return false;
      const points = ends.map((end) => new THREE.Vector3(end.x - road.ox, deck, end.z - road.oz));
      const run = new THREE.Matrix4().lookAt(points[0], points[1], new THREE.Vector3(0, 1, 0));
      const aside = new THREE.Vector3().setFromMatrixColumn(run, 0);
      points.forEach((point, i) => {
        const tower = run.clone().setPosition(point);
        const outward = i ? -1 : 1; // the pier reaches back onto its own bank
        kit.box(3.4, 9, 3.6, '#8d8474', tower, 0, -4.6, outward * 1.6);
        for (const x of [-1, 1]) kit.box(0.6, 5.2, 0.7, '#9d9482', tower, x * 1.15, 2.4, 0);
        kit.box(3.1, 0.35, 0.5, '#6b4a2d', tower, 0, 4.9, 0);
      });
      const length = points[0].distanceTo(points[1]);
      const planks = Math.floor(length / 0.55);
      for (let i = 0; i <= planks; i++) {
        const t = i / planks;
        const spot = points[0].clone().lerp(points[1], t);
        spot.y -= 4 * t * (1 - t) * 0.9;
        kit.box(1.7, 0.07, 0.42, i % 3 ? '#8a6a48' : '#6f5236', run.clone().setPosition(spot));
      }
      for (const way of [-1, 1]) {
        const lift = (point, y) =>
          point
            .clone()
            .addScaledVector(aside, way * 0.95)
            .add(new THREE.Vector3(0, y, 0));
        cable(kit, lift(points[0], 4.8), lift(points[1], 4.8), 4.4, 0.08, '#3a3634', 12);
        cable(kit, lift(points[0], 1), lift(points[1], 1), 0.9, 0.04, '#3a3634', 8);
        for (let t = 0.06; t < 1; t += 0.06) {
          const drop = 4 * t * (1 - t);
          const top = lift(points[0].clone().lerp(points[1], t), 4.8 - drop * 4.4);
          const foot = lift(points[0].clone().lerp(points[1], t), -drop * 0.9);
          kit.box(
            0.03,
            top.y - foot.y,
            0.03,
            '#4a4542',
            new THREE.Matrix4().setPosition(foot.x, (top.y + foot.y) / 2, foot.z),
          );
        }
      }
      return true;
    }
  return false;
}

export function buildScenery(road, kit, group, start, end, index, inBridge, obstacle) {
  const world = road.w;
  const R = rng(index * 9176 + 3);
  const bevel = kit.bev;
  kit.bev = 0;
  const middle = (start + end) / 2;
  const { style } = regionAt(world, middle);
  const here = world.at(middle);
  const quiet = (distance, room = 60) =>
    world.at(distance).town < 0.05 &&
    !inBridge(distance) &&
    !road.stops.some((stop) => Math.abs(stop.s - distance) < room) &&
    !road.farms.some((farm) => Math.abs(farm.s - distance) < room);
  const spot = () => start + 40 + R() * (end - start - 80);

  if (PLAINS.includes(style)) {
    const ad = spot();
    if (R() < 0.4 && quiet(ad, 40)) hoarding(road, kit, group, ad, R() < 0.6 ? -1 : 1, R);
    const kiln = spot();
    const side = R() < 0.5 ? -1 : 1;
    const ground = world.at(kiln, side * 40);
    const level = Math.abs(world.height(ground.x, ground.z) - world.at(kiln).y) < 3;
    if (R() < 0.3 && quiet(kiln) && level && !(world.river(ground.x, ground.z)?.d < 40))
      brickKiln(kit, plot(road, kiln, side, 30), R);
  }
  const home =
    { hill: 'hillHouse', resort: 'hillHouse', desert: 'stoneHouse', balti: 'baltiHouse' }[style] || 'flats';
  const settled = { hill: 0.85, resort: 0.6, desert: 0.35, balti: 0.6 }[style] || 0.45;
  if (here.el < 3000)
    for (const side of [-1, 1]) {
      const distance = spot();
      if (R() < settled && quiet(distance, 45)) hamlet(road, kit, distance, side, home, R);
    }
  if (style === 'balti')
    for (const side of [-1, 1]) {
      const from = spot();
      const to = Math.min(end, from + 30 + R() * 70);
      let clear = true;
      for (let s = from; s <= to; s += 6) clear &&= quiet(s, 34) && !road.hasParapet(s, side);
      if (!clear || R() > 0.7) continue;
      orchardWall(road, kit, from, to, side, R);
      for (let s = from; s < to; s += 1.2) obstacle(s, side * 6.6, 0.5, 'wall');
    }
  if (['desert', 'balti', 'hill', 'resort'].includes(style) && here.el < 2600 && R() < 0.45)
    for (let i = 0; i < 3; i++) if (ropeBridge(road, kit, spot())) break;
  kit.bev = bevel;
}
