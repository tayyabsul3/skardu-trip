// Country life beside the road: farms, crops, fruit carts and bend markers
import * as THREE from 'three';
import { smooth } from '../../model/world.js';
import { goat, person } from './people.js';

const at = (base, x, y, z) => base.clone().multiply(new THREE.Matrix4().makeTranslation(x, y, z));
const pick = (R, list) => list[Math.floor(R() * list.length)];
const FARM_HALF_WIDTH = 27;

/**
 * Choose level spots for farms before the terrain is built, because the ground is flattened there.
 * Returns [{ s, side }]
 */
export function chooseFarms(world, stops, R) {
  const farms = [];
  const place = {};
  for (let distance = 400; distance < world.len - 300; distance += 350 + R() * 420) {
    const centre = world.at(distance);
    if (centre.town > 0.05 || centre.el > 3000 || Math.abs(centre.curv) > 1 / 160) continue;
    if (stops.some((stop) => Math.abs(stop.s - distance) < 90)) continue;
    const level = [-1, 1].every((side) => {
      world.at(distance, side * 20, place);
      const river = world.river(place.x, place.z);
      return Math.abs(world.natural(place.x, place.z) - centre.y) < 5 && !(river && river.d < river.rw + 26);
    });
    if (!level) continue;
    farms.push({ s: distance, side: R() < 0.5 ? -1 : 1 });
    const middle = Math.floor(distance / world.step);
    for (let i = -7; i <= 7; i++) {
      const j = middle + i;
      if (world.flat[j] === undefined) continue;
      world.flat[j] = Math.max(world.flat[j], FARM_HALF_WIDTH * (1 - smooth(3, 7, Math.abs(i))));
      world.pad[j] = Math.max(world.pad[j], 1); // 1 = farm: level ground, but still grassy
    }
  }
  return farms;
}

const STONE = new THREE.DodecahedronGeometry(0.5);
const STONE_COLORS = ['#9a8f7c', '#857a69', '#aa9f8a', '#776d5f', '#8f8068'];

/** Dry stone wall: rough stones in two uneven rows. */
function stoneWall(kit, base, fromX, fromZ, toX, toZ, R) {
  const length = Math.hypot(toX - fromX, toZ - fromZ);
  for (const [height, spacing] of [
    [0.12, 0.46],
    [0.42, 0.42],
  ])
    for (let along = R() * 0.3; along < length; along += spacing * (0.8 + R() * 0.4)) {
      const share = along / length;
      const matrix = new THREE.Matrix4().compose(
        new THREE.Vector3(
          fromX + (toX - fromX) * share + (R() - 0.5) * 0.1,
          height,
          fromZ + (toZ - fromZ) * share + (R() - 0.5) * 0.1,
        ),
        new THREE.Quaternion().setFromEuler(new THREE.Euler(R() * 6, R() * 6, R() * 6)),
        new THREE.Vector3(0.44 + R() * 0.2, 0.4 + R() * 0.14, 0.46 + R() * 0.2),
      );
      kit.add(STONE, pick(R, STONE_COLORS), base.clone().multiply(matrix));
    }
}

function buffalo(kit, base, R) {
  const hide = pick(R, ['#1f1b19', '#2c2521', '#6a4a35']);
  kit.sph(0.42, hide, base, 0, 1.0, 0, 0.95, 1.9);
  kit.sph(0.36, hide, base, 0, 1.08, -0.55, 0.95, 1.1);
  kit.box(0.24, 0.28, 0.5, hide, base, 0, 1.12, -1.1, 0, 0, 0.5);
  for (const x of [-0.22, 0.22])
    for (const z of [-0.5, 0.55]) kit.cyl(0.07, 0.75, hide, base, x, 0.36, z, 0.09, 8);
  for (const x of [-1, 1]) kit.box(0.3, 0.05, 0.06, '#4a443c', base, x * 0.2, 1.34, -0.92, 0, 0, 0, x * 0.35);
}

function mudHouse(kit, base, R) {
  const wall = pick(R, ['#a98a64', '#b89b78', '#9a8a76', '#c2b096']);
  const stone = '#7d7568';
  const WIDTH = 7 + R() * 3;
  kit.box(WIDTH, 0.9, 5.6, stone, base, 0, 0.1, 0);
  kit.box(WIDTH - 0.15, 2.7, 5.4, wall, base, 0, 1.75, 0);
  // timber beams poke out under a flat mud roof
  kit.box(WIDTH + 0.9, 0.22, 6.5, '#8b7657', base, 0, 3.2, 0.1);
  for (let x = -WIDTH / 2 + 0.3; x < WIDTH / 2; x += 0.75)
    kit.box(0.14, 0.14, 7, '#5a4129', base, x, 3.02, 0.15);
  for (const x of [-WIDTH / 2 + 0.3, 0, WIDTH / 2 - 0.3])
    kit.cyl(0.1, 2.8, '#6a4a2d', base, x, 1.6, 3.15, 0.09, 7);
  kit.box(1.05, 2.05, 0.1, pick(R, ['#2f6b78', '#6e3f22', '#3d6b4a']), base, -WIDTH * 0.18, 1.55, 2.72);
  for (const x of [WIDTH * 0.12, WIDTH * 0.34]) {
    kit.box(1.0, 0.9, 0.08, '#4a3420', base, x, 1.95, 2.7);
    kit.box(0.8, 0.7, 0.1, '#ffbe6b', base, x, 1.95, 2.71, 0, 1);
  }
}

/** A house with a yard, animals and hay on one side, a walled field on the other. */
export function farm(road, kit, { s: distance, side }, R) {
  // local axes here: +x points away from the road
  const yard = road.frame(distance, side * 18, true, side > 0 ? 0 : Math.PI);
  const house = at(yard, 2.5, 0, -3).multiply(new THREE.Matrix4().makeRotationY(-Math.PI / 2));
  mudHouse(kit, house, R);
  stoneWall(kit, yard, -5.4, -10, -5.4, 1.5, R);
  stoneWall(kit, yard, -5.4, 5.5, -5.4, 11, R);
  stoneWall(kit, yard, -5.4, 11, 6, 11, R);
  for (let i = 0; i < 2; i++) {
    const hay = at(yard, 3.6, 0, 5.2 + i * 2.7);
    kit.cyl(1.15, 1.5, '#b8964e', hay, 0, 0.6, 0, 1.0, 12);
    kit.add(new THREE.ConeGeometry(1.15, 1.1, 12), '#a98744', at(hay, 0, 1.85, 0));
  }
  buffalo(kit, at(yard, -1.2, 0, 7.5).multiply(new THREE.Matrix4().makeRotationY(R() * 6)), R);
  for (let i = 0; i < 3; i++)
    goat(kit, at(yard, -3 + R() * 4, 0, 3 + R() * 6).multiply(new THREE.Matrix4().makeRotationY(R() * 6)), R);
  person(kit, at(yard, -2.6, 0, -1).multiply(new THREE.Matrix4().makeRotationY(-1.5)), R);
  field(road, kit, distance, -side, R);
}

const CROPS = {
  wheat: { color: ['#c9a548', '#b8933c', '#d4b45c'], height: 0.75, row: 0.62 },
  maize: { color: ['#4f7a2c', '#5f8a34', '#476f2a'], height: 1.5, row: 0.95 },
  greens: { color: ['#4a8a3a', '#5c9a44', '#3f7a33'], height: 0.35, row: 0.8 },
};
let blades;
/** Four leaning blades, enough to read as a plant at riding speed. */
function plantShape() {
  if (blades) return blades;
  const points = [];
  for (let i = 0; i < 4; i++) {
    const angle = i * 1.57 + 0.4;
    const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
    points.push(-sin * 0.05, 0, cos * 0.05, sin * 0.05, 0, -cos * 0.05, cos * 0.3, 1, sin * 0.3);
    points.push(sin * 0.05, 0, -cos * 0.05, -sin * 0.05, 0, cos * 0.05, cos * 0.3, 1, sin * 0.3);
  }
  blades = new THREE.BufferGeometry();
  blades.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
  const up = new Array(points.length).fill(0).map((_, i) => (i % 3 === 1 ? 1 : 0));
  blades.setAttribute('normal', new THREE.Float32BufferAttribute(up, 3));
  return blades;
}

function field(road, kit, distance, side, R) {
  const crop = CROPS[pick(R, Object.keys(CROPS))];
  const ground = road.frame(distance, side * 18, true, side > 0 ? 0 : Math.PI);
  stoneWall(kit, ground, -5.4, -11, -5.4, 11, R);
  stoneWall(kit, ground, -5.4, -11, 6, -11, R);
  stoneWall(kit, ground, -5.4, 11, 6, 11, R);
  kit.box(11, 0.1, 21, '#5a4630', ground, 0.4, 0.03, 0);
  const { solids } = kit;
  kit.solids = null; // crops give way
  for (let x = -4.6; x < 5.6; x += crop.row)
    for (let z = -10.2; z < 10.3; z += 0.7) {
      const size = crop.height * (0.8 + R() * 0.4);
      const matrix = new THREE.Matrix4().compose(
        new THREE.Vector3(x + (R() - 0.5) * 0.12, 0.05, z + (R() - 0.5) * 0.3),
        new THREE.Quaternion().setFromEuler(new THREE.Euler(0, R() * 6, 0)),
        new THREE.Vector3(1.1, size, 1.1),
      );
      kit.add(plantShape(), pick(R, crop.color), ground.clone().multiply(matrix));
    }
  kit.solids = solids;
}

/** A wooden cart of fruit under a faded umbrella. */
export function fruitStall(road, kit, distance, R, obstacle) {
  const base = road.frame(distance, -5.7, true, 0);
  obstacle(distance, -5.7, 1.1, 'stall');
  kit.box(1.1, 0.1, 2.1, '#7a5232', base, 0, 0.85, 0);
  for (const x of [-0.5, 0.5]) kit.box(0.06, 0.16, 2.1, '#2f7a6a', base, x, 0.95, 0);
  for (const x of [-0.45, 0.45])
    for (const z of [-0.7, 0.7]) {
      kit.cyl(
        0.32,
        0.06,
        '#1c1c1c',
        at(base, x, 0.34, z).multiply(new THREE.Matrix4().makeRotationZ(Math.PI / 2)),
        0,
        0,
        0,
        0.32,
        16,
      );
      kit.box(0.05, 0.5, 0.05, '#5c3f28', base, x, 0.6, z);
    }
  const heaps = [
    pick(R, ['#d9781f', '#e0a030']),
    pick(R, ['#b3262a', '#c4362c']),
    pick(R, ['#7fa83a', '#e2c044']),
  ];
  heaps.forEach((color, item) => {
    for (let i = 0; i < 16; i++) {
      const ring = i < 9 ? 0 : i < 14 ? 1 : 2;
      const angle = i * 2.4;
      const spread = [0.26, 0.15, 0.03][ring];
      kit.sph(
        0.075,
        color,
        base,
        Math.cos(angle) * spread,
        0.97 + ring * 0.1,
        -0.66 + item * 0.66 + Math.sin(angle) * spread,
      );
    }
  });
  kit.cyl(0.025, 2.2, '#8a8a86', base, -0.4, 1.7, 0, 0.025, 6);
  kit.add(
    new THREE.ConeGeometry(1.45, 0.5, 10),
    pick(R, ['#b3412e', '#2f6f8a', '#c9952c']),
    at(base, -0.4, 2.85, 0),
  );
  person(kit, at(base, -1.1, 0, 0.3).multiply(new THREE.Matrix4().makeRotationY(1.4)), R);
}

function drawArrow(ctx, width, height) {
  ctx.fillStyle = '#e7b416';
  ctx.fillRect(0, 0, width, height);
  ctx.fillStyle = '#111';
  ctx.beginPath();
  for (const [x, y] of [
    [0.2, 0.08],
    [0.55, 0.08],
    [0.9, 0.5],
    [0.55, 0.92],
    [0.2, 0.92],
    [0.55, 0.5],
  ])
    ctx.lineTo(x * width, y * height);
  ctx.fill();
}

/** Yellow arrows round the outside of sharp bends. */
export function bendArrows(road, kit, group, start, end, inBridge, obstacle) {
  for (let distance = start; distance < end; distance += 11) {
    const { curv, town } = road.w.at(distance);
    if (Math.abs(curv) < 1 / 62 || town > 0.1 || inBridge(distance)) continue;
    const outside = curv > 0 ? -1 : 1;
    const base = road.frame(distance, outside * 5.35);
    obstacle(distance, outside * 5.35, 0.2, 'pole');
    kit.cyl(0.04, 1.5, '#8c8c88', base, 0, 0.6, 0, 0.04, 6);
    kit.box(0.66, 0.66, 0.03, '#3a3c3e', base, 0, 1.35, 0);
    // the arrow points into the bend; from behind you see bare metal
    const sign = road.board(
      group,
      base,
      'arrow' + outside,
      0.62,
      0.62,
      1.35,
      0.03,
      96,
      96,
      (ctx, width, height) => {
        if (outside > 0) {
          ctx.translate(width, 0);
          ctx.scale(-1, 1);
        }
        drawArrow(ctx, width, height);
      },
    );
    sign.castShadow = false;
  }
}

/** White-topped posts every few metres on open stretches. */
export function markerPosts(road, kit, start, end, inBridge) {
  for (let distance = Math.ceil(start / 24) * 24; distance < end; distance += 24) {
    if (inBridge(distance) || road.w.at(distance).town > 0.1) continue;
    for (const side of [-1, 1]) {
      if (road.hasParapet(distance, side)) continue;
      if (road.stops.some((stop) => Math.abs(stop.s - distance) < 26)) continue;
      const base = road.frame(distance, side * 4.5, true);
      kit.box(0.13, 0.75, 0.13, '#e9e6da', base, 0, 0.34, 0);
      kit.box(0.14, 0.14, 0.14, '#b3261e', base, 0, 0.6, 0);
    }
  }
}
