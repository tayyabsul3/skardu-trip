// The connection to a room of friends
import {
  HITS,
  MAX_RIDERS,
  MAX_VOICE,
  ROOM_PATH,
  cleanForce,
  cleanRace,
  cleanRider,
  cleanSlide,
  cleanWorld,
  isState,
  isTraffic,
  unpackState,
} from './protocol.js';

const TIMEOUT = 8000;
/** A free server sleeps when nobody plays. It needs up to a minute to wake, so the first visitor waits for it. */
const WAKING = { whole: 90000, attempt: 45000, pause: 1500 };
const BEHIND = 20000; // bytes waiting to be sent
const SNAPSHOTS = 30; // updates kept for each friend
const JOINED_ELSEWHERE = 4001;
const REASONS = {
  'no-room': 'No room with this code. Ask your friend to open the game first.',
  full: `This room is full. ${MAX_RIDERS} riders is the limit.`,
  'other-road': 'This room is riding the other road.',
  busy: 'Too many rooms are open. Try again later.',
  offline: 'The room server did not answer. Check your internet and try again.',
};
const failure = (reason) => new Error(REASONS[reason] || REASONS.offline);
const openSocket = () =>
  new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}${ROOM_PATH}`);
const isLocal = () =>
  /^(localhost|127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|\[::1\])/.test(location.hostname);

/** One try: an open socket, or null. */
const tryOpen = (patience) =>
  new Promise((resolve) => {
    const socket = openSocket();
    const done = (result) => {
      clearTimeout(timer);
      socket.onopen = socket.onclose = null;
      if (!result) socket.close();
      resolve(result);
    };
    const timer = setTimeout(() => done(null), patience);
    socket.onopen = () => done(socket);
    socket.onclose = () => done(null);
  });

/** An open socket. patient: keep trying while the server wakes up. */
async function connect(patient) {
  const end = performance.now() + WAKING.whole;
  const waits = patient && !isLocal();
  for (;;) {
    const socket = await tryOpen(waits ? WAKING.attempt : TIMEOUT);
    if (socket) return socket;
    if (!waits || !navigator.onLine || performance.now() > end) throw failure('offline');
    await new Promise((resolve) => setTimeout(resolve, WAKING.pause));
  }
}
const seconds = () => performance.now() / 1000;

/** Who is in a room and where they are going: { trip, names, full }. */
export async function lookAtRoom(code) {
  const socket = await connect(true);
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => finish(reject, failure('offline')), TIMEOUT);
    function finish(settle, value) {
      clearTimeout(timer);
      settle(value);
      socket.close();
    }
    socket.onerror = socket.onclose = () => finish(reject, failure('offline'));
    socket.onmessage = ({ data }) => {
      const message = JSON.parse(data);
      if (message.t === 'room') finish(resolve, message);
      else finish(reject, failure(message.reason));
    };
    socket.send(JSON.stringify({ t: 'look', code }));
  });
}

export class Room {
  /**
   * me: { name, bike, tint, pack }, trip: { route, month, hour }.
   * create: open the room if it is not there yet.
   * on: { joined(rider), left(rider), ride(rider), lost(), back(), world(world, rider), traffic(list, rider), voice(rider, bytes),
   *   hit(rider, kind, side, force), race(rider, step), slide(rider, slide) }
   */
  constructor({ code, me, trip, create, on }) {
    Object.assign(this, { code, me, trip, create, on });
    this.key = [...crypto.getRandomValues(new Uint8Array(12))].map((n) => n.toString(16)).join('');
    /** Friends by id. `states` holds their latest updates, oldest first. */
    this.riders = new Map();
    this.slot = 0;
    this.urls = [];
    this.online = false;
    this.closed = false;
    this.retry = 1;
    /** Seconds a message needs to reach a friend. */
    this.lag = 0.1;
    this.nextPing = 0;
    /** What to add to our clock to get the server's, from the quickest answer so far. */
    this.ahead = Date.now() / 1000 - seconds();
    this.quickest = Infinity;
  }

  /** Seconds on the server's clock, the same for everyone in the room. */
  sharedTime() {
    return seconds() + this.ahead;
  }

  hearPong({ at, now }) {
    const trip = seconds() - at;
    this.lag += (trip - this.lag) * 0.4;
    if (!Number.isFinite(now) || trip > this.quickest) return;
    this.quickest = trip;
    this.ahead = now / 1000 - at - trip / 2;
  }

  /** Now and then: how long does it take to the server and back? Another player is about as far away. */
  measureLag() {
    if (seconds() < this.nextPing) return;
    this.nextPing = seconds() + 3;
    this.send({ t: 'ping', at: seconds() });
  }

  /** Resolves once inside. After that, lost connections are repaired in the background. */
  async join(patient = true) {
    const socket = (this.socket = await connect(patient));
    return new Promise((resolve, reject) => {
      socket.binaryType = 'arraybuffer';
      const fail = (reason) => {
        clearTimeout(timer);
        socket.onclose = null;
        socket.close();
        reject(Object.assign(failure(reason), { reason }));
      };
      const timer = setTimeout(() => fail('offline'), TIMEOUT);
      socket.onclose = () => fail('offline');
      socket.onmessage = ({ data }) => {
        const message = JSON.parse(data);
        if (message.t === 'error') return fail(message.reason);
        if (message.t !== 'welcome') return;
        clearTimeout(timer);
        this.enter(message);
        socket.onmessage = ({ data }) =>
          typeof data === 'string' ? this.receive(JSON.parse(data)) : this.hear(data);
        socket.onclose = (event) => this.dropped(event.code);
        resolve(this);
      };
      const { code, me, trip, create, key } = this;
      this.send({ t: 'join', code, rider: me, trip, create, key });
    });
  }

  enter({ id, slot, trip, riders, urls }) {
    Object.assign(this, { id, slot, trip, urls, online: true, retry: 1 });
    this.create = true; // if the server restarts, whoever returns first opens the room again
    this.riders.clear();
    for (const rider of riders) this.add(rider);
  }

  add({ id, slot, state, ...info }) {
    const rider = { id, slot, ...cleanRider(info), states: [], offset: Infinity, heard: 0 };
    this.riders.set(id, rider);
    if (state) this.addState(rider, state);
    return rider;
  }

  addState(rider, list) {
    if (!isState(list)) return;
    const state = unpackState(list);
    rider.heard = seconds();
    // the quickest update tells how far apart the two clocks are; the rest arrived late
    rider.offset = Math.min(rider.offset + 0.001, seconds() - state.time);
    rider.states.push(state);
    if (rider.states.length > SNAPSHOTS) rider.states.shift();
  }

  receive(message) {
    const rider = this.riders.get(message.id);
    if (message.t === 'state' && rider) this.addState(rider, message.state);
    else if (message.t === 'world' && rider) {
      const world = cleanWorld(message.world);
      if (world) this.on.world(world, rider);
    } else if (message.t === 'traffic' && rider && isTraffic(message.list))
      this.on.traffic(message.list, rider);
    else if (message.t === 'hit' && rider && HITS.includes(message.kind))
      this.on.hit(rider, message.kind, Math.sign(message.side) || 1, cleanForce(message.force));
    else if (message.t === 'race' && rider) {
      const race = cleanRace(message.race);
      if (race) this.on.race(rider, race);
    } else if (message.t === 'slide' && rider) {
      const slide = cleanSlide(message.slide);
      if (slide) this.on.slide(rider, slide);
    } else if (message.t === 'pong') this.hearPong(message);
    else if (message.t === 'joined') this.on.joined(this.add(message.rider));
    else if (message.t === 'ride' && rider) {
      Object.assign(rider, cleanRider({ ...message.rider, name: rider.name }));
      this.on.ride(rider);
    } else if (message.t === 'left' && rider) {
      this.riders.delete(rider.id);
      this.on.left(rider);
    }
  }

  dropped(code) {
    this.online = false;
    this.riders.clear();
    if (this.closed || code === JOINED_ELSEWHERE) return;
    this.on.lost();
    this.reconnect();
  }

  reconnect() {
    setTimeout(async () => {
      if (this.closed) return;
      try {
        await this.join(false);
        if (this.closed) return this.socket.close();
        this.on.back();
      } catch {
        this.retry = Math.min(this.retry * 1.6, 10);
        this.reconnect();
      }
    }, this.retry * 1000);
  }

  /** One small packet of your voice. Skipped when the connection cannot keep up. */
  sendVoice(bytes) {
    const { socket } = this;
    if (this.online && bytes.length <= MAX_VOICE && socket.bufferedAmount < BEHIND) socket.send(bytes);
  }

  /** A friend's voice: their seat, then the packet. */
  hear(data) {
    const [slot] = new Uint8Array(data, 0, 1);
    const rider = [...this.riders.values()].find((friend) => friend.slot === slot);
    if (rider) this.on.voice(rider, new Uint8Array(data, 1));
  }

  send(message) {
    if (this.socket.readyState === WebSocket.OPEN) this.socket.send(JSON.stringify(message));
  }

  /** You have another bike or car now. ride: { bike, tint, tuned } */
  changeRide(ride) {
    Object.assign(this.me, ride); // also for coming back after a lost connection
    this.send({ t: 'ride', rider: this.me });
  }

  leave() {
    this.closed = true;
    this.online = false;
    this.riders.clear();
    this.socket.close();
  }

  /** The link to share. On localhost it uses the computer's Wi-Fi address, if the game is open to it. */
  get link() {
    const local = ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname);
    const base = local && this.urls[0] ? this.urls[0] : location.origin + location.pathname;
    return `${base}?room=${this.code}`;
  }
  get linkIsLocal() {
    return /\/\/(localhost|127\.0\.0\.1|\[::1\])[:/]/.test(this.link);
  }
}
