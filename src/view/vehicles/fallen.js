// A motorbike or bicycle in traffic that goes down: it tips and slides, the rider is thrown off, lies there,
// stands up, lifts the bike and rides on
import * as THREE from 'three';
import { clamp, lerp, smooth } from '../../model/world.js';

/** Seconds after the hit. */
const AT = { landed: 0.65, rises: 2.8, stands: 3.8, walks: 4.4, lifts: 5.5, upright: 6.4 };
export const FALL_LENGTH = 7;
const UP = new THREE.Vector3(0, 1, 0);
const FRONT = new THREE.Vector3(0, 0, 1);
const yaw = new THREE.Quaternion();
const tilt = new THREE.Quaternion();
const undo = new THREE.Quaternion();

const setRiding = (group, riding) => {
  for (const part of group.children) {
    if (part.name === 'people') part.visible = riding;
    if (part.name === 'fallen') part.visible = !riding;
  }
};

export const canFall = (vehicle) => vehicle.group.children.some((part) => part.name === 'fallen');

/** Back in the saddle. */
export function standUp(vehicle) {
  if (!vehicle.fall) return;
  vehicle.fall = null;
  setRiding(vehicle.group, true);
}

/** Returns how far the bike is tipped over. Call it before the group gets its place. */
export function poseFall({ group, fall, halfWidth }) {
  const { time: t, side } = fall;
  setRiding(group, false);
  const wide = halfWidth > 0.5; // milk cans keep it from lying flat
  const down = smooth(0, 0.45, t) * (1 - smooth(AT.lifts, AT.upright, t));
  const lean = -side * down * (wide ? 0.85 : 1.24);
  const lift = down * (wide ? 0.24 : 0.07);
  undo.setFromAxisAngle(FRONT, -lean);

  const flown = smooth(0, AT.landed, t);
  const lying = smooth(0, AT.landed * 0.6, t) * (1 - smooth(AT.rises, AT.stands, t));
  const walked = smooth(AT.walks, AT.lifts, t);
  const lifted = smooth(AT.lifts, AT.upright, t);
  let number = 0;
  for (const person of group.children) {
    if (person.name !== 'fallen') continue;
    const behind = number++;
    const land = { x: side * (0.75 + behind * 0.25), z: -1.1 + behind * 1.9 };
    const beside = { x: side * lerp(1.15, 0.55, lifted), z: 0.1 + behind * 0.75 };
    person.position.set(
      lerp(lerp(0, land.x, flown), beside.x, walked),
      lerp(0.35, 0, flown) + Math.sin(flown * Math.PI) * 0.3 + lying * 0.17 - lift,
      lerp(lerp(0.2 + behind * 0.4, land.z, flown), beside.z, walked),
    );
    if (walked > 0 && walked < 1) person.position.y += Math.abs(Math.sin(walked * Math.PI * 4)) * 0.03;
    const turn = lerp(side * (1.3 - behind * 2), side * 1.2, walked);
    yaw.setFromAxisAngle(UP, turn);
    tilt.setFromAxisAngle(FRONT, -side * lying * (Math.PI / 2));
    person.quaternion.copy(undo).multiply(yaw).multiply(tilt);
    person.position.applyQuaternion(undo);
  }
  return { lean, lift };
}

/** A knock that does not bring them down. left: seconds. */
export const wobble = (left) => Math.sin(left * 17) * 0.16 * clamp(left);
