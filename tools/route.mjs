// Turns the real road lines into game data. Run after every bake: node tools/route.mjs
// tools/baked/: route lines from OSRM ([lon, lat] of every road point) and the map from bake.py at 1:10.
// Road data © OpenStreetMap contributors
import { readFileSync, writeFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';

const DATA = new URL('../public/data/', import.meta.url);
const BAKED = new URL('baked/', import.meta.url);
const read = (base, file) => JSON.parse(readFileSync(new URL(file, base)));
const { STRETCH } = await import('../src/model/world.js');
const RISE = STRETCH / 2; // mountains keep 0.7 of their real height, or the road would be too steep
const WATER = 1.33 + STRETCH * 0.267; // rivers grow less too, they would fill the narrow valleys
const STEP = 8;
const FINE = 4; // corners are rounded on points this close together
const SHARPEST = 1 / 17;
const STEEPEST = 0.1 * STEP;
const APART = 36; // least distance between two arms of a hairpin
const { hypot, abs, min, max, atan2, round, floor, sign } = Math;
const mix = (a, b, t) => a + (b - a) * t;
const round2 = (value) => round(value * 100) / 100;

// ---------- the map, made as large as the game
const w = read(BAKED, 'world.json');
const raw = readFileSync(new URL('dem.bin', DATA));
const bytes = raw[0] === 0x1f ? gunzipSync(raw) : raw;
const count = w.W * w.H;
const dem = new Uint16Array(count);
for (let i = 0; i < count; i++) {
  const z = bytes[i] | (bytes[count + i] << 8);
  dem[i] = (i % w.W ? dem[i - 1] : i ? dem[i - w.W] : 0) + ((z >>> 1) ^ -(z & 1));
}
for (const key of ['cell', 'cx', 'cy']) w[key] *= STRETCH;
w.vs *= RISE;
function metres(x, z) {
  const [gx, gz] = [x / w.cell, z / w.cell];
  const [i, j] = [min(floor(gx), w.W - 2), min(floor(gz), w.H - 2)];
  const [u, v] = [gx - i, gz - j];
  const at = (a, b) => dem[b * w.W + a];
  return mix(mix(at(i, j), at(i + 1, j), u), mix(at(i, j + 1), at(i + 1, j + 1), u), v);
}
const toWorld = ([lon, lat]) => [(lon - w.lon0) * w.cx, (w.lat1 - lat) * w.cy];

// ---------- line helpers. A point is [x, z, ...anything]
const gap = (a, b) => hypot(a[0] - b[0], a[1] - b[1]);
function resample(points, step) {
  const along = [0];
  for (let i = 1; i < points.length; i++) along.push(along[i - 1] + gap(points[i], points[i - 1]));
  const pieces = max(1, round(along.at(-1) / step));
  const result = [];
  for (let k = 0, i = 0; k <= pieces; k++) {
    const target = (along.at(-1) * k) / pieces;
    while (i < points.length - 2 && along[i + 1] < target) i++;
    const t = (target - along[i]) / (along[i + 1] - along[i] || 1);
    result.push(points[i].map((value, axis) => mix(value, points[i + 1][axis], t)));
  }
  return result;
}
/** Moving average. Both ends stay where they are. */
function blur(values, reach) {
  const sums = [0];
  for (const value of values) sums.push(sums.at(-1) + value);
  return values.map((_, i) => {
    const r = min(reach, i, values.length - 1 - i);
    return (sums[i + r + 1] - sums[i - r]) / (2 * r + 1);
  });
}
const soften = (points, reach, when) => {
  const [x, z] = [0, 1].map((axis) =>
    blur(
      points.map((p) => p[axis]),
      reach,
    ),
  );
  return points.map((p, i) => (when(i) ? [x[i], z[i], ...p.slice(2)] : p));
};
const bend = (p, i) => {
  if (i < 1 || i > p.length - 2) return 0;
  const turn =
    atan2(p[i + 1][1] - p[i][1], p[i + 1][0] - p[i][0]) - atan2(p[i][1] - p[i - 1][1], p[i][0] - p[i - 1][0]);
  return abs(atan2(Math.sin(turn), Math.cos(turn))) / (gap(p[i + 1], p[i]) || 1);
};
/** Finds points by place: near(x, z, reach) lists the indexes of all points in the cells around. */
function lookup(points, cell) {
  const table = new Map();
  const key = (x, z) => floor(x / cell) * 100003 + floor(z / cell);
  points.forEach(([x, z], i) => {
    const k = key(x, z);
    if (!table.has(k)) table.set(k, []);
    table.get(k).push(i);
  });
  return function* near(x, z) {
    for (let a = -1; a <= 1; a++)
      for (let b = -1; b <= 1; b++) yield* table.get(key(x + a * cell, z + b * cell)) || [];
  };
}
function closest(points, near, x, z) {
  let best = -1;
  let distance = Infinity;
  for (const i of near(x, z)) {
    const d = hypot(points[i][0] - x, points[i][1] - z);
    if (d < distance) [best, distance] = [i, d];
  }
  return [best, distance];
}

const SKARDU_TURN = [74.61072, 35.7526]; // where the Skardu road leaves the highway
/** The planner had to visit every town and turned round there. Cuts these detours out. */
function withoutDetours(line) {
  const toKm = (a, b) => hypot((a[0] - b[0]) * 91.41, (a[1] - b[1]) * 110.95);
  const kept = [];
  const along = [];
  // points every 10 m, so a crossing is never missed
  const dense = line.flatMap((point, i) => {
    const parts = i ? Math.ceil(toKm(point, line[i - 1]) / 0.01) : 1;
    const from = line[max(0, i - 1)];
    return Array.from({ length: parts }, (_, k) =>
      [0, 1].map((axis) => mix(from[axis], point[axis], (k + 1) / parts)),
    );
  });
  for (const point of dense) {
    const here = kept.length ? along.at(-1) + toKm(point, kept.at(-1)) : 0;
    for (let j = kept.length - 1; j >= 0 && here - along[j] < 16; j--)
      if (here - along[j] > 0.25 && toKm(point, kept[j]) < 0.012) {
        kept.length = along.length = j;
        break;
      }
    along.push(kept.length ? along.at(-1) + toKm(point, kept.at(-1)) : 0);
    kept.push(point);
  }
  // north of Jaglot the planner went on towards Gilgit to find a place to turn. Joins the two arms where
  // they are closest, which leaves out 28 km
  const near = kept.flatMap((point, i) => (toKm(point, SKARDU_TURN) < 1.2 ? [i] : []));
  const split = near.findIndex((i, k) => k && i - near[k - 1] > 500);
  if (split > 0) {
    let best = [Infinity];
    for (const i of near.slice(0, split))
      for (const j of near.slice(split)) {
        const score = toKm(kept[i], kept[j]);
        if (score < best[0]) best = [score, i, j];
      }
    kept.splice(best[1] + 1, best[2] - best[1] - 1);
    console.log('Gilgit detour cut, arms were', round(best[0] * 1000), 'm apart');
  }
  let km = 0;
  return kept.map((point, i) => [...point, (km += i ? toKm(point, kept[i - 1]) : 0)]);
}

const TOWNS = [
  ['Pindi', 72.985, 33.5385, 1],
  ['Qasim Base', 73.0318, 33.5695, 1],
  ['Saddar', 73.0469, 33.5916, 1],
  ['Tarnol', 72.9069, 33.6538, 1],
  ['Taxila', 72.8008, 33.7362, 1],
  ['Hasan Abdal', 72.7, 33.8095, 1],
  ['Haripur', 72.934, 33.994, 1],
  ['Havelian', 73.157, 34.053, 0.6],
  ['Abbottabad', 73.2215, 34.1688, 1],
  ['Mansehra', 73.2, 34.333, 1],
  ['Balakot', 73.353, 34.548, 0.8],
  ['Kaghan', 73.526, 34.776, 0.5],
  ['Naran', 73.651, 34.909, 0.8],
  ['Lulusar Lake', 73.925, 35.08, 0],
  ['Babusar Top', 74.048, 35.146, 0.15],
  ['Battagram', 73.023, 34.678, 0.7],
  ['Besham', 72.876, 34.926, 0.7],
  ['Dasu', 73.23, 35.2917, 0.5],
  ['Chilas', 74.096, 35.42, 0.8],
  ['Raikot Bridge', 74.592, 35.493, 0.15],
  ['Jaglot', 74.623, 35.685, 0.5],
  ['Astak', 75.07, 35.565, 0.2],
  ['Kachura', 75.44, 35.442, 0.3],
  ['Skardu', 75.633, 35.297, 1],
];

function makeLine(name) {
  let points = withoutDetours(read(BAKED, name + '-line.json')).map(([lon, lat, km]) => [
    ...toWorld([lon, lat]),
    km,
  ]);
  points = resample(points, FINE);
  for (let i = 0; i < 3; i++)
    points = resample(
      soften(points, 1, () => true),
      FINE,
    ); // lane changes in the source
  // corners a bike can take, and room between the arms of hairpins
  for (let turn = 0; turn < 1500; turn++) {
    const sharp = new Uint8Array(points.length);
    let left = 0;
    points.forEach((_, i) => {
      if (bend(points, i) <= SHARPEST) return;
      left++;
      sharp.fill(1, max(0, i - 3), i + 4);
    });
    if (turn % 4 === 0) {
      const near = lookup(points, APART);
      const push = points.map(() => [0, 0]);
      points.forEach((p, i) => {
        for (const j of near(p[0], p[1])) {
          if (j - i < (APART * 1.8) / FINE) continue;
          const d = gap(p, points[j]);
          if (d >= APART || d < 1e-6) continue;
          left++;
          for (const axis of [0, 1]) {
            const move = ((p[axis] - points[j][axis]) / d) * min(APART - d, 6) * 0.5;
            if (abs(move) > abs(push[i][axis])) push[i][axis] = move;
            if (abs(move) > abs(push[j][axis])) push[j][axis] = -move;
          }
        }
      });
      const [px, pz] = [0, 1].map((axis) =>
        blur(
          push.map((p) => p[axis]),
          3,
        ),
      );
      points = points.map((p, i) => [p[0] + px[i], p[1] + pz[i], p[2]]);
    }
    if (!left) break;
    points = resample(
      soften(points, 2, (i) => sharp[i]),
      FINE,
    );
  }
  return resample(points, STEP);
}

/** Road level: follows the ground, never steeper than a loaded bike can climb. */
function makeLevels(points) {
  const e = points.map(([x, z]) => metres(x, z));
  const level = blur(blur(e, 22), 22);
  const h = level.map((value) => value * w.vs);
  for (let turn = 0; turn < 6000; turn++) {
    let steepest = 0;
    for (let i = 1; i < h.length; i++) {
      const rise = h[i] - h[i - 1];
      const extra = rise - max(-STEEPEST, min(STEEPEST, rise));
      steepest = max(steepest, abs(extra));
      h[i] -= extra / 2;
      h[i - 1] += extra / 2;
    }
    if (steepest < 0.01) break;
  }
  return { h, e: level };
}

const routes = ['babusar', 'kkh'].map((name) => {
  const points = makeLine(name);
  return { name, points, ...makeLevels(points) };
});
const road = routes.flatMap(({ points, h }) =>
  points.map((p, i) => {
    const [a, b] = [points[max(0, i - 1)], points[min(points.length - 1, i + 1)]];
    const length = gap(a, b);
    return [p[0], p[1], h[i], (b[0] - a[0]) / length, (b[1] - a[1]) / length];
  }),
);
const nearRoad = lookup(road, 200);

// ---------- rivers: beside the road, crossing it only where the real one does
function fitRiver(river) {
  const wide = river.rw * WATER;
  const room = wide + 19;
  let points = resample(
    river.x.map((x, i) => [x * STRETCH, river.z[i] * STRETCH, river.h[i] * RISE]),
    12,
  );
  for (let turn = 0; turn < 40; turn++) {
    const found = points.map(([x, z]) => {
      const [i, distance] = closest(road, nearRoad, x, z);
      if (i < 0) return null;
      const [rx, rz, , tx, tz] = road[i];
      return { i, distance, across: (x - rx) * -tz + (z - rz) * tx };
    });
    // which bank the road is on. A short visit to the other side is only the map being coarse
    const side = found.map((f) => (f && f.distance < 190 ? sign(f.across) || 1 : 0));
    let start = 0;
    const runs = [];
    for (let i = 1; i <= side.length; i++)
      if (i === side.length || side[i] !== side[start]) {
        runs.push([start, i, side[start]]);
        start = i;
      }
    for (let k = 1; k < runs.length - 1; k++) {
      const [from, to, own] = runs[k];
      if (own && runs[k - 1][2] === -own && runs[k + 1][2] === -own && to - from < 80) {
        side.fill(-own, from, to);
        runs[k][2] = -own;
      }
    }
    const crossing = side.map((own, i) =>
      [-3, -2, -1, 0, 1, 2, 3].some((k) => side[i + k] && own && side[i + k] !== own),
    );
    let moved = 0;
    const shift = points.map((_, i) => {
      const f = found[i];
      if (!f || !side[i] || crossing[i] || f.across * side[i] >= room) return [0, 0];
      const [, , , tx, tz] = road[f.i];
      const by = min(room - f.across * side[i], 90) * side[i];
      moved = max(moved, abs(by));
      return [-tz * by, tx * by];
    });
    if (moved < 0.5) break;
    const [sx, sz] = [0, 1].map((axis) =>
      blur(
        shift.map((p) => p[axis]),
        2,
      ),
    );
    points = points.map((p, i) => [p[0] + sx[i], p[1] + sz[i], p[2]]);
    points = resample(
      soften(points, 1, () => true),
      12,
    );
  }
  // below the road, and never uphill
  let level = Infinity;
  const h = points.map(([x, z, y]) => {
    const [i, distance] = closest(road, nearRoad, x, z);
    const limit = i >= 0 && distance < 130 ? road[i][2] - 3.6 - wide * 0.1 : Infinity;
    return min(y, limit);
  });
  if (h[0] < h.at(-1)) {
    h.reverse();
    points.reverse();
  }
  const falling = h.map((y) => (level = min(level, y)));
  const smooth = blur(falling, 5).map((y, i) => min(y, h[i]));
  return { n: river.n, rw: round2(wide), points, h: smooth };
}
const rivers = w.rivers.map(fitRiver);

function crossing(p, p2, q, q2) {
  const [rx, rz, sx, sz] = [p2[0] - p[0], p2[1] - p[1], q2[0] - q[0], q2[1] - q[1]];
  const d = rx * sz - rz * sx;
  if (abs(d) < 1e-9) return null;
  const [ux, uz] = [q[0] - p[0], q[1] - p[1]];
  const [t, v] = [(ux * sz - uz * sx) / d, (ux * rz - uz * rx) / d];
  return t >= 0 && t < 1 && v >= 0 && v < 1 ? { t, angle: abs(d) / (hypot(rx, rz) * hypot(sx, sz)) } : null;
}
for (const route of routes) {
  const { points, h } = route;
  const near = lookup(points, 24);
  route.bridges = [];
  for (const river of rivers)
    for (let j = 0; j < river.points.length - 1; j++)
      for (const i of near(...river.points[j])) {
        const hit = points[i + 1] && crossing(points[i], points[i + 1], river.points[j], river.points[j + 1]);
        if (!hit) continue;
        const half = (river.rw + 12) / max(0.5, hit.angle);
        route.bridges.push([i + hit.t, half, river.n]);
        const missing = river.h[j] + 5.5 - mix(h[i], h[i + 1], hit.t);
        const reach = half / STEP + 14;
        if (missing > 0)
          for (let k = max(0, floor(i - reach * 4)); k < min(h.length, i + reach * 4); k++)
            h[k] += missing * Math.exp(-(((k - i) / reach) ** 2));
      }
  route.bridges.sort((a, b) => a[0] - b[0]);
}

// ---------- towns and the marks where the look of the road changes
for (const { name, points, h, e, bridges } of routes) {
  const near = lookup(points, 1000 * STRETCH);
  const place = (lon, lat) => closest(points, near, ...toWorld([lon, lat]));
  const straight = (i) => {
    let best = i;
    let score = Infinity;
    for (let k = max(30, i - 40); k <= min(points.length - 2, i + 40); k++) {
      let turn = abs(k - i) * 0.0002;
      for (let n = -5; n <= 5; n++) turn += bend(points, k + n);
      if (turn < score) [best, score] = [k, turn];
    }
    return best;
  };
  const towns = [];
  for (const [n, lon, lat, sz] of TOWNS) {
    let [i, distance] = place(lon, lat);
    // the Babusar road meets the highway a little east of Chilas
    if (i < 0 || distance > (n === 'Chilas' ? 1000 : 475) * STRETCH) continue;
    if (n === 'Skardu') i = points.length - 1;
    else if (n === 'Babusar Top') i = e.reduce((top, value, k) => (value > e[top] ? k : top), 0);
    else i = straight(i);
    towns.push({ n, i, km: round(points[i][2] * 10) / 10, sz, el: round(e[i]) });
  }
  towns.sort((a, b) => a.i - b.i);
  const mark = (lon, lat) => place(lon, lat)[0];
  const marks = {
    dhamial: mark(73.0261, 33.5649),
    saddar: mark(73.0466, 33.5899),
    gt: mark(73.0451, 33.598),
    tarnol: mark(72.9723, 33.624),
    end: towns.find((town) => town.n === 'Hasan Abdal').i + 150,
  };
  const column = (axis) => points.map((p) => round2(p[axis]));
  writeFileSync(
    new URL(name + '.json', DATA),
    JSON.stringify({
      step: STEP,
      x: column(0),
      z: column(1),
      h: h.map(round2),
      km: column(2),
      e: e.map(round),
      bridges: bridges.map(([i, half, river]) => [round2(i), round2(half), river]),
      towns,
      marks,
    }),
  );
  let steepest = 0;
  for (let i = 1; i < h.length; i++) steepest = max(steepest, abs(h[i] - h[i - 1]) / STEP);
  let tightest = 0;
  points.forEach((_, i) => (tightest = max(tightest, bend(points, i))));
  const wide = lookup(points, APART);
  let arms = Infinity;
  const tight = new Set();
  points.forEach((p, i) => {
    for (const j of wide(...p)) {
      if (j - i < 10 || gap(p, points[j]) > APART * 0.75) continue;
      arms = min(arms, gap(p, points[j]));
      tight.add(`${p[2].toFixed(1)}-${points[j][2].toFixed(1)}`);
    }
  });
  console.log(name, {
    points: points.length,
    km: round2(points.at(-1)[2]),
    steepest: round2(steepest),
    tightest: round2(1 / tightest),
    arms: round2(arms),
    tight: [...tight].join(' '),
  });
  console.log(marks, towns.map((t) => `${t.n} ${t.i} ${t.km}km ${t.el}m`).join(' | '));
  console.log(
    'bridges',
    bridges.map(([i, half, n]) => `${round(points[floor(i)][2])}km ${n} ${round(half)}`).join(' | '),
  );
}
for (const river of rivers) {
  let least = Infinity;
  for (const [x, z] of river.points) least = min(least, closest(road, nearRoad, x, z)[1]);
  console.log('river', river.n, river.points.length, 'closest', round(least), 'half width', river.rw);
}
w.lakes = w.lakes.map((lake) => {
  const p = lake.p.map((value) => value * STRETCH);
  let y = lake.y * RISE;
  for (let i = 0; i < p.length; i += 2) {
    const [k, distance] = closest(road, nearRoad, p[i], p[i + 1]);
    if (k < 0 || distance > 38 * STRETCH) continue;
    y = min(y, road[k][2] - 3.5);
    if (distance >= 26) continue;
    const share = 26 / (distance + 0.01);
    p[i] = road[k][0] + (p[i] - road[k][0]) * share;
    p[i + 1] = road[k][1] + (p[i + 1] - road[k][1]) * share;
  }
  return { ...lake, y: round2(y), p: p.map(round2) };
});
w.rivers = rivers.map(({ n, rw, points, h }) => ({
  n,
  rw,
  x: points.map((p) => round2(p[0])),
  z: points.map((p) => round2(p[1])),
  h: h.map(round2),
}));
writeFileSync(new URL('world.json', DATA), JSON.stringify(w));
