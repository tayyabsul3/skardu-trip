# Skardu Trip

A road trip game that runs in the browser. Take a bike or a car and ride the real road from Rawalpindi to Skardu, alone or with friends. The turns, hills and rivers come from real map data.

**Want to help?** See [CONTRIBUTING.md](CONTRIBUTING.md). **New to the code?** Read [docs/PROJECT.md](docs/PROJECT.md) first.

Run `npm install`, then `npm run dev` and open http://localhost:5247.

**Keys:** W/S or arrows ride, A/D steer, Shift nitro, Space rear brake, H horn, T microphone (with friends), Y tow rope (with friends), N radio station, J next song of your own, hold Z quick wheel (point with the mouse, let go), I and O gears, Q automatic or manual gears, F kick and G stick (friends and bikes in traffic), E stop (ride up and brake first), get up or back to the road, R chai or a snack, hold S when stopped to push the bike back, V camera (behind the bike or through the rider's eyes), M map, Esc menu. Also: + and - camera height, B look back, P photo, C camp, Enter full screen, / key list. Every key can be changed in Settings. Gamepads work too.

- World: about a third of the real distance. One unit is 2.9 metres, so the whole trip takes about two and a half hours, three on the Karakoram Highway. For a shorter trip start further up the road, for example in Naran or Chilas. Saves are your friend. Elevation from AWS Terrain Tiles, roads and rivers © OpenStreetMap contributors, ODbL.
- Each town has its own kind of buildings, see `LOCAL` in `src/model/regions.js` and `src/view/world/areaBuildings.js`.
- Six bikes, two of them heavy (TRK 502, GSX-R 600), and three cars: Alto, Revo and Civic, each stock or modified. Their numbers are in `src/model/garage.js`.
- Change to another bike or car at any time: press Esc, then **Change vehicle**. Your place, job and bags stay, and the tank stays as full as it was. Not during a race, a time trial or a puncture.
- People beside the road ask for a lift, and towns and dhabas have parcels to carry. One job at a time. How you ride decides what you earn, see `src/model/lifts.js`.
- The trip goes on in Skardu: a time trial, the cold desert, trout, the fort, Deosai in summer, polo, and parcels back down the road.
- Landslides block mountain roads, different ones each day. Wait for the loader, hold E to move rocks faster, or squeeze past on the low side.
- It runs in current Chrome, Edge, Firefox and Safari. When a browser cannot run it, the loading screen says why (`public/start.js`).
- The game picks a quality for your computer and lowers it when the frame rate drops. Change it in Settings, Graphics.
- Stop at Taxila, Besham, Lulusar, Babusar Top, Raikot Bridge, Jaglot and Kachura for a stamp. The card in Skardu shows stamps, numbers and your title.
- Four lanes, two each way. Drive on the left. Watch for potholes until Saddar. GT Road has a concrete median.
- Nitro refills slowly, and faster when you overtake.
- Nothing rides by itself: you steer, change gear and park. Choose automatic or manual gears with the buttons beside the speed. You fall when you hit something at about 60 km/h or more, when you hold a slide too long in the wet, or when someone kicks or rams you.
- Tyres slide in hard turns above about 90 km/h, and much earlier on wet roads and snow. Ease the steering and they grip again.
- A puncture slows you to a crawl. Stop, then choose with 1, 2 or 3: your own tool kit, a mechanic, or a tow truck to the next town. Each is a short film, any key skips it.
- Only your keys steer. The camera follows the bike, never the road. You can ride far off the road, over humps and hollows; only water, cliffs and solid things stop you. Drivers shout only when you ride badly.
- Petrol, warmth, hunger and fatigue all matter. Fill up at petrol stations, eat at dhabas, sleep in towns or a tent. Petrol is used by real kilometres per litre. Prices are in `src/model/prices.js`.
- Every stop has shops: workshop, general store, fruit, tandoor, barber or wool. Stop beside one and press E. Some have a small game, such as bargaining or pouring chai. See `src/model/shops.js`.
- Your own music: choose **My songs** in the menu and add sound or film files. They play round and round on the radio, stay in your browser and only you hear them. Files without sound are skipped, and when none is left the game's own stations play.
- Cheat codes: type one while you ride. They are in `src/model/cheats.js`, and the website lists them (`site/index.html`), so change both.
- Saves live in the browser: autosave, three slots, and a checkpoint at each town.
- `tools/bake.py` makes the height map, and rivers and lakes at 1:10 (its `world.json` goes in `tools/baked/`). `node tools/route.mjs` then builds both routes and the final `public/data` files from the real road lines in `tools/baked/`. `node tools/streets.mjs` makes the streets of the trip map, and `node tools/relief.mjs` the shaded map of the planner.

## Ride with friends

In the main menu choose **Ride with friends**, open a room, then press Esc and copy the invite link.

- Friends on the same Wi-Fi: run `npm run friends`. It builds the game and opens it to your network on port 5300, next to `npm run dev`. Port 5301 is the same game over https, which the microphone needs: each player accepts the browser's certificate warning once. The certificate is made on your computer with `openssl` and kept in `.certificate/`. Keep the computer awake, and only do this on a Wi-Fi you trust. Ctrl+C stops it.
- Friends anywhere else: the game has to be online. `npm run build`, then `npm start` runs the game and the rooms together on one port (`PORT`, 8080 if not set), so any host that runs Node will do.
- With `npm run dev` the link works only on this computer, for example in a second window.
- Everyone shares one clock, one weather and the same traffic. Petrol, money, meters and saves stay your own.
- Voice chat: press T (or the microphone button) to switch your microphone on or off. It starts off. Speech passes through the room server and is not kept. It needs an https link or localhost, and a current Chrome, Edge, Firefox or Safari. Headphones stop echo.
- Racing: open the map (M), choose start and finish, or click checkpoints, and call the race. Friends answer with 1. Everyone is taken to the start gate. Whoever came from far away goes back to their own place afterwards. Petrol used is given back, and there are no punctures or cheats.
- Fighting: ride beside someone and press F to kick or G to swing a stick, or ride into a friend from behind. Each hit takes balance; at zero they fall. A ram about 18 km/h faster throws them at once, and above 36 km/h faster you fall instead. After a fall nobody can hit you for 4 seconds. Switch it off for yourself in Settings, Gameplay.
- Friends hear your horn and voice, louder when they are near. Far friends sound like a phone call.
- One radio for the room: press N and the station changes for everyone. Only your own songs are yours alone.
- Press Y beside a friend to tie a tow rope, for example when they are stuck off the road or out of petrol.
- The night passes when everyone in the room chooses to sleep. Chai, food and naps do not skip time in a room.
- A full day takes 20 real minutes.
- The menu does not stop time in a room: your bike brakes and waits.
- Rooms live in memory, so they disappear when everyone leaves.

- To see two riders side by side on one computer: `npm run friends`, copy `tools/two-players.html` into `dist/`, then open http://duo.localhost:5300/two-players.html.

## Changing things

To change a town, edit `TOWNS` and `LOCAL` in `src/model/regions.js`.

Road remarks are spoken by the browser's Urdu voice, or a Hindi one if there is none. For real voices, put recordings in `src/voices` (names are listed there).

To add a car to the traffic, add its measurements to `src/view/vehicles/carSpecs.js` and a line to `FLEET` in `src/view/vehicles/models.js`. Everyone in a multiplayer room needs the same build, because `FLEET` is shared by position.

**House rule:** people are never drawn with faces. Heads are plain, wrapped in a scarf, or in a helmet.

Test links: `?km=262&hour=17&wx=snow&month=0&route=kkh&bike=gs150`, or `&bike=civic&tuned`. These, and `?test`, use separate saves. Add `&mute` for silence.

- Online: `render.yaml` tells [Render](https://render.com) how to build and run the game. Every push to the connected GitHub repository puts the new version online.
- The website has no room server, so **Ride with friends** there opens the game on Render (`VITE_FRIENDS_SITE` changes the address). A free Render server sleeps when nobody plays; the game waits for it to wake.
- Website: `npm run site` builds the landing page (`site/`) and the solo game into `dist-site/`, for any static host. `.github/workflows/site.yml` puts it on GitHub Pages once the repository is public.

## Privacy and safety

- Visits and a few moments of the game (ride started, place reached, race finished, errors) can be counted with PostHog, without cookies. Names, room codes, voice and chat are never sent. See `src/analytics.js`. Without a key nothing is counted.
- Rooms: every message is checked on the server and has a limit per second, and one address can only open so many connections and rooms. See `server/rooms.js` and `server/limits.js`.
- The page runs only its own scripts, see the policy in `vite.config.js`.

## Licence

Code: [MIT](LICENSE). Map data: © OpenStreetMap contributors, [ODbL](https://opendatacommons.org/licenses/odbl/).
