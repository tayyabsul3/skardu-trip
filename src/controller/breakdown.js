// A flat tyre. You bring the bike to a stop yourself, then choose: your own kit, a mechanic or the recovery truck.
// Each is a short film. Any key skips it. trip.flat is saved, so a flat tyre is still flat after a break
import { PRICES, rupees } from '../model/prices.js';
import * as THREE from 'three';
import { HALF, clamp, lerp, smooth } from '../model/world.js';
import { newMotion } from '../model/ride.js';
import { $, CLOCK_SPEED, game, packed } from '../model/state.js';
import { BED, makeRescue } from '../view/vehicles/rescue.js';
import { playIntro } from '../view/intro.js';
import { post, scene, sound } from '../view/stage.js';
import { toast } from '../view/ui/hud.js';
import { playAction } from './gestures.js';
import { rumble } from './input.js';
import { raceAsks } from './race.js';
import { autosave } from './saving.js';
import { addHours, fadeThrough, passHours } from './time.js';

export const FLAT = { speed: 6.5, power: 0.45 }; // about 17 km/h is all a flat tyre allows
const ASK_BELOW = 0.5; // standing still
const SIDE = -(HALF - 0.85); // where the bike stands in the film: the left edge of the tarmac
const SKIP_AFTER = 0.7;
const MINE = { s: 0, d: 0 }; // where the bike stood when the film began

const nextTown = () => game.road.stops.find((stop) => stop.type === 'town' && stop.s > game.trip.s + 80);

/** What you can do about it. hours: how long it takes. */
const HELP = {
  kit: {
    name: 'Apni kit se khud',
    note: () => 'Muft, 15 minute',
    hours: 0.25,
    cost: 0,
    shots: [
      ['kneel', 4.2, 'Pehle tube nikalo, phir surakh dhoondo.'],
      ['pump', 3.2, 'Bas hawa bhar lo.'],
    ],
    done: 'Puncture lag gaya, apne haath se. Chalo!',
  },
  mechanic: {
    name: 'Ustad ko phone karo',
    note: () => `${rupees(PRICES.mechanicCall)}, aadha ghanta`,
    hours: 0.5,
    cost: PRICES.mechanicCall,
    shots: [
      ['call', 3.2, 'Hello ustad? Tyre beth gaya hai, sarak pe khara hoon.'],
      ['arrive', 4.6, 'Ustad ji pohanch gaye.'],
      ['repair', 5, 'Ye dekho, keel lagi thi. Do minute ka kaam hai.'],
      ['pump', 3.4, 'Hawa check karo... bilkul tight.'],
      ['leave', 3.4, 'Khuda hafiz! Speed breaker pe aahista.'],
    ],
    done: 'Puncture theek. Ustad ko Rs {cost} diye.',
  },
  tow: {
    name: 'Tow truck bulao',
    note: () => `${rupees(PRICES.tow)}, seedha ${nextTown()?.name}`,
    hours: 1.2,
    cost: PRICES.tow,
    shots: [
      ['call', 3.2, 'Recovery? Bike utha ke le jao, agle sheher tak.'],
      ['truckComes', 5, 'Peeli batti nazar aa gayi.'],
      ['load', 6, 'Aahista, aahista... haan, bas!'],
      ['driveOff', 4.6, 'Aage ustad ke saath baitho, chai peete hain.'],
    ],
    done: 'Naya tube, hawa poori. Rs {cost} diye.',
  },
};
const choices = () =>
  [packed('tools') && 'kit', 'mechanic', nextTown() && 'tow'].filter(Boolean).map((id) => [id, HELP[id]]);

// ---------- the tyre goes
export function puncture() {
  const { trip, motion } = game;
  if (trip.flat) return;
  trip.flat = true;
  game.trauma = Math.max(game.trauma || 0, 0.5);
  motion.leanRate += Math.random() < 0.5 ? 1.2 : -1.2;
  motion.heaveRate -= 0.8;
  sound.bang();
  rumble(0.8, 260);
  toast(`Puncture! ${game.bike.isCar ? 'Gaari' : 'Bike'} aahista karke side pe roko.`, 4500);
}

/** Every step while the tyre is flat: the rim drags and the bike wallows. You still ride it. */
export function rideFlat(dt) {
  const { trip, motion } = game;
  if (!trip.flat) return;
  if (trip.v > FLAT.speed) trip.v = Math.max(FLAT.speed, trip.v - 5.5 * dt);
  const pace = smooth(0.5, 7, trip.v);
  motion.leanRate += Math.sin(trip.s * 1.9) * (game.bike.isCar ? 0.5 : 2.4) * pace * dt;
  motion.heaveRate -= Math.max(0, Math.sin(trip.s * 3.1)) * 3 * pace * dt;
}

const box = $('#rescue');
/** The choices appear when you stand still and go away when you ride on. */
export function offerHelp() {
  const { trip, mode, crash, breakdown } = game;
  const show =
    !!trip.flat &&
    mode === 'ride' &&
    !crash &&
    !breakdown &&
    !game.intro &&
    trip.v < ASK_BELOW &&
    !game.walking &&
    !raceAsks();
  if (show === !box.hidden) return;
  box.hidden = !show;
  if (!show) return;
  box.innerHTML = `<h2>Tyre flat hai</h2>${choices()
    .map(
      ([id, { name, note }], i) =>
        `<button type="button" tabindex="-1" data-help="${id}"><kbd>${i + 1}</kbd><b>${name}</b><span>${note()}</span></button>`,
    )
    .join('')}`;
}
box.addEventListener('click', (event) => {
  const id = event.target.closest('[data-help]')?.dataset.help;
  if (id) getHelp(id);
});
/** The use key and the A button take the first choice. */
export function firstHelp() {
  if (box.hidden) return false;
  getHelp(choices()[0][0]);
  return true;
}
addEventListener(
  'keydown',
  (event) => {
    if (!game || event.repeat) return;
    if (game.breakdown) {
      event.stopImmediatePropagation();
      event.preventDefault();
      return skip();
    }
    const choice = !box.hidden && game.mode === 'ride' && choices()[Number(event.key) - 1];
    if (!choice) return;
    event.stopImmediatePropagation();
    getHelp(choice[0]);
  },
  true,
);
addEventListener('pointerdown', () => game?.breakdown && skip(), true);

// ---------- the film
export function getHelp(id) {
  if (game.breakdown || game.mode !== 'ride') return;
  box.hidden = true;
  const ride = game;
  game.breakdown = { id, waiting: true, number: 0, time: 0, total: 0 };
  if (game.bike.isCar) {
    // the films show a bike. In a car the time simply passes
    sound.spanner();
    passHours(HELP[id].hours);
    return endFilm();
  }
  fadeThrough(() => {
    if (game !== ride || !game.breakdown) return;
    const { trip, traffic, road } = game;
    game.rescue ||= makeRescue(scene, road);
    Object.assign(trip, { d: SIDE, v: 0 });
    game.motion = newMotion();
    game.gesture = null;
    Object.assign(MINE, { s: trip.s, d: SIDE });
    traffic.clearAround(trip, 70);
    game.breakdown.waiting = false;
    $('#cinema b').textContent = 'Puncture';
    $('#cinema').hidden = false;
    document.body.classList.add('filming');
    const length = HELP[id].shots.reduce((sum, shot) => sum + shot[1], 0);
    passHours(Math.max(0, HELP[id].hours - (length * CLOCK_SPEED) / 3600)); // the clock runs during the film as well
    startShot();
  });
}

function skip() {
  const { breakdown } = game;
  if (!breakdown.waiting && !breakdown.ending && breakdown.total > SKIP_AFTER) endFilm();
}

const STARTS = {
  call() {
    sound.phone();
    playAction('call');
  },
  arrive: () => sound.passBy({ side: -1, closeness: 0.25, pace: 0.1 }),
  repair: () => sound.spanner(),
  kneel: () => sound.spanner(),
  pump: () => sound.pump(),
  leave() {
    sound.passBy({ side: 1, closeness: 0.3, pace: 0.2 });
    playAction('wave');
  },
  truckComes() {
    sound.passBy({ side: 1, closeness: 0.5, pace: 0, big: true });
    setTimeout(() => game?.breakdown && sound.airBrake(), 3600);
  },
  load: () => sound.winch(),
  driveOff: () => sound.passBy({ side: 1, closeness: 0.4, pace: 0, big: true }),
};

function startShot() {
  const { breakdown } = game;
  const [name, , line] = HELP[breakdown.id].shots[breakdown.number];
  const text = $('#cinema span');
  text.textContent = line;
  text.parentElement.replaceWith(text.parentElement); // starts its animation again
  game.cameraCut = post.sp.cut = true;
  game.rescue.hide();
  game.gesture = null;
  STARTS[name]();
}

/** Once per step while it runs. */
export function updateBreakdown(dt) {
  const { breakdown, trip, traffic } = game;
  trip.v = 0;
  // whoever comes up behind moves over, so nobody drives through the helpers
  for (const vehicle of traffic.active)
    if (vehicle.owner === null && vehicle.dir > 0 && Math.abs(vehicle.s - trip.s) < 130)
      Object.assign(vehicle, { lane: 1, think: 1 });
  traffic.update(dt, { ...trip, d: -60 });
  if (breakdown.waiting || breakdown.ending) return;
  breakdown.time += dt;
  breakdown.total += dt;
  const { shots } = HELP[breakdown.id];
  if (breakdown.time < shots[breakdown.number][1]) return;
  if (breakdown.number === shots.length - 1) return endFilm();
  breakdown.number++;
  breakdown.time = 0;
  startShot();
}

/** A race begins: stop the film at once. The tyre is fixed by then. */
export function dropBreakdown() {
  box.hidden = true;
  if (!game.breakdown) return;
  game.breakdown = null;
  game.hoursToPass = 0;
  game.rescue?.hide();
  $('#cinema').hidden = true;
  document.body.classList.remove('filming');
}

function endFilm() {
  const { breakdown } = game;
  const ride = game;
  breakdown.ending = true;
  fadeThrough(() => {
    if (game !== ride || game.breakdown !== breakdown) return;
    const { trip, traffic } = game;
    const help = HELP[breakdown.id];
    const cost = Math.min(trip.cash, help.cost);
    trip.cash -= cost;
    trip.flat = false;
    if (!game.room) {
      addHours(game.hoursToPass || 0); // a skipped film takes just as long
      game.hoursToPass = 0;
    }
    const town = breakdown.id === 'tow' && nextTown();
    if (town) trip.s = town.s - 30;
    game.rescue.hide();
    Object.assign(game, { breakdown: null, gesture: null, cameraCut: true, motion: newMotion() });
    post.sp.cut = true;
    traffic.clearAround(trip, 40);
    $('#cinema').hidden = true;
    document.body.classList.remove('filming');
    const message = help.done.replace('{cost}', cost.toLocaleString('en'));
    if (town)
      playIntro('back', { title: town.name, line: message }, () => toast('Chalo, phir se sarak par.', 2500));
    else toast(cost < help.cost ? `${message} Baqi agli dafa.` : message, 4500);
    autosave();
  });
}

// ---------- where everyone stands, drawn once per frame
const spot = {};
const angles = new THREE.Euler(0, 0, 0, 'YXZ');
/** along, across: metres from the bike. turn: 0 looks down the road, positive to the left. */
function place(group, along, across, turn = 0, up = 0, tip = 0) {
  const p = game.world.at(MINE.s + along, MINE.d + across, spot);
  group.visible = true;
  group.position.set(p.x, p.y + 0.05 + up, p.z);
  const road = Math.atan2(-p.tx, -p.tz);
  // the slope of the road counts for what stands along it
  group.rotation.copy(angles.set(Math.atan(p.grade) * Math.cos(turn) + tip, road + turn, 0));
}
const LEFT = Math.PI / 2;
/** Comes to a stop: fast first, then slower and slower. */
const arriving = (t) => 1 - (1 - clamp(t)) ** 2.4;
const TRUCK_AT = 8.6; // its middle, when it has stopped in front of you

const SCENES = {
  call() {},
  arrive({ bike, people }, t) {
    people.visible = true;
    place(bike, lerp(-62, -3.9, arriving(t / 3.9)), 0.35);
  },
  workshop({ tools }) {
    place(tools, -0.35, 1.55, LEFT);
  },
  kneel(all, t) {
    SCENES.workshop(all);
    place(all.rider, -0.72, 0.98, LEFT + Math.sin(t * 2.1) * 0.04, 0, Math.sin(t * 5) * 0.035);
  },
  repair(all, t) {
    SCENES.workshop(all);
    place(all.bike, -3.9, 0.35);
    all.people.visible = false;
    place(all.mechanic, -0.72, 0.98, LEFT + Math.sin(t * 2.1) * 0.05, 0, Math.sin(t * 5) * 0.035);
  },
  pump(all, t, own) {
    SCENES.workshop(all);
    const stroke = Math.sin(t * 5.2) * 0.5 + 0.5;
    place(all.pump, -1.25, 0.85, LEFT);
    place(all.handle, -1.25, 0.85, LEFT, -stroke * 0.27);
    if (own) return;
    place(all.bike, -3.9, 0.35);
    all.people.visible = false;
    place(all.helper, -1.25, 1.2, LEFT, 0, -0.16 - stroke * 0.3);
  },
  leave(all, t) {
    all.people.visible = true;
    const gone = Math.max(0, t - 0.5);
    place(all.bike, -3.9 + gone * gone * 2.6, lerp(0.35, 2.3, smooth(0, 1.3, gone)));
  },
  truckComes({ truck, setRamp }, t) {
    const way = arriving(t / 4.2);
    setRamp(0);
    place(truck, lerp(-70, TRUCK_AT, way), lerp(3.1, 0.7, smooth(0.72, 1, way)));
  },
  load({ truck, helper, you, setRamp }, t) {
    place(you, 0.4, -1.3, -0.5);
    setRamp(smooth(0.2, 1.3, t));
    place(truck, TRUCK_AT, 0.7);
    const rolled = smooth(1.5, 5.4, t);
    const along = lerp(0, TRUCK_AT - BED.middle, rolled);
    game.breakdown.carried = onBed(along, TRUCK_AT, rolled);
    place(helper, Math.min(along - 0.5, TRUCK_AT - BED.rampEnd - 0.3), 1.35, -0.25);
  },
  driveOff({ truck, setRamp }, t) {
    setRamp(0);
    const gone = Math.max(0, t - 0.4) ** 2 * 1.9;
    place(truck, TRUCK_AT + gone, lerp(0.7, 2.2, smooth(0, 9, gone)));
    game.breakdown.carried = onBed(TRUCK_AT - BED.middle + gone, TRUCK_AT + gone, 1);
  },
};

/** The bike on the road, on the ramp or on the bed. along: its middle. truck: where the truck stands. */
function onBed(along, truck, rolled) {
  const heightAt = (at) => BED.height * clamp((at - (truck - BED.rampEnd)) / (BED.rampEnd - BED.back));
  const [front, rear] = [heightAt(along + 0.62), heightAt(along - 0.62)];
  return {
    along,
    behind: truck - along, // of the middle of the truck
    onTruck: smooth(0, 0.25, rolled),
    up: (front + rear) / 2,
    tip: Math.atan((front - rear) / 1.24),
  };
}
const straight = new THREE.Quaternion();
const bedSpot = new THREE.Vector3();
/** On a bend the truck stands straight, so what is on it goes by the truck and not by the road. */
function carry(root, { along, behind, onTruck, up, tip }) {
  const { truck } = game.rescue;
  place(root, along, 0);
  truck.updateMatrix();
  root.position.lerp(bedSpot.set(0, up, behind).applyMatrix4(truck.matrix), onTruck);
  straight.setFromEuler(angles.set(tip, 0, 0)).premultiply(truck.quaternion);
  root.quaternion.slerp(straight, onTruck);
}

const shotNow = () => {
  const { breakdown } = game;
  return breakdown && !breakdown.waiting ? HELP[breakdown.id].shots[breakdown.number][0] : null;
};
/** You sit in the cab, watch from the roadside, or kneel at the wheel yourself. */
export const riderIsAway = () => {
  const shot = shotNow();
  return shot === 'driveOff' || shot === 'load' || shot === 'kneel';
};

/** After the bike has its place in the world. root: the bike. */
export function drawBreakdown(root) {
  const shot = shotNow();
  if (!shot) return;
  const { breakdown, rescue, weather } = game;
  breakdown.carried = null;
  SCENES[shot](rescue, breakdown.time, breakdown.id === 'kit');
  rescue.flash(weather.t);
  const { carried } = breakdown;
  if (!carried) return;
  carry(root, carried);
}

/** Cameras: where they stand and look, in metres along the road, to the right and up. t: 0 to 1. */
const CAMERAS = {
  call: (t) => [lerp(2.7, 2.1, t), lerp(-3.1, -2.7, t), 1.55, -0.1, -0.5, 1.2],
  arrive: (t) => [lerp(4.4, 3.8, t), 2.5, 1.05, lerp(-9, -2.6, smooth(0.2, 0.8, t)), 0.2, 0.9],
  kneel: (t) => [lerp(0.9, 0.5, t), lerp(3, 2.7, t), lerp(1.25, 1.05, t), -0.55, 0.35, 0.5],
  repair: (t) => [lerp(1.3, 0.6, t), lerp(3.1, 2.8, t), lerp(1.3, 1, t), -0.7, 0.4, 0.52],
  pump: (t) => [lerp(-3.1, -2.7, t), lerp(3.1, 3.4, t), 1.25, -0.9, 0.3, 0.72],
  leave: (t) => [-6.2, 2.9, 1.7, lerp(-1, 9, smooth(0.15, 0.9, t)), 0.6, 0.9],
  truckComes: (t) => [lerp(19, 17, t), 4.4, 1.7, lerp(-14, 5, smooth(0.1, 0.75, t)), 0.4, 1.2],
  load: (t) => [lerp(-1.6, 1.2, t), lerp(6.4, 6, t), lerp(1.5, 2.3, t), lerp(2, 5.6, t), 0.3, 0.9],
  driveOff: (t) => [lerp(0.5, -1, t), 4.6, 1.5, lerp(8, 26, t * t), 0.9, 1.2],
};
/** { eye, target } while the film runs, otherwise null. */
export function breakdownShot() {
  const shot = shotNow();
  if (!shot) return null;
  const { breakdown, world } = game;
  const length = HELP[breakdown.id].shots[breakdown.number][1];
  const [along, across, up, toAlong, toAcross, toUp] = CAMERAS[shot](clamp(breakdown.time / length));
  const point = (a, c, u) => {
    const p = world.at(MINE.s + a, MINE.d + c, spot);
    return new THREE.Vector3(p.x, p.y + u, p.z);
  };
  const eye = point(along, across, up);
  eye.y = Math.max(eye.y, world.height(eye.x, eye.z) + 0.35);
  game.cameraCut = true; // the film decides where the camera is
  return { eye, target: point(toAlong, toAcross, toUp) };
}
