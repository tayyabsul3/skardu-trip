// The road itself: tarmac, bridges, and everything placed along the roadside
import * as THREE from 'three';
import { Solids } from './solids.js';
import { std, canvasTex, shading } from '../engine/gfx.js';
import { Kit, poolGeo } from '../engine/kit.js';
import { rng, smooth, WIDE, HALF } from '../../model/world.js';
import { buildPump } from './pump.js';
import { URDU, URDU_FONT } from './signs.js';
import { goat, person } from './people.js';
import { placeShops } from '../../model/shops.js';
import { shopHouse } from './shopHouses.js';
import { dhaba, gate, mosque, view } from './buildings.js';
import { buildLandmark, placeLandmarks, smokeSpot } from './landmarks.js';
import { PowerLine } from './pylons.js';
import { buildScenery } from './scenery.js';
import { buildHighway } from './highway.js';
import { kitMaterials, roadMaterials } from './roadMaterials.js';
import { buildWater } from './water.js';
import { buildStreets, reservedRoom } from './streets.js';
import { gritAt, medianAt, regionAt, roadDamage } from '../../model/regions.js';
import { buildCityBlocks } from './cityBlocks.js';
import { buildRoadFurniture } from './roadFurniture.js';
import { buildSideStreet, findSideStreets } from './sideStreets.js';
import { bendArrows, chooseFarms, farm, fruitStall, markerPosts } from './roadside.js';

const CHUNK = 320; // length of one road chunk
const ROUNDED = 0.035; // metres cut off every edge

/** Furthest forward place at or before `distance` where the road is straight enough for a petrol pump. */
function straightNear(world, distance) {
  for (let s = distance; s > distance - 260; s -= 8)
    if ([-24, -12, 0, 12, 24].every((along) => Math.abs(world.at(s + along).curv) < 1 / 120)) return s;
  return distance;
}

export class Road {
  constructor(scene, world) {
    this.scene = scene;
    this.w = world;
    this.ch = new Map();
    this.o = {};
    this.tex = new Map();
    this.materials = roadMaterials();
    this.pool = (width, depth, color, strength) => {
      const pool = new THREE.Mesh(poolGeo(width, depth, color, strength), this.materials.pools);
      pool.renderOrder = 3;
      return pool;
    };
    this.makeStops();
    world.roll();
    this.powerLine = new PowerLine(world);
    this.landmarks = placeLandmarks(world);
    this.smokes = this.landmarks.filter((site) => site.smoke).map((site) => smokeSpot(world, site));
    this.levelIndustry();
    this.sideStreets = findSideStreets(world);
    this.shops = placeShops(world, this);
    this.makeFarms();
    this.water = buildWater(scene, world);
  }
  makeStops() {
    const world = this.w;
    const R = rng(42);
    const stops = [];
    for (const t of world.r.towns)
      stops.push({
        name: t.n,
        type: t.sz >= 0.3 ? 'town' : 'view',
        s: t.i * world.step,
        km: t.km,
        el: t.el,
        sz: t.sz,
        hub: t.sz >= 0.3 || t.n === 'Raikot Bridge',
      });
    const dhabaNames = [
      'Quetta Tea House',
      'Truck Adda Dhaba',
      'Riverside Chai',
      'Khan Baba Hotel',
      'Pahari Dhaba',
      'Shaheen Chai Khana',
      'Indus View Dhaba',
      'Karakoram Tea Stall',
    ];
    let dhabaCount = 0;
    const extra = [];
    const sorted = [...stops].sort((a, b) => a.s - b.s);
    for (let i = 0; i < sorted.length - 1; i++) {
      const gap = sorted[i + 1].s - sorted[i].s;
      const count = Math.floor(gap / 8000);
      for (let j = 1; j <= count; j++) {
        let base = sorted[i].s + (gap * j) / (count + 1) + (R() - 0.5) * 300;
        let best = base;
        let straightest = 9;
        for (let offset = -200; offset <= 200; offset += 20) {
          const bend = Math.abs(world.at(base + offset).curv);
          if (bend < straightest) {
            straightest = bend;
            best = base + offset;
          }
        }
        const place = world.at(best);
        extra.push({
          name: dhabaNames[dhabaCount++ % dhabaNames.length],
          type: 'dhaba',
          s: best,
          km: place.km,
          el: Math.round(place.el),
          sz: 0.1,
        });
      }
    }
    // petrol: beside every town, and never more than about 45 km apart below the high passes
    const stations = stops
      .filter((stop) => stop.hub)
      .map((stop) => ({ name: stop.name + ' Petrol', s: straightNear(world, stop.s - 58) }));
    stations.unshift({ name: 'Start', s: 0, skip: 1 });
    for (let i = stations.length - 1; i > 0; i--) {
      const from = stations[i - 1];
      const to = stations[i];
      const count = Math.floor((world.at(to.s).km - world.at(from.s).km) / 46);
      for (let j = 1; j <= count; j++) {
        let best = 0;
        let bestScore = 1;
        for (let shift = -420; shift <= 420; shift += 20) {
          const spot = from.s + ((to.s - from.s) * j) / (count + 1) + shift;
          const score =
            Math.abs(world.at(spot).curv) +
            (stops.concat(extra).some((other) => Math.abs(other.s - spot) < 130) ? 0.5 : 0) +
            (world.at(spot).town > 0.1 ? 0.2 : 0);
          if (score < bestScore) {
            bestScore = score;
            best = spot;
          }
        }
        if (bestScore < 0.05 && world.at(best).el < 3300)
          stations.splice(i, 0, {
            name: ['Shaheen Petroleum', 'Karakoram Petrol', 'Indus Fuel Point', 'Himalaya Filling Station'][
              (i + j) % 4
            ],
            s: best,
          });
      }
    }
    const fuel = stations
      .filter((stop) => !stop.skip && stop.s > 90)
      .map((stop) => {
        const place = world.at(stop.s);
        return { ...stop, type: 'fuel', km: place.km, el: Math.round(place.el), sz: 0.1 };
      });
    this.stops = stops.concat(extra, fuel).sort((a, b) => a.s - b.s);
    for (const stop of fuel)
      for (let i = -8; i <= 8; i++) {
        const j = ((stop.s / world.step) | 0) + i;
        if (world.flat[j] !== undefined) {
          world.flat[j] = Math.max(world.flat[j], (21 + WIDE) * (1 - smooth(5, 8, Math.abs(i))));
          if (Math.abs(i) < 4) world.pad[j] = 20 + WIDE;
        }
      }
    for (const before of extra)
      for (let i = -9; i <= 9; i++) {
        const j = ((before.s / world.step) | 0) + i;
        if (world.flat[j] !== undefined) {
          world.flat[j] = Math.max(world.flat[j], (15 + WIDE) * (1 - smooth(5, 9, Math.abs(i))));
          if (Math.abs(i) < 3) world.pad[j] = 15 + WIDE;
        }
      }
    // town tea houses beside a river stand on a built-up terrace too
    for (const stop of stops.filter(({ type }) => type === 'town')) {
      const middle = (stop.s / world.step) | 0;
      const spot = world.at(stop.s, -14 - WIDE);
      const river = world.river(spot.x, spot.z);
      if (!river || river.d > river.rw + 14) continue;
      for (let i = middle - 4; i <= middle + 4; i++)
        if (world.pad[i] !== undefined) world.pad[i] = Math.max(world.pad[i], 15 + WIDE);
    }
  }
  /** Factories need deep yards, so the ground beside them is flat further back. */
  levelIndustry() {
    const { w: world } = this;
    for (let i = 0; i < world.n; i++) {
      const style = world.town[i] > 0.02 && regionAt(world, i * world.step).style;
      if (!['industrial', 'workshops', 'cantt', 'society', 'mohalla', 'gtroad'].includes(style)) continue;
      world.flat[i] = Math.max(world.flat[i], 14 + smooth(0.02, 0.3, world.town[i]) * 32);
    }
  }
  makeFarms() {
    this.farms = chooseFarms(this.w, this.stops.concat(this.shops), rng(77));
  }
  sign(key, width, height, paint) {
    let material = this.tex.get(key);
    if (!material) {
      material = std('#ffffff', 0.55, 0, { map: canvasTex(width, height, paint) });
      material.shared = true;
      this.tex.set(key, material);
    }
    return material;
  }
  board(group, base, key, width, height, y, z, pixelsWide, pixelsHigh, paint, turnY = 0) {
    const panel = new THREE.Mesh(
      new THREE.PlaneGeometry(width, height),
      this.sign(key, pixelsWide, pixelsHigh, paint),
    );
    panel.applyMatrix4(
      base
        .clone()
        .multiply(new THREE.Matrix4().makeRotationY(turnY))
        .multiply(new THREE.Matrix4().makeTranslation(0, y, z)),
    );
    panel.castShadow = true;
    group.add(panel);
    return panel;
  }
  // local frame at road: -z = travel direction, +x = right side
  frame(distance, side = 0, ground = false, turn = 0) {
    if (Math.abs(side) > 3) side += Math.sign(side) * WIDE; // roadside things keep their distance from the edge
    const place = this.w.at(distance, side);
    const y = ground ? this.w.height(place.x, place.z) : place.y;
    const matrix = new THREE.Matrix4().makeRotationY(Math.atan2(-place.tx, -place.tz) + turn);
    matrix.setPosition(place.x - this.ox, y, place.z - this.oz);
    return matrix;
  }
  green(english, subtitle) {
    return (ctx, width, height) => {
      ctx.fillStyle = '#0b5a34';
      ctx.fillRect(0, 0, width, height);
      ctx.strokeStyle = '#eee';
      ctx.lineWidth = 6;
      ctx.strokeRect(9, 9, width - 18, height - 18);
      ctx.fillStyle = '#f4f4ee';
      ctx.textAlign = 'center';
      ctx.font = `bold 64px ${URDU_FONT}`;
      ctx.fillText(URDU[english] || '', width / 2, height * 0.42);
      ctx.font = 'bold 50px Arial';
      ctx.fillText(english, width / 2, height * 0.68);
      ctx.font = '34px Arial';
      ctx.fillText(subtitle, width / 2, height * 0.88);
    };
  }

  /** Makes one stretch of road. Pauses at every `yield`, so the work can be spread over several frames. */
  *build(index, detail) {
    const world = this.w;
    const start = index * CHUNK;
    const end = Math.min(world.len, start + CHUNK);
    const group = new THREE.Group();
    const origin = world.at(start);
    const R = rng(index * 7717 + 5);
    this.ox = origin.x;
    this.oz = origin.z;
    group.position.set(origin.x, 0, origin.z);
    const positions = [];
    const roadData = [];
    const normals = [];
    const tangents = [];
    const indices = [];
    const offsets = [-HALF - 0.55, -HALF, -HALF / 2, 0, HALF / 2, HALF, HALF + 0.55];
    const drops = [-0.32, 0.0, 0.05, 0.07, 0.05, 0.0, -0.32];
    const ROW = 2; // short enough for street corners
    const rows = Math.ceil((end - start) / ROW);
    for (let i = 0; i <= rows; i++) {
      const distance = Math.min(end, start + i * ROW);
      const elevation = world.at(distance).y / world.w.vs;
      const damage = roadDamage(world, distance);
      const rough = smooth(3000, 3900, elevation) * 0.8 + (world.at(distance).town > 0.1 ? 0.25 : 0);
      for (let j = 0; j < 7; j++) {
        const point = world.at(distance, offsets[j], this.o);
        positions.push(point.x - origin.x, point.y + drops[j], point.z - origin.z);
        const slopeLength = Math.hypot(1, point.grade);
        normals.push(0, 1, 0);
        tangents.push(point.tx / slopeLength, point.grade / slopeLength, point.tz / slopeLength);
        roadData.push(offsets[j], distance % 2880, rough, damage);
      }
      if (i < rows)
        for (let j = 0; j < 6; j++) {
          const corner = i * 7 + j;
          indices.push(corner, corner + 1, corner + 7, corner + 1, corner + 8, corner + 7);
        }
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
    geometry.setAttribute('rd', new THREE.Float32BufferAttribute(roadData, 4));
    geometry.setAttribute('tan3', new THREE.Float32BufferAttribute(tangents, 3));
    geometry.setIndex(indices);
    const roadMesh = new THREE.Mesh(geometry, this.materials.road);
    roadMesh.receiveShadow = true;
    group.add(roadMesh);
    group.userData.rm = roadMesh;
    const kit = new Kit(0); // rounded edges cost three times the triangles, and on small things you cannot see them
    if (!shading.lite) kit.softFrom = 0.55;
    kit.piece = 80;
    kit.smallBelow = 0.75;
    kit.solids = [];
    kit.people = [];
    const inBridge = (distance) =>
      world.r.bridges.find((bridge) => Math.abs(bridge[0] * world.step - distance) < bridge[1] + 4);
    for (const bridge of world.r.bridges) {
      const bridgeAt = bridge[0] * world.step;
      if (bridgeAt < start || bridgeAt >= end) continue;
      const halfLength = bridge[1] + 6; // steel & concrete deck bridge
      for (let along = -halfLength; along < halfLength; along += 4) {
        const slope = Math.atan(world.at(bridgeAt + along + 2).grade);
        const matrix = this.frame(bridgeAt + along + 2).multiply(new THREE.Matrix4().makeRotationX(slope));
        // you ride on the deck, so it is not a solid thing: on a slope its edge would stand in the way
        const { solids } = kit;
        kit.solids = null;
        kit.box(9.4 + WIDE * 2, 0.7, 4.3, '#77736b', matrix, 0, -0.5, 0);
        kit.solids = solids;
        for (const side of [-4.5 - WIDE, 4.5 + WIDE]) {
          kit.box(0.2, 1.1, 0.2, '#d9d4c6', matrix, side, 0.5, 0);
          kit.box(0.12, 0.12, 4.2, '#c8553a', matrix, side, 1.0, 0);
          kit.box(0.1, 0.1, 4.2, '#d9d4c6', matrix, side, 0.6, 0);
        }
      }
    }
    this.obstacles = [];
    yield;
    if (detail) yield* this.props(kit, group, start, end, R, inBridge, index);
    this.powerLine.build(this, kit, start, end);
    for (const site of this.landmarks)
      if (site.s >= start && site.s < end && (detail || site.far))
        buildLandmark(this, kit, site, rng(index + 5));
    yield;
    yield* kit.buildSteps(group, this.materials.solid, this.materials.glow, kitMaterials(this.materials));
    yield;
    const solids = new Solids(kit.solids, this, start, end);
    this.scene.add(group);
    const people = kit.people.map((one) => ({ ...one, x: one.x + origin.x, z: one.z + origin.z }));
    const small = group.children.filter((mesh) => mesh.userData.small);
    for (const mesh of small) {
      mesh.geometry.computeBoundingSphere();
      mesh.castShadow &&= !shading.lite;
    }
    return { g: group, detail, obstacles: this.obstacles, solids, people, small };
  }
  isBridge(distance) {
    return this.w.r.bridges.some((bridge) => Math.abs(bridge[0] * this.w.step - distance) < bridge[1] + 6);
  }
  /** Painted wall blocks stand wherever the ground drops away. side: -1 left, 1 right */
  hasParapet(distance, side) {
    const place = this.w.at(distance, side * (11 + WIDE));
    return place.town <= 0.15 && this.w.height(place.x, place.z) < place.y - 2.2;
  }
  *solidsNear(distance) {
    const index = Math.floor(distance / CHUNK);
    for (const i of [index - 1, index, index + 1]) if (this.ch.has(i)) yield this.ch.get(i).solids;
  }
  /** Other things a bike can run into: {s, d, radius, kind} */
  *obstaclesNear(distance) {
    const index = Math.floor(distance / CHUNK);
    for (const i of [index - 1, index, index + 1]) yield* this.ch.get(i)?.obstacles || [];
  }

  *props(kit, group, start, end, R, inBridge, index) {
    // size: { length, halfWidth } for something long, such as a parked car
    const obstacle = (distance, side, radius, kind, size) =>
      this.obstacles.push({ s: distance, d: side + Math.sign(side) * WIDE, radius, kind, ...size });
    const world = this.w;
    const place = {};
    // white/black parapet blocks wherever the ground drops away
    for (let distance = start; distance < end; distance += 3.4) {
      if (inBridge(distance)) continue;
      for (const side of [-1, 1]) {
        world.at(distance, side * (11 + WIDE), place);
        if (place.town > 0.15) continue;
        const ground = world.height(place.x, place.z);
        const y = world.at(distance).y;
        if (ground < y - 2.2) {
          const matrix = this.frame(distance, side * 4.75);
          const i = Math.round(distance / 3.4) % 2;
          kit.box(0.4, 0.85, 2.0, i ? '#e9e4d6' : '#d6b13a', matrix, 0, 0.18, 0);
          kit.box(0.42, 0.22, 2.02, '#26241f', matrix, 0, 0.05, 0);
        }
      }
    }
    // kilometre stones every 5 real km
    const total = world.r.km[world.n - 1];
    for (let distance = start; distance < end; distance += 4) {
      const kmHere = world.at(distance).km;
      const kmNext = world.at(distance + 4).km;
      if (Math.floor(kmHere / 5) !== Math.floor(kmNext / 5)) {
        const matrix = this.frame(distance, -5.3);
        const left = Math.round(total - kmNext);
        obstacle(distance, -5.3, 0.35, 'pole');
        kit.box(0.62, 0.85, 0.24, '#eee9dc', matrix, 0, 0.35, 0);
        kit.add(
          new THREE.CylinderGeometry(0.31, 0.31, 0.24, 14, 1, false, 0, Math.PI)
            .rotateX(Math.PI / 2)
            .rotateZ(Math.PI / 2),
          '#d9a520',
          matrix.clone().multiply(new THREE.Matrix4().makeTranslation(0, 0.77, 0)),
        );
        this.board(group, matrix, 'km' + left, 0.56, 0.7, 0.36, 0.125, 128, 160, (ctx, width, height) => {
          ctx.fillStyle = '#eee9dc';
          ctx.fillRect(0, 0, width, height);
          ctx.fillStyle = '#1b1b1b';
          ctx.textAlign = 'center';
          ctx.font = `bold 30px ${URDU_FONT}`;
          ctx.fillText('سکردو', width / 2, 46);
          ctx.font = 'bold 22px Arial';
          ctx.fillText('SKARDU', width / 2, 82);
          ctx.font = 'bold 46px Arial';
          ctx.fillText(left, width / 2, 136);
        });
      }
    }
    // bend warnings
    for (let distance = start; distance < end; distance += 40) {
      const bend = world.at(distance + 45).curv;
      if (Math.abs(bend) > 1 / 75 && Math.abs(world.at(distance).curv) < 1 / 90 && !inBridge(distance)) {
        const matrix = this.frame(distance, -5.6);
        const toRight = bend > 0;
        obstacle(distance, -5.6, 0.15, 'pole');
        kit.cyl(0.05, 2.4, '#8c8c88', matrix, 0, 1, 0);
        this.board(group, matrix, 'bend' + toRight, 0.95, 0.95, 2.35, 0.07, 128, 128, (x, width) => {
          x.fillStyle = '#e7b416';
          x.fillRect(0, 0, width, width);
          x.strokeStyle = '#111';
          x.lineWidth = 5;
          x.strokeRect(6, 6, width - 12, width - 12);
          x.lineWidth = 13;
          x.beginPath();
          const mirrored = (value) => (toRight ? value : width - value);
          x.moveTo(mirrored(46), 108);
          x.lineTo(mirrored(46), 70);
          x.quadraticCurveTo(mirrored(46), 46, mirrored(80), 46);
          x.stroke();
          x.fillStyle = '#111';
          x.beginPath();
          x.moveTo(mirrored(76), 24);
          x.lineTo(mirrored(106), 46);
          x.lineTo(mirrored(76), 68);
          x.fill();
        });
      }
    }
    yield;
    // power poles & sagging wires
    let prev = null;
    for (let distance = Math.ceil(start / 40) * 40; distance < end + 1; distance += 40) {
      const polePlace = world.at(distance);
      const poleSide = 7.2;
      const isHigh = polePlace.y / world.w.vs > 3000;
      if (isHigh || inBridge(distance) || polePlace.town > 0.4) {
        prev = null;
        continue;
      }
      world.at(distance, poleSide + WIDE, place);
      const y = world.height(place.x, place.z);
      if (Math.abs(y - polePlace.y) > 5) {
        prev = null;
        continue;
      }
      const matrix = this.frame(distance, poleSide, true);
      obstacle(distance, poleSide, 0.2, 'pole');
      kit.cyl(0.13, 8, '#6d5c49', matrix, 0, 3.6, 0, 0.09, 6);
      kit.box(1.7, 0.12, 0.12, '#5a4c3d', matrix, 0, 7.1, 0);
      const wireTips = [-0.75, 0.75].map((x) => new THREE.Vector3(x, 7.2, 0).applyMatrix4(matrix));
      if (prev)
        for (let wire = 0; wire < 2; wire++)
          for (let i = 0; i < 5; i++) {
            const from = prev[wire].clone().lerp(wireTips[wire], i / 5);
            const to = prev[wire].clone().lerp(wireTips[wire], (i + 1) / 5);
            const sag = (t) => -1.5 * 4 * t * (1 - t) * 0.6;
            from.y += sag(i / 5);
            to.y += sag((i + 1) / 5);
            const length = from.distanceTo(to);
            const wireMatrix = new THREE.Matrix4().lookAt(from, to, new THREE.Vector3(0, 1, 0));
            wireMatrix.setPosition(from.clone().add(to).multiplyScalar(0.5));
            kit.box(0.03, 0.03, length, '#1b1a18', wireMatrix);
          }
      prev = wireTips;
    }
    yield;
    // life beside the road
    markerPosts(this, kit, start, end, inBridge);
    bendArrows(this, kit, group, start, end, inBridge, obstacle);
    for (const site of this.farms) if (site.s >= start && site.s < end) farm(this, kit, site, R);
    if (R() < 0.3) {
      const distance = start + 40 + R() * 220;
      const quiet = !this.stops.some((stop) => Math.abs(stop.s - distance) < 40);
      if (quiet && !inBridge(distance) && !this.hasParapet(distance, -1) && world.at(distance).el < 3200)
        fruitStall(this, kit, distance, R, obstacle);
    }
    // herds
    if (R() < 0.2 && world.at(start).town < 0.05) {
      const distance = start + 40 + R() * 200;
      const side = R() < 0.5 ? -1 : 1;
      if (!inBridge(distance)) {
        for (let i = 0; i < 11; i++) {
          const clumpAt = distance + R() * 16;
          const offset = side * (5.4 + R() * 3.2);
          world.at(clumpAt, offset + side * WIDE, place);
          if (Math.abs(world.height(place.x, place.z) - place.y) < 1.5)
            goat(kit, this.frame(clumpAt, offset, true, R() * 6.28), R);
        }
        person(kit, this.frame(distance + 18, side * 6, true), R);
      }
    }
    yield;
    // stops, towns
    for (const stop of this.stops) {
      if (stop.s < start || stop.s >= end) continue;
      kit.bev = shading.lite ? 0 : ROUNDED; // you stand right beside these
      if (stop.type === 'fuel') buildPump(this, kit, group, stop, R);
      else if (stop.type !== 'view') dhaba(this, kit, group, stop, R);
      else view(this, kit, group, stop, R);
      if (stop.type === 'town' && stop.sz > 0.35) mosque(this, kit, stop, R);
      if (stop.name === 'Skardu')
        gate(this, kit, group, stop.s - 24, 'Welcome to Skardu', 'خوش آمدید سکردو', '#0b5a34');
      kit.bev = 0;
    }
    for (const shop of this.shops) {
      if (shop.s < start || shop.s >= end) continue;
      kit.bev = shading.lite ? 0 : ROUNDED;
      shopHouse(this, kit, group, shop, R);
      kit.bev = 0;
    }
    for (const stop of this.stops) {
      if (stop.type === 'dhaba' || stop.type === 'fuel') continue;
      const boardAt = stop.s - 330 - stop.sz * 90;
      if (boardAt < start || boardAt >= end || boardAt < 60) continue;
      const matrix = this.frame(boardAt, -6.4);
      obstacle(boardAt, -5.3, 0.15, 'pole');
      obstacle(boardAt, -7.5, 0.15, 'pole');
      kit.cyl(0.07, 3.4, '#777', matrix, -1.1, 1.5, 0);
      kit.cyl(0.07, 3.4, '#777', matrix, 1.1, 1.5, 0);
      this.board(
        group,
        matrix,
        'town' + stop.name,
        3.1,
        2.05,
        2.9,
        0.1,
        512,
        340,
        this.green(
          stop.name,
          `${stop.el} m  ·  ${Math.max(1, Math.round(stop.km - world.at(boardAt).km))} km`,
        ),
      );
    }
    yield;
    kit.fade = gritAt(world, start) * 0.5;
    yield* buildStreets(this, kit, group, start, end, index, inBridge, obstacle);
    const blocked = (distance, half, side) => reservedRoom(this, distance, half, side);
    yield* buildRoadFurniture(this, kit, start, end, inBridge, blocked, obstacle);
    for (const street of this.sideStreets)
      if (street.s >= start && street.s < end) yield* buildSideStreet(this, kit, group, street, index);
    yield* buildCityBlocks(this, kit, start, end);
    kit.fade = 0;
    yield;
    buildScenery(this, kit, group, start, end, index, inBridge, obstacle);
    yield;
    buildHighway(this, kit, group, start, end, R, inBridge, obstacle);
    yield;
    // street lamps
    for (let distance = start; distance < end; distance += 10.5) {
      const { town, curv } = world.at(distance);
      if (town < 0.12 || medianAt(world, distance)) continue;
      // half the lamps in the old streets are dead or gone
      if (roadDamage(world, distance) > 0.6 && (Math.round(distance / 10.5) % 2 || Math.abs(curv) > 0.02))
        continue;
      if (Math.round(distance / 10.5) % 3 === 0) {
        const matrix = this.frame(distance + 5, 5.3);
        obstacle(distance + 5, 5.3, 0.15, 'pole');
        kit.cyl(0.07, 5.5, '#4a4d50', matrix, 0, 2.6, 0);
        kit.box(1.2, 0.08, 0.12, '#4a4d50', matrix, -0.5, 5.3, 0);
        kit.box(0.5, 0.07, 0.2, '#ffd79a', matrix, -1, 5.24, 0, 0, 'n');
        kit.pool(matrix, -1.2, 0.12, 0, 11, 11, '#ffb35c', 1);
      }
    }
  }
  v3(x, y, z) {
    return new THREE.Vector3(x, y, z);
  }

  /** Builds the road ahead and removes what is behind. budget: milliseconds to spend in this frame. */
  update(distance, budget = 3) {
    const index = Math.floor(distance / CHUNK);
    const lastIndex = Math.floor(this.w.len / CHUNK - 0.001);
    const started = performance.now();
    const isMissing = (i, detailed) => {
      const entry = this.ch.get(i);
      return !entry || (detailed && !entry.detail);
    };
    const nextJob = () => {
      for (let ring = 0; ring <= 9; ring++)
        for (const i of ring ? [index + ring, index - ring] : [index]) {
          if (i < 0 || i > lastIndex || (i < index && ring > 4)) continue;
          // a street has far more in it than open country, so there the distance starts sooner
          const inTown = this.w.at((i + 0.5) * CHUNK).town > 0.5;
          const detail = ring <= (inTown ? 2 : 3) - (shading.lite ? 1 : 0) && i >= index - 1;
          if (isMissing(i, detail)) return { i, detail, steps: this.build(i, detail) };
        }
      return null;
    };
    // never ride onto a stretch that is not there yet
    const inHurry = () => !this.ch.has(index) || (index < lastIndex && !this.ch.has(index + 1));
    if (this.job && inHurry() && this.job.i !== index && this.job.i !== index + 1) this.job = null;
    while (inHurry() || performance.now() - started < budget) {
      this.job ??= nextJob();
      if (!this.job) break;
      const { value, done } = this.job.steps.next();
      if (!done) continue;
      const { i } = this.job;
      this.job = null;
      if (this.ch.has(i)) this.drop(i);
      this.ch.set(i, value);
    }
    for (const i of this.ch.keys()) if (i < index - 5 || i > index + 10) this.drop(i);
    this.hideSmall(this.w.at(distance));
  }
  /** Small things are only drawn where you can make them out. */
  hideSmall({ x, z }) {
    const reach = shading.lite ? 75 : 190;
    for (const { g, small } of this.ch.values())
      for (const mesh of small) {
        const { center, radius } = mesh.geometry.boundingSphere;
        const away = Math.hypot(g.position.x + center.x - x, g.position.z + center.z - z);
        mesh.visible = away - radius < reach;
      }
  }
  drop(i) {
    const entry = this.ch.get(i);
    this.scene.remove(entry.g);
    entry.g.traverse((object) => !object.userData.shared && object.geometry?.dispose());
    this.ch.delete(i);
  }
}
