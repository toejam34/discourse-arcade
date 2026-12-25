import { stamp } from "./pixels.js";

// The men of each epoch: what they wear, what they carry and how they fight.
const SKIN = "#e0ac7e";
const DARK = "#1a1c22";
const WOOD = "#7a5230";
const BRONZE = "#d19a3e";
const STEEL = "#c3ccd6";
const IRON = "#7f8894";

export const FIGHT = [
  // range: how far apart the sides stand. rate: seconds between attacks.
  { range: 12, rate: 0.8, shot: "stone", thrown: 0.3 },
  { range: 16, rate: 0.9, shot: "spear", thrown: 0.25 },
  { range: 12, rate: 0.7, shot: "spear", thrown: 0.12 },
  { range: 92, rate: 1.7, shot: "arrow", thrown: 1, heavy: "catapult" },
  { range: 84, rate: 2.4, shot: "ball", thrown: 1, heavy: "cannon" },
  { range: 90, rate: 1.5, shot: "bullet", thrown: 1, heavy: "fieldgun" },
  { range: 92, rate: 1.1, shot: "bullet", thrown: 1, heavy: "tank" },
  { range: 96, rate: 0.75, shot: "tracer", thrown: 1, heavy: "jet" },
  { range: 98, rate: 0.6, shot: "tracer", thrown: 1, heavy: "drone" },
  { range: 100, rate: 0.7, shot: "laser", thrown: 1, heavy: "saucer" },
];

const MAN = { x: 14, y: 22, width: 32, height: 28 };

function legs(p, colour, boots, frame) {
  const [left, right] = [
    [-3, 1],
    [-4, 2],
    [-2, 0],
    [-1, -1],
  ][frame];
  p(colour, left, -5, 2, 4);
  p(colour, right, -5, 2, 4);
  p(boots, left, -1, 3, 1);
  p(boots, right, -1, 3, 1);
}

function face(p) {
  p(SKIN, -2, -15, 5, 4);
  p(DARK, 1, -14, 1, 1);
}

// Everything the man wears, except for what is in his hands.
const CLOTHES = [
  (p, tribe) => {
    p(SKIN, -3, -11, 6, 6);
    p("#8a5a34", -3, -7, 6, 3);
    p("#a8733f", -3, -11, 3, 4);
    face(p);
    p("#4a2f1c", -3, -17, 6, 3);
    p("#4a2f1c", -3, -15, 1, 3);
    p(tribe, -3, -15, 6, 1);
  },
  (p, tribe) => {
    p(tribe, -3, -11, 6, 7);
    p(BRONZE, -3, -11, 6, 3);
    face(p);
    p(BRONZE, -3, -17, 6, 3);
    p(BRONZE, -3, -15, 1, 3);
    p(tribe, -3, -19, 5, 2);
  },
  (p, tribe) => {
    p(IRON, -3, -11, 6, 5);
    p(STEEL, -3, -10, 6, 1);
    p(STEEL, -3, -8, 6, 1);
    p(tribe, -3, -6, 6, 2);
    face(p);
    p(STEEL, -3, -17, 6, 3);
    p(STEEL, -3, -14, 1, 3);
    p(tribe, -1, -19, 2, 2);
  },
  (p, tribe) => {
    p(IRON, -3, -11, 6, 7);
    p(tribe, -2, -11, 4, 8);
    p("#ffffff", -1, -9, 2, 1);
    face(p);
    p(IRON, -3, -15, 1, 4);
    p(IRON, -3, -12, 5, 1);
    p(STEEL, -3, -17, 6, 2);
    p(STEEL, -4, -15, 8, 1);
  },
  (p, tribe) => {
    p(tribe, -3, -11, 6, 7);
    p("#ffffff", -2, -11, 1, 5);
    p("#ffffff", 0, -9, 1, 4);
    p("#ffffff", -3, -6, 6, 1);
    face(p);
    p(DARK, -4, -16, 8, 2);
    p(DARK, -2, -18, 5, 2);
    p("#f2d15c", 2, -17, 1, 1);
  },
  (p, tribe) => {
    p(tribe, -3, -11, 6, 6);
    p(DARK, -3, -6, 6, 1);
    p("#f2d15c", 1, -10, 1, 1);
    p("#f2d15c", 1, -8, 1, 1);
    face(p);
    p("#e8dfc4", -3, -18, 6, 3);
    p("#e8dfc4", -4, -15, 9, 1);
  },
  (p, tribe) => {
    p("#7b7650", -3, -11, 6, 7);
    p("#5a5638", -3, -7, 6, 1);
    p(tribe, -3, -10, 2, 2);
    face(p);
    p("#5a6043", -3, -17, 6, 2);
    p("#5a6043", -4, -15, 8, 1);
  },
  (p, tribe) => {
    p("#4f6b3a", -3, -11, 6, 7);
    p("#33482a", -2, -10, 2, 2);
    p("#33482a", 1, -7, 2, 2);
    p(tribe, -3, -9, 1, 3);
    face(p);
    p("#4f6b3a", -3, -17, 6, 3);
    p("#33482a", -1, -17, 2, 1);
    p("#4f6b3a", -3, -14, 1, 2);
  },
  (p, tribe) => {
    p("#2f3946", -3, -11, 6, 7);
    p("#4b5a6b", -2, -10, 4, 4);
    p(tribe, -3, -11, 6, 1);
    face(p);
    p("#2f3946", -3, -17, 6, 3);
    p("#2f3946", -3, -14, 1, 3);
    p("#66ff9a", 1, -14, 2, 1);
  },
  (p, tribe) => {
    p("#e9eef5", -3, -11, 6, 7);
    p("#aab6c6", -3, -7, 6, 1);
    p(tribe, -1, -10, 3, 2);
    p("#e9eef5", -3, -18, 7, 7);
    p("#1c2b45", -1, -16, 5, 4);
    p("#7fd4ff", 1, -16, 2, 1);
    p("#aab6c6", -5, -11, 2, 5);
  },
];

// pose is rest, aim or strike.
const WEAPONS = [
  (p, tribe, pose) => {
    if (pose === "strike") {
      p(SKIN, 3, -9, 3, 2);
      p(WOOD, 6, -9, 4, 2);
      p("#9b6b3e", 9, -10, 4, 4);
    } else {
      p(SKIN, 3, -12, 2, 3);
      p(WOOD, 4, -17, 2, 5);
      p("#9b6b3e", 3, -21, 4, 5);
    }
  },
  (p, tribe, pose) => {
    if (pose === "rest") {
      p(WOOD, 5, -20, 1, 19);
      p(BRONZE, 4, -22, 3, 3);
    } else {
      const reach = pose === "strike" ? 5 : 0;
      p(WOOD, -5 + reach, -10, 14, 1);
      p(BRONZE, 9 + reach, -11, 3, 3);
    }
    p(BRONZE, 1, -11, 5, 7);
    p(tribe, 2, -10, 3, 5);
    p(BRONZE, 3, -8, 1, 1);
  },
  (p, tribe, pose) => {
    if (pose === "strike") {
      p(STEEL, 6, -9, 8, 2);
      p(BRONZE, 5, -10, 1, 4);
    } else {
      p(STEEL, 6, -19, 2, 9);
      p(BRONZE, 5, -10, 4, 1);
    }
    p(tribe, 1, -12, 5, 9);
    p("#f2d15c", 1, -12, 5, 1);
    p("#f2d15c", 1, -4, 5, 1);
    p("#f2d15c", 3, -9, 1, 3);
  },
  (p, tribe, pose) => {
    p(SKIN, 3, -10, 3, 2);
    p(WOOD, 7, -14, 1, 11);
    p(WOOD, 6, -16, 1, 3);
    p(WOOD, 6, -4, 1, 3);
    if (pose === "aim") {
      p("#e8dfc4", 5, -13, 1, 4);
      p("#e8dfc4", 5, -8, 1, 4);
      p("#e8dfc4", 3, -9, 8, 1);
    } else {
      p("#e8dfc4", 5, -14, 1, 11);
    }
  },
  (p, tribe, pose) => gun(p, pose, { stock: WOOD, metal: STEEL, length: 13 }),
  (p, tribe, pose) => gun(p, pose, { stock: WOOD, metal: IRON, length: 11 }),
  (p, tribe, pose) => gun(p, pose, { stock: WOOD, metal: DARK, length: 9 }),
  (p, tribe, pose) =>
    gun(p, pose, { stock: DARK, metal: DARK, length: 8, clip: true }),
  (p, tribe, pose) => {
    gun(p, pose, { stock: DARK, metal: "#3b4654", length: 7, clip: true });
    if (pose !== "rest") {
      p("#ff3b4e", 11, -9, 1, 1);
    }
  },
  (p, tribe, pose) =>
    gun(p, pose, { stock: "#aab6c6", metal: "#7fd4ff", length: 7 }),
];

function gun(p, pose, { stock, metal, length, clip }) {
  if (pose === "rest") {
    p(stock, 4, -9, 2, 7);
    p(metal, 4, -9 - length, 1, length);
    return;
  }
  p(SKIN, 3, -9, 2, 2);
  p(stock, 0, -10, 6, 2);
  p(metal, 6, -10, length, 1);
  if (clip) {
    p(metal, 5, -8, 1, 3);
  }
  if (pose === "strike") {
    p("#fff3b0", 6 + length, -11, 3, 3);
    p("#ff9f43", 9 + length, -10, 2, 1);
  }
}

const TOOLS = {
  idle: () => {},
  research: (p, tribe, pose, epoch) => {
    // A stone tablet, a scroll, a book and at last a glowing screen.
    const page =
      epoch < 2
        ? "#a7adb5"
        : epoch < 5
          ? "#e8dfc4"
          : epoch < 8
            ? "#ffffff"
            : "#7fd4ff";
    p(SKIN, 3, -9, 2, 2);
    p(page, 4, -12, 4, 5);
    p(DARK, 5, -11, 2, 1);
    p(DARK, 5, -9, 2, 1);
  },
  build: (p, tribe, pose, epoch) => {
    const head = epoch === 0 ? "#a7adb5" : epoch === 1 ? BRONZE : STEEL;
    if (pose === "strike") {
      p(SKIN, 3, -8, 3, 2);
      p(WOOD, 5, -7, 5, 1);
      p(head, 9, -8, 2, 4);
    } else {
      p(SKIN, 3, -12, 2, 3);
      p(WOOD, 4, -18, 1, 7);
      p(head, 3, -19, 4, 2);
    }
  },
};

export function drawMan(context, man) {
  const { x, y, role, epoch, tribe, pose = "rest", frame = 0, flip } = man;
  const key = ["man", role, epoch, tribe, pose, frame].join();
  stamp(
    context,
    key,
    MAN,
    (p) => {
      const trousers = [
        SKIN,
        SKIN,
        SKIN,
        "#5b4a3a",
        "#f1efe6",
        "#39455e",
        "#7b7650",
        "#4f6b3a",
        "#2f3946",
        "#e9eef5",
      ][epoch];
      const boots = epoch === 0 ? SKIN : epoch === 9 ? "#aab6c6" : "#3a2a1e";
      legs(p, trousers, boots, frame);
      CLOTHES[epoch](p, tribe);
      if (role === "army") {
        WEAPONS[epoch](p, tribe, pose);
      } else {
        TOOLS[role](p, tribe, pose, epoch);
      }
    },
    x,
    y,
    flip
  );
}

export function drawFallen(context, { x, y, epoch, tribe, flip }) {
  stamp(
    context,
    ["fallen", epoch, tribe].join(),
    MAN,
    (p) => {
      const coat = [
        "#8a5a34",
        BRONZE,
        IRON,
        IRON,
        tribe,
        tribe,
        "#7b7650",
        "#4f6b3a",
        "#2f3946",
        "#e9eef5",
      ][epoch];
      p("rgb(0 0 0 / 25%)", -8, -1, 17, 2);
      p(SKIN, -8, -4, 4, 3);
      p(coat, -4, -4, 6, 4);
      p(tribe, -2, -4, 2, 4);
      p("#3a2a1e", 2, -3, 6, 2);
    },
    x,
    y,
    flip
  );
}

const MACHINE = { x: 26, y: 34, width: 56, height: 40 };

const MACHINES = {
  catapult: (p, tribe, fired) => {
    p(WOOD, -14, -6, 26, 3);
    [-11, 7].forEach((x) => {
      p("#4a2f1c", x, -6, 6, 6);
      p(WOOD, x + 2, -4, 2, 2);
    });
    p(WOOD, -3, -16, 3, 11);
    p(tribe, -3, -18, 3, 2);
    if (fired) {
      p("#9b6b3e", -2, -27, 2, 14);
      p(IRON, -4, -29, 6, 3);
    } else {
      p("#9b6b3e", -16, -13, 15, 2);
      p(IRON, -20, -15, 5, 4);
    }
  },
  cannon: (p, tribe, fired) => {
    p(WOOD, -14, -5, 16, 3);
    p("#4a2f1c", -6, -9, 9, 9);
    p(WOOD, -4, -7, 5, 5);
    p(BRONZE, -6, -13, 20, 5);
    p("#f2c96b", -6, -13, 20, 1);
    p(tribe, -8, -13, 2, 5);
    if (fired) {
      p("#fff3b0", 14, -14, 6, 7);
      p("#ff9f43", 19, -13, 5, 5);
    }
  },
  fieldgun: (p, tribe, fired) => {
    p(IRON, -18, -4, 14, 2);
    p(DARK, -7, -10, 10, 10);
    p(IRON, -5, -8, 6, 6);
    p(DARK, -3, -6, 2, 2);
    p("#5d6b57", 2, -16, 3, 12);
    p(tribe, 2, -12, 3, 3);
    p(IRON, -6, -13, 26, 3);
    if (fired) {
      p("#fff3b0", 20, -15, 5, 7);
    }
  },
  tank: (p, tribe, fired) => {
    p(DARK, -18, -8, 36, 8);
    for (let x = -16; x < 16; x += 6) {
      p(IRON, x, -6, 4, 4);
    }
    p("#6d6a45", -16, -13, 32, 5);
    p("#8a8658", -16, -13, 32, 1);
    p("#6d6a45", -8, -20, 16, 7);
    p("#8a8658", -8, -20, 16, 1);
    p(tribe, -5, -18, 5, 4);
    p("#55523a", 8, -18, 15, 3);
    if (fired) {
      p("#fff3b0", 23, -20, 6, 7);
    }
  },
  jet: (p, tribe) => {
    p("#9aa7b8", -16, -5, 28, 4);
    p("#c8d2de", -14, -6, 24, 1);
    p("#7fd4ff", 5, -8, 5, 2);
    p("#c8d2de", 12, -4, 6, 2);
    p(tribe, -18, -12, 4, 7);
    p("#6f7b8c", -10, -2, 14, 3);
    p("#ff9f43", -23, -4, 6, 2);
    p("#fff3b0", -20, -4, 3, 2);
  },
  drone: (p, tribe) => {
    p("#3b4654", -7, -6, 14, 4);
    p(tribe, -3, -8, 6, 2);
    p("#ff3b4e", 5, -4, 2, 1);
    p(DARK, -11, -8, 5, 1);
    p(DARK, 6, -8, 5, 1);
    p("#aab6c6", -13, -9, 9, 1);
    p("#aab6c6", 4, -9, 9, 1);
  },
  saucer: (p, tribe) => {
    p("#aab6c6", -16, -7, 32, 4);
    p("#e9eef5", -12, -9, 24, 2);
    p("#6f7b8c", -10, -3, 20, 2);
    p("#7fd4ff", -6, -14, 12, 5);
    p("#d6f3ff", -4, -14, 4, 2);
    [-13, -5, 3, 11].forEach((x) => p(tribe, x, -6, 2, 2));
  },
};

export function flies(kind) {
  return kind === "jet" || kind === "drone" || kind === "saucer";
}

export function drawMachine(context, { x, y, kind, tribe, fired, flip }) {
  stamp(
    context,
    ["machine", kind, tribe, fired].join(),
    MACHINE,
    (p) => MACHINES[kind](p, tribe, fired),
    x,
    y,
    flip
  );
}
