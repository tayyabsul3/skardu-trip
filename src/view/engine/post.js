// Frame pipeline: scene (MSAA + depth) -> motion blur -> bloom -> god rays + film finish. Plus planar mirror pass.
import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { Pass, FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { U } from './gfx.js';

const SCREEN_VERTEX = `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }`;
const HASH = `float h(vec2 p){ vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }`;
const quad = (uniforms, fragmentShader) =>
  new FullScreenQuad(
    new THREE.ShaderMaterial({
      uniforms,
      vertexShader: SCREEN_VERTEX,
      fragmentShader,
      depthTest: false,
      depthWrite: false,
    }),
  );

class ScenePass extends Pass {
  constructor(scene, camera) {
    super();
    this.scene = scene;
    this.camera = camera;
    this.needsSwap = false;
    this.blur = true;
    this.dt = 1 / 60;
    this.rt = new THREE.WebGLRenderTarget(4, 4, {
      type: THREE.HalfFloatType,
      samples: 4,
      depthTexture: new THREE.DepthTexture(4, 4, THREE.FloatType),
    });
    const rayTarget = () =>
      new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, depthBuffer: false });
    this.rays = [rayTarget(), rayTarget()];
    this.mb = quad(
      {
        tC: { value: this.rt.texture },
        tD: { value: this.rt.depthTexture },
        uInv: { value: new THREE.Matrix4() },
        uPrev: { value: new THREE.Matrix4() },
        uBike: { value: new THREE.Vector3() },
        uAmt: { value: 0 },
        uT: { value: 0 },
      },
      `varying vec2 vUv; uniform sampler2D tC, tD; uniform mat4 uInv, uPrev; uniform vec3 uBike; uniform float uAmt, uT; ${HASH}
      vec3 wp(vec2 uv){ vec4 p = uInv * vec4(vec3(uv, texture2D(tD, uv).r) * 2. - 1., 1.); return p.xyz / p.w; }
      vec4 clean(vec4 c){ return any(isnan(c)) || any(isinf(c)) ? vec4(0., 0., 0., 1.) : max(c, 0.); }   // one broken pixel must never spread through the bloom
      float still(vec3 p){ return smoothstep(1.2, 1.75, length((p - uBike) * vec3(1., .8, 1.))); }   // the camera follows the bike, so it stays sharp
      void main(){ vec4 c = clean(texture2D(tC, vUv)); if (uAmt < .001) { gl_FragColor = c; return; }
        vec3 p = wp(vUv); float k = still(p); vec4 q = uPrev * vec4(p, 1.); vec2 v = (vUv - (q.xy / q.w * .5 + .5)) * uAmt * k; float l = length(v); v *= min(1., .055 / max(l, 1e-5));
        if (l < .0012 || q.w <= 0.) { gl_FragColor = c; return; }
        vec3 s = min(c.rgb, vec3(24.)); float w = 1., j = h(gl_FragCoord.xy + uT) - .5;
        for (int i = 0; i < 11; i++) { vec2 u = vUv - v * ((float(i) + j) / 10. - .5); if (u.x < 0. || u.x > 1. || u.y < 0. || u.y > 1.) continue; float a = .02 + still(wp(u)); s += min(clean(texture2D(tC, u)).rgb, vec3(24.)) * a; w += a; }
        gl_FragColor = vec4(s / w, 1.); }`,
    );
    this.r1 = quad(
      {
        tC: { value: this.rt.texture },
        tD: { value: this.rt.depthTexture },
        uS: { value: new THREE.Vector3() },
        uAsp: { value: 1.6 },
        uT: { value: 0 },
      },
      `varying vec2 vUv; uniform sampler2D tC, tD; uniform vec3 uS; uniform float uAsp, uT; ${HASH}
      vec3 sky(vec2 u){ float e = smoothstep(0., .06, min(min(u.x, 1. - u.x), min(u.y, 1. - u.y)) + .06); vec2 d = (u - uS.xy) * vec2(uAsp, 1.); u = clamp(u, .001, .999); vec3 c = min(texture2D(tC, u).rgb, vec3(5.)); return c * step(.99999, texture2D(tD, u).r) * (.12 + 1.5 * exp(-dot(d, d) * 7.)) * e; }
      void main(){ vec2 st = (uS.xy - vUv) * .9 / 24.; vec2 p = vUv + st * h(gl_FragCoord.xy + uT); vec3 g = vec3(0.); float w = 1., W = 0.; for (int i = 0; i < 24; i++) { g += sky(p) * w; W += w; w *= .955; p += st; } gl_FragColor = vec4(g / W, 1.); }`,
    );
    this.r2 = quad(
      { tC: { value: this.rays[0].texture }, uS: this.r1.material.uniforms.uS },
      `varying vec2 vUv; uniform sampler2D tC; uniform vec3 uS; void main(){ vec2 st = (uS.xy - vUv) * .16 / 8.; vec3 g = vec3(0.); for (int i = 0; i < 8; i++) g += texture2D(tC, clamp(vUv + st * float(i), 0., 1.)).rgb; gl_FragColor = vec4(g / 8., 1.); }`,
    );
    this.pp = new THREE.Matrix4();
    this.pv = new THREE.Matrix4();
    this.pc = new THREE.Vector3();
    this.cut = true;
  }
  setSamples(samples) {
    if (this.rt.samples === samples) return;
    this.rt.samples = samples;
    this.rt.dispose();
  }
  setSize(width, height) {
    this.rt.setSize(width, height);
    const quarter = [Math.max(2, width >> 2), Math.max(2, height >> 2)];
    this.rays.forEach((target) => target.setSize(...quarter));
  }
  render(renderer, write, read) {
    const camera = this.camera;
    const uniforms = this.mb.material.uniforms;
    renderer.setRenderTarget(this.rt);
    renderer.clear();
    renderer.render(this.scene, camera);
    // matrices are camera-relative so 30 km world coordinates keep full precision
    const rotation = camera.matrixWorld.clone().setPosition(0, 0, 0);
    const view = rotation.clone().invert();
    uniforms.uInv.value.copy(rotation).multiply(camera.projectionMatrixInverse);
    const moved = camera.position.clone().sub(this.pc);
    if (this.cut || moved.length() > 6) {
      this.pp.copy(camera.projectionMatrix);
      this.pv.copy(view);
      moved.set(0, 0, 0);
      this.cut = false;
    }
    uniforms.uPrev.value
      .copy(this.pp)
      .multiply(this.pv)
      .multiply(new THREE.Matrix4().makeTranslation(moved.x, moved.y, moved.z));
    uniforms.uAmt.value = this.blur ? (this.amt ?? 0.8) * Math.min(1.6, 1 / 60 / Math.max(this.dt, 1e-3)) : 0;
    this.pp.copy(camera.projectionMatrix);
    this.pv.copy(view);
    this.pc.copy(camera.position);
    renderer.setRenderTarget(read);
    this.mb.render(renderer);
    if (this.r1.material.uniforms.uS.value.z > 0.01) {
      renderer.setRenderTarget(this.rays[0]);
      this.r1.render(renderer);
      renderer.setRenderTarget(this.rays[1]);
      this.r2.render(renderer);
    }
  }
}

export function makePost(renderer, scene, camera) {
  const comp = new EffectComposer(renderer, new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType }));
  const scenePass = new ScenePass(scene, camera);
  comp.addPass(scenePass);
  const bloom = new UnrealBloomPass(new THREE.Vector2(4, 4), 0.32, 0.65, 1.0);
  comp.addPass(bloom);
  const finish = new ShaderPass({
    uniforms: {
      tDiffuse: { value: null },
      tRay: { value: null },
      uT: { value: 0 },
      uSunS: scenePass.r1.material.uniforms.uS,
      uRayC: { value: new THREE.Color(1, 1, 1) },
      uExp: { value: 1 },
      uRain: { value: 0 },
      uGrain: { value: 0.05 },
      uCold: { value: 0 },
      uSpeed: { value: 0 },
      uAsp: { value: 1.6 },
      uFade: { value: 0 },
      uSat: { value: 1 },
    },
    vertexShader: SCREEN_VERTEX,
    fragmentShader: `varying vec2 vUv; uniform sampler2D tDiffuse, tRay; uniform float uT, uExp, uRain, uGrain, uCold, uSpeed, uAsp, uFade, uSat; uniform vec3 uSunS, uRayC; ${HASH}
    vec3 aces(vec3 x){ return clamp((x * (2.51 * x + .03)) / (x * (2.43 * x + .59) + .14), 0., 1.); }
    vec2 drops(vec2 uv, float n, float sp){ vec2 g = uv * vec2(n * uAsp, n); g.y += uT * sp; vec2 id = floor(g), f = fract(g) - .5; float r = h(id); f += (vec2(r, h(id + 7.)) - .5) * .5; float life = fract(r * 9. + uT * .22);
      float d = length(f * vec2(1.25, 1.)); return f * smoothstep(.17 * r + .04, 0., d) * step(1. - uRain * .5, r) * (1. - life); }
    void main(){
      vec2 uv = vUv, c = uv - .5; float r2 = dot(c, c);
      if (uRain > .01) uv -= (drops(uv, 9., .06) + drops(uv + 3.3, 19., .02) * .6) * .32;
      vec2 ca = c * r2 * (.005 + uSpeed * .009);
      vec3 col = vec3(texture2D(tDiffuse, uv + ca).r, texture2D(tDiffuse, uv).g, texture2D(tDiffuse, uv - ca).b);
      if (uSunS.z > .01) col += texture2D(tRay, uv).rgb * uRayC * uSunS.z;
      col = max(col, 0.) * uExp; col = aces(col * .86);
      float l = dot(col, vec3(.2126, .7152, .0722));
      col = mix(vec3(l), col, 1.09 * uSat);
      col += mix(vec3(-.006, .006, .016), vec3(.018, .006, -.014), smoothstep(.15, .75, l));
      col *= mix(vec3(1.), vec3(.94, .99, 1.07), uCold);
      col *= 1. - smoothstep(.12, .75, r2) * .5;
      col = pow(max(col, 0.), vec3(1. / 2.2));
      float gr = h(gl_FragCoord.xy + fract(uT) * 517.) + h(gl_FragCoord.xy * .5 + fract(uT * 1.3) * 311.) - 1.; col += gr * uGrain * (1. - l * .6);
      gl_FragColor = vec4(col * (1. - uFade), 1.);
    }`,
  });
  finish.uniforms.tRay.value = scenePass.rays[1].texture;
  comp.addPass(finish);
  return { comp, bloom, u: finish.uniforms, sp: scenePass };
}

// Planar mirror: re-renders the world from below the wet road or water surface
export class Mirror {
  constructor(renderer, scene) {
    this.r = renderer;
    this.scene = scene;
    this.cam = new THREE.PerspectiveCamera();
    this.rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 0 });
    U.uRefl.value = this.rt.texture;
    this.kind = null;
    this.k = 0;
    this.on = true;
  }
  setSize(width, height) {
    this.sz = [width, height];
    const scale = this.q === 'low' ? 0.33 : this.q === 'ultra' ? 0.65 : 0.5;
    this.rt.setSize(Math.max(4, (width * scale) | 0), Math.max(4, (height * scale) | 0));
  }
  update(dt, mainCamera, want, hide) {
    // want: {kind, p, n} or null
    if (!this.on) want = null;
    const same = want && want.kind === this.kind;
    this.k += ((same ? 1 : 0) - this.k) * (1 - Math.exp(-dt * 7));
    if (!same && this.k < 0.03) {
      this.k = 0;
      this.kind = want ? want.kind : null;
    }
    if (same) this.last = want;
    U.uReflK.value = this.k;
    U.uReflW.value = this.kind === 'water' ? 1 : 0;
    if (!this.kind || !this.last || this.k <= 0) {
      U.uReflK.value = 0;
      return;
    }
    const { p: point, n: normal } = this.last;
    const camera = this.cam;
    const eye = mainCamera.position;
    const toEye = point.clone().sub(eye);
    if (toEye.dot(normal) > 0) {
      U.uReflK.value = 0;
      return;
    }
    // outside Ultra the mirror redraws every other frame and is re-aligned to the camera in between
    if (this.q !== 'ultra' && this.abs && this.shot === this.kind && (this.odd = !this.odd)) {
      const rotation = this.abs.clone();
      const elements = rotation.elements;
      elements[12] -= eye.x;
      elements[13] -= eye.y;
      elements[14] -= eye.z;
      U.uReflM.value.copy(this.bp).multiply(rotation.invert());
      U.uReflP.value.w = normal.dot(toEye);
      return;
    }
    this.shot = this.kind;
    const forward = new THREE.Vector3(0, 0, -1).transformDirection(mainCamera.matrixWorld);
    const up = new THREE.Vector3(0, 1, 0).transformDirection(mainCamera.matrixWorld);
    camera.position.copy(toEye).reflect(normal).negate().add(point);
    camera.up.copy(up).reflect(normal);
    camera.lookAt(camera.position.clone().add(forward.reflect(normal)));
    camera.far = mainCamera.far;
    camera.near = mainCamera.near;
    camera.updateMatrixWorld();
    camera.projectionMatrix.copy(mainCamera.projectionMatrix);
    const relative = camera.matrixWorld.clone();
    relative.setPosition(camera.position.x - eye.x, camera.position.y - eye.y, camera.position.z - eye.z);
    this.abs = camera.matrixWorld.clone();
    this.bp = new THREE.Matrix4()
      .set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1)
      .multiply(camera.projectionMatrix);
    U.uReflM.value
      .set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1)
      .multiply(camera.projectionMatrix)
      .multiply(relative.invert());
    U.uReflP.value.set(normal.x, normal.y, normal.z, normal.dot(toEye));
    const plane = new THREE.Plane()
      .setFromNormalAndCoplanarPoint(normal, point)
      .applyMatrix4(camera.matrixWorldInverse);
    const clipPlane = new THREE.Vector4(plane.normal.x, plane.normal.y, plane.normal.z, plane.constant);
    const projection = camera.projectionMatrix.elements;
    const corner = new THREE.Vector4(
      (Math.sign(clipPlane.x) + projection[8]) / projection[0],
      (Math.sign(clipPlane.y) + projection[9]) / projection[5],
      -1,
      (1 + projection[10]) / projection[14],
    );
    clipPlane.multiplyScalar(2 / clipPlane.dot(corner));
    projection[2] = clipPlane.x;
    projection[6] = clipPlane.y;
    projection[10] = clipPlane.z + 1;
    projection[14] = clipPlane.w;
    const wasVisible = hide.map((object) => object.visible);
    const autoUpdate = this.r.shadowMap.autoUpdate;
    hide.forEach((object) => (object.visible = false));
    this.r.shadowMap.autoUpdate = false;
    const before = this.r.getRenderTarget();
    this.r.setRenderTarget(this.rt);
    this.r.clear();
    this.r.render(this.scene, camera);
    this.r.setRenderTarget(before);
    this.r.shadowMap.autoUpdate = autoUpdate;
    hide.forEach((object, i) => (object.visible = wasVisible[i]));
  }
}
