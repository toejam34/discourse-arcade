// How much of the music is left while someone speaks.
const DUCKED = 0.45;

// A soundtrack that was recorded rather than synthesised. It answers to the
// same calls as Music. The part between loopStart and loopEnd repeats.
export default class Recording {
  #context;
  #load;
  #source = null;
  #gain = null;
  #buffer = null;
  #playing = false;
  #position = 0;
  #startedAt = 0;

  constructor(context, song, load) {
    this.#context = context;
    this.song = song;
    this.#load = load;
  }

  get isReady() {
    return !!this.#buffer;
  }

  // When the loop that is playing now is over, or null if none is.
  get endsAt() {
    if (!this.#source) {
      return null;
    }
    const { loopStart, loopEnd } = this.song;
    const length = loopEnd - loopStart;
    const played = this.#position + this.#context.currentTime - this.#startedAt;
    return (
      this.#startedAt -
      this.#position +
      (Math.floor(Math.max(played, 0) / length) + 1) * length
    );
  }

  // Loads the recording. Returns if that worked.
  async prepare() {
    try {
      this.#buffer ??= await this.#context.decodeAudioData(
        // Decoding uses up the data it is given.
        (await this.#load(this.song.recording)).slice(0)
      );
      return true;
    } catch (error) {
      // eslint-disable-next-line no-console
      console.warn("Arcade could not play a soundtrack", error);
      return false;
    }
  }

  // Plays now, or at a moment of the context's clock.
  async start(at = null) {
    this.#playing = true;
    if (!this.#buffer && !(await this.prepare())) {
      return;
    }

    // It may have been stopped, or started twice, while loading.
    if (!this.#playing || this.#source) {
      return;
    }
    const { loopStart, loopEnd, volume = 0.6 } = this.song;
    this.#gain = this.#context.createGain();
    this.#gain.gain.value = volume;
    this.#gain.connect(this.#context.destination);
    this.#source = this.#context.createBufferSource();
    Object.assign(this.#source, {
      buffer: this.#buffer,
      loop: true,
      loopStart,
      loopEnd,
    });
    this.#source.connect(this.#gain);
    this.#startedAt = at ?? this.#context.currentTime;
    this.#source.start(at ?? 0, loopStart + this.#position);
  }

  // Remembers the position, so starting again carries on from there. With a
  // moment on the context's clock, it stops for good at that moment.
  stop(at = null) {
    this.#playing = false;
    if (!this.#source) {
      return;
    }
    if (at !== null) {
      this.#source.stop(at);
      this.#source = null;
      return;
    }
    const { loopStart, loopEnd } = this.song;
    const played = this.#context.currentTime - this.#startedAt;
    this.#position = (this.#position + played) % (loopEnd - loopStart);
    this.#source.stop();
    this.#gain.disconnect();
    this.#source = null;
  }

  // Makes room for a voice that speaks for so many seconds.
  duck(seconds) {
    const { gain } = this.#gain ?? {};
    if (!this.#source) {
      return;
    }
    const { volume = 0.6 } = this.song;
    const now = this.#context.currentTime;
    gain.cancelScheduledValues(now);
    gain.setTargetAtTime(volume * DUCKED, now, 0.04);
    gain.setTargetAtTime(volume, now + seconds, 0.25);
  }

  // Music plans its notes ahead; a recording needs no planning.
  scheduleUntil() {}
}
