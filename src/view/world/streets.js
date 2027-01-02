// Lays out the towns: fills each side of the street with the right buildings, then adds people and clutter
import * as THREE from 'three';
import { WIDE, rng } from '../../model/world.js';
import { person } from './people.js';
import { localStreet, regionAt, weighted } from '../../model/regions.js';
import { BUILDERS, WIDTHS, barrow, parkedBike } from './townBuildings.js';
import { onSideStreet } from './sideStreets.js';
import { at, cable, pick, plot } from './townParts.js';
import { showVehicleFrom } from '../vehicles/models.js';

const FRONT = 9.4; // shop fronts, measured like every roadside distance
const CLEAR_OF_ROAD = 11.4;
const SMALLEST_TOWN = 0.12;
const PARKED = {
  society: ['ravi', 'mehran', 'bolan', 'rickshaw', 'gli', 'cultusOld', 'alto', 'khyber'],
  mohalla: ['rickshaw', 'ravi', 'bolan', 'fx', 'mehran', 'khyber', 'corolla86'],
  gtroad: ['truck', 'truck', 'ravi', 'hiace', 'mehran', 'bolan'],
  cantt: ['corolla', 'mehran', 'city', 'civicOld', 'gli'],
  city: ['corolla', 'mehran', 'bolan', 'rickshaw', 'alto', 'hiace', 'gli', 'cultus', 'corolla86', 'wagonr'],
  bazaar: ['rickshaw', 'mehran', 'ravi', 'bolan', 'alto', 'fx', 'cuore', 'every'],
  industrial: ['truck', 'ravi', 'truck', 'mehran'],
  workshops: ['truck', 'mehran', 'corolla86', 'khyber', 'fx', 'ravi'],
  hill: ['bolan', 'gli', 'mehran', 'hiace', 'cultusOld'],
  resort: ['prado', 'hiace', 'civic', 'revo', 'coaster', 'sportage'],
  desert: ['truck', 'hiace', 'prado'],
  balti: ['prado', 'mehran', 'bolan', 'revo'],
};

/** Room kept free for the tea house, the petrol pump, the mosque and landmarks. */
export function reservedRoom(road, distance, half, side) {
  const clash = (centre, room) => Math.abs(centre - distance) < room + half;
  if (road.sideStreets.some((street) => street.side === side && clash(street.s, street.half + 1.5)))
    return true;
  if (side < 0 && road.shops.some((shop) => clash(shop.s, 4.4))) return true;
  return (
    road.stops.some(
      (stop) =>
        (side < 0 && stop.type !== 'view' && clash(stop.s, 15 + (stop.type === 'fuel' ? 7 : 0))) ||
        (side > 0 && stop.type === 'town' && stop.sz > 0.35 && clash(stop.s + 34, 9)) ||
        (side < 0 && stop.type === 'view' && clash(stop.s + 6, 16)),
    ) || road.landmarks.some((site) => site.half && site.side === side && clash(site.s, site.half))
  );
}

/** True when any part of a plot would stand in the river. */
function inWater(world, distance, half, side, near, far) {
  for (const along of [-half, 0, half])
    for (let across = near; across <= far; across += 4) {
      const spot = world.at(distance + along, side * (across + WIDE));
      const river = world.river(spot.x, spot.z);
      if (river && river.d < river.rw + 2) return true;
    }
  return false;
}

/** Near a sharp corner a building could stand in the other leg of the road, or across a side street. */
function footprintIsFree(road, middle, half, side, depth) {
  const { w: world } = road;
  const front = world.at(middle, side * (FRONT + WIDE));
  if (Math.abs(front.curv) < 0.004 && !road.sideStreets.some((street) => Math.abs(street.s - middle) < 80))
    return true;
  for (const along of [-half, -half / 2, 0, half / 2, half])
    for (const back of [0, depth / 2, depth]) {
      const x = front.x + front.tx * along - front.tz * side * back;
      const z = front.z + front.tz * along + front.tx * side * back;
      const nearest = world.road(x, z);
      if ((nearest && nearest.d < CLEAR_OF_ROAD) || onSideStreet(road.sideStreets, x, z)) return false;
    }
  return true;
}

function* buildSide(road, kit, group, start, end, side, R, inBridge) {
  let cursor = start + R() * 2;
  while (cursor < end) {
    const { town } = road.w.at(cursor + 5);
    if (town < SMALLEST_TOWN) {
      cursor += 10;
      continue;
    }
    const region = regionAt(road.w, cursor);
    const { style, closeness } = region;
    const street = localStreet(region);
    // thinner towards the edge of town
    if (R() > closeness * (0.42 + town * 0.62)) {
      cursor += 5 + R() * 6;
      continue;
    }
    const kind = weighted(R, street.front);
    const [least, most] = WIDTHS[kind];
    const width = least + R() * (most - least);
    const middle = cursor + width / 2;
    if (cursor + width > end) break;
    if (
      reservedRoom(road, middle, width / 2, side) ||
      inBridge(middle) ||
      !footprintIsFree(road, middle, width / 2, side, 10) ||
      inWater(road.w, middle, width / 2, side, FRONT, FRONT + 9)
    ) {
      cursor += 4;
      continue;
    }
    const site = { kit, group, road, R, width, boards: street.boards };
    yield;
    BUILDERS[kind]({ ...site, base: plot(road, middle, side, FRONT) });
    const [behind, chance] = street.back || [];
    if (
      behind &&
      town > 0.45 &&
      kind !== 'plaza' &&
      R() < chance &&
      footprintIsFree(road, middle, width / 2, side, 24) &&
      !inWater(road.w, middle, width / 2, side, FRONT + 13, FRONT + 25)
    ) {
      const backWidth = Math.min(width, WIDTHS[behind][1]);
      BUILDERS[behind]({
        ...site,
        width: Math.max(backWidth, 7),
        base: plot(road, middle, side, FRONT + 13 + R() * 2),
      });
    }
    cursor += width + (['bazaar', 'city', 'mohalla'].includes(style) ? 0.15 : 0.6 + R() * 2.5);
  }
}

/** A copy of a traffic vehicle standing at the kerb. Shares its geometry with the moving ones. */
function parkVehicle(road, group, model, distance, side, R) {
  const source = road.fleet?.find((vehicle) => vehicle.model === model);
  if (!source) return null;
  const copy = source.group.clone();
  showVehicleFrom({ group: copy }, 0);
  copy.visible = true;
  for (const part of [...copy.children]) {
    if (part.material === road.materials.pools || part.isGroup)
      copy.remove(part); // no headlight beams, and nobody in the saddle
    else part.userData.shared = true;
  }
  const facing = side < 0 ? 0 : Math.PI; // traffic keeps left
  copy.position.set(0, 0, 0);
  copy.rotation.set(0, 0, 0);
  copy.applyMatrix4(road.frame(distance, side * 6.9, true, facing + (R() - 0.5) * 0.12));
  group.add(copy);
  return source;
}

function* kerbLife(road, kit, group, start, end, R, inBridge, obstacle) {
  for (let distance = start + 4; distance < end - 4; distance += 7) {
    const { town } = road.w.at(distance);
    if (town < SMALLEST_TOWN || inBridge(distance) || Math.abs(road.w.at(distance).curv) > 0.02) continue;
    const region = regionAt(road.w, distance);
    const { style } = region;
    const street = localStreet(region);
    yield;
    const busy = street.people * (0.35 + town * 0.65);
    for (const side of [-1, 1]) {
      if (inWater(road.w, distance + 3, 5, side, 5, 9)) continue;
      const free = !reservedRoom(road, distance, 4, side);
      const spot = R();
      if (free && spot < busy * 0.16) {
        const model = pick(R, PARKED[style]);
        const vehicle = parkVehicle(road, group, model, distance, side, R);
        if (vehicle) {
          const size = { length: vehicle.length, halfWidth: vehicle.halfWidth + 0.08 }; // not parked quite straight
          obstacle(distance, side * 6.9, 0.8, 'vehicle', size);
        }
      } else if (
        free &&
        spot < busy * 0.34 &&
        ['society', 'mohalla', 'bazaar', 'city', 'workshops', 'resort', 'balti'].includes(style)
      ) {
        barrow(kit, plot(road, distance, side, 6.6), R);
        person(kit, at(plot(road, distance, side, 7.6), 0.4, 0, 0), R);
        obstacle(distance, side * 6.6, 0.9, 'stall');
      } else if (free && spot < busy * 0.5) {
        const row = 1 + Math.floor(R() * 4);
        for (let i = 0; i < row; i++)
          parkedBike(kit, at(plot(road, distance + i * 0.95, side, 7.7), 0, 0, 0, Math.PI / 2 + 0.25), R);
      }
      const crowd = Math.floor(R() * (1 + busy * 3.2));
      for (let i = 0; i < crowd; i++)
        person(
          kit,
          road.frame(distance + R() * 6, side * (6.6 + R() * 2.2), true, R() * 6.28),
          R,
          false,
          true,
        );
    }
    if (R() < (street.bunting || 0) * town * 0.4) bunting(road, kit, distance, R);
  }
}

/** Strings of paper flags across the street. */
function bunting(road, kit, distance, R) {
  const ends = [-1, 1].map((side) => {
    const spot = road.w.at(distance + side * 1.5, side * (FRONT + WIDE));
    return new THREE.Vector3(spot.x - road.ox, spot.y + 7.4, spot.z - road.oz);
  });
  cable(kit, ends[0], ends[1], 1, 0.02, '#ddd', 6);
  const colors = pick(R, [
    ['#0f7a43', '#f4f1e6'],
    ['#c0392b', '#e0a030', '#2f7fae', '#3f8a4a'],
  ]);
  const heading = Math.atan2(ends[1].x - ends[0].x, ends[1].z - ends[0].z);
  for (let i = 1; i < 30; i++) {
    const t = i / 30;
    const p = ends[0].clone().lerp(ends[1], t);
    const flag = new THREE.Matrix4()
      .makeRotationY(heading)
      .setPosition(p.x, p.y - 4 * t * (1 - t) - 0.2, p.z);
    kit.box(0.02, 0.36, 0.3, colors[i % colors.length], flag);
  }
}

/** Telephone and mains cables strung along the shop fronts, as in every old bazaar. */
function cableTangle(road, kit, start, end, R) {
  for (let distance = start; distance < end - 24; distance += 24) {
    const { town } = road.w.at(distance + 12);
    const { style } = regionAt(road.w, distance);
    if (town < 0.5 || !['bazaar', 'city', 'society'].includes(style)) continue;
    for (const side of [-1, 1]) {
      const point = (s, y) => {
        const spot = road.w.at(s, side * (8.4 + WIDE));
        return new THREE.Vector3(spot.x - road.ox, spot.y + y, spot.z - road.oz);
      };
      for (let wire = 0; wire < 4; wire++)
        cable(
          kit,
          point(distance, 5.6 + wire * 0.16),
          point(distance + 24, 5.6 + wire * 0.16),
          0.5 + R() * 0.9,
          0.03,
          '#1b1a18',
          4,
        );
    }
  }
}

export function* buildStreets(road, kit, group, start, end, index, inBridge, obstacle) {
  const world = road.w;
  let built = false;
  for (let distance = start; distance < end && !built; distance += 20)
    built = world.at(distance).town >= SMALLEST_TOWN;
  if (!built) return;
  const R = rng(index * 5323 + 11);
  const bevel = kit.bev;
  kit.bev = 0; // plain boxes: a street has thousands of them
  for (const side of [-1, 1]) yield* buildSide(road, kit, group, start, end, side, R, inBridge);
  yield* kerbLife(road, kit, group, start, end, R, inBridge, obstacle);
  cableTangle(road, kit, start, end, R);
  kit.bev = bevel;
}
