// Fighting: a kick, a stick, or riding into someone. In a room the friend who is hit decides what it does to them
import { clamp } from '../model/world.js';
import { rideSpec } from '../model/garage.js';
import { BIKE_SIZE } from '../model/room.js';
import { SET } from '../model/settings.js';
import { STATUS } from '../net/protocol.js';
import { game, keys, now } from '../model/state.js';
import { sound } from '../view/stage.js';
import { toast } from '../view/ui/hud.js';
import { say } from './chatter.js';
import { moveSolid } from './collide.js';
import { startCrash } from './crash.js';
import { friendStates } from './friends.js';
import { feelHit } from './impact.js';
import { playAction } from './gestures.js';

/**
 * lands: seconds until the blow arrives, wait: until the next one. along, across: how close the other bike must be.
 * hurt: share of their balance, push: how far their bike turns away.
 */
const BLOWS = {
  kick: { lands: 0.15, wait: 0.6, along: 2, across: 2.1, hurt: 0.5, push: 0.12 },
  stick: { lands: 0.26, wait: 0.95, along: 2.5, across: 2.8, hurt: 0.7, push: 0.06 },
};
/** Two bikes that touch. Speeds are how much faster the one behind is, in metres per second. */
const TOUCH = { felt: 1.5, throws: 7, throwsBoth: 14, wait: 0.8, apart: 3 };
const FALLS_FROM = 6; // slower than this (15 km/h) you put a foot down instead of falling
const SAFE = 4; // seconds nobody can hit you after a fall
const REST = 1.5; // seconds until balance starts to come back
const RECOVERY = 0.12; // balance per second
/** Further apart than this on the other rider's screen, a blow does not count. */
const BELIEVABLE = { along: 8, across: 5 };

let blow = null; // on its way: { kind, side, left }
let nextBlow = 0;
let lastHit = 0;
let safeUntil = 0;
let nextRam = 0;

const nearby = ({ state }, along, across) =>
  Math.abs(state.s - game.trip.s) < along && Math.abs(state.d - game.trip.d) < across;

/** Other bikes on the road that are still upright, in the same form as friends. */
const strangers = () =>
  game.traffic.active
    .filter(({ bike, fall }) => bike && !fall)
    .map((vehicle) => ({ vehicle, state: vehicle }));

/** Which side to hit: where a friend is, otherwise where you steer. */
function pickSide() {
  const friends = [...friendStates(), ...strangers()].filter((body) => nearby(body, 6, 6));
  friends.sort((a, b) => Math.abs(a.state.s - game.trip.s) - Math.abs(b.state.s - game.trip.s));
  // seen from the rider: riding back towards the start swaps left and right
  const facing = Math.sign(Math.cos(game.motion.heading)) || 1;
  if (friends.length) return (Math.sign(friends[0].state.d - game.trip.d) || 1) * facing;
  return keys.left ? -1 : 1;
}

export function attack(kind) {
  if (!SET.fight) return toast('Larai band hai. Settings, Gameplay mein on karein.', 2600);
  if (game.bike.isCar) return toast('Gaari mein baith ke laat nahi chalti. Horn maaro!', 2200);
  if (game.leaving || now() < nextBlow) return;
  nextBlow = now() + BLOWS[kind].wait;
  blow = { kind, side: pickSide(), left: BLOWS[kind].lands };
  playAction(kind + (blow.side < 0 ? 'L' : 'R'));
  sound.puff(BLOWS[kind].lands * 0.4, 0.16, 600, 2100, 0.42, 'bandpass'); // the rush of air
  game.motion.leanRate += blow.side * (kind === 'kick' ? 0.5 : 0.25); // your weight goes with it
}

/** It landed: a dull thud, time stops for a blink and the blow pushes you back too. */
function strike(kind, side) {
  game.trip.stats.kicks++;
  feelHit(kind === 'kick' ? 0.45 : 0.55, 0, { noise: 'bump', sparks: false });
  game.motion.leanRate -= side * (kind === 'kick' ? 1.5 : 0.7);
}

/** Someone from the traffic: the stick brings them down at once, a kick only the second time. */
function hitStranger(kind, side, way) {
  const { along, across, hurt } = BLOWS[kind];
  const target = strangers().find(
    (body) => nearby(body, along, across) && (body.state.d - game.trip.d) * way > 0,
  );
  if (!target) return;
  const { vehicle } = target;
  strike(kind, side);
  vehicle.hurt = (vehicle.hurt || 0) + hurt;
  vehicle.shaken = 1.2;
  if (kind === 'stick' || vehicle.hurt >= 1)
    game.traffic.knockOver(vehicle, way * vehicle.dir, vehicle.speed);
  say('bump', 2000);
}

/** Friends' bikes are solid. Ride into one from behind and its rider feels it, at speed they go down. */
export function touchFriends(dt) {
  if (!game.room?.online || !SET.fight || game.leaving || game.hop?.up > 1.6) return;
  const { trip, motion } = game;
  const facing = Math.sign(Math.cos(motion.heading)) || 1;
  for (const { rider, state } of friendStates()) {
    if (rider.peaceful || state.status !== STATUS.ride || state.crashSide || state.standing) continue;
    const ahead = (state.s - trip.s) * facing;
    const across = state.d - trip.d;
    const { size } = rideSpec(rider);
    const [long, wide] = [BIKE_SIZE.length + size.length, BIKE_SIZE.half + size.half - 0.1];
    if (Math.abs(ahead) >= long || Math.abs(across) >= wide) continue;
    const from = { s: trip.s, d: trip.d };
    if (Math.abs(ahead) < long * 0.55) {
      // side by side: handlebars push each other away
      const way = -Math.sign(across) || (game.room.id > rider.id ? 1 : -1);
      trip.d += way * Math.min(TOUCH.apart * dt, wide - Math.abs(across));
      moveSolid(from, trip);
      continue;
    }
    if (ahead < 0) continue; // they are the one riding into you, and they will say so
    const pace = trip.v * Math.abs(Math.cos(motion.heading));
    const theirs = state.v * Math.cos(state.heading) * facing;
    const closing = pace - theirs;
    if (closing <= 0) continue;
    trip.s = state.s - facing * long;
    moveSolid(from, trip);
    trip.v = Math.max(0, pace - closing * 0.8);
    if (closing > TOUCH.felt && now() > nextRam) ram(rider, across, closing, facing);
    if (game.crash) return;
  }
}

function ram(rider, across, closing, facing) {
  nextRam = now() + TOUCH.wait;
  const side = Math.sign(across) || 1; // they are pushed further to the side they are on
  game.room.send({ t: 'hit', to: rider.id, kind: 'ram', side, force: closing });
  if (closing > TOUCH.throwsBoth) return startCrash('fight', -side * facing);
  feelHit(0.25 + closing / 20, -side * facing, { noise: 'bump', sparks: true });
}

function land({ kind, side }) {
  const { along, across } = BLOWS[kind];
  const facing = Math.sign(Math.cos(game.motion.heading)) || 1;
  const way = side * facing; // across the road
  const target = friendStates().find(
    (body) =>
      nearby(body, along, across) &&
      (body.state.d - game.trip.d) * way > 0 &&
      body.state.status === STATUS.ride &&
      !body.state.crashSide,
  );
  if (!target) return hitStranger(kind, side, way);
  game.room.send({ t: 'hit', to: target.rider.id, kind, side: way });
  strike(kind, side);
}

export function updateFight(dt) {
  if (game.crash) {
    blow = null;
    game.balance = 1;
    safeUntil = now() + SAFE;
    return;
  }
  if (now() - lastHit > REST) game.balance = clamp((game.balance ?? 1) + RECOVERY * dt);
  if (!blow) return;
  blow.left -= dt;
  if (blow.left > 0) return;
  land(blow);
  blow = null;
}

/** kind: a blow against you, or what became of yours. side: the way you are pushed, right of the road is positive. */
export function hearFight(rider, kind, side, force = 0) {
  const { name } = rider;
  if (kind === 'fell') {
    game.trip.stats.knocked++;
    return toast(`Aap ne ${name} ko gira diya!`, 3000);
  }
  if (kind === 'safe') {
    rider.peaceful = true; // from now on the two ride through each other, as if nobody was there
    return toast(`${name} ne larai band rakhi hai.`, 2200);
  }
  if (kind === 'felt') return;
  const answer = (result) => game.room.send({ t: 'hit', to: rider.id, kind: result, side });
  if (!SET.fight) return answer('safe');
  if (game?.mode !== 'ride' || game.crash || game.leaving || game.breakdown || now() < safeUntil) return;
  const from = friendStates().find((body) => body.rider === rider);
  if (!from || !nearby(from, BELIEVABLE.along, BELIEVABLE.across)) return;

  const { trip, motion } = game;
  const rammed = kind === 'ram';
  const { hurt, push } = rammed
    ? { hurt: 0.15 + force * 0.07, push: Math.min(0.14, force * 0.02) }
    : BLOWS[kind];
  if (rammed) trip.v += force * 0.5; // shoved forwards
  const facing = Math.sign(Math.cos(motion.heading)) || 1;
  lastHit = now();
  game.balance = clamp((game.balance ?? 1) - hurt, 0, 1);
  if ((game.balance <= 0.001 && trip.v > FALLS_FROM) || (rammed && force > TOUCH.throws)) {
    startCrash('fight', side * facing);
    toast(rammed ? `${name} ne peeche se thok diya!` : `${name} ne aap ko gira diya!`, 3000);
    return answer('fell');
  }
  motion.heading += side * facing * push;
  feelHit(0.5, side * facing, { noise: 'bump' });
  answer('felt');
}
