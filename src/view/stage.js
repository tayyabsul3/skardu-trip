// Renderer, camera, sound and post effects, and how the settings apply to them
import * as THREE from 'three';
import { clamp } from '../model/world.js';
import { makePost, Mirror } from './engine/post.js';
import { shading } from './engine/gfx.js';
import { suitedPreset } from './engine/tier.js';
import { RearView } from './engine/rearView.js';
import { Sound } from './audio/audio.js';
import { PRESET, SET, keep } from '../model/settings.js';
import { $, game, quality, query } from '../model/state.js';
import { render } from './render.js';
import { updateHud } from './ui/hud.js';
import { refreshMenu } from '../controller/screens.js';

export const renderer = new THREE.WebGLRenderer({
  canvas: $('#view'),
  powerPreference: 'high-performance',
  antialias: false,
});
/** The graphics card can drop the game, mostly when its memory is full. Usually it comes back by itself. */
renderer.domElement.addEventListener('webglcontextlost', () => {
  const given = setTimeout(
    () => window.skarduStop('The graphics card stopped.', 'Close other tabs and games, then try again.'),
    5000,
  );
  renderer.domElement.addEventListener('webglcontextrestored', () => clearTimeout(given), { once: true });
});
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.NoToneMapping;
renderer.info.autoReset = false;

export const scene = new THREE.Scene();
export const camera = new THREE.PerspectiveCamera(62, 1, 0.12, 32000);
export const post = makePost(renderer, scene, camera);
export const mirror = new Mirror(renderer, scene);
export const rearView = new RearView(renderer, scene);
export const sound = new Sound();

if (!SET.picked && SET.preset === 'high' && !SET.measured) usePreset(suitedPreset(renderer.getContext()));
SET.measured = true; // from now on the frame rate decides, see adaptResolution() in main.js
keep();
if (query.has('mute')) SET.musicOn = SET.effectsOn = false;

const MOST_PIXELS = 2.6e6; // at a resolution of 100%, however large the screen is
const LEAST_PIXELS = 0.36e6;
const ratioFor = (pixels) => Math.sqrt(pixels / (innerWidth * innerHeight));
export const leastPixelRatio = () => Math.min(ratioFor(LEAST_PIXELS), fullPixelRatio());
export const fullPixelRatio = () =>
  clamp(Math.min(devicePixelRatio, 1.5, ratioFor(MOST_PIXELS)) * SET.res, 0.3, 2.5);

export function usePreset(name) {
  Object.assign(SET, { preset: name }, PRESET[name]);
  keep();
}

/** Simpler or full surfaces. Materials made later look at `shading` by themselves. */
function applyLite() {
  quality.lite = SET.lite;
  post.sp.setSamples(SET.lite ? 0 : 4);
  if (game) for (const { group } of game.traffic.everyone()) castShadows(group, !SET.lite);
  if (game?.bike) castShadows(game.bike.root, !SET.lite, 0.2);
  if (shading.lite === SET.lite) return;
  shading.lite = SET.lite;
  scene.traverse(({ material }) => {
    for (const one of material ? [material].flat() : []) {
      if (one.userData.lacquer) one.clearcoat = SET.lite ? 0 : one.userData.lacquer;
      one.needsUpdate = true;
    }
  });
}
/** smallest: parts with a smaller radius than this (metres) cast no shadow, unless `on`. */
function castShadows(group, on, smallest = Infinity) {
  group.traverse((part) => {
    if (!part.isMesh || !(part.userData.casts ??= part.castShadow)) return;
    if (!on && !part.geometry.boundingSphere) part.geometry.computeBoundingSphere();
    part.castShadow = on || part.geometry.boundingSphere.radius > smallest;
  });
}

/** Draw one frame while the menu is open, so a changed setting shows at once. */
function redrawBehindMenu() {
  if (game?.mode !== 'menu') return;
  game.mode = game.modeBeforeMenu;
  render(1e-4);
  game.mode = 'menu';
}

export function resize() {
  const width = innerWidth;
  const height = innerHeight;
  const aspect = width / height;
  const ratio = quality.pixelRatio;
  renderer.setPixelRatio(ratio);
  renderer.setSize(width, height, false);
  post.comp.setPixelRatio(ratio);
  post.comp.setSize(width, height);
  mirror.setSize(width * ratio, height * ratio);
  post.sp.r1.material.uniforms.uAsp.value = aspect;
  post.u.uAsp.value = aspect;
  camera.aspect = aspect;
  camera.updateProjectionMatrix();
  redrawBehindMenu();
  if (game?.mode === 'menu' && !$('#map').hidden) game.map.redraw();
}

function applyVolume() {
  const hidden = SET.bgmute && document.hidden;
  sound.setVolume({
    master: hidden ? 0 : SET.master / 100,
    music: SET.musicOn ? SET.music / 100 : 0,
    effects: SET.effectsOn ? 1 : 0,
    engine: SET.engine / 100,
    nature: SET.amb / 100,
    alerts: SET.fx / 100,
  });
  const show = (id, name, on) => {
    const button = $(id);
    button.classList.toggle('off', !on);
    button.setAttribute('aria-pressed', on);
    button.title = `${name}: ${on ? 'on' : 'off'}`;
  };
  show('#musicSwitch', 'Music', SET.musicOn);
  show('#effectsSwitch', 'Sound effects', SET.effectsOn);
}

function applyShadows() {
  const { sun } = game.weather;
  const size = +SET.shadows;
  sun.castShadow = size > 0;
  if (!size || sun.shadow.mapSize.x === size) return;
  sun.shadow.mapSize.set(size, size);
  sun.shadow.map?.dispose();
  sun.shadow.map = null;
}

/** Apply one changed setting, or everything when `id` is missing, "all" or "preset". */
export function applySettings(id) {
  const everything = !id || id === 'all' || id === 'preset';
  if (everything || id === 'res' || id === 'auto') {
    quality.pixelRatio = fullPixelRatio();
    if (id) resize();
  }
  quality.lod = SET.detail;
  quality.veg = SET.veg;
  applyLite();

  post.sp.blur = SET.blur > 0;
  post.sp.amt = SET.blur / 100;
  post.bloom.enabled = SET.bloom > 0;
  post.u.uGrain.value = SET.grain / 1000;
  mirror.on = SET.refl !== 'off';
  if (mirror.q !== SET.refl) {
    mirror.q = SET.refl;
    if (mirror.sz) mirror.setSize(...mirror.sz);
  }
  applyVolume();

  const hud = $('#hud');
  hud.style.zoom = SET.hudz / 100;
  hud.classList.toggle('min', SET.hudm === 'min');
  hud.classList.toggle('none', SET.hudm === 'off');
  hud.classList.toggle('nomap', !SET.mini);

  if (!game) return;
  applyShadows();
  game.traffic.amount = (SET.traffic / 100) * (game.cheats.traffic ?? 1);
  game.traffic.rush = game.cheats.rush ?? 1;
  game.map.north = SET.north;
  if (game.mode === 'menu') {
    redrawBehindMenu();
    updateHud();
  }
}

/** kind: 'music', 'effects' or 'all'. Returns true when it is now on. */
export function toggleSound(kind) {
  const on =
    kind === 'music' ? !SET.musicOn : kind === 'effects' ? !SET.effectsOn : !(SET.musicOn || SET.effectsOn);
  if (kind !== 'effects') SET.musicOn = on;
  if (kind !== 'music') SET.effectsOn = on;
  keep();
  applyVolume();
  if (game?.mode === 'menu' || game?.mode === 'title') refreshMenu();
  return on;
}

addEventListener('resize', resize);
addEventListener('visibilitychange', () => applySettings('vol'));
for (const [id, kind] of [
  ['#musicSwitch', 'music'],
  ['#effectsSwitch', 'effects'],
])
  $(id).onclick = (event) => {
    toggleSound(kind);
    event.currentTarget.blur(); // so Space and Enter keep riding the bike
  };
