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
