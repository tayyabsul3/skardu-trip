// Everything built beside the road is solid. The kit writes down the footprint of each part it makes,
// and the bike is tested against the ones around it
import * as THREE from 'three';

const CELL = 4;
const REACH = 64; // further from the road nobody can ride
const NUMBERS = 9; // x, z, across.x, across.z, half width, half depth, bottom, top, kind
export const KINDS = ['wall', 'person', 'animal'];
const key = (i, j) => i * 100003 + j;
const m = new THREE.Vector3();

/** Footprint of one part: a rectangle on the ground, turned like the part itself. */
export function footprint(list, geometry, matrix, kind = 0) {
  if (!geometry.boundingBox) geometry.computeBoundingBox();
  const { min, max } = geometry.boundingBox;
  const e = matrix.elements;
  const size = [max.x - min.x, max.y - min.y, max.z - min.z];
  // the axis that lies flattest gives the direction
  const flat = Math.hypot(e[0], e[2]) * size[0] >= Math.hypot(e[8], e[10]) * size[2] ? 0 : 8;
  const length = Math.hypot(e[flat], e[flat + 2]) || 1;
  const [ax, az] = [e[flat] / length, e[flat + 2] / length];
  let [halfWidth, halfDepth, halfHeight] = [0, 0, 0];
  for (let axis = 0; axis < 3; axis++) {
    const [x, y, z] = [e[axis * 4], e[axis * 4 + 1], e[axis * 4 + 2]];
    halfWidth += (Math.abs(x * ax + z * az) * size[axis]) / 2;
    halfDepth += (Math.abs(x * -az + z * ax) * size[axis]) / 2;
    halfHeight += (Math.abs(y) * size[axis]) / 2;
  }
  m.set((min.x + max.x) / 2, (min.y + max.y) / 2, (min.z + max.z) / 2).applyMatrix4(matrix);
  list.push(m.x, m.z, ax, az, halfWidth, halfDepth, m.y - halfHeight, m.y + halfHeight, kind);
}

/** The footprints of one stretch of road, sorted into squares. Positions become world positions. */
export class Solids {
  constructor(list, road, start, end) {
    const near = new Set();
    const spot = {};
    for (let s = start - 40; s <= end + 40; s += CELL)
      for (let d = -REACH; d <= REACH; d += CELL) {
        road.w.at(s, d, spot);
        const [i, j] = [Math.floor(spot.x / CELL), Math.floor(spot.z / CELL)];
        for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) near.add(key(i + a, j + b));
      }
    this.data = [];
    this.cells = new Map();
    for (let at = 0; at < list.length; at += NUMBERS) {
      const x = list[at] + road.ox;
      const z = list[at + 1] + road.oz;
      const [ax, az, width, depth] = list.slice(at + 2, at + 6);
      const reachX = Math.abs(ax) * width + Math.abs(az) * depth + 0.5;
      const reachZ = Math.abs(az) * width + Math.abs(ax) * depth + 0.5;
      const number = this.data.length;
      let used = false;
      for (let i = Math.floor((x - reachX) / CELL); i <= Math.floor((x + reachX) / CELL); i++)
        for (let j = Math.floor((z - reachZ) / CELL); j <= Math.floor((z + reachZ) / CELL); j++) {
          const k = key(i, j);
          if (!near.has(k)) continue;
          if (!this.cells.has(k)) this.cells.set(k, []);
          this.cells.get(k).push(number);
          used = true;
        }
      if (used) this.data.push(x, z, ...list.slice(at + 2, at + NUMBERS));
    }
  }

  /** Underside of the lowest roof over this spot that is higher than y. Wires and beams do not count. */
  roof(x, z, y) {
    const { data } = this;
    let lowest = Infinity;
    for (const at of this.cells.get(key(Math.floor(x / CELL), Math.floor(z / CELL))) || []) {
      const [ax, az, width, depth, bottom] = data.slice(at + 2, at + 7);
      if (bottom < y || bottom > lowest || Math.min(width, depth) < 1) continue;
      const [dx, dz] = [x - data[at], z - data[at + 1]];
      if (Math.abs(dx * ax + dz * az) < width + 0.6 && Math.abs(dz * ax - dx * az) < depth + 0.6)
        lowest = bottom;
    }
    return lowest;
  }

  /** How far a disc must move to be free: { x, z, kind, small }, or null when it touches nothing. */
  push(x, z, y, radius) {
    const { data } = this;
    let deepest = null;
    for (const at of this.cells.get(key(Math.floor(x / CELL), Math.floor(z / CELL))) || []) {
      const [bottom, top] = [data[at + 6], data[at + 7]];
      if (bottom > y + 1.6 || top < y + 0.4) continue; // rides under it, or over it
      const [ax, az, width, depth] = [data[at + 2], data[at + 3], data[at + 4], data[at + 5]];
      const [dx, dz] = [x - data[at], z - data[at + 1]];
      const u = dx * ax + dz * az;
      const v = dz * ax - dx * az;
      const overU = width + radius - Math.abs(u);
      const overV = depth + radius - Math.abs(v);
      if (overU <= 0 || overV <= 0) continue;
      const by = Math.min(overU, overV);
      if (deepest && by <= deepest.by) continue;
      const [pu, pv] = overU < overV ? [overU * (u < 0 ? -1 : 1), 0] : [0, overV * (v < 0 ? -1 : 1)];
      deepest = {
        by,
        x: pu * ax - pv * az,
        z: pu * az + pv * ax,
        kind: !data[at + 8] && Math.max(width, depth) < 0.4 ? 'pole' : KINDS[data[at + 8]],
        small: Math.max(width, depth) < 0.12 && top < y + 1.2,
      };
    }
    return deepest;
  }
}
