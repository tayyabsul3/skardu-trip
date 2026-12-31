// The black Sohrab bicycle: upright frame, rod brakes, full chain case, sprung saddle and a carrier
import * as THREE from 'three';
import { CHROME, IDENTITY, TRIM, bar, pick } from './parts.js';
import { seatedPerson } from './riders.js';

const WHEEL = 0.355;
const FRONT = -0.58;
const BACK = 0.58;
const PAINT = ['#14161a', '#14161a', '#14161a', '#123524', '#4a1216']; // nearly all of them were black
const GOLD = '#b8963e';

function wheel(kit, z) {
  const place = new THREE.Matrix4()
    .makeTranslation(0, WHEEL, z)
    .multiply(new THREE.Matrix4().makeRotationY(Math.PI / 2));
  kit.add(new THREE.TorusGeometry(WHEEL - 0.018, 0.018, 8, 34), '#17181a', place);
  kit.add(new THREE.TorusGeometry(WHEEL - 0.042, 0.01, 6, 32), CHROME, place, 'm');
  bar(kit, [-0.05, WHEEL, z], [0.05, WHEEL, z], 0.022, 0.022, CHROME, 'm', 10);
  const SPOKES = 18;
  for (let i = 0; i < SPOKES; i++) {
    const angle = (i / SPOKES) * Math.PI * 2;
    const side = i % 2 ? 0.03 : -0.03;
    const reach = WHEEL - 0.045;
    const tip = [0, WHEEL + Math.cos(angle) * reach, z + Math.sin(angle) * reach];
    bar(kit, [side, WHEEL, z], tip, 0.0025, 0.0025, CHROME, 'm', 3);
  }
}

function mudguard(kit, z, start, length, color) {
  const guard = new THREE.TorusGeometry(WHEEL + 0.022, 0.024, 5, 20, length);
  guard.scale(1, 1, 1.3);
  guard.rotateZ(start);
  guard.rotateY(Math.PI / 2);
  kit.add(guard, color, new THREE.Matrix4().makeTranslation(0, WHEEL, z), 'c');
}

/** What people carry on the back. */
const LOADS = {
  grass(kit) {
    for (const [x, y, size] of [
      [0, 1.0, 0.3],
      [-0.2, 0.96, 0.24],
      [0.2, 0.97, 0.24],
    ])
      kit.sph(size, '#5f7a35', IDENTITY, x, y, 0.62, 0.62, 1.3);
    kit.box(0.7, 0.03, 0.04, '#b9a36a', IDENTITY, 0, 1.14, 0.62);
  },
  milk(kit) {
    for (const x of [-0.24, 0.24]) {
      kit.cyl(0.13, 0.36, '#c3c7ca', IDENTITY, x, 0.62, 0.62, 0.13, 16, 'm');
      kit.cyl(0.08, 0.09, '#aeb2b6', IDENTITY, x, 0.84, 0.62, 0.11, 16, 'm');
    }
  },
  tiffin(kit) {
    for (const y of [0.86, 0.95, 1.04]) kit.cyl(0.085, 0.08, CHROME, IDENTITY, 0, y, 0.6, 0.085, 16, 'm');
  },
};

export function buildBicycle(kit, load, R) {
  const paint = pick(R, PAINT);
  wheel(kit, FRONT);
  wheel(kit, BACK);

  const seat = [0, 0.92, 0.2];
  const crank = [0, 0.3, 0.06];
  const neckTop = [0, 0.94, FRONT + 0.27];
  const neckLow = [0, 0.78, FRONT + 0.22];
  const tube = (from, to, size = 0.016) => bar(kit, from, to, size, size, paint, 'c', 10);
  tube([0, 0.84, 0.18], [0, 0.88, FRONT + 0.25]); // the level top bar
  tube(neckLow, crank, 0.018);
  tube(crank, seat, 0.016);
  tube(neckLow, neckTop, 0.022);
  for (const x of [-0.05, 0.05]) {
    tube([x * 0.7, 0.78, FRONT + 0.22], [x, WHEEL, FRONT], 0.012);
    tube([x, 0.31, 0.08], [x, WHEEL, BACK], 0.01);
    tube([x * 0.5, 0.82, 0.17], [x, WHEEL, BACK], 0.009);
    bar(kit, [x * 1.3, 0.76, 0.46], [x * 1.1, WHEEL, BACK + 0.02], 0.006, 0.006, TRIM);
  }
  for (const height of [0.79, 0.82])
    kit.box(0.042, 0.008, 0.05, GOLD, IDENTITY, 0, height, FRONT + 0.225, 0, 'm');
  kit.box(0.026, 0.05, 0.3, GOLD, IDENTITY, 0, 0.6, -0.12, 0, 'c', 0.62); // the name on the frame

  mudguard(kit, FRONT, 0.35, 2.0, paint);
  mudguard(kit, BACK, 0.25, 2.5, paint);
  kit.box(0.035, 0.12, 0.012, '#e9e6da', IDENTITY, 0, 0.42, BACK + WHEEL + 0.015); // white tail patch
  kit.box(0.045, 0.045, 0.02, '#b3121b', IDENTITY, 0, 0.55, BACK + WHEEL - 0.02);

  // full chain case, cranks and pedals
  kit.box(0.035, 0.15, 0.56, paint, IDENTITY, 0.075, 0.325, 0.32, 0, 'c', -0.05);
  bar(kit, [0.055, 0.3, 0.06], [0.095, 0.3, 0.06], 0.11, 0.11, paint, 'c', 20);
  for (const side of [-1, 1]) {
    const y = 0.3 + side * 0.15;
    bar(kit, [side * 0.1, 0.3, 0.06], [side * 0.11, y, 0.09 * side], 0.011, 0.009, CHROME, 'm');
    kit.box(0.1, 0.025, 0.08, '#1c1c1c', IDENTITY, side * 0.17, y, 0.09 * side);
  }

  // sprung leather saddle, carrier and stand
  kit.sph(0.115, '#4a2a18', IDENTITY, 0, 0.98, 0.26, 0.36, 1.05);
  kit.sph(0.05, '#4a2a18', IDENTITY, 0, 0.975, 0.13, 0.5, 1.7);
  for (const x of [-0.06, 0.06]) bar(kit, [x, 0.9, 0.29], [x, 0.96, 0.31], 0.022, 0.022, CHROME, 'm', 8);
  for (const x of [-0.07, 0, 0.07]) bar(kit, [x, 0.77, 0.36], [x, 0.77, 0.82], 0.006, 0.006, TRIM);
  for (const z of [0.38, 0.6, 0.8]) bar(kit, [-0.07, 0.77, z], [0.07, 0.77, z], 0.006, 0.006, TRIM);

  // upright handlebar with rod brakes, bell and lamp
  const grip = [0.25, 1.03, FRONT + 0.46];
  bar(kit, neckTop, [0, 1.04, FRONT + 0.27], 0.012, 0.012, CHROME, 'm');
  for (const side of [-1, 1]) {
    const bend = [side * 0.24, 1.07, FRONT + 0.28];
    bar(kit, [0, 1.04, FRONT + 0.26], bend, 0.011, 0.011, CHROME, 'm');
    bar(kit, bend, [side * grip[0], grip[1], grip[2]], 0.011, 0.011, CHROME, 'm');
    bar(
      kit,
      [side * 0.25, 1.05, FRONT + 0.37],
      [side * grip[0], grip[1], grip[2] + 0.02],
      0.017,
      0.017,
      '#1b1b1b',
    );
    bar(
      kit,
      [side * 0.2, 1.02, FRONT + 0.29],
      [side * 0.24, 1.0, FRONT + 0.42],
      0.005,
      0.005,
      CHROME,
      'm',
      5,
    );
  }
  bar(kit, [0.03, 1.02, FRONT + 0.25], [0.03, 0.74, FRONT + 0.18], 0.004, 0.004, CHROME, 'm', 5);
  kit.sph(0.03, CHROME, IDENTITY, -0.12, 1.09, FRONT + 0.27, 0.7, 1, 'm');
  bar(kit, [0, 0.86, FRONT + 0.2], [0, 0.86, FRONT + 0.11], 0.035, 0.05, CHROME, 'm', 14);

  seatedPerson(kit, R, 0, 1.04, 0.26, {
    hands: [grip[0], grip[1] + 0.02, grip[2] - 0.02],
    feet: [0.17, 0.32, 0.02],
    scarf: R() < 0.45,
  });
  LOADS[load]?.(kit);
  return {
    length: 1.87,
    halfWidth: 0.34,
    bike: true,
    unlit: true,
    lamps: { x: 0, front: FRONT, back: BACK + WHEEL, y: 0.86, rearY: 0.5 },
  };
}
