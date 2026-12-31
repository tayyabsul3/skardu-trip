// Stopping at a place. You ride up to it and stop yourself, the bike never parks on its own
import { HALF, smooth } from '../model/world.js';
import { game } from '../model/state.js';

const STANDS_AT = 2.2; // game.stopTime when the side stand is down and the rider gets off
const SLOW = 3.2; // about 8 km/h: slow enough to put a foot down
/** How close to the place you must be: along the road, and sideways. */
const REACH = { fuel: [7, 5.5], other: [14, 5] };

/** How far before the end of the road the journey counts as finished. */
const FINISH = 140;
const isFinish = (stop) => stop === game.road.stops.at(-1);
/** Close enough for the hint about stopping. */
export const inSight = (stop) => Math.abs(stop.s - game.trip.s) < (isFinish(stop) ? FINISH : 45);

/** 'here' when you can stop now, 'slow' when you only have to brake, 'near' when you must ride closer. */
export function stopState(stop) {
  const { trip } = game;
  if (isFinish(stop)) return trip.v < SLOW ? 'here' : 'slow'; // anywhere in the bazaar will do
  if (!stop.park) return 'near';
  const [along, across] = REACH[stop.type] || REACH.other;
  // where the bank is too steep to reach the place, the edge of the road will do
  const wanted = Math.min(Math.abs(stop.park.d), stop.type === 'fuel' ? Infinity : HALF + 1.5);
  const close = Math.abs(trip.s - stop.park.s) < along && Math.abs(-trip.d - wanted) < across;
  if (!close) return 'near';
  return trip.v < SLOW ? 'here' : 'slow';
}

export function standStill() {
  game.trip.v = 0;
  game.stopTime = STANDS_AT - 1.3;
}

export function whileStopped(dt) {
  if (game.stop) game.stopTime += dt;
}

/** 0 when you have just stopped, 1 once the rider is off the bike. */
export const settled = () => (game.stop ? smooth(STANDS_AT - 0.7, STANDS_AT + 1.1, game.stopTime) : 1);

/** wait: seconds to get back on the bike. After that you ride off yourself. */
export function startLeaving(wait) {
  game.leaving = { time: -wait };
}

/** Returns true while the rider is still getting on. */
export function gettingOn(dt) {
  const { leaving } = game;
  if (!leaving) return false;
  leaving.time += dt;
  if (leaving.time < 0) return true;
  game.leaving = null;
  return false;
}
