// Streets that leave the main road: straight on where the road turns a corner, and narrow lanes between houses
import * as THREE from 'three';
import { HALF, WIDE, rng } from '../../model/world.js';
import { BOARD_SETS, regionAt } from '../../model/regions.js';
import { BUILDERS, WIDTHS } from './townBuildings.js';
import { cable, pick } from './townParts.js';

const SHARP = 1 / 34; // bends tighter than this are street corners
const LANE_GAP = 170; // units between narrow lanes
const LANED = ['society', 'mohalla', 'city'];
const HOUSES_FROM = 29; // leaves room for the houses that face the main road
const ROOM_FROM_ROAD = 13;

/** A street is { s, x, z, dx, dz, length, half, side }. x, z is where it starts, dx, dz which way it runs. */
/** How far a street can run before it meets the main road again. leaving: the first part, still beside it. */
function clearLength(world, street, leaving) {
  let length = leaving;
  while (length < street.length) {
    const near = world.road(street.x + street.dx * length, street.z + street.dz * length);
    if (near && near.d < ROOM_FROM_ROAD + street.half) break;
    length += 4;
  }
  return length;
}

export function findSideStreets(world) {
  const streets = [];
  const add = (street, leaving) => {
    street.length = clearLength(world, street, leaving);
    if (street.length > leaving) streets.push(street);
  };
  const last = world.r.marks?.end ?? 0;
  for (let i = 4; i < last; i++) {
    if (Math.abs(world.curv[i]) < SHARP || Math.abs(world.curv[i - 1]) >= SHARP) continue;
    if (streets.some((street) => Math.abs(street.s - i * world.step) < 30)) continue;
    const [x, z, dx, dz] = [world.r.x[i], world.r.z[i], world.tx[i - 2], world.tz[i - 2]];
    add({ s: i * world.step, x, z, dx, dz, length: 90, half: 5, side: -Math.sign(world.curv[i]) }, 46);
  }
  const R = rng(311);
  for (let s = 130; s < last * world.step; s += LANE_GAP * (0.7 + R() * 0.6)) {
    const side = R() < 0.5 ? -1 : 1;
    const start = world.at(s, side * HALF);
    if (start.town < 0.4 || !LANED.includes(regionAt(world, s).style)) continue;
    if (Math.abs(start.curv) > 0.012 || streets.some((street) => Math.abs(street.s - s) < 40)) continue;
    if (world.r.towns.some((town) => Math.abs(town.i * world.step - s) < 110)) continue;
    add(
      { s, x: start.x, z: start.z, dx: -start.tz * side, dz: start.tx * side, length: 74, half: 2.3, side },
      22,
    );
  }
  return streets;
}

/** True when a point lies on a side street. */
export const onSideStreet = (streets, x, z, margin = 0.8) =>
  streets.some((street) => {
    const along = (x - street.x) * street.dx + (z - street.z) * street.dz;
    const across = Math.abs((x - street.x) * street.dz - (z - street.z) * street.dx);
    return along > -2 && along < street.length + 2 && across < street.half + margin;
  });

export function* buildSideStreet(road, kit, group, street, index) {
  const { w: world } = road;
  const R = rng(index * 97 + Math.round(street.s));
  const { x, z, dx, dz, half, length } = street;
  const heading = Math.atan2(-dx, -dz); // local -z runs down the street
  const matrix = (along, across, turn = 0) => {
    const px = x + dx * along - dz * across;
    const pz = z + dz * along + dx * across;
    return new THREE.Matrix4()
      .makeRotationY(heading + turn)
      .setPosition(px - road.ox, world.height(px, pz, 3), pz - road.oz);
  };
  const PIECE = 3;
  for (let along = 1; along < length; along += PIECE) {
    const base = matrix(along, 0);
    kit.box(half * 2, 0.2, PIECE + 0.05, pick(R, ['#5a554c', '#5f594f', '#555048']), base, 0, 0.07, 0);
    if (R() < 0.3)
      kit.box(0.8 + R(), 0.02, 0.6 + R(), '#3d3932', base, (R() - 0.5) * half * 1.4, 0.18, 0, R() * 3);
  }
  yield;
  const { style } = regionAt(world, street.s);
  const kinds = style === 'city' ? ['bazaarBlock', 'flats'] : ['rawShops', 'shacks', 'flats', 'rawShops'];
  for (const across of [-1, 1])
    for (let along = HOUSES_FROM; along < length - 4;) {
      const kind = pick(R, kinds);
      const [least, most] = WIDTHS[kind];
      const width = Math.min(least + R() * (most - least), 10);
      const middle = along + width / 2;
      along += width + 0.3;
      const spots = [-1, 0, 1].map((end) => matrix(middle + (end * width) / 2, across * (half + 9)).elements);
      const tooNear = spots.some((spot) => {
        const nearest = world.road(spot[12] + road.ox, spot[14] + road.oz);
        return nearest && nearest.d < ROOM_FROM_ROAD + WIDE + 9;
      });
      if (tooNear) continue;
      const base = matrix(middle, across * (half + 0.6), across > 0 ? -Math.PI / 2 : Math.PI / 2);
      BUILDERS[kind]({ kit, group, road, R, width, boards: BOARD_SETS[style], base });
      yield;
    }
  // wires cross the lane from roof to roof
  for (let along = 16; along < length - 8; along += 11) {
    const ends = [-1, 1].map((way) =>
      new THREE.Vector3(way * (half + 0.8), 5.4 + R(), way * 3).applyMatrix4(matrix(along, 0)),
    );
    for (let wire = 0; wire < 2; wire++) cable(kit, ends[0], ends[1], 0.5 + R() * 0.7, 0.03, '#1b1a18', 4);
  }
}
