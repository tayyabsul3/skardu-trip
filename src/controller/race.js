// A race between friends, from one checkpoint to another. Someone calls it on the map, the others accept,
// all line up under the start gate and go at the same moment: the room has one clock for everyone.
// Every rider times themselves and tells the others. Whoever had to travel to the start goes back afterwards
import { track } from '../analytics.js';
import { newMotion } from '../model/ride.js';
import { $, game, now } from '../model/state.js';
import { STATUS } from '../net/protocol.js';
import { makeGate } from '../view/raceGate.js';
import { post, sound } from '../view/stage.js';
import { endIntro } from '../view/intro.js';
import { toast } from '../view/ui/hud.js';
import { dropBreakdown } from './breakdown.js';
import { colorOf, friendStates } from './friends.js';
import { togglePhotoMode } from './photo.js';
import { autosave } from './saving.js';
import { resume } from './screens.js';
import { leaveStop } from './stops.js';
import { fadeThrough } from './time.js';

const SIGN_UP = 30; // seconds to say yes
const LINE_UP = 7; // from the call to the start: a fade, a look around, then 3, 2, 1
const LAST_CHANCE = 60; // seconds for the others once somebody has won
const RESULTS = 9;
const FAR = 500; // further than this from the start you are taken there, and back again
const LANES = [-5.1, -1.8];
const TYPICAL = 30; // metres per second, to guess how long a race takes

const MEDALS = ['Pehla', 'Doosra', 'Teesra', 'Chautha', 'Paanchwa', 'Chhata', 'Saatwa', 'Aathwa'];
const clock = (seconds) => `${Math.floor(seconds / 60)}:${(seconds % 60).toFixed(1).padStart(4, '0')}`;

/** Towns and sights along the road. They have the same number for everyone. */
const checkpoints = () =>
  game.world.r.towns.map(({ n, i, km }) => ({
    name: n,
    km,
    s: Math.min(Math.max(60, i * game.world.step), game.world.len - 220),
  }));
const tell = (message) => game.room.send({ t: 'race', race: { id: game.race?.id, ...message } });
const sharedNow = () => game.room.sharedTime();
const racers = () => [...game.race.racers.values()];
export const isRacing = () => ['grid', 'run'].includes(game.race?.phase);
/** True until the word "Chalo". */
export const waitsForStart = () => game.race?.phase === 'grid';
/** The keys 1 and 2 belong to the race while it asks something. */
export const raceAsks = () => game.race?.phase === 'open';

function addRacer({ id, name, slot }) {
  game.race.racers.set(id, { id, name, color: colorOf({ slot }), finish: null, out: false });
}
const me = () => ({ id: game.room.id, name: game.room.me.name, slot: game.room.slot });

function newRace(id, host, from, to, closes) {
  const places = checkpoints();
  return {
    ...{ id, host, me: game.room.id, from: places[from], to: places[to], closes },
    ...{ phase: 'open', racers: new Map(), answers: new Set(), joined: false, gates: [], start: 0 },
  };
}

// ---------- calling and answering
function callRace(from, to) {
  if (game.race) return toast('Ek race pehle se chal rahi hai.', 2200);
  if (!game.room.riders.size) return toast('Room mein abhi koi aur nahi.', 2200);
  const id = Math.floor(Math.random() * 1e9);
  game.race = newRace(id, game.room.id, from, to, sharedNow() + SIGN_UP);
  game.race.joined = true;
  addRacer(me());
  tell({ do: 'call', from, to, at: game.race.closes });
  resume();
}

function answer(yes) {
  const { race } = game;
  race.joined = yes;
  tell({ do: yes ? 'join' : 'no' });
  if (yes) return addRacer(me());
  endRace();
}

function callOff() {
  tell({ do: 'cancel' });
  toast('Race khatam kar di.', 1800);
  endRace();
}

/** Only whoever called it starts it. */
function startWhenReady(now = false) {
  const { race, room } = game;
  const ready = racers().length > 1;
  const everyone = [...room.riders.keys()].every((id) => race.answers.has(id));
  if (!now && !everyone && sharedNow() < race.closes) return;
  if (!ready) {
    if (now) return toast('Pehle kisi ko tayar hone do.', 1800);
    tell({ do: 'cancel' });
    toast('Koi race ke liye tayar nahi hua.', 2800);
    return endRace();
  }
  const [at, order] = [sharedNow() + LINE_UP, racers().map(({ id }) => id)];
  tell({ do: 'go', at, order });
  track('race started', { riders: order.length, from: race.from.name, to: race.to.name });
  lineUp(at, order);
}

/** Messages from friends. */
export function hearRace(rider, message) {
  if (!game?.room || game.mode === 'title') return;
  const { race } = game;
  if (message.do === 'call') {
    const mineFirst = race && (race.phase !== 'open' || race.host <= rider.id || race.joined);
    // two called at the same moment: the one who came into the room first wins
    if (race && mineFirst && !(race.host === game.room.id && rider.id < race.host && race.phase === 'open'))
      return game.room.send({ t: 'race', race: { id: message.id, do: 'no' } });
    if (!checkpoints()[message.to] || message.to <= message.from) return;
    if (race) endRace();
    const closes = Math.min(message.at, sharedNow() + SIGN_UP);
    game.race = newRace(message.id, rider.id, message.from, message.to, closes);
    addRacer(rider);
    sound.tone(0, 0.18, 660, 880, 0.18, 0.01);
    return;
  }
  if (!race || race.id !== message.id) return;
  const racer = race.racers.get(rider.id);
  if (message.do === 'join' && race.phase === 'open') {
    addRacer(rider);
    race.answers.add(rider.id);
  } else if (message.do === 'no') {
    race.answers.add(rider.id);
    if (race.phase === 'open') race.racers.delete(rider.id);
    else if (racer) racer.out = true;
  } else if (message.do === 'cancel' && rider.id === race.host && race.phase === 'open') {
    toast(`${rider.name} ne race khatam kar di.`, 2200);
    endRace();
  } else if (message.do === 'go' && rider.id === race.host && race.phase === 'open') {
    if (!race.joined || !message.order.includes(game.room.id)) return endRace();
    lineUp(message.at, message.order);
  } else if (message.do === 'done' && racer && racer.finish === null) {
    racer.finish = message.time;
    if (isRacing()) toast(`${rider.name} pohanch gaya! ${clock(message.time)}`, 3000);
  }
}

export function leftRace(rider) {
  const { race } = game || {};
  if (!race) return;
  race.answers.add(rider.id);
  const racer = race.racers.get(rider.id);
  if (race.phase === 'open') {
    race.racers.delete(rider.id);
    if (rider.id === race.host) endRace();
  } else if (racer) racer.out = true;
}

// ---------- to the start and back
/** Out of the map, a stop, photo mode or a film, and onto the bike. */
function toSaddle() {
  endIntro();
  if (game.mode === 'photo') togglePhotoMode();
  if (game.mode === 'menu') resume();
  if (game.mode === 'stop') leaveStop();
  dropBreakdown();
  Object.assign(game, { crash: null, rope: null, gesture: null, leaving: null, boosting: false });
}

function putAt(s, d) {
  const { trip, traffic } = game;
  Object.assign(trip, { s, d, v: 0 });
  game.motion = newMotion();
  game.cameraCut = post.sp.cut = true;
  traffic.clearAround(trip, 110);
}

function lineUp(at, order) {
  const { race, world, trip } = game;
  Object.assign(race, { phase: 'grid', start: at, count: 9 });
  for (const id of [...race.racers.keys()]) if (!order.includes(id)) race.racers.delete(id);
  const place = order.indexOf(game.room.id);
  race.cheats = game.cheats;
  game.cheats = {};
  toSaddle();
  fadeThrough(() => {
    if (game.race !== race) return;
    toSaddle();
    // kept with the ride, so even a closed tab brings you back to your own place
    trip.beforeRace = { s: trip.s, d: trip.d, fuel: trip.fuel, moved: Math.abs(trip.s - race.from.s) > FAR };
    Object.assign(trip, { flat: false, fuel: Math.max(trip.fuel, game.bikeSpec.tank * 0.6) });
    putAt(race.from.s - 5 - Math.floor(place / 2) * 5, LANES[place % 2]);
    game.balance = game.boost = 1;
    race.gates = [
      makeGate(world, race.from.s, 'START', '#1d6b46'),
      makeGate(world, race.to.s, 'FINISH', '#b3281e'),
    ];
  });
}

/** Back to where you were. Also after a race that ended with a closed tab. */
function goBack() {
  const { trip } = game;
  const { s, d, fuel, moved } = trip.beforeRace;
  trip.beforeRace = null;
  trip.fuel = fuel;
  if (!moved) return autosave();
  fadeThrough(() => {
    toSaddle();
    putAt(s, d);
    toast('Race khatam. Aap apni jagah par wapas hain.', 3500);
    autosave();
  });
}

function endRace() {
  const { race } = game;
  for (const remove of race.gates) remove();
  if (race.cheats) game.cheats = race.cheats;
  game.race = null;
}

/** Give up. */
function quit() {
  if (!isRacing()) return;
  tell({ do: 'no' });
  toast('Aap race se nikal gaye.', 2200);
  endRace();
}

// ---------- while it runs
/** The best first: those who arrived by their time, then whoever is furthest. */
export function standings() {
  const { race, trip } = game;
  const places = new Map(friendStates().map(({ rider, state }) => [rider.id, state]));
  return racers()
    .map((racer) => {
      const mine = racer.id === race.me;
      const s = mine ? trip.s : (places.get(racer.id)?.s ?? 0);
      return { ...racer, mine, s };
    })
    .sort(
      (a, b) => a.out - b.out || (a.finish ?? Infinity) - (b.finish ?? Infinity) || b.s - a.s || a.id - b.id,
    );
}

function countDown() {
  const { race } = game;
  const left = race.start - sharedNow();
  const count = Math.ceil(left);
  if (count < race.count && count <= 3) {
    race.count = count;
    bigText(count > 0 ? count : 'Chalo!');
    const pitch = count > 0 ? 440 : 880;
    sound.tone(0, count > 0 ? 0.18 : 0.6, pitch, pitch, 0.25, 0.005);
  }
  if (left <= 0) race.phase = 'run';
}

const count = $('#count');
function bigText(text) {
  count.textContent = text;
  count.hidden = false;
  count.getAnimations().forEach((animation) => animation.cancel());
  const show = count.animate(
    [
      { opacity: 0, transform: 'scale(1.7)' },
      { opacity: 1, transform: 'none', offset: 0.2 },
      { opacity: 1, transform: 'none', offset: 0.7 },
      { opacity: 0, transform: 'scale(0.9)' },
    ],
    { duration: 980, easing: 'ease-out' },
  );
  show.onfinish = () => (count.hidden = true);
}

function watchFinish() {
  const { race, trip } = game;
  const time = sharedNow() - race.start;
  const mine = race.racers.get(race.me);
  if (mine.finish === null && trip.s >= race.to.s) {
    mine.finish = time;
    track('race finished', { seconds: Math.round(time) });
    tell({ do: 'done', time });
    const place = standings().findIndex((racer) => racer.mine);
    bigText(`${MEDALS[place]}!`);
    sound.tone(0, 0.2, 660, 660, 0.2, 0.01);
    sound.tone(0.2, 0.5, 990, 990, 0.2, 0.01);
  }
  const all = racers();
  const first = Math.min(...all.map(({ finish }) => finish ?? Infinity));
  const alone = all.every(({ id, out }) => out || id === race.me);
  if (!alone && time < first + LAST_CHANCE && all.some(({ finish, out }) => finish === null && !out)) return;
  Object.assign(race, { phase: 'over', over: now() });
  $('#toast').classList.remove('on'); // the results take its place
  if (standings()[0].mine) trip.stats.wins = (trip.stats.wins || 0) + 1;
}

/** Every frame, in every mode. */
export function updateRace() {
  const { race, room, trip } = game;
  if (race && (!room?.online || room.id !== race.me)) {
    endRace();
    toast('Room se raabta toota, race khatam.', 2800);
  }
  if (!game.race) {
    if (trip.beforeRace && game.mode === 'ride' && !game.onHold) goBack();
  } else if (race.phase === 'open') {
    if (race.host === race.me) startWhenReady();
    else if (sharedNow() > race.closes + 6) endRace(); // whoever called it is gone
  } else if (race.phase === 'grid') countDown();
  else if (race.phase === 'run') watchFinish();
  else if (now() - race.over > RESULTS) endRace();
  drawRace();
}

// ---------- on screen
const box = $('#race');
const list = (rows) => `<ol>${rows.join('')}</ol>`;
const button = (key, text) =>
  `<button type="button" tabindex="-1" data-race="${key}"><kbd>${key}</kbd>${text}</button>`;

function questionText() {
  const { race, room } = game;
  const left = Math.max(0, Math.ceil(race.closes - sharedNow()));
  const host = race.host === race.me;
  const caller = room.riders.get(race.host)?.name;
  const names = racers()
    .filter(({ id }) => id !== race.me)
    .map(({ name }) => name);
  const title = host ? 'Aap ne race lagai' : `${caller} ne race lagai`;
  const ready =
    !host && !race.joined ? '' : names.length ? `Tayar: ${names.join(', ')}` : 'Doston ka intezar…';
  const buttons = host
    ? (names.length ? button(1, 'Abhi shuru') : '') + button(2, 'Khatam karo')
    : (race.joined ? '' : button(1, 'Qabool hai')) + button(2, race.joined ? 'Nikal jao' : 'Abhi nahi');
  return `<h2>${title}</h2><p>${race.from.name} se ${race.to.name}, ${describe(race)}</p><p>${ready} <b>${left}</b></p><div>${buttons}</div>`;
}

function boardText() {
  const { race, trip } = game;
  const order = standings();
  const [first] = order;
  const time = Math.max(0, sharedNow() - race.start);
  const rows = order.map((racer, i) => {
    const behind = (first.s - racer.s) / Math.max(12, trip.v);
    const note = racer.out
      ? 'nikal gaya'
      : racer.finish !== null
        ? clock(racer.finish)
        : race.phase === 'over'
          ? 'nahi pohancha'
          : first.finish !== null || i === 0
            ? ''
            : `+${behind.toFixed(1)} s`;
    return `<li class="${racer.mine ? 'mine' : ''}" style="--rider:${racer.color}"><b>${i + 1}</b>${racer.name}<span>${note}</span></li>`;
  });
  if (race.phase === 'over')
    return `<h2>${first.mine ? 'Aap jeet gaye!' : `${first.name} jeet gaya!`}</h2>${list(rows)}`;
  const left = Math.max(0, race.to.s - trip.s);
  return `<h2>${order.findIndex((racer) => racer.mine) + 1}<small>/${order.length}</small></h2><p>${clock(time)}<br>${race.to.name}: ${Math.ceil((left * 2) / 100) / 10} km</p>${list(rows)}`;
}

let shown = '';
function drawRace() {
  const { race } = game;
  const view = !race ? '' : race.phase === 'open' ? 'ask' : race.phase === 'over' ? 'result' : 'board';
  const html = view && (view === 'ask' ? questionText() : boardText());
  if (html === shown) return;
  shown = html;
  box.hidden = !html;
  box.className = view;
  box.innerHTML = html;
}

function choose(key) {
  const { race } = game;
  if (race?.phase !== 'open') return false;
  const host = race.host === race.me;
  if (key === '1' && host) startWhenReady(true);
  else if (key === '1' && !race.joined) answer(true);
  else if (key === '2') host ? callOff() : answer(false);
  else return false;
  return true;
}
// pointerdown: the box is drawn again every second, so a click could lose its button
box.addEventListener('pointerdown', (event) => {
  const key = event.target.closest('[data-race]')?.dataset.race;
  if (key) choose(key);
});
addEventListener(
  'keydown',
  (event) => {
    if (!game?.race || event.repeat || event.target.matches?.('input, select, textarea')) return;
    if (['1', '2'].includes(event.key) && choose(event.key)) event.stopImmediatePropagation();
  },
  true,
);

// ---------- on the map
const describe = ({ from, to }) => {
  const metres = (to.s - from.s) * 2;
  return `${(metres / 1000).toFixed(0)} km, qareeb ${Math.max(1, Math.round((to.s - from.s) / TYPICAL / 60))} minute`;
};

/** What the big map shows about races, see view/ui/map.js. */
export const raceOnMap = {
  from: 0,
  to: 1,
  /** A new look at the map starts from where you are. */
  reset() {
    const places = checkpoints();
    const last = places.length - 2;
    const nearest = places.findIndex(({ s }) => s > game.trip.s - 250);
    this.from = Math.min(Math.max(0, nearest), last);
    if (nearest < 0) this.from = last;
    this.to = this.from + 1;
  },
  /** The stretch of road to light up, in metres, or null. */
  stretch() {
    if (!game.room) return null;
    const { race } = game;
    if (race) return [race.from.s, race.to.s];
    const places = checkpoints();
    return [places[this.from].s, places[this.to].s];
  },
  /** A checkpoint on the map was clicked: after the start it is the finish, otherwise the new start. */
  pick(i) {
    if (!game.room || game.race) return false;
    if (i > this.from) this.to = i;
    else this.from = Math.min(i, checkpoints().length - 2);
    return true;
  },
  set(field, i) {
    this[field] = i;
    if (this.to > this.from) return;
    if (field === 'from') this.to = this.from + 1;
    else this.from = Math.max(0, this.to - 1);
  },
  html() {
    if (!game.room) return '<p class="alone">Race ke liye doston ke saath room mein aao.</p>';
    if (isRacing()) return '<button class="big" data-race-map="quit">Race chhor do</button>';
    if (game.race) return '<p class="alone">Race ka jawab upar do.</p>';
    const places = checkpoints();
    const options = (chosen, least, most) =>
      places
        .map(({ name }, i) =>
          i < least || i > most
            ? ''
            : `<option value="${i}" ${i === chosen ? 'selected' : ''}>${name}</option>`,
        )
        .join('');
    const last = places.length - 1;
    const friends = friendStates().filter(({ state }) => state.status !== STATUS.away).length;
    return `<label>Start<select data-race-set="from">${options(this.from, 0, last - 1)}</select></label><label>Finish<select data-race-set="to">${options(this.to, 1, last)}</select></label><p>${describe({ from: places[this.from], to: places[this.to] })}</p><button class="big" data-race-map="call" ${friends ? '' : 'disabled'}>${friends ? 'Race lagao' : 'Koi dost online nahi'}</button>`;
  },
  act(what) {
    if (what === 'quit') {
      quit();
      resume();
    } else callRace(this.from, this.to);
  },
};
