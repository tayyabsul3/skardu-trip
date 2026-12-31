// Photo mode, the trip album and the final postcard
import { album, saves } from '../model/save.js';
import { $, game, orbit } from '../model/state.js';
import { renderer, sound } from '../view/stage.js';
import { render } from '../view/render.js';
import { formatDistance, toast } from '../view/ui/hud.js';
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

export function showPostcard() {
  const { trip, photos, world, bikeSpec } = game;
  saves.clearAuto();
  const pictures = photos.map(
    (src, i) =>
      `<a href="${src}" download="skardu-${i + 1}.jpg"><img src="${src}" alt="Trip photo ${i + 1}"></a>`,
  );
  const card = $('#card');
  card.innerHTML = `<div class="post">
    <h2>Welcome to Skardu</h2>
    <p>${formatDistance(world.r.km.at(-1))} in ${trip.day} ${trip.day > 1 ? 'days' : 'day'} on a ${bikeSpec.name}.
      Rs ${trip.cash.toLocaleString()} left for trout and apricots.</p>
    ${pictures.length ? `<div class="shots">${pictures.join('')}</div>` : '<p>No photos this time. Take some on the next trip.</p>'}
    <button class="big">Plan another trip</button>
  </div>`;
  card.hidden = false;
  card.querySelector('.big').onclick = () => location.reload();
  $('#hud').classList.add('off');
}
