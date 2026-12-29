import { newParts } from "./garage.js";
import { turnTo } from "./trucks.js";

// The three who race against you. `line` is how close to the middle they stay,
// `temper` how soon they reach for the nitro, and `pace` how good they are.
export const RIVALS = {
  bev: { line: 14, temper: 0.9, pace: 1.0 },
  colonel: { line: -10, temper: 0.35, pace: 0.985 },
  kev: { line: 26, temper: 0.6, pace: 0.965 },
};

// How well their trucks are equipped in a race, counted from 0. They save up
// just like you do, and from the third season on they also drive better.
export function equip(key, race) {
  const { pace } = RIVALS[key];
  const level = Math.min(0.3 + race * 0.34, 6);
  return {
    key,
    parts: { ...newParts(level), bars: Math.min(race / 5, 3) },
    nitro: 3 + Math.min(Math.floor(race / 2), 9),
    pace: pace * (0.8 + Math.min(race * 0.017, 0.16) + race * 0.0025),
  };
}

// Nobody likes to race alone: far in front of you they take it a little easier,
// and far behind you they try harder.
export function spirit(truck, you) {
  const lead = truck.along - you.along;
  return 1 - Math.max(-0.035, Math.min(0.09, lead / 6_000));
}

// What a rival does now. They look a little way ahead, cut the corners, and go
// round whoever is in front of them.
export function drive(truck, race) {
  const { track, trucks, random } = race;
  const { line, temper } = RIVALS[truck.key] ?? RIVALS.colonel;
  const look = 58 + truck.speed * 0.32;
  const ahead = track.at(truck.along + look);
  const bend = track.at(truck.along + look + 50).bend;

  let aside = bend ? Math.sign(bend) * (26 + line * 0.3) : line;
  trucks.forEach((other) => {
    const gap = (other.along - truck.along) % track.length;
    if (other !== truck && gap > 0 && gap < 85) {
      const side = Math.sign(truck.aside - other.aside) || 1;
      aside = other.aside + side * 40;
    }
  });
  aside = Math.max(-42, Math.min(42, aside));

  const x = ahead.x - ahead.dy * aside;
  const y = ahead.y + ahead.dx * aside;
  const off = turnTo(Math.atan2(y - truck.y, x - truck.x) - truck.angle);
  const straight = [120, 200, 280].every(
    (far) => !track.at(truck.along + far).bend
  );
  if (straight && Math.abs(off) < 0.2 && random() < temper * 0.012) {
    truck.useNitro();
  }
  return {
    steer: Math.max(-1, Math.min(1, off * 5)),
    gas: Math.abs(off) < 1.1,
    brake: false,
  };
}
