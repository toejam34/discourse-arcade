// The levels of Breakers: five places, each made up anew for every game from
// blocks of 80 by 80. Rows are counted from the start of the level.
export const LEVELS = 5;
export const CELL = 80;
// The number of rows in each half of a level. A guardian waits at the end of
// both, where it is empty enough to fight.
const HALF = 52;
// Nothing stands in the way at the start of a half. The guardian of the half
// before it is fought there.
const CLEAR_ROWS = 9;
const OPEN_ROWS = 12;
export const HALFWAY = HALF + OPEN_ROWS;
export const LEVEL_ROWS = HALFWAY * 2;
// There are eight looks for a block. The two after those break when shot.
const LOOKS = 8;
const BREAKABLE_HEALTH = 3;

// What can come at the player on each level. Later levels add to the list.
const FOES = [
  ["saucers", "rays", "saucers", "carrier", "stingers", "turrets"],
  ["rays", "spores", "worm", "carrier", "stingers", "turrets"],
  ["worm", "spores", "fighters", "carrier", "saucers", "turrets"],
  ["fighters", "rays", "stingers", "carrier", "spores", "worm", "turrets"],
  ["fighters", "worm", "stingers", "carrier", "spores", "rays", "turrets"],
];

function block(random) {
  return { kind: Math.floor(random() * LOOKS) };
}

function breakable(look) {
  return { kind: LOOKS + (look % 2), health: BREAKABLE_HEALTH };
}

export function makeLevel(number, random, columns) {
  const level = number % LEVELS;
  const rows = [];
  const waves = [];
  let left = 1;
  let right = 1;
  let quiet = 3;
  const widest = level === 0 ? 2 : 3;
  const walk = (width) =>
    random() < 0.35
      ? Math.min(Math.max(width + (random() < 0.5 ? -1 : 1), 0), widest)
      : width;

  for (let index = 0; index < LEVEL_ROWS; index++) {
    const row = Array(columns).fill(null);
    rows.push(row);
    const along = index % HALFWAY;
    // Room to arrive in, and to fight a guardian in.
    if (along < CLEAR_ROWS || along >= HALF) {
      continue;
    }

    left = walk(left);
    right = walk(right);
    for (let column = 0; column < columns; column++) {
      if (column < left || column >= columns - right) {
        row[column] = block(random);
      }
    }

    quiet -= 1;
    const free = columns - left - right;
    if (quiet <= 0) {
      if (level > 0 && random() < 0.3) {
        // A barrier that has to be shot to pieces.
        for (let column = left; column < columns - right; column++) {
          row[column] = breakable(column);
        }
        quiet = 7;
      } else if (free >= 6 && random() < 0.6) {
        // A lump of one to three pieces, with room to pass on both sides.
        const size = Math.min(1 + Math.floor(random() * 3), free - 5);
        const from = left + 2 + Math.floor(random() * (free - 3 - size));
        const breaks = random() < 0.4;
        for (let column = from; column < from + size; column++) {
          row[column] = breaks ? breakable(column) : block(random);
        }
        quiet = 3;
      }
    }

    // The fleet comes thicker and faster the further you get.
    if (along % (number < 1 ? 4 : number < LEVELS ? 3 : 2) === 0) {
      const kinds = FOES[level];
      const kind = kinds[Math.floor(random() * kinds.length)];
      waves.push({ row: index, kind });
    }
    // Something useful comes by at least twice in every half.
    if (along === 18 || along === 38) {
      waves.push({ row: index, kind: "carrier" });
    }
  }
  return { rows, waves };
}
