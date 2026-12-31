// Voice chat in a room. The microphone is off until you switch it on, and never stays on after you leave
import { SET } from '../model/settings.js';
import { $, game, now } from '../model/state.js';
import { Microphone, Speaker, canTalk } from '../view/audio/voiceChat.js';
import { sound } from '../view/stage.js';
import { keyLabel, toast } from '../view/ui/hud.js';

const STILL_TALKING = 0.35; // seconds after the last packet
const speaker = new Speaker();
const lastHeard = new Map(); // rider id -> when their voice last arrived
let microphone = null;
let asking = false;

const PROBLEMS = {
  NotAllowedError: 'Browser ne mic roka hua hai. Address bar se mic allow karein.',
  NotFoundError: 'Koi mic nahi mila.',
  NotReadableError: 'Mic koi aur app use kar rahi hai.',
};

export async function toggleMic() {
  if (asking) return;
  if (microphone) {
    stopTalking();
    return toast('Mic band.', 1200);
  }
  const { room } = game;
  if (!room) return toast('Voice chat doston ke room mein chalti hai.', 2400);
  if (!isSecureContext) return toast('Mic sirf https wale link par chalta hai.', 3500);
  if (!canTalk()) return toast('Is browser mein voice chat nahi. Naya Chrome, Edge ya Safari lein.', 3500);
  const fresh = new Microphone(
    (bytes) => game?.room?.sendVoice(bytes),
    () => {
      stopTalking();
      toast('Mic band ho gaya.', 2500);
    },
  );
  asking = true;
  try {
    await fresh.start();
    if (game?.room !== room) return fresh.stop(); // left while the browser was asking
    microphone = fresh;
    toast(`Mic on, bolo! ${keyLabel('mic')} se band.`, 2500);
  } catch (error) {
    toast(PROBLEMS[error.name] || 'Mic nahi chala. Dobara koshish karein.', 3500);
  } finally {
    asking = false;
  }
}

function stopTalking() {
  microphone?.stop();
  microphone = null;
}

export function leaveVoice() {
  stopTalking();
  speaker.closeAll();
  lastHeard.clear();
}

export function hearFriend(rider, bytes) {
  lastHeard.set(rider.id, now());
  speaker.setVolume(SET.friends / 100);
  speaker.play(rider.slot, bytes);
}
export function forgetVoice(rider) {
  speaker.close(rider.slot);
  lastHeard.delete(rider.id);
}
export const isTalking = (rider) => now() - (lastHeard.get(rider.id) ?? -9) < STILL_TALKING;

/** The microphone button, and a quieter game while a friend talks. */
export function updateVoice() {
  const button = $('#micSwitch');
  button.hidden = !game.room;
  button.classList.toggle('off', !microphone);
  button.classList.toggle('talking', !!microphone?.talking);
  button.setAttribute('aria-pressed', !!microphone);
  button.title = `Microphone: ${microphone ? 'on' : 'off'} (${keyLabel('mic')})`;
  sound.setQuiet(!!game.room && [...game.room.riders.values()].some(isTalking));
}

$('#micSwitch').onclick = (event) => {
  toggleMic();
  event.currentTarget.blur(); // so Space and Enter keep riding the bike
};
