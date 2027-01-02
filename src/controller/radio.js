// The radio on the tank bag: three stations made by the game, and "My songs" with the rider's own files.
// In a room one station plays for everyone and anyone may change it. Your own songs only you can hear
import { SET, keep } from '../model/settings.js';
import { addSongs, readSongs, removeSong, songList } from '../model/songs.js';
import { game } from '../model/state.js';
import { STATIONS } from '../view/audio/music.js';
import { OwnMusic } from '../view/audio/ownMusic.js';
import { applySettings, sound } from '../view/stage.js';
import { toast } from '../view/ui/hud.js';
import { stationInRoom, tuneRoom } from './together.js';

let own = null; // the player, made when it is first needed
let current = null; // id of the song that is on
const broken = new Set(); // ids of files without a sound this browser can play
let songsChanged = () => {};
readSongs().then(() => songsChanged());

const playing = () => (game.room && stationInRoom()) ?? (SET.station in STATIONS ? SET.station : 0);
const playable = () => songList().filter((song) => !broken.has(song.id));
/** Your own songs are on. Without one that can be played the radio is. */
const isOwn = () => SET.ownSongs && playable().length > 0;

export function nextStation() {
  if (!SET.musicOn) return toast('Radio band hai. Upar music ka button dabayein.', 2200);
  if (isOwn()) SET.ownSongs = false;
  else if (playing() === STATIONS.length - 1 && playable().length) {
    SET.ownSongs = true;
    keep();
    return startSong(current ?? playable()[0].id);
  }
  // after your own songs in a room, first listen to what the others hear
  const next = own?.address && game.room ? playing() : (playing() + 1) % STATIONS.length;
  stopOwn();
  SET.station = next;
  keep();
  if (game.room) tuneRoom(next);
  toast(`Radio: ${STATIONS[next].name}${game.room ? ', sab ke liye' : ''}`, 1800);
}

// ---------- your own songs
function startSong(id) {
  const song = songList().find((one) => one.id === id) || songList()[0];
  if (!song || !sound.context) return;
  own ||= new OwnMusic(sound.context, sound.musicBus, {
    ended: () => startSong(songAfter(current).id),
    failed: skipBroken,
  });
  current = song.id;
  own.load(song.file);
  own.player.loop = playable().length === 1;
  // at once, because the pause menu does not run updateRadio()
  sound.music?.tune(null);
  if (SET.musicOn && sound.playing) own.setPlaying(true);
  toast(`Aap ka gaana: ${song.title}`, 2400);
  songsChanged();
}
function stopOwn() {
  own?.load(null);
}
/** It cannot be played, or has no sound: on to the next one. With none left the game's own stations play. */
function skipBroken() {
  const song = songList().find((one) => one.id === current);
  if (!song) return stopOwn();
  broken.add(song.id);
  const next = songAfter(song.id);
  toast(`Is file mein awaaz nahi chalti: ${song.title}${next ? '' : '. Radio laga diya'}`, 3000);
  if (next) return startSong(next.id);
  current = null;
  stopOwn();
  sound.music?.tune(playing());
  songsChanged();
}
/** The songs go round: after the last one comes the first. */
function songAfter(id) {
  const songs = songList();
  const at = songs.findIndex((song) => song.id === id);
  const round = [...songs.slice(at + 1), ...songs.slice(0, at + 1)];
  return round.find((song) => !broken.has(song.id));
}
/** The key for it. Anywhere else on the radio it turns your own songs on. */
export function nextSong() {
  if (!songList().length) return toast('Apne gaane menu mein, My songs se add karein.', 2600);
  if (!SET.musicOn) return toast('Radio band hai. Upar music ka button dabayein.', 2200);
  if (!playable().length) return toast('Aap ki files mein awaaz nahi chalti. Radio chal raha hai.', 2600);
  const wasOwn = isOwn() && own?.address;
  SET.ownSongs = true;
  keep();
  startSong(wasOwn || current === null ? songAfter(current).id : current);
}

/** What the page "My songs" in the menu can do. */
export const songsPage = {
  list: () => songList().map(({ id, title }) => ({ id, title, on: isOwn() && id === current })),
  onChange: (listener) => (songsChanged = listener),
  async add(files) {
    const { added, refused, kept } = await addSongs(files);
    if (added && !(isOwn() && SET.musicOn && own?.address)) songsPage.play(songList().at(-added).id);
    if (!kept) return 'Added for now. The browser has no room to remember them for next time.';
    if (refused) return `${added} added. ${refused} left out, they are not sound or film.`;
    return added ? `${added} added.` : 'Nothing added.';
  },
  play(id) {
    broken.delete(id); // asked for by hand: try it again
    SET.ownSongs = SET.musicOn = true; // choosing a song also switches the radio on
    keep();
    applySettings('musicOn');
    startSong(id);
  },
  async remove(id) {
    const wasOn = id === current;
    const songs = songList();
    const after = songs[songs.findIndex((song) => song.id === id) + 1] || songs[0];
    await removeSong(id);
    if (!wasOn) return;
    current = null;
    if (isOwn() && after.id !== id) startSong(after.id);
    else stopOwn();
  },
};

const clock = () => (game?.room ? game.room.sharedTime() : Date.now() / 1000);

/** Keeps the right station on, by the clock of the room, so nobody is a beat behind. */
export function updateRadio() {
  const { music } = sound;
  if (!music) return;
  const mine = isOwn();
  if (mine && !own?.address) startSong(current ?? playable()[0].id);
  if (own) own.player.loop = playable().length === 1;
  own?.setPlaying(mine && SET.musicOn && sound.playing);
  music.clock = clock;
  music.tune(mine ? null : playing());
}
// a hidden tab draws nothing, so the song is stopped here
document.addEventListener('visibilitychange', () => {
  if (document.hidden && SET.bgmute) own?.setPlaying(false);
});
