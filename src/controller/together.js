// One world for everyone in a room: the same clock, weather, nights and traffic.
// The leader is whoever has been in the room longest and has the game open. Their clock counts for all.
// Weather may be changed by anyone. Every rider drives the traffic they met first and shows it to the others.
import { SET } from '../model/settings.js';
import { STATUS } from '../net/protocol.js';
import { game, now } from '../model/state.js';
import { friendStates } from './friends.js';
import { finishSleep } from './stops.js';
import { addHours, fadeThrough, hoursUntil, runClock } from './time.js';

const WORLD_INTERVAL = 1;
const TRAFFIC_INTERVAL = 0.2;
const SILENT = 4; // seconds without news before a friend no longer counts
const SNAP_HOURS = 0.1; // a bigger clock difference is corrected at once
const CLOCK_HOLD = 3; // seconds after waking up in which the clocks may disagree

const lastState = (rider) => rider.states.at(-1);
const isPresent = (rider) =>
  rider.states.length > 0 && lastState(rider).status !== STATUS.away && now() - rider.heard < SILENT;
const presentFriends = () => [...game.room.riders.values()].filter(isPresent);

function leaderId() {
  const ids = presentFriends().map((rider) => rider.id);
  if (!document.hidden) ids.push(game.room.id);
  return Math.min(...ids);
}
const amLeading = () => leaderId() === game.room.id;

/** What this player knows about the shared world. Kept on the room, so it survives a lost connection. */
const sharedOf = (room) =>
  (room.shared ||= {
    turn: -1, // counts weather changes, the highest one is right. -1 means nothing heard yet
    weather: null,
    mornings: null, // counts nights slept together
    station: 0,
    tuned: -1, // counts changes of the radio station, the highest one is right
    holdClock: 0,
    sinceWorld: 0,
    sinceTraffic: 0,
  });

// ---------- clock, weather and nights
function sendWorld() {
  const { room, trip } = game;
  const { turn, weather, mornings, station, tuned } = sharedOf(room);
  sharedOf(room).sinceWorld = 0;
  room.send({
    t: 'world',
    world: {
      ...{ hour: trip.hour, day: trip.day, turn: Math.max(0, turn), weather, mornings: mornings ?? 0 },
      ...{ station, tuned: Math.max(0, tuned) },
    },
  });
}

/** The radio station of the room, or null while nobody has said. */
export const stationInRoom = () => (sharedOf(game.room).tuned < 0 ? null : sharedOf(game.room).station);
export function tuneRoom(station) {
  const shared = sharedOf(game.room);
  Object.assign(shared, { station, tuned: shared.tuned + 1 });
  if (shared.weather) sendWorld();
}

function followClock({ hour, day }) {
  const { trip, weather } = game;
  const behind = (day - trip.day) * 24 + hour - trip.hour;
  if (Math.abs(behind) < SNAP_HOURS) return addHours(behind * 0.5);
  Object.assign(trip, { hour, day });
  weather.envT = 0;
}

function wakeUp() {
  const { room, sleeping } = game;
  const shared = sharedOf(room);
  shared.holdClock = now() + CLOCK_HOLD;
  game.sleeping = null;
  fadeThrough(() => {
    const { trip, weather, world, here } = game;
    addHours(hoursUntil(6));
    if (amLeading()) weather.set(weather.pick(world.arid(here.x, here.z), here.el, trip.month), true);
    weather.envT = 0;
    if (sleeping) finishSleep();
  });
}

function applyWorld(room, world, rider) {
  const shared = sharedOf(room);
  const leads = rider.id === leaderId();
  const newer = world.turn > shared.turn || (world.turn === shared.turn && leads);
  if (newer && world.weather !== shared.weather) {
    game.weather.set(world.weather, shared.turn < 0 || now() < shared.holdClock);
    shared.weather = world.weather;
  }
  if (newer) shared.turn = world.turn;
  if (world.tuned > shared.tuned || (world.tuned === shared.tuned && leads))
    Object.assign(shared, { station: world.station, tuned: world.tuned });

  if (shared.mornings === null) shared.mornings = world.mornings;
  else if (world.mornings > shared.mornings) {
    shared.mornings = world.mornings;
    return wakeUp();
  }
  if (leads && now() > shared.holdClock) followClock(world);
}

/** Runs even while this tab is hidden, so the player comes back to the right time. */
export function receiveWorld(room, world, rider) {
  if (game?.room === room) applyWorld(room, world, rider);
  else room.earlyWorld = [world, rider]; // still loading
}

function shareWorld(dt) {
  const { room, weather } = game;
  const shared = sharedOf(room);
  if (room.earlyWorld) {
    applyWorld(room, ...room.earlyWorld);
    room.earlyWorld = null;
  }
  const leading = amLeading();
  weather.auto = leading && !weather.fixed;
  shared.sinceWorld += dt;
  if (shared.turn < 0 && !leading) return; // wait for the first news
  if (leading) shared.mornings ??= 0;
  if (leading && shared.tuned < 0) Object.assign(shared, { station: SET.station, tuned: 0 });
  if (weather.kind !== shared.weather) {
    shared.weather = weather.kind;
    shared.turn++;
    sendWorld();
  }
  if (!leading) return;
  const allAsleep = game.sleeping && !awakeFriends().length;
  if (allAsleep) shared.mornings++;
  if (allAsleep || shared.sinceWorld > WORLD_INTERVAL) sendWorld();
  if (allAsleep) wakeUp();
}

/** Names of the friends everyone is waiting for before the night can pass. */
export const awakeFriends = () =>
  presentFriends()
    .filter((rider) => lastState(rider).status !== STATUS.sleep)
    .map((rider) => rider.name);

// ---------- traffic
export function receiveTraffic(room, list, rider) {
  if (game?.room !== room) return;
  const [time, ...vehicles] = list;
  game.traffic.receive(rider.id, vehicles, Math.min(Math.max(0, now() - rider.offset - time), 0.5));
}

function shareTraffic(dt) {
  const { room, traffic, trip } = game;
  const shared = sharedOf(room);
  const friends = friendStates().filter(({ rider }) => isPresent(rider));
  Object.assign(traffic, { shared: true, myId: room.id });
  traffic.others = friends.map(({ state }) => ({
    ...{ s: state.s, d: state.d, v: state.v },
    down: state.crashSide !== 0,
  }));
  // whoever is nearest takes over the vehicles of a rider who left
  traffic.adoptOrphans(
    (id) => friends.some(({ rider }) => rider.id === id),
    (s) => traffic.others.every((other) => Math.abs(other.s - s) >= Math.abs(trip.s - s)),
  );
  shared.sinceTraffic += dt;
  if (shared.sinceTraffic < TRAFFIC_INTERVAL || !friends.length) return;
  shared.sinceTraffic = 0;
  room.send({ t: 'traffic', list: [Math.round(now() * 1e3) / 1e3, ...traffic.pack()] });
}

/** Once per frame, in every mode, before anything moves. */
export function updateTogether(dt) {
  const { room, traffic, weather } = game;
  if (room) {
    runClock(dt);
    shareWorld(dt);
    shareTraffic(dt);
  } else if (traffic.shared) {
    // just left the room: everything on the road is ours again
    traffic.shared = false;
    traffic.others = [];
    traffic.adoptOrphans(
      () => false,
      () => true,
    );
    weather.auto = !weather.fixed;
  }
}
