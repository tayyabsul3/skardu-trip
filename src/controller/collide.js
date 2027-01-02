// Solid things: the bike stops at them, slides along them or falls, but never passes through
import { clamp, HALF } from '../model/world.js';
import { medianAt } from '../model/regions.js';
import { game } from '../model/state.js';
import { BIKE_SIZE, roomFor } from '../model/room.js';
import { rocksNear } from './landslides.js';

const STEP = 0.3; // the way is tested this often, so nothing is too thin or the bike too fast
const TRIES = 5;
const KERB = 1.6; // beside the tarmac, still level with it

/** A parked car is long: out at its side or at its end, whichever is nearer. */
function outOfBox({ kind }, along, across, { length, reach }) {
  const [ahead, aside] = [length - Math.abs(along), reach - Math.abs(across)];
  if (ahead <= 0 || aside <= 0) return null;
  return aside < ahead
    ? { along: 0, across: (Math.sign(across) || 1) * aside, kind, by: aside }
    : { along: (Math.sign(along) || 1) * ahead, across: 0, kind, by: ahead };
}

/** A bike is tested in the middle, a car also near both ends: { s, d } from its middle. */
function* testPoints() {
  yield [0, 0];
  const reach = BIKE_SIZE.length - BIKE_SIZE.half;
  if (reach < 0.7) return;
  const { heading } = game.crash || game.motion;
  for (const way of [1, -1]) yield [Math.cos(heading) * reach * way, Math.sin(heading) * reach * way];
}
function touching(s, d) {
  let worst = null;
  for (const [along, across] of testPoints()) {
    const hit = touchingAt(s + along, d + across, !along && !across);
    if (hit && (!worst || hit.by > worst.by)) worst = hit;
  }
  return worst;
}

/** The deepest thing the bike is in at this spot, with the way out as { along, across }. whole: also test parked cars. */
function touchingAt(s, d, whole) {
  const BIKE = BIKE_SIZE.half + 0.02;
  const { road, world, terrain, crowd, motion, crash } = game;
  if (Math.abs(d) < 1.3 && medianAt(world, s)) return null; // scraped along instead, see simulation.js
  const p = world.at(s, d);
  const { x, y, z, tx, tz } = p;
  const inRoadTerms = (hit) => ({
    along: hit.x * tx + hit.z * tz,
    across: hit.z * tx - hit.x * tz,
    kind: hit.kind,
    small: hit.small,
    by: hit.by,
  });
  let worst = null;
  const consider = (hit) => {
    if (hit && (!worst || hit.by > worst.by)) worst = hit;
  };
  // near the edge the road counts too: where the ground is lower, a kerb must not turn into a wall
  const ground = Math.abs(d) > HALF ? world.height(x, z, 3) : y;
  const level = Math.abs(d) < HALF + KERB ? Math.max(ground, y) : ground;
  for (const solids of road.solidsNear(s)) {
    const hit = solids.push(x, z, level, BIKE);
    if (hit) consider(inRoadTerms(hit));
  }
  for (const item of [...road.obstaclesNear(s), ...rocksNear(s), ...crowd.near(s)]) {
    const [along, across] = [s - item.s, d - item.d];
    if (item.length) {
      if (!whole) continue; // roomFor() knows how long you are
      consider(outOfBox(item, along, across, roomFor(item, { heading: motion.heading, down: !!crash })));
      continue;
    }
    const away = Math.hypot(along, across) || 0.01;
    const by = item.radius + BIKE - away;
    if (by > 0) consider({ along: (along / away) * by, across: (across / away) * by, kind: item.kind, by });
  }
  if (Math.abs(d) > HALF) {
    const plant = terrain.plantAt(x, z, BIKE);
    if (plant) consider(inRoadTerms(plant));
  }
  return worst;
}

/**
 * Moves the bike from { s, d } to where it is now, stopping at the first solid thing in the way.
 * Returns null, or { kind, small, into, side }: into is the share of the speed that went into it (0-1).
 */
export function moveSolid(from, trip) {
  const ds = trip.s - from.s;
  const dd = trip.d - from.d;
  const far = Math.hypot(ds, dd);
  if (far > 30) return null; // moved there on purpose
  const steps = Math.max(1, Math.ceil(far / STEP));
  let first = null;
  let [s, d] = [from.s, from.d];
  for (let i = 0; i < steps; i++) {
    s += ds / steps;
    d += dd / steps;
    for (let turn = 0; turn < TRIES; turn++) {
      const hit = touching(s, d);
      if (!hit) break;
      const size = Math.hypot(hit.along, hit.across) || 1;
      const [outS, outD] = [hit.along / size, hit.across / size];
      first ||= {
        kind: hit.kind,
        small: hit.small,
        into: far > 1e-4 ? clamp(-(outS * ds + outD * dd) / far) : 0,
        side: Math.sign(outD) || 1,
      };
      s += hit.along + outS * 0.01;
      d += hit.across + outD * 0.01;
      if (turn === TRIES - 1) [s, d] = [s - ds / steps - outS * 0.01, d - dd / steps]; // wedged in: stay out
    }
  }
  if (first) [trip.s, trip.d] = [s, d];
  return first;
}
