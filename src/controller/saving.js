// Autosave, checkpoints and the small pictures on the save cards
import { saves } from '../model/save.js';
import { $, game } from '../model/state.js';
import { renderer } from '../view/stage.js';

/** The current game as a save object. */
export const makeSave = (place) => ({
  id: game.id,
  o: game.plan,
  st: { ...game.trip, seen: [...game.trip.seen], v: 0, wx: game.weather.kind },
  km: Math.round(game.here.km || 0),
  place: place || $('#place b').textContent || 'Chakri Road',
  when: Date.now(),
  thumb: game.thumbnail,
});

export function autosave() {
  if (game && game.mode !== 'title') saves.setAuto(makeSave());
}

export function takeThumbnail() {
  const view = renderer.domElement;
  const canvas = document.createElement('canvas');
  canvas.width = 320;
  canvas.height = 180;
  const height = Math.min((view.width * 9) / 16, view.height);
  const top = (view.height - height) / 2;
  canvas.getContext('2d').drawImage(view, 0, top, view.width, height, 0, 0, 320, 180);
  game.thumbnail = canvas.toDataURL('image/jpeg', 0.72);
}

/** Taken after the next drawn frame, so the checkpoint carries a picture. */
export function checkpoint(name) {
  game.afterRender = () => {
    takeThumbnail();
    const saved = saves.addCp(makeSave(name));
    autosave();
    const label = $('#cp');
    label.textContent = saved ? `Checkpoint: ${name}` : 'Checkpoint failed, browser storage is full';
    label.classList.add('on');
    setTimeout(() => label.classList.remove('on'), 5000);
  };
}
