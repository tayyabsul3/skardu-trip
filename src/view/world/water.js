// Rivers and lakes
import * as THREE from 'three';
import { patch, GLSL_REFL } from '../engine/gfx.js';
import { clamp } from '../../model/world.js';

export function buildWater(scene, world) {
  const water = patch(new THREE.MeshStandardMaterial({ roughness: 0.12, metalness: 0, transparent: true }), {
    key: 'water',
    vPars: 'attribute vec4 fl; varying vec4 vF;',
    vert: 'vF = fl;',
    fPars: 'varying vec4 vF; vec3 wN; float wF;' + GLSL_REFL,
    frag: {
      map_fragment: `{ float t = uTime; vec2 q = vWP.xz; vec2 f = vF.xy; float sp = vF.z;
      vec4 a = texture2D(uNoise, f * vec2(.055, .03) - vec2(0., t * .05 * sp)), b = texture2D(uNoise, f * vec2(.13, .07) + vec2(.3, -t * .13 * sp)), c = texture2D(uNoise, f * vec2(.31, .19) + vec2(t * .01, -t * .27 * sp)), l = texture2D(uNoise, q * .02 + t * .006), l2 = texture2D(uNoise, q * .09 - t * .011);
      vec2 g = (vec2(a.r, a.g) + vec2(b.g, b.r) + vec2(c.r, c.g) - 1.5) * mix(.0, .62, step(.01, sp)) + (vec2(l.r + l2.g, l.g + l2.r) - 1.) * mix(.28, .1, step(.01, sp));
      wN = normalize(vec3(g.x, 1.5, g.y)); float e = abs(vF.w);
      wF = step(.01, sp) * (smoothstep(.6,.86, b.b * .55 + c.g * .5 + sp * .1 + smoothstep(.7, 1., e) * .24)); 
      vec3 deep = mix(vec3(.02,.14,.15), vec3(.11,.18,.16), step(.01, sp)), sh = mix(vec3(.06,.36,.34), vec3(.24,.33,.29), step(.01, sp));
      vec3 c0 = mix(deep, sh, smoothstep(.2, 1., e) * .8 + g.x * .3); diffuseColor.rgb = mix(c0, vec3(.75,.8,.8), wF); diffuseColor.a = mix(.95, .35, smoothstep(.88, 1., e)); }`,
      roughnessmap_fragment: 'roughnessFactor = mix(.14, .7, wF);',
      normal_fragment_maps: 'normal = normalize((viewMatrix * vec4(wN, 0.)).xyz);',
      opaque_fragment: `{ vec3 vd = normalize(vWP - cameraPosition), rf = reflect(vd, wN); rf.y = abs(rf.y); float fr = .03 + .75 * pow(1. - max(dot(-vd, wN), 0.), 4.); vec3 sk = skyCol(rf) * .85; if (uReflK > .01 && uReflW > .5) { vec4 R = planar(vec3(wN.x, 0., wN.z) * 2.2, .002, 5.); sk = mix(sk, R.rgb, R.a); fr = min(fr * 1.25 + .05, 1.); } outgoingLight = mix(outgoingLight, sk, fr * (1. - wF)); }\n@@`,
    },
  });
  const group = new THREE.Group();
  scene.add(group);
  for (const river of world.w.rivers)
    for (let first = 0; first < river.x.length - 1; first += 120) {
      const last = Math.min(river.x.length - 1, first + 120);
      const positions = [];
      const flow = [];
      const indices = [];
      const originX = river.x[first];
      const originZ = river.z[first];
      for (let i = first; i <= last; i++) {
        const before = Math.max(0, i - 1);
        const after = Math.min(river.x.length - 1, i + 1);
        let dx = river.x[after] - river.x[before];
        let dz = river.z[after] - river.z[before];
        const length = Math.hypot(dx, dz) || 1;
        dx /= length;
        dz /= length;
        const speed = 0.7 + clamp(((river.h[before] - river.h[after]) / length) * 14, 0, 1.6);
        for (let j = 0; j <= 6; j++) {
          const across = j / 3 - 1;
          const offset = across * (river.rw + 2.6);
          positions.push(river.x[i] - dz * offset - originX, river.h[i], river.z[i] + dx * offset - originZ);
          flow.push(offset, i * 12, speed, across);
        }
        if (i < last)
          for (let j = 0; j < 6; j++) {
            const corner = (i - first) * 7 + j;
            indices.push(corner, corner + 1, corner + 7, corner + 1, corner + 8, corner + 7);
          }
      }
      addSurface(group, water, positions, flow, indices, originX, originZ);
    }
  for (const lake of world.w.lakes) {
    const shore = [];
    for (let i = 0; i < lake.p.length - 2; i += 2) shore.push(new THREE.Vector2(lake.p[i], lake.p[i + 1]));
    const centre = shore
      .reduce((sum, point) => sum.add(point), new THREE.Vector2())
      .divideScalar(shore.length);
    const triangles = THREE.ShapeUtils.triangulateShape(shore, []);
    const positions = [];
    const flow = [];
    for (const point of shore) {
      positions.push(point.x - centre.x, lake.y, point.y - centre.y);
      flow.push(0, 0, 0, 0.3);
    }
    addSurface(group, water, positions, flow, triangles.flat(), centre.x, centre.y);
  }
  return group;
}

function addSurface(group, water, positions, flow, indices, x, z) {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute(
    'normal',
    new THREE.Float32BufferAttribute(
      positions.map((_, i) => (i % 3 === 1 ? 1 : 0)),
      3,
    ),
  );
  geometry.setAttribute('fl', new THREE.Float32BufferAttribute(flow, 4));
  geometry.setIndex(indices);
  const surface = new THREE.Mesh(geometry, water);
  surface.position.set(x, 0, z);
  surface.material.side = THREE.DoubleSide;
  surface.receiveShadow = true;
  group.add(surface);
}
