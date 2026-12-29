import { asset } from "./asset.js";

// The short sounds of one game. `takes` says how many recordings there are of
// each: "bang.mp3", "bang-2.mp3" and so on. Something heard over and over then
// never sounds the same twice in a row.
export default class SoundSet {
  // From where on the field a sound comes: -1 is left, 1 is right.
  static side(x, width) {
    return (x / width - 0.5) * 1.5;
  }

  #folder;
  #takes;

  #last = new Map();

  constructor(folder, takes) {
    this.#folder = folder;
    this.#takes = takes;
  }

  // The names of all recordings, without their extension.
  get files() {
    return Object.entries(this.#takes).flatMap(([name, takes]) =>
      Array.from({ length: takes }, (_, take) => this.#file(name, take))
    );
  }

  has(name) {
    return name in this.#takes;
  }

  prepare(sound) {
    sound?.prepareEffects?.(this.files.map((file) => this.#address(file)));
  }

  // See Effects for the options.
  play(sound, name, options) {
    const takes = this.#takes[name];
    let take = Math.floor(Math.random() * takes);
    if (takes > 1 && take === this.#last.get(name)) {
      take = (take + 1) % takes;
    }
    this.#last.set(name, take);
    sound?.effect?.(this.#address(this.#file(name, take)), {
      kind: `${this.#folder}/${name}`,
      ...options,
    });
  }

  // Goes on for as long as it is called. See Effects for the options.
  hum(sound, name, options) {
    sound?.hum?.(this.#address(name), options);
  }

  #file(name, take) {
    return take ? `${name}-${take + 1}` : name;
  }

  #address(file) {
    return asset(`audio/${this.#folder}/${file}.mp3`);
  }
}
