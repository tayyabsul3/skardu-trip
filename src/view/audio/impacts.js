// Crash sounds, built once as short recordings: a deep hit, bending metal, broken glass, and the bike sliding
const TAU = Math.PI * 2;
/** How metal panels ring: [pitch, seconds until quiet, loudness]. The pitches must not form a chord. */
const PANEL = [
  [163, 0.34, 0.9],
  [287, 0.27, 0.8],
  [451, 0.22, 0.7],
  [718, 0.16, 0.5],
  [1130, 0.12, 0.36],
  [1790, 0.08, 0.24],
];

/** Adds a sound that starts at `at` seconds. shape(t) returns its value t seconds in. */
function add(data, rate, at, length, shape) {
  const from = Math.floor(at * rate);
  const to = Math.min(data.length, from + Math.floor(length * rate));
  for (let i = Math.max(0, from); i < to; i++) data[i] += shape((i - from) / rate);
}

const thud = (data, rate, at, level, low = 44) => {
  let phase = 0;
  add(data, rate, at, 0.5, (t) => {
    phase += (TAU * (low + 95 * Math.exp(-t * 26))) / rate;
    return Math.sin(phase) * Math.exp(-t * 9) * Math.min(1, t / 0.002) * level;
  });
};

/** Noise with the top taken off. dull: 0 bright, near 1 dark. */
const burst = (data, rate, at, length, dull, level) => {
  let slow = 0;
  add(data, rate, at, length, (t) => {
    slow = slow * dull + (Math.random() * 2 - 1) * (1 - dull);
    return slow * Math.exp((-t * 5) / length) * Math.min(1, t / 0.0015) * level;
  });
};

const panel = (data, rate, at, level, tune = 1) => {
  for (const [pitch, length, loudness] of PANEL) {
    const own = pitch * tune * (0.96 + Math.random() * 0.08);
    const start = Math.random() * TAU;
    add(
      data,
      rate,
      at,
      length * 2,
      (t) =>
        Math.sin(TAU * own * t + start) *
        Math.exp((-t * 5) / length) *
        Math.min(1, t / 0.001) *
        loudness *
        level,
    );
  }
};

/** Many small knocks close together: metal that folds. */
const crunch = (data, rate, at, length, count, level) => {
  for (let i = 0; i < count; i++) {
    const when = (i / count) ** 1.5 * length + Math.random() * 0.012;
    const left = 1 - when / length;
    burst(data, rate, at + when, 0.025 + Math.random() * 0.05, 0.62, level * (0.35 + left));
    if (i % 3 === 0) panel(data, rate, at + when, level * 0.13 * (0.4 + left), 0.8 + Math.random() * 0.9);
  }
};

const glass = (data, rate, at, count, level) => {
  for (let i = 0; i < count; i++) {
    const pitch = 2600 + Math.random() * 3600;
    const loud = level * (0.3 + Math.random() * 0.7) * (1 - (i / count) * 0.7);
    add(
      data,
      rate,
      at + (i / count) ** 1.3 * 0.7 + Math.random() * 0.03,
      0.12,
      (t) => Math.sin(TAU * pitch * t) * Math.exp(-t * 48) * Math.min(1, t / 0.0008) * loud,
    );
  }
};

/** The bike on its side: a rough scrape that catches on the road and dies away. */
const slide = (data, rate, at, length, level) => {
  let slow = 0;
  let deep = 0;
  let grip = 1;
  add(data, rate, at, length, (t) => {
    if (Math.random() < 38 / rate) grip = 0.35 + Math.random() * 0.65;
    const white = Math.random() * 2 - 1;
    slow = slow * 0.72 + white * 0.28;
    deep = deep * 0.97 + white * 0.03;
    const fade = (1 - t / length) ** 1.6 * Math.min(1, t / 0.08);
    return (slow - deep) * grip * fade * level;
  });
};

const RECIPES = {
  vehicle(data, rate) {
    thud(data, rate, 0, 1.1);
    burst(data, rate, 0, 0.22, 0.8, 1.7);
    panel(data, rate, 0.004, 0.5);
    crunch(data, rate, 0.02, 0.42, 20, 0.62);
    glass(data, rate, 0.09, 15, 0.09);
    thud(data, rate, 0.4, 0.5, 58); // the bike lands
    panel(data, rate, 0.41, 0.2, 1.5);
    slide(data, rate, 0.42, 1.5, 0.55);
  },
  hard(data, rate) {
    thud(data, rate, 0, 1.2, 50);
    burst(data, rate, 0, 0.16, 0.86, 2);
    crunch(data, rate, 0.015, 0.22, 9, 0.45);
    panel(data, rate, 0.01, 0.26, 1.4);
    slide(data, rate, 0.3, 1.1, 0.45);
  },
  soft(data, rate) {
    thud(data, rate, 0, 1, 56);
    burst(data, rate, 0, 0.14, 0.92, 1.8);
    slide(data, rate, 0.25, 1.1, 0.45);
  },
  /** A knock that does not throw you off. */
  bump(data, rate) {
    thud(data, rate, 0, 0.6, 70);
    burst(data, rate, 0, 0.07, 0.75, 0.9);
    panel(data, rate, 0.002, 0.34, 1.2);
    crunch(data, rate, 0.02, 0.1, 4, 0.25);
  },
};
export const IMPACT_SECONDS = { vehicle: 2.1, hard: 1.5, soft: 1.5, bump: 0.6 };

/** Fills data with one crash, softly rounded so that it never clips. */
export function fillImpact(name, data, rate) {
  RECIPES[name](data, rate);
  for (let i = 0; i < data.length; i++) data[i] = Math.tanh(data[i] * 0.9);
}
