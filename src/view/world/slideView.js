// What a landslide looks like: a tongue of mud from the hill, boulders, a yellow loader at work and warning cones
import * as THREE from 'three';
import { noise, rng, smooth } from '../../model/world.js';
import { REACH } from '../../model/slides.js';
import { Kit } from '../engine/kit.js';
import { gatherings, person } from './people.js';
import { kitMaterials } from './roadMaterials.js';
import { at } from './townParts.js';

const [ROWS, COLUMNS] = [18, 16];
const SINK = 1.4; // seconds in which a cleared rock is gone
const MUD = [0.2, 0.15, 0.1];
const YELLOW = '#c98a12';

function makeLoader(materials) {
  const body = new THREE.Group();
  const kit = new Kit(0.03);
  const base = new THREE.Matrix4();
  for (const x of [-0.95, 0.95])
    for (const z of [-1.5, 1.4])
      kit.add(
        new THREE.CylinderGeometry(0.72, 0.72, 0.5, 14).rotateZ(Math.PI / 2),
        '#1b1b1a',
        at(base, x, 0.72, z),
      );
  kit.box(1.5, 0.9, 4.4, YELLOW, base, 0, 1.35, 0.1);
  kit.box(1.4, 0.8, 1.7, YELLOW, base, 0, 2, 1.4);
  kit.box(1.35, 1.6, 1.4, '#2c3438', base, 0, 2.6, -0.2);
  kit.box(1.5, 0.12, 1.6, YELLOW, base, 0, 3.45, -0.2);
  kit.box(0.12, 0.9, 0.12, '#2b2b2a', base, 0.5, 2.7, 2);
  kit.build(body, materials.solid, materials.glow, kitMaterials(materials));
  const arms = new THREE.Group();
  const front = new Kit(0.03);
  for (const x of [-0.6, 0.6]) front.box(0.18, 0.3, 2.6, YELLOW, base, x, 0, -1.2);
  front.box(2.4, 0.9, 0.12, '#8b6a1c', base, 0, -0.2, -2.45);
  front.box(2.4, 0.12, 1, '#8b6a1c', base, 0, -0.62, -2.95);
  for (const x of [-1.2, 1.2]) front.box(0.1, 0.8, 0.9, '#8b6a1c', base, x, -0.25, -2.9);
  front.build(arms, materials.solid, materials.glow, kitMaterials(materials));
  arms.position.set(0, 1.5, -1.3);
  body.add(arms);
  return { body, arms };
}

export class SlideView {
  constructor(slide, world, road, scene) {
    Object.assign(this, { slide, world, scene, time: 0 });
    const centre = world.at(slide.s);
    this.origin = { x: centre.x, z: centre.z };
    this.group = new THREE.Group();
    this.group.position.set(centre.x, 0, centre.z);
    const { materials } = road;
    this.mud = this.makeMud(materials.solid);
    this.rocks = slide.rocks.map((rock) => this.makeRock(rock, materials));
    const { body, arms } = makeLoader(materials);
    Object.assign(this, { body, arms });
    /** Solid, like the rocks. */
    this.loader = { s: slide.s + 14, d: slide.up * 5, radius: 1.7, kind: 'rock' };
    this.group.add(this.mud, ...this.rocks, body);
    this.addWarnings(materials);
    scene.add(this.group);
    this.shape(slide.clear);
  }

  /** Matrix of a place on the road, seen from the middle of the slide. Local -z runs along the road. */
  frame(s, d, turn = 0) {
    const p = this.world.at(s, d);
    const y = Math.abs(d) > 7.6 ? this.world.height(p.x, p.z, 3) : p.y;
    return new THREE.Matrix4()
      .makeRotationY(Math.atan2(-p.tx, -p.tz) + turn)
      .setPosition(p.x - this.origin.x, y, p.z - this.origin.z);
  }

  makeMud(material) {
    const { slide } = this;
    const [positions, colors, indices] = [[], [], []];
    this.deep = [];
    for (let i = 0; i <= ROWS; i++)
      for (let j = 0; j <= COLUMNS; j++) {
        const along = (i / ROWS - 0.5) * 2 * REACH;
        const d = slide.up * (17 - (j / COLUMNS) * 24.4);
        const { elements } = this.frame(slide.s + along, d);
        positions.push(elements[12], elements[13], elements[14]);
        const uphill = smooth(-7, 17, d * slide.up);
        const middle = 1 - Math.abs(along / REACH) ** 2.4;
        const lumps = 0.65 + noise(elements[12] / 2.1 + slide.id, elements[14] / 2.1) * 0.7;
        const outer = smooth(17, 13, d * slide.up) * smooth(-7.4, -5, d * slide.up);
        this.deep.push(middle * outer * lumps * (0.24 + uphill * 2.1));
        const tone = 0.75 + noise(elements[12] / 0.9, elements[14] / 0.9) * 0.5;
        colors.push(...MUD.map((c) => c * tone));
        if (i === ROWS || j === COLUMNS) continue;
        const corner = i * (COLUMNS + 1) + j;
        const next = corner + COLUMNS + 1;
        if (slide.up < 0) indices.push(corner, corner + 1, next, corner + 1, next + 1, next);
        else indices.push(corner, next, corner + 1, corner + 1, next, next + 1);
      }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    geometry.setIndex(indices);
    this.flat = Float32Array.from(positions);
    const mesh = new THREE.Mesh(geometry, material);
    mesh.receiveShadow = true;
    mesh.frustumCulled = false;
    return mesh;
  }

  /** The mud gets thinner while the road is cleared. */
  shape(clear) {
    this.shaped = clear;
    const { position } = this.mud.geometry.attributes;
    this.deep.forEach((deep, i) =>
      position.setY(i, this.flat[i * 3 + 1] - 0.05 + deep * (1 - clear * 0.93) - clear * 0.1),
    );
    position.needsUpdate = true;
    this.mud.geometry.computeVertexNormals();
  }

  makeRock({ s, d, radius, turn }, materials) {
    const group = new THREE.Group();
    const kit = new Kit(0);
    const R = rng(Math.round(turn * 1e4));
    const shape = new THREE.IcosahedronGeometry(radius * 1.08, 1);
    const { position } = shape.attributes;
    // the same corner appears in several faces, so its size comes from where it is
    for (let i = 0; i < position.count; i++) {
      const [x, y, z] = [position.getX(i), position.getY(i), position.getZ(i)];
      const size = 0.76 + noise(x * 2.3 + turn * 9, y * 2.3 + z * 3.1) * 0.5;
      position.setXYZ(i, x * size, y * size * 0.86, z * size);
    }
    shape.computeVertexNormals();
    const color = ['s#756b5d', 's#857a69', 's#665e54'][Math.floor(R() * 3)];
    kit.add(shape, color, new THREE.Matrix4());
    kit.build(group, materials.solid, materials.glow);
    const { elements } = this.frame(s, d);
    group.position.set(elements[12], elements[13] + radius * 0.5, elements[14]);
    group.rotation.y = turn;
    group.userData = { y: group.position.y, gone: 0 };
    return group;
  }

  addWarnings(materials) {
    const { slide } = this;
    const kit = new Kit(0);
    gatherings.add((this.people = kit.people = []));
    const R = rng(slide.id);
    for (const way of [-1, 1]) {
      for (const d of [-6.4, -4.4, -2, 2, 4.4, 6.4]) {
        const cone = this.frame(slide.s + way * (REACH + 6 + R() * 2), d * (way < 0 ? -1 : 1));
        if (d < 0) continue; // only on the side where traffic comes from
        kit.cyl(0.2, 0.62, '#c4521f', cone, 0, 0.36, 0, 0.03, 9);
        kit.cyl(0.13, 0.14, '#e8e4d8', cone, 0, 0.42, 0, 0.1, 9);
        kit.box(0.46, 0.05, 0.46, '#2b2b2a', cone, 0, 0.09, 0);
      }
      const flagman = this.frame(slide.s + way * (REACH + 9), way * 8.2, way < 0 ? Math.PI : 0);
      person(kit, flagman, R);
      kit.cyl(0.02, 1.1, '#6b4e35', flagman, 0.42, 1.5, 0.15, 0.02, 5);
      kit.box(0.5, 0.36, 0.02, '#b3201b', flagman, 0.68, 1.9, 0.15);
    }
    for (let i = 0; i < 3; i++)
      person(kit, this.frame(slide.s + 9 + i * 1.4, slide.up * (8.6 + R()), R() * 6), R);
    this.warnings = new THREE.Group();
    kit.build(this.warnings, materials.solid, materials.glow, kitMaterials(materials));
    this.group.add(this.warnings);
  }

  update(dt, clear) {
    this.time += dt;
    const { slide, body, arms, loader } = this;
    if (Math.abs(clear - this.shaped) > 0.02 || (clear >= 1 && this.shaped < 1)) this.shape(clear);
    this.rocks.forEach((rock, i) => {
      if (slide.rocks[i].order >= clear) return;
      const { userData } = rock;
      userData.gone = Math.min(1, userData.gone + dt / SINK);
      rock.scale.setScalar(Math.max(0.001, 1 - userData.gone));
      rock.position.y = userData.y + Math.sin(userData.gone * Math.PI) * 0.7;
      rock.visible = userData.gone < 1;
    });
    // it drives into the mud, lifts the bucket and backs out. When all is clear it parks on the shoulder
    const beat = clear < 1 ? this.time * 0.55 : 0;
    const push = clear < 1 ? Math.max(0, Math.sin(beat)) : 0;
    const parked = smooth(0.94, 1, clear);
    loader.s = slide.s + 13.5 - push * 3 + parked * 6;
    loader.d = slide.up * (4.6 + parked * 5);
    const matrix = this.frame(loader.s, loader.d);
    // the bucket points at the slide, back down the road
    body.matrixAutoUpdate = false;
    body.matrix.copy(matrix.multiply(new THREE.Matrix4().makeRotationY(Math.PI)));
    arms.rotation.x = clear < 1 ? 0.1 - Math.max(0, -Math.sin(beat)) * 0.5 : -0.1;
  }

  remove() {
    gatherings.delete(this.people);
    this.scene.remove(this.group);
    this.group.traverse((part) => part.geometry?.dispose());
  }
}
