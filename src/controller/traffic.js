// Vehicles that share the road with you. With friends, each rider's computer drives the vehicles it brought
// onto the road, and shows the others where they are
import { clamp, lerp, smooth, LANE, LANE_WIDTH } from '../model/world.js';
import { roomFor } from '../model/room.js';
import { GRAVITY } from '../model/ride.js';
import { FLEET, buildVehicle, showVehicleFrom } from '../view/vehicles/models.js';
import { repair } from '../view/vehicles/damage.js';
import { FALL_LENGTH, canFall, poseFall, standUp, wobble } from '../view/vehicles/fallen.js';
import { isBlocked } from '../model/slides.js';
import { roadDamage } from '../model/regions.js';
import { VEHICLE_FIELDS } from '../net/protocol.js';

const DESPAWN = 620; // vehicles further away than this are recycled
const SPAWN_NEAR = 330;
const SPAWN_FAR = 600;
const PACE = 1.5; // the speeds in FLEET are for a crowded street, an open road is faster
const FOLLOW_GAP = 26;
const BRAKE_GAP = 75;
const PASS_LEAD = 0.2; // seconds before a vehicle is beside you that its rush of air begins
const STOPS_BEFORE = 22; // metres between a landslide and the first vehicle that waits
const FAST = 13 * PACE; // cars quicker than this like the inner lane
const LANE_CHANGE = 2.4; // sideways units per second
const YOUR_WAY = 0.5; // share of the traffic that rides towards Skardu
const FRIEND_ROOM = 250; // nothing appears this close to a friend
const SEEN = 1000; // friends hear about vehicles up to this far away
const MOST_SHOWN = 90;
/** Vehicles around you: crowded on the plains, fewer up in the mountains. */
const BUSY = { plains: 29, mountains: 18, from: 900, to: 2000 }; // from, to: metres above the sea
const SLIDE_GRIP = 9; // how fast a bike on its side loses speed
const SILENT = 1.5; // seconds without news before someone else takes a vehicle over
const newKey = () => Math.floor(Math.random() * 2 ** 45);
const seconds = () => performance.now() / 1000;

/** Which of the two lanes something is in: 0 outer (slow), 1 inner (fast). */
const laneOf = (d) => (Math.abs(d) < LANE - LANE_WIDTH / 2 ? 1 : 0);
const isFast = (vehicle) => !vehicle.bike && !vehicle.big && vehicle.cruiseSpeed > FAST;

export class Traffic {
  constructor(scene, world, road) {
    this.scene = scene;
    this.world = world;
    /** Other riders: { s, d, v, down }. Empty when riding alone. */
    this.others = [];
    this.shared = false; // in a room
    this.blocks = []; // landslides that still close the road, see landslides.js
    this.playerS = 0;
    this.rush = 1; // how much faster than usual everyone drives
    this.amount = 1; // from the settings: 0 is an empty road
    /**
     * Vehicles on the road now. Each has s, d, dir (1 = your way), speed, length, halfWidth.
     * owner is null for those driven here, or the id of the friend who drives it.
     */
    this.active = [];
    this.waiting = FLEET.map((entry, i) => {
      const model = buildVehicle(entry, i * 31 + 7, road);
      model.group.visible = false;
      scene.add(model.group);
      return {
        ...entry,
        ...model,
        cruiseSpeed: entry.speed * PACE,
        s: -1e5,
        d: 0,
        dir: 1,
        speed: 0,
        aside: 0,
        number: i,
        owner: null,
      };
    });
    this.copies = []; // spare models, for when two riders bring the same vehicle
    this.point = {};
    road.fleet = this.waiting.slice(); // the road parks copies of these in the towns
  }

  everyone() {
    return [...this.active, ...this.waiting, ...this.copies];
  }

  remove(vehicle) {
    vehicle.group.visible = false;
    this.active.splice(this.active.indexOf(vehicle), 1);
    vehicle.owner = null;
    vehicle.halt = vehicle.shaken = 0;
    standUp(vehicle);
    repair(vehicle);
    (vehicle.isCopy ? this.copies : this.waiting).push(vehicle);
  }

  /** Makes room for a rider who gets up. What they hit stays, unless it stands on the same spot. */
  clearAround({ s, d }, distance) {
    for (const vehicle of [...this.active]) {
      const away = Math.abs(vehicle.s - s);
      if (vehicle.owner !== null || away > distance) continue;
      const beside = Math.abs(vehicle.d - d) > vehicle.halfWidth + 0.5;
      if ((vehicle.dents || vehicle.fall) && (beside || away > vehicle.length / 2 + 0.9)) continue;
      this.remove(vehicle);
    }
  }

  /** Knock a rider off. side: 1 to their right. False when this vehicle does not fall. */
  knockOver(vehicle, side, speed) {
    if (vehicle.fall || !canFall(vehicle)) return false;
    // whoever hits it drives it from now on, so friends see the same fall
    if (vehicle.owner !== null)
      Object.assign(vehicle, { owner: null, claim: vehicle.claim + 1, lane: undefined });
    Object.assign(vehicle, { fall: { time: 0, side }, speed: clamp(speed, 0, 20), dodge: 0 });
    return true;
  }

  /** On its side: slide to a stop, then wait for the rider to get back on. */
  slide(vehicle, dt) {
    vehicle.speed = Math.max(0, vehicle.speed - SLIDE_GRIP * dt);
    vehicle.s += vehicle.speed * vehicle.dir * dt;
  }

  trySpawn(player) {
    const { world } = this;
    const dir = Math.random() < YOUR_WAY ? 1 : -1;
    const ahead = dir < 0 || Math.random() < 0.85 ? 1 : -1;
    const s = player.s + ahead * (SPAWN_NEAR + Math.random() * (SPAWN_FAR - SPAWN_NEAR));
    if (s < 260 || s > world.len - 120) return;
    if (this.others.some((rider) => Math.abs(rider.s - s) < FRIEND_ROOM)) return;
    if (this.blocks.some((slide) => Math.abs(slide.s - s) < 45)) return;
    const elevation = world.at(s, 0, this.point).el;
    const choices = this.waiting.filter((v) => elevation < (v.highest || 9999));
    if (!choices.length) return;
    const vehicle = choices[Math.floor(Math.random() * choices.length)];
    const lane = isFast(vehicle) && Math.random() < 0.7 ? 1 : 0;
    const tooClose = (other) => Math.abs(other.s - s) < (laneOf(other.d) === lane ? 40 : 14);
    if (this.active.some((other) => other.dir === dir && tooClose(other))) return;
    this.waiting.splice(this.waiting.indexOf(vehicle), 1);
    const aside = -lane * LANE_WIDTH;
    Object.assign(vehicle, { lane, aside, dodge: 0, think: Math.random(), d: -(LANE + aside) * dir });
    Object.assign(vehicle, { s, dir, speed: vehicle.cruiseSpeed, honked: false, passed: false });
    Object.assign(vehicle, { owner: null, key: newKey(), claim: 0 });
    vehicle.group.visible = true;
    this.active.push(vehicle);
  }

  /** Slow for bends, the vehicle in front and every rider. */
  wantedSpeed(vehicle, riders) {
    const { s, dir } = vehicle;
    if (vehicle.halt > 0) return 0; // the driver stops after a hard hit
    const bend = Math.abs(this.world.at(s, 0, this.point).curv);
    const surface = 1 - roadDamage(this.world, s) * 0.35;
    let wanted = vehicle.cruiseSpeed * this.rush * clamp(1.15 - bend * 16, 0.4, 1) * surface;
    for (const other of this.active) {
      if (other === vehicle || other.dir !== dir || Math.abs(other.d - vehicle.d) > 2.3) continue;
      const gap = (other.s - s) * dir - (other.length + vehicle.length) / 2 + 4;
      if (gap > 0 && gap < FOLLOW_GAP) wanted = Math.min(wanted, other.speed * (gap / FOLLOW_GAP));
      // brake early for a slow or standing vehicle
      else if (gap > 0 && gap < BRAKE_GAP) wanted = Math.min(wanted, other.speed + (gap - FOLLOW_GAP) * 0.5);
    }
    for (const slide of this.blocks) {
      if (!isBlocked(slide, dir)) continue;
      const gap = (slide.s - s) * dir - vehicle.length / 2 - STOPS_BEFORE;
      if (gap > -6 && gap < 60) wanted = clamp(gap * 0.5, 0, wanted);
    }
    for (const rider of riders) {
      const gap = (rider.s - s) * dir - vehicle.length / 2;
      const inTheWay = Math.abs(rider.d - vehicle.d) < vehicle.halfWidth + 1.1;
      if (rider.down && gap > -1 && gap < 36 && inTheWay) wanted = clamp((gap - 4) * 0.7, 0, wanted);
      // behind a rider: brake in time, then keep a few metres away
      else if (dir > 0 && gap > 0 && gap < 50 && inTheWay)
        wanted = Math.min(wanted, (rider.v * Math.min(gap, 14)) / 9 + Math.max(0, gap - 9) * 0.5);
      // someone standing in front of oncoming traffic
      else if (dir < 0 && gap > 0 && gap < 50 && inTheWay && rider.v < 6)
        wanted = clamp((gap - 3) * 0.5, 0, wanted);
    }
    return wanted;
  }

  /** Everything going the same way as this vehicle: { gap ahead (negative behind), speed, lane }. */
  *sameWay(vehicle, riders) {
    const { s, dir } = vehicle;
    for (const other of this.active)
      if (other !== vehicle && other.dir === dir)
        yield { gap: (other.s - s) * dir, speed: other.speed, lane: laneOf(other.d) };
    for (const rider of riders)
      if (rider.d * dir < 0) yield { gap: (rider.s - s) * dir, speed: rider.v * dir, lane: laneOf(rider.d) };
  }

  /** Slow vehicles keep to the outer lane. Anyone stuck behind another moves over when there is room. */
  chooseLane(vehicle, riders) {
    const around = [...this.sameWay(vehicle, riders)];
    const room = vehicle.length / 2;
    const isFree = (lane) => !around.some((o) => o.lane === lane && o.gap > -room - 13 && o.gap < room + 16);
    const isSlow = (lane) =>
      around.some((o) => o.lane === lane && o.gap > 0 && o.gap < 55 && o.speed < vehicle.cruiseSpeed - 0.8);
    const { lane } = vehicle;
    const other = 1 - lane;
    const wantsBack = lane === 1 && !isFast(vehicle);
    if ((isSlow(lane) || wantsBack) && !isSlow(other) && isFree(other)) vehicle.lane = other;
  }

  move(vehicle, dt, riders) {
    vehicle.halt = Math.max(0, (vehicle.halt || 0) - dt);
    const wanted = this.wantedSpeed(vehicle, riders);
    const someoneDown = riders.some((rider) => rider.down);
    vehicle.speed += clamp(wanted - vehicle.speed, (someoneDown ? -16 : -9) * dt, 2.5 * dt);
    vehicle.s += vehicle.speed * dt * vehicle.dir;

    vehicle.lane ??= laneOf(vehicle.d); // taken over from a friend
    vehicle.think = (vehicle.think ?? 0) - dt;
    if (vehicle.think < 0) {
      vehicle.think = 0.5 + Math.random() * 0.7;
      this.chooseLane(vehicle, riders);
    }
    // oncoming traffic edges away from you when you are on its side
    const inTheWay = riders.find((rider) => {
      const oncoming = vehicle.dir < 0 && vehicle.s > rider.s - 4 && vehicle.s - rider.s < 60;
      return oncoming && rider.d > -0.4 && Math.abs(rider.d - vehicle.d) < 2.6;
    });
    const away = inTheWay ? (inTheWay.d > vehicle.d && vehicle.d > LANE - 1 ? -0.95 : 0.95) : 0;
    vehicle.dodge = lerp(vehicle.dodge ?? 0, away, 1 - Math.exp(-dt * 2.6));
    const target = -vehicle.lane * LANE_WIDTH + vehicle.dodge;
    vehicle.aside += clamp(target - vehicle.aside, -LANE_CHANGE * dt, LANE_CHANGE * dt);
    if (Math.abs(vehicle.dodge) > 0.4) vehicle.speed = Math.max(4, vehicle.speed - 5 * dt);
  }

  /** A friend's vehicle: keep rolling, and drift to where the last news says it should be. */
  follow(vehicle, dt) {
    const step = vehicle.speed * vehicle.dir * dt;
    vehicle.goal += step;
    vehicle.s += step;
    const error = vehicle.goal - vehicle.s;
    vehicle.s += Math.abs(error) > 25 ? error : error * (1 - Math.exp(-dt * 4));
    vehicle.aside = lerp(vehicle.aside, vehicle.goalAside, 1 - Math.exp(-dt * 6));
  }

  // ---------- sharing with friends
  /** A model for a friend's vehicle: the real one if it is free, otherwise a copy sharing its geometry. */
  borrow(number) {
    for (const list of [this.waiting, this.copies]) {
      const at = list.findIndex((vehicle) => vehicle.number === number);
      if (at >= 0) return list.splice(at, 1)[0];
    }
    const model = [...this.active, ...this.waiting].find((vehicle) => vehicle.number === number);
    const group = model.group.clone();
    for (const [mesh, geometry] of model.dents?.whole || [])
      group.children[model.group.children.indexOf(mesh)].geometry = geometry;
    this.scene.add(group);
    const copy = { ...model, group, isCopy: true, dents: null };
    standUp(copy);
    return copy;
  }

  /** The vehicles driven here that a friend might see, as numbers (see VEHICLE_FIELDS). */
  pack() {
    const short = (n) => Math.round(n * 100) / 100;
    const fallen = ({ fall }) => (fall ? short(fall.side * (fall.time + 0.02)) : 0);
    return this.active
      .filter((v) => v.owner === null && this.others.some((rider) => Math.abs(rider.s - v.s) < SEEN))
      .slice(0, 40)
      .flatMap((v) => [
        v.key,
        v.claim,
        v.number,
        v.dir,
        short(v.s),
        short(v.speed),
        short(v.aside),
        fallen(v),
      ]);
  }

  /** News from a friend: everything they drive near us. age: seconds since it was sent. */
  receive(owner, numbers, age) {
    const listed = new Set();
    for (let i = 0; i < numbers.length; i += VEHICLE_FIELDS.length) {
      const [key, claim, number, dir, s, speed, aside, fall] = numbers.slice(i, i + VEHICLE_FIELDS.length);
      if (!FLEET[number] || Math.abs(dir) !== 1 || Math.abs(s - this.playerS) > SEEN) continue;
      let vehicle = this.active.find((v) => v.key === key);
      if (!vehicle) {
        if (this.active.length >= MOST_SHOWN) continue;
        vehicle = this.borrow(number);
        Object.assign(vehicle, { key, claim, s, dir, aside, honked: false, passed: false });
        vehicle.group.visible = true;
        this.active.push(vehicle);
      } else if (vehicle.owner !== owner) {
        // two riders think they drive it: the latest to take over is right
        const mine = vehicle.owner ?? this.myId;
        if (claim < vehicle.claim || (claim === vehicle.claim && mine < owner)) continue;
      }
      listed.add(vehicle);
      const goal = s + dir * speed * age;
      Object.assign(vehicle, { lane: undefined, owner, claim, goal, goalAside: aside, heard: seconds() });
      vehicle.speed = clamp(speed, 0, 40);
      if (fall && !vehicle.fall && canFall(vehicle))
        vehicle.fall = { time: Math.abs(fall), side: Math.sign(fall) };
    }
    for (const vehicle of [...this.active])
      if (vehicle.owner === owner && !listed.has(vehicle)) this.remove(vehicle);
  }

  /** Drive on for friends who left. hasOwner(id): still riding. isNearest(s): nobody is closer than us. */
  adoptOrphans(hasOwner, isNearest) {
    const time = seconds();
    for (const vehicle of [...this.active]) {
      if (vehicle.owner === null || (hasOwner(vehicle.owner) && time - vehicle.heard < SILENT)) continue;
      if (isNearest(vehicle.s)) Object.assign(vehicle, { owner: null, claim: vehicle.claim + 1 });
      else if (time - vehicle.heard > SILENT * 2) this.remove(vehicle);
    }
  }

  /** Keep the number of vehicles around the player right. */
  fill(player) {
    const { active, others, world } = this;
    const { el } = world.at(player.s, 0, this.point);
    const max = Math.round(this.amount * lerp(BUSY.plains, BUSY.mountains, smooth(BUSY.from, BUSY.to, el)));
    const near = (vehicle) => Math.abs(vehicle.s - player.s) <= DESPAWN;
    const nearFriend = (vehicle) => others.some((rider) => Math.abs(vehicle.s - rider.s) <= DESPAWN);
    for (const vehicle of [...active]) {
      const gone = vehicle.owner === null && !near(vehicle) && !nearFriend(vehicle);
      if (gone || vehicle.s < 5 || vehicle.s > world.len - 5) this.remove(vehicle);
    }
    if (!this.shared) while (active.length > max) this.remove(active.at(-1));
    if (active.filter(near).length < max) this.trySpawn(player);
  }

  place(vehicle) {
    const { dir, group, speed } = vehicle;
    const p = this.world.at(vehicle.s, vehicle.d, this.point);
    group.position.set(p.x, p.y + 0.05, p.z);
    let lean = vehicle.bike ? -Math.atan((speed * speed * p.curv * dir) / GRAVITY) : 0;
    let sway = Math.sin(vehicle.s * 0.12) * 0.012;
    if (vehicle.shaken > 0) sway += wobble(vehicle.shaken) * (vehicle.bike ? 1 : 0.15);
    if (vehicle.fall) {
      const pose = poseFall(vehicle);
      [lean, sway] = [pose.lean, 0];
      group.position.y += pose.lift;
    }
    const heading = Math.atan2(-p.tx * dir, -p.tz * dir);
    group.rotation.set(Math.atan(p.grade) * dir, heading, lean + sway, 'YXZ');
  }

  /** Pushed sideways by someone who has nowhere else to go. */
  nudge(vehicle, across) {
    vehicle.aside -= across * vehicle.dir;
    vehicle.d += across;
    vehicle.speed *= 0.9;
  }

  /** What this vehicle does to the player: a hit, a horn or a rush of air. */
  meet(vehicle, player) {
    const distance = Math.abs(vehicle.s - player.s);
    const sideways = Math.abs(vehicle.d - player.d);
    const { reach, length } = roomFor(vehicle, player);
    if (distance < length && sideways < reach) return { hit: true, vehicle, overlap: reach - sideways };
    if (vehicle.fall) return null;
    if (distance > 40) vehicle.passed = false;
    const coming = vehicle.dir < 0 && vehicle.s > player.s && distance < 55;
    if (coming && sideways < 2.2 && !vehicle.honked) {
      vehicle.honked = true;
      return { honk: true, vehicle };
    }
    // just before you are side by side. Any earlier and you may still be swerving out from behind it
    const closing = Math.abs(player.v - vehicle.speed * vehicle.dir);
    if (distance < clamp(closing * PASS_LEAD, 1.5, 5) && !vehicle.passed) {
      vehicle.passed = true;
      return { whoosh: true, vehicle, gap: sideways - reach };
    }
    return null;
  }

  /** player: { s, d, v }. Returns the most important event of this frame, or null. */
  update(dt, player, playerDown = false) {
    this.playerS = player.s;
    this.fill(player);
    const riders = [{ s: player.s, d: player.d, v: player.v, down: playerDown }, ...this.others];
    let event = null;
    for (const vehicle of this.active) {
      if (vehicle.shaken > 0) vehicle.shaken -= dt;
      if (vehicle.fall && (vehicle.fall.time += dt) > FALL_LENGTH) standUp(vehicle);
      if (vehicle.owner === null && vehicle.fall) this.slide(vehicle, dt);
      else if (vehicle.owner === null) this.move(vehicle, dt, riders);
      else this.follow(vehicle, dt);
      vehicle.d = -(LANE + (vehicle.bike ? 1 : 0) + vehicle.aside) * vehicle.dir;
      this.place(vehicle);
      showVehicleFrom(vehicle, Math.abs(vehicle.s - player.s));
      const happened = this.meet(vehicle, player);
      if (happened?.hit) event = happened;
      else event ||= happened;
    }
    return event;
  }
}
