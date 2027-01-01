// Shared world maths: real DEM + real road + real rivers -> height at any point.
// Used by both the main thread and the terrain worker.

/** The same direction, written between -PI and PI. */
export const wrapAngle = (angle) => Math.atan2(Math.sin(angle), Math.cos(angle));
export const clamp = (value, min = 0, max = 1) => (value < min ? min : value > max ? max : value);
export const lerp = (from, to, t) => from + (to - from) * t;
export const smooth = (from, to, value) => {
  const t = clamp((value - from) / (to - from));
  return t * t * (3 - 2 * t);
};
export function rng(seed) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const hash = (x, y) => {
  let mixed = Math.imul(x, 374761393) + Math.imul(y, 668265263);
  mixed = Math.imul(mixed ^ (mixed >>> 13), 1274126177);
  return ((mixed ^ (mixed >>> 16)) >>> 0) / 4294967296;
};
export function noise(x, y) {
  const cellX = Math.floor(x);
  const cellY = Math.floor(y);
  const inX = x - cellX;
  const inY = y - cellY;
  const easeX = inX * inX * (3 - 2 * inX);
  const easeY = inY * inY * (3 - 2 * inY);
  return (
    lerp(
      lerp(hash(cellX, cellY), hash(cellX + 1, cellY), easeX),
      lerp(hash(cellX, cellY + 1), hash(cellX + 1, cellY + 1), easeX),
      easeY,
    ) *
      2 -
    1
  );
}
export const fbm = (x, y, octaves = 4) => {
  let amplitude = 0.5;
  let sum = 0;
  for (let i = 0; i < octaves; i++) {
    sum += amplitude * noise(x, y);
    x = x * 2.03 + 17.1;
    y = y * 2.03 + 9.2;
    amplitude *= 0.5;
  }
  return sum;
};

const TRIES = 4; // a file that does not arrive is asked for again, with a longer wait each time
async function download(address, heard) {
  for (let turn = 1; ; turn++)
    try {
      const response = await fetch(address);
      if (!response.ok) throw new Error(`${address} ${response.status}`);
      if (!response.body?.getReader) return await response.arrayBuffer();
      const reader = response.body.getReader();
      const pieces = [];
      let size = 0;
      for (let part = await reader.read(); !part.done; part = await reader.read()) {
        pieces.push(part.value);
        size += part.value.length;
        heard(size);
      }
      const whole = new Uint8Array(size);
      let at = 0;
      for (const piece of pieces) {
        whole.set(piece, at);
        at += piece.length;
      }
      return whole.buffer;
    } catch (error) {
      if (turn === TRIES) throw error;
      await new Promise((resolve) => setTimeout(resolve, 700 * turn));
    }
}

/** Older Safari cannot unpack by itself. */
async function unpack(packed) {
  if (typeof DecompressionStream !== 'undefined')
    return new Uint8Array(
      await new Response(
        new Blob([packed]).stream().pipeThrough(new DecompressionStream('gzip')),
      ).arrayBuffer(),
    );
  const { gunzipSync } = await import('three/examples/jsm/libs/fflate.module.js');
  return gunzipSync(packed);
}

/** Bytes of each file, to know how far the download is. They need not be exact. */
const SIZES = { world: 700e3, route: 1e6, dem: 3.5e6 };
/** progress: called with the share that has arrived, 0 to 1. */
export async function loadData(route, { base = './data/', progress = () => {} } = {}) {
  const sizes = {};
  const load = (name, file) =>
    download(base + file, (size) => {
      sizes[name] = Math.min(size, SIZES[name]);
      const all = SIZES.world + SIZES.route + SIZES.dem;
      progress(Object.values(sizes).reduce((sum, value) => sum + value, 0) / all);
    });
  const text = (buffer) => JSON.parse(new TextDecoder().decode(buffer));
  const [w, r, d] = await Promise.all([
    load('world', 'world.json').then(text),
    load('route', route + '.json').then(text),
    load('dem', 'dem.bin'),
  ]);
  let bytes = new Uint8Array(d);
  if (bytes[0] === 0x1f && bytes[1] === 0x8b) bytes = await unpack(bytes);
  const count = w.W * w.H;
  const dem = new Uint16Array(count);
  for (let y = 0, i = 0; y < w.H; y++)
    for (let x = 0; x < w.W; x++, i++) {
      const z = bytes[i] | (bytes[count + i] << 8);
      const change = (z >>> 1) ^ -(z & 1);
      dem[i] = (x ? dem[i - 1] : y ? dem[i - w.W] : 0) + change;
    }
  return { w, r, dem, route };
}

/** The map before tools/route.mjs is 1:10. The game is this many times larger: 10 would be
 * as long as the real road, 3.5 is about a third of that: two and a half hours to Skardu. */
export const STRETCH = 3.5;

/** Where each town was on map 3, in points along the road. */
const OLD_TOWNS = {
  babusar: {
    Pindi: 104,
    'Qasim Base': 279,
    Saddar: 346,
    Tarnol: 737,
    Taxila: 1093,
    'Hasan Abdal': 1432,
    Haripur: 2302,
    Havelian: 2882,
    Abbottabad: 3232,
    Mansehra: 3728,
    Balakot: 4506,
    Kaghan: 5648,
    Naran: 6190,
    'Lulusar Lake': 7266,
    'Babusar Top': 7590,
    Chilas: 8378,
    'Raikot Bridge': 9546,
    Jaglot: 10156,
    Astak: 12976,
    Kachura: 14212,
    Skardu: 14886,
  },
  kkh: {
    Pindi: 104,
    'Qasim Base': 279,
    Saddar: 346,
    Tarnol: 737,
    Taxila: 1093,
    'Hasan Abdal': 1432,
    Haripur: 2304,
    Havelian: 2884,
    Abbottabad: 3234,
    Mansehra: 3732,
    Battagram: 5060,
    Besham: 6186,
    Dasu: 7714,
    Chilas: 10552,
    'Raikot Bridge': 11846,
    Jaglot: 12460,
    Astak: 15286,
    Kachura: 16524,
    Skardu: 17198,
  },
};

/** The same on map 4, which was 1:2.5. */
const MAP_4_TOWNS = {
  babusar: {
    Pindi: 200,
    'Qasim Base': 508,
    Saddar: 701,
    Tarnol: 1502,
    Taxila: 2192,
    'Hasan Abdal': 2882,
    Haripur: 4665,
    Havelian: 5762,
    Abbottabad: 6539,
    Mansehra: 7673,
    Balakot: 9378,
    Kaghan: 12076,
    Naran: 13173,
    'Lulusar Lake': 15533,
    'Babusar Top': 16196,
    Chilas: 17846,
    'Raikot Bridge': 20253,
    Jaglot: 21648,
    Astak: 26103,
    Kachura: 28657,
    Skardu: 30098,
  },
  kkh: {
    Pindi: 200,
    'Qasim Base': 508,
    Saddar: 701,
    Tarnol: 1502,
    Taxila: 2192,
    'Hasan Abdal': 2882,
    Haripur: 4664,
    Havelian: 5761,
    Abbottabad: 6535,
    Mansehra: 7667,
    Battagram: 10692,
    Besham: 13075,
    Dasu: 16650,
    Chilas: 22827,
    'Raikot Bridge': 25475,
    Jaglot: 26866,
    Astak: 31305,
    Kachura: 33852,
    Skardu: 35293,
  },
};

/** The same on map 5, which was as long as the real road. */
const MAP_5_TOWNS = {
  babusar: {
    Pindi: 508,
    'Qasim Base': 1320,
    Saddar: 1719,
    Tarnol: 3705,
    Taxila: 5488,
    'Hasan Abdal': 7185,
    Haripur: 11636,
    Havelian: 14587,
    Abbottabad: 16582,
    Mansehra: 19442,
    Balakot: 24049,
    Kaghan: 31135,
    Naran: 33954,
    'Lulusar Lake': 40042,
    'Babusar Top': 41820,
    Chilas: 46283,
    'Raikot Bridge': 52462,
    Jaglot: 55995,
    Astak: 67254,
    Kachura: 73852,
    Skardu: 77441,
  },
  kkh: {
    Pindi: 508,
    'Qasim Base': 1320,
    Saddar: 1719,
    Tarnol: 3705,
    Taxila: 5488,
    'Hasan Abdal': 7185,
    Haripur: 11636,
    Havelian: 14587,
    Abbottabad: 16581,
    Mansehra: 19439,
    Battagram: 27824,
    Besham: 34131,
    Dasu: 43524,
    Chilas: 59692,
    'Raikot Bridge': 66607,
    Jaglot: 70140,
    Astak: 81387,
    Kachura: 87983,
    Skardu: 91572,
  },
};

const MAP_6_TOWNS = {
  babusar: {
    Pindi: 252,
    'Qasim Base': 637,
    Saddar: 876,
    Tarnol: 1877,
    Taxila: 2741,
    'Hasan Abdal': 3603,
    Haripur: 5830,
    Havelian: 7264,
    Abbottabad: 8183,
    Mansehra: 9589,
    Balakot: 11767,
    Kaghan: 15170,
    Naran: 16566,
    'Lulusar Lake': 19515,
    'Babusar Top': 20349,
    Chilas: 22421,
    'Raikot Bridge': 25443,
    Jaglot: 27196,
    Astak: 32782,
    Kachura: 35986,
    Skardu: 37787,
  },
  kkh: {
    Pindi: 252,
    'Qasim Base': 637,
    Saddar: 876,
    Tarnol: 1877,
    Taxila: 2741,
    'Hasan Abdal': 3587,
    Haripur: 5830,
    Havelian: 7259,
    Abbottabad: 8173,
    Mansehra: 9601,
    Battagram: 13455,
    Besham: 16509,
    Dasu: 21014,
    Chilas: 28801,
    'Raikot Bridge': 32145,
    Jaglot: 33891,
    Astak: 39456,
    Kachura: 42655,
    Skardu: 44456,
  },
};

const LATER_TOWNS = { 4: MAP_4_TOWNS, 5: MAP_5_TOWNS, 6: MAP_6_TOWNS };

/**
 * Where a distance saved on an older map is now: at the same share of the way between two towns.
 * Map 1 began in Saddar at 1:10. Map 2 began where the trip starts now, map 3 had the real turns up to Hasan Abdal, map 4
 * had them everywhere, map 5 was twice as long as
 * map 6, and since map 7 the ride is a third shorter again.
 */
export function movedDistance(world, s, map) {
  const END = 1504; // where the real turns ended on map 3
  const OLD_END = 1482; // the same place on map 2
  let old = s / world.step;
  if (!LATER_TOWNS[map] && map !== 3) {
    if (map !== 2) old = (old + 169) * 2;
    old = old < OLD_END ? (old / OLD_END) * END : old - OLD_END + END;
  }
  const towns = (LATER_TOWNS[map] || OLD_TOWNS)[world.route];
  const known = world.r.towns.filter((town) => towns[town.n]).map((town) => [towns[town.n], town.i]);
  let from = [0, 0];
  for (const to of known) {
    if (old <= to[0]) return lerp(from[1], to[1], (old - from[0]) / (to[0] - from[0])) * world.step;
    from = to;
  }
  return world.len - 100;
}

// road cross-section in world units: WIDE is the extra half-width added to the original narrow road
export const WIDE = 3.9;
/** Two lanes each way: middle of the outer (slow) lane, and how far the inner (fast) lane is from it. */
export const LANE = 5.1;
export const LANE_WIDTH = 3.4;
export const HALF = 3.7 + WIDE;
export const EDGE = 4.1 + WIDE;

const HASH_CELL = 64; // spatial hash cell
const HASH_ROW = 65536; // more cells than the map has from north to south
export class World {
  constructor({ w, r, dem, route }) {
    this.w = w;
    this.route = route;
    this.r = { ...r, h: Float32Array.from(r.h) }; // roll() changes the heights
    this.dem = dem;
    this.n = r.x.length;
    this.step = r.step;
    this.len = (this.n - 1) * r.step;
    this.sizeX = w.W * w.cell;
    this.sizeZ = w.H * w.cell;
    // tangent + curvature per road sample
    const { x, z } = r;
    const count = this.n;
    this.tx = new Float32Array(count);
    this.tz = new Float32Array(count);
    this.curv = new Float32Array(count);
    this.flat = new Float32Array(count).fill(9 + WIDE);
    this.pad = new Float32Array(count); // pad: built-up platform under petrol stations and dhabas
    for (let i = 0; i < count; i++) {
      const before = Math.max(0, i - 1);
      const after = Math.min(count - 1, i + 1);
      const dx = x[after] - x[before];
      const dz = z[after] - z[before];
      const length = Math.hypot(dx, dz) || 1;
      this.tx[i] = dx / length;
      this.tz[i] = dz / length;
    }
    for (let i = 1; i < count - 1; i++)
      this.curv[i] = (this.tx[i - 1] * this.tz[i + 1] - this.tz[i - 1] * this.tx[i + 1]) / (2 * r.step);
    // levelled ground around towns and lay-bys
    this.town = new Float32Array(count);
    for (const t of r.towns) {
      const R = 30 + t.sz * 125;
      for (let offset = (-R * 1.5) | 0; offset <= R * 1.5; offset++) {
        const i = t.i + offset;
        if (i < 0 || i >= count) continue;
        const weight = 1 - smooth(R, R * 1.5, Math.abs(offset));
        this.flat[i] = Math.max(this.flat[i], 9 + WIDE + weight * (8 + t.sz * 15));
        this.town[i] = Math.max(this.town[i], weight * t.sz);
      }
    }
    // Rawalpindi is one long city: houses and shops line the road from the start until GT Road opens up
    if (r.marks)
      for (let i = 0; i < r.marks.tarnol + 120; i++) {
        // then come loose workshops and walls as far as Tarnol
        const weight = 0.25 + 0.55 * (1 - smooth(r.marks.gt, r.marks.gt + 120, i));
        this.town[i] = Math.max(this.town[i], weight);
        this.flat[i] = Math.max(this.flat[i], 9 + WIDE + weight * 26);
      }
    this.roadHash = new Map();
    this.rivHash = new Map();
    this.lakeHash = new Map();
    const addTo = (table, px, pz, item) => {
      const key = ((px / HASH_CELL) | 0) * HASH_ROW + ((pz / HASH_CELL) | 0);
      let list = table.get(key);
      if (!list) table.set(key, (list = []));
      list.push(item);
    };
    for (let i = 0; i < count - 1; i++) addTo(this.roadHash, x[i], z[i], i);
    w.rivers.forEach((river, j) => {
      for (let i = 0; i < river.x.length - 1; i++) addTo(this.rivHash, river.x[i], river.z[i], [j, i]);
    });
    this.lakes = w.lakes.map((lake) => {
      let minX = 1e9;
      let minZ = 1e9;
      let maxX = -1e9;
      let maxZ = -1e9;
      for (let i = 0; i < lake.p.length; i += 2) {
        minX = Math.min(minX, lake.p[i]);
        maxX = Math.max(maxX, lake.p[i]);
        minZ = Math.min(minZ, lake.p[i + 1]);
        maxZ = Math.max(maxZ, lake.p[i + 1]);
      }
      return { ...lake, a: minX - 40, b: minZ - 40, c: maxX + 40, d: maxZ + 40 };
    });
  }
  /**
   * The map data is smooth, real ground is not: the road gets long swells and short rises on top of it.
   * Call once, when towns, stops and yards are levelled. They stay level, and so do bridges and riversides.
   */
  roll() {
    const { h, x, z, bridges } = this.r;
    const count = this.n;
    let room = new Float32Array(count);
    for (let i = 0; i < count; i++) {
      const steep = Math.abs(h[Math.min(count - 1, i + 4)] - h[Math.max(0, i - 4)]) / (8 * this.step);
      const river = this.river(x[i], z[i]);
      const wet = river ? smooth(river.rw + 8, river.rw + 30, river.d) : 1;
      const lake = this.lake(x[i], z[i]) ? 0 : 1;
      const built = this.pad[i] > 1 ? 0 : 1 - smooth(0.03, 0.3, this.town[i]) * 0.55;
      room[i] = wet * lake * built * (1 - smooth(0.05, 0.12, steep) * 0.6);
    }
    for (const [middle, half] of bridges || []) {
      const reach = Math.ceil((half + 16) / this.step);
      for (let i = Math.max(0, (middle | 0) - reach); i <= Math.min(count - 1, middle + reach); i++)
        room[i] = 0;
    }
    // widen the level places a little, then blend, so nothing starts with a kink
    const spread = (values, reach, join) => {
      const result = new Float32Array(count);
      for (let i = 0; i < count; i++) {
        const near = values.subarray(Math.max(0, i - reach), Math.min(count, i + reach + 1));
        result[i] = join(near);
      }
      return result;
    };
    room = spread(room, 7, (near) => Math.min(...near));
    const mean = (near) => near.reduce((sum, value) => sum + value, 0) / near.length;
    room = spread(spread(room, 6, mean), 4, mean);
    for (let i = 0; i < count; i++) {
      const s = i * this.step;
      const calm = smooth(0.4, 0.8, room[i]); // only open road gets the short rises
      h[i] += room[i] * (noise(s / 92, 3.7) * 5.6 + noise(s / 41, 9.1) * 1.7 * calm);
    }
  }
  /** Humps and hollows beside the road. */
  humps(px, pz, road, lod) {
    const from = road ? (road.flat > 14 ? road.flat - 5 : HALF + 0.8) : 0;
    const weight = road ? smooth(from, from + 7, road.d) : 1;
    if (!weight) return 0;
    const small = lod < 8 ? noise(px / 8.5 + 3, pz / 8.5) * 0.65 : 0;
    return weight * (noise(px / 25, pz / 25 + 40) * 4 + small);
  }
  // nearest road point: {d, i(float), h, side}
  road(px, pz, R = 1) {
    const cellX = (px / HASH_CELL) | 0;
    const cellZ = (pz / HASH_CELL) | 0;
    let bestSquared = 1e9;
    let bestIndex = -1;
    let bestShare = 0;
    const { x, z } = this.r;
    for (let hashX = cellX - R; hashX <= cellX + R; hashX++)
      for (let hashZ = cellZ - R; hashZ <= cellZ + R; hashZ++) {
        const list = this.roadHash.get(hashX * HASH_ROW + hashZ);
        if (!list) continue;
        for (const i of list) {
          const edgeX = x[i + 1] - x[i];
          const edgeZ = z[i + 1] - z[i];
          const t = clamp(((px - x[i]) * edgeX + (pz - z[i]) * edgeZ) / (edgeX * edgeX + edgeZ * edgeZ));
          const dx = px - x[i] - edgeX * t;
          const dz = pz - z[i] - edgeZ * t;
          const squared = dx * dx + dz * dz;
          if (squared < bestSquared) {
            bestSquared = squared;
            bestIndex = i;
            bestShare = t;
          }
        }
      }
    if (bestIndex < 0) return null;
    return {
      d: Math.sqrt(bestSquared),
      i: bestIndex + bestShare,
      h: lerp(this.r.h[bestIndex], this.r.h[bestIndex + 1], bestShare),
      flat: this.flat[bestIndex],
      pad: this.pad[bestIndex],
    };
  }
  river(px, pz) {
    const cellX = (px / HASH_CELL) | 0;
    const cellZ = (pz / HASH_CELL) | 0;
    let bestSquared = 1e9;
    let best = null;
    let bestShare = 0;
    for (let hashX = cellX - 1; hashX <= cellX + 1; hashX++)
      for (let hashZ = cellZ - 1; hashZ <= cellZ + 1; hashZ++) {
        const list = this.rivHash.get(hashX * HASH_ROW + hashZ);
        if (!list) continue;
        for (const entry of list) {
          const river = this.w.rivers[entry[0]];
          const i = entry[1];
          const edgeX = river.x[i + 1] - river.x[i];
          const edgeZ = river.z[i + 1] - river.z[i];
          const t = clamp(
            ((px - river.x[i]) * edgeX + (pz - river.z[i]) * edgeZ) / (edgeX * edgeX + edgeZ * edgeZ + 1e-6),
          );
          const dx = px - river.x[i] - edgeX * t;
          const dz = pz - river.z[i] - edgeZ * t;
          const squared = dx * dx + dz * dz;
          if (squared < bestSquared) {
            bestSquared = squared;
            best = entry;
            bestShare = t;
          }
        }
      }
    if (!best) return null;
    const nearest = this.w.rivers[best[0]];
    return {
      d: Math.sqrt(bestSquared),
      h: lerp(nearest.h[best[1]], nearest.h[best[1] + 1], bestShare),
      rw: nearest.rw,
      // direction of flow
      ...this.flow(nearest, best[1]),
    };
  }
  flow(river, i) {
    const tx = river.x[i + 1] - river.x[i];
    const tz = river.z[i + 1] - river.z[i];
    const length = Math.hypot(tx, tz) || 1;
    return { tx: tx / length, tz: tz / length };
  }
  lake(px, pz) {
    // signed distance (neg inside)
    for (const lake of this.lakes) {
      if (px < lake.a || px > lake.c || pz < lake.b || pz > lake.d) continue;
      let inside = false;
      let nearest = 1e9;
      const shore = lake.p;
      const count = shore.length;
      for (let i = 0, j = count - 2; i < count; j = i, i += 2) {
        const fromX = shore[j];
        const fromZ = shore[j + 1];
        const toX = shore[i];
        const toZ = shore[i + 1];
        if (fromZ > pz !== toZ > pz && px < ((toX - fromX) * (pz - fromZ)) / (toZ - fromZ) + fromX)
          inside = !inside;
        const edgeX = toX - fromX;
        const edgeZ = toZ - fromZ;
        const t = clamp(
          ((px - fromX) * edgeX + (pz - fromZ) * edgeZ) / (edgeX * edgeX + edgeZ * edgeZ + 1e-6),
        );
        nearest = Math.min(nearest, Math.hypot(px - fromX - edgeX * t, pz - fromZ - edgeZ * t));
      }
      return { d: inside ? -nearest : nearest, h: lake.y };
    }
    return null;
  }
  demAt(px, pz) {
    // cubic B-spline: smooth, no facets
    const { W: width, H: height, cell, vs: scale } = this.w;
    const gridX = px / cell;
    const gridZ = pz / cell;
    const cellX = Math.floor(gridX);
    const cellZ = Math.floor(gridZ);
    const inX = gridX - cellX;
    const inZ = gridZ - cellZ;
    const splineWeights = (t) => {
      const i = 1 - t;
      return [
        (i * i * i) / 6,
        (3 * t * t * t - 6 * t * t + 4) / 6,
        (3 * i * i * i - 6 * i * i + 4) / 6,
        (t * t * t) / 6,
      ];
    };
    const weightsX = splineWeights(inX);
    const weightsZ = splineWeights(inZ);
    let sum = 0;
    for (let j = 0; j < 4; j++) {
      const y = clamp(cellZ + j - 1, 0, height - 1) * width;
      let row = 0;
      for (let i = 0; i < 4; i++) row += weightsX[i] * this.dem[y + clamp(cellX + i - 1, 0, width - 1)];
      sum += row * weightsZ[j];
    }
    return sum * scale;
  }
  // 0 = green & humid, 1 = high desert
  arid(px, pz) {
    const lat = this.w.lat1 - pz / this.w.cy;
    const lon = this.w.lon0 + px / this.w.cx;
    return smooth(0.18, 0.85, (lat - 34.95) * 1.7 + (lon - 73.65) * 0.5 + noise(px / 700, pz / 700) * 0.06);
  }
  /** room: 0 beside the road, where big ridges would stand in the way, 1 in the open. */
  natural(px, pz, room = 1) {
    const base = this.demAt(px, pz);
    const cell = this.w.cell;
    const slope =
      Math.hypot(
        this.demAt(px + cell, pz) - this.demAt(px - cell, pz),
        this.demAt(px, pz + cell) - this.demAt(px, pz - cell),
      ) /
      (2 * cell);
    const ruggedness = smooth(0.08, 0.7, slope);
    const ridges = 1 - Math.abs(noise(px / 62 + 5, pz / 62));
    const bigRidges = room && 1 - Math.abs(noise(px / 158 + 21, pz / 158 + 3));
    const smallRidges = 1 - Math.abs(noise(px / 23, pz / 23 + 8));
    return (
      base +
      ruggedness *
        (room * (bigRidges * bigRidges - 0.45) * 44 +
          (ridges * ridges - 0.45) * 17 +
          (smallRidges * smallRidges - 0.45) * 6.5 +
          noise(px / 8, pz / 8) * 1.1) +
      noise(px / 34, pz / 34) * 0.9 +
      noise(px / 7, pz / 7) * 0.16
    );
  }
  // full height. lod = vertex spacing, so coarse chunks never poke through the road
  height(px, pz, lod = 1) {
    const road = this.road(px, pz);
    let ground = this.natural(px, pz, road ? smooth(30, 120, road.d) : 1);
    if (road) {
      const margin = Math.min(lod, 16) * 0.7;
      const flatEnd = Math.max(road.flat, 5.5 + WIDE + margin);
      const diff = Math.abs(ground - road.h);
      const blendEnd = flatEnd + clamp(12 + diff * 0.75, 14, 50);
      if (road.d < blendEnd) {
        const under = road.h - 0.22 - (road.d < flatEnd ? Math.min(lod, 16) * 0.05 : 0);
        // the verge is a little uneven, except in towns and at stops
        const uneven =
          road.flat < 10.1 + WIDE ? noise(px / 9, pz / 9) * 0.24 * smooth(5.6 + WIDE, 8.1 + WIDE, road.d) : 0;
        ground = lerp(under + uneven, ground, smooth(flatEnd, blendEnd, road.d));
      }
    }
    ground += this.humps(px, pz, road, lod);
    const lake = this.lake(px, pz);
    if (lake) {
      if (lake.d < 2) ground = Math.min(ground, lake.h - 0.4 + lake.d * 0.18);
      else if (lake.d < 26)
        ground = Math.max(lerp(lake.h + 0.3, ground, smooth(2, 26, lake.d)), lake.h + 0.2);
    }
    const river = this.river(px, pz);
    if (river && river.d < river.rw + 24) {
      const bed = river.h - 2.2 + smooth(river.rw - 3, river.rw + 3.5, river.d) * 2.7;
      const bank = river.d - river.rw - 3.5;
      if (road && road.pad > 12 && road.d < road.pad + 5)
        ground = lerp(
          ground,
          bank < 0
            ? bed
            : Math.max(Math.min(ground, river.h + 0.5 + bank * (0.9 + bank * 0.12)), river.h + 0.4),
          smooth(road.pad, road.pad + 5, road.d),
        );
      else if (bank < 0) ground = bed;
      else {
        const bankHeight = Math.max(
          Math.min(ground, river.h + 0.5 + bank * (0.9 + bank * 0.12)),
          river.h + 0.4,
        );
        ground =
          road && road.d < 9 + WIDE
            ? lerp(ground, bankHeight, smooth(5 + WIDE, 9 + WIDE, road.d))
            : bankHeight; // road shelf stays on its retaining wall
      }
    }
    return ground;
  }
  // position on the road at distance s with lateral offset d (right positive)
  at(distance, side = 0, result = {}) {
    const position = clamp(distance / this.step, 0, this.n - 1.001);
    const i = position | 0;
    const t = position - i;
    const route = this.r;
    // Catmull-Rom keeps the ride silky between samples
    const curve = (values) => {
      const before = values[Math.max(0, i - 1)];
      const from = values[i];
      const to = values[i + 1];
      const after = values[Math.min(this.n - 1, i + 2)];
      return (
        0.5 *
        (2 * from +
          (to - before) * t +
          (2 * before - 5 * from + 4 * to - after) * t * t +
          (3 * from - before - 3 * to + after) * t * t * t)
      );
    };
    let tx = lerp(this.tx[i], this.tx[i + 1], t);
    let tz = lerp(this.tz[i], this.tz[i + 1], t);
    const length = Math.hypot(tx, tz);
    tx /= length;
    tz /= length;
    result.x = curve(route.x) - tz * side;
    result.z = curve(route.z) + tx * side;
    result.y = curve(route.h);
    result.tx = tx;
    result.tz = tz;
    result.i = i;
    result.curv = lerp(this.curv[i], this.curv[i + 1], t);
    result.grade = (route.h[i + 1] - route.h[i]) / this.step;
    result.km = lerp(route.km[i], route.km[i + 1], t);
    result.el = lerp(route.e[i], route.e[i + 1], t);
    result.town = lerp(this.town[i], this.town[i + 1], t);
    return result;
  }
  elevation(y) {
    return y / this.w.vs;
  }
}
