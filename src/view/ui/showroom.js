// The showroom in the trip planner: the bike or car you choose, turning on a stand, and a small picture of each
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { RIDES, canTune, rideSpec } from '../../model/garage.js';
import { newMotion } from '../../model/ride.js';
import { U } from '../engine/gfx.js';
import { renderer } from '../stage.js';
import { makeRide } from '../vehicles/ride.js';

const STILL = {
  ...{ lean: 0, time: 1, wheelSpeed: 0, walking: 0, speed: 0, kmh: 0, steer: 0, braking: false, lamp: 0.25 },
  ...{ footDown: false, standing: false, lookBack: 0, nitro: false, gesture: null, crash: null },
  readings: { gear: 'N', fuel: 1, odometer: 0, highBeam: false, night: 0 },
};
const THUMB = { width: 228, height: 138 };
const SPIN = 0.45; // radians per second
const PAPER = '#e4dcc4';
/** What the bars compare with: the best there is. */
const BEST = { top: 236, acc: 14, comfort: 1.4, range: 880 };

/** [label, share of the best, text] */
export function qualities(plan) {
  const spec = rideSpec(plan);
  const range = spec.tank * spec.kml;
  return [
    ['Top speed', spec.top / BEST.top, `${spec.top} km/h`],
    ['Pick-up', spec.acc / BEST.acc, ''],
    ['Comfort', spec.comfort / BEST.comfort, ''],
    ['Full tank', Math.min(1, range / BEST.range), `${Math.round(range / 10) * 10} km`],
  ];
}

export class Showroom {
  constructor() {
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(30, 2, 0.1, 60);
    const maker = new THREE.PMREMGenerator(renderer);
    this.light = maker.fromScene(new RoomEnvironment(), 0.04);
    maker.dispose();
    this.scene.environment = this.light.texture;
    this.scene.environmentIntensity = 0.6;
    const sun = new THREE.DirectionalLight('#fff2dc', 2.6);
    sun.position.set(-3, 6, -4);
    const floor = new THREE.Mesh(
      new THREE.CircleGeometry(3.4, 64).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ color: '#cfc5a8' }),
    );
    floor.position.y = -0.01;
    this.scene.add(sun, floor);
    this.stand = new THREE.Group();
    this.scene.add(this.stand);
    this.built = new Map();
    this.pictures = new Map();
    this.yaw = 0.7;
    this.last = performance.now();
  }

  /** The same model is kept, so that changing back is instant. */
  model(plan) {
    const key = [plan.bike, plan.tint, canTune(plan.bike) && plan.tuned].join();
    if (!this.built.has(key)) {
      const ride = makeRide({ ...plan, pack: [] }, { bare: true });
      ride.showRider(false);
      ride.animate(0.016, { ...STILL, motion: newMotion() });
      this.built.set(key, ride.root);
      if (this.built.size > 14) this.drop(this.built.keys().next().value);
    }
    return this.built.get(key);
  }

  drop(key) {
    this.built.get(key).traverse((part) => part.geometry?.dispose());
    this.built.delete(key);
  }

  /** Draws into the corner of the game's own canvas, which is covered by the planner, and copies it from there. */
  shoot(context, plan, yaw, width, height) {
    const root = this.model(plan);
    const { size, kind } = rideSpec(plan);
    this.stand.clear();
    this.stand.add(root);
    this.stand.rotation.y = yaw;
    const { camera } = this;
    const reach = kind === 'car' ? 2.9 + size.length * 2.35 : 3.9;
    camera.aspect = width / height;
    camera.position.set(0, kind === 'car' ? 1.9 : 1.35, reach);
    camera.lookAt(0, kind === 'car' ? 0.68 : 0.62, 0);
    camera.updateProjectionMatrix();

    const ratio = renderer.getPixelRatio();
    const before = {
      mapping: renderer.toneMapping,
      exposure: renderer.toneMappingExposure,
      clear: renderer.autoClear,
    };
    const light = { night: U.uNight.value, wet: U.uWet.value, snow: U.uSnow.value };
    U.uNight.value = U.uWet.value = U.uSnow.value = 0;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1;
    renderer.autoClear = true;
    this.scene.background = new THREE.Color(PAPER);
    renderer.setRenderTarget(null);
    renderer.setViewport(0, 0, width / ratio, height / ratio);
    renderer.setScissor(0, 0, width / ratio, height / ratio);
    renderer.setScissorTest(true);
    renderer.render(this.scene, camera);
    const { domElement } = renderer;
    context.drawImage(domElement, 0, domElement.height - height, width, height, 0, 0, width, height);
    renderer.setScissorTest(false);
    renderer.setViewport(0, 0, domElement.width / ratio, domElement.height / ratio);
    Object.assign(renderer, {
      toneMapping: before.mapping,
      toneMappingExposure: before.exposure,
      autoClear: before.clear,
    });
    Object.assign(U.uNight, { value: light.night });
    Object.assign(U.uWet, { value: light.wet });
    Object.assign(U.uSnow, { value: light.snow });
  }

  /** Every frame. canvas: the large picture. images: the small ones, filled in one per frame. */
  draw(canvas, plan, images) {
    const now = performance.now();
    const passed = Math.min(0.05, (now - this.last) / 1000);
    this.last = now;
    if (!this.held) this.yaw += passed * SPIN;
    this.shoot(canvas.getContext('2d'), plan, this.yaw, canvas.width, canvas.height);
    for (const image of images) {
      const id = image.dataset.picture;
      if (this.pictures.has(id)) {
        if (!image.getAttribute('src')) image.src = this.pictures.get(id);
        continue;
      }
      const small = document.createElement('canvas');
      Object.assign(small, THUMB);
      const car = RIDES[id].kind === 'car';
      this.shoot(
        small.getContext('2d'),
        { bike: id, tint: PICTURE_TINT[id] },
        car ? 2.35 : 1.25,
        THUMB.width,
        THUMB.height,
      );
      this.pictures.set(id, small.toDataURL('image/jpeg', 0.86));
      break;
    }
  }

  /** Turn it by hand. */
  drag(pixels) {
    this.yaw += pixels * 0.012;
  }

  close() {
    for (const key of [...this.built.keys()]) this.drop(key);
    this.light.dispose();
  }
}
const PICTURE_TINT = {
  ...{ cg125: '#b3141a', cd70: '#1b2f9c', gs150: '#15171b', cb150: '#b3141a', trk502: '#c9c5b8' },
  ...{ gsxr600: '#1b2f9c', alto: '#e8e8e4', revo: '#15171b', civic: '#b3141a' },
};
