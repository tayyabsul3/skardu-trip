// What you feel when the tyres let go: noise, rumble, spray or smoke, and a fall when you ask too much for too long
import { HALF, lerp } from '../model/world.js';
import { U } from '../view/engine/gfx.js';
import { damp, game, now } from '../model/state.js';
import { toast } from '../view/ui/hud.js';
import { startCrash } from './crash.js';
import { rumble } from './input.js';

const FELT = 0.2; // share of a full slide from which you hear and feel it
const REMIND = 40; // seconds between two hints
let hintAt = -REMIND;
let rumbleIn = 0;

/** 0 on dry tarmac, 1 on a soaked or snowy road. */
export const slickness = () => Math.max(U.uWet.value * 0.9, U.uSnow.value);

export function feelSlide(dt) {
  const { motion, trip } = game;
  if (motion.lowSide) {
    const side = motion.lowSide;
    Object.assign(motion, { lowSide: 0, loose: 0, slideTime: 0 });
    return startCrash('slide', side);
  }
  const amount = Math.abs(motion.loose);
  const onTarmac = Math.abs(trip.d) < HALF;
  const loud = amount > FELT && onTarmac ? amount * (1 - slickness() * 0.55) : 0;
  game.skid = lerp(game.skid || 0, loud, damp(dt, 14));
  if (amount < FELT) return;
  game.trauma = Math.max(game.trauma || 0, amount * 0.32);
  rumbleIn -= dt;
  if (rumbleIn < 0) {
    rumbleIn = 0.1;
    rumble(amount * 0.5, 110);
  }
  if (amount > 0.55 && now() - hintAt > REMIND) {
    hintAt = now();
    toast(
      slickness() > 0.4
        ? 'Sarak geeli hai, tyre phisal raha hai! Handle dheela karo, aahista.'
        : 'Tyre phisla! Handle dheela karo, brake chhor do.',
      2600,
    );
  }
}
