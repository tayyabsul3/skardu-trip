// Starts the game: builds the world, then runs the frame loop
import { track, trackLast } from './analytics.js';
import { endLoading } from './view/ui/loading.js';
import * as THREE from 'three';
import { World, loadData, clamp, lerp, movedDistance, LANE } from './model/world.js';
import { U, makeTextures, demTexture } from './view/engine/gfx.js';
import { LOWER } from './view/engine/tier.js';
import { Terrain } from './view/world/terrain.js';
import { Road } from './view/world/road.js';
import { Weather, Puffs } from './view/world/weather.js';
import { Birds } from './view/world/birds.js';
import { Crowd } from './view/world/crowd.js';
import { Campsite, FuelHose } from './view/world/stopProps.js';
import { TripMap } from './view/ui/map.js';
import { seatPassenger, updateJobs } from './controller/jobs.js';
import { makeRide } from './view/vehicles/ride.js';
import { rideSpec, takeSize } from './model/garage.js';
import { ContactShadows } from './view/vehicles/contact.js';
import { Traffic } from './controller/traffic.js';
import { newMotion } from './model/ride.js';
import { album, saves } from './model/save.js';
import { SET } from './model/settings.js';
import { START_CASH } from './model/prices.js';
import { $, game, now, quality, query, setGame } from './model/state.js';
import * as stage from './view/stage.js';
import { render } from './view/render.js';
import { simulate, waitAtRoadside } from './controller/simulation.js';
import { runClock } from './controller/time.js';
import { drawProfile, isLoading, showLoading, toast, updateHud } from './view/ui/hud.js';
import { readCode } from './net/protocol.js';
import { checkpoint } from './controller/saving.js';
import {
  FRIENDS_SITE,
  fail,
  frameClock,
  goToFriends,
  menu,
  planTrip,
  startRiding,
} from './controller/screens.js';
import { raceOnMap, updateRace } from './controller/race.js';
import { updateTogether } from './controller/together.js';
import { updateLandslides } from './controller/landslides.js';
import { timePace, updateWheel } from './controller/wheel.js';
import './controller/cheats.js';
import { updateRope } from './controller/rope.js';
import { newStats } from './model/journal.js';
import { friendSpots, joinRoom, shareMyRide, startNearFriends, wasInRoom } from './controller/friends.js';
import { updatePump } from './controller/stops.js';
import { updateGesture } from './controller/gestures.js';
import { pollGamepad } from './controller/input.js';
import { testTools } from './controller/testTools.js';
import { STORY } from './model/story.js';
import { VIEWS } from './view/camera.js';

const HUD_INTERVAL = 0.12;
const MAP = 7; // 7: the real line at about a third of its real length, one unit is 2.9 metres. Saves from older maps are moved along, see movedDistance()

// ---------- building a trip
function newTrip(plan, bikeSpec) {
  return {
    map: MAP,
    s: 40, // distance along the road
    d: -LANE, // sideways from the centre line, left is negative
    v: 0,
    hour: plan.hour,
    day: 1,
    month: plan.month,
    fuel: bikeSpec.tank * 0.7, // the first pump is not far
    warm: 1,
    hunger: 0.1,
    fatigue: 0.05,
    cash: START_CASH,
    snacks: plan.pack.includes('snacks') ? 4 : 0,
    jerry: plan.pack.includes('jerry') ? 1 : 0,
    cups: plan.pack.includes('thermos') ? 3 : 0,
    seen: ['Pindi'],
    stamps: {}, // place -> the day you were there
    stats: newStats(),
    cleared: {}, // landslides of today: number -> share that is cleared
    wx: plan.month === 6 ? 'fair' : 'clear',
  };
}

/** Older saves had one "energy" meter instead of hunger and fatigue. */
function upgradeTrip(trip, world) {
  if (trip.map !== MAP) {
    trip.s = movedDistance(world, trip.s, trip.map);
    trip.d = -LANE;
    trip.map = MAP;
  }
  const tiredness = clamp((1 - (trip.energy ?? 0.9)) * 0.7);
  if (!Number.isFinite(trip.warm)) trip.warm = 1;
  if (!Number.isFinite(trip.hunger)) trip.hunger = tiredness;
  if (!Number.isFinite(trip.fatigue)) trip.fatigue = tiredness;
  trip.snacks ??= 0;
  trip.stamps ??= {};
  trip.stats = { ...newStats(), ...trip.stats };
  delete trip.energy;
  return trip;
}

/** A shorter trip begins in a town further up the road. */
function startAt(name) {
  const stop = game.road.stops.find((one) => one.name === name);
  if (!stop || name === 'Pindi') return;
  Object.assign(game.trip, { s: stop.s + 90, seen: [name] });
}

function applyTestLink(world, trip, weather) {
  if (query.has('km')) {
    const km = +query.get('km');
    let i = 0;
    while (i < world.n - 2 && world.r.km[i] < km) i++;
    trip.s = i * world.step;
  }
  if (query.has('hour')) trip.hour = +query.get('hour');
  weather.set(query.get('wx') || trip.wx, true);
  weather.fixed = query.has('wx');
  weather.auto = !weather.fixed;
}

const NEAR_ENOUGH = 40; // pieces of ground still missing, all far away: they are built while you ride
/** Wait until the ground around the start is ready. */
function buildSurroundings() {
  const { terrain, road, trip, here } = game;
  const started = performance.now();
  let most = 130;
  return new Promise((resolve, reject) => {
    const step = () => {
      if (terrain.err) return reject(new Error(terrain.err));
      terrain.update(here);
      road.update(trip.s, 40);
      const left = terrain.ready < 3 ? 99 : (terrain.missing ?? 99);
      if (terrain.ready === 3) most = Math.max(most, left);
      showLoading('Raising the Karakoram…', 0.45 + 0.5 * clamp(1 - left / most));
      const done = terrain.ready === 3 && left < NEAR_ENOUGH && terrain.frame > 30 && !road.job;
      if (done || performance.now() - started > 25000) resolve();
      else setTimeout(step, 12);
    };
    step();
  });
}

/** The first picture makes the graphics card prepare every material. That is done behind the loading screen. */
async function warmUp() {
  const { renderer, scene, camera } = stage;
  const nextFrame = () => new Promise((resolve) => setTimeout(resolve, 20));
  showLoading('Chai garam, engine garam…', 1);
  render(0.001);
  await Promise.race([
    renderer.compileAsync(scene, camera),
    new Promise((resolve) => setTimeout(resolve, 2500)),
  ]);
  for (let i = 0; i < 3; i++) {
    render(0.016);
    await nextFrame();
  }
  game.cameraCut = true;
}

/** While you are in the menu the files of both roads are fetched, so that a new ride finds them in the cache. */
async function fetchAhead() {
  for (const file of ['world.json', 'dem.bin', 'babusar.json', 'kkh.json', 'relief.jpg', 'streets.json'])
    await fetch(`./data/${file}`, { priority: 'low' })
      .then((response) => response.arrayBuffer())
      .catch(() => null); // it is fetched again when it is needed
}

/** room: the friends' room for a new ride. Saved rides find theirs again by themselves. */
async function begin(plan, save, { asTitle = false, room = null } = {}) {
  const begun = performance.now();
  $('#plan').hidden = true;
  const unfold = (share) => showLoading('Unfolding the real map…', 0.06 + share * 0.28);
  unfold(0);
  stage.sound.start();
  const world = new World(await loadData(plan.route, { progress: unfold }));
  showLoading('Growing deodar forests…', 0.35);
  await new Promise((resolve) => setTimeout(resolve, 30));
  if (!U.uGround.value)
    makeTextures(SET.lite ? 2 : Math.min(8, stage.renderer.capabilities.getMaxAnisotropy()));
  demTexture(world);
  stage.resize();

  const { scene, renderer } = stage;
  const bikeSpec = rideSpec(plan);
  takeSize(bikeSpec);
  stage.sound.setEngine(bikeSpec.engine);
  const trip = upgradeTrip(save?.st || newTrip(plan, bikeSpec), world);
  const friend = room && startNearFriends(room, trip);
  const road = new Road(scene, world);
  const bike = makeRide(plan);
  scene.add(bike.root);
  const headlamp = new THREE.SpotLight('#ffe3b5', 0, 120, 0.42, 1, 1.1);
  const stopLamp = new THREE.PointLight('#ffb765', 0, 26, 1.6);
  scene.add(headlamp, headlamp.target, stopLamp);

  setGame({
    id: save?.id && save.id !== 'old' ? save.id : 't' + Date.now(),
    plan,
    trip,
    bikeSpec,
    room,
    mode: asTitle ? 'title' : 'ride',
    // the world
    world,
    road,
    terrain: new Terrain(scene, plan.route, quality, world),
    weather: new Weather(scene, renderer),
    traffic: new Traffic(scene, world, road),
    particles: new Puffs(scene),
    smoke: new Puffs(scene, 90),
    birds: new Birds(scene),
    crowd: new Crowd(scene, world, road),
    contact: new ContactShadows(scene),
    campsite: new Campsite(scene, world),
    fuelHose: new FuelHose(scene, world),
    map: new TripMap(world, road),
    here: {}, // road point under the bike, filled by world.at()
    river: null,
    // the bike
    bike,
    motion: newMotion(),
    headlamp,
    stopLamp,
    forward: new THREE.Vector3(),
    velocity: new THREE.Vector3(),
    throttle: 0,
    braking: false,
    boost: 1,
    cheats: {}, // those that are on, see cheats.js
    gearRequest: 0,
    hitCooldown: 0,
    offRoad: 0,
    // camera and picture
    view: SET.view in VIEWS ? SET.view : 0,
    lookBack: 0,
    cameraPosition: new THREE.Vector3(),
    cameraTarget: new THREE.Vector3(),
    cameraCut: true,
    fade: 1,
    sunCheck: 0,
    sunlight: 1,
    eyeExposure: 1,
    dustDebt: 0,
    // what is happening right now
    stop: null,
    leaving: null,
    gesture: null,
    crash: null,
    warned: {},
    sinceSave: 0,
    photos: [],
    thumbnail: save?.thumb || null,
  });
  game.weather.thunder = (delay) => stage.sound.thunder(delay);
  game.map.friends = friendSpots;
  game.map.races = raceOnMap;
  game.map.speed = () => game.trip.v;
  if (!save && !friend) startAt(plan.start);
  applyTestLink(world, game.trip, game.weather);
  if (!asTitle) seatPassenger();
  album.load(game.id).then((photos) => {
    if (!game.photos.length) game.photos = photos;
  });
  drawProfile();
  world.at(game.trip.s, game.trip.d, game.here);
  await buildSurroundings();

  stage.applySettings('all');
  stage.post.sp.cut = true;
  await warmUp();
  endLoading();
  track('game loaded', { seconds: Math.round((performance.now() - begun) / 100) / 10 });
  if (asTitle) {
    fetchAhead();
    return menu.open('title');
  }
  if (save) return startRiding('Chalo, phir se sarak par.');
  const from = trip.s < 100 ? 'Pindi' : plan.start;
  startRiding(friend ? `${friend.name} ke saath safar shuru.` : STORY[from] || STORY.Pindi, 'new');
  checkpoint(from || 'Joined the ride');
}

// ---------- frame loop
const pacing = { average: 0.016, frames: 0, trial: null, fixed: false, calm: 0 };

/** Lowers the resolution when frames are slow, but only keeps the change if it really helped. */
function adaptResolution(frameTime) {
  if (!SET.auto || frameTime > 0.5 || document.visibilityState !== 'visible') return;
  pacing.average = lerp(pacing.average, frameTime, 0.04);
  if (++pacing.frames < 80) return;
  pacing.frames = 0;
  const { average, trial } = pacing;
  const best = stage.fullPixelRatio();
  const least = stage.leastPixelRatio();
  if (trial) {
    if (average > trial.average * 0.93) {
      quality.pixelRatio = trial.pixelRatio;
      pacing.fixed = true;
      stage.resize();
    }
    pacing.trial = null;
  } else if (average > 0.0215 && quality.pixelRatio > least * 1.02 && !pacing.fixed) {
    pacing.trial = { pixelRatio: quality.pixelRatio, average };
    quality.pixelRatio = Math.max(least, quality.pixelRatio * (average > 0.03 ? 0.75 : 0.88));
    pacing.frames = -40;
    stage.resize();
  } else if (average > 0.0235 && !SET.picked && LOWER[SET.preset]) {
    // fewer pixels were not enough: draw less
    stage.usePreset(average > 0.036 ? 'low' : LOWER[SET.preset]);
    stage.applySettings('preset');
    Object.assign(pacing, { fixed: false, frames: -100, average: 0.018 });
    toast('Graphics lowered so the ride stays smooth. Change it in Settings.');
  } else if (average < 0.0172 && quality.pixelRatio < best * 0.97 && ++pacing.calm > 6) {
    pacing.calm = 0;
    quality.pixelRatio = Math.min(best, quality.pixelRatio * 1.08);
    stage.resize();
  }
}

// how long and how far somebody rode, sent when they close the page
addEventListener('pagehide', () => {
  const { ride } = game || {};
  if (!ride) return;
  trackLast('ride ended', {
    minutes: Math.round((now() - ride.since) / 6) / 10,
    km: Math.max(0, Math.round(game.here.km - ride.from)),
    reached: Math.round(game.here.km),
    friends: !!game.room,
  });
});

const SILENCE = { engine: false, throttle: 0, rpm: 1200, speed: 0, wind: 0, rain: 0, river: 0, gravel: 0 };
const MAP_INTERVAL = 0.5;
let sinceHud = 0;
let sinceMap = 0;

function frame() {
  requestAnimationFrame(frame);
  const time = now();
  const frameTime = time - frameClock.last;
  frameClock.last = time;
  if (!game || game.onHold || isLoading()) return;

  const passed = Math.min(frameTime, 0.05);
  pollGamepad(passed);
  if (game.mode === 'menu' && !game.room) {
    stage.sound.bikeHorn(false);
    return stage.sound.update(SILENCE);
  }

  updateWheel();
  const dt = passed * timePace();
  advance(dt);
  render(dt);
  shareMyRide(dt);
  sinceMap += passed;
  if (game.room && !$('#map').hidden && sinceMap > MAP_INTERVAL) {
    sinceMap = 0;
    game.map.redraw(); // friends keep moving while you look at the map
  }
  sinceHud += passed;
  if (game.mode !== 'title' && sinceHud > HUD_INTERVAL) {
    sinceHud = 0;
    updateHud();
  }
  adaptResolution(frameTime);
}

function advance(dt) {
  updateTogether(dt);
  updateRace();
  updateJobs(dt);
  updateLandslides(dt);
  updateRope(dt);
  if (game.mode === 'ride') return simulate(dt);
  if (game.mode === 'photo' && !game.room) return;
  const cameFrom = { menu: game.modeBeforeMenu, photo: game.photoFrom }[game.mode];
  if (cameFrom && cameFrom !== 'stop') return waitAtRoadside(dt);
  game.traffic.update(dt, { ...game.trip, d: -20 }); // parked well off the road
  if (game.mode === 'stop') {
    if (!game.room) runClock(dt); // in a room it runs in every mode, see together.js
    updateGesture(dt);
    updatePump(dt);
  }
}

// ---------- start
/** With no save, the title shows a Kunhar valley sunrise. */
const TITLE_SCENE = {
  o: {
    month: 6,
    route: 'babusar',
    bike: 'cg125',
    tint: '#a80f14',
    pack: ['jacket', 'thermos', 'tools', 'tent'],
    hour: 6.6,
  },
  st: {
    s: 22254,
    d: -LANE,
    v: 0,
    hour: 6.62,
    day: 1,
    month: 6,
    fuel: 9,
    warm: 1,
    hunger: 0.1,
    fatigue: 0,
    cash: START_CASH,
    jerry: 0,
    cups: 3,
    snacks: 0,
    seen: [],
    wx: 'clear',
  },
};

async function showTitle(lastRide) {
  const scene = lastRide || TITLE_SCENE;
  await begin(scene.o, scene, { asTitle: true });
  game.isLastRide = !!lastRide;
}

/** A new ride with friends. Without the room there is no ride, so fall back to the title. */
async function beginWithFriends(plan, create, lastRide) {
  showLoading('Finding your friends…', 0.05);
  const slow = setTimeout(() => showLoading('Waking the room server. This can take a minute…', 0.08), 3000);
  let room;
  try {
    room = await joinRoom(plan, create).finally(() => clearTimeout(slow));
  } catch (error) {
    await showTitle(lastRide);
    return toast(error.message, 8000);
  }
  Object.assign(plan, room.trip);
  await begin(plan, null, { room });
}

async function start() {
  if (FRIENDS_SITE && query.has('room')) return goToFriends(query.get('room'));
  stage.applySettings();
  stage.resize();
  const pending = saves.pending();
  const lastRide = saves.auto();
  const code = readCode(query.get('room') || '');
  if (pending?.fresh && pending.o.room) await beginWithFriends(pending.o, pending.create, lastRide);
  else if (pending) await begin(pending.o, pending.fresh ? null : pending);
  else if (code && wasInRoom(code) && lastRide?.o.room === code) await begin(lastRide.o, lastRide);
  else if (code) {
    await showTitle(lastRide);
    planTrip({ code });
  } else if (query.has('friends')) {
    await showTitle(lastRide);
    planTrip({ code: '' });
  } else if (query.has('km'))
    await begin({
      month: +(query.get('month') || 6),
      route: query.get('route') || 'babusar',
      bike: query.get('bike') || 'cg125',
      tuned: query.has('tuned'),
      tint: query.get('tint') ? '#' + query.get('tint') : undefined,
      pack: ['jacket', 'thermos', 'tools', 'tent', 'snacks'],
      hour: 8,
    });
  else {
    await showTitle(lastRide);
  }
  frame();
}

// not on the public sites, there it would be a ready-made cheat
if (['localhost', '127.0.0.1'].includes(location.hostname)) window.__game = testTools(advance);
start().catch(fail);
