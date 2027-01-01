// A tow rope between two friends: pull someone out of a ditch, or home when their tank is empty
import { HALF, clamp } from '../model/world.js';
import { STATUS } from '../net/protocol.js';
import { game } from '../model/state.js';
import { sound } from '../view/stage.js';
import { drawRope, hideRope } from '../view/ropeView.js';
import { toast } from '../view/ui/hud.js';
import { moveSolid } from './collide.js';
import { friendStates } from './friends.js';

const TIE = 14; // metres: how close you must be to tie it
const LENGTH = 6;
const SNAPS = 30;
const STRENGTH = 2.6; // how hard it pulls for every metre too far
const FASTEST = 13;
const KINDS = ['rope', 'cut'];
export const isRope = (kind) => KINDS.includes(kind);

const apart = ({ state }) => Math.hypot(state.s - game.trip.s, state.d - game.trip.d);
const canTie = (body) => body.state.status === STATUS.ride && !body.state.crashSide && apart(body) < TIE;
const tell = (rider, kind) => game.room?.send({ t: 'hit', to: rider.id, kind, side: 1 });

/** The nearest friend you could tie the rope to, or null. */
export const friendForRope = () =>
  friendStates()
    .filter(canTie)
    .sort((a, b) => apart(a) - apart(b))[0] || null;

/** Someone beside you who cannot get back by themselves. */
export function friendInTrouble() {
  if (game.rope || game.trip.v > 4) return null;
  const body = friendForRope();
  return body && Math.abs(body.state.d) > HALF + 1 && body.state.v < 1.5 ? body : null;
}

function untie(message) {
  if (!game.rope) return;
  tell(game.rope.rider, 'cut');
  game.rope = null;
  toast(message, 1800);
}

export function toggleRope() {
  if (!game.room) return toast('Rassi doston ke liye hai. Room banayein.', 2200);
  if (game.rope) return untie('Rassi khol di.');
  const friend = friendForRope();
  if (!friend) return toast('Koi dost itna qareeb nahi. Saath jaa ke ruko.', 2200);
  tell(friend.rider, 'rope');
  game.rope = { rider: friend.rider, pulling: true };
  sound.thump(0.3);
  toast(`Rassi bandh gayi. ${friend.rider.name} ko aahista kheencho.`, 3000);
}

export function hearRope(rider, kind) {
  if (kind === 'cut') {
    if (game?.rope?.rider !== rider) return;
    game.rope = null;
    return toast('Rassi khul gayi.', 1600);
  }
  const free = game?.mode === 'ride' && !game.crash && !game.rope && !game.leaving;
  const body = free && friendStates().find((entry) => entry.rider === rider);
  if (!body || apart(body) > TIE * 1.6) return tell(rider, 'cut');
  game.rope = { rider, pulling: false };
  sound.thump(0.3);
  toast(`${rider.name} ne rassi bandh di. Handle sambhalo!`, 3000);
}

/** The bike at the back is dragged towards the one in front. The one in front feels the weight. */
function pull(body, dt) {
  const { trip, motion } = game;
  const [along, across] = [body.state.s - trip.s, body.state.d - trip.d];
  const distance = Math.hypot(along, across);
  const tight = distance - LENGTH;
  if (tight <= 0) return;
  if (game.rope.pulling) {
    trip.v -= trip.v * clamp(tight / 3) * dt * 0.9;
    return;
  }
  const speed = Math.min(FASTEST, tight * STRENGTH);
  const [alongShare, acrossShare] = [along / distance, across / distance];
  const rolls = speed * (alongShare * Math.cos(motion.heading) + acrossShare * Math.sin(motion.heading));
  if (rolls > trip.v) trip.v += (rolls * 0.8 - trip.v) * clamp(dt * 4);
  const step = Math.min(speed * dt, tight);
  const from = { s: trip.s, d: trip.d };
  trip.s += alongShare * step;
  trip.d += acrossShare * step;
  moveSolid(from, trip);
}

/** Once per frame, before anything is drawn. */
export function updateRope(dt) {
  if (!game.rope) return;
  if (!game.room) return void (game.rope = null);
  const body = friendStates().find(({ rider }) => rider === game.rope.rider);
  if (!body || body.state.status === STATUS.away) return void (game.rope = null);
  if (game.crash || body.state.crashSide) return untie('Gir gaye, rassi chhoot gayi.');
  if (game.mode !== 'ride') return untie('Rassi khol di.');
  if (apart(body) > SNAPS) return untie('Rassi toot gayi! Aahista chalo.');
  pull(body, dt);
}

export function showRope() {
  const body = game.rope && friendStates().find(({ rider }) => rider === game.rope.rider);
  if (!body) return hideRope();
  const [front, back] = game.rope.pulling ? [game.here, body.point] : [body.point, game.here];
  drawRope(front, back, LENGTH);
}
