// Builds whatever the trip is made with: a bike or a car
import { RIDES, rideSpec } from '../../model/garage.js';
import { makeBike } from './bike.js';
import { makeCar } from './playerCar.js';

/** plan: { bike, tint, pack, tuned }, the part of a plan that a friend's game sends too. */
export function makeRide({ bike, tint, pack, tuned }, { bare } = {}) {
  const { id, kind } = rideSpec({ bike });
  return kind === 'car' ? makeCar(id, tint || '#e8e8e4', { tuned }) : makeBike(id, tint, pack, bare);
}
export const isCar = (id) => RIDES[id]?.kind === 'car';
