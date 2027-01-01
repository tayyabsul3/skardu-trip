import { avenueTree } from '../../model/regions.js';
import { World, loadData, rng, smooth, clamp, noise, fbm, WIDE, HALF } from '../../model/world.js';
let world = null;
const CELLS = 32;
self.onmessage = async ({ data: message }) => {
  if (message.t === 'init') {
    try {
      world = new World(await loadData(message.route, { base: message.base }));
      world.flat.set(message.flat);
      world.pad.set(message.pad);
      world.r.h.set(message.roadHeights);
      postMessage({ t: 'ready' });
    } catch (event) {
      postMessage({ t: 'error', msg: String(event) });
    }
    return;
  }
  if (message.t === 'chunk') return chunk(message);
  if (message.t === 'cell') return cell(message);
  if (message.t === 'grass') return grass(message);
};
function chunk({ id, x, z, size }) {
  const step = size / CELLS;
  const ROW = CELLS + 3;
  const heights = new Float32Array(ROW * ROW);
  for (let j = 0; j < ROW; j++)
    for (let i = 0; i < ROW; i++)
      heights[j * ROW + i] = world.height(x + (i - 1) * step, z + (j - 1) * step, step);
  const vertexCount = (CELLS + 1) * (CELLS + 1) + 4 * (CELLS + 1);
  const positions = new Float32Array(vertexCount * 3);
  const normals = new Float32Array(vertexCount * 3);
  const extras = new Float32Array(vertexCount * 4);
  let lowest = 1e9;
  let highest = -1e9;
  let vertex = 0;
  const addVertex = (i, j, drop) => {
    const gridIndex = (j + 1) * ROW + i + 1;
    const height = heights[gridIndex];
    const worldX = x + i * step;
    const worldZ = z + j * step;
    positions[vertex * 3] = i * step;
    positions[vertex * 3 + 1] = height - drop;
    positions[vertex * 3 + 2] = j * step;
    const normalX = heights[gridIndex - 1] - heights[gridIndex + 1];
    const normalZ = heights[gridIndex - ROW] - heights[gridIndex + ROW];
    const normalY = 2 * step;
    const inverseLength = 1 / Math.hypot(normalX, normalY, normalZ);
    normals[vertex * 3] = normalX * inverseLength;
    normals[vertex * 3 + 1] = normalY * inverseLength;
    normals[vertex * 3 + 2] = normalZ * inverseLength;
    const hollow =
      (heights[gridIndex - 1] +
        heights[gridIndex + 1] +
        heights[gridIndex - ROW] +
        heights[gridIndex + ROW]) /
        4 -
      height;
    const road = world.road(worldX, worldZ);
    const river = world.river(worldX, worldZ);
    const lake = world.lake(worldX, worldZ);
    extras[vertex * 4] = world.arid(worldX, worldZ);
    extras[vertex * 4 + 1] = road
      ? 1 - smooth(4 + WIDE, road.flat > 14 && road.pad !== 1 ? road.flat * 0.8 : 9 + WIDE, road.d)
      : 0;
    extras[vertex * 4 + 2] = Math.max(
      river ? 1 - smooth(river.rw + 1, river.rw + 11, river.d) : 0,
      lake ? 1 - smooth(-2, 12, lake.d) : 0,
    );
    extras[vertex * 4 + 3] = clamp(1 - hollow / (step * 0.55), 0.35, 1.15);
    if (height < lowest) lowest = height;
    if (height > highest) highest = height;
    vertex++;
  };
  for (let j = 0; j <= CELLS; j++) for (let i = 0; i <= CELLS; i++) addVertex(i, j, 0);
  const skirtDepth = step * 1.6 + 1;
  for (let i = 0; i <= CELLS; i++) addVertex(i, 0, skirtDepth);
  for (let i = 0; i <= CELLS; i++) addVertex(i, CELLS, skirtDepth);
  for (let i = 0; i <= CELLS; i++) addVertex(0, i, skirtDepth);
  for (let i = 0; i <= CELLS; i++) addVertex(CELLS, i, skirtDepth);
  postMessage(
    { t: 'chunk', id, pos: positions, nor: normals, aux: extras, mn: lowest - skirtDepth, mx: highest },
    [positions.buffer, normals.buffer, extras.buffer],
  );
}
function grass({ id, x, z, size }) {
  const R = rng((x * 83492791) ^ (z * 2971215));
  const blades = [];
  for (let attempt = 0; attempt < 620; attempt++) {
    const worldX = x + R() * size;
    const worldZ = z + R() * size;
    const chance = R();
    const scaleChance = R();
    const turnChance = R();
    const density = noise(worldX / 9, worldZ / 9) * 0.5 + 0.6;
    const arid = world.arid(worldX, worldZ);
    if (chance > density * (1 - smooth(0.2, 0.75, arid) * 0.9)) continue;
    const road = world.road(worldX, worldZ);
    if (
      road &&
      road.d < 4.6 + WIDE + scaleChance * 2 + (road.flat > 14 && road.pad !== 1 ? road.flat * 0.5 : 0)
    )
      continue;
    const river = world.river(worldX, worldZ);
    if (river && river.d < river.rw + 5) continue;
    const height = world.height(worldX, worldZ, 3);
    if (height / world.w.vs > 4000) continue;
    const slope =
      Math.hypot(world.height(worldX + 2, worldZ, 3) - height, world.height(worldX, worldZ + 2, 3) - height) /
      2;
    if (slope > 0.75) continue;
    blades.push(worldX, height, worldZ, 0.55 + turnChance * 0.75, R() * 6.283);
  }
  const result = new Float32Array(blades);
  postMessage({ t: 'grass', id, f: result }, [result.buffer]);
}
/** Rows of poplars or shade trees planted along the road. */
function avenues(items, x, z, size) {
  const { x: roadX, z: roadZ } = world.r;
  for (let i = 1; i < world.n - 1; i++) {
    if (roadX[i] < x - 20 || roadX[i] > x + size + 20 || roadZ[i] < z - 20 || roadZ[i] > z + size + 20)
      continue;
    for (const side of [-1, 1]) {
      const tree = avenueTree(world, i, side);
      if (!tree || tree.x < x || tree.x >= x + size || tree.z < z || tree.z >= z + size) continue;
      const ground = world.height(tree.x, tree.z, 3);
      if (Math.abs(ground - tree.y) > 2.5) continue;
      items.push(tree.type, tree.x, ground - 0.15, tree.z, tree.size, tree.turn, tree.tint);
    }
  }
}
// vegetation & boulders. type: 0 pine 1 poplar 2 broadleaf 3 shrub 4 rock
function cell({ id, x, z, size }) {
  const R = rng((x * 73856093) ^ (z * 19349663));
  const items = [];
  const TRIES = 520;
  for (let attempt = 0; attempt < TRIES; attempt++) {
    const worldX = x + R() * size;
    const worldZ = z + R() * size;
    const chance = R();
    const kindChance = R();
    const sizeChance = R();
    if (worldX < 50 || worldZ < 50 || worldX > world.sizeX - 50 || worldZ > world.sizeZ - 50) continue;
    const road = world.road(worldX, worldZ);
    if (road && road.d < Math.max(HALF + 2, road.flat + 1)) continue;
    const river = world.river(worldX, worldZ);
    if (river && river.d < river.rw + 4) continue;
    const lake = world.lake(worldX, worldZ);
    if (lake && lake.d < 5) continue;
    const height = world.height(worldX, worldZ);
    const elevation = height / world.w.vs;
    const arid = world.arid(worldX, worldZ);
    const slope =
      Math.hypot(world.height(worldX + 3, worldZ) - height, world.height(worldX, worldZ + 3) - height) / 3;
    const grove = fbm(worldX / 190, worldZ / 190, 3) * 1.6 + 0.5;
    const lowSl = 1 - smooth(0.45, 0.85, slope);
    const tree = 1 - smooth(3150, 3500, elevation);
    let t = -1;
    const forest =
      (1 - smooth(0.25, 0.6, arid)) *
      tree *
      smooth(650, 1300, elevation) *
      clamp(grove + 0.25) *
      (1 - smooth(1.0, 1.5, slope));
    const plain = (1 - smooth(700, 1300, elevation)) * lowSl * 0.32 * clamp(grove + 0.2);
    const oasis =
      arid > 0.45
        ? tree *
          lowSl *
          (slope < 0.22 ? 1 : 0.1) *
          clamp(grove * 1.5 - 0.45) *
          (road && road.d < 60 ? 0.8 : 0.35)
        : 0;
    if (chance < forest) t = 0;
    else if (chance < forest + plain) t = 2;
    else if (chance < forest + plain + oasis) t = kindChance < 0.72 ? 1 : 2;
    else if (kindChance < 0.16 * (1 - smooth(1.1, 1.7, slope)) * (elevation < 3900 ? 1 : 0)) t = 3;
    else if (
      kindChance >
      1 - (0.05 + arid * 0.12 + smooth(0.3, 0.9, slope) * 0.12 + smooth(3000, 3900, elevation) * 0.08)
    )
      t = 4;
    if (t < 0) continue;
    let scale = [
      0.75 + sizeChance * 0.75,
      0.8 + sizeChance * 0.5,
      0.7 + sizeChance * 0.6,
      0.5 + sizeChance * 0.8,
      0.25 + sizeChance * sizeChance * sizeChance * 2.4,
    ][t];
    if (t === 0) scale *= 1 - smooth(2700, 3500, elevation) * 0.45;
    items.push(
      t,
      worldX,
      height - (t === 4 ? scale * (0.2 + slope * 0.75) : 0.12 + slope * 0.25),
      worldZ,
      scale,
      R() * 6.283,
      R(),
    );
  }
  avenues(items, x, z, size);
  // loose stones and low bushes on the shoulder
  for (let rockAttempt = 0; rockAttempt < 1900; rockAttempt++) {
    const worldX = x + R() * size;
    const worldZ = z + R() * size;
    const chance = R();
    const sizeChance = R();
    const turn = R() * 6.283;
    const road = world.road(worldX, worldZ);
    if (!road || road.d < HALF + 1 || road.d > HALF + 8 || (road.flat > 14 && road.pad !== 1)) continue;
    const river = world.river(worldX, worldZ);
    if (river && river.d < river.rw + 3) continue;
    const green = 1 - world.arid(worldX, worldZ);
    const height = world.height(worldX, worldZ, 3);
    if (chance < 0.72) {
      const scale = 0.05 + sizeChance * sizeChance * 0.17;
      items.push(4, worldX, height - scale * 0.25, worldZ, scale, turn, sizeChance);
    } else if (road.d > 6.6 + WIDE && chance < 0.76 + green * 0.16)
      items.push(3, worldX, height - 0.1, worldZ, 0.3 + sizeChance * 0.45, turn, sizeChance);
  }
  const result = new Float32Array(items);
  postMessage({ t: 'cell', id, f: result }, [result.buffer]);
}
