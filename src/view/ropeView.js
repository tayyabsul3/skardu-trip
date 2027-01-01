// The rope that is drawn between two bikes. It hangs when slack and is straight when it pulls
import * as THREE from 'three';
import { scene } from './stage.js';

let mesh = null;

export function hideRope() {
  if (mesh) mesh.visible = false;
}

/** front, back: road points { x, y, z } of the two bikes. */
export function drawRope(front, back, length) {
  mesh ||= new THREE.Mesh(undefined, new THREE.MeshStandardMaterial({ color: '#c9a262', roughness: 0.95 }));
  if (!mesh.parent) {
    mesh.frustumCulled = false;
    mesh.castShadow = true;
    scene.add(mesh);
  }
  const from = new THREE.Vector3(front.x, front.y + 0.62, front.z);
  const to = new THREE.Vector3(back.x, back.y + 0.72, back.z);
  const towards = to.clone().sub(from).setY(0).normalize();
  from.addScaledVector(towards, 0.9); // the carrier of one bike, the fork of the other
  to.addScaledVector(towards, -0.7);
  const middle = from.clone().add(to).multiplyScalar(0.5);
  middle.y -= Math.max(0, length - from.distanceTo(to)) * 0.35 + 0.05;
  mesh.geometry.dispose();
  mesh.geometry = new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(from, middle, to), 12, 0.022, 5);
  mesh.visible = true;
}
