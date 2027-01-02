// Off-road riding: how far you may leave the tarmac, and what you can hit there
import { EDGE, HALF, lerp, smooth } from '../model/world.js';
import { BIKE_SIZE } from '../model/room.js';
import { game } from '../model/state.js';

const SAMPLE = 4; // metres of road per cached sample
const FURTHEST = 60; // far out into the fields
const INSIDE_BEND = 0.55; // share of a bend's radius that can be ridden on its inside
const PUMPS = 15;
const STEEPEST_STEP = 1.5; // height change over 2 m that a road bike can still ride
const TERRAIN_LOD = 3; // matches the mesh spacing of the nearest ground

let cache = new Map();
let cachedWorld = null;

function stopOnLeft(s) {
  return game.road.stops.find(
    (stop) => Math.abs(stop.s - s) < (stop.type === 'fuel' ? 15 : stop.type === 'view' ? 12 : 9),
  );
}

/**
 * What closes the ground on one side of the road here: { near, far, bars }.
 * near: a railing or a petrol station beside the tarmac, or null. bars: [from, to, slope] from the road outwards.
 * A slope only stops you from crossing it, water stops you altogether.
 */
function measure(s, side) {
  const { world, road } = game;
  const centre = world.at(s);
  const stop = side < 0 && stopOnLeft(s);
  let near = null;
  if (road.isBridge(s) || road.hasParapet(s, side)) near = { limit: EDGE, hard: true };
  else if (stop?.type === 'fuel') near = { limit: PUMPS, hard: false }; // all the way to the pumps

  let previous = centre.y;
  const inside = centre.curv * side > 0 ? INSIDE_BEND / centre.curv / side : Infinity;
  const far = Math.max(EDGE + 0.5, Math.min(FURTHEST, inside));
  const bars = [];
  for (let d = EDGE + 1.5; d <= far; d += 2) {
    const p = world.at(s, side * d);
    const height = world.height(p.x, p.z, TERRAIN_LOD);
    const river = world.river(p.x, p.z);
    const lake = world.lake(p.x, p.z);
    const from = Math.max(EDGE + 0.5, d - 2);
    // in a hairpin the next stretch of the same road comes close: no riding across the line between them
    if ((world.road(p.x, p.z)?.d ?? d) < d - 4) {
      bars.push([from, Infinity, false]);
      break;
    }
    if ((river && river.d < river.rw + 3) || (lake && lake.d < 3)) bars.push([from, d, false]);
    else if (Math.abs(height - previous) > STEEPEST_STEP) bars.push([from, d, true]);
    previous = height;
  }
  return { near, far, bars };
}

function sample(index, side) {
  const key = index * 2 + (side > 0 ? 1 : 0);
  let result = cache.get(key);
  if (!result) {
    if (cache.size > 4000) cache.clear();
    cache.set(key, (result = measure(index * SAMPLE, side)));
  }
  return result;
}

/**
 * Furthest lateral distance allowed here for a bike that is `away` from the middle of the road now.
 * `hard` means a wall or railing, otherwise water, a bank or a slope.
 */
export function roadsideLimit(s, side, away = 0) {
  if (cachedWorld !== game.world) {
    cachedWorld = game.world;
    cache = new Map();
  }
  const { near, far, bars } = sample(Math.round(s / SAMPLE), side);
  const wider = Math.max(0, BIKE_SIZE.half - 0.36); // a car reaches the railing before its middle does
  if (near && away < near.limit + 1) return { limit: near.limit - wider, hard: near.hard };
  const bar = bars.find(([from, to, slope]) => away <= (slope ? from + 0.05 : to));
  return { limit: Math.min(far, bar ? bar[0] : far), hard: false };
}

/** Ground height and slope for a bike standing away from the tarmac. */
function groundUnder(point, forward) {
  const { world } = game;
  const height = (x, z) => world.height(x, z, TERRAIN_LOD);
  const reach = 1.2;
  return {
    y: height(point.x, point.z),
    slope:
      (height(point.x + forward.x * reach, point.z + forward.z * reach) -
        height(point.x - forward.x * reach, point.z - forward.z * reach)) /
      (2 * reach),
  };
}

/** Puts a road point `d` metres off the centre line at wheel height. Returns the slope along `heading`. */
export function bikeOnGround(point, d, heading) {
  const away = Math.abs(d);
  point.y += 0.06 - (away / HALF) * 0.05;
  const alongRoad = point.grade * Math.cos(Math.atan2(-point.tx, -point.tz) - heading);
  if (away <= HALF - 0.1) return alongRoad;
  const ground = groundUnder(point, { x: -Math.sin(heading), z: -Math.cos(heading) });
  point.y = lerp(point.y, ground.y + 0.02, smooth(HALF, HALF + 0.9, away));
  return lerp(alongRoad, ground.slope, smooth(HALF, EDGE + 1, away));
}
