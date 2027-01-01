// People sitting on bikes, bicycles and in rickshaws. Faces are never drawn: heads are plain, wrapped or in a helmet
import { IDENTITY, bar, pick } from './parts.js';

const KAMEEZ = ['#e8e2d2', '#7b93a8', '#5a6b52', '#8a6f55', '#30343c', '#c9b893', '#51687a'];
const SCARF = ['#d9d2c0', '#8c8475', '#a33b2e', '#4a4f52', '#c2a878'];
const SKIN = ['#8d5f42', '#a3714f', '#77492f'];

function drawHead(kit, head, { skin, helmet, shawl, scarf }) {
  const [x, y, z] = head;
  kit.sph(0.1, skin, IDENTITY, ...head, 1.2, 1.05);
  if (helmet) {
    kit.sph(0.145, helmet, IDENTITY, x, y + 0.03, z + 0.01, 1, 1.1, 'c');
    kit.sph(0.128, '#0d1118', IDENTITY, x, y + 0.015, z - 0.035, 0.62, 1.05, 'k'); // dark visor
  } else if (scarf) {
    // wrapped right round against the dust
    kit.sph(0.128, scarf, IDENTITY, x, y + 0.012, z, 1.12, 1.05);
    kit.sph(0.115, scarf, IDENTITY, x, y - 0.105, z + 0.015, 0.45, 1.1);
  } else if (shawl) kit.sph(0.135, shawl, IDENTITY, x, y + 0.02, z + 0.035, 1.15, 1);
  else kit.sph(0.105, '#17120e', IDENTITY, x, y + 0.035, z + 0.02, 1.05, 1.05);
}

/** The same person on their feet, standing at (0, 0, 0). look: what seatedPerson() wrote down. */
export function standingPerson(kit, look) {
  const { cloth, skin, bags } = look;
  bar(kit, [0, 0.84, 0], [0, 1.34, 0], 0.165, 0.175, cloth, 0, 14);
  bar(kit, [0, 0.56, 0], [0, 0.9, 0], 0.2, 0.165, cloth, 0, 14); // the long shirt
  kit.sph(0.215, cloth, IDENTITY, 0, 1.33, 0, 0.62, 0.84);
  bar(kit, [0, 1.38, 0], [0, 1.52, 0], 0.055, 0.05, skin);
  drawHead(kit, [0, 1.61, -0.01], look);
  for (const side of [-1, 1]) {
    bar(kit, [side * 0.2, 1.33, 0], [side * 0.3, 1.08, 0.04], 0.065, 0.055, cloth);
    bar(kit, [side * 0.3, 1.08, 0.04], [side * 0.3, 0.84, -0.06], 0.055, 0.045, cloth);
    kit.sph(0.045, skin, IDENTITY, side * 0.3, 0.8, -0.07);
    bar(kit, [side * 0.1, 0.82, 0], [side * 0.13, 0.45, -0.03], 0.1, 0.085, cloth);
    bar(kit, [side * 0.13, 0.45, -0.03], [side * 0.14, 0.07, 0.02], 0.085, 0.055, cloth);
    kit.box(0.08, 0.06, 0.24, '#2a1d15', IDENTITY, side * 0.14, 0.03, -0.03);
  }
  if (bags) kit.box(0.3, 0.36, 0.16, bags, IDENTITY, 0, 1.18, 0.22);
}

/** Someone in shalwar kameez, sitting with the hips at (x, y, z). */
export function seatedPerson(
  kit,
  R,
  x,
  y,
  z,
  { hands, feet, helmet, shawl, scarf, bags, lean = 0.12, tone },
) {
  kit = kit.people || kit;
  const cloth = shawl || pick(R, KAMEEZ);
  const skin = tone || pick(R, SKIN);
  const chest = [x, y + 0.42, z - lean];
  bar(kit, [x, y - 0.06, z], chest, 0.17, 0.175, cloth, 0, 14);
  kit.sph(0.215, cloth, IDENTITY, chest[0], chest[1] - 0.02, chest[2], 0.62, 0.84);
  bar(kit, [x, y + 0.46, z - lean], [x, y + 0.6, z - lean * 1.2], 0.055, 0.05, skin);
  const head = [x, y + 0.7, z - lean * 1.35];
  const look = { cloth, skin, helmet, shawl, bags, scarf: scarf && !helmet && pick(R, SCARF) };
  if (typeof scarf === 'string') look.scarf = scarf;
  drawHead(kit, head, look);
  kit.looks?.push(look);

  for (const side of [-1, 1]) {
    const shoulder = [x + side * 0.2, y + 0.42, z - lean];
    const hand = hands ? [side * hands[0], hands[1], hands[2]] : [x + side * 0.14, y + 0.08, z - 0.3];
    const elbow = [
      (shoulder[0] + hand[0]) / 2 + side * 0.07,
      (shoulder[1] + hand[1]) / 2 - 0.06,
      (shoulder[2] + hand[2]) / 2 + 0.05,
    ];
    bar(kit, shoulder, elbow, 0.065, 0.055, cloth);
    bar(kit, elbow, hand, 0.055, 0.045, cloth);
    kit.sph(0.045, skin, IDENTITY, ...hand);
    const foot = feet ? [side * feet[0], feet[1], feet[2]] : [x + side * 0.12, y - 0.42, z - 0.42];
    const knee = [
      x + side * (feet ? 0.2 : 0.13),
      feet ? y - 0.1 : y + 0.02,
      Math.min(z - 0.4, foot[2] - 0.12),
    ];
    bar(kit, [x + side * 0.09, y, z], knee, 0.1, 0.085, cloth);
    bar(kit, knee, foot, 0.085, 0.055, cloth);
    kit.box(0.08, 0.06, 0.22, '#2a1d15', IDENTITY, foot[0], foot[1], foot[2] - 0.05);
  }
  if (bags) kit.box(0.3, 0.36, 0.16, bags, IDENTITY, x, y + 0.3, z + 0.2);
}
