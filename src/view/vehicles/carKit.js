// What a workshop in Pindi bolts onto a car: spoilers, flares, scoops, light bars
import * as THREE from 'three';
import { IDENTITY, TRIM, bar } from './parts.js';

const RED = '#b3141a';
const CARBON = '#15171a';
const at = (x, y, z) => new THREE.Matrix4().makeTranslation(x, y, z);

/** A dark rim round each wheel arch. */
function flares({ kit, body }, out, color = TRIM) {
  for (const way of [-1, 1])
    for (const axle of body.axles) {
      const arc = new THREE.TorusGeometry(body.arch + 0.01, 0.045, 8, 26, Math.PI * 1.06);
      arc
        .rotateZ(-0.09)
        .scale(1, 1, 1.5)
        .rotateY(Math.PI / 2);
      kit.add(arc, color, at(way * (body.half - 0.03 + out), body.spec.r, axle));
    }
}
/** A splitter in front and a skirt along each side. */
function lowKit({ kit, body }, color) {
  const { ground } = body.spec;
  const lip = [
    [0, -0.05, 0.015],
    [1, -0.05, 0.015],
  ];
  body.band('front', lip, ground, 0.085, color, 0);
  body.band('rear', lip, ground, 0.07, color, 0);
  const [from, to] = [body.axles[0] + body.arch + 0.03, body.axles[1] - body.arch - 0.03];
  for (const way of [-1, 1])
    kit.box(0.07, 0.09, to - from, color, IDENTITY, way * (body.half - 0.01), ground - 0.01, (from + to) / 2);
}
function pipes({ kit, body }, spots) {
  const { ground } = body.spec;
  for (const x of spots) {
    const z = body.back + 0.04;
    bar(kit, [x, ground + 0.03, z - 0.3], [x, ground + 0.03, z + 0.03], 0.045, 0.05, '#c9ccd0', 'm', 18);
    bar(kit, [x, ground + 0.03, z + 0.02], [x, ground + 0.03, z + 0.034], 0.04, 0.04, '#050505', 0, 16);
  }
  return spots.map((x) => new THREE.Vector3(x, ground + 0.03, body.back + 0.08));
}
const bonnet = (body, z) => body.top(z) + 0.03;
/** Two racing stripes over bonnet and roof, and one along the sides. */
function stripes({ kit, body }, color) {
  const { screen, H, rear, belt } = body.spec;
  const from = body.front + 0.16;
  const COUNT = 7;
  for (const x of [-0.13, 0.13]) {
    for (let i = 0; i < COUNT; i++) {
      const [a, b] = [i, i + 1].map((n) => from + ((screen[0] - 0.03 - from) * n) / COUNT);
      const [ya, yb] = [bonnet(body, a), bonnet(body, b)];
      const long = Math.hypot(b - a, yb - ya) + 0.004;
      const slope = -Math.atan2(yb - ya, b - a);
      kit.box(0.15, 0.008, long, color, IDENTITY, x, (ya + yb) / 2 + 0.006, (a + b) / 2, 0, 'c', slope);
    }
    kit.box(
      0.15,
      0.008,
      rear[1] - screen[1] - 0.16,
      color,
      IDENTITY,
      x,
      H + 0.0,
      (rear[1] + screen[1]) / 2,
      0,
      'c',
    );
  }
  body.sideStrip(
    body.axles[0] + body.arch,
    body.axles[1] - body.arch,
    belt - 0.42,
    belt - 0.34,
    0.006,
    color,
    'c',
  );
}
function scoop({ kit, body }, z, color) {
  const y = bonnet(body, z);
  kit.box(0.36, 0.075, 0.34, color, IDENTITY, 0, y + 0.02, z, 0, 'c', 0.1);
  kit.box(0.3, 0.045, 0.02, '#050505', IDENTITY, 0, y + 0.03, z - 0.172);
}

/** Each returns where its exhausts end. */
const KITS = {
  alto(car) {
    const { kit, body } = car;
    const { H, rear, W } = body.spec;
    flares(car, 0.02);
    lowKit(car, CARBON);
    stripes(car, CARBON);
    scoop(car, body.spec.screen[0] - 0.34, CARBON);
    // roof spoiler
    kit.box(W * 0.68, 0.03, 0.26, CARBON, IDENTITY, 0, H - 0.015, rear[1] + 0.1, 0, 0, 0.1);
    for (const way of [-1, 1])
      kit.box(0.025, 0.1, 0.24, CARBON, IDENTITY, way * W * 0.34, H - 0.03, rear[1] + 0.1);
    kit.box(0.05, 0.05, 0.13, RED, IDENTITY, -0.42, body.spec.ground + 0.08, body.front - 0.08); // tow hook
    return pipes(car, [0.4]);
  },
  civic(car) {
    const { kit, body } = car;
    const { W, rear } = body.spec;
    flares(car, 0.045, car.color);
    lowKit(car, CARBON);
    for (const way of [-1, 1])
      for (const z of [-0.18, -0.42])
        kit.box(
          0.3,
          0.012,
          0.09,
          CARBON,
          IDENTITY,
          way * 0.36,
          bonnet(body, body.spec.screen[0] + z),
          body.spec.screen[0] + z,
          0,
          0,
          0.16,
        );
    // the wing stands on two struts on the boot lid
    const y = body.top(body.back - 0.3) + 0.06;
    const z = body.back - 0.24;
    kit.box(W * 0.94, 0.028, 0.3, CARBON, IDENTITY, 0, y + 0.3, z, 0, 0, -0.12);
    for (const way of [-1, 1]) {
      kit.box(0.02, 0.17, 0.34, CARBON, IDENTITY, way * W * 0.47, y + 0.28, z);
      kit.box(0.025, 0.32, 0.1, CARBON, IDENTITY, way * 0.42, y + 0.14, z - 0.02, 0, 0, 0.22);
    }
    for (const x of [-0.45, -0.15, 0.15, 0.45])
      kit.box(0.02, 0.1, 0.2, CARBON, IDENTITY, x, body.spec.ground, body.back);
    // a shark's fin and a red line round the grille
    kit.box(0.03, 0.07, 0.16, CARBON, IDENTITY, 0, body.spec.H + 0.03, rear[1] - 0.15);
    const line = [
      [0, -0.006, 0.006],
      [0.44, -0.006, 0.006],
    ];
    body.band('front', line, body.spec.lampY + 0.045, 0.02, RED, 'c');
    return pipes(car, [-0.52, -0.38, 0.38, 0.52]);
  },
  revo(car) {
    const { kit, body, color } = car;
    const { H, W, screen, rear, belt, ground, lampY } = body.spec;
    flares(car, 0.06);
    const nose = body.front - 0.13;
    // steel bumper with a hoop, hooks in red and two round lamps
    kit.box(W * 0.98, 0.26, 0.24, CARBON, IDENTITY, 0, ground + 0.13, nose + 0.05);
    kit.box(W * 0.7, 0.07, 0.25, RED, IDENTITY, 0, ground - 0.03, nose + 0.1);
    for (const way of [-1, 1]) {
      bar(
        kit,
        [way * 0.52, ground + 0.24, nose],
        [way * 0.36, lampY + 0.2, nose + 0.02],
        0.032,
        0.032,
        CARBON,
      );
      kit.sph(0.085, '#e9edf0', IDENTITY, way * 0.25, ground + 0.36, nose - 0.02, 1, 0.5, 'h');
      bar(
        kit,
        [way * (W / 2 + 0.07), ground - 0.04, body.axles[0] + 0.6],
        [way * (W / 2 + 0.07), ground - 0.04, body.axles[1] - 0.6],
        0.045,
        0.045,
        CARBON,
      );
    }
    bar(kit, [-0.36, lampY + 0.2, nose + 0.02], [0.36, lampY + 0.2, nose + 0.02], 0.032, 0.032, CARBON);
    scoop(car, screen[0] - 0.42, color);
    // light bar and basket on the roof
    kit.box(1.14, 0.09, 0.08, CARBON, IDENTITY, 0, H + 0.1, screen[1] + 0.08);
    for (let i = 0; i < 10; i++)
      kit.box(0.09, 0.06, 0.02, '#fff6e2', IDENTITY, -0.495 + i * 0.11, H + 0.1, screen[1] + 0.03, 0, 'h');
    for (const way of [-1, 1])
      bar(
        kit,
        [way * 0.58, H + 0.1, screen[1] + 0.25],
        [way * 0.58, H + 0.1, rear[1] - 0.1],
        0.02,
        0.02,
        CARBON,
      );
    for (let i = 0; i < 6; i++) {
      const z = screen[1] + 0.25 + (i * (rear[1] - screen[1] - 0.35)) / 5;
      bar(kit, [-0.58, H + 0.05, z], [0.58, H + 0.05, z], 0.014, 0.014, CARBON);
    }
    // snorkel up the left windscreen post
    const x = -W / 2 - 0.03;
    bar(
      kit,
      [x, belt - 0.18, screen[0] - 0.5],
      [x, belt + 0.02, screen[0] - 0.02],
      0.05,
      0.045,
      CARBON,
      0,
      12,
    );
    bar(
      kit,
      [x, belt, screen[0] - 0.05],
      [x + 0.14, H + 0.02, screen[1] + 0.02],
      0.045,
      0.042,
      CARBON,
      0,
      12,
    );
    kit.box(0.11, 0.15, 0.12, CARBON, IDENTITY, x + 0.14, H + 0.09, screen[1] + 0.02);
    return pipes(car, [0.55]);
  },
};
export const addKit = (name, car) => KITS[name](car);
export const stockPipe = (car) => [
  new THREE.Vector3(car.body.spec.W * 0.28, car.body.spec.ground - 0.02, car.body.back + 0.03),
];
