import { drawFrame } from "./art.js";
import { drawGlow } from "./glow.js";
import { CELL } from "./levels.js";

// The rogue machines. Each has a row on the sheet of pictures. Those on the
// ground move along with it.
const ROWS = {
  tyre: 0,
  grabber: 1,
  fan: 2,
  drill: 3,
  drum: 4,
  turret: 5,
  mine: 7,
  wasp: 8,
  hauler: 9,
};
const GUN = 6;
const FRAMES = 8;
// The lamps that shine on some of them.
const LAMPS = {
  tyre: "255 60 30",
  grabber: "255 190 40",
  fan: "90 220 255",
  drill: "255 60 30",
  mine: "255 50 30",
  turret: "255 190 60",
  wasp: "150 255 80",
  hauler: "60 160 255",
};

const KINDS = {
  tyre: { health: 1, radius: 20, points: 50, bolts: 1, frames: 10 },
  grabber: { health: 3, radius: 21, points: 120, bolts: 2, frames: 6 },
  fan: { health: 2, radius: 22, points: 80, bolts: 1, frames: 16 },
  drill: { health: 8, radius: 20, points: 400, bolts: 4, frames: 12 },
  drum: { health: 2, radius: 16, points: 60, bolts: 1, frames: 0 },
  turret: {
    health: 5,
    radius: 22,
    points: 200,
    bolts: 3,
    frames: 0,
    grounded: true,
  },
  mine: {
    health: 2,
    radius: 16,
    points: 90,
    bolts: 1,
    frames: 3,
    grounded: true,
  },
  wasp: { health: 3, radius: 20, points: 150, bolts: 2, frames: 14 },
  hauler: { health: 5, radius: 28, points: 150, bolts: 0, frames: 4 },
};
const DRUMS = 7;
const DRUM_GAP = 0.2;
const MINE_WAKES = 105;

function make(kind, x, y, more = {}) {
  return {
    kind,
    x,
    y,
    ...KINDS[kind],
    age: 0,
    wait: 1,
    turn: 0,
    hitFor: 0,
    ...more,
  };
}

// Which machines arrive in a wave. Those on the ground need a place on it.
export function spawn(kind, { width, random, row, rowY }) {
  const between = (low, high) => low + random() * (high - low);
  const side = random() < 0.5 ? -1 : 1;
  const middle = between(width * 0.35, width * 0.65);
  switch (kind) {
    case "tyres":
      return Array.from({ length: 5 }, (_, i) =>
        make("tyre", middle, -40 - i * 55, { dx: side * 90 })
      );
    case "fans":
      return Array.from({ length: 5 }, (_, i) =>
        make("fan", middle, -40 - i * 50, { middle, phase: i * 0.5, side })
      );
    case "grabbers":
      return Array.from({ length: 3 }, (_, i) =>
        make("grabber", middle + (i - 1) * 90, -50 - (i % 2) * 60)
      );
    case "wasps":
      return Array.from({ length: 3 }, (_, i) =>
        make("wasp", width / 2 + (i - 1) * 130, -50 - i * 70, {
          wait: 0.8 + i * 0.4,
          side: i % 2 ? 1 : -1,
        })
      );
    case "drill": {
      const head = make("drill", middle, -40, { middle, side, path: [] });
      const drums = Array.from({ length: DRUMS }, (_, i) =>
        make("drum", middle, -60, { head, behind: (i + 1) * DRUM_GAP, turn: i })
      );
      return [...drums.reverse(), head];
    }
    case "hauler":
      return [make("hauler", middle, -60, { middle, cargo: true })];
    case "mines":
      return Array.from({ length: 4 }, (_, i) =>
        make("mine", width * (0.24 + i * 0.17), rowY - (i % 2) * 90)
      ).filter(({ x }) => !row[Math.floor(x / CELL)]);
    default:
      return row
        .map((cell, column) => ({ cell, column }))
        .filter(({ cell }) => cell && cell.health === undefined)
        .filter((_, index, all) => index === 0 || index === all.length - 1)
        .map(({ column }) =>
          make("turret", (column + 0.5) * CELL, rowY + CELL / 2, {
            wait: between(0.5, 1.5),
          })
        );
  }
}

// Moves one machine. The game says where the player is and takes the shots.
export function stepFoe(foe, dt, game) {
  foe.age += dt;
  foe.wait -= dt;
  foe.hitFor -= dt;
  const { target, width, pace } = game;
  const toX = target.x - foe.x;
  const toY = target.y - foe.y;
  const away = Math.max(Math.hypot(toX, toY), 1);

  switch (foe.kind) {
    case "tyre":
      foe.x += foe.dx * pace * dt;
      foe.y += 135 * pace * dt;
      if ((foe.x < 45 && foe.dx < 0) || (foe.x > width - 45 && foe.dx > 0)) {
        foe.dx *= -1;
      }
      foe.turn += (foe.dx > 0 ? 6 : -6) * dt;
      break;
    case "fan":
      foe.y += 105 * pace * dt;
      foe.x =
        foe.middle +
        Math.sin(foe.age * 2.2 * pace + foe.phase) * 150 * foe.side;
      break;
    case "grabber":
      foe.x += (toX / away) * 85 * pace * dt;
      foe.y += (Math.max(toY / away, 0.35) * 85 + 25) * pace * dt;
      foe.turn += 2.4 * dt;
      break;
    case "wasp":
      foe.y += (foe.age < 1.4 ? 150 : 45) * pace * dt;
      foe.x += Math.sin(foe.age * 1.9) * 110 * foe.side * dt;
      if (foe.wait <= 0 && foe.y > 20 && foe.y < game.height * 0.7) {
        foe.wait = 1.7 / pace;
        game.shootAt(foe, 210);
      }
      break;
    case "drill": {
      foe.y += 78 * pace * dt;
      const before = foe.x;
      foe.x = foe.middle + Math.sin(foe.age * 1.6 * pace) * 180 * foe.side;
      foe.turn = Math.atan2(before - foe.x, 78 * pace * dt) * 0.8;
      foe.path.push({ x: foe.x, y: foe.y, age: foe.age });
      break;
    }
    case "drum": {
      // Drums follow the track of the drill, even after it is gone.
      const { path } = foe.head;
      const at = foe.age - foe.behind;
      const spot = path.find(({ age }) => age >= at);
      if (at > 0 && spot) {
        foe.x = spot.x;
        foe.y = spot.y;
      } else if (at > 0) {
        foe.y += 190 * dt;
      }
      break;
    }
    case "turret":
      foe.turn = Math.atan2(-toX, toY);
      if (foe.wait <= 0 && foe.y > 0 && foe.y < game.height - 120) {
        foe.wait = 2.1 / pace;
        game.shootAt(foe, 190);
      }
      break;
    case "mine":
      foe.turn += 0.8 * dt;
      if (away < MINE_WAKES) {
        game.wreck(foe);
      }
      break;
    case "hauler":
      foe.y += 62 * dt;
      foe.x = foe.middle + Math.sin(foe.age * 0.9) * 90;
      break;
  }
}

export function drawFoe(context, foe, time, shadow = 0) {
  const { kind, x, y, turn, frames, hitFor } = foe;
  const size = kind === "hauler" ? 0.5 : 0.41;
  const column = Math.floor(time * frames * 2) % FRAMES;
  const turned = kind === "turret" ? 0 : turn;
  const frame = { row: ROWS[kind], column, x, y, size };
  if (shadow) {
    if (!foe.grounded) {
      drawFrame(context, "foes", { ...frame, turn: turned, shadow });
    }
    return;
  }
  drawFrame(context, "foes", { ...frame, turn: turned });
  if (kind === "turret") {
    drawFrame(context, "foes", { ...frame, row: GUN, turn });
  }
  if (LAMPS[kind]) {
    const alpha = 0.4 + 0.2 * Math.sin(time * 7 + x * 0.05);
    drawGlow(context, { x, y, radius: 34, colour: LAMPS[kind], alpha });
  }
  if (hitFor > 0) {
    context.globalCompositeOperation = "lighter";
    drawFrame(context, "foes", { ...frame, turn: turned, alpha: 0.7 });
    context.globalCompositeOperation = "source-over";
  }
}
