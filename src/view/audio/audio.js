// All sound is made in the browser, there are no audio files.
//   music   -> musicBus   -> master -> speakers     (music.js)
//   effects -> effectsBus -> master                 (engine, wind, rain, river, birds, horns, menus)
import { clamp, smooth } from '../../model/world.js';
import { IMPACT_SECONDS, fillImpact } from './impacts.js';
import { Music } from './music.js';

const FADE = 0.35; // seconds for switching music or effects on and off
const STROKES = 16;
const STROKES_PER_SECOND = 20; // in the recorded loop. A four-stroke single fires every second turn
/** What the exhaust and tank bring out: [frequency, narrowness, decibels]. */
const PIPE = [
  [95, 0.9, 7],
  [230, 1.1, 6],
  [620, 1.2, 4],
];
/** Seconds with the clutch in, and for the engine to pull again. */
const SHIFT = { up: { off: 0.24, back: 0.45 }, down: { off: 0.17, back: 0.35 } };
const HORN_NOTES = { car: [392], truck: [294, 349, 440, 349] };

export class Sound {
  constructor() {
    this.volume = { master: 0.8, music: 0.6, effects: 1, engine: 1, nature: 1, alerts: 1 };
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
    this.nitro = this.makeNitro();
    this.impacts = {};
    this.music = new Music(ctx, this.musicBus);
    this.setVolume(this.volume);
  }

  get playing() {
    return this.context?.state === 'running';
  }

  /** Every value is 0 to 1 or a little more. `music` and `effects` are 0 when switched off. */
  setVolume(volume) {
    this.volume = volume;
    if (!this.context) return;
    const set = (bus, value) => bus.gain.setTargetAtTime(value, this.context.currentTime, FADE / 3);
    set(this.master, volume.master);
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
   * engine: running or not. throttle, wind, rain, river, gravel, daylight: 0 to 1.
   */
  update({ engine, throttle, rpm, speed, wind, rain, river, gravel, closeUp, nitro = false, daylight = 0 }) {
    if (!this.playing) return;
    const { volume } = this;
    const now = this.context.currentTime;
    const glide = (param, value, time = 0.25) => param.setTargetAtTime(value, now, time);
    if (volume.music > 0) this.music.playUntil(now + 1);
    if (!volume.effects) return;

    this.updateEngine(now, { engine, throttle, rpm, closeUp });

    const { growl, rush: gas, gain } = this.nitro;
    glide(gain.gain, nitro ? volume.engine : 0, nitro ? 0.07 : 0.14);
    for (const [i, voice] of growl.entries()) glide(voice.frequency, (rpm / 60) * (i ? 1.007 : 0.5), 0.08);
    glide(gas.filter.frequency, nitro ? 520 + rpm * 0.05 : 240, nitro ? 0.45 : 0.2);

    const rush = clamp(speed / 38);
    glide(this.wind.gain.gain, (rush * rush * 0.5 + wind * 0.07) * volume.nature, 0.5);
    glide(this.wind.filter.frequency, 220 + rush * 380 + Math.sin(now * 0.4) * 50 * wind, 0.5);
    glide(this.rain.gain.gain, rain * 0.16 * volume.nature, 1);
    glide(this.river.gain.gain, river * 0.3 * volume.nature, 1);
    glide(this.gravel.gain.gain, gravel * smooth(0.02, 0.45, rush) * 0.5, 0.2);
    glide(this.gravel.source.playbackRate, 0.6 + rush * 0.9, 0.3);
    this.singBirds(now, daylight * (1 - rain) * (1 - rush), volume.nature);
  }

  /** Nitro is a stronger engine, not a hiss: a rough growl that follows the revs, over a low rush of gas. */
  makeNitro() {
    const ctx = this.context;
    const gain = ctx.createGain();
    gain.gain.value = 0;
    gain.connect(this.effectsBus);

    const drive = ctx.createWaveShaper();
    drive.curve = Float32Array.from({ length: 257 }, (_, i) => Math.tanh((i / 128 - 1) * 2.6));
    const body = ctx.createBiquadFilter();
    body.type = 'lowpass';
    body.frequency.value = 620;
    body.Q.value = 1.4;
    const growlLevel = ctx.createGain();
    growlLevel.gain.value = 0.17;
    drive.connect(body).connect(growlLevel).connect(gain);
    const growl = [0.6, 0.45].map((level) => {
      const voice = ctx.createOscillator();
      const share = ctx.createGain();
      voice.type = 'sawtooth';
      voice.frequency.value = 40;
      share.gain.value = level;
      voice.connect(share).connect(drive);
      voice.start();
      return voice;
    });

    const rush = this.makeLoop(this.noiseBuffer, 'lowpass', 240, 1.1);
    rush.gain.disconnect();
    rush.gain.connect(gain);
    rush.gain.gain.value = 0.62;
    return { growl, rush, gain };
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
  updateEngine(now, { engine, throttle, rpm, closeUp }) {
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
    const loudness = (0.1 + load * 0.1) * (closeUp ? 1.15 : 1) * level * this.volume.engine;
    glide(this.engine.gain.gain, engine ? loudness : 0, clutchIn ? 0.05 : 0.09);
    glide(this.engine.source.playbackRate, revs / 120 / STROKES_PER_SECOND, quickness);
    glide(this.engine.filter.frequency, 260 + load * 900 + revs * 0.12, clutchIn ? 0.05 : 0.12);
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
  nitroStart() {
    this.tone(0, 0.42, 150, 42, 0.55, 0.008); // the kick in the back
    this.puff(0, 0.55, 180, 950, 0.55);
  }
  nitroEnd() {
    this.puff(0, 0.3, 900, 220, 0.4);
    for (const [delay, level] of [
      [0.09, 0.3],
      [0.2, 0.18],
    ])
      this.tone(delay, 0.09, 130, 52, level, 0.004); // the exhaust pops twice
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
  passBy() {
    this.puff(0, 1.1, 700, 180, 0.3);
  }
  shutter() {
    this.puff(0, 0.06, 2600, 1500, 0.3, 'bandpass');
    this.puff(0.1, 0.07, 1900, 1100, 0.25, 'bandpass');
  }
  pourChai() {
    this.puff(0, 1.3, 600, 1300, 0.12, 'bandpass');
  }
  /** The rider's own horn: two buzzing discs that sound for as long as the button is down. */
  bikeHorn(on) {
    if (!this.playing || on === !!this.hornGain) return;
    const ctx = this.context;
    const now = ctx.currentTime;
    if (!on) {
      const { hornGain, hornDiscs } = this;
      this.hornGain = null;
      hornGain.gain.cancelScheduledValues(now);
      hornGain.gain.setTargetAtTime(0, now, 0.025);
      for (const disc of hornDiscs) disc.stop(now + 0.2);
      return;
    }
    const gain = (this.hornGain = ctx.createGain());
    gain.gain.setValueAtTime(0, now);
    gain.gain.linearRampToValueAtTime(0.2, now + 0.018);
    const mouth = ctx.createBiquadFilter(); // the small metal trumpet
    mouth.type = 'peaking';
    mouth.frequency.value = 2100;
    mouth.Q.value = 1.1;
    mouth.gain.value = 11;
    const soften = ctx.createBiquadFilter();
    soften.type = 'lowpass';
    soften.frequency.value = 4200;
    mouth.connect(soften).connect(gain).connect(this.alerts);
    this.hornDiscs = [
      [410, 'sawtooth'],
      [508, 'square'],
    ].map(([pitch, type]) => {
      const disc = ctx.createOscillator();
      const level = ctx.createGain();
      level.gain.value = type === 'square' ? 0.32 : 0.5;
      disc.type = type;
      disc.frequency.setValueAtTime(pitch * 0.93, now);
      disc.frequency.exponentialRampToValueAtTime(pitch, now + 0.05);
      disc.connect(level).connect(mouth);
      disc.start(now);
      return disc;
    });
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
