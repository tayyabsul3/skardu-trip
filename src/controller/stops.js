// Petrol stations, dhabas, towns, viewpoints and the tent: what you can do there
import { clamp } from '../model/world.js';
import { PRICE } from '../view/world/pump.js';
import { newMotion } from '../model/ride.js';
import { $, game, packed } from '../model/state.js';
import { sound } from '../view/stage.js';
import { STORY } from '../model/story.js';
import { autosave, checkpoint } from './saving.js';
import { fadeThrough, passHours, skipTo } from './time.js';
import { awakeFriends } from './together.js';
import { showPostcard, togglePhotoMode } from './photo.js';
import { playAction } from './gestures.js';
import { giveStamp } from './journal.js';
import { standStill, startLeaving } from './parking.js';

const rupees = (amount) => `Rs ${Math.round(amount).toLocaleString()}`;

/** warm, food and rest are how much each meter improves. `gesture` is the rider's animation. */
const SERVICES = {
  chai: {
    warm: 0.5,
    food: 0.06,
    rest: 0.16,
    hours: 0.3,
    gesture: 'chai',
    after(trip) {
      sound.pourChai();
      trip.stats.chai++;
      if (packed('thermos')) trip.cups = 3;
      return trip.cups ? 'Karak aur meethi. Thermos bhi bhar diya.' : 'Karak aur meethi.';
    },
  },
  pakora: {
    warm: 0.2,
    food: 0.3,
    rest: 0.05,
    hours: 0.2,
    gesture: 'snack',
    message: 'Kurkuray pakoray. Kuch zyada hi le liye.',
  },
  food: {
    warm: 0.35,
    food: 0.95,
    rest: 0.1,
    hours: 0.8,
    gesture: 'snack',
    message: 'Pait bhar gaya, ab kal tak chutti.',
  },
  paratha: {
    warm: 0.25,
    food: 0.55,
    rest: 0.06,
    hours: 0.4,
    gesture: 'snack',
    message: 'Garam, khasta paratha. Kya baat hai.',
  },
  snackbox: { food: 0.22, rest: 0.08, hours: 0.1, gesture: 'snack', message: 'Meetha khaya, jaan aa gayi.' },
  nuts: {
    after(trip) {
      trip.snacks += 3;
      return 'Badam, akhrot aur khubani jeb mein.';
    },
  },
  jerry: {
    hours: 0.05,
    after(trip) {
      trip.jerry = 1;
      return 'Jerry can bandh gaya.';
    },
  },
  service: {
    hours: 0.2,
    after(trip) {
      trip.care = 220;
      trip.flat = false;
      return 'Hawa poori, chain saaf. 220 km tak puncture kam honge.';
    },
  },
  nap: {
    warm: 0.1,
    food: -0.05,
    rest: 0.35,
    hours: 1,
    message: 'Charpai par aik ghanta, aur sab theek.',
  },
};

export function openStop(stop, isCamp = false) {
  game.mode = 'stop';
  game.stop = stop;
  game.filling = null;
  standStill();
  if (stop.name === 'Skardu') return void setTimeout(showPostcard, 6500);

  if (!isCamp && STORY[stop.name] && !game.trip.seen.includes(stop.name)) {
    game.trip.seen.push(stop.name);
    checkpoint(stop.name);
  }
  if (stop.type === 'fuel') game.stopMessage = 'Button dabaye rakhein, bhai petrol daal dega.';
  else if (isCamp) game.stopMessage = 'Tent lag gaya. Raat ko bas hawa aur darya ki awaaz.';
  else game.stopMessage = STORY[stop.name] || 'Chai charhi hui hai. Charpai khali hai, aa jayein.';
  if (!isCamp) giveStamp(stop.name);
  drawStopPanel();
  autosave();
}

const MORNING = 6;
const EVENING = 19;
/** Sleep through the hot day and ride at night. Friends share one night, so only when you are alone. */
const untilEvening = (price) => {
  const { hour } = game.trip;
  return game.room || hour < MORNING - 1 || hour >= EVENING - 1 ? [] : [['rest', 'Rest until 7 pm', price]];
};

/** Rows of [action, label, price, disabled]. */
function choicesFor(stop) {
  const { trip } = game;
  const choices = [];
  if (stop.type === 'fuel') {
    choices.push(['snackbox', 'Biscuits and cola', 180], ['nuts', 'Dry fruit bag, 3 snacks', 450]);
    if (packed('jerry'))
      choices.push([
        'jerry',
        trip.jerry ? 'Jerry can is full' : 'Fill the jerry can, 5 L',
        5 * PRICE,
        trip.jerry,
      ]);
    const fresh = trip.care > 0;
    choices.push([
      'service',
      fresh ? 'Tyres and chain are fresh' : 'Tyre pressure and chain oil',
      300,
      fresh,
    ]);
  }
  if (stop.type === 'town' || stop.type === 'dhaba')
    choices.push(
      ['chai', 'Doodh patti chai', 80],
      ['paratha', 'Anda paratha', 220],
      ['food', 'Karahi and naan', 650],
    );
  if (stop.type === 'view')
    choices.push(['chai', 'Chai from the stall', 120], ['pakora', 'Hot pakoras', 200]);
  if (stop.type === 'town') choices.push(['sleep', 'Hotel until 6 am', 3500], ...untilEvening(2000));
  if (stop.type === 'camp') choices.push(['sleep', 'Sleep until 6 am', 0], ...untilEvening(0));
  if (stop.type === 'dhaba') choices.push(['nap', 'Rest one hour', 0]);
  choices.push(['photo', 'Take photos', 0]);
  return choices;
}

const PUMP_PANEL = `
  <div class="lcd">
    <div><span>Litres</span><b id="lt"></b></div>
    <div><span>Rupees</span><b id="rs"></b></div>
    <div><i id="tk"></i></div>
  </div>
  <button class="big hold" id="hold">Hold to fill</button>
  <button class="act" data-a="fuel" style="margin-top:8px"><b>Fill the tank</b><span>Rs ${PRICE} per litre</span></button>`;

export function drawStopPanel() {
  const { trip, stop } = game;
  const { sleeping } = game;
  if (sleeping) sleeping.message = waitingText();
  const buttons = choicesFor(stop).map(
    ([action, label, price, disabled]) =>
      `<button class="act" data-a="${action}" data-c="${price}" ${sleeping || disabled || price > trip.cash ? 'disabled' : ''}>` +
      `<b>${label}</b><span>${price ? rupees(price) : 'Free'}</span></button>`,
  );
  const panel = $('#stop');
  panel.innerHTML = `<h2>${stop.name}</h2><p>${sleeping?.message || game.stopMessage}</p>
    ${stop.type === 'fuel' ? PUMP_PANEL : ''}${buttons.join('')}
    <p id="cash">${rupees(trip.cash)} left</p>
    <button class="big" data-a="go">${sleeping ? 'Get up and ride on' : 'Ride on'}</button>`;
  panel.hidden = false;
  if (stop.type === 'fuel') drawPumpDisplay();
}

// ---------- petrol pump
function drawPumpDisplay() {
  if (!$('#lt')) return;
  const { trip, bikeSpec } = game;
  const litres = game.filling?.litres || 0;
  $('#lt').textContent = litres.toFixed(2);
  $('#rs').textContent = Math.round(litres * PRICE).toLocaleString();
  $('#tk').style.width = (trip.fuel / bikeSpec.tank) * 100 + '%';
  $('#cash').textContent = `${rupees(trip.cash)} left`;
  $('#hold').textContent = trip.fuel >= bikeSpec.tank - 0.01 ? 'Tank is full' : 'Hold to fill';
}

const startFilling = (auto = false) => {
  game.filling = { litres: game.filling?.litres || 0, on: true, auto, tick: 0 };
};

export function updatePump(dt) {
  const { filling, trip, bikeSpec } = game;
  if (!filling?.on) return;
  const rate = filling.auto ? 2.6 : 1.5;
  const litres = Math.min(dt * rate, bikeSpec.tank - trip.fuel, trip.cash / PRICE);
  if (litres <= 1e-5) {
    filling.on = false;
    trip.fuel = Math.min(bikeSpec.tank, trip.fuel);
    trip.cash = Math.round(trip.cash);
    game.stopMessage =
      trip.fuel >= bikeSpec.tank - 0.01 ? 'Tanki full! Dhakkan band kar diya, sir.' : 'Paise khatam ho gaye.';
    drawStopPanel();
    autosave();
    return;
  }
  filling.litres += litres;
  trip.fuel += litres;
  trip.cash -= litres * PRICE;
  filling.tick += dt;
  if (filling.tick > 0.11) {
    filling.tick = 0;
    sound.menuTick();
  }
  drawPumpDisplay();
}

function releaseHandle() {
  if (!game?.filling?.on || game.filling.auto) return;
  game.filling.on = false;
  game.trip.cash = Math.round(game.trip.cash);
  autosave();
}

// ---------- panel buttons
/** Rested and warm: a new day or evening, with the panel still open. */
export function finishSleep() {
  const { trip } = game;
  trip.warm = 1;
  trip.fatigue = 0;
  trip.hunger = clamp(trip.hunger + 0.2);
  game.stopMessage =
    trip.hour < 12
      ? 'Subah ho gayi. Chotiyon par dhoop aa gayi.'
      : 'Shaam ho gayi. Garmi khatam, ab raat ka safar.';
  if (game.mode === 'stop') drawStopPanel();
  autosave();
}

// with friends the night passes once everyone is asleep, see together.js
const waitingText = () => {
  const names = awakeFriends();
  return names.length ? `Waiting for ${names.join(', ')} to sleep too.` : 'Everyone is asleep.';
};
/** Friends may ride off or lie down while you wait. */
export function refreshSleepMessage() {
  if (game.sleeping && game.mode === 'stop' && game.sleeping.message !== waitingText()) drawStopPanel();
}
/** Got up before morning: the room is not charged. */
export function cancelSleep() {
  if (!game.sleeping) return;
  game.trip.cash += game.sleeping.price;
  game.sleeping = null;
}

function sleepUntil(hour, price) {
  if (game.room) {
    game.sleeping = { price };
    return drawStopPanel();
  }
  fadeThrough(() => {
    const { trip, weather, world, here } = game;
    skipTo(hour);
    weather.set(weather.pick(world.arid(here.x, here.z), here.el, trip.month), true);
    weather.envT = 0;
    finishSleep();
  });
}

function buy(service) {
  const { trip } = game;
  trip.warm = clamp(trip.warm + (service.warm || 0));
  trip.hunger = clamp(trip.hunger - (service.food || 0));
  trip.fatigue = clamp(trip.fatigue - (service.rest || 0));
  if (service.hours) passHours(service.hours);
  if (service.gesture) playAction(service.gesture);
  game.stopMessage = service.after?.(trip) || service.message;
}

$('#stop').onclick = (event) => {
  const button = event.target.closest('button');
  if (!button || button.id === 'hold') return;
  const action = button.dataset.a;
  if (action === 'fuel') return startFilling(true);
  if (game.filling?.on) return;
  game.trip.cash -= +button.dataset.c || 0;
  if (action === 'go') return leaveStop();
  if (action === 'photo') {
    $('#stop').hidden = true;
    return togglePhotoMode(true);
  }
  if (action === 'sleep') return sleepUntil(MORNING, +button.dataset.c);
  if (action === 'rest') return sleepUntil(EVENING, +button.dataset.c);
  buy(SERVICES[action]);
  drawStopPanel();
  autosave();
};
$('#stop').addEventListener('pointerdown', (event) => {
  if (event.target.id === 'hold') startFilling();
});
$('#stop').addEventListener('keydown', (event) => {
  const pressed = event.code === 'Space' || event.code === 'Enter';
  if (event.target.id === 'hold' && pressed && !event.repeat) startFilling();
});
for (const type of ['pointerup', 'pointercancel', 'keyup']) addEventListener(type, releaseHandle);

export function leaveStop() {
  cancelSleep();
  game.filling = null;
  $('#stop').hidden = true;
  game.mode = 'ride';
  game.fadeTarget = 0;
  startLeaving(game.riderStanding ? 1 : 0); // a moment to get back on the bike
  game.stop = null;
  Object.assign(game.motion, newMotion(), { heading: game.motion.heading });
  autosave();
}
