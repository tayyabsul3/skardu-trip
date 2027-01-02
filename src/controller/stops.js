// Petrol stations, dhabas, towns, shops, viewpoints and the tent: what you can do there
import { clamp } from '../model/world.js';
import { PRICES, rupees } from '../model/prices.js';
import { endMiniGame, isPlaying, playMiniGame } from './miniGames.js';
import { track } from '../analytics.js';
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
import { parcelsAt, startSprint, takeParcel } from './jobs.js';
import { formatDistance } from '../view/ui/hud.js';
import { standStill, startLeaving } from './parking.js';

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
  water: { food: 0.03, rest: 0.1, gesture: 'snack', message: 'Thanda ORS. Garmi utar gayi.' },
  lunchBox: {
    food: 0.35,
    rest: 0.05,
    hours: 0.1,
    gesture: 'snack',
    message: 'Chips, cake aur juice. Safar ka khana.',
  },
  juice: { food: 0.14, rest: 0.14, hours: 0.1, gesture: 'snack', message: 'Taza juice, baraf ke baghair.' },
  fruit: {
    food: 0.1,
    gesture: 'snack',
    after(trip) {
      trip.snacks += 2;
      return 'Aik kilo taza phal. Do hisse jeb mein.';
    },
  },
  naanChanay: {
    warm: 0.2,
    food: 0.6,
    hours: 0.3,
    gesture: 'snack',
    message: 'Garam naan, chanay upar se makhan.',
  },
  kebab: {
    warm: 0.3,
    food: 0.85,
    rest: 0.05,
    hours: 0.5,
    gesture: 'snack',
    message: 'Seekh kebab seedha koyle se.',
  },
  shave: { rest: 0.2, hours: 0.3, message: 'Shave fresh. Ab ghar wale pehchan lenge.' },
  bath: { warm: 0.6, rest: 0.1, hours: 0.3, message: 'Garam pani! Haddiyan tak garam ho gayin.' },
  patch: {
    hours: 0.3,
    after(trip) {
      trip.flat = false;
      return 'Puncture lag gaya. Keel yaadgar rakh lo.';
    },
  },
  tuning: {
    hours: 0.5,
    after(trip) {
      trip.tuned = 180;
      return 'Carburettor saaf, tappet set. 180 km tak pickup zyada.';
    },
  },
  shawl: {
    warm: 0.2,
    after(trip) {
      trip.shawl = true;
      return 'Asli oon ki shaal. Ab thand kam lagegi.';
    },
  },
  gloves: {
    warm: 0.1,
    after(trip) {
      trip.gloves = true;
      return 'Ooni dastane, handle par ungliyan garam.';
    },
  },
  raincoat: {
    after() {
      game.plan.pack.push('raincoat');
      return 'Raincoat le liya. Ab baarish aane do.';
    },
  },
  medicine: {
    after() {
      game.plan.pack.push('meds');
      return 'Oonchai ki goliyan. Babusar ab aasaan.';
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

/** You stopped close by: the bike is pushed the last steps to the pump or the door. */
export function arriveAt(stop) {
  const { trip, motion } = game;
  const { park } = stop;
  trip.v = 0;
  const isThere = !park || (Math.abs(trip.s - park.s) < 3.5 && Math.abs(trip.d - park.d) < 2.2);
  if (isThere || stop === game.road.stops.at(-1)) return openStop(stop);
  if (game.arriving) return;
  game.arriving = true;
  fadeThrough(() => {
    game.arriving = false;
    if (game.mode !== 'ride' || game.crash) return;
    Object.assign(trip, { s: park.s, d: park.d, v: 0 });
    Object.assign(motion, newMotion());
    game.cameraCut = true;
    openStop(stop);
  });
}

export function openStop(stop, isCamp = false) {
  game.mode = 'stop';
  game.stop = stop;
  game.filling = null;
  standStill();
  if (stop.name === 'Skardu' && !game.trip.arrived) {
    track('trip finished', { days: game.trip.day });
    game.trip.arrived = true;
    return void setTimeout(() => showPostcard(stayInSkardu), 6500);
  }

  if (!isCamp && STORY[stop.name] && !game.trip.seen.includes(stop.name)) {
    game.trip.seen.push(stop.name);
    checkpoint(stop.name);
  }
  if (stop.type === 'fuel') game.stopMessage = 'Button dabaye rakhein, bhai petrol daal dega.';
  else if (stop.type === 'shop') game.stopMessage = GREETINGS[stop.kind];
  else if (isCamp) game.stopMessage = 'Tent lag gaya. Raat ko bas hawa aur darya ki awaaz.';
  else game.stopMessage = STORY[stop.name] || 'Chai charhi hui hai. Charpai khali hai, aa jayein.';
  if (!isCamp && stop.type !== 'shop') giveStamp(stop.name);
  drawStopPanel();
  autosave();
}

/** The road ends here, the trip does not: Skardu has enough to do for days. */
function stayInSkardu() {
  game.stopMessage = 'Skardu mein ho. Ab jaldi kis baat ki? Aaj kya karein?';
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
  const shelf = stop.name === 'Skardu' ? 'skardu' : stop.type === 'shop' ? stop.kind : stop.type;
  const choices = SHELVES[shelf]?.(trip, stop) || [];
  if (stop.type === 'town' || stop.type === 'dhaba')
    parcelsAt(stop).forEach(({ text, to, pay }, i) =>
      choices.push([`parcel${i}`, `${text} to ${to.name}, earn ${rupees(pay)}`, 0]),
    );
  choices.push(['photo', 'Take photos', 0]);
  const { deal } = stop;
  return choices.map(([action, label, price, disabled]) => [
    action,
    label,
    deal?.day === trip.day ? Math.round((price * (1 - deal.off)) / 10) * 10 : price,
    disabled,
  ]);
}

const meals = [
  ['chai', 'Doodh patti chai', PRICES.chai],
  ['paratha', 'Anda paratha', PRICES.paratha],
  ['food', 'Karahi and naan', PRICES.karahi],
];
const bargain = (trip, stop) => [
  [
    'bargain',
    stop.deal?.day === trip.day ? 'Price is settled' : 'Bargain for a lower price',
    0,
    stop.deal?.day === trip.day,
  ],
];
const serviceRow = (trip) => [
  'service',
  trip.care > 0 ? 'Tyres and chain are fresh' : 'Oil the chain, check everything',
  PRICES.service,
  trip.care > 0,
];
const SHELVES = {
  fuel: (trip) => [
    ['snackbox', 'Biscuits and cola', PRICES.biscuits],
    ['nuts', 'Dry fruit bag, 3 snacks', PRICES.dryFruit],
    ...(packed('jerry')
      ? [
          [
            'jerry',
            trip.jerry ? 'Jerry can is full' : 'Fill the jerry can, 5 L',
            5 * PRICES.petrol,
            trip.jerry,
          ],
        ]
      : []),
    serviceRow(trip),
  ],
  skardu: (trip) => [
    [
      'sprint',
      `Time trial into Skardu${trip.sprintBest ? `, best ${Math.round(trip.sprintBest)} s` : ''}`,
      0,
    ],
    ['katpana', 'Katpana cold desert, slide in the sand', 500],
    ['satpara', 'Trout fishing at Satpara Lake', 800],
    ['fort', 'Climb to Kharpocho Fort', 200],
    DEOSAI_OPEN.includes(trip.month)
      ? ['deosai', 'Deosai plains by jeep, look for bears', 4500]
      : ['deosai', 'Deosai is under snow until June', 4500, true],
    ['polo', 'Play polo with the locals', 300],
    ...meals,
    ['sleep', 'Hotel until 6 am', PRICES.hotel],
    ...untilEvening(PRICES.dayRoom),
    ['card', 'Show my trip card', 0],
  ],
  town: () => [...meals, ['sleep', 'Hotel until 6 am', PRICES.hotel], ...untilEvening(PRICES.dayRoom)],
  dhaba: () => [...meals, ['nap', 'Rest one hour', 0]],
  view: () => [
    ['chai', 'Chai from the stall', PRICES.stallChai],
    ['pakora', 'Hot pakoras', PRICES.pakora],
  ],
  camp: () => [['sleep', 'Sleep until 6 am', 0], ...untilEvening(0)],
  // ---------- shops, see model/shops.js
  workshop: (trip) => [
    ...(trip.flat ? [['patch', 'Mend the puncture', PRICES.patch]] : []),
    ['air', trip.care > 0 ? 'Tyre pressure is right' : 'Pump the tyres yourself', PRICES.air, trip.care > 0],
    serviceRow(trip),
    [
      'tuning',
      trip.tuned > 0 ? 'Engine is tuned' : 'Tune the engine, more pull',
      PRICES.tuning,
      trip.tuned > 0,
    ],
  ],
  store: (trip, stop) => [
    ...bargain(trip, stop),
    ['water', 'Cold water and ORS', PRICES.water],
    ['lunchBox', 'Crisps, cake and juice', PRICES.lunchBox],
    ['nuts', 'Dry fruit bag, 3 snacks', PRICES.dryFruit],
    ...(packed('raincoat') ? [] : [['raincoat', 'Raincoat', PRICES.raincoat]]),
    ...(packed('meds') ? [] : [['medicine', 'Altitude tablets', PRICES.medicine]]),
  ],
  fruit: (trip, stop) => [
    ...bargain(trip, stop),
    ['fruit', stop.el > COOL ? 'A kilo of apricots' : 'A kilo of kinnow', PRICES.fruit],
    ['juice', 'Fresh juice', PRICES.juice],
  ],
  tandoor: () => [
    ['naanChanay', 'Naan and chanay', PRICES.naanChanay],
    ['kebab', 'Seekh kebab and naan', PRICES.kebab],
    ['pour', 'Pour your own chai', PRICES.chai],
  ],
  barber: () => [
    ['shave', 'Shave and haircut', PRICES.shave],
    ['massage', 'Head massage', PRICES.massage],
    ['bath', 'Hot bath', PRICES.bath],
  ],
  wool: (trip, stop) => [
    ...bargain(trip, stop),
    ['shawl', trip.shawl ? 'You wear a shawl' : 'Woollen shawl, much warmer', PRICES.shawl, trip.shawl],
    ['gloves', trip.gloves ? 'You wear warm gloves' : 'Woollen gloves', PRICES.gloves, trip.gloves],
  ],
};
const DEOSAI_OPEN = [6, 7, 8, 9, 10];
const COOL = 1500; // metres above the sea
const GREETINGS = {
  workshop: 'Ustad: "Aao jani, bike ko dekhte hain."',
  store: '"Sab kuch milega. Daam pe baat ho sakti hai."',
  fruit: '"Meetha na ho to paise wapis."',
  tandoor: '"Naan abhi abhi nikla hai."',
  barber: '"Baitho sir, safar ki thakan utaar dete hain."',
  wool: '"Aagay thand hai. Haath laga ke dekho, asli oon hai."',
};

/** Small games: what you win depends on how well you did. result: 2 very well, 1 nearly, 0 missed. */
const GAMES = {
  katpana: {
    title: 'Katpana, cold desert',
    hint: 'Sand dunes with snow peaks behind. Let the tail slide, catch it in the green.',
    button: 'Catch it!',
    good: [0.66, 0.8],
    sweep: 3.6,
    hours: 2,
    won(result, { trip }) {
      giveStamp('Katpana');
      trip.fatigue = clamp(trip.fatigue - 0.1);
      return [
        'Pahiya ret mein dhans gaya. Dhakka lagane poora gaon aa gaya.',
        'Aik lamba slide, ret hi ret. Kya jagah hai!',
        'Poora chakkar, aur seedhe! Bachay taaliyan baja rahe hain.',
      ][result];
    },
  },
  satpara: {
    title: 'Satpara ki trout',
    hint: 'It pulls! Keep the line in the green, then lift. Too tight and it breaks.',
    button: 'Reel in',
    good: [0.7, 0.83],
    push: 0.1,
    sink: 0.085,
    stop: 'Lift it out',
    hours: 2.5,
    won(result, { trip }) {
      giveStamp('Satpara');
      trip.hunger = clamp(trip.hunger - [0, 0.5, 1][result]);
      return [
        'Dori toot gayi. Machhli abhi bhi has rahi hai.',
        'Choti si trout. Tawa garam karo!',
        'Do kilo ki trout! Kinare pe hi pakayi, namak aur mirch ke saath.',
      ][result];
    },
  },
  fort: {
    title: 'Kharpocho Fort',
    hint: '400 years old, high over the Indus. Step by step: stop in the green, before your breath is gone.',
    button: 'Climb',
    good: [0.8, 0.93],
    push: 0.085,
    sink: 0.045,
    stop: 'Rest here',
    hours: 1.5,
    won(result, { trip }) {
      giveStamp('Kharpocho');
      trip.fatigue = clamp(trip.fatigue + 0.08);
      return [
        'Aadhe raste mein saans phool gayi. Neeche se bhi acha lagta hai.',
        'Qile tak pohanch gaye. Sindh darya neeche chandi jaisa.',
        'Sab se ooncha burj! Poora Skardu aur darya qadmon mein.',
      ][result];
    },
  },
  deosai: {
    title: 'Deosai, 4,114 m',
    hint: 'Something brown moves far away. Stop the binoculars in the green.',
    button: 'Look there!',
    good: [0.3, 0.42],
    sweep: 2.9,
    hours: 7,
    won(result, { trip }) {
      giveStamp('Deosai');
      trip.warm = clamp(trip.warm - 0.2);
      return [
        'Woh to pathar tha. Magar phoolon ka maidan kabhi nahi bhoolega.',
        'Marmot ne seeti maari aur ghaib. Sheosar jheel bilkul neeli.',
        'Bhoora reechh! Apne do bachon ke saath. Sab khamosh ho gaye.',
      ][result];
    },
  },
  polo: {
    title: 'Polo, no rules',
    hint: 'The ball comes across fast. Hit it in the green.',
    button: 'Hit!',
    good: [0.47, 0.58],
    sweep: 4.4,
    hours: 1.5,
    won(result, { trip }) {
      trip.cash += [0, 500, 2000][result];
      return [
        'Ghora aik taraf, aap doosri taraf. Chai pila ke bhej diya.',
        'Lag gayi! Baba log ne Rs 500 inaam diya.',
        'GOAL! Dhol baj rahe hain. Rs 2,000 inaam.',
      ][result];
    },
  },
  bargain: {
    title: 'Bhaao taav',
    hint: 'Stop the needle in the green when the shopkeeper is in a good mood.',
    button: 'Last price, bhai!',
    good: [0.58, 0.74],
    sweep: 3.1,
    won(result, { stop, trip }) {
      stop.deal = { day: trip.day, off: [0, 0.12, 0.3][result] };
      return [
        'Shopkeeper: "Fixed price, bhai." Koi baat nahi.',
        'Thora kam kar diya. 12% ki bachat.',
        'Wah! 30% kam. "Aap to apne hi bande ho."',
      ][result];
    },
  },
  pour: {
    title: 'Chai ki dhaar',
    hint: 'Keep pressing to pour. Stop in the green: full, but not over.',
    button: 'Pour',
    good: [0.74, 0.88],
    push: 0.13,
    sink: 0.05,
    stop: 'That is enough',
    won(result, { trip }) {
      trip.stats.chai++;
      trip.warm = clamp(trip.warm + 0.3 + result * 0.15);
      trip.fatigue = clamp(trip.fatigue - 0.1 - result * 0.08);
      sound.pourChai();
      playAction('chai');
      return [
        'Aadhi chai zameen ne pi li.',
        'Achi thi. Agli baar aur jhaag.',
        'Perfect dhaar, oopar tak jhaag!',
      ][result];
    },
  },
  air: {
    title: 'Hawa bharo',
    hint: 'Press to pump, the tyre leaks a little. Stop in the green: 28 to 32 psi.',
    button: 'Pump',
    good: [0.62, 0.76],
    push: 0.11,
    sink: 0.07,
    stop: 'Pressure is right',
    won(result, { trip }) {
      if (result) trip.care = [0, 90, 220][result];
      return [
        'Ustad: "Ye kya kiya?" Hawa abhi bhi ghalat hai.',
        'Theek hai. 90 km tak puncture kam honge.',
        'Bilkul sahi pressure. 220 km tak befikar.',
      ][result];
    },
  },
  massage: {
    title: 'Champi',
    hint: 'Stop the needle in the green, right on the tired spot.',
    button: 'There!',
    good: [0.4, 0.56],
    sweep: 2.5,
    won(result, { trip }) {
      trip.fatigue = clamp(trip.fatigue - 0.25 - result * 0.12);
      return ['Aaah... thora idhar, bhai.', 'Sar halka ho gaya.', 'Seedha us jagah! Neend hi urr gayi.'][
        result
      ];
    },
  },
};
function startGame(name) {
  const { won, hours = 0, ...texts } = GAMES[name];
  playMiniGame({
    ...texts,
    done(result) {
      if (game.mode !== 'stop') return;
      if (hours) passHours(hours);
      game.stopMessage = won(result, game);
      drawStopPanel();
      autosave();
    },
  });
}

const PUMP_PANEL = `
  <div class="lcd">
    <div><span>Litres</span><b id="lt"></b></div>
    <div><span>Rupees</span><b id="rs"></b></div>
    <div><i id="tk"></i></div>
  </div>
  <p id="range"></p>
  <button class="big hold" id="hold">Hold to fill</button>
  <button class="act" data-a="fuel" style="margin-top:8px"><b>Fill the tank</b><span>Rs ${PRICES.petrol} per litre</span></button>`;

export function drawStopPanel() {
  if (isPlaying()) return;
  const { trip, stop } = game;
  const { sleeping } = game;
  if (sleeping) sleeping.message = waitingText();
  const buttons = choicesFor(stop).map(
    ([action, label, price, disabled]) =>
      `<button class="act" data-a="${action}" data-c="${price}" ${sleeping || disabled || price > trip.cash ? 'disabled' : ''}>` +
      `<b>${label}</b><span>${price ? rupees(price) : action.startsWith('parcel') ? 'Job' : 'Free'}</span></button>`,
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
  $('#rs').textContent = Math.round(litres * PRICES.petrol).toLocaleString();
  $('#tk').style.width = (trip.fuel / bikeSpec.tank) * 100 + '%';
  const range = Math.round((trip.fuel * bikeSpec.kml) / 1.25 / 10) * 10; // hills and speed cost some
  $('#range').textContent =
    `${bikeSpec.kml} km per litre. This much takes you about ${formatDistance(range)}.`;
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
  const litres = Math.min(dt * rate, bikeSpec.tank - trip.fuel, trip.cash / PRICES.petrol);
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
  trip.cash -= litres * PRICES.petrol;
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
  if (!action || isPlaying()) return;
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
  if (GAMES[action]) return startGame(action);
  if (action === 'card') return showPostcard(stayInSkardu);
  if (action === 'sprint') {
    leaveStop();
    return startSprint();
  }
  if (action.startsWith('parcel')) {
    game.stopMessage = takeParcel(game.stop, +action.slice(6));
    return drawStopPanel();
  }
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
  endMiniGame();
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
