// The game on one address for everyone: serves the built files in dist/ and runs the multiplayer rooms.
// Start with `npm start`. PORT chooses the port, HTTPS_PORT adds a second, secure address for your own Wi-Fi
import { createReadStream } from 'node:fs';
import { readFile, stat } from 'node:fs/promises';
import { createServer } from 'node:http';
import { createServer as createSecureServer } from 'node:https';
import { networkInterfaces } from 'node:os';
import { extname, join, normalize, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { gzip } from 'node:zlib';
import { certificate } from './certificate.js';
import { ROOM_PATH } from '../src/net/protocol.js';
import { attachRooms } from './rooms.js';

const PORT = +process.env.PORT || 8080;
const HTTPS_PORT = +process.env.HTTPS_PORT || 0;
const ROOT = fileURLToPath(new URL('../dist', import.meta.url));
const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.json': 'application/json',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.mp3': 'audio/mpeg',
  '.ogg': 'audio/ogg',
  '.wav': 'audio/wav',
  '.m4a': 'audio/mp4',
};

/** What browsers may do with the game. Which scripts may run is in the page itself, see vite.config.js. */
const RULES = {
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'SAMEORIGIN', // no other website may show the game inside its own page
  'Content-Security-Policy': "frame-ancestors 'self'",
  'Referrer-Policy': 'strict-origin-when-cross-origin', // the room code in the address stays here
  'Permissions-Policy': 'microphone=(self), camera=(), geolocation=(), payment=(), usb=()',
  'Cross-Origin-Opener-Policy': 'same-origin',
  ...(process.env.RENDER && { 'Strict-Transport-Security': 'max-age=31536000' }),
};

const SQUEEZED = ['.html', '.js', '.css', '.json', '.svg'];
const squeezed = new Map(); // file and version -> its gzipped content, made once

function squeeze(file, tag) {
  const key = file + tag;
  if (!squeezed.has(key)) {
    const work = readFile(file).then(promisify(gzip));
    work.catch(() => squeezed.delete(key));
    squeezed.set(key, work);
  }
  return squeezed.get(key);
}

/** The file a request asks for, or null. Nothing outside dist/ can be reached. */
async function findFile(url) {
  try {
    const path = decodeURIComponent(url.split('?')[0]);
    const file = normalize(join(ROOT, path.endsWith('/') ? path + 'index.html' : path));
    if (!file.startsWith(ROOT + sep)) return null;
    const info = await stat(file);
    return info.isFile() ? { file, size: info.size, time: Math.round(info.mtimeMs) } : null;
  } catch {
    return null;
  }
}

const server = createServer(async (request, response) => {
  if (!['GET', 'HEAD'].includes(request.method)) return response.writeHead(405, RULES).end();
  const found = await findFile(request.url);
  if (!found) return response.writeHead(404, RULES).end('Not found');
  const { file, size, time } = found;
  const tag = `W/"${size.toString(36)}-${time.toString(36)}"`;
  const headers = {
    'Content-Type': TYPES[extname(file)] || 'application/octet-stream',
    ETag: tag, // unchanged files are not sent twice
    Vary: 'Accept-Encoding',
    // built files carry a hash in their name, so only those may be kept for long
    'Cache-Control': file.includes(`${sep}assets${sep}`) ? 'public, max-age=31536000, immutable' : 'no-cache',
    ...RULES,
  };
  if (request.headers['if-none-match'] === tag) return response.writeHead(304, headers).end();
  if (SQUEEZED.includes(extname(file)) && /\bgzip\b/.test(request.headers['accept-encoding'])) {
    const body = await squeeze(file, tag).catch(() => null);
    if (!body) return response.writeHead(500).end();
    response.writeHead(200, { ...headers, 'Content-Encoding': 'gzip', 'Content-Length': body.length });
    return response.end(request.method === 'HEAD' ? undefined : body);
  }
  response.writeHead(200, { ...headers, 'Content-Length': size });
  if (request.method === 'HEAD') return response.end();
  createReadStream(file)
    .on('error', () => response.destroy())
    .pipe(response);
});

/** This computer's Wi-Fi addresses, for the invite link when the host plays on localhost. */
const wifiAddresses = () =>
  Object.values(networkInterfaces())
    .flat()
    .filter((address) => address.family === 'IPv4' && !address.internal)
    .map((address) => address.address);
let secure = null;
const wifiUrls = () =>
  wifiAddresses().map((address) =>
    secure ? `https://${address}:${HTTPS_PORT}/` : `http://${address}:${PORT}/`,
  );

if (HTTPS_PORT) {
  const pair = await certificate(wifiAddresses());
  // the same game and the same rooms, whichever address a player opens
  secure = pair && createSecureServer(pair, (...request) => server.emit('request', ...request));
  secure?.on('upgrade', (...upgrade) => server.emit('upgrade', ...upgrade));
  secure?.listen(HTTPS_PORT, process.env.HOST, () =>
    console.log(`With voice chat: ${wifiUrls().join('  ')}`),
  );
}

// nothing else here speaks over sockets
server.on('upgrade', (request, socket) => {
  if (request.url.split('?')[0] !== ROOM_PATH) socket.destroy();
});
attachRooms(server, process.env.RENDER ? undefined : wifiUrls); // online the page address is the link
server.listen(PORT, process.env.HOST, () => console.log(`Skardu Trip on http://localhost:${PORT}`));
