# Skardu Trip

A motorbike game that runs in the browser. You ride the real road from Chakri Road in Rawalpindi to Skardu, alone or with up to three friends. The turns, hills and rivers come from real map data.

**New to the code?** Read [docs/PROJECT.md](docs/PROJECT.md) first.

Run `npm install`, then `npm run dev` and open http://localhost:5247.

**Keys:** W/S or arrows ride, A/D steer, Shift nitro, Space rear brake, H horn, I and O gears, E stop (ride up and brake first), get up or back to the road, R chai or a snack, hold S when stopped to push the bike back, V next camera, M map, Esc menu. Also: + and - camera height, B look back, P photo, C camp, Enter full screen, / key list. Every key can be changed in Settings. Gamepads work too.

- World: 1:2.5 scale of real elevation (AWS Terrain Tiles), roads and rivers (© OpenStreetMap contributors, ODbL). See `STRETCH` in `src/model/world.js`.
- Four lanes, two each way. Drive on the left. Watch for potholes until Saddar. GT Road has a concrete median.
- Nitro refills slowly, and faster when you overtake.
- Nothing rides by itself: you steer, change gear and park. Automatic gears are in Settings. You only fall when you hit something at about 60 km/h or more.
- Only your keys steer. You can leave the road where the ground allows it. Drivers shout only when you ride badly.
- Petrol, warmth, hunger and fatigue all matter. Fill up at petrol stations, eat at dhabas, sleep in towns or a tent.
- Saves live in the browser: autosave, three slots, and a checkpoint at each town.
- `tools/bake.py` makes the height map, and rivers and lakes at 1:10 (its `world.json` goes in `tools/baked/`). `node tools/route.mjs` then builds both routes and the final `public/data` files from the real road lines in `tools/baked/`. `node tools/streets.mjs` makes the streets of the trip map.

## Ride with friends

Up to four riders. In the main menu choose **Ride with friends**, open a room, then press Esc and copy the invite link.

- Friends on the same Wi-Fi: run `npm run friends`. It builds the game and opens it to your network on port 5300, next to `npm run dev`. Keep the computer awake, and only do this on a Wi-Fi you trust. Ctrl+C stops it.
- Friends anywhere else: the game has to be online. `npm run build`, then `npm start` runs the game and the rooms together on one port (`PORT`, 8080 if not set), so any host that runs Node will do.
- With `npm run dev` the link works only on this computer, for example in a second window.
- Everyone shares one clock, one weather and the same traffic. Petrol, money, meters and saves stay your own.
- The night passes when everyone in the room chooses to sleep. Chai, food and naps do not skip time in a room.
- The menu does not stop time in a room: your bike brakes and waits.
- Rooms live in memory, so they disappear when everyone leaves.

- To see two riders side by side on one computer: `npm run friends`, copy `tools/two-players.html` into `dist/`, then open http://duo.localhost:5300/two-players.html.

## Changing things

To change a town, edit `TOWNS` and `STREETS` in `src/model/regions.js`.

Road remarks are spoken by the browser's Urdu voice, or a Hindi one if there is none. For real voices, put recordings in `src/voices` (names are listed there).

To add a car, add its measurements to `src/view/vehicles/carSpecs.js` and a line to `FLEET` in `src/view/vehicles/models.js`. Everyone in a multiplayer room needs the same build, because `FLEET` is shared by position.

**House rule:** people are never drawn with faces. Heads are plain, wrapped in a scarf, or in a helmet.

Test links: `?km=262&hour=17&wx=snow&month=0&route=kkh&bike=gs150`. These, and `?test`, use separate saves. Add `&mute` for silence.
- Online: `render.yaml` tells [Render](https://render.com) how to build and run the game. Every push to the connected GitHub repository puts the new version online.
