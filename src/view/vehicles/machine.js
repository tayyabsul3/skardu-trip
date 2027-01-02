// Three real bikes, traced from side-on product photos (outlines are photo pixels, mapped to metres by the wheel centres)
import * as THREE from 'three';
import { toCreasedNormals } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { std, coat, canvasTex, patch } from '../engine/gfx.js';
import { clamp, lerp } from '../../model/world.js';
import { dressHeavyBike } from './heavyBikes.js';
import { makeDashboard } from './dashboard.js';
import { rbox, loft, fabric } from './rider.js';

const vec = (x, y, z) => new THREE.Vector3(x, y, z);
const FRONT_AXLE_Z = -0.68;
const REAR_AXLE_Z = 0.63;
const AXLE_HEIGHT = 0.32;
const GUARD_ROOM = 0.05;
export const M = (geometry, material, x = 0, y = 0, z = 0, turnX = 0, turnY = 0, turnZ = 0) => {
  const result = new THREE.Mesh(geometry, material);
  result.position.set(x, y, z);
  result.rotation.set(turnX, turnY, turnZ);
  result.castShadow = result.receiveShadow = true;
  return result;
};
export function tube(from, to, radius, material, endRadius = radius) {
  const along = to.clone().sub(from);
  const pipe = M(
    new THREE.CylinderGeometry(
      endRadius,
      radius,
      along.length(),
      radius < 0.004 ? 4 : radius < 0.012 ? 8 : 14,
    ),
    material,
  );
  pipe.position.copy(from).add(to).multiplyScalar(0.5);
  pipe.quaternion.setFromUnitVectors(vec(0, 1, 0), along.normalize());
  return pipe;
}
export const curve = (points, radius, material, segments = 24) =>
  M(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points), segments, radius, 8), material);
const photo = (rear, front) => {
  const scale = (REAR_AXLE_Z - FRONT_AXLE_Z) / (front[0] - rear[0]);
  return (photoX, photoY) => [
    REAR_AXLE_Z - (photoX - rear[0]) * scale,
    AXLE_HEIGHT + (lerp(rear[1], front[1], (photoX - rear[0]) / (front[0] - rear[0])) - photoY) * scale,
  ];
};
// polygon with a rounding radius (in pixels) per corner
function outline(toBike, points) {
  const shape = new THREE.Shape();
  const count = points.length;
  const pointAt = (i) => points[(i + count) % count];
  const cornerStart = (corner, neighbour, distance) => {
    const length = Math.hypot(neighbour[0] - corner[0], neighbour[1] - corner[1]);
    const t = Math.min(0.5, distance / length);
    return [corner[0] + (neighbour[0] - corner[0]) * t, corner[1] + (neighbour[1] - corner[1]) * t];
  };
  points.forEach((point, i) => {
    const before = cornerStart(point, pointAt(i - 1), point[2] ?? 6);
    const after = cornerStart(point, pointAt(i + 1), point[2] ?? 6);
    i ? shape.lineTo(...toBike(...before)) : shape.moveTo(...toBike(...before));
    shape.quadraticCurveTo(...toBike(point[0], point[1]), ...toBike(...after));
  });
  shape.closePath();
  return shape;
}
// extrude across the bike with soft edges; fit(x, y, z) returns a width factor
function body(shape, width, bevel, widthAt, crease = 0.7) {
  const geometry = new THREE.ExtrudeGeometry(shape, {
    depth: width - bevel * 2,
    steps: 2,
    bevelEnabled: true,
    bevelThickness: bevel,
    bevelSize: bevel * 0.85,
    bevelOffset: -bevel * 0.85,
    bevelSegments: bevel > 0.03 ? 6 : 2,
    curveSegments: 6,
  });
  geometry.translate(0, 0, -(width - bevel * 2) / 2);
  geometry.rotateY(-Math.PI / 2);
  if (widthAt) {
    const positions = geometry.attributes.position;
    for (let i = 0; i < positions.count; i++)
      positions.setX(i, positions.getX(i) * widthAt(positions.getX(i), positions.getY(i), positions.getZ(i)));
  }
  return toCreasedNormals(geometry, crease);
}
// livery painted in the same photo pixels; right side in the top half of the texture, mirrored left side below with readable text
function livery(toBike, bounds, base, { poly = [], text = [] }) {
  const [x0, y0, x1, y1] = bounds;
  const WIDTH = 1024;
  const HEIGHT = 512;
  const toCanvasX = (x) => ((x - x0) / (x1 - x0)) * WIDTH;
  const toCanvasY = (y) => ((y - y0) / (y1 - y0)) * HEIGHT;
  const scale = WIDTH / (x1 - x0);
  const t = canvasTex(WIDTH, HEIGHT * 2, (ctx) => {
    for (const side of [0, 1]) {
      ctx.save();
      ctx.translate(0, side * HEIGHT);
      ctx.beginPath();
      ctx.rect(0, 0, WIDTH, HEIGHT);
      ctx.clip();
      ctx.fillStyle = base;
      ctx.fillRect(0, 0, WIDTH, HEIGHT);
      ctx.save();
      if (side) {
        ctx.translate(WIDTH, 0);
        ctx.scale(-1, 1);
      }
      for (const [color, ...stripe] of poly) {
        ctx.fillStyle = color;
        ctx.beginPath();
        stripe.forEach(([stripeX, stripeY]) => ctx.lineTo(toCanvasX(stripeX), toCanvasY(stripeY)));
        ctx.fill();
      }
      ctx.restore();
      for (const [label, x, y, size, color, edge] of text) {
        ctx.save();
        ctx.translate(side ? WIDTH - toCanvasX(x) : toCanvasX(x), toCanvasY(y));
        ctx.scale(1.25, HEIGHT / (y1 - y0) / scale);
        ctx.font = `italic 900 ${size * scale}px "Arial Black",Arial`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.lineJoin = 'round';
        if (edge) {
          ctx.strokeStyle = edge;
          ctx.lineWidth = size * scale * 0.2;
          ctx.strokeText(label, 0, 0);
        }
        ctx.fillStyle = color;
        ctx.fillText(label, 0, 0);
        ctx.restore();
      }
      ctx.restore();
    }
  });
  const [zLeft, yTop] = toBike(x0, y0);
  const [zRight, yBottom] = toBike(x1, y1); // za rear, zb front
  return {
    map: t,
    uv(geometry) {
      const positions = geometry.attributes.position;
      const coords = new Float32Array(positions.count * 2);
      for (let i = 0; i < positions.count; i += 3) {
        const leftSide = positions.getX(i) + positions.getX(i + 1) + positions.getX(i + 2) < 0;
        for (let j = i; j < i + 3; j++) {
          let across = (zLeft - positions.getZ(j)) / (zLeft - zRight);
          let up = clamp((positions.getY(j) - yBottom) / (yTop - yBottom), 0.004, 0.996);
          if (leftSide) across = 1 - across;
          coords[j * 2] = across;
          coords[j * 2 + 1] = (leftSide ? 0 : 0.5) + up * 0.5;
        }
      }
      geometry.setAttribute('uv', new THREE.BufferAttribute(coords, 2));
      return geometry;
    },
  };
}
// pressed-steel mudguard: curved across as well as along, with rolled edges and a flare at the tip
function guard(radius, startAngle, endAngle, width, material, flare = 0) {
  const STEPS = 36;
  const ACROSS = 10;
  const points = [];
  const indices = [];
  for (let i = 0; i <= STEPS; i++) {
    const share = i / STEPS;
    const angle = lerp(startAngle, endAngle, share);
    const flick = flare * Math.max(0, (share - 0.72) / 0.28) ** 2;
    for (let j = 0; j <= ACROSS; j++) {
      const side = (j / ACROSS) * 2 - 1;
      const reach = radius + flick - Math.abs(side) ** 2.6 * 0.034;
      points.push(
        ((side * width) / 2) * (1 + 0.04 * (Math.abs(side) > 0.99)),
        Math.cos(angle) * reach,
        Math.sin(angle) * reach,
      );
      if (i < STEPS && j < ACROSS) {
        const corner = i * (ACROSS + 1) + j;
        indices.push(
          corner,
          corner + ACROSS + 1,
          corner + 1,
          corner + 1,
          corner + ACROSS + 1,
          corner + ACROSS + 2,
        );
      }
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return M(geometry, material);
}

const RED = '#b3141a';
const CG125_PHOTO = photo([235, 698], [880, 698]);
const CD70_PHOTO = photo([240, 677], [872, 690]);
const SPEC = {
  cg125: {
    X: CG125_PHOTO,
    spokes: true,
    tint: RED,
    tank: {
      p: [
        [427, 515, 10],
        [688, 516, 12],
        [706, 478, 16],
        [694, 418, 18],
        [668, 400, 12],
        [604, 404, 40],
        [520, 420, 40],
        [452, 442, 14],
      ],
      w: 0.262,
      b: 0.062,
      art: {
        poly: [
          ['#17181a', [428, 474], [536, 472], [560, 490], [676, 488], [676, 501], [590, 503], [430, 507]],
          [
            '#c9ccd0',
            [460, 470],
            [538, 470],
            [566, 490],
            [676, 490],
            [676, 495],
            [560, 497],
            [532, 477],
            [456, 477],
          ],
          ['#f1b51c', [532, 462], [552, 462], [572, 475], [676, 473], [676, 485], [568, 487]],
          ['#f1b51c', [500, 487], [528, 484], [512, 507], [490, 507]],
        ],
        text: [
          ['CG', 618, 448, 27, '#e9d9a6', '#5a0d10'],
          ['125', 470, 491, 17, '#dfe2e5'],
        ],
      },
    },
    seat: [
      [455, 432, 12],
      [426, 513, 8],
      [150, 516, 20],
      [104, 500, 16],
      [109, 414, 14],
      [165, 409, 40],
      [262, 430, 60],
      [350, 441, 60],
    ],
    panel: {
      p: [
        [292, 530, 8],
        [488, 530, 8],
        [514, 576, 8],
        [462, 636, 12],
        [366, 634, 10],
        [334, 602, 12],
        [292, 584, 6],
      ],
      base: '#d4d7da',
      metal: 0.85,
      art: {
        poly: [
          ['#17181a', [306, 540], [470, 538], [440, 574], [310, 578]],
          ['#f1b51c', [444, 538], [470, 538], [430, 574], [408, 574]],
          ['#8d9094', [330, 600], [480, 596], [462, 612], [350, 620]],
        ],
        text: [['CG 125', 372, 557, 19, '#f7c832', '#17181a']],
      },
    },
    rail: [
      [292, 545],
      [240, 524],
      [168, 514],
      [132, 490],
      [100, 440],
      [86, 408],
      [106, 404],
    ],
    light: 'square',
    dash: 'box',
    tail: 'round',
    shock: 'chrome',
    cover: false,
    engine: 'up',
    chromeGuard: true,
    mirror: 'drop',
    pipe: {
      head: [
        [612, 588],
        [650, 610],
        [654, 668],
        [622, 734],
        [560, 754],
        [440, 750],
      ],
      can: [
        [438, 750],
        [300, 738],
        [180, 722],
        [66, 704],
      ],
      r: [0.026, 0.044],
      black: true,
      shield: [
        [92, 674, 6],
        [232, 690, 6],
        [402, 736, 6],
        [434, 753, 4],
        [186, 739, 10],
        [132, 706, 8],
      ],
    },
  },
  cd70: {
    X: CD70_PHOTO,
    spokes: true,
    tint: '#1b2f9c',
    tank: {
      p: [
        [456, 499, 10],
        [698, 505, 14],
        [736, 472, 16],
        [722, 416, 26],
        [640, 400, 50],
        [560, 406, 40],
        [504, 424, 14],
      ],
      w: 0.236,
      b: 0.066,
      art: {
        poly: [
          ['#101216', [486, 460], [534, 430], [604, 426], [578, 494], [470, 494]],
          [
            '#3fd0c4',
            [512, 456],
            [548, 434],
            [604, 430],
            [566, 464],
            [590, 466],
            [560, 490],
            [508, 490],
            [532, 464],
          ],
          [
            '#efe04a',
            [604, 428],
            [722, 428],
            [712, 474],
            [592, 474],
            [604, 458],
            [694, 458],
            [702, 440],
            [616, 440],
            [598, 458],
            [582, 462],
          ],
          ['#efe04a', [490, 464], [526, 456], [500, 490], [476, 492]],
        ],
        text: [['CD', 652, 449, 22, '#eadfae', '#0c1650']],
      },
    },
    seat: [
      [504, 422, 14],
      [462, 492, 8],
      [330, 490, 20],
      [156, 456, 16],
      [138, 430, 12],
      [152, 384, 14],
      [204, 386, 30],
      [316, 404, 50],
      [410, 422, 50],
    ],
    cowl: [
      [126, 434, 6],
      [160, 456, 8],
      [342, 488, 8],
      [316, 502, 8],
      [150, 470, 10],
    ],
    panel: {
      p: [
        [340, 500, 8],
        [562, 505, 8],
        [526, 618, 12],
        [482, 628, 10],
        [410, 592, 16],
        [368, 544, 14],
      ],
      metal: 0.45,
      art: {
        poly: [
          ['#101216', [348, 502], [560, 505], [520, 558], [440, 550], [396, 526]],
          ['#efe04a', [446, 508], [536, 508], [520, 524], [560, 526], [540, 540], [470, 522]],
          ['#3fd0c4', [396, 524], [470, 524], [506, 552], [448, 546]],
          ['#15171a', [410, 572], [540, 574], [522, 620], [482, 628], [410, 592]],
        ],
        text: [['CD70', 398, 513, 15, '#fff5d0', '#101216']],
      },
    },
    rail: [
      [258, 500],
      [190, 488],
      [152, 462],
      [138, 420],
      [128, 378],
      [142, 368],
    ],
    light: 'round',
    dash: 'pod',
    tail: 'square',
    shock: 'cover',
    cover: true,
    engine: 'flat',
    chromeGuard: true,
    mirror: 'drop',
    pipe: {
      head: [
        [640, 678],
        [650, 700],
        [636, 724],
        [590, 732],
        [500, 732],
        [430, 720],
      ],
      can: [
        [432, 719],
        [390, 715],
        [250, 703],
        [130, 694],
      ],
      r: [0.017, 0.034],
    },
  },
  gs150: {
    X: CG125_PHOTO,
    spokes: false,
    tint: '#15171b',
    tank: {
      p: [
        [424, 507, 12],
        [650, 524, 30],
        [712, 482, 26],
        [704, 412, 30],
        [650, 384, 50],
        [566, 384, 50],
        [468, 428, 24],
      ],
      w: 0.292,
      b: 0.078,
      art: {
        poly: [
          [
            '#2f78c8',
            [470, 470],
            [590, 420],
            [560, 452],
            [640, 430],
            [590, 474],
            [660, 468],
            [560, 506],
            [580, 486],
            [500, 500],
            [520, 478],
          ],
          ['#dfe4ea', [500, 462], [606, 408], [580, 440], [670, 420], [600, 458], [560, 462], [600, 436]],
          ['#0e1a2c', [436, 498], [520, 480], [506, 494], [580, 492], [540, 508], [440, 507]],
        ],
        text: [['GS 150', 610, 448, 21, '#ffffff', '#10151c']],
      },
    },
    seat: [
      [470, 430, 16],
      [428, 506, 8],
      [270, 500, 30],
      [138, 490, 14],
      [112, 468, 14],
      [118, 416, 16],
      [196, 410, 40],
      [286, 440, 50],
      [370, 450, 60],
    ],
    panel: {
      p: [
        [306, 516, 8],
        [452, 520, 8],
        [484, 562, 10],
        [424, 640, 12],
        [362, 622, 14],
        [322, 572, 12],
      ],
      metal: 0.45,
      art: {
        poly: [
          ['#2f78c8', [326, 560], [396, 530], [380, 552], [446, 540], [380, 584], [392, 564]],
          ['#dfe4ea', [340, 548], [420, 524], [396, 544], [356, 556]],
        ],
        text: [['150', 402, 592, 17, '#dfe4ea']],
      },
    },
    rail: [
      [250, 500],
      [180, 488],
      [124, 470],
      [100, 430],
      [64, 404],
      [96, 400],
      [170, 404],
    ],
    light: 'round',
    dash: 'twin',
    tail: 'wedge',
    shock: 'black',
    cover: false,
    engine: 'up',
    chromeGuard: false,
    mirror: 'rect',
    pipe: {
      head: [
        [614, 588],
        [648, 606],
        [650, 668],
        [622, 732],
        [560, 752],
        [440, 744],
      ],
      can: [
        [440, 744],
        [380, 734],
        [250, 706],
        [96, 672],
      ],
      r: [0.022, 0.05],
    },
  },
};
const HEAVY_PIPE = {
  head: SPEC.gs150.pipe.head,
  can: [
    [440, 744],
    [360, 716],
    [270, 664],
    [165, 596],
  ],
};
const named = (text, poly) => ({ poly, text: [[text, 610, 448, 21, '#ffffff', '#10151c']] });
const SWOOSH = ['#e6e9ec', [470, 486], [560, 462], [690, 452], [664, 474], [560, 486], [500, 500]];
const sidePanel = (text, stripe) => ({
  ...SPEC.gs150.panel,
  art: {
    poly: [[stripe, [326, 560], [420, 528], [446, 540], [380, 584], [350, 590]]],
    text: [[text, 402, 592, 15, '#f2f4f6']],
  },
});
Object.assign(SPEC, {
  cb150: {
    ...SPEC.gs150,
    tint: '#b3141a',
    tank: { ...SPEC.gs150.tank, w: 0.31, art: named('CB 150F', [['#15171b', ...SWOOSH.slice(1)]]) },
    panel: sidePanel('150F', '#c9ccd0'),
    light: 'square',
  },
  trk502: {
    ...SPEC.gs150,
    tint: '#c9c5b8',
    fat: 1.3,
    tank: { ...SPEC.gs150.tank, w: 0.35, b: 0.09, art: named('TRK 502', [['#8e1519', ...SWOOSH.slice(1)]]) },
    panel: sidePanel('502', '#8e1519'),
    pipe: { ...HEAVY_PIPE, r: [0.026, 0.062] },
  },
  gsxr600: {
    ...SPEC.gs150,
    tint: '#1b2f9c',
    fat: 1.55,
    bare: true, // no crash guard
    tank: { ...SPEC.gs150.tank, w: 0.34, b: 0.085, art: named('GSX-R', [SWOOSH]) },
    panel: sidePanel('600', '#e6e9ec'),
    pipe: { ...HEAVY_PIPE, r: [0.026, 0.058] },
  },
});
export const TINTS = Object.fromEntries(Object.entries(SPEC).map(([index, side]) => [index, side.tint]));

export function buildMachine(kind, tint, name) {
  const spec = SPEC[kind];
  const toBike = spec.X;
  const fromPhoto = (photoX, photoY, x = 0) => {
    const [z, y] = toBike(photoX, photoY);
    return vec(x, y, z);
  };
  const paintColor = tint || spec.tint;
  const frame = new THREE.Group();
  const steer = new THREE.Group();
  const isGs150 = !spec.spokes; // and the newer bikes, which share its parts
  const isCd70 = kind === 'cd70';
  const chrome = std('#d3d6d9', 0.13, 1);
  const dark = std('#15161a', 0.5, 0.25);
  const rubber = std('#121213', 0.95);
  const engineMetal = std('#aeb1b3', 0.38, 0.88);
  const engD = std('#777b7e', 0.5, 0.85);
  const blackPaint = coat('#0e0f11', { metalness: 0.4 });
  const paint = coat(paintColor);
  const bolt = std('#dfe2e4', 0.22, 1);
  const guardM = spec.chromeGuard
    ? std('#d0d3d6', 0.14, 1, { side: THREE.DoubleSide })
    : coat('#111215', { side: THREE.DoubleSide });
  const amber = patch(
    new THREE.MeshPhysicalMaterial({
      color: '#f07c16',
      roughness: 0.2,
      clearcoat: 1,
      emissive: '#c34a00',
      emissiveIntensity: 0.25,
    }),
    { key: 'base' },
  );
  const clear = coat('#eef0ee', { metalness: 0.1, roughness: 0.08 });
  const leather = std('#1b1b1d', 0.62, 0, {
    map: fabric('leather'),
    bumpMap: fabric('leather'),
    bumpScale: 1.2,
  });
  const toPoints = (list, x) =>
    list.map(([before, after], i) =>
      fromPhoto(before, after, typeof x === 'function' ? x(i / (list.length - 1)) : x),
    );
  // --- wheels
  const wheel = (width, front) => {
    const wheelGroup = new THREE.Group();
    const profile = [];
    const PROFILE_STEPS = 20;
    for (let i = 0; i <= PROFILE_STEPS; i++) {
      const angle = (i / PROFILE_STEPS) * Math.PI * 2;
      profile.push(
        new THREE.Vector2(0.272 + Math.cos(angle) * width * 1.08, Math.sin(angle) * width * (spec.fat || 1)),
      );
    }
    wheelGroup.add(M(new THREE.LatheGeometry(profile, 44).rotateZ(Math.PI / 2), rubber));
    for (let i = 0; i < 44; i++) {
      const angle = (i / 44) * 6.283;
      const tread = M(new THREE.BoxGeometry(width * 0.62, 0.007, 0.013), rubber);
      const side = i % 2 ? 1 : -1;
      const treadRadius = 0.272 + width * 1.04;
      tread.position.set(side * width * 0.34, Math.cos(angle) * treadRadius, Math.sin(angle) * treadRadius);
      tread.rotation.set(angle, 0, 0);
      tread.rotateY(side * 0.5);
      wheelGroup.add(tread);
    }
    const rimP = [
      [0.226, -0.03],
      [0.238, -0.036],
      [0.246, -0.03],
      [0.232, -0.012],
      [0.23, 0],
      [0.232, 0.012],
      [0.246, 0.03],
      [0.238, 0.036],
      [0.226, 0.03],
      [0.219, 0.012],
      [0.219, -0.012],
      [0.226, -0.03],
    ].map((point) => new THREE.Vector2(...point));
    wheelGroup.add(
      M(new THREE.LatheGeometry(rimP, 44).rotateZ(Math.PI / 2), isGs150 ? std('#c6c9cc', 0.3, 0.75) : chrome),
    );
    if (spec.spokes) {
      for (let i = 0; i < 36; i++) {
        const angle = (i / 36) * 6.283;
        const side = i % 2 ? 1 : -1;
        const rimAngle = angle + (i % 4 < 2 ? 0.62 : -0.62);
        wheelGroup.add(
          tube(
            vec(side * 0.034, Math.cos(rimAngle) * 0.088, Math.sin(rimAngle) * 0.088),
            vec(side * 0.006, Math.cos(angle) * 0.222, Math.sin(angle) * 0.222),
            0.0021,
            chrome,
          ),
        );
      }
      const hubProfile = [
        [0.001, -0.052],
        [0.05, -0.054],
        [0.088, -0.046],
        [0.098, -0.03],
        [0.094, 0],
        [0.098, 0.03],
        [0.088, 0.046],
        [0.05, 0.054],
        [0.001, 0.052],
      ].map((point) => new THREE.Vector2(...point));
      wheelGroup.add(M(new THREE.LatheGeometry(hubProfile, 40).rotateZ(Math.PI / 2), engineMetal));
      for (let i = 0; i < 9; i++) {
        const angle = (i / 9) * 6.283;
        for (const side of [-1, 1])
          wheelGroup.add(
            M(
              new THREE.CylinderGeometry(0.004, 0.004, 0.006, 6),
              bolt,
              side * 0.05,
              Math.cos(angle) * 0.076,
              Math.sin(angle) * 0.076,
              0,
              0,
              Math.PI / 2,
            ),
          );
      }
      wheelGroup.add(M(new THREE.CylinderGeometry(0.0035, 0.0035, 0.03, 6), rubber, 0, -0.205, 0));
    } else {
      const alloy = std('#cdd0d3', 0.3, 0.7);
      for (let i = 0; i < 6; i++) {
        const angle = (i / 6) * 6.283;
        for (const spread of [-0.17, 0.17]) {
          const hubPoint = vec(0, Math.cos(angle) * 0.04, Math.sin(angle) * 0.04);
          const rimPoint = vec(0, Math.cos(angle + spread) * 0.225, Math.sin(angle + spread) * 0.225);
          const spokeLine = rimPoint.clone().sub(hubPoint);
          const spoke = M(rbox(0.03, spokeLine.length(), 0.02, 0.006), alloy);
          spoke.position.copy(hubPoint).add(rimPoint).multiplyScalar(0.5);
          spoke.rotation.x = Math.atan2(spokeLine.z, spokeLine.y);
          wheelGroup.add(spoke);
        }
      }
      wheelGroup.add(
        M(new THREE.CylinderGeometry(0.052, 0.052, 0.09, 28), alloy, 0, 0, 0, 0, 0, Math.PI / 2),
      );
      if (front) {
        wheelGroup.add(
          M(new THREE.CylinderGeometry(0.122, 0.122, 0.005, 44), bolt, 0.062, 0, 0, 0, 0, Math.PI / 2),
        );
        for (let i = 0; i < 20; i++) {
          const angle = (i / 20) * 6.283;
          const holeRadius = 0.084 + (i % 3) * 0.014;
          wheelGroup.add(
            M(
              new THREE.CylinderGeometry(0.005, 0.005, 0.0062, 8),
              dark,
              0.062,
              Math.cos(angle) * holeRadius,
              Math.sin(angle) * holeRadius,
              0,
              0,
              Math.PI / 2,
            ),
          );
        }
      }
    }
    wheelGroup.add(M(new THREE.CylinderGeometry(0.009, 0.009, 0.2, 12), bolt, 0, 0, 0, 0, 0, Math.PI / 2));
    return wheelGroup;
  };
  const rearWheel = wheel(isCd70 ? 0.041 : 0.049, false);
  const frontWheel = wheel(isCd70 ? 0.036 : 0.041, true);
  rearWheel.position.set(0, AXLE_HEIGHT, REAR_AXLE_Z);
  frame.add(rearWheel);
  // --- tank, seat, side panels
  const boundsOf = (points) => [
    Math.min(...points.map((point) => point[0])),
    Math.min(...points.map((point) => point[1])),
    Math.max(...points.map((point) => point[0])),
    Math.max(...points.map((point) => point[1])),
  ];
  const tankSpec = spec.tank;
  const tankPaint = livery(toBike, boundsOf(tankSpec.p), paintColor, tankSpec.art);
  const [tankRear] = toBike(tankSpec.p[0][0], 0);
  const [tankFront] = toBike(706, 0);
  const tank = M(
    tankPaint.uv(
      body(outline(toBike, tankSpec.p), tankSpec.w, tankSpec.b, (x, y, z) => {
        const share = clamp((z - tankFront) / (tankRear - tankFront));
        return lerp(1.0, 0.66, share ** 1.7) * lerp(0.84, 1, clamp(share * 4));
      }),
    ),
    coat('#ffffff', { map: tankPaint.map }),
  );
  frame.add(tank);
  {
    const fuelCap = fromPhoto(isCd70 ? 636 : isGs150 ? 600 : 602, isCd70 ? 401 : isGs150 ? 384 : 404);
    frame.add(
      M(new THREE.CylinderGeometry(0.031, 0.034, 0.014, 28), chrome, 0, fuelCap.y + 0.006, fuelCap.z, 0.12),
      M(new THREE.CylinderGeometry(0.024, 0.027, 0.016, 28), chrome, 0, fuelCap.y + 0.019, fuelCap.z, 0.12),
      M(rbox(0.012, 0.007, 0.03, 0.003), chrome, 0, fuelCap.y + 0.03, fuelCap.z, 0.12),
    );
  }
  {
    const limit = clamp;
    const seatOutline = spec.seat;
    const seatFront = toBike(seatOutline[0][0], 0)[0];
    const seatRear = toBike(seatOutline[3][0], 0)[0];
    const seat = body(
      outline(toBike, seatOutline),
      0.262,
      0.05,
      (x, y, z) => {
        const share = limit((z - seatFront) / (seatRear - seatFront));
        return lerp(0.62, 1, limit(share * 3.2)) * lerp(1, 0.86, limit((share - 0.7) / 0.3));
      },
      0.8,
    );
    const positions = seat.attributes.position;
    const coords = new Float32Array(positions.count * 2);
    for (let i = 0; i < positions.count; i++) {
      coords[i * 2] = positions.getZ(i) * 7;
      coords[i * 2 + 1] = positions.getX(i) * 7 + positions.getY(i) * 5;
    }
    seat.setAttribute('uv', new THREE.BufferAttribute(coords, 2));
    frame.add(M(seat, leather));
  }
  if (spec.cowl) frame.add(M(body(outline(toBike, spec.cowl), 0.225, 0.02), paint));
  {
    const panelSpec = spec.panel;
    const panelPaint = livery(toBike, boundsOf(panelSpec.p), panelSpec.base || paintColor, panelSpec.art);
    const panelMaterial = coat('#ffffff', {
      map: panelPaint.map,
      metalness: panelSpec.metal,
      roughness: panelSpec.metal > 0.8 ? 0.22 : 0.4,
    });
    const panel = body(
      outline(toBike, panelSpec.p),
      0.245,
      0.022,
      (x, y, z) => 1 - clamp((z - 0.3) / 0.35) * 0.12,
    );
    frame.add(M(panelPaint.uv(panel), panelMaterial));
    for (const side of [-1, 1]) {
      const badge = fromPhoto((panelSpec.p[4][0] + panelSpec.p[3][0]) / 2, panelSpec.p[3][1] - 12);
      frame.add(
        M(
          new THREE.CylinderGeometry(0.008, 0.008, 0.006, 12),
          bolt,
          side * 0.124,
          badge.y,
          badge.z,
          0,
          0,
          Math.PI / 2,
        ),
      );
    }
  }
  // --- frame, swing arm, chain case
  const frameMetal = dark;
  frame.add(
    tube(fromPhoto(712, 440), fromPhoto(690, 520), 0.024, frameMetal),
    tube(fromPhoto(690, 520), fromPhoto(isCd70 ? 640 : 632, isCd70 ? 600 : 712), 0.017, frameMetal),
    tube(fromPhoto(700, 470), fromPhoto(420, 510), 0.022, frameMetal),
  );
  if (!isCd70)
    frame.add(
      tube(fromPhoto(632, 712), fromPhoto(560, 752), 0.017, frameMetal),
      tube(fromPhoto(560, 752), fromPhoto(420, 740), 0.017, frameMetal),
    );
  frame.add(tube(fromPhoto(440, 520), fromPhoto(420, 740), 0.02, frameMetal));
  for (const side of [-1, 1]) {
    frame.add(
      tube(fromPhoto(430, 500, side * 0.07), fromPhoto(150, 505, side * 0.095), 0.013, frameMetal),
      tube(
        fromPhoto(415, 690, side * 0.062),
        vec(side * 0.085, AXLE_HEIGHT, REAR_AXLE_Z + 0.02),
        0.0165,
        frameMetal,
      ),
      tube(fromPhoto(395, 700, side * 0.07), fromPhoto(240, 540, side * 0.095), 0.01, frameMetal),
      M(rbox(0.012, 0.05, 0.07, 0.01), engineMetal, side * 0.092, AXLE_HEIGHT, REAR_AXLE_Z + 0.015),
      M(
        new THREE.CylinderGeometry(0.011, 0.011, 0.02, 6),
        bolt,
        side * 0.106,
        AXLE_HEIGHT,
        REAR_AXLE_Z,
        0,
        0,
        Math.PI / 2,
      ),
    );
  }
  {
    const plate = new THREE.Shape();
    plate.absarc(REAR_AXLE_Z, AXLE_HEIGHT, 0.112, -1.2, 1.35, false);
    const plateTop = toBike(415, 655);
    const plateBottom = toBike(415, 712);
    plate.lineTo(plateTop[0], plateTop[1]);
    plate.lineTo(plateBottom[0], plateBottom[1]);
    plate.closePath();
    const plateGeometry = new THREE.ExtrudeGeometry(plate, {
      depth: 0.022,
      bevelEnabled: true,
      bevelThickness: 0.006,
      bevelSize: 0.006,
      bevelSegments: 3,
      curveSegments: 26,
    });
    plateGeometry.translate(0, 0, -0.011);
    plateGeometry.rotateY(-Math.PI / 2);
    frame.add(
      M(toCreasedNormals(plateGeometry, 0.6), isCd70 ? chrome : isGs150 ? dark : engineMetal, -0.104, 0, 0),
    );
  } // enclosed chain case, left side
  // --- shocks
  for (const side of [-1, 1]) {
    const t = fromPhoto(isCd70 ? 322 : 258, isCd70 ? 490 : 524, side * 0.128);
    const shockFoot = vec(side * 0.122, AXLE_HEIGHT + 0.035, REAR_AXLE_Z - (isCd70 ? 0.01 : -0.012));
    const shockLine = shockFoot.clone().sub(t);
    const alongShock = (share) => t.clone().addScaledVector(shockLine, share);
    frame.add(
      M(
        new THREE.CylinderGeometry(0.014, 0.014, 0.022, 14),
        chrome,
        t.x + side * 0.004,
        t.y,
        t.z,
        0,
        0,
        Math.PI / 2,
      ),
    );
    if (spec.shock === 'cover')
      frame.add(
        tube(alongShock(0), alongShock(0.6), 0.026, paint, 0.023),
        tube(alongShock(0.56), alongShock(1), 0.015, chrome),
      );
    else {
      frame.add(
        tube(alongShock(0), alongShock(0.34), 0.021, spec.shock === 'black' ? dark : chrome),
        tube(alongShock(0.3), alongShock(1), 0.012, chrome),
      );
      const COILS = 200;
      const coilPath = [];
      const right = vec(1, 0, 0);
      const down = shockLine.clone().normalize();
      const across = down.clone().cross(right);
      for (let i = 0; i <= COILS; i++) {
        const angle = (i / COILS) * Math.PI * 2 * 9;
        coilPath.push(
          alongShock(0.3 + (0.56 * i) / COILS)
            .addScaledVector(right, Math.cos(angle) * 0.024)
            .addScaledVector(across, Math.sin(angle) * 0.024),
        );
      }
      frame.add(
        M(
          new THREE.TubeGeometry(new THREE.CatmullRomCurve3(coilPath), 150, 0.0042, 5),
          spec.shock === 'black' ? dark : chrome,
        ),
      );
    }
  }
  // --- engine
  if (spec.engine === 'up') {
    const scale = isGs150 ? 1.06 : 1;
    frame.add(
      M(
        body(
          outline(toBike, [
            [462, 644, 14],
            [560, 636, 14],
            [590, 660, 16],
            [590, 728, 16],
            [562, 750, 14],
            [474, 748, 16],
            [452, 700, 20],
          ]),
          0.25 * scale,
          0.03,
        ),
        engineMetal,
      ),
      M(
        body(
          outline(toBike, [
            [482, 652, 24],
            [566, 650, 24],
            [582, 694, 26],
            [562, 738, 22],
            [492, 738, 24],
            [468, 694, 28],
          ]),
          0.325 * scale,
          0.022,
        ),
        engineMetal,
      ),
      M(
        body(
          outline(toBike, [
            [398, 650, 12],
            [470, 642, 12],
            [474, 736, 12],
            [402, 728, 14],
          ]),
          0.2,
          0.02,
        ),
        engD,
      ),
    );
    const crankcase = fromPhoto(526, 694);
    for (const side of [-1, 1]) {
      frame.add(
        M(
          new THREE.CylinderGeometry(0.052, 0.056, 0.012, 40),
          engineMetal,
          side * (0.164 * scale),
          crankcase.y,
          crankcase.z,
          0,
          0,
          (side * -Math.PI) / 2,
        ),
        M(
          new THREE.TorusGeometry(0.044, 0.003, 8, 40),
          bolt,
          side * (0.17 * scale),
          crankcase.y,
          crankcase.z,
          0,
          Math.PI / 2,
        ),
      );
      for (let i = 0; i < 8; i++) {
        const angle = (i / 8) * 6.283 + 0.3;
        frame.add(
          M(
            new THREE.CylinderGeometry(0.0055, 0.0055, 0.008, 6),
            bolt,
            side * 0.164 * scale,
            crankcase.y + Math.cos(angle) * 0.077,
            crankcase.z + Math.sin(angle) * 0.074,
            0,
            0,
            Math.PI / 2,
          ),
        );
      }
    }
    const cylinderFoot = fromPhoto(560, 640);
    const cylinderHead = fromPhoto(578, 548);
    const fins = 10;
    const tilt = Math.atan2(cylinderFoot.z - cylinderHead.z, cylinderHead.y - cylinderFoot.y);
    for (let i = 0; i < fins; i++) {
      const finCentre = cylinderFoot.clone().lerp(cylinderHead, i / (fins - 1));
      const finWidth = (i > 6 ? 0.205 : 0.178) * scale;
      frame.add(
        M(
          rbox(finWidth, 0.0075, finWidth * 0.96, 0.0035, 2),
          isGs150 && i < 7 ? dark : engineMetal,
          0,
          finCentre.y,
          finCentre.z,
          -tilt,
        ),
      );
    }
    frame.add(tube(cylinderFoot, cylinderHead, 0.062, engD));
    const headTop = fromPhoto(580, 536);
    frame.add(
      M(rbox(0.15, 0.05, 0.16, 0.018, 4), isGs150 ? engineMetal : blackPaint, 0, headTop.y, headTop.z, -tilt),
      M(
        rbox(0.09, 0.03, 0.1, 0.012, 4),
        isGs150 ? engineMetal : blackPaint,
        0,
        headTop.y + 0.032,
        headTop.z,
        -tilt,
      ),
    );
    for (const side of [-1, 1])
      for (const boltSpot of [-1, 1])
        frame.add(
          M(
            new THREE.CylinderGeometry(0.007, 0.007, 0.02, 6),
            bolt,
            side * 0.056,
            headTop.y + 0.028,
            headTop.z + boltSpot * 0.058,
          ),
        );
    frame.add(
      tube(fromPhoto(604, 575, 0.09), fromPhoto(618, 560, 0.135), 0.009, std('#e9e6dc', 0.3)),
      curve(
        [fromPhoto(618, 560, 0.135), fromPhoto(640, 540, 0.12), fromPhoto(620, 505, 0.03)],
        0.004,
        rubber,
      ),
    );
    frame.add(
      M(
        new THREE.CylinderGeometry(0.026, 0.026, 0.075, 20),
        engineMetal,
        0,
        ...toBike(516, 590).reverse(),
        Math.PI / 2,
      ),
      M(rbox(0.05, 0.08, 0.055, 0.014), engineMetal, 0, ...toBike(512, 606).reverse()),
      curve([fromPhoto(500, 590), fromPhoto(484, 582), fromPhoto(462, 574)], 0.027, rubber, 10),
    );
  } else {
    frame.add(
      M(
        body(
          outline(toBike, [
            [486, 646, 14],
            [578, 640, 16],
            [598, 660, 14],
            [596, 706, 16],
            [560, 720, 14],
            [496, 714, 16],
            [480, 680, 16],
          ]),
          0.2,
          0.028,
        ),
        engineMetal,
      ),
      M(
        body(
          outline(toBike, [
            [506, 652, 26],
            [580, 650, 26],
            [592, 682, 26],
            [574, 712, 22],
            [512, 710, 24],
            [500, 680, 24],
          ]),
          0.27,
          0.02,
        ),
        engineMetal,
      ),
    );
    const gearbox = fromPhoto(544, 681);
    for (const side of [-1, 1])
      frame.add(
        M(
          new THREE.CylinderGeometry(0.05, 0.053, 0.012, 40),
          engineMetal,
          side * 0.137,
          gearbox.y,
          gearbox.z,
          0,
          0,
          (side * -Math.PI) / 2,
        ),
        M(
          new THREE.TorusGeometry(0.041, 0.003, 8, 40),
          bolt,
          side * 0.143,
          gearbox.y,
          gearbox.z,
          0,
          Math.PI / 2,
        ),
      );
    const stepFrom = fromPhoto(602, 668);
    const stepTo = fromPhoto(664, 652);
    const ribs = 9;
    frame.add(tube(stepFrom, stepTo, 0.048, engD));
    for (let i = 0; i < ribs; i++) {
      const ribCentre = stepFrom.clone().lerp(stepTo, i / (ribs - 1));
      const ribWidth = i > 5 ? 0.158 : 0.132;
      frame.add(
        M(rbox(ribWidth, ribWidth * 0.94, 0.007, 0.003, 2), engineMetal, 0, ribCentre.y, ribCentre.z, 0.2),
      );
    }
    const lastPoint = fromPhoto(674, 650);
    frame.add(
      M(rbox(0.1, 0.1, 0.03, 0.012, 4), engineMetal, 0, lastPoint.y, lastPoint.z, 0.2),
      M(
        new THREE.CylinderGeometry(0.026, 0.026, 0.014, 6),
        bolt,
        0,
        lastPoint.y,
        lastPoint.z - 0.02,
        Math.PI / 2 + 0.2,
      ),
    );
    frame.add(
      M(rbox(0.05, 0.075, 0.05, 0.014), engineMetal, 0, ...toBike(592, 580).reverse()),
      curve(
        [fromPhoto(604, 574), fromPhoto(630, 582), fromPhoto(638, 612), fromPhoto(636, 634)],
        0.014,
        engineMetal,
        14,
      ),
      curve([fromPhoto(580, 566), fromPhoto(562, 552), fromPhoto(545, 540)], 0.022, rubber, 10),
      tube(fromPhoto(690, 520), fromPhoto(672, 640), 0.012, frameMetal),
    );
  }
  // --- exhaust, right side
  const exhaust = {}; // where the nitro flame comes out: { tip, axis }
  {
    const pipe = spec.pipe;
    const pipeMetal = pipe.black ? std('#1a1a1c', 0.6, 0.5) : chrome;
    const pipeX = isCd70 ? 0.03 : 0.05;
    frame.add(
      curve(
        toPoints(pipe.head, (t) => lerp(pipeX, 0.142, Math.min(1, t * 1.7))),
        pipe.r[0] * 0.86,
        pipeMetal,
        50,
      ),
    );
    const axisPoints = toPoints(pipe.can, 0.152);
    const canStart = axisPoints[0];
    const z = axisPoints.at(-1);
    const canAxis = z.clone().sub(canStart);
    const canLength = canAxis.length();
    const canGeometry = loft(
      pipe.black
        ? [
            [0, pipe.r[0]],
            [canLength * 0.12, pipe.r[1] * 0.8],
            [canLength * 0.35, pipe.r[1], pipe.r[1] * 1.05],
            [canLength * 0.93, pipe.r[1] * 1.06, pipe.r[1] * 1.2, 0, 0, 2.6],
            [canLength * 0.99, pipe.r[1] * 0.92],
            [canLength, pipe.r[1] * 0.6],
          ]
        : [
            [0, pipe.r[0]],
            [canLength * 0.1, pipe.r[1] * (isCd70 ? 0.95 : 0.62)],
            [canLength * 0.3, pipe.r[1] * (isCd70 ? 1 : 0.86)],
            [canLength * 0.94, pipe.r[1]],
            [canLength * 0.985, pipe.r[1] * 0.86],
            [canLength, pipe.r[1] * 0.55],
          ],
      { seg: 32, sub: 5 },
    );
    const silencer = M(canGeometry, pipeMetal);
    silencer.position.copy(canStart);
    silencer.quaternion.setFromUnitVectors(vec(0, 1, 0), canAxis.normalize());
    Object.assign(exhaust, { tip: z.clone().addScaledVector(canAxis, 0.02), axis: canAxis });
    frame.add(
      silencer,
      tube(z.clone().addScaledVector(canAxis, -0.02), z.clone().addScaledVector(canAxis, 0.022), 0.016, dark),
    );
    for (const share of pipe.black ? [0.02] : [0.09, 0.24]) {
      const band = M(
        new THREE.TorusGeometry(pipe.r[1] * (share < 0.1 && !pipe.black ? 0.9 : 0.8) + 0.002, 0.005, 8, 30),
        chrome,
      );
      band.position.copy(canStart).addScaledVector(canAxis, canLength * share);
      band.quaternion.setFromUnitVectors(vec(0, 0, 1), canAxis);
      frame.add(band);
    }
    if (pipe.shield) {
      const shield = body(outline(toBike, pipe.shield), 0.02, 0.007);
      frame.add(M(shield, chrome, 0.207, 0, 0));
      for (const [photoX, photoY] of [
        [258, 720],
        [357, 732],
      ]) {
        const screw = fromPhoto(photoX, photoY);
        frame.add(
          M(
            new THREE.CylinderGeometry(0.009, 0.009, 0.008, 6),
            bolt,
            0.219,
            screw.y,
            screw.z,
            0,
            0,
            Math.PI / 2,
          ),
        );
      }
      for (let i = 0; i < 3; i++) {
        const slot = fromPhoto(160 + i * 22, 700 + i * 6);
        frame.add(M(rbox(0.004, 0.034, 0.009, 0.002), dark, 0.2175, slot.y, slot.z, 0.72));
      }
    }
  }
  // --- mudguards, grab rail, tail
  const rearGuard = guard(isCd70 ? 0.366 : 0.378, -0.95, 1.02, 0.128, guardM, 0.03);
  rearGuard.position.set(0, AXLE_HEIGHT + GUARD_ROOM, REAR_AXLE_Z); // room for the wheel to come up
  frame.add(rearGuard);
  {
    const flap = guard(
      isCd70 ? 0.395 : 0.408,
      0.98,
      1.3,
      0.12,
      std('#141416', 0.8, 0, { side: THREE.DoubleSide }),
      0.045,
    );
    flap.position.copy(rearGuard.position);
    frame.add(flap);
  }
  for (const side of [-1, 1])
    frame.add(
      curve(
        toPoints(spec.rail, (t) => side * lerp(0.118, 0.1, t)),
        0.0095,
        isGs150 ? dark : chrome,
        50,
      ),
    );
  {
    const lastPoint = spec.rail.at(-1);
    const railEnd = fromPhoto(...lastPoint);
    frame.add(
      tube(vec(-0.1, railEnd.y, railEnd.z), vec(0.1, railEnd.y, railEnd.z), 0.0095, isGs150 ? dark : chrome),
    );
  }
  const rack = [0.9, 0.925];
  for (const side of [-1, 1])
    frame.add(tube(vec(side * 0.12, rack[0], 0.68), vec(side * 0.12, rack[1], 1.09), 0.008, dark));
  for (let i = 0; i < 4; i++)
    frame.add(
      tube(
        vec(-0.12, 0.905 + i * 0.006, 0.74 + i * 0.11),
        vec(0.12, 0.905 + i * 0.006, 0.74 + i * 0.11),
        0.007,
        dark,
      ),
    );
  const tailLamp = patch(
    new THREE.MeshPhysicalMaterial({
      color: '#8a0b0a',
      roughness: 0.16,
      clearcoat: 1,
      emissive: '#ff1a08',
      emissiveIntensity: 0.35,
    }),
    { key: 'base' },
  );
  const tailPosition = fromPhoto(isCd70 ? 96 : 60, isCd70 ? 478 : isGs150 ? 446 : 468);
  if (spec.tail === 'round')
    frame.add(
      M(
        new THREE.CylinderGeometry(0.052, 0.052, 0.045, 32),
        dark,
        0,
        tailPosition.y,
        tailPosition.z - 0.03,
        Math.PI / 2,
      ),
      M(
        new THREE.SphereGeometry(0.052, 30, 12, 0, 6.283, 0, 1.57).scale(1, 0.62, 1),
        tailLamp,
        0,
        tailPosition.y,
        tailPosition.z - 0.008,
        Math.PI / 2,
      ),
    );
  else
    frame.add(
      M(rbox(0.13, 0.075, 0.05, 0.016, 4), tailLamp, 0, tailPosition.y, tailPosition.z),
      M(
        rbox(0.14, 0.085, 0.03, 0.012),
        spec.tail === 'wedge' ? blackPaint : dark,
        0,
        tailPosition.y,
        tailPosition.z - 0.03,
      ),
    );
  frame.add(M(rbox(0.1, 0.16, 0.012, 0.006), dark, 0, tailPosition.y - 0.07, tailPosition.z - 0.035, -0.2));
  const plateTexture = canvasTex(256, 128, (ctx) => {
    ctx.fillStyle = '#f2f2ea';
    ctx.fillRect(0, 0, 256, 128);
    ctx.strokeStyle = '#111';
    ctx.lineWidth = 5;
    ctx.strokeRect(5, 5, 246, 118);
    ctx.fillStyle = '#111';
    ctx.font = 'bold 60px Arial';
    ctx.textAlign = 'center';
    ctx.fillText('RIR 786', 128, 66);
    ctx.font = 'bold 32px Arial';
    ctx.fillText('PUNJAB', 128, 108);
  });
  frame.add(
    M(
      new THREE.PlaneGeometry(0.19, 0.095),
      std('#fff', 0.5, 0, { map: plateTexture }),
      0,
      tailPosition.y - 0.125,
      tailPosition.z + 0.012,
      -0.2,
    ),
    M(rbox(0.2, 0.105, 0.006, 0.004), dark, 0, tailPosition.y - 0.125, tailPosition.z + 0.006, -0.2),
  );
  const blink = (parent, x, y, z, facing, stalk) => {
    parent.add(
      M(new THREE.SphereGeometry(0.024, 20, 14).scale(1, 0.92, 1.25), stalk ? blackPaint : dark, x, y, z),
      M(
        new THREE.SphereGeometry(0.0235, 20, 10, 0, 6.283, 0, 1.4).scale(1, 0.9, 1),
        amber,
        x,
        y,
        z + facing * 0.012,
        (facing * Math.PI) / 2,
      ),
    );
  };
  for (const side of [-1, 1]) {
    const blinkerSpot = fromPhoto(isCd70 ? 98 : 158, isCd70 ? 512 : 545, side * 0.13);
    blink(frame, blinkerSpot.x, blinkerSpot.y, blinkerSpot.z, 1, !isCd70);
    frame.add(tube(vec(side * 0.05, blinkerSpot.y + 0.01, blinkerSpot.z - 0.01), blinkerSpot, 0.006, dark));
  }
  // --- pegs, levers, stand
  frame.add(tube(vec(-0.27, 0.262, 0.135), vec(0.27, 0.262, 0.135), 0.009, dark));
  for (const side of [-1, 1]) {
    frame.add(
      tube(vec(side * 0.16, 0.262, 0.135), vec(side * 0.265, 0.262, 0.135), 0.017, rubber),
      tube(fromPhoto(302, 662, side * 0.12), fromPhoto(302, 662, side * 0.225), 0.014, rubber),
      M(
        rbox(0.014, 0.085, 0.016, 0.004),
        dark,
        side * 0.125,
        fromPhoto(302, 662).y - 0.02,
        fromPhoto(302, 662).z,
      ),
    );
  }
  frame.add(
    curve([vec(0.165, 0.262, 0.1), vec(0.17, 0.235, 0.0), vec(0.175, 0.25, -0.07)], 0.007, chrome, 12),
    M(rbox(0.05, 0.012, 0.03, 0.004), rubber, 0.185, 0.256, -0.07),
    tube(vec(-0.165, 0.28, 0.06), vec(-0.165, 0.27, -0.06), 0.006, chrome),
    tube(vec(-0.165, 0.27, -0.055), vec(-0.205, 0.27, -0.055), 0.009, rubber),
    curve(
      [vec(0.15, 0.4, 0.13), vec(0.19, 0.44, 0.17), vec(0.18, 0.32, 0.26), vec(0.23, 0.315, 0.27)],
      0.008,
      chrome,
      16,
    ),
    tube(vec(-0.13, 0.25, 0.17), vec(-0.15, 0.225, 0.42), 0.01, dark),
  );
  // --- front end, hung on the steering pivot
  const PIVOT_Y = 0.88;
  const PIVOT_Z = -0.385;
  const onBars = (x, y, z) => vec(x, y - PIVOT_Y, z - PIVOT_Z);
  const axle = onBars(0, AXLE_HEIGHT, FRONT_AXLE_Z);
  steer.position.set(0, PIVOT_Y, PIVOT_Z);
  frontWheel.position.copy(axle);
  // the lower half of the fork goes up and down with the wheel, and the mudguard is bolted to it
  const slider = new THREE.Group();
  slider.add(frontWheel);
  steer.add(slider);
  const forkTop = onBars(0, 0.955, -0.325);
  const forkLine = axle.clone().sub(forkTop);
  const alongFork = (share, x) => forkTop.clone().addScaledVector(forkLine, share).setX(x);
  for (const side of [-1, 1]) {
    const x = side * 0.078;
    steer.add(tube(alongFork(0.0, x), alongFork(0.62, x), 0.0165, chrome));
    slider.add(
      tube(alongFork(0.52, x), alongFork(1.0, x), 0.0225, isGs150 ? std('#d2d5d8', 0.32, 0.6) : engineMetal),
      M(rbox(0.03, 0.055, 0.05, 0.012), engineMetal),
    );
    slider.children.at(-1).position.copy(axle).setX(x);
    if (isCd70) steer.add(tube(alongFork(0.03, x), alongFork(0.36, x), 0.0265, paint));
    if (isGs150)
      for (let i = 0; i < 12; i++) {
        const gaiterRing = M(new THREE.TorusGeometry(0.0215 + (i % 2) * 0.005, 0.0062, 7, 20), rubber);
        gaiterRing.position.copy(alongFork(0.24 + i * 0.024, x));
        gaiterRing.quaternion.setFromUnitVectors(vec(0, 0, 1), forkLine.clone().normalize());
        steer.add(gaiterRing);
      }
    else {
      const forkSeal = M(new THREE.CylinderGeometry(0.0255, 0.0235, 0.03, 18), rubber);
      forkSeal.position.copy(alongFork(0.53, x));
      forkSeal.quaternion.setFromUnitVectors(vec(0, -1, 0), forkLine.clone().normalize());
      slider.add(forkSeal);
      steer.add(M(rbox(0.006, 0.042, 0.018, 0.003), amber));
      steer.children.at(-1).position.copy(alongFork(0.45, side * 0.103));
      steer.children.at(-1).rotation.x = 0.5;
    }
    steer.add(M(rbox(0.04, 0.022, 0.03, 0.008), engineMetal));
    steer.children.at(-1).position.copy(onBars(side * 0.03, 1.035, -0.37));
  }
  for (const side of [-1, 1]) {
    const cap = M(new THREE.CylinderGeometry(0.014, 0.016, 0.016, 6), bolt);
    cap.position.copy(alongFork(-0.012, side * 0.078));
    cap.quaternion.setFromUnitVectors(vec(0, -1, 0), forkLine.clone().normalize());
    steer.add(cap);
  }
  for (const share of [0.02, 0.27]) {
    const yoke = M(rbox(0.205, 0.026, 0.06, 0.011), dark);
    yoke.position.copy(alongFork(share, 0));
    yoke.rotation.x = 0.5;
    steer.add(yoke);
  }
  steer.add(tube(onBars(0, 0.93, -0.325), onBars(0, 0.8, -0.39), 0.026, dark));
  const frontGuard = guard(isCd70 ? 0.352 : 0.36, -0.74, 1.72, 0.112, guardM, 0.012);
  frontGuard.position.copy(axle);
  slider.add(frontGuard);
  {
    const flap = guard(
      isCd70 ? 0.37 : 0.376,
      1.66,
      1.98,
      0.108,
      std('#141416', 0.8, 0, { side: THREE.DoubleSide }),
      0.03,
    );
    flap.position.copy(axle);
    slider.add(flap);
  }
  const onWheel = (angle, radius, x) =>
    vec(x, axle.y + Math.cos(angle) * radius, axle.z + Math.sin(angle) * radius);
  for (const side of [-1, 1])
    for (const angle of isGs150 ? [0.35] : [-0.55, 1.25, 0.3])
      slider.add(
        tube(
          onWheel(angle, 0.328, side * 0.053),
          onWheel(
            angle > 0.2 && angle < 0.4 ? 0.35 : angle > 1 ? 1.0 : 0.1,
            angle > 1 ? 0.07 : 0.17,
            side * 0.074,
          ),
          0.0042,
          isGs150 ? dark : chrome,
        ),
      );
  // headlight
  const lensM = patch(
    new THREE.MeshPhysicalMaterial({
      color: '#fbf6e8',
      roughness: 0.06,
      clearcoat: 1,
      emissive: '#ffe2b0',
      emissiveIntensity: 0.2,
    }),
    { key: 'base' },
  );
  const squareLamp = spec.light === 'square';
  const lampPower = squareLamp ? 3.6 : 2;
  const lampHalfWidth = squareLamp ? 0.086 : 0.082;
  const lampHalfHeight = squareLamp ? 0.074 : 0.082;
  const headlamp = new THREE.Group();
  headlamp.position.copy(onBars(0, squareLamp ? 0.93 : 0.935, -0.47));
  headlamp.rotation.x = -Math.PI / 2;
  steer.add(headlamp);
  headlamp.add(
    M(
      loft(
        [
          [-0.055, 0.001, 0.001, 0, 0, lampPower],
          [-0.05, lampHalfWidth * 0.55, lampHalfHeight * 0.55, 0, 0, lampPower],
          [-0.02, lampHalfWidth * 0.88, lampHalfHeight * 0.88, 0, 0, lampPower],
          [0.04, lampHalfWidth, lampHalfHeight, 0, 0, lampPower],
          [0.058, lampHalfWidth, lampHalfHeight, 0, 0, lampPower],
        ],
        { seg: 44 },
      ),
      isGs150 ? chrome : blackPaint,
    ),
    M(
      loft(
        [
          [0.05, lampHalfWidth * 1.03, lampHalfHeight * 1.03, 0, 0, lampPower],
          [0.062, lampHalfWidth * 1.07, lampHalfHeight * 1.07, 0, 0, lampPower],
          [0.074, lampHalfWidth * 1.0, lampHalfHeight * 1.0, 0, 0, lampPower],
          [0.07, lampHalfWidth * 0.92, lampHalfHeight * 0.92, 0, 0, lampPower],
        ],
        { seg: 44 },
      ),
      chrome,
    ),
    M(
      loft(
        [
          [0.055, lampHalfWidth * 0.95, lampHalfHeight * 0.95, 0, 0, lampPower],
          [0.07, lampHalfWidth * 0.93, lampHalfHeight * 0.93, 0, 0, lampPower],
          [0.081, lampHalfWidth * 0.6, lampHalfHeight * 0.6, 0, 0, lampPower],
          [0.085, 0.001, 0.001, 0, 0, lampPower],
        ],
        { seg: 44 },
      ),
      lensM,
    ),
  );
  for (const side of [-1, 1]) {
    const lampSpot = onBars(side * 0.135, squareLamp ? 0.925 : 0.905, -0.475);
    blink(steer, lampSpot.x, lampSpot.y, lampSpot.z, -1, !isCd70);
    steer.add(tube(onBars(side * 0.07, lampSpot.y + PIVOT_Y, -0.42), lampSpot, 0.007, dark));
  }
  steer.add(M(new THREE.CylinderGeometry(0.03, 0.034, 0.03, 24), chrome));
  steer.children.at(-1).position.copy(onBars(0, 0.79, -0.475));
  steer.children.at(-1).rotation.x = Math.PI / 2;
  const dashboard = makeDashboard(spec.dash, {
    at: onBars,
    handlebar: steer,
    dark,
    chrome,
    scales: spec.fat ? 'heavy' : 'bike',
  });
  // bars, grips, levers, mirrors, cables
  const barM = isCd70 || isGs150 ? dark : chrome;
  const mirrorChrome = coat('#b9c7d1', { metalness: 1, roughness: 0.03 });
  steer.add(tube(onBars(-0.05, 1.045, -0.37), onBars(0.05, 1.045, -0.37), 0.0115, barM));
  const mirrors = [];
  /** Each mirror shows its own side of the view behind, flipped left to right. */
  const mirrorGlass = (geometry, side, y, z) => {
    const { uv: uvs } = geometry.attributes;
    for (let i = 0; i < uvs.count; i++) {
      const across = 0.5 + side * 0.21 + (uvs.getX(i) - 0.5) * 0.58;
      uvs.setXY(i, 1 - across, 0.08 + uvs.getY(i) * 0.84);
    }
    const mesh = M(geometry, mirrorChrome, 0, y, z);
    mirrors.push(mesh);
    return mesh;
  };
  for (const side of [-1, 1]) {
    steer.add(
      curve(
        [
          onBars(side * 0.05, 1.045, -0.37),
          onBars(side * 0.12, 1.065, -0.375),
          onBars(side * 0.2, 1.112, -0.35),
          onBars(side * 0.29, 1.105, -0.3),
          onBars(side * 0.37, 1.08, -0.242),
        ],
        0.0112,
        barM,
        30,
      ),
    );
    const gripInner = onBars(side * 0.285, 1.107, -0.303);
    const gripOuter = onBars(side * 0.385, 1.075, -0.231);
    const gripLine = gripOuter.clone().sub(gripInner);
    steer.add(tube(gripInner, gripOuter, 0.0172, rubber));
    for (let i = 0; i < 8; i++) {
      const ridge = M(new THREE.TorusGeometry(0.0172, 0.0016, 6, 18), rubber);
      ridge.position.copy(gripInner).addScaledVector(gripLine, i / 7);
      ridge.quaternion.setFromUnitVectors(vec(0, 0, 1), gripLine.clone().normalize());
      steer.add(ridge);
    }
    const switchBox = M(rbox(0.04, 0.042, 0.046, 0.013), dark);
    switchBox.position.copy(onBars(side * 0.258, 1.11, -0.32));
    steer.add(
      switchBox,
      curve(
        [
          onBars(side * 0.235, 1.105, -0.355),
          onBars(side * 0.3, 1.095, -0.368),
          onBars(side * 0.352, 1.075, -0.335),
          onBars(side * 0.388, 1.06, -0.3),
        ],
        0.0058,
        isGs150 ? dark : bolt,
        20,
      ),
      curve(
        [
          onBars(side * 0.235, 1.1, -0.36),
          onBars(side * 0.16, 1.0, -0.47),
          onBars(side * 0.07, 0.9, -0.4),
          onBars(side * 0.045, 0.72, -0.3),
        ],
        0.0042,
        rubber,
        24,
      ),
    );
    steer.add(
      curve(
        [
          onBars(side * 0.245, 1.12, -0.33),
          onBars(side * 0.265, 1.19, -0.35),
          onBars(side * 0.31, 1.255, -0.34),
        ],
        0.005,
        isGs150 ? dark : barM,
        14,
      ),
    );
    const mirrorHead = new THREE.Group();
    mirrorHead.position.copy(onBars(side * 0.33, 1.305, -0.335));
    mirrorHead.scale.setScalar(1.35);
    mirrorHead.rotation.set(0.05, side * -0.12, spec.mirror === 'drop' ? side * -0.2 : 0);
    steer.add(mirrorHead);
    if (spec.mirror === 'drop')
      mirrorHead.add(
        M(
          loft(
            [
              [-0.02, 0.001],
              [-0.015, 0.032, 0.026, 0, 0, 2.3],
              [0, 0.044, 0.05, 0, 0.004, 2.3],
              [0.008, 0.046, 0.053, 0, 0.004, 2.3],
            ],
            { seg: 32 },
          ).rotateX(Math.PI / 2),
          dark,
        ),
        mirrorGlass(new THREE.CircleGeometry(1, 36).scale(0.042, 0.049, 1), side, -0.004, 0.0087),
      );
    else
      mirrorHead.add(
        M(rbox(0.12, 0.076, 0.02, 0.01, 4), dark),
        mirrorGlass(new THREE.PlaneGeometry(0.106, 0.062), side, 0, 0.0108),
      );
  }
  if (isGs150) {
    const caliper = M(rbox(0.042, 0.095, 0.06, 0.012), dark);
    caliper.position.copy(onBars(0.062, 0.375, -0.585));
    caliper.rotation.x = 0.55;
    slider.add(caliper);
    steer.add(
      curve(
        [
          onBars(0.062, 0.42, -0.57),
          onBars(0.1, 0.62, -0.5),
          onBars(0.1, 0.85, -0.42),
          onBars(0.2, 1.08, -0.36),
        ],
        0.0042,
        rubber,
        24,
      ),
    );
    steer.add(M(rbox(0.045, 0.035, 0.045, 0.01), engineMetal));
    steer.children.at(-1).position.copy(onBars(0.21, 1.14, -0.345));
  } else
    steer.add(
      curve(
        [
          onBars(-0.055, 0.34, -0.63),
          onBars(-0.1, 0.5, -0.54),
          onBars(-0.09, 0.75, -0.44),
          onBars(-0.2, 1.05, -0.38),
        ],
        0.0042,
        rubber,
        24,
      ),
    );
  const extras = { kind, frame, steer, onBars, body, M, paint, paintColor, dark, chrome, lensM };
  if (spec.fat) dressHeavyBike(extras);
  // crash guard, a must on the Karakoram
  if (!spec.bare)
    frame.add(
      curve(
        [
          vec(-0.05, 0.53, -0.3),
          vec(-0.2, 0.55, -0.34),
          vec(-0.3, 0.49, -0.34),
          vec(-0.31, 0.37, -0.29),
          vec(-0.21, 0.285, -0.2),
          vec(0, 0.27, -0.15),
          vec(0.21, 0.285, -0.2),
          vec(0.31, 0.37, -0.29),
          vec(0.3, 0.49, -0.34),
          vec(0.2, 0.55, -0.34),
          vec(0.05, 0.53, -0.3),
        ],
        0.0115,
        isGs150 ? dark : chrome,
        80,
      ),
    );
  return {
    B: frame,
    steer,
    rw: rearWheel,
    fw: frontWheel,
    slider,
    forkWay: forkLine.clone().divideScalar(forkLine.y),
    ax: axle,
    P: onBars,
    tank,
    lensM,
    tl: tailLamp,
    exhaust,
    dashboard,
    mirrors,
    mirrorChrome: mirrorChrome,
  };
}
