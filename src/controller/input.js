// Keyboard, mouse and gamepad
import { clamp } from '../model/world.js';
import { SET, actionOf, codes } from '../model/settings.js';
import { $, game, keys, orbit, pad } from '../model/state.js';
import { sound } from '../view/stage.js';
import { isLoading } from '../view/ui/hud.js';
import { act } from './actions.js';
import { menu, pause, resume } from './screens.js';
import { togglePhotoMode } from './photo.js';
import { leaveStop } from './stops.js';

// browsers only allow sound after the first click or key
for (const type of ['pointerdown', 'keydown'])
  addEventListener(type, () => {
    if (game && sound.context?.state === 'suspended') sound.context.resume();
  });

// ---------- keyboard
const heldCodes = new Set();
addEventListener('keydown', (event) => heldCodes.add(event.code), true);
addEventListener('keyup', (event) => heldCodes.delete(event.code), true);
addEventListener('blur', () => {
  heldCodes.clear();
  for (const action in keys) keys[action] = false;
});

addEventListener('keydown', (event) => {
  const { code } = event;
  if (event.repeat || event.metaKey || event.ctrlKey) return;
  if (!game || game.onHold || isLoading() || game.mode === 'title') return;
  const action = actionOf(code);
  if (game.mode === 'menu') {
    if (code === 'Escape' || action === 'map') resume();
    return;
  }
  if (code === 'Escape') return game.mode === 'photo' ? togglePhotoMode() : pause();
  // in the stop panel these keys work the buttons
  if (game.mode === 'stop' && ['Space', 'Enter', 'Tab'].includes(code)) return;
  if (!action) return;
  if (['Space', 'Enter', 'PageUp', 'PageDown'].includes(code) || /^(Arrow|F\d)/.test(code))
    event.preventDefault();
  keys[action] = true;
  act(action);
});
addEventListener('keyup', (event) => {
  const action = actionOf(event.code);
  if (action) keys[action] = codes(action).some((code) => code !== event.code && heldCodes.has(code));
});

// ---------- gear and camera buttons on screen
for (const button of document.querySelectorAll('#gears button, #keys button'))
  button.onpointerdown = (event) => {
    event.preventDefault(); // keep the keyboard on the ride
    if (game?.mode !== 'ride') return;
    if (button.dataset.act) act(button.dataset.act);
  };

// ---------- mouse
const MIN_PITCH = -0.35;
const MAX_PITCH = 1.1;
function turnCamera(yaw, pitch) {
  const sensitivity = SET.look / 100;
  orbit.yaw -= yaw * sensitivity;
  orbit.pitch = clamp(orbit.pitch + pitch * sensitivity * (SET.inv ? -1 : 1), MIN_PITCH, MAX_PITCH);
}
const view = $('#view');
view.onpointerdown = (event) => {
  orbit.drag = true;
  view.setPointerCapture(event.pointerId);
};
view.onpointermove = (event) => {
  if (!orbit.drag || game?.wheel) return;
  turnCamera(event.movementX * 0.005, event.movementY * 0.004);
  orbit.idle = 2.5;
};
view.onpointerup = () => (orbit.drag = false);
view.onwheel = (event) => {
  event.preventDefault();
  orbit.zoom = clamp(orbit.zoom * Math.exp(event.deltaY * 0.001), 0.45, 5);
};

// ---------- gamepad (standard layout: 0 A, 1 B, 2 X, 3 Y, 8 Back, 9 Start, 12-15 D-pad)
const RIDE_BUTTONS = {
  0: 'use',
  1: 'mic',
  2: 'horn',
  3: 'view',
  8: 'photo',
  12: 'map',
  14: 'refresh',
  13: 'stick',
  15: 'kick',
};
const MENU_BUTTONS = {
  0: 'ok',
  1: 'back',
  4: 'tabL',
  5: 'tabR',
  12: 'up',
  13: 'down',
  14: 'left',
  15: 'right',
};
const START = 9;
const deadZone = (v) => (Math.abs(v) < 0.14 ? 0 : (v - Math.sign(v) * 0.14) / 0.86);
let wasPressed = [];
let stickRepeat = 0;

function padInMenu(hit, stickY, dt) {
  for (const button in MENU_BUTTONS) if (hit(button)) menu.nav(MENU_BUTTONS[button]);
  stickRepeat -= dt;
  if (Math.abs(stickY) > 0.5 && stickRepeat < 0) {
    stickRepeat = 0.2;
    menu.nav(stickY > 0 ? 'down' : 'up');
  }
  if (hit(START)) menu.back();
}

function padAtStop(hit) {
  const buttons = [...$('#stop').querySelectorAll('button:not(:disabled)')];
  const index = buttons.indexOf(document.activeElement);
  const step = hit(13) ? 1 : hit(12) ? -1 : 0;
  if (step) buttons[(index + step + buttons.length) % buttons.length]?.focus();
  if (hit(0)) buttons[Math.max(index, 0)]?.click();
  if (hit(1) && !game.filling?.on) leaveStop();
  if (hit(START)) pause();
}

function padWhileRiding(hit, lookX, lookY, dt) {
  for (const button in RIDE_BUTTONS) if (hit(button)) act(RIDE_BUTTONS[button]);
  if (SET.gears === 'manual') {
    if (hit(5)) act('gearUp');
    if (hit(4)) act('gearDn');
  }
  if (hit(START)) game.mode === 'photo' ? togglePhotoMode() : pause();
  if (game.wheel || (!lookX && !lookY)) return;
  turnCamera(lookX * dt * 2.6, lookY * dt * 1.6);
  orbit.idle = 1.2;
}

export function pollGamepad(dt) {
  const device = [...(navigator.getGamepads?.() || [])].find((g) => g?.connected && g.mapping === 'standard');
  pad.on = !!device;
  if (!device) {
    Object.assign(pad, { go: 0, brake: 0, steer: 0, slide: false, boost: false, horn: false, wheel: false });
    return;
  }
  const pressed = device.buttons.map((button) => button.pressed);
  const hit = (i) => pressed[i] && !wasPressed[i];
  const manual = SET.gears === 'manual';
  const [stickX, stickY, lookX, lookY] = device.axes.map(deadZone);
  Object.assign(pad, {
    device,
    go: device.buttons[7].value,
    brake: device.buttons[6].value,
    steer: stickX,
    slide: !manual && pressed[4],
    boost: pressed[manual ? 11 : 5],
    horn: pressed[2],
    wheel: pressed[10],
    lookX,
    lookY,
  });
  if (menu.isOpen) padInMenu(hit, stickY, dt);
  else if (game.mode === 'menu') {
    if (hit(1) || hit(START) || hit(12)) resume();
  } else if (game.mode === 'stop') padAtStop(hit);
  else if (!game.onHold && game.mode !== 'title') padWhileRiding(hit, lookX, lookY, dt);
  wasPressed = pressed;
}

export function rumble(strength, duration = 120) {
  if (!SET.rumble || !pad.on) return;
  pad.device.vibrationActuator
    ?.playEffect?.('dual-rumble', {
      duration,
      strongMagnitude: strength,
      weakMagnitude: strength * 0.6,
    })
    .catch(() => {});
}
