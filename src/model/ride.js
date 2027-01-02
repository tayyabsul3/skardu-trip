// Motorbike dynamics on the real road line.
// Lean makes the turn: yaw rate = g * tan(lean) / speed. The bars counter-steer to start a lean, grip limits
// it, a geared engine drives and brakes it, and a sprung chassis dives, squats and rides the bumps.
import { wrapAngle, clamp, lerp, smooth, HALF } from './world.js';

/** World units run 1.4x faster than the speedometer, so gravity is scaled to match the speed shown. */
export const GRAVITY = 9.81 * 1.4;
const IDLE_RPM = 1300;
const RED_LINE = 9400;
const FASTEST = 112; // units per second, about 288 km/h
export const newMotion = () => ({
  heading: 0, // angle to the road, right is positive
  lean: 0,
  leanRate: 0,
  steerInput: 0, // smoothed A/D, -1 to 1
  steerAngle: 0, // handlebars
  slip: 0, // rear wheel sliding out
  loose: 0, // share of the grip that is lost, -1 to 1: the side you turn to
  slideTime: 0, // seconds with no grip left
  lowSide: 0, // set when the bike goes down in a bend, see controller/skid.js
  gear: 1,
  rpm: IDLE_RPM,
  shiftTimer: 0,
  shiftCooldown: 0,
  shiftWay: 0, // 1 up, -1 down, for the rider's foot
  shiftRefused: '', // why the last manual change did not happen
  justShifted: false,
  throttle: 0,
  brake: 0,
  accel: 0,
  pitch: 0,
  pitchRate: 0,
  heave: 0,
  heaveRate: 0,
});

const ease = (dt, rate) => 1 - Math.exp(-dt * rate);
const torque = (rpm) => {
  const curve = clamp(1 - ((rpm - 6900) / 6300) ** 2, 0.3, 1);
  return rpm > RED_LINE ? curve * Math.max(0, 1 - (rpm - RED_LINE) / 350) : curve;
};
const bumpAt = (distance) =>
  Math.sin(distance * 1.73) * 0.42 +
  Math.sin(distance * 0.61 + 1.3) * 0.62 +
  Math.sin(distance * 4.31 + 0.4) * 0.24 +
  Math.sin(distance * 9.7) * 0.1;

// ---------- engine and gearbox. Returns push (acceleration) and coast (engine braking)
function runEngine(motion, speed, spec, gears, dt, input, offRoad) {
  const SHIFT_JOLT = 0.4; // the nose dips or lifts as the clutch bites
  const lastRatio = gears.at(-1);
  const rpmIn = (gear) => ((speed / input.topSpeed) * 9000 * gears[gear - 1]) / lastRatio;
  const clutchRpm =
    motion.gear === 1 ? IDLE_RPM + motion.throttle * 2600 * (1 - smooth(1, 6, speed)) : IDLE_RPM;
  const rpm = Math.max(rpmIn(motion.gear), clutchRpm);

  motion.shiftCooldown -= dt;
  motion.shiftTimer = Math.max(0, motion.shiftTimer - dt);
  const shiftTo = (gear) => {
    if (gear < 1 || gear > gears.length) return void (motion.shiftRefused = gear < 1 ? 'lowest' : 'highest');
    if (rpmIn(gear) > RED_LINE + 300) return void (motion.shiftRefused = 'fast');
    motion.shiftWay = Math.sign(gear - motion.gear);
    motion.gear = gear;
    motion.shiftTimer = 0.24;
    motion.pitchRate -= motion.shiftWay * SHIFT_JOLT;
    motion.shiftCooldown = 0.55 + offRoad * 1.3; // soft ground must not make the gearbox hunt
    motion.justShifted = true;
  };
  if (input.manualGears) {
    if (input.gearRequest) shiftTo(motion.gear + input.gearRequest);
    else if (speed < 0.3) motion.gear = 1; // standing still, the rider clicks down to first
  } else if (motion.shiftCooldown < 0) {
    const { gear, throttle } = motion;
    const upAt = lerp(5600, 8300, throttle);
    const downAt = lerp(3000, 4700, throttle);
    if (gear < gears.length && rpm > upAt && rpmIn(gear + 1) > 2800) shiftTo(gear + 1);
    else if (gear > 1 && rpm < downAt && rpmIn(gear - 1) < 8000) shiftTo(gear - 1);
  }

  const wanted = input.brake > 0.05 ? 0 : input.throttle;
  motion.throttle = lerp(motion.throttle, wanted, ease(dt, wanted > motion.throttle ? 8 : 10));
  motion.rpm = lerp(motion.rpm, motion.shiftTimer > 0 ? rpm * 0.82 : rpm, ease(dt, 14));

  const ratio = (gears[motion.gear - 1] / gears[0]) ** 0.75;
  // too high a gear for the speed and the engine labours
  const labouring = input.manualGears && motion.gear > 1 ? lerp(0.35, 1, smooth(1500, 3200, rpm)) : 1;
  const pullAway = labouring * lerp(1.32, 1, clamp(speed / input.topSpeed));
  const push =
    motion.shiftTimer > 0 ? 0 : motion.throttle * spec.acc * ratio * torque(rpm) * input.power * pullAway;
  const coast = (1 - motion.throttle) * smooth(0.5, 4, speed) * (0.35 + 1.5 * (rpm / 9000) * ratio);
  return { push, coast };
}

/** Nitro pushes past the engine's own top speed, up to about a third more. */
const NITRO_TOP = 1.35;
function nitro(spec, speed, topSpeed, drag) {
  const fade = 1 - smooth(NITRO_TOP - 0.2, NITRO_TOP, speed / topSpeed);
  return (spec.acc * 1.1 + drag) * fade;
}

/** Brakes share the tyres with cornering, so a leaned bike stops less well. */
function runBrakes(motion, speed, grip, dt, input) {
  const wanted = input.brake * (input.slide ? 0.55 : 0.92);
  motion.brake = lerp(motion.brake, wanted, ease(dt, wanted > motion.brake ? 7 : 12));
  const cornering = Math.tan(motion.lean) / grip;
  const gripLeft = Math.sqrt(Math.max(0.12, 1 - cornering * cornering));
  return motion.brake * grip * GRAVITY * gripLeft;
}

// ---------- steering. Only the keys steer, the bike never follows the road by itself. Each mode returns { turn: yaw rate wanted, lean: yaw rate the lean should show }
/** Realistic: the keys lean the bike and nothing else happens. */
function steerByLean(motion, speed, maxLean, input) {
  const mostLean = Math.min(maxLean * 0.76, Math.atan((1.15 * speed) / GRAVITY));
  const strength = Math.min(input.sensitivity * (input.slide ? 1.25 : 1), 1.3);
  const turn =
    (GRAVITY * Math.tan(motion.steerInput * mostLean * strength)) / speed + (input.drift * 1.5) / speed;
  return { turn, lean: turn };
}

/** Direct: the keys turn the bike, and it keeps going where it points. Turns get wider with speed. */
function steerByHand(motion, speed, input) {
  const strength = input.sensitivity * (input.slide ? 1.25 : 1);
  const turn = motion.steerInput * Math.min(0.95, 11 / speed) * strength + (input.drift * 1.5) / speed;
  return { turn, lean: turn };
}

const ROLL = { most: 0.075, tuned: 0.035 };
function rollBody(motion, speed, turn, dt, spec) {
  const sideways = clamp((turn * speed) / GRAVITY, -1, 1);
  const target = -sideways * (spec.tuned ? ROLL.tuned : ROLL.most) * smooth(0.8, 5, speed);
  motion.leanRate += (80 * (target - motion.lean) - 13 * motion.leanRate) * dt;
  motion.lean = clamp(motion.lean + motion.leanRate * dt, -0.16, 0.16);
}

function updateLean(motion, speed, wantedTurn, maxLean, dt, quick) {
  const wanted = Math.atan((wantedTurn * speed) / GRAVITY);
  const target = clamp(wanted, -maxLean, maxLean) * smooth(0.8, 5, speed);
  // a damped spring, a little lazier when the wheels spin fast
  const stiffness = lerp(10, 7.4, clamp(speed / 38)) * (quick ? 1.25 : 1);
  const push = stiffness * stiffness * (target - motion.lean) - 2 * 0.92 * stiffness * motion.leanRate;
  motion.leanRate += push * dt;
  motion.lean = clamp(motion.lean + motion.leanRate * dt, -1, 1);
}

// ---------- grip. Ask the tyres for more than they have and they let go
const SLIDE = {
  ...{ from: 22, full: 42 }, // units per second between which speed costs grip: about 57 and 108 km/h
  ...{ dry: 0.34, wet: 0.5 }, // share of the grip that is lost at full speed
  ...{ brakes: 0.45, nitro: 0.3 }, // what braking and nitro take from the same tyres
  ...{ wide: 0.45, scrub: 4.5 }, // a sliding bike turns less and loses speed
  ...{ limit: 0.75, fall: 23 }, // seconds without grip, and the speed above which that ends on the ground
};
/**
 * Too fast for the bend, or too hard on a wet road: the rear steps out and the bike runs wide. Let go of the keys,
 * or steer the other way, and it grips again. Nothing here helps or hinders you otherwise.
 * turn: the yaw rate the keys ask for. slick: 0 dry, 1 wet or snow. Returns how loose the bike is, 0 to 1.
 */
function loseGrip(motion, speed, turn, grip, dt, input) {
  const slick = input.slick || 0;
  const held = grip * GRAVITY;
  const hold = held * (1 - smooth(SLIDE.from, SLIDE.full, speed) * lerp(SLIDE.dry, SLIDE.wet, slick));
  const sideways = Math.abs(turn) * speed;
  const along = motion.brake * held * SLIDE.brakes + (input.boost ? held * SLIDE.nitro : 0);
  const over = sideways > hold * 0.35 ? Math.hypot(sideways, along) / hold - 1 : 0;
  const wanted = clamp(over * 2.4) * smooth(9, 17, speed);
  const before = Math.abs(motion.loose);
  const side = before > 0.05 ? Math.sign(motion.loose) : Math.sign(turn);
  const caught = input.steer * side < -0.05; // steering into the slide
  const goal = Math.sign(turn) === side ? wanted : 0;
  const rate = goal > before ? 1.7 + slick * 1.3 : (3.6 - slick * 1.6) * (caught ? 1.9 : 1);
  const loose = before + clamp(goal - before, -rate * dt, rate * dt);
  if (before >= 0.5 && loose < 0.5) motion.leanRate -= side * 1.1; // the tyre bites again and the bike twitches
  motion.loose = side * loose;
  motion.slideTime = loose > 0.92 ? motion.slideTime + dt : Math.max(0, motion.slideTime - dt * 2);
  if (motion.slideTime > SLIDE.limit && speed > SLIDE.fall) motion.lowSide = side;
  return loose;
}

// ---------- roadside: a wall stops you, a bank only slows you down
const HEAD_ON = 0.5; // sine of the angle from which a railing stops you instead of letting you slide along
const SOFT_END = 4; // how far the bike may push into a bank that starts in front of it
/**
 * The edge never turns the bike and never pushes it back to the road: it only takes speed.
 * from: where the bike was a moment ago. edgeAt(s, side, away): the free width there. Returns { impact, hitWall, headOn }.
 */
function meetEdge(motion, state, from, edgeAt, dt) {
  const side = Math.sign(state.d) || 1;
  const edge = edgeAt(state.s, side, Math.abs(from.d));
  const over = Math.abs(state.d) - edge.limit;
  const nothing = { impact: 0, hitWall: false, headOn: false };
  if (over <= 0) return nothing;
  const { v } = state;
  if (Math.abs(from.d) - edge.limit > 0.05) {
    // the free ground ends in front of the bike, not beside it
    if (over <= Math.abs(from.d) - edgeAt(from.s, side, Math.abs(from.d)).limit + 1e-6) return nothing; // on its way out
    if (!edge.hard && over < SOFT_END) {
      state.v = Math.max(0, v - 60 * dt);
      return nothing;
    }
    Object.assign(state, { s: from.s, d: from.d, v: 0 });
    return { impact: v, hitWall: edge.hard, headOn: true };
  }
  const out = Math.sin(motion.heading) * side;
  const into = v * out;
  state.d = side * edge.limit;
  if (into <= 0) return nothing;
  if (!edge.hard) {
    state.v *= 1 - Math.min(0.2, out * out * 0.5);
    return { impact: Math.min(into, 2), hitWall: false, headOn: false };
  }
  if (out > HEAD_ON) {
    state.v = 0;
    return { impact: v, hitWall: true, headOn: true };
  }
  // a glancing scrape: the railing leaves you riding along it, whichever way you were going
  state.v *= 1 - Math.min(0.6, into * into * 0.012);
  motion.heading = Math.cos(motion.heading) > 0 ? -side * 0.015 : -side * (Math.PI - 0.015);
  motion.leanRate -= side * Math.min(2.2, into * 0.3);
  motion.pitchRate += into * 0.05;
  return { impact: into, hitWall: true, headOn: false };
}

/** Pitch from braking and drive, heave from bumps and cornering load. */
function updateSuspension(motion, state, speed, offRoad, dt, roughness) {
  const size = (0.0035 + roughness * 0.013 + offRoad * 0.05) * smooth(0.5, 7, speed);
  const track = state.s + state.d * 2.3 * offRoad; // every line over rough ground is different
  const bump = bumpAt(track);
  const pitchTarget =
    clamp(-motion.accel * 0.0098, -0.05, 0.095) + (bumpAt(track + 1.3) - bump) * size * 0.75;
  const heaveTarget =
    -0.022 * (1 / Math.cos(motion.lean) - 1) - Math.max(0, -motion.accel) * 0.0016 + bump * size;
  const steps = Math.max(1, Math.ceil(dt / 0.012));
  const stepTime = dt / steps;
  for (let i = 0; i < steps; i++) {
    motion.pitchRate += (170 * (pitchTarget - motion.pitch) - 13 * motion.pitchRate) * stepTime;
    motion.pitch += motion.pitchRate * stepTime;
    motion.heaveRate += (230 * (heaveTarget - motion.heave) - 13 * motion.heaveRate) * stepTime;
    motion.heave += motion.heaveRate * stepTime;
  }
}

/**
 * Advance the bike by dt. `state` is the trip: s (along), d (sideways), v (speed).
 * input: throttle, brake, steer, slide, boost, grip, slick (0 dry, 1 wet or snow), topSpeed, power, sensitivity, drift,
 * slope (of the ground under the bike), roughness, manualGears, gearRequest, edgeAt(s, side, away) -> {limit, hard}, steering: direct | real
 */
export function drive(motion, state, world, spec, dt, input) {
  const speed = state.v;
  const here = world.at(state.s, state.d);
  const offRoad = smooth(HALF - 0.4, HALF + 0.6, Math.abs(state.d));
  const grip = input.grip * (spec.grip || 1) * (1 - offRoad * 0.4);

  // --- along the road
  const { gears } = spec;
  const isCar = spec.kind === 'car';
  const { push, coast } = runEngine(motion, speed, spec, gears, dt, input, offRoad);
  const braking = runBrakes(motion, speed, grip, dt, input);
  const endPush = spec.acc * (gears.at(-1) / gears[0]) ** 0.75 * torque(9000);
  const airDrag = (endPush - 0.2) / (input.topSpeed * input.topSpeed);
  let accel =
    push -
    coast -
    braking -
    0.2 -
    airDrag * speed * speed -
    lerp(here.grade * Math.cos(motion.heading), input.slope, offRoad) * 6.2;
  if (input.boost) accel += nitro(spec, speed, input.topSpeed, airDrag * speed * speed);
  accel -= offRoad * (0.5 + speed * 0.085) * (spec.offRoad ?? 1); // soft ground
  const coastingToStop = input.throttle < 0.05;
  if (coastingToStop && speed < 0.6) accel = Math.min(accel, 0);
  const nextSpeed = clamp(speed + accel * dt, 0, FASTEST);
  state.v = nextSpeed < 0.2 && coastingToStop ? 0 : nextSpeed;
  const felt = clamp((state.v - speed) / Math.max(dt, 1e-4), -11, 8);
  motion.accel = lerp(motion.accel, felt, ease(dt, 12));

  // --- steering
  const rollingSpeed = Math.max(speed, 1.2);
  const maxLean = Math.atan(grip) * 0.97;
  // the angle is measured from the road, so when the road bends away it changes; the bike itself goes straight
  const alongRoad = Math.cos(motion.heading) / Math.max(0.4, 1 - state.d * here.curv);
  const roadTurn = here.curv * speed;
  const quick = isCar || input.steering !== 'real';
  const keyTarget = input.steer;
  const releasing = Math.abs(keyTarget) < 0.05 || keyTarget * motion.steerInput < 0;
  const ramp = (releasing ? 9 : 5.5) * dt;
  motion.steerInput = clamp(keyTarget, motion.steerInput - ramp, motion.steerInput + ramp);

  let wanted;
  if (!quick) wanted = steerByLean(motion, rollingSpeed, maxLean, input);
  else wanted = steerByHand(motion, rollingSpeed, input);
  // a car rolls a little to the outside, a bike leans into the bend
  if (isCar) rollBody(motion, rollingSpeed, wanted.turn, dt, spec);
  else updateLean(motion, rollingSpeed, wanted.lean, maxLean, dt, quick);

  // the front wheel answers the keys at once, the lean follows
  const mostTurn = Math.min((GRAVITY * Math.tan(maxLean)) / rollingSpeed, 1.6);
  const loose = loseGrip(motion, speed, wanted.turn, grip, dt, input);
  state.v = Math.max(0, state.v - loose * SLIDE.scrub * dt);
  const wheelTurn = clamp(wanted.turn, -mostTurn, mostTurn) * smooth(0, 1.2, speed);
  const leanTurn = (GRAVITY * Math.tan(motion.lean)) / rollingSpeed;
  const walking = 1 - smooth(1.5, 6, speed);
  const byWheel = isCar ? 1 : Math.max(walking, quick ? 0.85 : 0);
  const turn = lerp(leanTurn, wheelTurn, byWheel) * (1 - loose * SLIDE.wide);
  motion.heading = wrapAngle(motion.heading + (turn - roadTurn * alongRoad) * dt);

  const slide = input.slide && speed > 5 ? clamp(input.steer * 0.42 + motion.lean * 0.25, -0.5, 0.5) : 0;
  if (isCar) motion.lowSide = 0; // four wheels stay on the road
  motion.slip = lerp(motion.slip, clamp(slide + motion.loose * 0.48, -0.62, 0.62), ease(dt, 6));
  const counterSteer = isCar ? 0 : -motion.leanRate * 0.085 * smooth(3, 9, speed);
  const bars = Math.atan((1.3 * turn) / rollingSpeed) * 1.5 + counterSteer - motion.slip * 0.7;
  motion.steerAngle = lerp(motion.steerAngle, clamp(bars, -0.6, 0.6), ease(dt, 16));

  // --- move
  const from = { s: state.s, d: state.d };
  state.d += speed * Math.sin(motion.heading) * dt;
  const bendStretch = Math.max(0.4, 1 - state.d * here.curv);
  state.s = clamp(state.s + ((speed * Math.cos(motion.heading)) / bendStretch) * dt, 20, world.len - 20);
  if (state.s >= world.len - 20) state.v = 0; // the road ends here
  const met = meetEdge(motion, state, from, input.edgeAt, dt);
  updateSuspension(motion, state, speed, offRoad, dt, input.roughness);
  return { offRoad, ...met };
}
