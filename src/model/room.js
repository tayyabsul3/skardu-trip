// How much room a bike needs beside, in front of and behind something else on the road
/**
 * Your own vehicle, in metres from its middle: half its width, half its length, and how far rider and bike reach when
 * they lie there. Set for each ride by takeSize() in garage.js.
 */
export const BIKE_SIZE = { half: 0.36, length: 0.96, lying: 0.7 };

/**
 * How close the middle of the bike may come to the middle of a vehicle or parked car: reach sideways, length along the
 * road. Turned across the road the bike is long sideways.
 */
export function roomFor({ halfWidth, length }, { heading = 0, down = false } = {}) {
  const [ahead, aside] = [Math.abs(Math.cos(heading)), Math.abs(Math.sin(heading))];
  const half = down ? BIKE_SIZE.lying : BIKE_SIZE.half;
  return {
    reach: halfWidth + Math.max(half, half * ahead + BIKE_SIZE.length * aside),
    length: length / 2 + Math.max(half, half * aside + BIKE_SIZE.length * ahead),
  };
}
