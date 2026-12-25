// What the figures on the sheets do, and how each epoch fights.
export const POSES = {
  march: [0, 1, 2, 3, 4, 5, 6, 7],
  rest: [8],
  aim: [9],
  strike: [10, 11],
  stroll: [12, 13, 14, 15, 16, 17, 18, 19],
  stand: [20],
  read: [21],
  lift: [22],
  hit: [23],
  cheer: [24, 27],
  fall: [25],
  dead: [26],
  defendAim: [28],
  defendStrike: [29, 30],
  defendRest: [31],
};

// Soldiers with a weapon from before their own epoch have a sheet to
// themselves. It only has the pictures in which the weapon is seen.
const WITH_WEAPON = [
  ...POSES.march,
  ...POSES.rest,
  ...POSES.aim,
  ...POSES.strike,
  ...POSES.cheer,
  ...POSES.fall,
  ...POSES.defendAim,
  ...POSES.defendStrike,
  ...POSES.defendRest,
];

// The sheet and the frame for a man in the clothes of one epoch with the
// weapon of another. weapon is -1 if he has none.
export function figure(epoch, weapon, frame) {
  const index = WITH_WEAPON.indexOf(frame);
  return weapon < 0 || weapon === epoch || index < 0
    ? { sheet: `men-${epoch}`, frame }
    : { sheet: `men-${epoch}-${weapon}`, frame: index };
}

// range: how far apart the sides stand. rate: seconds between two attacks.
// Without a shot, they fight hand to hand.
export const ATTACK = [
  { range: 130, rate: 1.1, shot: "stone" },
  { range: 160, rate: 1.1, shot: "stone" },
  { range: 74, rate: 0.9 },
  { range: 230, rate: 1.7, shot: "arrow" },
  { range: 230, rate: 2, shot: "arrow", heavy: "catapult" },
  { range: 230, rate: 2.4, shot: "ball", heavy: "cannon" },
  { range: 230, rate: 1.3, shot: "bullet", heavy: "biplane" },
  { range: 230, rate: 0.7, shot: "tracer", heavy: "jet" },
  { range: 230, rate: 0.6, shot: "tracer", heavy: "jet" },
  { range: 230, rate: 0.7, shot: "laser", heavy: "saucer" },
];

export const DEFEND = [
  { range: 56, rate: 0.8 },
  { range: 70, rate: 0.9 },
  { range: 200, rate: 1.5, shot: "arrow" },
  { range: 230, rate: 1.6, shot: "arrow", tower: "oil" },
  { range: 230, rate: 1.9, shot: "arrow" },
  { range: 230, rate: 2.2, shot: "ball" },
  { range: 230, rate: 0.35, shot: "bullet" },
  { range: 230, rate: 2.4, shot: "rocket" },
  { range: 230, rate: 0.6, shot: "tracer" },
  { range: 230, rate: 0.6, shot: "laser" },
];

export const BARE_HANDS = { range: 46, rate: 0.7 };

// Frames on the sheet of machines: at rest and just after firing.
export const MACHINES = {
  catapult: [0, 1],
  cannon: [2, 3],
  biplane: [4, 5],
  jet: [6, 6],
  saucer: [7, 7],
  launcher: [8, 9],
  missile: [10, 10],
};

export function flies(kind) {
  return ["biplane", "jet", "saucer"].includes(kind);
}
