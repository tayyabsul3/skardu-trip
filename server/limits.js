// Keeps one visitor from using up the server. Limits are generous: a whole family or office may share one address
const MINUTE = 60000;
const MOST = { sockets: 24, rooms: 12, tries: 60, misses: 20 }; // open sockets, open rooms, joins and wrong codes a minute
const MOST_SOCKETS = 1000; // all visitors together

/** Who is asking. Render's own front door writes this header, so a visitor cannot make it up there. */
export const addressOf = (request) =>
  (process.env.RENDER && request.headers['cf-connecting-ip']) || request.socket.remoteAddress || 'unknown';

export function makeLimits() {
  const visitors = new Map(); // address -> { sockets, rooms, tries, misses, since }
  let sockets = 0;

  function visitor(address) {
    let entry = visitors.get(address);
    if (!entry) visitors.set(address, (entry = { sockets: 0, rooms: 0, tries: 0, misses: 0, since: 0 }));
    if (Date.now() - entry.since > MINUTE) Object.assign(entry, { tries: 0, misses: 0, since: Date.now() });
    return entry;
  }
  const sweep = setInterval(() => {
    for (const [address, { sockets, rooms, since }] of visitors)
      if (!sockets && !rooms && Date.now() - since > MINUTE) visitors.delete(address);
  }, MINUTE);
  sweep.unref();

  return {
    /** Returns false when this visitor, or everyone together, has too many connections. */
    open(address) {
      const entry = visitor(address);
      if (sockets >= MOST_SOCKETS || entry.sockets >= MOST.sockets) return false;
      sockets++;
      entry.sockets++;
      return true;
    },
    close(address) {
      sockets--;
      visitor(address).sockets--;
    },
    /** One more look at a room or try to come in. Guessing codes ends quickly. */
    mayTry(address) {
      const entry = visitor(address);
      return ++entry.tries <= MOST.tries && entry.misses < MOST.misses;
    },
    missed: (address) => void visitor(address).misses++,
    mayOpenRoom: (address) => visitor(address).rooms < MOST.rooms,
    roomOpened: (address) => void visitor(address).rooms++,
    roomClosed: (address) => void visitor(address).rooms--,
  };
}
