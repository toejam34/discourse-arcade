import { stamp } from "./pixels.js";

// The tower, the place of learning and the army's camp of each epoch.
const TOWER = { x: 44, y: 96, width: 88, height: 104 };
const HUT = { x: 30, y: 46, width: 60, height: 50 };
const STONE = "#9aa0a8";
const STONE_DARK = "#6d737c";
const STONE_LIGHT = "#bcc2c9";

function wall(
  p,
  x,
  y,
  width,
  height,
  colours = [STONE, STONE_DARK, STONE_LIGHT]
) {
  const [base, dark, light] = colours;
  p(base, x, y, width, height);
  p(light, x, y, 2, height);
  p(dark, x + width - 4, y, 4, height);
  for (let row = 4; row < height; row += 6) {
    p(dark, x, y + row, width, 1);
    for (let brick = (row % 12) + 1; brick < width; brick += 9) {
      p(dark, x + brick, y + row - 5, 1, 5);
    }
  }
}

function teeth(p, x, y, width, colour) {
  for (let at = 0; at < width; at += 8) {
    p(colour, x + at, y - 5, 5, 5);
  }
}

function pole(p, tribe, x, y) {
  p("#3a2a1e", x, y - 16, 1, 16);
  p(tribe, x + 1, y - 16, 10, 6);
  p("rgb(0 0 0 / 20%)", x + 1, y - 12, 10, 2);
}

const TOWERS = [
  // A mammoth-hide hall ringed with standing stones.
  (p, tribe) => {
    for (let row = 0; row < 34; row++) {
      const half = 6 + Math.round(row * 0.72);
      p(row % 7 === 0 ? "#6b4527" : "#94643a", -half, -36 + row, half * 2, 1);
    }
    p("#e8dfc4", -17, -44, 3, 20);
    p("#e8dfc4", 14, -44, 3, 20);
    p("#2c2118", -5, -14, 10, 14);
    p(tribe, -14, -20, 28, 3);
    [-38, -29, 27, 36].forEach((x, i) => {
      p(STONE, x, -17 - (i % 2) * 4, 7, 17 + (i % 2) * 4);
      p(STONE_LIGHT, x, -17 - (i % 2) * 4, 2, 17);
    });
    pole(p, tribe, 0, -36);
  },
  // A palisade with a timber watchtower.
  (p, tribe) => {
    for (let x = -40; x < 40; x += 5) {
      p("#8a5f38", x, -20, 4, 20);
      p("#a97a4b", x, -20, 1, 20);
      p("#6b4527", x + 1, -23, 2, 3);
    }
    p("#6b4527", -12, -52, 3, 52);
    p("#6b4527", 9, -52, 3, 52);
    p("#8a5f38", -16, -56, 32, 8);
    p("#d19a3e", -16, -56, 32, 2);
    for (let row = 0; row < 12; row++) {
      p("#b58f55", -18 + row, -58 - row, 36 - row * 2, 1);
    }
    p("#2c2118", -7, -15, 14, 15);
    p(tribe, -16, -48, 32, 3);
    pole(p, tribe, 0, -70);
  },
  // A stone fort with columns.
  (p, tribe) => {
    wall(p, -42, -24, 84, 24, ["#cdbd97", "#a4946f", "#e6d9b8"]);
    teeth(p, -42, -24, 84, "#cdbd97");
    wall(p, -18, -54, 36, 54, ["#d9caa5", "#a4946f", "#efe4c6"]);
    p("#b3563c", -21, -59, 42, 5);
    p("#c96e50", -17, -63, 34, 4);
    [-14, -5, 4, 13].forEach((x) => p("#f4ebd2", x - 1, -46, 3, 24));
    p("#2c2118", -6, -16, 12, 16);
    p(tribe, -18, -50, 36, 3);
    pole(p, tribe, 0, -63);
  },
  // A castle.
  (p, tribe) => {
    wall(p, -34, -32, 68, 32);
    teeth(p, -34, -32, 68, STONE);
    [-44, 28].forEach((x) => {
      wall(p, x, -50, 16, 50);
      teeth(p, x, -50, 16, STONE);
      p(tribe, x + 5, -42, 5, 12);
    });
    wall(p, -14, -66, 28, 66);
    teeth(p, -14, -66, 28, STONE);
    p("#1a1c22", -3, -54, 5, 9);
    p("#4a2f1c", -8, -20, 16, 20);
    p("#1a1c22", -6, -18, 12, 18);
    for (let x = -6; x < 6; x += 3) {
      p("#7f8894", x, -18, 1, 18);
    }
    pole(p, tribe, 0, -71);
  },
  // A gun fort of brick and earth.
  (p, tribe) => {
    p("#4d7a3a", -44, -16, 88, 16);
    wall(p, -40, -30, 80, 26, ["#a55a42", "#7d4030", "#c57a5c"]);
    p("#d8cdb0", -42, -33, 84, 3);
    [-30, -12, 8, 26].forEach((x) => {
      p("#1a1c22", x - 4, -22, 9, 7);
      p("#d19a3e", x, -20, 7, 3);
    });
    wall(p, -15, -56, 30, 24, ["#dcd2b8", "#b0a587", "#f2ead4"]);
    p("#48566b", -17, -60, 34, 4);
    p("#48566b", -12, -65, 24, 5);
    p("#48566b", -5, -72, 10, 7);
    p("#1a1c22", -3, -50, 6, 8);
    p(tribe, -15, -37, 30, 3);
    pole(p, tribe, 0, -72);
  },
  // An ironworks with chimneys.
  (p, tribe) => {
    wall(p, -42, -34, 84, 34, ["#8c4c3a", "#64342a", "#ab6650"]);
    for (let x = -42; x < 42; x += 14) {
      p("#4a5560", x, -40, 14, 6);
      p("#6d7a88", x, -40, 5, 6);
    }
    [-32, 22].forEach((x) => {
      wall(p, x, -78, 10, 44, ["#7d4636", "#5a3026", "#9b5c48"]);
      p("#3a2a26", x - 1, -80, 12, 4);
    });
    [-34, -20, 12, 26].forEach((x) => {
      p("#1a1c22", x, -26, 9, 10);
      p("#f0b34e", x + 1, -25, 7, 8);
      p("#64342a", x + 4, -26, 1, 10);
    });
    p("#4a5560", -8, -22, 16, 22);
    p("#6d7a88", -8, -22, 2, 22);
    p(tribe, -10, -48, 20, 12);
    p("#ffffff", -2, -46, 4, 8);
    p("#ffffff", -4, -44, 8, 4);
    pole(p, tribe, 0, -48);
  },
  // A concrete fortress with guns and searchlights.
  (p, tribe) => {
    const concrete = ["#8f8f86", "#686860", "#adada3"];
    wall(p, -44, -20, 88, 20, concrete);
    p("#1a1c22", -38, -13, 22, 4);
    p("#1a1c22", 16, -13, 22, 4);
    wall(p, -28, -44, 56, 26, concrete);
    p("#1a1c22", -22, -37, 44, 5);
    wall(p, -13, -62, 26, 20, concrete);
    p("#55523a", -30, -48, 12, 5);
    p("#3d3b2a", -44, -48, 16, 2);
    p("#55523a", 18, -48, 12, 5);
    p("#3d3b2a", 28, -48, 16, 2);
    p("#fff2b8", -9, -58, 5, 5);
    p("#fff2b8", 4, -58, 5, 5);
    p(tribe, -13, -46, 26, 3);
    p("#4a4a44", -6, -14, 12, 14);
    pole(p, tribe, 0, -62);
  },
  // A command centre with radar.
  (p, tribe) => {
    const panel = ["#b8c4d0", "#8494a6", "#dde6ee"];
    p(panel[0], -42, -22, 84, 22);
    p(panel[2], -42, -22, 84, 2);
    for (let x = -38; x < 38; x += 11) {
      p("#2d4a6b", x, -16, 8, 7);
      p("#7fb8e6", x, -16, 8, 2);
    }
    p(panel[0], -12, -66, 24, 46);
    p(panel[1], 6, -66, 6, 46);
    p("#2d4a6b", -17, -76, 34, 11);
    p("#7fb8e6", -17, -76, 34, 3);
    p(panel[2], -19, -79, 38, 3);
    p("#dde6ee", 24, -40, 16, 4);
    p("#dde6ee", 21, -36, 22, 5);
    p("#8494a6", 31, -31, 3, 9);
    p("#ff4d5a", 32, -44, 2, 4);
    p(tribe, -12, -58, 18, 4);
    p("#4a5560", -6, -14, 12, 14);
    pole(p, tribe, -4, -79);
  },
  // A tower of dark glass.
  (p, tribe) => {
    p("#1a2036", -40, -18, 80, 18);
    p("#5ff0ff", -40, -18, 80, 1);
    p("#232c4d", -17, -88, 34, 88);
    p("#36457a", -17, -88, 6, 88);
    p("#151b30", 11, -88, 6, 88);
    for (let y = -84; y < -8; y += 5) {
      for (let x = -9; x < 9; x += 5) {
        p((x * y) % 3 ? "#5ff0ff" : "#ff6bd0", x, y, 3, 2);
      }
    }
    p(tribe, -19, -90, 38, 3);
    p("#1a2036", -36, -40, 14, 24);
    p("#1a2036", 22, -34, 14, 18);
    [-33, 25].forEach((x) => {
      p("#ffd36b", x, -30, 3, 2);
      p("#ffd36b", x + 5, -26, 3, 2);
    });
    p("#5ff0ff", -5, -12, 10, 12);
    pole(p, tribe, 0, -76);
  },
  // A domed space citadel.
  (p, tribe) => {
    p("#c9d4e6", -42, -14, 84, 14);
    p("#8d9bb5", -42, -4, 84, 4);
    for (let y = 0; y < 30; y++) {
      const half = Math.round(34 * Math.sqrt(1 - ((30 - y) / 30) ** 2));
      p(y % 6 === 0 ? "#d6f3ff" : "#6fa9dc", -half, -44 + y, half * 2, 1);
    }
    p("#d6f3ff", -18, -36, 6, 10);
    p("#e9eef5", -5, -80, 10, 66);
    p("#aab6c6", 2, -80, 3, 66);
    p("#7fffe1", -8, -62, 16, 3);
    p("#7fffe1", -10, -52, 20, 3);
    p("#e9eef5", -2, -92, 4, 12);
    p("#ff6bd0", -1, -95, 2, 3);
    p(tribe, -5, -74, 10, 6);
    [-36, 28].forEach((x) => p("#7fffe1", x, -10, 8, 3));
    p("#1c2b45", -5, -11, 10, 11);
    pole(p, tribe, 4, -78);
  },
];

// Where people study: a fire and cave paintings, a temple school, a library,
// a laboratory and so on.
function school(p, epoch, tribe) {
  if (epoch === 0) {
    p(STONE_DARK, -20, -22, 34, 22);
    p(STONE, -17, -26, 26, 24);
    p("#1a1c22", -10, -14, 13, 14);
    p("#b3563c", 5, -20, 4, 2);
    p("#b3563c", 4, -17, 1, 3);
  } else if (epoch <= 2) {
    p("#d9caa5", -22, -4, 44, 4);
    p("#cdbd97", -20, -24, 40, 20);
    [-18, -9, 0, 9, 17].forEach((x) => p("#f4ebd2", x - 1, -24, 3, 21));
    p(epoch === 1 ? "#b58f55" : "#b3563c", -23, -29, 46, 5);
    p(epoch === 1 ? "#b58f55" : "#b3563c", -13, -33, 26, 4);
  } else if (epoch <= 4) {
    wall(p, -20, -24, 40, 24, ["#dccfae", "#8f7a58", "#efe4c6"]);
    p("#48566b", -23, -29, 46, 5);
    p("#48566b", -17, -34, 34, 5);
    [-14, 0, 12].forEach((x) => p("#f0c96b", x - 2, -17, 5, 8));
    if (epoch === 4) {
      p("#d19a3e", 4, -42, 14, 3);
      p("#7a5230", 9, -39, 2, 6);
    }
  } else if (epoch <= 6) {
    wall(p, -22, -26, 44, 26, ["#8c4c3a", "#64342a", "#ab6650"]);
    p("#4a5560", -24, -30, 48, 4);
    [-17, -5, 8].forEach((x) => p("#cfe9ff", x, -20, 9, 7));
    p(epoch === 5 ? "#d19a3e" : "#7f8894", -3, -40, 6, 10);
    p(epoch === 5 ? "#f2c96b" : "#c3ccd6", -6, -42, 12, 3);
  } else {
    const glass = epoch === 7 ? "#7fb8e6" : epoch === 8 ? "#5ff0ff" : "#7fffe1";
    const base = epoch === 7 ? "#dde6ee" : epoch === 8 ? "#232c4d" : "#c9d4e6";
    p(base, -22, -18, 44, 18);
    for (let y = 0; y < 14; y++) {
      const half = Math.round(18 * Math.sqrt(1 - ((14 - y) / 14) ** 2));
      p(y % 5 === 0 ? base : glass, -half, -32 + y, half * 2, 1);
    }
    p(glass, -18, -12, 36, 3);
  }
  p(tribe, -3, -8, 7, 8);
}

function camp(p, epoch, tribe) {
  if (epoch <= 4) {
    // Tents.
    [-13, 11].forEach((x) => {
      for (let row = 0; row < 18; row++) {
        const half = 1 + Math.round(row * 0.68);
        p(
          row % 6 < 3 && epoch > 1 ? "#efe4c6" : epoch > 1 ? tribe : "#94643a",
          x - half,
          -20 + row,
          half * 2,
          1
        );
      }
      p("#2c2118", x - 3, -9, 6, 7);
    });
    p(tribe, -1, -28, 8, 5);
    p("#3a2a1e", -2, -28, 1, 27);
  } else if (epoch <= 7) {
    // Barracks huts.
    const metal = epoch === 7 ? "#5d7050" : "#75785c";
    for (let row = 0; row < 18; row++) {
      const half = Math.round(24 * Math.sqrt(1 - ((18 - row) / 18) ** 2));
      p(row % 4 === 0 ? "#4b4f3b" : metal, -half, -18 + row, half * 2, 1);
    }
    p("#1a1c22", -5, -11, 10, 11);
    p(tribe, 9, -11, 7, 5);
  } else {
    const glow = epoch === 8 ? "#5ff0ff" : "#7fffe1";
    p(epoch === 8 ? "#232c4d" : "#c9d4e6", -24, -16, 48, 16);
    p(glow, -24, -16, 48, 1);
    p("#1a1c22", -17, -11, 14, 11);
    p("#1a1c22", 3, -11, 14, 11);
    p(tribe, -2, -22, 4, 6);
  }
}

export function drawTower(context, { x, y, epoch, tribe, health }) {
  // Damage shows in four stages.
  const damage = health > 0.75 ? 0 : health > 0.5 ? 1 : health > 0.25 ? 2 : 3;
  stamp(
    context,
    ["tower", epoch, tribe, damage].join(),
    TOWER,
    (p) => {
      p("rgb(0 0 0 / 25%)", -43, -2, 86, 5);
      TOWERS[epoch](p, tribe);
      const holes = [
        [-26, -16, 8],
        [15, -20, 9],
        [-6, -40, 7],
        [-34, -10, 7],
        [4, -30, 9],
        [24, -12, 8],
        [-12, -24, 9],
      ].slice(0, [0, 2, 4, 7][damage]);
      holes.forEach(([left, top, size]) => {
        p("#14151a", left, top, size, size - 2);
        p("#14151a", left + 2, top - 2, size - 4, size + 2);
        p("#3a3533", left - 2, top + 2, 2, 2);
        p("#3a3533", left + size, top + size - 4, 3, 1);
      });
    },
    x,
    y
  );
  return damage;
}

export function drawSchool(context, { x, y, epoch, tribe }) {
  stamp(
    context,
    ["school", epoch, tribe].join(),
    HUT,
    (p) => {
      p("rgb(0 0 0 / 25%)", -24, -1, 49, 4);
      school(p, epoch, tribe);
    },
    x,
    y
  );
}

export function drawCamp(context, { x, y, epoch, tribe }) {
  stamp(
    context,
    ["camp", epoch, tribe].join(),
    HUT,
    (p) => {
      p("rgb(0 0 0 / 25%)", -25, -1, 51, 4);
      camp(p, epoch, tribe);
    },
    x,
    y
  );
}
