// The small shops you can walk into, and where they stand: every town has a row of them, every dhaba one or two
import { WIDE, rng, smooth } from './world.js';

/** sign: board colour, line on it in English and in Urdu. From here the front wall is `FRONT` from the old road edge. */
export const SHOP_KINDS = {
  workshop: { name: 'Ustad Workshop', urdu: 'استاد پنکچر شاپ', color: '#b3261c' },
  store: { name: 'General Store', urdu: 'جنرل سٹور', color: '#14663c' },
  fruit: { name: 'Fruit Shop', urdu: 'تازہ پھل', color: '#c96a12' },
  tandoor: { name: 'Tandoor', urdu: 'نان کباب', color: '#7a2320' },
  barber: { name: 'Hamam', urdu: 'حمام و ہیئر کٹنگ', color: '#1d4f8c' },
  wool: { name: 'Shawl House', urdu: 'شال و پکول', color: '#5b2a6b' },
};
const ORDER = ['workshop', 'store', 'fruit', 'tandoor', 'barber'];
const COLD = 1400; // metres: higher up, warm clothes are sold
const HALF_ROOM = 5; // metres along the road
const STEP = 6;

const howMany = (stop) => (stop.type !== 'town' ? 1 : stop.sz >= 0.6 ? 5 : 3);
/** How sharp the bend and how steep the hillside may be. Mountain villages have nothing flatter. */
const GROUND = [
  { bend: 1 / 75, hill: 9 },
  { bend: 1 / 40, hill: 20 },
];

/** Chooses the spots and levels the ground there. Call it before the ground is built. */
export function placeShops(world, { stops, sideStreets, landmarks }) {
  const shops = [];
  const near = (s, list, room) => list.some((other) => Math.abs(other.s - s) < room(other) + HALF_ROOM);
  const isFree = (s, { bend, hill }) => {
    const spot = world.at(s, -13 - WIDE);
    const river = world.river(spot.x, spot.z);
    return (
      s > 60 &&
      s < world.len - 60 &&
      [-8, 0, 8].every((along) => Math.abs(world.at(s + along).curv) < bend) &&
      !(river && river.d < river.rw + 8) &&
      Math.abs(world.natural(spot.x, spot.z) - world.at(s).y) < hill &&
      !near(s, stops, (stop) => (stop.type === 'fuel' ? 22 : stop.type === 'view' ? 24 : 15)) &&
      !near(s, shops, () => HALF_ROOM) &&
      !near(
        s,
        sideStreets.filter((street) => street.side < 0),
        (street) => street.half + 2,
      ) &&
      !near(
        s,
        landmarks.filter((site) => site.half && site.side < 0),
        (site) => site.half,
      ) &&
      !world.r.bridges.some((bridge) => Math.abs(bridge[0] * world.step - s) < bridge[1] + 14)
    );
  };
  stops.forEach((stop, number) => {
    const R = rng(number * 91 + 3);
    const wanted = howMany(stop);
    const kinds = ORDER.slice();
    if (stop.type === 'view') kinds.unshift(stop.el > COLD ? 'wool' : 'fruit');
    else if (stop.type !== 'town') kinds.unshift(['workshop', 'store', 'fruit'][number % 3]);
    else if (stop.el > COLD) kinds.splice(1, 0, 'wool');
    let found = 0;
    // after the place itself first, so that you see it, slow down and still have them ahead of you
    for (const ground of GROUND)
      for (const way of [1, -1])
        for (let away = 20; away < 260 && found < wanted; away += STEP) {
          const s = stop.s + way * away;
          if (!isFree(s, ground)) continue;
          const kind = kinds[found++];
          const { km, el } = world.at(s);
          const name = `${SHOP_KINDS[kind].name}, ${stop.type === 'town' ? stop.name : 'roadside'}`;
          shops.push({ type: 'shop', kind, name, place: stop.name, s, km, el, sz: 0.1, look: R() });
        }
  });
  for (const { s } of shops)
    for (let i = -5; i <= 5; i++) {
      const j = Math.round(s / world.step) + i;
      if (world.flat[j] === undefined) continue;
      world.flat[j] = Math.max(world.flat[j], (17 + WIDE) * (1 - smooth(2, 5, Math.abs(i))));
      if (Math.abs(i) < 2) world.pad[j] = Math.max(world.pad[j], 16 + WIDE);
    }
  return shops.sort((a, b) => a.s - b.s);
}
