// The player's motorbike: machine, luggage and rider, and how they move together
import * as THREE from 'three';
import { std, canvasTex } from '../engine/gfx.js';
import { clamp, rng, smooth } from '../../model/world.js';
import { chamfer, mergeStatic } from './hard.js';
import { makeRider, rbox, soft, loft } from './rider.js';
import { buildMachine } from './machine.js';
import { Kit } from '../engine/kit.js';
import { seatedPerson } from './riders.js';
import { vehicleMaterials } from './models.js';

const RACK = { y: 0.92, z: 0.87 };
/** Where a passenger sits, and where their hands and feet are. */
const SEAT = { y: 0.97, z: 0.66, pose: { hands: [0.2, 1.08, 0.36], feet: [0.2, 0.43, 0.42], lean: 0.06 } };
const STRIDE = 0.84; // metres the bike rolls back for a step with each foot
const REAR_ARM = 0.6; // metres from the middle of the bike to each axle
const FRONT_ARM = 0.62;
/** Travel in metres, softly limited to `most` on the way up. */
const springTravel = (wanted, most) =>
  wanted > 0 ? most * (1 - Math.exp(-wanted / most)) : Math.max(wanted, -0.12);
const vec = (x, y, z) => new THREE.Vector3(x, y, z);
const mesh = (geometry, material, x = 0, y = 0, z = 0, turnX = 0, turnY = 0, turnZ = 0) => {
  const result = new THREE.Mesh(geometry, material);
  result.position.set(x, y, z);
  result.rotation.set(turnX, turnY, turnZ);
  result.castShadow = true;
  result.receiveShadow = true;
  return result;
};
function tube(from, to, radius, material, endRadius = radius) {
  const along = to.clone().sub(from);
  const pipe = new THREE.Mesh(
    new THREE.CylinderGeometry(endRadius, radius, along.length(), radius < 0.004 ? 5 : 14),
    material,
  );
  pipe.position.copy(from).add(to).multiplyScalar(0.5);
  pipe.quaternion.setFromUnitVectors(vec(0, 1, 0), along.normalize());
  pipe.castShadow = true;
  pipe.receiveShadow = true;
  return pipe;
}
const curve = (points, radius, material, segments = 24) => {
  const pipe = new THREE.Mesh(
    new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points), segments, radius, 8),
    material,
  );
  pipe.castShadow = true;
  return pipe;
};
/** Two glowing cones behind the silencer: a white-hot core inside a blue flame. */
export function nitroFlame({ tip, axis }) {
  const flame = new THREE.Group();
  for (const [radius, length, color, strength] of [
    [0.075, 0.95, '#1f6dff', 3.2],
    [0.04, 0.5, '#bfeaff', 5],
  ]) {
    const cone = new THREE.Mesh(
      new THREE.ConeGeometry(radius, length, 14, 1, true).translate(0, length / 2, 0),
      new THREE.MeshBasicMaterial({
        color: new THREE.Color(color).multiplyScalar(strength),
        transparent: true,
        opacity: 0.75,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
      }),
    );
    flame.add(cone);
  }
  flame.position.copy(tip);
  flame.quaternion.setFromUnitVectors(vec(0, 1, 0), axis);
  flame.visible = false;
  return flame;
}
/** bare: without any luggage, as it stands in the showroom. */
export function makeBike(kind, tint, packed, bare = false) {
  const root = new THREE.Group();
  const {
    B: body,
    steer,
    rw: rearWheel,
    fw: frontWheel,
    slider,
    forkWay,
    P: onBars,
    tank,
    lensM,
    tl: tailLamp,
    exhaust,
    dashboard,
    mirrors,
    mirrorChrome,
  } = buildMachine(kind, tint);
  const rake = new THREE.Group();
  const chrome = std('#c9ccd0', 0.16, 1);
  root.add(body);
  rake.add(steer);
  body.add(rake);
  // --- luggage: what you packed is what you see
  const has = (item) => !packed || packed.includes(item);
  const canvas = soft('#77734c', 'nylon', 0.95);
  const tan = soft('#9c6c3c', 'leather', 0.6);
  const strap = std('#201a14', 0.8);
  const buckle = std('#c9a55a', 0.3, 0.9);
  const roll = mesh(
    loft(
      [
        [-0.275, 0.001],
        [-0.27, 0.075],
        [-0.25, 0.1],
        [0, 0.108],
        [0.25, 0.1],
        [0.27, 0.075],
        [0.275, 0.001],
      ],
      {
        seg: 26,
        sub: 6,
        fold: (y, angle) =>
          Math.sin(angle * 5 + y * 9) * 0.02 - 0.1 * Math.exp(-(((Math.abs(y) - 0.11) / 0.022) ** 2)),
      },
    ),
    soft(has('tent') ? '#c8602f' : '#5c6e82', 'nylon', 0.9),
    0,
    1.195,
    0.9,
    0,
    0,
    Math.PI / 2,
  );
  // the load on the rack is only strapped down, so it rocks a little on bumps and in bends
  const load = new THREE.Group();
  load.position.set(0, RACK.y, RACK.z);
  const onRack = new THREE.Group();
  onRack.position.set(0, -RACK.y, -RACK.z);
  load.add(onRack);
  body.add(load);
  onRack.add(
    roll,
    mesh(rbox(0.38, 0.19, 0.37, 0.06, 5), canvas, 0, 1.015, 0.87),
    mesh(rbox(0.26, 0.11, 0.05, 0.02, 3), canvas, 0, 0.99, 1.065),
  );
  for (const x of [-0.11, 0.11]) {
    const path = [
      vec(x, 0.92, 0.67),
      vec(x, 1.07, 0.668),
      vec(x, 1.19, 0.768),
      vec(x, 1.315, 0.9),
      vec(x, 1.19, 1.032),
      vec(x, 1.07, 1.07),
      vec(x, 0.92, 1.065),
    ];
    onRack.add(curve(path, 0.011, strap, 40), mesh(rbox(0.035, 0.028, 0.014, 0.004), buckle, x, 1.09, 1.082));
  }
  for (const side of bare ? [] : [-1, 1]) {
    if (side > 0 && !has('tools')) continue;
    const bagCloth = side > 0 ? tan : canvas;
    body.add(
      mesh(rbox(0.14, 0.27, 0.36, 0.04, 5), bagCloth, side * 0.25, 0.68, 0.66),
      mesh(
        rbox(0.155, 0.1, 0.375, 0.035, 5),
        side > 0 ? soft('#6d4522', 'leather', 0.6) : soft('#5a573a', 'nylon', 0.9),
        side * 0.252,
        0.795,
        0.66,
      ),
    );
    for (const z of [0.57, 0.75])
      body.add(
        mesh(rbox(0.012, 0.2, 0.024, 0.004), strap, side * 0.33, 0.73, z),
        mesh(rbox(0.014, 0.026, 0.034, 0.005), buckle, side * 0.335, 0.68, z),
      );
  }
  if (has('jerry')) {
    body.add(mesh(chamfer(0.1, 0.24, 0.18, 0.025), std('#9b2016', 0.6), -0.38, 0.69, 0.66));
    body.add(mesh(rbox(0.112, 0.024, 0.2, 0.004), strap, -0.382, 0.72, 0.66));
    body.add(mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.03, 12), strap, -0.38, 0.822, 0.71));
  }
  if (has('thermos'))
    body.add(
      mesh(new THREE.CylinderGeometry(0.036, 0.036, 0.2, 18), std('#2f6f8a', 0.25, 0.7), 0.362, 0.7, 0.66),
      mesh(new THREE.CylinderGeometry(0.03, 0.036, 0.055, 18), chrome, 0.362, 0.827, 0.66),
      mesh(new THREE.CylinderGeometry(0.041, 0.041, 0.1, 18), strap, 0.362, 0.645, 0.66), // its holder
      mesh(rbox(0.05, 0.02, 0.086, 0.004), strap, 0.35, 0.755, 0.66),
    );
  const flagT = canvasTex(96, 64, (ctx) => {
    ctx.fillStyle = '#01411c';
    ctx.fillRect(0, 0, 96, 64);
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, 24, 64);
    ctx.beginPath();
    ctx.arc(60, 32, 16, 0, 7);
    ctx.fill();
    ctx.fillStyle = '#01411c';
    ctx.beginPath();
    ctx.arc(65, 28, 14, 0, 7);
    ctx.fill();
  });
  const flagGeometry = new THREE.PlaneGeometry(0.36, 0.24, 12, 1);
  flagGeometry.translate(0.18, 0, 0);
  flagGeometry.rotateY(-Math.PI / 2);
  const flag = mesh(flagGeometry, std('#fff', 0.8, 0, { map: flagT, side: THREE.DoubleSide }), 0, 0.66, 0);
  // a thin whip on a bracket at the corner of the rack, bending with the wind
  const pole = new THREE.Group();
  const dark = std('#1b1c1e', 0.5, 0.4);
  pole.position.set(0.215, 0.915, 1.1);
  pole.add(
    flag,
    tube(vec(0, 0, 0), vec(0, 0.8, 0), 0.0055, dark, 0.003),
    tube(vec(0, -0.02, 0), vec(0, 0.07, 0), 0.011, chrome),
  );
  body.add(pole, tube(vec(0.11, 0.915, 1.09), vec(0.222, 0.915, 1.1), 0.008, dark));
  const riderModel = makeRider({ body, steer, has, P: onBars });
  const { rider, tails } = riderModel;
  mergeStatic(rearWheel);
  mergeStatic(frontWheel);
  mergeStatic(slider, [frontWheel]);
  mergeStatic(steer, [slider, ...riderModel.grips, ...dashboard.moving, ...mirrors], 0.004); // close to the rider's eyes
  mergeStatic(body, [rearWheel, rake, rider, load, pole]);
  mergeStatic(onRack);
  const flame = nitroFlame(exhaust);
  body.add(flame);
  let burn = 0; // 0 to 1, so the flame grows and dies quickly but not at once
  const wave = (positions, move) => {
    for (let i = 0; i < positions.count; i++) move(i);
    positions.needsUpdate = true;
  };
  function flutter(time, speed) {
    const wind = clamp(speed / 14);
    tails.forEach((tail, share) => {
      const points = tail.geometry.attributes.position;
      wave(points, (i) => {
        const z = Math.abs(tail.base[i * 3 + 2]);
        const loose = z * 2;
        points.array[i * 3] =
          tail.base[i * 3] + Math.sin(time * 13 - z * 11 + share * 2) * 0.055 * loose * wind;
        points.array[i * 3 + 1] =
          tail.base[i * 3 + 1] +
          Math.sin(time * 9 - z * 9 + share) * 0.05 * loose * wind -
          (1 - wind) * loose * loose * 0.38;
        points.array[i * 3 + 2] = tail.base[i * 3 + 2] * (0.35 + wind * 0.65);
      });
      tail.geometry.computeVertexNormals();
    });
    const points = flagGeometry.attributes.position;
    wave(points, (i) => {
      const z = points.getZ(i);
      points.setX(i, Math.sin(time * (6 + wind * 12) - z * 16) * 0.09 * z * (1 + wind));
    });
  }

  /** Tip the bike onto its side and slew it round. */
  function lieDown({ time, side, impact }) {
    const fall = smooth(0, 0.55, time);
    const bounce = Math.exp(-time * 4) * Math.abs(Math.sin(time * 11)) * 0.12;
    body.rotation.order = 'YXZ';
    body.rotation.set(0, side * smooth(0, 1.3, time) * clamp(impact / 14, 0.3, 1.5), side * -1.36 * fall);
    body.position.y = 0.3 * fall + bounce;
  }

  const rock = { side: 0, sideRate: 0, up: 0, upRate: 0 };
  /** The strapped load follows the bike a moment later, like a weight on springs. */
  function rockLoad(dt, { motion }, lean, speed, time) {
    const step = Math.min(dt, 0.033);
    const pull = (to, at, rate) => (to - at) * 190 - rate * 13;
    rock.sideRate +=
      pull(clamp((motion.leanRate || 0) * 0.05 + lean * 0.05, -0.07, 0.07), rock.side, rock.sideRate) * step;
    rock.side += rock.sideRate * step;
    rock.upRate += pull(clamp(-motion.heave * 0.35, -0.02, 0.03), rock.up, rock.upRate) * step;
    rock.up += rock.upRate * step;
    load.rotation.set(clamp(-motion.pitch * 0.25, -0.04, 0.04), 0, clamp(rock.side, -0.08, 0.08));
    load.position.y = RACK.y + clamp(rock.up, -0.006, 0.03);
    const wind = clamp(speed / 30);
    pole.rotation.set(
      wind * 0.2 + Math.sin(time * 15) * 0.02 * wind,
      0,
      rock.side * 2 + Math.sin(time * 9) * 0.02 * wind,
    );
  }

  if (bare) load.visible = pole.visible = false;
  let pillion = null;
  let walkPhase = 0;
  let spin = 0;
  let rearMaterial = null;
  return {
    root,
    body,
    tank,
    hideHead: riderModel.hide,
    /** The rider is somewhere else for a moment, see controller/breakdown.js. */
    showRider(shown) {
      rider.visible = shown;
      riderModel.showHands(shown);
    },
    teaSpot: riderModel.teaSpot,
    /** Someone sits behind you, or gets off when style is null. Your bags go on the front for so long. */
    carry(style) {
      if (pillion) {
        body.remove(pillion);
        pillion.traverse((part) => part.geometry?.dispose());
      }
      pillion = null;
      load.visible = pole.visible = !style;
      if (!style) return;
      const people = new Kit(0.02);
      seatedPerson(people, rng(style.seed || 5), 0, SEAT.y, SEAT.z, { ...style, ...SEAT.pose });
      pillion = new THREE.Group();
      const paints = vehicleMaterials();
      people.build(pillion, paints.solid, paints.solid, paints);
      body.add(pillion);
    },
    dashboard,
    /** Show the view behind in the mirrors, or plain chrome when texture is null. */
    showInMirrors(texture) {
      if (texture && !rearMaterial) rearMaterial = new THREE.MeshBasicMaterial({ map: texture });
      for (const mirror of mirrors) mirror.material = texture ? rearMaterial : mirrorChrome;
    },
    /** state: see animateBike() in game/render.js */
    animate(dt, state) {
      const { motion, time, speed, crash } = state;
      if (state.walking) walkPhase = (walkPhase + (state.walking * dt) / STRIDE) % 1;
      // from one foot to the other while it is pushed
      const lean = state.walking ? Math.sin(walkPhase * Math.PI * 2) * 0.035 : state.lean;
      spin -= (state.wheelSpeed * dt) / 0.32;
      rearWheel.rotation.x = frontWheel.rotation.x = spin;
      steer.rotation.y = crash ? crash.side * 0.5 * smooth(0, 0.4, crash.time) : -state.steer * 0.5;
      // how far each wheel comes up into the bike. Near its end a spring gets hard, so the tyre never meets the mudguard
      const rearTravel = springTravel(-motion.heave - motion.pitch * REAR_ARM, 0.065);
      const frontTravel = springTravel(-motion.heave + motion.pitch * FRONT_ARM, 0.1);
      const pitch = (frontTravel - rearTravel) / (FRONT_ARM + REAR_ARM);
      const heave = -(rearTravel * FRONT_ARM + frontTravel * REAR_ARM) / (FRONT_ARM + REAR_ARM);
      rearWheel.position.y = 0.32 + rearTravel;
      slider.position.copy(forkWay).multiplyScalar(frontTravel);
      if (crash) lieDown(crash);
      else {
        const vibration =
          Math.sin(time * 61) * 0.0009 + Math.sin(time * 11 + 2) * 0.004 * clamp(state.wheelSpeed / 20);
        body.rotation.set(-pitch, 0, -lean);
        body.position.y = vibration + heave;
      }
      // while falling the rider is no longer tied to the bike
      const parent = crash ? root : body;
      if (rider.parent !== parent) parent.add(rider);
      riderModel.pose(dt, { ...state, walkPhase });
      rockLoad(dt, state, lean, speed, time);

      dashboard.update(dt, { rpm: motion.rpm, kmh: state.kmh, ...state.readings });
      lensM.emissiveIntensity = 0.3 + state.lamp * 9;
      tailLamp.emissiveIntensity = state.braking ? 5 : 0.3 + state.lamp * 1.5;
      burn = clamp(burn + (state.nitro && !crash ? 9 : -7) * dt);
      flame.visible = burn > 0.02;
      const flicker = 0.82 + Math.sin(time * 71) * 0.12 + Math.sin(time * 43 + 1) * 0.1;
      flame.scale.set(0.7 + burn * 0.3, Math.max(0.02, burn * flicker), 0.7 + burn * 0.3);
      flutter(time, speed);
    },
  };
}
