// What each part of the route looks like: the rough streets of Pindi, GT Road, the plains bazaars, the factories,
// the hill towns, the high desert
import { WIDE, lerp, rng, smooth } from './world.js';

/** Street style of every town, and how closely the buildings stand (0-1). */
const TOWNS = {
  'Chakri Road': ['society', 0.95],
  'Qasim Base': ['cantt', 1],
  Saddar: ['city', 1],
  Tarnol: ['bazaar', 0.85],
  Taxila: ['bazaar', 1],
  'Hasan Abdal': ['industrial', 0.92],
  Haripur: ['workshops', 0.85],
  Havelian: ['hill', 0.75],
  Abbottabad: ['hill', 0.95],
  Mansehra: ['hill', 0.95],
  Balakot: ['hill', 0.7],
  Battagram: ['hill', 0.7],
  Besham: ['hill', 0.75],
  Kaghan: ['resort', 0.65],
  Naran: ['resort', 0.95],
  Dasu: ['desert', 0.7],
  Chilas: ['desert', 0.85],
  'Raikot Bridge': ['desert', 0.4],
  Jaglot: ['desert', 0.7],
  Astak: ['balti', 0.45],
  Kachura: ['balti', 0.55],
  Skardu: ['balti', 0.95],
};

/** Chances of each building in a street. The names are functions in townBuildings.js. */
const STREETS = {
  society: {
    front: {
      rawShops: 5,
      shacks: 1.6,
      scaffoldPlaza: 1.3,
      shell: 1.6,
      adWall: 1.6,
      rubbishPlot: 1.4,
      bazaarBlock: 1.5,
      propertyOffice: 0.9,
      kothi: 0.7,
    },
    back: ['flats', 0.35],
    people: 0.55,
  },
  mohalla: {
    front: { rawShops: 5, shacks: 3.4, bazaarBlock: 2, adWall: 1, rubbishPlot: 1.1 },
    back: ['flats', 0.75],
    people: 0.8,
  },
  gtroad: {
    front: {
      rawShops: 3,
      workshop: 2.2,
      adWall: 2.6,
      shell: 1.2,
      emptyPlot: 1.4,
      rubbishPlot: 0.8,
      factory: 0.5,
    },
    back: null,
    people: 0.2,
  },
  cantt: { front: { canttWall: 5, bungalow: 3, bazaarBlock: 1.4 }, back: null, bunting: 0, people: 0.22 },
  city: {
    front: { darkPlaza: 4.5, bazaarBlock: 4, plaza: 0.8 },
    back: ['flats', 0.85],
    people: 0.7,
    lanes: ['bazaarBlock', 'flats'],
  },
  bazaar: {
    front: { bazaarBlock: 7, stoneCraft: 3.2, workshop: 0.8 },
    back: ['flats', 0.9],
    bunting: 0.12,
    people: 1,
  },
  industrial: { front: { factory: 5, workshop: 3, bazaarBlock: 1.2 }, back: null, bunting: 0, people: 0.3 },
  workshops: { front: { bazaarBlock: 5, workshop: 3, factory: 1.4 }, back: ['flats', 0.45], people: 0.45 },
  hill: { front: { hillShops: 5, hillHouse: 3 }, back: ['hillHouse', 0.7], bunting: 0.15, people: 0.4 },
  resort: {
    front: { hotel: 5, stalls: 3, hillShops: 1 },
    back: ['hillHouse', 0.45],
    bunting: 0.4,
    people: 0.7,
  },
  desert: { front: { mudShops: 5, stoneHouse: 3 }, back: ['stoneHouse', 0.4], bunting: 0, people: 0.35 },
  balti: { front: { woodShops: 5, baltiHouse: 4 }, back: ['baltiHouse', 0.5], bunting: 0.3, people: 0.45 },
};

/** Painted shop boards that fit each style: indexes into BOARDS in signs.js. */
const BOARD_SETS = {
  society: [0, 2, 4, 5, 32, 34, 35, 38],
  mohalla: [0, 2, 3, 4, 5, 6, 7, 34],
  gtroad: [3, 6, 7, 9, 12, 14, 15, 34],
  cantt: [0, 2, 5, 7, 35, 38],
  city: [0, 1, 2, 3, 4, 5, 6, 7, 35, 37],
  bazaar: [0, 1, 2, 3, 5, 7, 8, 9, 39],
  industrial: [10, 11, 12, 13, 14, 15],
  workshops: [0, 3, 6, 10, 14, 15, 5],
  hill: [0, 1, 2, 5, 7, 16, 17, 18],
  resort: [16, 17, 18, 19, 20, 21, 22],
  desert: [2, 5, 7, 23, 24, 25],
  balti: [18, 21, 26, 27, 28, 29, 30, 31],
};

/** What the photos of one real town show: its own mix of buildings, on top of its style. */
const LOCAL = {
  'Chakri Road': {
    front: {
      bandPlaza: 3,
      finPlaza: 1.6,
      rawShops: 3,
      bazaarBlock: 1.4,
      shell: 1.2,
      scaffoldPlaza: 0.8,
      adWall: 0.8,
      rubbishPlot: 0.7,
      propertyOffice: 0.9,
      kothi: 0.7,
    },
  },
  Saddar: {
    front: { colonialBlock: 4, arcade: 3, darkPlaza: 2.4, bazaarBlock: 1.6, plaza: 0.5 },
    lanes: ['bazaarBlock', 'flats', 'signTower', 'jharokaHouse'],
  },
  Tarnol: { front: { chipShop: 3, bazaarBlock: 2.5, workshop: 2.5, rawFrame: 1 } },
  Taxila: { front: { chipShop: 5, stoneCraft: 3, bazaarBlock: 2.4, signTower: 1 } },
  'Hasan Abdal': {
    front: { jharokaHouse: 4, serai: 1.4, chipShop: 3, bazaarBlock: 2, workshop: 1 },
    back: ['flats', 0.5],
    people: 0.7,
    boards: [0, 2, 5, 7, 15, 35, 41, 42],
  },
  Haripur: {
    front: { signTower: 5, chipShop: 2, bazaarBlock: 2, workshop: 1.2 },
    back: ['flats', 0.8],
    people: 0.8,
    boards: [0, 3, 5, 6, 14, 15, 42, 47],
  },
  Havelian: {
    front: { signTower: 3, finPlaza: 1.4, brickTinShop: 2.4, hillShops: 1.5 },
    boards: [0, 1, 2, 4, 5, 7, 42, 47],
  },
  Abbottabad: {
    front: { brickTinShop: 5, gableFront: 2.4, signTower: 2, ornateBlock: 0.8 },
    people: 0.8,
    boards: [0, 1, 2, 4, 5, 7, 18, 42, 45],
  },
  Mansehra: {
    front: { ornateBlock: 4, brickTinShop: 3, signTower: 2.4, finPlaza: 0.8 },
    people: 0.8,
    boards: [0, 1, 2, 4, 5, 41, 42, 47],
  },
  Balakot: {
    front: { pillarHotel: 4, hillShops: 3, gableFront: 1.4, hillHouse: 1.4 },
    boards: [7, 16, 17, 19, 21, 22, 40, 45],
  },
  Battagram: {
    front: { hillShops: 3, brickTinShop: 2, rawFrame: 2.4, slabStalls: 1.4 },
    boards: [2, 5, 7, 40, 41, 47],
  },
  Besham: {
    front: { slabStalls: 5, rawFrame: 2.4, hillShops: 1.4 },
    people: 0.7,
    boards: [1, 2, 7, 17, 40, 41, 47],
  },
  Kaghan: {
    front: { aframes: 3, pagodaHotel: 2.6, timberLodge: 2, stalls: 1.4, signShops: 1 },
    back: null,
    boards: [16, 17, 19, 21, 22, 44, 45],
  },
  Naran: {
    front: { chaletHotel: 5, signShops: 4, timberLodge: 1.4, pagodaHotel: 0.8, stalls: 1 },
    boards: [16, 17, 18, 19, 20, 21, 22, 45, 46, 47],
  },
  Dasu: { front: { rawFrame: 4, stoneHouse: 3, slabStalls: 2 }, boards: [2, 7, 25, 40, 41] },
  Chilas: {
    front: { rawFrame: 6, mudShops: 2.4, slabStalls: 1.6 },
    people: 0.6,
    boards: [2, 5, 7, 23, 24, 25, 41, 47],
  },
  'Raikot Bridge': { front: { mudShops: 4, stoneHouse: 2 }, boards: [20, 23, 46, 47] },
  Jaglot: { front: { mudShops: 4, rawFrame: 3, lowArcade: 1.4 }, boards: [2, 7, 23, 24, 25, 47] },
  Astak: {
    front: { motel: 3, hutRow: 3, redLodge: 1.6, baltiHouse: 1.6 },
    back: null,
    boards: [21, 22, 31, 44, 45],
  },
  Kachura: {
    front: { redLodge: 5, hutRow: 2, woodShops: 2, baltiHouse: 2 },
    boards: [18, 21, 27, 28, 31, 44],
  },
  Skardu: {
    front: { lowArcade: 6, woodShops: 2, bazaarBlock: 0.8, rawFrame: 0.8, baltiHouse: 0.8 },
    people: 0.7,
  },
};

/** The street of a region: { front, back, bunting, people, boards, lanes }. */
export const localStreet = ({ name, style }) => ({
  ...STREETS[style],
  boards: BOARD_SETS[style],
  ...LOCAL[name],
});

/** Parts of the first stretch that are not towns: [style, closeness, position on the road]. */
function betweenTowns({ marks, towns }) {
  if (!marks) return [];
  const [tarnol, taxila, hasanAbdal] = ['Tarnol', 'Taxila', 'Hasan Abdal'].map(
    (name) => towns.find((town) => town.n === name).i,
  );
  return [
    ['mohalla', 1, marks.dhamial - 64],
    ['mohalla', 1, marks.saddar - 52],
    ['gtroad', 0.6, marks.gt + 160],
    ['gtroad', 0.6, tarnol - 220],
    ['gtroad', 0.6, tarnol + 220],
    ['gtroad', 0.6, taxila - 180],
    ['gtroad', 0.6, taxila + 180],
    ['gtroad', 0.6, hasanAbdal - 180],
  ];
}

/** Style of the nearest town for any point on the road: { name, style, closeness }. */
export function regionAt(world, distance) {
  if (!world.regions) {
    world.regions = world.r.towns
      .filter((town) => TOWNS[town.n])
      .map((town) => ({
        s: town.i * world.step,
        name: town.n,
        style: TOWNS[town.n][0],
        closeness: TOWNS[town.n][1],
      }));
    for (const [style, closeness, i] of betweenTowns(world.r))
      world.regions.push({ s: i * world.step, name: style, style, closeness });
  }
  let best = world.regions[0];
  for (const region of world.regions)
    if (Math.abs(region.s - distance) < Math.abs(best.s - distance)) best = region;
  return best;
}

/** 0 good tarmac, 1 broken. Pindi's streets are bad, GT Road past Islamabad is good, Taxila is cracked. */
export function roadDamage(world, distance) {
  const { marks, towns } = world.r;
  const i = distance / world.step;
  if (!marks || i > marks.end + 40) return 0;
  world.taxila ??= towns.find((town) => town.n === 'Taxila').i;
  const pindi = lerp(
    lerp(1, 0.5, smooth(marks.saddar - 12, marks.saddar + 12, i)),
    0.13,
    smooth(marks.gt, marks.gt + 50, i),
  );
  const cracked = 0.24 * (1 - smooth(40, 140, Math.abs(i - world.taxila)));
  return (pindi + cracked) * (1 - smooth(marks.end, marks.end + 40, i));
}

/** How grey and dusty a place is: 1 in Pindi, less along GT Road, 0 once the hills begin. */
export function gritAt(world, distance) {
  const { marks } = world.r;
  if (!marks) return 0;
  const i = distance / world.step;
  return lerp(1, 0.55, smooth(marks.gt, marks.tarnol, i)) * (1 - smooth(marks.end, marks.end + 300, i));
}

const MEDIAN_RUN = 640; // units of barrier between two openings
const MEDIAN_OPENING = 60;
/** True where the concrete barrier stands in the middle of GT Road. */
export function medianAt(world, distance) {
  const { marks, bridges } = world.r;
  if (!marks || distance < (marks.gt + 12) * world.step || distance > (marks.end - 50) * world.step)
    return false;
  if (distance % MEDIAN_RUN < MEDIAN_OPENING) return false;
  return !bridges.some(([i, half]) => Math.abs(i * world.step - distance) < half + 10);
}

/** Pick a key from { name: chance }. */
export function weighted(R, chances) {
  const entries = Object.entries(chances);
  let left = R() * entries.reduce((sum, [, chance]) => sum + chance, 0);
  for (const [name, chance] of entries) if ((left -= chance) <= 0) return name;
  return entries[0][0];
}

/** Rows of trees beside the road, used by the terrain worker. Returns null or { type, gap, chance }. */
export function avenueAt(world, distance) {
  const { style } = regionAt(world, distance);
  if (style === 'balti') return { type: 1, gap: 8, chance: 0.8 };
  if (style === 'gtroad') return { type: 2, gap: 8, chance: 0.72, size: 1.3 };
  if (style === 'cantt') return { type: 2, gap: 8, chance: 0.8 };
  if (['society', 'mohalla', 'city', 'bazaar', 'industrial', 'workshops'].includes(style))
    return { type: 2, gap: 16, chance: 0.5 };
  if (style === 'desert') {
    // green villages between long bare stretches
    const oasis = rng(Math.floor(distance / 900) * 31 + 7)() < 0.3;
    return oasis ? { type: 1, gap: 8, chance: 0.7 } : null;
  }
  return null;
}

/** The avenue tree at one road point, or null: { type, style, x, z, y, size, turn, tint }. */
export function avenueTree(world, i, side) {
  if (world.town[i] > 0.1 || world.pad[i] > 0) return null;
  const distance = i * world.step;
  const avenue = avenueAt(world, distance);
  if (!avenue || distance % avenue.gap) return null;
  const R = rng(i * 7 + side);
  if (R() > avenue.chance) return null;
  const { x, y, z } = world.at(distance + (R() - 0.5) * 2, side * (9.2 + WIDE + R() * 1.4));
  const river = world.river(x, z);
  if (river && river.d < river.rw + 4) return null;
  const size = (0.85 + R() * 0.45) * (avenue.size || 1);
  return {
    type: avenue.type,
    style: regionAt(world, distance).style,
    x,
    y,
    z,
    size,
    turn: R() * 6.283,
    tint: R(),
  };
}
