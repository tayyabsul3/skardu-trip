// All sound is made in the browser, there are no audio files.
//   music   -> musicBus   -> master -> speakers     (music.js)
//   effects -> effectsBus -> master                 (engine, wind, rain, river, birds, horns, menus)
import { clamp, smooth } from '../../model/world.js';
import { IMPACT_SECONDS, fillImpact } from './impacts.js';
import { Music } from './music.js';

const FADE = 0.35; // seconds for switching music or effects on and off
const STROKES = 16;
const STROKES_PER_SECOND = 20; // in the recorded loop. A four-stroke single fires every second turn
/** The note under the engine while nitro runs: strength of the stroke itself and of each overtone. */
const NITRO_TONES = new Float32Array([0, 0.35, 0.6, 0.4, 0.5, 0.2, 0.22, 0.08, 0.08]);
const NITRO_LEVEL = 0.1;
/** The gas itself: a deep rumble you feel, and a wide hiss that pulses. */
const NITRO_RUMBLE = { pitch: 62, level: 0.42 };
const NITRO_HISS = { pitch: 3000, level: 1.5, pulse: 2.1 };
/** What the exhaust and tank bring out: [frequency, narrowness, decibels]. */
const PIPE = [
  [95, 0.9, 7],
  [230, 1.1, 6],
  [620, 1.2, 4],
];
/** Seconds with the clutch in, and for the engine to pull again. */
const SHIFT = { up: { off: 0.24, back: 0.45 }, down: { off: 0.17, back: 0.35 } };
const HORN_NOTES = { car: [392], truck: [294, 349, 440, 349] };

const WHILE_TALKING = 0.45; // game volume while a friend talks

export class Sound {
  constructor() {
    this.strokes = 0.5;
    this.volume = { master: 0.2, music: 0.05, effects: 1, engine: 1.25, nature: 0.9, alerts: 0.55 };
    this.nextBird = 0;
  }

  /** Browsers only allow sound after a click or key press, so this may be called more than once. */
  start(context) {
    if (this.context) return void this.context.resume();
    const ctx = (this.context = context || new AudioContext());
    const bus = (output) => {
      const gain = ctx.createGain();
      gain.gain.value = 0;
      gain.connect(output);
      return gain;
    };
    const limiter = ctx.createDynamicsCompressor();
    limiter.threshold.value = -18;
    limiter.connect(ctx.destination);
    this.master = bus(limiter);
    this.musicBus = bus(this.master);
    this.effectsBus = bus(this.master);
    this.alerts = bus(this.effectsBus);

    this.noiseBuffer = this.makeBuffer(4, softNoise);
    this.engine = this.makeEngine();
    this.shift = { way: 0, at: -9 };
    this.wind = this.makeLoop(this.noiseBuffer, 'lowpass', 300);
    this.rain = this.makeLoop(this.noiseBuffer, 'bandpass', 1900, 0.4);
    this.river = this.makeLoop(this.noiseBuffer, 'lowpass', 620);
    this.gravel = this.makeLoop(this.makeBuffer(3, stones), 'lowpass', 900);
    this.skid = this.makeLoop(this.noiseBuffer, 'bandpass', 900, 7);
    this.nitro = this.makeNitro();
    this.impacts = {};
    this.music = new Music(ctx, this.musicBus);
    this.setVolume(this.volume);
  }

  get playing() {
    return this.context?.state === 'running';
  }

  /** Turns the game down while a friend talks. */
  setQuiet(quiet) {
    if (!!this.quiet === quiet) return;
    this.quiet = quiet;
    this.setVolume(this.volume);
  }

  /** Every value is 0 to 1 or a little more. `music` and `effects` are 0 when switched off. */
  setVolume(volume) {
    this.volume = volume;
    if (!this.context) return;
    const set = (bus, value) => bus.gain.setTargetAtTime(value, this.context.currentTime, FADE / 3);
    set(this.master, volume.master * (this.quiet ? WHILE_TALKING : 1));
    set(this.musicBus, volume.music);
    set(this.effectsBus, volume.effects);
    set(this.alerts, volume.alerts);
  }

  makeBuffer(seconds, fill) {
    const { sampleRate } = this.context;
    const buffer = this.context.createBuffer(1, sampleRate * seconds, sampleRate);
    fill(buffer.getChannelData(0), sampleRate);
    return buffer;
  }

  makeLoop(buffer, filterType, frequency, q = 0.5) {
    const ctx = this.context;
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = filterType;
    filter.frequency.value = frequency;
    filter.Q.value = q;
    const gain = ctx.createGain();
    gain.gain.value = 0;
    source.connect(filter).connect(gain).connect(this.effectsBus);
    source.start();
    return { source, filter, gain };
  }

  /**
   * Called every frame with what the bike and the weather are doing.
   * engine: running or not. throttle, wind, rain, river, gravel, skid, daylight: 0 to 1.
   */
  update({
    engine,
    throttle,
    rpm,
    speed,
    wind,
    rain,
    river,
    gravel,
    skid = 0,
    closeUp,
    nitro = false,
    daylight = 0,
  }) {
    if (!this.playing) return;
    const { volume } = this;
    const now = this.context.currentTime;
    const glide = (param, value, time = 0.25) => param.setTargetAtTime(value, now, time);
    if (volume.music > 0) this.music.playUntil(now + 1);
    if (!volume.effects) return;

    this.updateEngine(now, { engine, throttle, rpm: nitro ? rpm * 1.05 : rpm, closeUp, nitro });

    const rush = clamp(speed / 38);
    glide(this.wind.gain.gain, (rush ** 1.5 * 0.6 + wind * 0.07) * volume.nature, 0.5);
    glide(this.wind.filter.frequency, 220 + rush * 520 + Math.sin(now * 0.4) * 50 * wind, 0.5);
    glide(this.rain.gain.gain, rain * 0.16 * volume.nature, 1);
    glide(this.river.gain.gain, river * 0.3 * volume.nature, 1);
    glide(this.gravel.gain.gain, gravel * smooth(0.02, 0.45, rush) * 0.5, 0.2);
    glide(this.gravel.source.playbackRate, 0.6 + rush * 0.9, 0.3);
    // rubber that lets go: a hoarse note that wavers and climbs as the slide grows
    glide(this.skid.gain.gain, skid * 1.5, 0.05);
    glide(this.skid.filter.frequency, 760 + skid * 420 + Math.sin(now * 23) * 60, 0.05);
    this.singBirds(now, daylight * (1 - rain) * (1 - rush), volume.nature);
  }

  /**
   * Nitro is heard in the engine: one clean, round note under it, in tune with its strokes, so the same bike sounds
   * bigger. No hiss, no pops and nothing rough. updateEngine() plays it.
   */
  makeNitro() {
    const ctx = this.context;
    const note = ctx.createOscillator();
    note.setPeriodicWave(ctx.createPeriodicWave(new Float32Array(NITRO_TONES.length), NITRO_TONES));
    note.frequency.value = 40;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 300;
    const gain = ctx.createGain();
    gain.gain.value = 0;
    note.connect(filter).connect(gain).connect(this.effectsBus);
    note.start();

    // a low note that wavers, roughened by the deepest part of the noise
    const rumble = ctx.createGain();
    rumble.gain.value = 0;
    const deep = ctx.createOscillator();
    deep.type = 'triangle';
    deep.frequency.value = NITRO_RUMBLE.pitch;
    deep.connect(rumble);
    rumble.connect(this.effectsBus);
    deep.start();
    const rough = this.makeLoop(this.noiseBuffer, 'lowpass', 110, 1.2);

    const hiss = this.makeLoop(this.noiseBuffer, 'bandpass', NITRO_HISS.pitch, 0.35);
    const pulse = ctx.createOscillator();
    const depth = ctx.createGain();
    pulse.frequency.value = NITRO_HISS.pulse;
    depth.gain.value = 0;
    pulse.connect(depth).connect(hiss.gain.gain);
    const waver = ctx.createGain();
    waver.gain.value = 7;
    pulse.connect(waver).connect(deep.frequency);
    pulse.start();
    return { note, filter, gain, rumble, rough, hiss, depth };
  }

  /**
   * One loop of firing strokes, played faster as the revs rise. Fixed filters stand for the exhaust pipe
   * and the tank, so the voice of the bike stays the same while its pitch moves.
   */
  makeEngine() {
    const ctx = this.context;
    const source = ctx.createBufferSource();
    source.buffer = this.makeBuffer(STROKES / STROKES_PER_SECOND, engineStrokes);
    source.loop = true;
    const pipe = PIPE.map(([frequency, q, boost]) => {
      const filter = ctx.createBiquadFilter();
      filter.type = 'peaking';
      filter.frequency.value = frequency;
      filter.Q.value = q;
      filter.gain.value = boost;
      return filter;
    });
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 400;
    const gain = ctx.createGain();
    gain.gain.value = 0;
    [source, ...pipe, filter, gain, this.effectsBus].reduce((from, to) => (from.connect(to), to));
    source.start();
    return { source, filter, gain };
  }

  /**
   * A gear change is heard in the engine itself, never as a click. Up: the throttle closes, the revs sink,
   * then the engine pulls again from lower down. Down: a short blip, then it settles higher.
   */
  /** fires: strokes per turn of the crank, pace: how fast it turns. See model/garage.js */
  setEngine({ fires, pace }) {
    this.strokes = fires * pace;
  }

  updateEngine(now, { engine, throttle, rpm, closeUp, nitro }) {
    const { way, at } = this.shift;
    const since = now - at;
    const { off, back } = way > 0 ? SHIFT.up : SHIFT.down;
    const clutchIn = since < off;
    const pulling = since < off + back ? Math.max(0, 1 - (since - off) / back) : 0; // 1 as the clutch bites

    let revs = rpm;
    let load = throttle;
    let level = 1;
    let quickness = 0.055;
    if (way > 0 && clutchIn) [revs, load, level, quickness] = [rpm * 0.86, 0, 0.5, 0.085];
    else if (way < 0 && clutchIn) [revs, load, level, quickness] = [rpm * 1.1, 0.55, 0.8, 0.05];
    else if (pulling) {
      load = clamp(throttle + pulling * 0.35 * (way > 0 ? throttle : 0.3));
      level = 1 + pulling * 0.14;
      quickness = 0.12; // the revs climb back, they do not jump
    }
    const glide = (param, value, time) => param.setTargetAtTime(value, now, time);
    const loudness =
      (0.1 + load * 0.1) * (closeUp ? 1.15 : 1) * level * (nitro ? 1.2 : 1) * this.volume.engine;
    glide(this.engine.gain.gain, engine ? loudness : 0, clutchIn ? 0.05 : 0.09);
    glide(this.engine.source.playbackRate, (revs * this.strokes) / 60 / STROKES_PER_SECOND, quickness);
    glide(
      this.engine.filter.frequency,
      260 + load * 900 + revs * 0.12 + (nitro ? 150 : 0),
      clutchIn ? 0.05 : 0.12,
    );
    const { note, filter, gain, rumble, rough, hiss, depth } = this.nitro;
    const blow = engine && nitro ? this.volume.engine : 0;
    const swing = blow ? 0.07 : 0.05; // it bites at once and is cut off just as fast
    glide(rumble.gain, NITRO_RUMBLE.level * blow, swing);
    glide(rough.gain.gain, NITRO_RUMBLE.level * 1.6 * blow, swing);
    glide(hiss.gain.gain, NITRO_HISS.level * blow, swing);
    glide(depth.gain, NITRO_HISS.level * 0.45 * blow, swing);
    glide(note.frequency, Math.min((revs * this.strokes) / 60, 130), quickness);
    glide(filter.frequency, nitro ? 650 : 240, nitro ? 0.45 : 0.15); // it opens up slowly
    glide(gain.gain, engine && nitro ? NITRO_LEVEL * level * this.volume.engine : 0, nitro ? 0.16 : 0.13);
  }

  /** A few notes now and then, heard best when you ride slowly or stop. */
  singBirds(now, calm, volume) {
    if (now < this.nextBird) return;
    this.nextBird = now + 3 + Math.random() * 7;
    if (calm < 0.45) return;
    const base = 2100 + Math.random() * 900;
    const notes = 2 + Math.floor(Math.random() * 3);
    for (let i = 0; i < notes; i++) {
      const pitch = base * (1 + (Math.random() - 0.5) * 0.25);
      this.tone(i * 0.17, 0.13, pitch, pitch * (0.85 + Math.random() * 0.35), 0.013 * calm * volume, 0.04);
    }
  }

  // ---------- building blocks for short sounds
  /** A sine note that glides between two pitches. */
  tone(delay, length, from, to, volume, attack = 0.012, output = this.effectsBus) {
    if (!this.playing) return;
    const ctx = this.context;
    const start = ctx.currentTime + delay;
    const oscillator = ctx.createOscillator();
    const gain = ctx.createGain();
    oscillator.frequency.setValueAtTime(from, start);
    oscillator.frequency.exponentialRampToValueAtTime(to, start + length);
    gain.gain.setValueAtTime(0, start);
    gain.gain.linearRampToValueAtTime(volume, start + attack);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + length);
    oscillator.connect(gain).connect(output);
    oscillator.start(start);
    oscillator.stop(start + length + 0.02);
  }

  /** A breath of filtered noise whose colour changes from one frequency to another. */
  puff(delay, length, from, to, volume, type = 'lowpass') {
    if (!this.playing) return;
    const ctx = this.context;
    const start = ctx.currentTime + delay;
    const source = ctx.createBufferSource();
    source.buffer = this.noiseBuffer;
    source.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = type;
    filter.frequency.setValueAtTime(from, start);
    filter.frequency.exponentialRampToValueAtTime(to, start + length);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0, start);
    gain.gain.linearRampToValueAtTime(volume, start + length * 0.25);
    gain.gain.exponentialRampToValueAtTime(0.0005, start + length);
    source.connect(filter).connect(gain).connect(this.alerts);
    source.start(start, Math.random() * 3);
    source.stop(start + length);
  }

  // ---------- single events
  /** way: 1 up, -1 down. The sound itself is made in updateEngine(). */
  gearChange(way = 1) {
    if (this.context) this.shift = { way, at: this.context.currentTime };
  }
  /** A soft push from below as it begins. It ends by itself: the note under the engine fades, see updateEngine(). */
  nitroStart() {
    const { engine } = this.volume;
    this.tone(0, 0.45, 120, 52, 0.55 * engine, 0.01); // the kick
    this.puff(0, 0.5, 900, 5200, 0.3 * engine, 'bandpass'); // the valve opens
  }
  menuTick() {
    this.tone(0, 0.09, 660, 590, 0.022, 0.008, this.alerts);
  }
  thump(strength) {
    this.puff(0, 0.35, 320, 70, 0.35 + strength * 0.5);
  }
  /** A stone or rut under the wheel. */
  knock(strength) {
    this.tone(0, 0.13, 95, 44, 0.3 * strength, 0.006);
  }
  /** A tyre that bursts, then the air that leaves it. */
  bang() {
    this.tone(0, 0.18, 130, 40, 0.8, 0.003);
    this.puff(0, 0.14, 2200, 300, 1.1);
    this.puff(0.1, 1.3, 2600, 900, 0.3, 'bandpass');
  }
  phone() {
    for (const at of [0.9, 1.9])
      for (const pitch of [425, 440]) this.tone(at, 0.55, pitch, pitch, 0.035, 0.03, this.alerts);
  }
  /** A ratchet and a few knocks on the rim. */
  spanner() {
    for (let i = 0; i < 9; i++) this.puff(0.3 + i * 0.085, 0.04, 3200, 2200, 0.16, 'bandpass');
    for (const at of [1.7, 2.15, 2.6, 3.7]) {
      this.tone(at, 0.22, 1150, 1080, 0.05, 0.002);
      this.tone(at, 0.12, 210, 120, 0.25, 0.003);
    }
  }
  pump() {
    for (let i = 0; i < 3; i++) {
      this.puff(0.1 + i * 1.2, 0.5, 700, 1900, 0.3, 'bandpass');
      this.puff(0.7 + i * 1.2, 0.35, 1100, 500, 0.14, 'bandpass');
    }
  }
  airBrake() {
    this.puff(0, 0.55, 3000, 1100, 0.45, 'bandpass');
  }
  winch() {
    this.puff(0.2, 1, 380, 300, 0.35);
    for (let i = 0; i < 26; i++) this.tone(1.5 + i * 0.15, 0.07, 190, 170, 0.1, 0.004);
  }
  thunder(delay) {
    this.puff(delay, 5.5, 240, 45, 1.1);
  }
  /** kind: 'vehicle', 'hard' (wall, pole), 'soft' (tree, animal) or 'bump'. strength: 0 to 1. */
  crash(kind, strength) {
    if (!this.playing) return;
    const ctx = this.context;
    this.impacts[kind] ??= this.makeBuffer(IMPACT_SECONDS[kind], (data, rate) =>
      fillImpact(kind, data, rate),
    );
    const source = ctx.createBufferSource();
    source.buffer = this.impacts[kind];
    source.playbackRate.value = 0.92 + Math.random() * 0.16; // no two crashes sound the same
    const gain = ctx.createGain();
    gain.gain.value = 1.1 * strength;
    source.connect(gain).connect(this.alerts);
    source.start();
  }
  /** A vehicle rushes past your ear. closeness, pace: 0 to 1. side: -1 left, 1 right. */
  passBy({ side = -1, closeness = 0.5, pace = 0.5, big = false } = {}) {
    if (!this.playing) return;
    const ctx = this.context;
    const start = ctx.currentTime;
    const length = 0.75 - pace * 0.3;
    const top = (big ? 620 : 950) + pace * 700;
    const source = ctx.createBufferSource();
    source.buffer = this.noiseBuffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.Q.value = 0.9;
    // rises as it comes, falls once it is behind you
    filter.frequency.setValueAtTime(top * 0.45, start);
    filter.frequency.exponentialRampToValueAtTime(top, start + length * 0.35);
    filter.frequency.exponentialRampToValueAtTime(top * 0.3, start + length);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0005, start);
    gain.gain.exponentialRampToValueAtTime(0.35 + closeness * 1.65, start + length * 0.35);
    gain.gain.exponentialRampToValueAtTime(0.0005, start + length);
    const ear = ctx.createStereoPanner();
    ear.pan.setValueAtTime(side * 0.35, start);
    ear.pan.linearRampToValueAtTime(side * 0.9, start + length * 0.4);
    source.connect(filter).connect(gain).connect(ear).connect(this.alerts);
    source.start(start, Math.random() * 3);
    source.stop(start + length);
  }
  shutter() {
    this.puff(0, 0.06, 2600, 1500, 0.3, 'bandpass');
    this.puff(0.1, 0.07, 1900, 1100, 0.25, 'bandpass');
  }
  pourChai() {
    this.puff(0, 1.3, 600, 1300, 0.12, 'bandpass');
  }
  /** The rider's own horn. */
  bikeHorn(on) {
    this.soundHorn('own', on ? 1 : 0);
  }
  /**
   * Two buzzing discs that sound for as long as the button is down. who: 'own' or a friend's id.
   * loudness: 0 stops it. pan: -1 left to 1 right. Far horns lose their bright edge.
   */
  soundHorn(who, loudness, pan = 0) {
    if (!this.playing) return;
    this.horns ??= new Map();
    const ctx = this.context;
    const now = ctx.currentTime;
    const horn = this.horns.get(who);
    if (!loudness) {
      if (!horn) return;
      this.horns.delete(who);
      horn.gain.gain.cancelScheduledValues(now);
      horn.gain.gain.setTargetAtTime(0, now, 0.025);
      for (const disc of horn.discs) disc.stop(now + 0.2);
      return;
    }
    if (horn) {
      if (who === 'own') return;
      horn.gain.gain.setTargetAtTime(0.2 * loudness, now, 0.05);
      horn.ear.pan.setTargetAtTime(pan, now, 0.05);
      return;
    }
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0, now);
    gain.gain.linearRampToValueAtTime(0.2 * loudness, now + 0.018);
    const mouth = ctx.createBiquadFilter(); // the small metal trumpet
    mouth.type = 'peaking';
    mouth.frequency.value = 2100;
    mouth.Q.value = 1.1;
    mouth.gain.value = 11;
    const soften = ctx.createBiquadFilter();
    soften.type = 'lowpass';
    soften.frequency.value = 1100 + 3100 * loudness;
    const ear = ctx.createStereoPanner();
    ear.pan.value = pan;
    mouth.connect(soften).connect(gain).connect(ear).connect(this.alerts);
    const tune = who === 'own' ? 1 : 1.07; // a friend's horn is not mistaken for your own
    const discs = [
      [410, 'sawtooth'],
      [508, 'square'],
    ].map(([pitch, type]) => {
      const disc = ctx.createOscillator();
      const level = ctx.createGain();
      level.gain.value = type === 'square' ? 0.32 : 0.5;
      disc.type = type;
      disc.frequency.setValueAtTime(pitch * tune * 0.93, now);
      disc.frequency.exponentialRampToValueAtTime(pitch * tune, now + 0.05);
      disc.connect(level).connect(mouth);
      disc.start(now);
      return disc;
    });
    this.horns.set(who, { gain, ear, discs });
  }
  /** Trucks play a small tune, everyone else gives one soft beep. */
  horn(isTruck) {
    const notes = isTruck ? HORN_NOTES.truck : HORN_NOTES.car;
    const length = isTruck ? 0.2 : 0.3;
    notes.forEach((pitch, i) => {
      for (const [ratio, volume] of [
        [1, 0.05],
        [1.26, 0.035],
        [2, 0.012],
      ])
        this.tone(i * 0.17, length, pitch * ratio, pitch * ratio * 0.995, volume, 0.03, this.alerts);
    });
  }
}

/** Noise with the harsh top end removed. */
function softNoise(data) {
  let slow = 0;
  let fast = 0;
  for (let i = 0; i < data.length; i++) {
    const white = Math.random() * 2 - 1;
    slow = slow * 0.985 + white * 0.015;
    fast = fast * 0.8 + white * 0.2;
    data[i] = slow * 3.2 + fast * 0.35;
  }
  // blend the end into the start so the loop has no click
  const overlap = 4000;
  for (let i = 0; i < overlap; i++) {
    const mix = i / overlap;
    data[i] = data[i] * mix + data[data.length - overlap + i] * (1 - mix);
  }
}

/** Tyres on loose ground: a soft, low rush full of little stones. */
function stones(data, rate) {
  softNoise(data);
  for (let i = 0; i < data.length; i++) data[i] *= 0.3;
  for (let n = (data.length / rate) * 70; n > 0; n--) {
    const at = Math.floor(Math.random() * (data.length - 900));
    const loud = 0.1 + Math.random() ** 3 * 0.5;
    const pitch = (260 + Math.random() * 900) / rate;
    for (let i = 0; i < 900; i++)
      data[at + i] += Math.sin(i * pitch * Math.PI * 2) * Math.exp(-i / 130) * Math.min(1, i / 20) * loud;
  }
}

/** Firing strokes of a small single-cylinder engine, each a little different so it never sounds like a tone. */
function engineStrokes(data) {
  const length = data.length / STROKES;
  for (let k = 0; k < STROKES; k++) {
    const strength = 0.88 + Math.random() * 0.24;
    const late = Math.random() * 0.02;
    let hiss = 0;
    for (let i = 0; i < length; i++) {
      const phase = i / length - late;
      if (phase < 0) continue;
      const attack = Math.min(1, phase / 0.035);
      const bang = Math.sin(Math.PI * 2 * phase * 2.2) * Math.exp(-phase * 6.5);
      const ring = Math.sin(Math.PI * 2 * phase * 5.1) * Math.exp(-phase * 9) * 0.45;
      hiss = hiss * 0.7 + (Math.random() * 2 - 1) * 0.3;
      const valves = hiss * (Math.exp(-phase * 7) * 0.35 + Math.exp(-(((phase - 0.55) / 0.05) ** 2)) * 0.1);
      const fade = Math.min(1, (1 - i / length) / 0.05);
      data[Math.floor(k * length + i)] = strength * attack * fade * (bang + ring + valves);
    }
  }
}
