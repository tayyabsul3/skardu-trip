// The cars and small vans of Pakistani roads as numbers, measured from photos and spec sheets.
//
// Front is -z, the ground is y = 0, everything is in metres.
// L, W, H: length, width, height. base: wheelbase. shift: moves both axles back. r: wheel radius. ground: sill height.
// hood: bonnet height at the nose and at the windscreen. belt: bottom of the windows. tail: height of the boot edge.
// screen: z of the windscreen's foot and top. rear: z of the rear glass's foot and top.
// nose, end: how deep the front and the back are rounded, seen from above. lean: how far the cabin narrows to the roof.
// pillars: [z, width] of the posts between the side windows. quarter: width of the last post at its foot and top.
//
// Outlines (lamps, grille, tail lamps) are lists of [x, low, high]: x from the middle (0) to the corner (1),
// heights in metres from lampY or tailY.

const WHITE = '#efefec';
const SILVER = '#b9bdc1';
const GREY = '#6d7277';
const BLACK = '#1d1f22';
const square = (from, to, height) => [
  [from, -height / 2, height / 2],
  [to, -height / 2, height / 2],
];

export const CARS = {
  // ---------- small Suzukis and friends
  mehran: {
    ...{ L: 3.3, W: 1.4, H: 1.41, base: 2.175, shift: 0.03, r: 0.265, ground: 0.25 },
    ...{ hood: [0.76, 0.88], belt: 0.9, screen: [-0.82, -0.24], rear: [1.52, 1.2], tail: 0.92 },
    ...{ nose: 0.16, end: 0.14, lean: 0.12, pillars: [[0.3, 0.06]], quarter: [0.2, 0.1] },
    ...{ lampY: 0.665, lamps: square(0.6, 0.97, 0.15), grille: square(0, 0.57, 0.1), slats: 3 },
    ...{ tailY: 0.7, tails: square(0.66, 0.98, 0.2), tailPanel: true, indicators: 'bumper' },
    ...{ colors: [WHITE, WHITE, SILVER, '#7d1216', '#24406e', '#6f8a7a', '#8c8f7a', BLACK] },
    ...{ blackBumper: 0.5, strip: true, wheels: 'cover', roofRack: 0.3 },
  },
  fx: {
    // Suzuki FX 800, 1983
    ...{ L: 3.2, W: 1.4, H: 1.35, base: 2.15, r: 0.265, ground: 0.25 },
    ...{ hood: [0.74, 0.84], belt: 0.86, screen: [-0.72, -0.28], rear: [1.4, 1.02], tail: 0.86 },
    ...{ nose: 0.1, end: 0.1, lean: 0.12, pillars: [[0.28, 0.06]], quarter: [0.24, 0.1] },
    ...{ lampY: 0.63, lamps: square(0.62, 0.93, 0.15), grille: square(0, 0.96, 0.17), slats: 4 },
    ...{ tailY: 0.68, tails: square(0.7, 0.97, 0.15), indicators: 'bumper' },
    ...{ colors: ['#a8321f', '#d8c48c', '#e9e6da', '#3d6f86', '#6b7f4a'] },
    ...{ blackBumper: 1, chrome: true, wheels: 'steel', roofRack: 0.5, old: true },
  },
  khyber: {
    // the second Suzuki Swift, sold as Khyber
    ...{ L: 3.68, W: 1.545, H: 1.35, base: 2.245, r: 0.28, ground: 0.24 },
    ...{ hood: [0.7, 0.85], belt: 0.87, screen: [-0.86, -0.22], rear: [1.62, 1.22], tail: 0.9 },
    ...{ nose: 0.2, end: 0.18, lean: 0.17, pillars: [[0.36, 0.07]], quarter: [0.34, 0.16] },
    ...{ lampY: 0.62, lamps: square(0.56, 0.96, 0.13), grille: square(0, 0.53, 0.06), slats: 1 },
    ...{ tailY: 0.7, tails: square(0.58, 0.98, 0.17), indicators: 'bumper' },
    ...{ colors: [WHITE, '#a9adb0', '#8e1a1e', '#2b4a78', '#50606a'] },
    ...{ blackBumper: 0.7, strip: true, wheels: 'cover' },
  },
  cultusOld: {
    // Suzuki Cultus, 2000 to 2016
    ...{ L: 3.845, W: 1.59, H: 1.38, base: 2.365, shift: 0.02, r: 0.285, ground: 0.24 },
    ...{ hood: [0.72, 0.88], belt: 0.9, screen: [-0.94, -0.22], rear: [1.72, 1.3], tail: 0.95 },
    ...{ nose: 0.3, end: 0.22, lean: 0.18, pillars: [[0.4, 0.07]], quarter: [0.34, 0.16] },
    lampY: 0.655,
    lamps: [
      [0.46, -0.03, 0.04],
      [0.7, -0.07, 0.06],
      [0.98, -0.04, 0.09],
    ],
    ...{ grille: square(0, 0.4, 0.05), slats: 1 },
    ...{ tailY: 0.76, tails: square(0.66, 0.99, 0.2), fogs: true },
    ...{ colors: [WHITE, WHITE, SILVER, '#8b8f86', '#1f3f7a', '#7e1b20', BLACK] },
    ...{ strip: true, wheels: 'cover' },
  },
  cultus: {
    // the Celerio, sold as Cultus since 2017
    ...{ L: 3.6, W: 1.6, H: 1.54, base: 2.425, shift: 0.03, r: 0.295, ground: 0.24 },
    ...{ hood: [0.82, 1.0], belt: 1.0, screen: [-1.02, -0.32], rear: [1.7, 1.42], tail: 1.04 },
    ...{ nose: 0.4, end: 0.24, lean: 0.17, pillars: [[0.38, 0.08]], quarter: [0.3, 0.2] },
    lampY: 0.74,
    lamps: [
      [0.55, -0.05, 0.02],
      [0.78, -0.07, 0.08],
      [0.99, 0.02, 0.17],
    ],
    grille: [
      [0, -0.035, 0.03],
      [0.52, -0.02, 0.025],
    ],
    ...{ slats: 1, chrome: true, fogs: true, mouth: 0.6 },
    tailY: 0.84,
    tails: [
      [0.7, -0.08, 0.06],
      [0.99, -0.12, 0.17],
    ],
    ...{ colors: [WHITE, SILVER, GREY, '#1f3f7a', '#8e1a22'], wheels: 'alloy' },
  },
  alto: {
    ...{ L: 3.395, W: 1.475, H: 1.49, base: 2.46, shift: 0.02, r: 0.275, ground: 0.24 },
    ...{ hood: [0.86, 0.98], belt: 0.98, screen: [-1.06, -0.52], rear: [1.62, 1.44], tail: 1.0 },
    ...{ nose: 0.24, end: 0.16, lean: 0.13, pillars: [[0.3, 0.07]], quarter: [0.34, 0.18] },
    lampY: 0.77,
    lamps: [
      [0.6, -0.09, 0.08],
      [0.86, -0.1, 0.1],
      [0.98, -0.03, 0.1],
    ],
    ...{ grille: square(0.18, 0.5, 0.05), slats: 1, mouth: 0.55 },
    ...{ tailY: 0.62, tails: square(0.55, 0.97, 0.1) },
    ...{ colors: [WHITE, WHITE, SILVER, '#5b6167', '#8f1d22', '#2b57a0', BLACK], wheels: 'cover' },
  },
  wagonr: {
    ...{ L: 3.6, W: 1.475, H: 1.67, base: 2.4, r: 0.285, ground: 0.24 },
    ...{ hood: [0.88, 1.02], belt: 1.02, screen: [-1.12, -0.6], rear: [1.72, 1.6], tail: 1.05 },
    ...{ nose: 0.22, end: 0.14, lean: 0.1, pillars: [[0.22, 0.07]], quarter: [0.2, 0.16] },
    lampY: 0.78,
    lamps: [
      [0.56, -0.08, 0.06],
      [0.98, -0.06, 0.14],
    ],
    ...{ grille: square(0, 0.52, 0.09), slats: 2, chrome: true, mouth: 0.6, fogs: true },
    ...{ tailY: 0.78, tails: square(0.74, 0.99, 0.34) },
    ...{ colors: [WHITE, SILVER, '#8c8577', '#7c2a2e', '#33506e'], wheels: 'cover' },
  },
  cuore: {
    // Daihatsu Cuore
    ...{ L: 3.41, W: 1.475, H: 1.42, base: 2.345, r: 0.27, ground: 0.24 },
    ...{ hood: [0.76, 0.9], belt: 0.91, screen: [-0.95, -0.36], rear: [1.6, 1.36], tail: 0.94 },
    ...{ nose: 0.3, end: 0.2, lean: 0.14, pillars: [[0.32, 0.07]], quarter: [0.26, 0.15] },
    lampY: 0.68,
    lamps: [
      [0.58, -0.05, 0.06],
      [0.8, -0.07, 0.09],
      [0.97, -0.02, 0.08],
    ],
    ...{ grille: square(0, 0.42, 0.045), slats: 1 },
    ...{ tailY: 0.74, tails: square(0.72, 0.98, 0.2) },
    ...{ colors: [WHITE, '#9fb0a4', '#a9adb0', '#7a1f28', '#2e4f86'], wheels: 'cover' },
  },
  vitz: {
    ...{ L: 3.885, W: 1.695, H: 1.5, base: 2.51, r: 0.3, ground: 0.23 },
    ...{ hood: [0.78, 1.0], belt: 0.98, screen: [-1.12, -0.24], rear: [1.82, 1.42], tail: 1.06 },
    ...{ nose: 0.46, end: 0.26, lean: 0.2, pillars: [[0.42, 0.08]], quarter: [0.4, 0.24] },
    lampY: 0.75,
    lamps: [
      [0.48, -0.05, -0.01],
      [0.76, -0.06, 0.07],
      [0.99, 0.03, 0.18],
    ],
    ...{ grille: square(0, 0.4, 0.03), slats: 1, mouth: 0.62, fogs: true },
    tailY: 0.86,
    tails: [
      [0.62, -0.05, 0.07],
      [0.99, -0.12, 0.14],
    ],
    ...{ colors: [WHITE, SILVER, '#7fa1b8', '#a01c28', '#c9b23a', BLACK], wheels: 'alloy' },
  },

  // ---------- saloons
  corolla86: {
    // the square Corolla of the eighties, still a taxi in Pindi
    ...{ L: 4.2, W: 1.635, H: 1.38, base: 2.43, r: 0.29, ground: 0.24 },
    ...{ hood: [0.74, 0.88], belt: 0.9, screen: [-0.7, -0.12], rear: [1.34, 0.98], tail: 0.92 },
    ...{ nose: 0.14, end: 0.12, lean: 0.18, pillars: [[0.4, 0.06]], quarter: [0.34, 0.16] },
    ...{ lampY: 0.66, lamps: square(0.56, 0.95, 0.15), grille: square(0, 0.53, 0.12), slats: 4 },
    ...{ tailY: 0.72, tails: square(0.5, 0.97, 0.16), indicators: 'bumper' },
    ...{ colors: ['#e9e6da', '#e9e6da', '#a9adb0', '#5a2a24', '#37577a', '#c9b98f'] },
    ...{ blackBumper: 1, chrome: true, strip: true, wheels: 'steel', roofRack: 0.35, old: true },
  },
  gli: {
    // Corolla GLi and XLi, 2002 to 2008
    ...{ L: 4.53, W: 1.705, H: 1.47, base: 2.6, shift: -0.02, r: 0.305, ground: 0.23 },
    ...{ hood: [0.75, 0.95], belt: 0.95, screen: [-0.98, -0.2], rear: [1.55, 0.94], tail: 1.02 },
    ...{ nose: 0.42, end: 0.28, lean: 0.21, pillars: [[0.38, 0.07]], quarter: [0.5, 0.16] },
    lampY: 0.69,
    lamps: [
      [0.48, -0.06, 0.03],
      [0.76, -0.08, 0.07],
      [0.98, -0.01, 0.13],
    ],
    ...{ grille: square(0, 0.4, 0.1), slats: 3, chrome: true, fogs: true },
    tailY: 0.83,
    tails: [
      [0.52, -0.06, 0.08],
      [0.99, -0.09, 0.13],
    ],
    ...{ colors: [WHITE, WHITE, SILVER, BLACK, '#7f8a80', '#3a4a63'], wheels: 'cover' },
  },
  corolla: {
    // Altis and GLi since 2014
    ...{ L: 4.62, W: 1.775, H: 1.475, base: 2.7, shift: -0.03, r: 0.32, ground: 0.22 },
    ...{ hood: [0.75, 0.98], belt: 0.97, screen: [-1.05, -0.2], rear: [1.66, 0.94], tail: 1.05 },
    ...{ nose: 0.5, end: 0.3, lean: 0.23, pillars: [[0.4, 0.08]], quarter: [0.46, 0.18] },
    lampY: 0.735,
    lamps: [
      [0.36, -0.03, 0.005],
      [0.68, -0.05, 0.035],
      [0.99, 0.0, 0.12],
    ],
    grille: [
      [0, -0.03, 0.02],
      [0.34, -0.025, 0.01],
    ],
    ...{ slats: 1, chrome: true, mouth: 0.72, fogs: true },
    tailY: 0.86,
    tails: [
      [0.42, -0.03, 0.05],
      [0.7, -0.06, 0.08],
      [0.99, -0.05, 0.12],
    ],
    ...{ colors: [WHITE, WHITE, SILVER, BLACK, GREY, '#5a1518'], wheels: 'alloy' },
  },
  civicOld: {
    // Civic, 2006 to 2012: the "Reborn"
    ...{ L: 4.54, W: 1.755, H: 1.435, base: 2.7, r: 0.315, ground: 0.21 },
    ...{ hood: [0.7, 0.95], belt: 0.94, screen: [-1.22, -0.18], rear: [1.6, 0.9], tail: 1.0 },
    ...{ nose: 0.46, end: 0.28, lean: 0.23, pillars: [[0.4, 0.07]], quarter: [0.44, 0.16] },
    lampY: 0.665,
    lamps: [
      [0.5, -0.05, 0.02],
      [0.99, -0.02, 0.1],
    ],
    ...{ grille: square(0, 0.46, 0.05), slats: 1, chrome: true, fogs: true, mouth: 0.6 },
    tailY: 0.82,
    tails: [
      [0.56, -0.07, 0.07],
      [0.99, -0.09, 0.1],
    ],
    ...{ colors: [WHITE, SILVER, BLACK, '#4b5563', '#7a1016'], wheels: 'alloy' },
  },
  civic: {
    ...{ L: 4.65, W: 1.8, H: 1.415, base: 2.735, shift: -0.03, r: 0.33, ground: 0.2 },
    ...{ hood: [0.74, 0.94], belt: 0.93, screen: [-1.0, -0.08], rear: [1.9, 0.82], tail: 1.0 },
    ...{ nose: 0.42, end: 0.3, lean: 0.24, pillars: [[0.46, 0.07]], quarter: [0.62, 0.26] },
    lampY: 0.71,
    lamps: [
      [0.46, -0.035, 0.03],
      [0.99, -0.01, 0.08],
    ],
    ...{ grille: square(0, 0.44, 0.09), slats: 2, mouth: 0.74 },
    tailY: 0.85,
    tails: [
      [0.5, -0.02, 0.06],
      [0.78, -0.06, 0.08],
      [0.99, -0.1, 0.09],
    ],
    ...{ colors: [WHITE, BLACK, '#8fb0c8', '#51565b', '#7a1016'], wheels: 'alloy' },
  },
  city: {
    ...{ L: 4.44, W: 1.695, H: 1.475, base: 2.6, shift: -0.02, r: 0.31, ground: 0.22 },
    ...{ hood: [0.78, 0.98], belt: 0.97, screen: [-1.14, -0.24], rear: [1.62, 0.92], tail: 1.06 },
    ...{ nose: 0.42, end: 0.28, lean: 0.21, pillars: [[0.36, 0.07]], quarter: [0.46, 0.17] },
    lampY: 0.75,
    lamps: [
      [0.42, -0.04, 0.02],
      [0.75, -0.06, 0.05],
      [0.99, 0.0, 0.12],
    ],
    ...{ grille: square(0, 0.4, 0.09), slats: 2, chrome: true, mouth: 0.6, fogs: true },
    tailY: 0.87,
    tails: [
      [0.52, -0.05, 0.05],
      [0.99, -0.1, 0.12],
    ],
    ...{ colors: [WHITE, WHITE, SILVER, '#33373b', '#a01a1e', '#30405c'], wheels: 'alloy' },
  },
  yaris: {
    ...{ L: 4.425, W: 1.73, H: 1.475, base: 2.55, shift: -0.02, r: 0.305, ground: 0.22 },
    ...{ hood: [0.76, 0.97], belt: 0.97, screen: [-1.08, -0.22], rear: [1.6, 0.92], tail: 1.05 },
    ...{ nose: 0.48, end: 0.28, lean: 0.21, pillars: [[0.38, 0.07]], quarter: [0.46, 0.17] },
    lampY: 0.74,
    lamps: [
      [0.44, -0.04, 0.01],
      [0.99, -0.01, 0.12],
    ],
    ...{ grille: square(0, 0.42, 0.03), slats: 1, mouth: 0.8, fogs: true },
    tailY: 0.86,
    tails: [
      [0.48, -0.03, 0.04],
      [0.99, -0.09, 0.11],
    ],
    ...{ colors: [WHITE, SILVER, GREY, '#9a1b20', '#2c4a74'], wheels: 'alloy' },
  },

  // ---------- jeeps and pickups
  prado: {
    ...{ L: 4.8, W: 1.88, H: 1.86, base: 2.79, shift: -0.04, r: 0.39, ground: 0.42 },
    ...{ hood: [1.1, 1.2], belt: 1.21, screen: [-1.04, -0.42], rear: [2.28, 2.1], tail: 1.24 },
    ...{ nose: 0.26, end: 0.16, lean: 0.17, quarter: [0.16, 0.14] },
    pillars: [
      [0.28, 0.08],
      [1.22, 0.09],
    ],
    lampY: 0.98,
    lamps: [
      [0.56, -0.09, 0.1],
      [0.98, -0.06, 0.12],
    ],
    ...{ grille: square(0, 0.52, 0.2), slats: 0, bars: 9, chrome: true, mouth: 0.6, fogs: true },
    ...{ tailY: 1.02, tails: square(0.8, 0.99, 0.36), spareWheel: true, roofRack: 0.8, suv: true },
    ...{ colors: [WHITE, BLACK, '#8d9296', '#b9a37c'], wheels: 'alloy' },
  },
  sportage: {
    ...{ L: 4.485, W: 1.855, H: 1.635, base: 2.67, shift: -0.02, r: 0.35, ground: 0.34 },
    ...{ hood: [0.98, 1.1], belt: 1.1, screen: [-1.12, -0.32], rear: [2.05, 1.6], tail: 1.14 },
    ...{ nose: 0.44, end: 0.24, lean: 0.2, pillars: [[0.42, 0.08]], quarter: [0.44, 0.24] },
    lampY: 0.98,
    lamps: [
      [0.62, -0.06, 0.04],
      [0.99, 0.0, 0.14],
    ],
    ...{ grille: square(0, 0.5, 0.13), slats: 3, chrome: true, mouth: 0.6, suv: true },
    tailY: 0.98,
    tails: [
      [0.5, -0.02, 0.05],
      [0.99, -0.05, 0.12],
    ],
    ...{ colors: [WHITE, BLACK, '#8c1c22', '#55606a', '#1f3557'], wheels: 'alloy' },
  },
  revo: {
    ...{ L: 5.32, W: 1.85, H: 1.81, base: 3.08, shift: -0.12, r: 0.39, ground: 0.42 },
    ...{ hood: [1.06, 1.18], belt: 1.18, screen: [-1.3, -0.62], rear: [0.82, 0.62], tail: 1.16 },
    ...{ nose: 0.36, end: 0.08, lean: 0.17, pillars: [[-0.02, 0.08]], quarter: [0.14, 0.12] },
    lampY: 0.97,
    lamps: [
      [0.6, -0.05, 0.05],
      [0.99, -0.02, 0.13],
    ],
    ...{ grille: square(0, 0.56, 0.17), slats: 2, chrome: true, mouth: 0.64, fogs: true },
    ...{ tailY: 0.92, tails: square(0.82, 0.99, 0.34), pickup: true, suv: true },
    ...{ colors: [WHITE, WHITE, BLACK, '#8d9296', '#a3301b'], wheels: 'alloy' },
  },

  // ---------- vans: the "carry daba", its successor and the wagon
  bolan: {
    ...{ L: 3.255, W: 1.395, H: 1.845, base: 1.94, shift: 0.1, r: 0.27, ground: 0.34 },
    ...{ hood: [1.0, 1.04], belt: 1.04, screen: [-1.56, -1.08], rear: [1.58, 1.46], tail: 1.06 },
    ...{ nose: 0.14, end: 0.08, lean: 0.09, quarter: [0.1, 0.1], roofStep: 0.09 },
    pillars: [
      [-0.42, 0.07],
      [0.52, 0.07],
    ],
    ...{ lampY: 0.84, lamps: square(0.62, 0.93, 0.15), grille: square(0, 0.95, 0.19), slats: 5 },
    ...{ tailY: 0.72, tails: square(0.86, 0.99, 0.3), van: true, indicators: 'bumper' },
    ...{ colors: [WHITE, WHITE, WHITE, '#b9c4cc', '#d8d2b0', '#6f8296'] },
    ...{ blackBumper: 1, wheels: 'steel', lowStripe: true, roofRack: 0.25 },
  },
  every: {
    ...{ L: 3.395, W: 1.475, H: 1.89, base: 2.43, r: 0.275, ground: 0.3 },
    ...{ hood: [0.92, 1.04], belt: 1.04, screen: [-1.46, -0.9], rear: [1.66, 1.56], tail: 1.06 },
    ...{ nose: 0.22, end: 0.08, lean: 0.08, quarter: [0.1, 0.1] },
    pillars: [
      [-0.34, 0.07],
      [0.6, 0.07],
    ],
    lampY: 0.8,
    lamps: [
      [0.62, -0.08, 0.06],
      [0.98, -0.06, 0.14],
    ],
    ...{ grille: square(0, 0.55, 0.04), slats: 1, mouth: 0.6 },
    ...{ tailY: 0.74, tails: square(0.86, 0.99, 0.3), van: true },
    ...{ colors: [WHITE, WHITE, SILVER, '#3b3f44', '#9a8f7a'], wheels: 'steel' },
  },
  hiace: {
    ...{ L: 4.84, W: 1.88, H: 2.1, base: 2.57, shift: -0.05, r: 0.34, ground: 0.36 },
    ...{ hood: [1.12, 1.24], belt: 1.22, screen: [-2.12, -1.42], rear: [2.36, 2.26], tail: 1.22 },
    ...{ nose: 0.26, end: 0.08, lean: 0.12, quarter: [0.12, 0.12] },
    pillars: [
      [-0.78, 0.08],
      [0.18, 0.06],
      [1.2, 0.06],
    ],
    lampY: 0.95,
    lamps: [
      [0.58, -0.08, 0.05],
      [0.98, -0.05, 0.17],
    ],
    ...{ grille: square(0, 0.56, 0.1), slats: 3, chrome: true, mouth: 0.6 },
    ...{ tailY: 0.95, tails: square(0.88, 0.99, 0.4), van: true, luggage: true },
    ...{ colors: [WHITE, WHITE, SILVER, '#d9d6c6'], wheels: 'cover' },
    stripes: ['#174a95', '#0a6d45', '#b80f28', null],
  },
};
