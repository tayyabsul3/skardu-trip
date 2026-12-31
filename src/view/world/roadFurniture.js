// Things that belong to the road itself: potholes, the concrete median of GT Road, kerbs, big lamps,
// painted tree trunks, H-poles with transformers, drains, rubble and banners
import * as THREE from 'three';
import { rng } from '../../model/world.js';
import { avenueTree, medianAt, regionAt } from '../../model/regions.js';
import { potholesBetween } from '../../model/potholes.js';
import { bareTree, heap, litter } from './grittyBuildings.js';
import { at, cable, pick, plot } from './townParts.js';

const MEDIAN_PIECE = 4;
const LAMP_GAP = 36;
const POLE_GAP = 48;
const ROUGH = ['society', 'mohalla'];

/** A ragged patch lying on the tarmac: a pale broken rim around a dark hole. */
function pothole(road, kit, { s, d, radius }, R) {
  const base = road.frame(s);
  const crown = 0.07 - (Math.abs(d) / 7.6) * 0.07;
  const SIDES = 11;
  const edge = Array.from({ length: SIDES }, () => 0.75 + R() * 0.45);
  for (const [size, lift, color] of [
    [1.35, 0.012, '#6f685b'],
    [1, 0.02, '#37332d'],
    [0.6, 0.026, '#24211d'],
  ]) {
    const points = [0, 0, 0];
    for (let i = 0; i < SIDES; i++) {
      const angle = (i / SIDES) * Math.PI * 2;
      points.push(
        Math.cos(angle) * radius * size * edge[i],
        0,
        Math.sin(angle) * radius * size * edge[i] * 1.25,
      );
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
    geometry.setIndex(edge.flatMap((_, i) => [0, ((i + 1) % SIDES) + 1, i + 1]));
    geometry.computeVertexNormals();
    kit.add(geometry, color, at(base, d, crown + lift, 0), 'h');
  }
  for (let i = 0; i < 4; i++) {
    const angle = R() * 6.28;
    kit.box(
      0.07,
      0.05,
      0.08,
      '#7a7366',
      base,
      d + Math.cos(angle) * radius * 1.4,
      crown + 0.03,
      Math.sin(angle) * radius * 1.6,
      R() * 3,
    );
  }
}

/** Concrete barrier with a railing along the middle of GT Road, and the kerb painted yellow and black. */
function median(road, kit, start, end) {
  for (let s = start; s < end; s += MEDIAN_PIECE) {
    if (!medianAt(road.w, s + MEDIAN_PIECE / 2)) continue;
    const base = road.frame(s + MEDIAN_PIECE / 2);
    kit.box(0.5, 0.34, MEDIAN_PIECE + 0.06, '#918c80', base, 0, 0.2, 0);
    kit.box(0.24, 0.55, MEDIAN_PIECE + 0.06, '#a19c90', base, 0, 0.6, 0);
    kit.box(0.05, 0.4, 0.05, '#5c6265', base, 0, 1.05, 0);
    kit.box(0.05, 0.05, MEDIAN_PIECE + 0.06, '#5c6265', base, 0, 1.22, 0);
  }
  if (regionAt(road.w, start).style !== 'gtroad') return;
  for (let s = start; s < end; s += 2)
    for (const side of [-1, 1])
      kit.box(
        0.24,
        0.24,
        1.98,
        Math.round(s / 2) % 2 ? '#b8903a' : '#2b2a28',
        road.frame(s + 1, side * 4),
        0,
        -0.02,
        0,
      );
}

function bigLamps(road, kit, start, end) {
  for (let s = Math.ceil(start / LAMP_GAP) * LAMP_GAP; s < end; s += LAMP_GAP) {
    if (!medianAt(road.w, s)) continue;
    const base = road.frame(s);
    kit.cyl(0.13, 10, '#7d8286', base, 0, 5, 0, 0.07, 8);
    for (const side of [-1, 1]) {
      kit.box(2.3, 0.09, 0.09, '#7d8286', base, side * 1.1, 10, 0, 0, 0, 0, side * 0.12);
      kit.box(0.75, 0.1, 0.26, '#ffd79a', base, side * 2.3, 10.1, 0, 0, 'n');
      kit.pool(base, side * 3, 0.12, 0, 15, 17, '#ffb35c', 1);
    }
  }
}

/** Roadside trees on GT Road have white trunks with a dark red ring. */
function paintedTrunks(road, kit, start, end) {
  const { w: world } = road;
  for (let i = Math.ceil(start / world.step); i * world.step < end; i++)
    for (const side of [-1, 1]) {
      const tree = avenueTree(world, i, side);
      if (!tree || tree.style !== 'gtroad') continue;
      const y = world.height(tree.x, tree.z, 3);
      if (Math.abs(y - world.at(i * world.step).y) > 2.5) continue;
      const base = new THREE.Matrix4().setPosition(tree.x - road.ox, y - 0.15, tree.z - road.oz);
      kit.cyl(0.36 * tree.size, 1.5, '#d5d0c3', base, 0, 0.75, 0, 0.31 * tree.size, 9);
      kit.cyl(0.33 * tree.size, 0.2, '#6d2c24', base, 0, 1.55, 0, 0.31 * tree.size, 9);
    }
}

/** Two poles, crossbars, a transformer, and far too many wires to the next one. */
function hPoles(road, kit, start, end, inBridge) {
  const R = rng(Math.round(start) + 5);
  const ready = (s) =>
    road.w.at(s).town > 0.4 &&
    ['society', 'mohalla', 'city'].includes(regionAt(road.w, s).style) &&
    !inBridge(s);
  for (let s = Math.ceil(start / POLE_GAP) * POLE_GAP; s < end; s += POLE_GAP) {
    if (!ready(s)) continue;
    for (const side of [-1, 1]) {
      const base = road.frame(s + side * 9, side * 8.5, true);
      const next = ready(s + POLE_GAP) && road.frame(s + POLE_GAP + side * 9, side * 8.5, true);
      const twin = (s / POLE_GAP + (side > 0 ? 1 : 0)) % 3 === 0;
      for (const z of twin ? [-0.9, 0.9] : [0]) kit.cyl(0.13, 8.4, '#8c877b', base, 0, 4, z, 0.1, 7);
      for (const y of [7.9, 7.1]) kit.box(1.7, 0.1, 0.12, '#55524b', base, 0, y, 0);
      if (twin) {
        kit.box(0.7, 0.12, 2.2, '#55524b', base, 0, 4.7, 0);
        kit.box(0.85, 1.15, 1.1, '#6f7a78', base, 0, 5.4, 0);
        for (const z of [-0.35, 0, 0.35]) kit.cyl(0.05, 0.4, '#6b3a2a', base, 0, 6.15, z, 0.04, 6);
      }
      if (!next) continue;
      const line = (x, y, sag, thick) =>
        cable(
          kit,
          new THREE.Vector3(x, y, 0).applyMatrix4(base),
          new THREE.Vector3(x, y, 0).applyMatrix4(next),
          sag,
          thick,
          '#1b1a18',
          6,
        );
      for (const x of [-0.75, 0, 0.75]) line(x, 8, 0.7 + R() * 0.4, 0.03);
      for (let i = 0; i < 4; i++)
        line((R() - 0.5) * 0.6, 6.1 + R() * 0.7, 0.7 + R() * 1.1, 0.03 + R() * 0.03);
      // house connections run across the street
      if (side < 0)
        for (let i = 0; i < 2; i++) {
          const far = road.frame(s + 9 + (R() - 0.5) * 22, 8.5, true);
          cable(
            kit,
            new THREE.Vector3(0, 7, 0).applyMatrix4(base),
            new THREE.Vector3(0, 7, 0).applyMatrix4(far),
            0.4 + R() * 0.6,
            0.03,
            '#1b1a18',
            7,
          );
        }
    }
  }
}

/** Faded cloth banner tied across the street. */
function banner(road, kit, s, R) {
  const color = pick(R, ['#7d2f28', '#8a8371', '#39543f']);
  const ends = [-1, 1].map((side) =>
    new THREE.Vector3(0, 6.3, 0).applyMatrix4(road.frame(s, side * 9, true)),
  );
  cable(kit, ends[0], ends[1], 0.25, 0.02, '#2a2826', 5);
  const base = road.frame(s);
  for (let i = 0; i < 8; i++)
    kit.box(
      1.06,
      0.95,
      0.03,
      color,
      base,
      (i - 3.5) * 1.05,
      5.5 - Math.abs(Math.sin(i * 1.3)) * 0.07,
      0,
      (i % 2 ? 1 : -1) * 0.07,
    );
  for (let i = 0; i < 6; i++) kit.box(0.7, 0.3, 0.05, '#c9c2ae', base, (i - 2.5) * 1.15, 5.52, 0);
}

/** Dirt, drains, rubble and dead trees between the tarmac and the houses. */
function verge(road, kit, start, end, inBridge, blocked, obstacle, R) {
  for (let s = start + 3; s < end - 3; s += 8) {
    const { town, curv } = road.w.at(s);
    const { style } = regionAt(road.w, s);
    if (town < 0.12 || inBridge(s) || Math.abs(curv) > 0.02) continue;
    const rough = ROUGH.includes(style);
    if (!rough && !['city', 'bazaar', 'gtroad'].includes(style)) continue;
    for (const side of [-1, 1]) {
      if (blocked(s, 5, side)) continue;
      const base = plot(road, s, side, 8.2); // +z towards the road
      litter(kit, base, 8, 4, rough ? 7 : 3, R);
      if (!rough) continue;
      kit.box(8.1, 0.1, 0.9, '#7a756a', base, 0, 0.02, -0.55);
      kit.box(8.1, 0.12, 0.5, '#1f211c', base, 0, 0.03, -0.55); // open drain
      if (R() < 0.35) kit.box(1.7, 0.14, 1.1, '#8b867a', base, (R() - 0.5) * 5, 0.1, -0.55); // slab across it
      const chance = R();
      if (chance < 0.1) {
        heap(kit, base, 0, 1.6, R, 0.9 + R() * 0.4);
        obstacle(s, side * 6.6, 1.1, 'rubble');
      } else if (chance < 0.15) {
        bareTree(kit, at(base, 0, 0, 0.3), R);
        obstacle(s, side * 7.9, 0.2, 'tree');
      }
    }
    if (rough && R() < 0.035) banner(road, kit, s, R);
  }
}

export function* buildRoadFurniture(road, kit, start, end, inBridge, blocked, obstacle) {
  const R = rng(Math.round(start) * 3 + 71);
  const bevel = kit.bev;
  kit.bev = 0;
  for (const hole of potholesBetween(road.w, start, end)) pothole(road, kit, hole, R);
  yield;
  median(road, kit, start, end);
  bigLamps(road, kit, start, end);
  paintedTrunks(road, kit, start, end);
  yield;
  hPoles(road, kit, start, end, inBridge);
  yield;
  verge(road, kit, start, end, inBridge, blocked, obstacle, R);
  kit.bev = bevel;
}
