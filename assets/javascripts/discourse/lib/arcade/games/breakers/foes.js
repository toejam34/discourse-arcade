import { drawGlow } from "../../glow.js";
import { drawFrame } from "./art.js";
import { CELL } from "./levels.js";

// What crawls out of the dark. Each has a row on the sheet of pictures. Those on the
// ground move along with it.
const ROWS = {
  saucer: 0,
  stinger: 1,
  ray: 2,
  worm: 3,
  segment: 4,
  turret: 5,
  spore: 7,
  fighter: 8,
  carrier: 9,
};
const GUN = 6;
const FRAMES = 8;
// The lamps that shine on some of them.
const LAMPS = {
  saucer: "170 255 60",
  stinger: "255 80 60",
  ray: "90 255 190",
  worm: "255 190 50",
  spore: "255 110 50",
  turret: "255 150 60",
  fighter: "80 200 255",
  carrier: "255 180 50",
};

const KINDS = {
  saucer: { health: 1, radius: 20, points: 50, crystals: 1, frames: 10 },
  stinger: { health: 3, radius: 21, points: 120, crystals: 2, frames: 6 },
  ray: { health: 2, radius: 22, points: 80, crystals: 1, frames: 16 },
  worm: { health: 8, radius: 20, points: 400, crystals: 4, frames: 12 },
  segment: { health: 2, radius: 16, points: 60, crystals: 1, frames: 0 },
  turret: {
    health: 5,
    radius: 22,
    points: 200,
    crystals: 3,
    frames: 0,
    grounded: true,
  },
  spore: {
    health: 2,
    radius: 16,
    points: 90,
    crystals: 1,
    frames: 3,
    grounded: true,
  },
  fighter: { health: 3, radius: 20, points: 150, crystals: 2, frames: 14 },
  lasher: {
    health: 6,
    radius: 20,
    points: 180,
    crystals: 3,
    frames: 0,
    grounded: true,
  },
  carrier: { health: 5, radius: 28, points: 150, crystals: 0, frames: 4 },
};
const QUICK = 1.75;
const SEGMENTS = 13;
const SEGMENT_GAP = 0.12;
const LASHER_LINKS = 7;
const SPORE_WAKES = 150;
// One in so many of the smaller ones shoots, too. Further down, more do.
const GUNS = [5, 2, 1];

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

// Which creatures arrive in a wave. Those on the ground need a place on it.
export function spawn(kind, { width, height, random, row, rowY, level }) {
  const between = (low, high) => low + random() * (high - low);
  const side = random() < 0.5 ? -1 : 1;
  const middle = between(width * 0.35, width * 0.65);
  const every = GUNS[Math.min(level, 2)];
  const armed = (i) => ({
    armed: i % every === 0,
    wait: between(0.5, 1.6),
  });
  // Across the screen, from one side.
  const across = (from, length) => {
    const x = from > 0 ? -40 : width + 40;
    const y = between(0.1, 0.35) * height;
    return Array.from({ length }, (_, i) =>
      make("saucer", x - from * i * 70, y - i * 16, {
        dx: from * 170,
        dy: 60,
        ...armed(i),
      })
    );
  };
  const worm = (centre, way) => {
    const head = make("worm", centre, -40, {
      middle: centre,
      side: way,
      path: [],
    });
    const segments = Array.from({ length: SEGMENTS }, (_, i) =>
      make("segment", centre, -60, { head, behind: (i + 1) * SEGMENT_GAP })
    );
    return [...segments.reverse(), head];
  };
  const stingers = (length) =>
    Array.from({ length }, (_, i) =>
      make(
        "stinger",
        middle + (i - (length - 1) / 2) * 140,
        -50 - (i % 2) * 70,
        armed(i)
      )
    );
  const fighters = (length) =>
    Array.from({ length }, (_, i) => {
      const at = i - (length - 1) / 2;
      return make("fighter", width / 2 + at * 180, -50 - Math.abs(at) * 65, {
        wait: 0.7 + i * 0.3,
        side: i % 2 ? 1 : -1,
      });
    });
  switch (kind) {
    case "saucers":
      return Array.from({ length: 10 }, (_, i) =>
        make("saucer", middle, -40 - i * 62, {
          dx: side * 95,
          ...armed(i),
        })
      );
    case "flank":
      return across(side, 9);
    case "pincer":
      return [...across(-1, 7), ...across(1, 7)];
    // From behind.
    case "swarm":
      return Array.from({ length: 8 }, (_, i) =>
        make(
          "ray",
          side > 0 ? width * 0.2 : width * 0.8,
          height + 40 + i * 55,
          {
            middle: side > 0 ? width * 0.22 : width * 0.78,
            phase: i * 0.45,
            side,
            up: true,
          }
        )
      );
    // An arm that grows out of a wall.
    case "lashers":
      return [0, row.length - 1]
        .filter((column) => row[column])
        .map((column) => {
          const out = column ? -1 : 1;
          let edge = column;
          while (row[edge + out]) {
            edge += out;
          }
          const root = { x: (edge + 0.5) * CELL, y: rowY + CELL / 2 };
          return make("lasher", root.x, root.y, {
            root,
            out,
            phase: random() * 6,
          });
        })
        .filter(({ root, out }) => (width / 2 - root.x) * out > 60);
    case "rays":
      return Array.from({ length: 10 }, (_, i) =>
        make("ray", middle, -40 - i * 58, {
          middle,
          phase: i * 0.5,
          side,
          ...armed(level < 1 ? 1 : i),
        })
      );
    case "stingers":
      return stingers(6);
    case "fighters":
      return fighters(7);
    // The large ones and the fast ones together.
    case "escort":
      return [...fighters(4), ...stingers(4)];
    case "worm":
      return worm(middle, side);
    case "worms":
      return [...worm(width * 0.28, 1), ...worm(width * 0.72, -1)];
    case "carrier":
      return [make("carrier", middle, -60, { middle, cargo: true })];
    case "spores":
      return Array.from({ length: 8 }, (_, i) =>
        make("spore", width * (0.1 + i * 0.115), rowY - (i % 3) * 90)
      ).filter(({ x }) => !row[Math.floor(x / CELL)]);
    default:
      return row
        .map((cell, column) => ({ cell, column }))
        .filter(({ cell }) => cell && cell.health === undefined)
        .filter((_, index, all) => index % 3 === 0 || index === all.length - 1)
        .map(({ column }) =>
          make("turret", (column + 0.5) * CELL, rowY + CELL / 2, {
            wait: between(0.3, 1.1),
          })
        );
  }
}

// Moves one of them. The game says where the player is and takes the shots.
export function stepFoe(foe, dt, game) {
  foe.age += dt;
  foe.wait -= dt;
  foe.hitFor -= dt;
  const { target, width } = game;
  // The field is large, so everything on it is quick.
  const pace = game.pace * QUICK;
  const toX = target.x - foe.x;
  const toY = target.y - foe.y;
  const away = Math.max(Math.hypot(toX, toY), 1);

  // Those that carry a gun, once they are well in view.
  if (foe.armed && foe.wait <= 0 && foe.y > 40 && foe.y < game.height * 0.6) {
    foe.wait = 2.6 / game.pace;
    game.shootAt(foe, 190);
  }

  switch (foe.kind) {
    case "saucer":
      foe.x += foe.dx * pace * dt;
      foe.y += (foe.dy ?? 135) * pace * dt;
      if ((foe.x < 45 && foe.dx < 0) || (foe.x > width - 45 && foe.dx > 0)) {
        foe.dx *= -1;
      }
      foe.turn = Math.atan2(-foe.dx, foe.dy ?? 135);
      break;
    case "ray":
      foe.y += (foe.up ? -125 : 105) * pace * dt;
      foe.turn = foe.up ? Math.PI : 0;
      if (foe.up && foe.y < -80) {
        foe.gone = true;
      }
      foe.x =
        foe.middle +
        Math.sin(foe.age * 2.2 * game.pace + foe.phase) * 290 * foe.side;
      break;
    case "stinger":
      foe.x += (toX / away) * 85 * pace * dt;
      foe.y += (Math.max(toY / away, 0.35) * 85 + 25) * pace * dt;
      foe.turn = Math.atan2(-toX, Math.max(toY, 60)) * 0.7;
      break;
    case "fighter":
      foe.y += (foe.age < 1.4 ? 150 : 45) * pace * dt;
      foe.x += Math.sin(foe.age * 1.9) * 260 * foe.side * dt;
      if (foe.wait <= 0 && foe.y > 20 && foe.y < game.height * 0.7) {
        foe.wait = 1.4 / game.pace;
        game.shootAt(foe, 210);
        // Deeper in the hive they spread their shots.
        for (let i = 1; i <= Math.min(game.level - 1, 2); i++) {
          [-0.16, 0.16].forEach((lean) => game.shootAt(foe, 210, lean * i));
        }
      }
      break;
    case "worm": {
      foe.y += 78 * pace * dt;
      const before = foe.x;
      foe.x = foe.middle + Math.sin(foe.age * 1.6 * game.pace) * 330 * foe.side;
      foe.turn = Math.atan2(before - foe.x, 78 * pace * dt) * 0.8;
      foe.path.push({ x: foe.x, y: foe.y, age: foe.age, turn: foe.turn });
      break;
    }
    case "segment": {
      // The body follows the track of the head, even after it is gone.
      const { path } = foe.head;
      const at = foe.age - foe.behind;
      const spot = path.find(({ age }) => age >= at);
      if (at > 0 && spot) {
        foe.turn = spot.turn;
        foe.x = spot.x;
        foe.y = spot.y;
      } else if (at > 0) {
        foe.y += 190 * QUICK * dt;
      }
      break;
    }
    case "turret":
      foe.turn = Math.atan2(-toX, toY);
      if (foe.wait <= 0 && foe.y > 0 && foe.y < game.height - 120) {
        foe.wait = 1.6 / game.pace;
        game.shootAt(foe, 190);
      }
      break;
    case "lasher": {
      // It feels around, and strikes at whatever comes close.
      const { root, out } = foe;
      const near = Math.hypot(target.x - root.x, target.y - root.y) < 420;
      const beat = Math.sin(
        foe.age * (near ? 2.6 : 1.3) * game.pace + foe.phase
      );
      if (near && beat > 0.8 && !foe.struck) {
        game.play("lash", { x: foe.x });
      }
      foe.struck = beat > 0.8;
      const long = 150 + (near ? 150 : 50) * beat;
      const rest = out > 0 ? 0 : Math.PI;
      const wanted = Math.atan2(target.y - root.y, (target.x - root.x) * out);
      const lean = Math.max(-0.9, Math.min(0.9, near ? wanted : beat * 0.5));
      foe.angle ??= 0;
      foe.angle += (lean - foe.angle) * Math.min(dt * 2.4, 1);
      const angle = rest + foe.angle * out;
      foe.x = root.x + Math.cos(angle) * long;
      foe.y = root.y + Math.sin(angle) * long;
      foe.turn = angle - Math.PI / 2;
      break;
    }
    case "spore":
      foe.turn = Math.sin(foe.age * 1.3 + foe.x) * 0.4;
      if (away < SPORE_WAKES) {
        game.wreck(foe);
      }
      break;
    case "carrier":
      foe.y += 62 * pace * dt;
      foe.x = foe.middle + Math.sin(foe.age * 0.9) * 200;
      break;
  }
}

// A chain that sags and sways between the wall and its claw.
function drawLasher(context, { root, x, y, turn, age, phase, hitFor }) {
  const sway = Math.sin(age * 2 + phase) * 26;
  const spot = (share) => ({
    x: root.x + (x - root.x) * share,
    y: root.y + (y - root.y) * share + Math.sin(share * Math.PI) * sway,
  });
  for (let link = 0; link < LASHER_LINKS; link++) {
    const from = spot(link / LASHER_LINKS);
    const to = spot((link + 1) / LASHER_LINKS);
    drawFrame(context, "limbs", {
      x: (from.x + to.x) / 2,
      y: (from.y + to.y) / 2,
      turn: Math.atan2(to.y - from.y, to.x - from.x) + Math.PI / 2,
      size: 0.38 - link * 0.02,
    });
  }
  const claw = { column: 1, x, y, turn, size: 0.44 };
  drawFrame(context, "limbs", claw);
  if (hitFor > 0) {
    context.globalCompositeOperation = "lighter";
    drawFrame(context, "limbs", { ...claw, alpha: 0.7 });
    context.globalCompositeOperation = "source-over";
  }
}

export function drawFoe(context, foe, time, shadow = 0) {
  if (foe.kind === "lasher") {
    drawLasher(context, foe);
    return;
  }
  const { kind, x, y, turn, frames, hitFor } = foe;
  const size = kind === "carrier" ? 0.6 : 0.5;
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
    const alpha = 0.3 + 0.15 * Math.sin(time * 7 + x * 0.05);
    drawGlow(context, { x, y, radius: 36, colour: LAMPS[kind], alpha });
  }
  if (foe.acid) {
    drawGlow(context, { x, y, radius: 48, colour: "150 255 30", alpha: 0.8 });
  }
  if (hitFor > 0) {
    context.globalCompositeOperation = "lighter";
    drawFrame(context, "foes", { ...frame, turn: turned, alpha: 0.7 });
    context.globalCompositeOperation = "source-over";
  }
}
