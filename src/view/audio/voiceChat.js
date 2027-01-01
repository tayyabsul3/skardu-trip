// Talking to friends: Microphone turns your voice into small Opus packets, Speaker plays the packets of friends
import workletUrl from './micWorklet.js?url';

const BITRATE = 20000;
const PIECE = 40000; // microseconds in one packet
const QUIETEST = 0.006; // never send anything softer than this
const OVER_NOISE = 2.6; // speech is this many times louder than the room
const HOLD = 12; // packets still sent after you stop, so word endings are not cut
const LEAD = 0.08; // seconds of voice kept ready, against an uneven connection
const LATEST = 0.6; // further behind than this and packets are skipped to catch up
const RATE = 48000; // Opus always plays at this rate
const PHONE = { low: 420, high: 2900, volume: 0.62 }; // what a phone lets through

export const canTalk = () =>
  !!navigator.mediaDevices?.getUserMedia && 'AudioEncoder' in window && 'AudioWorkletNode' in window;
export const canListen = () => 'AudioDecoder' in window;

const loudness = (samples) => Math.sqrt(samples.reduce((sum, v) => sum + v * v, 0) / samples.length);

export class Microphone {
  /** onPacket(bytes), onEnd(): the microphone was unplugged or stopped working. */
  constructor(onPacket, onEnd) {
    Object.assign(this, { onPacket, onEnd, noise: 0.003, hold: 0, time: 0, talking: false });
  }

  /** Asks for the microphone. Throws when it is refused or missing. */
  async start() {
    this.stream = await navigator.mediaDevices.getUserMedia({
      audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true, channelCount: 1 },
    });
    try {
      for (const track of this.stream.getTracks()) track.onended = () => this.fail();
      const context = (this.context = new AudioContext());
      await context.audioWorklet.addModule(workletUrl);
      this.encoder = new AudioEncoder({
        output: (chunk) => {
          const bytes = new Uint8Array(chunk.byteLength);
          chunk.copyTo(bytes);
          this.onPacket(bytes);
        },
        error: () => this.fail(),
      });
      this.encoder.configure({
        codec: 'opus',
        sampleRate: context.sampleRate,
        numberOfChannels: 1,
        bitrate: BITRATE,
        opus: { frameDuration: PIECE },
      });
      const worklet = new AudioWorkletNode(context, 'mic', {
        numberOfOutputs: 0,
        channelCount: 1,
        channelCountMode: 'explicit',
      });
      worklet.port.onmessage = ({ data }) => this.hear(data);
      context.createMediaStreamSource(this.stream).connect(worklet);
      await context.resume();
    } catch (error) {
      this.stop();
      throw error;
    }
  }

  /** Only speech is sent: silence would cost data and carry the noise of every room. */
  hear(samples) {
    if (this.encoder?.state !== 'configured') return;
    const level = loudness(samples);
    // the noise floor falls quickly and rises slowly, so talking does not count as noise
    this.noise += (level - this.noise) * (level < this.noise ? 0.3 : 0.006);
    if (level > Math.max(QUIETEST, this.noise * OVER_NOISE)) this.hold = HOLD;
    else if (this.hold > 0) this.hold--;
    this.talking = this.hold > 0;
    const before = this.last;
    this.last = samples;
    if (!this.talking) {
      this.sending = false;
      return;
    }
    if (!this.sending && before) this.encode(before); // the soft start of the first word
    this.sending = true;
    this.encode(samples);
  }

  encode(data) {
    const { sampleRate } = this.context;
    const sound = new AudioData({
      ...{ format: 'f32-planar', sampleRate, numberOfFrames: data.length, numberOfChannels: 1 },
      ...{ timestamp: this.time, data },
    });
    this.time += PIECE;
    this.encoder.encode(sound);
    sound.close();
  }

  fail() {
    if (this.stopped) return;
    this.stop();
    this.onEnd();
  }

  stop() {
    this.stopped = true;
    this.talking = false;
    this.stream?.getTracks().forEach((track) => track.stop());
    if (this.encoder && this.encoder.state !== 'closed') this.encoder.close();
    this.encoder = null;
    this.context?.close();
  }
}

export class Speaker {
  constructor() {
    this.lines = new Map(); // seat in the room -> { decoder, next }
    this.volume = 1;
  }

  setVolume(volume) {
    this.volume = volume;
    if (this.gain) this.gain.gain.value = volume;
  }

  /** Browsers only allow sound after a click or key press. */
  wake() {
    if (!this.context) {
      this.context = new AudioContext({ sampleRate: RATE });
      const limiter = this.context.createDynamicsCompressor();
      limiter.connect(this.context.destination);
      this.gain = this.context.createGain();
      this.gain.gain.value = this.volume;
      this.gain.connect(limiter);
    }
    if (this.context.state !== 'running') this.context.resume();
  }

  play(seat, bytes) {
    if (!canListen()) return;
    this.wake();
    let line = this.lines.get(seat);
    if (!line || line.decoder.state === 'closed') this.lines.set(seat, (line = this.open()));
    line.decoder.decode(new EncodedAudioChunk({ type: 'key', timestamp: (line.time += PIECE), data: bytes }));
  }

  open() {
    const line = { next: 0, time: 0, ...this.wires() };
    line.decoder = new AudioDecoder({
      output: (sound) => this.schedule(line, sound),
      error: () => {}, // a closed decoder is replaced with the next packet
    });
    line.decoder.configure({ codec: 'opus', sampleRate: RATE, numberOfChannels: 1 });
    return line;
  }

  /** Two ways to your ear: through the air, from the side they are on, or over the phone. */
  wires() {
    const { context } = this;
    const input = context.createGain();
    const air = context.createGain();
    const pan = context.createStereoPanner();
    input.connect(air).connect(pan).connect(this.gain);
    const low = context.createBiquadFilter();
    Object.assign(low, { type: 'highpass' }).frequency.value = PHONE.low;
    const high = context.createBiquadFilter();
    Object.assign(high, { type: 'lowpass' }).frequency.value = PHONE.high;
    const phone = context.createGain();
    phone.gain.value = 0;
    input.connect(low).connect(high).connect(phone).connect(this.gain);
    return { input, air, pan, phone };
  }

  /** near: 1 right beside you, 0 out of earshot. side: -1 left to 1 right. byPhone: call those who are too far. */
  place(seat, near, side, byPhone) {
    const line = this.lines.get(seat);
    if (!line) return;
    const time = this.context.currentTime;
    line.air.gain.setTargetAtTime(near, time, 0.12);
    line.pan.pan.setTargetAtTime(side, time, 0.12);
    line.phone.gain.setTargetAtTime(byPhone ? (1 - near) * PHONE.volume : 0, time, 0.12);
  }

  schedule(line, sound) {
    const { context } = this;
    const now = context.currentTime;
    if (line.next > now + LATEST || context.state !== 'running') return sound.close();
    const buffer = context.createBuffer(1, sound.numberOfFrames, sound.sampleRate);
    sound.copyTo(buffer.getChannelData(0), { planeIndex: 0, format: 'f32-planar' });
    sound.close();
    if (line.next < now + 0.01) line.next = now + LEAD;
    const source = context.createBufferSource();
    source.buffer = buffer;
    source.connect(line.input);
    source.start(line.next);
    line.next += buffer.duration;
  }

  /** Someone left: the next friend on this seat starts fresh. */
  close(seat) {
    const line = this.lines.get(seat);
    if (line && line.decoder.state !== 'closed') line.decoder.close();
    line?.input.disconnect();
    this.lines.delete(seat);
  }

  closeAll() {
    for (const seat of [...this.lines.keys()]) this.close(seat);
  }
}
