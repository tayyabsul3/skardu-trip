// Shared state. Every game module reads the running trip from `game`.
import { STRETCH } from './world.js';

export const $ = (selector) => document.querySelector(selector);
export const query = new URLSearchParams(location.search);

/** Real metres in one world unit. */
export const SCALE = 10 / STRETCH;
/** How many times faster than real time the game clock runs: day and night take 20 real minutes. */
export const CLOCK_SPEED = 83;
/** The bike covers the ground this much faster than its speedometer says. It has nothing to do with the clock. */
const RIDE_PACE = 14 / STRETCH;
/** World units per second -> km/h on the speedometer. */
export const SPEED_TO_KMH = (3.6 * SCALE) / RIDE_PACE;

/**
 * The running trip, or null while loading.
 * Main fields: mode, plan, trip, world, road, terrain, weather, traffic, bike, motion.
 * `mode` is one of: title, ride, stop, photo, menu.
 */
export let game = null;
export const setGame = (next) => (game = next);

/** Held actions by name ("go", "brake"...), not by key code. */
export const keys = {};
export const pad = { go: 0, brake: 0, steer: 0, slide: false, boost: false, on: false, device: null };
/** Camera angle dragged by the player. */
export const orbit = { yaw: 0, pitch: 0, zoom: 1, drag: false, idle: 0 };
/** Live graphics quality, driven by settings and by automatic resolution. */
export const quality = { lod: 1.25, veg: 1050, pixelRatio: 1 };

export const now = () => performance.now() / 1000;
/** Smoothing factor that behaves the same at any frame rate. */
export const damp = (dt, rate) => 1 - Math.exp(-dt * rate);
export const packed = (item) => game.plan.pack.includes(item);
