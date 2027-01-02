// What riders send each other. Used by the browser and by the room server
export const ROOM_PATH = '/rooms';
export const MAX_RIDERS = 8;
export const MAX_VOICE = 700; // bytes in one packet of speech
/** What riders do to each other. The rider who is hit answers with 'felt', 'fell' or 'safe'. */
export const HITS = ['kick', 'stick', 'ram', 'felt', 'fell', 'safe', 'rope', 'cut']; // the last two: the tow rope
/** How hard a bike was rammed, in metres per second. 0 for everything else. */
export const cleanForce = (force) => (Number.isFinite(force) ? Math.min(Math.max(force, 0), 60) : 0);
export const STATUS = { ride: 0, stop: 1, menu: 2, away: 3, sleep: 4 };
const BIKE_KINDS = ['cg125', 'cd70', 'gs150', 'cb150', 'trk502', 'gsxr600', 'alto', 'revo', 'civic'];
const WEATHER = ['clear', 'fair', 'overcast', 'rain', 'storm', 'mist', 'snow', 'dust'];
const ROUTES = ['babusar', 'kkh'];
const NAME_LENGTH = 16;

// no 0, O, 1, I or L, so a code can be read out loud
const LETTERS = '23456789ABCDEFGHJKMNPQRSTUVWXYZ';
export const CODE_LENGTH = 5;
export const isCode = (code) =>
  typeof code === 'string' && code.length === CODE_LENGTH && [...code].every((c) => LETTERS.includes(c));
export const newCode = () =>
  [...crypto.getRandomValues(new Uint32Array(CODE_LENGTH))].map((n) => LETTERS[n % LETTERS.length]).join('');
/** Tidies what someone typed: "ab-c 2d" becomes "ABC2D". */
export const readCode = (text) =>
  [...text.toUpperCase()]
    .filter((c) => LETTERS.includes(c))
    .join('')
    .slice(0, CODE_LENGTH);

/** Names are shown to other players, so nothing that could be HTML gets through. */
export const cleanName = (name) =>
  String(name ?? '')
    .replace(/[<>&"'`\p{C}]/gu, '')
    .trim()
    .slice(0, NAME_LENGTH) || 'Rider';

export const cleanRider = (rider) => ({
  name: cleanName(typeof rider?.name === 'string' ? rider.name : ''),
  bike: BIKE_KINDS.includes(rider?.bike) ? rider.bike : BIKE_KINDS[0],
  tuned: rider?.tuned === true,
  tint: typeof rider?.tint === 'string' && /^#[0-9a-f]{6}$/i.test(rider.tint) ? rider.tint : '#a80f14',
  pack: Array.isArray(rider?.pack)
    ? rider.pack.filter((item) => typeof item === 'string' && /^[a-z]{1,12}$/.test(item)).slice(0, 8)
    : [],
});

/** The part of the plan that everyone in a room shares, or null when it makes no sense. */
export function cleanTrip(trip) {
  const { route, month, hour } = trip || {};
  if (!ROUTES.includes(route) || !Number.isInteger(month) || month < 0 || month > 11) return null;
  if (!Number.isFinite(hour) || hour < 0 || hour >= 24) return null;
  return { route, month, hour };
}

// ---------- one rider's state, sent many times a second as a plain list of numbers
/** These change smoothly, so the receiver may blend between two updates. */
export const SMOOTH = [
  's',
  'd',
  'v',
  'heading',
  'lean',
  'slip',
  'steer',
  'pitch',
  'heave',
  'accel',
  'brake',
  'rpm',
  'gestureTime',
  'crashTime',
];
/** These jump from one value to the next. */
const STEPPED = [
  'time', // the sender's own clock, in seconds
  'hour',
  'day',
  'status',
  'gear',
  'shiftTimer',
  'shiftWay',
  'lamp',
  'braking',
  'horn',
  'nitro',
  'footDown',
  'standing',
  'lookBack',
  'gesture',
  'crashSide', // 0 when upright
  'crashImpact',
];
const FIELDS = [...SMOOTH, ...STEPPED];

export const packState = (state) => FIELDS.map((field) => Math.round(+state[field] * 1e4) / 1e4);
export const unpackState = (list) => Object.fromEntries(FIELDS.map((field, i) => [field, list[i]]));
/** Far more than riding ever gives. Without it a changed game could send numbers that break the others' picture. */
const MOST = { s: 1e6, d: 5000, v: 300, rpm: 3e4, steer: 100, lean: 100, pitch: 100, heave: 1000, hour: 24 };
const MOST_OTHER = 1e7;
export const isState = (list) =>
  Array.isArray(list) &&
  list.length === FIELDS.length &&
  list.every((n, i) => Number.isFinite(n) && Math.abs(n) <= (MOST[FIELDS[i]] ?? MOST_OTHER));

// ---------- the world everyone shares, see src/controller/together.js
export function cleanWorld(world) {
  const { hour, day, turn, weather, mornings, station = 0, tuned = 0 } = world || {};
  const whole = [day, turn, mornings, station, tuned].every((n) => Number.isInteger(n) && n >= 0 && n < 1e6);
  if (!whole || !Number.isFinite(hour) || hour < 0 || hour >= 24 || !WEATHER.includes(weather)) return null;
  return { hour, day, turn, weather, mornings, station, tuned };
}

const RACE_STEPS = ['call', 'join', 'no', 'cancel', 'go', 'done'];
/** One step of a race, see src/controller/race.js. from, to: numbers of checkpoints. */
export function cleanRace(race) {
  const { id, from = 0, to = 0, at = 0, time = 0, order = [] } = race || {};
  const whole = (n, most) => Number.isInteger(n) && n >= 0 && n < most;
  if (!RACE_STEPS.includes(race?.do) || !whole(id, 1e9) || !whole(from, 100) || !whole(to, 100)) return null;
  if (!Number.isFinite(at) || !Number.isFinite(time) || time < 0 || time >= 36000) return null;
  if (!Array.isArray(order) || order.length > MAX_RIDERS || !order.every((n) => whole(n, 1e9))) return null;
  return { do: race.do, id, from, to, at, time, order };
}

/** How far a landslide has been cleared, 0 to 1. */
export function cleanSlide(slide) {
  const { id, clear, helping } = slide || {};
  if (!Number.isInteger(id) || id < 0 || id > 1e9 || !Number.isFinite(clear) || clear < 0 || clear > 1)
    return null;
  return { id, clear, helping: helping === true };
}

/** Vehicles travel as a flat list: the sender's time, then these numbers for each vehicle.
 *  fall: seconds since its rider was knocked off, negative to the left, 0 when riding. */
export const VEHICLE_FIELDS = ['key', 'claim', 'model', 'dir', 's', 'speed', 'aside', 'fall'];
const MAX_VEHICLES = 40;
export const isTraffic = (list) =>
  Array.isArray(list) &&
  list.length % VEHICLE_FIELDS.length === 1 &&
  list.length <= 1 + MAX_VEHICLES * VEHICLE_FIELDS.length &&
  list.every((n) => Number.isFinite(n) && Math.abs(n) < 1e15);
