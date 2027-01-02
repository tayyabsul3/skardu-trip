# Project guide

## What it is

A 3D road trip from Rawalpindi to Skardu in the browser, by bike or by car. You ride, refuel, eat, sleep and take photos. Friends can join with a room code.

## What it is built with

| Tool                                   | What for                                    | Where                              |
| -------------------------------------- | ------------------------------------------- | ---------------------------------- |
| JavaScript (ES modules)                | everything, no framework                    | `src/`, `server/`                  |
| [three.js](https://threejs.org)        | 3D drawing with WebGL                       | `src/view/`                        |
| [Vite](https://vite.dev)               | dev server and build                        | `vite.config.js`                   |
| [ws](https://github.com/websockets/ws) | WebSockets for multiplayer rooms            | `server/rooms.js`                  |
| Web Worker                             | builds the ground without freezing the game | `src/view/world/worker.js`         |
| Web Audio, speech                      | engine, horn, music, road chatter           | `src/view/audio/`                  |
| localStorage                           | saves and settings                          | `src/model/save.js`, `settings.js` |
| OpenStreetMap, OSRM, AWS Terrain Tiles | real roads, rivers and heights              | `public/data/`, made by `tools/`   |

## How it is organised

Model, View, Controller, without a library:

| Folder            | Job                         | Examples                                                                                                                                                                      |
| ----------------- | --------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `src/model/`      | facts and rules, no drawing | `state` (the running trip), `world` (road and height maths), `regions` (the look and condition of each place), `potholes`, `ride` (bike physics), `save`, `settings`, `story` |
| `src/controller/` | what happens, and when      | `input`, `actions`, `simulation` (one step of riding), `traffic`, `crash`, `needs` (petrol, hunger), `stops`, `friends`, `together`                                           |
| `src/view/`       | what you see and hear       | `render`, `camera`, `ui/` (dials, menus, map), `world/` (road, streets, trees, weather), `vehicles/`, `engine/` (shaders, effects), `audio/`                                  |
| `src/net/`        | messages between friends    | `protocol`, `room`                                                                                                                                                            |
| `server/`         | multiplayer server          | `rooms`, `limits` (per visitor), `start` (game and rooms on one port)                                                                                                         |

`src/main.js` starts the game and runs the frame loop.

The split is by job, not strict: some controllers show a message through `view/ui/hud.js` directly.

## One frame

1. `input` reads keys and gamepad.
2. `simulation` moves the bike, traffic and needs, and changes `state`.
3. `render` draws `state`.
4. In a room, `friends` sends your position to the others.

## The road

- `tools/baked/*-line.json` are the real road lines from Pindi to Skardu.
- `node tools/route.mjs` turns them into the road, bridges and rivers of the game, `node tools/streets.mjs` into the streets on the map.
- The world is about a third of the real distance: one unit is 2.9 metres. See `STRETCH` in `src/model/world.js`, and run both tools again after changing it.
- Everything built beside the road is solid: `world/solids.js` keeps the footprints, `controller/collide.js` tests the bike against them. `model/room.js` says how close the bike may come to a vehicle, moving or parked.
- `view/world/areaBuildings.js` holds the buildings that belong to one area. Colours such as `'b#8a4f3a'` also choose a surface (brick, stone, plaster, tin, wood), see `SURFACES` in `engine/kit.js`.
- `src/model/regions.js` decides the building style, road damage, dust and median for every point.

## Multiplayer

Each player simulates their own bike and sends it many times a second. The server only passes messages on and stores nothing. Voice chat (`controller/voice.js`, `view/audio/voiceChat.js`) uses the same connection: Opus packets of 40 ms, sent only while you speak, about 9 MB an hour of speech for each listener. Fighting (`controller/fight.js`): the rider who swings sends the blow, the rider who is hit decides what it does. Races (`controller/race.js`): one rider calls, and everyone starts by the clock of the room. A room holds eight riders and lives until everyone leaves.

- Tow rope (`controller/rope.js`): the rider who is pulled moves their own bike, so nobody else can place it.
- Radio (`controller/radio.js`): every bar of music is worked out from the server's clock, so no sound is sent. A rider's own songs (`model/songs.js`, `view/audio/ownMusic.js`) live in IndexedDB and are never sent.
- Landslides (`model/slides.js`): their places come from the road and the day. Only how far each is cleared is sent.

## Stamps and numbers

`model/journal.js` holds the stamps and the funny titles, `controller/journal.js` collects them during the ride, `view/ui/endCard.js` draws the last card.

## Slow computers and old browsers

- `engine/tier.js` guesses the quality from the graphics card. `lite` in the presets switches to simpler surfaces.
- Parts under about 75 cm and thin bars go into meshes of their own (`Kit.smallBelow`). `Road.hideSmall()` draws them only nearby, and on the low preset they cast no shadow.
- `vehicles/models.js` keeps a simple shape of each vehicle for far away. Never put geometry in `userData`: `clone()` copies that as text.
- `public/start.js` runs before the game, in old JavaScript, and explains what is wrong when the game cannot start.

## Parking and vehicles

- `model/garage.js` lists what you can ride: speed, gears, grip, size, engine sound. `view/vehicles/ride.js` builds it: `bike.js` for bikes (`heavyBikes.js` adds the big ones' parts), `playerCar.js` for cars (`carKit.js` has the parts of the modified ones). Both answer to the same calls, so the rest of the game does not ask which it is.
- `controller/jobs.js` runs lifts, parcels and the time trial. The job is kept in `trip.job` and saved with the trip.
- `view/ui/showroom.js` draws the models, `view/ui/ridePicker.js` is the choice itself. The trip planner and the garage in the pause menu (`view/ui/garage.js`) both use it. `controller/changeRide.js` swaps the vehicle in the middle of a trip and tells the room.

- `controller/impact.js` is what every hit feels like (jolt, shake, dust, sound). `controller/roughGround.js` kicks the bike about off the road.
- `model/shops.js` places the shops, `world/shopHouses.js` builds them, `controller/stops.js` has what they sell and `controller/miniGames.js` the small games.
- `controller/parking.js` decides when you are close and slow enough to stop. The bike never parks itself.
- `vehicles/carSpecs.js` holds the measurements, `cars.js` builds the bodies, `bicycle.js` the Sohrab, `riders.js` the people on them, `parts.js` wheels and plates.
- People have no faces: plain, wrapped or helmeted heads only.

The map data is smooth, so `World.roll()` adds rises and dips to the road, and `World.humps()` to the ground beside it. Towns, stops, bridges and riversides stay level. Both must give the same result in every browser, because friends share positions.
