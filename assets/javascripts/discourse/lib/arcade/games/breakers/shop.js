// What Ooma sells in the shop. Things that are fitted are bought back for half
// of the price. `steps` is how often something can be fitted, and `used` marks
// what is not fitted at all.
export const STOCK = [
  { key: "advice", price: 200, used: true },
  { key: "rapid", price: 500, steps: 3 },
  { key: "engine", price: 500, steps: 3 },
  { key: "patch", price: 500, used: true },
  { key: "repair", price: 1_000, used: true },
  { key: "taster", price: 600, used: true },
  { key: "tail", price: 1_000, steps: 3 },
  { key: "side", price: 1_000, steps: 3 },
  { key: "nose", price: 2_000, steps: 2 },
  { key: "mines", price: 1_000, steps: 2 },
  { key: "ball", price: 1_200, steps: 2 },
  { key: "magnet", price: 1_500, steps: 1 },
  { key: "thorns", price: 1_500, steps: 2 },
  { key: "lure", price: 2_000, steps: 2 },
  { key: "ricochet", price: 2_200, steps: 2 },
  { key: "wave", price: 2_500, steps: 2 },
  { key: "rounds", price: 2_500, steps: 3 },
  { key: "fan", price: 2_500, steps: 2 },
  { key: "double", price: 3_000, steps: 2 },
  { key: "cannon", price: 3_500, steps: 2 },
  { key: "plating", price: 2_500, steps: 2 },
  { key: "saw", price: 3_000, steps: 2 },
  { key: "claw", price: 3_000, steps: 2 },
  { key: "shield", price: 3_500, steps: 3 },
  { key: "nanites", price: 3_500, steps: 2 },
  { key: "acid", price: 3_800, steps: 2 },
  { key: "drones", price: 3_500, steps: 2 },
  { key: "launcher", price: 4_000, steps: 2 },
  { key: "laser", price: 4_000, steps: 3 },
  { key: "drag", price: 4_000, steps: 2 },
  { key: "arc", price: 4_500, steps: 3 },
  { key: "cluster", price: 4_500, steps: 2 },
  { key: "pod", price: 4_500, steps: 2 },
  { key: "flamer", price: 5_000, steps: 2 },
  { key: "rockets", price: 6_000, steps: 2 },
  { key: "vortex", price: 6_000, steps: 2 },
  { key: "rail", price: 7_000, steps: 2 },
  { key: "zap", price: 1_500, steps: 3 },
  { key: "dive", price: 1_500, steps: 3 },
  { key: "mystery", price: 2_500, used: true },
  { key: "shades", price: 6_000, steps: 1 },
  { key: "spare", price: 6_000, used: true },
];
const RESALE = 0.5;

// What drifts by during a level, and how often compared to the others. The
// strongest things are rare.
const FINDS = {
  patch: 10,
  repair: 4,
  rapid: 8,
  engine: 7,
  nose: 5,
  side: 5,
  tail: 5,
  double: 3,
  fan: 4,
  mines: 4,
  ball: 4,
  cannon: 3,
  laser: 3,
  launcher: 2,
  flamer: 2,
  rockets: 2,
  saw: 2,
  drones: 2,
  ricochet: 4,
  wave: 4,
  rounds: 4,
  thorns: 3,
  lure: 3,
  claw: 3,
  acid: 3,
  shield: 3,
  nanites: 2,
  drag: 2,
  arc: 2,
  cluster: 2,
  pod: 2,
  vortex: 1.5,
  rail: 1,
  taster: 5,
  zap: 6,
  dive: 5,
  spare: 0.4,
};

export function itemOf(key) {
  return STOCK.find((item) => item.key === key);
}

export function isFull({ key, used, steps }, fitted) {
  return !used && (fitted[key] ?? 0) >= steps;
}

// What one of a thing brings in, if there is one.
export function resaleOf({ key, used, price }, fitted) {
  return used || !fitted[key] ? 0 : Math.floor(price * RESALE);
}

// Something that is of use to this ship.
export function find(random, fitted) {
  const useful = Object.entries(FINDS).filter(
    ([key]) => !isFull(itemOf(key), fitted)
  );
  const all = useful.reduce((sum, [, share]) => sum + share, 0);
  let left = random() * all;
  return useful.find(([, share]) => (left -= share) < 0)?.[0] ?? "patch";
}

// The row and column of their pictures on the sheet of small things.
export const PICTURES = {
  nose: { row: 12, column: 0 },
  side: { row: 12, column: 0, turn: Math.PI / 2 },
  tail: { row: 12, column: 0, turn: Math.PI },
  cannon: { row: 12, column: 1 },
  saw: { row: 12, column: 3 },
  rockets: { row: 12, column: 4 },
  magnet: { row: 12, column: 5 },
  engine: { row: 12, column: 6 },
  double: { row: 12, column: 0, pair: true },
  laser: { row: 13, column: 0 },
  flamer: { row: 13, column: 1 },
  mines: { row: 13, column: 2 },
  ball: { row: 13, column: 3 },
  drones: { row: 13, column: 4 },
  fan: { row: 13, column: 5 },
  launcher: { row: 13, column: 6 },
  rapid: { row: 13, column: 7 },
  patch: { row: 14, column: 0 },
  repair: { row: 14, column: 1 },
  dive: { row: 14, column: 2 },
  zap: { row: 14, column: 3 },
  taster: { row: 14, column: 4 },
  advice: { row: 14, column: 5 },
  mystery: { row: 14, column: 6 },
  shades: { row: 14, column: 7 },
  arc: { row: 15, column: 0 },
  wave: { row: 15, column: 1 },
  ricochet: { row: 15, column: 2 },
  cluster: { row: 15, column: 3 },
  acid: { row: 15, column: 4 },
  rail: { row: 15, column: 5 },
  claw: { row: 15, column: 6 },
  pod: { row: 15, column: 7 },
  vortex: { row: 16, column: 0 },
  shield: { row: 16, column: 1 },
  nanites: { row: 16, column: 2 },
  rounds: { row: 16, column: 3 },
  lure: { row: 16, column: 4 },
  thorns: { row: 16, column: 5 },
  drag: { row: 16, column: 6 },
  plating: { row: 10, column: 2 },
  spare: { sheet: "ship", column: 2 },
};
