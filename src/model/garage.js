// Everything you can ride or drive, as numbers. What they look like is in view/vehicles
//
// top: km/h. acc: push in first gear. tank: litres. kml: km per litre. comfort: 0 to 1, less tires you sooner.
// grip: tyres compared with a small bike's. size: metres from the middle, half the width and half the length.
// engine.fires: strokes per turn of the crank, engine.pace: how fast it turns compared with a small bike's.
import { BIKE_SIZE } from './room.js';

const BIKE = {
  kind: 'bike',
  size: { half: 0.36, length: 0.96, lying: 0.7 },
  engine: { fires: 0.5, pace: 1 },
};

export const RIDES = {
  cg125: {
    ...BIKE,
    ...{ name: 'CG 125', tag: "The people's legend", top: 105, acc: 6.4, tank: 9.2, kml: 45, comfort: 0.75 },
    gears: [2.769, 1.882, 1.45, 1.174, 1],
  },
  cd70: {
    ...BIKE,
    ...{ name: 'CD 70', tag: 'Slow, tiny, sips petrol', top: 78, acc: 4.8, tank: 8.5, kml: 60, comfort: 0.6 },
    gears: [2.9, 1.75, 1.25, 1],
  },
  gs150: {
    ...BIKE,
    ...{ name: 'GS 150', tag: 'Tourer. Comfy and strong', top: 122, acc: 7.6, tank: 12, kml: 38, comfort: 1 },
    gears: [2.6, 1.72, 1.32, 1.08, 0.92],
  },
  cb150: {
    ...BIKE,
    ...{
      name: 'CB 150F',
      tag: 'Smooth, quick in town',
      top: 130,
      acc: 8.3,
      tank: 13,
      kml: 40,
      comfort: 0.95,
    },
    gears: [2.5, 1.7, 1.3, 1.06, 0.9],
  },
  trk502: {
    ...BIKE,
    ...{
      name: 'TRK 502',
      tag: 'Heavy tourer, 500 cc',
      top: 168,
      acc: 10.4,
      tank: 20,
      kml: 25,
      comfort: 1.15,
    },
    ...{ gears: [2.6, 1.85, 1.45, 1.2, 1.03, 0.9], grip: 1.08, heavy: true },
    engine: { fires: 1, pace: 0.85 },
  },
  gsxr600: {
    ...BIKE,
    ...{
      name: 'GSX-R 600',
      tag: 'Heavy racer. Hold tight',
      top: 215,
      acc: 14,
      tank: 17,
      kml: 17,
      comfort: 0.55,
    },
    ...{ gears: [2.5, 1.9, 1.55, 1.33, 1.16, 1.04], grip: 1.18, heavy: true },
    engine: { fires: 2, pace: 1.15 },
  },
  alto: {
    ...{ kind: 'car', name: 'Alto 660', tag: 'Small, light, everywhere' },
    ...{ top: 132, acc: 7, tank: 27, kml: 20, comfort: 1.1, grip: 1.05 },
    ...{ gears: [2.9, 1.8, 1.25, 0.95, 0.78], engine: { fires: 1.5, pace: 0.62 } },
    size: { half: 0.74, length: 1.7, lying: 0.74 },
  },
  revo: {
    ...{ kind: 'car', name: 'Revo Dala', tag: '4x4. Rough ground is home' },
    ...{ top: 172, acc: 9.2, tank: 80, kml: 11, comfort: 1.35, grip: 1.02, offRoad: 0.4 },
    ...{ gears: [2.9, 1.9, 1.4, 1.1, 0.9, 0.74], engine: { fires: 2, pace: 0.42 } },
    size: { half: 0.93, length: 2.66, lying: 0.93 },
  },
  civic: {
    ...{ kind: 'car', name: 'Civic X', tag: 'Low, fast, holds the road' },
    ...{ top: 198, acc: 10.2, tank: 47, kml: 14, comfort: 1.4, grip: 1.18 },
    ...{ gears: [2.7, 1.9, 1.42, 1.12, 0.92, 0.76], engine: { fires: 2, pace: 0.62 } },
    size: { half: 0.9, length: 2.33, lying: 0.9 },
  },
};

/** What a workshop in Pindi adds to each car. */
const TUNED = {
  alto: { top: 168, acc: 10.2, tag: 'Lowered, turbo, loud pipe' },
  revo: { top: 190, acc: 11.4, offRoad: 0.15, tag: 'Lifted, mud tyres, light bar' },
  civic: { top: 236, acc: 13.4, tag: 'Wide body, big wing, turbo' },
};
export const canTune = (id) => !!TUNED[id];

/** plan: { bike, tuned }. An unknown id, from an old save for example, gives the CG 125. */
export function rideSpec({ bike, tuned }) {
  const id = RIDES[bike] ? bike : 'cg125';
  const spec = { ...RIDES[id], id };
  if (!tuned || !TUNED[id]) return spec;
  return {
    ...spec,
    ...TUNED[id],
    name: `${spec.name} modified`,
    tuned: true,
    grip: spec.grip * 1.08,
    kml: Math.round(spec.kml * 0.8),
    comfort: spec.comfort - 0.15,
  };
}

/** Collisions measure your own vehicle with this. */
export const takeSize = (spec) => Object.assign(BIKE_SIZE, spec.size);
