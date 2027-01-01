// Short rider animations started by an action: drink, eat, wave, horn...
import { game } from '../model/state.js';

/** Length of each animation in seconds. The poses themselves live in vehicles/rider.js. */
export const GESTURES = {
  ...{ chai: 7.6, snack: 4.5, wave: 1.9, flag: 3.6, horn: 0.5, lights: 0.45, peace: 1e9, call: 3.1 },
  ...{ kickL: 0.62, kickR: 0.62, stickL: 0.95, stickR: 0.95 },
};

export function playAction(name) {
  game.gesture = { name, time: 0, length: GESTURES[name] };
}

export function updateGesture(dt) {
  const { gesture } = game;
  if (!gesture) return;
  gesture.time += dt;
  if (gesture.time > gesture.length) game.gesture = null;
}
