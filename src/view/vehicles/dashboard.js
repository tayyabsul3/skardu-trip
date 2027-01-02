// What the rider looks down on: dials, the lit panel under them, and a phone with the live map
import * as THREE from 'three';
import { canvasTex, std } from '../engine/gfx.js';
import { clamp, lerp } from '../../model/world.js';
import { rbox } from './rider.js';

const TILT = -Math.PI / 2 + 0.72; // faces the rider's eyes
const SWEEP_START = (3 / 4) * Math.PI; // dial angles, clockwise from the lower left
const SWEEP = (3 / 2) * Math.PI;
/** Ends of the dials, where the red starts, and the value of one small mark. Every fourth mark has a number. */
const SCALES = {
  bike: { speed: [140, 120, 5], revs: [14, 10, 0.5] },
  heavy: { speed: [280, 240, 10], revs: [14, 11, 0.5] },
  car: { speed: [240, 200, 10], revs: [8, 6.5, 0.5] },
};

/** Dial size in metres and where each dial sits, by dashboard style. */
const LAYOUT = {
  box: { radius: 0.047, dials: { speed: -0.054, revs: 0.054 }, plate: [0.226, 0.116] },
  twin: { radius: 0.052, dials: { speed: -0.062, revs: 0.062 }, plate: null },
  pod: { radius: 0.06, dials: { speed: 0 }, plate: null },
};

/** Safari before 16 cannot draw round corners by itself. */
CanvasRenderingContext2D.prototype.roundRect ??= function (x, y, width, height) {
  this.rect(x, y, width, height);
};

const place = (geometry, material, x = 0, y = 0, z = 0) => {
  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.set(x, y, z);
  mesh.castShadow = mesh.receiveShadow = true;
  return mesh;
};

/** A surface that shows a picture and can glow in the dark. */
const screen = (texture, glow, roughness = 0.35) =>
  std('#fff', roughness, 0, {
    map: texture,
    emissive: '#fff',
    emissiveMap: texture,
    emissiveIntensity: glow,
  });

function dialFace(kind, [full, red, mark]) {
  const size = 512;
  const middle = size / 2;
  const steps = full / mark;
  return canvasTex(size, size, (c) => {
    const shade = c.createRadialGradient(middle, middle, 40, middle, middle, middle);
    shade.addColorStop(0, '#17191c');
    shade.addColorStop(1, '#08090a');
    c.fillStyle = shade;
    c.fillRect(0, 0, size, size);
    const point = (angle, radius) => [middle + Math.cos(angle) * radius, middle + Math.sin(angle) * radius];
    const angleOf = (value) => SWEEP_START + (value / full) * SWEEP;

    c.strokeStyle = '#d5281c';
    c.lineWidth = 12;
    c.beginPath();
    c.arc(middle, middle, 226, angleOf(red), angleOf(full));
    c.stroke();

    c.strokeStyle = c.fillStyle = '#f3efe2';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.font = '700 44px "Avenir Next Condensed", "Arial Narrow", sans-serif';
    for (let i = 0; i <= steps; i++) {
      const angle = SWEEP_START + (i / steps) * SWEEP;
      const major = i % 4 === 0;
      c.lineWidth = major ? 9 : 3.5;
      c.beginPath();
      c.moveTo(...point(angle, major ? 190 : 208));
      c.lineTo(...point(angle, 230));
      c.stroke();
      if (major) c.fillText(i * mark, ...point(angle, 150));
    }
    c.font = '600 30px "Avenir Next Condensed", "Arial Narrow", sans-serif';
    c.fillText(kind === 'speed' ? 'km/h' : 'x1000 rpm', middle, 366);
  });
}

function makeDial(kind, radius, { bezel, cup, scale }) {
  const group = new THREE.Group();
  const face = screen(dialFace(kind, scale), 0.2);
  group.add(place(new THREE.CircleGeometry(radius, 48), face, 0, 0, 0.012));
  group.add(place(new THREE.TorusGeometry(radius, 0.0045, 10, 48), bezel, 0, 0, 0.014));
  if (cup) {
    const shell = new THREE.CylinderGeometry(radius * 1.04, radius * 0.72, 0.05, 40).rotateX(Math.PI / 2);
    group.add(place(shell, bezel, 0, 0, -0.014));
  }
  const needle = new THREE.Group();
  needle.position.z = 0.0155;
  const red = std('#ff4a22', 0.4, 0, { emissive: '#ff3a12', emissiveIntensity: 0.7 });
  const blade = new THREE.CylinderGeometry(0.0007, 0.0018, radius * 0.98, 4);
  needle.add(place(blade, red, 0, radius * 0.31, 0));
  needle.add(
    place(new THREE.CylinderGeometry(0.0062, 0.0068, 0.004, 20).rotateX(Math.PI / 2), std('#0c0c0d', 0.4)),
  );
  group.add(needle);
  const glass = new THREE.MeshPhysicalMaterial({
    color: '#fff',
    transparent: true,
    opacity: 0.07,
    roughness: 0.04,
    depthWrite: false,
  });
  const lens = place(new THREE.CircleGeometry(radius * 0.97, 40), glass, 0, 0, 0.0185);
  lens.castShadow = false;
  group.add(lens);
  return { group, face, needle, lens };
}

// ---------- the lit panel: warning lamps, gear, petrol and odometer
const PANEL = { width: 640, height: 150 };

function drawPanel(c, { gear, fuel, odometer, highBeam, lowFuel, engineHot }) {
  c.fillStyle = '#0b0d0e';
  c.fillRect(0, 0, PANEL.width, PANEL.height);
  c.textAlign = 'center';
  c.textBaseline = 'middle';

  const lamp = (x, y, on, color, label) => {
    c.fillStyle = on ? color : '#23282a';
    c.beginPath();
    c.arc(x, y, 25, 0, 7);
    c.fill();
    c.fillStyle = on ? '#07100c' : '#59605f';
    c.font = '700 26px "Avenir Next", Arial, sans-serif';
    c.fillText(label, x, y + 1);
  };
  lamp(44, 42, gear === 'N', '#3ddc84', 'N');
  lamp(44, 108, highBeam, '#4aa8ff', 'D');
  lamp(112, 42, lowFuel, '#ffb02e', 'F');
  lamp(112, 108, engineHot, '#ff4a2e', '!');

  // liquid crystal window
  c.fillStyle = '#a9bfa0';
  c.beginPath();
  c.roundRect(164, 12, 462, 126, 10);
  c.fill();
  c.fillStyle = '#16211a';
  c.font = '800 112px "Avenir Next Condensed", "Arial Narrow", sans-serif';
  c.fillText(gear, 218, 80);
  c.fillRect(272, 26, 3, 98);
  c.textAlign = 'right';
  c.font = '700 46px "SF Mono", Menlo, monospace';
  c.fillText(odometer.toFixed(1).padStart(6, '0'), 548, 48);
  c.font = '600 28px "Avenir Next", Arial, sans-serif';
  c.fillText('km', 606, 53);
  c.textAlign = 'left';
  c.fillText('E', 294, 105);
  c.fillText('F', 592, 105);
  const bars = 8;
  for (let i = 0; i < bars; i++) {
    c.globalAlpha = i < Math.ceil(fuel * bars - 0.05) ? 1 : 0.14;
    c.fillRect(324 + i * 32, 88, 25, 34);
  }
  c.globalAlpha = 1;
}

// ---------- the phone on its clamp
const PHONE = { width: 360, height: 720 };

function drawPhone(c, mapCanvas, { clock, place: town, next, distanceLeft }) {
  const { width, height } = PHONE;
  c.fillStyle = '#10191b';
  c.fillRect(0, 0, width, height);
  const mapTop = 60;
  const mapSize = 420;
  c.drawImage(mapCanvas, (width - mapSize) / 2, mapTop, mapSize, mapSize);
  c.fillStyle = '#10191b';
  c.fillRect(0, mapTop + mapSize, width, height);
  c.fillStyle = '#fbf5e6';
  c.textBaseline = 'middle';
  c.textAlign = 'left';
  c.font = '700 34px "Avenir Next", Arial, sans-serif';
  c.fillText(clock, 24, 32);
  c.font = '800 44px "Avenir Next Condensed", "Arial Narrow", sans-serif';
  c.fillText(town, 24, 524, width - 48);
  c.font = '500 33px "Avenir Next", Arial, sans-serif';
  c.fillText(next, 24, 578, width - 48);
  c.fillStyle = '#e3a92f';
  c.fillRect(24, 616, width - 48, 3);
  c.font = '700 36px "Avenir Next", Arial, sans-serif';
  c.fillText(distanceLeft, 24, 662, width - 48);
}

function makePhone(texture, dark) {
  const group = new THREE.Group();
  group.add(place(rbox(0.076, 0.15, 0.01, 0.0045, 4), dark));
  const display = screen(texture, 0.55, 0.12);
  const glass = place(new THREE.PlaneGeometry(0.069, 0.138), display, 0, 0, 0.0056);
  group.add(glass);
  for (const x of [-0.04, 0.04]) group.add(place(rbox(0.008, 0.03, 0.02, 0.003), dark, x, -0.01, 0));
  group.add(
    place(new THREE.CylinderGeometry(0.009, 0.009, 0.06, 12).rotateX(Math.PI / 2), dark, 0, -0.01, -0.03),
  );
  return { group, glass, display };
}

function ignitionKey(metal, dark) {
  const group = new THREE.Group();
  group.add(place(new THREE.CylinderGeometry(0.011, 0.012, 0.014, 20).rotateX(Math.PI / 2), metal));
  group.add(place(rbox(0.004, 0.02, 0.022, 0.0015), dark, 0, 0, 0.018));
  const ring = place(new THREE.TorusGeometry(0.009, 0.0009, 6, 20), metal, 0, -0.008, 0.028);
  ring.rotation.y = 0.5;
  group.add(ring, place(rbox(0.014, 0.026, 0.003, 0.0012), std('#0f6b3c', 0.5), 0, -0.029, 0.026));
  return group;
}

/**
 * scales: see SCALES. seats: for a car, where its dials and its screen sit: { dials: {at, tilt, size}, phone: {...} }.
 * style: 'box' (CG 125), 'twin' (GS 150) or 'pod' (CD 70).
 * at(x, y, z) turns bike coordinates into the handlebar's own.
 */
export function makeDashboard(style, { at, handlebar, dark, chrome, scales = 'bike', seats = null }) {
  const layout = LAYOUT[style];
  const { radius } = layout;
  const bezel = style === 'box' ? dark : chrome;
  const cluster = new THREE.Group();
  const dialSeat = seats?.dials || { at: at(0, 1.1, -0.45), tilt: TILT, size: 1.2 };
  cluster.position.copy(dialSeat.at);
  cluster.rotation.x = dialSeat.tilt;
  cluster.scale.setScalar(dialSeat.size);
  handlebar.add(cluster);
  if (layout.plate) cluster.add(place(rbox(...layout.plate, 0.04, 0.016, 5), dark, 0, 0, -0.01));

  const dials = Object.entries(layout.dials).map(([kind, x]) => {
    const dial = makeDial(kind, radius, { bezel, cup: !layout.plate, scale: SCALES[scales][kind] });
    dial.group.position.x = x;
    cluster.add(dial.group);
    return { kind, ...dial };
  });

  const panelTexture = canvasTex(PANEL.width, PANEL.height, () => {});
  const panel = screen(panelTexture, 0.4);
  const panelWidth = style === 'pod' ? 0.13 : 0.18;
  const panelHeight = (panelWidth * PANEL.height) / PANEL.width;
  const panelY = radius + panelHeight / 2 + 0.01; // above the dials, where the bars cannot hide it
  cluster.add(place(rbox(panelWidth + 0.012, panelHeight + 0.01, 0.024, 0.006, 4), dark, 0, panelY, 0));
  const panelMesh = place(new THREE.PlaneGeometry(panelWidth, panelHeight), panel, 0, panelY, 0.0126);
  cluster.add(panelMesh);

  const key = ignitionKey(chrome, dark);
  key.position.set(0, -radius - 0.045, -0.01);
  if (!seats) cluster.add(key);

  const phoneTexture = canvasTex(PHONE.width, PHONE.height, () => {});
  const phone = makePhone(phoneTexture, dark);
  const phoneSeat = seats?.phone || { at: at(-0.195, 1.19, -0.415), turn: [TILT + 0.1, 0, 0.06], size: 1.15 };
  phone.group.position.copy(phoneSeat.at);
  phone.group.rotation.set(...phoneSeat.turn);
  phone.group.scale.setScalar(phoneSeat.size);
  handlebar.add(phone.group);
  const mapCanvas = document.createElement('canvas');
  mapCanvas.width = mapCanvas.height = 336;

  let shownPanel = '';
  return {
    /** These parts move or change, so they must not be merged with the rest of the handlebar. */
    moving: [...dials.flatMap((dial) => [dial.needle, dial.lens]), panelMesh, phone.glass],

    /** readings: kmh, rpm, gear, fuel (0-1), odometer, highBeam, night (0-1), units */
    update(dt, readings) {
      const { kmh, rpm, fuel, night } = readings;
      const turns = (rpm / 1000) * (scales === 'car' ? 0.72 : 1); // a car's engine turns slower
      const values = { speed: kmh / SCALES[scales].speed[0], revs: turns / SCALES[scales].revs[0] };
      for (const dial of dials) {
        const target = SWEEP / 2 - clamp(values[dial.kind], 0, 1.02) * SWEEP;
        dial.angle = lerp(dial.angle ?? target, target, 1 - Math.exp(-dt * 14));
        dial.needle.rotation.z = dial.angle;
        dial.face.emissiveIntensity = 0.12 + night * 0.75;
      }
      panel.emissiveIntensity = 0.3 + night * 0.5;
      phone.display.emissiveIntensity = 0.75 - night * 0.15;

      const content = {
        gear: String(readings.gear),
        fuel,
        odometer: readings.odometer,
        highBeam: readings.highBeam,
        lowFuel: fuel < 0.25,
        engineHot: rpm > 9200,
      };
      const signature = JSON.stringify({
        ...content,
        fuel: Math.ceil(fuel * 8),
        odometer: Math.floor(content.odometer * 10),
      });
      if (signature === shownPanel) return;
      shownPanel = signature;
      drawPanel(panelTexture.image.getContext('2d'), content);
      panelTexture.needsUpdate = true;
    },

    /** drawMap(canvas) paints the live map. info: clock, place, next, distanceLeft */
    updatePhone(drawMap, info) {
      drawMap(mapCanvas);
      drawPhone(phoneTexture.image.getContext('2d'), mapCanvas, info);
      phoneTexture.needsUpdate = true;
    },
  };
}
