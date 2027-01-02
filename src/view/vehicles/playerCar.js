// The car you drive yourself: a body with an inside, wheels that turn, a driver, and the view over the steering wheel.
// It answers to the same calls as makeBike(), so the rest of the game does not care which one you chose
import * as THREE from 'three';
import { coat, patch, shading, std } from '../engine/gfx.js';
import { Kit } from '../engine/kit.js';
import { clamp, lerp, rng, smooth } from '../../model/world.js';
import { nitroFlame } from './bike.js';
import { buildCar } from './cars.js';
import { addKit, stockPipe } from './carKit.js';
import { makeDashboard } from './dashboard.js';
import { WRIST, grippingHand, sleeveForearm, EYE_VIEW_ARM } from './hands.js';
import { mergeStatic } from './hard.js';
import { IDENTITY, TRIM, vwheel } from './parts.js';
import { loft, rbox, soft } from './rider.js';
import { seatedPerson, standingPerson } from './riders.js';
import { vehicleMaterials } from './models.js';

const vec = (x, y, z) => new THREE.Vector3(x, y, z);
const mesh = (geometry, material, x = 0, y = 0, z = 0, turnX = 0, turnY = 0, turnZ = 0) => {
  const result = new THREE.Mesh(geometry, material);
  result.position.set(x, y, z);
  result.rotation.set(turnX, turnY, turnZ);
  result.castShadow = result.receiveShadow = true;
  return result;
};

/**
 * seat: how far the driver sits from the middle. eye: height under the roof, and z. Colours of the inside after that.
 * lift: how much the body is raised or lowered when modified. r, rims, wide: its wheels.
 */
const CABINS = {
  alto: {
    ...{
      seat: 0.33,
      eye: [0.27, -0.06],
      trim: '#2b2d30',
      panel: '#b9b2a2',
      cloth: '#3b3e43',
      lining: '#a9a59b',
    },
    tuned: { lift: -0.06, r: 1.04, rims: '#d8dadd', wide: 1.2, cloth: '#8e1519', panel: '#1b1c1f' },
  },
  revo: {
    ...{
      seat: 0.4,
      eye: [0.27, -0.3],
      trim: '#1d1e21',
      panel: '#3c3f44',
      cloth: '#26282c',
      lining: '#8b8b88',
    },
    tuned: { lift: 0.13, r: 1.13, rims: '#8a6a3a', wide: 1.25, cloth: '#3a2416', panel: '#8a1a14' },
  },
  civic: {
    ...{
      seat: 0.38,
      eye: [0.25, 0.05],
      trim: '#1a1b1e',
      panel: '#8d9196',
      cloth: '#2a2c30',
      lining: '#6c6c6c',
    },
    tuned: { lift: -0.07, r: 1.05, rims: '#b07a32', wide: 1.35, cloth: '#8e1519', panel: '#15171a' },
  },
};
const WHEEL_TILT = -0.42; // of the steering wheel towards you
const WHEEL_SIZE = 0.185;

/** Everything of a Kit as meshes in a group. `inside` is the colour of the sheet metal seen from within. */
function assemble(kit, paints, inside) {
  const group = new THREE.Group();
  kit.build(group, paints.solid, paints.h, paints);
  if (!inside) return group;
  const lining = std(inside, 0.95, 0, { side: THREE.BackSide });
  for (const part of [...group.children]) {
    if (part.material !== paints.c && part.material !== paints.solid) continue;
    const back = new THREE.Mesh(part.geometry, lining);
    back.receiveShadow = true;
    group.add(back);
  }
  return group;
}

function makePaints() {
  const solid = patch(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.75 }), {
    key: 'base',
  });
  const lamp = (glow) =>
    patch(
      new THREE.MeshPhysicalMaterial({
        vertexColors: true,
        roughness: 0.15,
        clearcoat: 1,
        emissive: glow,
        emissiveIntensity: 0.25,
      }),
      { key: 'base' },
    );
  const glass = new THREE.MeshPhysicalMaterial({
    color: '#10181c',
    roughness: 0.04,
    metalness: 0.1,
    clearcoat: shading.lite ? 0 : 1,
    transparent: true,
    opacity: 0.42,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  return { ...vehicleMaterials(), solid, k: glass, h: lamp('#ffe2b0'), r: lamp('#ff1a08') };
}

/** Dashboard, seats, doors. Returns where things sit. */
function furnish(body, spec, cabin, wheelAt, paints) {
  const { trim, panel, cloth, seat } = cabin;
  const half = spec.W / 2;
  const { belt, ground, screen, rear } = spec;
  const dark = std(trim, 0.72);
  const face = std(panel, 0.42, 0.25);
  const fabric = soft(cloth, 'leather', 0.6);
  const carpet = std('#121315', 0.95);
  const room = new THREE.Group();
  const add = (...parts) => room.add(...parts);

  // the dashboard: a rounded shelf from the windscreen to just in front of the wheel
  const near = wheelAt.z - 0.2;
  const far = screen[0] + 0.03;
  const shelf = new THREE.Shape();
  shelf.moveTo(far, belt - 0.06);
  shelf.quadraticCurveTo(lerp(far, near, 0.6), belt + 0.035, near - 0.02, belt - 0.02);
  shelf.quadraticCurveTo(near + 0.05, belt - 0.05, near + 0.03, belt - 0.13);
  shelf.lineTo(near - 0.05, belt - 0.36);
  shelf.lineTo(far, belt - 0.42);
  const width = spec.W - 0.24;
  const board = new THREE.ExtrudeGeometry(shelf, { depth: width, bevelEnabled: false, curveSegments: 10 });
  board.rotateY(-Math.PI / 2).translate(width / 2, 0, 0);
  add(mesh(board, dark));
  add(mesh(rbox(width - 0.06, 0.055, 0.02, 0.008), face, 0, belt - 0.155, near + 0.028, 0.12));
  // air vents, the console and the gear lever
  for (const x of [-half + 0.24, -0.13, 0.13, half - 0.2])
    add(
      mesh(rbox(0.12, 0.07, 0.02, 0.01), carpet, x, belt - 0.085, near + 0.045, -0.1),
      ...[-0.018, 0, 0.018].map((y) =>
        mesh(rbox(0.1, 0.004, 0.012, 0.0015), face, x, belt - 0.085 + y, near + 0.056, -0.1),
      ),
    );
  add(
    mesh(rbox(0.24, 0.26, 0.14, 0.03), dark, 0, belt - 0.3, near + 0.02, -0.15),
    mesh(rbox(0.22, 0.16, 0.75, 0.03), dark, 0, belt - 0.5, near + 0.42),
    mesh(new THREE.CylinderGeometry(0.008, 0.01, 0.16, 10), face, 0.01, belt - 0.36, near + 0.24, 0.15),
    mesh(new THREE.SphereGeometry(0.027, 18, 12), carpet, 0.01, belt - 0.275, near + 0.252),
    mesh(rbox(0.05, 0.05, 0.2, 0.015), carpet, 0.06, belt - 0.4, near + 0.56, -0.35),
  );
  for (let i = 0; i < 3; i++)
    add(
      mesh(
        new THREE.CylinderGeometry(0.021, 0.023, 0.02, 20).rotateX(Math.PI / 2),
        face,
        -0.07 + i * 0.07,
        belt - 0.25,
        near + 0.1,
        -0.15,
      ),
    );

  // doors, with an arm rest and a handle
  const doorTop = belt - 0.045;
  const long = rear[0] - screen[0] - 0.25;
  for (const way of [-1, 1]) {
    const x = way * (half - 0.1);
    const z = (screen[0] + rear[0]) / 2 + 0.05;
    add(
      mesh(rbox(0.035, doorTop - ground - 0.1, long, 0.012), dark, x, (doorTop + ground + 0.1) / 2, z),
      mesh(rbox(0.05, 0.05, 0.5, 0.02), fabric, x - way * 0.03, belt - 0.24, wheelAt.z + 0.3),
      mesh(rbox(0.012, 0.022, 0.1, 0.005), face, x - way * 0.025, belt - 0.14, wheelAt.z + 0.14),
    );
  }

  // seats
  const hips = spec.H - 0.95;
  const chair = (x, z, wide = 0.47) => {
    const back = spec.H - 0.36 - hips;
    add(
      mesh(rbox(wide, 0.15, 0.5, 0.055, 4), fabric, x, hips - 0.14, z - 0.1, 0.1),
      mesh(rbox(wide, back, 0.13, 0.05, 4), fabric, x, hips - 0.06 + back / 2, z + 0.24, 0.2),
    );
    for (const way of [-1, 1])
      add(
        mesh(
          rbox(0.07, back * 0.72, 0.15, 0.03, 3),
          dark,
          x + way * (wide / 2 - 0.03),
          hips + back * 0.38,
          z + 0.2,
          0.2,
        ),
      );
    if (wide < 0.6) add(mesh(rbox(0.26, 0.15, 0.09, 0.04, 4), fabric, x, hips + back + 0.03, z + 0.34, 0.1));
  };
  const seatZ = wheelAt.z + 0.56;
  for (const x of [-seat, seat]) chair(x, seatZ);
  const behind = rear[0] - 0.42;
  if (behind - seatZ > 0.6) chair(0, Math.min(behind, seatZ + 0.85), spec.W - 0.36);
  return { room, hips, seatZ, near };
}

/** The wheel, its column and what hangs in front of it. Turns round its own axle. */
function steeringWheel(cabin) {
  const turning = new THREE.Group();
  const rim = soft('#17181a', 'leather', 0.55);
  const dark = std('#1b1c1f', 0.6);
  const metal = std('#a9adb1', 0.35, 0.7);
  turning.add(mesh(new THREE.TorusGeometry(WHEEL_SIZE, 0.0165, 14, 52), rim));
  turning.add(mesh(rbox(0.13, 0.1, 0.045, 0.022, 4), dark, 0, -0.005, 0.005));
  turning.add(mesh(new THREE.TorusGeometry(0.018, 0.003, 8, 26), metal, 0, 0, 0.03));
  for (const way of [-1, 1]) {
    turning.add(mesh(rbox(0.13, 0.036, 0.018, 0.008), dark, way * 0.115, 0.012, 0));
    turning.add(mesh(rbox(0.05, 0.016, 0.022, 0.004), metal, way * 0.1, 0.012, 0.004));
  }
  turning.add(mesh(rbox(0.05, 0.14, 0.018, 0.008), dark, 0, -0.1, 0));
  if (cabin.sporty)
    turning.add(mesh(rbox(0.026, 0.036, 0.037, 0.005), std('#b3141a', 0.5), 0, WHEEL_SIZE, 0));
  return turning;
}

export function makeCar(kind, tint, { tuned = false } = {}) {
  const base = CABINS[kind];
  const cabin = { ...base, ...(tuned && base.tuned), sporty: tuned };
  const lift = tuned ? cabin.lift : 0;
  const R = () => 0.9; // nothing left to chance: no cargo, no roof rack
  const paints = makePaints();

  // --- the shell
  const kit = new Kit(0.02);
  const built = buildCar(kit, kind, R, { color: tint });
  const { spec, body: shell } = built;
  const car = { kit, body: shell, color: tint };
  const pipes = tuned ? addKit(kind, car) : stockPipe(car);
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);
  body.add(assemble(kit, paints, cabin.lining));

  // --- wheels: on the ground, whatever the body does
  const radius = spec.r * (tuned ? cabin.r : 1);
  const tyre = spec.r * 0.62 * (tuned ? cabin.wide : 1);
  const wheels = [];
  for (const way of [-1, 1])
    for (const z of shell.axles) {
      const part = new Kit(0.01);
      vwheel(
        part,
        way * 1e-4,
        0,
        radius,
        tyre,
        tuned ? 'alloy' : spec.wheels,
        tuned ? cabin.rims : undefined,
      );
      const spin = new THREE.Group();
      const turner = new THREE.Group();
      const shape = assemble(part, paints);
      shape.position.y = -radius;
      spin.add(shape);
      turner.add(spin);
      turner.position.set(way * (spec.W / 2 - 0.1 + (tuned ? 0.02 : 0)), radius, z);
      root.add(turner);
      wheels.push({ spin, turner, front: z < 0 });
    }

  // --- inside
  const eye = vec(cabin.seat, spec.H - cabin.eye[0], cabin.eye[1]);
  const wheelAt = vec(cabin.seat, Math.min(eye.y - 0.33, spec.belt - 0.03), eye.z - 0.5);
  const { room, hips, seatZ, near } = furnish(body, spec, cabin, wheelAt, paints);
  body.add(room);
  const column = new THREE.Group();
  column.position.copy(wheelAt);
  column.rotation.x = WHEEL_TILT;
  const turning = steeringWheel(cabin);
  column.add(turning);
  body.add(column);
  const dark = std('#121316', 0.55, 0.1);
  const chrome = std('#c9ccd0', 0.2, 1);
  const shaft = mesh(
    new THREE.CylinderGeometry(0.035, 0.045, 0.22, 16).rotateX(Math.PI / 2),
    dark,
    0,
    0,
    -0.12,
  );
  column.add(shaft);
  for (const way of [-1, 1])
    column.add(mesh(rbox(0.13, 0.012, 0.02, 0.005), dark, way * 0.11, 0.03, -0.06, 0, 0, way * 0.15));

  // dials under a hood, and the "Android panel" every bazaar sells
  const panel = new THREE.Group();
  body.add(panel);
  const dialsAt = vec(cabin.seat, spec.belt + 0.025, near - 0.04);
  const dashboard = makeDashboard('box', {
    at: vec,
    handlebar: panel,
    dark,
    chrome,
    scales: 'car',
    seats: {
      dials: { at: dialsAt, tilt: -0.3, size: 1.3 },
      phone: { at: vec(0, spec.belt + 0.015, near + 0.02), turn: [-0.24, 0.2, 0], size: 1.3 },
    },
  });
  const hood = mesh(
    new THREE.CylinderGeometry(0.17, 0.17, 0.17, 28, 1, true, Math.PI * 0.62, Math.PI * 0.76)
      .rotateX(Math.PI / 2)
      .scale(1, 0.8, 1),
    std(cabin.trim, 0.8, 0, { side: THREE.DoubleSide }),
    dialsAt.x,
    dialsAt.y - 0.01,
    dialsAt.z + 0.02,
  );
  hood.rotation.z = Math.PI;
  panel.add(hood);

  // --- mirrors: one in the middle, one on each door
  const mirrorChrome = coat('#b9c7d1', { metalness: 1, roughness: 0.03 });
  const mirrors = [];
  const looking = (wide, high, from, to) => {
    const plane = new THREE.PlaneGeometry(wide, high);
    const { uv } = plane.attributes;
    for (let i = 0; i < 4; i++) uv.setX(i, 1 - lerp(from, to, uv.getX(i)));
    const glass = mesh(plane, mirrorChrome);
    mirrors.push(glass);
    return glass;
  };
  // it hangs on the windscreen, a good arm's length in front of you
  const middle = new THREE.Group();
  const hangZ = Math.max(eye.z - 0.46, spec.screen[0] + 0.25);
  const up = clamp((hangZ - spec.screen[0]) / (spec.screen[1] - spec.screen[0]), 0, 0.92);
  const hangY = lerp(spec.belt, spec.H - 0.075, up) - 0.065;
  middle.position.set(0, hangY, hangZ);
  middle.rotation.set(0.02, 0.4, 0);
  const inner = looking(0.215, 0.056, 0.18, 0.82);
  inner.position.z = 0.0115;
  middle.add(
    mesh(rbox(0.235, 0.072, 0.02, 0.01, 4), dark),
    inner,
    mesh(rbox(0.016, 0.08, 0.016, 0.004), dark, 0, 0.06, -0.01),
  );
  body.add(middle);
  for (const way of [-1, 1]) {
    const glass = looking(0.14, 0.095, way < 0 ? 0 : 0.5, way < 0 ? 0.5 : 1);
    glass.position.set(way * (spec.W / 2 + 0.06), spec.belt + 0.09, spec.screen[0] + 0.345);
    glass.rotation.y = way * -0.28;
    body.add(glass);
  }
  // something green to swing from the mirror
  const charm = new THREE.Group();
  charm.position.set(0, hangY - 0.035, hangZ + 0.01);
  charm.add(
    mesh(new THREE.CylinderGeometry(0.0012, 0.0012, 0.09, 5), std('#e8e2d2', 0.8), 0, -0.045, 0),
    mesh(new THREE.SphereGeometry(0.011, 14, 10), std('#0f6b3c', 0.4), 0, -0.095, 0),
    mesh(new THREE.CylinderGeometry(0.002, 0.009, 0.055, 12), std('#0f6b3c', 0.9), 0, -0.13, 0),
  );
  body.add(charm);

  // --- people
  const figure = (draw) => {
    const people = new Kit(0.02);
    draw(people);
    return assemble(people, paints);
  };
  const look = { cloth: '#486670', skin: '#a3714f', shawl: null, helmet: null };
  const sitting = (x, hands, style) => {
    const group = figure((people) =>
      seatedPerson(people, rng(style.seed || 5), 0, hips, seatZ + 0.06, {
        ...style,
        hands,
        feet: [0.12, hips - 0.3, seatZ - 0.55],
        lean: -0.02,
      }),
    );
    group.position.x = x;
    return group;
  };
  const driver = sitting(cabin.seat, [0.15, wheelAt.y + 0.06, wheelAt.z + 0.05], { shawl: look.cloth });
  const outside = figure((people) => standingPerson(people, look));
  outside.position.set(spec.W / 2 + 0.55, 0, wheelAt.z + 0.5);
  outside.rotation.y = -0.9;
  outside.visible = false;
  body.add(driver);
  root.add(outside);
  let passenger = null;

  // --- your own arms, seen from the driver's seat
  const arms = new THREE.Group();
  body.add(arms);
  const sleeve = soft('#486670', 'nylon', 0.85);
  const cuff = soft('#22343b', 'nylon', 0.7);
  const glove = soft('#84613c', 'leather', 0.62);
  const stitch = std('#c9a55a', 0.7);
  const hands = [-1, 1].map((way) => {
    const hand = new THREE.Group();
    hand.add(...grippingHand(way, { mesh, loft, rbox, glove, panel: cuff, armour: dark, stitch }));
    const spot = way < 0 ? 2.75 : 0.39; // ten to two, a little lower
    hand.position.set(Math.cos(spot) * WHEEL_SIZE, Math.sin(spot) * WHEEL_SIZE, 0);
    hand.rotation.set(0, 0, spot - Math.PI / 2);
    mergeStatic(hand);
    turning.add(hand);
    const arm = new THREE.Group();
    arm.add(
      ...sleeveForearm(way, {
        mesh,
        loft,
        rbox,
        cloth: sleeve,
        dark: cuff,
        glove,
        panel: cuff,
        metal: stitch,
        stitch,
      }),
    );
    mergeStatic(arm);
    arms.add(arm);
    return { hand, arm, elbow: vec(cabin.seat + way * 0.27, wheelAt.y - 0.2, wheelAt.z + 0.37) };
  });
  const wrist = vec();
  const reach = vec();
  const UP = vec(0, 1, 0);
  function poseArms() {
    turning.updateMatrix();
    column.updateMatrix();
    for (const { hand, arm, elbow } of hands) {
      wrist.copy(WRIST).applyMatrix4(hand.matrix).applyMatrix4(turning.matrix).applyMatrix4(column.matrix);
      reach.copy(wrist).sub(elbow).normalize();
      arm.quaternion.setFromUnitVectors(UP, reach);
      arm.position.copy(wrist).addScaledVector(reach, -EYE_VIEW_ARM.lower);
    }
  }
  hands.forEach(({ hand }) => hand.updateMatrix());

  mergeStatic(room);
  mergeStatic(
    turning,
    hands.map(({ hand }) => hand),
  );
  mergeStatic(panel, dashboard.moving, 0.003);
  const flames = pipes.map((tip) => nitroFlame({ tip, axis: vec(0, 0.06, 1).normalize() }));
  body.add(...flames);

  let rearMaterial = null;
  let firstPerson = false;
  let spin = 0;
  let burn = 0;
  let wheelTurn = 0;
  const swing = { side: 0, rate: 0 };
  arms.visible = false;
  hands.forEach(({ hand }) => (hand.visible = false));

  return {
    root,
    body,
    isCar: true,
    /** The driver's eyes, in the car's own metres. */
    eye,
    /** Where petrol goes in. */
    filler: vec(-spec.W / 2, spec.belt - 0.12, shell.axles[1] - 0.25),
    hideHead(hidden) {
      firstPerson = hidden;
      paints.k.opacity = hidden ? 0.1 : 0.42;
      arms.visible = hidden;
      hands.forEach(({ hand }) => (hand.visible = hidden));
    },
    showRider(shown) {
      driver.userData.away = !shown;
    },
    teaSpot: () => null,
    dashboard,
    showInMirrors(texture) {
      if (texture && !rearMaterial) rearMaterial = new THREE.MeshBasicMaterial({ map: texture });
      for (const mirror of mirrors) mirror.material = texture ? rearMaterial : mirrorChrome;
    },
    /** Someone gets in beside you, or out again when style is null. style: see seatedPerson(). */
    carry(style) {
      if (passenger) {
        body.remove(passenger);
        passenger.traverse((part) => part.geometry?.dispose());
      }
      passenger = style && sitting(-cabin.seat, null, style);
      if (passenger) body.add(passenger);
    },
    animate(dt, state) {
      const { motion, crash, time } = state;
      spin -= (state.wheelSpeed * dt) / radius;
      const way = crash ? crash.side * 0.4 : -clamp(state.steer * 1.1, -0.55, 0.55);
      for (const { spin: wheel, turner, front } of wheels) {
        wheel.rotation.x = spin;
        if (front) turner.rotation.y = way;
      }
      wheelTurn = lerp(wheelTurn, clamp(state.steer * 3.4, -1.15, 1.15), 1 - Math.exp(-dt * 14));
      turning.rotation.z = -wheelTurn;
      const shiver =
        Math.sin(time * 47) * 0.0006 + Math.sin(time * 9) * 0.0015 * clamp(state.wheelSpeed / 25);
      body.position.y = lift + clamp(motion.heave * 0.7, -0.05, 0.05) + shiver;
      body.rotation.set(-motion.pitch * 0.55, 0, -state.lean);
      root.rotation.order = 'YXZ';
      if (crash) {
        // it slews round and rocks on its springs
        const rock = Math.exp(-crash.time * 2.6) * Math.sin(crash.time * 13);
        body.rotation.set(rock * 0.05, 0, rock * 0.07 * crash.side);
        root.rotation.y += crash.side * smooth(0, 0.9, crash.time) * clamp(crash.impact / 30, 0.1, 0.7);
      }
      if (firstPerson) poseArms();
      driver.visible = !firstPerson && !state.standing && !driver.userData.away;
      outside.visible = !!state.standing && !driver.userData.away;
      const pull = clamp(-state.lean * 6 + motion.slip * 0.6, -0.7, 0.7);
      swing.rate += ((pull - swing.side) * 60 - swing.rate * 3) * Math.min(dt, 0.033);
      swing.side += swing.rate * Math.min(dt, 0.033);
      charm.rotation.set(clamp(motion.accel * 0.03, -0.4, 0.4), 0, swing.side);

      dashboard.update(dt, { rpm: motion.rpm, kmh: state.kmh, ...state.readings });
      paints.h.emissiveIntensity = 0.15 + state.lamp * 6;
      paints.r.emissiveIntensity = state.braking ? 5 : 0.15 + state.lamp * 1.6;
      burn = clamp(burn + (state.nitro && !crash ? 9 : -7) * dt);
      const flicker = 0.82 + Math.sin(time * 71) * 0.12 + Math.sin(time * 43 + 1) * 0.1;
      for (const flame of flames) {
        flame.visible = burn > 0.02;
        flame.scale.set(0.7 + burn * 0.3, Math.max(0.02, burn * flicker), 0.7 + burn * 0.3);
      }
    },
  };
}
