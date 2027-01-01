// Handlebar mirrors: draws the road behind into a texture, only while you look through the rider's eyes
import * as THREE from 'three';
import { U } from './gfx.js';

const WIDTH = 512;
const HEIGHT = 256;
const EVERY = 3; // redraw on every third frame

export class RearView {
  constructor(renderer, scene) {
    this.renderer = renderer;
    this.scene = scene;
    this.camera = new THREE.PerspectiveCamera(30, WIDTH / HEIGHT, 0.3, 12000);
    this.target = new THREE.WebGLRenderTarget(WIDTH, HEIGHT, { type: THREE.HalfFloatType });
    this.frame = 0;
  }

  /** position: the rider's head. forward: where the bike points. hidden: things the mirror should not show */
  update(position, forward, hidden) {
    if (this.frame++ % EVERY) return;
    const { camera, renderer } = this;
    camera.position.copy(position).addScaledVector(forward, -0.9);
    camera.lookAt(camera.position.clone().sub(forward).add({ x: 0, y: -0.03, z: 0 }));
    camera.updateMatrixWorld();

    const visible = hidden.map((object) => object.visible);
    for (const object of hidden) object.visible = false;
    const reflections = U.uReflK.value; // these only fit the main camera
    U.uReflK.value = 0;
    const { autoUpdate } = renderer.shadowMap;
    renderer.shadowMap.autoUpdate = false;
    const before = renderer.getRenderTarget();
    renderer.setRenderTarget(this.target);
    renderer.clear();
    renderer.render(this.scene, camera);
    renderer.setRenderTarget(before);
    renderer.shadowMap.autoUpdate = autoUpdate;
    U.uReflK.value = reflections;
    hidden.forEach((object, i) => (object.visible = visible[i]));
  }
}
