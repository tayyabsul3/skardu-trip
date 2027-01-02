// Room server: passes messages between friends who ride together. Nothing is stored on disk
import { WebSocketServer } from 'ws';
import {
  HITS,
  MAX_RIDERS,
  MAX_VOICE,
  ROOM_PATH,
  cleanForce,
  cleanRace,
  cleanRider,
  cleanSlide,
  cleanTrip,
  cleanWorld,
  isCode,
  isState,
  isTraffic,
} from '../src/net/protocol.js';
import { addressOf, makeLimits } from './limits.js';

const MAX_ROOMS = 200;
const MAX_MESSAGES = 60; // per second, from one player
const MAX_HITS = 5; // per second, from one player
/** Per second, from one player, a little more than the game ever sends. The rest is dropped. */
const MAX_OF = { state: 30, traffic: 12, world: 10, race: 8, slide: 30, hit: MAX_HITS, ping: 5, ride: 2 };
const FLOOD = 1500; // messages in one second. More than a stalled connection sends at once, so it is an attack
const WAITS = 20000; // for somebody who connects but never comes into a room
const MAX_PACKETS = 70; // of speech per second, from one player
const BEHIND = 30000; // bytes waiting: speech would arrive too late, so it is skipped
const HEARTBEAT = 8000; // players who miss one are dropped
const JOINED_ELSEWHERE = 4001; // the same player came back on a new connection

/** httpServer: the server that also serves the game. publicUrls(): addresses friends can open. */
export function attachRooms(httpServer, publicUrls = () => []) {
  if (!httpServer) return;
  const rooms = new Map(); // code -> { trip, riders: Map(id -> { id, key, slot, info, state, socket }) }
  const wss = new WebSocketServer({ noServer: true, maxPayload: 4096 });
  const limits = makeLimits();
  let nextId = 1;

  const send = (socket, message) => {
    if (socket.readyState === socket.OPEN) socket.send(JSON.stringify(message));
  };
  const others = (room, me, message) => {
    const text = JSON.stringify(message);
    for (const rider of room.riders.values())
      if (rider !== me && rider.socket.readyState === rider.socket.OPEN) rider.socket.send(text);
  };
  /** Speech goes straight to the others, with the speaker's seat in front. It is never kept. */
  function speak({ room, rider }, voice) {
    const packet = Buffer.concat([Buffer.of(rider.slot), voice]);
    for (const { socket } of room.riders.values())
      if (socket !== rider.socket && socket.readyState === socket.OPEN && socket.bufferedAmount < BEHIND)
        socket.send(packet);
  }
  const describe = ({ id, slot, info, state }) => ({ id, slot, ...info, state });

  function look(socket, code) {
    if (!limits.mayTry(socket.address)) return send(socket, { t: 'error', reason: 'busy' });
    const room = rooms.get(code);
    if (!room) {
      limits.missed(socket.address);
      return send(socket, { t: 'error', reason: 'no-room' });
    }
    const names = [...room.riders.values()].map((rider) => rider.info.name);
    send(socket, { t: 'room', trip: room.trip, names, full: names.length >= MAX_RIDERS });
  }

  /** Returns the new rider, or null when they cannot come in. */
  function join(socket, { code, rider: info, trip, create, key }) {
    const refuse = (reason) => {
      send(socket, { t: 'error', reason });
      return null;
    };
    trip = cleanTrip(trip);
    info = cleanRider(info);
    if (!limits.mayTry(socket.address)) return refuse('busy');
    if (!isCode(code) || typeof key !== 'string' || key.length > 40) return refuse('no-room');
    let room = rooms.get(code);
    if (!room) {
      if (!create || !trip) {
        limits.missed(socket.address);
        return refuse('no-room');
      }
      if (rooms.size >= MAX_ROOMS || !limits.mayOpenRoom(socket.address)) return refuse('busy');
      rooms.set(code, (room = { code, trip, riders: new Map(), openedBy: socket.address }));
      limits.roomOpened(socket.address);
    }
    if (trip && trip.route !== room.trip.route) return refuse('other-road');

    for (const old of [...room.riders.values()])
      if (old.key === key) {
        old.socket.close(JOINED_ELSEWHERE);
        leave(room, old, true);
      }
    if (room.riders.size >= MAX_RIDERS) return refuse('full');

    const taken = new Set([...room.riders.values()].map((rider) => rider.slot));
    let slot = 0;
    while (taken.has(slot)) slot++;
    const rider = { id: nextId++, key, slot, info, state: null, socket };
    send(socket, {
      t: 'welcome',
      id: rider.id,
      slot,
      trip: room.trip,
      riders: [...room.riders.values()].map(describe),
      urls: publicUrls(),
    });
    room.riders.set(rider.id, rider);
    others(room, rider, { t: 'joined', rider: describe(rider) });
    return { room, rider };
  }

  /** stays: the same rider comes back at once, so the room is kept even when it is empty. */
  function leave(room, rider, stays = false) {
    if (!room.riders.delete(rider.id)) return;
    others(room, rider, { t: 'left', id: rider.id });
    if (room.riders.size || stays) return;
    rooms.delete(room.code);
    limits.roomClosed(room.openedBy);
  }

  wss.on('connection', (socket) => {
    let seat = null; // { room, rider } once inside a room
    let messages = 0;
    let packets = 0;
    let counts = {};
    let second = 0;
    socket.alive = true;
    socket.on('pong', () => (socket.alive = true));
    socket.on('error', () => socket.terminate());
    const waiting = setTimeout(() => seat || socket.terminate(), WAITS);
    socket.on('close', () => {
      clearTimeout(waiting);
      limits.close(socket.address);
      if (seat) leave(seat.room, seat.rider);
    });
    socket.on('message', (data, isVoice) => {
      const thisSecond = Math.floor(Date.now() / 1000);
      if (thisSecond !== second) [second, messages, packets, counts] = [thisSecond, 0, 0, {}];
      if (++messages > FLOOD) return socket.terminate();
      if (isVoice) {
        if (seat && data.length && data.length <= MAX_VOICE && ++packets <= MAX_PACKETS) speak(seat, data);
        return;
      }
      if (messages > MAX_MESSAGES + packets) return;
      let message;
      try {
        message = JSON.parse(data);
      } catch {
        return;
      }
      const kind = message?.t;
      if (typeof kind !== 'string') return;
      if (Object.hasOwn(MAX_OF, kind) && (counts[kind] = (counts[kind] || 0) + 1) > MAX_OF[kind]) return;
      try {
        hear(message);
      } catch {
        // nonsense that got past the checks: it must never stop the server for everyone else
      }
    });

    function hear(message) {
      if (message?.t === 'look' && !seat) look(socket, message.code);
      else if (message?.t === 'join' && !seat) seat = join(socket, message);
      else if (message?.t === 'ping')
        send(socket, { t: 'pong', at: Number.isFinite(message.at) ? message.at : 0, now: Date.now() });
      else if (message?.t === 'hit' && seat && HITS.includes(message.kind)) {
        const target = seat.room.riders.get(message.to);
        const { kind, side, force } = message;
        if (target && target !== seat.rider)
          send(target.socket, {
            t: 'hit',
            id: seat.rider.id,
            kind,
            side: side < 0 ? -1 : 1,
            force: cleanForce(force),
          });
      } else if (message?.t === 'state' && seat && isState(message.state)) {
        seat.rider.state = message.state;
        others(seat.room, seat.rider, { t: 'state', id: seat.rider.id, state: message.state });
      } else if (message?.t === 'world' && seat) {
        const world = cleanWorld(message.world);
        if (world) others(seat.room, seat.rider, { t: 'world', id: seat.rider.id, world });
      } else if (message?.t === 'slide' && seat) {
        const slide = cleanSlide(message.slide);
        if (slide) others(seat.room, seat.rider, { t: 'slide', id: seat.rider.id, slide });
      } else if (message?.t === 'race' && seat) {
        const race = cleanRace(message.race);
        if (race) others(seat.room, seat.rider, { t: 'race', id: seat.rider.id, race });
      } else if (message?.t === 'ride' && seat) {
        const { rider, room } = seat;
        rider.info = cleanRider({ ...message.rider, name: rider.info.name });
        others(room, rider, { t: 'ride', id: rider.id, rider: rider.info });
      } else if (message?.t === 'traffic' && seat && isTraffic(message.list))
        others(seat.room, seat.rider, { t: 'traffic', id: seat.rider.id, list: message.list });
    }
  });

  const heartbeat = setInterval(() => {
    for (const socket of wss.clients) {
      if (!socket.alive) {
        socket.terminate();
        continue;
      }
      socket.alive = false;
      socket.ping();
    }
  }, HEARTBEAT);

  httpServer.on('upgrade', (request, socket, head) => {
    socket.on('error', () => socket.destroy());
    if (request.url.split('?')[0] !== ROOM_PATH) return; // the dev server has a socket of its own
    let origin = null;
    try {
      origin = new URL(request.headers.origin).host;
    } catch {
      // no origin: not a browser
    }
    // other websites open in a player's browser must not reach the rooms
    if (origin !== request.headers.host) return socket.destroy();
    const address = addressOf(request);
    wss.handleUpgrade(request, socket, head, (client) => {
      client.address = address;
      if (limits.open(address)) wss.emit('connection', client);
      else client.terminate();
    });
  });
  httpServer.on('close', () => {
    clearInterval(heartbeat);
    for (const socket of wss.clients) socket.terminate();
  });
}
