// Builds the public website into dist-site/: the landing page, and the game for solo rides in play/.
// Any static host can serve it. Rides with friends need the room server, so there the game opens the site that has one
import { cpSync } from 'node:fs';
import { build } from 'vite';

process.env.VITE_FRIENDS_SITE ??= 'https://skardu-trip.onrender.com/';
await build({ build: { outDir: 'dist-site/play', emptyOutDir: true } });
cpSync('site', 'dist-site', { recursive: true });
// the landing page counts its visitors with the same file as the game
await build({
  publicDir: false,
  build: {
    outDir: 'dist-site/count',
    emptyOutDir: true,
    rollupOptions: { input: 'src/analytics.js', output: { entryFileNames: 'analytics.js' } },
  },
});
