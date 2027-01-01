// Riding off the tarmac: stones and ruts kick the bike about, and it never quite holds its line
import { smooth } from '../model/world.js';
import { game } from '../model/state.js';
import { sound } from '../view/stage.js';
import { rumble } from './input.js';

let untilNext = 0; // units of ground to the next stone or rut

export function rideRough(dt) {
  const { trip, motion, offRoad } = game;
  if (!(offRoad > 0.35) || trip.v < 1.5) return;
  untilNext -= trip.v * dt;
  if (untilNext > 0) return;
  untilNext = 3 + Math.random() * 9;
  const force = (0.25 + Math.random() ** 2 * 0.75) * smooth(1, 15, trip.v) * offRoad;
  const side = Math.random() < 0.5 ? -1 : 1;
  motion.heaveRate += force * 1.5;
  motion.pitchRate += (Math.random() < 0.6 ? 1 : -1) * force * 1.5;
  motion.leanRate += side * force * 0.9;
  motion.heading += side * force * 0.022;
  trip.v *= 1 - force * 0.03;
  game.trauma = Math.min(0.5, (game.trauma || 0) + force * 0.22);
  sound.knock(force);
  rumble(force * 0.5, 80);
}

const FALL = 9.8;
const LEAP = 9; // upward speed of a jump, with the cheat
const HARD_LANDING = 1.6; // units per second into the ground
/**
 * Over a crest the ground can drop away faster than the bike falls: then it flies for a moment and lands.
 * game.hop: { up: height above the ground, speed: upward speed }
 */
export function followGround(dt) {
  const { trip, motion } = game;
  const hop = (game.hop ||= { up: 0, speed: 0 });
  const ground = (game.slope || 0) * trip.v; // how fast the ground rises under the bike
  const speed = game.leap ? ground + LEAP : hop.speed - FALL * dt;
  game.leap = false;
  const up = hop.up + (speed - ground) * dt;
  if (up > 0.004 && trip.v > 5) {
    Object.assign(hop, { up: Math.min(up, game.cheats.jump ? 12 : 2.5), speed });
    return;
  }
  const hit = hop.up > 0.03 ? ground - speed : 0;
  Object.assign(hop, { up: 0, speed: ground });
  if (hit < HARD_LANDING) return;
  const force = Math.min(1, hit / 7);
  motion.heaveRate -= force * 3;
  motion.pitchRate -= force * 1.2;
  game.trauma = Math.min(0.6, (game.trauma || 0) + force * 0.4);
  sound.thump(force);
  rumble(force, 160);
}
