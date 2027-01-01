// Places the bike in the world, updates everything around it and draws the frame
import { gritAt } from '../model/regions.js';
import * as THREE from 'three';
import { clamp, lerp, smooth, WIDE } from '../model/world.js';
import { U, updateSunMap } from './engine/gfx.js';
import { SET } from '../model/settings.js';
import { SPEED_TO_KMH, damp, game, keys, pad } from '../model/state.js';
import { camera, mirror, post, rearView, renderer, sound } from './stage.js';
import { isRiderView, updateCamera } from './camera.js';
import { bikeOnGround } from '../controller/offroad.js';
import { drawBreakdown, riderIsAway } from '../controller/breakdown.js';
import { whileStopped } from '../controller/parking.js';
import { updateFriends } from '../controller/friends.js';
import { showRope } from '../controller/rope.js';
import { updateRadio } from '../controller/radio.js';
import { nearestStop } from './ui/hud.js';
import { updateParticles } from './particles.js';

const DISMOUNT_AT = 2.5;
const FLAT_SINKS = 0.035; // metres
const vec = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const scratch = vec();

const isParked = () =>
  game.mode === 'stop' ||
  (game.photoFrom === 'stop' && game.mode === 'photo') ||
  (game.modeBeforeMenu === 'stop' && game.mode === 'menu');

function settleMotion(dt) {
  const stillRiding =
    game.mode === 'ride' || game.mode === 'menu' || (game.mode === 'photo' && game.photoFrom !== 'stop');
  if (stillRiding) return;
  const { motion } = game;
  const keep = Math.exp(-dt * 5);
  for (const part of ['lean', 'steerAngle', 'pitch', 'heave', 'accel', 'brake', 'slip', 'loose'])
    motion[part] *= keep;
  motion.leanRate = 0;
}

/** Works out position, height and direction of the bike. */
function placeBike(dt) {
  const { trip, world, here, motion, bike } = game;
  world.at(trip.s, trip.d, here);
  const heading = Math.atan2(-here.tx, -here.tz) - motion.heading;
  const flat = vec(-Math.sin(heading), 0, -Math.cos(heading));
  const slope = bikeOnGround(here, trip.d, heading);
  // suspension smooths small steps in the ground
  game.slope = lerp(game.slope ?? slope, slope, damp(dt, 10));
  here.y += game.hop?.up || 0; // in the air after a crest
  bike.root.position.set(here.x, here.y, here.z);
  bike.root.rotation.set(Math.atan(game.slope), heading - motion.slip, 0, 'YXZ');
  if (trip.flat && !game.crash) {
    // the rear sits on its rim
    bike.root.position.y -= FLAT_SINKS;
    bike.root.rotation.x += FLAT_SINKS / 1.4;
  }
  drawBreakdown(bike.root);
  bike.showRider(!riderIsAway());

  const forward = game.forward.set(flat.x, game.slope, flat.z).normalize();
  const right = vec(-forward.z, 0, forward.x).normalize();
  const velocity = game.velocity.copy(forward).multiplyScalar(game.mode === 'ride' ? trip.v : 0);
  return { heading, forward, right, velocity, speed: clamp(trip.v / 36) };
}

function headlightLevel() {
  const { trip, weather } = game;
  if (game.gesture?.name === 'horn') return 1;
  if (trip.lamp === 2) return 0;
  if (trip.lamp === 1) return 1;
  const gloom = smooth(0.4, 0.9, weather.cur.dark) * 0.35;
  return Math.max(U.uNight.value, gloom, weather.kind === 'mist' ? 0.4 : 0);
}

function animateBike(dt, lampLevel) {
  const { trip, motion, weather, bike, here } = game;
  const parked = isParked();
  const stopTime = game.stopTime ?? 9;
  let lean = motion.lean;
  if (parked)
    lean = lerp(lean, -0.12, smooth(1.4, 2.4, stopTime)); // side stand
  else if (trip.v < 1 && !game.crash) lean = -0.055; // left foot down

  const mounting = game.leaving && game.leaving.time < -0.4;
  const helped = game.breakdown && !game.breakdown.waiting;
  if (helped) lean = game.breakdown.carried ? 0 : -0.12;
  game.riderStanding = helped || (parked ? stopTime > DISMOUNT_AT : !!mounting);
  // friends see exactly what is drawn here
  game.shownLean = lean;
  game.shownLamp = lampLevel;
  const walking = game.mode === 'ride' && !game.crash ? game.walking || 0 : 0;
  game.footDown = parked ? stopTime > 1.6 : trip.v < 0.7;
  bike.animate(dt, {
    motion,
    lean,
    time: weather.t,
    wheelSpeed: game.mode === 'photo' ? 0 : trip.v - walking,
    walking,
    speed: trip.v,
    kmh: trip.v * SPEED_TO_KMH,
    steer: motion.steerAngle * 2,
    braking: game.braking,
    lamp: lampLevel,
    readings: {
      gear: trip.v < 0.3 ? 'N' : motion.gear,
      fuel: trip.fuel / game.bikeSpec.tank,
      odometer: here.km,
      highBeam: lampLevel > 0.5,
      night: U.uNight.value,
    },
    footDown: game.footDown,
    standing: game.riderStanding,
    lookBack: game.lookBack,
    nitro: game.mode === 'ride' && game.boosting,
    gesture: game.mode === 'photo' && !parked ? { name: 'peace', time: 1 } : game.gesture,
    crash: game.crash,
  });
  bike.hideHead(isRiderView());
}

function updateLights(forward, lampLevel) {
  const { here, headlamp, stopLamp, world, campsite } = game;
  headlamp.intensity = lampLevel * 190 * (game.crash ? 0.3 : 1);
  headlamp.position.set(here.x, here.y + 0.95, here.z).addScaledVector(forward, 0.7);
  headlamp.target.position
    .copy(headlamp.position)
    .addScaledVector(forward, 20)
    .add(scratch.set(0, -1.5, 0));

  if (campsite.fire.visible) {
    stopLamp.position.copy(campsite.firePosition);
    stopLamp.intensity = (0.35 + U.uNight.value) * (16 + Math.sin(game.weather.t * 13) * 3);
    return;
  }
  const stop = nearestStop();
  stopLamp.intensity = stop.type === 'view' ? 0 : U.uNight.value * 24;
  const p = world.at(stop.s, -7.6 - WIDE);
  stopLamp.position.set(p.x, p.y + 2.8, p.z);
}

/** Is the sun behind a ridge? Marches over the real elevation, a few times a second. */
function updateSunlight(dt) {
  const { here, world } = game;
  game.sunCheck -= dt;
  if (game.sunCheck > 0) return;
  game.sunCheck = 0.25;
  const sun = U.uSunDir.value;
  let light = 1;
  let distance = 34;
  for (let i = 0; i < 12; i++, distance *= 1.45) {
    const ridge = world.demAt(here.x + sun.x * distance, here.z + sun.z * distance);
    light = Math.min(light, 0.5 + (here.y + 5 + sun.y * distance - ridge) / (distance * 0.05 + 4));
  }
  game.sunlight = clamp(light);
}

function updatePostEffects(dt, speed) {
  const { weather, trip, mode, here } = game;
  const uniforms = post.u;
  const riding = mode === 'ride';
  const night = U.uNight.value;
  const sun = U.uSunDir.value;
  const onScreen = scratch.copy(sun).multiplyScalar(5000).add(camera.position).project(camera);
  const facingSun = sun.dot(camera.getWorldDirection(vec())) > 0;

  uniforms.uRayC.value.copy(U.uSunCol.value).multiplyScalar(0.8 + 0.4 * smooth(1, 6, weather.cur.fog));
  let rays = 0;
  if (facingSun && SET.rays)
    rays =
      lerp(1, 0.35, U.uMoon.value) *
      smooth(1.9, 0.9, Math.max(Math.abs(onScreen.x), Math.abs(onScreen.y))) *
      (1 - weather.cur.dark) *
      smooth(-3, 3, weather.sunEl);
  uniforms.uSunS.value.set(onScreen.x * 0.5 + 0.5, onScreen.y * 0.5 + 0.5, rays);

  updateSunlight(dt);
  const shade = (1 - game.sunlight) * 0.6 * (1 - night) * (1 - weather.cur.dark);
  game.eyeExposure = lerp(game.eyeExposure, 1 + shade, damp(dt, 1.2));
  uniforms.uExp.value = (weather.exposure * game.eyeExposure * SET.bright) / 100;
  uniforms.uT.value = weather.t % 100;
  uniforms.uRain.value = weather.cur.rain * (riding ? 1 : 0.5);
  uniforms.uSpeed.value = riding ? speed * speed : 0;
  uniforms.uCold.value = clamp((6 - weather.temp) / 14) * 0.8 + weather.cur.rain * 0.3;
  uniforms.uSat.value = 1 - weather.cur.dark * 0.16;

  // fade to black, and heavy eyelids when tired
  const fadeTarget = game.fadeTarget || 0;
  game.fade = lerp(game.fade, fadeTarget, damp(dt, fadeTarget ? 6 : 1.8));
  const sleepy = riding ? smooth(0.75, 1, trip.fatigue) : 0;
  const blink = sleepy * 0.9 * smooth(1 - sleepy * 0.12, 1, Math.sin(weather.t * 0.8));
  uniforms.uFade.value = Math.max(game.fade, blink);

  const blur = post.sp.mb.material.uniforms;
  blur.uBike.value.set(here.x, here.y + 0.85, here.z).sub(camera.position);
  blur.uT.value = post.sp.r1.material.uniforms.uT.value = weather.t % 10;
  post.sp.dt = dt;
  post.bloom.strength = (lerp(0.26, 0.2, night) * SET.bloom) / 100;
  post.bloom.radius = lerp(0.6, 0.5, night);
  post.bloom.threshold = 1.0;
}

function updateSound(dt) {
  const { mode, motion, trip, weather, river, here } = game;
  const idling = 1250;
  const revs = mode === 'ride' && !game.crash ? 1250 + (motion.rpm - 1300) * 0.8 : 1250;
  game.soundRpm = mode === 'ride' ? revs : lerp(game.soundRpm || idling, idling, damp(dt, 4));
  game.hornTime = (game.hornTime || 0) - dt;
  const pressing = keys.horn || pad.horn;
  game.hornOn = mode === 'ride' && (game.hornTime > 0 || !!pressing);
  sound.bikeHorn(game.hornOn);
  updateRadio();
  sound.update({
    engine: !isParked() && mode !== 'title' && !game.crash && !game.breakdown,
    throttle: game.throttle,
    rpm: game.soundRpm,
    speed: trip.v,
    wind: weather.cur.wind,
    rain: weather.cur.rain,
    river: river ? smooth(75, 12, river.d) : 0,
    gravel: Math.max(game.crash ? 1 : 0, game.offRoad, Math.abs(motion.slip) > 0.1 ? 0.8 : 0.04),
    skid: mode === 'ride' && !game.crash ? game.skid || 0 : 0,
    closeUp: isRiderView(),
    nitro: mode === 'ride' && !game.crash && game.boosting,
    daylight: (1 - U.uNight.value) * smooth(3600, 2800, here.el),
  });
}

/** Mirror plane: wet tarmac under the bike, otherwise the nearest water. */
function updateMirror(dt) {
  const { here, world, trip, river, road, terrain, weather, particles } = game;
  let plane = null;
  if (U.uWet.value * (1 - U.uSnow.value) > 0.12) {
    plane = {
      kind: 'road',
      p: vec(here.x, world.at(trip.s, 0).y + 0.05, here.z),
      n: vec(-here.tx * here.grade, 1, -here.tz * here.grade).normalize(),
    };
  } else {
    let nearest = 260;
    let lake = null;
    for (const l of world.lakes) {
      const distance = Math.hypot(
        Math.max(l.a - here.x, 0, here.x - l.c),
        Math.max(l.b - here.z, 0, here.z - l.d),
      );
      if (distance < nearest) [nearest, lake] = [distance, l];
    }
    if (lake || river?.d < 110)
      plane = { kind: 'water', p: vec(here.x, lake ? lake.y : river.h, here.z), n: vec(0, 1, 0) };
  }
  game.hiddenInMirror ||= [road.water, terrain.grass, weather.rain, weather.snow, weather.mist, particles.m];
  const roadMeshes = [...road.ch.values()].map((chunk) => chunk.g.userData.rm);
  mirror.update(dt, camera, plane, [...game.hiddenInMirror, ...roadMeshes]);
}

/** The handlebar mirrors only matter through the rider's eyes. */
function updateRearView(forward) {
  const { bike, weather, terrain, particles } = game;
  const inUse = isRiderView();
  document.body.classList.toggle('riderView', inUse);
  bike.showInMirrors(inUse ? rearView.target.texture : null);
  if (!inUse) return;
  const hidden = [bike.root, terrain.grass, weather.rain, weather.snow, weather.mist, particles.m];
  rearView.update(camera.position, forward, hidden);
}

export function render(dt) {
  const { trip, world, here, weather, terrain, road, campsite, fuelHose } = game;
  whileStopped(dt);
  settleMotion(dt);
  const pose = placeBike(dt);
  game.river = world.river(here.x, here.z);
  const lampLevel = headlightLevel();
  animateBike(dt, lampLevel);
  campsite.update(dt, game);
  fuelHose.update(game);
  updateLights(pose.forward, lampLevel);
  updateCamera(dt, pose);
  updateFriends(dt);
  showRope();

  weather.update(dt, {
    pos: game.bike.root.position,
    fwd: pose.forward,
    hour: trip.hour,
    month: trip.month,
    arid: world.arid(here.x, here.z),
    el: here.el,
    grit: gritAt(world, trip.s),
    vel: pose.velocity,
    world,
  });
  terrain.update(here, camera);
  road.update(trip.s);
  game.crowd.update(dt, game);
  game.birds.update(dt, here, U.uNight.value, weather.cur.rain);
  game.contact.update();
  updateParticles(dt, pose, isParked());
  updatePostEffects(dt, pose.speed);
  updateSound(dt);

  renderer.info.reset();
  updateSunMap(renderer, here.x, here.z);
  updateMirror(dt);
  updateRearView(pose.forward);
  post.comp.render(dt);

  if (game.afterRender && game.fade < 0.06) {
    const callback = game.afterRender;
    game.afterRender = null;
    callback();
  }
}
