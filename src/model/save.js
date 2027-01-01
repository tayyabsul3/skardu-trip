// Saves live in this browser: one autosave, three manual slots, and every checkpoint of the last few trips
// test links (?km=...) use their own storage so they never touch real saves
const query = new URLSearchParams(location.search);
export const TEST = query.has('km') || query.has('test') ? 'test-' : '';
const SAVES_KEY = TEST + 'skardu-saves-v2';
const AUTO_KEY = TEST + 'skardu-auto-v2';
const OLD_KEY = TEST + 'skardu-trip-save'; // from the first version of the game
const PENDING_KEY = 'skardu-pending'; // the save to open after the page restarts
const TRIPS_KEPT = 3;
const OLD_START = 'Chakri Road';

function read(key, storage = localStorage) {
  try {
    // the first stop had another name once, older saves still hold it
    return JSON.parse(storage.getItem(key).replaceAll(OLD_START, 'Pindi'));
  } catch {
    return null;
  }
}
/** Returns false when the browser storage is full. */
function write(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

/**
 * A save is { id, o: the plan, st: the trip state, km, place, when, thumb }.
 * `cps` holds the checkpoints of each trip, by trip id.
 */
export const saves = {
  all() {
    const data = read(SAVES_KEY) || {};
    return { slots: data.slots || [null, null, null], cps: data.cps || {} };
  },
  /** Keeps the newest trips. If storage is full, tries again without checkpoint pictures. */
  put(data) {
    const newest = (checkpoints) => checkpoints.at(-1)?.when || 0;
    const kept = Object.entries(data.cps)
      .sort((a, b) => newest(b[1]) - newest(a[1]))
      .slice(0, TRIPS_KEPT);
    data.cps = Object.fromEntries(kept);
    if (write(SAVES_KEY, data)) return true;
    for (const [, checkpoints] of kept) for (const checkpoint of checkpoints) checkpoint.thumb = null;
    return write(SAVES_KEY, data);
  },
  auto() {
    const save = read(AUTO_KEY);
    if (save) return save;
    const old = read(OLD_KEY);
    return old && { id: 'old', o: old.o, st: old.st, km: old.km, place: 'Saved trip', when: Date.now() };
  },
  setAuto(save) {
    localStorage.removeItem(OLD_KEY);
    return write(AUTO_KEY, save) || write(AUTO_KEY, { ...save, thumb: null });
  },
  clearAuto() {
    localStorage.removeItem(AUTO_KEY);
    localStorage.removeItem(OLD_KEY);
  },
  setSlot(index, save) {
    const data = this.all();
    data.slots[index] = save;
    return this.put(data);
  },
  addCp(save) {
    const data = this.all();
    const others = (data.cps[save.id] || []).filter((checkpoint) => checkpoint.place !== save.place);
    data.cps[save.id] = [...others, save].sort((a, b) => a.km - b.km);
    return this.put(data);
  },
  cps(id) {
    return this.all().cps[id] || [];
  },
  any() {
    const data = this.all();
    return !!(this.auto() || data.slots.some(Boolean) || Object.keys(data.cps).length);
  },
  /** Restarts the page straight into the save, so every load begins from a clean world. */
  load(save) {
    sessionStorage.setItem(PENDING_KEY, JSON.stringify(save));
    location.href = location.pathname + (TEST ? '?test' : '');
  },
  pending() {
    const save = read(PENDING_KEY, sessionStorage);
    sessionStorage.removeItem(PENDING_KEY);
    return save;
  },
};

// ---------- photo album, in IndexedDB because pictures are large
const openAlbum = () =>
  new Promise((resolve, reject) => {
    const request = indexedDB.open('skardu', 1);
    request.onupgradeneeded = () => request.result.createObjectStore('album');
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
export const album = {
  async save(id, shots) {
    try {
      (await openAlbum()).transaction('album', 'readwrite').objectStore('album').put(shots, id);
    } catch (error) {
      console.warn('album', error);
    }
  },
  async load(id) {
    try {
      const request = (await openAlbum()).transaction('album').objectStore('album').get(id);
      return await new Promise((resolve) => {
        request.onsuccess = () => resolve(request.result || []);
        request.onerror = () => resolve([]);
      });
    } catch {
      return [];
    }
  },
};
const clock = (hour) =>
  `${((Math.floor(hour) + 11) % 12) + 1}:${String(Math.floor((hour % 1) * 60)).padStart(2, '0')} ${hour < 12 ? 'am' : 'pm'}`;
export const describe = (save) => `${save.km} km, day ${save.st.day}, ${clock(save.st.hour)}`;
const card = (save, title, action, x = '') =>
  `<div class="sv">${save?.thumb ? `<img src="${save.thumb}" alt="">` : '<i></i>'}<div><b>${title}</b><span>${save ? (title === save.place ? '' : save.place + '. ') + describe(save) : 'Empty'}</span></div>${action}${x}</div>`;
// one list for both saving and loading. make() returns the current game as a save object
export function savesPanel(element, { mode, id, make }) {
  let confirming = -1;
  const draw = () => {
    const slots = saves.all();
    const autosave = saves.auto();
    const trips = Object.entries(slots.cps).sort((x, y) => (y[0] === id) - (x[0] === id));
    const listed = [];
    const loadButton = (save, t) => (
      listed.push(save),
      `<button class="mini" data-l="${listed.length - 1}">${t}</button>`
    );
    element.innerHTML = `<div><p class="err" hidden>Browser storage is full. Remove other sites' data and try again.</p>${mode === 'load' && autosave ? card(autosave, 'Autosave', loadButton(autosave, 'Load')) : ''}
      ${slots.slots.map((slot, i) => card(slot, `Slot ${i + 1}`, mode === 'save' ? `<button class="mini" data-s="${i}">${slot ? (confirming === i ? 'Replace it?' : 'Overwrite') : 'Save here'}</button>` : slot ? loadButton(slot, 'Load') : '')).join('')}
      ${
        mode === 'load'
          ? trips
              .map(
                ([key, label]) =>
                  `<h3>${key === id ? 'Checkpoints on this trip' : `Checkpoints, ${label[0].o.route === 'kkh' ? 'Karakoram Highway' : 'Babusar Pass'} trip`}</h3>${[
                    ...label,
                  ]
                    .reverse()
                    .map((checkpoint) => card(checkpoint, checkpoint.place, loadButton(checkpoint, 'Load')))
                    .join('')}`,
              )
              .join('')
          : ''
      }
      </div>`;
    element.onclick = (event) => {
      const button = event.target.closest('button');
      if (!button) return;
      if (button.dataset.l) return saves.load(listed[+button.dataset.l]);
      const i = +button.dataset.s;
      if (slots.slots[i] && confirming !== i) {
        confirming = i;
        draw();
        return element.querySelector(`[data-s="${i}"]`).focus();
      }
      confirming = -1;
      const saved = saves.setSlot(i, make());
      draw();
      element.querySelector(`[data-s="${i}"]`)?.focus();
      if (!saved) element.querySelector('.err').hidden = false;
    };
  };
  draw();
}
