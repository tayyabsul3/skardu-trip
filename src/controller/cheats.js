// Cheat codes, typed while riding. The codes are in model/cheats.js
import { clamp, LANE } from '../model/world.js';
import { CHEATS, codeReader } from '../model/cheats.js';
import { game, now } from '../model/state.js';
import { applySettings, post, sound } from '../view/stage.js';
import { isLoading, toast } from '../view/ui/hud.js';
import { isRacing } from './race.js';
import { fadeThrough, skipTo } from './time.js';

const read = codeReader();

const EFFECTS = {
  LABALAB: () => (game.trip.fuel = game.bikeSpec.tank),
  JAADUICHAI: () => Object.assign(game.trip, { warm: 1, hunger: 0, fatigue: 0 }),
  LAKHPATI: () => (game.trip.cash += 100000),
  JALDIPOHNCHO: toNextTown,
  SABBAND: () => (game.cheats = {}),
};

function toNextTown() {
  const { road, world } = game;
  fadeThrough(() => {
    const { trip, motion } = game;
    const town = road.stops.find((stop) => stop.type === 'town' && stop.s > trip.s + 150);
    Object.assign(trip, { s: clamp((town?.s ?? world.len) - 60, 40, world.len - 160), d: -LANE, v: 0 });
    Object.assign(motion, { heading: 0, slip: 0, lean: 0, leanRate: 0 });
    game.crash = null;
    game.cameraCut = post.sp.cut = true;
  });
}

export function cheat(code) {
  const { text, name, flag, hour, weather, alone } = CHEATS[code];
  if (alone && game.room) return toast('Ye cheat doston ke saath nahi chalta.', 2500);
  if (isRacing()) return toast('Race mein cheat nahi!', 2500);
  let isOn = true;
  if (flag) {
    const [field, value] = flag;
    isOn = game.cheats[field] === undefined;
    if (isOn) game.cheats[field] = value;
    else delete game.cheats[field];
  }
  if (hour !== undefined) skipTo(hour);
  if (weather) game.weather.set(weather, true);
  EFFECTS[code]?.();
  applySettings('traffic');
  game.trip.stats.cheats = (game.trip.stats.cheats || 0) + 1;
  sound.menuTick();
  toast(isOn ? `Cheat: ${text}` : `Cheat band: ${name}`, 3000);
}

// before the riding keys: once it is clear that you type a code, its letters no longer kick, brake or open the map
addEventListener(
  'keydown',
  (event) => {
    if (event.metaKey || event.ctrlKey || event.altKey || event.repeat || !/^[a-z]$/i.test(event.key)) return;
    if (!game || game.onHold || isLoading() || game.mode !== 'ride') return;
    const { code, typing } = read(event.key, now());
    if (typing) event.stopImmediatePropagation();
    if (code) cheat(code);
  },
  true,
);
