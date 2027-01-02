// One step of riding: input -> physics -> collisions -> needs -> places
import { wrapAngle, clamp, lerp, smooth, EDGE, HALF } from '../model/world.js';
import { U } from '../view/engine/gfx.js';
import { drive } from '../model/ride.js';
import { SET } from '../model/settings.js';
import { SPEED_TO_KMH, damp, game, keys, pad } from '../model/state.js';
import { BIKE_SIZE, roomFor } from '../model/room.js';
import { sound } from '../view/stage.js';
import { pulseNitro, showGearChange, toast } from '../view/ui/hud.js';
import { track } from '../analytics.js';
import { say } from './chatter.js';
import { watchManners } from './manners.js';
import { STORY } from '../model/story.js';
import { STAMPS } from '../model/journal.js';
import { noteClosePass, noteRide } from './journal.js';
import { autosave, checkpoint } from './saving.js';
import { runClock } from './time.js';
import { rumble } from './input.js';
import { updateNeeds } from './needs.js';
import { updateGesture } from './gestures.js';
import { roadsideLimit } from './offroad.js';
import { moveSolid } from './collide.js';
import { gettingOn } from './parking.js';
import { feelHit, hitPause } from './impact.js';
import { touchFriends, updateFight } from './fight.js';
import { isRacing, waitsForStart } from './race.js';
import { followGround, rideRough } from './roughGround.js';
import { medianAt, roadDamage } from '../model/regions.js';
import { potholeHit } from '../model/potholes.js';
import { dent } from '../view/vehicles/damage.js';
import { FLAT, offerHelp, rideFlat, updateBreakdown } from './breakdown.js';
import { feelSlide, slickness } from './skid.js';
import { CRASH_SPEED, startCrash, updateCrash } from './crash.js';

const AUTOSAVE_SECONDS = 12;
/** Share of the bottle: used and refilled per second, won by an overtake, needed to light it again. */
const HEARD_PASSING = 0.9; // metres of room between you: only a really close pass is heard. The next lane is about 2 away
const TOO_CLOSE = 0.75; // sideways room, in metres or so, that makes a driver angry
const NITRO = { use: 0.24, refill: 0.045, overtake: 0.12, least: 0.12 };
const GEAR_REFUSED = {
  lowest: 'Pehla gear hai, is se neeche nahi.',
  highest: 'Top gear mein hain.',
  fast: 'Raftaar zyada hai. Pehle thora slow karein.',
};
const held = (...actions) => actions.some((action) => keys[action]);

/** Keyboard and gamepad merged into one set of controls. */
function readControls() {
  const keyGas = held('go', 'boost');
  const slide = held('slide') || pad.slide;
  const gas = keyGas || pad.go > 0.1 || pad.boost;
  const braking = held('brake') || slide || pad.brake > 0.1;
  return {
    throttle: gas ? (pad.go > 0.1 && !keyGas ? pad.go : 1) : 0,
    brake: braking ? (pad.brake > 0.1 && !held('brake') ? pad.brake : 1) : 0,
    steer: clamp((held('right') ? 1 : 0) - (held('left') ? 1 : 0) + pad.steer, -1, 1),
    slide,
    boost: (held('boost') || pad.boost) && game.boost > (game.boosting ? 0 : NITRO.least),
  };
}

/** Tyre grip: less when wet, much less on snow. */
function roadGrip() {
  const snow = U.uSnow.value;
  return 0.95 - U.uWet.value * (1 - snow) * 0.2 - snow * 0.42;
}

/** Thin air, an empty tank, hunger, cold and tiredness all cost power. */
function enginePower() {
  const { trip, here } = game;
  if (trip.fuel <= 0) return 0;
  const air = 1 - smooth(2600, 4300, here.el) * 0.28;
  const rider =
    1 -
    smooth(0.8, 1, trip.fatigue) * 0.2 -
    smooth(0.85, 1, trip.hunger) * 0.3 -
    (trip.warm < 0.12 ? 0.15 : 0);
  return air * rider * (0.75 + 0.25 * rider) * (trip.tuned > 0 ? 1.08 : 1);
}

function rideBike(dt, controls) {
  const { trip, motion, here, world, bikeSpec, weather } = game;
  const nodding = smooth(0.75, 1, trip.fatigue);
  const result = drive(motion, trip, world, bikeSpec, dt, {
    throttle: controls.throttle,
    brake: controls.brake,
    steer: controls.steer,
    grip: roadGrip(),
    slick: slickness(),
    topSpeed: (bikeSpec.top * (game.cheats.fast ? 2 : 1)) / SPEED_TO_KMH,
    slide: controls.slide,
    boost: controls.boost && !trip.flat,
    steering: SET.steering,
    manualGears: SET.gears === 'manual',
    gearRequest: game.gearRequest,
    power: enginePower() * (trip.flat ? FLAT.power : 1) * (game.cheats.fast ? 2.5 : 1),
    sensitivity: SET.steer / 100,
    drift: Math.sin(weather.t * 0.7) * nodding * 1.6,
    roughness:
      smooth(3000, 3900, here.el) * 0.8 + (here.town > 0.1 ? 0.25 : 0) + roadDamage(world, trip.s) * 0.5,
    edgeAt: roadsideLimit,
    slope: game.slope || 0,
  });
  game.gearRequest = 0;
  game.throttle = motion.shiftTimer > 0 ? 0 : motion.throttle;
  game.braking = motion.brake > 0.06;
  if (motion.shiftRefused) {
    toast(GEAR_REFUSED[motion.shiftRefused], 1200);
    motion.shiftRefused = '';
  }
  if (motion.justShifted) {
    motion.justShifted = false;
    sound.gearChange(motion.shiftWay);
    rumble(0.25, 120);
    showGearChange();
  }
  return result;
}

// ---------- the road surface
/** A pothole kicks the bike up and costs a little speed. */
function hitPothole(from) {
  const { trip, motion, world } = game;
  const depth = trip.v > 2 ? potholeHit(world, from, trip.s, trip.d) : 0;
  if (!depth) return;
  const force = depth * smooth(2, 16, trip.v);
  motion.pitchRate += force * 1.1;
  motion.heaveRate -= force * 1.3;
  motion.leanRate += (Math.random() - 0.5) * force * 1.6;
  trip.v *= 1 - force * 0.09;
  sound.thump(force * 0.6);
  rumble(force * 0.8, 110);
}

const medianRoom = () => 0.26 + BIKE_SIZE.half; // half the barrier and half of what you ride
/** The barrier on GT Road cannot be crossed, only scraped along. before: side of the road a moment ago. */
function scrapeMedian(before) {
  const { trip, motion, world } = game;
  if (!medianAt(world, trip.s)) return;
  const side = Math.sign(before) || -1;
  const room = medianRoom();
  if (trip.d * side >= room) return;
  trip.d = side * room;
  const into = trip.v * Math.sin(Math.abs(motion.heading));
  if (motion.heading * side < 0)
    motion.heading = Math.cos(motion.heading) > 0 ? side * 0.03 : side * (Math.PI - 0.03);
  if (into < 0.6 || game.hitCooldown > 0) return;
  game.hitCooldown = 0.7;
  trip.v *= 0.86;
  feelHit(into / 10, side, { sparks: true });
}

// ---------- collisions
function hitRoadside(result) {
  const { trip } = game;
  const side = Math.sign(trip.d) || 1;
  const { impact, hitWall, headOn } = result;
  if (hitWall && impact > (headOn ? CRASH_SPEED.obstacle : CRASH_SPEED.wall)) {
    trip.v = Math.max(trip.v, impact);
    return startCrash('wall', -side);
  }
  if (impact && trip.v < 1) game.blocked = 0.3; // steer on the spot, or hold the brake to walk back
  if (impact > 2.2 && game.hitCooldown <= 0) {
    game.hitCooldown = 1;
    feelHit(impact / 9, -side, { sparks: hitWall });
  }
}

const HEAD_ON = 0.68; // share of your speed that goes into a thing when you hit it squarely
/** from: where the bike was a moment ago. */
function hitSolid(from) {
  const { trip, motion } = game;
  const hit = moveSolid(from, trip);
  if (!hit) return;
  const { kind, side } = hit;
  const into = trip.v * hit.into;
  const before = trip.v;
  const square = hit.into > HEAD_ON; // otherwise you slide along it and ride on
  // a mostly head-on hit counts with your full speed, whatever the angle of the surface
  if ((square ? trip.v > CRASH_SPEED.obstacle : into > CRASH_SPEED.brush) && kind !== 'person')
    return startCrash(kind, side);
  if (['person', 'stall', 'animal'].includes(kind) && trip.v > 3 && game.hitCooldown <= 0) say(kind, 1800);
  // straight into it: the bike stops dead. Along it: only part of the speed is lost
  trip.v = square ? 0 : trip.v * (1 - hit.into * 0.8);
  // only a scrape turns the bike along the thing, any real hit leaves you facing it
  if (motion.heading * side < 0 && !square && Math.cos(motion.heading) > 0)
    motion.heading = lerp(motion.heading, side * 0.04, 0.5);
  if (square) game.blocked = 0.3;
  const lost = Math.max(into, before - trip.v); // whatever slows you down is also felt
  if (lost < 0.5 || game.hitCooldown > 0) return;
  game.hitCooldown = 0.45;
  const soft = kind === 'person' || kind === 'animal' || kind === 'tree';
  feelHit(lost / 9 + 0.12, side, { noise: soft ? 'soft' : 'bump', sparks: !soft && lost > 3 });
}

/** share: of the width you have in common with the vehicle, 0 to 1. Less than this is a hit along its side. */
const GRAZE = { share: 0.55, aside: 14, deep: 0.3, throws: 27 }; // aside: metres per second you are pushed at
/** How much of your width is in the vehicle's way: 1 in the middle of it, 0 when you only just touch. */
const inTheWay = (vehicle) => 1 - Math.abs(game.trip.d - vehicle.d) / (vehicle.halfWidth + BIKE_SIZE.half);

/**
 * Bike and vehicle never share the same space, however slowly they meet. Along its side you are pushed aside and keep
 * rolling, only in front of it or behind it you are stopped. A bike that lies on the road is held back the same way.
 */
function keepApart(vehicle, dt) {
  const { trip, motion, crash } = game;
  const { reach, length } = roomFor(vehicle, { heading: motion.heading, down: !!crash });
  const [along, across] = [trip.s - vehicle.s, trip.d - vehicle.d];
  const room = reach - Math.abs(across);
  if (room <= 0 || Math.abs(along) >= length) return;
  const from = { s: trip.s, d: trip.d };
  const grazing = inTheWay(vehicle) < GRAZE.share;
  if (grazing || room < length - Math.abs(along) - 1) {
    const side = Math.sign(across) || 1;
    trip.d += side * Math.min(room, GRAZE.aside * dt); // a few frames, not a jump
    moveSolid(from, trip);
    // a wall on your other side: then the vehicle has to give way
    const stuck = Math.min(room, GRAZE.aside * dt) - (trip.d - from.d) * side;
    if (stuck > 0.01) game.traffic.nudge(vehicle, -side * stuck);
    return;
  }
  const way = Math.sign(along) || -1;
  const ranIntoYou = way * vehicle.dir > 0 && vehicle.owner === null && length - Math.abs(along) < 1;
  if (ranIntoYou)
    vehicle.s = trip.s - way * length; // it stops, you are not pushed into the next one
  else trip.s = vehicle.s + way * length;
  const pace = vehicle.speed * vehicle.dir;
  if (Math.cos(motion.heading) > 0)
    trip.v = Math.max(0, way < 0 ? Math.min(trip.v, pace) : Math.max(trip.v, pace));
  else if (way > 0) trip.v = 0; // riding back towards it
  if (crash) crash.speed = Math.min(crash.speed, trip.v);
  if (way * vehicle.dir > 0) vehicle.speed = Math.min(vehicle.speed, Math.max(0, trip.v * vehicle.dir));
  moveSolid(from, trip);
}

/** After everything has moved: out of every vehicle, not only the one that was hit first. */
function keepOutOfTraffic(dt) {
  if (game.hop?.up > JUMPED_OVER) return;
  for (const vehicle of game.traffic.active) keepApart(vehicle, dt);
}

const DAMAGE = { from: 3.5, full: 24 }; // closing speeds in metres per second
const JUMPED_OVER = 1.6; // metres in the air: everything passes below you
const contact = {};
/** What a hit does to them: dented metal, or a rider on the ground. */
function damage(vehicle, closing, pace) {
  const { trip, traffic, world } = game;
  vehicle.shaken = 1.2;
  if (closing < DAMAGE.from) return;
  const spot = world.at(trip.s, trip.d, contact);
  if (vehicle.bike) {
    const pushed = (vehicle.d - trip.d) * vehicle.dir; // positive: you came from their left
    const side = Math.abs(pushed) > 0.1 ? Math.sign(pushed) : Math.random() < 0.5 ? -1 : 1;
    traffic.knockOver(vehicle, side, (vehicle.speed + pace * vehicle.dir) / 2);
  } else dent(vehicle, spot, (closing - DAMAGE.from) / (DAMAGE.full - DAMAGE.from));
}

function hitTraffic(dt) {
  const { trip, traffic, motion } = game;
  const pace = trip.v * Math.cos(motion.heading); // along the road, negative when you ride back
  const over = game.hop?.up > JUMPED_OVER;
  const event = traffic.update(dt, { ...trip, v: pace, d: over ? -60 : trip.d, heading: motion.heading });
  if (event?.hit) {
    const { vehicle } = event;
    const side = Math.sign(trip.d - vehicle.d) || -1;
    const closing = Math.abs(pace - vehicle.speed * vehicle.dir);
    const depth = inTheWay(vehicle);
    const grazing = depth < GRAZE.share;
    const falls = grazing
      ? closing > GRAZE.throws && depth > GRAZE.deep // the handlebar catches, at speed that throws you
      : closing > CRASH_SPEED.vehicle;
    if (falls && (!grazing || game.hitCooldown <= 0)) {
      damage(vehicle, closing, pace);
      if (!vehicle.fall) vehicle.halt = 5;
      return startCrash('vehicle', side);
    }
    if (game.hitCooldown > 0) return;
    game.hitCooldown = grazing ? 0.7 : 1.4;
    if (closing < 1.5) return;
    damage(vehicle, grazing ? closing * (0.35 + depth) : closing, pace);
    if (!vehicle.fall) sound.horn(vehicle.big);
    const facing = Math.sign(Math.cos(motion.heading)) || 1;
    motion.heading += side * (grazing ? 0.05 : 0.1) * facing; // pushed aside
    if (grazing) {
      const force = clamp(closing / 32) * (0.5 + depth);
      trip.v *= 1 - 0.1 - force * 0.25;
      motion.leanRate += side * facing * force * 2.6; // the bike shakes its head, you hold it
      feelHit(0.2 + force * 0.5, side, { sparks: true });
    } else feelHit(closing / 9 + 0.2, side, { sparks: true });
    say('bump', 2000);
  } else if (event?.honk) {
    sound.horn(event.vehicle.big);
    if (trip.d > 0) say('wrongSide');
  } else if (event?.whoosh && pace > 8) {
    const { dir, speed, big, bike, d } = event.vehicle;
    const closing = Math.abs(pace - speed * dir);
    noteClosePass(event.gap);
    if (event.gap < HEARD_PASSING && closing > 3)
      sound.passBy({
        side: Math.sign((d - trip.d) * Math.cos(motion.heading)) || 1,
        closeness: clamp(1 - event.gap / HEARD_PASSING),
        pace: clamp(closing / 40),
        big,
      });
    if (dir < 0 || trip.v <= speed + 1) return;
    game.boost = clamp(game.boost + NITRO.overtake);
    pulseNitro();
    // a clean overtake earns silence, only a rude one gets a remark
    if (event.gap < TOO_CLOSE && trip.v > speed + 4)
      say(big ? 'cutBig' : bike ? 'cutBike' : 'cut', 2400, game.plan.bike);
  }
}

// ---------- places
function reachPlaces() {
  const { trip, road } = game;
  const place = road.stops.find(
    (stop) => Math.abs(stop.s - trip.s) < 60 && !trip.seen.includes(stop.name) && STORY[stop.name],
  );
  if (place) {
    trip.seen.push(place.name);
    track('place reached', { place: place.name });
    const stamp = STAMPS[place.name] ? ' Yahan ruk ke stamp lagwao!' : '';
    toast(`${place.name}. ${STORY[place.name]}${stamp}`, 5500);
    checkpoint(place.name);
  }
}

function noticeOffRoad(dt, controls) {
  const { trip } = game;
  const distance = Math.abs(trip.d);
  game.offRoad = smooth(HALF - 0.2, EDGE + 0.4, distance);
  game.stuck = distance > HALF && trip.v < 1.5 && controls.throttle ? (game.stuck || 0) + dt : 0;
  game.rumbleTimer = (game.rumbleTimer || 0) - dt;
  if (game.offRoad > 0.5 && trip.v > 4 && game.rumbleTimer < 0) {
    game.rumbleTimer = 0.12;
    rumble(0.25, 110);
  }
}

const REVERSE = { speed: 5.5, turn: 0.55, after: 0.12, start: 1.1 }; // a car has a gear for it
const WALK = { speed: 1.8, turn: 1.3, after: 0.2, start: 0.35 }; // start: seconds to get going
/** Feet on the ground: hold the brake to push the bike backwards, or steer to turn it away from something. */
function walkBike(dt, controls) {
  const { trip, motion } = game;
  game.blocked = Math.max(0, (game.blocked || 0) - dt);
  const isCar = game.bikeSpec.kind === 'car';
  const { speed, turn, after, start } = isCar ? REVERSE : WALK;
  const back = trip.v < 0.05 && held('brake') && !controls.throttle;
  game.standing = back ? (game.standing || 0) + dt : 0;
  if (trip.v < 1 && (back || game.blocked))
    motion.heading = wrapAngle(motion.heading + controls.steer * turn * (isCar && back ? -1 : 1) * dt);
  const pace = (game.walking = speed * clamp((game.standing - after) / start));
  if (isCar && back) motion.steerAngle = lerp(motion.steerAngle, controls.steer * 0.3, damp(dt, 8));
  if (!pace) return;
  const from = { s: trip.s, d: trip.d };
  trip.s -= Math.cos(motion.heading) * pace * dt;
  trip.d -= Math.sin(motion.heading) * pace * dt;
  const { limit } = roadsideLimit(trip.s, Math.sign(trip.d) || 1, Math.abs(trip.d));
  trip.d = clamp(trip.d, -Math.max(limit, Math.abs(from.d)), Math.max(limit, Math.abs(from.d)));
  moveSolid(from, trip);
}

/** With friends the menu cannot stop time, so the bike brakes in a straight line and waits. */
export function waitAtRoadside(dt) {
  const { trip, motion, traffic } = game;
  updateGesture(dt);
  if (game.crash) {
    updateCrash(dt);
    traffic.update(dt, trip, true);
    keepOutOfTraffic(dt);
    return;
  }
  game.leaving = null;
  game.boosting = false;
  game.throttle = 0;
  game.braking = trip.v > 0.1;
  trip.v = Math.max(0, trip.v - 14 * dt);
  const { limit } = roadsideLimit(trip.s, Math.sign(trip.d) || 1, Math.abs(trip.d));
  const furthest = Math.max(limit, Math.abs(trip.d));
  trip.s += Math.cos(motion.heading) * trip.v * dt;
  trip.d = clamp(trip.d + Math.sin(motion.heading) * trip.v * dt, -furthest, furthest);
  for (const part of ['lean', 'steerAngle', 'pitch', 'heave', 'accel', 'brake', 'slip', 'loose'])
    motion[part] *= Math.exp(-dt * 5);
  Object.assign(motion, { leanRate: 0, rpm: lerp(motion.rpm, 1300, damp(dt, 4)), gear: 1 });
  traffic.update(dt, trip); // they see you standing there and go round
  keepOutOfTraffic(dt);
}

const LONGEST_STEP = 1 / 60;
/** Slow frames are split into short steps, so the bike rides the same on every computer. */
export function simulate(dt) {
  const steps = Math.max(1, Math.ceil(dt / LONGEST_STEP - 0.01));
  for (let i = 0; i < steps && game.mode === 'ride'; i++) step(hitPause(dt / steps));
}

function step(dt) {
  if (!game.room) runClock(dt); // in a room it runs in every mode, see together.js
  updateGesture(dt);
  game.hitCooldown -= dt;
  game.lookBack = lerp(game.lookBack, held('back') ? 1 : 0, damp(dt, 8));
  updateFight(dt);
  offerHelp();
  if (game.breakdown) {
    game.boosting = game.braking = false;
    game.throttle = 0;
    return updateBreakdown(dt);
  }
  if (game.crash) {
    game.boosting = false;
    updateCrash(dt);
    game.traffic.update(dt, game.trip, true);
    keepOutOfTraffic(dt);
    return;
  }
  const controls = readControls();
  const waiting = gettingOn(dt);
  if (waiting || waitsForStart())
    Object.assign(controls, { boost: false }, waitsForStart() && { throttle: 0, brake: 1 });
  if (controls.boost && !game.boosting) sound.nitroStart();
  game.boosting = controls.boost;
  game.boost = game.cheats.fast ? 1 : clamp(game.boost + (controls.boost ? -NITRO.use : NITRO.refill) * dt);

  if (!waiting) {
    const { s, d } = game.trip;
    const result = rideBike(dt, controls);
    feelSlide(dt);
    if (game.crash) return;
    scrapeMedian(d);
    hitPothole(s);
    hitRoadside(result);
    if (!game.crash) hitSolid({ s, d });
    if (!game.crash) walkBike(dt, controls);
    rideRough(dt);
    rideFlat(dt);
    followGround(dt);
  }
  if (!game.crash) touchFriends(dt);
  if (!game.crash) hitTraffic(dt);
  keepOutOfTraffic(dt);
  if (!game.crash) watchManners(dt);
  noticeOffRoad(dt, controls);
  noteRide(dt);
  updateNeeds(dt, { throttle: controls.throttle, boosting: controls.boost, offRoad: game.offRoad });
  if (!isRacing()) reachPlaces(); // a race takes you to places you have not ridden to yet

  game.sinceSave += dt;
  if (game.sinceSave > AUTOSAVE_SECONDS && !game.crash) {
    game.sinceSave = 0;
    autosave();
  }
}
