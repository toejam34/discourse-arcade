// The levels of Breakers: five places, each made up anew for every game from
// blocks of 80 by 80. Rows are counted from the start of the level.
export const LEVELS = 5;
export const CELL = 80;
// The number of rows in each half of a level. A guardian waits at the end of
// both, where it is empty enough to fight.
const HALF = 200;
// Nothing stands in the way at the start of a half. The guardian of the half
// before it is fought there.
const CLEAR_ROWS = 14;
const OPEN_ROWS = 16;
export const HALFWAY = HALF + OPEN_ROWS;
export const LEVEL_ROWS = HALFWAY * 2;
// There are eight looks for a block. The two after those break when shot.
const LOOKS = 8;
const BREAKABLE_HEALTH = 3;
// A lost ship goes back to the last of these it passed: six in every level.
const RESTARTS = [0, 74, 138];
// Something to pick up drifts by every so many rows.
const CARRIER_ROWS = 24;

// What can come at the player on each level. Later levels add to the list.
const FOES = [
  ["saucers", "rays", "saucers", "stingers", "turrets", "flank", "swarm"],
  [
    "rays",
    "spores",
    "worm",
    "swarm",
    "stingers",
    "turrets",
    "escort",
    "pincer",
  ],
  [
    "worm",
    "spores",
    "fighters",
    "pincer",
    "saucers",
    "turrets",
    "lashers",
    "escort",
  ],
  [
    "fighters",
    "rays",
    "stingers",
    "swarm",
    "spores",
    "worm",
    "lashers",
    "escort",
    "pincer",
  ],
  [
    "fighters",
    "worms",
    "stingers",
    "pincer",
    "swarm",
    "rays",
    "turrets",
    "lashers",
    "escort",
  ],
];
// These need something to sit on. Without it, one of the others comes instead.
const ON_WALLS = { turrets: "saucers", lashers: "stingers" };

// The passages every level is put together from, one after the other. Most of
// it is open space.
const PASSAGES = [
  ["open", "open", "coast", "rocks"],
  ["open", "open", "coast", "rocks", "islands", "barrier"],
  ["open", "open", "coast", "rocks", "canyon", "fork", "barrier"],
  ["open", "open", "coast", "rocks", "islands", "slalom", "fork"],
  ["open", "open", "coast", "rocks", "canyon", "barrier", "fork"],
];
const PASSAGE_ROWS = 20;

export function restartBefore(row) {
  const half = row >= HALFWAY ? HALFWAY : 0;
  return half + RESTARTS.filter((restart) => half + restart <= row).at(-1);
}

function block(random) {
  return { kind: Math.floor(random() * LOOKS) };
}

function breakable(look) {
  return { kind: LOOKS + (look % 2), health: BREAKABLE_HEALTH };
}

function isSolid(cell) {
  return !!cell && cell.health === undefined;
}

// What stands between the two walls, for each kind of passage. `at` counts the
// rows of the passage. They return the first column, the number of columns,
// and if those break.
const MIDDLES = {
  open: () => null,
  coast: () => null,
  // Small lumps that drift about on their own.
  rocks: ({ at, free, random }) =>
    at % 5 === 2
      ? {
          from: 2 + Math.floor(random() * (free - 5)),
          size: 1 + Math.floor(random() * 2),
          breaks: random() < 0.25,
        }
      : null,
  canyon: ({ at, free, random }) =>
    at % 9 === 4 && free >= 7
      ? {
          from: 2 + Math.floor(random() * (free - 5)),
          size: 1 + Math.floor(random() * 2),
          breaks: random() < 0.4,
        }
      : null,
  islands: ({ at, free, random, side }) =>
    at % 7 < 2
      ? {
          from:
            (Math.floor(at / 7) + side) % 2
              ? 2
              : Math.max(free - 5 - Math.floor(random() * 2), 2),
          size: 2,
        }
      : null,
  // Two ways past a ridge. One of them is closed by something that breaks.
  fork: ({ at, free, side }) => {
    if (at < 5 || at > 13) {
      return null;
    }
    const size = at === 5 || at === 13 ? 1 : 2;
    const from = Math.floor((free - size) / 2);
    return at === 9
      ? {
          from: side ? 0 : from,
          size: side ? from + size : free - from,
          breaks: true,
          solid: { from, size },
        }
      : { from, size };
  },
  // Bars from the left and the right in turn.
  slalom: ({ at, free, side }) => {
    if (at % 8 !== 3) {
      return null;
    }
    const size = Math.floor(free / 2);
    return { from: (Math.floor(at / 8) + side) % 2 ? 0 : free - size, size };
  },
  barrier: ({ at, free }) =>
    at === 10 ? { from: 0, size: free, breaks: true } : null,
};

// How far the walls at the sides stick out, at least and at most. A coast has
// one only on one side.
const SIDES = {
  coast: [1, 3],
  canyon: [1, 2],
  slalom: [0, 1],
  barrier: [0, 1],
};
const NO_SIDES = [0, 0];

// Walls grow and shrink by a block at a time, so that nothing is a dead end.
function walk(width, [least, most], random) {
  const step = random() < 0.4 ? (random() < 0.5 ? -1 : 1) : 0;
  const wanted = Math.min(Math.max(width + step, least), most);
  return width + Math.sign(wanted - width);
}

export function makeLevel(number, random, columns) {
  const level = number % LEVELS;
  const rows = [];
  const waves = [];
  let left = 0;
  let right = 0;
  let passage = "open";
  let started = 0;
  let side = 0;
  const wave = [7, 4, 4, 5, 3][Math.min(number, 4)];
  for (let index = 0; index < LEVEL_ROWS; index++) {
    const row = Array(columns).fill(null);
    rows.push(row);
    const along = index % HALFWAY;
    // Room to arrive in, and to fight a guardian in.
    if (along < CLEAR_ROWS || along >= HALF) {
      continue;
    }

    const at = (along - CLEAR_ROWS) % PASSAGE_ROWS;
    if (at === 0) {
      const before = passage;
      const next = PASSAGES[level].filter(
        (name) => name === "open" || name !== before
      );
      passage = next[Math.floor(random() * next.length)];
      side = random() < 0.5 ? 1 : 0;
      started = index;
    }
    const sides = SIDES[passage] ?? NO_SIDES;
    const oneSided = passage === "coast";
    left = walk(left, oneSided && side ? NO_SIDES : sides, random);
    right = walk(right, oneSided && !side ? NO_SIDES : sides, random);
    for (let column = 0; column < columns; column++) {
      if (column < left || column >= columns - right) {
        row[column] = block(random);
      }
    }

    // Around a lost ship that starts again, it stays empty for a moment.
    const restarts = RESTARTS.some(
      (restart) => along >= restart && along < restart + 7
    );
    const free = columns - left - right;
    const middle = restarts
      ? null
      : MIDDLES[passage]({ at: index - started, free, random, side });
    if (middle) {
      for (let i = middle.from; i < middle.from + middle.size; i++) {
        const { solid } = middle;
        const breaks =
          middle.breaks &&
          !(solid && i >= solid.from && i < solid.from + solid.size);
        row[left + i] = breaks ? breakable(i) : block(random);
      }
    }

    // The creatures come thicker and faster the further you get.
    if (along % wave === 0) {
      const kinds = FOES[level];
      const kind = kinds[Math.floor(random() * kinds.length)];
      const walled =
        kind === "lashers" ? row[0] || row.at(-1) : row.some(isSolid);
      waves.push({
        row: index,
        kind: walled ? kind : (ON_WALLS[kind] ?? kind),
      });
    }
    if (along % CARRIER_ROWS === 0) {
      waves.push({ row: index, kind: "carrier" });
    }
  }
  return { rows, waves };
}
