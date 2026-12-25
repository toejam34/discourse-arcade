// What Dot sells in the garage. Things that can be fitted once are sold back
// for half of the price.
export const STOCK = [
  { key: "nose", price: 400, steps: 2 },
  { key: "side", price: 350 },
  { key: "tail", price: 250 },
  { key: "twin", price: 800 },
  { key: "rockets", price: 600 },
  { key: "saw", price: 700 },
  { key: "engine", price: 300 },
  { key: "magnet", price: 200 },
  { key: "plating", price: 500 },
  { key: "repair", price: 150, used: true },
  { key: "spare", price: 1000, used: true },
];
const RESALE = 0.5;

// The price of a thing now, given what is fitted already. Better guns cost
// more every time.
export function priceOf(item, fitted) {
  return item.price * (item.steps ? (fitted[item.key] ?? 0) + 1 : 1);
}

export function isFull(item, fitted) {
  return !item.used && (fitted[item.key] ?? 0) >= (item.steps ?? 1);
}

export function resaleOf(item, fitted) {
  const owned = fitted[item.key] ?? 0;
  return item.used || !owned
    ? 0
    : Math.floor(item.price * (item.steps ? owned : 1) * RESALE);
}
