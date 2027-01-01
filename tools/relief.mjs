// The calm shaded map behind the trip planner. Usage: node tools/relief.mjs  (macOS: uses sips to write the JPEG)
// Soft colours and wide shadows on purpose: the route and the names must be the loudest things on it
import { execFileSync } from 'node:child_process';
import { readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gunzipSync } from 'node:zlib';

import { STRETCH } from '../src/model/world.js';

const DATA = new URL('../public/data/', import.meta.url);
const { W, H, cell } = JSON.parse(readFileSync(new URL('world.json', DATA)));
const bytes = gunzipSync(readFileSync(new URL('dem.bin', DATA)));
const metres = cell * (10 / STRETCH); // between two heights
const count = W * H;
const heights = new Float32Array(count);
for (let y = 0, i = 0; y < H; y++)
  for (let x = 0; x < W; x++, i++) {
    const z = bytes[i] | (bytes[count + i] << 8);
    heights[i] = (x ? heights[i - 1] : y ? heights[i - W] : 0) + ((z >>> 1) ^ -(z & 1));
  }

/** Three box blurs, close to a gaussian. */
function blur(source, radius) {
  let from = Float32Array.from(source);
  const pass = (length, lines, step, lineStep) => {
    const to = new Float32Array(count);
    for (let line = 0; line < lines; line++) {
      const at = (i) => from[line * lineStep + Math.max(0, Math.min(length - 1, i)) * step];
      let sum = 0;
      for (let i = -radius; i <= radius; i++) sum += at(i);
      for (let i = 0; i < length; i++) {
        to[line * lineStep + i * step] = sum / (radius * 2 + 1);
        sum += at(i + radius + 1) - at(i - radius);
      }
    }
    from = to;
  };
  for (let n = 0; n < 3; n++) {
    pass(W, H, 1, W);
    pass(H, W, W, 1);
  }
  return from;
}

const TINTS = [
  [200, 205, 214, 176],
  [900, 212, 217, 182],
  [1900, 222, 215, 182],
  [3000, 228, 217, 192],
  [3900, 232, 225, 208],
  [4700, 240, 238, 230],
  [5400, 252, 252, 250],
  [9000, 255, 255, 255],
];
function tint(elevation) {
  let band = 0;
  while (band < TINTS.length - 2 && TINTS[band + 1][0] < elevation) band++;
  const [low, high] = [TINTS[band], TINTS[band + 1]];
  const t = Math.max(0, Math.min(1, (elevation - low[0]) / (high[0] - low[0])));
  return [1, 2, 3].map((k) => low[k] + (high[k] - low[k]) * t);
}

const layers = [
  { height: blur(heights, 1), strength: 0.1 },
  { height: blur(heights, 5), strength: 0.2 },
];
const row = (W * 3 + 3) & ~3;
const bmp = Buffer.alloc(54 + row * H);
bmp.write('BM');
bmp.writeUInt32LE(bmp.length, 2);
bmp.writeUInt32LE(54, 10);
bmp.writeUInt32LE(40, 14);
bmp.writeInt32LE(W, 18);
bmp.writeInt32LE(-H, 22); // top row first
bmp.writeUInt16LE(1, 26);
bmp.writeUInt16LE(24, 28);
for (let y = 0, i = 0; y < H; y++)
  for (let x = 0; x < W; x++, i++) {
    let light = 1;
    for (const { height, strength } of layers) {
      const slopeX = (height[x < W - 1 ? i + 1 : i] - height[x ? i - 1 : i]) / (2 * metres);
      const slopeY = (height[y < H - 1 ? i + W : i] - height[y ? i - W : i]) / (2 * metres);
      const facing = ((slopeX + slopeY) * 1.5) / Math.sqrt(1 + (slopeX ** 2 + slopeY ** 2) * 2); // sun in the north west
      light += strength * Math.max(-1, Math.min(0.5, facing));
    }
    const color = tint(layers[0].height[i]);
    const shadow = Math.max(0, 1 - light); // shadows lean to blue green
    const at = 54 + y * row + x * 3;
    const put = (value) => Math.max(0, Math.min(255, Math.round(value)));
    bmp[at] = put(color[2] * light + shadow * 34);
    bmp[at + 1] = put(color[1] * light + shadow * 22);
    bmp[at + 2] = put(color[0] * light);
  }
const draft = join(tmpdir(), 'skardu-relief.bmp');
writeFileSync(draft, bmp);
const target = fileURLToPath(new URL('relief.jpg', DATA));
execFileSync('sips', ['-s', 'format', 'jpeg', '-s', 'formatOptions', '78', draft, '--out', target]);
rmSync(draft);
console.log('relief.jpg', W, H);
