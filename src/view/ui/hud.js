// Everything drawn over the 3D view while riding
import { drawJob, dropPlace, liftNear, passengerName } from '../../controller/jobs.js';
import { showProgress } from './loading.js';
import { placeToStop } from '../../controller/parking.js';
import { clamp } from '../../model/world.js';
import { WX } from '../world/weather.js';
import { SET, codes, keyName } from '../../model/settings.js';
import { $, SPEED_TO_KMH, game } from '../../model/state.js';
import { isRiderView } from '../camera.js';
import { refreshSleepMessage } from '../../controller/stops.js';
import { updateVoice } from '../../controller/voice.js';
import { slideHere } from '../../controller/landslides.js';
import { friendInTrouble } from '../../controller/rope.js';
import { friendSpots, updateFriendList } from '../../controller/friends.js';

const PROFILE = { width: 640, height: 150 };
const ICONS = {
  fuel: '<path d="M4 21V4a1 1 0 0 1 1-1h8a1 1 0 0 1 1 1v17M3 21h12M6.5 7h5v4h-5zM14 11h2a2 2 0 0 1 2 2v4a1.6 1.6 0 0 0 3.2 0V9L18 6"/>',
  burst: '<path d="M13 3 5 13.500h5.500L10 21l8-10.500h-5.500z"/>',
  warm: '<path d="M12 3c1 4 5 5.500 5 10.500a5 5 0 0 1-10 0c0-2.500 1.500-3.500 2-5.500 1.500 1 2 2 2 3.500C12.500 9 11 6 12 3z"/>',
  hunger:
    '<path d="M3 12h18a9 9 0 0 1-6 8H9a9 9 0 0 1-6-8zM8 8.500c-1.500-1.500 1-2.500 0-4.500M12 8.500c-1.500-1.500 1-2.500 0-4.500M16 8.500c-1.500-1.500 1-2.500 0-4.500"/>',
  fatigue: '<path d="M19.500 14.500A8 8 0 1 1 10 4.500a6.500 6.500 0 0 0 9.500 10zM15 4h5l-5 5h5"/>',
};
const STOP_VERBS = {
  fuel: 'Fill petrol at',
  view: 'Stop at',
  town: 'Take a break in',
  dhaba: 'Chai at',
  shop: 'Go into',
};

const unitScale = () => (SET.units === 'mi' ? 0.621 : 1);
export const formatDistance = (km) => `${Math.max(1, Math.round(km * unitScale()))} ${SET.units}`;
/** kmh: what the speedometer says in km/h. */
export const formatSpeed = (kmh) => `${Math.round(kmh * unitScale())} ${SET.units === 'mi' ? 'mph' : 'km/h'}`;
export const keyLabel = (action) => keyName(codes(action)[0]);

export function showLoading(text, progress) {
  showProgress(text, clamp(progress));
}
export const isLoading = () => !$('#load').classList.contains('off');

let toastTimer;
/** The nitro bar lights up for a moment when an overtake fills it. */
export function pulseNitro() {
  $('#bst').animate(
    [
      { filter: 'brightness(2.2)', transform: 'scaleY(2)' },
      { filter: 'none', transform: 'none' },
    ],
    { duration: 450, easing: 'ease-out' },
  );
}

export function toast(text, duration = 4200) {
  const element = $('#toast');
  element.textContent = text;
  element.classList.add('on');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => element.classList.remove('on'), duration);
}

export function nearestStop(type) {
  const stops = type ? game.road.stops.filter((stop) => stop.type === type) : game.road.stops;
  const distance = (stop) => Math.abs(stop.s - game.trip.s);
  return stops.reduce((best, stop) => (distance(stop) < distance(best) ? stop : best));
}

// ---------- height profile along the bottom
let profile;
export function drawProfile() {
  const { r: route, n: count } = game.world;
  const highest = Math.max(...route.h) * 1.12;
  const lowest = Math.min(...route.h) * 0.6;
  const toY = (height) => 138 - ((height - lowest) / (highest - lowest)) * 112;

  const canvas = document.createElement('canvas');
  canvas.width = PROFILE.width;
  canvas.height = PROFILE.height;
  const c = canvas.getContext('2d');
  c.beginPath();
  c.moveTo(0, PROFILE.height);
  for (let x = 0; x <= PROFILE.width; x += 2)
    c.lineTo(x, toY(route.h[Math.floor((x / PROFILE.width) * (count - 1))]));
  c.lineTo(PROFILE.width, PROFILE.height);
  c.closePath();
  c.fillStyle = 'rgba(251,245,230,.34)';
  c.fill();

  const towns = route.towns.map((town) => [(town.i / count) * PROFILE.width, toY(route.h[town.i])]);
  profile = { canvas, toY, towns };
}

function updateProfile() {
  const { width, height } = PROFILE;
  const c = $('#prof').getContext('2d');
  const x = (game.trip.s / game.world.len) * width;
  c.clearRect(0, 0, width, height);
  c.drawImage(profile.canvas, 0, 0);
  // the part already ridden is drawn brighter
  c.save();
  c.beginPath();
  c.rect(0, 0, x, height);
  c.clip();
  c.drawImage(profile.canvas, 0, 0);
  c.drawImage(profile.canvas, 0, 0);
  c.restore();

  c.fillStyle = '#fbf5e6';
  for (const [townX, townY] of profile.towns) {
    c.beginPath();
    c.arc(townX, townY, 3.5, 0, 7);
    c.fill();
  }
  c.strokeStyle = '#fff';
  c.lineWidth = 3;
  const dot = (at, y, size, color) => {
    c.fillStyle = color;
    c.beginPath();
    c.arc(at, profile.toY(y), size, 0, 7);
    c.fill();
    c.stroke();
  };
  for (const { s, y, color } of friendSpots()) dot((s / game.world.len) * width, y, 7, color);
  dot(x, game.here.y, 9, '#ff6f43');
}

/** The gear number jumps, so a change is seen as well as heard. */
export function showGearChange() {
  const number = $('#gear');
  number.textContent = game.motion.gear;
  number.classList.remove('shift');
  void number.offsetWidth; // restarts the animation
  number.classList.add('shift');
}

// ---------- text and meters
function placeName(near, next) {
  const { trip, world, here, river } = game;
  const reach = near.type === 'view' ? 90 : 200;
  if (near.type !== 'fuel' && Math.abs(near.s - trip.s) < reach) return near.name;
  if (world.lake(here.x, here.z)?.d < 60) return 'Lakeside';
  if (river?.d < 60) return `${world.w.rivers.find((r) => r.rw === river.rw)?.n} riverside`;
  return next ? `Road to ${next.name}` : 'Skardu';
}

const nextPlace = () =>
  game.road.stops.find((stop) => stop.s > game.trip.s + 25 && (stop.type === 'town' || stop.type === 'view'));
/** The name of the place you are at, as the top left corner says it. */
export const whereAmI = () => placeName(nearestStop(), nextPlace());

function clockText(hour) {
  const h = Math.floor(hour);
  const minutes = Math.floor((hour % 1) * 6) * 10;
  return `${((h + 11) % 12) + 1}:${String(minutes).padStart(2, '0')} ${h < 12 ? 'am' : 'pm'}`;
}

/** Which way to change gear now: 1 up, -1 down, 0 stay. */
function shiftAdvice() {
  const { trip, motion, bikeSpec } = game;
  if (trip.v < 1) return 0;
  if (motion.rpm > 8300 && motion.gear < bikeSpec.gears.length) return 1;
  return motion.rpm < 3000 && motion.gear > 1 ? -1 : 0;
}

function updateGearbox() {
  const manual = SET.gears === 'manual';
  const advice = manual ? shiftAdvice() : 0;
  const box = $('#gears');
  box.classList.toggle('manual', manual);
  $('#gearMode').title = `Key ${keyLabel('gearMode')}: automatic or manual gears`;
  for (const [id, action, way] of [
    ['#gearUp', 'gearUp', 1],
    ['#gearDown', 'gearDn', -1],
  ]) {
    $(id + ' kbd').textContent = keyLabel(action);
    $(id).classList.toggle('now', advice === way);
  }
}

function updateSpeed() {
  const { trip, motion } = game;
  $('#speed b').textContent = Math.round(trip.v * SPEED_TO_KMH * unitScale());
  $('#speed i').textContent = SET.units === 'mi' ? 'mph' : 'km/h';
  $('#gear').textContent = trip.v < 0.3 ? 'N' : motion.gear;
  const revs = clamp(motion.rpm / 9400);
  const needle = $('#rpm i');
  needle.style.width = revs * 100 + '%';
  needle.className = revs > 0.9 ? 'hot' : '';
  $('#burst').style.width = game.boost * 100 + '%';
  $('#bst').classList.toggle('on', !!game.boosting);
  updateGearbox();
}

function petrolHint() {
  const { trip, here, road } = game;
  const ahead = road.stops.find((stop) => stop.type === 'fuel' && stop.s > trip.s - 40);
  if (ahead) return `Petrol in ${formatDistance(Math.max(0, ahead.km - here.km))}`;
  return `Petrol ${formatDistance(Math.abs(here.km - nearestStop('fuel').km))} back`;
}

function updateMeters() {
  const { trip, bikeSpec } = game;
  const lowFuel = trip.fuel < bikeSpec.tank * 0.25;
  const meters = [
    // every bar is full when all is well. In the rider's view the speedometer and its burst bar are hidden
    ...(isRiderView() ? [['burst', 'Nitro', game.boost, game.boost < 0.15]] : []),
    ['fuel', 'Petrol', trip.fuel / bikeSpec.tank, lowFuel],
    ['warm', 'Warmth', trip.warm, trip.warm < 0.22],
    ['hunger', 'Food', 1 - trip.hunger, trip.hunger > 0.7],
    ['fatigue', 'Energy', 1 - trip.fatigue, trip.fatigue > 0.7],
  ];
  const bars = meters.map(
    ([icon, name, value, warn]) =>
      `<div class="bar ${warn ? 'low' : ''}"><svg viewBox="0 0 24 24">${ICONS[icon]}</svg>${name}` +
      `<div><i style="width:${clamp(value) * 100}%"></i></div></div>`,
  );
  const pockets = [
    (trip.cups || trip.snacks) &&
      `<kbd>${keyLabel('refresh')}</kbd> ${trip.cups} chai, ${trip.snacks} snacks`,
    lowFuel && petrolHint(),
  ].filter(Boolean);
  $('#bars').innerHTML = bars.join('') + `<div class="inv">${pockets.join('<br>')}</div>`;
}

function promptText() {
  const { stop, state, ahead } = game.place || {};
  const drop = dropPlace();
  const lift = liftNear();
  const { job } = game.trip;
  const hint = (action, text) => `<kbd>${keyLabel(action)}</kbd> ${text}`;
  if (game.crash) return game.crash.time > 0.8 ? hint('use', 'Get back up') : '';
  if (slideHere() && game.trip.v < 1) return hint('use', 'Hold to move the rocks');
  if (game.rope) return hint('rope', 'Untie the rope');
  if (game.stuck > 1) return hint('use', 'Back to the road');
  if (drop === 'here')
    return hint('use', job.kind === 'lift' ? `Drop ${passengerName(job)} here` : 'Hand over the parcel');
  if (lift?.here)
    return hint(
      'use',
      `Give ${lift.rider.name} a lift to ${lift.to.name}, ${formatDistance(lift.to.km - game.here.km)}`,
    );
  if (state === 'here') return hint('use', `${STOP_VERBS[stop.type]} ${stop.name}`);
  if (drop === 'near')
    return `${job.to}: slow down to ${job.kind === 'lift' ? 'let them out' : 'hand over the parcel'}`;
  if (lift && lift.ahead > 0) return `${lift.rider.name} needs a lift: pull over on the left`;
  if (state === 'slow') return `${stop.name}: slow down to stop`;
  const friend = friendInTrouble();
  if (friend) return hint('rope', `Tie the rope to ${friend.rider.name}`);
  if (game.trip.fuel <= 0) return hint('use', 'Ask a passing truck for petrol');
  if (state === 'near')
    return ahead > 20
      ? `${stop.name} in ${Math.round(ahead / 10) * 10} m, on the left`
      : `${stop.name}: pull over on the left`;
  return '';
}

function updateBalance() {
  const { balance = 1 } = game;
  $('#balance').hidden = balance > 0.99 || !!game.crash || game.mode !== 'ride';
  $('#balance i').style.width = balance * 100 + '%';
  $('#balance').classList.toggle('low', balance < 0.4);
}

/** In the rider's view the map is on the phone clamped to the handlebar. */
function updatePhone(near, next) {
  const { bike, map, trip, here, world } = game;
  bike.dashboard.updatePhone((canvas) => map.mini(canvas, here), {
    clock: clockText(trip.hour),
    place: placeName(near, next),
    next: next ? `${next.name} ${formatDistance(next.km - here.km)}` : '',
    distanceLeft: `Skardu ${formatDistance(world.r.km.at(-1) - here.km)}`,
  });
}

export function updateHud() {
  const { trip, here, weather, world } = game;
  const near = nearestStop();
  const next = nextPlace();
  game.place = game.mode === 'ride' && !game.crash && !game.arriving ? placeToStop() : null;

  drawJob();
  updateSpeed();
  updateMeters();
  updateProfile();
  updateFriendList();
  updateVoice();
  updateBalance();
  refreshSleepMessage();
  $('#place b').textContent = placeName(near, next);
  $('#place span').textContent = next ? `${next.name} in ${formatDistance(next.km - here.km)}` : '';
  $('#sky').innerHTML =
    `<b>${clockText(trip.hour)}</b>` +
    `Day ${trip.day}, ${WX[weather.kind].label}, ${Math.round(weather.temp)}°C`;
  $('#left').textContent = `${formatDistance(world.r.km.at(-1) - here.km)} to Skardu`;
  $('#alt').textContent = `${Math.round(here.el).toLocaleString()} m`;
  $('#prompt').innerHTML = promptText();
  if (isRiderView()) updatePhone(near, next);
  else if (game.mode !== 'photo' && SET.mini) game.map.mini($('#mini'), here);
}

// ---------- key list at the left side
const KEY_LIST = [
  [['go', 'brake'], 'go, brake'],
  [['left', 'right'], 'steer'],
  [['gearUp', 'gearDn'], 'gears'],
  [['boost'], 'nitro'],
  [['horn'], 'horn'],
  [['mic'], 'talk to friends'],
  [['kick', 'stick'], 'kick, stick'],
  [['rope'], 'tow rope'],
  [['radio', 'song'], 'radio, my songs'],
  [['use'], 'stop, get up'],
  [['wheel'], 'quick wheel'],
  [['view'], 'camera'],
  [['map'], 'map'],
];
const HINT_SECONDS = 12;
let hintTimer;

export function toggleKeyList(open = !$('#keys').classList.contains('open')) {
  clearTimeout(hintTimer);
  const key = (action) => `<kbd>${keyLabel(action)}</kbd>`;
  $('#keys div').innerHTML =
    KEY_LIST.map(([actions, text]) => `<span>${actions.map(key).join('')}</span><i>${text}</i>`).join('') +
    '<span><kbd>Esc</kbd></span><i>menu</i>';
  $('#keys').classList.toggle('open', open);
}

/** At the start of a ride the list opens by itself, then folds away. */
export function showKeyHints() {
  toggleKeyList(SET.hints);
  if (SET.hints) hintTimer = setTimeout(() => toggleKeyList(false), HINT_SECONDS * 1000);
}
