const STEPS = 16;
const SEMITONES = {
  C: 0,
  c: 1,
  D: 2,
  d: 3,
  E: 4,
  F: 5,
  f: 6,
  G: 7,
  g: 8,
  A: 9,
  a: 10,
  B: 11,
};

const VOICES = {
  bass: { type: "sawtooth", volume: 0.2, cutoff: 700, sweep: 2.6, detune: 6 },
  stab: { type: "sawtooth", volume: 0.1, cutoff: 2600, sweep: 1.4, detune: 14 },
  lead: { type: "square", volume: 0.07, cutoff: 3200, sweep: 1.2, detune: 9 },
  arp: { type: "square", volume: 0.022, cutoff: 2400, sweep: 1, detune: 0 },
};

export function frequency(note) {
  const semitone = SEMITONES[note[0]] + (Number(note[1]) + 1) * 12;
  return 440 * 2 ** ((semitone - 69) / 12);
}

// The notes that start in a bar, as { step, note, length } with the length in
// steps.
export function parseNotes(bar) {
  const notes = [];
  for (let step = 0; step < STEPS; step++) {
    const cell = bar.slice(step * 2, step * 2 + 2);
    if (cell === "--") {
      if (notes.length) {
        notes.at(-1).length += 1;
      }
    } else if (cell !== "..") {
      notes.push({ step, note: cell, length: 1 });
    }
  }
  return notes;
}

export function noiseBuffer(context) {
  const buffer = context.createBuffer(
    1,
    context.sampleRate,
    context.sampleRate
  );
  const samples = buffer.getChannelData(0);
  for (let i = 0; i < samples.length; i++) {
    samples[i] = Math.random() * 2 - 1;
  }
  return buffer;
}

// Plays a song from lib/arcade/songs on synthesised instruments, in a loop.
export default class Music {
  #output = null;
  #echo = null;
  #nextAt = 0;

  constructor(context, song, noise = noiseBuffer(context)) {
    this.context = context;
    this.song = song;
    this.noise = noise;
    this.bar = 0;
  }

  get barSeconds() {
    return (60 / this.song.bpm) * 4;
  }

  start() {
    const { context } = this;
    this.#output = context.createGain();
    this.#output.gain.value = 0.55;
    this.#output.connect(context.destination);

    this.#echo = context.createDelay(1);
    this.#echo.delayTime.value = this.barSeconds * (3 / STEPS);
    const feedback = context.createGain();
    feedback.gain.value = 0.32;
    this.#echo.connect(feedback);
    feedback.connect(this.#echo);
    feedback.connect(this.#output);

    this.#nextAt = context.currentTime + 0.05;
  }

  // Cuts off notes that are already waiting to play. Starting again repeats
  // the bar that was interrupted.
  stop() {
    this.#output?.disconnect();
    this.#output = null;
  }

  // Call this regularly. It books every bar that starts before `time`.
  scheduleUntil(time) {
    while (this.#output && this.#nextAt < time) {
      // After a long gap, carry on from now instead of catching up.
      this.#nextAt = Math.max(this.#nextAt, this.context.currentTime);
      this.#playBar(this.song.bars[this.bar], this.#nextAt);
      this.#nextAt += this.barSeconds;
      this.bar = (this.bar + 1) % this.song.bars.length;
    }
  }

  #playBar({ drums, ...voices }, at) {
    const step = this.barSeconds / STEPS;

    Object.entries(drums).forEach(([drum, pattern]) =>
      [...pattern].forEach((hit, index) => {
        if (hit !== ".") {
          this.#drum(drum, at + index * step, hit === "x" ? 1 : 0.45);
        }
      })
    );

    Object.entries(voices).forEach(([voice, notes]) =>
      parseNotes(notes).forEach(({ step: index, note, length }) =>
        this.#note(VOICES[voice], frequency(note), {
          at: at + index * step,
          seconds: length * step * 0.92,
          echo: voice === "lead" || voice === "stab",
        })
      )
    );
  }

  #note(voice, pitch, { at, seconds, echo }) {
    const { context } = this;
    const filter = context.createBiquadFilter();
    filter.type = "lowpass";
    filter.Q.value = 5;
    filter.frequency.setValueAtTime(voice.cutoff * voice.sweep, at);
    filter.frequency.exponentialRampToValueAtTime(voice.cutoff, at + 0.12);

    const gain = context.createGain();
    gain.gain.setValueAtTime(0.0001, at);
    gain.gain.exponentialRampToValueAtTime(voice.volume, at + 0.006);
    gain.gain.setValueAtTime(voice.volume, at + seconds * 0.6);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + seconds);
    filter.connect(gain);
    gain.connect(this.#output);
    if (echo) {
      gain.connect(this.#echo);
    }

    // Two slightly different pitches make a thicker sound.
    const pitches = voice.detune ? [-voice.detune, voice.detune] : [0];
    pitches.forEach((detune) => {
      const oscillator = context.createOscillator();
      oscillator.type = voice.type;
      oscillator.frequency.value = pitch;
      oscillator.detune.value = detune;
      oscillator.connect(filter);
      oscillator.start(at);
      oscillator.stop(at + seconds);
    });
  }

  #drum(drum, at, strength) {
    if (drum === "kick") {
      this.#thump(at, { from: 165, to: 44, seconds: 0.2, volume: strength });
    } else if (drum === "snare") {
      this.#thump(at, {
        from: 240,
        to: 150,
        seconds: 0.09,
        volume: strength * 0.35,
      });
      this.#hiss(at, {
        above: 1400,
        seconds: 0.17,
        volume: strength * 0.42,
      });
    } else {
      this.#hiss(at, {
        above: 7500,
        seconds: 0.045,
        volume: strength * 0.13,
      });
    }
  }

  #thump(at, { from, to, seconds, volume }) {
    const oscillator = this.context.createOscillator();
    oscillator.frequency.setValueAtTime(from, at);
    oscillator.frequency.exponentialRampToValueAtTime(to, at + seconds * 0.6);
    oscillator.connect(this.#fade(at, seconds, volume));
    oscillator.start(at);
    oscillator.stop(at + seconds);
  }

  #hiss(at, { above, seconds, volume }) {
    const source = this.context.createBufferSource();
    source.buffer = this.noise;
    const filter = this.context.createBiquadFilter();
    filter.type = "highpass";
    filter.frequency.value = above;
    source.connect(filter);
    filter.connect(this.#fade(at, seconds, volume));
    source.start(at, Math.random() * 0.7, seconds);
  }

  #fade(at, seconds, volume) {
    const gain = this.context.createGain();
    gain.gain.setValueAtTime(volume, at);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + seconds);
    gain.connect(this.#output);
    return gain;
  }
}
