// Real main streets for the trip map. Usage: node tools/streets.mjs city.json wide.json
// The two files are Overpass answers ("out geom") with every tertiary road or larger around Rawalpindi and
// Islamabad, and every secondary road or larger further north. Run after tools/route.mjs.
// Road data © OpenStreetMap contributors
import { readFileSync, writeFileSync } from 'node:fs';

const DATA = new URL('../public/data/', import.meta.url);
const w = JSON.parse(readFileSync(new URL('world.json', DATA)));
const RANKS = ['motorway', 'trunk', 'primary', 'secondary', 'tertiary'];
const ROUGH = 7; // points that matter less than this are dropped

/** Fewest points that keep the shape (Douglas-Peucker). */
function simplify(points) {
  if (points.length < 3) return points;
  const [a, b] = [points[0], points.at(-1)];
  const length = Math.hypot(b[0] - a[0], b[1] - a[1]);
  let [far, at] = [0, 0];
  points.forEach(([x, z], i) => {
    const away = length
      ? Math.abs((x - a[0]) * (b[1] - a[1]) - (z - a[1]) * (b[0] - a[0])) / length
      : Math.hypot(x - a[0], z - a[1]);
    if (away > far) [far, at] = [away, i];
  });
  if (far < ROUGH) return [a, b];
  return [...simplify(points.slice(0, at + 1)).slice(0, -1), ...simplify(points.slice(at))];
}

const seen = new Set();
const streets = [];
for (const file of process.argv.slice(2))
  for (const { id, geometry, tags } of JSON.parse(readFileSync(file)).elements) {
    if (seen.has(id) || !geometry) continue;
    seen.add(id);
    const points = simplify(geometry.map((p) => [(p.lon - w.lon0) * w.cx, (w.lat1 - p.lat) * w.cy]));
    const rank = Math.max(1, RANKS.indexOf(tags.highway));
    // [rank, x, z, then the steps from point to point]
    const line = [rank];
    let [x, z] = [0, 0];
    for (const p of points) {
      const [nx, nz] = p.map(Math.round);
      line.push(nx - x, nz - z);
      [x, z] = [nx, nz];
    }
    streets.push(line);
  }
writeFileSync(new URL('streets.json', DATA), JSON.stringify(streets));
console.log(streets.length, 'streets');
