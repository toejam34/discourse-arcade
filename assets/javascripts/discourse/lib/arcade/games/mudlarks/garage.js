// What can be bolted onto a truck, and what it costs. Everything goes in steps,
// apart from the bottles of nitro.
export const MOST = 6;
export const MOST_NITRO = 30;

export const STOCK = [
  { key: "tyres", price: 4_000 },
  { key: "shocks", price: 3_000 },
  { key: "engine", price: 5_000 },
  { key: "turbo", price: 5_000 },
  { key: "bars", price: 2_000 },
  { key: "nitro", price: 1_000 },
];

export function newParts(level = 0) {
  return { tyres: level, shocks: level, engine: level, turbo: level, bars: 0 };
}

// Every next step costs half as much again as the first one did.
export function priceOf(key, truck) {
  const { price } = STOCK.find((item) => item.key === key);
  return key === "nitro" ? price : price * (1 + truck.parts[key] / 2);
}

export function isFull(key, truck) {
  return key === "nitro" ? truck.nitro >= MOST_NITRO : truck.parts[key] >= MOST;
}

export function fit(key, truck) {
  if (key === "nitro") {
    truck.nitro += 1;
  } else {
    truck.parts[key] += 1;
  }
}

// What the parts do. A level can also be in between, for the rivals.
export function tune({ tyres, shocks, engine, turbo, bars }) {
  return {
    grip: 3.9 + tyres * 0.62,
    turn: 3.5 + tyres * 0.09,
    push: 235 + engine * 24,
    speed: 262 + turbo * 15,
    // How much of its speed a truck keeps on bumps and landings.
    spring: 0.35 + shocks * 0.1,
    weight: 1 + bars * 0.22,
  };
}
