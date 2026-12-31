// A flock of black kites circling above the valley
import * as THREE from 'three';

const COUNT = 14;
const TRIANGLES = 6;
export class Birds {
  constructor(scene) {
    this.time = 0;
    this.birds = Array.from({ length: COUNT }, (_, i) => ({
      x: (Math.random() - 0.5) * 260,
      z: (Math.random() - 0.5) * 260,
      height: 26 + Math.random() * 50,
      radius: 16 + Math.random() * 34,
      speed: (0.16 + Math.random() * 0.14) * (i % 2 ? 1 : -1),
      phase: Math.random() * 6.28,
      size: 0.75 + Math.random() * 0.5,
    }));
    const geometry = new THREE.BufferGeometry();
    this.positions = new Float32Array(COUNT * TRIANGLES * 9);
    geometry.setAttribute('position', new THREE.BufferAttribute(this.positions, 3));
    this.mesh = new THREE.Mesh(
      geometry,
      new THREE.MeshBasicMaterial({ color: '#1a1512', side: THREE.DoubleSide }),
    );
    this.mesh.frustumCulled = false;
    scene.add(this.mesh);
  }

  update(dt, centre, night, rain) {
    this.time += dt;
    this.mesh.visible = night < 0.5 && rain < 0.3;
    if (!this.mesh.visible) return;
    let offset = 0;
    for (const bird of this.birds) {
      // keep the flock around the rider
      for (const axis of ['x', 'z']) {
        const away = bird[axis] - centre[axis];
        if (Math.abs(away) > 230) bird[axis] = centre[axis] - Math.sign(away) * (150 + Math.random() * 70);
      }
      const angle = bird.phase + this.time * bird.speed;
      const x = bird.x + Math.cos(angle) * bird.radius;
      const z = bird.z + Math.sin(angle) * bird.radius;
      const y = centre.y + bird.height + Math.sin(this.time * 0.3 + bird.phase) * 3;
      const heading = angle + (bird.speed > 0 ? Math.PI / 2 : -Math.PI / 2);
      const [forwardX, forwardZ] = [Math.cos(heading), Math.sin(heading)];
      // glide, with a few wing beats now and then
      const beating = Math.max(0, Math.sin(this.time * 0.5 + bird.phase * 3) - 0.55) * 2;
      const flap = 0.12 + Math.sin(this.time * 9 + bird.phase) * 0.5 * beating;
      const point = (ahead, side, up) => {
        this.positions[offset++] = x + (forwardX * ahead - forwardZ * side) * bird.size;
        this.positions[offset++] = y + up * bird.size;
        this.positions[offset++] = z + (forwardZ * ahead + forwardX * side) * bird.size;
      };
      (point(0.5, 0, 0), point(-0.35, -0.09, 0), point(-0.35, 0.09, 0)); // body
      (point(-0.3, 0, 0), point(-0.72, -0.17, 0), point(-0.72, 0.17, 0)); // forked tail
      for (const side of [-1, 1]) {
        const elbow = [0.16, side * 0.55, flap * 0.45];
        (point(0.24, 0, 0), point(-0.16, 0, 0), point(...elbow));
        (point(0.22, side * 0.4, flap * 0.35), point(-0.14, side * 0.3, flap * 0.25));
        point(-0.1, side * 1.15, flap);
      }
    }
    this.mesh.geometry.attributes.position.needsUpdate = true;
  }
}
