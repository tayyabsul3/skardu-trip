// For testing from the browser console, as window.__game
import * as THREE from 'three';
import { U } from '../view/engine/gfx.js';
import { saves } from '../model/save.js';
import { SET } from '../model/settings.js';
import { game, keys, orbit } from '../model/state.js';
import { updateHud } from '../view/ui/hud.js';
import { render } from '../view/render.js';
import * as stage from '../view/stage.js';
import { act } from './actions.js';
import { getHelp, puncture } from './breakdown.js';
import { startCrash } from './crash.js';
import { shareMyRide } from './friends.js';
import { menu, pause, resume } from './screens.js';
import { simulate } from './simulation.js';
import { openStop } from './stops.js';

/** advance: moves the game forward by dt without drawing. */
export const testTools = (advance) => ({
  get game() {
    return game;
  },
  ...{
    act,
    keys,
    orbit,
    menu,
    pause,
    resume,
    openStop,
    startCrash,
    puncture,
    getHelp,
    saves,
    SET,
    THREE,
    stage,
    U,
  },
  /** Physics only, no drawing. */
  simulate(dt, steps) {
    for (let i = 0; i < steps && game.mode === 'ride'; i++) {
      simulate(dt);
      game.world.at(game.trip.s, game.trip.d, game.here);
    }
  },
  step(dt, steps = 1) {
    for (let i = 0; i < steps; i++) {
      advance(dt);
      render(dt);
      shareMyRide(dt);
    }
    if (game.mode !== 'title') updateHud();
  },
  /** Freeze the game and look from any point: offsets are forward, right and up from the bike. */
  look([forward, right, up], [toForward, toRight, toUp], fov = 45) {
    const { camera, post } = stage;
    const ahead = game.forward.clone().setY(0).normalize();
    const aside = new THREE.Vector3(-ahead.z, 0, ahead.x);
    const point = (f, r, u) =>
      game.bike.root.position
        .clone()
        .addScaledVector(ahead, f)
        .addScaledVector(aside, r)
        .add({ x: 0, y: u, z: 0 });
    game.onHold = true;
    camera.clearViewOffset();
    camera.position.copy(point(forward, right, up));
    camera.up.set(0, 1, 0);
    camera.fov = fov;
    camera.updateProjectionMatrix();
    camera.lookAt(point(toForward, toRight, toUp));
    camera.updateMatrixWorld();
    post.sp.cut = true;
    post.comp.render(0.016);
  },
});
