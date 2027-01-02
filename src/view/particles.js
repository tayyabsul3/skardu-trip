// Dust, spray, sparks, exhaust and steam around the bike
import * as THREE from 'three';
import { smooth, HALF, WIDE } from '../model/world.js';
import { U } from './engine/gfx.js';
import { BIKE_SIZE } from '../model/room.js';
import { game } from '../model/state.js';

const DUST = [0.72, 0.6, 0.44];
const SPRAY = [0.8, 0.85, 0.9];
const EXHAUST = [0.7, 0.7, 0.72];
const SMOKE = [0.78, 0.78, 0.79]; // burnt rubber
const STEAM = [0.95, 0.95, 0.95];
const SPARK = [5, 2.2, 0.6];
const jitter = (size = 1) => (Math.random() - 0.5) * size;

function tyreDust(dt, { forward, speed }, rear) {
  const { trip, motion, here, world, particles } = game;
  const wetness = U.uWet.value;
  const loose = Math.abs(trip.d) > HALF - 0.5 || Math.abs(motion.slip) > 0.1;
  const roadDust = smooth(2900, 3700, here.el) * 0.5 + world.arid(here.x, here.z) * 0.12;
  const dust = (loose ? 1 : roadDust) * (1 - wetness) * (1 - U.uSnow.value) * smooth(4, 16, trip.v);
  if (game.mode === 'ride')
    game.dustDebt += dt * (dust * 34 + wetness * speed * 40 + Math.abs(motion.loose) * 26);
  const wet = wetness > 0.4;
  const onTarmac = Math.abs(motion.loose) > 0.1 && Math.abs(trip.d) < HALF;
  for (; game.dustDebt > 1; game.dustDebt--)
    particles.emit(
      rear.x,
      rear.y,
      rear.z,
      forward.x * trip.v * 0.12 + jitter(),
      wet ? 1.4 : 0.7,
      forward.z * trip.v * 0.12 + jitter(),
      wet ? 0.4 : 0.55,
      wet ? 0.5 : 1.3,
      wet ? 0.16 : 0.2 * Math.min(1, dust + 0.3),
      wet ? SPRAY : onTarmac ? SMOKE : DUST,
    );
}

function crashDebris() {
  const { crash, here, particles } = game;
  if (!crash || crash.speed < 1) return;
  const x = here.x + jitter(1.2);
  const z = here.z + jitter(1.2);
  particles.emit(x, here.y + 0.2, z, jitter(2), 0.9, jitter(2), 0.8, 1.4, 0.35, DUST);
  if (crash.time < 1.2 && Math.abs(game.trip.d) < HALF)
    particles.emit(x, here.y + 0.08, z, jitter(5), 2.2, jitter(5), 0.05, 0.35, 1, SPARK);
}

/** One puff at the front wheel when you hit something. */
function hitBurst({ forward }) {
  const { burst, here, particles } = game;
  if (!burst) return;
  game.burst = null;
  const [x, y, z] = [
    here.x + forward.x * BIKE_SIZE.length,
    here.y + 0.45,
    here.z + forward.z * BIKE_SIZE.length,
  ];
  for (let i = 0; i < burst.amount; i++) {
    particles.emit(x, y, z, jitter(3), 0.8 + Math.random(), jitter(3), 0.3, 0.9, 0.3, DUST);
    if (burst.sparks)
      particles.emit(x, y, z, jitter(7), 1 + Math.random() * 3, jitter(7), 0.05, 0.3, 1, SPARK);
  }
}

const FACTORY_SMOKE = [0.62, 0.6, 0.58];
/** Slow plumes from the factory stacks near you. */
function factorySmoke(dt) {
  const { road, smoke, trip, weather } = game;
  smoke.m.material.uniforms.uSh.value = game.sunlight;
  for (const { x, y, z, s } of road.smokes)
    if (Math.abs(s - trip.s) < 1500 && Math.random() < dt * 5)
      smoke.emit(x + jitter(), y, z + jitter(), 0.6, 2.6, 0.3, 9, 13, 0.5, FACTORY_SMOKE);
  smoke.update(dt, 0.8 + weather.cur.wind * 0.6);
}

export function updateParticles(dt, pose, parked) {
  const { trip, here, world, weather, particles, stop } = game;
  const { forward, right } = pose;
  const rear = new THREE.Vector3(here.x, here.y + 0.12, here.z).addScaledVector(
    forward,
    0.21 - BIKE_SIZE.length,
  );
  particles.m.material.uniforms.uSh.value = game.sunlight;
  tyreDust(dt, pose, rear);
  factorySmoke(dt);
  crashDebris();
  hitBurst(pose);

  if (parked && stop?.type !== 'view' && stop?.type !== 'camp' && Math.random() < dt * 9) {
    // kettle on the stove
    const kettle = world.at(stop.s + 2, -8.9 - WIDE);
    const y = world.height(kettle.x, kettle.z) + 1.7;
    particles.emit(kettle.x, y, kettle.z, 0, 0.5, 0, 0.35, 2.2, 0.3, STEAM);
  } else if (trip.v < 3 && !parked && !game.crash && Math.random() < dt * 8) {
    const x = rear.x + right.x * 0.18;
    const z = rear.z + right.z * 0.18;
    particles.emit(x, here.y + 0.36, z, -forward.x * 0.7, 0.25, -forward.z * 0.7, 0.1, 0.9, 0.13, EXHAUST);
  }
  const tea = Math.random() < dt * 14 && game.bike.teaSpot();
  if (tea) {
    const drift = trip.v * 0.9; // steam starts out moving with the cup
    particles.emit(
      tea.x,
      tea.y + 0.05,
      tea.z,
      forward.x * drift,
      0.22,
      forward.z * drift,
      0.05,
      0.9,
      0.3,
      STEAM,
    );
  }
  particles.update(dt, weather.cur.wind * 0.8);
}
