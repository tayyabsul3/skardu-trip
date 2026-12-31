// Speaks the road chatter aloud. A recorded clip in src/voices wins; otherwise the browser's own voice reads the line.
import { clamp } from '../../model/world.js';

/** Clips are named after the line, for example src/voices/cut-1.mp3 */
const files = import.meta.glob('../../voices/*.{mp3,m4a,ogg,wav}', {
  eager: true,
  query: '?url',
  import: 'default',
});
const CLIPS = Object.fromEntries(
  Object.entries(files).map(([path, url]) => [path.match(/([^/]+)\.\w+$/)[1], url]),
);

/** How a mood changes the browser voice: speed, pitch, loudness. */
const MOODS = {
  sarcastic: [0.86, 0.82, 0.95],
  angry: [1.22, 1.12, 1],
  scared: [1.3, 1.35, 1],
  warm: [0.95, 0.95, 0.9],
  proud: [1.02, 1.08, 1],
};

/** Best first: natural Urdu, any Urdu, natural Hindi, any Hindi. */
function score({ lang, name }) {
  const language = /^ur/i.test(lang) ? 4 : /^hi/i.test(lang) ? 2 : 0;
  return language && language + (/natural|neural|premium|enhanced|google/i.test(name) ? 1 : 0);
}

function pickVoices() {
  const known = (window.speechSynthesis?.getVoices() || []).filter(score);
  const best = Math.max(...known.map(score));
  return known.filter((voice) => score(voice) === best);
}

let clip = null;

export function hush() {
  clip?.pause();
  if (window.speechSynthesis?.speaking) speechSynthesis.cancel(); // a needless cancel can swallow the next line
}

/** line: { id, urdu, hindi, mood }. volume: 0 to 1. Returns false when nothing here can speak it. */
export function speak(line, volume) {
  if (volume <= 0) return false;
  hush();
  if (CLIPS[line.id]) {
    clip = new Audio(CLIPS[line.id]);
    clip.volume = clamp(volume);
    clip.play().catch(() => {});
    return true;
  }
  const voices = pickVoices();
  if (!voices.length) return false;
  const voice = voices[Math.floor(Math.random() * voices.length)];
  const [rate, pitch, loudness] = MOODS[line.mood];
  const speech = new SpeechSynthesisUtterance(/^ur/i.test(voice.lang) ? line.urdu : line.hindi);
  const speaker = (Math.random() - 0.5) * 0.24; // every driver sounds a little different
  Object.assign(speech, {
    voice,
    lang: voice.lang,
    rate: rate + speaker * 0.3,
    pitch: pitch + speaker,
    volume: clamp(volume * loudness),
  });
  speechSynthesis.speak(speech);
  return true;
}

window.speechSynthesis?.getVoices(); // some browsers only start loading the list when asked
