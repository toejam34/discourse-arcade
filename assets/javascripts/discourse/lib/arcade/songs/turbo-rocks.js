// Drum and bass in the spirit of the early nineties: 80 bars at 168 beats per
// minute. An original piece; see the README for how it was made. The file has
// a little extra on both ends, so that the loop has no gap.
const BARS = 80;
const BEATS_PER_MINUTE = 168;
const LEAD_IN = 0.25;

export const TURBO_ROCKS_SONG = {
  recording: "/plugins/discourse-arcade/audio/turbo-rocks/soundtrack.mp3",
  loopStart: LEAD_IN,
  loopEnd: LEAD_IN + (BARS * 4 * 60) / BEATS_PER_MINUTE,
  volume: 0.6,
};
