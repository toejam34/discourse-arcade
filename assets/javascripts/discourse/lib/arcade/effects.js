// Plays short recorded sounds, many at once: each from its own side, and never
// quite the same twice.
const MOST_AT_ONCE = 28;
const MOST_OF_A_KIND = 4;
// Together they go through a limiter, so that a big fight doesn't distort.
const VOLUME = 1.5;
const VARIATION = 0.05;
const SILENCE = 0.004;
// A hum repeats one second of its recording, and stops soon after it was last
// asked for.
const HUM_FROM = 0.2;
const HUM_SECONDS = 1;
const HUM_LASTS = 0.12;

// Some browsers put a short silence before an MP3, which would sound late.
function startOf(buffer) {
  const samples = buffer.getChannelData(0);
  const first = samples.findIndex((sample) => Math.abs(sample) > SILENCE);
  return Math.max(first, 0) / buffer.sampleRate;
}

export default class Effects {
  #context;
  #load;
  #bus = null;
  #buffers = new Map();
  #playing = [];
  #lastAt = new Map();
  #hums = new Map();

  constructor(context, load) {
    this.#context = context;
    this.#load = load;
  }

  get #output() {
    if (!this.#bus) {
      const limiter = this.#context.createDynamicsCompressor();
      Object.entries({
        threshold: -12,
        knee: 8,
        ratio: 8,
        attack: 0.002,
        release: 0.16,
      }).forEach(([name, value]) => (limiter[name].value = value));
      this.#bus = this.#context.createGain();
      this.#bus.gain.value = VOLUME;
      this.#bus.connect(limiter).connect(this.#context.destination);
    }
    return this.#bus;
  }

  // Fetches and unpacks a sound, so that it is ready when it is needed.
  prepare(address) {
    if (!this.#buffers.has(address)) {
      const entry = { buffer: null, start: 0 };
      this.#buffers.set(address, entry);
      this.#load(address)
        // Decoding uses up the data it is given.
        .then((data) => this.#context.decodeAudioData(data.slice(0)))
        .then((buffer) => {
          entry.start = startOf(buffer);
          entry.buffer = buffer;
        })
        // It is tried again the next time it is needed.
        .catch(() => this.#buffers.delete(address));
    }
    return this.#buffers.get(address);
  }

  // `side` goes from -1, left, to 1, right. A sound that comes again within
  // `gap` seconds is left out. Several recordings of the same thing share a
  // `kind`, and count as one sound.
  play(
    address,
    {
      volume = 1,
      rate = 1,
      side = 0,
      delay = 0,
      gap = 0.045,
      kind = address,
    } = {}
  ) {
    const { buffer, start } = this.prepare(address);
    const now = this.#context.currentTime;
    if (!buffer || now - (this.#lastAt.get(kind) ?? -1) < gap) {
      return;
    }
    this.#lastAt.set(kind, now);

    // What comes later was asked for in one go, and has to be heard in full.
    const current = this.#playing.filter((item) => !item.later);
    const alike = current.filter((item) => item.kind === kind);
    if (delay) {
      // Nothing makes way for it.
    } else if (alike.length >= MOST_OF_A_KIND) {
      alike[0].source.stop();
    } else if (current.length >= MOST_AT_ONCE) {
      current[0].source.stop();
    }

    const source = this.#context.createBufferSource();
    source.buffer = buffer;
    source.playbackRate.value =
      rate * (1 + (Math.random() * 2 - 1) * VARIATION);
    const gain = this.#context.createGain();
    gain.gain.value = volume;
    const panner = this.#context.createStereoPanner();
    panner.pan.value = Math.max(-1, Math.min(1, side));
    source.connect(gain).connect(panner).connect(this.#output);

    const item = { kind, source, later: delay > 0 };
    this.#playing.push(item);
    source.onended = () => {
      this.#playing = this.#playing.filter((other) => other !== item);
      panner.disconnect();
    };
    source.start(now + delay, start);
  }

  // A sound that goes on for as long as this is called again and again, like an
  // engine. So it also stops when a game is paused. `key` tells hums with the
  // same recording apart.
  hum(address, { key = address, volume = 1, rate = 1, side = 0 } = {}) {
    const { buffer, start } = this.prepare(address);
    if (!buffer) {
      return;
    }
    const now = this.#context.currentTime;
    if (!this.#hums.has(key)) {
      const source = this.#context.createBufferSource();
      Object.assign(source, {
        buffer,
        loop: true,
        loopStart: start + HUM_FROM,
        loopEnd: start + HUM_FROM + HUM_SECONDS,
      });
      const gain = this.#context.createGain();
      gain.gain.value = 0;
      const panner = this.#context.createStereoPanner();
      source.connect(gain).connect(panner).connect(this.#output);
      source.start(now, start + HUM_FROM);
      this.#hums.set(key, { source, gain: gain.gain, panner });
    }
    const { source, gain, panner } = this.#hums.get(key);
    source.playbackRate.setTargetAtTime(rate, now, 0.04);
    panner.pan.value = Math.max(-1, Math.min(1, side));
    gain.cancelScheduledValues(now);
    gain.setTargetAtTime(volume, now, 0.04);
    gain.setTargetAtTime(0, now + HUM_LASTS, 0.05);
  }

  stop() {
    this.#playing.forEach(({ source }) => source.stop());
    this.#hums.forEach(({ source }) => source.stop());
    this.#hums.clear();
  }
}
