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

const MAX_ROOMS = 200;
const MAX_MESSAGES = 60; // per second, from one player
const MAX_HITS = 5; // per second, from one player
const MAX_PACKETS = 70; // of speech per second, from one player
const BEHIND = 30000; // bytes waiting: speech would arrive too late, so it is skipped
const HEARTBEAT = 8000; // players who miss one are dropped
const JOINED_ELSEWHERE = 4001; // the same player came back on a new connection

/** httpServer: the server that also serves the game. publicUrls(): addresses friends can open. */
export function attachRooms(httpServer, publicUrls = () => []) {
  if (!httpServer) return;
  const rooms = new Map(); // code -> { trip, riders: Map(id -> { id, key, slot, info, state, socket }) }
  const wss = new WebSocketServer({ noServer: true, maxPayload: 4096 });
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
    const room = rooms.get(code);
    if (!room) return send(socket, { t: 'error', reason: 'no-room' });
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
    if (!isCode(code) || typeof key !== 'string' || key.length > 40) return refuse('no-room');
    let room = rooms.get(code);
    if (!room) {
      if (!create || !trip) return refuse('no-room');
      if (rooms.size >= MAX_ROOMS) return refuse('busy');
      rooms.set(code, (room = { code, trip, riders: new Map() }));
    }
    if (trip && trip.route !== room.trip.route) return refuse('other-road');

    for (const old of [...room.riders.values()])
      if (old.key === key) {
        old.socket.close(JOINED_ELSEWHERE);
        leave(room, old);
        rooms.set(code, room);
      }
    if (room.riders.size >= MAX_RIDERS) return refuse('full');

    const taken = new Set([...room.riders.values()].map((rider) => rider.slot));
    let slot = 0;
    while (taken.has(slot)) slot++;
    const rider = { id: nextId++, key, slot, info: cleanRider(info), state: null, socket };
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

  function leave(room, rider) {
    if (!room.riders.delete(rider.id)) return;
    others(room, rider, { t: 'left', id: rider.id });
    if (!room.riders.size) rooms.delete(room.code);
  }

  wss.on('connection', (socket) => {
    let seat = null; // { room, rider } once inside a room
    let messages = 0;
    let packets = 0;
    let hits = 0;
    let second = 0;
    socket.alive = true;
    socket.on('pong', () => (socket.alive = true));
    socket.on('error', () => socket.terminate());
    socket.on('close', () => seat && leave(seat.room, seat.rider));
    socket.on('message', (data, isVoice) => {
      const thisSecond = Math.floor(Date.now() / 1000);
      if (thisSecond !== second) [second, messages, packets, hits] = [thisSecond, 0, 0, 0];
      if (isVoice) {
        if (seat && data.length && data.length <= MAX_VOICE && ++packets <= MAX_PACKETS) speak(seat, data);
        return;
      }
      if (++messages > MAX_MESSAGES) return;
      let message;
      try {
        message = JSON.parse(data);
      } catch {
        return;
      }
      if (message?.t === 'look' && !seat) look(socket, message.code);
      else if (message?.t === 'join' && !seat) seat = join(socket, message);
      else if (message?.t === 'ping') send(socket, { t: 'pong', at: +message.at || 0, now: Date.now() });
      else if (message?.t === 'hit' && seat && HITS.includes(message.kind) && ++hits <= MAX_HITS) {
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
      } else if (message?.t === 'traffic' && seat && isTraffic(message.list))
        others(seat.room, seat.rider, { t: 'traffic', id: seat.rider.id, list: message.list });
    });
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
    if (request.url.split('?')[0] !== ROOM_PATH) return; // the dev server has a socket of its own
    let origin = null;
    try {
      origin = new URL(request.headers.origin).host;
    } catch {
      // no origin: not a browser
    }
    // other websites open in a player's browser must not reach the rooms
    if (origin !== request.headers.host) return socket.destroy();
    wss.handleUpgrade(request, socket, head, (client) => wss.emit('connection', client));
  });
  httpServer.on('close', () => {
    clearInterval(heartbeat);
    for (const socket of wss.clients) socket.terminate();
  });
}
