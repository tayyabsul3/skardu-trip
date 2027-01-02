// Things that appear while you are stopped: the tent with its campfire, and the petrol hose
import * as THREE from 'three';
import { std } from '../engine/gfx.js';
import { clamp, smooth, WIDE } from '../../model/world.js';

const vec = (x, y, z) => new THREE.Vector3(x, y, z);

function tentShape() {
  const half = 1.05;
  const height = 1.35;
  const length = 1.3;
  const [frontLeft, frontRight, top] = [
    vec(-half, 0, length),
    vec(half, 0, length),
    vec(0, height, length * 0.8),
  ];
  const [backLeft, backRight, topBack] = [
    vec(-half, 0, -length),
    vec(half, 0, -length),
    vec(0, height, -length * 0.8),
  ];
  const triangles = [
    frontLeft,
    topBack,
    backLeft,
    frontLeft,
    top,
    topBack,
    frontRight,
    backRight,
    topBack,
    frontRight,
    topBack,
    top,
    backRight,
    backLeft,
    topBack,
    frontLeft,
    frontRight,
    top,
  ];
  const geometry = new THREE.BufferGeometry().setFromPoints(triangles);
  geometry.computeVertexNormals();
  return geometry;
}

export class Campsite {
  constructor(scene, world) {
    this.world = world;
    this.group = new THREE.Group();
    this.firePosition = new THREE.Vector3();

    this.tent = new THREE.Group();
    const cloth = new THREE.Mesh(tentShape(), std('#c8602f', 0.85, 0, { side: THREE.DoubleSide }));
    const door = new THREE.Mesh(
      new THREE.BufferGeometry().setFromPoints([
        vec(-0.5, 0.02, 1.32),
        vec(0.5, 0.02, 1.32),
        vec(0, 1.1, 1.13),
      ]),
      std('#2a1d16', 1, 0, { side: THREE.DoubleSide }),
    );
    door.geometry.computeVertexNormals();
    this.tent.add(cloth, door);

    this.fire = new THREE.Group();
    for (let i = 0; i < 5; i++) {
      const log = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 0.7, 7), std('#3b2616', 1));
      log.rotation.set(1.25, 0, 0);
      log.rotation.order = 'YXZ';
      log.rotation.y = (i / 5) * Math.PI * 2;
      log.position.y = 0.1;
      this.fire.add(log);
    }
    for (let i = 0; i < 9; i++) {
      const stone = new THREE.Mesh(new THREE.DodecahedronGeometry(0.11), std('#77726a', 1));
      stone.position.set(Math.cos(i * 0.7) * 0.5, 0.04, Math.sin(i * 0.7) * 0.5);
      this.fire.add(stone);
    }
    this.flames = [0, 1, 2].map((i) => {
      const color = new THREE.Color(['#ff7a1f', '#ffb02e', '#fff0a0'][i]).multiplyScalar(2.4);
      const flame = new THREE.Mesh(
        new THREE.ConeGeometry(0.2 - i * 0.055, 0.7 - i * 0.16, 9),
        new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.8 }),
      );
      this.fire.add(flame);
      return flame;
    });
    this.fire.position.set(0.4, 0, 3.1);
    this.group.add(this.tent, this.fire);
    this.group.traverse((part) => (part.castShadow = part.isMesh));
    for (const flame of this.flames) flame.castShadow = false;
    this.group.visible = this.fire.visible = false;
    scene.add(this.group);
  }

  update(dt, { stop, stopTime, weather, particles }) {
    const camping = stop?.type === 'camp';
    if (!camping) {
      this.group.visible = this.fire.visible = false;
      return;
    }
    if (!this.group.visible) {
      const place = this.world.at(stop.park.s + 1.5, stop.park.d + Math.sign(stop.park.d) * 3.6);
      this.group.position.set(place.x, this.world.height(place.x, place.z, 3), place.z);
      this.group.rotation.y = Math.atan2(-place.tx, -place.tz) + 0.5;
      this.group.visible = true;
    }
    // the poles go up first, then the cloth fills out with a small overshoot
    const progress = clamp((stopTime - 2.6) / 1.6);
    const spring = progress < 1 ? 1 - Math.cos(progress * 7.5) * Math.exp(-progress * 4) : 1;
    this.tent.scale.set(0.35 + 0.65 * smooth(0, 0.6, progress), Math.max(0.02, spring), 1);
    this.tent.visible = progress > 0;

    this.fire.visible = stopTime > 4.6;
    if (!this.fire.visible) return;
    this.fire.updateWorldMatrix(true, false);
    this.firePosition.setFromMatrixPosition(this.fire.matrixWorld).y += 0.7;
    this.flames.forEach((flame, i) => {
      const flicker = 0.8 + Math.sin(weather.t * (11 + i * 4) + i) * 0.18 + Math.sin(weather.t * 23) * 0.08;
      flame.scale.set(1, flicker, 1);
      flame.position.set(Math.sin(weather.t * 6 + i) * 0.03, 0.36 * flicker, 0);
    });
    if (Math.random() < dt * 5) {
      const { x, y, z } = this.firePosition;
      particles.emit(x, y, z, 0, 0.9, 0, 0.3, 2.4, 0.16, [0.5, 0.48, 0.46]);
    }
  }
}

/** Runs from the pump to the tank while petrol is flowing. */
export class FuelHose {
  constructor(scene, world) {
    this.world = world;
    this.hose = new THREE.Mesh(new THREE.BufferGeometry(), std('#141414', 0.6));
    this.nozzle = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.026, 0.24, 10), std('#b9bcc0', 0.25, 1));
    this.nozzle.rotation.set(0.5, 0, 0.5);
    for (const part of [this.hose, this.nozzle]) {
      part.castShadow = true;
      part.frustumCulled = false;
      part.visible = false;
      scene.add(part);
    }
  }

  update({ filling, stop, bike }) {
    const flowing = !!filling?.on && stop?.type === 'fuel';
    if (flowing && !this.hose.visible) {
      const place = this.world.at(stop.s + 1.9, -11.84 - WIDE);
      const pump = vec(place.x, this.world.height(place.x, place.z, 3) + 1.35, place.z);
      const tank = bike.body.localToWorld(bike.filler?.clone() || vec(0, 1.02, -0.02));
      const sag = pump.clone().lerp(tank, 0.5);
      sag.y = Math.min(pump.y, tank.y) - 0.75;
      const above = tank.clone().add(vec(0, 0.2, 0));
      const curve = new THREE.CatmullRomCurve3([pump, sag, above.clone().lerp(sag, 0.2), above]);
      this.hose.geometry.dispose();
      this.hose.geometry = new THREE.TubeGeometry(curve, 28, 0.022, 8);
      this.nozzle.position.copy(tank).add(vec(0, 0.1, 0));
    }
    this.hose.visible = this.nozzle.visible = flowing;
  }
}
