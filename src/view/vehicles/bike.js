// The player's motorbike: machine, luggage and rider, and how they move together
import * as THREE from 'three';
import { std, canvasTex } from '../engine/gfx.js';
import { clamp, smooth } from '../../model/world.js';
import { chamfer, mergeStatic } from './hard.js';
import { makeRider, rbox, soft, loft } from './rider.js';
import { buildMachine } from './machine.js';

export const BIKES = {
  cg125: {
    name: 'CG 125',
    tag: "The people's legend",
    top: 105,
    acc: 6.4,
    tank: 9.5,
    kml: 38,
    comfort: 0.75,
    color: '#a80f14',
  },
  cd70: {
    name: 'CD 70',
    tag: 'Slow, tiny, sips petrol',
    top: 78,
    acc: 4.8,
    tank: 8.5,
    kml: 55,
    comfort: 0.6,
    color: '#b3121b',
  },
  gs150: {
    name: 'GS 150',
    tag: 'Tourer. Comfy and strong',
    top: 122,
    acc: 7.6,
    tank: 12,
    kml: 33,
    comfort: 1,
    color: '#15233f',
  },
};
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
function nitroFlame({ tip, axis }) {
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
export function makeBike(kind, tint, packed) {
  const root = new THREE.Group();
  const {
    B: body,
    steer,
    rw: rearWheel,
    fw: frontWheel,
    ax: axle,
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
  body.add(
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
    body.add(curve(path, 0.011, strap, 40), mesh(rbox(0.035, 0.028, 0.014, 0.004), buckle, x, 1.09, 1.082));
  }
  for (const side of [-1, 1]) {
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
  if (has('jerry')) body.add(mesh(chamfer(0.1, 0.24, 0.18, 0.025), std('#9b2016', 0.6), -0.37, 0.7, 0.64));
  if (has('thermos'))
    body.add(
      mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.24, 14), std('#2f6f8a', 0.25, 0.7), 0.345, 0.72, 0.44),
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
  const flag = mesh(
    flagGeometry,
    std('#fff', 0.8, 0, { map: flagT, side: THREE.DoubleSide }),
    0.2,
    1.62,
    1.05,
  );
  body.add(flag, tube(vec(0.2, 0.9, 1.05), vec(0.2, 1.76, 1.05), 0.007, chrome));
  const riderModel = makeRider({ body, steer, has, P: onBars });
  const { rider, tails } = riderModel;
  mergeStatic(rearWheel);
  mergeStatic(frontWheel);
  mergeStatic(steer, [frontWheel, ...riderModel.grips, ...dashboard.moving, ...mirrors]);
  mergeStatic(body, [rearWheel, rake, rider, flag]);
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

  let spin = 0;
  let rearMaterial = null;
  return {
    root,
    body,
    tank,
    hideHead: riderModel.hide,
    teaSpot: riderModel.teaSpot,
    dashboard,
    /** Show the view behind in the mirrors, or plain chrome when texture is null. */
    showInMirrors(texture) {
      if (texture && !rearMaterial) rearMaterial = new THREE.MeshBasicMaterial({ map: texture });
      for (const mirror of mirrors) mirror.material = texture ? rearMaterial : mirrorChrome;
    },
    /** state: see animateBike() in game/render.js */
    animate(dt, state) {
      const { motion, lean, time, speed, crash } = state;
      spin -= (state.wheelSpeed * dt) / 0.32;
      rearWheel.rotation.x = frontWheel.rotation.x = spin;
      steer.rotation.y = crash ? crash.side * 0.5 * smooth(0, 0.4, crash.time) : -state.steer * 0.5;
      rearWheel.position.y = 0.32 - motion.heave - motion.pitch * 0.6;
      frontWheel.position.y = axle.y - motion.heave + motion.pitch * 0.62;
      if (crash) lieDown(crash);
      else {
        const vibration =
          Math.sin(time * 61) * 0.0009 + Math.sin(time * 11 + 2) * 0.004 * clamp(state.wheelSpeed / 20);
        body.rotation.set(-motion.pitch, 0, -lean);
        body.position.y = vibration + motion.heave;
      }
      // while falling the rider is no longer tied to the bike
      const parent = crash ? root : body;
      if (rider.parent !== parent) parent.add(rider);
      riderModel.pose(dt, state);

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
