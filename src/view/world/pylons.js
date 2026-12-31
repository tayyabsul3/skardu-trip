// High-voltage transmission line: lattice towers marching over the hills beside the road
import * as THREE from 'three';
import { HALF, lerp, noise } from '../../model/world.js';
import { cable } from './townParts.js';

const SPAN = 160; // metres of road between towers
const HEIGHT = 25;
const SAG = 0.032; // share of the distance between two towers
const OVER_ROAD = 6;
const OVER_GROUND = 2.5;
const HIGHEST = 3300; // the line stops below the high passes
const STEEL = '#8e979b';
const ARMS = [
  { y: 15.5, reach: 4.6 },
  { y: 18.7, reach: 5.6 },
  { y: 21.9, reach: 4.2 },
];

/** Half-width of the tower at a height. */
const waist = (y) => (y < 14 ? 2.5 - (y / 14) * 1.75 : 0.75 - ((y - 14) / (HEIGHT - 14)) * 0.45);

export class PowerLine {
  constructor(world) {
    this.world = world;
    this.towers = new Map();
  }

  /** Where tower number `index` stands, or null if the ground is no good. */
  tower(index) {
    if (!this.towers.has(index)) this.towers.set(index, this.choose(index));
    return this.towers.get(index);
  }

  choose(index) {
    const { world } = this;
    const s = index * SPAN + 60;
    if (index < 0 || s > world.len - 80) return null;
    const centre = world.at(s);
    if (centre.el > HIGHEST) return null;
    const usual = noise(index / 14, 3.7) > 0 ? 1 : -1; // stays on one side for a few kilometres
    let best = null;
    let bestScore = 34;
    for (const side of [usual, -usual])
      for (const offset of [58, 72, 46]) {
        const p = world.at(s, side * offset);
        const road = world.road(p.x, p.z);
        const river = world.river(p.x, p.z);
        const lake = world.lake(p.x, p.z);
        if (road && road.d < 36) continue;
        if ((river && river.d < river.rw + 6) || (lake && lake.d < 8)) continue;
        const y = world.height(p.x, p.z, 6);
        const slope =
          Math.abs(world.height(p.x + 4, p.z, 6) - y) + Math.abs(world.height(p.x, p.z + 4, 6) - y);
        const score =
          Math.abs(y - centre.y) * 0.45 + slope * 2 + (side === usual ? 0 : 12) + Math.abs(offset - 58) * 0.1;
        if (score < bestScore) {
          bestScore = score;
          best = { x: p.x, y, z: p.z, heading: Math.atan2(-p.tx, -p.tz) };
        }
      }
    return best;
  }

  /** Towers that stand in this stretch, and the wires from each to the next. */
  build(road, kit, start, end) {
    for (let index = Math.ceil((start - 60) / SPAN); index * SPAN + 60 < end; index++) {
      const here = this.tower(index);
      if (!here) continue;
      const base = this.frame(road, here);
      lattice(kit, base);
      const next = this.tower(index + 1);
      if (!next || !this.clears(here, next)) continue;
      const { solids } = kit;
      kit.solids = null; // nobody rides into a wire
      this.string(kit, base, this.frame(road, next), Math.hypot(next.x - here.x, next.z - here.z));
      kit.solids = solids;
    }
  }

  /** Do the lowest wires between two towers hang well above the road and the hills? */
  clears(here, next) {
    const { world } = this;
    const sag = Math.hypot(next.x - here.x, next.z - here.z) * SAG;
    for (let t = 0.04; t < 1; t += 0.04) {
      const x = lerp(here.x, next.x, t);
      const z = lerp(here.z, next.z, t);
      const wire = lerp(here.y, next.y, t) + ARMS[0].y - 2 - sag * 4 * t * (1 - t);
      const road = world.road(x, z);
      if (road && road.d < HALF + 8 && wire < road.h + OVER_ROAD) return false;
      if (wire < world.height(x, z, 6) + OVER_GROUND) return false;
    }
    return true;
  }

  frame(road, { x, y, z, heading }) {
    return new THREE.Matrix4().makeRotationY(heading).setPosition(x - road.ox, y - 0.4, z - road.oz);
  }

  string(kit, from, to, distance) {
    const sag = distance * SAG;
    const tip = (base, x, y) => new THREE.Vector3(x, y, 0).applyMatrix4(base);
    for (const { y, reach } of ARMS)
      for (const side of [-1, 1])
        cable(kit, tip(from, side * reach, y - 1.5), tip(to, side * reach, y - 1.5), sag, 0.07, '#2a2c2e', 9);
    cable(kit, tip(from, 0, HEIGHT), tip(to, 0, HEIGHT), sag * 0.7, 0.045, '#3a3c3e', 8);
  }
}

function strut(kit, base, from, to, thick) {
  const [a, b] = [new THREE.Vector3(...from), new THREE.Vector3(...to)];
  const matrix = new THREE.Matrix4().lookAt(a, b, new THREE.Vector3(0.01, 0, 1));
  matrix.setPosition(a.clone().add(b).multiplyScalar(0.5));
  kit.box(thick, thick, a.distanceTo(b), STEEL, base.clone().multiply(matrix));
}

function lattice(kit, base) {
  const levels = [0, 5, 9.4, 13, 15.5, 18.7, 21.9, HEIGHT];
  const corners = [
    [-1, -1],
    [1, -1],
    [1, 1],
    [-1, 1],
  ];
  for (const [x, z] of corners) kit.box(1, 2.4, 1, '#9b978f', base, x * 2.5, -0.7, z * 2.5);
  for (let i = 0; i < levels.length - 1; i++) {
    const [low, high] = [levels[i], levels[i + 1]];
    const [wide, narrow] = [waist(low), waist(high)];
    corners.forEach(([x, z], corner) => {
      const [nextX, nextZ] = corners[(corner + 1) % 4];
      strut(kit, base, [x * wide, low, z * wide], [x * narrow, high, z * narrow], 0.16);
      strut(kit, base, [x * wide, low, z * wide], [nextX * narrow, high, nextZ * narrow], 0.09);
      strut(kit, base, [nextX * wide, low, nextZ * wide], [x * narrow, high, z * narrow], 0.09);
      strut(kit, base, [x * narrow, high, z * narrow], [nextX * narrow, high, nextZ * narrow], 0.09);
    });
  }
  for (const { y, reach } of ARMS)
    for (const side of [-1, 1]) {
      const body = side * waist(y);
      for (const z of [-0.6, 0.6]) {
        strut(kit, base, [body, y, z], [side * reach, y, 0], 0.1);
        strut(kit, base, [body, y + 1.3, z * 0.8], [side * reach, y, 0], 0.09);
      }
      // a string of glass insulators
      for (let disc = 0; disc < 7; disc++)
        kit.cyl(0.16, 0.08, '#5b7f86', base, side * reach, y - 0.2 - disc * 0.19, 0, 0.16, 7);
    }
  kit.box(0.7, 0.5, 0.04, '#b3261e', base, 0, 3, waist(3) + 0.1); // danger plate
  kit.sph(0.2, '#ff3b2e', base, 0, HEIGHT + 0.2, 0, 1, 1, 'n');
}
