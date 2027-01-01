import * as THREE from 'three';
import { U, makeSky, GLSL_SKY } from '../engine/gfx.js';
import { clamp, lerp, smooth } from '../../model/world.js';

export const WX = {
  clear: { label: 'Clear', cloud: 0.18, dark: 0, fog: 1, wind: 0.35, rain: 0, snow: 0, wet: 0 },
  fair: { label: 'Fair clouds', cloud: 0.5, dark: 0.08, fog: 1.2, wind: 0.5, rain: 0, snow: 0, wet: 0 },
  overcast: { label: 'Overcast', cloud: 0.92, dark: 0.62, fog: 2.4, wind: 0.7, rain: 0, snow: 0, wet: 0.15 },
  rain: { label: 'Rain', cloud: 1, dark: 0.8, fog: 5, wind: 0.9, rain: 0.75, snow: 0, wet: 1 },
  storm: { label: 'Thunderstorm', cloud: 1, dark: 1, fog: 7, wind: 1.6, rain: 1, snow: 0, wet: 1 },
  mist: { label: 'Valley mist', cloud: 0.65, dark: 0.3, fog: 17, wind: 0.15, rain: 0, snow: 0, wet: 0.4 },
  snow: { label: 'Snowfall', cloud: 1, dark: 0.5, fog: 10, wind: 0.6, rain: 0, snow: 0.9, wet: 0.2 },
  dust: { label: 'Dusty wind', cloud: 0.3, dark: 0.1, fog: 6.5, wind: 1.9, rain: 0, snow: 0, wet: 0 },
};
const color = (hex) => new THREE.Color(hex);
// sun elevation (deg): zenith, horizon, sunlight, intensity. Close steps around the horizon keep dawn and dusk slow.
const SKY_KEYS = [
  [-16, color('#050a18'), color('#0d1626'), color('#ff7a4a'), 0],
  [-12, color('#071022'), color('#161e36'), color('#ff7a4a'), 0],
  [-8, color('#0b1630'), color('#2a2c48'), color('#ff7440'), 0],
  [-5, color('#122446'), color('#50425a'), color('#ff7038'), 0],
  [-2.5, color('#1b355e'), color('#8c5f5e'), color('#ff7235'), 0.12],
  [0, color('#274878'), color('#c08062'), color('#ff7d38'), 0.7],
  [2.5, color('#325c94'), color('#dc9e72'), color('#ff9348'), 1.7],
  [5, color('#38689f'), color('#e4b384'), color('#ffa860'), 2.6],
  [9, color('#366baa'), color('#d8c4a6'), color('#ffc486'), 3.4],
  [14, color('#326cb0'), color('#c4cfd2'), color('#ffd9a4'), 3.95],
  [24, color('#2963ab'), color('#b2c7d6'), color('#ffe7c2'), 4.35],
  [35, color('#205aa6'), color('#a3bfd6'), color('#fff0d8'), 4.6],
  [80, color('#1c539e'), color('#9dbbd4'), color('#fff6e6'), 4.9],
];
const MOON_COLOR = color('#9fb6e6');
const MOONRISE = -5; // below this the moon lights the ground; sun and moon are both dark here, so nothing jumps
export class Weather {
  constructor(scene, renderer) {
    this.scene = scene;
    this.cur = { ...WX.clear };
    this.kind = 'clear';
    this.next = 90;
    this.t = 0;
    this.flash = 0;
    this.snowAcc = 0;
    this.wet = 0;
    this.auto = true;
    this.temp = 20;
    this.sky = makeSky();
    scene.add(this.sky);
    this.sun = new THREE.DirectionalLight('#fff', 4);
    this.sun.castShadow = true;
    const shadow = this.sun.shadow;
    shadow.mapSize.set(2048, 2048);
    shadow.camera.left = shadow.camera.bottom = -60;
    shadow.camera.right = shadow.camera.top = 60;
    shadow.camera.near = 1;
    shadow.camera.far = 420;
    shadow.bias = -0.0006;
    shadow.normalBias = 0.06;
    scene.add(this.sun, this.sun.target);
    this.pm = new THREE.PMREMGenerator(renderer);
    this.envScene = new THREE.Scene();
    this.envScene.add(makeSky());
    this.envT = 0;
    this.makePrecip();
    this.makeMist();
    this.sunEl = 40;
  }
  makePrecip() {
    const DROPS = 5200;
    const positions = new Float32Array(DROPS * 6);
    const ends = new Float32Array(DROPS * 2);
    for (let i = 0; i < DROPS; i++) {
      const start = [Math.random(), Math.random(), Math.random()];
      positions.set([...start, ...start], i * 6);
      ends[i * 2 + 1] = 1;
    }
    const rainGeometry = new THREE.BufferGeometry();
    rainGeometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    rainGeometry.setAttribute('e', new THREE.BufferAttribute(ends, 1));
    this.pu = {
      ...U,
      uAmt: { value: 0 },
      uVel: { value: new THREE.Vector3() },
      uOff: { value: new THREE.Vector3() },
    };
    this.rain = new THREE.LineSegments(
      rainGeometry,
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        uniforms: this.pu,
        vertexShader: `attribute float e; uniform float uAmt; uniform vec3 uVel, uOff; varying float vA; void main(){ vec3 B = vec3(34., 20., 34.); vec3 p = mod(position * B - uOff, B) - B * .5; p += uVel * .024 * e; vec4 v = viewMatrix * vec4(p + cameraPosition, 1.); vA = (1. - e * .7) * smoothstep(17., 5., length(p.xz)) * step(fract(position.x * 91.7), uAmt); gl_Position = projectionMatrix * v; }`,
        fragmentShader: `varying float vA; uniform vec3 uHorizon; void main(){ gl_FragColor = vec4(uHorizon * 1.5 + .05, vA * .5); }`,
      }),
    );
    const FLAKES = 7000;
    const seeds = new Float32Array(FLAKES * 3).map(() => Math.random());
    const snowGeometry = new THREE.BufferGeometry();
    snowGeometry.setAttribute('position', new THREE.BufferAttribute(seeds, 3));
    this.su = { ...U, uAmt: { value: 0 }, uOff: { value: new THREE.Vector3() }, uPx: { value: 1 } };
    this.snow = new THREE.Points(
      snowGeometry,
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        uniforms: this.su,
        vertexShader: `uniform float uAmt, uTime, uPx; uniform vec3 uOff; varying float vA; void main(){ vec3 B = vec3(44., 24., 44.); vec3 o = position * B - uOff; o.x += sin(uTime * 1.3 + position.y * 40.) * .7; o.z += cos(uTime * 1.1 + position.x * 50.) * .7; vec3 p = mod(o, B) - B * .5; vec4 v = viewMatrix * vec4(p + cameraPosition, 1.); float d = length(p); vA = smoothstep(22., 9., d) * smoothstep(.5, 1.6, d) * step(fract(position.z * 77.7), uAmt); gl_PointSize = uPx * (22. + 26. * position.x) / max(-v.z, .6); gl_Position = projectionMatrix * v; }`,
        fragmentShader: `varying float vA; uniform vec3 uHorizon; void main(){ float r = length(gl_PointCoord - .5); gl_FragColor = vec4(uHorizon * .9 + .22, smoothstep(.5, .12, r) * vA * .85); }`,
      }),
    );
    for (const object of [this.rain, this.snow]) {
      object.frustumCulled = false;
      object.renderOrder = 20;
      object.visible = false;
      this.scene.add(object);
    }
    this.off = new THREE.Vector3();
  }
  makeMist() {
    // drifting cloud banks hugging the ridges
    const BANKS = 46;
    const geometry = new THREE.PlaneGeometry(1, 1);
    const material = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: { ...U, uA: { value: 0.4 } },
      vertexShader: `varying vec2 vU; varying float vS; varying vec3 vP; void main(){ vU = uv; vec3 c = instanceMatrix[3].xyz; float sx = instanceMatrix[0].x, sy = instanceMatrix[1].y; vS = instanceMatrix[2].z; vec4 v = viewMatrix * vec4(c, 1.); v.xy += position.xy * vec2(sx, sy); vP = c; gl_Position = projectionMatrix * v; }`,
      fragmentShader: `varying vec2 vU; varying float vS; varying vec3 vP; uniform sampler2D uNoise; uniform float uA; ${GLSL_SKY} void main(){ vec2 c = vU - .5; float n = texture2D(uNoise, vU * vec2(.55, .3) + vS + uTime * .002).r * .65 + texture2D(uNoise, vU * vec2(1.4, .8) - vS + uTime * .004).g * .35; float a = smoothstep(.5, .08, length(c * vec2(1., 1.25))) * smoothstep(.36, .7, n + .12); float d = length(vP - cameraPosition); a *= uA * smoothstep(160., 700., d) * smoothstep(6500., 3500., d); vec3 col = mix(uHorizon, uZenith, .25) * 1.02 + uSunCol * (.1 + .13 * vU.y); gl_FragColor = vec4(aerial(col, vP), a); }`,
    });
    this.mist = new THREE.InstancedMesh(geometry, material, BANKS);
    this.mist.frustumCulled = false;
    this.mist.renderOrder = 10;
    this.scene.add(this.mist);
    this.mp = Array.from({ length: BANKS }, () => null);
  }
  placeMist(around, world) {
    const matrix = new THREE.Matrix4();
    this.mp.forEach((isFar, i) => {
      if (!isFar || Math.hypot(isFar.x - around.x, isFar.z - around.z) > 5200) {
        const angle = Math.random() * 6.283;
        const distance = (isFar ? 2600 : 500) + Math.random() * 2500;
        const x = around.x + Math.cos(angle) * distance;
        const z = around.z + Math.sin(angle) * distance;
        const ground = world.demAt(x, z);
        const width = 380 + Math.random() * 900;
        this.mp[i] = { x, z };
        matrix.makeScale(width, width * (0.2 + Math.random() * 0.12), Math.random() * 10);
        matrix.setPosition(x, Math.max(ground + 30, around.y + 60 + Math.random() * 190), z);
        this.mist.setMatrixAt(i, matrix);
        this.mist.instanceMatrix.needsUpdate = true;
      }
    });
  }
  set(kind, immediately) {
    this.kind = kind;
    this.tgt = WX[kind];
    if (immediately) {
      this.cur = { ...WX[kind] };
      this.wet = this.cur.wet;
      this.snowAcc = this.cur.snow ? 0.6 : 0;
    }
    this.next = 100 + Math.random() * 150;
  }
  pick(arid, elevation, month) {
    // plausible weather for the place & season
    const chance = Math.random();
    const winter = month < 3 || month > 10;
    const monsoon = month >= 6 && month <= 8;
    const cold = elevation > (winter ? 1500 : month > 8 || month < 5 ? 3000 : 3900);
    const odds =
      arid > 0.55
        ? [
            ['clear', 0.42],
            ['fair', 0.24],
            ['dust', 0.14],
            ['overcast', 0.12],
            [cold ? 'snow' : 'rain', winter ? 0.12 : 0.08],
          ]
        : [
            ['clear', 0.22],
            ['fair', 0.26],
            ['overcast', 0.14],
            ['mist', 0.12],
            [cold ? 'snow' : 'rain', monsoon || winter ? 0.18 : 0.12],
            [cold ? 'snow' : 'storm', monsoon ? 0.1 : 0.05],
          ];
    let left = odds.reduce((total, entry) => total + entry[1], 0) * chance;
    for (const [kind, weight] of odds) if ((left -= weight) <= 0) return kind === this.kind ? 'fair' : kind;
    return 'clear';
  }
  update(dt, ride) {
    // g: {pos, cam, hour, month, arid, el, vel, world}
    this.t += dt;
    U.uTime.value = this.t;
    if (this.auto && (this.next -= dt) < 0) this.set(this.pick(ride.arid, ride.el, ride.month));
    const current = this.cur;
    const target = this.tgt || WX.clear;
    const ease = 1 - Math.exp(-dt / 9);
    for (const field of ['cloud', 'dark', 'fog', 'wind', 'rain', 'snow'])
      current[field] = lerp(current[field], target[field], ease);
    this.wet = lerp(this.wet, target.wet, 1 - Math.exp(-dt / (target.wet > this.wet ? 12 : 45)));
    this.snowAcc = lerp(
      this.snowAcc,
      target.snow > 0 ? 0.75 : 0,
      1 - Math.exp(-dt / (target.snow ? 40 : 60)),
    );
    // --- real solar geometry for latitude 35N
    const declination = (-23.44 * Math.cos(((ride.month + 0.75 + 0.35) / 12) * 6.283) * Math.PI) / 180;
    const latitude = (35 * Math.PI) / 180;
    const hourAngle = ((ride.hour - 12.1) * 15 * Math.PI) / 180;
    const sunHeight =
      Math.sin(latitude) * Math.sin(declination) +
      Math.cos(latitude) * Math.cos(declination) * Math.cos(hourAngle);
    const east = -Math.cos(declination) * Math.sin(hourAngle);
    const north =
      Math.sin(declination) * Math.cos(latitude) -
      Math.cos(declination) * Math.sin(latitude) * Math.cos(hourAngle);
    const elevation = (Math.asin(sunHeight) * 180) / Math.PI;
    this.sunEl = elevation;
    let i = 0;
    while (i < SKY_KEYS.length - 2 && SKY_KEYS[i + 1][0] < elevation) i++;
    const before = SKY_KEYS[i];
    const after = SKY_KEYS[i + 1];
    const t = clamp((elevation - before[0]) / (after[0] - before[0]));
    const mixed = (column) => before[column].clone().lerp(after[column], t);
    const zenith = mixed(1);
    const horizon = mixed(2);
    const sunColor = mixed(3);
    const night = smooth(1, -11, elevation);
    const moon = elevation < MOONRISE;
    U.uNight.value = night;
    U.uMoon.value = smooth(MOONRISE, -11, elevation);
    let sunPower = lerp(before[4], after[4], t);
    const sunDirection = U.uSunDir.value;
    // the sky keeps its glow around the sun long after the ground has lost the light
    U.uSkySun.value.set(east, Math.max(sunHeight, -0.3), -north).normalize();
    const skyGlow = Math.max(sunPower, 1.1 * smooth(-13, 0, elevation)) * (1 - current.dark * 0.93);
    U.uSkySunCol.value.copy(sunColor).multiplyScalar(Math.min(1.5, skyGlow * 0.42));
    const moonPower = 0.42 * smooth(MOONRISE, -13, elevation);
    U.uMoonCol.value.copy(MOON_COLOR).multiplyScalar(moonPower * 0.42 * (1 - current.dark * 0.93));
    if (moon) {
      sunDirection.copy(U.uMoonDir.value);
      sunPower = moonPower;
      sunColor.copy(MOON_COLOR);
    } else sunDirection.set(east, Math.max(sunHeight, 0.015), -north).normalize();
    const brightness = (tint) => tint.r * 0.3 + tint.g * 0.55 + tint.b * 0.15;
    const greyZenith = new THREE.Color(1, 1.03, 1.08).multiplyScalar(
      brightness(zenith) * 1.5 + 0.02 * (1 - night),
    );
    const greyHorizon = new THREE.Color(1, 1.02, 1.05).multiplyScalar(brightness(horizon) * 0.82);
    zenith.lerp(greyZenith, current.dark * 0.85);
    horizon.lerp(greyHorizon, current.dark * 0.8);
    zenith.multiplyScalar(1 - current.dark * 0.35);
    horizon.multiplyScalar(1 - current.dark * 0.42);
    if (this.kind === 'dust' || current.dust) {
      current.dust = lerp(current.dust || 0, this.kind === 'dust' ? 1 : 0, ease);
      horizon.lerp(new THREE.Color('#c79f6b').multiplyScalar(brightness(horizon) * 1.7), current.dust * 0.6);
      if (current.dust < 0.01) current.dust = 0;
    }
    const dust =
      (U.uGrit.value = lerp(ride.grit, U.uGrit.value, this.t < 1 ? 0 : 1 - ease)) * (1 - current.dark * 0.6);
    const smog = new THREE.Color('#c9c0b0').multiplyScalar(brightness(horizon) * 1.25);
    horizon.lerp(smog, dust * 0.85);
    zenith.lerp(smog.clone().multiplyScalar(0.6), dust * 0.86);
    const hiAlt = smooth(1500, 4200, ride.el);
    zenith.lerp(zenith.clone().multiplyScalar(0.62), hiAlt * (1 - current.dark)); // deeper sky in thin air
    sunPower *= (1 - current.dark * 0.93) * (1 - dust * 0.22);
    if (current.rain > 0.85 && this.kind === 'storm' && Math.random() < dt * 0.13) {
      this.flash = 1;
      this.thunder?.(0.5 + Math.random() * 3);
    }
    this.flash *= Math.exp(-dt * 7);
    const flash = this.flash * (0.6 + 0.4 * Math.sin(this.t * 70));
    U.uFlash.value = flash * 0.9;
    U.uZenith.value.copy(zenith);
    U.uHorizon.value.copy(horizon);
    U.uSunCol.value.copy(sunColor).multiplyScalar(Math.min(1.5, sunPower * 0.42));
    U.uGlow.value = 1 - current.dark * 0.8;
    U.uCloud.value = current.cloud;
    U.uCloudDark.value = current.dark;
    U.uWind.value = current.wind;
    U.uWet.value = this.wet;
    U.uSnow.value = this.snowAcc;
    U.uFogD.value =
      (1 / lerp(15000, 26000, hiAlt)) *
      current.fog *
      (1 + smooth(12, 2, Math.abs(elevation)) * 0.6) *
      (1 + dust * 2.6);
    U.uFogH.value = lerp(210, 120, smooth(8, 17, current.fog));
    const line = [2100, 2100, 2700, 3400, 3900, 4200, 4500, 4600, 4500, 3900, 2900, 2300][ride.month];
    U.uSnowLine.value = line * ride.world.w.vs;
    U.uAutumn.value = [0.5, 0.3, 0, 0, 0, 0, 0, 0, 0.35, 1, 1, 0.7][ride.month];
    this.sun.color.copy(sunColor);
    this.sun.intensity = sunPower + flash * 2;
    const texel = 120 / 2048;
    const focus = ride.pos.clone().addScaledVector(ride.fwd, 26);
    focus.x = Math.round(focus.x / texel / 8) * texel * 8;
    focus.z = Math.round(focus.z / texel / 8) * texel * 8;
    this.sun.target.position.copy(focus);
    this.sun.position.copy(focus).addScaledVector(sunDirection, 200);
    this.sun.target.updateMatrixWorld();
    // --- image-based ambient straight from the live sky
    this.envT -= dt;
    if (this.envT < 0) {
      this.envT = Math.abs(elevation) < 14 ? 0.7 : 2.5; // follow dawn and dusk closely
      const environment = this.env;
      const flashLevel = U.uFlash.value;
      U.uFlash.value = 0;
      this.env = this.pm.fromScene(this.envScene, 0.02, 0.1, 100);
      U.uFlash.value = flashLevel;
      this.scene.environment = this.env.texture;
      environment?.dispose();
    }
    this.scene.environmentIntensity = 1.0 + night * 2.4 + flash;
    const windX = Math.sin(this.t * 0.05) * current.wind * 6 + 1.5;
    const fallVelocity = this.pu.uVel.value.set(windX, -13, windX * 0.5).sub(ride.vel);
    this.off.addScaledVector(fallVelocity, dt * -1);
    this.rain.visible = current.rain > 0.02;
    this.pu.uAmt.value = current.rain;
    this.pu.uOff.value.copy(this.off).multiplyScalar(1);
    this.snow.visible = current.snow > 0.02;
    this.su.uAmt.value = current.snow;
    this.so = (this.so || new THREE.Vector3()).addScaledVector(
      new THREE.Vector3(windX * 0.5, -1.7, windX * 0.3).sub(ride.vel),
      -dt,
    );
    this.su.uOff.value.copy(this.so);
    this.su.uPx.value = (innerHeight / 700) * devicePixelRatio;
    this.mist.material.uniforms.uA.value =
      clamp(0.12 + current.cloud * 0.42 + (this.kind === 'mist' ? 0.3 : 0)) * (1 - night * 0.6);
    this.mist.material.uniforms.uTime = U.uTime;
    this.placeMist(ride.pos, ride.world);
    // --- temperature: season, lapse rate, time of day
    const base = [11, 14, 19, 25, 31, 36, 34, 32, 30, 25, 18, 12][ride.month];
    this.temp =
      base -
      (ride.el - 500) * 0.0062 +
      Math.cos(((ride.hour - 15) / 24) * 6.283) * 5.5 -
      2 -
      current.rain * 5 -
      current.snow * 5;
    this.exposure =
      lerp(1.0, 1.85, night) * lerp(1, 1.32, current.dark) * lerp(1, 1.12, smooth(8, -2, elevation));
    return this;
  }
}

// soft particles: tyre dust, spray, exhaust, chai steam
export class Puffs {
  constructor(scene, COUNT = 160) {
    this.n = COUNT;
    this.i = 0;
    this.p = Array.from({ length: COUNT }, () => ({
      a: 1,
      l: 1,
      x: 0,
      y: -1e4,
      z: 0,
      vx: 0,
      vy: 0,
      vz: 0,
      s: 1,
    }));
    const geometry = new THREE.BufferGeometry();
    this.pos = new Float32Array(COUNT * 3);
    this.dat = new Float32Array(COUNT * 3);
    this.col = new Float32Array(COUNT * 3);
    geometry.setAttribute('position', new THREE.BufferAttribute(this.pos, 3));
    geometry.setAttribute('dat', new THREE.BufferAttribute(this.dat, 3));
    geometry.setAttribute('col', new THREE.BufferAttribute(this.col, 3));
    this.m = new THREE.Points(
      geometry,
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        uniforms: { ...U, uPx: { value: 700 }, uSh: { value: 1 } },
        vertexShader: `attribute vec3 dat, col; varying vec3 vC; varying vec2 vD; uniform float uPx; void main(){ vec4 v = viewMatrix * vec4(position, 1.); vC = col; vD = dat.yz; gl_PointSize = min(uPx * dat.x / max(-v.z, .3), 400.); gl_Position = projectionMatrix * v; }`,
        fragmentShader: `varying vec3 vC; varying vec2 vD; uniform sampler2D uNoise; uniform vec3 uHorizon, uSunCol; uniform float uSh; void main(){ vec2 c = gl_PointCoord - .5; float n = texture2D(uNoise, c * .35 + vD.y).r; float a = smoothstep(.5, .05, length(c)) * smoothstep(.2, .8, n + .2) * vD.x; gl_FragColor = vec4(vC * (uHorizon * .5 + uSunCol * .4 * uSh), a); }`,
      }),
    );
    this.m.frustumCulled = false;
    this.m.renderOrder = 15;
    scene.add(this.m);
  }
  emit(x, y, z, velocityX, velocityY, velocityZ, size, life, alpha, color) {
    const i = (this.i = (this.i + 1) % this.n);
    Object.assign(this.p[i], {
      x,
      y,
      z,
      vx: velocityX,
      vy: velocityY,
      vz: velocityZ,
      s: size,
      a: 0,
      l: life,
      al: alpha,
    });
    this.col.set(color, i * 3);
    this.dat[i * 3 + 2] = Math.random();
  }
  update(dt, windX) {
    this.p.forEach((slot, i) => {
      slot.a += dt / slot.l;
      if (slot.a >= 1) {
        this.dat[i * 3 + 1] = 0;
        return;
      }
      slot.x += (slot.vx + windX) * dt;
      slot.y += slot.vy * dt;
      slot.z += slot.vz * dt;
      slot.vx *= 1 - dt * 1.5;
      slot.vz *= 1 - dt * 1.5;
      this.pos[i * 3] = slot.x;
      this.pos[i * 3 + 1] = slot.y;
      this.pos[i * 3 + 2] = slot.z;
      this.dat[i * 3] = slot.s * (0.4 + slot.a * 1.8);
      this.dat[i * 3 + 1] = slot.al * (1 - slot.a) * Math.min(1, slot.a * 8);
    });
    for (const ease of ['position', 'dat', 'col']) this.m.geometry.attributes[ease].needsUpdate = true;
    this.m.material.uniforms.uPx.value = innerHeight * devicePixelRatio * 0.9;
  }
}
