import getURL from "discourse/lib/get-url";
import I18n from "discourse-i18n";
import Effects from "./effects.js";
import Music, { noiseBuffer } from "./music.js";
import Playlist from "./playlist.js";
import Recording from "./recording.js";

const LOOK_AHEAD = 0.3;
const CHECK_EVERY = 100;

// Sound effects are synthesised. Speech and soundtracks may be recordings.
export default class Sound {
  #context = null;
  #noise = null;
  #effects = null;
  #music = null;
  #timer = null;
  #hasSpoken = false;
  #recordings = new Map();
  #voice = null;
  #wanted = null;
  #next = null;
  #tracksPlayed = Math.floor(Math.random() * 100);

  constructor({ muted = false, musicOn = true } = {}) {
    this.muted = muted;
    this.musicOn = musicOn;
    this.song = null;
  }

  get hasMusic() {
    return !!this.song && this.musicOn;
  }

  get #mixer() {
    if (this.#context) {
      this.#effects ??= new Effects(this.#context, (address) =>
        this.#load(address)
      );
    }
    return this.#effects;
  }

  // The name of the track that is playing, if it has one.
  get trackName() {
    return this.#music?.track?.name ?? null;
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
    if (muted) {
      this.hush();
      this.#effects?.stop();
    }
    this.unlock();
    this.#syncMusic();
  }

  setMusicOn(musicOn) {
    this.musicOn = musicOn;
    this.#syncMusic();
  }

  // Loops a song until it is replaced, or stopped with null. Playing the same
  // song again carries on where it stopped.
  playSong(song, { anew = false } = {}) {
    this.song = song;
    if (anew) {
      this.#music?.stop();
      this.#music = null;
    }
    this.#syncMusic();
  }

  nextTrack() {
    if (this.hasMusic) {
      this.#music?.skip?.();
    }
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

  // Fetches short sounds ahead of time.
  prepareEffects(addresses) {
    addresses.forEach((address) => this.#mixer?.prepare(address));
  }

  // Plays a short recorded sound. See Effects for the options.
  effect(address, options) {
    if (this.#ready()) {
      this.#mixer.play(address, options);
    }
  }

  // Keeps a recorded sound going for as long as it is asked for. See Effects.
  hum(address, options) {
    if (this.#ready()) {
      this.#mixer.hum(address, options);
    }
  }

  // Turns the music down for a moment.
  duck(seconds) {
    this.#music?.duck?.(seconds);
  }

  // Says something aloud. The recordings are in English, so in any other
  // language the browser's own voice reads the translated words. Not every
  // browser has one, so games must show the same words on screen.
  //
  // It interrupts whoever is speaking, unless it has to come after that.
  speak(words, recording = null, { after = false } = {}) {
    if (this.muted) {
      return;
    }
    if (after && this.#wanted) {
      this.#next = [words, recording];
      return;
    }
    if (!after) {
      this.hush();
    }

    if (recording && I18n.currentLocale().startsWith("en")) {
      this.#playRecording(recording);
      return;
    }

    const speech = window.speechSynthesis;
    if (!speech) {
      return;
    }
    const line = new SpeechSynthesisUtterance(words);
    line.lang = I18n.currentBcp47Locale;
    line.pitch = 0.6;
    line.rate = 0.95;
    speech.speak(line);
    this.#hasSpoken = true;
  }

  // Downloads recordings ahead of time, so that they play without a delay.
  prepare(recordings) {
    recordings.forEach((recording) => this.#load(recording).catch(() => {}));
  }

  // The newest message matters most, so it interrupts older ones.
  hush() {
    this.#voice?.stop();
    this.#voice = null;
    this.#wanted = null;
    this.#next = null;
    if (this.#hasSpoken) {
      window.speechSynthesis.cancel();
      this.#hasSpoken = false;
    }
  }

  destroy() {
    this.hush();
    this.playSong(null);
    this.#context?.close().catch(() => {});
    this.#context = null;
    this.#effects = null;
  }

  #load(recording) {
    if (!this.#recordings.has(recording)) {
      const loading = fetch(getURL(recording))
        .then((response) => {
          if (!response.ok) {
            throw new Error(`${recording}: ${response.status}`);
          }
          return response.arrayBuffer();
        })
        .catch((error) => {
          // Try again next time.
          this.#recordings.delete(recording);
          throw error;
        });
      this.#recordings.set(recording, loading);
    }
    return this.#recordings.get(recording);
  }

  async #playRecording(recording) {
    this.#wanted = recording;
    try {
      const data = await this.#load(recording);
      // Decoding uses up the data it is given.
      const buffer = await this.#ready()?.decodeAudioData(data.slice(0));
      const context = this.#ready();
      if (this.#wanted !== recording) {
        return;
      }
      if (!buffer || !context) {
        this.hush();
        return;
      }
      const voice = context.createBufferSource();
      voice.buffer = buffer;
      voice.connect(context.destination);
      voice.onended = () => {
        if (this.#voice === voice) {
          const next = this.#next;
          this.hush();
          if (next) {
            this.speak(...next);
          }
        }
      };
      voice.start();
      this.#voice = voice;
      this.#music?.duck?.(buffer.duration);
    } catch (error) {
      if (this.#wanted === recording) {
        this.hush();
      }
      // eslint-disable-next-line no-console
      console.warn("Arcade could not play a recording", error);
    }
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
      const load = (url) => this.#load(url);
      this.#music = this.song.tracks
        ? new Playlist(context, this.song, load, this.#tracksPlayed++)
        : this.song.recording
          ? new Recording(context, this.song, load)
          : new Music(context, this.song, this.#noiseBuffer(context));
    }
    this.#music.start();
    const schedule = () =>
      this.#music.scheduleUntil(context.currentTime + LOOK_AHEAD);
    schedule();
    this.#timer = setInterval(schedule, CHECK_EVERY);
  }
}
