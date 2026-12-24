import Music, { noiseBuffer } from "./music.js";

const LOOK_AHEAD = 0.3;
const CHECK_EVERY = 100;

// Small synthesised sounds, so games need no audio files.
export default class Sound {
  #context = null;
  #noise = null;
  #music = null;
  #timer = null;

  constructor({ muted = false, musicOn = true } = {}) {
    this.muted = muted;
    this.musicOn = musicOn;
    this.song = null;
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
    this.#syncMusic();
  }

  setMusicOn(musicOn) {
    this.musicOn = musicOn;
    this.#syncMusic();
  }

  // Loops a song until it is replaced, or stopped with null. Playing the same
  // song again carries on where it stopped.
  playSong(song) {
    this.song = song;
    this.#syncMusic();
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
    this.playSong(null);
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
    return (this.#noise ??= noiseBuffer(context));
  }

  #syncMusic() {
    clearInterval(this.#timer);
    this.#music?.stop();

    const context = this.#context;
    if (!context || !this.song || this.muted || !this.musicOn) {
      return;
    }

    if (this.#music?.song !== this.song) {
      this.#music = new Music(context, this.song, this.#noiseBuffer(context));
    }
    this.#music.start();
    const schedule = () =>
      this.#music.scheduleUntil(context.currentTime + LOOK_AHEAD);
    schedule();
    this.#timer = setInterval(schedule, CHECK_EVERY);
  }
}
