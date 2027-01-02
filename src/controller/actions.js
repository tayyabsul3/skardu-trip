// One-shot actions, fired by a key or a gamepad button
import { clamp, HALF } from '../model/world.js';
import { CAMERA_HEIGHT, SET, keep } from '../model/settings.js';
import { game, packed } from '../model/state.js';
import { post, sound } from '../view/stage.js';
import { VIEWS } from '../view/camera.js';
import { keyLabel, toast, toggleKeyList } from '../view/ui/hud.js';
import { toggleFullScreen } from '../view/ui/fullScreen.js';
import { passHours } from './time.js';
import { arriveAt, openStop } from './stops.js';
import { pause } from './screens.js';
import { takePhoto, togglePhotoMode } from './photo.js';
import { attack } from './fight.js';
import { slideHere } from './landslides.js';
import { nextSong, nextStation } from './radio.js';
import { toggleRope } from './rope.js';
import { toggleMic } from './voice.js';
import { playAction } from './gestures.js';
import { firstHelp } from './breakdown.js';
import { getUnstuck } from './crash.js';
import { dropOff, takeLift } from './jobs.js';

function setGears(mode) {
  if (SET.gears === mode) return;
  SET.gears = mode;
  keep();
  toast(
    mode === 'manual'
      ? `Manual gear. ${keyLabel('gearUp')} upar, ${keyLabel('gearDn')} neeche.`
      : 'Automatic gear.',
    2000,
  );
}

function changeGear(way) {
  if (SET.gears === 'manual') game.gearRequest = way;
}

function moveCamera(way) {
  const [lowest, highest, step] = CAMERA_HEIGHT;
  SET.camHeight = +clamp(SET.camHeight + way * step, lowest, highest).toFixed(1);
  keep();
  toast(`Camera height ${SET.camHeight.toFixed(1)} m`, 900);
}

/** Work in any mode except photo mode. */
const ALWAYS = {
  controls: () => toggleKeyList(),
  fullscreen: toggleFullScreen,
  mic: toggleMic,
  radio: nextStation,
  song: nextSong,
};

function showView(view) {
  game.view = SET.view = view;
  keep();
  post.sp.cut = true;
  toast(`${VIEWS[view].name} camera`, 900);
}

function drinkChai(trip) {
  trip.cups--;
  trip.stats.chai++;
  trip.warm = clamp(trip.warm + 0.4);
  trip.fatigue = clamp(trip.fatigue - 0.12);
  trip.hunger = clamp(trip.hunger - 0.04);
  sound.pourChai();
  playAction('chai');
  toast(`Thermos ki garam chai. ${trip.cups} cup baqi`, 2000);
}

function eatSnack(trip) {
  trip.snacks--;
  trip.hunger = clamp(trip.hunger - 0.2);
  trip.fatigue = clamp(trip.fatigue - 0.04);
  playAction('snack');
  toast(`Mutthi bhar dry fruit. ${trip.snacks} baqi`, 1800);
}

function askForPetrol() {
  game.trip.fuel = 3;
  passHours(0.7);
  playAction('flag');
  toast('Truck wale ustad: "3 litre le lo bhai, paise rehne do!"');
  sound.horn(true);
}

/** Work only while riding and upright. */
const RIDING = {
  gearUp: () => changeGear(1),
  gearDn: () => changeGear(-1),
  gearMode: () => setGears(SET.gears === 'manual' ? 'auto' : 'manual'),
  gearAuto: () => setGears('auto'),
  gearManual: () => setGears('manual'),
  kick: () => attack('kick'),
  stick: () => attack('stick'),
  rope: toggleRope,
  camUp: () => moveCamera(1),
  camDown: () => moveCamera(-1),
  /** One key for whatever makes sense here. The prompt on screen says what it will do. */
  use() {
    if (firstHelp()) return;
    if (game.trip.v < 1 && slideHere()) return; // held down: you are moving rocks, see landslides.js
    if (game.stuck > 1) getUnstuck();
    else if (dropOff() || takeLift()) return;
    else if (game.place?.state === 'here') arriveAt(game.place.stop);
    else if (game.trip.fuel <= 0) askForPetrol();
  },
  chai: () => (game.trip.cups ? drinkChai(game.trip) : toast('Thermos khaali hai.', 1800)),
  snack: () => (game.trip.snacks ? eatSnack(game.trip) : toast('Dry fruit khatam.', 1800)),
  view: () => showView((game.view + 1) % VIEWS.length),
  refresh() {
    const { trip } = game;
    if (game.gesture) return;
    const hungry = trip.hunger > 0.35 && trip.hunger > 1 - trip.warm;
    if (trip.snacks && (hungry || !trip.cups)) return eatSnack(trip);
    if (trip.cups) return drinkChai(trip);
    toast('Chai aur dry fruit khatam. Dhabe se le lein.', 2200);
  },
  photo: () => togglePhotoMode(),
  horn() {
    if (game.cheats.jump && !(game.hop?.up > 0.05)) game.leap = true;
    game.hornTime = 0.22; // even a quick tap is heard
    playAction('horn');
  },
  camp() {
    if (!packed('tent')) return toast('Tent saath nahi. Sheher mein hotel dekhein.', 2200);
    const { s, d, v } = game.trip;
    if (Math.abs(d) < HALF || v > 2) return toast('Pehle sarak se utar ke ruk jao, phir tent lagega.', 2600);
    openStop({ name: 'Roadside camp', type: 'camp', s, park: { s, d } }, true);
  },
};

export function act(action) {
  if (action === 'map') return pause('map');
  if (game.mode === 'photo') {
    if (action === 'slide' || action === 'use') takePhoto();
    if (action === 'photo') togglePhotoMode();
    return;
  }
  ALWAYS[action]?.();
  if (game.mode !== 'ride' || game.breakdown) return;
  if (!game.crash) RIDING[action]?.();
  else if (action === 'use') getUnstuck();
}
