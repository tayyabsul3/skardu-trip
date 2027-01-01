// The cameras you can ride with, plus the slow orbit on the title screen
import * as THREE from 'three';
import { clamp, lerp, smooth } from '../model/world.js';
import { SET } from '../model/settings.js';
import { damp, game, orbit } from '../model/state.js';
import { breakdownShot } from '../controller/breakdown.js';
import { settled } from '../controller/parking.js';
import { introShot } from './intro.js';
import { camera } from './stage.js';

/**
 * back: metres behind the bike, up: metres above the road, turn: radians round the bike, down: how far the
 * view tips towards the road, ahead: 1 looks along the road, 0 at the bike.
 */
export const VIEWS = [
  { name: 'Normal', back: 5.1, up: 0, down: 0.34, ahead: 1 }, // up: the camera height setting
  { name: 'Close', back: 3.3, up: 1.95, down: 0.3, ahead: 1 },
  { name: 'High', back: 9.5, up: 6.4, down: 0.42, ahead: 0.8 },
  { name: 'Top', top: true },
  { name: 'Low', back: 3.1, up: 0.62, down: 0, ahead: 1, turn: 0.32 },
  { name: 'Rider', rider: true },
  { name: 'Side', back: 5.6, up: 1.5, down: 0, ahead: 0.25, turn: 1.15 },
];
/** How fast it feels, 0 to 1. Most of it comes between 30 and 80 km/h, where you ride most of the time. */
const rushOf = (speed) => smooth(0.12, 0.95, speed) ** 0.8;
const UP = new THREE.Vector3(0, 1, 0);
const vec = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

export const isRiderView = () =>
  !!VIEWS[game.view].rider && game.mode === 'ride' && !game.crash && !game.intro && !game.breakdown;

function relaxOrbit(dt) {
  // once parked the camera drifts slowly round the bike
  if (game.mode === 'stop' && !orbit.drag) orbit.yaw += dt * 0.045 * settled();
  if (orbit.drag || game.mode !== 'ride') return;
  orbit.idle -= dt;
  if (orbit.idle > 0 || !SET.recentre) return;
  orbit.yaw *= Math.exp(-dt * 2);
  orbit.pitch *= Math.exp(-dt * 2);
}

/** Keeps a high camera under the roof the bike rides below, such as the toll plaza. */
function underRoof(dt, eye) {
  const { here, trip, road, forward } = game;
  const way = { x: eye.x - here.x, z: eye.z - here.z };
  const reach = 4 + trip.v * 0.5;
  const ahead = { x: here.x + forward.x * reach, z: here.z + forward.z * reach };
  const spots = [[ahead.x, ahead.z], ...[0, 0.5, 1].map((t) => [here.x + way.x * t, here.z + way.z * t])];
  let roof = Infinity;
  for (const solids of road.solidsNear(trip.s))
    for (const [x, z] of spots) roof = Math.min(roof, solids.roof(x, z, here.y + 3));
  const wanted = Math.max(0, eye.y - (roof - 0.9));
  game.cameraDrop = game.cameraCut ? wanted : lerp(game.cameraDrop || 0, wanted, damp(dt, wanted ? 9 : 2.5));
  eye.y -= game.cameraDrop;
}

/** How much higher the ground is `distance` in front of the bike: from the road, or from the slope off it. */
function heightAhead(distance) {
  const { motion, trip, world, forward, offRoad = 0 } = game;
  const onRoad = world.at(trip.s + distance * Math.cos(motion.heading)).y - world.at(trip.s).y;
  return lerp(onRoad, clamp(forward.y, -0.35, 0.35) * distance, clamp(offRoad));
}

function riderEyes({ forward, right }) {
  const { here, motion, trip, lookBack } = game;
  const eye = vec(here.x, here.y + 1.74 * Math.cos(motion.lean), here.z)
    .addScaledVector(right, Math.sin(motion.lean) * 1.66)
    .addScaledVector(forward, -0.42);
  // straight over the handlebar, wherever the road goes
  const gaze = vec(here.x, here.y + heightAhead(16) - 3.9, here.z)
    .addScaledVector(forward.clone().setY(0).normalize(), 16 + trip.v * 0.5)
    .sub(eye)
    .applyAxisAngle(UP, orbit.yaw + lookBack * 2.7);
  const target = eye.clone().add(gaze);
  target.y -= orbit.pitch * 14;
  return { eye, target };
}

function behindBike(dt, { heading, speed, forward }) {
  const { here, motion, trip, world, lookBack, mode, view } = game;
  const riding = mode === 'ride';
  const shot = VIEWS[view].back ? VIEWS[view] : VIEWS[0];
  const parked = mode === 'stop' ? settled() : 0;
  const following = riding || (mode === 'stop' && parked < 1);

  if (!Number.isFinite(game.cameraHeading) || game.cameraCut) game.cameraHeading = heading;
  const turn = heading - game.cameraHeading;
  game.cameraHeading += Math.atan2(Math.sin(turn), Math.cos(turn)) * damp(dt, game.crash ? 1.5 : 5);
  // pulls back when accelerating, closes in when braking
  game.cameraPull = lerp(game.cameraPull || 0, clamp(motion.accel * 0.085, -0.6, 0.5), damp(dt, 3));

  const base = shot.back + (shot.up < 1 && shot.up ? 0 : speed * 0.9);
  const distance = (base + (riding ? game.cameraPull : 0)) * orbit.zoom * (1 + parked * 0.35);
  const chosen = shot.up || SET.camHeight;
  const height = lerp(chosen, 1.72, parked) - (chosen > 1 ? rushOf(speed) * chosen * 0.28 : 0); // closer to the road looks faster
  const angle = orbit.yaw + lookBack * Math.PI + (riding ? shot.turn || 0 : 0);
  const facing = vec(-Math.sin(game.cameraHeading), 0, -Math.cos(game.cameraHeading));
  const direction = facing
    .clone()
    .setY(forward.y * 0.6)
    .normalize()
    .applyAxisAngle(UP, angle);

  const eye = vec(
    here.x,
    here.y + height + Math.sin(orbit.pitch) * distance + orbit.zoom * 0.2,
    here.z,
  ).addScaledVector(direction, -distance * Math.cos(orbit.pitch));
  if (following) underRoof(dt, eye);
  eye.y = Math.max(eye.y, world.height(eye.x, eye.z) + 0.55);

  // always in front of the bike, never towards the road
  const reach = 11 + trip.v * 0.35;
  const ahead = vec(here.x, here.y + heightAhead(reach) * 0.7, here.z).addScaledVector(facing, reach);
  const lookAhead =
    following && !game.crash
      ? Math.cos(clamp(orbit.yaw + lookBack * 1.6, -1.6, 1.6)) * 0.8 * shot.ahead * (1 - parked)
      : 0;
  const target = vec(here.x, here.y + (game.crash ? 0.6 : 1.25), here.z).lerp(
    ahead.setY(ahead.y + 1.6),
    Math.max(0, lookAhead),
  );
  // looking down a little keeps the bike above the dials at the bottom of the screen
  if (following && !game.crash) target.y -= chosen * shot.down * (1 - parked);
  // leave room for the stop panel on narrow screens
  if (mode === 'stop' && innerWidth <= 860) target.y -= eye.distanceTo(target) * 0.27;
  return { eye, target };
}

/** Straight down from above, with the road ahead towards the top of the screen. */
function fromAbove(dt, { heading, speed }) {
  const { here } = game;
  if (!Number.isFinite(game.cameraHeading) || game.cameraCut) game.cameraHeading = heading;
  const turn = heading - game.cameraHeading;
  game.cameraHeading += Math.atan2(Math.sin(turn), Math.cos(turn)) * damp(dt, 3);
  const angle = game.cameraHeading + orbit.yaw + game.lookBack * Math.PI;
  const way = vec(-Math.sin(angle), 0, -Math.cos(angle));
  const height = (19 + speed * 9) * orbit.zoom;
  const eye = vec(here.x, here.y + height, here.z).addScaledVector(way, -height * 0.16);
  underRoof(dt, eye);
  return { eye, target: vec(here.x, here.y, here.z).addScaledVector(way, height * 0.17) };
}

const TITLE_SPOTS = [
  [1, 1],
  [-1, 1],
  [0.25, 1],
  [1, 0.62],
  [-1, 0.62],
];
/** True when no railing, wall or parked car stands between the bike and a camera there. */
function clearView(direction, distance) {
  const { here, road, trip } = game;
  for (let away = 1.3; away <= distance; away += 0.25) {
    const [x, z] = [here.x - direction.x * away, here.z - direction.z * away];
    for (const solids of road.solidsNear(trip.s)) if (solids.push(x, z, here.y + 0.4, 0.2)) return false;
  }
  return true;
}

function titleOrbit({ forward }) {
  const { here, weather, world } = game;
  const swing = 0.62 + Math.sin(weather.t * 0.09) * 0.42;
  const level = forward.clone().setY(0).normalize();
  const towards = (side) => level.clone().applyAxisAngle(UP, swing * side);
  game.titleSpot ??= TITLE_SPOTS.find(([side, near]) =>
    [0.2, 0.62, 1.04].every((angle) => clearView(level.clone().applyAxisAngle(UP, angle * side), 4.7 * near)),
  ) || [1, 0.62];
  const [side, near] = game.titleSpot;
  const direction = towards(side);
  const eye = vec(here.x, here.y + 0.95 + Math.sin(weather.t * 0.06) * 0.25, here.z).addScaledVector(
    direction,
    -4.5 * near,
  );
  eye.y = Math.max(eye.y, world.height(eye.x, eye.z) + 0.5);
  const shift = innerWidth > 860 ? -innerWidth * 0.2 : 0; // the menu sits on the left
  camera.setViewOffset(innerWidth, innerHeight, shift, 0, innerWidth, innerHeight);
  return { eye, target: vec(here.x, here.y + 1.15, here.z) };
}

function shake(dt, { right, speed, riderView }) {
  const { weather, here, motion, mode, boosting } = game;
  const t = weather.t;
  const setting = SET.shake / 100;
  let amount = (0.004 + rushOf(speed) * 0.011) * (here.town > 0 ? 1.3 : 1) * (boosting ? 2.4 : 1);
  amount += (game.offRoad || 0) * smooth(2, 12, game.trip.v) * 0.02;
  amount += (game.trauma || 0) ** 2 * 0.3; // squared: small knocks barely show, hard hits do
  amount *= setting;
  const bounce = mode === 'ride' ? motion.heave * (riderView ? 1 : 0.45) * setting : 0;
  camera.position.y += (Math.sin(t * 17) * 0.6 + Math.sin(t * 29) * 0.3) * amount + bounce;
  camera.position.addScaledVector(right, Math.sin(t * 13) * amount * 0.6);

  let tilt = 0;
  if (mode === 'ride') {
    const share = riderView ? 0.62 : 0.17;
    tilt = game.cameraTilt = lerp(game.cameraTilt || 0, motion.lean * share, damp(dt, riderView ? 12 : 4));
  }
  tilt += Math.sin(t * 23) * (game.trauma || 0) ** 2 * 0.05 * setting;
  camera.up.copy(UP).addScaledVector(right, tilt);
}

/** pose: { heading, forward, right, speed (0-1), velocity } */
export function updateCamera(dt, pose) {
  relaxOrbit(dt);
  const riderView = isRiderView();
  let shot;
  if (game.mode === 'title') shot = titleOrbit(pose);
  else if (riderView) shot = riderEyes(pose);
  else if (VIEWS[game.view].top && game.mode === 'ride') shot = fromAbove(dt, pose);
  else shot = behindBike(dt, pose);
  if (game.intro && game.mode === 'ride') shot = introShot(dt, pose, shot);

  shot = (game.breakdown && breakdownShot()) || shot;

  const position = game.cameraPosition;
  const target = game.cameraTarget;
  if (game.cameraCut) {
    position.copy(shot.eye);
    target.copy(shot.target);
    game.cameraCut = false;
  }
  // move with the bike first, then ease towards the wanted spot
  const travel = pose.velocity.clone().multiplyScalar(dt * 0.985);
  const follow = damp(dt, game.mode === 'ride' ? 13 : 4);
  if (riderView) position.copy(shot.eye);
  else position.add(travel).lerp(shot.eye, follow);
  target.add(travel).lerp(shot.target, riderView ? 0.25 : follow);

  camera.position.copy(position);
  shake(dt, { ...pose, riderView });
  camera.lookAt(target);

  game.punch = (game.punch || 0) * Math.exp(-dt * 7);
  const wanted =
    -game.punch * 16 * (SET.shake / 100) +
    (game.mode === 'photo'
      ? 48
      : SET.fov +
        (riderView ? 6 : 0) +
        rushOf(pose.speed) * (riderView ? 16 : 25) +
        (game.boosting ? 14 : 0));
  if (Math.abs(camera.fov - wanted) > 0.01) {
    camera.fov = lerp(camera.fov, wanted, game.punch > 0.2 ? 0.35 : 0.08);
    camera.updateProjectionMatrix();
  }
  camera.updateMatrixWorld();
}
