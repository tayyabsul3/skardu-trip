// Builds the public website into dist-site/: the landing page, and the game for solo rides in play/.
// Any static host can serve it. Rides with friends need the room server, see server/start.js
import { cpSync } from 'node:fs';
import { build } from 'vite';

await build({ build: { outDir: 'dist-site/play', emptyOutDir: true } });
cpSync('site', 'dist-site', { recursive: true });
