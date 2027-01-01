// The quick wheel: hold its key, point at something with the mouse or the right stick, and let go
import { SET } from '../model/settings.js';
import { $, game, keys, pad } from '../model/state.js';
import { act } from './actions.js';

const icon = (path) => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${path}"/></svg>`;
/** Clockwise from the top. */
const ITEMS = [
  [
    'chai',
    'Chai',
    'M5 9h11v6a4 4 0 0 1-4 4H9a4 4 0 0 1-4-4zM16 11h2a2 2 0 0 1 0 5h-2M8 3v3M12 3v3',
    (t) => t.cups,
  ],
  ['radio', 'Radio', 'M4 9h16v11H4zM7 9l9-5M8 15h.1M13 13h4M13 16h4'],
  ['view', 'Camera', 'M3 8h4l2-3h6l2 3h4v11H3zM12 10a3.500 3.500 0 1 0 .1 0'],
  ['map', 'Map', 'M3 6l6-2 6 2 6-2v14l-6 2-6-2-6 2zM9 4v14M15 6v14'],
  ['camp', 'Tent', 'M3 20 12 4l9 16zM12 11l-4 9M12 11l4 9'],
  ['photo', 'Photo', 'M4 5h16v14H4zM4 16l5-5 4 4 3-3 4 4M15.500 9h.1'],
  ['gearMode', 'Gears', 'M6 5v14M12 5v14M18 5v7H6'],
  ['snack', 'Dry fruit', 'M5 11h14l-2 8H7zM8 11a4 4 0 0 1 8 0', (t) => t.snacks],
];
const STEP = 360 / ITEMS.length;
const DEAD = 24; // pixels the mouse moves before something is chosen
const point = { x: 0, y: 0 };
let chosen = -1;

const element = $('#wheel');
element.innerHTML =
  ITEMS.map(([, name, path], i) => {
    const angle = (i * STEP * Math.PI) / 180;
    return `<div style="left:${50 + Math.sin(angle) * 37}%;top:${50 - Math.cos(angle) * 37}%">${icon(path)}<small>${name}</small></div>`;
  }).join('') + '<b></b>';

addEventListener('pointermove', (event) => {
  if (!game?.wheel) return;
  const reach = Math.hypot((point.x += event.movementX), (point.y += event.movementY));
  if (reach > 90) for (const axis of ['x', 'y']) point[axis] *= 90 / reach; // turning back is quick
});

function show() {
  let [x, y] = [point.x, point.y];
  if (Math.hypot(pad.lookX || 0, pad.lookY || 0) > 0.4) [x, y] = [pad.lookX * 90, pad.lookY * 90];
  if (Math.hypot(x, y) > DEAD)
    chosen = Math.round((Math.atan2(x, -y) * 180) / Math.PI / STEP + ITEMS.length) % ITEMS.length;
  [...element.querySelectorAll('div')].forEach((item, i) => item.classList.toggle('on', i === chosen));
  const [, name, , count] = ITEMS[chosen] || [];
  element.querySelector('b').textContent = name ? name + (count ? ` ${count(game.trip)}` : '') : '';
}

/** Once per frame. Alone, time runs slowly while the wheel is open. */
export function updateWheel() {
  const held =
    game.mode === 'ride' && !game.crash && !game.intro && !game.breakdown && (keys.wheel || pad.wheel);
  if (held) {
    if (!game.wheel) Object.assign(point, { x: 0, y: 0 }, (chosen = -1));
    game.wheel = true;
    show();
  } else if (game.wheel) {
    game.wheel = false;
    if (game.mode === 'ride' && !game.crash && ITEMS[chosen]) act(ITEMS[chosen][0]);
  }
  element.hidden = !held || SET.hudm === 'off';
}

const SLOW = 0.3;
/** How fast time runs: slow under the wheel or with the cheat. With friends it never changes. */
export const timePace = () =>
  game.room || game.mode !== 'ride' ? 1 : (game.cheats.pace ?? 1) * (game.wheel ? SLOW : 1);
