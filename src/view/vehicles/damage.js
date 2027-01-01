// Dents. The metal round the point of a hit is pushed in and scuffed, until the vehicle is used again
import * as THREE from 'three';
import { clamp } from '../../model/world.js';

const FINE = 0.09; // metres: metal near a hit is cut into pieces this small, so it can crumple
const MOST = 6; // dents on one vehicle
const LOWEST = 0.25; // parts lower than this are light on the road, not metal

const crumple = (x, y, z) =>
  Math.sin(x * 21 + y * 13) * Math.sin(y * 19 - z * 17) * Math.sin(z * 23 + x * 11);

/** All numbers of one corner together, so that a cut can simply take the average. */
function corners(geometry) {
  const names = Object.keys(geometry.attributes);
  const sizes = names.map((name) => geometry.attributes[name].itemSize);
  const read = (i) =>
    names.flatMap((name, k) => [
      ...geometry.attributes[name].array.subarray(i * sizes[k], (i + 1) * sizes[k]),
    ]);
  return { names, sizes, read };
}

function dentGeometry(source, hit, inward, depth) {
  const geometry = source.index ? source.toNonIndexed() : source;
  const { names, sizes, read } = corners(geometry);
  const at = (name) => sizes.slice(0, names.indexOf(name)).reduce((sum, size) => sum + size, 0);
  const [P, N, C] = [at('position'), at('normal'), names.includes('color') ? at('color') : -1];
  const reach = 0.5 + depth;
  const points = geometry.attributes.position.array;
  const isNear = (from, to, room) => {
    for (let k = 0; k < 3; k++)
      if (Math.min(...from[k]) > hit[to[k]] + room || Math.max(...from[k]) < hit[to[k]] - room) return false;
    return true;
  };
  const axes = ['x', 'y', 'z'];
  const kept = [];
  const work = [];
  for (let i = 0; i < points.length / 3; i += 3) {
    const o = i * 3;
    const box = [0, 1, 2].map((k) => [points[o + k], points[o + 3 + k], points[o + 6 + k]]);
    if (isNear(box, axes, reach)) work.push([read(i), read(i + 1), read(i + 2)]);
    else kept.push(i);
  }
  if (!work.length) return null;

  const distance = (a, b) => Math.hypot(a[P] - b[P], a[P + 1] - b[P + 1], a[P + 2] - b[P + 2]);
  // decided by the edge alone, so that two neighbours always cut their shared edge in the same place
  const mustCut = (a, b) => {
    const length = distance(a, b);
    const middle = axes.map((axis, k) => (a[P + k] + b[P + k]) / 2 - hit[axis]);
    return length > FINE && Math.hypot(...middle) < reach + length / 2 ? length : 0;
  };
  const done = [];
  while (work.length) {
    const [a, b, c] = work.pop();
    const [ab, bc, ca] = [mustCut(a, b), mustCut(b, c), mustCut(c, a)];
    const longest = Math.max(ab, bc, ca);
    const halfway = (p, q) => p.map((value, i) => (value + q[i]) / 2);
    if (!longest) done.push([a, b, c]);
    else if (longest === ab) work.push([a, halfway(a, b), c], [halfway(a, b), b, c]);
    else if (longest === bc) work.push([a, b, halfway(b, c)], [a, halfway(b, c), c]);
    else work.push([a, b, halfway(c, a)], [halfway(c, a), b, c]);
  }

  let touched = false;
  const push = (corner) => {
    const [x, y, z] = [corner[P], corner[P + 1], corner[P + 2]];
    const away = Math.hypot(x - hit.x, y - hit.y, z - hit.z);
    const share = clamp(1 - away / reach);
    const force = share * share * (3 - 2 * share);
    if (force < 0.01) return [corner, 0];
    touched = true;
    const fold = crumple(x, y, z);
    const way = depth * force * (1 + fold * 0.5);
    const moved = corner.slice();
    moved[P] = x + inward.x * way + fold * force * 0.035;
    moved[P + 1] = y + inward.y * way - fold * force * 0.045;
    moved[P + 2] = z + inward.z * way + fold * force * 0.035;
    if (C >= 0) for (let k = 0; k < 3; k++) moved[C + k] *= 1 - force * (fold > 0.05 ? 0.6 : 0.2);
    return [moved, force];
  };
  const fresh = done.map((triangle) => triangle.map(push));
  // bent sheet metal: soft folds, so corners that meet share most of their direction
  const shared = new Map();
  const spotOf = (corner) => [P, P + 1, P + 2].map((k) => Math.round(corner[k] * 500)).join();
  const flats = fresh.map((triangle) => {
    const [a, b, c] = triangle.map(([corner]) => corner);
    const [ux, uy, uz] = [b[P] - a[P], b[P + 1] - a[P + 1], b[P + 2] - a[P + 2]];
    const [vx, vy, vz] = [c[P] - a[P], c[P + 1] - a[P + 1], c[P + 2] - a[P + 2]];
    const flat = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx];
    for (const corner of [a, b, c]) {
      const spot = spotOf(corner);
      const sum = shared.get(spot) || [0, 0, 0];
      shared.set(
        spot,
        sum.map((value, k) => value + flat[k]),
      );
    }
    return flat;
  });
  const unit = (v) => {
    const size = Math.hypot(...v) || 1;
    return v.map((value) => value / size);
  };
  fresh.forEach((triangle, i) => {
    const flat = unit(flats[i]);
    for (const [corner, force] of triangle) {
      if (!force) continue;
      const soft = unit(shared.get(spotOf(corner)));
      const bent = clamp(force * 5);
      const mixed = unit(
        [0, 1, 2].map((k) => corner[N + k] * (1 - bent) + (soft[k] * 0.85 + flat[k] * 0.15) * bent),
      );
      for (let k = 0; k < 3; k++) corner[N + k] = mixed[k];
    }
  });
  if (!touched) return null;

  const result = new THREE.BufferGeometry();
  const total = (kept.length + fresh.length) * 3;
  let offset = 0;
  names.forEach((name, n) => {
    const size = sizes[n];
    const from = geometry.attributes[name].array;
    const array = new Float32Array(total * size);
    kept.forEach((i, k) => array.set(from.subarray(i * size, (i + 3) * size), k * 3 * size));
    let next = kept.length * 3 * size;
    for (const triangle of fresh)
      for (const [corner] of triangle) for (let k = 0; k < size; k++) array[next++] = corner[offset + k];
    result.setAttribute(name, new THREE.BufferAttribute(array, size));
    offset += size;
  });
  return result;
}

/** from: where the other bike is, in the world. strength: 0 to 1. */
export function dent(vehicle, from, strength) {
  vehicle.dents ||= { whole: new Map(), count: 0 };
  const { whole } = vehicle.dents;
  if (vehicle.dents.count >= MOST) return;
  vehicle.dents.count++;
  const { group, halfWidth, length } = vehicle;
  group.updateMatrixWorld(true);
  const local = group.worldToLocal(new THREE.Vector3().copy(from));
  const [beside, beyond] = [Math.abs(local.x) - halfWidth, Math.abs(local.z) - length / 2];
  const inward = new THREE.Vector3();
  if (beside > beyond) inward.x = -Math.sign(local.x) || 1;
  else inward.z = -Math.sign(local.z) || 1;
  const hit = new THREE.Vector3(
    clamp(local.x, -halfWidth, halfWidth),
    vehicle.big ? 0.95 : 0.68,
    clamp(local.z, -length / 2, length / 2),
  );
  const depth = 0.1 + clamp(strength) * 0.3;
  for (const mesh of group.children) {
    if (!mesh.isMesh) continue;
    mesh.geometry.boundingBox || mesh.geometry.computeBoundingBox();
    if (mesh.geometry.boundingBox.max.y < LOWEST) continue;
    const dented = dentGeometry(mesh.geometry, hit, inward, depth);
    if (!dented) continue;
    if (whole.has(mesh)) mesh.geometry.dispose();
    else whole.set(mesh, mesh.geometry);
    mesh.geometry = dented;
  }
}

/** As good as new. The whole shapes are shared with parked vehicles, so they were never changed. */
export function repair(vehicle) {
  if (!vehicle.dents) return;
  for (const [mesh, geometry] of vehicle.dents.whole) {
    mesh.geometry.dispose();
    mesh.geometry = geometry;
  }
  vehicle.dents = null;
}
