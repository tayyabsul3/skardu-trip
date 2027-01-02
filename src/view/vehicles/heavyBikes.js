// What makes a big bike big: fairings, screens, hand guards. Drawn on top of the shared frame in machine.js
import * as THREE from 'three';
import { coat } from '../engine/gfx.js';
import { clamp, lerp } from '../../model/world.js';
import { poly } from './hard.js';

const tinted = (opacity) =>
  new THREE.MeshPhysicalMaterial({
    color: '#26313a',
    roughness: 0.05,
    clearcoat: 1,
    transparent: true,
    opacity,
    side: THREE.DoubleSide,
    depthWrite: false,
  });

/** A bent screen. rows: [y, z, half width] from the foot up. */
function windscreen(rows, bend) {
  const points = [];
  const index = [];
  const ACROSS = 12;
  rows.forEach(([y, z, half], row) => {
    for (let i = 0; i <= ACROSS; i++) {
      const x = (i / ACROSS) * 2 - 1;
      points.push(x * half, y - x * x * 0.02, z + x * x * bend);
      if (row && i) {
        const at = row * (ACROSS + 1) + i;
        index.push(at, at - 1, at - ACROSS - 2, at, at - ACROSS - 2, at - ACROSS - 1);
      }
    }
  });
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  return geometry;
}

/** Narrower towards the front, like the bow of a boat. */
const bow = (front, back, tip) => (x, y, z) => lerp(tip, 1, clamp((z - front) / (back - front)) ** 0.6);

function sportFairing({ frame, body, M, paint, dark, lensM }) {
  const white = coat('#e9ebee', { metalness: 0.1 });
  const nose = [
    [-0.84, 0.83],
    [-0.76, 0.95],
    [-0.6, 1.06],
    [-0.4, 1.05],
    [-0.34, 0.82],
    [-0.46, 0.77],
    [-0.72, 0.77],
  ];
  const side = [
    [-0.46, 0.84],
    [-0.12, 0.84],
    [-0.02, 0.66],
    [0.1, 0.42],
    [0.06, 0.3],
    [-0.24, 0.3],
    [-0.33, 0.46],
    [-0.33, 0.66],
  ];
  const belly = [
    [-0.3, 0.44],
    [0.1, 0.4],
    [0.22, 0.24],
    [0.12, 0.19],
    [-0.2, 0.2],
    [-0.32, 0.32],
  ];
  const tail = [
    [0.36, 0.78],
    [0.98, 0.91],
    [1.06, 0.87],
    [0.96, 0.8],
    [0.5, 0.68],
  ];
  const vent = [
    [-0.28, 0.62],
    [-0.12, 0.66],
    [-0.1, 0.56],
    [-0.24, 0.48],
  ];
  frame.add(
    M(body(poly(nose), 0.36, 0.05, bow(-0.84, -0.45, 0.45)), paint),
    M(body(poly(side), 0.43, 0.04, bow(-0.46, -0.15, 0.72)), paint),
    M(body(poly(belly), 0.37, 0.05, bow(-0.32, 0, 0.7)), white),
    M(body(poly(tail), 0.2, 0.03), white),
    M(body(poly(vent), 0.437, 0.01), dark),
    M(
      windscreen(
        [
          [1.02, -0.66, 0.13],
          [1.12, -0.57, 0.15],
          [1.2, -0.47, 0.13],
        ],
        0.14,
      ),
      tinted(0.45),
    ),
  );
  for (const way of [-1, 1]) {
    const lamp = M(
      new THREE.SphereGeometry(0.045, 20, 12).scale(1, 0.62, 0.5),
      lensM,
      way * 0.062,
      0.885,
      -0.8,
    );
    lamp.rotation.set(0.5, way * -0.5, way * 0.25);
    frame.add(lamp);
  }
}

function tourerParts({ frame, steer, onBars, body, M, paint, dark, chrome }) {
  const beak = [
    [-1.02, 0.79],
    [-0.7, 0.92],
    [-0.5, 0.93],
    [-0.5, 0.82],
    [-0.74, 0.81],
  ];
  const shroud = [
    [-0.42, 0.9],
    [-0.14, 0.95],
    [-0.04, 0.8],
    [-0.2, 0.62],
    [-0.36, 0.66],
  ];
  frame.add(
    M(body(poly(beak), 0.17, 0.02, bow(-1.02, -0.6, 0.35)), paint),
    M(body(poly(shroud), 0.45, 0.03, bow(-0.42, -0.16, 0.8)), paint),
  );
  const screen = M(
    windscreen(
      [
        [1.02, -0.6, 0.15],
        [1.2, -0.54, 0.18],
        [1.38, -0.46, 0.15],
      ],
      0.1,
    ),
    tinted(0.3),
  );
  screen.position.copy(onBars(0, 0, 0));
  steer.add(screen);
  for (const way of [-1, 1]) {
    const guard = M(new THREE.CylinderGeometry(0.06, 0.06, 0.15, 20, 1, true, -0.9, 1.8), dark);
    guard.material = coat('#17181b', { side: THREE.DoubleSide });
    guard.position.copy(onBars(way * 0.335, 1.09, -0.3));
    guard.rotation.set(0, Math.PI, Math.PI / 2 + way * 0.25);
    steer.add(guard);
  }
  // the plate under the engine
  const skid = M(new THREE.BoxGeometry(0.24, 0.012, 0.36), chrome, 0, 0.215, -0.02);
  skid.rotation.x = -0.06;
  frame.add(skid);
}

const PARTS = { gsxr600: sportFairing, trk502: tourerParts };
/** parts: the groups and materials of buildMachine(). */
export const dressHeavyBike = (parts) => PARTS[parts.kind](parts);
