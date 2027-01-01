import { clamp, lerp, smooth } from '../../model/world.js';
import { describe, saves } from '../../model/save.js';
const NEAR = 0.2; // pixels for each metre when the map opens
const WATER = '#2f8791';
const MARKS = {
  fuel: { color: '#16805a', letter: 'P' },
  dhaba: { color: '#b98212', letter: 'C' },
  view: { color: '#3a6ea5', letter: 'V' },
  town: { color: '#b4482a', letter: 'T' },
};
// Hill-shaded map drawn from the same elevation grid the 3D world uses
export class TripMap {
  constructor(world, road) {
    this.w = world;
    this.road = road;
    /** Other riders to mark, set by the game: () => [{ name, color, x, z }] */
    this.friends = () => [];
    this.speed = () => 0;
    /** Calling a race, set by the game, see controller/race.js. */
    this.races = null;
    this.streets = [];
    this.loadStreets();
    const { W, H, lat1, lon0, cx, cy, cell } = world.w;
    const heights = world.dem;
    const canvas = (this.rel = document.createElement('canvas'));
    canvas.width = W;
    canvas.height = H;
    const x = canvas.getContext('2d');
    const image = x.createImageData(W, H);
    const pixels = image.data;
    const PALETTE = [
      [300, 150, 158, 104],
      [1200, 122, 140, 86],
      [2400, 134, 138, 94],
      [3400, 160, 146, 116],
      [4300, 196, 188, 172],
      [5000, 240, 240, 236],
      [9000, 255, 255, 255],
    ];
    for (let j = 1; j < H - 1; j++) {
      const aridity = (lat1 - (j * cell) / cy - 34.95) * 1.7;
      for (let i = 1; i < W - 1; i++) {
        const cellIndex = j * W + i;
        const elevation = heights[cellIndex];
        const slopeX = (heights[cellIndex + 1] - heights[cellIndex - 1]) / 320;
        const slopeY = (heights[cellIndex + W] - heights[cellIndex - W]) / 320;
        const light =
          clamp(
            (1 + (slopeX + slopeY) * 1.05) / Math.sqrt(1 + (slopeX * slopeX + slopeY * slopeY) * 1.8),
            0.12,
            1.6,
          ) *
            0.8 +
          0.2;
        const arid =
          smooth(0.18, 0.85, aridity + (lon0 + (i * cell) / cx - 73.65) * 0.5) *
          (1 - smooth(3600, 4600, elevation));
        let band = 0;
        while (band < 5 && PALETTE[band + 1][0] < elevation) band++;
        const lower = PALETTE[band];
        const upper = PALETTE[band + 1];
        const t = clamp((elevation - lower[0]) / (upper[0] - lower[0]));
        const pixel = cellIndex * 4;
        pixels[pixel] = (lower[1] + (upper[1] - lower[1]) * t + (196 - lower[1]) * arid * 0.75) * light;
        pixels[pixel + 1] = (lower[2] + (upper[2] - lower[2]) * t + (164 - lower[2]) * arid * 0.75) * light;
        pixels[pixel + 2] = (lower[3] + (upper[3] - lower[3]) * t + (122 - lower[3]) * arid * 0.75) * light;
        pixels[pixel + 3] = 255;
      }
    }
    x.putImageData(image, 0, 0);
    x.scale(1 / cell, 1 / cell);
    x.lineJoin = x.lineCap = 'round';
    x.strokeStyle = x.fillStyle = '#2f8791';
    for (const river of world.w.rivers) {
      x.lineWidth = river.rw * 2.6;
      x.beginPath();
      for (let i = 0; i < river.x.length; i++) x.lineTo(river.x[i], river.z[i]);
      x.stroke();
    }
    for (const lake of world.w.lakes) {
      x.beginPath();
      for (let i = 0; i < lake.p.length; i += 2) x.lineTo(lake.p[i], lake.p[i + 1]);
      x.fill();
    }
  }
  route(ctx, from, to, step, lineWidth, color) {
    const road = this.w.r;
    ctx.beginPath();
    for (let i = Math.max(0, from | 0); i < Math.min(this.w.n, to); i += step)
      ctx.lineTo(road.x[i], road.z[i]);
    ctx.lineWidth = lineWidth;
    ctx.strokeStyle = color;
    ctx.stroke();
  }
  /** The real main streets around the route, only for looking at. The map works without them. */
  async loadStreets() {
    const answer = await fetch('./data/streets.json').catch(() => null);
    if (!answer?.ok) return;
    this.streets = (await answer.json()).map(([rank, ...steps]) => {
      const street = { rank, path: new Path2D(), left: 1e9, top: 1e9, right: -1e9, bottom: -1e9 };
      let [x, z] = [0, 0];
      for (let i = 0; i < steps.length; i += 2) {
        x += steps[i];
        z += steps[i + 1];
        street.path.lineTo(x, z);
        street.left = Math.min(street.left, x);
        street.right = Math.max(street.right, x);
        street.top = Math.min(street.top, z);
        street.bottom = Math.max(street.bottom, z);
      }
      return street;
    });
  }
  /** Rivers and side streets between two corners, drawn as lines so they stay sharp however close you look. */
  details(ctx, left, top, right, bottom) {
    const inside = (x, z, margin) =>
      x > left - margin && x < right + margin && z > top - margin && z < bottom + margin;
    ctx.strokeStyle = WATER;
    for (const river of this.w.w.rivers) {
      ctx.lineWidth = river.rw * 2.4;
      ctx.beginPath();
      let drawing = false;
      for (let i = 0; i < river.x.length; i++) {
        const near = inside(river.x[i], river.z[i], 200);
        if (near) ctx[drawing ? 'lineTo' : 'moveTo'](river.x[i], river.z[i]);
        drawing = near;
      }
      ctx.stroke();
    }
    // far out only the largest roads are drawn
    const across = right - left;
    const smallest = across < 9000 ? 4 : across < 30000 ? 3 : 2;
    const line = Math.max(9, across / 420);
    const seen = this.streets.filter(
      (street) =>
        street.rank <= smallest &&
        street.right > left &&
        street.left < right &&
        street.bottom > top &&
        street.top < bottom,
    );
    for (const [style, extra] of [
      ['rgba(20,33,31,.45)', 1.6],
      ['#cfc9b4', 1],
    ]) {
      ctx.strokeStyle = style;
      for (const { rank, path } of seen) {
        ctx.lineWidth = line * extra * [1, 1.3, 1, 0.75, 0.5][rank];
        ctx.stroke(path);
      }
    }
    ctx.strokeStyle = '#d8d3c4';
    ctx.beginPath();
    for (const { x, z, dx, dz, length } of this.road.sideStreets) {
      if (!inside(x, z, 100)) continue;
      ctx.moveTo(x, z);
      ctx.lineTo(x + dx * length, z + dz * length);
    }
    ctx.lineWidth = 11;
    ctx.stroke();
  }
  /** A round mark with a letter, always the right way up. */
  badge(ctx, x, y, size, type) {
    const { color, letter } = MARKS[type] || MARKS.town;
    ctx.fillStyle = color;
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = size * 0.22;
    ctx.beginPath();
    ctx.arc(x, y, size, 0, 7);
    ctx.stroke();
    ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.font = `800 ${size * 1.35}px "Avenir Next",sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(letter, x, y + size * 0.06);
    ctx.textBaseline = 'alphabetic';
  }
  /** The round map: the road ahead, turned the way you ride. Shows more of it the faster you go. */
  mini(canvas, here) {
    const ctx = canvas.getContext('2d');
    const size = canvas.width;
    this.reach = lerp(this.reach || 620, 560 + this.speed() * 16, 0.08);
    const scale = size / this.reach;
    const turn = this.north ? 0 : -Math.atan2(here.tz, here.tx) - Math.PI / 2;
    const [middleX, middleY] = [size / 2, size * (this.north ? 0.5 : 0.7)];
    const world = this.w;
    const { cell } = world.w;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = '#5f7350';
    ctx.fillRect(0, 0, size, size);
    ctx.translate(middleX, middleY);
    ctx.rotate(turn);
    ctx.scale(scale, scale);
    ctx.translate(-here.x, -here.z);
    const R = Math.ceil(this.reach / cell) + 1;
    const left = Math.max(0, Math.floor(here.x / cell) - R);
    const top = Math.max(0, Math.floor(here.z / cell) - R);
    ctx.drawImage(this.rel, left, top, R * 2, R * 2, left * cell, top * cell, R * 2 * cell, R * 2 * cell);
    ctx.lineJoin = ctx.lineCap = 'round';
    const { reach } = this;
    this.details(ctx, here.x - reach, here.z - reach, here.x + reach, here.z + reach);
    const points = Math.ceil(reach / world.step) + 4;
    const wide = Math.max(17, 10 / scale);
    this.route(ctx, here.i - points, here.i + points, 1, wide * 1.7, '#14211f');
    this.route(ctx, here.i - points, here.i + points, 1, wide, '#fbf5e6');
    this.route(ctx, here.i - points, here.i + 1, 1, wide, '#e2703f');
    ctx.setTransform(1, 0, 0, 1, 0, 0);

    const [cos, sin] = [Math.cos(turn) * scale, Math.sin(turn) * scale];
    const toCanvas = (x, z) => {
      const [dx, dz] = [x - here.x, z - here.z];
      return [middleX + dx * cos - dz * sin, middleY + dx * sin + dz * cos];
    };
    for (const stop of this.road.stops) {
      if (Math.abs(stop.s / world.step - here.i) > points) continue;
      const spot = world.at(stop.s, 0, {});
      this.badge(ctx, ...toCanvas(spot.x, spot.z), size * 0.036, stop.type);
    }
    for (const { color, x, z } of this.friends()) {
      ctx.fillStyle = color;
      ctx.strokeStyle = '#14211f';
      ctx.lineWidth = size * 0.012;
      ctx.beginPath();
      ctx.arc(...toCanvas(x, z), size * 0.036, 0, 7);
      ctx.fill();
      ctx.stroke();
    }
    this.arrow(ctx, middleX, middleY, turn + Math.atan2(here.tz, here.tx) + Math.PI / 2, size * 0.05);
    // which way is north
    const northX = size / 2 + Math.sin(turn) * size * 0.43;
    const northY = size / 2 - Math.cos(turn) * size * 0.43;
    ctx.fillStyle = 'rgba(20,33,31,.8)';
    ctx.beginPath();
    ctx.arc(northX, northY, size * 0.045, 0, 7);
    ctx.fill();
    ctx.fillStyle = '#fbf5e6';
    ctx.font = `800 ${size * 0.055}px "Avenir Next",sans-serif`;
    ctx.textAlign = 'center';
    ctx.fillText('N', northX, northY + size * 0.02);
  }
  /** You. */
  arrow(ctx, x, y, heading, size) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(heading);
    ctx.fillStyle = '#ff5a2c';
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = size * 0.26;
    ctx.beginPath();
    ctx.moveTo(0, -size * 1.4);
    ctx.lineTo(size, size);
    ctx.lineTo(0, size * 0.45);
    ctx.lineTo(-size, size);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }
  open(element, ride, close) {
    // g: {p, id}
    const checkpoints = saves.cps(ride.id);
    const world = this.w;
    const route = world.r;
    const next = (type) =>
      this.road.stops.find((stop) => stop.s > ride.p.i * this.w.step + 20 && type.includes(stop.type));
    const upcoming = [
      ['Petrol (P)', next(['fuel']), MARKS.fuel],
      ['Chai (C)', next(['dhaba']), MARKS.dhaba],
      ['Town', next(['town']), MARKS.town],
    ].filter(([, stop]) => stop);
    element.innerHTML = `<canvas></canvas><div class="zoom"><button data-zoom="me">Near me</button><button data-zoom="all">Whole trip</button><button data-zoom="1.6" aria-label="Zoom in">+</button><button data-zoom="0.625" aria-label="Zoom out">−</button></div><aside><h2>Trip map</h2><p>${Math.round(ride.p.km)} km done, ${Math.round(route.km.at(-1) - ride.p.km)} km left</p><div class="next">${upcoming
      .map(
        ([name, stop, { color }]) =>
          `<div><i style="background:${color}"></i>${name === 'Town' ? stop.name : name}<b>${Math.max(1, Math.round(stop.km - ride.p.km))} km</b></div>`,
      )
      .join(
        '',
      )}</div><h3>Race</h3><div class="racing"></div><h3>Checkpoints</h3><div class="cps">${route.towns
      .map((t) => {
        const reached = checkpoints.find((point) => point.place === t.n);
        const i = checkpoints.indexOf(reached);
        return `<div class="cp ${reached ? 'got' : ''}"><b>${t.n}</b><span>${reached ? describe(reached) : `${Math.round(t.km)} km, ${t.el.toLocaleString()} m`}</span>${reached ? `<button class="mini" data-c="${i}">Go back here</button>` : ''}</div>`;
      })
      .join('')}</div><button class="big">Close map</button></aside>`;
    element.hidden = false;
    const racing = element.querySelector('.racing');
    const showRaces = () => (racing.innerHTML = this.races?.html() ?? '');
    this.races?.reset();
    showRaces();
    const canvas = element.querySelector('canvas');
    const ctx = canvas.getContext('2d');
    const dpr = Math.min(devicePixelRatio, 2);
    const minx = Math.min(...route.x);
    const maxx = Math.max(...route.x);
    const minz = Math.min(...route.z);
    const maxz = Math.max(...route.z);
    let view = null;
    const draw = () => {
      const width = (canvas.width = canvas.clientWidth * dpr);
      const height = (canvas.height = canvas.clientHeight * dpr);
      if (!width) return;
      const fit = Math.min((width * 0.8) / (maxx - minx), (height * 0.84) / (maxz - minz));
      const kmin = Math.min(fit, Math.max(width / world.sizeX, height / world.sizeZ));
      const hold = (value, half, limit) => (half * 2 > limit ? limit / 2 : clamp(value, half, limit - half));
      this.kmin = kmin;
      this.fit = fit;
      view ||= { x: ride.p.x, z: ride.p.z, k: NEAR * dpr };
      view.k = clamp(view.k, kmin, 1.2 * dpr);
      view.x = hold(view.x, width / 2 / view.k, world.sizeX);
      view.z = hold(view.z, height / 2 / view.k, world.sizeZ);
      ctx.fillStyle = '#5f7350';
      ctx.fillRect(0, 0, width, height);
      ctx.setTransform(view.k, 0, 0, view.k, width / 2 - view.x * view.k, height / 2 - view.z * view.k);
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(this.rel, 0, 0, world.sizeX, world.sizeZ);
      ctx.lineJoin = ctx.lineCap = 'round';
      const pixel = dpr / view.k;
      if (view.k > 0.012 * dpr) {
        const [halfX, halfZ] = [width / 2 / view.k, height / 2 / view.k];
        this.details(ctx, view.x - halfX, view.z - halfZ, view.x + halfX, view.z + halfZ);
      }
      const step = view.k > 0.05 ? 1 : 6;
      this.route(ctx, 0, world.n, step, 8 * pixel, '#14211f');
      this.route(ctx, 0, world.n, step, 5 * pixel, '#fbf5e6');
      this.route(ctx, 0, ride.p.i + 1, step, 5 * pixel, '#e2703f');
      const stretch = this.races?.stretch();
      if (stretch) {
        const [from, to] = stretch.map((s) => s / world.step);
        this.route(ctx, from, to + step, step, 11 * pixel, '#14211f');
        this.route(ctx, from, to + step, step, 7 * pixel, '#ffd23f');
      }
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      const toScreen = (x, z) => [(x - view.x) * view.k + width / 2, (z - view.z) * view.k + height / 2];
      if (view.k > 0.045 * dpr)
        for (const stop of this.road.stops)
          if (stop.type === 'dhaba' || stop.type === 'fuel') {
            const spot = world.at(stop.s, 0, {});
            const [x, y] = toScreen(spot.x, spot.z);
            this.badge(ctx, x, y, 8 * dpr, stop.type);
            if (view.k > 0.3 * dpr) label(stop.name, x, y, 12);
          }
      function label(t, x, y, font) {
        ctx.font = `700 ${font * dpr}px "Avenir Next",sans-serif`;
        const onLeft = x > width - 130 * dpr;
        ctx.textAlign = onLeft ? 'right' : 'left';
        ctx.lineWidth = 4 * dpr;
        ctx.strokeStyle = 'rgba(251,245,230,.92)';
        ctx.lineJoin = 'round';
        const textX = x + (onLeft ? -11 : 11) * dpr;
        ctx.strokeText(t, textX, y + font * 0.35 * dpr);
        ctx.fillStyle = '#14211f';
        ctx.fillText(t, textX, y + font * 0.35 * dpr);
      }
      this.hit = [];
      for (const t of route.towns) {
        const [x, y] = toScreen(route.x[t.i], route.z[t.i]);
        this.hit.push([x / dpr, y / dpr]);
        const reached = checkpoints.find((point) => point.place === t.n);
        ctx.fillStyle = reached ? '#dca437' : '#fbf5e6';
        ctx.strokeStyle = '#14211f';
        ctx.lineWidth = 2 * dpr;
        ctx.beginPath();
        if (reached) {
          ctx.moveTo(x, y);
          ctx.lineTo(x, y - 22 * dpr);
          ctx.lineTo(x + 15 * dpr, y - 16 * dpr);
          ctx.lineTo(x, y - 10 * dpr);
          ctx.fill();
          ctx.stroke();
        }
        ctx.beginPath();
        ctx.arc(x, y, 5 * dpr, 0, 7);
        ctx.fill();
        ctx.stroke();
        label(t.n, x, y, 14);
      }
      for (const friend of this.friends()) {
        const [x, y] = toScreen(friend.x, friend.z);
        ctx.fillStyle = friend.color;
        ctx.strokeStyle = '#14211f';
        ctx.lineWidth = 2.5 * dpr;
        ctx.beginPath();
        ctx.arc(x, y, 9 * dpr, 0, 7);
        ctx.fill();
        ctx.stroke();
        label(friend.name, x, y, 15);
      }
      const [x, y] = toScreen(ride.p.x, ride.p.z);
      this.arrow(ctx, x, y, Math.atan2(ride.p.tz, ride.p.tx) + Math.PI / 2, 11 * dpr);
    };
    let drag = false;
    let dragged = 0;
    canvas.onpointerdown = (event) => {
      drag = true;
      dragged = 0;
      canvas.setPointerCapture(event.pointerId);
    };
    canvas.onpointerup = (event) => {
      drag = false;
      if (dragged > 6) return;
      // a click on a checkpoint sets the race
      const bounds = canvas.getBoundingClientRect();
      const away = this.hit.map(([x, y]) =>
        Math.hypot(x - event.clientX + bounds.left, y - event.clientY + bounds.top),
      );
      const nearest = away.indexOf(Math.min(...away));
      if (away[nearest] > 22 || !this.races?.pick(nearest)) return;
      showRaces();
      draw();
    };
    element.onchange = ({ target }) => {
      if (!target.dataset.raceSet) return;
      this.races.set(target.dataset.raceSet, +target.value);
      showRaces();
      draw();
    };
    canvas.onpointermove = (event) => {
      if (!drag) return;
      dragged += Math.abs(event.movementX) + Math.abs(event.movementY);
      view.x -= (event.movementX * dpr) / view.k;
      view.z -= (event.movementY * dpr) / view.k;
      draw();
    };
    canvas.onwheel = (event) => {
      event.preventDefault();
      const bounds = canvas.getBoundingClientRect();
      const mouseX = (event.clientX - bounds.left - bounds.width / 2) * dpr;
      const mouseY = (event.clientY - bounds.top - bounds.height / 2) * dpr;
      const x = view.x + mouseX / view.k;
      const z = view.z + mouseY / view.k;
      view.k *= Math.exp(-event.deltaY * 0.0016);
      view.k = clamp(view.k, this.kmin, 1.2 * dpr);
      view.x = x - mouseX / view.k;
      view.z = z - mouseY / view.k;
      draw();
    };
    element.onclick = (event) => {
      const button = event.target.closest('button');
      if (!button) return;
      const { zoom } = button.dataset;
      if (zoom) {
        if (zoom === 'me') view = { x: ride.p.x, z: ride.p.z, k: NEAR * dpr };
        else if (zoom === 'all') view = { x: (minx + maxx) / 2, z: (minz + maxz) / 2, k: this.fit };
        else view.k *= +zoom;
        return draw();
      }
      if (button.dataset.raceMap) return this.races.act(button.dataset.raceMap);
      if (button.dataset.c) return saves.load(checkpoints[+button.dataset.c]);
      close();
    };
    this.redraw = draw;
    draw();
  }
}
