// What there is to find. Hands pick up the first ones, the second ones are in
// an open pit, and the last ones are under a mine. The names and where they are
// found come from the manual of Mega-Lo-Mania.
export const ELEMENTS = {
  wood: "surface",
  rock: "surface",
  bone: "surface",
  slate: "surface",
  moonlite: "open",
  planetarium: "open",
  bethlium: "open",
  solarium: "open",
  aruldite: "deep",
  herbirite: "deep",
  yeridium: "deep",
  valium: "deep",
  parasite: "deep",
  aquarium: "deep",
  paladium: "deep",
  onion: "deep",
  tedium: "deep",
  moron: "deep",
  meermite: "deep",
  alien: "deep",
};

// How much of them one weapon, defence or shield of each epoch takes. The
// missile takes more than in the original, because one ends a whole sector.
export const NUKE_COST = 12;
const COSTS = {
  weapon: [1.5, 1, 1.5, 2, 4.5, 6, 6, 7.5, NUKE_COST, 8],
  defence: [1.5, 1.5, 1.5, 3, 1.5, 2, 2.5, 3, 5.5, 5],
  shield: Array(10).fill(3),
};

// What each design is best made of. If it is made of nothing else, it is
// finished in half the time.
const SUITED = {
  weapon: [
    "wood rock bone",
    "wood solarium aruldite bethlium",
    "slate moonlite planetarium bethlium solarium aruldite",
    "slate moonlite bethlium solarium yeridium herbirite",
    "slate moonlite bethlium yeridium herbirite aquarium paladium",
    "bethlium solarium aruldite onion tedium bone",
    "moron bethlium onion",
    "tedium moonlite aquarium",
    "yeridium solarium aquarium meermite bethlium",
    "aquarium alien meermite moron",
  ],
  defence: [
    "slate moonlite planetarium",
    "rock wood bone slate moonlite planetarium",
    "wood rock bone valium parasite",
    "bethlium solarium aruldite valium parasite",
    "rock wood bone bethlium solarium aruldite aquarium",
    "slate moonlite planetarium valium parasite",
    "planetarium valium tedium",
    "bethlium tedium onion aquarium paladium",
    "rock aquarium paladium meermite",
    "moron alien",
  ],
  shield: [
    "",
    "bone aruldite solarium wood",
    "herbirite yeridium planetarium slate",
    "bone valium yeridium",
    "tedium paladium herbirite aquarium",
    "aquarium aruldite wood",
    "rock herbirite moron",
    "rock yeridium moron moonlite",
    "valium solarium meermite",
    "meermite yeridium alien",
  ],
};

export function isSuited(recipe, kind, level) {
  const best = SUITED[kind][level].split(" ");
  const names = Object.keys(recipe);
  return names.length > 0 && names.every((name) => best.includes(name));
}

const half = (number) => Math.round(number * 2) / 2;

// Makes a design out of one or two of the elements at hand. `pick` takes one of
// a list. `mix` tells if there may be a second element.
export function makeRecipe(names, kind, level, { pick, mix }) {
  const cost = COSTS[kind][level];
  const main = pick(names);
  const others = names.filter((name) => name !== main);
  if (!mix || !others.length) {
    return { [main]: cost };
  }
  const much = Math.max(half(cost * 0.6), 0.5);
  return { [main]: much, [pick(others)]: cost - much };
}

// Amounts come in halves.
export function writeAmount(amount) {
  const whole = Math.floor(amount);
  return `${whole || ""}${amount > whole ? "½" : ""}`;
}
