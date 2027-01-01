// Who comes when a tyre is flat: a mechanic on his own bike with his tools, and a recovery truck with a tilting bed
import * as THREE from 'three';
import { rng } from '../../model/world.js';
import { Kit } from '../engine/kit.js';
import { CHROME, IDENTITY, bar, plate, vwheel } from './parts.js';
import { buildVehicle, vehicleMaterials } from './models.js';
import { seatedPerson, standingPerson } from './riders.js';

const OVERALLS = '#35506b';
const SCARF = '#b8483a';
const SKIN = '#8d5f42';
/** The bed of the truck: how high it is, where it ends, and where the ramp meets the road. */
export const BED = { height: 0.98, back: 3.7, rampEnd: 6.1, middle: 1.2 };

function part(road, draw) {
  const group = new THREE.Group();
  const kit = new Kit(0.02);
  draw(kit, group);
  const { solid, glow, neon } = road.materials;
  kit.build(group, solid, glow, { ...vehicleMaterials(), n: neon });
  return group;
}

/** Sitting low on his box in front of the wheel, hands on the rim. */
const working = (look) => (kit) =>
  seatedPerson(kit, rng(4), 0, 0.36, 0, {
    hands: [0.13, 0.36, -0.6],
    feet: [0.27, 0.04, -0.36],
    lean: 0.26,
    ...look,
  });

/** Tube, water tub to find the hole, spanners and the open box. */
function drawTools(kit) {
  kit.box(0.5, 0.2, 0.26, '#a3281e', IDENTITY, 0, 0.1, 0);
  kit.box(0.5, 0.03, 0.26, '#8a2018', IDENTITY, 0, 0.3, 0.14, 0, 0, 1.15);
  // the tub that shows the bubbles
  kit.cyl(0.2, 0.15, '#1c1e20', IDENTITY, 0.62, 0.075, -0.3, 0.27, 20);
  kit.cyl(0.235, 0.01, '#8fb9c6', IDENTITY, 0.62, 0.152, -0.3, 0.235, 20);
  kit.add(
    new THREE.TorusGeometry(0.25, 0.03, 8, 28).rotateX(Math.PI / 2),
    '#17181a',
    new THREE.Matrix4().makeTranslation(-0.5, 0.035, 0.05),
  );
  for (let i = 0; i < 4; i++)
    kit.box(0.02, 0.012, 0.2, CHROME, IDENTITY, -0.16 + i * 0.1, 0.012, -0.3, 0.2 - i * 0.16, 'm');
}

function drawPump(kit) {
  kit.cyl(0.03, 0.5, '#c8a13a', IDENTITY, 0, 0.27, 0, 0.03, 12);
  kit.box(0.24, 0.03, 0.09, '#2b2d30', IDENTITY, 0, 0.015, 0);
}
function drawHandle(kit) {
  kit.cyl(0.01, 0.46, CHROME, IDENTITY, 0, 0.5, 0, 0.01, 8, 'm');
  kit.box(0.34, 0.035, 0.035, '#3a2a1c', IDENTITY, 0, 0.74, 0);
}

/** A light lorry with a flat bed. Its front looks to -z like every vehicle. */
function drawTruck(kit) {
  const paint = '#e0a21c';
  const half = 1.08;
  for (const x of [-0.9, 0.9]) {
    vwheel(kit, x, -2.35, 0.4, 0.24, 'truck');
    for (const z of [1.5, 2.45]) vwheel(kit, x, z, 0.4, 0.24, 'truck');
  }
  kit.box(1.1, 0.16, 7, '#25282b', IDENTITY, 0, 0.62, 0.2);
  // cab
  kit.box(2.08, 0.95, 1.75, paint, IDENTITY, 0, 1.05, -2.62, 0, 'c');
  kit.box(1.96, 0.78, 1.4, paint, IDENTITY, 0, 1.86, -2.5, 0, 'c');
  kit.box(1.8, 0.62, 0.05, '#0d1419', IDENTITY, 0, 1.86, -3.2, 0, 'k');
  for (const x of [-0.99, 0.99]) {
    kit.box(0.03, 0.52, 0.95, '#0d1419', IDENTITY, x, 1.88, -2.55, 0, 'k');
    kit.box(0.04, 0.1, 1.75, '#b3281e', IDENTITY, x * 1.055, 1.28, -2.62, 0, 'c');
    kit.box(0.16, 0.3, 0.06, '#1b1d1f', IDENTITY, x * 1.16, 1.75, -3.25);
  }
  kit.box(2.12, 0.26, 0.16, '#2b2e31', IDENTITY, 0, 0.58, -3.5);
  kit.box(1.3, 0.24, 0.04, '#17191b', IDENTITY, 0, 1, -3.5);
  plate(kit, 0.6, -3.6);
  // the bed, with striped edges
  kit.box(half * 2, 0.1, 5.3, '#5b6064', IDENTITY, 0, BED.height - 0.06, 1.05, 0, 'm');
  for (const x of [-half, half])
    for (let i = 0; i < 9; i++)
      kit.box(0.05, 0.15, 0.58, i % 2 ? '#17191b' : paint, IDENTITY, x, BED.height - 0.07, -1.3 + i * 0.59);
  // frame behind the cab, winch and light bar
  for (const x of [-0.95, 0.95]) bar(kit, [x, 0.9, -1.55], [x, 2.35, -1.55], 0.045, 0.045, '#2b2e31');
  bar(kit, [-0.95, 2.35, -1.55], [0.95, 2.35, -1.55], 0.045, 0.045, '#2b2e31');
  kit.cyl(0.13, 0.12, '#3b4044', IDENTITY, 0, BED.height + 0.13, -1.3, 0.13, 14);
  kit.box(1.5, 0.07, 0.26, '#22252a', IDENTITY, 0, 2.29, -2.5);
  kit.box(1.5, 0.13, 0.03, '#f1ead6', IDENTITY, 0, 2.05, -1.62);
  for (const x of [-0.78, 0.78]) {
    kit.box(0.3, 0.2, 0.05, '#fff3d6', IDENTITY, x, 1, -3.51, 0, 1);
    kit.box(0.24, 0.13, 0.05, '#e01808', IDENTITY, x, 0.72, 3.72, 0, 1);
  }
}

const drawRamp = (kit) => {
  const length = Math.hypot(BED.rampEnd - BED.back, BED.height);
  for (const x of [-0.16, 0.16]) kit.box(0.24, 0.05, length, '#6b7074', IDENTITY, x, 0, length / 2, 0, 'm');
};

const beacon = () =>
  new THREE.Mesh(
    new THREE.BoxGeometry(0.34, 0.16, 0.2),
    new THREE.MeshBasicMaterial({ color: '#ff9a1f', toneMapped: false }),
  );

/** Everything once, hidden. Built the first time a tyre goes flat. */
export function makeRescue(scene, road) {
  const look = { shawl: OVERALLS, scarf: SCARF, tone: SKIN };
  const bike = buildVehicle({ model: 'bike', load: 'solo' }, 977, road).group;
  bike.add(
    part(road, (kit) => {
      kit.box(0.46, 0.24, 0.3, '#a3281e', IDENTITY, 0, 1.0, 0.86);
      kit.cyl(0.035, 0.6, '#c8a13a', IDENTITY, 0.3, 0.85, 0.7, 0.035, 10);
    }),
  );
  // the same man in every shot: he takes the place of whoever came with the bike
  bike.children.find((child) => child.name === 'people').visible = false;
  const people = part(road, (kit) =>
    seatedPerson(kit, rng(4), 0, 0.88, 0.2, { hands: [0.31, 1.03, -0.26], feet: [0.17, 0.34, 0], ...look }),
  );
  bike.add(people);
  const truck = part(road, drawTruck);
  const ramp = part(road, drawRamp);
  const beacons = [-0.5, 0.5].map((x) => {
    const light = beacon();
    light.position.set(x, 2.4, -2.5);
    truck.add(light);
    return light;
  });
  const glow = new THREE.PointLight('#ff9a1f', 0, 22, 1.5);
  glow.position.set(0, 2.9, -2.2);
  truck.add(ramp, glow);
  const all = {
    bike,
    truck,
    mechanic: part(road, working(look)),
    rider: part(road, working({ shawl: '#7a4526', helmet: '#f1eee4' })), // you, with your own kit
    helper: part(road, (kit) => standingPerson(kit, { cloth: OVERALLS, skin: SKIN, scarf: SCARF })),
    you: part(road, (kit) =>
      standingPerson(kit, { cloth: '#7a4526', skin: SKIN, helmet: '#f1eee4', bags: '#2f4636' }),
    ),
    tools: part(road, drawTools),
    pump: part(road, drawPump),
    handle: part(road, drawHandle),
  };
  for (const group of Object.values(all)) {
    group.visible = false;
    scene.add(group);
  }
  return {
    ...all,
    people,
    /** 0: pushed in under the bed, 1: out and down on the road. */
    setRamp(out) {
      ramp.visible = out > 0.01;
      ramp.position.set(0, BED.height - 0.02, BED.back);
      ramp.rotation.x = Math.atan2(BED.height, BED.rampEnd - BED.back);
      ramp.scale.z = Math.max(0.01, out);
    },
    flash(time) {
      const on = Math.sin(time * 9) > 0;
      beacons.forEach((light, i) => light.material.color.set(on === !i ? '#ffb13d' : '#4a2a08'));
      glow.intensity = 14 + Math.sin(time * 18) * 10;
    },
    hide() {
      for (const group of Object.values(all)) group.visible = false;
      glow.intensity = 0;
    },
  };
}
