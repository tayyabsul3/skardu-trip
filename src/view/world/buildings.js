// Dhabas, viewpoints, gates and mosques along the road
import * as THREE from 'three';
import { WIDE } from '../../model/world.js';
import { URDU, URDU_FONT } from './signs.js';
import { person } from './people.js';

export function dhaba(road, kit, group, stop, R) {
  const matrix = road
    .frame(stop.s, -12.5, true, -Math.PI / 2)
    .multiply(new THREE.Matrix4().makeRotationY(Math.PI));
  stop.park = { s: stop.s - 2, d: -5.6 - WIDE };
  kit.box(9, 1.6, 6, '#7d7568', matrix, 0, -0.75, -1);
  kit.box(9, 3, 0.25, '#c7a06d', matrix, 0, 1.5, -3.6);
  kit.box(0.25, 3, 5, '#b98f5c', matrix, -4.4, 1.5, -1.2);
  kit.box(0.25, 3, 5, '#b98f5c', matrix, 4.4, 1.5, -1.2);
  kit.box(10, 0.16, 7.4, '#6b5136', matrix, 0, 3.15, -0.4, 0, 0, 0.06);
  for (const x of [-4.4, 0, 4.4]) kit.cyl(0.09, 3.1, '#6b4a2d', matrix, x, 1.5, 2.6);
  kit.box(4.6, 1.05, 0.8, '#8a4f2c', matrix, -1.6, 0.55, -1.2);
  kit.box(4.7, 0.08, 0.95, '#d8d0c0', matrix, -1.6, 1.1, -1.2);
  for (const x of [-3, -2.2, -1.3]) {
    kit.sph(0.24, '#b9bcc0', matrix, x, 1.32, -1.2, 1.05);
    kit.cyl(0.05, 0.12, '#222', matrix, x, 1.6, -1.2);
  }
  for (let i = 0; i < 6; i++) kit.cyl(0.05, 0.12, '#c77b3e', matrix, -0.6 + i * 0.16, 1.2, -1.1);
  for (const [x, z] of [
    [-2.6, 4.4],
    [1.2, 4.6],
    [3, 0.8],
  ]) {
    // charpai
    for (const charpoy of [-0.85, 0.85]) {
      kit.box(0.09, 0.5, 0.09, '#6e3f22', matrix, x + charpoy, 0.25, z - 0.4);
      kit.box(0.09, 0.5, 0.09, '#6e3f22', matrix, x + charpoy, 0.25, z + 0.4);
    }
    kit.box(1.85, 0.08, 0.95, '#c9b184', matrix, x, 0.5, z);
    for (let i = 0; i < 3; i++) kit.box(1.8, 0.02, 0.12, '#a33b2c', matrix, x, 0.55, z - 0.3 + i * 0.3);
    kit.cyl(0.13, 0.7, '#8b1e3f', matrix, x + 0.65, 0.66, z, 0.13, 8);
    person(kit, matrix.clone().multiply(new THREE.Matrix4().makeTranslation(x - 0.3, 0.1, z)), R, true);
  }
  person(kit, matrix.clone().multiply(new THREE.Matrix4().makeTranslation(-1.8, 0, -2)), R);
  for (let i = 0; i <= 20; i++) {
    const x = -4.6 + i * 0.46;
    kit.sph(
      0.07,
      ['#ffcf70', '#ff8f5a', '#ffe9a8'][i % 3],
      matrix,
      x,
      2.95 - Math.sin(((i % 5) / 5) * Math.PI) * 0.22,
      3.1,
      1,
      1,
      1,
    );
  }
  kit.sph(0.12, '#ffd890', matrix, 0, 2.7, -1, 1, 1, 'n');
  kit.box(9.9, 0.06, 0.06, '#ff5a2e', matrix, 0, 3.32, 3.32, 0, 'n');
  for (const x of [-4.95, 4.95]) kit.box(0.06, 0.06, 7, '#ff2e8a', matrix, x, 3.3, -0.3, 0, 'n');
  kit.box(0.12, 2.1, 2.1, '#0e1013', matrix, 5.3, 4.2, 3.2);
  for (const lampX of [1, -1]) kit.sign(matrix, 8, 2, 2, 5.3 + lampX * 0.08, 4.2, 3.2, (lampX * Math.PI) / 2);
  kit.cyl(0.07, 3.4, '#444', matrix, 5.3, 1.6, 3.2);
  kit.pool(matrix, 0, 0.13, 4, 15, 12, '#ffa04e', 1);
  kit.pool(matrix, 5.3, 0.14, 4, 7, 7, '#ff4a4a', 0.7);
  road.board(group, matrix, 'dh' + stop.name, 6, 1.2, 3.85, 3.15, 768, 154, (ctx, width, height) => {
    const gradient = ctx.createLinearGradient(0, 0, width, 0);
    gradient.addColorStop(0, '#8e1b1b');
    gradient.addColorStop(1, '#c4541c');
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, width, height);
    ctx.strokeStyle = '#f3c74b';
    ctx.lineWidth = 8;
    ctx.strokeRect(6, 6, width - 12, height - 12);
    ctx.fillStyle = '#fff3cf';
    ctx.textAlign = 'center';
    ctx.font = `bold 46px ${URDU_FONT}`;
    ctx.fillText(stop.type === 'town' ? `${URDU[stop.name]} ہوٹل` : 'چائے پراٹھا', width / 2, 70);
    ctx.font = 'bold 34px Georgia';
    ctx.fillText(stop.type === 'town' ? stop.name + ' Hotel & Tea' : stop.name, width / 2, 124);
  });
}
export function view(road, kit, group, stop, R) {
  stop.park = { s: stop.s - 2, d: -5.2 - WIDE };
  const matrix = road.frame(stop.s, -7.6, true, 0);
  kit.cyl(0.08, 7, '#ddd', matrix, 0.6, 3.4, 0);
  road.board(group, matrix, 'flag', 2.1, 1.4, 6.1, 0.02, 256, 170, (ctx, width, height) => {
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, width, height);
    ctx.fillStyle = '#01411c';
    ctx.fillRect(width * 0.25, 0, width, height);
    ctx.fillStyle = '#fff';
    ctx.beginPath();
    ctx.arc(width * 0.6, height * 0.5, 42, 0, 7);
    ctx.fill();
    ctx.fillStyle = '#01411c';
    ctx.beginPath();
    ctx.arc(width * 0.65, height * 0.44, 36, 0, 7);
    ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.font = '34px Arial';
    ctx.fillText('★', width * 0.67, height * 0.45);
  }).material.side = THREE.DoubleSide;
  const boardMatrix = road.frame(stop.s + 7, -7, true, 0.25);
  kit.box(3.7, 2.3, 0.25, '#9a8c77', boardMatrix, 0, 1.7, 0);
  kit.box(4, 1.4, 0.7, '#7d7466', boardMatrix, 0, 0.1, 0);
  road.board(
    group,
    boardMatrix,
    'v' + stop.name,
    3.4,
    2,
    1.75,
    0.14,
    512,
    320,
    road.green(stop.name, `Elevation ${stop.el} m`),
  );
  for (let i = 0; i < 4; i++)
    person(kit, road.frame(stop.s + 12 + R() * 6, -7 - R() * 2, true, R() * 6), R, false, true);
  if (stop.name === 'Babusar Top')
    gate(
      road,
      kit,
      group,
      stop.s + 30,
      'Welcome to Gilgit-Baltistan',
      'گلگت بلتستان میں خوش آمدید',
      '#7a2420',
    );
}
export function gate(road, kit, group, distance, english, urdu, color) {
  const matrix = road.frame(distance);
  for (const y of [5.12, 7.08]) kit.box(11.8 + WIDE * 2, 0.06, 0.06, '#ffc83b', matrix, 0, y, 0.36, 0, 'n');
  for (const x of [-6.2 - WIDE, 6.2 + WIDE]) {
    kit.box(1.3, 7.4, 1.3, '#a08e74', matrix, x, 3, 0);
    kit.box(1.7, 0.4, 1.7, '#d8c9a8', matrix, x, 6.8, 0);
    kit.sph(0.5, '#d9a520', matrix, x, 7.3, 0);
  }
  kit.box(12 + WIDE * 2, 1.9, 0.6, color, matrix, 0, 6.1, 0);
  road.board(group, matrix, 'g' + english, 10.6, 1.75, 6.1, 0.32, 1024, 170, (ctx, width, height) => {
    ctx.fillStyle = color;
    ctx.fillRect(0, 0, width, height);
    ctx.fillStyle = '#fff6da';
    ctx.textAlign = 'center';
    ctx.font = `bold 52px ${URDU_FONT}`;
    ctx.fillText(urdu, width / 2, 74);
    ctx.font = 'bold 44px Georgia';
    ctx.fillText(english, width / 2, 144);
  });
}
export function mosque(road, kit, stop) {
  const matrix = road.frame(stop.s + 34, 19, true, Math.PI / 2);
  kit.box(11, 6, 10, '#7d7568', matrix, 0, -2.6, 0);
  kit.box(10, 5, 9, '#ece7da', matrix, 0, 2.6, 0);
  kit.box(10.4, 0.4, 9.4, '#2f7f5f', matrix, 0, 5.2, 0);
  kit.cyl(2.2, 0.9, '#ece7da', matrix, 0, 5.8, 0, 2.2, 16);
  kit.add(
    new THREE.SphereGeometry(2.4, 18, 12),
    '#2f8f6a',
    matrix.clone().multiply(new THREE.Matrix4().makeTranslation(0, 6.9, 0)),
  );
  kit.cyl(0.05, 1.4, '#d9a520', matrix, 0, 9.8, 0);
  for (const x of [-4.6, 4.6]) {
    kit.cyl(0.6, 12, '#f1ecdf', matrix, x, 5.6, -4.2, 0.45, 10);
    kit.cyl(0.85, 0.4, '#2f7f5f', matrix, x, 10.4, -4.2, 0.85, 10);
    kit.add(
      new THREE.ConeGeometry(0.6, 1.6, 10),
      '#2f8f6a',
      matrix.clone().multiply(new THREE.Matrix4().makeTranslation(x, 12.4, -4.2)),
    );
    kit.sph(0.2, '#7dffb0', matrix, x, 11, -4.2, 1, 1, 'n');
    kit.add(
      new THREE.TorusGeometry(0.88, 0.035, 5, 20).rotateX(Math.PI / 2),
      '#4dff9a',
      matrix.clone().multiply(new THREE.Matrix4().makeTranslation(x, 10.65, -4.2)),
      'n',
    );
  }
  for (const x of [-3, 0, 3]) {
    kit.box(1.6, 2.9, 0.1, '#ffce86', matrix, x, 1.6, -4.53, 0, 1);
    kit.box(2, 0.25, 0.3, '#2f7f5f', matrix, x, 3.2, -4.55);
  }
}
