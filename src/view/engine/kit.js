// Kit collects simple coloured shapes and builds them as one mesh per material
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { chamfer, thin } from '../vehicles/hard.js';
import { footprint } from '../world/solids.js';
import { BOARD_ROWS } from '../world/signs.js';

/** A flat patch of light on the ground. */
export const poolGeo = (width, depth, color, strength) => {
  const geometry = new THREE.PlaneGeometry(width, depth).rotateX(-Math.PI / 2);
  const glow = new THREE.Color(color).multiplyScalar(strength);
  geometry.setAttribute(
    'color',
    new THREE.Float32BufferAttribute(
      [0, 1, 2, 3].flatMap(() => [glow.r, glow.g, glow.b]),
      3,
    ),
  );
  return geometry;
};
/** A letter in front of a colour gives it a real surface: 'b#8a4f3a' is brick. Drawn by the wall material. */
const SURFACES = { b: 1, s: 2, p: 3, t: 4, w: 5, c: 6 }; // brick, stone, old plaster, tin, wood, stone chips
/** The plain colour, for paint that must match. */
export const paintOf = (color) =>
  new THREE.Color(typeof color === 'string' && color[1] === '#' ? color.slice(1) : color);
const SOFT = 0.07; // metres
const DUST = new THREE.Color(1.04, 1, 0.92);
/** Small all round, or a thin bar: a railing, the rib of a roof. */
function isSmall(geometry, limit) {
  geometry.computeBoundingBox();
  const { min, max } = geometry.boundingBox;
  const [, middle, longest] = [max.x - min.x, max.y - min.y, max.z - min.z].sort((a, b) => a - b);
  return longest < limit || (middle < THIN && longest < 1.3);
}
const THIN = 0.1; // metres
const SMALL_PIECE = 40; // metres, see Kit.piece
export class Kit {
  // accumulates primitives with vertex colours into one mesh
  constructor(bevel = 0.035) {
    this.b = {};
    this.bev = bevel;
    /** Without a bevel, only boxes at least this thick get softer edges: whole houses, walls and pillars. */
    this.softFrom = Infinity;
    /** 0-1: how far colours fade towards the grey of cement and dust. */
    this.fade = 0;
    /** Set to a list to write down what a bike can run into. solidKind: see KINDS in solids.js */
    this.solids = null;
    this.solidKind = 0;
    /** Long stretches are cut into pieces of this many metres, so that what you cannot see is not drawn. */
    this.piece = 0;
    /** Parts smaller than this many metres, and thin bars, go into meshes of their own, with userData.small set. See Road.update(). */
    this.smallBelow = 0;
    /** Corners closer together than this become one, see thin() in hard.js. */
    this.cell = 0;
  }
  add(source, color, matrix, glow = 0) {
    if (this.solids) footprint(this.solids, source, matrix, this.solidKind);
    const geometry = source.index ? source.toNonIndexed() : source.clone();
    geometry.deleteAttribute('uv');
    if (geometry.attributes.uv1) geometry.deleteAttribute('uv1');
    const tint = paintOf(color);
    const surface = (typeof color === 'string' && color[1] === '#' && SURFACES[color[0]]) || 0;
    if (this.fade && (!glow || glow === 'g')) {
      const light = tint.r * 0.3 + tint.g * 0.55 + tint.b * 0.15;
      tint.lerp(DUST.clone().multiplyScalar(light * 0.94), this.fade);
    }
    const count = geometry.attributes.position.count;
    const colors = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      colors[i * 3] = tint.r + surface * 2; // no colour is above 1, so the surface travels with the red
      colors[i * 3 + 1] = tint.g;
      colors[i * 3 + 2] = tint.b;
    }
    geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geometry.applyMatrix4(matrix);
    const bucket = glow === 1 ? 'e' : glow || 'g';
    (this.b[bucket] ||= []).push(geometry);
  }
  box(width, height, depth, color, base, x = 0, y = 0, z = 0, turnY = 0, glow = 0, turnX = 0, turnZ = 0) {
    const least = Math.min(width, height, depth);
    const cut = least > 0.09 && this.bev ? this.bev : least > this.softFrom ? SOFT : 0;
    if (cut)
      return this.add(
        chamfer(width, height, depth, cut),
        color,
        base
          .clone()
          .multiply(
            new THREE.Matrix4()
              .makeRotationFromEuler(new THREE.Euler(turnX, turnY, turnZ))
              .setPosition(x, y, z),
          ),
        glow,
      );
    this.add(
      Kit.B,
      color,
      base
        .clone()
        .multiply(
          new THREE.Matrix4().compose(
            new THREE.Vector3(x, y, z),
            new THREE.Quaternion().setFromEuler(new THREE.Euler(turnX, turnY, turnZ)),
            new THREE.Vector3(width, height, depth),
          ),
        ),
      glow,
    );
  }
  cyl(radius, height, color, base, x = 0, y = 0, z = 0, topRadius = radius, segments = 7, glow = 0) {
    this.add(
      new THREE.CylinderGeometry(topRadius, radius, height, segments),
      color,
      base.clone().multiply(new THREE.Matrix4().makeTranslation(x, y, z)),
      glow,
    );
  }
  sph(radius, color, base, x, y, z, scaleY = 1, scaleZ = 1, glow = 0) {
    this.add(
      Kit.S,
      color,
      base
        .clone()
        .multiply(
          new THREE.Matrix4().compose(
            new THREE.Vector3(x, y, z),
            new THREE.Quaternion(),
            new THREE.Vector3(radius, radius * scaleY, radius * scaleZ),
          ),
        ),
      glow,
    );
  }
  // soft additive light on the ground
  pool(base, x, y, z, width, depth, color, strength = 1) {
    const geometry = poolGeo(width, depth, color, strength).applyMatrix4(
      base.clone().multiply(new THREE.Matrix4().makeTranslation(x, y, z)),
    );
    (this.p ||= []).push(geometry);
  }
  // neon tube sign: 0-7 wide boards, 8-15 square blades
  sign(base, i, width, height, x, y, z, turnY = 0) {
    const geometry = new THREE.PlaneGeometry(width, height);
    const uvs = geometry.attributes.uv;
    const wide = i < 8;
    const left = wide ? (i % 2) * 0.5 : ((i - 8) % 4) * 0.25;
    const bottom = wide ? 1 - (Math.floor(i / 2) + 1) * 0.125 : 0.25 - Math.floor((i - 8) / 4) * 0.25;
    for (let k = 0; k < 4; k++)
      uvs.setXY(k, left + uvs.getX(k) * (wide ? 0.5 : 0.25), bottom + uvs.getY(k) * (wide ? 0.125 : 0.25));
    (this.s ||= []).push(
      geometry.applyMatrix4(
        base.clone().multiply(new THREE.Matrix4().makeRotationY(turnY).setPosition(x, y, z)),
      ),
    );
  }
  /** Painted shop board. i: which board, in the atlas made by boardAtlas(). */
  painted(base, i, width, height, x, y, z, turnY = 0) {
    const geometry = new THREE.PlaneGeometry(width, height);
    const uvs = geometry.attributes.uv;
    for (let k = 0; k < 4; k++)
      uvs.setXY(k, ((i % 4) + uvs.getX(k)) / 4, 1 - (Math.floor(i / 4) + 1 - uvs.getY(k)) / BOARD_ROWS);
    (this.t ||= []).push(
      geometry.applyMatrix4(
        base.clone().multiply(new THREE.Matrix4().makeRotationY(turnY).setPosition(x, y, z)),
      ),
    );
  }
  pieces(parts) {
    if (!this.piece || parts.length < 150) return [parts];
    const pieces = [];
    for (const part of parts) {
      const [x, , z] = part.attributes.position.array;
      (pieces[Math.floor(Math.hypot(x, z) / this.piece)] ||= []).push(part);
    }
    return pieces.filter(Boolean);
  }
  /** [[parts, small], ...] */
  bySize(parts) {
    if (!this.smallBelow) return [[parts, false]];
    const large = [];
    const small = [];
    for (const part of parts) {
      if (!isSmall(part, this.smallBelow)) large.push(part);
      else {
        const [x, , z] = part.attributes.position.array;
        (small[Math.floor(Math.hypot(x, z) / SMALL_PIECE)] ||= []).push(part);
      }
    }
    return [...(large.length ? [[large, false]] : []), ...small.filter(Boolean).map((some) => [some, true])];
  }
  build(...target) {
    for (const _ of this.buildSteps(...target)); // all at once
  }
  /** The same in small steps, so a big chunk can be spread over several frames. */
  *buildSteps(group, solid, glow, materials = {}) {
    if (this.t) {
      const mesh = new THREE.Mesh(mergeGeometries(this.t), materials.b);
      mesh.receiveShadow = true;
      group.add(mesh);
    }
    if (this.p) {
      const mesh = new THREE.Mesh(mergeGeometries(this.p), materials.p);
      mesh.renderOrder = 3;
      group.add(mesh);
    }
    if (this.s) {
      const mesh = new THREE.Mesh(mergeGeometries(this.s), materials.s);
      mesh.renderOrder = 4;
      group.add(mesh);
    }
    for (const [bucket, parts] of Object.entries(this.b)) {
      for (const [piece, small] of this.pieces(parts).flatMap((piece) => this.bySize(piece))) {
        yield;
        const merged = mergeGeometries(piece);
        const mesh = new THREE.Mesh(
          this.cell ? thin(merged, this.cell) : merged,
          bucket === 'g' ? solid : bucket === 'e' ? glow : materials[bucket] || solid,
        );
        mesh.castShadow = !['e', 'n', 'h'].includes(bucket);
        mesh.receiveShadow = true;
        mesh.userData.small = small;
        group.add(mesh);
      }
    }
  }
}
Kit.B = new THREE.BoxGeometry(1, 1, 1);
Kit.S = new THREE.SphereGeometry(1, 9, 7);
