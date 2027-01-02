// Title screen, pause menu, trip map and trip planner
import { track } from '../analytics.js';
import { endLoading } from '../view/ui/loading.js';
import { Menu } from '../view/ui/menu.js';
import { planner } from '../view/ui/planner.js';
import { closeGarage, openGarage } from '../view/ui/garage.js';
import { rememberRide } from '../view/ui/ridePicker.js';
import { cannotChange, changeRide } from './changeRide.js';
import { saves } from '../model/save.js';
import { hush } from '../view/audio/voices.js';
import { $, game, keys, now, orbit, query } from '../model/state.js';
import { applySettings, camera, post, sound } from '../view/stage.js';
import { render } from '../view/render.js';
import { endIntro, playIntro } from '../view/intro.js';
import { formatDistance, isLoading, showKeyHints, showLoading, toast, whereAmI } from '../view/ui/hud.js';
import { autosave, makeSave, takeThumbnail } from './saving.js';
import { songsPage } from './radio.js';
import { togglePhotoMode } from './photo.js';
import { drawStopPanel } from './stops.js';
import { copyInvite, leaveRoom, rejoinRoom, roomSummary } from './friends.js';
import { lookAtRoom } from '../net/room.js';

export const frameClock = { last: 0 };
const restartClock = () => (frameClock.last = now());

export function fail(error) {
  console.error(error);
  track('load failed', { message: String(error.message).slice(0, 200) });
  window.skarduStop('The game could not start.', String(error.message)); // see public/start.js
}

/** From loading or the main menu into the saddle. film: 'new' for the whole opening, 'back' for a short one. */
export function startRiding(message, film = 'back') {
  game.mode = 'ride';
  game.ride = { since: now(), from: game.here.km };
  const { route, bike, room: code } = game.plan;
  track('ride started', { route, bike, continued: film === 'back', friends: !!code });
  game.cameraCut = true;
  game.fade = 1;
  Object.assign(orbit, { yaw: 0, pitch: 0, zoom: 1 });
  camera.clearViewOffset();
  post.sp.cut = true;
  menu.close();
  $('#hud').hidden = false;
  restartClock();
  rejoinRoom();
  const ready = () => {
    showKeyHints();
    toast(message, 6000);
  };
  if (query.has('km') && !query.has('intro')) return ready(); // test links start at once
  const left = game.world.r.km.at(-1) - game.here.km;
  playIntro(
    film,
    { title: game.trip.s < 1000 ? 'Pindi' : whereAmI(), line: `Skardu ${formatDistance(left)}` },
    ready,
  );
}

export function pause(view = 'menu') {
  endIntro();
  if (!game || game.mode === 'title' || !$('#card').hidden) return;
  if (game.mode !== 'menu') {
    if (game.mode === 'photo') togglePhotoMode();
    game.modeBeforeMenu = game.mode;
    game.afterRender = null;
    $('#stop').hidden = true;
    for (const action in keys) keys[action] = false;
    render(1e-4);
    takeThumbnail();
    autosave();
    game.mode = 'menu';
    hush();
  }
  if (view === 'map') {
    menu.close();
    game.map.open($('#map'), { id: game.id, p: game.here }, resume);
    return;
  }
  $('#map').hidden = true;
  menu.open('pause');
}

/** The page where you take another bike or car. */
function chooseVehicle() {
  menu.close();
  const back = () => {
    applySettings('ride'); // the showroom drew over the picture behind the menu
    menu.open('pause');
  };
  const take = (choice) => {
    if (cannotChange()) return back(); // in a room things go on while you choose
    const name = changeRide(choice);
    rememberRide(choice);
    resume();
    toast(`Ab ${name} aap ki. Chalo!`, 3500);
  };
  openGarage(game.plan, take, back);
}

export function resume() {
  closeGarage();
  menu.close();
  $('#map').hidden = true;
  game.mode = game.modeBeforeMenu;
  restartClock();
  if (game.mode === 'stop' && game.stop) drawStopPanel();
}

/** Set when this build stands on a host without a room server, see tools/site.mjs: rides with friends are there. */
export const FRIENDS_SITE = import.meta.env.VITE_FRIENDS_SITE || '';
export function goToFriends(code) {
  location.href = FRIENDS_SITE + (code ? `?room=${encodeURIComponent(code)}` : '?friends');
}

/** friends: { code } to plan a ride with others. The code is empty when starting a new room. */
export function planTrip(friends) {
  menu.close();
  game.onHold = true;
  const start = (plan, create) => saves.load({ o: plan, fresh: true, create });
  const back = () => {
    game.onHold = false;
    restartClock();
    menu.open('title');
  };
  // the map files are usually here already, so the loading screen only shows when they are not
  const slow = setTimeout(() => showLoading('Unfolding the map…', 0.5), 200);
  planner($('#plan'), start, back, friends && { ...friends, look: lookAtRoom })
    .then(() => {
      clearTimeout(slow);
      endLoading();
    })
    .catch((error) => {
      clearTimeout(slow);
      fail(error);
    });
}

function continueTrip() {
  const save = saves.auto();
  if (!save) return;
  if (game.isLastRide) startRiding('Chalo, phir se sarak par.');
  else saves.load(save);
}

function quitToTitle() {
  autosave();
  const testing = query.has('km') || query.has('test');
  location.href = location.pathname + (testing ? '?test' : '');
}

export const menu = new Menu($('#menu'), {
  tick: () => sound.menuTick(),
  auto: () => saves.auto(),
  any: () => saves.any(),
  id: () => game?.id,
  make: () => makeSave(),
  where: () => `${$('#place b').textContent}, ${formatDistance(game.here.km)} done`,
  busy: () => !$('#map').hidden || !$('#garage').hidden || isLoading(),
  ride: () => cannotChange() || `You have the ${game.bikeSpec.name}`,
  cannotChange,
  vehicle: chooseVehicle,
  apply: applySettings,
  resume,
  map: () => pause('map'),
  quit: quitToTitle,
  new: () => planTrip(),
  friends: () => (FRIENDS_SITE ? goToFriends() : planTrip({ code: '' })),
  songs: songsPage,
  room: () => game?.room?.code,
  roomSummary,
  invite: copyInvite,
  leaveRoom,
  continue: continueTrip,
});

/** Redraw the settings page after a value was changed from outside the menu. */
export const refreshMenu = () => menu.refresh();
