// The radio on the tank bag. In a room one station plays for everyone, and anyone may change it
import { SET, keep } from '../model/settings.js';
import { game } from '../model/state.js';
import { STATIONS } from '../view/audio/music.js';
import { sound } from '../view/stage.js';
import { toast } from '../view/ui/hud.js';
import { stationInRoom, tuneRoom } from './together.js';

export function nextStation() {
  if (!SET.musicOn) return toast('Radio band hai. Upar music ka button dabayein.', 2200);
  SET.station = (playing() + 1) % STATIONS.length;
  keep();
  if (game.room) tuneRoom(SET.station);
  toast(`Radio: ${STATIONS[SET.station].name}${game.room ? ', sab ke liye' : ''}`, 1800);
}

const playing = () => (game.room && stationInRoom()) ?? (SET.station in STATIONS ? SET.station : 0);

const clock = () => (game?.room ? game.room.sharedTime() : Date.now() / 1000);

/** Keeps the right station on, by the clock of the room, so nobody is a beat behind. */
export function updateRadio() {
  const { music } = sound;
  if (!music) return;
  music.clock = clock;
  music.tune(playing());
}
