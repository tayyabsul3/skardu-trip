// One-off places that tell you which town this is, copied from photos of the real ones
import * as THREE from 'three';
import { jeepStand, panjaGate, silkPlaza, yadgar } from './areaBuildings.js';
import { person } from './people.js';
import { helicopter, margallaObelisk, societyGate } from './pindiBuildings.js';
import { chimney } from './townBuildings.js';
import { at, cable, gableRoof, pick, plot, stoneFace, window3d } from './townParts.js';

/** Hemisphere with a flat bottom at y. */
const dome = (kit, base, radius, color, x, y, z, rise = 1, glow = 0) =>
  kit.add(
    new THREE.SphereGeometry(radius, 22, 10, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, rise, 1),
    color,
    at(base, x, y, z),
    glow,
  );

/** Hasan Abdal: preheater tower, kiln, silos and clinker dome of a cement works. */
function cementPlant({ kit, base }) {
  const concrete = '#b5a992';
  const steel = '#8f999d';
  kit.box(92, 9, 46, '#a79d8a', base, 0, -4.35, -23);
  // preheater tower: open floors with cyclones inside
  for (let level = 0; level < 6; level++) {
    const y = level * 7;
    kit.box(13, 0.5, 13, concrete, base, 4, y + 7, -22);
    for (const x of [-6, 6])
      for (const z of [-6, 6]) kit.box(1, 7, 1, concrete, base, 4 + x, y + 3.5, -22 + z);
    kit.box(0.35, 9.4, 0.35, steel, base, 4, y + 3.5, -15.9, 0, 0, 0, 0.98);
    kit.box(12.6, 0.12, 0.12, '#d9a214', base, 4, y + 8.1, -15.5);
    if (level > 0)
      for (const x of [-2.6, 2.6]) {
        kit.cyl(1.9, 3, '#c2b7a0', base, 4 + x, y + 5, -22, 1.9, 14);
        kit.cyl(0.4, 2.6, '#c2b7a0', base, 4 + x, y + 2.2, -22, 1.9, 14);
      }
  }
  kit.cyl(1.1, 34, '#c9bfa9', base, 12.6, 23, -20, 1.1, 12);
  kit.box(6, 4, 6, steel, base, 4, 44.5, -22);
  // rotary kiln, very slightly tilted
  const kiln = at(base, 27, 5.6, -26).multiply(new THREE.Matrix4().makeRotationZ(Math.PI / 2 + 0.05));
  kit.cyl(1.7, 36, '#8a6a52', kiln, 0, 0, 0, 1.7, 18);
  for (const along of [-13, -4, 5, 14]) {
    kit.cyl(2, 0.8, '#5f5a55', kiln, 0, along, 0, 2, 18);
    kit.box(3, 5, 2.4, concrete, base, 27 - along, 2, -26);
  }
  // silos
  for (const [x, z] of [
    [-13, -14],
    [-13, -27],
    [-25, -27],
  ]) {
    kit.cyl(5, 25, '#cfc8b8', base, x, 12.5, z, 5, 24);
    kit.cyl(5.2, 0.9, '#a9a294', base, x, 25.2, z, 5.2, 24);
    for (const y of [6, 12, 18]) kit.cyl(5.05, 0.25, '#b0a998', base, x, y, z, 5.05, 24);
  }
  kit.box(26, 3, 3.4, steel, base, -19, 27.6, -27);
  dome(kit, base, 10.5, '#3b74b8', -33, 0, -13, 0.72);
  kit.cyl(10.6, 1.6, '#8f999d', base, -33, 0.8, -13, 10.6, 24);
  // conveyors
  const belt = (from, to) => {
    const [a, b] = [new THREE.Vector3(...from), new THREE.Vector3(...to)];
    const run = new THREE.Matrix4().lookAt(a, b, new THREE.Vector3(0, 1, 0));
    run.setPosition(a.clone().add(b).multiplyScalar(0.5));
    kit.box(2.1, 1.9, a.distanceTo(b), '#5f8f86', base.clone().multiply(run));
    for (const share of [0.3, 0.65]) {
      const foot = a.clone().lerp(b, share);
      kit.box(0.5, foot.y, 0.5, steel, base, foot.x, foot.y / 2, foot.z);
    }
  };
  belt([-31, 7, -13], [-2, 33, -20]);
  belt([42, 2, -10], [10, 21, -17]);
  chimney(kit, base, 24, -38, 52, 2.3, false);
  kit.box(16, 6, 9, '#c9bfa8', base, 27, 3, -8);
  gableRoof(kit, at(base, 27, 0, -8), 16, 9, 6, 0, 2, '#3f7fae', '#c9bfa8');
  for (let i = 0; i < 5; i++) kit.box(1.8, 1.5, 0.1, '#ffcf8a', base, 21 + i * 3, 3.6, -3.46, 0, 1);
  for (const y of [15, 29, 43]) kit.sph(0.35, '#ffd9a0', base, 10.6, y, -15.4, 1, 1, 'n');
}

/** Hasan Abdal: the white gurdwara with its pool. */
function gurdwara({ kit, base, R }) {
  const white = '#f1ecdf';
  const gold = '#d9a520';
  kit.box(26, 3, 20, '#cfc6b4', base, 0, -1.35, -9);
  kit.box(13, 7.6, 11, white, base, 0, 3.8, -11);
  for (const y of [3.7, 7.5]) kit.box(13.8, 0.35, 11.8, '#e2d9c4', base, 0, y, -11);
  for (let i = -2; i <= 2; i++)
    for (const y of [1.7, 5.5]) {
      kit.box(1.5, 2.3, 0.1, '#c9a25a', base, i * 2.45, y, -5.47);
      kit.box(1.2, 2, 0.12, '#ffce86', base, i * 2.45, y, -5.45, 0, 1);
      kit.add(
        new THREE.CylinderGeometry(0.75, 0.75, 0.1, 14, 1, false, 0, Math.PI)
          .rotateX(Math.PI / 2)
          .rotateZ(Math.PI / 2),
        '#c9a25a',
        at(base, i * 2.45, y + 1.15, -5.47),
      );
    }
  kit.cyl(2.9, 1.3, white, base, 0, 8.3, -11, 2.9, 18);
  dome(kit, base, 3, white, 0, 8.9, -11, 1.05);
  kit.cyl(0.09, 1.6, gold, base, 0, 12.7, -11);
  kit.sph(0.3, gold, base, 0, 12.4, -11);
  for (const x of [-6, 6])
    for (const z of [-6, -16]) {
      for (const dx of [-0.6, 0.6])
        for (const dz of [-0.6, 0.6]) kit.box(0.16, 1.7, 0.16, white, base, x + dx, 8.5, z + dz);
      kit.box(1.9, 0.18, 1.9, white, base, x, 9.4, z);
      dome(kit, base, 0.85, gold, x, 9.5, z, 1.05);
    }
  // pool in the courtyard
  kit.box(11, 0.4, 4.4, '#e9e2d0', base, 0, 0.25, -2.2);
  kit.box(10, 0.1, 3.5, '#3b8a94', base, 0, 0.43, -2.2);
  kit.cyl(0.12, 13, '#d98a1f', base, 10, 6.5, -5, 0.08, 8); // flag pole wrapped in saffron cloth
  kit.box(1.8, 1.1, 0.04, '#e0861a', base, 10.9, 12, -5, 0.2);
  for (let i = 0; i < 4; i++) person(kit, at(base, (R() - 0.5) * 16, 0.15, 0.6 + R(), R() * 6), R);
}

/** Taxila: a round stupa in ruins, with rows of small votive bases. */
function stupa({ kit, base, R }) {
  const stone = ['#a3967c', '#8f836b', '#b3a68b', '#7f745f'];
  kit.cyl(9.5, 3, '#94886f', base, 0, 0.2, -12, 9.3, 34);
  kit.cyl(7.6, 2.4, '#a3967c', base, 0, 2.6, -12, 7.3, 30);
  dome(kit, base, 6.9, '#9a8d73', 0, 3.7, -12, 0.62);
  kit.cyl(2.4, 1, '#857a63', base, 0.6, 7.7, -12, 1.6, 9);
  for (let i = 0; i < 44; i++) {
    const angle = (i / 44) * Math.PI * 2;
    kit.box(
      0.9,
      0.55 + R() * 0.3,
      0.4,
      pick(R, stone),
      base,
      Math.sin(angle) * 9.4,
      1.3 + (i % 3) * 0.25,
      -12 + Math.cos(angle) * 9.4,
      angle,
    );
  }
  for (let i = 0; i < 5; i++) kit.box(3, 0.3, 0.6, '#b3a68b', base, 0, 0.2 + i * 0.35, -2 - i * 0.5);
  for (const x of [-15, -11.5, 11.5, 15])
    for (const z of [-4, -10, -16]) {
      const height = 0.6 + R() * 1.1;
      kit.box(2.1, height, 2.1, pick(R, stone), base, x, height / 2, z);
      kit.box(1.5, 0.5, 1.5, pick(R, stone), base, x, height + 0.25, z);
      if (R() < 0.6) dome(kit, base, 0.65, pick(R, stone), x, height + 0.5, z);
    }
  kit.box(3.6, 1.5, 0.12, '#6b3a1e', base, 6.5, 1.7, 0.5);
  kit.painted(base, 8, 3.4, 1.05, 6.5, 1.7, 0.58);
  for (const x of [5, 8]) kit.box(0.12, 2, 0.12, '#55585a', base, x, 0.9, 0.45);
}

/** Abbottabad: grey stone church under a steep roof. */
function church({ kit, base, R }) {
  const stone = '#a39d90';
  kit.box(9, 9, 18, stone, base, 0, 1.4, -13);
  stoneFace(kit, base, 9, 5.6, 0, -3.98, R, ['#a8a294', '#979184', '#b3ad9f', '#8b8579']);
  // the ridge runs back from the road here
  const nave = at(base, 0, 0, -13, Math.PI / 2);
  gableRoof(kit, nave, 18, 9, 5.9, 0, 5, '#5d6468', stone);
  kit.box(3.4, 17, 3.4, stone, base, -6, 5.5, -6);
  for (const y of [6, 10.5]) kit.box(3.7, 0.3, 3.7, '#8b8579', base, -6, y, -6);
  kit.add(new THREE.ConeGeometry(2.7, 6.5, 4).rotateY(Math.PI / 4), '#5d6468', at(base, -6, 17.2, -6));
  kit.box(0.1, 1.3, 0.1, '#d8cfae', base, -6, 21, -6);
  kit.box(0.7, 0.1, 0.1, '#d8cfae', base, -6, 21.2, -6);
  for (const y of [8.2, 12.2]) window3d(kit, base, -6, y, -4.28, 0.8, 1.6, R);
  kit.box(1.7, 3, 0.14, '#5a3a24', base, 0, 1.5, -3.92);
  kit.add(new THREE.CircleGeometry(1.1, 20), '#ffce86', at(base, 0, 6.3, -3.9), 1);
  for (const side of [-1, 1])
    for (let z = -7; z > -21; z -= 3.4) {
      kit.box(0.1, 2.6, 1, '#ffce86', base, side * 4.53, 2.7, z, 0, 1);
      kit.box(0.7, 4.6, 0.6, '#8b8579', base, side * 4.8, 2, z - 1.7);
    }
}

/** Chilas: a dark boulder covered in old carvings of ibex and stupas. */
function rockArt({ kit, base, R }) {
  const rock = (radius, x, z, flat, turn) =>
    kit.add(
      new THREE.DodecahedronGeometry(radius, 1).scale(1.25, flat, 1),
      pick(R, ['#5a4a3e', '#4f4238', '#66564a']),
      at(base, x, radius * flat * 0.45, z, turn),
    );
  rock(3.4, 0, -5, 0.95, 0.3);
  rock(2.1, -5.6, -3.4, 0.8, 1.2);
  rock(1.7, 5, -3, 0.7, 2.1);
  const slab = at(base, 0, 1.65, -1.62).multiply(new THREE.Matrix4().makeRotationX(-0.16));
  kit.box(4.4, 2.7, 0.35, '#54453a', slab, 0, 0, 0);
  const mark = (x, y, width, height, turn = 0) =>
    kit.box(width, height, 0.03, '#c9b08c', slab, x, y, 0.19, 0, 0, 0, turn);
  for (const [x, y, size] of [
    [-1.3, 0.5, 1],
    [0.2, -0.45, 0.8],
    [1.35, 0.55, 0.9],
  ]) {
    mark(x, y, 0.62 * size, 0.09); // ibex: back, legs and swept horns
    for (const leg of [-0.26, -0.16, 0.16, 0.26]) mark(x + leg * size, y - 0.17 * size, 0.05, 0.3 * size);
    mark(x + 0.36 * size, y + 0.12 * size, 0.06, 0.25 * size, -0.5);
    mark(x + 0.22 * size, y + 0.34 * size, 0.4 * size, 0.05, 0.35);
  }
  for (let step = 0; step < 4; step++) mark(-1.4, -0.95 + step * 0.17, 0.9 - step * 0.2, 0.07);
  mark(-1.4, -0.22, 0.05, 0.3);
}

/** Skardu: khanqah mosque with a stepped wooden roof and spire, in the Tibetan and Kashmiri manner. */
function khanqah({ kit, base, R }) {
  const timber = '#7d5430';
  const pale = '#e6dcc4';
  kit.box(16, 3, 16, '#857b6b', base, 0, -1.2, -9);
  kit.box(11, 5, 11, pale, base, 0, 2.7, -9.5);
  for (const y of [1.2, 2.8, 4.4]) kit.box(11.2, 0.22, 11.2, timber, base, 0, y, -9.5);
  for (let i = 0; i < 7; i++) {
    kit.box(0.3, 4.6, 0.3, timber, base, -6.6 + i * 2.2, 2.5, -2.3);
    kit.box(1.4, 0.3, 0.2, '#a87a48', base, -6.6 + i * 2.2, 4.5, -2.3);
  }
  for (const x of [-3.4, 0, 3.4]) {
    kit.box(1.9, 2.8, 0.1, '#3f7a6a', base, x, 1.8, -3.96);
    kit.box(1.4, 2.4, 0.12, '#ffce86', base, x, 1.7, -3.94, 0, 1);
  }
  const tier = (width, y, rise) =>
    kit.add(
      new THREE.ConeGeometry(width * 0.707, rise, 4, 1).rotateY(Math.PI / 4),
      '#4f7d6a',
      at(base, 0, y + rise / 2, -9),
    );
  kit.box(16, 0.35, 16, timber, base, 0, 5.3, -9);
  tier(16.4, 5.4, 3.4);
  kit.box(6.4, 2.1, 6.4, timber, base, 0, 7.7, -9);
  kit.box(5.6, 1.1, 6.5, '#ffce86', base, 0, 8, -9, 0, 1);
  tier(9, 8.7, 2.6);
  kit.box(2.8, 1.8, 2.8, timber, base, 0, 11.2, -9);
  kit.add(new THREE.ConeGeometry(2.2, 4.6, 4).rotateY(Math.PI / 4), '#4f7d6a', at(base, 0, 14.3, -9));
  kit.cyl(0.06, 1.6, '#d9a520', base, 0, 17.2, -9);
  for (const y of [16.8, 17.3]) kit.sph(0.18, '#d9a520', base, 0, y, -9);
  for (let i = 0; i < 3; i++) person(kit, at(base, (R() - 0.5) * 9, 0.3, -0.6 + R(), R() * 6), R);
}

/** Haripur: grid station fed from Tarbela dam, with gantries and transformers behind a fence. */
function gridStation({ kit, base, R }) {
  const steel = '#9aa3a8';
  kit.box(38, 4, 26, '#a9a08e', base, 0, -1.9, -14);
  for (const x of [-15, -5, 5, 15]) {
    for (const z of [-8, -20]) {
      for (const dx of [-0.6, 0.6]) kit.box(0.14, 10, 0.14, steel, base, x + dx, 5, z);
      for (let y = 0.8; y < 10; y += 1.4)
        kit.box(1.75, 0.08, 0.08, steel, base, x, y, z, 0, 0, 0, Math.round(y) % 2 ? 0.8 : -0.8);
    }
    if (x < 15)
      for (const z of [-8, -20]) {
        kit.box(10, 0.5, 0.5, steel, base, x + 5, 10, z);
        for (const drop of [2.5, 5, 7.5])
          for (let disc = 0; disc < 5; disc++)
            kit.cyl(0.14, 0.07, '#6b3a2a', base, x + drop, 9.6 - disc * 0.18, z, 0.14, 8);
      }
  }
  for (const x of [-10, 0, 10]) {
    kit.box(4, 2.6, 2.4, '#7f8f86', base, x, 1.6, -14);
    for (let fin = -1.8; fin < 1.9; fin += 0.3)
      for (const side of [-1, 1]) kit.box(0.08, 2, 0.7, '#6d7c74', base, x + fin, 1.6, -14 + side * 1.5);
    for (const bush of [-1.2, 0, 1.2]) {
      kit.cyl(0.13, 1.5, '#6b3a2a', base, x + bush, 3.6, -14, 0.08, 8);
      cable(
        kit,
        new THREE.Vector3(x + bush, 4.4, -14).applyMatrix4(base),
        new THREE.Vector3(x + bush * 2, 9, -8).applyMatrix4(base),
        0.4,
        0.03,
        '#26282a',
        4,
      );
    }
  }
  for (let x = -19; x <= 19; x += 2.4) kit.box(0.1, 2.4, 0.1, '#8c8c88', base, x, 1.1, 0);
  for (const y of [0.5, 1.1, 1.7, 2.3]) kit.box(38, 0.03, 0.03, '#8c8c88', base, 0, y, 0);
  kit.box(1.5, 0.9, 0.05, '#e7b416', base, 3, 1.4, 0.08);
  kit.box(0.14, 0.55, 0.05, '#111', base, 3, 1.42, 0.12, 0, 0, 0, 0.4);
}

/**
 * offset: metres along the road from the town centre. front: how far back it stands.
 * half: how much street it needs on each side, 0 when it stands behind the houses. far: also drawn from far away
 */
const SITES = [
  { town: 'Chakri Road', offset: 150, side: -1, front: 10, half: 21, build: societyGate },
  { town: 'Qasim Base', offset: 56, side: -1, front: 10, half: 9, build: helicopter },
  { town: 'Taxila', offset: -900, side: 1, front: 16, half: 10, build: margallaObelisk, far: true },
  { town: 'Taxila', offset: 120, side: 1, front: 13, half: 19, build: stupa },
  {
    town: 'Hasan Abdal',
    offset: -190,
    side: 1,
    front: 42,
    half: 0,
    build: cementPlant,
    far: true,
    smoke: [24, 52, -38],
  },
  { town: 'Hasan Abdal', offset: 60, side: 1, front: 10, half: 8, build: panjaGate },
  { town: 'Hasan Abdal', offset: 125, side: -1, front: 10, half: 16, build: gurdwara },
  { town: 'Haripur', offset: 170, side: 1, front: 10, half: 21, build: gridStation },
  { town: 'Abbottabad', offset: 105, side: 1, front: 10, half: 12, build: church },
  { town: 'Besham', offset: 40, side: -1, front: 10, half: 14, build: silkPlaza },
  { town: 'Raikot Bridge', offset: 90, side: -1, front: 10, half: 13, build: jeepStand },
  { town: 'Chilas', offset: 210, side: 1, front: 9, half: 10, build: rockArt },
  { town: 'Kachura', offset: 80, side: 1, front: 10, half: 11, build: khanqah },
  { town: 'Skardu', offset: -95, side: -1, front: 9, half: 9, build: yadgar },
  { town: 'Skardu', offset: -130, side: 1, front: 10, half: 11, build: khanqah },
];

export function placeLandmarks(world) {
  return SITES.flatMap((site) => {
    const town = world.r.towns.find((entry) => entry.n === site.town);
    const s = town && town.i * world.step + site.offset;
    return town && s > 60 && s < world.len - 40 ? [{ ...site, s }] : [];
  });
}

export function buildLandmark(road, kit, site, R) {
  const base = plot(road, site.s, site.side, site.front);
  site.build({ kit, base, R });
}

/** World position of a chimney mouth. */
export function smokeSpot(world, site) {
  const [x, y, z] = site.smoke;
  const place = world.at(site.s, site.side * (site.front + 2.4));
  const ground = world.height(place.x, place.z);
  // local +z points at the road, local +x runs along it
  const toRoad = { x: place.tz * site.side, z: -place.tx * site.side };
  return {
    x: place.x + toRoad.x * z + toRoad.z * x,
    y: ground + y,
    z: place.z + toRoad.z * z - toRoad.x * x,
    s: site.s,
  };
}
