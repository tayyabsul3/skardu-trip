// Stopping at a place. You ride up to it and stop yourself, the bike never parks on its own
import { HALF, smooth } from '../model/world.js';
import { game } from '../model/state.js';

const STANDS_AT = 2.2; // game.stopTime when the side stand is down and the rider gets off
const SLOW = 5; // about 13 km/h: slow enough to put a foot down
/** How close you must be to stop, in metres along the road. Sideways the left lane or anything beside it will do. */
const REACH = { fuel: 17, town: 16, dhaba: 16, view: 16, shop: 6.5 };
/** From this far away a place is announced, so that you can brake in time. */
const SEEN = { fuel: 130, shop: 45, other: 110 };
const BEHIND = 30;
const LEFT_LANE = HALF - 4.6;
const SHOP_PACE = 15; // quicker than about 40 km/h you are only passing through the bazaar

/** How far before the end of the road the journey counts as finished. */
const FINISH = 140;
const isFinish = (stop) => stop === game.road.stops.at(-1);

/** 'here' when you can stop now, 'slow' when you only have to brake, 'near' when you must ride closer. */
function stateOf(stop) {
  const { trip } = game;
  if (isFinish(stop)) return trip.v < SLOW ? 'here' : 'slow'; // anywhere in the bazaar will do
  if (!stop.park) return 'near';
  const left = -trip.d;
  const close =
    Math.abs(trip.s - stop.park.s) < (REACH[stop.type] || REACH.view) &&
    left > LEFT_LANE &&
    left < Math.abs(stop.park.d) + 6;
  if (!close) return 'near';
  return trip.v < SLOW ? 'here' : 'slow';
}

const RANK = { here: 0, slow: 1, near: 2 };
/** The place the prompt is about: { stop, state, ahead } or null. ahead: metres until you are there. */
export function placeToStop() {
  const { trip, road } = game;
  let best = null;
  for (const stop of [...road.stops, ...road.shops]) {
    const ahead = stop.s - trip.s;
    const seen = isFinish(stop) ? FINISH : (SEEN[stop.type] ?? SEEN.other);
    if (ahead > seen || ahead < (isFinish(stop) ? -FINISH : -BEHIND)) continue;
    if (stop.type === 'shop' && trip.v > SHOP_PACE) continue;
    const state = stateOf(stop);
    if (state === 'near' && ahead < 0 && trip.v > SLOW) continue; // you have passed it
    const rank = RANK[state] * 1000 + Math.abs(ahead) + (state === 'near' && stop.type === 'shop' ? 60 : 0);
    if (!best || rank < best.rank) best = { stop, state, ahead, rank };
  }
  return best;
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
