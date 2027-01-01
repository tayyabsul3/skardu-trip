// Small games inside the shops: bargain, pour, pump. Each is a few seconds, played with one key or a click
import { clamp } from '../model/world.js';
import { $ } from '../model/state.js';
import { sound } from '../view/stage.js';

let playing = null;
export const isPlaying = () => !!playing;

/**
 * title, hint and button: texts. good: [from, to] of the green part, 0 to 1.
 * sweep: the needle swings by itself and one press stops it. Without it every press pushes the needle up and it sinks
 * again; `stop` ends the game. done(result): 2 in the green, 1 close to it, 0 missed.
 */
export function playMiniGame({ title, hint, button, good, sweep = 0, push = 0, sink = 0, stop, done }) {
  const panel = $('#stop');
  panel.innerHTML = `<h2>${title}</h2><p>${hint}</p>
    <div class="gauge"><i style="left:${good[0] * 100}%;width:${(good[1] - good[0]) * 100}%"></i><b></b></div>
    <button class="big" id="play">${button}</button>
    ${stop ? `<button class="act" id="enough"><b>${stop}</b></button>` : ''}`;
  const needle = panel.querySelector('.gauge b');
  const game = (playing = { at: sweep ? 0 : 0.08, time: Math.random() * 2, last: performance.now() });
  const finish = () => {
    if (playing !== game) return;
    const miss = Math.max(good[0] - game.at, game.at - good[1], 0);
    const result = miss === 0 ? 2 : miss < 0.09 ? 1 : 0;
    game.over = true;
    needle.parentElement.classList.add(['missed', 'close', 'won'][result]);
    sound.menuTick();
    setTimeout(() => {
      if (playing !== game) return;
      playing = null;
      done(result);
    }, 650);
  };
  const press = () => {
    if (game.over) return;
    if (sweep) return finish();
    game.at = clamp(game.at + push * (1 - game.at * 0.35));
    sound.menuTick();
  };
  const frame = (now) => {
    if (playing !== game || game.over) return;
    const dt = Math.min(0.05, (now - game.last) / 1000);
    game.last = now;
    game.time += dt;
    if (sweep) game.at = 0.5 - 0.5 * Math.cos(game.time * sweep);
    else game.at = Math.max(0, game.at - sink * dt);
    needle.style.left = game.at * 100 + '%';
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
  $('#play').onpointerdown = (event) => {
    event.preventDefault();
    press();
  };
  $('#play').onkeydown = (event) => {
    if (!['Space', 'Enter'].includes(event.code)) return;
    event.preventDefault();
    if (!event.repeat) press();
  };
  if (stop) $('#enough').onclick = finish;
  $('#play').focus({ preventScroll: true });
}

/** The stop panel closes, for example because a race begins. */
export const endMiniGame = () => (playing = null);
