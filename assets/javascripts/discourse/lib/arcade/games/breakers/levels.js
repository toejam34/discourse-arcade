// The levels of Breakers: five places, each made up anew for every game from
// blocks of 80 by 80. Rows are counted from the start of the level.
export const LEVELS = 5;
export const CELL = 80;
// The number of rows in each half of a level. A guardian waits at the end of
// both, where it is empty enough to fight.
const HALF = 156;
// Nothing stands in the way at the start of a half. The guardian of the half
// before it is fought there.
const CLEAR_ROWS = 10;
const OPEN_ROWS = 12;
export const HALFWAY = HALF + OPEN_ROWS;
export const LEVEL_ROWS = HALFWAY * 2;
// There are eight looks for a block. The two after those break when shot.
const LOOKS = 8;
const BREAKABLE_HEALTH = 3;
// A lost ship goes back to the last of these it passed: six in every level.
const RESTARTS = [0, 58, 108];
// Something to pick up drifts by every so many rows.
const CARRIER_ROWS = 17;

// What can come at the player on each level. Later levels add to the list.
const FOES = [
  ["saucers", "rays", "saucers", "carrier", "stingers", "turrets", "flank"],
  ["rays", "spores", "worm", "swarm", "stingers", "turrets", "lashers"],
  ["worm", "spores", "fighters", "flank", "saucers", "turrets", "lashers"],
  ["fighters", "rays", "stingers", "swarm", "spores", "worm", "lashers"],
  ["fighters", "worm", "stingers", "flank", "swarm", "rays", "turrets", "lashers"],
];

// The passages every level is put together from, one after the other.
const PASSAGES = [
  ["open", "canyon", "canyon", "islands", "fork"],
  ["canyon", "fork", "slalom", "islands", "barriers"],
  ["canyon", "slalom", "narrows", "fork", "barriers"],
  ["islands", "barriers", "fork", "narrows", "slalom"],
  ["narrows", "slalom", "fork", "barriers", "canyon"],
];
const PASSAGE_ROWS = 20;

export function restartBefore(row) {
  const half = row >= HALFWAY ? HALFWAY : 0;
  return (
    half + RESTARTS.filter((restart) => half + restart <= row).at(-1)
  );
}

function block(random) {
  return { kind: Math.floor(random() * LOOKS) };
}

function breakable(look) {
  return { kind: LOOKS + (look % 2), health: BREAKABLE_HEALTH };
}

// What stands between the two walls, for each kind of passage. `at` counts the
// rows of the passage. They return the first column, the number of columns,
// and if those break.
const MIDDLES = {
  open: () => null,
  canyon: ({ at, free, random }) =>
    at % 6 === 3 && free >= 7
      ? {
          from: 2 + Math.floor(random() * (free - 5)),
          size: 1 + Math.floor(random() * 2),
          breaks: random() < 0.4,
        }
      : null,
  islands: ({ at, free, random, side }) =>
    at % 4 < 2
      ? {
          from:
            (Math.floor(at / 4) + side) % 2
              ? 2
              : Math.max(free - 5 - Math.floor(random() * 2), 2),
          size: 2,
        }
      : null,
  // Two ways past a ridge. One of them is closed by something that breaks.
  fork: ({ at, free, side }) => {
    if (at < 4 || at > 16) {
      return null;
    }
    const size = at === 4 || at === 16 ? 1 : 2;
    const from = Math.floor((free - size) / 2);
    return at === 11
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
    if (at % 5 !== 2) {
      return null;
    }
    const size = free - 4;
    return { from: (Math.floor(at / 5) + side) % 2 ? 0 : 4, size };
  },
  narrows: () => null,
  barriers: ({ at, free }) =>
    at % 7 === 3 ? { from: 0, size: free, breaks: true } : null,
};

// Walls grow and shrink by a block at a time, so that nothing is a dead end.
function walk(width, { passage, columns, random }) {
  const [least, most] = {
    open: [0, 1],
    narrows: [3, Math.floor((columns - 5) / 2)],
  }[passage] ?? [0, 2];
  const step = random() < 0.4 ? (random() < 0.5 ? -1 : 1) : 0;
  const wanted = Math.min(Math.max(width + step, least), most);
  return width + Math.sign(wanted - width);
}

export function makeLevel(number, random, columns) {
  const level = number % LEVELS;
  const rows = [];
  const waves = [];
  let left = 1;
  let right = 1;
  let passage = "open";
  let started = 0;
  let side = 0;
  const wave = number < 1 ? 5 : number < LEVELS ? 4 : 3;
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
      const next = PASSAGES[level].filter((name) => name !== before);
      passage = next[Math.floor(random() * next.length)];
      side = random() < 0.5 ? 1 : 0;
      started = index;
    }
    left = walk(left, { passage, columns, random });
    right = walk(right, { passage, columns, random });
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
      waves.push({ row: index, kind });
    }
    if (along % CARRIER_ROWS === 0) {
      waves.push({ row: index, kind: "carrier" });
    }
  }
  return { rows, waves };
}
