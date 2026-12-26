import SoundSet from "../../sound-set.js";

// Everything that can be heard, apart from the music. All of it is original,
// see the README. The numbers are how many
// recordings there are.
export const SOUNDS = new SoundSet("breakers", {
  // Weapons.
  gun: 3,
  gun_big: 3,
  drone: 1,
  laser: 2,
  cannon: 2,
  flame: 1,
  missile: 2,
  rocket: 1,
  mine_drop: 1,
  mine_blast: 2,
  ball: 3,
  blade: 1,
  zap: 1,
  taste: 1,
  wave_gun: 1,
  ricochet: 1,
  acid: 1,
  arc: 3,
  claw: 1,
  cluster: 1,
  cluster_blast: 2,
  pod: 1,
  rail: 1,
  vortex: 1,
  // What they hit.
  hit: 3,
  clang: 2,
  weak: 1,
  wall: 2,
  crumble: 2,
  boom_small: 4,
  boom: 3,
  boom_big: 2,
  // Creatures.
  spit: 3,
  screech: 2,
  chitter: 2,
  hiss: 2,
  hatch: 1,
  lash: 1,
  die_small: 4,
  die_big: 3,
  // Guardians.
  warning: 1,
  roar: 1,
  eye_opens: 1,
  eye_shuts: 1,
  big_shot: 1,
  charge: 1,
  guardian_dies: 1,
  // The ship.
  arrive: 1,
  hurt: 1,
  scrape: 1,
  alarm: 1,
  lost: 1,
  dive: 1,
  surface: 1,
  shield_up: 1,
  shield_hit: 1,
  // Finds, and the shop.
  crystal: 2,
  more: 1,
  heart: 1,
  weapon: 1,
  find: 1,
  spare: 1,
  wave: 1,
  shop: 1,
  move: 1,
  buy: 1,
  sell: 1,
  refuse: 1,
  cleared: 1,
});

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

export function arrivalOf(kind) {
  return ARRIVALS[kind];
}

export function soundOfFind(key) {
  return FINDS[key] ?? "weapon";
}
