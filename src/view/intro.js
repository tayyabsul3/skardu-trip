// The opening shots of a ride, filmed in the game itself: down from above, along the bike, and in behind the rider.
// The ground further away is still being built meanwhile. Any key starts the ride at once
import * as THREE from 'three';
import { clamp, lerp, smooth } from '../model/world.js';
import { $, game, keys, pad } from '../model/state.js';

const UP = new THREE.Vector3(0, 1, 0);
/** Seconds of each shot. */
const LENGTH = { crane: 3.6, close: 2.6, behind: 2.6 };
const FILMS = { new: ['crane', 'close', 'behind'], back: ['behind'] };

/** kind: 'new' or 'back'. onEnd: called once, when you are in control. */
export function playIntro(kind, { title, line }, onEnd) {
  game.intro = { shots: FILMS[kind], number: 0, time: 0, onEnd };
  $('#cinema b').textContent = title;
  $('#cinema span').textContent = line;
  $('#cinema').hidden = false;
  document.body.classList.add('filming');
}

export function endIntro() {
  const { intro } = game || {};
  if (!intro) return;
  // from the last shot the camera glides on, from the others it cuts
  if (intro.shots[intro.number] !== 'behind') game.cameraCut = true;
  game.intro = null;
  $('#cinema').hidden = true;
  document.body.classList.remove('filming');
  intro.onEnd?.();
}

const wantsToRide = () => keys.go || keys.brake || keys.left || keys.right || pad.go > 0.1 || pad.brake > 0.1;
for (const type of ['pointerdown', 'keydown'])
  addEventListener(type, () => game?.intro && game.intro.time + game.intro.number > 0.3 && endIntro(), true);

/** Where the camera is now: { eye, target }. usual: the shot of the normal camera, which the film ends on. */
export function introShot(dt, { forward }, usual) {
  const { intro, here, world } = game;
  intro.time += dt;
  let shot = intro.shots[intro.number];
  if (intro.time > LENGTH[shot]) {
    intro.time = 0;
    intro.number++;
    shot = intro.shots[intro.number];
  }
  if (!shot || wantsToRide() || game.crash) {
    intro.number = Math.min(intro.number, intro.shots.length - 1);
    endIntro();
    return usual;
  }
  const t = clamp(intro.time / LENGTH[shot]);
  const ease = smooth(0, 1, t);
  const ahead = forward.clone().setY(0).normalize();
  const right = ahead.clone().cross(UP);
  const bike = new THREE.Vector3(here.x, here.y, here.z);
  const place = (along, across, up) =>
    bike.clone().addScaledVector(ahead, along).addScaledVector(right, across).addScaledVector(UP, up);
  let eye;
  let target;
  if (shot === 'crane') {
    eye = place(lerp(30, 9, ease), lerp(7, 2.6, ease), lerp(15, 1.7, ease));
    target = place(lerp(6, 0, ease), 0, 1.1);
  } else if (shot === 'close') {
    eye = place(lerp(2.3, -0.4, t), lerp(2, 2.9, t), lerp(0.45, 1.15, t));
    target = place(lerp(0.7, -0.1, t), 0, lerp(0.6, 1, t));
  } else {
    const from = place(-16, 3, 8);
    eye = from.lerp(usual.eye, ease);
    target = place(4, 0, 1).lerp(usual.target, ease);
  }
  eye.y = Math.max(eye.y, world.height(eye.x, eye.z) + 0.35);
  game.cameraCut = true; // no easing: the film decides where the camera is
  return { eye, target };
}
