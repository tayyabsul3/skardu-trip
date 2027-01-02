// Traffic models: vans, buses, trucks, rickshaws and motorbikes, and the list of everything you meet on Pakistani roads.
// Front is -z, the ground is y = 0, sizes are real metres.
import * as THREE from 'three';
import { patch, shading, std, coat, canvasTex } from '../engine/gfx.js';
import { Kit } from '../engine/kit.js';
import { extrude, poly, thin } from './hard.js';
import { rng } from '../../model/world.js';
import { buildBicycle } from './bicycle.js';
import { CARS, buildCar } from './cars.js';
import { seatedPerson, standingPerson } from './riders.js';
import { CHROME, GLASS, IDENTITY, TRIM, bar, luggage, pick, plate, vwheel } from './parts.js';

const FAR_AWAY = 75; // metres
const FAR_CELL = 0.12;
const mesh = (geometry, material, x = 0, y = 0, z = 0, turnX = 0, turnY = 0, turnZ = 0) => {
  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.set(x, y, z);
  mesh.rotation.set(turnX, turnY, turnZ);
  mesh.castShadow = mesh.receiveShadow = true;
  return mesh;
};

// ---------- truck art, paint and wheels
function truckArt(seed) {
  const R = rng(seed),
    COLORS = ['#c8102e', '#f2b705', '#0a7d4f', '#1750a5', '#e8590c', '#8e2a8b', '#12a4b5'],
    anyColor = () => COLORS[(R() * 7) | 0];
  return canvasTex(512, 256, (ctx, width, height) => {
    // Pakistani truck art: borders, medallions, peacocks' eyes, flowers
    ctx.fillStyle = anyColor();
    ctx.fillRect(0, 0, width, height);
    for (let y = 0; y < 2; y++)
      for (let i = 0; i < 32; i++) {
        ctx.fillStyle = i % 2 ? '#f7d23e' : anyColor();
        ctx.beginPath();
        ctx.moveTo(i * 16, y ? height : 0);
        ctx.lineTo(i * 16 + 8, y ? height - 24 : 24);
        ctx.lineTo(i * 16 + 16, y ? height : 0);
        ctx.fill();
      }
    for (let panel = 0; panel < 4; panel++) {
      const x = 64 + panel * 128;
      ctx.fillStyle = '#fdf3d0';
      ctx.fillRect(x - 58, 32, 116, height - 64);
      ctx.fillStyle = anyColor();
      ctx.fillRect(x - 52, 38, 104, height - 76);
      const petals = 8 + ((R() * 5) | 0),
        petalColor = anyColor(),
        heartColor = anyColor();
      for (let radius = 46; radius > 6; radius -= 10)
        for (let i = 0; i < petals; i++) {
          const t = (i / petals) * 6.283 + radius;
          ctx.fillStyle = radius % 20 < 10 ? petalColor : heartColor;
          ctx.beginPath();
          ctx.ellipse(
            x + Math.cos(t) * radius * 0.6,
            height / 2 + Math.sin(t) * radius * 0.85,
            radius * 0.3,
            radius * 0.17,
            t,
            0,
            7,
          );
          ctx.fill();
        }
      ctx.fillStyle = '#fff';
      ctx.beginPath();
      ctx.arc(x, height / 2, 8, 0, 7);
      ctx.fill();
      for (const [i, j] of [
        [-1, -1],
        [1, -1],
        [-1, 1],
        [1, 1],
      ]) {
        ctx.fillStyle = '#f7d23e';
        for (let diamond = 0; diamond < 6; diamond++) {
          ctx.beginPath();
          ctx.arc(x + i * 40 + Math.cos(diamond) * 6, height / 2 + j * 74 + Math.sin(diamond) * 6, 4, 0, 7);
          ctx.fill();
        }
        ctx.fillStyle = '#c8102e';
        ctx.beginPath();
        ctx.arc(x + i * 40, height / 2 + j * 74, 4, 0, 7);
        ctx.fill();
      }
    }
  });
}
let sharedMaterials;
const vmats = () =>
  (sharedMaterials ||= {
    solid: patch(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.75 }), { key: 'base' }),
    c: patch(
      new THREE.MeshPhysicalMaterial({
        vertexColors: true,
        roughness: 0.4,
        metalness: 0.35,
        clearcoat: 1,
        clearcoatRoughness: 0.07,
      }),
      { key: 'base' },
    ),
    m: patch(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.18, metalness: 1 }), {
      key: 'base',
    }),
    k: patch(
      new THREE.MeshPhysicalMaterial({
        vertexColors: true,
        roughness: 0.08,
        metalness: 0.1,
        clearcoat: 1,
        clearcoatRoughness: 0.02,
      }),
      { key: 'base' },
    ),
  });
const arch = (shape, x, y, radius) => {
  shape.lineTo(x + radius, y);
  shape.absarc(x, y, radius, 0, Math.PI, false);
};

// ---------- vans and buses: a tall box with a sloping nose
const VANS = {
  coaster: { L: 6.99, W: 2.08, H: 2.6, r: 0.4, axles: [-2.1, 1.85], nose: 0.5, belt: 1.45, windows: 6 },
  bus: { L: 10.4, W: 2.45, H: 3.2, r: 0.5, axles: [-3.5, 2.7], nose: 0.3, belt: 1.75, windows: 7 },
};
const VAN_PAINT = {
  coaster: [
    ['#f0ede2', '#1d6b8e'],
    ['#f0ede2', '#b3541e'],
  ],
  bus: [
    ['#0f6b48', '#f2d23b'],
    ['#f3f1ea', '#c02032'],
    ['#1b4f9c', '#f3f1ea'],
  ],
};

function buildVan(kit, name, R) {
  const { L, W, H, r: wheelRadius, axles, nose, belt, windows } = VANS[name];
  const [paint, stripe] = pick(R, VAN_PAINT[name]);
  const front = -L / 2;
  const back = L / 2;
  const half = W / 2;
  const sill = wheelRadius + 0.02;
  const roof = H - 0.04;
  for (const x of [-half + 0.11, half - 0.11])
    for (const z of axles) vwheel(kit, x, z, wheelRadius, wheelRadius * 0.63);

  const shell = new THREE.Shape();
  shell.moveTo(back - 0.05, sill);
  arch(shell, axles[1], sill, wheelRadius * 1.2);
  arch(shell, axles[0], sill, wheelRadius * 1.2);
  shell.lineTo(front + 0.06, sill + 0.02);
  shell.quadraticCurveTo(front - 0.02, belt * 0.7, front + 0.12, belt - 0.18);
  shell.lineTo(front + 0.12 + nose * 0.8, roof - 0.2);
  shell.quadraticCurveTo(front + 0.2 + nose, roof, front + 0.5 + nose, roof);
  shell.lineTo(back - 0.25, roof);
  shell.quadraticCurveTo(back - 0.04, roof - 0.04, back - 0.03, roof - 0.35);
  shell.closePath();
  kit.add(extrude(shell, W, 0.08, 4), paint, IDENTITY, 'c');
  kit.box(W * 0.75, 0.45, L * 0.85, '#1a1a1a', IDENTITY, 0, sill + 0.15, 0);

  // windscreen follows the nose
  const glassBottom = [front + 0.13, belt - 0.12];
  const glassTop = [front + 0.1 + nose * 0.8, roof - 0.24];
  const screen = poly([
    glassBottom,
    glassTop,
    [glassTop[0] + 0.06, glassTop[1] - 0.02],
    [glassBottom[0] + 0.06, glassBottom[1] - 0.02],
  ]);
  kit.add(extrude(screen, W * 0.86, 0.01), GLASS, new THREE.Matrix4().makeTranslation(0, 0.02, -0.04), 'k');

  // side windows and doors
  const from = front + nose + 0.3;
  const spacing = (back - 0.12 - from) / windows;
  const glassHeight = roof - belt - 0.28;
  for (const side of [-1, 1]) {
    const x = side * (half + 0.004);
    for (let i = 0; i < windows; i++) {
      const z = from + spacing * (i + 0.5);
      kit.box(
        0.03,
        glassHeight,
        spacing - 0.09,
        GLASS,
        IDENTITY,
        x,
        belt + glassHeight / 2 + 0.06,
        z,
        0,
        'k',
      );
      if (i % 2 === 0)
        kit.box(
          0.012,
          roof - sill - 0.35,
          0.018,
          '#555',
          IDENTITY,
          x * 1.006,
          (roof + sill) / 2,
          z - spacing / 2,
        );
    }
    kit.box(0.02, 0.16, L * 0.92, stripe, IDENTITY, x, belt - 0.2, 0, 0, 'c');
    if (name === 'bus') kit.box(0.02, 0.4, L * 0.9, stripe, IDENTITY, x, belt - 0.62, 0, 0, 'c');
    kit.box(0.12, 0.24, 0.07, '#222', IDENTITY, side * (half + 0.12), belt + 0.12, front + nose * 0.7);
  }
  kit.box(W * 0.98, 0.22, 0.14, '#33363a', IDENTITY, 0, sill + 0.12, front + 0.02);
  kit.box(W * 0.98, 0.22, 0.14, '#33363a', IDENTITY, 0, sill + 0.12, back - 0.02);
  kit.box(W * 0.5, 0.15, 0.05, CHROME, IDENTITY, 0, belt * 0.62, front - 0.01, 0, 'm');
  kit.box(
    W * 0.75,
    glassHeight,
    0.03,
    GLASS,
    IDENTITY,
    0,
    belt + glassHeight / 2 + 0.06,
    back - 0.01,
    0,
    'k',
  );
  plate(kit, sill + 0.12, front - 0.06);
  plate(kit, belt * 0.62, back + 0.02);
  luggage(kit, R, H, from, back - 0.4, half - 0.05);
  kit.box(W * 0.9, 0.035, 0.035, '#ff8a1f', IDENTITY, 0, H + 0.02, front + nose + 0.4, 0, 'n');
  return {
    length: L,
    halfWidth: half,
    big: L > 6,
    lamps: { x: half - 0.21, front, back, y: belt * 0.62, rearY: belt * 0.75 },
  };
}

/** Suzuki Ravi: the small open truck every market uses. */
function buildRavi(kit, R) {
  const color = pick(R, ['#eeeeea', '#9fb2c4', '#d8d2b8']);
  const front = -1.62;
  for (const x of [-0.6, 0.6]) for (const z of [-1.05, 0.95]) vwheel(kit, x, z, 0.27, 0.17);
  const cab = new THREE.Shape();
  cab.moveTo(-0.3, 0.34);
  cab.lineTo(-0.72, 0.34);
  arch(cab, -1.05, 0.34, 0.32);
  cab.lineTo(front + 0.03, 0.36);
  cab.lineTo(front + 0.06, 1.0);
  cab.lineTo(front + 0.42, 1.6);
  cab.quadraticCurveTo(front + 0.5, 1.69, front + 0.7, 1.69);
  cab.lineTo(-0.36, 1.69);
  cab.closePath();
  kit.add(extrude(cab, 1.38, 0.06, 4), color, IDENTITY, 'c');
  const screen = poly([
    [front + 0.06, 1.06],
    [front + 0.38, 1.56],
    [front + 0.44, 1.54],
    [front + 0.12, 1.04],
  ]);
  kit.add(extrude(screen, 1.18, 0.01), GLASS, new THREE.Matrix4().makeTranslation(0, 0, -0.03), 'k');
  for (const side of [-1, 1]) {
    kit.box(0.03, 0.45, 0.58, GLASS, IDENTITY, side * 0.69, 1.32, -0.74, 0, 'k');
    kit.box(0.05, 0.36, 1.92, color, IDENTITY, side * 0.68, 0.86, 0.68, 0, 'c');
    kit.box(0.1, 0.16, 0.06, '#222', IDENTITY, side * 0.78, 1.2, -1.2);
  }
  kit.box(1.38, 0.07, 1.95, '#3a3c3e', IDENTITY, 0, 0.66, 0.67);
  kit.box(1.36, 0.36, 0.05, color, IDENTITY, 0, 0.86, 1.62, 0, 'c');
  kit.box(1.34, 0.15, 0.1, TRIM, IDENTITY, 0, 0.42, front);
  // vegetables, sacks or a gas cylinder delivery
  const cargo = pick(R, [['#c9b27a'], ['#5d8a3a', '#c8551f', '#c9a02c'], ['#2f7a4a', '#b3261e']]);
  for (let i = 0; i < 9; i++)
    kit.box(
      0.4,
      0.3 + R() * 0.2,
      0.52,
      pick(R, cargo),
      IDENTITY,
      ((i % 3) - 1) * 0.42,
      0.86 + R() * 0.12,
      0.08 + Math.floor(i / 3) * 0.58,
      R() * 0.2,
    );
  plate(kit, 0.42, front - 0.06);
  return {
    length: 3.23,
    halfWidth: 0.7,
    lamps: { x: 0.5, front, back: 1.63, y: 0.78, rearY: 0.55 },
  };
}

/** Three-wheeled auto rickshaw. */
function buildRickshaw(kit, R) {
  const color = pick(R, ['#1f7a3d', '#c9a51c', '#1c5fa8']);
  vwheel(kit, 0.03, -0.95, 0.22, 0.11);
  for (const x of [-0.52, 0.52]) vwheel(kit, x, 0.72, 0.22, 0.12);
  const tub = new THREE.Shape();
  tub.moveTo(1.12, 0.3);
  tub.lineTo(-0.72, 0.28);
  tub.quadraticCurveTo(-1.12, 0.45, -1.02, 0.98);
  tub.lineTo(-0.8, 1.02);
  tub.lineTo(-0.62, 0.5);
  tub.lineTo(0.1, 0.5);
  tub.lineTo(0.22, 0.95);
  tub.lineTo(1.12, 0.98);
  tub.closePath();
  kit.add(extrude(tub, 1.16, 0.06, 3), color, IDENTITY, 'c');
  kit.box(1.18, 0.06, 1.95, '#1b1b1b', IDENTITY, 0, 1.7, 0.14);
  kit.box(1.16, 0.72, 0.05, '#1b1b1b', IDENTITY, 0, 1.33, 1.08);
  kit.box(0.98, 0.55, 0.03, GLASS, IDENTITY, 0, 1.36, -0.88, 0, 'k', 0.2);
  for (const x of [-0.55, 0.55]) {
    bar(kit, [x, 1.0, -0.95], [x, 1.7, -0.8], 0.022, 0.022, '#333');
    bar(kit, [x, 0.95, 0.2], [x, 1.7, 0.2], 0.022, 0.022, '#333');
    kit.box(0.02, 0.4, 0.8, '#d43a6a', IDENTITY, x * 1.02, 1.48, 0.66);
  }
  kit.box(0.95, 0.12, 0.42, '#7a1f1f', IDENTITY, 0, 0.72, 0.62);
  seatedPerson(kit, R, 0, 0.62, -0.25, { hands: [0.24, 1.0, -0.68], scarf: R() < 0.4 });
  seatedPerson(kit, R, 0.22, 0.78, 0.6, {});
  plate(kit, 0.55, 1.15);
  return {
    length: 2.6,
    halfWidth: 0.62,
    lamps: { x: 0.36, front: -1.02, back: 1.12, y: 0.82, rearY: 0.6 },
  };
}

/** Spoked wheel seen edge-on from the side. */
function bikeWheel(kit, z, radius) {
  const place = new THREE.Matrix4()
    .makeTranslation(0, radius, z)
    .multiply(new THREE.Matrix4().makeRotationY(Math.PI / 2));
  kit.add(new THREE.TorusGeometry(radius - 0.035, 0.035, 8, 26), '#141414', place);
  kit.add(new THREE.TorusGeometry(radius - 0.075, 0.012, 6, 24), '#d3d6d9', place, 'm');
  bar(kit, [-0.05, radius, z], [0.05, radius, z], 0.05, 0.05, '#a5a8ab', 'm', 10);
  for (let i = 0; i < 12; i++) {
    const angle = (i / 12) * Math.PI * 2;
    const rimRadius = radius - 0.08;
    bar(
      kit,
      [0, radius, z],
      [0, radius + Math.cos(angle) * rimRadius, z + Math.sin(angle) * rimRadius],
      0.004,
      0.004,
      '#c9ccd0',
      'm',
      3,
    );
  }
}

/** Honda-style commuter: CD 70 or CG 125, with one of the loads you see every day. */
function buildMotorbike(kit, load, R) {
  const big = R() < 0.45; // CG 125, otherwise CD 70
  const paint = big ? pick(R, ['#15171a', '#a80f14']) : pick(R, ['#b3121b', '#15171a', '#1d3f8a']);
  const WHEEL = 0.3;
  const front = -0.62;
  const back = 0.6;
  bikeWheel(kit, front, WHEEL);
  bikeWheel(kit, back, WHEEL);
  // frame, engine, exhaust
  bar(kit, [0, 0.86, front + 0.26], [0, 0.42, -0.12], 0.025, 0.025, TRIM);
  bar(kit, [0, 0.8, front + 0.28], [0, 0.72, back - 0.05], 0.025, 0.025, TRIM);
  kit.box(0.2, 0.26, 0.3, '#8f9396', IDENTITY, 0, 0.42, 0.02, 0, 'm');
  bar(kit, [0, 0.46, -0.1], [0, 0.6, big ? -0.12 : -0.34], 0.075, 0.07, '#9da1a4', 'm', 12);
  bar(kit, [0.13, 0.36, -0.16], [0.15, 0.3, 0.2], 0.022, 0.03, '#d3d6d9', 'm');
  bar(kit, [0.15, 0.3, 0.2], [0.17, 0.4, 0.86], 0.042, 0.048, '#d3d6d9', 'm', 12);
  for (const x of [-0.09, 0.09]) {
    bar(kit, [x * 0.8, WHEEL, front], [x, 0.9, front + 0.24], 0.022, 0.026, '#c9ccd0', 'm');
    bar(kit, [x, WHEEL, back], [x, 0.68, back - 0.1], 0.026, 0.03, '#c9ccd0', 'm');
    kit.box(0.03, 0.2, 0.26, paint, IDENTITY, x * 1.25, 0.6, 0.28, 0, 'c');
  }
  // tank, seat, mudguards, lamps, bars
  const tank = new THREE.SphereGeometry(1, 18, 12);
  tank.scale(0.13, 0.11, 0.27);
  kit.add(tank, paint, new THREE.Matrix4().makeTranslation(0, 0.86, -0.1), 'c');
  kit.box(0.235, 0.035, 0.3, '#d9a520', IDENTITY, 0, 0.85, -0.1, 0, 'c');
  kit.box(0.24, 0.09, 0.68, '#17181a', IDENTITY, 0, 0.81, 0.42);
  for (const [z, startAngle] of [
    [front, 0.5],
    [back, 0.15],
  ]) {
    const guard = new THREE.TorusGeometry(WHEEL + 0.03, 0.035, 5, 14, 2.1);
    guard.scale(1, 1, 1.7);
    guard.rotateZ(startAngle);
    guard.rotateY(Math.PI / 2);
    kit.add(guard, z < 0 ? '#c9ccd0' : paint, new THREE.Matrix4().makeTranslation(0, WHEEL, z), 'c');
  }
  bar(kit, [-0.34, 1.02, front + 0.34], [0.34, 1.02, front + 0.34], 0.014, 0.014, '#c9ccd0', 'm');
  bar(kit, [0, 0.86, front + 0.26], [0, 1.02, front + 0.33], 0.03, 0.02, TRIM);
  kit.box(0.16, 0.15, 0.1, TRIM, IDENTITY, 0, 0.93, front + 0.14);
  for (const x of [-0.3, 0.3]) {
    bar(kit, [x, 1.02, front + 0.34], [x * 1.15, 1.2, front + 0.32], 0.007, 0.007, '#c9ccd0', 'm', 5);
    kit.box(0.11, 0.07, 0.02, TRIM, IDENTITY, x * 1.15, 1.22, front + 0.32);
  }
  plate(kit, 0.56, back + 0.3);

  const helmet = R() < 0.5 ? pick(R, ['#17181a', '#b3121b', '#e9e9e4']) : null;
  seatedPerson(kit, R, 0, 0.88, 0.2, {
    hands: [0.31, 1.03, front + 0.36],
    feet: [0.17, 0.34, 0.0],
    helmet,
    scarf: !helmet && R() < 0.5,
    bags: load === 'student' ? pick(R, ['#24406e', '#7a1f1f', '#2d3032']) : null,
  });
  let halfWidth = 0.38;
  if (load === 'family') {
    // a child on the tank and a passenger behind
    seatedPerson(kit, R, 0, 0.93, -0.04, { feet: [0.14, 0.7, -0.12], lean: 0.02 });
    seatedPerson(kit, R, 0, 0.88, 0.58, { shawl: pick(R, ['#8a2f56', '#2f5f58', '#1d1d22', '#a3703a']) });
  }
  if (load === 'pillion')
    seatedPerson(kit, R, 0, 0.88, 0.58, { hands: [0.16, 0.98, 0.26], feet: [0.18, 0.36, 0.42] });
  if (load === 'milk') {
    halfWidth = 0.6;
    for (const x of [-0.38, 0.38]) {
      kit.cyl(0.19, 0.5, '#c3c7ca', IDENTITY, x, 0.56, 0.52, 0.19, 18, 'm');
      kit.cyl(0.12, 0.12, '#aeb2b6', IDENTITY, x, 0.87, 0.52, 0.17, 18, 'm');
    }
  }
  if (load === 'delivery') {
    kit.box(0.48, 0.46, 0.46, '#c81f5c', IDENTITY, 0, 1.1, 0.72);
    kit.box(0.49, 0.06, 0.47, '#f1f1ea', IDENTITY, 0, 1.3, 0.72);
  }
  return {
    length: 1.95,
    halfWidth,
    bike: true,
    lamps: { x: 0, front: front + 0.09, back: back + 0.29, y: 0.94, rearY: 0.7 },
  };
}

/** Painted long-haul truck with a crown over the cab. */
function buildTruck(kit, group, seed, R) {
  const ORIGIN = IDENTITY;
  const artPaint = coat('#fff', { map: truckArt(seed), metalness: 0.1, roughness: 0.5, clearcoat: 0.7 }),
    paint = ['#b80f28', '#0a6d45', '#174a95', '#d8560c'][(R() * 4) | 0],
    yellow = '#eab72a';
  for (const x of [-1.02, 1.02]) {
    vwheel(kit, x, -2.7, 0.52, 0.32);
    vwheel(kit, x, 2.0, 0.52, 0.5);
    vwheel(kit, x, 3.12, 0.52, 0.5);
  }
  for (const x of [-0.42, 0.42]) kit.box(0.14, 0.26, 8, '#26241f', ORIGIN, x, 0.78, 0.2);
  kit.cyl(
    0.12,
    2,
    '#333',
    new THREE.Matrix4()
      .makeTranslation(0, 0.52, 2.55)
      .multiply(new THREE.Matrix4().makeRotationZ(Math.PI / 2)),
    0,
    0,
    0,
  );
  kit.box(0.5, 0.45, 1.1, '#8c9094', ORIGIN, 0.95, 0.72, -0.4, 0, 'm');
  kit.box(0.4, 0.4, 0.8, '#3b3a36', ORIGIN, -0.95, 0.72, -0.4);
  group.add(mesh(new THREE.BoxGeometry(2.36, 2.1, 5.5), artPaint, 0, 2.05, 1.4));
  for (const z of [-1.38, 0, 1.4, 2.8, 4.18])
    for (const x of [-1.2, 1.2]) kit.box(0.1, 2.35, 0.12, yellow, ORIGIN, x, 2.1, z, 0, 'c');
  for (const y of [1.0, 3.16])
    for (const x of [-1.21, 1.21]) kit.box(0.12, 0.14, 5.7, paint, ORIGIN, x, y, 1.4, 0, 'c');
  kit.box(2.5, 0.14, 0.12, yellow, ORIGIN, 0, 3.16, 4.2, 0, 'c');
  const load = mesh(new THREE.BoxGeometry(2.2, 0.9, 5.3, 6, 2, 12), std('#75643f', 1), 0, 3.5, 1.4),
    points = load.geometry.attributes.position;
  for (let i = 0; i < points.count; i++)
    if (points.getY(i) > 0)
      points.setY(
        i,
        0.5 - 0.42 * (points.getX(i) / 1.1) ** 2 + Math.sin(points.getZ(i) * 5 + points.getX(i) * 4) * 0.07,
      );
  load.geometry.computeVertexNormals();
  group.add(load);
  for (let i = 0; i < 5; i++) kit.box(2.3, 0.03, 0.05, '#c9b27a', ORIGIN, 0, 3.97, -0.7 + i * 1.05);
  const cabShape = new THREE.Shape();
  cabShape.moveTo(-1.62, 0.95);
  arch(cabShape, -2.7, 0.95, 0.62);
  cabShape.lineTo(-3.62, 0.95);
  cabShape.lineTo(-3.72, 1.7);
  cabShape.quadraticCurveTo(-3.7, 1.92, -3.5, 1.96);
  cabShape.lineTo(-3.25, 2.9);
  cabShape.lineTo(-1.62, 2.9);
  cabShape.closePath();
  kit.add(extrude(cabShape, 2.24, 0.07), paint, ORIGIN, 'c');
  kit.add(
    extrude(
      poly([
        [-3.54, 1.98],
        [-3.3, 2.8],
        [-3.26, 2.8],
        [-3.5, 1.98],
      ]),
      1.95,
      0.01,
    ),
    '#0d1419',
    new THREE.Matrix4().makeTranslation(0, 0, -0.03),
    'k',
  );
  kit.box(0.06, 0.86, 0.06, paint, ORIGIN, 0, 2.4, -3.45, 0, 'c', 0.27);
  for (const x of [-1.13, 1.13]) {
    kit.box(0.03, 0.62, 0.9, '#0d1419', ORIGIN, x, 2.45, -2.5, 0, 'k');
    kit.box(0.03, 0.05, 1.25, yellow, ORIGIN, x, 1.98, -2.5, 0, 'c');
    kit.box(0.06, 0.05, 0.16, '#d0d2d4', ORIGIN, x, 1.75, -2.05, 0, 'm');
    kit.box(0.3, 0.03, 0.03, '#999', ORIGIN, x * 1.12, 2.75, -3.3, 0, 'm');
    kit.box(0.2, 0.36, 0.05, '#d0d2d4', ORIGIN, x * 1.2, 2.5, -3.32, 0, 'm');
    kit.box(0.5, 0.06, 0.4, '#d0d2d4', ORIGIN, x * 0.95, 0.62, -1.75, 0, 'm');
  }
  // the "taj": painted crown towering over the cab
  const crownShape = new THREE.Shape();
  crownShape.moveTo(-1.2, 0);
  crownShape.lineTo(1.2, 0);
  crownShape.lineTo(1.28, 0.9);
  crownShape.quadraticCurveTo(0.6, 1.0, 0, 1.5);
  crownShape.quadraticCurveTo(-0.6, 1.0, -1.28, 0.9);
  crownShape.closePath();
  const crownGeometry = new THREE.ExtrudeGeometry(crownShape, {
      depth: 0.1,
      bevelEnabled: true,
      bevelSize: 0.03,
      bevelThickness: 0.03,
      bevelSegments: 2,
    }),
    uvs = crownGeometry.attributes.uv,
    crownPoints = crownGeometry.attributes.position;
  for (let i = 0; i < uvs.count; i++)
    uvs.setXY(i, crownPoints.getX(i) / 2.6 + 0.5, crownPoints.getY(i) / 1.5);
  group.add(mesh(crownGeometry, artPaint, 0, 2.95, -3.35, -0.14));
  group.add(mesh(new THREE.BoxGeometry(2.3, 0.9, 1.7), artPaint, 0, 3.38, -2.42));
  for (let i = 0; i < 13; i++)
    kit.sph(
      0.05,
      '#e9c23a',
      ORIGIN,
      -1.2 + i * 0.2,
      3.9 + (i > 0 && i < 12 ? 0.04 : 0) + Math.max(0, 0.55 - Math.abs(i - 6) * 0.11),
      -3.55,
      1,
      1,
      'm',
    );
  kit.box(2.5, 0.36, 0.22, '#d0d2d4', ORIGIN, 0, 0.72, -3.86, 0, 'm');
  for (const y of [1.12, 1.27, 1.42, 1.57]) kit.box(1.1, 0.07, 0.06, '#d0d2d4', ORIGIN, 0, y, -3.74, 0, 'm');
  kit.box(1.2, 0.68, 0.04, '#111', ORIGIN, 0, 1.34, -3.7);
  for (let i = 0; i < 17; i++) {
    kit.box(0.025, 0.3, 0.015, '#c9ccd0', ORIGIN, -1.12 + i * 0.14, 0.42, -3.9, 0, 'm');
    kit.sph(0.03, yellow, ORIGIN, -1.12 + i * 0.14, 0.26, -3.9);
  }
  for (const x of [-1, 1])
    kit.box(0.5, 0.45, 0.03, pick(R, ['#e8e2d0', '#f0c030', '#d03028']), ORIGIN, x, 0.5, 3.75);
  kit.box(2.3, 1.9, 0.08, paint, ORIGIN, 0, 2.05, 4.2, 0, 'c');
  for (const x of [-0.7, 0, 0.7]) kit.box(0.55, 1.5, 0.05, yellow, ORIGIN, x, 2.05, 4.25, 0, 'c');
  for (const chainX of [
    [-1.27, '#ff2bd0'],
    [1.27, '#27e0ff'],
  ])
    for (const y of [0.92, 3.26]) kit.box(0.05, 0.05, 5.5, chainX[1], ORIGIN, chainX[0], y, 1.4, 0, 'n');
  kit.box(2.3, 0.05, 0.05, '#58ff7a', ORIGIN, 0, 2.93, -3.62, 0, 'n');
  return {
    length: 8.6,
    halfWidth: 1.25,
    big: true,
    lamps: { x: 0.86, front: -3.86, back: 4.24, y: 1.0, rearY: 1.0 },
  };
}

export const vehicleMaterials = () => vmats();

/** The parts that shine at night. */
function addLamps(kit, { x, front, back, y, rearY }) {
  for (const side of x ? [-1, 1] : [0]) {
    const wide = x ? 0.27 : 0.13;
    kit.box(wide + 0.03, 0.17, 0.04, CHROME, IDENTITY, side * x, y, front + 0.01, 0, 'm');
    kit.box(wide, 0.14, 0.05, '#fff3d6', IDENTITY, side * x, y, front - 0.03, 0, 1);
    kit.box(wide * 0.75, 0.13, 0.05, '#e01808', IDENTITY, side * x, rearY, back + 0.02, 0, 1);
  }
}

/**
 * Everything on the road. speed is in world units per second.
 * highest: elevation limit in metres, for vehicles that stay in the plains.
 */
export const FLEET = [
  { model: 'truck', speed: 8 },
  { model: 'mehran', speed: 12 },
  { model: 'bike', load: 'solo', speed: 12 },
  { model: 'gli', speed: 15 },
  { model: 'hiace', speed: 14 },
  { model: 'bike', load: 'family', speed: 9.5, highest: 2200 },
  { model: 'bicycle', load: 'none', speed: 4.6, highest: 1400 },
  { model: 'bolan', speed: 11 },
  { model: 'alto', speed: 12.5 },
  { model: 'corolla', speed: 15.5 },
  { model: 'truck', speed: 7.5 },
  { model: 'cultusOld', speed: 13 },
  { model: 'bike', load: 'milk', speed: 9, highest: 1800 },
  { model: 'revo', speed: 15.5 },
  { model: 'mehran', speed: 11.5 },
  { model: 'coaster', speed: 12 },
  { model: 'rickshaw', speed: 7, highest: 1300 },
  { model: 'civic', speed: 16.5 },
  { model: 'khyber', speed: 12 },
  { model: 'bike', load: 'pillion', speed: 11 },
  { model: 'ravi', speed: 10 },
  { model: 'corolla86', speed: 11.5 },
  { model: 'cultus', speed: 13.5 },
  { model: 'bus', speed: 12.5 },
  { model: 'bicycle', load: 'milk', speed: 4.2, highest: 1400 },
  { model: 'fx', speed: 10.5 },
  { model: 'bike', load: 'delivery', speed: 12, highest: 1500 },
  { model: 'city', speed: 14.5 },
  { model: 'bolan', speed: 10.5 },
  { model: 'wagonr', speed: 12.5 },
  { model: 'truck', speed: 8.5 },
  { model: 'prado', speed: 16 },
  { model: 'bike', load: 'student', speed: 12.5 },
  { model: 'civicOld', speed: 15.5 },
  { model: 'every', speed: 11.5 },
  { model: 'rickshaw', speed: 6.6, highest: 1300 },
  { model: 'vitz', speed: 13.5 },
  { model: 'mehran', speed: 12.5 },
  { model: 'gli', speed: 14.5 },
  { model: 'bicycle', load: 'grass', speed: 3.8, highest: 1400 },
  { model: 'sportage', speed: 15.5 },
  { model: 'cuore', speed: 12 },
  { model: 'yaris', speed: 14.5 },
  { model: 'hiace', speed: 13.5 },
];

// From far away a vehicle is drawn with fewer triangles. Kept here and not in userData, because clone() copies
// userData as text, and copies of a vehicle share its shapes
const farOf = new WeakMap(); // geometry -> the simple one
const nearOf = new WeakMap(); // and back
function addFarShapes(group) {
  for (const part of group.children)
    if (part.isMesh && part.geometry.attributes.position.count > 600) {
      const far = thin(part.geometry, FAR_CELL);
      farOf.set(part.geometry, far);
      nearOf.set(far, part.geometry);
    }
}
export function showVehicleFrom({ group, dents }, metres) {
  if (dents) return;
  for (const part of group.children) {
    const near = nearOf.get(part.geometry) || part.geometry;
    if (part.isMesh) part.geometry = (metres > FAR_AWAY && farOf.get(near)) || near;
  }
}
/** Returns { group, length, halfWidth, height, big, bike } */
export function buildVehicle({ model, load }, seed, road) {
  const group = new THREE.Group();
  const kit = new Kit(0.03);
  const R = rng(seed);
  const rides = model === 'bike' || model === 'bicycle';
  if (rides) Object.assign(kit, { people: new Kit(0.03), looks: null }).people.looks = []; // they can fall off
  let shape;
  if (model === 'truck') shape = buildTruck(kit, group, seed, R);
  else if (model === 'bike') shape = buildMotorbike(kit, load, R);
  else if (model === 'bicycle') shape = buildBicycle(kit, load, R);
  else if (model === 'ravi') shape = buildRavi(kit, R);
  else if (model === 'rickshaw') shape = buildRickshaw(kit, R);
  else if (CARS[model]) shape = buildCar(kit, model, R);
  else shape = buildVan(kit, model, R);
  if (!shape.lamps.built && !shape.unlit) addLamps(kit, shape.lamps); // cars bring their own
  const { solid, glow, neon } = road.materials;
  const paints = { ...vmats(), n: neon };
  if (shading.lite) kit.cell = 0.045;
  kit.build(group, solid, glow, paints);
  addFarShapes(group);
  const height = new THREE.Box3().setFromObject(group).max.y;
  const add = (name, parts, visible) => {
    const people = new THREE.Group();
    Object.assign(people, { name, visible });
    parts.build(people, solid, glow, paints);
    group.add(people);
  };
  if (rides) {
    add('people', kit.people, true);
    // families only wobble, children do not get thrown about
    if (load !== 'family')
      for (const look of kit.people.looks) {
        const figure = new Kit(0.03);
        standingPerson(figure, look);
        add('fallen', figure, false);
      }
  }

  if (shape.unlit) return { group, height, big: false, ...shape };
  const beam = road.pool(shape.bike ? 3.4 : 5.5, shape.bike ? 11 : 15, '#ffe2b0', shape.bike ? 0.5 : 0.8);
  beam.position.set(0, 0.12, shape.lamps.front - (shape.bike ? 5.4 : 7.2));
  group.add(beam);
  if (model === 'truck') {
    const underglow = road.pool(5.4, 10, '#ff40c8', 0.5);
    underglow.position.set(0, 0.1, 0.6);
    group.add(underglow);
  }
  return { group, height, big: false, bike: false, ...shape };
}
