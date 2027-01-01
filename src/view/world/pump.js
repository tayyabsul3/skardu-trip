// Fuel for both the 3D petrol stations and the filling panel
import { person } from './people.js';
import { WIDE } from '../../model/world.js';
import { PRICES } from '../../model/prices.js';
export function buildPump(road, kit, group, stop, R) {
  const matrix = road.frame(stop.s, -12.2, true, 0);
  const green = '#0d6b3a';
  const white = '#e8e8e2';
  stop.park = { s: stop.s + 0.4, d: -9.9 - WIDE };
  kit.box(13.5, 0.7, 19, '#8f8c84', matrix, 0.2, -0.3, 0);
  for (const z of [-6, 0, 6]) kit.box(13.5, 0.02, 0.06, '#6c6963', matrix, 0.2, 0.055, z);
  // canopy
  kit.box(9.4, 0.3, 11, white, matrix, 0.6, 5.15, 0);
  kit.box(9.6, 0.75, 11.2, green, matrix, 0.6, 4.75, 0);
  kit.box(9.64, 0.16, 11.24, '#ffd21f', matrix, 0.6, 4.52, 0);
  kit.box(9.2, 0.06, 10.8, '#f4f4ee', matrix, 0.6, 4.4, 0);
  for (const x of [-4.24, 5.44]) kit.box(0.06, 0.08, 11.2, '#3dff8a', matrix, x, 4.36, 0, 0, 'n');
  for (const z of [-5.64, 5.64]) kit.box(9.6, 0.08, 0.06, '#3dff8a', matrix, 0.6, 4.36, z, 0, 'n');
  for (const z of [-3.6, 0, 3.6])
    for (const x of [-1.6, 2.6]) {
      kit.box(1.3, 0.07, 0.55, '#fff2d0', matrix, x, 4.35, z, 0, 'n');
    }
  kit.pool(matrix, 1, 0.09, 0, 17, 19, '#e8f4d8', 1.25);
  // island and pumps
  kit.box(1.3, 0.24, 8.6, '#c9c5b9', matrix, 0, 0.16, 0);
  for (const z of [-4.1, 4.1]) {
    kit.box(0.42, 4.4, 0.42, white, matrix, 0, 2.3, z);
    kit.box(0.46, 0.5, 0.46, '#ffd21f', matrix, 0, 0.7, z);
    kit.cyl(0.09, 0.95, '#d6421f', matrix, 0.45, 0.7, z * 1.12, 0.09, 12);
  }
  for (const z of [-1.9, 1.3]) {
    kit.box(0.62, 1.75, 1.0, '#eceae2', matrix, 0, 1.15, z);
    kit.box(0.66, 0.5, 1.04, green, matrix, 0, 0.62, z);
    kit.box(0.7, 0.34, 1.06, '#ffd21f', matrix, 0, 2.15, z, 0, 'c');
    for (const side of [-1, 1]) {
      road.board(
        group,
        matrix.clone().multiply(new matrix.constructor().makeTranslation(side * 0.312, 0, z)),
        'lcd',
        0.7,
        0.5,
        1.6,
        0.006,
        192,
        136,
        (ctx, width, height) => {
          ctx.fillStyle = '#0d1412';
          ctx.fillRect(0, 0, width, height);
          ctx.fillStyle = '#7dffb0';
          ctx.font = 'bold 40px "Courier New",monospace';
          ctx.textAlign = 'right';
          ctx.fillText('0.00', width - 14, 48);
          ctx.fillText('0', width - 14, 96);
          ctx.font = '15px Arial';
          ctx.textAlign = 'left';
          ctx.fillText('Litres', 12, 44);
          ctx.fillText('Rs', 12, 92);
          ctx.fillText(`Rs ${PRICES.petrol} / litre`, 12, 124);
        },
        (side * Math.PI) / 2,
      );
      kit.box(0.09, 0.24, 0.12, '#17181a', matrix, side * 0.33, 1.12, z + 0.3);
      kit.box(0.05, 0.05, 0.2, '#b9bcc0', matrix, side * 0.37, 1.05, z + 0.38, 0, 'm', 0.7);
      const STEPS = 12;
      const hosePoint = (t) => [
        side * (0.34 + Math.sin(t * Math.PI) * 0.22),
        1.95 - t * 0.95 - Math.sin(t * Math.PI) * 0.72,
        z + 0.42 - t * 0.12,
      ];
      for (let i = 0; i < STEPS; i++) {
        const fromPoint = hosePoint(i / STEPS);
        const toPoint = hosePoint((i + 1) / STEPS);
        const from = road.v3(...fromPoint).applyMatrix4(matrix);
        const to = road.v3(...toPoint).applyMatrix4(matrix);
        const turn = new matrix.constructor().lookAt(from, to, road.v3(0, 1, 0));
        turn.setPosition(from.clone().add(to).multiplyScalar(0.5));
        kit.box(0.036, 0.036, from.distanceTo(to) * 1.1, '#141414', turn);
      }
    }
  }
  // tuck shop
  kit.box(3.2, 3.1, 7, '#d9d3c2', matrix, -5.0, 1.5, 0.5);
  kit.box(3.5, 0.24, 7.4, green, matrix, -5.0, 3.15, 0.5);
  kit.box(0.06, 1.35, 3.4, '#ffdf9e', matrix, -3.39, 1.65, 1.6, 0, 1);
  for (const z of [0.5, 1.6, 2.7]) kit.box(0.1, 1.4, 0.07, '#4a4d50', matrix, -3.37, 1.65, z);
  kit.box(0.08, 2.2, 1.05, '#6c4a2c', matrix, -3.38, 1.15, -1.5);
  kit.box(0.9, 0.09, 3.7, '#a5482f', matrix, -3.0, 2.62, 1.6, 0, 0, 0, -0.18);
  kit.sign(matrix, 4, 2.9, 0.72, -3.34, 2.95, -1.2, Math.PI / 2);
  for (let i = 0; i < 9; i++)
    kit.box(
      0.34,
      0.24,
      0.3,
      ['#c0392b', '#e0a030', '#2f7a4a', '#35608a'][(R() * 4) | 0],
      matrix,
      -3.0,
      0.2 + (i % 3) * 0.25,
      0.6 + Math.floor(i / 3) * 0.4,
    );
  kit.box(0.62, 1.5, 0.6, '#b3131f', matrix, -3.0, 0.82, -2.8, 0, 'c');
  kit.box(0.03, 1.0, 0.46, '#d9f2ff', matrix, -2.68, 0.98, -2.8, 0, 1);
  kit.pool(matrix, -2.2, 0.1, 1.2, 5, 6, '#ffb765', 0.9);
  for (let i = 0; i < 4; i++) {
    kit.cyl(
      0.29,
      0.86,
      ['#1f5f94', '#b3261e', '#1f5f94', '#3c6b2f'][i],
      matrix,
      -5.9 + i * 0.7,
      0.48,
      5.2 + (i % 2) * 0.5,
      0.29,
      16,
    );
  }
  kit.cyl(0.32, 1.1, '#c9351c', matrix, 3.4, 0.62, -7.6, 0.32, 16);
  kit.box(0.3, 1.3, 0.3, '#ffd21f', matrix, 4.1, 0.7, -7.6);
  // price totem by the road
  kit.box(2.3, 6.4, 0.35, '#0f3f26', matrix, 5.6, 3.1, 8.6);
  for (const boardSide of [0, Math.PI]) {
    const board = road.board(
      group,
      matrix.clone().multiply(new matrix.constructor().makeTranslation(5.6, 0, 8.6)),
      'price',
      2.15,
      4.3,
      4.0,
      0.19,
      256,
      512,
      (ctx, width, height) => {
        ctx.fillStyle = green;
        ctx.fillRect(0, 0, width, height);
        ctx.fillStyle = '#ffd21f';
        ctx.fillRect(0, 150, width, 10);
        ctx.beginPath();
        ctx.moveTo(128, 18);
        ctx.quadraticCurveTo(196, 96, 128, 134);
        ctx.quadraticCurveTo(60, 96, 128, 18);
        ctx.fill();
        ctx.fillStyle = '#fff';
        ctx.textAlign = 'center';
        ctx.font = 'bold 40px Arial';
        ctx.fillText('Petrol', 128, 214);
        ctx.font = 'bold 84px Arial';
        ctx.fillText(String(PRICES.petrol), 128, 296);
        ctx.font = 'bold 40px Arial';
        ctx.fillText('Diesel', 128, 372);
        ctx.font = 'bold 84px Arial';
        ctx.fillText('362', 128, 454);
      },
      boardSide,
    );
    board.castShadow = false;
  }
  kit.box(2.4, 0.08, 0.08, '#3dff8a', matrix, 5.6, 6.38, 8.6, 0, 'n');
  kit.pool(matrix, 5.6, 0.1, 9.6, 6, 6, '#3dff8a', 0.7);
  road.board(group, matrix, 'pumpname' + stop.name, 7.6, 0.68, 4.76, 5.63, 768, 68, (ctx, width, height) => {
    ctx.fillStyle = green;
    ctx.fillRect(0, 0, width, height);
    ctx.fillStyle = '#ffe14a';
    ctx.textAlign = 'center';
    ctx.font = 'bold 46px Arial';
    ctx.fillText('PETROL   پٹرول   24 HOURS', width / 2, 50);
  });
  person(kit, matrix.clone().multiply(new matrix.constructor().makeTranslation(0.95, 0.1, 2.6)), R);
  person(kit, matrix.clone().multiply(new matrix.constructor().makeTranslation(-2.6, 0.1, -0.6)), R);
}
