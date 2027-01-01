// Bad habits people remark on: leaning on the horn, riding on a bumper, standing in the way, racing through a
// bazaar, no lights at night. Near misses and hits are noticed where they happen, in simulation.js
import { HALF } from '../model/world.js';
import { SPEED_TO_KMH, game } from '../model/state.js';
import { U } from '../view/engine/gfx.js';
import { say } from './chatter.js';

const KMH = { town: 85, tailgate: 30 };
/** Seconds of a habit before someone has had enough. */
const PATIENCE = { horn: 3.5, tailgate: 3, blocking: 6, fastTown: 2, noLights: 1.5 };
const habits = Object.fromEntries(Object.keys(PATIENCE).map((kind) => [kind, 0]));

/** Once per physics step while riding. */
export function watchManners(dt) {
  const { trip, traffic, here, motion } = game;
  const facing = Math.sign(Math.cos(motion.heading));
  const kmh = trip.v * SPEED_TO_KMH;
  const gapTo = (vehicle) => (vehicle.s - trip.s) * facing;
  const sameLane = (vehicle) => Math.abs(vehicle.d - trip.d) < 1.6;
  const some = (test) => traffic.active.some(test);
  const inReach = (vehicle) => Math.abs(gapTo(vehicle)) < 35;
  const onRoad = Math.abs(trip.d) < HALF;

  const now = {
    horn: !!game.hornOn && some(inReach),
    tailgate:
      kmh > KMH.tailgate &&
      some((v) => v.dir === facing && sameLane(v) && gapTo(v) > 0 && gapTo(v) - v.length / 2 < 5),
    blocking:
      onRoad &&
      trip.v < 1 &&
      some((v) => sameLane(v) && (trip.s - v.s) * v.dir > 0 && inReach(v) && v.speed < 3),
    fastTown: kmh > KMH.town && here.town > 0.5,
    noLights:
      trip.lamp === 2 && U.uNight.value > 0.6 && kmh > 15 && some((v) => v.dir !== facing && inReach(v)),
  };
  for (const kind of Object.keys(PATIENCE)) {
    habits[kind] = now[kind] ? habits[kind] + dt : Math.max(0, habits[kind] - dt * 0.5);
    if (habits[kind] < PATIENCE[kind]) continue;
    habits[kind] = 0;
    say(kind, 2400);
  }
}
