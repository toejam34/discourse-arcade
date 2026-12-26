import { asset } from "../asset.js";

// Drum and bass that was recorded for the arcade: original pieces, see the
// README for how they were made. Every file has a little extra on both ends, so
// that the loop has no gap.
const LEAD_IN = 0.25;
const RATE = 44_100;
const VOLUME = 0.6;

// The soundtracks of a game, from one folder. Each has a name for the player, a
// file, and its length in bars.
export function recordedSongs(folder, tracks, volume = VOLUME) {
  return {
    tracks: tracks.map(({ name, file, bars, bpm }) => {
      // Bars were rounded to whole samples when the music was made.
      const barSeconds = Math.round((RATE * 240) / bpm) / RATE;
      return {
        name,
        recording: asset(`audio/${folder}/${file}.mp3`),
        loopStart: LEAD_IN,
        loopEnd: LEAD_IN + bars * barSeconds,
        volume,
      };
    }),
  };
}
