// Falling off and getting back up
import { clamp, LANE } from '../model/world.js';
import { newMotion } from '../model/ride.js';
import { game, orbit } from '../model/state.js';
import { post, sound } from '../view/stage.js';
import { toast } from '../view/ui/hud.js';
import { fadeThrough, passHours } from './time.js';
import { feelHit } from './impact.js';
import { roadsideLimit } from './offroad.js';
import { moveSolid } from './collide.js';
import { say } from './chatter.js';

/**
 * Speed into something (world units per second) above which you fall: about 46 km/h. Slower than that the bike just
 * stops. For railings and things you only brush against this is the sideways part of your speed.
 */
export const CRASH_SPEED = { wall: 12, vehicle: 18, obstacle: 18, brush: 13 };
const LIE_STILL = 3.4; // seconds until the rider is standing again
const CAR_STILL = 2.1; // a car only has to be straightened out
const SHOUT_AFTER = 1.1; // seconds until the driver you hit finds words
/** Share of your speed the bike keeps sliding with. */
const SLIDES = { vehicle: 0.45, wall: 0.6, fight: 0.65, slide: 0.85 };
const SOFT = ['tree', 'animal', 'stall'];
const MESSAGES = {
  wall: 'Deewar apni jagah pe thi, jani. Aap nahi the.',
  vehicle: 'Hadi pasli salamat? Chalo, kick maaro!',
  tree: 'Darakht 1, aap 0.',
  rock: 'Pathar ne panga jeet liya.',
  pole: 'WAPDA ka khamba tha, yaar!',
  stall: 'Rehri wale chacha ka hisaab baaqi hai.',
  slide: 'Mor pe raftaar zyada thi, tyre nikal gaya. Aahista, jani.',
  fight: 'Utho jani, badla lena hai!',
  animal: 'Bakri ne bhi side nahi di.',
};

const CAR_MESSAGES = {
  wall: 'Bumper gaya. Denting wala khush ho jayega.',
  vehicle: 'Thok diya! Insurance thi na, jani?',
  tree: 'Darakht 1, gaari 0.',
  rock: 'Pathar ne bonnet khol diya.',
  pole: 'WAPDA ka khamba tha, yaar!',
  stall: 'Rehri wale chacha ka hisaab baaqi hai.',
  fight: 'Gaari ghoom gayi. Seedhi karo, badla lena hai!',
  animal: 'Bakri ne bhi side nahi di.',
};

export function startCrash(kind, side = Math.random() < 0.5 ? -1 : 1) {
  if (game.crash) return;
  const { trip, motion } = game;
  if (game.cheats.iron) {
    trip.v *= 0.6;
    return feelHit(0.8, side, { noise: 'bump', sparks: true });
  }
  trip.stats.falls++;
  game.crash = {
    kind,
    side,
    time: 0,
    impact: trip.v,
    speed: trip.v * (SLIDES[kind] ?? 0.2),
    heading: motion.heading,
    recovering: false,
  };
  game.gesture = null;
  const soft = SOFT.includes(kind) || kind === 'slide';
  feelHit(kind === 'slide' ? 0.6 : 1, side, { noise: null, sparks: !soft || kind === 'slide' });
  sound.crash(kind === 'vehicle' ? kind : soft ? 'soft' : 'hard', clamp(trip.v / 20, 0.55, 1));
}

/** Bike and rider slide to a stop, the rider gets up and picks the bike up where it lies. */
export function updateCrash(dt) {
  const { crash, trip } = game;
  if (crash.kind === 'vehicle' && crash.time < SHOUT_AFTER && crash.time + dt >= SHOUT_AFTER)
    say('crash', 2300);
  crash.time += dt;
  crash.speed = Math.max(0, crash.speed - 8.5 * dt);
  trip.v = crash.speed;
  const from = { s: trip.s, d: trip.d };
  trip.s = clamp(trip.s + Math.cos(crash.heading) * crash.speed * dt, 20, game.world.len - 20);
  trip.d += Math.sin(crash.heading) * crash.speed * dt;
  const { limit } = roadsideLimit(trip.s, Math.sign(trip.d) || 1, Math.abs(trip.d));
  const furthest = Math.max(limit, Math.abs(from.d)); // never pulled back towards the road
  trip.d = clamp(trip.d, -furthest, furthest);
  if (moveSolid(from, trip)) crash.speed *= 0.3;
  if (crash.time > (game.bike.isCar ? CAR_STILL : LIE_STILL) && !crash.recovering) {
    crash.recovering = true;
    const { kind } = crash;
    fadeThrough(() => {
      if (!game.crash) return;
      trip.fatigue = clamp(trip.fatigue + 0.05);
      passHours(0.15);
      getBackOn(trip.d, crash.heading);
      const words = game.bike.isCar ? CAR_MESSAGES : MESSAGES;
      toast(words[kind] || 'Kapray jhaaro, scene on hai.', 3000);
    });
  }
}

function getBackOn(d, heading) {
  const { trip, traffic } = game;
  game.crash = null;
  game.stuck = 0;
  game.hitCooldown = 1.5;
  trip.d = d;
  trip.v = 0;
  game.motion = Object.assign(newMotion(), { heading });
  game.cameraCut = true;
  Object.assign(orbit, { yaw: 0, pitch: 0 });
  post.sp.cut = true;
  traffic.clearAround(trip, 30);
}

/** The use key: picks the bike up after a fall, or brings a stuck bike back to its lane. */
export function getUnstuck() {
  if (game.leaving || game.crash?.recovering) return;
  if (game.crash && game.crash.time < 0.8) return;
  game.fade = 1;
  if (game.crash) getBackOn(game.trip.d, game.crash.heading);
  else getBackOn(-LANE, 0);
}
