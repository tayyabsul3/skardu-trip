import { BIKES } from '../vehicles/bike.js';
import { SET, keep } from '../../model/settings.js';
import { clamp } from '../../model/world.js';
import { CODE_LENGTH, MAX_RIDERS, cleanName, newCode, readCode } from '../../net/protocol.js';
export const ITEMS = {
  jacket: ['Warm jacket', 'Slower heat loss'],
  raincoat: ['Rain suit', 'Stay dry in storms'],
  thermos: ['Chai thermos', '3 cups for the road'],
  tent: ['Tent', 'Sleep anywhere'],
  tools: ['Tool kit', 'Fix punctures free'],
  jerry: ['Jerry can', '5 L spare petrol'],
  snacks: ['Dry fruit', '4 snacks for the road'],
  meds: ['Medicine', 'Handles altitude sickness'],
};
const MONTHS = [
  ['January', 0],
  ['April', 3],
  ['July', 6],
  ['October', 9],
];
const MONTH_NOTES = ['Snow, passes shut', 'Blossom, cold nights', 'Green, monsoon rain', 'Golden poplars'];
const TINT = ['#b3141a', '#1b2f9c', '#15171b', '#0d5a44', '#c9c5b8', '#c96a12'];
const NAME_KEY = 'skardu-rider-name';

/** friends: null for a solo ride, or { code, look(code) } to ride in a room. */
export async function planner(element, onGo, onBack, friends = null) {
  const [world, bab, kkh] = await Promise.all(
    ['world', 'babusar', 'kkh'].map((field) => fetch(`./data/${field}.json`).then((route) => route.json())),
  );
  const R = { babusar: bab, kkh };
  const reliefImage = new Image();
  reliefImage.src = './data/relief.jpg';
  await reliefImage.decode();
  const choice = {
    month: 6,
    route: 'babusar',
    bike: 'cg125',
    tint: TINT[0],
    pack: ['jacket', 'thermos', 'tools', 'raincoat'],
    start: 'Pindi',
    hour: 5.5,
  };
  const lastName = localStorage.getItem(NAME_KEY);
  let name = lastName ? cleanName(lastName) : '';
  let code = friends?.code || '';
  let found = null; // the friend's room, once the code has been checked
  let codeNote = '';
  const open = () => choice.month >= 5 && choice.month <= 9;
  const lengthOf = (route) => Math.round(R[route].km.at(-1));
  const option = (group, value, t, note, selected, disabled) =>
    `<button class="opt ${selected ? 'on' : ''}" data-${group}="${value}" aria-pressed="${!!selected}" ${disabled ? 'disabled' : ''}><b>${t}</b><span>${note}</span></button>`;
  element.innerHTML =
    '<div class="map"><canvas></canvas><h1>Pindi<br>to Skardu</h1><button class="bk">Back to menu</button></div><div class="side"></div>';
  const canvas = element.querySelector('canvas');
  const side = element.querySelector('.side');
  let openedAt = performance.now();
  let frameRequest;
  const checkCode = async () => {
    found = null;
    const asked = code;
    codeNote = code.length === CODE_LENGTH ? 'Looking for the room' : '';
    if (codeNote)
      try {
        const room = await friends.look(asked);
        if (code !== asked) return;
        codeNote = room.full ? `This room is full. ${MAX_RIDERS} riders is the limit.` : '';
        if (!room.full) {
          found = room;
          Object.assign(choice, room.trip);
          openedAt = performance.now();
        }
      } catch (error) {
        if (code !== asked) return;
        codeNote = error.message;
      }
    draw();
  };
  const field = (id, label, value, length) =>
    `<label class="field"><h2>${label}</h2><input id="${id}" value="${value}" maxlength="${length}" autocomplete="off" spellcheck="false"></label>`;
  const friendsHtml = () => {
    if (!friends) return '';
    const month = MONTHS.find((entry) => entry[1] === choice.month)?.[0];
    const road = choice.route === 'kkh' ? 'Karakoram Highway' : 'Babusar Pass';
    const note = found
      ? `Riding with ${found.names.map(cleanName).join(', ')}. ${road}, ${month}.`
      : codeNote || 'Leave it empty to start a new room.';
    return `<section>${field('riderName', 'Your name', name, 16)}</section>
      <section>${field('roomCode', 'Room code', code, CODE_LENGTH + 3)}<p class="note">${note}</p></section>`;
  };
  const draw = () => {
    const typing = side.contains(document.activeElement) && document.activeElement.id;
    if (!open()) choice.route = 'kkh';
    const y = side.scrollTop;
    const tripHtml = `<section><h2>When are you going?</h2><div class="opts" style="grid-auto-flow:row;grid-template-columns:1fr 1fr">${MONTHS.map(([label, month], i) => option('month', month, label, MONTH_NOTES[i], choice.month === month)).join('')}</div></section>
    <section><h2>Which road?</h2><div class="opts">${option('route', 'babusar', 'Babusar Pass', open() ? `${lengthOf('babusar')} km, over 4,000 m` : 'Closed by snow', choice.route === 'babusar', !open())}${option('route', 'kkh', 'Karakoram Highway', `${lengthOf('kkh')} km, along the Indus`, choice.route === 'kkh')}</div></section>`;
    side.innerHTML = `${friendsHtml()}${found ? '' : tripHtml}
    <section><h2>Your bike</h2><div class="opts">${Object.entries(BIKES)
      .map(([key, bike]) => option('bike', key, bike.name, bike.tag, choice.bike === key))
      .join(
        '',
      )}</div><div class="sw">${TINT.map((color) => `<button data-tint="${color}" class="${choice.tint === color ? 'on' : ''}" style="background:${color}" aria-label="Paint ${color}"></button>`).join('')}</div></section>
    <section><h2>Gears</h2><div class="opts">${option('gears', 'auto', 'Automatic', 'Changes by itself', SET.gears !== 'manual')}${option('gears', 'manual', 'Manual', 'You change with I and O', SET.gears === 'manual')}</div></section>
    <section><h2>Pack 4 things (${choice.pack.length}/4)</h2><div class="packs">${Object.entries(ITEMS)
      .map(([key, i]) =>
        option(
          'item',
          key,
          i[0],
          i[1],
          choice.pack.includes(key),
          !choice.pack.includes(key) && choice.pack.length >= 4,
        ),
      )
      .join('')}</div></section>
    ${found ? '' : `<section><h2>Leave at</h2><div class="opts">${option('hour', 5.5, '5:30 am', 'Beat the traffic', choice.hour === 5.5)}${option('hour', 9, '9:00 am', 'After nashta', choice.hour === 9)}${option('hour', 16, '4:00 pm', 'Into the sunset', choice.hour === 16)}</div></section>`}
    <div class="go"><button class="big" data-go="new" ${friends && code && !found ? 'disabled' : ''}>${found ? 'Join the ride' : friends ? 'Open the room' : 'Start the ride'}</button></div>`;
    side.scrollTop = y;
    if (typing) {
      const input = side.querySelector(`#${typing}`);
      input?.focus();
      input?.setSelectionRange(input.value.length, input.value.length);
    }
  };
  element.querySelector('.bk').onclick = () => {
    cancelAnimationFrame(frameRequest);
    element.hidden = true;
    onBack();
  };
  side.onclick = (event) => {
    const button = event.target.closest('button');
    if (!button) return;
    const data = button.dataset;
    if (data.go) {
      if (!friends) {
        cancelAnimationFrame(frameRequest);
        return onGo({ ...choice });
      }
      if (!name.trim()) return side.querySelector('#riderName').focus();
      cancelAnimationFrame(frameRequest);
      return onGo({ ...choice, rider: cleanName(name), room: found ? code : newCode() }, !found);
    }
    if (data.gears) {
      SET.gears = data.gears;
      keep();
    }
    if (data.month) choice.month = +data.month;
    if (data.route) {
      choice.route = data.route;
      openedAt = performance.now();
    }
    if (data.bike) {
      choice.bike = data.bike;
    }
    if (data.tint) choice.tint = data.tint;
    if (data.hour) choice.hour = +data.hour;
    if (data.item)
      choice.pack = choice.pack.includes(data.item)
        ? choice.pack.filter((x) => x !== data.item)
        : [...choice.pack, data.item];
    draw();
  };
  side.oninput = ({ target }) => {
    if (target.id === 'riderName') {
      name = target.value.trim() && cleanName(target.value);
      localStorage.setItem(NAME_KEY, name);
    }
    if (target.id === 'roomCode') {
      const typed = readCode(target.value);
      if (typed === code) return;
      code = typed;
      checkCode();
      draw();
    }
  };
  const paint = () => {
    frameRequest = requestAnimationFrame(paint);
    const dpr = Math.min(devicePixelRatio, 2);
    const width = canvas.clientWidth * dpr;
    const height = canvas.clientHeight * dpr;
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
    }
    if (!width) return;
    const ctx = canvas.getContext('2d');
    const worldWidth = world.W * world.cell;
    const worldDepth = world.H * world.cell;
    const west = Math.min(...R.kkh.x);
    const east = Math.max(...R.kkh.x);
    const north = Math.min(...R.kkh.z);
    const south = Math.max(...R.kkh.z);
    const scale = Math.max(
      width / worldWidth,
      height / worldDepth,
      Math.min((width * 0.86) / (east - west), (height * 0.8) / (south - north)),
    );
    const offsetX = clamp(width * 0.5 - ((west + east) / 2) * scale, width - worldWidth * scale, 0);
    const offsetZ = clamp(height * 0.54 - ((north + south) / 2) * scale, height - worldDepth * scale, 0);
    ctx.drawImage(reliefImage, offsetX, offsetZ, worldWidth * scale, worldDepth * scale);
    ctx.lineJoin = ctx.lineCap = 'round';
    const toScreen = (line, i) => [offsetX + line.x[i] * scale, offsetZ + line.z[i] * scale];
    ctx.strokeStyle = 'rgba(38,120,132,.75)';
    ctx.lineWidth = 1.8 * dpr;
    for (const river of world.rivers) {
      ctx.beginPath();
      for (let i = 0; i < river.x.length; i += 6) ctx.lineTo(...toScreen(river, i));
      ctx.stroke();
    }
    for (const name of ['kkh', 'babusar'].sort((point) => (point === choice.route ? 1 : -1))) {
      const road = R[name];
      const selected = name === choice.route;
      const drawn = selected ? Math.min(1, (performance.now() - openedAt) / 2200) : 1;
      const points = (road.x.length * drawn) | 0;
      for (const [lineWidth, stroke] of selected
        ? [
            [8, '#fbf5e6'],
            [4.5, '#b4482a'],
          ]
        : [[3, 'rgba(20,33,31,.35)']]) {
        ctx.lineWidth = lineWidth * dpr;
        ctx.strokeStyle = stroke;
        ctx.beginPath();
        for (let i = 0; i < points; i += 3) ctx.lineTo(...toScreen(road, i));
        ctx.stroke();
      }
      if (selected)
        for (const t of road.towns) {
          if (t.i > points) continue;
          const [x, y] = toScreen(road, t.i);
          const mainTowns = [
            'Pindi',
            'Skardu',
            'Babusar Top',
            'Chilas',
            'Naran',
            'Abbottabad',
            'Besham',
            'Dasu',
            'Jaglot',
          ].includes(t.n);
          ctx.fillStyle = '#fbf5e6';
          ctx.strokeStyle = '#14211f';
          ctx.lineWidth = 1.5 * dpr;
          ctx.beginPath();
          ctx.arc(x, y, (mainTowns ? 5 : 3) * dpr, 0, 7);
          ctx.fill();
          ctx.stroke();
          if (!mainTowns) continue;
          ctx.font = `700 ${14 * dpr}px "Avenir Next",sans-serif`;
          const onLeft = x > width * 0.8;
          ctx.textAlign = onLeft ? 'right' : 'left';
          ctx.lineWidth = 4 * dpr;
          ctx.strokeStyle = 'rgba(251,245,230,.9)';
          const textX = x + (onLeft ? -10 : 10) * dpr;
          ctx.strokeText(t.n, textX, y + 5 * dpr);
          ctx.fillStyle = '#14211f';
          ctx.fillText(t.n, textX, y + 5 * dpr);
        }
    }
  };
  draw();
  paint();
  element.hidden = false;
  if (code) checkCode();
  if (friends && !name) side.querySelector('#riderName').focus();
}
