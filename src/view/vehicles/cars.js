// Builds a car or small van from the numbers in carSpecs.js. The body and cabin are smooth surfaces,
// and lamps, bumpers and door lines are pieces of those same surfaces, so everything follows the curves
import * as THREE from 'three';
import { clamp, lerp } from '../../model/world.js';
import { CARS } from './carSpecs.js';
import { CHROME, GLASS, IDENTITY, TRIM, bar, luggage, pick, plate, turned, vwheel } from './parts.js';

export { CARS };

const SHOULDER = 0.07; // radius of the edge between the sides and the bonnet
const ROUND = 2.5; // shape of the corners seen from above: 2 is an ellipse, more is squarer
const CROWN = 0.035; // how far the bonnet, boot and roof bulge
const LAMP_GLASS = '#aeb6bc';
const half2 = (half) => half * 2 - 0.5;
const steps = (from, to, count) => Array.from({ length: count + 1 }, (_, i) => lerp(from, to, i / count));

/** Height at x of an outline given as [x, ...values], straight between its points. */
function along(outline, x, column) {
  const next = Math.max(
    1,
    outline.findIndex((point) => point[0] >= x),
  );
  const [a, b] = [outline[next - 1], outline[next]];
  return lerp(a[column], b[column], clamp((x - a[0]) / (b[0] - a[0] || 1)));
}

/** A curved sheet through at(column, row) => [x, y, z]. Its front always looks away from the car. */
function sheet(kit, columns, rows, at, color, group) {
  const positions = [];
  const index = [];
  for (const column of columns) for (const row of rows) positions.push(...at(column, row));
  for (let i = 0; i < columns.length - 1; i++)
    for (let j = 0; j < rows.length - 1; j++) {
      const a = i * rows.length + j;
      const b = a + rows.length;
      index.push(a, b, a + 1, b, b + 1, a + 1);
    }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  const { position, normal } = geometry.attributes;
  let outward = 0;
  for (let i = 0; i < position.count; i++)
    outward +=
      normal.getX(i) * position.getX(i) +
      normal.getY(i) * (position.getY(i) - 0.55) +
      normal.getZ(i) * position.getZ(i) * 0.5;
  if (outward < 0) {
    geometry.setIndex(index.map((_, i) => index[i - (i % 3) + [0, 2, 1][i % 3]]));
    geometry.computeVertexNormals();
  }
  kit.add(geometry, color, IDENTITY, group);
}

/** The painted lower body: where its surface is, and the pieces that lie on it. */
class Body {
  constructor(kit, spec) {
    this.kit = kit;
    this.spec = spec;
    this.half = spec.W / 2;
    this.front = -spec.L / 2;
    this.back = spec.L / 2;
    this.axles = [-spec.base / 2, spec.base / 2].map((z) => z + (spec.shift || 0));
    this.arch = spec.r * 1.2;
  }

  /** How far the corner has turned at x (0 middle, 1 side), as a share of its depth. */
  turn = (x) => 1 - (1 - Math.min(Math.abs(x), 1) ** ROUND) ** (1 / ROUND);

  /** Points of the outline seen from above, each with the direction it faces. */
  atFront = (x) => this.facing(x, this.front + this.spec.nose * this.turn(x), -1, this.spec.nose);
  atRear = (x) => this.facing(x, this.back - this.spec.end * this.turn(x), 1, this.spec.end);
  atSide = (z) => ({ x: this.half, z, nx: 1, nz: 0 });

  facing(x, z, way, depth) {
    const share = Math.min(Math.abs(x), 1);
    const across = (share ** (ROUND - 1) / this.half) * Math.sign(x || 1);
    const forward = (1 - this.turn(share)) ** (ROUND - 1) / depth;
    const size = Math.hypot(across, forward);
    return { x: x * this.half, z, nx: across / size, nz: (way * forward) / size };
  }

  /** Top edge of the sides. */
  top(z) {
    const { hood, screen, rear, tail, belt } = this.spec;
    if (z <= screen[0])
      return lerp(hood[0], hood[1], clamp((z - this.front) / (screen[0] - this.front)) ** 0.62);
    const deck = Math.max(belt, Math.min(tail, belt + 0.05));
    if (z <= rear[0]) return lerp(hood[1], deck, (z - screen[0]) / (rear[0] - screen[0]));
    return lerp(deck, tail, clamp((z - rear[0]) / Math.max(this.back - rear[0], 0.01)));
  }

  /** Bottom edge, cut out round the wheels. */
  bottom(z) {
    for (const axle of this.axles)
      if (Math.abs(z - axle) < this.arch) return this.spec.r + Math.sqrt(this.arch ** 2 - (z - axle) ** 2);
    return this.spec.ground;
  }

  /** A point on the surface at height y. `out` lifts it off the metal. */
  skin({ x, z, nx, nz }, y, out = 0) {
    const { ground, hood } = this.spec;
    const top = this.top(z);
    const share = clamp((y - ground) / (top - ground));
    const fromTop = Math.max(0, top - y);
    let inset = 0.05 * (share - 0.55) ** 2 + 0.05 * clamp(1 - share * 5) ** 2;
    if (fromTop < SHOULDER) inset += SHOULDER - Math.sqrt(SHOULDER ** 2 - (SHOULDER - fromTop) ** 2);
    const face = clamp((y - ground - 0.22) / (hood[0] - ground - 0.22));
    inset += Math.abs(nz) * 0.07 * face * face; // the nose and tail lean back
    return [x - nx * (inset - out), y, z - nz * (inset - out)];
  }

  build(color) {
    const { kit, front, back, axles, arch } = this;
    const { nose, end } = this.spec;
    const corner = [0, 0.2, 0.4, 0.56, 0.7, 0.8, 0.88, 0.94, 0.98, 0.996, 1];
    const bends = axles.flatMap((axle) => [
      axle - arch - 0.001,
      ...steps(-1, 1, 14).map((share) => axle + Math.sin((share * Math.PI) / 2) * arch * 0.9999),
      axle + arch + 0.001,
    ]);
    const clear = (z) => axles.every((axle) => Math.abs(z - axle) > arch + 0.03);
    const { hollow, screen, rear } = this.spec;
    const sills = hollow ? [screen[0], rear[0]] : [];
    const side = [...steps(front + nose, back - end, 12).filter(clear), ...bends, ...sills]
      .filter((z) => z > front + nose && z < back - end)
      .sort((a, b) => a - b);
    const outline = [
      ...corner.map(this.atFront),
      ...side.map(this.atSide),
      ...corner.slice().reverse().map(this.atRear),
    ];
    const rows = [0, 0.08, 0.2, 0.4, 0.6, 0.76, 0.87, 0.92, 0.96, 0.985, 1];
    for (const way of [-1, 1]) {
      const mirrored = ([x, y, z]) => [x * way, y, z];
      const wall = (point, row) =>
        mirrored(this.skin(point, lerp(this.bottom(point.z), this.top(point.z), row)));
      sheet(kit, outline, rows, wall, color, 'c');
      // bonnet, boot and the shelf under the windows
      const lid = (point, row) => {
        const [x, y, z] = this.skin(point, this.top(point.z));
        return mirrored([x * (1 - row), y + CROWN * (1 - (1 - row) ** 2) * clamp(x / this.half), z]);
      };
      const LID = [0, 0.12, 0.3, 0.6, 1];
      if (!hollow) {
        sheet(kit, outline, LID, lid, color, 'c');
        continue;
      }
      // someone sits inside: only a narrow sill under the windows
      sheet(
        kit,
        outline.filter(({ z }) => z <= screen[0]),
        LID,
        lid,
        color,
        'c',
      );
      sheet(
        kit,
        outline.filter(({ z }) => z >= rear[0]),
        LID,
        lid,
        color,
        'c',
      );
      sheet(
        kit,
        outline.filter(({ z }) => z >= screen[0] && z <= rear[0]),
        [0, 0.06, 0.12],
        lid,
        TRIM,
        0,
      );
    }
    // the dark inside, seen through the wheel arches
    const { ground, hood, L } = this.spec;
    const height = hood[0] - ground - 0.12;
    if (hollow) {
      // room to sit: only the engine bay and the boot are filled
      const fill = (from, to) =>
        kit.box(
          half2(this.half),
          height,
          to - from,
          '#0d0e0f',
          IDENTITY,
          0,
          ground + height / 2,
          (from + to) / 2,
        );
      fill(-L * 0.43, screen[0] + 0.05);
      fill(Math.max(rear[0] - 0.1, axles[1] - 0.25), L * 0.43);
      kit.box(half2(this.half), 0.05, L * 0.7, '#17181a', IDENTITY, 0, ground + 0.06, 0);
      return;
    }
    kit.box(this.half * 2 - 0.5, height, L * 0.86, '#0d0e0f', IDENTITY, 0, ground + height / 2, 0);
  }

  /**
   * A shape across the nose or tail, wrapped round the corners. outline: see carSpecs.js.
   * An outline starting at 0 is one piece, otherwise there is one on each side.
   */
  band(end, outline, y, out, color, group) {
    const place = end === 'front' ? this.atFront : this.atRear;
    const from = outline[0][0];
    const to = outline.at(-1)[0];
    const points = new Set([...steps(from, to, 10), ...outline.map((point) => point[0])]);
    const right = [...points].sort((a, b) => a - b);
    const whole = [
      ...right
        .slice()
        .reverse()
        .map((x) => -x),
      ...right.slice(from ? 0 : 1),
    ];
    const pieces = from ? [right, right.map((x) => -x)] : [whole];
    for (const columns of pieces) {
      const at = (x, row) => {
        const share = Math.abs(x);
        const edge = row <= 0 || row >= 1 || (from && share === from) || share === to;
        const height = y + lerp(along(outline, share, 1), along(outline, share, 2), row);
        return this.skin(place(x), height, edge ? 0.001 : out);
      };
      sheet(this.kit, columns, [0, 0.06, 0.5, 0.94, 1], at, color, group);
    }
  }

  /** A strip along both sides. */
  sideStrip(from, to, low, high, out, color, group) {
    for (const way of [-1, 1])
      sheet(
        this.kit,
        steps(from, to, 6),
        [0, 0.15, 0.85, 1],
        (z, row) => {
          const [x, y] = this.skin(this.atSide(z), lerp(low, high, row), row % 1 ? out : 0.001);
          return [x * way, y, z];
        },
        color,
        group,
      );
  }
}

/** Windows, posts and roof. */
function buildCabin(kit, spec, color) {
  const { H, belt, screen, rear, lean, pillars, quarter, roofStep = 0 } = spec;
  const foot = belt - 0.05;
  const eaves = H - 0.075 - roofStep; // where the sides meet the roof
  const half = spec.W / 2;
  const width = (up) => half - lerp(0.055, lean + 0.055, up);
  const BOW = 0.13 * (spec.van ? 0.6 : 1); // the windscreen curves back towards the sides
  const swell = (up) => Math.sin(up * Math.PI) * 0.035;
  const screenAt = (up, x) => lerp(screen[0], screen[1], up) - swell(up) + BOW * x * x;
  const rearAt = (up, x) => lerp(rear[0], rear[1], up) + swell(up) - BOW * 0.7 * x * x;
  const height = (up) => lerp(foot, eaves, up);
  const ups = [0, 0.05, 0.25, 0.5, 0.75, 0.93, 1];

  // each side is cut into posts and windows
  const posts = pillars.map(([z, size]) => [() => z, () => z + size, TRIM, 0]);
  const cuts = [
    [(up) => screenAt(up, 1), (up) => screenAt(up, 1) + 0.055, color, 'c'],
    ...posts,
    [(up) => rearAt(up, 1) - lerp(quarter[0], quarter[1], up), (up) => rearAt(up, 1), color, 'c'],
  ];
  for (const way of [-1, 1]) {
    const piece = (from, to, rows, paint, group) =>
      sheet(
        kit,
        steps(0, 1, 4),
        rows,
        (share, up) => [width(up) * way, height(up), lerp(from(up), to(up), share)],
        paint,
        group,
      );
    cuts.forEach(([from, to, paint, group], i) => {
      piece(from, to, ups, paint, group);
      if (!i) return;
      const before = cuts[i - 1][1];
      piece(before, from, [0, 0.05, 0.1], TRIM, 0);
      piece(before, from, [0.1, 0.3, 0.6, 0.93], GLASS, 'k');
      piece(before, from, [0.93, 1], color, 'c');
    });
  }

  // windscreen and rear window, each in a painted frame
  const POST = 0.93;
  for (const [at, top] of [
    [screenAt, 0.96],
    [rearAt, spec.pickup || spec.van ? 0.9 : 0.94],
  ]) {
    const piece = (from, to, rows, paint, group) =>
      sheet(kit, steps(from, to, 8), rows, (x, up) => [x * width(up), height(up), at(up, x)], paint, group);
    piece(-POST, POST, [0, 0.07], TRIM, 0);
    piece(-POST, POST, [0.07, 0.3, 0.6, top], GLASS, 'k');
    piece(-POST, POST, [top, 1], color, 'c');
    for (const way of [-1, 1]) piece(way * POST, way, ups, color, 'c');
  }

  // roof: rounded down to the eaves on every side
  const rise = H - eaves;
  const edge = (distance) => 1 - (1 - clamp(distance / 0.2)) ** 2;
  sheet(
    kit,
    [0, 0.015, 0.05, 0.1, 0.3, 0.5, 0.7, 0.9, 0.95, 0.985, 1],
    [-1, -0.985, -0.94, -0.86, -0.6, -0.3, 0, 0.3, 0.6, 0.86, 0.94, 0.985, 1],
    (share, x) => {
      const from = screenAt(1, x);
      const to = rearAt(1, x);
      const z = lerp(from, to, share);
      const round = edge(Math.min(z - from, to - z)) * edge((1 - Math.abs(x)) * width(1) * 1.6);
      return [x * width(1), eaves + round * (rise - CROWN * 0.6 * x * x), z];
    },
    color,
    'c',
  );
  if (spec.van || spec.old)
    for (const way of [-1, 1])
      kit.box(
        0.02,
        0.025,
        rear[1] - screen[1] - 0.1,
        TRIM,
        IDENTITY,
        way * width(1),
        eaves + 0.012,
        (screen[1] + rear[1]) / 2,
      );
  return { width, screenAt, rearAt };
}

const inset = (outline, x, y) => {
  const [from, to] = [outline[0][0], outline.at(-1)[0]];
  const middle = (from + to) / 2;
  return outline.map(([at, low, high]) => {
    const centre = (low + high) / 2;
    return [lerp(middle, at, x), lerp(centre, low, y), lerp(centre, high, y)];
  });
};

function buildNose(body, spec, color, bumperColor) {
  const { kit, front, half } = body;
  const { ground, lampY, lamps, grille } = spec;
  const bumperTop = Math.min(ground + 0.27, lampY - 0.11);
  const across = (to, low, high) => [
    [0, low, high],
    [to, low, high],
  ];
  body.band(
    'front',
    across(1, 0, bumperTop - ground),
    ground,
    0.035,
    bumperColor,
    bumperColor === TRIM ? 0 : 'c',
  );
  // the opening below, larger on newer cars
  const mouth = spec.mouth || 0.5;
  const tall = spec.mouth ? 0.13 : 0.07;
  body.band('front', across(mouth, 0, tall), ground + 0.035, 0.041, '#0b0c0d', 0);
  if (spec.mouth)
    body.band('front', across(mouth - 0.03, 0, 0.012), ground + 0.035 + tall / 2, 0.047, '#3a3d40', 'm');

  // grille
  body.band('front', grille, lampY, 0.008, '#0f1011', 0);
  const [, low, high] = grille[0];
  const reach = grille.at(-1)[0];
  const start = grille[0][0];
  const slat = spec.chrome ? CHROME : '#46494c';
  for (let i = 0; i < spec.slats; i++) {
    const y = lerp(low, high, (i + 0.5) / spec.slats);
    const line = [
      [start, y - 0.006, y + 0.006],
      [reach * 0.98, y - 0.006, y + 0.006],
    ];
    body.band('front', line, lampY, 0.016, slat, 'm');
  }
  for (let i = 0; i < (spec.bars || 0); i++) {
    const x = lerp(-reach, reach, (i + 0.5) / spec.bars);
    const [, , z] = body.skin(body.atFront(x), lampY, 0.02);
    kit.box(0.035, high - low - 0.02, 0.025, CHROME, IDENTITY, x * half, lampY, z, 0, 'm');
  }
  if (spec.chrome)
    for (const y of [low - 0.008, high + 0.004])
      body.band(
        'front',
        grille.map(([x]) => [x, y, y + 0.012]),
        lampY,
        0.018,
        CHROME,
        'm',
      );
  const [, , badgeZ] = body.skin(body.atFront(0), lampY, 0.02);
  kit.sph(0.038, CHROME, IDENTITY, 0, lampY + (low + high) / 2, badgeZ, 0.8, 0.35, 'm');

  // lamps: dark housing, silver bowl, and the bulb that shines at night
  body.band('front', inset(lamps, 1.05, 1.16), lampY, 0.006, '#15171a', 0);
  body.band('front', lamps, lampY, 0.014, LAMP_GLASS, 'm');
  body.band('front', inset(lamps, 0.55, 0.5), lampY, 0.02, '#fff6e2', spec.hollow ? 'h' : 1);
  const corner = lamps.at(-1)[0];
  if (spec.indicators === 'bumper')
    body.band(
      'front',
      [
        [0.66, -0.028, 0.028],
        [0.88, -0.028, 0.028],
      ],
      bumperTop - 0.09,
      0.045,
      '#d9791a',
      0,
    );
  else {
    const [, lampLow] = lamps.at(-1);
    body.band(
      'front',
      [
        [corner - 0.05, -0.02, 0.02],
        [corner, -0.02, 0.02],
      ],
      lampY + lampLow + 0.035,
      0.02,
      '#d9791a',
      0,
    );
  }
  if (spec.fogs) {
    body.band(
      'front',
      [
        [mouth + 0.07, -0.05, 0.05],
        [mouth + 0.27, -0.05, 0.05],
      ],
      ground + 0.1,
      0.042,
      '#0d0e0f',
      0,
    );
    const x = mouth + 0.17;
    for (const way of [-1, 1]) {
      const [fogX, y, z] = body.skin(body.atFront(x * way), ground + 0.1, 0.045);
      kit.sph(0.035, '#e9edf0', IDENTITY, fogX, y, z, 1, 0.5, 'm');
    }
  }
  plate(kit, Math.min(ground + 0.17, bumperTop - 0.05), front - 0.052);
}

function buildTail(body, spec, color, bumperColor) {
  const { kit, back, half } = body;
  const { ground, tailY, tails, W, H, rear } = spec;
  const bumperTop = Math.min(ground + 0.25, tailY - 0.13);
  body.band(
    'rear',
    [
      [0, 0, bumperTop - ground],
      [1, 0, bumperTop - ground],
    ],
    ground,
    0.035,
    bumperColor,
    bumperColor === TRIM ? 0 : 'c',
  );
  if (spec.tailPanel)
    body.band(
      'rear',
      [
        [0, -0.07, 0.07],
        [0.64, -0.07, 0.07],
      ],
      tailY,
      0.006,
      TRIM,
      0,
    );
  body.band('rear', tails, tailY, 0.012, '#5a0a08', 'c');
  body.band(
    'rear',
    inset(tails, 0.86, 0.42).map(([x, low, high]) => [x, low + 0.03, high + 0.03]),
    tailY,
    0.02,
    '#e01808',
    spec.hollow ? 'r' : 1,
  );
  body.band(
    'rear',
    inset(tails, 0.8, 0.14).map(([x, low, high]) => [x, low - 0.05, high - 0.05]),
    tailY,
    0.02,
    '#e6e2d8',
    0,
  );
  const plateY = spec.tailPanel ? tailY : spec.suv || spec.van ? tailY - 0.12 : tailY - 0.09;
  kit.box(W * 0.3, 0.03, 0.03, spec.chrome ? CHROME : TRIM, IDENTITY, 0, plateY + 0.1, back - 0.02, 0, 'm');
  plate(kit, plateY, back + 0.004);
  bar(
    kit,
    [W * 0.28, ground - 0.02, back - 0.3],
    [W * 0.28, ground - 0.02, back + 0.02],
    0.024,
    0.026,
    '#8b8f93',
    'm',
  );
  bar(
    kit,
    [W * 0.18, H - 0.03, rear[1] - 0.1],
    [W * 0.18, H + 0.24, rear[1] + 0.08],
    0.005,
    0.003,
    TRIM,
    0,
    5,
  );
  if (spec.wing) kit.box(half * 1.5, 0.03, 0.18, color, IDENTITY, 0, H - 0.05, rear[1] + 0.05, 0, 'c');
}

/** Door lines, handles, mirrors and mouldings. */
function buildSides(body, spec, color, R) {
  const { kit, half, axles, arch, front, back } = body;
  const { ground, belt, screen, rear, pillars, nose, end } = spec;
  const line = (z, low = ground + 0.07) =>
    body.sideStrip(z, z + 0.012, low, belt - 0.03, 0.0025, '#101112', 0);
  const last = rear[0] - spec.quarter[0] * 0.7;
  line(screen[0] + (spec.van ? 0.2 : 0.16), spec.van ? body.bottom(screen[0] + 0.2) + 0.02 : undefined);
  for (const [z, size] of pillars.slice(0, 2)) line(z + size / 2);
  if (!spec.van) line(last, body.bottom(last) + 0.02);
  const handle = spec.suv || spec.chrome ? CHROME : spec.blackBumper ? TRIM : color;
  for (const z of [
    ...pillars.slice(0, 1).map(([at]) => at - 0.14),
    ...(spec.van ? [pillars[0][0] + 0.2] : [last - 0.16]),
  ])
    body.sideStrip(z, z + 0.14, belt - 0.15, belt - 0.115, 0.028, handle, handle === TRIM ? 0 : 'm');
  const [ahead, behind] = [axles[0] + arch, axles[1] - arch];
  if (spec.strip) body.sideStrip(ahead + 0.06, behind - 0.06, belt - 0.33, belt - 0.28, 0.014, TRIM, 0);
  body.sideStrip(ahead + 0.02, behind - 0.02, ground, ground + 0.07, 0.008, TRIM, 0);
  if (spec.suv) body.sideStrip(ahead, behind, ground - 0.02, ground + 0.03, 0.12, TRIM, 0);
  // bumpers run on round the corners to the wheels
  const stripe = spec.stripes && pick(R, spec.stripes);
  if (stripe)
    for (const [low, high] of [
      [0.32, 0.18],
      [0.38, 0.35],
    ])
      body.sideStrip(front + nose + 0.02, back - end - 0.02, belt - low, belt - high, 0.004, stripe, 'c');
  if (spec.lowStripe)
    body.sideStrip(front + nose + 0.02, back - end - 0.02, belt - 0.4, belt - 0.36, 0.006, TRIM, 0);
  for (const way of [-1, 1]) {
    const z = screen[0] + (spec.van ? 0.12 : 0.3);
    const paint = spec.blackBumper || spec.van ? TRIM : color;
    kit.box(
      0.17,
      spec.van ? 0.2 : 0.12,
      0.08,
      paint,
      IDENTITY,
      way * (half + 0.055),
      belt + 0.09,
      z,
      way * 0.15,
      paint === TRIM ? 0 : 'c',
    );
    bar(
      kit,
      [way * 0.05, belt + 0.01, screen[0] - 0.02],
      [way * 0.05 + 0.4, belt + 0.07, screen[0] + 0.02],
      0.006,
      0.004,
      TRIM,
      0,
      5,
    );
  }
}

/** own: for the car you drive yourself, { color, ...changes to the numbers }. Its wheels turn, so they are built apart. */
export function buildCar(kit, name, R, own = null) {
  const spec = own ? { ...CARS[name], ...own, hollow: true } : CARS[name];
  const color = own ? own.color : pick(R, spec.colors);
  const bumperColor = !own && R() < (spec.blackBumper || 0) ? TRIM : color;
  const body = new Body(kit, spec);
  const { front, back, half } = body;
  if (!own)
    for (const x of [-half + 0.1, half - 0.1])
      for (const z of body.axles) vwheel(kit, x, z, spec.r, spec.r * 0.62, spec.wheels);
  body.build(color);
  const cabin = buildCabin(kit, spec, color);
  buildNose(body, spec, color, bumperColor);
  buildTail(body, spec, color, bumperColor);
  buildSides(body, spec, color, R);
  if (spec.pickup) buildPickupBed(kit, spec, color, R);
  if (spec.spareWheel) {
    kit.cyl(spec.r, 0.2, '#151515', turned(0, 1.02, back + 0.1), 0, 0, 0, spec.r, 20);
    kit.cyl(spec.r * 0.8, 0.22, color, turned(0, 1.02, back + 0.11), 0, 0, 0, spec.r * 0.8, 20, 'c');
  }
  if (spec.luggage || R() < (spec.roofRack || 0))
    luggage(kit, R, spec.H, spec.screen[1] + 0.25, spec.rear[1] - 0.12, cabin.width(1) - 0.05);
  const lampX = ((spec.lamps[0][0] + spec.lamps.at(-1)[0]) / 2) * half;
  return {
    ...(own && { body, spec }),
    length: spec.L,
    halfWidth: half,
    lamps: { x: lampX, front, back, y: spec.lampY, rearY: spec.tailY, built: true },
  };
}

function buildPickupBed(kit, spec, color, R) {
  const { W, L, rear, belt } = spec;
  const from = rear[0] + 0.06;
  const bedEnd = L / 2 - 0.06;
  const length = bedEnd - from;
  const middle = (from + bedEnd) / 2;
  kit.box(W - 0.24, 0.05, length - 0.1, '#17181a', IDENTITY, 0, belt + 0.015, middle);
  for (const x of [-W / 2 + 0.08, W / 2 - 0.08])
    kit.box(0.09, 0.16, length, color, IDENTITY, x, belt + 0.05, middle, 0, 'c');
  kit.box(W - 0.16, 0.16, 0.08, color, IDENTITY, 0, belt + 0.05, bedEnd, 0, 'c');
  bar(
    kit,
    [-W / 2 + 0.12, belt + 0.1, from + 0.12],
    [-W / 2 + 0.3, belt + 0.55, from + 0.05],
    0.035,
    0.035,
    CHROME,
    'm',
  );
  bar(
    kit,
    [W / 2 - 0.12, belt + 0.1, from + 0.12],
    [W / 2 - 0.3, belt + 0.55, from + 0.05],
    0.035,
    0.035,
    CHROME,
    'm',
  );
  bar(
    kit,
    [-W / 2 + 0.3, belt + 0.55, from + 0.05],
    [W / 2 - 0.3, belt + 0.55, from + 0.05],
    0.035,
    0.035,
    CHROME,
    'm',
  );
  if (R() < 0.6)
    for (let i = 0; i < 4; i++)
      kit.box(
        0.6,
        0.4,
        0.5,
        pick(R, ['#a8763a', '#7a5a34', '#c9b27a']),
        IDENTITY,
        (i % 2 ? 1 : -1) * 0.36,
        belt + 0.22,
        from + 0.45 + Math.floor(i / 2) * 0.55,
        R() * 0.2,
      );
}
