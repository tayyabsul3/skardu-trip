// Changing to another bike or car in the middle of a trip. The place, the clock, your bags and your job stay
import { track } from '../analytics.js';
import { rideSpec, takeSize } from '../model/garage.js';
import { newMotion } from '../model/ride.js';
import { game } from '../model/state.js';
import { makeRide } from '../view/vehicles/ride.js';
import { applySettings, scene, sound } from '../view/stage.js';
import { seatPassenger } from './jobs.js';
import { isRacing } from './race.js';
import { autosave } from './saving.js';

/** Why you cannot change right now, or an empty text. */
export function cannotChange() {
  const { trip, crash, breakdown, rope } = game;
  if (crash) return 'Get up first';
  if (trip.flat || breakdown) return 'Fix the puncture first';
  if (isRacing()) return 'Not during a race';
  if (trip.job?.kind === 'sprint') return 'Not during the time trial';
  if (rope) return 'Untie the tow rope first';
  return '';
}

/** choice: { bike, tint, tuned }. Call it while the menu is open. Returns the name of the new ride. */
export function changeRide({ bike, tint, tuned }) {
  const { plan, trip, motion, bikeSpec: old, bike: before } = game;
  Object.assign(plan, { bike, tint, tuned });
  const spec = rideSpec(plan);
  game.bikeSpec = spec;
  takeSize(spec);
  sound.setEngine(spec.engine);
  // as full as the old one was, so that changing neither fills the tank nor empties it
  trip.fuel = (trip.fuel / old.tank) * spec.tank;
  trip.v = 0;
  Object.assign(motion, newMotion(), { heading: motion.heading });

  scene.remove(before.root);
  before.root.traverse((part) => part.geometry?.dispose());
  game.bike = makeRide(plan);
  scene.add(game.bike.root);
  seatPassenger();
  game.cameraCut = true;
  game.room?.changeRide({ bike, tint, tuned: !!tuned });
  applySettings('ride'); // shadows of the new model, and one picture behind the menu
  autosave();
  track('vehicle changed', { bike, tuned: !!tuned });
  return spec.name;
}
