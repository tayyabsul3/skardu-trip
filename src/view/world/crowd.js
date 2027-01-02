// The people beside the road: they stroll, chat, turn their heads, wave, and step back when you come too close.
// All of them are drawn in two calls (standing and sitting), the graphics card moves their arms and legs
import * as THREE from 'three';
import { clamp, lerp, smooth } from '../../model/world.js';
import { patch, shading } from '../engine/gfx.js';
import { gatherings, farShape, standingShape, sittingShape } from './people.js';

const MOST = 150; // of each kind
const SEEN = 135; // metres from you
const ROUGH = [32, 14]; // further away they are drawn with fewer triangles: full and lite quality
const AWAKE = 60; // closer than this they do things
const STROLL = 15; // metres from where they started
const PACE = [0.95, 1.45]; // metres per second
const FRIENDS = 2.4; // people this close together chat
const DANGER = { ahead: 1.5, across: 3.4, speed: 5 }; // seconds ahead, metres beside your line, units per second
const STEP_BACK = 1.7;
const SIZE = 0.3; // half the room a person needs
const APART = 0.82; // metres between two people, from middle to middle
const SIDESTEP = 1; // round somebody who stands in the way

/** Moves the limbs. aPart: limb and colour of a corner. drop: how much lower somebody sitting is. */
const pose = (drop) => /* glsl */ `
  attribute vec2 aPart; attribute vec4 iPose, iMood; attribute vec3 iCloth, iVest, iScarf;
  const float DROP = ${drop.toFixed(2)};
  void turnX(inout vec3 p, inout vec3 n, vec3 at, float a){ float c = cos(a), s = sin(a); p -= at; p.yz = vec2(c * p.y - s * p.z, s * p.y + c * p.z); p += at; n.yz = vec2(c * n.y - s * n.z, s * n.y + c * n.z); }
  void turnY(inout vec3 p, inout vec3 n, float a){ float c = cos(a), s = sin(a); p.xz = vec2(c * p.x + s * p.z, -s * p.x + c * p.z); n.xz = vec2(c * n.x + s * n.z, -s * n.x + c * n.z); }
  void turnZ(inout vec3 p, inout vec3 n, vec3 at, float a){ float c = cos(a), s = sin(a); p -= at; p.xy = vec2(c * p.x - s * p.y, s * p.x + c * p.y); p += at; n.xy = vec2(c * n.x - s * n.y, s * n.x + c * n.y); }
  void posePerson(inout vec3 p, inout vec3 n){
    float limb = aPart.x, tone = aPart.y, stride = iPose.y, wave = iPose.z, talk = iMood.x, scared = iMood.y, hat = iMood.w;
    // heads come wrapped, with a cap, or bare
    if ((tone > 3.5 && tone < 4.5 && hat > .5) || (tone > 4.5 && tone < 5.5 && (hat < .5 || hat > 1.5)) || (tone > 5.5 && hat < .5)) { p = vec3(0.); return; }
    float swing = sin(iPose.x) * stride;
    if (limb > .5 && limb < 2.5) { float side = limb < 1.5 ? -1. : 1.; turnX(p, n, vec3(side * .1, .9, 0.), side * swing * .55); }
    if (limb > 2.5 && limb < 6.5) {
      float side = (limb < 3.5 || (limb > 4.5 && limb < 5.5)) ? -1. : 1.; bool fore = limb > 4.5; vec3 shoulder = vec3(side * .235, 1.42 + DROP, 0.), elbow = vec3(side * .28, 1.12 + DROP, 0.);
      float up = side > 0. ? wave : 0., beat = sin(iPose.x * 1.7 + side) * .5 + .5;
      if (fore) { turnX(p, n, elbow, -stride * .35 - talk * (.75 + beat * .55) - scared * 1.3); turnZ(p, n, elbow, up * (.35 + sin(uTime * 9.) * .45)); }
      turnX(p, n, shoulder, -side * swing * .5 - talk * .22 * beat - scared * .7); turnZ(p, n, shoulder, side * (scared * .35) + up * 2.45);
    }
    if (limb > 6.5) turnY(p, n, iPose.w);
    p.y += abs(sin(iPose.x)) * stride * .025; turnX(p, n, vec3(0., .1, 0.), -scared * .16);
  }`;
const TONES =
  'aPart.y < .5 ? iCloth : aPart.y < 1.5 ? iVest : aPart.y < 2.5 || aPart.y > 6.5 ? mix(vec3(.19,.075,.034), vec3(.37,.165,.078), iMood.z) : aPart.y < 3.5 ? vec3(.023,.012,.007) : aPart.y < 5.5 ? iScarf : vec3(.011,.007,.005)';

function makeMaterials(drop) {
  const pars = pose(drop);
  const material = patch(new THREE.MeshStandardMaterial({ roughness: 0.9 }), {
    key: 'crowd' + drop,
    vPars: pars + 'varying vec3 vTint;',
    vert: `vec3 turned = normal; posePerson(transformed, turned); vTint = ${TONES}; vNormal = normalize(normalMatrix * mat3(instanceMatrix) * turned);`,
    fPars: 'varying vec3 vTint;',
    frag: {
      // folds and dust in the cloth
      color_fragment:
        'vec4 fold = texture2D(uNoise, vWP.xz * 1.3 + vWP.y * vec2(.35, .9)); diffuseColor.rgb = vTint * (.5 + fold.g * .36 + fold.b * .2);',
    },
  });
  const shadow = new THREE.MeshDepthMaterial();
  shadow.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nconst float uTime = 0.;' + pars)
      .replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\nvec3 turned = vec3(0., 1., 0.); posePerson(transformed, turned);',
      );
  };
  shadow.customProgramCacheKey = () => 'crowd-shadow' + drop;
  return { material, shadow };
}

class Group {
  constructor(scene, geometry, drop) {
    const { material, shadow } = makeMaterials(drop);
    this.mesh = new THREE.InstancedMesh(geometry, material, MOST);
    this.data = {};
    for (const [name, size] of [
      ['iPose', 4],
      ['iMood', 4],
      ['iCloth', 3],
      ['iVest', 3],
      ['iScarf', 3],
    ]) {
      this.data[name] = new THREE.InstancedBufferAttribute(new Float32Array(MOST * size), size);
      geometry.setAttribute(name, this.data[name]);
    }
    Object.assign(this.mesh, { customDepthMaterial: shadow, castShadow: true, receiveShadow: true });
    this.mesh.frustumCulled = false;
    this.mesh.count = 0;
    scene.add(this.mesh);
  }
  put(one, matrix) {
    const i = this.mesh.count;
    if (i >= MOST) return;
    this.mesh.count++;
    const { iPose, iMood, iCloth, iVest, iScarf } = this.data;
    this.mesh.setMatrixAt(i, matrix);
    iPose.setXYZW(i, one.phase, one.stride, one.wave, one.head);
    iMood.setXYZW(i, one.talk, one.scared, one.skin, one.hat);
    iCloth.setXYZ(i, ...one.cloth);
    iVest.setXYZ(i, ...one.vest);
    iScarf.setXYZ(i, ...one.scarf);
  }
  send() {
    if (!this.mesh.count) return;
    this.mesh.instanceMatrix.needsUpdate = true;
    for (const name in this.data) this.data[name].needsUpdate = true;
  }
}

const turn = (from, to) => Math.atan2(Math.sin(to - from), Math.cos(to - from));
const ease = (dt, rate) => 1 - Math.exp(-dt * rate);

export class Crowd {
  constructor(scene, world, road) {
    this.world = world;
    this.road = road;
    this.standing = new Group(scene, standingShape(), 0);
    this.far = new Group(scene, farShape(), 0);
    this.sitting = new Group(scene, sittingShape(), -0.42);
    this.groups = [this.standing, this.far, this.sitting];
    this.matrix = new THREE.Matrix4();
    this.turned = new THREE.Matrix4();
    this.spot = {};
    this.awake = []; // near you
    this.time = 0;
  }

  /** The first time somebody is seen: where they are along the road, and whom they are with. */
  settle(one, people) {
    const near = this.world.road(one.x, one.z);
    one.s = one.home = (near?.i ?? 0) * this.world.step;
    const p = this.world.at(one.s, 0, this.spot);
    one.d = one.homeD = (one.z - p.z) * p.tx - (one.x - p.x) * p.tz;
    this.makeRoom(one, people);
    one.with = people.find(
      (other) =>
        other !== one && !other.sits && Math.hypot(other.x - one.x, other.z - one.z) < FRIENDS && !one.sits,
    );
    if (one.with) one.walks = false;
    one.faces = one.yaw;
    one.going = Math.random() < 0.5 ? 1 : -1;
    one.wait = Math.random() * 3;
    one.pace = lerp(...PACE, Math.random());
    one.friendly = Math.random() < 0.3;
  }

  /** Somebody else who stands, or soon stands, less than APART from this spot. */
  inTheWay(one, x, z, room = APART) {
    for (const other of this.awake)
      if (other !== one && Math.abs(other.x - x) < room && Math.hypot(other.x - x, other.z - z) < room)
        return other;
    return null;
  }

  /** Nobody starts inside somebody else. */
  makeRoom(one, people) {
    const crowded = ({ x, z }) =>
      people.some((other) => other !== one && Math.hypot(other.x - x, other.z - z) < APART);
    if (one.sits || !crowded(one)) return;
    for (let ring = 1; ring <= 3; ring++)
      for (let i = 0; i < 8; i++) {
        const [s, d] = [one.s + Math.cos(i * 0.785) * ring * 0.6, one.d + Math.sin(i * 0.785) * ring * 0.6];
        const { x, z } = this.world.at(s, d, this.spot);
        if (crowded({ x, z }) || !this.isFree(s, d)) continue;
        Object.assign(one, { s, d, x, z, home: s, homeD: d });
        return;
      }
  }

  isFree(s, d, one = null) {
    const p = this.world.at(s, d, this.spot);
    const y = this.world.height(p.x, p.z, 3);
    if (Math.abs(y - p.y) > 1.2) return false;
    if (one && this.inTheWay(one, p.x, p.z)) return false;
    for (const solids of this.road.solidsNear(s)) if (solids.push(p.x, p.z, y, SIZE)) return false;
    for (const item of this.road.obstaclesNear(s)) {
      const [along, across] = [Math.abs(item.s - s), Math.abs(item.d - d)];
      if (item.length && along < item.length / 2 + SIZE && across < item.halfWidth + SIZE) return false;
      if (Math.hypot(along, across) < item.radius + SIZE) return false;
    }
    return true;
  }

  stroll(one, dt) {
    one.wait -= dt;
    let speed = 0;
    if (one.wait < 0) {
      one.look = (one.look ?? 0) - dt;
      const way = one.s + one.going * one.pace * dt;
      if (one.look < 0) {
        one.look = 0.4;
        const tooFar = (one.s - one.home) * one.going > STROLL;
        const ahead = one.s + one.going * 1.3;
        const beside = [0, SIDESTEP, -SIDESTEP].find((by) => this.isFree(ahead, one.homeD + by, one));
        if (!tooFar && beside !== undefined) one.lane = one.homeD + beside;
        else {
          one.going *= -1;
          one.wait = 1 + Math.random() * 5;
          return 0;
        }
      }
      const next = this.world.at(way, one.d, this.spot);
      const other = this.inTheWay(one, next.x, next.z);
      const closer =
        other &&
        Math.hypot(other.x - next.x, other.z - next.z) < Math.hypot(other.x - one.x, other.z - one.z);
      one.d += clamp((one.lane ?? one.d) - one.d, -0.9 * dt, 0.9 * dt);
      if (closer) return 0; // waits until there is room
      one.s = way;
      speed = one.pace;
    }
    return speed;
  }

  /** Whoever walks gives way, those who stand stay where they are. */
  keepApart(one) {
    for (const other of this.awake) {
      const [x, z] = [one.x - other.x, one.z - other.z];
      const gap = Math.hypot(x, z);
      if (other === one || gap > APART - 0.05) continue;
      const { tx, tz } = this.world.at(one.s, one.d, this.spot);
      const by = Math.min(0.05, (APART - gap) * (other.walks ? 0.5 : 1));
      const [alongX, alongZ] = gap > 0.01 ? [x / gap, z / gap] : [tx, tz];
      one.s += (alongX * tx + alongZ * tz) * by;
      one.d += (alongZ * tx - alongX * tz) * by;
    }
  }

  live(one, dt, you) {
    const { world } = this;
    const ahead = (one.s - you.s) * you.way;
    const beside = one.d - you.d;
    const far = Math.hypot(ahead, beside);
    // a bike comes straight at them: back off, away from the road
    const danger =
      !one.sits &&
      you.v > DANGER.speed &&
      ahead > -1 &&
      ahead < you.v * DANGER.ahead + 2 &&
      Math.abs(beside) < DANGER.across &&
      Math.abs(you.d) > 5.5;
    if (danger && !one.fled) {
      const out = Math.sign(beside) || Math.sign(one.d) || 1;
      for (const way of [out, -out])
        if (this.isFree(one.s, one.d + way * STEP_BACK, one)) {
          one.fled = way;
          break;
        }
      one.fled ||= 0.01;
      one.calm = 2.5;
    }
    one.calm = (one.calm || 0) - dt;
    if (one.calm < 0) one.fled = 0;
    const away = one.fled ? one.fled * STEP_BACK : 0;
    const before = one.back || 0;
    one.back = before + clamp(away - before, -1.1 * dt, 4.6 * dt * (one.fled > 0 ? 1 : 0) + 1.1 * dt);
    if (one.fled < 0) one.back = Math.max(away, before - 4.6 * dt);
    one.scared = lerp(one.scared, one.fled ? 1 : 0, ease(dt, one.fled ? 14 : 2.5));

    const speed = one.walks && !one.fled ? this.stroll(one, dt) : 0;
    if (one.walks) this.keepApart(one);
    const moving = Math.abs(one.back - before) / Math.max(dt, 1e-3);
    one.stride = lerp(one.stride, clamp((speed + moving) / 1.2), ease(dt, 8));
    const talking = one.with && Math.sin(this.time * 0.45 + one.beat) > 0.1;
    one.talk = lerp(one.talk, talking ? 1 : 0, ease(dt, 3));
    one.phase += dt * (one.stride > 0.05 ? 1.1 + (speed + moving) * 4.3 : one.talk > 0.1 ? 2.6 : 0.6);

    if (one.walks || one.back) {
      const p = world.at(one.s, one.d + one.back, this.spot);
      Object.assign(one, { x: p.x, z: p.z });
      one.sink = (one.sink ?? 0) - dt;
      if (one.sink < 0) {
        one.sink = 0.15;
        one.ground = world.height(p.x, p.z, 3);
      }
      one.y = lerp(one.y, one.ground, ease(dt, 10));
      if (speed) one.faces = Math.atan2(p.tx * one.going, p.tz * one.going);
    } else if (one.with) one.faces = Math.atan2(one.with.x - one.x, one.with.z - one.z);
    one.yaw += turn(one.yaw, one.faces) * ease(dt, 5);

    // heads follow you, and some wave
    const toYou = turn(one.yaw, Math.atan2(you.x - one.x, you.z - one.z));
    const watching = far < 34 && Math.abs(toYou) < 1.9;
    const idle = Math.sin(this.time * 0.37 + one.beat * 2) * 0.5;
    one.head = lerp(one.head, watching ? clamp(toYou, -1.15, 1.15) : idle, ease(dt, 4));
    const greets =
      one.friendly && ahead > -4 && ahead < 26 && Math.abs(beside) < 16 && !one.fled && you.v > 1;
    one.wave = lerp(one.wave, greets ? 1 : 0, ease(dt, 6));
  }

  /** People a bike could ride into, like the other obstacles beside the road. */
  *near(s) {
    for (const one of this.awake)
      if (!one.sits && Math.abs(one.s - s) < 4)
        yield { s: one.s, d: one.d + (one.back || 0), radius: SIZE - 0.04, kind: 'person' };
  }

  update(dt, { here, trip, motion }) {
    this.time += dt;
    const you = { ...here, s: trip.s, d: trip.d, v: trip.v, way: Math.cos(motion.heading) < 0 ? -1 : 1 };
    for (const { mesh } of this.groups) mesh.count = 0;
    const rough = ROUGH[shading.lite ? 1 : 0];
    const awake = []; // the list of the last picture stays complete while they look round
    for (const people of [...[...this.road.ch.values()].map((stretch) => stretch.people), ...gatherings])
      for (const one of people) {
        const far = Math.hypot(one.x - here.x, one.z - here.z);
        if (far > SEEN) continue;
        if (one.s === undefined) this.settle(one, people);
        if (far < AWAKE) {
          awake.push(one);
          this.live(one, Math.min(dt, 0.1), you);
        }
        this.matrix.makeRotationY(one.yaw).setPosition(one.x, one.y, one.z);
        const size = one.size * smooth(SEEN, SEEN - 12, far);
        this.matrix.multiply(this.turned.makeScale(size, size, size));
        (one.sits ? this.sitting : far < rough ? this.standing : this.far).put(one, this.matrix);
      }
    this.awake = awake;
    for (const group of this.groups) group.send();
  }
}
