// The radio. Every bar is worked out from the clock, so friends who tune in to the same station hear the same
// notes at the same moment. Nothing is recorded: chords, flute and rubab are all made here. No drums.
import { rng } from '../../model/world.js';

const ROOT = 146.83; // D3. Notes below are semitones from here
const pitch = (note) => ROOT * 2 ** (note / 12);

/** bar: seconds. phrase: chance that the flute plays in a bar. plucks: seconds between rubab notes [least, most]. */
export const STATIONS = [
  {
    name: 'Sukoon FM',
    bar: 9,
    chords: [
      [-12, -5, 4, 14], // D, open and bright
      [-15, -3, 4, 7], // B minor
      [-7, -3, 4, 12], // G with a warm seventh
      [-5, 2, 7, 12], // A, waiting to go home
    ],
    order: [0, 0, 2, 0, 1, 2, 3, 0],
    flute: [7, 9, 12, 14, 16, 19, 21],
    phrase: 0.6,
    plucks: [1.6, 3],
  },
  {
    name: 'Safar FM',
    bar: 4.8,
    chords: [
      [-10, -3, 2, 5],
      [-14, -2, 2, 5],
      [-7, 0, 5, 9],
      [-12, 0, 4, 7],
    ],
    order: [0, 1, 2, 3, 0, 1, 3, 0],
    flute: [2, 5, 7, 9, 12, 14, 17],
    phrase: 0.35,
    steps: 12, // even rubab notes in a bar, for the open road
  },
  {
    name: 'Raat FM',
    bar: 12,
    chords: [
      [-12, -5, 0, 7],
      [-12, -7, 0, 5],
      [-12, -4, 0, 8],
    ],
    order: [0, 0, 1, 0, 2, 0],
    flute: [0, 1, 3, 5, 7, 8, 12],
    phrase: 0.85,
    drone: 1.5, // seconds between the strings of a tanpura
  },
];

export class Music {
  constructor(ctx, output) {
    this.ctx = ctx;
    this.input = ctx.createGain();
    this.input.gain.value = 0.9;
    this.input.connect(output);
    const reverb = ctx.createConvolver();
    reverb.buffer = this.makeHall(4.5);
    const wet = ctx.createGain();
    wet.gain.value = 0.7;
    this.input.connect(reverb).connect(wet).connect(output);
    this.strings = new Map();
    /** Seconds on the clock that everyone shares. */
    this.clock = () => Date.now() / 1000;
    this.tune(0);
  }

  /** station: its number, or null for silence. */
  tune(station) {
    if (station === this.station) return;
    const { ctx } = this;
    const old = this.output;
    if (old) {
      old.gain.setTargetAtTime(0, ctx.currentTime, 0.15);
      setTimeout(() => old.disconnect(), 1500);
    }
    this.output = ctx.createGain();
    this.output.connect(this.input);
    this.station = station;
    this.played = null; // number of the last bar that was scheduled
  }

  /** Schedules everything that starts before `time`. */
  playUntil(time) {
    if (this.station === null) return;
    const now = this.ctx.currentTime;
    const station = STATIONS[this.station];
    const ahead = this.clock() - now; // the shared clock, seen from this sound card
    const last = Math.floor((time + ahead) / station.bar);
    const current = Math.floor((now + ahead) / station.bar);
    if (this.played === null || this.played < current - 1 || this.played > last + 1)
      this.played = current - 1;
    while (this.played < last) {
      this.played++;
      this.playBar(station, this.played, this.played * station.bar - ahead, now);
    }
  }

  playBar(station, number, start, now) {
    const R = rng((number % 1e6) * 3 + this.station * 7919 + 1);
    const notes = station.chords[station.order[number % station.order.length]];
    const late = (at) => at < now - 0.05; // tuned in halfway: what is over is over
    notes.forEach((note, i) =>
      this.pad(pitch(note), Math.max(now, start + i * 0.35), i ? 0.03 : 0.042, start + station.bar + 4),
    );
    const pluck = (note, at, volume) => !late(at) && this.pluck(pitch(note), at, volume);
    if (station.steps)
      for (let i = 0; i < station.steps; i++) {
        const volume = (i % 3 ? 0.05 : 0.09) + R() * 0.02;
        const note = notes[[0, 2, 3, 1, 3, 2][i % 6]] + (R() < 0.2 ? 24 : 12);
        if (R() < 0.88) pluck(note, start + (i / station.steps) * station.bar, volume);
      }
    else if (station.drone)
      for (let i = 0; i * station.drone < station.bar - 0.1; i++)
        pluck([-5, 0, 0, -12][i % 4], start + i * station.drone, 0.06);
    else
      for (
        let at = 1;
        at < station.bar - 1;
        at += station.plucks[0] + R() * (station.plucks[1] - station.plucks[0])
      )
        pluck(notes[1 + Math.floor(R() * 3)] + 12, start + at, 0.07 + R() * 0.05);
    if (R() < station.phrase) this.flutePhrase(station, start + R() * station.bar * 0.3, R, late);
  }

  /** Three to five notes that move by small steps. */
  flutePhrase({ flute }, start, R, late) {
    const count = 3 + Math.floor(R() * 3);
    let place = Math.floor(R() * flute.length);
    let time = start;
    for (let i = 0; i < count; i++) {
      place = Math.min(flute.length - 1, Math.max(0, place + Math.round(R() * 3.2 - 1.6)));
      const length = i === count - 1 ? 2.6 + R() * 1.2 : 1 + R() * 0.9;
      if (!late(time)) this.flute(pitch(flute[place]), time, length);
      time += length * 0.92;
    }
  }

  /** Two slightly detuned voices that swell and overlap with the next chord. */
  pad(frequency, start, volume, end) {
    const { ctx } = this;
    const length = end - start;
    if (length < 1) return;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0, start);
    gain.gain.linearRampToValueAtTime(volume, start + length * 0.27);
    gain.gain.setValueAtTime(volume, start + length * 0.62);
    gain.gain.linearRampToValueAtTime(0, end);
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = Math.min(900, frequency * 3);
    filter.connect(gain).connect(this.output);
    for (const detune of [-4, 4]) {
      const voice = ctx.createOscillator();
      voice.type = 'triangle';
      voice.frequency.value = frequency;
      voice.detune.value = detune;
      voice.connect(filter);
      voice.start(start);
      voice.stop(end + 0.1);
    }
  }

  flute(frequency, start, length) {
    const { ctx } = this;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0, start);
    gain.gain.linearRampToValueAtTime(0.05, start + 0.22);
    gain.gain.linearRampToValueAtTime(0.036, start + length * 0.6);
    gain.gain.linearRampToValueAtTime(0, start + length + 0.3);
    gain.connect(this.output);
    // the vibrato grows after the note has settled
    const vibrato = ctx.createOscillator();
    vibrato.frequency.value = 4.6;
    const depth = ctx.createGain();
    depth.gain.setValueAtTime(0, start);
    depth.gain.linearRampToValueAtTime(frequency * 0.005, start + Math.min(1.2, length));
    vibrato.connect(depth);
    const voices = [vibrato];
    for (const [harmonic, volume] of [
      [1, 1],
      [2, 0.12],
      [3, 0.04],
    ]) {
      const voice = ctx.createOscillator();
      voice.frequency.setValueAtTime(frequency * harmonic * 0.985, start);
      voice.frequency.linearRampToValueAtTime(frequency * harmonic, start + 0.18);
      depth.connect(voice.frequency);
      const level = ctx.createGain();
      level.gain.value = volume;
      voice.connect(level).connect(gain);
      voices.push(voice);
    }
    for (const voice of voices) {
      voice.start(start);
      voice.stop(start + length + 0.4);
    }
  }

  pluck(frequency, start, volume) {
    const { ctx } = this;
    const source = ctx.createBufferSource();
    source.buffer = this.string(frequency);
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 1300;
    const gain = ctx.createGain();
    gain.gain.value = volume;
    source.connect(filter).connect(gain).connect(this.output);
    source.start(start);
  }

  /** Karplus-Strong plucked string: a burst of noise that is averaged as it circles round. */
  string(frequency) {
    const key = Math.round(frequency);
    if (this.strings.has(key)) return this.strings.get(key);
    const { sampleRate } = this.ctx;
    const buffer = this.ctx.createBuffer(1, sampleRate * 3, sampleRate);
    const data = buffer.getChannelData(0);
    const period = Math.round(sampleRate / frequency);
    const ring = new Float32Array(period).map(() => Math.random() * 2 - 1);
    for (let pass = 0; pass < 6; pass++)
      for (let i = 0; i < period; i++) ring[i] = (ring[i] + ring[(i + 1) % period]) / 2;
    const loudest = ring.reduce((most, value) => Math.max(most, Math.abs(value)), 0.01);
    for (let i = 0; i < data.length; i++) {
      const value = ring[i % period];
      ring[i % period] = (value + ring[(i + 1) % period]) * 0.4985;
      const fade = Math.min(1, i / 200) * (1 - i / data.length);
      data[i] = (value / loudest) * fade;
    }
    this.strings.set(key, buffer);
    return buffer;
  }

  /** Echo of a large, soft room. */
  makeHall(seconds) {
    const { sampleRate } = this.ctx;
    const buffer = this.ctx.createBuffer(2, sampleRate * seconds, sampleRate);
    for (const channel of [0, 1]) {
      const data = buffer.getChannelData(channel);
      let smooth = 0;
      for (let i = 0; i < data.length; i++) {
        const age = i / data.length;
        smooth += (Math.random() * 2 - 1 - smooth) * (0.35 - age * 0.28);
        data[i] = smooth * (1 - age) ** 3 * Math.min(1, i / 900);
      }
    }
    return buffer;
  }
}
