// The cameras you can ride with, plus the slow orbit on the title screen
import * as THREE from 'three';
import { clamp, lerp, smooth } from '../model/world.js';
import { SET } from '../model/settings.js';
import { damp, game, orbit } from '../model/state.js';
import { breakdownShot } from '../controller/breakdown.js';
import { settled } from '../controller/parking.js';
import { BIKE_SIZE } from '../model/room.js';
import { introShot } from './intro.js';
import { camera } from './stage.js';

/** back: metres behind the bike, down: how far the view tips towards the road. Its height is a setting. */
export const VIEWS = [
  { name: 'TPP', back: 5.1, down: 0.34 },
  { name: 'FPP', rider: true },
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

const COMES_CLOSE = 3.5; // metres between a bus and the camera when the camera starts to rise
/** A bus or van right behind you: the camera looks over its roof instead of sitting inside it. */
function overRoofs(dt, eye) {
  let wanted = 0;
  for (const vehicle of game.traffic.active) {
    const { position, rotation } = vehicle.group;
    const roof = position.y + vehicle.height + 0.35;
    const [x, z] = [eye.x - position.x, eye.z - position.z];
    if (vehicle.bike || eye.y > roof || Math.abs(x) + Math.abs(z) > 16) continue;
    const [sin, cos] = [Math.sin(rotation.y), Math.cos(rotation.y)];
    const along = Math.abs(x * sin + z * cos) - vehicle.length / 2;
    const beside = Math.abs(x * cos - z * sin) - vehicle.halfWidth;
    const near = (1 - smooth(0.4, COMES_CLOSE, along)) * (1 - smooth(0.15, 0.6, beside));
    wanted = Math.max(wanted, (roof - eye.y) * near);
  }
  const now = game.cameraLift || 0;
  game.cameraLift = game.cameraCut ? wanted : lerp(now, wanted, damp(dt, wanted > now ? 10 : 2.5));
  eye.y += game.cameraLift;
}

/** How much higher the ground is `distance` in front of the bike: from the road, or from the slope off it. */
function heightAhead(distance) {
  const { motion, trip, world, forward, offRoad = 0 } = game;
  const onRoad = world.at(trip.s + distance * Math.cos(motion.heading)).y - world.at(trip.s).y;
  return lerp(onRoad, clamp(forward.y, -0.35, 0.35) * distance, clamp(offRoad));
}

/** From the driver's seat: the head moves with the car, and looks over the steering wheel. */
function driverEyes({ forward }) {
  const { bike, trip, lookBack } = game;
  bike.root.updateMatrixWorld();
  const eye = bike.body.localToWorld(bike.eye.clone());
  const reach = 16 + trip.v * 0.5;
  const gaze = forward
    .clone()
    .setY(0)
    .normalize()
    .multiplyScalar(reach)
    .setY(heightAhead(16) - 1.7)
    .applyAxisAngle(UP, orbit.yaw + lookBack * 2.7);
  const target = eye.clone().add(gaze);
  target.y -= orbit.pitch * 14;
  return { eye, target };
}

function riderEyes({ forward, right }) {
  if (game.bike.isCar) return driverEyes({ forward });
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
  const { here, motion, trip, world, lookBack, mode } = game;
  const riding = mode === 'ride';
  const [shot] = VIEWS;
  const parked = mode === 'stop' ? settled() : 0;
  const following = riding || (mode === 'stop' && parked < 1);

  if (!Number.isFinite(game.cameraHeading) || game.cameraCut) game.cameraHeading = heading;
  const turn = heading - game.cameraHeading;
  game.cameraHeading += Math.atan2(Math.sin(turn), Math.cos(turn)) * damp(dt, game.crash ? 1.5 : 5);
  // pulls back when accelerating, closes in when braking
  game.cameraPull = lerp(game.cameraPull || 0, clamp(motion.accel * 0.085, -0.6, 0.5), damp(dt, 3));

  const longer = BIKE_SIZE.length - 0.96; // than a bike: the camera stands further back and higher
  const base = shot.back + longer * 1.75 + speed * 0.9;
  const distance = (base + (riding ? game.cameraPull : 0)) * orbit.zoom * (1 + parked * 0.35);
  const chosen = SET.camHeight;
  const height =
    longer * 0.32 + lerp(chosen, 1.72, parked) - (chosen > 1 ? rushOf(speed) * chosen * 0.28 : 0); // closer to the road looks faster
  const angle = orbit.yaw + lookBack * Math.PI;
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
  if (following) {
    overRoofs(dt, eye);
    underRoof(dt, eye);
  }
  eye.y = Math.max(eye.y, world.height(eye.x, eye.z) + 0.55);

  // always in front of the bike, never towards the road
  const reach = 11 + trip.v * 0.35;
  const ahead = vec(here.x, here.y + heightAhead(reach) * 0.7, here.z).addScaledVector(facing, reach);
  const lookAhead =
    following && !game.crash
      ? Math.cos(clamp(orbit.yaw + lookBack * 1.6, -1.6, 1.6)) * 0.8 * (1 - parked)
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
    (-4.5 - (BIKE_SIZE.length - 0.96) * 1.3) * near,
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
