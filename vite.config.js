import { attachRooms } from './server/rooms.js';

/** Runs the multiplayer rooms on the same address as the game. */
const rooms = () => {
  const attach = (server) => {
    attachRooms(server.httpServer, () => server.resolvedUrls?.network ?? []);
  };
  return { name: 'skardu-rooms', configureServer: attach, configurePreviewServer: attach };
};

/** Only the game's own files may run in the page. Added to the built page, the dev server needs more freedom. */
const counts = process.env.VITE_POSTHOG_HOST || 'https://eu.i.posthog.com';
const POLICY = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "media-src 'self' data: blob:",
  "worker-src 'self' blob:",
  `connect-src 'self' ${counts}`,
  "object-src 'none'",
  "base-uri 'none'",
  "form-action 'none'",
].join('; ');
const policy = () => ({
  name: 'skardu-policy',
  apply: 'build',
  transformIndexHtml: () => [
    {
      tag: 'meta',
      attrs: { 'http-equiv': 'Content-Security-Policy', content: POLICY },
      injectTo: 'head-prepend',
    },
  ],
});

export default {
  base: './',
  plugins: [rooms(), policy()],
  optimizeDeps: { entries: ['index.html'] }, // the landing page in site/ is not part of the game
  worker: { format: 'es' },
  build: {
    // a script hidden inside an address would be refused, so scripts stay files
    assetsInlineLimit: (file) => (file.endsWith('.js') ? false : undefined),
    target: ['es2020', 'safari15', 'edge92'],
    chunkSizeWarningLimit: 1500,
  },
};
