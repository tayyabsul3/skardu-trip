// Soft dark patches where vehicles stand on the road. The sun's shadow alone leaves them floating
import * as THREE from 'three';
import { game } from '../../model/state.js';
import { BIKE_SIZE } from '../../model/room.js';
import { friendModels } from '../../controller/friends.js';

const MOST = 64;
const RANGE = 130; // metres from you
const BIKE = { width: 1.5, length: 3 };
const DARK = 0.85;
const ABOVE = 0.035; // over the tarmac

export class ContactShadows {
  constructor(scene) {
    const material = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -6,
      polygonOffsetUnits: -6,
      vertexShader: `varying vec2 vAt; varying float vFar;
        void main(){ vAt = abs(uv - .5) * 2.; vec4 p = viewMatrix * modelMatrix * instanceMatrix * vec4(position, 1.); vFar = -p.z; gl_Position = projectionMatrix * p; }`,
      fragmentShader: `varying vec2 vAt; varying float vFar;
        void main(){ vec2 e = 1. - smoothstep(vec2(.25), vec2(1.), vAt); gl_FragColor = vec4(0., 0., 0., e.x * e.y * ${DARK} * (1. - smoothstep(60., ${RANGE}., vFar))); }`,
    });
    this.mesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), material, MOST);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 5; // after the road and its stains, before dust
    scene.add(this.mesh);
    this.part = new THREE.Object3D();
    this.part.rotation.order = 'YXZ';
  }

  add(root, width, length, height = 0) {
    if (this.count >= MOST) return;
    const { part } = this;
    const shrink = 1 / (1 + height * 1.5); // fades away under a bike in the air
    part.position.copy(root.position);
    part.position.y += ABOVE - height;
    part.rotation.set(root.rotation.x, root.rotation.y, 0);
    part.scale.set(width * shrink, 1, length * shrink);
    part.updateMatrix();
    this.mesh.setMatrixAt(this.count++, part.matrix);
  }

  update() {
    const { bike, here, hop, traffic, crash } = game;
    this.count = 0;
    if (!crash && !game.breakdown?.carried)
      bike.isCar
        ? this.add(bike.root, BIKE_SIZE.half * 2 + 0.75, BIKE_SIZE.length * 2 + 0.7, hop?.up || 0)
        : this.add(bike.root, BIKE.width, BIKE.length, hop?.up || 0);
    for (const model of friendModels()) this.add(model, BIKE.width, BIKE.length);
    for (const { group, halfWidth, length, fall } of traffic.active)
      if (!fall && Math.hypot(group.position.x - here.x, group.position.z - here.z) < RANGE)
        this.add(group, halfWidth * 2 + 0.75, length + 0.7, 0.05);
    this.mesh.count = this.count;
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}
