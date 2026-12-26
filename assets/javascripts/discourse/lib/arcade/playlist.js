import Recording from "./recording.js";

// Several recorded soundtracks, one after the other without a gap. It answers
// to the same calls as Music and Recording. Only the track that plays and the
// next one are kept in memory.
export default class Playlist {
  #context;
  #load;
  #index;
  #current;
  #next;

  constructor(context, song, load, first = 0) {
    this.#context = context;
    this.song = song;
    this.#load = load;
    this.#index = first % song.tracks.length;
    this.#current = this.#recording(this.#index);
    this.#next = this.#recording(this.#index + 1);
  }

  get track() {
    return this.#current.song;
  }

  async start() {
    await this.#current.start();
    this.#next.prepare();
  }

  stop() {
    this.#current.stop();
  }

  duck(seconds) {
    this.#current.duck(seconds);
  }

  // Goes on with the next track at once.
  skip() {
    this.#current.stop();
    this.#advance();
    return this.start();
  }

  // The next track takes over on the last beat of this one. If it hasn't
  // loaded yet, this one starts again.
  scheduleUntil(until) {
    const { endsAt } = this.#current;
    if (endsAt === null || endsAt > until || !this.#next.isReady) {
      return;
    }
    this.#current.stop(endsAt);
    this.#advance();
    this.#current.start(endsAt);
    this.#next.prepare();
  }

  #advance() {
    this.#index += 1;
    this.#current = this.#next;
    this.#next = this.#recording(this.#index + 1);
  }

  #recording(index) {
    const { tracks } = this.song;
    return new Recording(
      this.#context,
      tracks[index % tracks.length],
      this.#load
    );
  }
}
