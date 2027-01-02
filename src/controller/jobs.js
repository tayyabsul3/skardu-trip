// Side missions: lifts for people beside the road, parcels, and the time trial into Skardu.
// One at a time: trip.job = { kind, who, from, to, s, km, time, limit, mood, eggs, told }, saved with the trip
import * as THREE from 'three';
import { EGGS, PARCELS, PARCEL_PAY, RIDERS } from '../model/lifts.js';
import { rupees } from '../model/prices.js';
import { newMotion } from '../model/ride.js';
import { $, SPEED_TO_KMH, game } from '../model/state.js';
import { LANE, clamp, rng } from '../model/world.js';
import { Kit } from '../view/engine/kit.js';
import { sound } from '../view/stage.js';
import { vehicleMaterials } from '../view/vehicles/models.js';
import { IDENTITY, bar } from '../view/vehicles/parts.js';
import { standingPerson } from '../view/vehicles/riders.js';
import { formatDistance, toast } from '../view/ui/hud.js';
import { isRacing } from './race.js';
import { autosave } from './saving.js';
import { fadeThrough } from './time.js';

const APART = [18, 34]; // km between two people who wait
const WAITS_AT = 9.6; // from the middle of the road, on the left
const SEEN = 420; // units: closer than this they are drawn
const CALLS = 110;
const REACH = 13;
const STOPPED = 4; // slow enough to get in, as for a stop
const SHORTEST = 9; // km of a lift
const PASSED = 700; // units beyond the place before they give up on it
const CALM = 82; // km/h, all that somebody old wants to feel
const SURE = 0.66; // share of your top speed that is expected from you when time counts

/** Who waits where. The same for everyone on this road, so friends see them too. */
function spotsOn({ world, stops }) {
  const R = rng(20260);
  const spots = [];
  const ids = Object.keys(RIDERS);
  const last = world.r.km.at(-1);
  let km = 12;
  for (let i = 0; km < last - 20; i++, km += APART[0] + R() * (APART[1] - APART[0])) {
    let at = world.r.km.findIndex((there) => there >= km) * world.step;
    while (stops.some((stop) => Math.abs(stop.s - at) < 150) || Math.abs(world.at(at).curv) > 0.006) at += 25;
    spots.push({ id: i, s: at, who: ids[i % ids.length] });
  }
  return spots;
}
const towns = () => game.road.stops.filter(({ type }) => type === 'town' || type === 'view');
const destinationFrom = (km) =>
  towns().filter((stop) => stop.km - km > SHORTEST)[Math.floor(km) % 2] ||
  towns().find((stop) => stop.km - km > SHORTEST);

const setting = () =>
  (game.jobs ||= { spots: spotsOn({ world: game.world, stops: game.road.stops }), people: new Map() });
const isServed = ({ id }) => game.trip.lifts?.includes(id);

/** Real seconds for this distance when you ride well. */
const secondsFor = (distance) => distance / Math.min(29, (game.bikeSpec.top / SPEED_TO_KMH) * SURE) + 50;

// ---------- the people
function buildPerson(who) {
  const kit = new Kit(0.02);
  const { look } = RIDERS[who];
  standingPerson(kit, { cloth: look.shawl || '#8d8f86', skin: '#a3714f', ...look });
  // one arm out: stop, please
  bar(kit, [0.2, 1.36, 0], [0.5, 1.3, -0.12], 0.065, 0.055, look.shawl || '#8d8f86');
  bar(kit, [0.5, 1.3, -0.12], [0.76, 1.42, -0.2], 0.055, 0.045, look.shawl || '#8d8f86');
  kit.sph(0.05, '#a3714f', IDENTITY, 0.8, 1.44, -0.21);
  const group = new THREE.Group();
  const paints = vehicleMaterials();
  kit.build(group, paints.solid, paints.solid, paints);
  return group;
}
function showPeople() {
  const { trip, world, road, weather } = game;
  const { spots, people } = setting();
  for (const spot of spots) {
    const near = Math.abs(spot.s - trip.s) < SEEN && !isServed(spot) && !isRacing();
    let person = people.get(spot.id);
    if (near && !person) {
      person = buildPerson(spot.who);
      const { x, z, yaw = 0, y } = world.at(spot.s, -WAITS_AT);
      const ahead = world.at(spot.s + 2, -WAITS_AT);
      person.position.set(x, Math.max(world.height(x, z, 3), y - 1.5), z);
      // looks at the traffic that comes
      person.rotation.y = Math.atan2(ahead.x - x, ahead.z - z);
      person.userData.turn = person.rotation.y || yaw;
      road.scene.add(person);
      people.set(spot.id, person);
    } else if (!near && person) {
      person.removeFromParent();
      person.traverse((part) => part.geometry?.dispose());
      people.delete(spot.id);
    }
    if (near) person.rotation.z = Math.sin(weather.t * 2.4 + spot.id) * 0.025;
  }
}

/** Whoever waits close to you: { spot, rider, to, ahead, here } or null. */
export function liftNear() {
  if (!game.jobs || game.trip.job || isRacing()) return null;
  const { trip } = game;
  const spot = game.jobs.spots.find((one) => {
    const ahead = one.s - trip.s;
    return ahead < CALLS && ahead > -REACH && !isServed(one);
  });
  if (!spot) return null;
  const to = destinationFrom(game.world.at(spot.s).km);
  if (!to) return null;
  const ahead = spot.s - trip.s;
  const here = Math.abs(ahead) < REACH && trip.v < STOPPED && -trip.d > LANE - 2.5 && -trip.d < WAITS_AT + 8;
  return { spot, rider: RIDERS[spot.who], to, ahead, here };
}

// ---------- starting and ending
function startJob(job, to) {
  const { trip, here } = game;
  trip.job = {
    ...{ from: here.km, to: to.name, s: to.s, km: Math.max(1, Math.round(to.km - here.km)), time: 0 },
    ...{ mood: 1, told: 0, limit: Math.round(secondsFor(Math.abs(to.s - trip.s))) },
    ...job,
  };
  autosave();
}

export function takeLift() {
  const lift = liftNear();
  if (!lift?.here) return false;
  const { trip } = game;
  trip.v = 0;
  (trip.lifts ||= []).push(lift.spot.id);
  startJob({ kind: 'lift', who: lift.spot.who, ...(lift.rider.wants === 'eggs' && { eggs: EGGS }) }, lift.to);
  seatPassenger();
  sound.thump(0.3);
  toast(`${lift.rider.name}: "${lift.rider.ask}"`, 5500);
  return true;
}

/** The passenger of a saved trip sits behind you again. */
export function seatPassenger() {
  const { job } = game.trip;
  game.bike.carry(job?.kind === 'lift' ? RIDERS[job.who].look : null);
}

/** Two parcels are waiting in every town: a near one and a far one. */
export function parcelsAt(stop) {
  if (game.trip.job) return [];
  const further = towns().filter((other) => other.type === 'town' && other.km - stop.km > SHORTEST);
  // from Skardu everything goes back down the road
  const back = towns().filter((other) => other.type === 'town' && stop.km - other.km > SHORTEST);
  const targets = further.length ? [further[0], further[2]] : [back.at(-1), back.at(-3)];
  return targets.filter(Boolean).map((to, i) => {
    const [id, text] = PARCELS[(Math.floor(stop.km) + i * 2 + game.trip.day) % PARCELS.length];
    const km = Math.abs(to.km - stop.km);
    return { id, text, to, pay: Math.round((km * PARCEL_PAY) / 50) * 50 + 200 };
  });
}
export function takeParcel(stop, index) {
  const parcel = parcelsAt(stop)[index];
  if (!parcel) return '';
  startJob({ kind: 'parcel', text: parcel.text, pay: parcel.pay }, parcel.to);
  game.trip.job.km = Math.round(Math.abs(parcel.to.km - stop.km));
  return `Parcel bandh gaya. ${parcel.to.name} pohanchao, ${clock(game.trip.job.limit)} hain.`;
}

const SPRINT = 2600; // units before Skardu
/** A race against the clock over the last stretch, with what you came in. */
export function startSprint() {
  const finish = game.road.stops.at(-1);
  fadeThrough(() => {
    const { trip, motion } = game;
    Object.assign(trip, { s: finish.s - SPRINT, d: -LANE, v: 0 });
    Object.assign(motion, newMotion());
    game.world.at(trip.s, trip.d, game.here);
    game.cameraCut = true;
    startJob(
      { kind: 'sprint', limit: Math.round((SPRINT / (game.bikeSpec.top / SPEED_TO_KMH)) * 1.5) },
      finish,
    );
    toast(`Skardu tak ${clock(trip.job.limit)}. Ghari chalte hi shuru!`, 5000);
  });
}

function finishJob(pay, message) {
  const { trip } = game;
  const { kind } = trip.job;
  trip.job = null;
  trip.cash += pay;
  seatPassenger();
  sound.menuTick();
  toast(pay ? `${message} +${rupees(pay)}` : message, 6500);
  if (kind !== 'sprint' && pay) trip.stats.lifts = (trip.stats.lifts || 0) + 1;
  autosave();
}

/** The place where you can hand over what you carry: 'here', 'near' or null. */
export function dropPlace() {
  const { job, s, v } = game.trip;
  if (!job || job.kind === 'sprint') return null;
  const away = Math.abs(job.s - s);
  if (away > 130) return null;
  return away < 60 && v < STOPPED ? 'here' : 'near';
}
export function dropOff() {
  if (dropPlace() !== 'here') return false;
  const { trip } = game;
  const { job } = trip;
  trip.v = 0;
  if (job.kind === 'parcel') {
    const late = job.time > job.limit;
    finishJob(
      late ? job.pay / 2 : job.pay,
      late ? 'Der se pohancha, aadhay paise.' : 'Parcel waqt par. Zabardast!',
    );
    return true;
  }
  const { pay, happy, sad } = RIDERS[job.who];
  const fare = job.km * pay * (0.35 + 0.65 * job.mood);
  const tip = job.mood > 0.7 ? 300 : 0;
  finishJob(Math.round((fare + tip) / 50) * 50, job.mood > 0.45 ? happy : sad);
  return true;
}

export const passengerName = ({ who }) => RIDERS[who].name;

// ---------- on the way
const clock = (seconds) =>
  `${Math.floor(Math.max(0, seconds) / 60)}:${String(Math.floor(Math.max(0, seconds) % 60)).padStart(2, '0')}`;
const COMPLAINTS = {
  slow: ['"Aahista beta, aahista!"', '"Jaldi kis baat ki hai?"', '"Dil nikal gaya mera!"'],
  eggs: ['"Mere anday!"', '"Bhai, tokri uchal gayi!"', '"Phir toot gaye do chaar!"'],
  fall: ['"Ya Allah khair! Theek ho?"', '"Main theek hun. Shayad."', '"Wapis bus mein jaun kya?"'],
};
let quietUntil = 0;
function complain(kind) {
  const { job } = game.trip;
  const time = game.weather.t;
  if (time < quietUntil && quietUntil - time < 30) return;
  quietUntil = time + 14;
  const lines = COMPLAINTS[kind];
  toast(`${RIDERS[job.who].name}: ${lines[Math.floor(Math.random() * lines.length)]}`, 2600);
}

function carryPassenger(job, dt) {
  const { trip, motion, crash } = game;
  const { wants, story } = RIDERS[job.who];
  const lose = (share) => (job.mood = clamp(job.mood - share));
  if (crash && !job.fell) {
    lose(0.3);
    if (job.eggs) job.eggs = Math.floor(job.eggs * 0.5);
    complain('fall');
  }
  job.fell = !!crash;
  if (wants === 'slow' && trip.v * SPEED_TO_KMH > CALM) {
    lose(dt * 0.012);
    complain('slow');
  }
  if (wants === 'eggs') {
    const shake = Math.abs(motion.heaveRate ?? 0) + Math.max(0, -motion.accel - 9) * 0.06;
    if (shake > 0.55 && Math.random() < dt * 5) {
      job.eggs = Math.max(0, job.eggs - 1 - Math.floor(shake));
      complain('eggs');
    }
    job.mood = Math.min(job.mood, job.eggs / EGGS);
  }
  if (wants === 'time' && job.time > job.limit) lose(dt * 0.01);
  // a story now and then
  const done = clamp((trip.s - (job.began ??= trip.s)) / Math.max(1, job.s - job.began));
  if (job.told < story.length && done > [0.25, 0.62][job.told]) toast(story[job.told++], 6000);
  if (trip.s > job.s + PASSED) {
    const next = towns().find((stop) => stop.s > trip.s + 400);
    lose(0.25);
    if (!next) return finishJob(0, `${RIDERS[job.who].name} utar gaya.`);
    job.to = next.name;
    job.s = next.s;
    toast(`${RIDERS[job.who].name}: "Mera stop nikal gaya! Ab ${next.name} utaar dena."`, 5000);
  }
}

function runSprint(job) {
  const { trip } = game;
  if (trip.v > 0.5 || job.time) job.running = true;
  if (trip.s < job.s - 60) {
    if (job.time > job.limit * 1.6) finishJob(0, 'Time khatam. Dobara koshish karo.');
    return;
  }
  const won = job.time <= job.limit;
  const best = Math.min(trip.sprintBest ?? Infinity, job.time);
  const record = best < (trip.sprintBest ?? Infinity);
  trip.sprintBest = best;
  const prize = won ? (job.time < job.limit * 0.8 ? 5000 : 2500) : 0;
  finishJob(
    prize,
    `${clock(job.time)}${record ? ', naya record!' : ''} ${won ? 'Skardu ka Rocket!' : 'Thora aur tez.'}`,
  );
}

export function updateJobs(dt) {
  showPeople();
  const { job, v } = game.trip;
  if (!job || game.mode !== 'ride') return;
  if (job.kind !== 'sprint' || job.running) job.time += dt;
  if (job.kind === 'lift') carryPassenger(job, dt);
  else if (job.kind === 'sprint') runSprint(job, v);
}

/** The line at the top of the screen. */
export function drawJob() {
  const box = $('#job');
  const { job, s } = game.trip;
  box.hidden = !job || isRacing() || game.mode !== 'ride';
  if (box.hidden) return;
  const left = job.limit - job.time;
  const timed = job.kind !== 'lift' || RIDERS[job.who].wants === 'time';
  const what = { lift: () => RIDERS[job.who].name, parcel: () => job.text, sprint: () => 'Time trial' }[
    job.kind
  ]();
  const way = (Math.abs(job.s - s) / game.world.len) * game.world.r.km.at(-1);
  const extra = job.eggs === undefined ? '' : `, ${job.eggs} eggs`;
  box.innerHTML = `<b>${what} to ${job.to}</b><span>${formatDistance(way)}${timed ? `, ${left < 0 ? 'late' : clock(left)}` : ''}${extra}</span>${
    job.kind === 'lift' ? `<i><u style="width:${Math.round(job.mood * 100)}%"></u></i>` : ''
  }`;
  box.classList.toggle('late', timed && left < 20);
}
