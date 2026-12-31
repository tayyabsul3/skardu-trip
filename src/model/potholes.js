// Holes in the broken roads of Rawalpindi. Everyone riding together gets the same ones, because the
// position along the road decides them. The road draws them and the bike feels them
import { HALF, clamp, rng } from './world.js';
import { roadDamage } from './regions.js';

const CELL = 9; // units of road looked at together
const LEAST_DAMAGE = 0.3;

/** Holes in one cell of road: [{ s, d, radius }] */
function holesIn(world, cell) {
  const damage = roadDamage(world, cell * CELL);
  if (damage < LEAST_DAMAGE || cell * CELL < 80) return [];
  const R = rng(cell * 9241 + 17);
  const holes = [];
  while (holes.length < 3 && R() < damage * 0.62)
    holes.push({
      s: (cell + R()) * CELL,
      d: (R() * 2 - 1) * (HALF - 1),
      radius: 0.35 + R() * R() * 0.85,
    });
  return holes;
}

export function* potholesBetween(world, start, end) {
  for (let cell = Math.floor(start / CELL); cell * CELL < end; cell++)
    for (const hole of holesIn(world, cell)) if (hole.s >= start && hole.s < end) yield hole;
}

/** How hard the wheel drops between two points of the road: 0 (missed every hole) to 1. */
export function potholeHit(world, from, to, d) {
  let worst = 0;
  for (const { d: middle, radius } of potholesBetween(world, from, to))
    if (Math.abs(middle - d) < radius) worst = Math.max(worst, clamp(0.35 + radius * 0.6));
  return worst;
}
