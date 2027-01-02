// Petrol, warmth, hunger, fatigue and punctures
import { clamp, smooth, STRETCH } from '../model/world.js';
import { U } from '../view/engine/gfx.js';
import { HARD, SET } from '../model/settings.js';
import { SCALE, SPEED_TO_KMH, game, packed } from '../model/state.js';
import { formatDistance, keyLabel, toast } from '../view/ui/hud.js';
import { puncture } from './breakdown.js';
import { isRacing } from './race.js';
import { fadeThrough, passHours } from './time.js';

/** How fast you get hungry and tired: something to eat about every quarter of an hour of riding, a rest every half. */
const APPETITE = 3.8;
const TIRING = 3;
/** Above this speed the wind costs petrol: half as much again at 90 km/h. The makers measure at 50. */
const EASY_SPEED = 50; // km/h
const HOT = { from: 33, to: 41 }; // degrees: the midday sun on the plains

/** Show a warning once, and arm it again when things are fine. */
function warnOnce(id, active, cleared, message) {
  const { warned } = game;
  if (active && !warned[id]) {
    warned[id] = true;
    toast(message());
  } else if (cleared) warned[id] = false;
}

function burnPetrol(dt, km, { throttle, boosting, difficulty }) {
  const { trip, here, bikeSpec, road } = game;
  const perKm = 1 / bikeSpec.kml;
  const climb = 1 + Math.max(0, here.grade) * 4;
  const wind = (Math.max(0, trip.v * SPEED_TO_KMH - EASY_SPEED) / 57) ** 1.5;
  const extra = difficulty - 1 + wind + (boosting ? 1.5 : 0);
  trip.fuel = Math.max(0, trip.fuel - km * perKm * (climb + extra) - (throttle ? 0.00004 : 0) * dt);

  if (trip.fuel <= 0 && trip.jerry) {
    trip.jerry = 0;
    trip.fuel = 5;
    toast('Jerry can ne bacha liya. 5 litre daal diye.');
  }
  warnOnce('fuel', trip.fuel < bikeSpec.tank * 0.15, trip.fuel > bikeSpec.tank * 0.3, () => {
    const station = road.stops.find((stop) => stop.type === 'fuel' && stop.s > trip.s);
    if (!station) return 'Petrol kam hai.';
    return `Petrol kam hai. ${station.name} ${formatDistance(station.km - here.km)} door hai.`;
  });
}

function updateBody(dt, difficulty) {
  const { trip, here, weather, bikeSpec } = game;
  const { rain, snow } = weather.cur;
  const indoors = game.bike.isCar; // a roof and a heater
  const chill =
    clamp((17 - weather.temp) / 24, -0.4, 1.5) +
    rain * (indoors || packed('raincoat') ? 0.08 : 0.5) +
    snow * 0.3;
  trip.warm = clamp(
    trip.warm -
      chill *
        dt *
        0.0042 *
        difficulty *
        (indoors ? 0.3 : 1) *
        (packed('jacket') ? 0.5 : 1) *
        (trip.shawl ? 0.6 : 1) *
        (trip.gloves ? 0.8 : 1),
  );
  trip.hunger = clamp(trip.hunger + dt * 0.00062 * APPETITE * difficulty * (trip.warm < 0.3 ? 1.4 : 1));

  const thinAir = here.el > 3500;
  const tiring =
    (1.6 - bikeSpec.comfort * 0.6) *
    (1 + U.uNight.value * 0.8) *
    (1 + smooth(HOT.from, HOT.to, weather.temp) * 0.7) *
    (trip.hunger > 0.8 ? 1.7 : 1) *
    (thinAir && !packed('meds') ? 2.4 : 1);
  trip.fatigue = clamp(trip.fatigue + dt * 0.00034 * TIRING * difficulty * tiring);

  warnOnce('cold', trip.warm < 0.2, trip.warm > 0.4, () => 'Ungliyan jam gayi hain. Chai dhoondein.');
  warnOnce('hunger', trip.hunger > 0.72, trip.hunger < 0.5, () =>
    trip.snacks
      ? `Bhook lagi hai. Dry fruit ke liye ${keyLabel('refresh')} dabayein.`
      : 'Bhook lagi hai. Kisi dhabe par rukein.',
  );
  warnOnce(
    'tired',
    trip.fatigue > 0.72,
    trip.fatigue < 0.5,
    () => 'Neend aa rahi hai. Dhabe par aaram karein ya sheher mein so jayein.',
  );
  warnOnce('altitude', thinAir, false, () =>
    packed('meds')
      ? 'Hawa patli hai. Goli asar kar rahi hai.'
      : 'Hawa patli hai. Sar bhi bhaari, engine bhi susti mein.',
  );
}

function fallAsleep() {
  const { trip } = game;
  game.dozed = true;
  fadeThrough(() => {
    trip.v = 0;
    passHours(2);
    trip.fatigue = 0.55;
    trip.hunger = clamp(trip.hunger + 0.12);
    toast('Aankh lag gayi thi, side pe rok li. Do ghantay guzar gaye.', 5000);
    setTimeout(() => (game.dozed = false), 3000);
  });
}

/** About three on the whole road, far more often off it, and hardly any after a visit to the workshop. */
function maybePuncture(dt, offRoad) {
  const { trip } = game;
  if (!SET.punct || isRacing() || trip.flat || trip.v < 10) return;
  const chance = 0.0016 * (trip.care > 0 ? 0.2 : 1) * (1 + offRoad * 5);
  if (Math.random() < dt * chance) puncture();
}

export function updateNeeds(dt, { throttle, boosting, offRoad }) {
  const { trip } = game;
  const difficulty = HARD[SET.diff];
  const km = trip.v * dt * 0.00105 * SCALE;
  if (trip.care > 0) trip.care -= km;
  if (trip.tuned > 0) trip.tuned -= km;
  burnPetrol(dt, km, { throttle, boosting, difficulty });
  updateBody(dt / STRETCH, difficulty); // the meters were made for the shortest road, 1:10
  if (trip.fatigue >= 1 && !game.dozed) fallAsleep();
  maybePuncture(dt / STRETCH, offRoad);
}
