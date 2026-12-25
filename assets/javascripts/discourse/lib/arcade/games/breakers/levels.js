// The levels of Breakers: five places, each made up anew for every game from
// blocks of 80 by 80. Rows are counted from the start of the level.
export const LEVELS = 5;
export const CELL = 80;
export const COLUMNS = 8;
// The number of rows in each half of a level. A guardian waits at the end of
// both, where it is empty enough to fight.
const HALF = 44;
const OPEN_ROWS = 12;
export const HALFWAY = HALF + OPEN_ROWS;
export const LEVEL_ROWS = HALFWAY * 2;
// There are eight looks for a block. The two after those break when shot.
const LOOKS = 8;
const BREAKABLE_HEALTH = 3;

// What can come at the player on each level. Later levels add to the list.
const FOES = [
  ["tyres", "fans", "tyres", "hauler", "grabbers", "turrets"],
  ["fans", "mines", "drill", "hauler", "grabbers", "turrets"],
  ["drill", "mines", "wasps", "hauler", "tyres", "turrets"],
  ["wasps", "fans", "grabbers", "hauler", "mines", "drill", "turrets"],
  ["wasps", "drill", "grabbers", "hauler", "mines", "fans", "turrets"],
];

function block(random) {
  return { kind: Math.floor(random() * LOOKS) };
}

function breakable(look) {
  return { kind: LOOKS + (look % 2), health: BREAKABLE_HEALTH };
}

export function makeLevel(number, random) {
  const level = number % LEVELS;
  const rows = [];
  const waves = [];
  let left = 1;
  let right = 1;
  let quiet = 3;
  const widest = level === 0 ? 1 : 2;
  const walk = (width) =>
    random() < 0.35
      ? Math.min(Math.max(width + (random() < 0.5 ? -1 : 1), 0), widest)
      : width;

  for (let index = 0; index < LEVEL_ROWS; index++) {
    const row = Array(COLUMNS).fill(null);
    rows.push(row);
    const along = index % HALFWAY;
    // Room to arrive in, and to fight a guardian in.
    if (along < 4 || along >= HALF) {
      continue;
    }

    left = walk(left);
    right = walk(right);
    for (let column = 0; column < COLUMNS; column++) {
      if (column < left || column >= COLUMNS - right) {
        row[column] = block(random);
      }
    }

    quiet -= 1;
    const free = COLUMNS - left - right;
    if (quiet <= 0) {
      if (level > 0 && random() < 0.3) {
        // A barrier that has to be shot to pieces.
        for (let column = left; column < COLUMNS - right; column++) {
          row[column] = breakable(column);
        }
        quiet = 7;
      } else if (free >= 6 && random() < 0.6) {
        const column = left + 2 + Math.floor(random() * (free - 4));
        row[column] = random() < 0.45 ? breakable(index) : block(random);
        quiet = 3;
      }
    }

    // Machines come thicker and faster the further you get.
    if (along % (number < 2 ? 4 : number < LEVELS ? 3 : 2) === 0) {
      const kinds = FOES[level];
      const kind = kinds[Math.floor(random() * kinds.length)];
      waves.push({ row: index, kind });
    }
    // Something useful comes by at least twice in every half.
    if (along === 16 || along === 34) {
      waves.push({ row: index, kind: "hauler" });
    }
  }
  return { rows, waves };
}
