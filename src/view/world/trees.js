// Close-up trees: real branch and leaf shapes painted on cards around a trunk.
// Distant trees use the simple solid shapes in terrain.js.
import * as THREE from 'three';
import { canvasTex } from '../engine/gfx.js';
import { rng } from '../../model/world.js';

const SIZE = 512;
// texture layout: needles on the left half, leaves on the right, a solid strip at the bottom for bark
const NEEDLES = { u0: 0.01, u1: 0.49, v0: 0.1, v1: 0.99 };
const LEAVES = { u0: 0.51, u1: 0.99, v0: 0.1, v1: 0.99 };
const BARK_UV = [0.5, 0.03];
const CARD_BRIGHTNESS = 2.4; // the painted leaves are grey, so the colour on top has to be stronger

function drawNeedleBranch(ctx, R) {
  const [centre, top, bottom] = [SIZE * 0.25, 14, SIZE * 0.88];
  ctx.lineCap = 'round';
  ctx.strokeStyle = '#8a7a66';
  ctx.lineWidth = 7;
  ctx.beginPath();
  ctx.moveTo(centre, bottom);
  ctx.lineTo(centre, top + 20);
  ctx.stroke();
  // side twigs, longest near the trunk, each thick with needles
  for (let y = bottom - 6; y > top + 14; y -= 13) {
    const reach = 26 + (1 - (bottom - y) / (bottom - top)) ** 0.7 * 88;
    for (const side of [-1, 1]) {
      const length = reach * (0.75 + R() * 0.3);
      const tipX = centre + side * length;
      const tipY = y - length * 0.55;
      for (let i = 0; i < length / 1.5; i++) {
        const t = R();
        const x = centre + (tipX - centre) * t;
        const needleY = y + (tipY - y) * t;
        const light = 150 + R() * 105;
        ctx.strokeStyle = `rgb(${light},${light},${light * 0.94})`;
        ctx.lineWidth = 2.4 + R() * 1.6;
        const angle = Math.atan2(tipY - y, tipX - centre) + (R() - 0.5) * 2.2;
        const needle = 9 + R() * 10;
        ctx.beginPath();
        ctx.moveTo(x, needleY);
        ctx.lineTo(x + Math.cos(angle) * needle, needleY + Math.sin(angle) * needle);
        ctx.stroke();
      }
    }
  }
}

function drawLeafCluster(ctx, R) {
  const [centreX, centreY] = [SIZE * 0.75, SIZE * 0.46];
  for (let i = 0; i < 230; i++) {
    const angle = R() * Math.PI * 2;
    const distance = Math.sqrt(R()) * 98;
    const light = 130 + R() * 125;
    ctx.fillStyle = `rgb(${light},${light},${light * 0.92})`;
    ctx.save();
    ctx.translate(centreX + Math.cos(angle) * distance, centreY + Math.sin(angle) * distance * 1.9);
    ctx.rotate(R() * Math.PI);
    ctx.beginPath();
    ctx.ellipse(0, 0, 15 + R() * 8, 7 + R() * 4, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}

export function leafTexture() {
  const texture = canvasTex(SIZE, SIZE, (ctx) => {
    const R = rng(12);
    drawNeedleBranch(ctx, R);
    drawLeafCluster(ctx, R);
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, SIZE * 0.93, SIZE, SIZE * 0.07);
  });
  texture.anisotropy = 4;
  return texture;
}

/** Collects triangles with position, normal, colour and uv. */
class Mesher {
  constructor() {
    Object.assign(this, { position: [], normal: [], color: [], uv: [] });
  }
  vertex(point, normal, color, uv) {
    this.position.push(point.x, point.y, point.z);
    this.normal.push(normal.x, normal.y, normal.z);
    this.color.push(...color);
    this.uv.push(...uv);
  }
  /** corners: bottom left, bottom right, top right, top left. colours for bottom and top */
  quad(corners, normal, low, high, area) {
    const uvs = [
      [area.u0, area.v0],
      [area.u1, area.v0],
      [area.u1, area.v1],
      [area.u0, area.v1],
    ];
    for (const i of [0, 1, 2, 0, 2, 3]) this.vertex(corners[i], normal, i < 2 ? low : high, uvs[i]);
  }
  trunk(height, bottom, top, color) {
    const sides = 6;
    for (let i = 0; i < sides; i++) {
      const point = (step, radius, y) => {
        const angle = (step / sides) * Math.PI * 2;
        return new THREE.Vector3(Math.cos(angle) * radius, y, Math.sin(angle) * radius);
      };
      const corners = [
        point(i, bottom, -0.5),
        point(i, top, height),
        point(i + 1, top, height),
        point(i + 1, bottom, -0.5),
      ];
      const normal = corners[0].clone().setY(0).normalize();
      for (const corner of [0, 1, 2, 0, 2, 3]) this.vertex(corners[corner], normal, color, BARK_UV);
    }
  }
  geometry() {
    const result = new THREE.BufferGeometry();
    for (const [name, size] of [
      ['position', 3],
      ['normal', 3],
      ['color', 3],
      ['uv', 2],
    ])
      result.setAttribute(name, new THREE.Float32BufferAttribute(this[name], size));
    return result;
  }
}

/** Deodar: whorls of drooping needle branches, shorter towards the top. */
export function pineTree(seed, height = 9) {
  const R = rng(seed);
  const mesh = new Mesher();
  mesh.trunk(height * 0.96, 0.17, 0.03, [0.12, 0.08, 0.052]);
  const whorls = 13;
  for (let whorl = 0; whorl < whorls; whorl++) {
    const share = whorl / (whorls - 1);
    const y = height * (0.13 + 0.8 * share);
    const reach = height * 0.27 * (1 - share) ** 0.8 + 0.35;
    const branches = share > 0.8 ? 5 : 7;
    const start = R() * 6;
    for (let branch = 0; branch < branches; branch++) {
      const angle = start + (branch / branches) * Math.PI * 2 + (R() - 0.5) * 0.35;
      const length = reach * (0.8 + R() * 0.35);
      const outward = new THREE.Vector3(Math.cos(angle), 0, Math.sin(angle));
      const side = new THREE.Vector3(-outward.z, 0, outward.x).multiplyScalar(length * 0.42);
      const root = new THREE.Vector3(0, y + length * 0.12, 0);
      const tip = outward
        .clone()
        .multiplyScalar(length)
        .setY(y - length * (0.3 - share * 0.35));
      const shade = (0.75 + R() * 0.45) * CARD_BRIGHTNESS * 0.8;
      const inner = [0.028, 0.05, 0.022].map((point) => point * shade);
      const outer = [0.085, 0.14, 0.055].map((point) => point * shade);
      const normal = outward.clone().multiplyScalar(0.75).setY(0.68).normalize();
      // folded along the middle so the branch has thickness from every angle
      for (const s of [-1, 1]) {
        const edge = side
          .clone()
          .multiplyScalar(s)
          .setY(-length * 0.12);
        const half = s < 0 ? { ...NEEDLES, u1: 0.25 } : { ...NEEDLES, u0: 0.25 };
        const corners =
          s < 0
            ? [root.clone().add(edge), root, tip, tip.clone().add(edge)]
            : [root, root.clone().add(edge), tip.clone().add(edge), tip];
        mesh.quad(corners, normal, inner, outer, half);
      }
    }
  }
  // the leader at the top
  for (const turn of [0, Math.PI / 2]) {
    const side = new THREE.Vector3(Math.cos(turn), 0, Math.sin(turn)).multiplyScalar(0.3);
    const crownBase = new THREE.Vector3(0, height * 0.86, 0);
    const high = new THREE.Vector3(0, height * 1.05, 0);
    mesh.quad(
      [
        crownBase.clone().sub(side),
        crownBase.clone().add(side),
        high.clone().add(side),
        high.clone().sub(side),
      ],
      new THREE.Vector3(0, 1, 0),
      [0.04, 0.07, 0.03],
      [0.09, 0.15, 0.06],
      NEEDLES,
    );
  }
  return mesh.geometry();
}

/**
 * Leafy crown: clumps [x, y, z, radius, stretch] covered in leaf cards.
 * `detail` sets how many cards, dark and light are colours, trunk is [height, radius].
 */
export function leafyTree(clumps, seed, detail, dark, light, trunk) {
  const R = rng(seed);
  const mesh = new Mesher();
  if (trunk) mesh.trunk(trunk[0] + 0.8, trunk[1], trunk[1] * 0.45, [0.13, 0.095, 0.065]);
  const cards = detail > 1 ? 34 : 15;
  for (const [x, y, z, radius, stretch = 1] of clumps) {
    for (let i = 0; i < cards; i++) {
      // even spread over a sphere
      const up = 1 - (2 * (i + 0.5)) / cards;
      const around = i * 2.39996 + R();
      const flat = Math.sqrt(1 - up * up);
      const direction = new THREE.Vector3(Math.cos(around) * flat, up, Math.sin(around) * flat);
      const depth = radius * (0.55 + R() * 0.45);
      const centre = new THREE.Vector3(
        x + direction.x * depth,
        y + direction.y * depth * stretch,
        z + direction.z * depth,
      );
      const facing = direction
        .clone()
        .add(new THREE.Vector3(R() - 0.5, R() - 0.5, R() - 0.5).multiplyScalar(1.1))
        .normalize();
      const right = new THREE.Vector3(0, 1, 0).cross(facing).normalize();
      const above = facing.clone().cross(right);
      const roll = R() * 6.28;
      const size = radius * (0.52 + R() * 0.25);
      const across = right
        .clone()
        .multiplyScalar(Math.cos(roll))
        .addScaledVector(above, Math.sin(roll))
        .multiplyScalar(size);
      const upward = above
        .clone()
        .multiplyScalar(Math.cos(roll))
        .addScaledVector(right, -Math.sin(roll))
        .multiplyScalar(size);
      const lit = (0.5 + direction.y * 0.5) * (0.6 + (depth / radius) * 0.4);
      const shade = 0.75 + R() * 0.5;
      const color = dark.map(
        (point, corner) => (point + (light[corner] - point) * lit) * shade * CARD_BRIGHTNESS,
      );
      const normal = new THREE.Vector3(direction.x, direction.y * 0.7 + 0.35, direction.z).normalize();
      mesh.quad(
        [
          centre.clone().sub(across).sub(upward),
          centre.clone().add(across).sub(upward),
          centre.clone().add(across).add(upward),
          centre.clone().sub(across).add(upward),
        ],
        normal,
        color,
        color,
        LEAVES,
      );
    }
  }
  return mesh.geometry();
}
