// The short film while a ride loads. Every moving part is its own element that CSS slides, so the browser keeps it
// smooth even while the game builds the world. Shots follow the trip: Pindi, GT Road, Babusar, Skardu
import { rng } from '../../model/world.js';

const SHOT_TIME = 5200; // milliseconds
const CUT_TIME = 1200;
const PREPARE_AFTER = 900; // the next shot is drawn early and out of sight, so the cut itself costs nothing
const LAST_SHOT = 'skardu-cutscene';
const WIDE = 1600; // one tile of scenery; each strip shows two and slides by one

// ---------- drawing
const svg = (width, height, inner, name = '', style = '') =>
  `<svg class="${name}" viewBox="0 0 ${width} ${height}" style="${style}" aria-hidden="true">${inner}</svg>`;
/** Scenery that repeats without a seam. seconds: how long one tile takes to pass. */
const strip = (height, inner, seconds, bottom, tall) =>
  `<svg class="strip" viewBox="0 0 ${WIDE * 2} ${height}" preserveAspectRatio="none" aria-hidden="true" style="--t:${seconds}s;bottom:${bottom}%;height:${tall}%"><g>${inner}</g><g transform="translate(${WIDE} 0)">${inner}</g></svg>`;
const shape = (points, fill) =>
  `<path fill="${fill}" d="M${points.map((p) => p.map((n) => Math.round(n)).join(' ')).join('L')}Z"/>`;
const rect = (x, y, width, height, fill) =>
  `<rect x="${x | 0}" y="${y | 0}" width="${width | 0}" height="${height | 0}" fill="${fill}"/>`;

/** Folded paper mountains: a lit face, a dark face and, when high enough, snow. */
function peaks(seed, height, { count, low, high, lit, dark, snow }) {
  const R = rng(seed);
  const gap = WIDE / count;
  const tops = Array.from({ length: count }, (_, i) => [
    (i + 0.5 + (R() - 0.5) * 0.45) * gap,
    height * (1 - low - R() * (high - low)),
  ]);
  const order = tops.map((_, i) => i).sort((a, b) => tops[a][1] - tops[b][1]); // the highest stand behind
  let out = '';
  for (const i of order) {
    const [x, y] = tops[i];
    const reach = gap * (1.05 + R() * 0.5);
    const ridge = x + reach * 0.16;
    // drawn again one tile away, so a wide mountain runs on over the seam
    for (const shift of [-WIDE, 0, WIDE]) {
      const at = (dx, dy) => [x + shift + dx, y + dy];
      const base = height - y;
      out += shape([at(-reach, base), at(0, 0), at(reach, base)], lit);
      out += shape([at(0, 0), at(reach, base), [ridge + shift, height]], dark);
      if (snow) {
        const cap = base * 0.36;
        const half = (reach * cap) / base;
        out += shape(
          [
            at(0, 0),
            at(half, cap),
            at(half * 0.5, cap * 0.74),
            at(half * 0.2, cap * 1.2),
            at(-half * 0.25, cap * 0.78),
            at(-half * 0.6, cap * 1.12),
            at(-half, cap),
          ],
          snow,
        );
        out += shape(
          [at(0, 0), at(half, cap), at(half * 0.5, cap * 0.74), at(half * 0.2, cap * 1.2)],
          '#b9cbd6',
        );
      }
    }
  }
  return `<svg x="0" y="0" width="${WIDE}" height="${height}" viewBox="0 0 ${WIDE} ${height}">${out}</svg>`;
}

/** Flat roofs, water tanks, lit windows, a mosque and the wires between the poles. */
function city(seed, height, wall, lamp) {
  const R = rng(seed);
  let out = '';
  for (let x = 0; x < WIDE - 20;) {
    const width = Math.min(60 + R() * 90, WIDE - x);
    const tall = height * (0.3 + R() * 0.45);
    out += rect(x, height - tall, width + 1, tall, wall);
    if (R() < 0.5) out += rect(x + width * 0.2, height - tall - 20, 30, 20, wall); // tank
    for (let wx = x + 12; wx < x + width - 16; wx += 24)
      for (let wy = height - tall + 16; wy < height - 30; wy += 34)
        if (R() < 0.3) out += rect(wx, wy, 11, 15, lamp);
    x += width;
  }
  const mosque = 980;
  out += `<path fill="${wall}" d="M${mosque} ${height}V${height * 0.42}h30c0-60 40-70 55-100 15 30 55 40 55 100h30V${height}z"/>`;
  for (const x of [mosque - 26, mosque + 176])
    out +=
      rect(x, height * 0.1, 18, height, wall) +
      `<path fill="${wall}" d="M${x - 5} ${height * 0.12}l14-40 14 40z"/>`;
  return out;
}

function poles(height, color) {
  let out = '';
  for (let x = 100; x < WIDE; x += 400) {
    out += rect(x, 0, 8, height, color) + rect(x - 34, 14, 76, 6, color);
    for (const y of [14, 30])
      out += `<path d="M${x} ${y}q200 60 400 0" fill="none" stroke="${color}" stroke-width="2"/>`;
  }
  return `<svg x="0" y="0" width="${WIDE}" height="${height}" viewBox="0 0 ${WIDE} ${height}" overflow="visible">${out}</svg>`;
}

function trees(seed, height, color, shade, pines) {
  const R = rng(seed);
  let out = '';
  for (let x = 60; x < WIDE - 60; x += 70 + R() * 190) {
    const tall = height * (0.55 + R() * 0.4);
    const top = height - tall;
    if (pines)
      for (const [from, half] of [
        [0, 22],
        [0.25, 32],
        [0.5, 42],
      ]) {
        const y = top + tall * from;
        out += shape(
          [
            [x, y],
            [x + half, y + tall * 0.42],
            [x - half, y + tall * 0.42],
          ],
          color,
        );
        out += shape(
          [
            [x, y],
            [x + half, y + tall * 0.42],
            [x + 6, y + tall * 0.42],
          ],
          shade,
        );
      }
    else {
      out += rect(x - 5, top + tall * 0.5, 10, tall * 0.5, shade);
      for (const [dx, dy, r] of [
        [0, 0.28, 0.3],
        [-0.24, 0.42, 0.22],
        [0.24, 0.4, 0.24],
      ])
        out += `<circle cx="${(x + dx * tall) | 0}" cy="${(top + dy * tall) | 0}" r="${(r * tall) | 0}" fill="${dx > 0 ? shade : color}"/>`;
    }
  }
  return out;
}

const road = (tar, line, kerb) => {
  let out = rect(0, 0, WIDE, 200, tar) + rect(0, 0, WIDE, 7, line);
  for (let x = 0; x < WIDE; x += 200) out += rect(x, 96, 110, 9, line);
  for (let x = 0; x < WIDE; x += 160)
    out += rect(x, 168, 80, 32, kerb[0]) + rect(x + 80, 168, 80, 32, kerb[1]);
  return out;
};

const WHEEL = `<circle cx="50" cy="50" r="43" fill="none" stroke="#14181a" stroke-width="11"/><circle cx="50" cy="50" r="35" fill="none" stroke="#c9ccd0" stroke-width="4"/>${Array.from({ length: 9 }, (_, i) => `<path d="M50 16V84" stroke="#aeb4b8" stroke-width="1.6" transform="rotate(${i * 20} 50 50)"/>`).join('')}<circle cx="50" cy="50" r="9" fill="#8f979c"/>`;

/** The CG with its load. Riding to the right, rider in a closed helmet. */
const MACHINE = `
  <path d="M84 168 128 118 210 112 246 168" fill="none" stroke="#23282b" stroke-width="8"/>
  <path d="M228 84 250 168" stroke="#c9ccd0" stroke-width="8" stroke-linecap="round"/>
  <path d="M206 168c4-44 58-54 84-22" fill="none" stroke="#a80f14" stroke-width="8" stroke-linecap="round"/>
  <path d="M38 150c8-38 62-44 84-10" fill="none" stroke="#c9ccd0" stroke-width="8" stroke-linecap="round"/>
  <path d="M136 128h56l6 42h-60z" fill="#8f979c"/><path d="M142 134h44M143 143h46M144 152h48" stroke="#5b6266" stroke-width="3"/>
  <path d="M176 166c-20 18-70 14-136 12" fill="none" stroke="#d3d6d9" stroke-width="9" stroke-linecap="round"/>
  <path d="M142 112c8-28 64-34 88-20l-6 24h-76z" fill="#b3121b"/><path d="M152 106h66" stroke="#f0c34a" stroke-width="4"/>
  <path d="M66 104h86l-6 18H76z" fill="#17191b"/>
  <path d="M26 104h64v8H26z" fill="#23282b"/>
  <rect x="26" y="70" width="58" height="34" rx="10" fill="#77734c"/><rect x="20" y="44" width="68" height="30" rx="15" fill="#c8602f"/>
  <path d="M38 42v62M70 42v62" stroke="#201a14" stroke-width="5"/>
  <rect x="62" y="116" width="48" height="42" rx="8" fill="#8a5a30"/><path d="M62 130h48" stroke="#5f3b1c" stroke-width="5"/>
  <circle cx="18" cy="116" r="7" fill="#ff4a30"/>
  <path d="M212 72 240 66" stroke="#c9ccd0" stroke-width="6" stroke-linecap="round"/><circle cx="246" cy="90" r="13" fill="#d8dcdf"/><circle cx="250" cy="90" r="9" fill="#ffe9ad"/>
  <path d="M30 104V6" stroke="#15181a" stroke-width="3"/>`;
const RIDER = `
  <path d="M116 104c20-12 40-8 62 10l-6 40" fill="none" stroke="#2b3550" stroke-width="21" stroke-linecap="round" stroke-linejoin="round"/>
  <path d="M160 160h30" stroke="#3a2418" stroke-width="13" stroke-linecap="round"/>
  <path d="M104 106c-6-34 4-62 28-70l26 8c4 20-4 44-14 62z" fill="#7a4526"/>
  <path d="M78 46c8-10 30-10 36-2l-6 52c-12 4-26 2-32-4z" fill="#23493a"/><rect x="76" y="62" width="16" height="26" rx="4" fill="#1b382d"/>
  <path d="M146 52c12 20 36 30 64 22" fill="none" stroke="#8f5330" stroke-width="15" stroke-linecap="round"/><circle cx="212" cy="73" r="8" fill="#1a1c1e"/>
  <circle cx="152" cy="20" r="24" fill="#f1eee4"/><path d="M158 8c14 2 20 10 18 24l-20-4c-4-8-4-14 2-20z" fill="#12181c"/><path d="M140-1c-10 10-12 30-4 40" fill="none" stroke="#b3121b" stroke-width="5"/>`;
const FLAG = `<path d="M0 0h62v40H0z" fill="#01411c"/><path d="M46 0h16v40H46z" fill="#fff"/><circle cx="23" cy="20" r="11" fill="#fff"/><circle cx="19" cy="17" r="10" fill="#01411c"/>`;

/** Dark shapes close to the camera rush past in front of everything: they give the picture its depth. */
function nearby(seed, height, color, kind) {
  const R = rng(seed);
  let out = '';
  for (let x = 120; x < WIDE - 160; x += 420 + R() * 380) {
    if (kind === 'posts') {
      out += `<rect x="${x | 0}" y="${(height * 0.38) | 0}" width="34" height="${height}" rx="6" fill="${color}"/>`;
      out += `<rect x="${x | 0}" y="${(height * 0.5) | 0}" width="34" height="26" fill="#a5422c"/>`;
      continue;
    }
    for (let i = 0; i < 9; i++) {
      const lean = (i - 4) * 16 + (R() - 0.5) * 16;
      const tall = height * (0.5 + R() * 0.45) * (1 - Math.abs(i - 4) * 0.1);
      out += `<path fill="${color}" d="M${(x - 9 + i * 7) | 0} ${height}Q${(x + lean * 0.4) | 0} ${(height - tall * 0.6) | 0} ${(x + lean * 1.7) | 0} ${(height - tall) | 0}Q${(x + lean * 0.6 + 12) | 0} ${(height - tall * 0.5) | 0} ${(x + 9 + i * 7) | 0} ${height}z"/>`;
    }
  }
  return out;
}

/** A hanging bridge with flags on its ropes. */
function bridge(height, color) {
  const [a, b] = [500, 1180];
  let out = rect(a - 14, 0, 14, height, color) + rect(b, 0, 14, height, color);
  out += `<path d="M0 ${height * 0.4}L${a} 6Q${(a + b) / 2} ${height * 0.9} ${b} 6L${WIDE} ${height * 0.4}" fill="none" stroke="${color}" stroke-width="6"/>`;
  out += rect(0, height * 0.72, WIDE, 9, color);
  for (let x = a + 34; x < b; x += 34) {
    const t = (x - a) / (b - a);
    const y = 6 + 4 * t * (1 - t) * height * 0.45;
    out += rect(x, y, 3, height * 0.72 - y, color);
  }
  return out;
}

/** style: where it stands, and how large. */
const bike = (
  style,
  riding = true,
  lit = false,
) => `<div class="bike ${riding ? 'rides' : ''}" style="${style}"><div class="body">
  ${svg(62, 40, FLAG, 'flag')}${svg(100, 100, WHEEL, 'wheel back')}${svg(100, 100, WHEEL, 'wheel front')}
  ${svg(320, 240, `<g transform="translate(0 26)">${MACHINE}${riding ? RIDER : ''}</g>`, 'machine')}
  ${lit ? '<i class="beam"></i>' : ''}${riding ? '<i class="puff"></i><i class="puff"></i><i class="puff"></i>' : ''}</div></div>`;

const DIAMONDS = Array.from(
  { length: 7 },
  (_, i) =>
    `<path d="m${40 + i * 48} 78 20 26-20 26-20-26z" fill="${['#f0c34a', '#e9e2cf', '#1d7a8c'][i % 3]}"/><circle cx="${40 + i * 48}" cy="104" r="7" fill="#b3121b"/>`,
).join('');
const truck = (style) =>
  `<div class="truck" style="${style}">${svg(
    460,
    250,
    `<path d="M10 40h350v140H10z" fill="#1c5a8c"/><path d="M10 40h350v16H10zM10 166h350v14H10z" fill="#f0c34a"/>${DIAMONDS}
     <path d="M10 40c40-30 300-36 350 0z" fill="#8a7340"/>
     <path d="M360 76h66l16 52v52h-82z" fill="#b3121b"/><path d="M376 90h42l12 36h-54z" fill="#12202a"/>
     <path d="M350 78c0-50 20-62 84-66l8 64z" fill="#f0c34a"/><path d="M364 66c4-24 20-34 58-38l4 36z" fill="#1d7a8c"/>
     <path d="M0 180h446v14H0z" fill="#22262a"/><circle cx="440" cy="160" r="8" fill="#ffe9ad"/>`,
  )}${[9, 23, 84].map((x) => svg(100, 100, WHEEL, 'wheel', `left:${x}%`)).join('')}</div>`;

const sky = (...colors) => `<div class="sky" style="background:linear-gradient(${colors.join(',')})"></div>`;
const sun = (style) => `<i class="sun" style="${style}"></i>`;

function specks(seed, count, name) {
  const R = rng(seed);
  return Array.from(
    { length: count },
    () =>
      `<i class="${name}" style="left:${(R() * 100).toFixed(1)}%;top:${(R() * (name === 'star' ? 55 : 100) - 5).toFixed(1)}%;animation-delay:-${(R() * 6).toFixed(1)}s;--size:${(1.5 + R() * 3).toFixed(1)}px"></i>`,
  ).join('');
}

const CAMP = `<path d="M40 180 170 40l130 140z" fill="#c8602f"/><path d="M170 40l130 140h-70z" fill="#8f3f1c"/><path d="M170 60l-34 120h68z" fill="#ffcf7a"/>
  <path d="M400 184l60-14M404 168l56 18" stroke="#4a2c18" stroke-width="9" stroke-linecap="round"/>`;

// ---------- the shots
const SHOTS = [
  {
    title: 'Pindi',
    line: 'Subah saadhe paanch. Sheher abhi so raha hai.',
    draw: () =>
      sky('#16323c', '#b5603c 62%', '#f0b066 82%') +
      sun('left:64%;bottom:26%;--sun:#ffdf9a') +
      strip(300, city(3, 300, '#3a3f46', '#f0b066'), 60, 24, 34) +
      strip(300, city(8, 300, '#20282e', '#ffd27a'), 26, 21, 30) +
      strip(300, poles(300, '#11181b'), 9, 20, 42) +
      strip(200, road('#2b3033', '#d9cfb4', ['#e0b23c', '#15191b']), 3.2, 0, 22) +
      bike('left:34%;bottom:9%', true, true) +
      strip(240, nearby(12, 240, '#0b1113', 'posts'), 2.3, -4, 24),
  },
  {
    title: 'GT Road',
    line: 'Truck se bachna, seedha chalna.',
    draw: () =>
      sky('#3f8fa6', '#bfd9c9 60%', '#f2e3b6 80%') +
      sun('left:50%;bottom:62%;--sun:#fff6d8') +
      strip(
        300,
        peaks(5, 300, { count: 7, low: 0.25, high: 0.6, lit: '#a9bfae', dark: '#93ad9f' }),
        90,
        22,
        26,
      ) +
      strip(260, trees(4, 260, '#6f8f4a', '#54763a'), 22, 21, 17) +
      strip(260, trees(9, 260, '#4d7034', '#385626'), 9, 20, 25) +
      strip(200, road('#4a4d4c', '#f4ecd6', ['#e0b23c', '#1b1f20']), 2.4, 0, 22) +
      truck('right:0;bottom:13%') +
      bike('left:22%;bottom:6%') +
      strip(240, nearby(17, 240, '#1d3016'), 1.7, -5, 24),
  },
  {
    title: 'Besham',
    line: 'Barish aur Sindhu ka shor. Mor pe aahista.',
    draw: () =>
      sky('#1c2b33', '#4a6068 58%', '#7f9290 82%') +
      '<i class="flash"></i>' +
      strip(
        400,
        peaks(52, 400, { count: 5, low: 0.55, high: 0.98, lit: '#4f6670', dark: '#3b505a' }),
        90,
        20,
        60,
      ) +
      '<i class="haze"></i>' +
      strip(300, bridge(300, '#1c282d'), 30, 21, 22) +
      strip(260, trees(23, 260, '#24453b', '#18332b', true), 10, 19, 24) +
      strip(200, road('#262d31', '#aeb8b6', ['#dfe3e0', '#a5372c']), 2.8, 0, 22) +
      '<i class="wetRoad"></i>' +
      bike('left:33%;bottom:8%', true, true) +
      strip(240, nearby(31, 240, '#0b1315', 'posts'), 2, -4, 24) +
      '<i class="rain"></i><i class="rain far"></i>',
  },
  {
    title: 'Babusar Top',
    line: 'Chaar hazaar meter. Jacket band kar lo.',
    tilt: true,
    draw: () =>
      sky('#27506b', '#8fb4c4 60%', '#dfe8e6 84%') +
      strip(
        400,
        peaks(12, 400, { count: 5, low: 0.5, high: 0.95, lit: '#8ba3b0', dark: '#5f7c8d', snow: '#fff' }),
        80,
        20,
        62,
      ) +
      strip(
        300,
        peaks(21, 300, { count: 7, low: 0.3, high: 0.7, lit: '#5d7480', dark: '#435a67', snow: '#eef4f5' }),
        34,
        18,
        36,
      ) +
      strip(260, trees(14, 260, '#2f5548', '#213f36', true), 11, 19, 22) +
      strip(200, road('#3b4146', '#dfe3e0', ['#eef2f2', '#c5372c']), 3.4, 0, 22) +
      bike('left:36%;bottom:17%') +
      strip(240, nearby(28, 240, '#dfe7ea'), 2.5, -3, 20) +
      specks(6, 46, 'snow'),
  },
  {
    title: 'Skardu',
    line: 'Aakhri chai sitaron ke neeche.',
    draw: () =>
      sky('#0b1626', '#1b3350 60%', '#3f5a6c 84%') +
      specks(2, 60, 'star') +
      '<i class="moon"></i>' +
      strip(
        400,
        peaks(33, 400, { count: 5, low: 0.45, high: 0.9, lit: '#37506a', dark: '#243a52', snow: '#9db4c8' }),
        600,
        20,
        56,
      ) +
      strip(
        300,
        peaks(40, 300, { count: 6, low: 0.2, high: 0.5, lit: '#1e3145', dark: '#15253a' }),
        420,
        18,
        30,
      ) +
      '<div class="ground"></div>' +
      `<div class="camp">${svg(520, 200, CAMP)}<i class="glow"></i>${svg(60, 90, '<path d="M30 0c6 26 28 34 26 60a26 26 0 0 1-52 2C2 42 24 34 30 0z" fill="#ff8a2c"/><path d="M31 36c2 14 13 18 12 32a13 13 0 0 1-26 0c0-12 12-16 14-32z" fill="#ffe08a"/>', 'flame')}</div>` +
      bike('left:20%;bottom:14%', false),
  },
];

// ---------- playing them
const TIPS = [
  'Geeli sarak pe brake mor se pehle lagao, mor mein nahi.',
  'Tyre phisle to handle dheela karo. Dobara pakar lega.',
  'Puncture ho jaye to ruk jao: kit, ustad ya tow truck.',
  'Overtake saaf ho to nitro bharta hai.',
  'Aage landslide ka board dikhe to raftaar kam karo.',
  'Z dabaye rakho: chai, radio, camera, sab aik jagah.',
  'Workshop se guzro to hawa aur chain zaroor check karwao.',
];
let screen = null;
let number = -1;
let started = 0;
let next = null; // the coming shot, already drawn

/** Each letter rises on its own, one after the other. */
const letters = (text) =>
  [...text].map((letter, i) => `<i style="--i:${i}">${letter === ' ' ? '&nbsp;' : letter}</i>`).join('');

function prepare() {
  const coming = (number + 1) % SHOTS.length;
  const { title, line, draw, tilt } = SHOTS[coming];
  next = document.createElement('div');
  next.className = 'shot waiting';
  next.innerHTML = `<div class="film"><div class="${tilt ? 'tilt' : ''}">${draw()}</div><i class="lens"></i></div><div class="caption"><b aria-label="${title}">${letters(title)}</b><span>${line}</span></div>`;
  screen.prepend(next);
}

function nextShot() {
  if (!next?.isConnected) prepare();
  const before = [...screen.querySelectorAll('.shot:not(.waiting)')];
  number = (number + 1) % SHOTS.length;
  sessionStorage.setItem(LAST_SHOT, number);
  started = performance.now();
  next.classList.remove('waiting');
  next = null;
  // the new shot lies under the old one, which fades away
  for (const old of before) old.classList.add('over');
  setTimeout(() => before.forEach((old) => old.remove()), CUT_TIME);
  const tip = screen.querySelector('.tip');
  tip.textContent = TIPS[Math.floor(Math.random() * TIPS.length)];
  tip.replaceWith(tip); // starts its animation again
}

/** Call it often while loading: it cuts to the next shot when it is time. */
export function playCutscene() {
  screen ||= document.querySelector('#load');
  const age = performance.now() - started;
  if (!screen.querySelector('.shot:not(.waiting)')) {
    number = Number(sessionStorage.getItem(LAST_SHOT) ?? -1); // another shot than last time
    next?.remove();
    next = null;
    nextShot();
  } else if (age > SHOT_TIME) nextShot();
  else if (!next && age > PREPARE_AFTER) prepare();
}

/** Loading is over: fade out, then give the memory back. */
export function endCutscene() {
  const load = document.querySelector('#load');
  load.classList.add('off');
  setTimeout(() => {
    if (!load.classList.contains('off')) return;
    load.querySelectorAll('.shot').forEach((shot) => shot.remove());
    next = null;
  }, 1300);
}

/** The road from Pindi to Skardu as a line of mountains that fills up. */
const RANGE =
  'M0 46 20 43 38 45 60 38 78 41 100 33 118 36 140 27 158 30 176 20 190 24 206 7 216 15 228 11 240 29 256 26 270 33 284 29 300 35 300 50 0 50z';
const route = document.querySelector('#load .route');
route.innerHTML = ['', 'done']
  .map(
    (name) =>
      `<span class="${name}"><svg viewBox="0 0 300 50" preserveAspectRatio="none" aria-hidden="true"><path d="${RANGE}"/></svg></span>`,
  )
  .join('');

playCutscene(); // at once, before the game itself has started
