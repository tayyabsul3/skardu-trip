// Collects stamps and numbers during the ride. They are shown on the card at the end
import { STAMPS } from '../model/journal.js';
import { HALF } from '../model/world.js';
import { $, SPEED_TO_KMH, game, keys } from '../model/state.js';
import { sound } from '../view/stage.js';
import { stampPicture } from '../view/ui/endCard.js';
import { slideHere } from './landslides.js';

const SHOWN = 4200;

export function giveStamp(place) {
  const { trip } = game;
  if (!STAMPS[place] || trip.stamps[place]) return;
  trip.stamps[place] = trip.day;
  const mark = $('#stamp');
  mark.innerHTML = stampPicture(place, trip.day);
  mark.classList.remove('on');
  void mark.offsetWidth; // restarts the animation
  mark.classList.add('on');
  setTimeout(() => {
    sound.thump(0.6);
    sound.shutter();
  }, 380);
  setTimeout(() => mark.classList.remove('on'), SHOWN);
}

/** Every step of the ride. */
export function noteRide(dt) {
  const { trip } = game;
  const { stats } = trip;
  stats.topSpeed = Math.max(stats.topSpeed, trip.v * SPEED_TO_KMH);
  if (Math.abs(trip.d) > HALF + 0.5) stats.offRoad += trip.v * dt;
  if (keys.use && trip.v < 1 && slideHere()) stats.rocks += dt;
}

export function noteClosePass(gap) {
  const { stats } = game.trip;
  stats.closest = Math.min(stats.closest ?? 99, Math.max(0, gap));
}
