import { attachRooms } from './server/rooms.js';

/** Runs the multiplayer rooms on the same address as the game. */
const rooms = () => {
  const attach = (server) => {
    attachRooms(server.httpServer, () => server.resolvedUrls?.network ?? []);
  };
  return { name: 'skardu-rooms', configureServer: attach, configurePreviewServer: attach };
};

export default {
  base: './',
  plugins: [rooms()],
  worker: { format: 'es' },
  build: { target: 'es2022', chunkSizeWarningLimit: 1500 },
};
