# Contributing

Thank you for helping. Code, local knowledge, voices and bug reports are all welcome.

## Start

1. Fork the repository and clone your fork.
2. Install [Node](https://nodejs.org) 26, then run `npm install` and `npm run dev`.
3. Open http://localhost:5247. To start anywhere on the road, add a test link: `?km=262&hour=17&wx=snow`.
4. Read [docs/PROJECT.md](docs/PROJECT.md) to find your way around the code.

## Ways to help

- **Know a town on the route?** Open a "Place" issue and describe what it really looks like.
- **Have a voice?** See [src/voices/RECORDING-SCRIPT.md](src/voices/RECORDING-SCRIPT.md). Send only your own recordings.
- **Write code?** Pick an issue marked `good first issue`, or an idea from [PLAN.md](PLAN.md). For anything big, open an issue before you start.

## House rules of the game

- People never have faces. Heads are plain, wrapped in a scarf, or in a helmet. No statues of figures either.
- The rider does everything. Nothing steers, brakes or parks the bike for you.
- No invisible walls. Only water, cliffs and solid things stop you.
- Vehicles and buildings should look like the ones you really see on this road.
- Drivers shout only at bad riding. Keep it funny: nothing about religion, ethnicity or family honour.

## Pull requests

- One change per pull request, on its own branch.
- Ride it before you send it. If you changed the road, terrain or traffic, try it with two players as well (see the README).
- Run `npm run build`. It must pass.
- Add a picture or short clip for anything you can see.
- Match the code around you. The format is in `.prettierrc`.
- Add only images, sounds and models that you made or that have a free licence. Name the source.
- AI tools are fine, but you must understand and test what you send.

Code is under the [MIT licence](LICENSE), and so is what you contribute. The map data in `public/data` and `tools/baked` comes from OpenStreetMap and stays under the [ODbL](https://opendatacommons.org/licenses/odbl/).

Be kind, see the [code of conduct](CODE_OF_CONDUCT.md).
