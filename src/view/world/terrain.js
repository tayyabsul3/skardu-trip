import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { patch } from '../engine/gfx.js';
import { rng } from '../../model/world.js';
import { leafTexture, pineTree, leafyTree } from './trees.js';
import TerrainWorker from './worker.js?worker';

const CELLS = 32;
const LEAF = 96;
const LEVELS = 8;
const HORIZON = 11000; // how far away mountains are still drawn
export function groundMaterial() {
  return patch(new THREE.MeshStandardMaterial({ roughness: 1 }), {
    key: 'ground',
    vPars: 'attribute vec4 aux; varying vec4 vA; varying vec3 vL; varying vec3 vWN;',
    vert: 'vA = aux; vL = position; vWN = normal;',
    fPars: /* glsl */ `
    varying vec4 vA; varying vec3 vL; varying vec3 vWN; precision highp sampler2DArray; uniform sampler2DArray uGround, uGroundN; vec3 gN; float gR;
    vec4 G(vec2 p, float l){ return texture(uGround, vec3(p, l)); }
    #ifdef LITE
    const bool FULL = false;
    #else
    const bool FULL = true;
    #endif
    vec3 Nm(vec2 p, float l){ return texture(uGroundN, vec3(p, l)).xyz * 2. - 1.; }`,
    frag: {
      map_fragment: /* glsl */ `
      { vec3 n = normalize(vWN); float dist = length(vWP - cameraPosition), nearF = 1. - smoothstep(60., 420., dist);
        vec4 nz = texture2D(uNoise, vWP.xz / 1100.), nz2 = texture2D(uNoise, vWP.xz / 83.), nz3 = texture2D(uNoise, vL.xz / 24.);
        float el = vWP.y / uHeights, ar = vA.x, slope = 1. - n.y;
        // --- layers
        vec4 g1 = G(vL.xz / 6., 0.), g2 = G(vL.xz / 32., 0.), s1 = G(vL.xz / 2.4, 1.), s2 = G(vL.xz / 16., 1.);
        vec3 bl = pow(abs(n), vec3(5.)); bl /= bl.x + bl.y + bl.z; float ry = vWP.y;
        vec2 px = vec2(vL.z, ry), pz = vec2(vL.x, ry);
        vec2 steep = bl.x > bl.z ? px : pz; if (!FULL) bl = bl.x > bl.z ? vec3(1., 0., 0.) : vec3(0., 0., 1.); // one side instead of three
        vec4 r1, r2;
        if (FULL) { r1 = G(px / 12., 2.) * bl.x + G(pz / 12., 2.) * bl.z + G(vL.xz / 12., 2.) * bl.y; r2 = G(px / 96., 2.) * bl.x + G(pz / 96., 2.) * bl.z + G(vL.xz / 96., 2.) * bl.y; }
        else { r1 = G(steep / 12., 2.); r2 = G(steep / 96., 2.); }
        // --- palette: humid Kaghan greens -> alpine meadow -> Karakoram desert
        float hi = smoothstep(2300., 3600., el);
        vec3 grass = mix(vec3(.085,.12,.036), vec3(.135,.155,.058), nz.r); grass = mix(grass, vec3(.165,.165,.075), hi * .75);
        grass = mix(grass, vec3(.3,.2,.06), uAutumn * (.35 + .5 * nz2.g)); grass = mix(grass, vec3(.25,.21,.11), smoothstep(.5,.72, nz2.r) * .55);
        vec3 dirt = mix(vec3(.26,.195,.12), vec3(.36,.29,.2), nz.g); vec3 sand = mix(vec3(.4,.33,.235), vec3(.3,.25,.19), nz.b);
        float alp = smoothstep(2900., 3700., el); sand = mix(sand, vec3(.24,.225,.2) * (.8 + nz2.g * .5), alp * .8); float veg = 1. - smoothstep(.18, .55, ar + (nz2.g - .5) * .35 - alp * .34 * smoothstep(4700., 4100., el));
        vec3 forest = vec3(.028,.05,.02) * (.7 + nz3.g * .8);
        vec3 ground = mix(mix(dirt, sand, ar), grass, veg * smoothstep(.62, .3, slope + (nz2.r - .5) * .4)) * mix(g2.rgb, g1.rgb, .5 * nearF + .15) * 1.5;
        ground = mix(ground, dirt * mix(g2.rgb, g1.rgb, .5 * nearF) * 1.3, smoothstep(.85, .97, uGrit) * .8); // bare city ground
        // farmland on gentle green ground: a patchwork of small plots with raised borders
        float farm = veg * smoothstep(.07, .03, slope) * smoothstep(2500., 2100., el) * smoothstep(.42, .5, nz.g) * (1. - vA.y) * (1. - vA.z) * (1. - smoothstep(.85, .97, uGrit));
        if (farm > .01) { vec2 q = mat2(.89, .46, -.46, .89) * vWP.xz / vec2(31., 19.); q.x += floor(q.y) * .37; vec2 id = floor(q), e = abs(fract(q) - .5);
          float h = fract(sin(dot(id, vec2(127.1, 311.7))) * 43758.5), rows = .86 + .14 * sin(q.y * 150.) * nearF;
          vec3 plot = h < .3 ? vec3(.3,.25,.09) : h < .55 ? vec3(.09,.15,.035) : h < .8 ? vec3(.14,.2,.05) : vec3(.2,.145,.085);
          plot = mix(plot, vec3(.3,.23,.1), uAutumn * .5) * rows * (.75 + g2.g * .6) * 1.25; plot = mix(plot, vec3(.12,.13,.06), smoothstep(.465, .485, max(e.x, e.y)));
          ground = mix(ground, plot, farm * .85); }
        float fz = veg * smoothstep(850., 1500., el) * (1. - smoothstep(3050., 3450., el)) * smoothstep(.42,.58, nz.r * .55 + nz2.r * .45 + .06) * smoothstep(350., 1100., dist);
        ground = mix(ground, forest, fz * .85);
        float strata = texture2D(uNoise, vec2(vWP.y / 105. + nz.r * .7, nz.g * .4 + vWP.x / 2600.)).r;
        vec3 rk = mix(vec3(.2,.185,.165), vec3(.335,.27,.2), smoothstep(.3,.7, strata)); rk = mix(rk, vec3(.17,.165,.17), smoothstep(.45,.7, nz.b) * .7); rk = mix(rk * vec3(.75,.8,.75), rk, .35 + ar * .65);
        vec3 rock = rk * mix(r2.rgb, r1.rgb, .5 * nearF + .12) * 1.75;
        vec3 scree = mix(rk, sand, .45) * mix(s2.rgb, s1.rgb, .55 * nearF + .15) * 1.75;
        float kS = smoothstep(.12, .3, slope + (nz2.b - .55) * .3 + ar * .06 * (1. - alp)) * mix(.55, 1., ar), kR = smoothstep(.3, .47, slope + (r2.a - .5) * .32 + (nz2.r - .5) * .16);
        float hG = 1.; vec3 c = mix(ground, scree, kS); c = mix(c, rock, kR);
        c = mix(c, mix(dirt * 1.05, sand, .5) * s1.rgb * 1.6, vA.y * .85);                       // road shoulder
        float shore = vA.z * (1. - kR * .5); c = mix(c, vec3(.36,.35,.33) * s1.rgb * 1.6, shore * .9);   // river cobbles
        // --- snow: altitude + fresh snowfall, sheds off cliffs
        float hgt = mix(mix(g1.a, s1.a, kS), r1.a, kR);
        float sn = smoothstep(-55., 60., (vWP.y - uSnowLine) * .28 / uHeights + (nz2.r - .5) * 90. + (nz.r - .5) * 120. + n.z * -34.);
        sn = max(sn, uSnow * 1.25 - (1. - uSnow) * nz2.g * .6 - vA.y * .06); sn *= smoothstep(.62, .33, slope + (r2.a - .5) * .3) ; sn = clamp(sn * 1.35 - hgt * .4 * nearF, 0., 1.);
        c = mix(c, vec3(.8,.84,.9) * (.93 + .07 * nz3.r), sn);
        float wet = uWet * (1. - sn); c *= 1. - wet * .42; c *= mix(vec3(.6,.62,.68), vec3(1.), smoothstep(.35, 1., vA.w)); 
        c = mix(c, vec3(dot(c, vec3(.3,.55,.15))) * vec3(.74,.7,.64), uGrit * .7); diffuseColor.rgb = c; gR = mix(mix(.95, .82, kR), .6, sn * .6); gR = mix(gR, .38, wet * (1. - hgt) * .9);
        // --- normals
        vec3 a = mix(Nm(vL.xz / 6., 0.), Nm(vL.xz / 2.4, 1.), max(kS, max(vA.y, shore))), b = Nm(vL.xz / 32., 2.) * .7;
        vec3 gn = vec3(a.x * nearF + b.x * .8, 0., a.y * nearF + b.y * .8);
        if (!FULL) { vec3 far = Nm(steep / 96., 2.) * 1.5; gN = normalize(n + mix(gn * .75, (bl.x > .5 ? vec3(0., far.y, far.x) : vec3(far.x, far.y, 0.)) * .95, kR) * (1. - sn * .75)); }
        else {
        vec3 x1 = Nm(px / 12., 2.), z1 = Nm(pz / 12., 2.), x2 = Nm(px / 96., 2.), z2 = Nm(pz / 96., 2.);
        vec3 rn = (vec3(0., x1.y, x1.x) * nearF + vec3(0., x2.y, x2.x) * 1.5) * bl.x + (vec3(z1.x, z1.y, 0.) * nearF + vec3(z2.x, z2.y, 0.) * 1.5) * bl.z;
        gN = normalize(n + mix(gn * .75, rn * .95, kR) * (1. - sn * .75)); } }`,
      roughnessmap_fragment: 'roughnessFactor = gR;',
      normal_fragment_maps: 'normal = normalize((viewMatrix * vec4(gN, 0.)).xyz);',
    },
  });
}

function conifer(seed, layers, sides, HEIGHT = 9) {
  // drooping deodar/pine tiers with ragged skirts
  const R = rng(seed);
  const positions = [];
  const normals = [];
  const colors = [];
  const triangle = (a, b, c, colorA, colorB, colorC) => {
    for (const point of [a, b, c]) {
      positions.push(...point);
      const length = Math.hypot(point[0], point[2]) || 1;
      const normal = new THREE.Vector3(
        (point[0] / length) * 0.8,
        0.65,
        (point[2] / length) * 0.8,
      ).normalize();
      normals.push(normal.x, normal.y, normal.z);
    }
    colors.push(...colorA, ...colorB, ...colorC);
  };
  const bark = [0.14, 0.085, 0.05];
  for (let i = 0; i < 5; i++) {
    const angle = (i / 5) * 6.283;
    const nextAngle = ((i + 1) / 5) * 6.283;
    const trunkRadius = 0.17;
    const t = 0.06;
    const y = HEIGHT * 0.55;
    const corners = [
      [Math.cos(angle) * trunkRadius, -0.6, Math.sin(angle) * trunkRadius],
      [Math.cos(nextAngle) * trunkRadius, -0.6, Math.sin(nextAngle) * trunkRadius],
      [Math.cos(angle) * t, y, Math.sin(angle) * t],
      [Math.cos(nextAngle) * t, y, Math.sin(nextAngle) * t],
    ];
    triangle(corners[0], corners[2], corners[1], bark, bark, bark);
    triangle(corners[1], corners[2], corners[3], bark, bark, bark);
  }
  for (let layer = 0; layer < layers; layer++) {
    const share = layer / layers;
    const baseY = HEIGHT * (0.16 + 0.84 * share);
    const top = Math.min(HEIGHT * 1.02, baseY + HEIGHT * (0.34 - share * 0.1));
    const layerRadius = HEIGHT * 0.235 * Math.pow(1 - share, 0.85) + 0.12;
    const turn = R() * 6;
    for (let i = 0; i < sides; i++) {
      const angle = turn + (i / sides) * 6.283;
      const nextAngle = turn + ((i + 1) / sides) * 6.283;
      const middle = (angle + nextAngle) / 2;
      const tipRadius = layerRadius * (0.85 + R() * 0.35);
      const innerRadius = layerRadius * 0.5;
      const t = 0.75 + R() * 0.5;
      const tip = [Math.cos(middle) * tipRadius, baseY - layerRadius * 0.22, Math.sin(middle) * tipRadius];
      const left = [Math.cos(angle) * innerRadius, baseY + layerRadius * 0.2, Math.sin(angle) * innerRadius];
      const right = [
        Math.cos(nextAngle) * innerRadius,
        baseY + layerRadius * 0.2,
        Math.sin(nextAngle) * innerRadius,
      ];
      const peak = [0, top, 0];
      const dark = [0.02 * t, 0.04 * t, 0.018 * t];
      const light = [0.075 * t, 0.125 * t, 0.045 * t];
      const mid = [0.045 * t, 0.08 * t, 0.03 * t];
      triangle(peak, right, left, dark, mid, mid);
      triangle(left, right, tip, mid, mid, light);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  return geometry;
}
export function blob(list, seed, detail, darkColor, lightColor, trunk) {
  // clumped leafy masses
  const parts = [];
  for (const [x, y, z, radius, scaleY = 1] of list) {
    const geometry = new THREE.IcosahedronGeometry(radius, detail).toNonIndexed();
    const points = geometry.attributes.position;
    const colors = [];
    const normals = [];
    for (let i = 0; i < points.count; i++) {
      const vertex = new THREE.Vector3().fromBufferAttribute(points, i);
      const bulge =
        1 +
        0.28 *
          Math.sin((vertex.x * 7.1) / radius + seed + (vertex.y * 5.3) / radius) *
          Math.cos((vertex.z * 6.7) / radius + (vertex.y * 3.1) / radius);
      const direction = vertex.clone().normalize();
      vertex.multiplyScalar(bulge);
      vertex.y *= scaleY;
      points.setXYZ(i, vertex.x + x, vertex.y + y, vertex.z + z);
      const t = 0.5 + direction.y * 0.5;
      const shade = 0.7 + 0.5 * Math.abs(Math.sin(vertex.x * 31 + vertex.z * 17 + vertex.y * 23));
      colors.push(...[0, 1, 2].map((j) => (darkColor[j] + (lightColor[j] - darkColor[j]) * t) * shade));
      normals.push(direction.x, direction.y * 0.7 + 0.35, direction.z);
    }
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
    geometry.deleteAttribute('uv');
    parts.push(geometry);
  }
  if (trunk) {
    const trunkGeometry = new THREE.CylinderGeometry(
      trunk[1] * 0.6,
      trunk[1],
      trunk[0],
      5,
      1,
      true,
    ).toNonIndexed();
    trunkGeometry.translate(0, trunk[0] / 2 - 0.4, 0);
    trunkGeometry.deleteAttribute('uv');
    trunkGeometry.setAttribute(
      'color',
      new THREE.Float32BufferAttribute(
        new Array(trunkGeometry.attributes.position.count).fill([0.13, 0.095, 0.065]).flat(),
        3,
      ),
    );
    parts.push(trunkGeometry);
  }
  return mergeGeometries(parts);
}
function tuft() {
  const R = rng(8);
  const positions = [];
  const normals = [];
  const colors = [];
  for (let i = 0; i < 11; i++) {
    const angle = R() * 6.28;
    const distance = R() * 0.32;
    const x = Math.cos(angle) * distance;
    const z = Math.sin(angle) * distance;
    const height = 0.22 + R() * 0.36;
    const facing = R() * 6.28;
    const halfWidth = 0.022 + R() * 0.02;
    const leanX = Math.cos(angle) * height * 0.5;
    const leanZ = Math.sin(angle) * height * 0.5;
    const sideX = Math.cos(facing) * halfWidth;
    const sideZ = Math.sin(facing) * halfWidth;
    const t = 0.8 + R() * 0.5;
    positions.push(x - sideX, -0.05, z - sideZ, x + sideX, -0.05, z + sideZ, x + leanX, height, z + leanZ);
    normals.push(0, 1, 0, 0, 1, 0, 0, 1, 0);
    colors.push(0.07 * t, 0.095 * t, 0.028 * t, 0.07 * t, 0.095 * t, 0.028 * t, 0.27 * t, 0.29 * t, 0.1 * t);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  return geometry;
}
function rockGeo(seed) {
  const geometry = new THREE.IcosahedronGeometry(1, 2).toNonIndexed();
  const points = geometry.attributes.position;
  for (let i = 0; i < points.count; i++) {
    const vertex = new THREE.Vector3().fromBufferAttribute(points, i);
    const bulge =
      0.8 +
      0.22 * Math.sin(vertex.x * 3.3 + seed) * Math.cos(vertex.y * 2.9 + seed * 2) +
      0.12 * Math.sin(vertex.z * 6.1 + vertex.x * 4.7);
    vertex.multiplyScalar(bulge);
    vertex.y *= 0.72;
    if (vertex.x > 0.62) vertex.x = 0.62;
    if (vertex.z < -0.7) vertex.z = -0.7;
    points.setXYZ(i, vertex.x, vertex.y, vertex.z);
  }
  geometry.deleteAttribute('uv');
  geometry.computeVertexNormals();
  geometry.setAttribute(
    'color',
    new THREE.Float32BufferAttribute(new Float32Array(points.count * 3).fill(1), 3),
  );
  return geometry;
}

export class Terrain {
  constructor(scene, route, quality, world) {
    this.scene = scene;
    this.q = quality;
    this.chunks = new Map();
    this.pend = new Map();
    this.cells = new Map();
    this.mat = groundMaterial();
    this.ready = 0;
    this.err = null;
    this.busy = 0;
    const indices = [];
    const ROW = CELLS + 1;
    for (let j = 0; j < CELLS; j++)
      for (let i = 0; i < CELLS; i++) {
        const corner = j * ROW + i;
        indices.push(corner, corner + ROW, corner + 1, corner + 1, corner + ROW, corner + ROW + 1);
      }
    const skirtStart = ROW * ROW;
    const edges = [(i) => i, (i) => CELLS * ROW + i, (i) => i * ROW, (i) => i * ROW + CELLS];
    edges.forEach((vertexOn, edge) => {
      for (let i = 0; i < CELLS; i++) {
        const vertexA = vertexOn(i);
        const vertexB = vertexOn(i + 1);
        const skirtA = skirtStart + edge * ROW + i;
        const skirtB = skirtA + 1;
        if (edge === 0 || edge === 3) indices.push(vertexA, vertexB, skirtA, vertexB, skirtB, skirtA);
        else indices.push(vertexA, skirtA, vertexB, vertexB, skirtA, skirtB);
      }
    });
    this.index = new THREE.BufferAttribute(new Uint16Array(indices), 1);
    this.workers = [0, 1, 2].map(() => {
      const worker = new TerrainWorker();
      worker.load = 0;
      worker.onmessage = ({ data }) => this.msg(worker, data);
      worker.onerror = (event) =>
        (this.err ||= event.message || 'A part of the game could not be downloaded.');
      worker.postMessage({
        t: 'init',
        route,
        flat: world.flat,
        pad: world.pad,
        roadHeights: world.r.h,
        base: new URL('./data/', document.baseURI).href,
      });
      return worker;
    });
    this.makeScatter();
  }
  msg(worker, message) {
    if (message.t === 'ready') return void this.ready++;
    if (message.t === 'error') return void (this.err = message.msg);
    worker.load--;
    if (message.t === 'chunk') {
      const request = this.pend.get(message.id);
      this.pend.delete(message.id);
      if (!request) return;
      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute('position', new THREE.BufferAttribute(message.pos, 3));
      geometry.setAttribute('normal', new THREE.BufferAttribute(message.nor, 3));
      geometry.setAttribute('aux', new THREE.BufferAttribute(message.aux, 4));
      geometry.setIndex(this.index);
      geometry.boundingSphere = new THREE.Sphere(
        new THREE.Vector3(request.size / 2, (message.mn + message.mx) / 2, request.size / 2),
        Math.hypot(request.size * 0.71, (message.mx - message.mn) / 2),
      );
      const chunk = new THREE.Mesh(geometry, this.mat);
      chunk.position.set(request.x, 0, request.z);
      chunk.receiveShadow = request.size <= 192;
      chunk.visible = false;
      chunk.matrixAutoUpdate = false;
      chunk.updateMatrix();
      this.scene.add(chunk);
      this.chunks.set(message.id, {
        me: chunk,
        size: request.size,
        x: request.x,
        z: request.z,
        used: this.frame,
      });
    } else if (message.t === 'grass') {
      const patch = this.gc.get(message.id);
      if (patch) {
        patch.f = message.f;
        this.gd = true;
      }
    } else if (message.t === 'cell') {
      const scatterCell = this.cells.get(message.id);
      if (scatterCell) {
        scatterCell.f = message.f;
        this.dirty = true;
      }
    }
  }
  send(message) {
    const worker = this.workers.reduce((a, b) => (b.load < a.load ? b : a));
    worker.load++;
    worker.postMessage(message);
  }
  makeScatter() {
    const sway = (amount) => `{ vec3 ip = vec3(0.); 
      #ifdef USE_INSTANCING
        ip = instanceMatrix[3].xyz;
      #endif
      float b = max(position.y, 0.); float w = uWind * (sin(uTime * 1.7 + ip.x * .21 + ip.z * .13) + .5 * sin(uTime * 4.1 + ip.x + position.y)) * b * b * ${amount}; transformed.x += w; transformed.z += w * .6; }`;
    const leaves = leafTexture();
    const leaf = (amount, snow, autumn, map = null) =>
      patch(
        new THREE.MeshStandardMaterial({
          map,
          alphaTest: map ? 0.35 : 0,
          vertexColors: true,
          roughness: 0.9,
          side: THREE.DoubleSide,
          envMapIntensity: 0.9,
        }),
        {
          key: 'leaf' + amount + snow + autumn + !!map,
          vPars: 'varying float vUp;',
          vert: sway(amount) + 'vUp = normal.y;',
          fPars: 'varying float vUp;',
          frag: {
            color_fragment: `${autumn ? 'diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.5,.27,.05) * (.35 + diffuseColor.g * 5.), uAutumn * .92);' : ''} diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.78,.82,.88), clamp(max(uSnow, smoothstep(-30., 60., vWP.y - uSnowLine)) * smoothstep(.2, .8, vUp) * ${snow}, 0., 1.)); diffuseColor.rgb *= 1. - uWet * .25;`,
            normal_fragment_begin: 'normal = normalize(vNormal);',
            emissivemap_fragment:
              'totalEmissiveRadiance += diffuseColor.rgb * uSunCol * vSun * pow(max(dot(normalize(vWP - cameraPosition), uSunDir), 0.), 4.) * .5;',
          },
        },
      );
    const rockM = patch(new THREE.MeshStandardMaterial({ roughness: 0.92, vertexColors: true }), {
      key: 'rock',
      frag: {
        color_fragment:
          'vec4 rz = texture2D(uNoise, vWP.xz * .21 + vWP.y * .17), rz2 = texture2D(uNoise, vWP.zy * 1.1); diffuseColor.rgb *= mix(vec3(.17,.155,.14), vec3(.36,.31,.25), rz.r) * (.55 + rz2.b * .8); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.8,.84,.9), clamp(uSnow + smoothstep(-10., 60., vWP.y - uSnowLine), 0., 1.) * .8 * smoothstep(.4, .8, (vec4(vNormal, 0.) * viewMatrix).y)); diffuseColor.rgb *= 1. - uWet * .4;',
        roughnessmap_fragment: 'roughnessFactor = mix(.92, .35, uWet);',
      },
    });
    const GRASS_DARK = [0.03, 0.055, 0.018];
    const GRASS_LIGHT = [0.12, 0.17, 0.05];
    const POPLAR_DARK = [0.05, 0.08, 0.025];
    const POPLAR_LIGHT = [0.17, 0.21, 0.07];
    const spec = [
      [
        [pineTree(3), leaf(0.0022, '.85', 0, leaves)],
        [conifer(3, 4, 5), leaf(0.0022, '.85', 0)],
      ],
      [
        [
          leafyTree(
            [
              [0, 2.6, 0, 0.55, 1.8],
              [0.18, 3.6, 0.1, 0.6, 1.9],
              [-0.16, 4.5, -0.1, 0.6, 1.9],
              [0.12, 5.5, -0.12, 0.54, 2],
              [-0.08, 6.5, 0.1, 0.46, 2],
              [0.05, 7.5, 0, 0.36, 2.1],
              [0, 8.5, 0, 0.22, 2.4],
            ],
            4,
            2,
            POPLAR_DARK,
            POPLAR_LIGHT,
            [3, 0.13],
          ),
          leaf(0.0035, '.4', 1, leaves),
        ],
        [blob([[0, 5.4, 0, 0.8, 4.4]], 4, 1, POPLAR_DARK, POPLAR_LIGHT), leaf(0.0035, '.4', 1)],
      ],
      [
        [
          leafyTree(
            [
              [0, 4.2, 0, 1.8, 0.85],
              [1.4, 3.5, 0.4, 1.25],
              [-1.2, 3.7, -0.6, 1.35],
              [0.2, 3.4, 1.4, 1.15],
              [-0.2, 5.3, -0.3, 1.2],
            ],
            9,
            2,
            GRASS_DARK,
            GRASS_LIGHT,
            [3.6, 0.2],
          ),
          leaf(0.003, '.5', 1, leaves),
        ],
        [blob([[0, 4, 0, 2.3, 0.85]], 9, 1, GRASS_DARK, GRASS_LIGHT, [3, 0.2]), leaf(0.003, '.5', 1)],
      ],
      [
        [
          leafyTree(
            [
              [0, 0.3, 0, 0.62, 0.75],
              [0.5, 0.2, 0.2, 0.42, 0.8],
              [-0.3, 0.2, 0.4, 0.45, 0.8],
            ],
            2,
            1,
            [0.06, 0.075, 0.03],
            [0.21, 0.21, 0.1],
          ),
          leaf(0.03, '.8', 1, leaves),
        ],
        null,
      ],
      [
        [rockGeo(1.3), rockM],
        [rockGeo(1.3), rockM],
      ],
    ];
    this.grass = new THREE.InstancedMesh(tuft(), leaf(0.16, '.9', 1), 11000);
    this.grass.count = 0;
    this.grass.frustumCulled = false;
    this.grass.receiveShadow = true;
    this.scene.add(this.grass);
    this.gc = new Map();
    const capacity = [
      [2600, 14000],
      [700, 5000],
      [700, 5000],
      [2600, 1],
      [1500, 9000],
    ];
    this.inst = spec.map((l, t) =>
      l.map((shape, level) => {
        if (!shape) return null;
        const instances = new THREE.InstancedMesh(shape[0], shape[1], capacity[t][level]);
        instances.count = 0;
        instances.frustumCulled = false;
        instances.castShadow = level === 0;
        instances.receiveShadow = level === 0;
        this.scene.add(instances);
        return instances;
      }),
    );
  }
  rebuildScatter(x, z) {
    const counts = this.inst.map(() => [0, 0]);
    const near = this.q.lite ? 65 : 150;
    const nearSquared = near * near;
    const view = this.vw;
    for (const cell of this.cells.values()) {
      if (!cell.f) continue;
      const items = cell.f;
      for (let i = 0; i < items.length; i += 7) {
        const t = items[i];
        const dx = items[i + 1] - x;
        const dz = items[i + 3] - z;
        const distanceSquared = dx * dx + dz * dz;
        const lod = distanceSquared < nearSquared ? 0 : 1;
        const instances = this.inst[t][lod];
        if (
          distanceSquared > 4900 &&
          view &&
          dx * view.x + dz * view.z < Math.sqrt(distanceSquared) * view.c - 12
        )
          continue;
        if (!instances || (t === 4 && lod && items[i + 4] < 0.7)) continue;
        const index = counts[t][lod];
        if (index >= instances.instanceMatrix.count) continue;
        const matrices = instances.instanceMatrix.array;
        const start = index * 16;
        const scale = items[i + 4];
        const cos = Math.cos(items[i + 5]) * scale;
        const sin = Math.sin(items[i + 5]) * scale;
        const scaleY = scale * (0.85 + items[i + 6] * 0.35);
        matrices[start] = cos;
        matrices[start + 1] = 0;
        matrices[start + 2] = -sin;
        matrices[start + 3] = 0;
        matrices[start + 4] = 0;
        matrices[start + 5] = scaleY;
        matrices[start + 6] = 0;
        matrices[start + 7] = 0;
        matrices[start + 8] = sin;
        matrices[start + 9] = 0;
        matrices[start + 10] = cos;
        matrices[start + 11] = 0;
        matrices[start + 12] = items[i + 1];
        matrices[start + 13] = items[i + 2];
        matrices[start + 14] = items[i + 3];
        matrices[start + 15] = 1;
        counts[t][lod]++;
      }
    }
    this.inst.forEach((levels, t) =>
      levels.forEach((instances, level) => {
        if (instances) {
          instances.count = counts[t][level];
          instances.instanceMatrix.clearUpdateRanges();
          instances.instanceMatrix.addUpdateRange(0, instances.count * 16);
          instances.instanceMatrix.needsUpdate = true;
        }
      }),
    );
  }
  /** The tree trunk or boulder touching this point, or null. */
  plantAt(x, z, reach) {
    const size = 192;
    const plants = this.cells.get(`${Math.floor(x / size)},${Math.floor(z / size)}`)?.f;
    if (!plants) return null;
    for (let i = 0; i < plants.length; i += 7) {
      const type = plants[i];
      const scale = plants[i + 4];
      if (type === 3 || (type === 4 && scale < 0.45)) continue;
      const radius = (type === 4 ? scale * 0.75 : scale * 0.2) + reach;
      if (Math.abs(plants[i + 1] - x) > radius || Math.abs(plants[i + 3] - z) > radius) continue;
      const [awayX, awayZ] = [x - plants[i + 1], z - plants[i + 3]];
      const away = Math.hypot(awayX, awayZ) || 0.01;
      const by = radius - away;
      if (by > 0)
        return { kind: type === 4 ? 'rock' : 'tree', by, x: (awayX / away) * by, z: (awayZ / away) * by };
    }
    return null;
  }

  update(position, camera) {
    this.frame = (this.frame || 0) + 1;
    // plants outside the view cone are skipped; the cone is wider than the lens so quick turns do not show gaps
    if (camera) {
      const elements = camera.matrixWorld.elements;
      const length = Math.hypot(elements[8], elements[10]) || 1;
      const x = -elements[8] / length;
      const z = -elements[10] / length;
      const halfAngle =
        Math.atan(Math.tan((camera.fov * Math.PI) / 360) * Math.hypot(1, camera.aspect)) + 0.42;
      const coneCos = length < 0.6 ? -2 : Math.cos(Math.min(3.1, halfAngle));
      if (!this.vw || x * this.vw.x + z * this.vw.z < 0.985 || Math.abs(coneCos - this.vw.c) > 0.06) {
        this.vw = { x, z, c: coneCos };
        this.gd = this.turn = true;
      }
    }
    if (this.ready < 3) return;
    // quadtree select. A parent stays on screen until all four children exist.
    const want = [];
    const show = [];
    const topSize = LEAF << (LEVELS - 1);
    const R = HORIZON;
    const visit = (x, z, level) => {
      const size = LEAF << level;
      const id = level + ':' + x / size + ':' + z / size;
      const chunk = this.chunks.get(id);
      const dx = Math.max(x - position.x, 0, position.x - x - size);
      const dz = Math.max(z - position.z, 0, position.z - z - size);
      const distance = Math.hypot(dx, dz, position.y * 0);
      if (chunk) chunk.used = this.frame;
      else want.push([distance / size, id, x, z, size]);
      if (level > 0 && distance < size * this.q.lod) {
        const half = size / 2;
        const mark = show.length;
        let ready = true;
        for (const [stepX, stepZ] of [
          [0, 0],
          [half, 0],
          [0, half],
          [half, half],
        ])
          if (!visit(x + stepX, z + stepZ, level - 1)) ready = false;
        if (ready) return true;
        show.length = mark;
      }
      if (chunk) {
        show.push(chunk);
        return true;
      }
      return false;
    };
    const firstX = Math.floor((position.x - R) / topSize);
    const lastX = Math.floor((position.x + R) / topSize);
    const firstZ = Math.floor((position.z - R) / topSize);
    const lastZ = Math.floor((position.z + R) / topSize);
    for (let tileX = firstX; tileX <= lastX; tileX++)
      for (let tileZ = firstZ; tileZ <= lastZ; tileZ++) visit(tileX * topSize, tileZ * topSize, LEVELS - 1);
    for (const chunk of this.chunks.values()) chunk.me.visible = false;
    for (const chunk of show) chunk.me.visible = true;
    want.sort((a, b) => (b[0] < a[0] ? 1 : -1));
    this.missing = want.length;
    // coarse first so there is always ground, then nearest
    want.sort((a, b) => (b[4] >= 3072) - (a[4] >= 3072) || a[0] - b[0]);
    for (const wanted of want) {
      if (this.pend.size >= 9) break;
      if (this.pend.has(wanted[1])) continue;
      this.pend.set(wanted[1], { x: wanted[2], z: wanted[3], size: wanted[4] });
      this.send({ t: 'chunk', id: wanted[1], x: wanted[2], z: wanted[3], size: wanted[4] });
    }
    if (this.frame % 30 === 0)
      for (const [id, chunk] of this.chunks)
        if (this.frame - chunk.used > 300) {
          this.scene.remove(chunk.me);
          chunk.me.geometry.index = null;
          chunk.me.geometry.dispose();
          this.chunks.delete(id);
        }
    // vegetation cells
    const CELL_SIZE = 192;
    const viewRange = this.q.veg;
    const cellX = Math.floor(position.x / CELL_SIZE);
    const cellZ = Math.floor(position.z / CELL_SIZE);
    const reach = Math.ceil(viewRange / CELL_SIZE);
    if (this.frame % 8 === 0) {
      const need = [];
      for (let stepX = -reach; stepX <= reach; stepX++)
        for (let stepZ = -reach; stepZ <= reach; stepZ++) {
          const distance = Math.hypot(
            (cellX + stepX + 0.5) * CELL_SIZE - position.x,
            (cellZ + stepZ + 0.5) * CELL_SIZE - position.z,
          );
          const id = cellX + stepX + ',' + (cellZ + stepZ);
          if (distance < viewRange && !this.cells.has(id))
            need.push([distance, id, (cellX + stepX) * CELL_SIZE, (cellZ + stepZ) * CELL_SIZE]);
        }
      need.sort((a, b) => a[0] - b[0]);
      let count = 0;
      for (const cell of need) {
        if (count++ > 3 || (this.pend.size > 6 && cell[0] > 500)) break;
        this.cells.set(cell[1], { x: cell[2], z: cell[3], f: null });
        this.send({ t: 'cell', id: cell[1], x: cell[2], z: cell[3], size: CELL_SIZE });
      }
      for (const [id, cell] of this.cells)
        if (
          Math.hypot(cell.x + CELL_SIZE / 2 - position.x, cell.z + CELL_SIZE / 2 - position.z) >
          viewRange + CELL_SIZE * 1.5
        )
          this.cells.delete(id);
    }
    const PATCH_SIZE = 32;
    const grassRange = 78;
    const patchX = Math.floor(position.x / PATCH_SIZE);
    const patchZ = Math.floor(position.z / PATCH_SIZE);
    let sent = 0;
    for (let stepX = -3; stepX <= 3; stepX++)
      for (let stepZ = -3; stepZ <= 3; stepZ++) {
        const id = patchX + stepX + ',' + (patchZ + stepZ);
        if (
          sent > 2 ||
          this.gc.has(id) ||
          Math.hypot(
            (patchX + stepX + 0.5) * PATCH_SIZE - position.x,
            (patchZ + stepZ + 0.5) * PATCH_SIZE - position.z,
          ) >
            grassRange + 20
        )
          continue;
        sent++;
        this.gc.set(id, { x: (patchX + stepX) * PATCH_SIZE, z: (patchZ + stepZ) * PATCH_SIZE });
        this.send({
          t: 'grass',
          id,
          x: (patchX + stepX) * PATCH_SIZE,
          z: (patchZ + stepZ) * PATCH_SIZE,
          size: PATCH_SIZE,
        });
      }
    if (this.gd && this.frame % 4 === 0) {
      this.gd = false;
      let blade = 0;
      const matrices = this.grass.instanceMatrix.array;
      for (const [id, patch] of this.gc) {
        if (Math.hypot(patch.x + 16 - position.x, patch.z + 16 - position.z) > 150) {
          this.gc.delete(id);
          continue;
        }
        if (!patch.f) continue;
        for (let i = 0; i < patch.f.length && blade < 11000; i += 5) {
          const offsetX = patch.f[i] - position.x;
          const offsetZ = patch.f[i + 2] - position.z;
          const distanceSquared = offsetX * offsetX + offsetZ * offsetZ;
          const view = this.vw;
          if (
            distanceSquared > 100 &&
            view &&
            offsetX * view.x + offsetZ * view.z < Math.sqrt(distanceSquared) * view.c - 5
          )
            continue;
          const start = blade++ * 16;
          const scale = patch.f[i + 3];
          const turn = patch.f[i + 4];
          const cos = Math.cos(turn) * scale;
          const sin = Math.sin(turn) * scale;
          matrices.fill(0, start, start + 16);
          matrices[start] = cos;
          matrices[start + 2] = -sin;
          matrices[start + 5] = scale;
          matrices[start + 8] = sin;
          matrices[start + 10] = cos;
          matrices[start + 12] = patch.f[i];
          matrices[start + 13] = patch.f[i + 1];
          matrices[start + 14] = patch.f[i + 2];
          matrices[start + 15] = 1;
        }
      }
      this.grass.count = blade;
      this.grass.instanceMatrix.needsUpdate = true;
    }
    const lastEyeX = this.lx ?? 1e9;
    const lastEyeZ = this.lz ?? 1e9;
    if (
      (this.turn && this.frame - (this.lb || 0) > 3) ||
      (this.dirty && this.frame - (this.lb || 0) > 25) ||
      Math.hypot(position.x - lastEyeX, position.z - lastEyeZ) > 45
    ) {
      this.lx = position.x;
      this.lz = position.z;
      this.lb = this.frame;
      this.dirty = this.turn = false;
      this.rebuildScatter(position.x, position.z);
    }
  }
  dispose() {
    this.workers.forEach((worker) => worker.terminate());
  }
}
