// Photo mode, the trip album and the final postcard
import { album, saves } from '../model/save.js';
import { $, game, orbit } from '../model/state.js';
import { renderer, sound } from '../view/stage.js';
import { render } from '../view/render.js';
import { formatDistance, formatSpeed, toast } from '../view/ui/hud.js';
import { endCard } from '../view/ui/endCard.js';
import { drawStopPanel } from './stops.js';

export function togglePhotoMode(fromStop = false) {
  if (game.mode === 'photo') {
    game.mode = game.photoFrom || 'ride';
    $('#photo').hidden = true;
    $('#hud').classList.remove('off');
    Object.assign(orbit, { yaw: 0, pitch: 0, zoom: 1 });
    if (game.mode === 'stop') drawStopPanel();
    return;
  }
  game.photoFrom = fromStop ? 'stop' : 'ride';
  game.mode = 'photo';
  Object.assign(orbit, { yaw: 0.6, pitch: 0.05 });
  $('#photo').hidden = false;
  $('#hud').classList.add('off');
}

export function takePhoto() {
  render(0);
  const view = renderer.domElement;
  const canvas = document.createElement('canvas');
  canvas.width = 1280;
  canvas.height = Math.round((1280 * view.height) / view.width);
  canvas.getContext('2d').drawImage(view, 0, 0, canvas.width, canvas.height);
  game.photos.push(canvas.toDataURL('image/jpeg', 0.88));
  if (game.photos.length > 12) game.photos.shift();
  album.save(game.id, game.photos);

  sound.shutter();
  const flash = $('#flash');
  flash.style.transition = 'none';
  flash.style.opacity = 0.85;
  requestAnimationFrame(() => {
    flash.style.transition = '';
    flash.style.opacity = 0;
  });
  toast('Saved to your album', 1500);
}

/** onStay: the player closes the card and stays in Skardu. */
export function showPostcard(onStay) {
  const { trip, photos, world, road, bikeSpec } = game;
  const card = $('#card');
  card.innerHTML = endCard({
    trip,
    bike: bikeSpec.name,
    distance: formatDistance(world.r.km.at(-1)),
    speed: formatSpeed,
    stops: road.stops.map((stop) => stop.name),
    pictures: photos.map(
      (src, i) =>
        `<a href="${src}" download="skardu-${i + 1}.jpg"><img src="${src}" alt="Trip photo ${i + 1}"></a>`,
    ),
  });
  card.hidden = false;
  card.querySelector('.stay').onclick = () => {
    card.hidden = true;
    $('#hud').classList.remove('off');
    onStay();
  };
  card.querySelector('.again').onclick = () => {
    saves.clearAuto();
    location.reload();
  };
  $('#stop').hidden = true;
  $('#hud').classList.add('off');
}
