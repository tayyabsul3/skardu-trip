import * as THREE from 'three';
import { FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js';
import { clamp, lerp } from '../../model/world.js';

// ---- shared uniforms: every material reads the same sky, fog, wind & wetness
export const U = {
  uTime: { value: 0 },
  uSunDir: { value: new THREE.Vector3(0, 1, 0) },
  uSunCol: { value: new THREE.Color(1, 1, 1) },
  uSkySun: { value: new THREE.Vector3(0, 1, 0) }, // the real sun, also below the horizon
  uSkySunCol: { value: new THREE.Color(1, 1, 1) },
  uMoonDir: { value: new THREE.Vector3(-0.45, 0.62, 0.5).normalize() },
  uMoonCol: { value: new THREE.Color(0, 0, 0) },
  uGlow: { value: 1 },
  uZenith: { value: new THREE.Color() },
  uHorizon: { value: new THREE.Color() },
  uFogD: { value: 1 / 8000 },
  uFogH: { value: 260 },
  uWet: { value: 0 },
  uSnow: { value: 0 },
  uSnowLine: { value: 640 },
  uHeights: { value: 1 }, // world units in a metre of altitude
  uWind: { value: 0.4 },
  uAutumn: { value: 0 },
  uNight: { value: 0 },
  uGrit: { value: 0 }, // dust, stains and faded paint, see gritAt() in regions.js
  uDem: { value: null },
  uDemSize: { value: new THREE.Vector2(1, 1) },
  uNoise: { value: null },
  uGround: { value: null },
  uGroundN: { value: null },
  uCloud: { value: 0.3 },
  uCloudDark: { value: 0 },
  uFlash: { value: 0 },
  uMoon: { value: 0 },
  uRefl: { value: null },
  uReflM: { value: new THREE.Matrix4() },
  uReflP: { value: new THREE.Vector4() },
  uReflK: { value: 0 },
  uReflW: { value: 0 },
  uSunMap: { value: null }, // where the mountains let the sun through, see updateSunMap()
  uSunMapAt: { value: new THREE.Vector3(0, 0, 1) }, // its corner and its size
};
/** lite: simpler surfaces for slow graphics cards, set by view/stage.js. */
export const shading = { lite: false };
export const GLSL_SKY = /* glsl */ `
uniform vec3 uSunDir, uSunCol, uSkySun, uSkySunCol, uMoonDir, uMoonCol, uZenith, uHorizon; uniform float uFogD, uFogH, uTime, uGlow, uFlash;
vec3 skyCol(vec3 d){
  float y = max(d.y, 0.0);
  vec3 c = mix(uHorizon, uZenith, 1.0 - exp(-y * 4.2));
  float s = max(dot(d, uSkySun), 0.0), m = max(dot(d, uMoonDir), 0.0);
  c += (uSkySunCol * (0.055 * pow(s, 5.0) + 0.16 * pow(s, 42.0)) + uMoonCol * (0.055 * pow(m, 5.0) + 0.16 * pow(m, 42.0))) * uGlow * exp(-y * 1.5);
  return c + uFlash * vec3(0.55, 0.6, 0.8);
}
vec3 aerial(vec3 col, vec3 wp){
  vec3 v = wp - cameraPosition; float dist = length(v); v /= max(dist, 1e-3);
  float k = (wp.y - cameraPosition.y) / uFogH; k = abs(k) < 1e-3 ? 1e-3 : k;
  float t = uFogD * dist * (1.0 - exp(-clamp(k, -3.5, 40.0))) / k;
  vec3 ex = exp(-t * vec3(0.78, 1.0, 1.3));
  return col * ex + skyCol(normalize(vec3(v.x, max(v.y, 0.0) * 0.35, v.z))) * (1.0 - ex);
}`;
const V_PARS = /* glsl */ `
varying vec3 vWP; varying float vSun; uniform vec3 uSunDir; uniform sampler2D uSunMap; uniform vec3 uSunMapAt; uniform float uTime, uWind;
float sunVis(vec3 p){ return textureLod(uSunMap, (p.xz - uSunMapAt.xy) / uSunMapAt.z, 0.).r; }`;

/**
 * Mountains throw valley-wide shadows. Once every few frames this marches the real heights towards the sun for the
 * land around you and keeps the answer in a small picture, so that no corner of any model has to do it again.
 */
const SUN_MAP = { pixels: 640, size: 23000, every: 6, snap: 23000 / 640 };
let sunPass = null;
let sunAge = 0;
export function updateSunMap(renderer, x, z) {
  const first = !sunPass;
  if (first) {
    const target = new THREE.WebGLRenderTarget(SUN_MAP.pixels, SUN_MAP.pixels, { depthBuffer: false });
    const quad = new FullScreenQuad(
      new THREE.ShaderMaterial({
        uniforms: U,
        depthTest: false,
        depthWrite: false,
        vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }',
        fragmentShader: `varying vec2 vUv; uniform vec3 uSunDir, uSunMapAt; uniform sampler2D uDem; uniform vec2 uDemSize;
          void main(){ vec2 at = uSunMapAt.xy + vUv * uSunMapAt.z; vec3 p = vec3(at.x, textureLod(uDem, at / uDemSize, 0.).r + 12., at.y); float v = 1., t = 85.;
            for (int i = 0; i < 10; i++) { vec3 q = p + uSunDir * t; float h = textureLod(uDem, q.xz / uDemSize, 0.).r; v = min(v, .5 + (q.y - h) / (t * .05 + 10.)); t *= 1.62; }
            gl_FragColor = vec4(vec3(smoothstep(0., 1., v)), 1.); }`,
      }),
    );
    sunPass = { target, quad };
    U.uSunMap.value = target.texture;
  }
  if (!first && ++sunAge % SUN_MAP.every) return;
  const corner = (value) => Math.round((value - SUN_MAP.size / 2) / SUN_MAP.snap) * SUN_MAP.snap;
  U.uSunMapAt.value.set(corner(x), corner(z), SUN_MAP.size);
  const before = renderer.getRenderTarget();
  renderer.setRenderTarget(sunPass.target);
  sunPass.quad.render(renderer);
  renderer.setRenderTarget(before);
}

export function patch(material, options = {}) {
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, U, options.uniforms || {});
    if (shading.lite) shader.fragmentShader = '#define LITE\n' + shader.fragmentShader;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\n' + V_PARS + (options.vPars || ''))
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n' + (options.vert || ''))
      .replace(
        '#include <project_vertex>',
        `#include <project_vertex>
        { vec4 w = vec4(transformed, 1.0); vec4 c = vec4(0.,2.,0.,1.);
        #ifdef USE_INSTANCING
          w = instanceMatrix * w; c = modelMatrix * instanceMatrix * c;
        #endif
          w = modelMatrix * w; vWP = w.xyz;
        #ifdef USE_INSTANCING
          vSun = sunVis(c.xyz);
        #else
          vSun = sunVis(vWP);
        #endif
        }` + (options.vertEnd || ''),
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        '#include <common>\nvarying vec3 vWP; varying float vSun; uniform float uWet, uSnow, uSnowLine, uHeights, uAutumn, uNight, uGrit; uniform sampler2D uNoise;\n' +
          GLSL_SKY +
          (options.fPars || ''),
      )
      .replace(
        '#include <lights_fragment_begin>',
        THREE.ShaderChunk.lights_fragment_begin.replace(
          'getDirectionalLightInfo( directionalLight, directLight );',
          'getDirectionalLightInfo( directionalLight, directLight ); directLight.color *= vSun;',
        ),
      )
      .replace(
        '#include <lights_fragment_end>',
        '#include <lights_fragment_end>\nreflectedLight.directSpecular *= min(1.0, 0.85 / max(0.001, max(reflectedLight.directSpecular.r, reflectedLight.directSpecular.g)));\n#ifdef USE_CLEARCOAT\nclearcoatSpecularDirect *= min(1.0, 1.1 / max(0.001, clearcoatSpecularDirect.r));\n#endif',
      )
      .replace('#include <fog_fragment>', 'gl_FragColor.rgb = aerial(gl_FragColor.rgb, vWP);');
    for (const [chunk, code] of Object.entries(options.frag || {}))
      shader.fragmentShader = shader.fragmentShader.replace(
        `#include <${chunk}>`,
        code.includes('@@') ? code.replace('@@', `#include <${chunk}>`) : `#include <${chunk}>\n` + code,
      );
  };
  material.customProgramCacheKey = () => (options.key || 'base') + (shading.lite ? '-lite' : '');
  return material;
}
/** Rim light: a bright edge where the sun or the sky shines past the bike and its rider. */
const RIM = {
  key: 'rim',
  frag: {
    opaque_fragment: `{
      vec3 toEye = normalize(vViewPosition), sunward = (viewMatrix * vec4(uSunDir, 0.)).xyz;
      float edge = pow(1. - clamp(dot(normal, toEye), 0., 1.), 3.);
      float behind = smoothstep(-.3, .9, -dot(sunward, toEye)) * smoothstep(-.35, .5, dot(normal, sunward));
      gl_FragColor.rgb += edge * (uSunCol * vSun * behind * .22 + uHorizon * .16);
    }`,
  },
};
export const std = (color, rough = 0.8, metal = 0, x = {}) =>
  patch(
    new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal, envMapIntensity: 1, ...x }),
    RIM,
  );

// lacquered metal: base coat under a glossy clear coat
export const coat = (color, x = {}) => {
  const lacquer = x.clearcoat ?? 1;
  const material = patch(
    new THREE.MeshPhysicalMaterial({
      color,
      roughness: 0.42,
      metalness: 0.45,
      clearcoatRoughness: 0.06,
      envMapIntensity: 1.15,
      ...x,
      clearcoat: shading.lite ? 0 : lacquer,
    }),
    RIM,
  );
  material.userData.lacquer = lacquer;
  return material;
};
export const GLSL_REFL = /* glsl */ `
uniform sampler2D uRefl; uniform mat4 uReflM; uniform vec4 uReflP; uniform float uReflK, uReflW;
vec4 planar(vec3 off, float blur, float range){
  vec3 r = vWP - cameraPosition; float hgt = abs(dot(uReflP.xyz, r) - uReflP.w); vec4 q = uReflM * vec4(r + off, 1.); vec2 u = q.xy / q.w; vec2 b = vec2(blur * .35, blur);
  vec3 c = texture2D(uRefl, u).rgb * 2. + texture2D(uRefl, u + b).rgb + texture2D(uRefl, u - b).rgb + texture2D(uRefl, u + vec2(-b.x, b.y) * 2.1).rgb + texture2D(uRefl, u + vec2(b.x, -b.y) * 2.1).rgb;
  vec2 e = smoothstep(vec2(-.02), vec2(.05), u) * smoothstep(vec2(1.02), vec2(.95), u);
  return vec4(min(c / 6., vec3(12.)), uReflK * smoothstep(range, range * .15, hgt) * e.x * e.y);
}`;
// ---- procedural texture synthesis (tileable)
function pnoise(seed) {
  const table = new Float32Array(65536);
  let state = seed * 7919 + 13;
  for (let i = 0; i < 65536; i++) {
    state = (Math.imul(state, 1664525) + 1013904223) | 0;
    table[i] = (state >>> 0) / 4294967296;
  }
  return (x, y, period) => {
    // period p
    const cellX = Math.floor(x);
    const cellY = Math.floor(y);
    const inX = x - cellX;
    const inY = y - cellY;
    const easeX = inX * inX * (3 - 2 * inX);
    const easeY = inY * inY * (3 - 2 * inY);
    const left = ((cellX % period) + period) % period;
    const top = ((cellY % period) + period) % period;
    const right = (left + 1) % period;
    const bottom = (top + 1) % period;
    const offset = period * 7;
    const valueAt = (i, j) => table[(i * 251 + j * 1777 + offset) & 65535];
    return lerp(
      lerp(valueAt(left, top), valueAt(right, top), easeX),
      lerp(valueAt(left, bottom), valueAt(right, bottom), easeX),
      easeY,
    );
  };
}
function pf(noise, x, y, period, octaves, ridge) {
  let amplitude = 0.5;
  let sum = 0;
  let weight = 0;
  for (let i = 0; i < octaves; i++) {
    let value = noise(x * period, y * period, period);
    if (ridge) value = 1 - Math.abs(value * 2 - 1);
    sum += amplitude * value;
    weight += amplitude;
    amplitude *= 0.55;
    period *= 2;
  }
  return sum / weight;
}
function worley(cells, seed) {
  // tileable cell distances -> stones
  let state = seed;
  const random = () => (state = (Math.imul(state, 48271) + 11) & 0x7fffffff) / 0x7fffffff;
  const points = [];
  for (let i = 0; i < cells * cells; i++) points.push(random(), random(), random());
  return (x, y) => {
    const gridX = x * cells;
    const gridY = y * cells;
    const cellX = Math.floor(gridX);
    const cellY = Math.floor(gridY);
    let nearest = 9;
    let second = 9;
    let nearestId = 0;
    for (let j = -1; j < 2; j++)
      for (let i = -1; i < 2; i++) {
        const index =
          (((((cellY + j) % cells) + cells) % cells) * cells + ((((cellX + i) % cells) + cells) % cells)) * 3;
        const distance = Math.hypot(cellX + i + points[index] - gridX, cellY + j + points[index + 1] - gridY);
        if (distance < nearest) {
          second = nearest;
          nearest = distance;
          nearestId = points[index + 2];
        } else if (distance < second) second = distance;
      }
    return [nearest, second, nearestId];
  };
}
/** Four kinds of noise in one picture, for clouds, wet patches and worn surfaces. */
export function makeNoise(aniso) {
  const NOISE_SIZE = 256;
  const noiseA = pnoise(1);
  const noiseB = pnoise(2);
  const noiseC = pnoise(3);
  const noiseData = new Uint8Array(NOISE_SIZE * NOISE_SIZE * 4);
  for (let y = 0, i = 0; y < NOISE_SIZE; y++)
    for (let x = 0; x < NOISE_SIZE; x++) {
      const u = x / NOISE_SIZE;
      const v = y / NOISE_SIZE;
      noiseData[i++] = pf(noiseA, u, v, 4, 6) * 255;
      noiseData[i++] = pf(noiseB, u, v, 8, 5) * 255;
      noiseData[i++] = pf(noiseC, u, v, 4, 6, true) * 255;
      noiseData[i++] = noiseA(u * 64, v * 64, 64) * 255;
    }
  const noise = new THREE.DataTexture(noiseData, NOISE_SIZE, NOISE_SIZE);
  Object.assign(noise, {
    wrapS: 1000,
    wrapT: 1000,
    magFilter: THREE.LinearFilter,
    minFilter: THREE.LinearMipmapLinearFilter,
    generateMipmaps: true,
    anisotropy: aniso,
    needsUpdate: true,
  });
  return noise;
}
export function makeTextures(aniso) {
  const noiseA = pnoise(1);
  const noiseB = pnoise(2);
  const noiseC = pnoise(3);
  // ground array: 0 grass/soil, 1 scree & gravel, 2 rock, 3 asphalt   rgb = tint, a = height
  const SIZE = 512;
  const colorData = new Uint8Array(SIZE * SIZE * 16);
  const normalData = new Uint8Array(SIZE * SIZE * 16);
  const pebbles = worley(22, 77);
  const gravel = worley(46, 991);
  const boulders = worley(9, 5);
  const grit = worley(90, 31);
  const heights = new Float32Array(SIZE * SIZE);
  for (let layer = 0; layer < 4; layer++) {
    const layerStart = layer * SIZE * SIZE * 4;
    for (let y = 0; y < SIZE; y++)
      for (let x = 0; x < SIZE; x++) {
        const u = x / SIZE;
        const v = y / SIZE;
        const pixel = layerStart + (y * SIZE + x) * 4;
        let height, shade;
        if (layer === 0) {
          const patches = pf(noiseA, u, v, 8, 5);
          const blades = pf(noiseB, u * 1, v, 64, 3);
          const clumps = pf(noiseC, u, v, 32, 3, true);
          height = patches * 0.35 + blades * 0.4 + clumps * 0.25;
          const t = 0.55 + height * 0.75;
          shade = [t * (0.9 + patches * 0.2), t, t * (0.75 + blades * 0.25)];
        } else if (layer === 1) {
          const nearPebble = pebbles(u, v);
          const nearGravel = gravel(u, v);
          const z = pf(noiseA, u, v, 16, 4);
          const stones = nearPebble[2] > 0.45 ? clamp((nearPebble[1] - nearPebble[0]) * 2.6) : 0;
          const smallStones = clamp((nearGravel[1] - nearGravel[0]) * 2.2);
          height = Math.max(stones * 0.75 + nearPebble[2] * 0.2, smallStones * 0.42) + z * 0.16;
          const grain = pf(noiseB, u, v, 64, 3);
          height = height * 0.75 + grain * 0.25;
          const t = 0.5 + height * 0.42 + (grain - 0.5) * 0.4 + (nearPebble[2] - 0.5) * 0.2 * (stones > 0.1);
          shade = [t, t * (0.97 + nearGravel[2] * 0.03), t * (0.9 + nearPebble[2] * 0.12)];
        } else if (layer === 2) {
          const warpedU = u + pf(noiseB, u, v, 4, 3) * 0.12;
          const strata = pf(noiseA, warpedU, v, 4, 6, true);
          const roughness = pf(noiseC, u, v, 16, 4, true);
          const cracks = boulders(warpedU, v + pf(noiseA, u, v, 8, 3) * 0.1);
          const edge = clamp((cracks[1] - cracks[0]) * 7);
          const fine = pf(noiseB, u, v, 64, 3);
          const ridges = pf(noiseA, u, v, 32, 3, true);
          height = strata * 0.4 + roughness * 0.2 + fine * 0.2 + ridges * 0.14 + edge * 0.06;
          const t = 0.18 + height * 0.98 + (fine - 0.5) * 0.34 + (cracks[2] - 0.5) * 0.09;
          shade = [t * 1.02, t, t * 0.97];
        } else {
          const nearGrit = grit(u, v);
          const z = pf(noiseB, u, v, 8, 5);
          const speckle = noiseA(u * 256, v * 256, 256);
          const cracks = boulders(u + z * 0.13, v + pf(noiseC, u, v, 8, 3) * 0.13);
          const edge = clamp((cracks[1] - cracks[0]) * 26);
          height =
            0.45 + clamp(0.55 - nearGrit[0]) * 0.5 + speckle * 0.12 - (1 - edge) * (z > 0.5 ? 0.5 : 0.1);
          const t =
            0.5 + (nearGrit[2] - 0.5) * 0.3 + z * 0.3 + speckle * 0.14 - (1 - edge) * (z > 0.5 ? 0.42 : 0.05);
          shade = [t, t, t * 0.98];
        }
        heights[y * SIZE + x] = height;
        colorData[pixel] = clamp(shade[0]) * 255;
        colorData[pixel + 1] = clamp(shade[1]) * 255;
        colorData[pixel + 2] = clamp(shade[2]) * 255;
        colorData[pixel + 3] = clamp(height) * 255;
      }
    const strength = [3.4, 3.6, 5.6, 2.2][layer];
    for (let y = 0; y < SIZE; y++)
      for (let x = 0; x < SIZE; x++) {
        const pixel = layerStart + (y * SIZE + x) * 4;
        const slopeX =
          (heights[y * SIZE + ((x + 1) % SIZE)] - heights[y * SIZE + ((x + SIZE - 1) % SIZE)]) * strength;
        const slopeY =
          (heights[((y + 1) % SIZE) * SIZE + x] - heights[((y + SIZE - 1) % SIZE) * SIZE + x]) * strength;
        const inverseLength = 1 / Math.sqrt(slopeX * slopeX + slopeY * slopeY + 1);
        normalData[pixel] = (-slopeX * inverseLength * 0.5 + 0.5) * 255;
        normalData[pixel + 1] = (-slopeY * inverseLength * 0.5 + 0.5) * 255;
        normalData[pixel + 2] = inverseLength * 255;
        normalData[pixel + 3] = 255;
      }
  }
  const toArrayTexture = (data) => {
    const t = new THREE.DataArrayTexture(data, SIZE, SIZE, 4);
    Object.assign(t, {
      format: THREE.RGBAFormat,
      wrapS: 1000,
      wrapT: 1000,
      magFilter: THREE.LinearFilter,
      minFilter: THREE.LinearMipmapLinearFilter,
      generateMipmaps: true,
      anisotropy: aniso,
      needsUpdate: true,
    });
    return t;
  };
  U.uNoise.value = makeNoise(aniso);
  U.uGround.value = toArrayTexture(colorData);
  U.uGroundN.value = toArrayTexture(normalData);
}
export function demTexture(world) {
  const { W: width, H: height, vs: scale } = world.w;
  const halfWidth = width >> 1;
  const halfHeight = height >> 1;
  const data = new Uint16Array(halfWidth * halfHeight);
  for (let y = 0; y < halfHeight; y++)
    for (let x = 0; x < halfWidth; x++)
      data[y * halfWidth + x] = THREE.DataUtils.toHalfFloat(world.dem[y * 2 * width + x * 2] * scale);
  const t = new THREE.DataTexture(data, halfWidth, halfHeight, THREE.RedFormat, THREE.HalfFloatType);
  t.magFilter = t.minFilter = THREE.LinearFilter;
  t.needsUpdate = true;
  U.uDem.value = t;
  U.uHeights.value = world.w.vs;
  U.uDemSize.value.set(world.sizeX, world.sizeZ);
}

// ---- sky dome with lit clouds, stars, moon
export function makeSky() {
  const material = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    depthTest: true,
    uniforms: U,
    vertexShader: `varying vec3 vD; void main(){ vD = position; vec4 p = projectionMatrix * mat4(mat3(viewMatrix)) * vec4(position, 1.0); gl_Position = p.xyww; }`,
    fragmentShader: `varying vec3 vD; uniform sampler2D uNoise; uniform float uCloud, uCloudDark, uNight, uMoon, uWind;
    ${GLSL_SKY}
    float h1(vec3 p){ p = fract(p * .1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
    float cl(vec2 p){ vec2 w = vec2(uTime * (.0011 + uWind * .002), uTime * .0005);
      float a = texture2D(uNoise, p * .11 + w).r, b = texture2D(uNoise, p * .37 + w * 1.7).g, c = texture2D(uNoise, p * 1.3 + w * 2.6).r;
      return a * .62 + b * .26 + c * .12; }
    void main(){
      vec3 d = normalize(vD); vec3 c = skyCol(d); float s = max(dot(d, uSkySun), 0.), m = max(dot(d, uMoonDir), 0.);
      if (uNight > .01 && d.y > 0.) { vec3 g = floor(d * 260.); float r = h1(g); float st = step(.9965, r) * smoothstep(.0021, .0006, length(d - normalize(g + .5)));
        float mw = texture2D(uNoise, d.xz * .7 + d.y * .4).r * exp(-pow(dot(d, normalize(vec3(.55,.35,-.75))) * 3.2, 2.));
        c += uNight * uNight * (1. - uCloud * .8) * smoothstep(0., .25, d.y) * (st * (.55 + .45 * sin(uTime * 3. + r * 900.)) * vec3(.9,.95,1.1) * 1.4 + mw * mw * vec3(.12,.13,.2)); }
      c += (uSkySunCol * 9. * smoothstep(.99965, .9998, s) * smoothstep(-.012, .004, d.y) + uMoonCol * 1.1 * smoothstep(.99965, .9998, m)) * (1. - uCloudDark);
      if (d.y > .015) {
        vec2 p = d.xz / (d.y + .11) * 1.25 + cameraPosition.xz * .00008; float n = cl(p), th = mix(.66, .30, uCloud), k = smoothstep(th, th + .16, n);
        float lit = clamp((n - cl(p + mix(uSkySun.xz, uMoonDir.xz, uMoon) * .22)) * 4.5 + .55, 0., 1.);
        vec3 amb = mix(uHorizon, uZenith, .45) * mix(1.05, .5, uCloudDark); vec3 cc = amb + (uSkySunCol * (.08 + .34 * lit + .55 * pow(s, 9.) * (1. - k * .6)) + uMoonCol * (.08 + .34 * lit + .55 * pow(m, 9.) * (1. - k * .6))) * (1. - uCloudDark * .82);
        cc *= mix(1., .3 + n * .85, k * uCloudDark); cc += uFlash * vec3(.8,.85,1.1);
        c = mix(c, cc, k * smoothstep(.015, .16, d.y) * .94); }
      c *= mix(1., .3, smoothstep(0., -.35, d.y)); gl_FragColor = vec4(c, 1.);
    }`,
  });
  const dome = new THREE.Mesh(new THREE.IcosahedronGeometry(1, 4), material);
  dome.frustumCulled = false;
  dome.renderOrder = -10;
  return dome;
}

export const canvasTex = (width, height, paint) => {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  paint(canvas.getContext('2d'), width, height);
  const t = new THREE.CanvasTexture(canvas);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
};
