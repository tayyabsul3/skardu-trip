// The game clock. In a room it belongs to everyone, so only sleeping together can skip time
import { smooth } from '../model/world.js';
import { CLOCK_SPEED, game } from '../model/state.js';

export function addHours(hours) {
  const { trip } = game;
  trip.hour += hours;
  while (trip.hour >= 24) {
    trip.hour -= 24;
    trip.day++;
  }
  while (trip.hour < 0) {
    trip.hour += 24;
    trip.day--;
  }
}
/** Time spent on a meal, a repair or a nap. Friends would not have spent it, so in a room it is free. */
export function passHours(hours) {
  if (!game.room) addHours(hours);
}
export const hoursUntil = (hour) => (hour - game.trip.hour + 24) % 24 || 24;

/** Dawn and dusk pass at half speed, so the sky has time to change. */
const clockPace = () => 1 - 0.5 * smooth(-15, -11, game.weather.sunEl) * smooth(12, 7, game.weather.sunEl);
export const runClock = (dt) => addHours((dt * CLOCK_SPEED * clockPace()) / 3600);

/** Fade to black, change something, fade back in. */
export function fadeThrough(change) {
  game.fadeTarget = 1;
  setTimeout(() => {
    try {
      change();
    } finally {
      game.fadeTarget = 0; // never leave the screen black
    }
  }, 900);
}
