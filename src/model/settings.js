// Player settings: one flat object kept in this browser, plus the rebindable control map
import { TEST } from './save.js';
const STORAGE_KEY = TEST + 'skardu-settings-v1';
/** lite: simpler surfaces, fewer details and no smoothed edges, for computers without a real graphics card. */
export const PRESET = {
  low: {
    res: 0.62,
    detail: 0.8,
    veg: 450,
    shadows: 1024,
    refl: 'off',
    bloom: 0,
    rays: false,
    blur: 0,
    lite: true,
  },
  medium: {
    res: 0.85,
    detail: 1.0,
    veg: 800,
    shadows: 2048,
    refl: 'low',
    bloom: 100,
    rays: true,
    blur: 60,
    lite: false,
  },
  high: {
    res: 1,
    detail: 1.25,
    veg: 1050,
    shadows: 2048,
    refl: 'high',
    bloom: 100,
    rays: true,
    blur: 80,
    lite: false,
  },
  ultra: {
    res: 1.3,
    detail: 1.6,
    veg: 1400,
    shadows: 4096,
    refl: 'ultra',
    bloom: 110,
    rays: true,
    blur: 100,
    lite: false,
  },
};
export const ACTIONS = {
  go: ['Throttle', 'KeyW', 'ArrowUp'],
  brake: ['Brake', 'KeyS', 'ArrowDown'],
  left: ['Steer left', 'KeyA', 'ArrowLeft'],
  right: ['Steer right', 'KeyD', 'ArrowRight'],
  slide: ['Rear brake slide', 'Space'],
  boost: ['Nitro', 'ShiftLeft', 'ShiftRight'],
  gearUp: ['Gear up', 'KeyI', 'BracketRight'],
  gearDn: ['Gear down', 'KeyO', 'BracketLeft'],
  gearMode: ['Manual / automatic gears', 'KeyQ'],
  kick: ['Kick the rider next to you', 'KeyF'],
  stick: ['Swing the stick at the rider next to you', 'KeyG'],
  use: ['Stop, get up, back to the road, move rocks, ask for petrol', 'KeyE', 'KeyX'],
  refresh: ['Chai or a snack', 'KeyR'],
  camp: ['Pitch the tent', 'KeyC'],
  horn: ['Horn', 'KeyH'],
  mic: ['Microphone on / off (with friends)', 'KeyT'],
  radio: ['Next radio station', 'KeyN'],
  song: ['Next song of your own', 'KeyJ'],
  wheel: ['Quick wheel (hold)', 'KeyZ'],
  rope: ['Tie or untie the tow rope to a friend', 'KeyY'],
  view: ['Next camera', 'KeyV'],
  camUp: ['Camera higher', 'Equal', 'PageUp'],
  camDown: ['Camera lower', 'Minus', 'PageDown'],
  back: ['Look back', 'KeyB'],
  photo: ['Photo mode', 'KeyP'],
  fullscreen: ['Full screen on / off', 'Enter'],
  controls: ['Show / hide the key list', 'Slash'],
  map: ['Trip map', 'KeyM'],
};
const DEFAULTS = {
  preset: 'high',
  ...PRESET.high,
  auto: true,
  picked: false, // the rider chose the quality
  grain: 50,
  fov: 60,
  bright: 100,
  musicOn: true,
  effectsOn: true,
  master: 80,
  music: 60,
  engine: 100,
  amb: 100,
  fx: 100,
  voices: true,
  friends: 100,
  phone: true,
  station: 0,
  ownSongs: false, // the radio plays the rider's own files, see controller/radio.js
  fight: true,
  bgmute: true,
  steer: 100,
  look: 100,
  inv: false,
  rumble: true,
  diff: 'normal',
  steering: 'direct',
  gears: 'manual',
  punct: true,
  traffic: 100,
  shake: 100,
  camHeight: 3,
  view: 0,
  recentre: true,
  units: 'km',
  hudm: 'full',
  mini: true,
  north: false,
  hints: true,
  hudz: 100,
  keys: {},
};
export const SET = {
  ...DEFAULTS,
  ...(() => {
    try {
      return JSON.parse(localStorage.getItem(STORAGE_KEY)) || {};
    } catch {
      return {};
    }
  })(),
};
if (PRESET[SET.preset]) Object.assign(SET, PRESET[SET.preset]); // presets change between versions
// older versions could help with the steering
if (SET.steering !== 'real') SET.steering = 'direct';
delete SET.helpChosen;
delete SET.cruiseOn;
// older versions started with automatic gears
if (!SET.manualFirst) Object.assign(SET, { gears: 'manual', manualFirst: true });
// older versions had a single mute switch
if (SET.muted) SET.musicOn = SET.effectsOn = false;
delete SET.muted;
// older versions had seven cameras, number 5 looked through the rider's eyes
if (!SET.twoCameras) Object.assign(SET, { view: SET.view === 5 ? 1 : 0, twoCameras: true });
export const keep = () => {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(SET));
  } catch {
    /* storage full: settings last for this visit */
  }
};
export const resetTab = (ids) => {
  for (const id of ids) SET[id] = structuredClone(DEFAULTS[id]);
  keep();
};
export const codes = (action) => SET.keys[action] || ACTIONS[action].slice(1);
let look = {};
export const rebind = () => {
  look = {};
  for (const action in ACTIONS) for (const c of codes(action)) look[c] = action;
};
rebind();
export const actionOf = (code) => look[code];
export function bind(action, code) {
  for (const other in ACTIONS)
    if (other !== action && codes(other).includes(code))
      SET.keys[other] = codes(other).filter((c) => c !== code);
  SET.keys[action] = [code];
  rebind();
  keep();
}
export const keyName = (c) =>
  c
    ? c
        .replace(/^Key|^Digit/, '')
        .replace('ShiftLeft', 'L Shift')
        .replace('ShiftRight', 'R Shift')
        .replace(/^Arrow(.*)/, (_, digit) => ({ Up: '↑', Down: '↓', Left: '←', Right: '→' })[digit])
        .replace('ControlLeft', 'L Ctrl')
        .replace('AltLeft', 'L Alt')
        .replace('BracketRight', ']')
        .replace('BracketLeft', '[')
        .replace('Slash', '/')
        .replace('Equal', '+')
        .replace('Minus', '-')
    : 'Not set';
export const HARD = { easy: 0.5, normal: 1, hard: 1.7 };
/** Lowest, highest and step, in metres above the road. */
export const CAMERA_HEIGHT = [1.4, 6, 0.2];
const percent = (value) => value + '%';
// [id, label, type, options/range, what it does]
export const TABS = {
  Graphics: [
    [
      'preset',
      'Quality preset',
      'sel',
      { low: 'Low', medium: 'Medium', high: 'High', ultra: 'Ultra', custom: 'Custom' },
      'Sets everything below in one go. Start lower if the ride stutters.',
    ],
    [
      'res',
      'Resolution',
      'rng',
      [0.5, 1.5, 0.05, (value) => percent(Math.round(value * 100))],
      'Sharpness of the picture. The biggest effect on speed.',
    ],
    [
      'auto',
      'Automatic quality',
      'tog',
      0,
      'Lowers the resolution by itself when the frame rate drops, and the preset unless you chose one.',
    ],
    [
      'detail',
      'Mountain detail',
      'rng',
      [0.6, 2, 0.1, (value) => percent(Math.round(value * 80))],
      'How finely distant mountains are drawn.',
    ],
    [
      'veg',
      'Trees and grass',
      'rng',
      [400, 1600, 50, (value) => value + ' m'],
      'How far away trees, rocks and grass appear.',
    ],
    [
      'shadows',
      'Shadows',
      'sel',
      { 0: 'Off', 1024: 'Low', 2048: 'High', 4096: 'Ultra' },
      'Sharpness of nearby shadows.',
    ],
    [
      'refl',
      'Reflections',
      'sel',
      { off: 'Off', low: 'Low', high: 'High', ultra: 'Ultra' },
      'Mirrors the world in wet roads, lakes and rivers.',
    ],
    ['rays', 'Sun rays', 'tog', 0, 'Light shafts when the sun is near a ridge or trees.'],
    ['bloom', 'Glow', 'rng', [0, 200, 10, percent], 'Glow around neon signs, headlights and the sun.'],
    [
      'blur',
      'Motion blur',
      'rng',
      [0, 150, 10, percent],
      'Blurs the roadside at speed. The bike stays sharp.',
    ],
    ['grain', 'Film grain', 'rng', [0, 150, 10, percent], 'Fine grit over the picture.'],
    ['fov', 'Field of view', 'rng', [50, 85, 1, (value) => value + '°'], 'How wide the camera sees.'],
    ['bright', 'Brightness', 'rng', [60, 160, 5, percent], 'Raise it if nights are too dark.'],
  ],
  Audio: [
    [
      'musicOn',
      'Radio',
      'tog',
      0,
      'Three quiet stations and your own songs. In a room everyone hears the same station at the same moment.',
    ],
    ['effectsOn', 'Sound effects', 'tog', 0, 'Engine, wind, rain, river, birds, horns and menu sounds.'],
    ['master', 'Master volume', 'rng', [0, 100, 5, percent], 'Everything at once.'],
    ['music', 'Music volume', 'rng', [0, 100, 5, percent], 'How loud the music is.'],
    ['engine', 'Engine', 'rng', [0, 150, 5, percent], 'Your bike.'],
    ['amb', 'Wind, rain, river and birds', 'rng', [0, 150, 5, percent], 'The world around you.'],
    ['fx', 'Horns and effects', 'rng', [0, 150, 5, percent], 'Horns, thunder, passing trucks and menus.'],
    ['friends', 'Friends talking', 'rng', [0, 200, 5, percent], 'How loud your friends are in voice chat.'],
    [
      'phone',
      'Phone calls',
      'tog',
      0,
      'Voices fade with distance. With this on, friends far away call you by phone.',
    ],
    ['bgmute', 'Mute in background', 'tog', 0, 'Silence when you switch to another tab.'],
  ],
  Controls: [
    [
      'steer',
      'Steering sensitivity',
      'rng',
      [50, 160, 5, percent],
      'How quickly the bike moves across the road.',
    ],
    ['look', 'Camera sensitivity', 'rng', [30, 250, 10, percent], 'Mouse drag and right stick speed.'],
    ['inv', 'Invert camera up / down', 'tog', 0, 'Flips vertical camera movement.'],
    ['rumble', 'Gamepad vibration', 'tog', 0, 'Feel bumps, rough road and near misses.'],
    ...Object.entries(ACTIONS).map(([action, value]) => [
      action,
      value[0],
      'key',
      0,
      'Select it, then press the new key. Esc cancels.',
    ]),
  ],
  Gameplay: [
    [
      'diff',
      'Difficulty',
      'sel',
      { easy: 'Relaxed', normal: 'Normal', hard: 'Real' },
      'How fast hunger, fatigue, cold and petrol use build up.',
    ],
    [
      'steering',
      'Steering',
      'sel',
      { direct: 'Direct', real: 'Real lean' },
      'Only your keys steer. Direct: they turn the bike. Real lean: they lean it, which is harder.',
    ],
    [
      'gears',
      'Gearbox',
      'sel',
      { auto: 'Automatic', manual: 'Manual' },
      'Manual lets you change gear yourself, with real CG 125 ratios. The buttons on the ride screen and key Q switch too.',
    ],
    [
      'fight',
      'Fighting',
      'tog',
      0,
      'Kick, stick and ramming. While this is off you cannot hit anyone, and friends ride through you.',
    ],
    [
      'punct',
      'Punctures',
      'tog',
      0,
      'Now and then a tyre goes flat. Fix it yourself, call a mechanic or a tow truck.',
    ],
    [
      'traffic',
      'Traffic',
      'rng',
      [0, 120, 10, (value) => (value ? percent(value) : 'Empty road')],
      'Cars, bikes, trucks and vans near you. Fewer in the mountains.',
    ],
    ['shake', 'Camera shake', 'rng', [0, 150, 10, percent], 'Engine and road vibration in the camera.'],
    [
      'camHeight',
      'Camera height',
      'rng',
      [...CAMERA_HEIGHT, (value) => (+value).toFixed(1) + ' m'],
      'How high the normal camera sits. Keys + and - change it while riding.',
    ],
    ['recentre', 'Camera returns behind bike', 'tog', 0, 'Off keeps the angle you dragged to.'],
    ['units', 'Units', 'sel', { km: 'Kilometres', mi: 'Miles' }, 'Speed and distance.'],
  ],
  Display: [
    [
      'hudm',
      'HUD',
      'sel',
      { full: 'Full', min: 'Minimal', off: 'Off' },
      'Minimal keeps only speed and your meters.',
    ],
    ['mini', 'Minimap', 'tog', 0, 'The round map under the clock.'],
    ['north', 'Minimap points north', 'tog', 0, 'Off turns the map with your bike.'],
    ['hudz', 'HUD size', 'rng', [80, 150, 5, percent], 'Makes all on-screen text larger or smaller.'],
    ['hints', 'Control hints', 'tog', 0, 'Shows the main keys at the left side when a ride starts.'],
    [
      'full',
      'Full screen',
      'act',
      0,
      'Fill the whole display. Enter does the same while riding, Esc leaves it.',
    ],
  ],
};
export const PAD = [
  ['Left stick', 'Steer'],
  ['RT / LT', 'Throttle / brake'],
  ['Right stick', 'Look around'],
  ['A', 'Stop, get up, back to the road'],
  ['B', 'Microphone on / off'],
  ['X', 'Horn'],
  ['Y', 'Change camera'],
  ['RB / LB', 'Nitro / rear brake slide'],
  ['RB / LB, manual gears', 'Gear up / down'],
  ['Right stick press', 'Nitro with manual gears'],
  ['D-pad up', 'Map'],
  ['D-pad left', 'Chai or a snack'],
  ['D-pad right / down', 'Kick / stick at a friend'],
  ['Back', 'Photo mode'],
  ['Start', 'Menu'],
];
