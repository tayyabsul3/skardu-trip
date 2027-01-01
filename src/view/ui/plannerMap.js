// The map beside the trip planner: a calm relief, the road you chose, and names that never cover it
import { clamp } from '../../model/world.js';

const INK = '#14211f';
const CREAM = '#fffaf0';
const ROAD = '#c8401c';
const WATER = '#4f9bb0';
const PAPER = '#ddd8bd'; // where the map ends
const MAIN = ['Babusar Top', 'Chilas', 'Naran', 'Abbottabad', 'Besham', 'Dasu', 'Jaglot'];
const ENDS = { Pindi: '#16805a', Skardu: ROAD };
/** Free space round the route, in CSS pixels. */
const ROOM = { left: 34, right: 74, top: 46, bottom: 46 };
const FONT = '"Avenir Next","Segoe UI",Roboto,sans-serif';

/** roads: { babusar, kkh } as in public/data. */
export function plannerMap(canvas, world, roads, relief) {
  const ctx = canvas.getContext('2d');
  const ground = document.createElement('canvas'); // everything below the road, drawn once for each size
  const size = { width: world.W * world.cell, depth: world.H * world.cell };
  const xs = [...roads.kkh.x, ...roads.babusar.x];
  const zs = [...roads.kkh.z, ...roads.babusar.z];
  const reduce = (list, pick) => list.reduce((best, value) => pick(best, value));
  const edge = {
    west: reduce(xs, Math.min),
    east: reduce(xs, Math.max),
    north: reduce(zs, Math.min),
    south: reduce(zs, Math.max),
  };
  let dpr = 1;
  let scale = 1;
  let left = 0;
  let top = 0;
  let labels = [];
  let drawnAs = '';
  const toScreen = (line, i) => [left + line.x[i] * scale, top + line.z[i] * scale];

  function trace(target, line, last, step) {
    target.beginPath();
    for (let i = 0; i < last; i += step) target.lineTo(...toScreen(line, i));
  }

  function drawGround(width, height) {
    ground.width = width;
    ground.height = height;
    const paint = ground.getContext('2d');
    const [wide, deep] = [size.width * scale, size.depth * scale];
    paint.imageSmoothingQuality = 'high';
    paint.drawImage(relief, left, top, wide, deep);
    paint.lineJoin = paint.lineCap = 'round';
    paint.strokeStyle = WATER;
    for (const river of world.rivers) {
      paint.lineWidth = clamp(river.rw / 12, 1.2, 2.6) * dpr;
      trace(paint, river, river.x.length, 6);
      paint.stroke();
    }
    // the edges of the map fade into the paper
    paint.globalCompositeOperation = 'destination-in';
    const fade = 46 * dpr;
    for (const [from, length, across] of [
      [left, wide, true],
      [top, deep, false],
    ]) {
      const share = clamp(fade / length, 0, 0.5);
      const gradient = across
        ? paint.createLinearGradient(from, 0, from + length, 0)
        : paint.createLinearGradient(0, from, 0, from + length);
      // an edge outside the window needs no fading
      const starts = from > 1;
      const ends = from + length < (across ? width : height) - 1;
      gradient.addColorStop(0, starts ? 'rgba(0,0,0,0)' : '#000');
      gradient.addColorStop(share, '#000');
      gradient.addColorStop(1 - share, '#000');
      gradient.addColorStop(1, ends ? 'rgba(0,0,0,0)' : '#000');
      paint.fillStyle = gradient;
      paint.fillRect(0, 0, width, height);
    }
    paint.globalCompositeOperation = 'destination-over';
    paint.fillStyle = PAPER;
    paint.fillRect(0, 0, width, height);
  }

  /** Finds a free place beside each town. Small towns go without a name when there is none. */
  function placeLabels(road, width, height) {
    const taken = [];
    const title = canvas.parentElement.querySelector('h1');
    const back = canvas.parentElement.querySelector('.bk');
    for (const { offsetLeft: x, offsetTop: y, offsetWidth: w, offsetHeight: h } of [title, back])
      taken.push([x * dpr, y * dpr, (x + w) * dpr, (y + h) * dpr]);
    const line = [];
    for (let i = 0; i < road.x.length; i += 20) line.push(toScreen(road, i));
    const rank = (town) => (ENDS[town.n] ? 0 : MAIN.includes(town.n) ? 1 : 2);
    const towns = [...road.towns].sort((a, b) => rank(a) - rank(b));
    const dots = towns.map((town) => toScreen(road, town.i));
    const small = width / dpr < 520;
    return towns.map((town, n) => {
      const level = rank(town);
      const [x, y] = dots[n];
      const font = [small ? 14 : 17, small ? 12.5 : 15, 12][level] * dpr;
      ctx.font = `${level < 2 ? 700 : 600} ${font}px ${FONT}`;
      const pad = [9, 7, 2][level] * dpr;
      const w = ctx.measureText(town.n).width + pad * 2;
      const h = font * (level < 2 ? 1.6 : 1.25);
      const gap = [14, 11, 7][level] * dpr;
      const spots = [
        [x + gap, y - h / 2],
        [x - gap - w, y - h / 2],
        [x + gap * 0.7, y + gap * 0.5],
        [x + gap * 0.7, y - gap * 0.5 - h],
        [x - gap * 0.7 - w, y + gap * 0.5],
        [x - gap * 0.7 - w, y - gap * 0.5 - h],
        [x - w / 2, y + gap],
        [x - w / 2, y - gap - h],
      ];
      const inside = ([a, b], [l, t, r, d]) => a > l && a < r && b > t && b < d;
      let best = null;
      for (const [l, t] of spots) {
        const box = [l, t, l + w, t + h];
        if (l < 4 * dpr || t < 4 * dpr || box[2] > width - 4 * dpr || box[3] > height - 4 * dpr) continue;
        if (taken.some((o) => l < o[2] && box[2] > o[0] && t < o[3] && box[3] > o[1])) continue;
        const wide = [l - 4 * dpr, t - 4 * dpr, box[2] + 4 * dpr, box[3] + 4 * dpr];
        const covers =
          line.filter((point) => inside(point, wide)).length +
          dots.filter((dot, k) => k !== n && inside(dot, wide)).length * 20;
        if (!best || covers < best.covers) best = { box, covers };
      }
      if (best && level === 2 && best.covers) best = null;
      if (best) taken.push(best.box);
      return { town, level, x, y, font, pad, box: best?.box };
    });
  }

  function measure(route) {
    dpr = Math.min(devicePixelRatio, 2);
    const width = Math.round(canvas.clientWidth * dpr);
    const height = Math.round(canvas.clientHeight * dpr);
    if (!width || !height) return false;
    canvas.width = width;
    canvas.height = height;
    const room = Object.fromEntries(Object.entries(ROOM).map(([side, space]) => [side, space * dpr]));
    const free = { x: width - room.left - room.right, y: height - room.top - room.bottom };
    scale = Math.min(free.x / (edge.east - edge.west), free.y / (edge.south - edge.north));
    // spare width goes to the left, where the title is
    const spare = free.x - (edge.east - edge.west) * scale;
    left = room.left + spare * 0.62 - edge.west * scale;
    top = room.top + (free.y - (edge.south - edge.north) * scale) / 2 - edge.north * scale;
    drawGround(width, height);
    labels = placeLabels(roads[route], width, height);
    return true;
  }

  function drawLabel({ town, level, font, pad, box }) {
    if (!box) return;
    const [l, t, r, b] = box;
    ctx.font = `${level < 2 ? 700 : 600} ${font}px ${FONT}`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    const middle = (t + b) / 2 + font * 0.05;
    if (level === 2) {
      ctx.lineWidth = 3.5 * dpr;
      ctx.strokeStyle = 'rgba(255,250,240,.9)';
      ctx.strokeText(town.n, l + pad, middle);
    } else {
      ctx.fillStyle = ENDS[town.n] || CREAM;
      ctx.shadowColor = 'rgba(20,33,31,.35)';
      ctx.shadowBlur = 5 * dpr;
      ctx.shadowOffsetY = dpr;
      ctx.beginPath();
      ctx.roundRect(l, t, r - l, b - t, 6 * dpr);
      ctx.fill();
      ctx.shadowColor = 'transparent';
    }
    ctx.fillStyle = ENDS[town.n] ? '#fff' : INK;
    ctx.fillText(town.n, l + pad, middle);
  }

  /** share: how much of the road has been drawn, 0 to 1. */
  function draw(route, share) {
    const drawn = clamp(share);
    const key = [route, canvas.clientWidth, canvas.clientHeight, devicePixelRatio].join();
    const isNew = !drawnAs.startsWith(key + ' ');
    if (`${key} ${drawn}` === drawnAs) return;
    if (isNew && !measure(route)) return;
    drawnAs = `${key} ${drawn}`;
    ctx.drawImage(ground, 0, 0);
    ctx.lineJoin = ctx.lineCap = 'round';
    const other = roads[route === 'kkh' ? 'babusar' : 'kkh'];
    ctx.setLineDash([1, 6 * dpr]);
    ctx.lineWidth = 2.6 * dpr;
    ctx.strokeStyle = 'rgba(20,33,31,.5)';
    trace(ctx, other, other.x.length, 6);
    ctx.stroke();
    ctx.setLineDash([]);
    const road = roads[route];
    const last = (road.x.length * drawn) | 0;
    trace(ctx, road, last, 3);
    for (const [lineWidth, color] of [
      [11, 'rgba(20,33,31,.22)'],
      [8.5, '#fff'],
      [5, ROAD],
    ]) {
      ctx.lineWidth = lineWidth * dpr;
      ctx.strokeStyle = color;
      ctx.stroke();
    }
    const shown = labels.filter(({ town }) => town.i <= last);
    for (const { town, level, x, y } of shown) {
      ctx.fillStyle = ENDS[town.n] || '#fff';
      ctx.strokeStyle = ENDS[town.n] ? '#fff' : INK;
      ctx.lineWidth = [3, 2.2, 1.6][level] * dpr;
      ctx.beginPath();
      ctx.arc(x, y, [8, 5.5, 3.4][level] * dpr, 0, 7);
      ctx.fill();
      ctx.stroke();
    }
    for (const label of [...shown].reverse()) drawLabel(label); // the important ones last, on top
  }
  return { draw };
}
