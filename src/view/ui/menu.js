// Main menu, pause menu and settings. Works with mouse, keyboard and gamepad
import {
  SET,
  TABS,
  PAD,
  PRESET,
  keep,
  resetTab,
  bind,
  codes,
  keyName,
  rebind,
} from '../../model/settings.js';
import { isFullScreen, onFullScreenChange, toggleFullScreen } from './fullScreen.js';
import { savesPanel, describe } from '../../model/save.js';

const SETTINGS_ITEM = ['settings', 'Settings', 'Graphics, audio, controls and gameplay'];
const CONTROLS_ITEM = ['controls', 'Controls', 'See and change every key'];
const SONGS_ITEM = ['songs', 'My songs', 'Your own music on the radio'];
const LOAD_ITEM = ['load', 'Load game', 'Autosave, slots and checkpoints'];

const ABOUT = `
  <p>The roads, rivers, lakes and towns are real. Kilometres match the real trip, and the 3D road is about a third as long.</p>
  <p>Roads and rivers: © OpenStreetMap contributors, routed with OSRM. Elevation: Terrain Tiles on AWS (SRTM and others).</p>
  <p>Your saves and settings stay in this browser.</p>`;
const BACK_BUTTON = '<button data-act="back">Back</button>';

const MOVES = {
  ArrowUp: 'up',
  ArrowDown: 'down',
  ArrowLeft: 'left',
  ArrowRight: 'right',
  Escape: 'back',
  KeyW: 'up',
  KeyS: 'down',
  KeyA: 'left',
  KeyD: 'right',
};

/** One settings row, as written in core/settings.js: [id, label, type, options, help]. */
const readRow = ([id, label, type, options, help]) => ({ id, label, type, options, help });

const onOff = (on) => `<span class="tog ${on ? 'on' : ''}">${on ? 'On' : 'Off'}</span>`;

/** The right-hand side of a settings row. */
function rowValue({ id, type, options }) {
  if (type === 'tog') return onOff(SET[id]);
  if (type === 'act') return onOff(isFullScreen());
  if (type === 'sel')
    return `<span class="sel"><i data-step="-1">‹</i><em>${options[SET[id]]}</em><i data-step="1">›</i></span>`;
  const keys = codes(id).map((code) => `<kbd>${keyName(code)}</kbd>`);
  return `<span class="keys">${keys.join('') || '<kbd>Not set</kbd>'}</span>`;
}

function rowHtml(row) {
  const { id, label, type, options, help } = row;
  if (type !== 'rng')
    return `<button class="r" data-f data-id="${id}" data-d="${help}"><b>${label}</b>${rowValue(row)}</button>`;
  const [min, max, step, format] = options;
  return `
    <label class="r" data-f tabindex="-1" data-id="${id}" data-d="${help}">
      <b>${label}</b>
      <span class="sl">
        <input tabindex="-1" type="range" data-id="${id}" min="${min}" max="${max}" step="${step}"
          value="${SET[id]}" aria-label="${label}"><em>${format(SET[id])}</em>
      </span>
    </label>`;
}

export class Menu {
  /** api: what the menu can ask the game to do (see game/screens.js) */
  constructor(element, api) {
    this.element = element;
    this.api = api;
    this.pages = []; // the last one is on screen, "back" returns to the one before
    this.tab = 'Graphics';
    this.focused = null;
    onFullScreenChange(() => {
      if (this.isOpen && this.page === 'settings' && this.tab === 'Display') this.redraw('full');
    });
    this.waitingForKey = null; // id of the control that is being changed

    element.addEventListener('mouseover', (event) => {
      const item = event.target.closest('[data-f]');
      if (item && item !== document.activeElement && !this.waitingForKey) item.focus({ preventScroll: true });
    });
    element.addEventListener('focusin', (event) => {
      const item = event.target.closest('[data-f]');
      if (!item || item === this.focused) return;
      this.focused = item;
      api.tick();
      const help = element.querySelector('.desc');
      if (help && item.dataset.d) help.textContent = item.dataset.d;
    });
    element.addEventListener('click', (event) => this.click(event));
    element.addEventListener('input', ({ target }) => {
      if (target.type !== 'range') return;
      const { id } = target.dataset;
      const format = this.row(id).options[3];
      this.change(id, +target.value);
      target.nextElementSibling.textContent = format(+target.value);
    });
    addEventListener('keydown', (event) => this.key(event), true);
  }

  get isOpen() {
    return !this.element.hidden;
  }
  get page() {
    return this.pages.at(-1);
  }

  open(root) {
    this.pages = [root];
    this.element.hidden = false;
    this.draw();
  }
  push(page) {
    this.pages.push(page);
    this.draw();
  }
  close() {
    this.element.hidden = true;
    this.pages = [];
    this.focused = null;
  }
  back() {
    if (this.pages.length > 1) {
      this.pages.pop();
      this.draw();
    } else if (this.page === 'pause') this.api.resume();
  }

  /** Redraw the settings after something outside the menu changed one of them. */
  refresh() {
    if (this.isOpen && this.page === 'settings') this.redraw(this.focused?.dataset.id);
  }

  // ---------- drawing
  draw(focusId) {
    const { element, page } = this;
    const isRoot = page === 'title' || page === 'pause';
    element.className = `gm ${isRoot ? 'root' : 'sub'} ${this.pages[0]}`;
    this.focused = null;
    this.waitingForKey = null;
    if (isRoot) element.innerHTML = this.rootHtml(page);
    else if (page === 'settings') element.innerHTML = this.settingsHtml();
    else if (page === 'songs') this.drawSongs();
    else if (page === 'about')
      element.innerHTML = `<header><h1>About</h1></header><div class="body one"><div class="txt">${ABOUT}</div></div><footer>${BACK_BUTTON}</footer>`;
    else {
      const title = page === 'save' ? 'Save game' : 'Load game';
      element.innerHTML = `<header><h1>${title}</h1></header><div class="body one"></div><footer>${BACK_BUTTON}</footer>`;
      savesPanel(element.querySelector('.body'), { mode: page, id: this.api.id(), make: this.api.make });
    }
    const items = this.items();
    const target = items.find((item) => item.dataset.id === focusId) || items[0];
    target?.focus({ preventScroll: true });
  }

  /** Draw again without losing the scroll position. */
  redraw(focusId) {
    const { scrollTop } = this.element.querySelector('.rows');
    this.draw(focusId);
    this.element.querySelector('.rows').scrollTop = scrollTop;
  }

  rootHtml(page) {
    const { api } = this;
    const autosave = api.auto();
    const room = api.room();
    const entries =
      page === 'title'
        ? [
            autosave && ['continue', 'Continue', `${autosave.place}, ${describe(autosave)}`],
            ['new', 'New ride', 'Pick the season, road, bike and bags'],
            ['friends', 'Ride with friends', 'One road, one sky, one radio'],
            api.any() && LOAD_ITEM,
            SONGS_ITEM,
            SETTINGS_ITEM,
            CONTROLS_ITEM,
            ['about', 'About', 'Where the map comes from'],
          ]
        : [
            ['resume', 'Resume', api.where()],
            room && ['invite', 'Copy invite link', `Room ${room}. ${api.roomSummary()}`],
            ['vehicle', 'Change vehicle', api.ride()],
            ['save', 'Save game', 'Three slots'],
            LOAD_ITEM,
            ['map', 'Trip map', 'Route and checkpoints'],
            SONGS_ITEM,
            SETTINGS_ITEM,
            CONTROLS_ITEM,
            room && ['leaveRoom', 'Leave the room', 'Ride on alone'],
            ['quit', 'Quit to main menu', 'Your ride is saved'],
          ];
    const buttons = entries
      .filter(Boolean)
      .map(
        ([id, label, help]) => `<button data-f data-go="${id}"><b>${label}</b><span>${help}</span></button>`,
      );
    const title = page === 'title' ? 'Pindi<br>to Skardu' : room ? 'Waiting' : 'Paused';
    return `<div class="left"><h1>${title}</h1><nav>${buttons.join('')}</nav></div>`;
  }

  // ---------- my songs
  drawSongs(message = '') {
    const { songs } = this.api;
    songs.onChange(() => this.isOpen && this.page === 'songs' && this.draw());
    const safe = (text) => text.replace(/[&<>"]/g, (sign) => `&#${sign.charCodeAt(0)};`);
    const rows = songs
      .list()
      .map(
        ({ id, title, on }) => `<div class="song ${on ? 'on' : ''}">
          <button data-song="${id}"><b>${safe(title)}</b><span>${on ? 'Playing' : 'Play'}</span></button>
          <button data-drop="${id}" aria-label="Remove ${safe(title)}">Remove</button></div>`,
      )
      .join('');
    this.element.innerHTML = `<header><h1>My songs</h1></header>
      <div class="body one songs">
        <p>Choose sound or film files from this device. Of a film you only hear the sound. They stay in this browser and are not sent to anyone.</p>
        <button class="add" data-act="addSongs">Add files</button>
        <input type="file" accept="audio/*,video/*" multiple hidden>
        <p role="status">${message}</p>
        ${rows}
      </div><footer>${BACK_BUTTON}</footer>`;
    const picker = this.element.querySelector('input');
    picker.onchange = async () => {
      if (!picker.files.length) return;
      this.element.querySelector('[role=status]').textContent = 'Adding…';
      const result = await songs.add(picker.files);
      if (this.isOpen && this.page === 'songs') this.drawSongs(result);
    };
  }

  settingsHtml() {
    const { tab } = this;
    const rows = TABS[tab].map(readRow);
    const tabs = Object.keys(TABS).map(
      (name) => `<button role="tab" data-tab="${name}" aria-selected="${name === tab}">${name}</button>`,
    );
    const gamepad = PAD.map(([button, use]) => `<dt>${button}</dt><dd>${use}</dd>`).join('');
    return `
      <header><h1>Settings</h1><div class="tabs" role="tablist">${tabs.join('')}</div></header>
      <div class="body">
        <div class="rows">${rows.map(rowHtml).join('')}</div>
        <aside>
          <p class="desc">${rows[0].help}</p>
          ${tab === 'Controls' ? `<h3>Gamepad</h3><dl>${gamepad}</dl>` : ''}
        </aside>
      </div>
      <footer>${BACK_BUTTON}<button data-act="reset">Reset ${tab.toLowerCase()}</button></footer>`;
  }

  // ---------- changing settings
  row(id) {
    return readRow(TABS[this.tab].find((row) => row[0] === id));
  }

  change(id, value) {
    SET[id] = value;
    if (id === 'preset') SET.picked = true;
    if (id === 'preset' && PRESET[value]) Object.assign(SET, PRESET[value]);
    else if (id in PRESET.high) SET.preset = 'custom';
    keep();
    this.api.apply(id);
  }

  /** Move a setting one step left (-1) or right (1). */
  step(item, direction) {
    if (!item?.dataset.id || this.page !== 'settings') return;
    const { id, type, options } = this.row(item.dataset.id);
    if (type === 'rng') {
      const slider = item.querySelector('input');
      slider.value = +slider.value + direction * options[2];
      slider.dispatchEvent(new Event('input', { bubbles: true }));
      return;
    }
    if (type === 'sel') {
      const choices = Object.keys(options).filter((choice) => choice !== 'custom');
      const index = choices.indexOf(String(SET[id]));
      const next = choices[(index + direction + choices.length) % choices.length];
      this.change(id, id === 'shadows' ? +next : next);
    } else if (type === 'tog') this.change(id, !SET[id]);
    else return;
    this.redraw(id);
  }

  resetTab() {
    const ids =
      this.tab === 'Controls'
        ? ['steer', 'look', 'inv', 'rumble', 'keys']
        : TABS[this.tab]
            .map(readRow)
            .filter((row) => row.type !== 'act')
            .map((row) => row.id);
    resetTab(ids);
    rebind();
    this.api.apply('all');
    this.draw();
  }

  // ---------- input
  /** Everything that can hold the focus, in order. */
  items() {
    return [...this.element.querySelectorAll('[data-f], .body button:not([data-f]), footer button')];
  }

  openTab(tab) {
    this.tab = tab;
    this.push('settings');
  }

  click(event) {
    const button = event.target.closest('button,[data-f]');
    if (!button || !this.isOpen) return;
    const { tab, act, go, id } = button.dataset;
    if (tab) {
      this.tab = tab;
      return this.draw();
    }
    if (act === 'back') return this.back();
    if (act === 'addSongs') return this.element.querySelector('input[type=file]').click();
    const { song, drop } = button.dataset;
    if (song) return this.api.songs.play(+song);
    if (drop) return this.api.songs.remove(+drop).then(() => this.draw());
    if (act === 'reset') return this.resetTab();
    if (go === 'settings') return this.openTab('Graphics');
    if (go === 'controls') return this.openTab('Controls');
    if (['save', 'load', 'about', 'songs'].includes(go)) return this.push(go);
    if (go === 'invite')
      return this.api.invite().then((result) => (button.querySelector('span').textContent = result));
    if (go === 'leaveRoom') {
      this.api.leaveRoom();
      return this.draw();
    }
    if (go === 'vehicle' && this.api.cannotChange())
      return (button.querySelector('span').textContent = this.api.cannotChange());
    if (go) return this.api[go]();
    if (!id || this.page !== 'settings') return;

    const { type } = this.row(id);
    if (type === 'act') return toggleFullScreen();
    if (type === 'key') {
      this.waitingForKey = id;
      button.querySelector('.keys').innerHTML = '<kbd class="ask">Press a key</kbd>';
    } else if (type !== 'rng') this.step(button, +(event.target.dataset.step || 1));
  }

  key(event) {
    if (!this.isOpen || this.api.busy()) return;
    const { code } = event;
    const swallow = () => {
      event.preventDefault();
      event.stopImmediatePropagation();
    };
    if (this.waitingForKey) {
      swallow();
      const id = this.waitingForKey;
      this.waitingForKey = null;
      if (code !== 'Escape') bind(id, code);
      return this.redraw(id);
    }
    if (MOVES[code]) {
      swallow();
      this.nav(MOVES[code]);
    } else if (['Enter', 'Tab', 'Space'].includes(code)) event.stopPropagation();
    else event.stopImmediatePropagation();
  }

  /** move: up, down, left, right, ok, back, tabL or tabR (also used by the gamepad) */
  nav(move) {
    const items = this.items();
    const index = items.indexOf(document.activeElement.closest?.('[data-f],button'));
    if (move === 'back') return this.back();
    if (move === 'ok') return document.activeElement.click();
    if (move === 'tabL' || move === 'tabR') {
      if (this.page !== 'settings') return;
      const tabs = Object.keys(TABS);
      const step = move === 'tabR' ? 1 : -1;
      this.tab = tabs[(tabs.indexOf(this.tab) + step + tabs.length) % tabs.length];
      return this.draw();
    }
    if (move === 'left' || move === 'right') return this.step(items[index], move === 'right' ? 1 : -1);
    const next = items[(index + (move === 'down' ? 1 : -1) + items.length) % items.length];
    next?.focus({ preventScroll: true });
    next?.scrollIntoView({ block: 'nearest' });
  }
}
