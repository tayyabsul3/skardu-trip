// Landslides that block the road: wait for the loader, get off and help, or squeeze past on the low side
import { clamp, noise } from '../model/world.js';
import { REACH, rocksLeft, slideDay, slidesOf } from '../model/slides.js';
import { $, SCALE, game, keys, now } from '../model/state.js';
import { SlideView } from '../view/world/slideView.js';
import { scene, sound } from '../view/stage.js';
import { keyLabel, toast } from '../view/ui/hud.js';

const SEEN = 700; // metres
const WARNED = 260;
const WORK_FROM = 170; // the loader starts when someone waits this close
const LOADER = 1 / 170; // share of the slide per second
const HELPER = 1 / 75;
const TELL_EVERY = 0.5;

/** A slide in reach of your hands, or null. */
export const slideHere = () =>
  game.slides?.list.find((slide) => slide.clear < 1 && Math.abs(slide.s - game.trip.s) < REACH + 3) || null;
const isHelping = () => game.mode === 'ride' && !game.crash && game.trip.v < 1 && !!keys.use && !!slideHere();

function newDay() {
  const { world, road, trip } = game;
  const day = slideDay(trip.day);
  for (const slide of game.slides?.list || []) slide.view?.remove();
  trip.cleared = Object.fromEntries(
    Object.entries(trip.cleared || {}).filter(([id]) => Math.floor(id / 1000) === day),
  );
  const list = slidesOf(world, road.stops, day).map((slide) => ({
    ...slide,
    clear: trip.cleared[slide.id] ?? 0,
    helpers: new Map(), // rider id -> when they last said they are helping
  }));
  // nothing falls on a road where someone is already riding
  if (game.slides) for (const slide of list) if (Math.abs(slide.s - trip.s) < 400) slide.clear = 1;
  game.slides = { day, list, sinceTold: 0 };
}

/** News from a friend: how far this slide has been cleared, and whether they are lifting rocks. */
export function hearSlide(rider, { id, clear, helping }) {
  const slide = game?.slides?.list.find((entry) => entry.id === id);
  if (!slide) return;
  slide.clear = Math.max(slide.clear, clear);
  if (helping) slide.helpers.set(rider.id, now());
  else slide.helpers.delete(rider.id);
  game.trip.cleared[id] = slide.clear;
}

/** For a friend who has just arrived: which slides of today are open already. */
export function tellCleared(room) {
  for (const [id, clear] of Object.entries(game?.trip.cleared || {}))
    room.send({ t: 'slide', slide: { id: +id, clear, helping: false } });
}

function work(slide, dt, helping) {
  const { room, slides, trip } = game;
  const before = rocksLeft(slide).length;
  const friends = [...slide.helpers.values()].filter((when) => now() - when < 1.6).length;
  slide.clear = clamp(slide.clear + dt * (LOADER + HELPER * (friends + (helping ? 1 : 0))));
  trip.cleared[slide.id] = slide.clear;
  if (rocksLeft(slide).length < before) sound.thump(helping ? 0.5 : 0.25);
  if (slide.clear >= 1) toast('Raasta khul gaya! Loader wale ustad ko salam.', 3500);
  slides.sinceTold += dt;
  if (!room?.online || (slides.sinceTold < TELL_EVERY && slide.clear < 1)) return;
  slides.sinceTold = 0;
  room.send({ t: 'slide', slide: { id: slide.id, clear: slide.clear, helping } });
}

function showProgress(slide) {
  const bar = $('#clearing');
  const shown = !!slide && slide.clear > 0 && game.mode === 'ride';
  bar.hidden = !shown;
  if (shown) $('#clearing i').style.width = slide.clear * 100 + '%';
}

/** Loose mud and gravel: it slows you down and shakes the bike. */
function rideOverMud(slide, dt) {
  const { trip, motion } = game;
  const depth = 1 - slide.clear;
  if (game.mode !== 'ride' || Math.abs(slide.s - trip.s) > REACH || depth < 0.05) return;
  if (trip.v > 4) trip.v -= (trip.v - 4) * dt * 1.6 * depth;
  motion.heaveRate += noise(trip.s * 1.7, trip.d) * depth * Math.min(trip.v, 8) * dt * 7;
}

const WARNING = { from: 480, slow: 1.9, fast: 0.65 }; // metres, and seconds between two rumbles
const DUST = [0.5, 0.42, 0.32];
/** Before you see it you feel it: the ground rumbles, dust hangs over the spot and a sign beats faster and faster. */
function foretell(slide, dt) {
  const sign = $('#danger');
  const shown = !!slide && game.mode === 'ride' && !game.intro;
  sign.hidden = !shown;
  if (!shown) return;
  const { trip, smoke, world } = game;
  const distance = slide.s - trip.s;
  const close = clamp(1 - distance / WARNING.from);
  sign.querySelector('span').textContent = `${Math.round((distance * SCALE) / 50) * 50} m`;
  if (Math.random() < dt * 5) {
    const spot = world.at(slide.s + (Math.random() - 0.5) * 16, slide.up * (5 + Math.random() * 9), {});
    smoke.emit(spot.x, spot.y + 1, spot.z, 0.3, 1.5, 0.3, 7, 6, 0.45, DUST);
  }
  game.untilRumble = (game.untilRumble ?? 0) - dt;
  if (game.untilRumble > 0) return;
  game.untilRumble = WARNING.slow + (WARNING.fast - WARNING.slow) * close;
  sign.classList.remove('beat');
  void sign.offsetWidth; // restarts the animation
  sign.classList.add('beat');
  if (trip.v < 2) return; // you have seen it
  sound.thump(0.1 + close * 0.35);
  game.trauma = Math.max(game.trauma || 0, 0.12 + close * 0.22);
}

/** Once per frame, in every mode except the title. */
export function updateLandslides(dt) {
  const { trip, traffic, road, world } = game;
  if (game.mode === 'title') return;
  if (game.slides?.day !== slideDay(trip.day)) newDay();
  const { list } = game.slides;
  traffic.blocks = list.filter((slide) => slide.clear < 1);
  let closest = null;
  let coming = null;
  for (const slide of list) {
    const distance = Math.abs(slide.s - trip.s);
    if (distance < SEEN && (slide.clear < 1 || slide.view)) {
      slide.view ||= new SlideView(slide, world, road, scene);
      slide.view.update(dt, slide.clear);
    } else if (slide.view) {
      slide.view.remove();
      slide.view = null;
    }
    if (slide.clear >= 1) continue;
    if (slide.s > trip.s && distance < WARNING.from && distance > REACH) coming = slide;
    if (distance < WORK_FROM) {
      work(slide, dt, isHelping());
      rideOverMud(slide, dt);
      closest = slide;
    }
    if (distance < WARNED && !slide.warned) {
      slide.warned = true;
      toast(
        `Aage landslide hai! Ruko, ya ${keyLabel('use')} dabaye rakh ke pathar hatao, ya kinare se niklo.`,
        5500,
      );
    }
  }
  showProgress(closest);
  foretell(coming, dt);
}

/** For the bike: the rocks near this spot. */
export function* rocksNear(s) {
  for (const slide of game.slides?.list || []) {
    if (slide.clear >= 1 || Math.abs(slide.s - s) > 24) continue;
    yield* rocksLeft(slide);
    if (slide.view) yield slide.view.loader;
  }
}
