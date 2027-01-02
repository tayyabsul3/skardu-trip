// The rider: lofted clothing with folds, a sculpted full-face helmet, and arms/legs solved with two-bone IK every frame
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { std, coat, canvasTex, shading } from '../engine/gfx.js';
import { clamp, lerp, rng, smooth } from '../../model/world.js';
import { mergeStatic } from './hard.js';
import { EYE_VIEW_ARM, WRIST, grippingHand, sleeveForearm, sleeveUpperArm } from './hands.js';

const vec = (x, y, z) => new THREE.Vector3(x, y, z);
const mesh = (geometry, material, x = 0, y = 0, z = 0, turnX = 0, turnY = 0, turnZ = 0) => {
  const result = new THREE.Mesh(geometry, material);
  result.position.set(x, y, z);
  result.rotation.set(turnX, turnY, turnZ);
  result.castShadow = result.receiveShadow = true;
  return result;
};
export const rbox = (width, height, depth, radius = 0.02, segments = 3) =>
  new RoundedBoxGeometry(
    width,
    height,
    depth,
    segments,
    Math.min(radius, Math.min(width, height, depth) * 0.48),
  );
const tubeC = (points, radius, segments = 16, sides = 8) =>
  new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points), segments, radius, sides);

// tiling cloth detail, used as colour variation and bump
const cloth = {};
export function fabric(kind) {
  if (cloth[kind]) return cloth[kind];
  const t = canvasTex(256, 256, (ctx) => {
    const R = rng(kind.length * 91);
    ctx.fillStyle = '#e4e4e4';
    ctx.fillRect(0, 0, 256, 256);
    if (kind === 'leather') {
      for (let i = 0; i < 2600; i++) {
        const x = R() * 256;
        const y = R() * 256;
        const blobRadius = 1.5 + R() * 4;
        ctx.fillStyle = `rgba(${R() < 0.5 ? '255,255,255' : '70,70,70'},${0.05 + R() * 0.1})`;
        ctx.beginPath();
        ctx.ellipse(x, y, blobRadius, blobRadius * 0.7, R() * 3, 0, 7);
        ctx.fill();
      }
      ctx.strokeStyle = 'rgba(40,40,40,.28)';
      ctx.lineWidth = 0.8;
      for (let i = 0; i < 150; i++) {
        let x = R() * 256;
        let y = R() * 256;
        ctx.beginPath();
        ctx.moveTo(x, y);
        for (let thread = 0; thread < 4; thread++)
          ctx.lineTo((x += (R() - 0.5) * 22), (y += (R() - 0.5) * 14));
        ctx.stroke();
      }
    }
    if (kind === 'grain') {
      // fine leather for close-ups: small soft pebbles
      for (let i = 0; i < 9000; i++) {
        const light = i % 2 ? '255,255,255' : '90,90,90';
        ctx.fillStyle = `rgba(${light},${0.05 + R() * 0.12})`;
        ctx.beginPath();
        ctx.ellipse(R() * 256, R() * 256, 0.9 + R() * 1.5, 0.8 + R(), R() * 3, 0, 7);
        ctx.fill();
      }
    }
    if (kind === 'denim') {
      for (let i = -256; i < 256; i += 4) {
        ctx.strokeStyle = `rgba(${(i / 4) % 2 ? '255,255,255' : '40,46,60'},.26)`;
        ctx.lineWidth = 1.7;
        ctx.beginPath();
        ctx.moveTo(i, 0);
        ctx.lineTo(i + 256, 256);
        ctx.stroke();
      }
      for (let i = 0; i < 1200; i++) {
        ctx.fillStyle = `rgba(255,255,255,${R() * 0.12})`;
        ctx.fillRect(R() * 256, R() * 256, 2, 5);
      }
    }
    if (kind === 'nylon')
      for (let y = 0; y < 256; y += 4)
        for (let x = 0; x < 256; x += 4) {
          ctx.fillStyle = `rgba(${(x + y) % 8 ? '255,255,255' : '50,50,50'},.17)`;
          ctx.fillRect(x, y, 3, 3);
        }
    if (kind === 'knit')
      for (let y = 0; y < 256; y += 10)
        for (let x = 0; x < 256; x += 10) {
          ctx.strokeStyle = 'rgba(60,60,60,.42)';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(x, y);
          ctx.lineTo(x + 5, y + 7);
          ctx.lineTo(x + 10, y);
          ctx.stroke();
        }
  });
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return (cloth[kind] = t);
}
export const soft = (color, kind, rough = 0.85, bump = 1.5) =>
  std(color, rough, 0, { map: fabric(kind), bumpMap: fabric(kind), bumpScale: bump });

// skin a stack of superellipse rings [y, rx, rz, cx, cz, power] into a smooth closed form
export function loft(R, { seg: segments = 22, sub: smoothing = 4, fold = null, tile = 9 } = {}) {
  const rings = R.map((ring) => [
    ring[0],
    ring[1],
    ring[2] ?? ring[1],
    ring[3] || 0,
    ring[4] || 0,
    ring[5] || 2,
  ]);
  const rows = [];
  const ringAt = (i) => rings[clamp(i, 0, rings.length - 1)];
  for (let i = 0; i < rings.length - 1; i++)
    for (let j = 0; j < smoothing; j++) {
      const t = j / smoothing;
      const [before, from, to, next] = [ringAt(i - 1), ringAt(i), ringAt(i + 1), ringAt(i + 2)];
      rows.push(
        from.map(
          (_, column) =>
            0.5 *
            (2 * from[column] +
              (to[column] - before[column]) * t +
              (2 * before[column] - 5 * from[column] + 4 * to[column] - next[column]) * t * t +
              (3 * from[column] - before[column] - 3 * to[column] + next[column]) * t ** 3),
        ),
      );
    }
  rows.push(rings.at(-1));
  const positions = [];
  const uvs = [];
  const indices = [];
  rows.forEach((ring, ringIndex) => {
    for (let step = 0; step <= segments; step++) {
      const angle = ((step % segments) / segments) * Math.PI * 2;
      const cos = Math.cos(angle);
      const sin = Math.sin(angle);
      const exponent = 2 / ring[5];
      const foldScale = fold ? 1 + fold(ring[0], angle) : 1;
      positions.push(
        ring[3] + Math.sign(cos) * Math.abs(cos) ** exponent * Math.max(ring[1], 1e-4) * foldScale,
        ring[0],
        ring[4] + Math.sign(sin) * Math.abs(sin) ** exponent * Math.max(ring[2], 1e-4) * foldScale,
      );
      uvs.push(
        (step / segments) * Math.max(1, Math.round(rings[rings.length >> 1][1] * tile * 6)),
        ring[0] * tile,
      );
      if (ringIndex < rows.length - 1 && step < segments) {
        const corner = ringIndex * (segments + 1) + step;
        const above = corner + segments + 1;
        indices.push(corner, above, corner + 1, corner + 1, above, above + 1);
      }
    }
  });
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  const normals = geometry.attributes.normal;
  for (let ring = 0; ring < rows.length; ring++) {
    const first = ring * (segments + 1);
    const last = first + segments;
    const average = vec(
      normals.getX(first) + normals.getX(last),
      normals.getY(first) + normals.getY(last),
      normals.getZ(first) + normals.getZ(last),
    ).normalize();
    normals.setXYZ(first, average.x, average.y, average.z);
    normals.setXYZ(last, average.x, average.y, average.z);
  }
  return geometry;
}
// cloth folds gathered around given heights
const folds =
  (places, amount, seed = 0) =>
  (y, angle) => {
    let ripple = Math.sin(angle * 3 + y * 17 + seed) * 0.008;
    for (const [centre, width] of places) {
      const strength = Math.exp(-(((y - centre) / width) ** 2));
      ripple +=
        strength *
        amount *
        (Math.sin((y - centre) * 210 + Math.sin(angle * 2 + seed) * 2.6) * 0.62 +
          Math.sin((y - centre) * 130 - Math.cos(angle + seed) * 3) * 0.5);
    }
    return ripple;
  };

// helmet shell as a function of direction, shared by shell, visor, trim and stripes
const shell = (direction, scale = 1) => {
  let x = direction.x * 0.13;
  let y = direction.y * 0.148;
  let z = direction.z * 0.158;
  const chin = clamp(-direction.y * 1.7) * clamp(-direction.z * 1.5);
  z -= chin * 0.03;
  x *= 1 - chin * 0.1;
  if (y < -0.108) y = -0.108 + (y + 0.108) * 0.18;
  if (direction.y > 0 && direction.z > 0) z += direction.y * direction.z * 0.016;
  return vec(x * scale, y * scale, z * scale);
};
const dirAE = (azimuth, elevation) =>
  vec(Math.sin(azimuth) * Math.cos(elevation), Math.sin(elevation), -Math.cos(azimuth) * Math.cos(elevation));
const signedPower = (value, exponent) => Math.sign(value) * Math.abs(value) ** exponent;
function eyeport(scale, halfWidth, halfHeight, centre, rings = 9, segments = 56) {
  const positions = [];
  const indices = [];
  for (let ring = 0; ring <= rings; ring++)
    for (let i = 0; i <= segments; i++) {
      const t = (i / segments) * Math.PI * 2;
      const share = ring / rings;
      positions.push(
        ...shell(
          dirAE(
            halfWidth * signedPower(Math.cos(t), 0.55) * share,
            centre + halfHeight * signedPower(Math.sin(t), 0.62) * share,
          ),
          scale,
        ).toArray(),
      );
      if (ring < rings && i < segments) {
        const corner = ring * (segments + 1) + i;
        const above = corner + segments + 1;
        indices.push(corner, corner + 1, above, corner + 1, above + 1, above);
      }
    }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  const normals = geometry.attributes.normal;
  const points = geometry.attributes.position;
  if (normals.getZ(segments * 5) * points.getZ(segments * 5) < 0) {
    geometry.setIndex(indices.map((_, i) => indices[i % 3 === 1 ? i + 1 : i % 3 === 2 ? i - 1 : i]));
    geometry.computeVertexNormals();
  }
  return geometry;
}
function stripe(left, right, scale) {
  const positions = [];
  const indices = [];
  const STEPS = 40;
  for (let i = 0; i <= STEPS; i++) {
    const angle = lerp(0.5, 3.35, i / STEPS);
    for (let j = 0; j < 4; j++) {
      const x = lerp(left, right, j / 3);
      const radius = Math.sqrt(1 - x * x);
      positions.push(...shell(vec(x, Math.sin(angle) * radius, -Math.cos(angle) * radius), scale).toArray());
      if (i < STEPS && j < 3) {
        const corner = i * 4 + j;
        indices.push(corner, corner + 1, corner + 4, corner + 1, corner + 5, corner + 4);
      }
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

/** Cut the shell in two: the front lifts, the back stays on the head. */
function splitHelmet(helmet, sphere) {
  const source = helmet.toNonIndexed();
  const { position, normal } = source.attributes;
  const directions = sphere.toNonIndexed().attributes.position;
  const parts = { front: [[], []], back: [[], []] };
  for (let i = 0; i < position.count; i += 3) {
    const middle = vec();
    for (let corner = 0; corner < 3; corner++) middle.add(vec().fromBufferAttribute(directions, i + corner));
    // angle round the ear-to-ear axis: 0 looks forward, positive is up. 56 steps make a full turn
    const step = (Math.atan2(middle.y, -middle.z) / (Math.PI * 2)) * 56;
    const isFront = step > -12 && step < 5;
    const [points, normals] = parts[isFront ? 'front' : 'back'];
    points.push(...position.array.slice(i * 3, i * 3 + 9));
    normals.push(...normal.array.slice(i * 3, i * 3 + 9));
  }
  const build = ([points, normals]) => {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
    geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
    return geometry;
  };
  return { front: build(parts.front), back: build(parts.back) };
}

/** Mouth position, measured from the middle of the helmet. */
const MOUTH = vec(0, -0.052, -0.121);
/** Under the helmet: a head wrapped in a scarf. Faces are never drawn in this game. */
function wrappedHead(mesh) {
  const cloth = soft('#8f8672', 'knit', 0.95, 2.5);
  const ball = (width, height, depth, y, z) => {
    const part = mesh(new THREE.SphereGeometry(1, 26, 18), cloth, 0, y, z);
    part.scale.set(width, height, depth);
    return part;
  };
  const fold = (y, z, tilt) => {
    const part = mesh(new THREE.TorusGeometry(0.076, 0.011, 8, 30), cloth, 0, y, z);
    part.rotation.x = Math.PI / 2 + tilt;
    part.scale.set(1.04, 1.18, 1);
    return part;
  };
  return [
    ball(0.086, 0.116, 0.104, 0, -0.012),
    ball(0.068, 0.056, 0.07, -0.066, -0.042),
    fold(0.02, -0.014, 0.16),
    fold(-0.038, -0.018, -0.12),
  ];
}

const CUP = { radius: 0.034, height: 0.104, above: 0.014 }; // above: how far it stands out of the fist
const HIP = vec(0, 0.94, 0.33);
const LEAN = -0.37;
const SHOULDER_WIDTH = 0.19;
/** Corners closer together than this become one, in metres. The helmet is what you look at all day. */
const detail = () =>
  shading.lite ? { limbs: 0.008, torso: 0.009, head: 0.0055 } : { limbs: 0.005, torso: 0.005, head: 0.004 };
export function makeRider({ body, steer, has, P }) {
  const DETAIL = detail();
  const rider = new THREE.Group();
  const torso = new THREE.Group();
  body.add(rider);
  torso.position.copy(HIP);
  rider.add(torso);
  const jacket = has('jacket');
  const jacketCloth = soft(jacket ? '#7a4524' : '#486670', jacket ? 'leather' : 'nylon', jacket ? 0.52 : 0.8);
  const jacketDark = soft(jacket ? '#4b2915' : '#22343b', jacket ? 'leather' : 'nylon', 0.6);
  const pant = soft('#38435c', 'denim', 0.92);
  const boot = soft('#3a2416', 'leather', 0.46);
  const sole = std('#15130f', 0.95);
  const glove = soft('#84613c', 'leather', 0.62);
  const padding = std('#121315', 0.5, 0.1);
  const refl = std('#aeb4ac', 0.4, 0.3);
  const pack = soft('#3f5647', 'nylon', 0.9);
  const packD = soft('#26332b', 'nylon', 0.9);
  const strap = std('#17181a', 0.85);
  const brass = std('#c9a55a', 0.3, 0.9);
  const scarfM = soft('#b52c25', 'knit', 0.95, 2.5);
  const shellM = coat('#ece8dd', { metalness: 0, roughness: 0.3 });
  const helmetRed = coat('#b4231c', { metalness: 0, side: THREE.DoubleSide });
  const trim = std('#101113', 0.7);
  const visor = coat('#0d1118', { roughness: 0.05, metalness: 0.85, side: THREE.DoubleSide });
  // --- torso, built along the spine then leaned forward
  const torsoGroup = new THREE.Group();
  torsoGroup.rotation.x = LEAN;
  torso.add(torsoGroup);
  const torsoFolds = folds(
    [
      [0.13, 0.07],
      [0.3, 0.05],
    ],
    0.022,
    1,
  );
  torsoGroup.add(
    mesh(
      loft(
        [
          [-0.03, 0.001],
          [-0.026, 0.15, 0.118],
          [0, 0.17, 0.134, 0, 0, 2.3],
          [0.06, 0.172, 0.134, 0, 0, 2.3],
          [0.16, 0.16, 0.118, 0, 0.004],
          [0.28, 0.181, 0.124, 0, 0.012, 2.3],
          [0.4, 0.198, 0.124, 0, 0.014, 2.4],
          [0.47, 0.186, 0.108, 0, 0.01, 2.2],
          [0.53, 0.13, 0.084],
          [0.565, 0.078, 0.07],
          [0.6, 0.064, 0.062],
          [0.605, 0.001],
        ],
        { seg: 40, sub: 6, fold: torsoFolds },
      ),
      jacketCloth,
    ),
  );
  torsoGroup.add(
    mesh(
      loft(
        [
          [-0.036, 0.001],
          [-0.034, 0.168, 0.132, 0, 0, 2.3],
          [0.012, 0.177, 0.14, 0, 0, 2.3],
          [0.02, 0.17, 0.134, 0, 0, 2.3],
          [0.021, 0.001],
        ],
        { seg: 36, fold: (y, angle) => Math.sin(angle * 44) * 0.006 },
      ),
      jacketDark,
    ),
  ); // ribbed hem
  torsoGroup.add(
    mesh(
      loft(
        [
          [0.53, 0.1, 0.09],
          [0.56, 0.098, 0.09],
          [0.61, 0.088, 0.082],
          [0.618, 0.08, 0.075],
          [0.6, 0.074, 0.069],
        ],
        { seg: 28 },
      ),
      jacketDark,
    ),
  );
  torsoGroup.add(
    mesh(
      tubeC(
        [
          vec(0, 0, -0.139),
          vec(0, 0.16, -0.117),
          vec(0, 0.28, -0.115),
          vec(0, 0.4, -0.113),
          vec(0, 0.5, -0.092),
          vec(0, 0.6, -0.085),
        ],
        0.0045,
        20,
        6,
      ),
      brass,
    ),
  );
  for (const side of [-1, 1]) {
    torsoGroup.add(
      mesh(rbox(0.095, 0.1, 0.022, 0.008), jacketDark, side * 0.088, 0.34, -0.106, 0.02, side * 0.3),
      mesh(rbox(0.1, 0.03, 0.026, 0.008), jacketCloth, side * 0.088, 0.385, -0.106, 0.02, side * 0.3),
      mesh(new THREE.SphereGeometry(0.006, 8, 6), brass, side * 0.086, 0.378, -0.122),
    );
    const y = rbox(0.13, 0.03, 0.15, 0.014);
    torsoGroup.add(mesh(y, jacketDark, side * 0.13, 0.492, 0.004, 0, 0, -side * 0.42));
  }
  // a darker yoke over the shoulders, so the arms and the back do not melt into one shape
  torsoGroup.add(
    mesh(
      loft(
        [
          [0.405, 0.19, 0.118, 0, 0.014, 2.4],
          [0.41, 0.2015, 0.1275, 0, 0.014, 2.4],
          [0.47, 0.1895, 0.1115, 0, 0.01, 2.2],
          [0.53, 0.134, 0.088],
          [0.55, 0.1, 0.078],
        ],
        { seg: 36, sub: 5, fold: torsoFolds },
      ),
      jacketDark,
    ),
  );
  // backpack
  if (!has('none')) {
    torsoGroup.add(
      mesh(rbox(0.3, 0.38, 0.15, 0.055, 5), pack, 0, 0.27, 0.215),
      mesh(rbox(0.315, 0.1, 0.18, 0.045, 5), packD, 0, 0.465, 0.21, 0.1),
      mesh(rbox(0.22, 0.17, 0.07, 0.03, 4), packD, 0, 0.19, 0.305),
      mesh(rbox(0.2, 0.012, 0.014, 0.004), strap, 0, 0.255, 0.337),
      mesh(rbox(0.3, 0.05, 0.17, 0.02), strap, 0, 0.09, 0.205),
    );
    for (const side of [-1, 1]) {
      torsoGroup.add(
        mesh(rbox(0.024, 0.4, 0.012, 0.004), strap, side * 0.075, 0.33, 0.302),
        mesh(rbox(0.034, 0.024, 0.02, 0.005), brass, side * 0.075, 0.4, 0.306),
      );
      const shoulderStrap = tubeC(
        [
          vec(side * 0.105, 0.44, 0.15),
          vec(side * 0.115, 0.515, 0.06),
          vec(side * 0.125, 0.5, -0.05),
          vec(side * 0.14, 0.38, -0.112),
          vec(side * 0.165, 0.24, -0.085),
          vec(side * 0.175, 0.13, 0.06),
          vec(side * 0.14, 0.09, 0.16),
        ],
        0.017,
        30,
        7,
      );
      torsoGroup.add(mesh(shoulderStrap, strap));
    }
    torsoGroup.add(
      mesh(new THREE.CapsuleGeometry(0.034, 0.17, 6, 14), std('#2f79a8', 0.25, 0.3), 0.172, 0.17, 0.2),
      mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.03, 12), strap, 0.172, 0.305, 0.2),
    );
  }
  // --- head
  const head = new THREE.Group();
  head.position.set(0, Math.cos(LEAN) * 0.59, Math.sin(LEAN) * 0.59);
  torso.add(head);
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 0.125, -0.012);
  head.add(headGroup);
  const flip = new THREE.Group(); // chin bar and visor: they lift on the ear pivots to drink and eat
  const lining = std('#17181b', 0.95, 0, { side: THREE.DoubleSide });
  {
    // the poles sit at the ears, so the cut between front and back follows one clean line
    const helmet = new THREE.SphereGeometry(1, 56, 40).rotateZ(Math.PI / 2);
    const sphere = helmet.clone();
    const points = helmet.attributes.position;
    for (let i = 0; i < points.count; i++) {
      const point = shell(vec().fromBufferAttribute(points, i));
      points.setXYZ(i, point.x, point.y, point.z);
    }
    helmet.computeVertexNormals();
    const { front, back } = splitHelmet(helmet, sphere);
    flip.add(mesh(front, shellM));
    headGroup.add(mesh(back, shellM), mesh(back.clone().scale(0.96, 0.96, 0.96), lining));
  }
  headGroup.add(...wrappedHead(mesh), flip);
  flip.add(mesh(eyeport(1.012, 1.16, 0.37, 0.1), trim), mesh(eyeport(1.028, 1.1, 0.33, 0.1), visor));
  for (const x of [-0.21, 0.09]) headGroup.add(mesh(stripe(x, x + 0.12, 1.012), helmetRed));
  const visorRim = Array.from({ length: 60 }, (_, i) => {
    const t = (i / 60) * Math.PI * 2;
    return shell(
      dirAE(1.17 * signedPower(Math.cos(t), 0.55), 0.1 + 0.38 * signedPower(Math.sin(t), 0.62)),
      1.014,
    );
  });
  flip.add(
    mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(visorRim, true), 110, 0.0045, 6, true), trim),
  );
  for (const side of [-1, 1]) {
    const point = shell(dirAE(side * 1.24, 0.12), 1.02);
    headGroup.add(
      mesh(
        new THREE.CylinderGeometry(0.021, 0.024, 0.014, 20),
        trim,
        point.x,
        point.y,
        point.z,
        0,
        0,
        Math.PI / 2,
      ),
    );
    const chin = shell(dirAE(side * 0.36, -0.62), 1.0);
    flip.add(mesh(rbox(0.036, 0.013, 0.016, 0.005), trim, chin.x, chin.y, chin.z, 0.3, side * -0.3));
    const brow = shell(dirAE(side * 0.42, 0.78), 1.0);
    headGroup.add(mesh(rbox(0.04, 0.012, 0.03, 0.005), trim, brow.x, brow.y, brow.z, 0.75, side * -0.3));
  }
  headGroup.add(mesh(new THREE.TorusGeometry(0.092, 0.02, 10, 30), trim, 0, -0.112, 0.004, Math.PI / 2));
  head.add(
    mesh(
      loft(
        [
          [-0.075, 0.06],
          [-0.07, 0.098, 0.095],
          [-0.035, 0.118, 0.115],
          [0.005, 0.11, 0.108],
          [0.022, 0.09, 0.09],
          [0.026, 0.06],
        ],
        { seg: 32, sub: 6, fold: folds([[-0.03, 0.06]], 0.05, 2) },
      ),
      scarfM,
    ),
    mesh(rbox(0.06, 0.05, 0.05, 0.02, 4), scarfM, 0.03, -0.035, 0.105, 0.2, 0.2, 0.3),
  );
  const tails = [0, 1].map((i) => {
    const scarfGeometry = new THREE.PlaneGeometry(0.085, 0.5, 3, 12);
    scarfGeometry.translate(0, -0.25, 0);
    scarfGeometry.rotateX(-Math.PI / 2 + 0.2);
    const scarfEnd = mesh(scarfGeometry, soft('#b52c25', 'knit', 0.95, 2.5), i ? 0.05 : -0.005, 0.56, -0.1);
    scarfEnd.material.side = THREE.DoubleSide;
    torso.add(scarfEnd);
    scarfEnd.base = scarfGeometry.attributes.position.array.slice();
    return scarfEnd;
  });
  // --- pelvis
  const pelvis = mesh(
    loft(
      [
        [-0.1, 0.001],
        [-0.085, 0.11, 0.1],
        [-0.03, 0.17, 0.15],
        [0.03, 0.17, 0.14],
        [0.07, 0.15, 0.12],
        [0.075, 0.001],
      ],
      { seg: 30, fold: folds([[0, 0.05]], 0.02) },
    ),
    pant,
    0,
    0.935,
    0.295,
  );
  rider.add(
    pelvis,
    mesh(
      loft(
        [
          [0.055, 0.001],
          [0.056, 0.172, 0.14],
          [0.088, 0.17, 0.137],
          [0.09, 0.001],
        ],
        { seg: 30 },
      ),
      jacketDark,
      0,
      0.89,
      0.305,
    ),
  );
  // --- limbs: every segment is modelled along +Y from its joint, front = +Z
  const makeLimb =
    (cell) =>
    (...parts) => {
      const group = new THREE.Group();
      group.add(...parts);
      rider.add(group);
      mergeStatic(group, [], cell);
      return group;
    };
  const limb = makeLimb(DETAIL.limbs);
  const closeLimb = makeLimb(0.003); // seen from the rider's own eyes
  const SIDES = [-1, 1];
  const thigh = SIDES.map((side) =>
    limb(
      mesh(
        loft(
          [
            [-0.11, 0.001],
            [-0.085, 0.06],
            [-0.02, 0.095, 0.098],
            [0.1, 0.096, 0.1],
            [0.22, 0.083, 0.087],
            [0.34, 0.069, 0.073],
            [0.43, 0.065, 0.069],
            [0.475, 0.046],
            [0.492, 0.001],
          ],
          {
            seg: 28,
            sub: 6,
            fold: folds(
              [
                [0.02, 0.06],
                [0.38, 0.07],
              ],
              0.036,
              side,
            ),
          },
        ),
        pant,
      ),
      mesh(rbox(0.09, 0.12, 0.018, 0.006), pant, side * 0.073, 0.17, 0, 0, (side * Math.PI) / 2),
    ),
  );
  const shin = SIDES.map((side) =>
    limb(
      mesh(
        loft(
          [
            [-0.055, 0.001],
            [-0.036, 0.046],
            [0, 0.063, 0.066],
            [0.08, 0.064, 0.072, 0, -0.006],
            [0.2, 0.058, 0.064, 0, -0.008],
            [0.3, 0.055, 0.06],
            [0.345, 0.06, 0.063],
            [0.352, 0.05],
            [0.353, 0.001],
          ],
          {
            seg: 26,
            sub: 6,
            fold: folds(
              [
                [0.04, 0.05],
                [0.31, 0.05],
              ],
              0.045,
              side + 3,
            ),
          },
        ),
        pant,
      ),
      mesh(
        loft(
          [
            [0.27, 0.04],
            [0.32, 0.051, 0.054],
            [0.39, 0.047, 0.052],
            [0.44, 0.046, 0.056],
            [0.47, 0.03],
            [0.475, 0.001],
          ],
          { seg: 22 },
        ),
        boot,
      ),
      mesh(
        loft(
          [
            [-0.05, 0.001, 0.001, 0, 0.055],
            [-0.04, 0.045, 0.02, 0, 0.055],
            [0.03, 0.055, 0.03, 0, 0.052],
            [0.12, 0.045, 0.022, 0, 0.055],
            [0.15, 0.02, 0.01, 0, 0.055],
            [0.152, 0.001, 0.001, 0, 0.055],
          ],
          { seg: 20 },
        ),
        padding,
      ),
      mesh(rbox(0.115, 0.018, 0.13, 0.006), strap, 0, 0.06, -0.004),
    ),
  );
  const foot = SIDES.map((side) => {
    const bootUpper = loft(
      [
        [-0.078, 0.001, 0.001, 0, -0.02],
        [-0.068, 0.03, 0.036, 0, -0.02],
        [-0.03, 0.043, 0.056, 0, -0.018],
        [0.03, 0.045, 0.053, 0, -0.022],
        [0.09, 0.05, 0.039, 0, -0.036],
        [0.15, 0.047, 0.031, 0, -0.045],
        [0.19, 0.031, 0.022, 0, -0.053],
        [0.203, 0.001, 0.001, 0, -0.056],
      ],
      { seg: 24, sub: 5 },
    );
    const bootSole = loft(
      [
        [-0.084, 0.001, 0.001],
        [-0.078, 0.034, 0.012, 0, 0, 3],
        [-0.03, 0.045, 0.012, 0, 0, 3],
        [0.03, 0.043, 0.012, 0, 0, 3],
        [0.1, 0.053, 0.012, 0, 0, 3],
        [0.16, 0.05, 0.012, 0, 0, 3],
        [0.205, 0.028, 0.011, 0, 0, 3],
        [0.213, 0.001, 0.001],
      ],
      { seg: 20 },
    );
    bootUpper.rotateX(-Math.PI / 2);
    bootSole.rotateX(-Math.PI / 2);
    const laces = [0, 1, 2, 3].map((i) =>
      mesh(rbox(0.05, 0.007, 0.007, 0.003), strap, 0, 0.012 - i * 0.013, -0.052 - i * 0.022, 0.5),
    );
    return limb(
      mesh(bootUpper, boot),
      mesh(bootSole, sole, 0, -0.08, 0),
      mesh(rbox(0.072, 0.02, 0.06, 0.006), sole, 0, -0.092, 0.045),
      ...laces,
    );
  });
  const upper = SIDES.map((side) =>
    limb(
      mesh(
        loft(
          [
            [-0.075, 0.001],
            [-0.056, 0.042],
            [-0.02, 0.063, 0.068],
            [0.06, 0.063, 0.067],
            [0.14, 0.057, 0.061],
            [0.22, 0.053, 0.056],
            [0.285, 0.051, 0.053],
            [0.315, 0.036],
            [0.327, 0.001],
          ],
          {
            seg: 26,
            sub: 6,
            fold: folds(
              [
                [0.03, 0.04],
                [0.24, 0.05],
              ],
              0.045,
              side,
            ),
          },
        ),
        jacketCloth,
      ),
      mesh(
        loft(
          [
            [0.118, 0.05],
            [0.119, 0.0655, 0.0695],
            [0.14, 0.0635, 0.0675],
            [0.141, 0.05],
          ],
          { seg: 24, sub: 2 },
        ),
        refl,
      ),
    ),
  );
  const fore = SIDES.map((side) =>
    limb(
      mesh(
        loft(
          [
            [-0.045, 0.001],
            [-0.03, 0.038],
            [0, 0.051, 0.053],
            [0.06, 0.055, 0.058],
            [0.14, 0.048, 0.05],
            [0.21, 0.041],
            [0.225, 0.034],
            [0.226, 0.001],
          ],
          {
            seg: 24,
            sub: 6,
            fold: folds(
              [
                [0.02, 0.05],
                [0.17, 0.05],
              ],
              0.05,
              side + 5,
            ),
          },
        ),
        jacketCloth,
      ),
      mesh(
        loft(
          [
            [0.2, 0.03],
            [0.202, 0.044],
            [0.232, 0.043],
            [0.234, 0.03],
          ],
          { seg: 22, sub: 3 },
        ),
        jacketDark,
      ),
      mesh(
        loft(
          [
            [0.21, 0.03],
            [0.24, 0.037, 0.034],
            [0.275, 0.036, 0.03],
            [0.285, 0.001],
          ],
          { seg: 18 },
        ),
        glove,
      ),
      mesh(
        loft(
          [
            [-0.03, 0.001, 0.001, 0, -0.03],
            [-0.02, 0.034, 0.03, 0, -0.03],
            [0.05, 0.034, 0.03, 0, -0.032],
            [0.07, 0.001, 0.001, 0, -0.03],
          ],
          { seg: 18 },
        ),
        jacketDark,
      ),
    ),
  );
  // --- close-up sleeves, only for the rider's own view
  const handKit = {
    ...{ mesh, loft, rbox },
    cloth: soft(jacket ? '#4e2f1c' : '#486670', jacket ? 'grain' : 'nylon', jacket ? 0.5 : 0.8, 0.7),
    dark: soft(jacket ? '#3f2413' : '#22343b', jacket ? 'grain' : 'nylon', 0.55, 0.7),
    glove: soft('#8f6a42', 'grain', 0.62, 0.7),
    panel: soft('#5a3f26', 'grain', 0.7, 0.8),
    armour: soft('#6b4b2d', 'grain', 0.5, 0.6),
    stitch: std('#d9c08c', 0.8),
    metal: brass,
  };
  const ownUpper = SIDES.map((side) => closeLimb(...sleeveUpperArm(side, handKit)));
  const ownFore = SIDES.map((side) => closeLimb(...sleeveForearm(side, handKit)));
  // --- gloves stay wrapped round the grips and are swapped for an open hand when one lets go
  const grips = [];
  const grip = SIDES.map((side) => {
    const gripInner = P(side * 0.29, 1.105, -0.3);
    const gripOuter = P(side * 0.38, 1.075, -0.235);
    const x = gripOuter.clone().sub(gripInner).normalize().multiplyScalar(side);
    const y = vec(0, 1, 0).addScaledVector(x, -x.y).normalize();
    const z = x.clone().cross(y);
    const hand = new THREE.Group();
    hand.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z));
    hand.position.copy(gripInner).lerp(gripOuter, 0.52);
    hand.add(...grippingHand(side, handKit));
    hand.scale.setScalar(1.14);
    steer.add(hand);
    mergeStatic(hand, [], 0.003);
    grips.push(hand);
    hand.updateMatrix();
    return WRIST.clone().applyMatrix4(hand.matrix);
  });
  const openHands = SIDES.map((side) => {
    const hand = new THREE.Group();
    hand.add(
      mesh(rbox(0.078, 0.1, 0.032, 0.014, 4), glove, 0, 0.315, 0),
      mesh(rbox(0.022, 0.07, 0.022, 0.009), glove, side * -0.048, 0.31, -0.012, 0, 0, side * 0.6),
    );
    for (let i = 0; i < 4; i++)
      hand.add(mesh(rbox(0.017, 0.085, 0.02, 0.008), glove, -0.029 + i * 0.0195, 0.4, -0.006, -0.18));
    mergeStatic(hand);
    hand.visible = false;
    return hand;
  });
  // --- what the free hand can hold
  const steel = std('#c4c8cc', 0.34, 0.85, { side: THREE.DoubleSide });
  const cup = new THREE.Group();
  const tea = mesh(new THREE.CircleGeometry(0.0318, 22), std('#a5683a', 0.35), 0, 0, 0, -Math.PI / 2);
  cup.add(
    mesh(new THREE.CylinderGeometry(CUP.radius, 0.0255, CUP.height, 24, 1, true), steel),
    mesh(new THREE.CircleGeometry(0.0255, 22), steel, 0, -CUP.height / 2, 0, Math.PI / 2),
    mesh(new THREE.TorusGeometry(CUP.radius, 0.0018, 7, 28), steel, 0, CUP.height / 2, 0, Math.PI / 2),
    mesh(new THREE.TorusGeometry(0.0318, 0.0016, 6, 26), std('#2f6fae', 0.5), 0, 0.024, 0, Math.PI / 2),
    tea,
  );
  const snack = new THREE.Group();
  snack.add(
    mesh(rbox(0.046, 0.085, 0.034, 0.01), std('#b3541e', 0.45), 0, 0, 0),
    mesh(rbox(0.036, 0.02, 0.024, 0.006), std('#e0b060', 0.8), 0, 0.048, 0),
  );
  // a closed hand round the cup. Its x axis runs up the cup, as if the cup were a handlebar grip
  const holder = new THREE.Group();
  holder.add(...grippingHand(-1, handKit));
  mergeStatic(holder);
  cup.rotation.z = snack.rotation.z = -Math.PI / 2;
  cup.position.y = snack.position.y = 0.003;
  cup.position.x = snack.position.x = CUP.above;
  holder.add(cup, snack);
  holder.visible = false;

  mergeStatic(flip, [], DETAIL.head);
  mergeStatic(head, [flip], DETAIL.head);
  mergeStatic(torso, [head, ...tails], DETAIL.torso);
  mergeStatic(rider, [torso, ...thigh, ...shin, ...foot, ...upper, ...fore, ...ownUpper, ...ownFore]);
  rider.add(holder);

  const basis = new THREE.Matrix4();
  const axisX = vec();
  const axisZ = vec();
  const aimAt = (object, from, to, pole) => {
    const y = to.clone().sub(from).normalize();
    axisX.crossVectors(y, pole).normalize();
    axisZ.crossVectors(axisX, y);
    object.position.copy(from);
    object.quaternion.setFromRotationMatrix(basis.makeBasis(axisX, y, axisZ));
  };
  const solveLimb = (upper, lower, root, t, upperLength, lowerLength, pole) => {
    const reach = t.clone().sub(root);
    const distance = Math.min(reach.length(), (upperLength + lowerLength) * 0.998);
    reach.normalize();
    const along =
      (upperLength * upperLength - lowerLength * lowerLength + distance * distance) / (2 * distance);
    const height = Math.sqrt(Math.max(0, upperLength * upperLength - along * along));
    const bend = pole.clone().addScaledVector(reach, -pole.dot(reach)).normalize();
    const joint = root.clone().addScaledVector(reach, along).addScaledVector(bend, height);
    const end = root.clone().addScaledVector(reach, distance);
    aimAt(upper, root, joint, bend);
    aimAt(lower, joint, end, bend);
    return end;
  };
  // ---------- poses
  const PIVOT = vec(0, 0.95, 0.3); // the hips: everything tumbles around this point
  let firstPerson = false; // seen through the rider's eyes: the shoulders stay in line with the bike
  const blend = { accel: 0, lean: 0, foot: 0, walk: 0, tuck: 0, stand: 0, hand: 0, visor: 0, shift: 0 };
  const approach = (key, target, dt, rate) =>
    (blend[key] = lerp(blend[key], target, 1 - Math.exp(-dt * rate)));

  /** Where the left hand goes: [seconds, spot]. */
  const HAND_PATHS = {
    chai: [
      [0, 'rest'],
      [0.6, 'bag'],
      [1.0, 'bag'],
      [1.75, 'chest'],
      [2.05, 'chest'],
      [2.55, 'mouth'],
      [3.45, 'mouth'],
      [3.95, 'chest'],
      [4.45, 'chest'],
      [4.95, 'mouth'],
      [6.05, 'mouth'],
      [6.8, 'bag'],
      [7.0, 'bag'],
      [7.6, 'rest'],
    ],
    snack: [
      [0, 'rest'],
      [0.5, 'bag'],
      [0.8, 'bag'],
      [1.4, 'mouth'],
      [1.75, 'mouth'],
      [2.15, 'chest'],
      [2.5, 'chest'],
      [2.9, 'mouth'],
      [3.25, 'mouth'],
      [3.85, 'bag'],
      [4.0, 'bag'],
      [4.5, 'rest'],
    ],
    call: [
      [0, 'rest'],
      [0.5, 'bag'],
      [1.1, 'ear'],
      [2.8, 'ear'],
      [3.1, 'rest'],
    ],
    wave: [[0, 'wave']],
    flag: [[0, 'flag']],
    peace: [[0, 'wave']],
  };

  /** When the hand is closed round something, and when it is tipped to the mouth: [from, full, still full, gone]. */
  const HOLDING = {
    chai: {
      from: 0.8,
      to: 6.9,
      sips: [
        [2.5, 2.95, 3.2, 3.6, 0.62],
        [4.9, 5.5, 5.85, 6.2, 1.02],
      ],
    },
    snack: {
      from: 0.65,
      to: 3.95,
      sips: [
        [1.3, 1.5, 1.65, 1.9, 0.5],
        [2.8, 3.0, 3.15, 3.4, 0.6],
      ],
    },
  };
  /** Fast out, slow at the end: how a leg or an arm really strikes. */
  const snap = (from, to, t) => 1 - (1 - clamp((t - from) / (to - from))) ** 3;
  /**
   * A blow to one side: { kind, side, raise, strike, twist } or null, all 0 to 1. The limb is pulled in first, lashes
   * out, and comes back. The times match BLOWS in controller/fight.js.
   */
  function blow(gesture) {
    const [, kind, letter] = /^(kick|stick)([LR])$/.exec(gesture?.name) || [];
    if (!kind) return null;
    const t = gesture.time;
    const side = letter === 'L' ? -1 : 1;
    if (kind === 'kick') {
      const strike = snap(0.07, 0.15, t) * (1 - smooth(0.2, 0.33, t));
      const raise = snap(0, 0.08, t) * (1 - smooth(0.32, 0.5, t));
      return { kind, side, raise, strike, twist: Math.max(raise * 0.45, strike) };
    }
    const strike = snap(0.15, 0.26, t) * (1 - smooth(0.36, 0.56, t));
    const raise = snap(0, 0.15, t) * (1 - smooth(0.42, 0.66, t));
    return { kind, side, raise, strike, twist: strike - raise * 0.6 * (1 - strike) };
  }
  const stick = new THREE.Mesh(
    new THREE.CylinderGeometry(0.021, 0.016, 0.95, 8).translate(0, 0.38, 0),
    new THREE.MeshStandardMaterial({ color: '#8a5a2b', roughness: 0.8 }),
  );
  stick.castShadow = true;
  stick.visible = false;
  rider.add(stick);
  const phone = new THREE.Mesh(
    new THREE.BoxGeometry(0.022, 0.16, 0.075),
    new THREE.MeshStandardMaterial({ color: '#15181c', roughness: 0.35 }),
  );
  phone.visible = false;
  rider.add(phone);
  const held = { on: false, tilt: 0, turn: new THREE.Matrix4(), up: vec(), wrist: vec(), lips: vec() };

  /** Work out how the cup leans and where the wrist has to be for its rim to meet the lips. */
  function planHold(gesture) {
    const plan = HOLDING[gesture?.name];
    const { time = 0 } = gesture || {};
    held.on = !!plan && time > plan.from && time < plan.to;
    held.tilt = 0;
    if (!plan) return;
    for (const [from, full, still, gone, amount] of plan.sips)
      held.tilt += amount * smooth(from, full, time) * (1 - smooth(still, gone, time));
    // turned with the head, so the cup stays square to the face
    const face = new THREE.Matrix4().multiplyMatrices(torso.matrix, head.matrix);
    if (firstPerson) face.makeTranslation(0, 1.5, 0.2);
    const up = vec(0, 1, 0);
    const back = vec(0, 0, 1).transformDirection(face).setY(0).normalize();
    const rim = up.clone().multiplyScalar(Math.cos(held.tilt)).addScaledVector(back, Math.sin(held.tilt));
    const near = back.clone().multiplyScalar(Math.cos(held.tilt)).addScaledVector(up, -Math.sin(held.tilt));
    // hand axes: x up the cup, z from the cup to the wrist, y out of the back of the hand
    const side = vec(-1, -0.42, 0.3);
    const toWrist = side.addScaledVector(rim, -side.dot(rim)).normalize();
    held.up.copy(rim);
    held.turn.makeBasis(rim, toWrist.clone().cross(rim), toWrist);
    held.lips.copy(MOUTH).add(headGroup.position).applyMatrix4(face);
    const centre = held.lips
      .clone()
      .addScaledVector(rim, -CUP.height / 2 - CUP.above)
      .addScaledVector(near, -CUP.radius * 0.8);
    held.wrist.copy(WRIST).applyMatrix4(held.turn).add(centre);
  }

  function handSpot(name, rest, time) {
    if (name === 'bag') return vec(-0.33, 0.86, 0.3);
    if (name === 'chest') return firstPerson ? vec(-0.2, 1.36, -0.02) : vec(-0.2, 1.24, -0.12);
    if (name === 'wave') return vec(-0.42 + Math.sin(time * 9) * 0.06, 1.66, -0.12);
    if (name === 'ear') return vec(-0.2, 1.62, 0.16);
    if (name === 'flag') return vec(-0.3 + Math.sin(time * 7) * 0.22, 1.86, 0.0);
    if (name === 'mouth') return held.wrist.clone();
    return rest;
  }

  function followPath(path, seconds, rest, time) {
    let i = 0;
    while (i < path.length - 1 && path[i + 1][0] <= seconds) i++;
    const from = path[i];
    const to = path[Math.min(i + 1, path.length - 1)];
    const progress = to[0] > from[0] ? smooth(from[0], to[0], seconds) : 0;
    return handSpot(from[1], rest, time).lerp(handSpot(to[1], rest, time), progress);
  }

  /** Thrown off the bike, sliding on the ground, then back on their feet. Returns limpness 0-1. */
  function tumble({ time, side, impact }) {
    const land = smooth(0.1, 0.75, time);
    const getUp = smooth(2.1, 3.2, time);
    const thrown = clamp(impact * 0.13, 0.7, 3.2) * smooth(0, 1.1, time);
    const hop = Math.sin(clamp(time / 0.75) * Math.PI) * Math.min(0.6, impact * 0.03);
    const somersault = impact > 13 && time < 1.1 ? Math.PI * 2 : 0;
    const pitch = -(Math.PI / 2 + somersault) * smooth(0, 1.1, time);
    rider.rotation.set(pitch * (1 - getUp), side * 0.4 * land, 0);
    const height = lerp(lerp(0.95, 0.17, land) + hop, 0.95, getUp);
    rider.position
      .copy(PIVOT)
      .applyEuler(rider.rotation)
      .negate()
      .add(vec(-side * 0.75 * land, height, 0.3 - thrown));
    return smooth(0, 0.25, time) * (1 - getUp);
  }

  function standBeside(amount, lean) {
    rider.rotation.set(0, amount * 0.5, lean * amount);
    rider.position.set(-0.8 * amount, 0.1 * amount + Math.sin(amount * Math.PI) * 0.12, 0);
  }

  function poseBody(state, limp, upright) {
    const { time: t, speed } = state;
    const breath = Math.sin(t * 1.7) * 0.006;
    const push = clamp(blend.accel, -9, 6);
    const hit = limp || upright > 0.05 ? null : blow(state.gesture);
    const away = hit ? hit.side * hit.twist : 0; // the body leans away from a kick and into a swing of the stick
    const kicks = hit?.kind === 'kick';
    const riding = 1 - upright;
    torso.position.set(
      blend.lean * 0.11 * riding,
      HIP.y + Math.sin(t * 7.3) * 0.003 * clamp(speed / 10),
      HIP.z,
    );
    torso.rotation.set(
      (-blend.tuck * 0.2 + blend.foot * 0.05 - push * 0.011) * riding + breath - LEAN * upright,
      (blend.walk * 0.3 - blend.lean * 0.16 - away * (kicks ? 0.22 : 0.5)) * riding,
      (-blend.lean * 0.24 + away * (kicks ? 0.3 : -0.2) + Math.sin(t * 5.1) * 0.004 * clamp(speed / 12)) *
        riding,
    );
    const glance = Math.sin(t * 0.31) * (0.08 + upright * 0.5) * (1 - limp) * (1 - blend.visor);
    const steer = state.steer || 0;
    head.rotation.set(
      (blend.tuck * 0.2 + push * 0.01) * riding - breath + held.tilt * 0.34,
      (-blend.lean * 0.42 - steer * 0.25) * riding +
        glance +
        Math.max(state.lookBack || 0, blend.walk * 0.8) * 1.15,
      blend.lean * 0.8 * riding,
      'YXZ',
    );
    torso.updateMatrix();
    head.updateMatrix();
    flip.rotation.x = blend.visor * blend.visor * (3 - 2 * blend.visor) * 1.78;
    flip.scale.setScalar(1 + blend.visor * 0.035); // clears the shell on the way up
    planHold(state.gesture);
  }

  function poseLeg(i, side, state, limp, upright) {
    const { time: t, crash } = state;
    const step = i === 0 ? blend.foot : blend.walk;
    const eased = step * step * (3 - 2 * step);
    const hip = vec(side * 0.095 + blend.lean * 0.05 * (1 - upright), 0.935, 0.28);
    const foot3 = vec(side * 0.205, 0.377, 0.17).lerp(vec(side * 0.3, 0.098, 0.09), eased); // footpeg or ground
    foot3.y += Math.sin(eased * Math.PI) * 0.07;
    foot3.x += side * Math.sin(eased * Math.PI) * 0.06;
    let heel = 0;
    if (blend.walk > 0.01) {
      // pushing back: a planted foot moves forward under the rider, then swings behind again
      const cycle = ((state.walkPhase || 0) + i * 0.5) % 1;
      const planted = cycle < 0.55;
      const way = planted ? lerp(1, -1, cycle / 0.55) : -Math.cos(((cycle - 0.55) / 0.45) * Math.PI);
      const raised = planted ? 0 : Math.sin(((cycle - 0.55) / 0.45) * Math.PI);
      foot3.lerp(vec(side * 0.27, 0.115 + Math.abs(way) * 0.02 + raised * 0.1, 0.2 + way * 0.23), blend.walk);
      heel = (0.1 + Math.max(0, way) * 0.35 + raised * 0.2) * blend.walk;
    }
    const hit = crash || upright > 0.05 ? null : blow(state.gesture);
    const kicking = hit?.kind === 'kick' && hit.side === side ? hit : null;
    if (kicking)
      foot3
        .lerp(vec(side * 0.3, 0.74, 0.02), kicking.raise) // knee up, heel in
        .lerp(vec(side * 0.96, 0.84, -0.04), kicking.strike);
    const swing = Math.sin(upright * Math.PI) * (crash ? 0 : 1);
    foot3.lerp(vec(side * 0.12, 0.098, 0.29 + side * 0.05), upright);
    if (i === 1) foot3.add(vec(0, swing * 0.5, swing * 0.3)); // right leg goes over the seat
    if (limp) {
      const kick = Math.sin(t * 13 + i * 2) * 0.16 * Math.exp(-crash.time * 1.8);
      foot3.add(vec(side * 0.12 * limp, 0.05 * limp, kick));
    }
    const kneeOut = 0.3 + eased * 0.1 + clamp(side * blend.lean * 1.1, 0, 0.75);
    const pole = vec(side * lerp(kneeOut, 0.12, upright), 0.1 + (kicking ? kicking.raise * 1.2 : 0), -1);
    foot[i].position.copy(solveLimb(thigh[i], shin[i], hip, foot3, 0.43, 0.44, pole));
    // the left toe works the gear lever: under it to go up, on top of it to go down
    const toe = i === 0 ? blend.shift * 0.34 * (1 - eased) * (1 - upright) : 0;
    foot[i].rotation.set(
      -0.06 * (1 - eased) * (1 - upright) + toe - heel + (kicking ? kicking.strike * 0.9 : 0), // sole first
      -side * (0.12 + eased * 0.12 + (kicking ? kicking.strike * 0.7 : 0)),
      0,
      'YXZ',
    );
  }

  function poseArm(i, side, state, limp, upright) {
    const { time: t, crash, gesture } = state;
    const shoulder = vec(side * SHOULDER_WIDTH, 0.462 * Math.cos(LEAN), 0.462 * Math.sin(LEAN)).applyMatrix4(
      torso.matrix,
    );
    const onGrip = grip[i].clone().applyMatrix4(steer.matrix);
    const hanging = vec(side * 0.3, 0.9 + Math.sin(t * 1.7 + i) * 0.004, 0.24);
    let hand = onGrip.lerp(hanging, upright);
    const lift = i === 0 ? blend.hand : 0;
    const path = i === 0 && gesture && HAND_PATHS[gesture.name];
    if (path) {
      const spot = followPath(path, gesture.time, hand.clone(), t);
      poseArm.lastSpot = spot;
      hand = hand.lerp(spot, path.length > 1 ? 1 : lift);
    } else if (lift > 0.01 && poseArm.lastSpot) hand = hand.lerp(poseArm.lastSpot, lift);
    const hit = limp || upright > 0.05 ? null : blow(gesture);
    const swinging = hit?.kind === 'stick' && hit.side === side ? hit : null;
    if (swinging) {
      hand = hand
        .clone()
        .lerp(vec(side * 0.42, 1.78, 0.2), swinging.raise)
        .lerp(vec(side * 0.66, 1.2, -0.06), swinging.strike);
      const up = vec(side * 0.15, 1, 0.45).normalize();
      const out = vec(side, -0.12, -0.25).normalize();
      stick.position.copy(hand);
      stick.quaternion.setFromUnitVectors(vec(0, 1, 0), up.lerp(out, swinging.strike).normalize());
    }
    if (limp) {
      const flail = Math.sin(t * 12 + i * 3) * 0.2 * Math.exp(-crash.time * 1.8);
      hand.lerp(vec(side * 0.4 + flail * 0.4, 1.74 + flail, 0.2 + flail), limp);
    }
    upper[i].visible = fore[i].visible = !firstPerson;
    ownUpper[i].visible = ownFore[i].visible = firstPerson;
    if (firstPerson) {
      const { upper: upperLength, lower: lowerLength } = EYE_VIEW_ARM;
      const ownShoulder = vec(side * 0.25, 1.34, 0.46);
      const elbowOut = vec(side * 0.75, -1, 0.1);
      solveLimb(ownUpper[i], ownFore[i], ownShoulder, hand, upperLength, lowerLength, elbowOut);
    } else {
      const elbowOut = vec(side * 0.9, -0.75 + (held.on ? -0.5 : lift * 0.4), 0.35 + upright * 0.4);
      solveLimb(upper[i], fore[i], shoulder, hand, 0.285, 0.262, elbowOut);
    }

    const letGo = swinging || lift > 0.04 || upright > 0.05 || limp > 0.05;
    grips[i].visible = !letGo;
    if (swinging) stick.visible = swinging.raise > 0.15;
    openHands[i].visible = letGo && !(i === 0 && held.on);
    const arm = firstPerson ? ownFore[i] : fore[i];
    if (openHands[i].parent !== arm) arm.add(openHands[i]);
    openHands[i].position.y = firstPerson ? EYE_VIEW_ARM.lower - 0.262 : 0;
    return hand;
  }

  /** Put the closed hand, and what it holds, on the end of the left arm. */
  function holdProps(wrist, gesture) {
    holder.visible = held.on;
    if (!held.on) return;
    const { name, time } = gesture;
    cup.visible = name === 'chai';
    snack.visible = name === 'snack';
    holder.quaternion.setFromRotationMatrix(held.turn);
    holder.position.copy(WRIST).applyMatrix4(held.turn).negate().add(wrist);
    // the tea goes down with each sip
    const drunk = smooth(2.9, 3.4, time) * 0.4 + smooth(5.4, 6.0, time) * 0.6;
    const level = lerp(CUP.height / 2 - 0.009, -CUP.height / 2 + 0.004, drunk);
    tea.position.y = level;
    tea.scale.setScalar(lerp(0.86, 1, (level + CUP.height / 2) / CUP.height));
  }

  return {
    rider,
    torso,
    head,
    tails,
    grips,
    /** World position of the hot tea, or null. */
    showHands: (shown) => grips.forEach((hand) => (hand.visible = shown)),
    teaSpot: () => (holder.visible && cup.visible ? tea.getWorldPosition(vec()) : null),
    hide: (hidden) => {
      torso.visible = !hidden;
      firstPerson = hidden;
    },
    pose(dt, state) {
      const { crash, gesture } = state;
      approach('accel', state.motion.accel, dt, 6);
      approach('lean', state.footDown || firstPerson ? 0 : state.lean, dt, 6);
      approach('foot', state.footDown ? 1 : 0, dt, state.footDown ? 7 : 5);
      approach('walk', state.walking ? 1 : 0, dt, 8);
      approach('tuck', clamp((state.speed - 14) / 22), dt, 2);
      approach('hand', gesture && HAND_PATHS[gesture.name] ? 1 : 0, dt, 9);
      // the helmet opens before the hand arrives and closes once it has left
      const open = gesture && HOLDING[gesture.name];
      const opening = open && gesture.time > 0.35 && gesture.time < gesture.length - 1.2;
      blend.visor = clamp(blend.visor + (opening ? dt : -dt) / 0.5);
      const { shiftTimer, shiftWay } = state.motion;
      approach('shift', shiftTimer > 0 ? shiftWay : 0, dt, 22);
      const walk = dt / 0.9;
      blend.stand = clamp(blend.stand + (state.standing ? walk : -walk));

      let limp = 0;
      let upright = smooth(0, 1, blend.stand);
      if (crash) {
        limp = tumble(crash);
        upright = smooth(0, 0.25, crash.time);
        blend.stand = 0;
      } else standBeside(upright, state.lean);

      steer.updateMatrix();
      poseBody(state, limp, upright);
      let leftHand;
      stick.visible = false;
      SIDES.forEach((side, i) => {
        poseLeg(i, side, state, limp, upright);
        const hand = poseArm(i, side, state, limp, upright);
        if (i === 0) leftHand = hand;
      });
      // a thumb press for the horn and the light switch
      const pressing = gesture?.name === 'horn' || gesture?.name === 'lights';
      grips[0].children.forEach((part) => (part.rotation.x = pressing ? 0.12 : 0));
      phone.visible = gesture?.name === 'call' && gesture.time > 0.55 && gesture.time < 2.95;
      if (phone.visible) phone.position.copy(leftHand).add(vec(0.03, 0.05, -0.02));
      holdProps(leftHand, gesture);
    },
  };
}
