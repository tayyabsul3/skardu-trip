// What a hit does to you: the bike jolts, the camera shakes, dust or sparks fly, and you hear it
import { clamp } from '../model/world.js';
import { game } from '../model/state.js';
import { sound } from '../view/stage.js';
import { rumble } from './input.js';

const PAUSE = 0.08; // seconds the ride almost stands still in a hard hit, so that it is felt
const SHAKE_FADE = 1.6; // per second

/**
 * strength: 0 to 1. side: which way the bike is thrown, right is positive.
 * noise: a crash sound from audio/impacts.js, or null when it is played elsewhere.
 */
export function feelHit(strength, side, { noise = 'bump', sparks = false } = {}) {
  const { motion } = game;
  const force = clamp(strength);
  motion.pitchRate -= force * 2.2; // the nose dives
  motion.heaveRate += force * 1.1;
  motion.leanRate += side * force * 2.4;
  game.trauma = clamp((game.trauma || 0) + 0.25 + force * 0.6);
  if (force > 0.6) game.hitPause = PAUSE;
  game.burst = { amount: Math.round(4 + force * 12), sparks };
  if (noise) sound.crash(noise, 0.35 + force * 0.65);
  rumble(force, 120 + force * 260);
}

/** Slows time for an instant after a hard hit. Returns the time that really passes. */
export function hitPause(dt) {
  game.trauma = Math.max(0, (game.trauma || 0) - SHAKE_FADE * dt);
  if (!(game.hitPause > 0)) return dt;
  game.hitPause -= dt;
  return dt * 0.12;
}
