// Riding with friends: joining a room, and showing the other riders on the road, the map and the HUD
import * as THREE from 'three';
import { track } from '../analytics.js';
import { rideSpec } from '../model/garage.js';
import { clamp, lerp, wrapAngle } from '../model/world.js';
import { isCar, makeRide } from '../view/vehicles/ride.js';
import { buildVehicle } from '../view/vehicles/models.js';
import { U } from '../view/engine/gfx.js';
import { SET } from '../model/settings.js';
import { Room } from '../net/room.js';
import { MAX_RIDERS, SMOOTH, STATUS, packState } from '../net/protocol.js';
import { $, SPEED_TO_KMH, game, now } from '../model/state.js';
import { camera, scene, sound } from '../view/stage.js';
import { toast } from '../view/ui/hud.js';
import { GESTURES } from './gestures.js';
import { bikeOnGround } from './offroad.js';
import { receiveTraffic, receiveWorld } from './together.js';
import { cancelSleep } from './stops.js';
import { hearRace, leftRace } from './race.js';
import { hearFight } from './fight.js';
import { forgetVoice, hearFriend, isTalking, leaveVoice, placeVoice } from './voice.js';
import { hearRope, isRope } from './rope.js';
import { hearSlide, tellCleared } from './landslides.js';

const SEND_INTERVAL = 1 / 14;
const DELAY = 0.17; // friends are shown slightly in the past, so there is always a next update to move towards
const MAX_GUESS = 0.5; // seconds a friend keeps rolling when updates stop coming
const JUMP = 60; // further than this in one update is a reset or a loaded save, not riding
const DETAILED = 90; // closer than this friends get the full bike and rider
const VISIBLE = 900;
const TAG_RANGE = 260;
const HEARD = 140;
const HORN_HEARD = 420;
// by seat in the room, one for each of MAX_RIDERS
const COLORS = ['#ffcf4a', '#5ccbff', '#ff8ad4', '#9bee6f', '#ff7a45', '#b79bff', '#f4f4f4', '#2fd6b0'];
const GESTURE_NAMES = Object.keys(GESTURES);
const TAB_KEY = 'skardu-in-room'; // so a refreshed page returns to its own ride

export const colorOf = (rider) => COLORS[rider.slot % COLORS.length];

// ---------- joining and leaving
function showCodeInAddress(code) {
  const url = new URL(location.href);
  if (code) url.searchParams.set('room', code);
  else url.searchParams.delete('room');
  history.replaceState(null, '', url);
}

/** Go into the room written in the plan. Throws with a readable message when that fails. */
export async function joinRoom(plan, create) {
  const { route, month, hour, bike, tuned, tint, pack } = plan;
  const room = new Room({
    code: plan.room,
    me: { name: plan.rider, bike, tuned: !!tuned, tint, pack },
    trip: { route, month, hour },
    create,
    on: {
      joined(rider) {
        toast(`${rider.name} ab aap ke saath hain.`, 3000);
        tellCleared(room);
      },
      left(rider) {
        forgetVoice(rider);
        leftRace(rider);
        toast(`${rider.name} room se nikal gaye.`, 3000);
      },
      ride(rider) {
        if (bodies.has(rider.id)) removeBody(rider.id); // drawn again as what they have now
        toast(`${rider.name} ne gaari badal li: ${rideSpec(rider).name}.`, 3000);
      },
      voice: hearFriend,
      hit: (rider, kind, side, force) =>
        isRope(kind) ? hearRope(rider, kind) : hearFight(rider, kind, side, force),
      race: hearRace,
      slide: hearSlide,
      lost: () => toast('Room se raabta toot gaya. Dobara koshish ho rahi hai.', 3000),
      back() {
        sayAway();
        toast('Room se raabta wapas aa gaya.', 2500);
      },
      world: (world, rider) => receiveWorld(room, world, rider),
      traffic: (list, rider) => receiveTraffic(room, list, rider),
    },
  });
  await room.join();
  track(room.riders.size ? 'room joined' : 'room opened', { riders: room.riders.size + 1 });
  sessionStorage.setItem(TAB_KEY, plan.room);
  showCodeInAddress(plan.room);
  return room;
}

/** Continue a saved ride: go back into its room without holding up the ride. */
export async function rejoinRoom() {
  const current = game;
  if (!current.plan.room || current.room) return;
  try {
    const room = await joinRoom(current.plan, true);
    if (game === current && current.plan.room) current.room = room;
    else room.leave();
  } catch (error) {
    toast(`${error.message} You are riding alone.`, 5000);
  }
}

export function leaveRoom() {
  cancelSleep();
  leaveVoice();
  game.room?.leave();
  game.room = null;
  delete game.plan.room;
  sessionStorage.removeItem(TAB_KEY);
  showCodeInAddress(null);
}

/** True when this tab was already riding in the room, for example before a refresh. */
export const wasInRoom = (code) => sessionStorage.getItem(TAB_KEY) === code;

/** Everyone gets a place of their own behind the first rider: rows of three, so eight fit before the road begins. */
function takePlace(trip, room, s) {
  const place = (room.slot + MAX_RIDERS - 1) % MAX_RIDERS;
  trip.s = Math.max(22, s - 8 - Math.floor(place / 3) * 5);
  trip.d += ((place % 3) - 1) * 1.8;
}

/** New arrivals start just behind a friend, at the friend's time of day. */
export function startNearFriends(room, trip) {
  const friend = [...room.riders.values()].find((rider) => rider.states.length);
  if (!friend) {
    if (room.slot) takePlace(trip, room, trip.s);
    return null;
  }
  const { s, hour, day } = friend.states.at(-1);
  takePlace(trip, room, s);
  Object.assign(trip, { hour: clamp(hour, 0, 23.99), day: Math.max(1, Math.round(day)) });
  return friend;
}

/** Copy the invite link. Returns what to tell the player. */
export async function copyInvite() {
  const { link, linkIsLocal } = game.room;
  try {
    await navigator.clipboard.writeText(link);
  } catch {
    // plain http on Wi-Fi has no clipboard access, but the old way still works
    const box = document.createElement('textarea');
    box.value = link;
    document.body.append(box);
    box.select();
    const copied = document.execCommand('copy');
    box.remove();
    if (!copied) return link;
  }
  return linkIsLocal ? 'Copied, but it only works on this computer. See README' : 'Link copied';
}

// ---------- sending
let sinceSent = 0;

function statusNow(atStop, inMenu) {
  if (game.sleeping) return STATUS.sleep;
  if (atStop || game.breakdown) return STATUS.stop;
  return inMenu ? STATUS.menu : STATUS.ride;
}

function myState(away) {
  const { trip, motion, gesture, crash } = game;
  const inMenu = game.mode === 'menu';
  const parked = game.mode === 'stop' || (inMenu ? game.modeBeforeMenu : game.photoFrom) === 'stop';
  const atStop = parked && game.mode !== 'ride';
  return packState({
    ...{ s: trip.s, d: trip.d, v: away || atStop ? 0 : trip.v },
    ...{ heading: motion.heading, lean: game.shownLean ?? 0, slip: motion.slip, steer: motion.steerAngle },
    ...{ pitch: motion.pitch, heave: motion.heave, accel: motion.accel, brake: motion.brake },
    ...{ gear: motion.gear, rpm: motion.rpm, shiftTimer: motion.shiftTimer, shiftWay: motion.shiftWay },
    ...{ time: now(), hour: trip.hour, day: trip.day },
    status: away ? STATUS.away : statusNow(atStop, inMenu),
    lamp: game.shownLamp ?? 0,
    braking: game.braking,
    horn: !!game.hornOn,
    nitro: !!game.boosting,
    footDown: !!game.footDown,
    standing: !!game.riderStanding,
    lookBack: game.lookBack,
    gesture: gesture ? GESTURE_NAMES.indexOf(gesture.name) : -1,
    gestureTime: gesture?.time ?? 0,
    crashSide: crash?.side ?? 0,
    crashTime: crash?.time ?? 0,
    crashImpact: crash?.impact ?? 0,
  });
}

export function shareMyRide(dt) {
  sinceSent += dt;
  if (!game.room?.online || document.hidden || sinceSent < SEND_INTERVAL) return;
  sinceSent = Math.min(sinceSent - SEND_INTERVAL, SEND_INTERVAL);
  game.room.send({ t: 'state', state: myState(false) });
  game.room.measureLag();
}

// a hidden tab stops drawing, so tell friends instead of freezing at full speed
function sayAway() {
  if (document.hidden && game?.room?.online) game.room.send({ t: 'state', state: myState(true) });
}
document.addEventListener('visibilitychange', sayAway);

// ---------- receiving
/** Where a friend is right now, blended from the updates around this moment. */
function stateNow(rider) {
  const { states } = rider;
  if (!states.length) return null;
  return carryOn(blended(states, now() - rider.offset - DELAY));
}

/**
 * Every picture of a friend is a little old. Moving them on by their own speed puts them where they are now, so
 * two riders side by side see each other side by side.
 */
function carryOn(state) {
  const late = DELAY + clamp(game.room.lag, 0, 0.35);
  if (state.crashSide || state.status === STATUS.away) return state;
  return {
    ...state,
    s: state.s + state.v * Math.cos(state.heading) * late,
    d: state.d + state.v * Math.sin(state.heading) * late,
  };
}

function blended(states, time) {
  while (states.length > 2 && states[1].time <= time) states.shift();
  const [from, to] = states;
  if (!to || time <= from.time) return { ...from };
  const span = to.time - from.time;
  if (time >= to.time) {
    const guess = Math.min(time - to.time, MAX_GUESS);
    return {
      ...to,
      s: to.s + to.v * Math.cos(to.heading) * guess,
      d: to.d + to.v * Math.sin(to.heading) * guess,
    };
  }
  const state = { ...to };
  if (Math.abs(to.s - from.s) > JUMP || span <= 0) return state;
  const share = (time - from.time) / span;
  for (const field of SMOOTH) state[field] = lerp(from[field], to[field], share);
  state.heading = from.heading + wrapAngle(to.heading - from.heading) * share;
  // a gesture or fall that has just begun must not be blended with the one before
  if (from.gesture !== to.gesture) state.gestureTime = to.gestureTime;
  if (from.crashSide !== to.crashSide) state.crashTime = to.crashTime;
  return state;
}

// ---------- models
/** The bikes of friends close enough to see well. */
export function* friendModels() {
  for (const { isNear, detailed, state } of bodies.values())
    if (isNear && detailed?.root.visible && !state?.crashSide) yield detailed.root;
}
const bodies = new Map(); // rider id -> { rider, state, point, detailed, simple, tag, slope }

function addBody(rider) {
  const tag = document.createElement('div');
  tag.className = 'tag';
  tag.textContent = rider.name;
  tag.style.setProperty('--rider', colorOf(rider));
  tag.hidden = true;
  $('#tags').append(tag);
  const body = { rider, tag, point: {}, detailed: null, simple: null, slope: null };
  bodies.set(rider.id, body);
  return body;
}

function removeModel(root) {
  if (!root) return;
  scene.remove(root);
  root.traverse((part) => part.geometry?.dispose());
}

function removeBody(id) {
  const { tag, detailed, simple } = bodies.get(id);
  tag.remove();
  sound.soundHorn(id, 0);
  removeModel(detailed?.root);
  removeModel(simple);
  bodies.delete(id);
}

/** Full bike when close, a light traffic bike further away. Each is built the first time it is needed. */
function pickModel(body, distance) {
  const { rider } = body;
  const near = distance < (body.isNear ? DETAILED + 15 : DETAILED);
  body.isNear = near;
  if (near && !body.detailed) {
    body.detailed = makeRide(rider);
    scene.add(body.detailed.root);
  } else if (!near && distance < VISIBLE && !body.simple) {
    body.simple = buildVehicle(
      { model: isCar(rider.bike) ? rider.bike : 'bike', load: 'solo' },
      rider.slot * 31 + 7,
      game.road,
    ).group;
    scene.add(body.simple);
  }
  if (body.detailed) body.detailed.root.visible = near;
  if (body.simple) body.simple.visible = !near && distance < VISIBLE;
  return near ? body.detailed.root : body.simple;
}

function place(body, root, dt) {
  const { state, point } = body;
  const heading = Math.atan2(-point.tx, -point.tz) - state.heading;
  const slope = bikeOnGround(point, state.d, heading);
  body.slope = lerp(body.slope ?? slope, slope, 1 - Math.exp(-dt * 10));
  root.position.set(point.x, point.y, point.z);
  const lean = root === body.simple ? -state.lean : 0; // the full bike leans by itself
  root.rotation.set(Math.atan(body.slope), heading - state.slip, lean, 'YXZ');
}

/** How fast they push their bike backwards, seen from how it moves. */
function walkingPace(body, dt) {
  const { state, was } = body;
  body.was = { s: state.s, d: state.d };
  if (!was || !state.footDown || dt <= 0) return (body.walking = 0);
  const back = -((state.s - was.s) * Math.cos(state.heading) + (state.d - was.d) * Math.sin(state.heading));
  const pace = clamp(back / dt, 0, 2);
  body.walking = lerp(body.walking || 0, pace, 1 - Math.exp(-dt * 8));
  return body.walking > 0.2 ? body.walking : 0;
}

function animate(body, dt) {
  const { detailed, state } = body;
  const walking = walkingPace(body, dt);
  const gesture = GESTURE_NAMES[state.gesture];
  detailed.animate(dt, {
    motion: state,
    lean: state.lean,
    time: game.weather.t,
    wheelSpeed: state.v - walking,
    walking,
    speed: state.v,
    kmh: state.v * SPEED_TO_KMH,
    steer: state.steer * 2,
    braking: !!state.braking,
    lamp: state.lamp,
    readings: {
      gear: state.v < 0.3 ? 'N' : state.gear,
      fuel: 1,
      odometer: 0,
      highBeam: state.lamp > 0.5,
      night: U.uNight.value,
    },
    footDown: !!state.footDown,
    standing: !!state.standing,
    lookBack: state.lookBack,
    nitro: !!state.nitro,
    gesture: gesture ? { name: gesture, time: state.gestureTime, length: GESTURES[gesture] } : null,
    crash: state.crashSide
      ? { side: Math.sign(state.crashSide), time: state.crashTime, impact: state.crashImpact }
      : null,
  });
}

const spot = new THREE.Vector3();
function placeTag({ tag, point }, distance) {
  spot.set(point.x, point.y + 2.25, point.z).project(camera);
  const shown = distance < TAG_RANGE && spot.z < 1 && Math.abs(spot.x) < 1.05 && Math.abs(spot.y) < 1.05;
  tag.hidden = !shown;
  if (!shown) return;
  const zoom = SET.hudz / 100; // the HUD is scaled as a whole
  const x = ((spot.x * 0.5 + 0.5) * innerWidth) / zoom;
  const y = ((0.5 - spot.y * 0.5) * innerHeight) / zoom;
  tag.style.transform = `translate(${x}px, ${y}px) translate(-50%, -100%)`;
}

/** A friend's horn and voice: loud beside you, faint far away, from the side they are on. */
function hearThem(body, distance) {
  const { rider, state, point } = body;
  const loudness = state.horn ? Math.max(0, 1 - distance / HORN_HEARD) ** 1.5 : 0;
  const [x, , z] = camera.matrixWorld.elements; // the direction of the right ear
  const across = (point.x - camera.position.x) * x + (point.z - camera.position.z) * z;
  const side = clamp(across / (distance + 1), -1, 1) * 0.8;
  sound.soundHorn(rider.id, loudness < 0.02 ? 0 : loudness, side);
  const apart = Math.hypot(point.x - game.here.x, point.z - game.here.z); // from the bike, not the camera
  body.onPhone = placeVoice(rider, apart, side);
}

/** Called for every drawn frame, after the camera has moved. */
export function updateFriends(dt) {
  const riders = game.room?.riders;
  for (const id of [...bodies.keys()]) if (!riders?.has(id)) removeBody(id);
  if (!riders) return;
  for (const rider of riders.values()) {
    const body = bodies.get(rider.id) || addBody(rider);
    const state = (body.state = stateNow(rider));
    if (!state) continue;
    game.world.at(state.s, state.d, body.point);
    const { x, z } = body.point;
    const distance = Math.hypot(x - camera.position.x, z - camera.position.z);
    const root = pickModel(body, distance);
    if (root && distance < VISIBLE) place(body, root, dt);
    if (body.isNear) animate(body, dt);
    placeTag(body, distance);
    body.tag.classList.toggle('talking', isTalking(rider));
    hearThem(body, distance);
    if (state.crashSide && !body.crashWas && distance < HEARD)
      sound.crash('vehicle', 0.7 * (1 - distance / HEARD));
    body.crashWas = state.crashSide;
  }
}

// ---------- map and HUD
/** { rider, state } of every friend whose place is known. */
export const friendStates = () => [...bodies.values()].filter((body) => body.state);

/** For the maps: { name, color, x, z, s, y } of every friend whose place is known. */
export const friendSpots = () =>
  [...bodies.values()]
    .filter((body) => body.state)
    .map(({ rider, state, point }) => ({
      name: rider.name,
      color: colorOf(rider),
      s: state.s,
      ...{ x: point.x, y: point.y, z: point.z },
    }));

function whereabouts({ state, point }) {
  if (!state) return 'getting ready';
  if (state.status === STATUS.away) return 'away';
  if (state.status === STATUS.sleep) return 'asleep';
  const doing = state.crashSide ? 'fell off, ' : state.status === STATUS.stop ? 'at a stop, ' : '';
  const gap = point.km - game.here.km;
  if (Math.abs(gap) < 0.4) return `${doing}right here`;
  const scale = SET.units === 'mi' ? 0.621 : 1;
  const distance = Math.abs(gap) * scale;
  return `${doing}${distance.toFixed(distance < 10 ? 1 : 0)} ${SET.units} ${gap > 0 ? 'ahead' : 'behind'}`;
}

let shownList = '';
export function updateFriendList() {
  const { room } = game;
  let html = '';
  if (room && !room.online) html = '<p>Reconnecting to the room</p>';
  else if (room) {
    const rows = [...room.riders.values()].map((rider) => {
      const body = bodies.get(rider.id) || {};
      return `<p class="${isTalking(rider) ? (body.onPhone ? 'talking phone' : 'talking') : ''}" style="--rider:${colorOf(rider)}"><b>${rider.name}</b> ${whereabouts(body)}</p>`;
    });
    const invite = rows.length ? '' : `<p>Room <b>${room.code}</b>. Press Esc to invite friends</p>`;
    html = rows.join('') + invite;
  }
  if (html === shownList) return;
  shownList = html;
  $('#riders').innerHTML = html;
}

export function roomSummary() {
  const { room } = game;
  if (!room.online) return 'Reconnecting';
  const names = [...room.riders.values()].map((rider) => rider.name);
  return names.length ? `With ${names.join(', ')}. ${names.length + 1} of ${MAX_RIDERS}` : 'Nobody else yet';
}
