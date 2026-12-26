import { asset } from "../../asset.js";

// Everything that can be heard, apart from the music. All of it is original,
// see the README.
const NAMES = [
  // Weapons.
  "gun",
  "gun_big",
  "drone",
  "laser",
  "cannon",
  "flame",
  "missile",
  "rocket",
  "mine_drop",
  "mine_blast",
  "ball",
  "blade",
  "zap",
  "taste",
  "wave_gun",
  "ricochet",
  "acid",
  "arc",
  "claw",
  "cluster",
  "cluster_blast",
  "pod",
  "rail",
  "vortex",
  // What they hit.
  "hit",
  "clang",
  "weak",
  "wall",
  "crumble",
  "boom_small",
  "boom",
  "boom_big",
  // Creatures.
  "spit",
  "screech",
  "chitter",
  "hiss",
  "hatch",
  "lash",
  "die_small",
  "die_big",
  // Guardians.
  "warning",
  "roar",
  "eye_opens",
  "eye_shuts",
  "big_shot",
  "charge",
  "guardian_dies",
  // The ship.
  "arrive",
  "hurt",
  "scrape",
  "alarm",
  "lost",
  "dive",
  "surface",
  "shield_up",
  "shield_hit",
  // Finds, and the shop.
  "crystal",
  "more",
  "heart",
  "weapon",
  "find",
  "spare",
  "wave",
  "shop",
  "move",
  "buy",
  "sell",
  "refuse",
  "cleared",
];

// How a wave announces itself.
const ARRIVALS = {
  saucers: { name: "chitter" },
  flank: { name: "chitter", rate: 1.2 },
  rays: { name: "hiss", rate: 1.25, volume: 0.6 },
  swarm: { name: "hiss", rate: 0.8 },
  stingers: { name: "screech" },
  fighters: { name: "screech", rate: 0.75 },
  pincer: { name: "chitter", rate: 1.35 },
  escort: { name: "screech", rate: 0.85 },
  worms: { name: "hiss", rate: 0.5 },
  worm: { name: "hiss", rate: 0.6 },
  carrier: { name: "chitter", rate: 0.6, volume: 0.7 },
};

// What is heard when something is found: guns click into place.
const FINDS = {
  patch: "heart",
  repair: "heart",
  plating: "heart",
  spare: "spare",
  taster: "taste",
  engine: "find",
  magnet: "find",
  lure: "find",
  drag: "find",
  shield: "shield_up",
  nanites: "heart",
  thorns: "heart",
  zap: "find",
  dive: "find",
};

export const SOUNDS = Object.fromEntries(
  NAMES.map((name) => [name, asset(`audio/breakers/${name}.mp3`)])
);

export function arrivalOf(kind) {
  return ARRIVALS[kind];
}

export function soundOfFind(key) {
  return FINDS[key] ?? "weapon";
}
