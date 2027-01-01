// The gates a race starts and ends under: two posts and a chequered banner across the road
import * as THREE from 'three';
import { EDGE } from '../model/world.js';
import { scene } from './stage.js';

const HEIGHT = 5.6;
const WIDTH = EDGE * 2 + 1.6;

function banner(text, color) {
  const canvas = document.createElement('canvas');
  [canvas.width, canvas.height] = [1024, 96];
  const c = canvas.getContext('2d');
  c.fillStyle = color;
  c.fillRect(0, 0, 1024, 96);
  for (let x = 0; x < 1024; x += 16)
    for (const y of [0, 16, 64, 80]) {
      c.fillStyle = (x / 16 + y / 16) % 2 ? '#111' : '#fff';
      if (x < 300 || x >= 724) c.fillRect(x, y, 16, 16);
    }
  c.fillStyle = '#fff';
  c.font = '800 74px "Avenir Next Condensed","Arial Narrow",sans-serif';
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.fillText(text, 512, 52);
  const picture = new THREE.CanvasTexture(canvas);
  picture.colorSpace = THREE.SRGBColorSpace;
  return picture;
}

/** s: where on the road. Returns what takes it away again. */
export function makeGate(world, s, text, color) {
  const gate = new THREE.Group();
  const metal = new THREE.MeshStandardMaterial({ color: '#d8dadd', roughness: 0.45, metalness: 0.5 });
  const cloth = new THREE.MeshStandardMaterial({
    map: banner(text, color),
    emissive: '#ffffff',
    emissiveIntensity: 0.25,
    roughness: 0.8,
  });
  cloth.emissiveMap = cloth.map;
  const plain = new THREE.MeshStandardMaterial({ color, roughness: 0.8 });
  const sign = new THREE.Mesh(new THREE.BoxGeometry(WIDTH, 1.5, 0.12), [
    plain,
    plain,
    plain,
    plain,
    cloth,
    cloth,
  ]);
  sign.position.y = HEIGHT;
  gate.add(sign);
  for (const x of [-WIDTH / 2, WIDTH / 2]) {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.16, HEIGHT + 2.8, 10), metal);
    post.position.set(x, HEIGHT / 2 - 0.6, 0);
    gate.add(post);
  }
  gate.traverse((part) => (part.castShadow = !!part.isMesh));
  const p = world.at(s, 0, {});
  gate.position.set(p.x, p.y, p.z);
  gate.rotation.y = Math.atan2(-p.tx, -p.tz);
  scene.add(gate);
  return () => {
    scene.remove(gate);
    gate.traverse((part) => part.geometry?.dispose());
    cloth.map.dispose();
    for (const material of [metal, cloth, plain]) material.dispose();
  };
}
