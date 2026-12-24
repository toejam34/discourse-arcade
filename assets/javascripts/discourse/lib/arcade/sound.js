// Small synthesised sounds, so games need no audio files.
export default class Sound {
  #context = null;
  #noise = null;

  constructor({ muted = false } = {}) {
    this.muted = muted;
  }

  // Browsers only allow sound after a click or key press, so call this then.
  unlock() {
    if (this.muted) {
      return;
    }

    try {
      this.#context ??= new AudioContext();
      this.#context.resume().catch(() => {});
    } catch {
      this.#context = null;
    }
  }

  setMuted(muted) {
    this.muted = muted;
    this.unlock();
  }

  tone({ from, to = from, seconds = 0.1, type = "square", volume = 0.08 }) {
    const context = this.#ready();
    if (!context) {
      return;
    }

    const now = context.currentTime;
    const oscillator = context.createOscillator();
    oscillator.type = type;
    oscillator.frequency.setValueAtTime(from, now);
    oscillator.frequency.exponentialRampToValueAtTime(to, now + seconds);
    oscillator.connect(this.#fade(context, volume, seconds));
    oscillator.start(now);
    oscillator.stop(now + seconds);
  }

  noise({ seconds = 0.3, frequency = 800, volume = 0.15 }) {
    const context = this.#ready();
    if (!context) {
      return;
    }

    const source = context.createBufferSource();
    source.buffer = this.#noiseBuffer(context);
    source.loop = true;

    const filter = context.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = frequency;

    source.connect(filter);
    filter.connect(this.#fade(context, volume, seconds));
    source.start();
    source.stop(context.currentTime + seconds);
  }

  destroy() {
    this.#context?.close().catch(() => {});
    this.#context = null;
  }

  #ready() {
    return !this.muted && this.#context?.state === "running"
      ? this.#context
      : null;
  }

  #fade(context, volume, seconds) {
    const gain = context.createGain();
    gain.gain.setValueAtTime(volume, context.currentTime);
    gain.gain.exponentialRampToValueAtTime(
      0.0001,
      context.currentTime + seconds
    );
    gain.connect(context.destination);
    return gain;
  }

  #noiseBuffer(context) {
    if (!this.#noise) {
      this.#noise = context.createBuffer(
        1,
        context.sampleRate,
        context.sampleRate
      );
      const samples = this.#noise.getChannelData(0);
      for (let i = 0; i < samples.length; i++) {
        samples[i] = Math.random() * 2 - 1;
      }
    }
    return this.#noise;
  }
}
