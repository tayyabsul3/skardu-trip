// Landslides on the mountain road. Where they lie depends only on the road and the day, so everyone in a room
// finds the same ones without asking
import { HALF, rng } from './world.js';

const EVERY = 13000; // metres of road that may have one
const CHANCE = 0.26; // on any day
const LOWEST = 1150; // metres above the sea: there are none on the plains
const CLEAR_OF = { stop: 260, bridge: 70 };
const GAP = 5.7; // the last rock lies this far out: a bike squeezes past on the low side
export const REACH = 11; // half the length of road it covers

const spots = new WeakMap();

/** Places where a hillside stands over an empty, fairly straight piece of road: [{ s, up }]. */
function dangerousSpots(world, stops) {
  if (spots.has(world)) return spots.get(world);
  const found = [];
  const quiet = (s) =>
    world.at(s).town < 0.03 &&
    !stops.some((stop) => Math.abs(stop.s - s) < CLEAR_OF.stop) &&
    !world.r.bridges.some(([i, half]) => Math.abs(i * world.step - s) < half + CLEAR_OF.bridge);
  for (let from = EVERY; from < world.len - EVERY; from += EVERY) {
    let best = null;
    for (let s = from - 4000; s < from + 4000; s += 160) {
      const here = world.at(s);
      if (here.el < LOWEST || Math.abs(here.curv) > 0.01 || !quiet(s)) continue;
      for (const up of [-1, 1]) {
        const hill = world.at(s, up * 24);
        const rise = world.height(hill.x, hill.z) - world.at(s).y;
        if (rise > (best?.rise ?? 7)) best = { s, up, rise };
      }
    }
    if (best) found.push(best);
  }
  spots.set(world, found);
  return found;
}

/** Two rows of boulders across the road and some small ones. `order` says when each is cleared: 0 first, 1 last. */
function scatterRocks(s, up, R) {
  const rocks = [];
  for (const along of [-3.2, 3.2])
    for (let d = up * 11; d * -up < GAP; d -= up * 1.3)
      rocks.push({ s: s + along + (R() - 0.5) * 2, d: d + (R() - 0.5) * 0.3, radius: 0.72 + R() * 0.4 });
  for (let i = 0; i < 9; i++)
    rocks.push({ s: s + (R() - 0.5) * 17, d: (R() - 0.5) * 2 * (HALF - 2), radius: 0.24 + R() * 0.16 });
  // the left lanes are opened first, so traffic can pass one way
  rocks.sort((a, b) => a.d - b.d);
  return rocks.map((rock, i) => ({ ...rock, kind: 'rock', turn: R() * 6.28, order: i / rocks.length }));
}

/** A landslide lies for some days: they pass in two hours of riding. */
const LIES_FOR = 6;
export const slideDay = (day) => Math.ceil(day / LIES_FOR);

/** The landslides of one slideDay: { id, s, up, rocks }. up: the side the hill is on. */
export function slidesOf(world, stops, day) {
  return dangerousSpots(world, stops).flatMap(({ s, up }, i) => {
    const R = rng(day * 977 + i * 31 + 5);
    return R() < CHANCE ? [{ id: day * 1000 + i, s, up, rocks: scatterRocks(s, up, R) }] : [];
  });
}

/** Rocks that are still in the way. */
export const rocksLeft = (slide) => slide.rocks.filter((rock) => rock.order >= slide.clear);
/** dir: 1 for traffic going to Skardu, which gets its lanes back first. */
export const isBlocked = (slide, dir) => slide.clear < (dir > 0 ? 0.55 : 1);
