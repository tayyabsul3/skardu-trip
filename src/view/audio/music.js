// Calm music that never repeats exactly: slow chords, a soft flute and a few rubab notes. No drums.
const CHORD_SECONDS = 9;
const ROOT = 146.83; // D3. Notes below are semitones from here
const pitch = (note) => ROOT * 2 ** (note / 12);

const CHORDS = [
  [-12, -5, 4, 14], // D, open and bright
  [-15, -3, 4, 7], // B minor
  [-7, -3, 4, 12], // G with a warm seventh
  [-5, 2, 7, 12], // A, waiting to go home
];
const ORDER = [0, 0, 2, 0, 1, 2, 3, 0];
const FLUTE_NOTES = [7, 9, 12, 14, 16, 19, 21]; // D major pentatonic
const random = (from, to) => from + Math.random() * (to - from);

export class Music {
  constructor(ctx, output) {
    this.ctx = ctx;
    this.output = ctx.createGain();
    this.output.gain.value = 0.9;
    this.output.connect(output);
    const reverb = ctx.createConvolver();
    reverb.buffer = this.makeHall(4.5);
    const wet = ctx.createGain();
    wet.gain.value = 0.7;
    this.output.connect(reverb).connect(wet).connect(output);

    this.chord = 0;
    this.nextChord = 0;
    this.nextPhrase = 0;
    this.flutePosition = 3;
    this.strings = new Map();
  }

  /** Schedules everything that starts before `time`. */
  playUntil(time) {
    const now = this.ctx.currentTime;
    if (this.nextChord < now - 1) {
      // first run, or the music was off for a while
      this.nextChord = now + 0.3;
      this.nextPhrase = now + CHORD_SECONDS;
    }
    while (this.nextChord < time) {
      const notes = CHORDS[ORDER[this.chord++ % ORDER.length]];
      notes.forEach((note, i) => this.pad(pitch(note), this.nextChord + i * 0.35, i ? 0.03 : 0.042));
      this.rubab(notes, this.nextChord);
      this.nextChord += CHORD_SECONDS;
    }
    while (this.nextPhrase < time) this.nextPhrase = this.flutePhrase(this.nextPhrase) + random(5, 12);
  }

  /** Two slightly detuned voices that swell and overlap with the next chord. */
  pad(frequency, start, volume) {
    const { ctx } = this;
    const length = CHORD_SECONDS + 4;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0, start);
    gain.gain.linearRampToValueAtTime(volume, start + 3.5);
    gain.gain.setValueAtTime(volume, start + length - 5);
    gain.gain.linearRampToValueAtTime(0, start + length);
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
      voice.stop(start + length + 0.1);
    }
  }

  /** Three to five notes that move by small steps. Returns the time the phrase ends. */
  flutePhrase(start) {
    const count = 3 + Math.floor(Math.random() * 3);
    let time = start;
    for (let i = 0; i < count; i++) {
      const step = Math.round(random(-1.6, 1.6));
      this.flutePosition = Math.min(FLUTE_NOTES.length - 1, Math.max(0, this.flutePosition + step));
      const length = i === count - 1 ? random(2.6, 3.8) : random(1, 1.9);
      this.flute(pitch(FLUTE_NOTES[this.flutePosition]), time, length);
      time += length * 0.92;
    }
    return time;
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

  /** A few quiet plucked notes from the chord. */
  rubab(notes, start) {
    for (let time = 1; time < CHORD_SECONDS - 1; time += random(1.6, 3)) {
      const note = notes[1 + Math.floor(Math.random() * 3)];
      this.pluck(pitch(note + 12), start + time, random(0.07, 0.12));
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
