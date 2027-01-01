import { BIKES } from '../vehicles/bike.js';
import { SET, keep } from '../../model/settings.js';
import { plannerMap } from './plannerMap.js';
import { CODE_LENGTH, MAX_RIDERS, cleanName, newCode, readCode } from '../../net/protocol.js';
export const ITEMS = {
  jacket: ['Warm jacket', 'Slower heat loss'],
  raincoat: ['Rain suit', 'Stay dry in storms'],
  thermos: ['Chai thermos', '3 cups for the road'],
  tent: ['Tent', 'Sleep anywhere'],
  tools: ['Tool kit', 'Fix punctures yourself, free'],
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
  const map = plannerMap(canvas, world, R, reliefImage);
  const paint = () => {
    frameRequest = requestAnimationFrame(paint);
    map.draw(choice.route, (performance.now() - openedAt) / 2200);
  };
  draw();
  paint();
  element.hidden = false;
  if (code) checkCode();
  if (friends && !name) side.querySelector('#riderName').focus();
}
