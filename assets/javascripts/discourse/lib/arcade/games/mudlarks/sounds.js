import { i18n } from "discourse-i18n";
import { asset } from "../../asset.js";
import SoundSet from "../../sound-set.js";

// Everything that can be heard, apart from the music and the voices. The
// numbers are how many recordings there are.
export const SOUNDS = new SoundSet("mudlarks", {
  engine: 1,
  nitro: 2,
  hop: 2,
  land: 3,
  bump: 3,
  wall: 3,
  shunt: 4,
  skid: 3,
  splash: 2,
  squelch: 2,
  cash: 2,
  bottle: 1,
  light: 1,
  go: 1,
  lap: 1,
  cheer: 2,
  flag: 1,
  lost: 1,
  buy: 1,
  refuse: 1,
  move: 1,
});

// What the commentator and the mechanic say, and how many lines there are for
// each moment. The words are in client.en.yml.
export const LINES = {
  go: 3,
  last_lap: 3,
  lead: 3,
  fallen: 2,
  crash: 3,
  flight: 2,
  first: 3,
  second: 2,
  third: 2,
  last: 2,
  garage: 3,
  bought: 2,
  poor: 2,
  season: 1,
  over: 2,
};
const TRACKS = 8;

const address = (name) => asset(`audio/mudlarks-voices/${name}.mp3`);

export function prepareVoices(sound) {
  const names = Object.entries(LINES).flatMap(([name, count]) =>
    Array.from({ length: count }, (_, take) => `${name}-${take}`)
  );
  const tracks = Array.from({ length: TRACKS }, (_, i) => `track-${i + 1}`);
  sound?.prepare?.([...names, ...tracks].map(address));
}

// Says something, and returns the words for on the screen.
export function say(sound, name, take = null) {
  const line = take ?? Math.floor(Math.random() * LINES[name]);
  const words = i18n(`arcade.games.mudlarks.ui.says.${name}.${line}`);
  sound?.speak?.(words, address(`${name}-${line}`));
  return words;
}
