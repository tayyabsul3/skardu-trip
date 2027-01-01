// The rider's own songs. They are kept in this browser (IndexedDB) and never leave it
const open = () =>
  new Promise((resolve, reject) => {
    const request = indexedDB.open('skardu-songs', 1);
    request.onupgradeneeded = () => request.result.createObjectStore('songs', { keyPath: 'id' });
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });

/** Runs one job on the store and waits until it is really written. */
async function withStore(mode, job) {
  const database = await open();
  try {
    return await new Promise((resolve, reject) => {
      const transaction = database.transaction('songs', mode);
      const request = job(transaction.objectStore('songs'));
      transaction.oncomplete = () => resolve(request?.result);
      transaction.onerror = transaction.onabort = () => reject(transaction.error);
    });
  } finally {
    database.close();
  }
}

const isMedia = (file) =>
  /^(audio|video)\//.test(file.type) ||
  /\.(mp3|m4a|aac|wav|ogg|opus|flac|weba|mp4|m4v|mov|webm|mkv|3gp)$/i.test(file.name);
const titleOf = (file) => file.name.replace(/\.[^.]+$/, '').slice(0, 80);

/** { id, title, file }, in the order they were added. file: the sound or film itself. */
let songs = [];
export const songList = () => songs;

export async function readSongs() {
  try {
    songs = (await withStore('readonly', (store) => store.getAll())).sort((a, b) => a.id - b.id);
  } catch (error) {
    console.warn('songs', error); // private window: they last for this visit
  }
  return songs;
}

/** Returns { added, refused, kept }: kept is false when the browser had no room to remember them. */
export async function addSongs(files) {
  const good = [...files].filter(isMedia);
  let kept = true;
  for (const file of good) {
    const song = { id: Date.now() + Math.random(), title: titleOf(file), file };
    songs.push(song);
    try {
      await withStore('readwrite', (store) => store.put(song));
    } catch (error) {
      console.warn('songs', error);
      kept = false;
    }
  }
  return { added: good.length, refused: files.length - good.length, kept };
}

export async function removeSong(id) {
  songs = songs.filter((song) => song.id !== id);
  await withStore('readwrite', (store) => store.delete(id)).catch((error) => console.warn('songs', error));
}
