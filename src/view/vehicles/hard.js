// Hard-surface helpers: chamfered solids with face-weighted normals, auto-smoothed extrusions, static merging
import * as THREE from 'three';
import { shading } from '../engine/gfx.js';
import { mergeGeometries, toCreasedNormals } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

const cache = new Map();
export function chamfer(width, height, depth, cut = 0.03) {
  cut = Math.min(cut, Math.min(width, height, depth) * 0.3);
  const key = [width, height, depth, cut].map((value) => value.toFixed(3)).join();
  if (cache.has(key)) return cache.get(key);
  const halfX = width / 2;
  const halfY = height / 2;
  const halfZ = depth / 2;
  const points = [];
  const normals = [];
  const ids = {};
  let count = 0;
  for (const x of [-1, 1])
    for (const y of [-1, 1])
      for (const z of [-1, 1]) {
        points.push(
          [x * halfX, y * (halfY - cut), z * (halfZ - cut)],
          [x * (halfX - cut), y * halfY, z * (halfZ - cut)],
          [x * (halfX - cut), y * (halfY - cut), z * halfZ],
        );
        normals.push([x, 0, 0], [0, y, 0], [0, 0, z]);
        ids[[x, y, z]] = count;
        count += 3;
      }
  const positions = [];
  const normalList = [];
  const triangle = (ia, ib, ic) => {
    const a = points[ia];
    const b = points[ib];
    const c = points[ic];
    const edgeA = b.map((value, i) => value - a[i]);
    const edgeB = c.map((value, i) => value - a[i]);
    const normal = [
      edgeA[1] * edgeB[2] - edgeA[2] * edgeB[1],
      edgeA[2] * edgeB[0] - edgeA[0] * edgeB[2],
      edgeA[0] * edgeB[1] - edgeA[1] * edgeB[0],
    ];
    const outward =
      normal[0] * (a[0] + b[0] + c[0]) + normal[1] * (a[1] + b[1] + c[1]) + normal[2] * (a[2] + b[2] + c[2]);
    for (const i of outward > 0 ? [ia, ib, ic] : [ia, ic, ib]) {
      positions.push(...points[i]);
      normalList.push(...normals[i]);
    }
  };
  const quad = (a, b, c, d) => {
    triangle(a, b, c);
    triangle(a, c, d);
  };
  const CORNERS = [
    [-1, -1],
    [1, -1],
    [1, 1],
    [-1, 1],
  ];
  const insertAxis = (axis, value, rest) => {
    const result = [...rest];
    result.splice(axis, 0, value);
    return ids[result];
  };
  for (let axis = 0; axis < 3; axis++) {
    for (const corner of [-1, 1]) quad(...CORNERS.map((point) => insertAxis(axis, corner, point) + axis));
    const others = [0, 1, 2].filter((other) => other !== axis);
    for (const corner of CORNERS) {
      const low = insertAxis(axis, -1, corner);
      const high = insertAxis(axis, 1, corner);
      quad(low + others[0], high + others[0], high + others[1], low + others[1]);
    }
  }
  for (const pointKey in ids) triangle(ids[pointKey], ids[pointKey] + 1, ids[pointKey] + 2);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normalList, 3));
  if (cache.size > 3000) cache.clear();
  cache.set(key, geometry);
  return geometry;
}
// side profile (x = rearward, y = up) extruded across the width, bevelled and auto-smoothed
export function extrude(shape, width, bevel = 0.04, segments = 3, crease = 0.6) {
  const geometry = new THREE.ExtrudeGeometry(shape, {
    depth: Math.max(0.001, width - bevel * 2),
    bevelEnabled: bevel > 0,
    bevelThickness: bevel,
    bevelSize: bevel * 0.8,
    bevelOffset: -bevel * 0.8,
    bevelSegments: segments,
    curveSegments: 14,
  });
  geometry.translate(0, 0, -(width - bevel * 2) / 2);
  geometry.rotateY(-Math.PI / 2);
  return toCreasedNormals(geometry, crease);
}
export const poly = (points) => {
  const shape = new THREE.Shape();
  points.forEach((point, i) => (i ? shape.lineTo(...point) : shape.moveTo(...point)));
  shape.closePath();
  return shape;
};
/**
 * The same shape with fewer triangles: corners closer together than `cell` metres become one, and triangles that have
 * no surface left are dropped. Takes and returns a geometry without an index.
 */
export function thin(geometry, cell) {
  const { array } = geometry.attributes.position;
  const count = array.length / 3;
  const places = new Map();
  const ids = new Uint32Array(count);
  const sums = [];
  for (let i = 0; i < count; i++) {
    const [x, y, z] = [array[i * 3], array[i * 3 + 1], array[i * 3 + 2]];
    const key = (Math.round(x / cell) * 8192 + Math.round(y / cell)) * 8192 + Math.round(z / cell);
    let id = places.get(key);
    if (id === undefined) places.set(key, (id = sums.push([0, 0, 0, 0]) - 1));
    const sum = sums[id];
    sum[0] += x;
    sum[1] += y;
    sum[2] += z;
    sum[3]++;
    ids[i] = id;
  }
  const kept = [];
  for (let i = 0; i < count; i += 3)
    if (ids[i] !== ids[i + 1] && ids[i + 1] !== ids[i + 2] && ids[i] !== ids[i + 2])
      kept.push(i, i + 1, i + 2);
  const result = new THREE.BufferGeometry();
  for (const [name, { array: from, itemSize, normalized }] of Object.entries(geometry.attributes)) {
    const to = new from.constructor(kept.length * itemSize);
    kept.forEach((vertex, i) => {
      for (let k = 0; k < itemSize; k++)
        to[i * itemSize + k] =
          name === 'position' ? sums[ids[vertex]][k] / sums[ids[vertex]][3] : from[vertex * itemSize + k];
    });
    result.setAttribute(name, new THREE.BufferAttribute(to, itemSize, normalized));
  }
  return result;
}

// collapse everything static under root into one mesh per material
export function mergeStatic(root, keep = [], cell = shading.lite ? 0.014 : 0.005) {
  root.updateMatrixWorld(true);
  const toLocal = root.matrixWorld.clone().invert();
  const byMaterial = new Map();
  const dead = [];
  const walk = (object) => {
    if (keep.includes(object)) return;
    if (object.isMesh && object !== root) {
      const geometry = object.geometry.index ? object.geometry.toNonIndexed() : object.geometry.clone();
      for (const attribute of Object.keys(geometry.attributes))
        if (!(
          attribute === 'position' ||
          attribute === 'normal' ||
          (attribute === 'uv' && object.material.map) ||
          (attribute === 'color' && object.material.vertexColors)
        ))
          geometry.deleteAttribute(attribute);
      geometry.applyMatrix4(toLocal.clone().multiply(object.matrixWorld));
      if (!byMaterial.has(object.material)) byMaterial.set(object.material, []);
      byMaterial.get(object.material).push(geometry);
      dead.push(object);
    }
    for (const child of [...object.children]) walk(child);
  };
  walk(root);
  dead.forEach((object) => object.removeFromParent());
  for (const [material, parts] of byMaterial) {
    const merged = new THREE.Mesh(thin(mergeGeometries(parts), cell), material);
    merged.castShadow = merged.receiveShadow = true;
    root.add(merged);
  }
}
