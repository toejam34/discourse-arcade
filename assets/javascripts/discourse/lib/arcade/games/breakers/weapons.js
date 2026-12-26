import { drawGlow } from "../../glow.js";
import { ARSENAL_GAPS, drawPods, fireArsenal } from "./arsenal.js";
import { drawFrame } from "./art.js";

// Everything the ship can shoot with. All of it fires at once, and each kind
// can be fitted a few times. It has a level for each time, from 1.
const FIRE_GAP = 0.19;
const RAPID = 0.76;
const SHOT_SPEED = 1_700;
const GAPS = {
  cannon: 0.36,
  laser: 0.24,
  flamer: 0.07,
  launcher: 0.7,
  rockets: 0.95,
  mines: 0.45,
  ...ARSENAL_GAPS,
};
const MINE_SECONDS = 1.5;
const MINE_REACH = 120;
const SAW_REACH = 92;
const SAW_DAMAGE = 9;
const BALL_DAMAGE = 12;
// The ball moves this many times as far as the ship does.
const BALL_SWING = 4;
const BALL_RADIUS = 30;

// While tasting everything, every weapon is at least at this level.
const TASTE = 1;
const TASTED = [
  "nose",
  "rapid",
  "side",
  "tail",
  "double",
  "fan",
  "cannon",
  "laser",
  "flamer",
  "rockets",
  "launcher",
  "wave",
  "ricochet",
  "acid",
  "arc",
  "claw",
  "cluster",
  "rail",
];

export function levelOf(game, key) {
  const fitted = game.fitted[key] ?? 0;
  return game.taste > 0 && TASTED.includes(key)
    ? Math.max(fitted, TASTE)
    : fitted;
}

export function dronesOf(game) {
  const { ship, time } = game;
  return Array.from({ length: game.fitted.drones ?? 0 }, (_, index) => {
    const side = index ? 1 : -1;
    const trail = ship.trail?.[index] ?? ship;
    return {
      x: trail.x + side * 92,
      y: trail.y + 44 + Math.sin(time * 3 + index * 2) * 8,
    };
  });
}

export function sawsOf({ ship, time, fitted }) {
  const count = fitted.saw ?? 0;
  return Array.from({ length: count }, (_, index) => {
    const angle = time * 3.4 + (index / count) * Math.PI * 2;
    return {
      x: ship.x + Math.cos(angle) * SAW_REACH,
      y: ship.y + Math.sin(angle) * SAW_REACH,
    };
  });
}

// Counts down to the next shot of a kind.
function isDue(ship, key, gap, dt) {
  ship.due ??= {};
  ship.due[key] = (ship.due[key] ?? 0) - dt;
  if (ship.due[key] > 0) {
    return false;
  }
  ship.due[key] = gap;
  return true;
}

export function fire(game, dt) {
  const { ship, power } = game;
  const has = (key) => levelOf(game, key);
  const due = (key) => has(key) && isDue(ship, key, GAPS[key], dt);
  const shot = (x, y, angle, more = {}) => {
    const speed = more.speed ?? SHOT_SPEED;
    game.shots.push({
      x: ship.x + x,
      y: ship.y + y,
      dx: Math.sin(angle) * speed,
      dy: -Math.cos(angle) * speed,
      age: 0,
      size: 1,
      ...more,
      damage: (more.damage ?? 1) * power,
    });
  };

  if (isDue(ship, "guns", FIRE_GAP * RAPID ** has("rapid"), dt)) {
    const nose = has("nose");
    const kind = { damage: 1 + nose * 0.5, size: 1 + nose * 0.5 };
    const streams = 1 + has("double");
    for (let i = 0; i < streams; i++) {
      const x = (i - (streams - 1) / 2) * (18 + nose * 5);
      shot(x, -58 + Math.abs(x) * 0.5, 0, kind);
    }
    for (let i = 1; i <= has("fan"); i++) {
      [-1, 1].forEach((side) => shot(side * 14, -40, side * 0.24 * i));
    }
    // The first level fires one way, then two and three.
    const spread = (count) =>
      Array.from({ length: count }, (_, i) => (i - (count - 1) / 2) * 0.2);
    spread(has("side")).forEach((angle) => {
      shot(-58, 6, -Math.PI / 2 + angle);
      shot(58, 6, Math.PI / 2 + angle);
    });
    spread(has("tail")).forEach((angle) => shot(0, 62, Math.PI + angle));
    ship.round = (ship.round ?? 0) + 1;
    if (ship.round % 2) {
      const drones = dronesOf(game);
      if (drones.length) {
        game.play("drone", { x: drones[0].x });
      }
      drones.forEach(({ x, y }) =>
        shot(x - ship.x, y - ship.y - 30, 0, { colour: "120 255 190" })
      );
    }
    game.play(nose ? "gun_big" : "gun", {
      x: ship.x,
      volume: 0.75,
      // Every extra stream makes it a little heavier.
      rate: 1.06 - streams * 0.05,
    });
  }
  if (due("cannon")) {
    const damage = 1.5 + has("cannon");
    game.play("cannon", { x: ship.x, volume: 0.8 });
    [-25, 25].forEach((x) =>
      shot(x, -38, 0, { damage, size: 1.6, colour: "255 150 50" })
    );
  }
  if (due("laser")) {
    [0, -34, 34].slice(0, has("laser")).forEach((x) =>
      shot(x, -90, 0, {
        damage: 1.1,
        speed: 2_600,
        laser: true,
        hits: new Set(),
      })
    );
    game.play("laser", { x: ship.x, volume: 0.6 + has("laser") * 0.12 });
  }
  if (due("flamer")) {
    game.play("flame", { x: ship.x, gap: 0.16 });
    const wild = (game.random() - 0.5) * 0.36;
    const speed = 760 + has("flamer") * 130;
    shot(0, -54, wild, {
      damage: 0.45 + has("flamer") * 0.2,
      speed,
      flame: true,
      lasts: 0.5,
      hits: new Set(),
    });
  }
  if (due("launcher")) {
    const count = 1 + has("launcher");
    game.play("missile", { x: ship.x, volume: 0.85 });
    for (let i = 0; i < count; i++) {
      const x = (i - (count - 1) / 2) * 44;
      shot(x, -10, 0, { damage: 5, speed: 1_250, missile: true });
    }
  }
  if (due("rockets")) {
    [-1, 1].forEach((side) => {
      for (let i = 0; i < has("rockets"); i++) {
        shot(side * 48, 4, side * (0.6 + i * 0.7), { damage: 3, rocket: true });
      }
    });
    game.play("rocket", { x: ship.x });
  }
  fireArsenal(game, { due, has, shot, power });
  if (due("mines")) {
    game.play("mine_drop", { x: ship.x });
    game.mines.push({ x: ship.x, y: ship.y + 66, age: 0 });
  }
}

// What goes on whether the ship fires or not.
export function stepExtras(game, dt, moved) {
  const { ship, fitted, foes } = game;
  // Drones follow a little later.
  ship.trail ??= [ship, ship].map(({ x, y }) => ({ x, y }));
  ship.trail.forEach((spot, index) => {
    const share = Math.min(dt * (7 - index * 2), 1);
    spot.x += (ship.x - spot.x) * share;
    spot.y += (ship.y - spot.y) * share;
  });

  sawsOf(game).forEach((saw) => bash(game, saw, 22, SAW_DAMAGE * dt, "blade"));

  if (fitted.ball) {
    ship.ball ??= { x: 0, y: -100 };
    const { ball } = ship;
    const reach = 150 + fitted.ball * 80;
    // It swings out as the ship moves, and creeps back to its nose.
    ball.x += moved.x * (BALL_SWING - 1) + (0 - ball.x) * dt * 1.6;
    ball.y += moved.y * (BALL_SWING - 1) + (-100 - ball.y) * dt * 1.6;
    const far = Math.hypot(ball.x, ball.y);
    if (far > reach) {
      ball.x *= reach / far;
      ball.y *= reach / far;
    }
    bash(
      game,
      { x: ship.x + ball.x, y: ship.y + ball.y },
      BALL_RADIUS,
      BALL_DAMAGE * fitted.ball * dt,
      "ball"
    );
  }

  game.mines = game.mines.filter((mine) => {
    mine.age += dt;
    const close = foes.some(
      (foe) => Math.hypot(foe.x - mine.x, foe.y - mine.y) < foe.radius + 26
    );
    if (mine.age < MINE_SECONDS && !close) {
      return true;
    }
    game.explode(mine.x, mine.y, 1, { sound: "mine_blast" });
    game.blast(mine, MINE_REACH, 3 + 3 * (fitted.mines ?? 1));
    return false;
  });
}

// Something that hurts whatever it touches, and stops shots.
function bash(game, spot, radius, damage, sound) {
  const close = (other, reach) =>
    Math.hypot(other.x - spot.x, other.y - spot.y) < reach;
  const hit = game.foes.filter((foe) => close(foe, foe.radius + radius));
  if (hit.length) {
    game.play(sound, { x: spot.x, gap: 0.2 });
  }
  hit.forEach((foe) => game.hitFoe(foe, damage));
  game.enemyShots = game.enemyShots.filter((shot) => !close(shot, radius + 4));
}

export function drawShot(context, game, shot) {
  const { x, y, dx, dy, size, colour, age } = shot;
  const turn = Math.atan2(dy, dx) + Math.PI / 2;
  if (shot.rocket || shot.missile) {
    const behind = { x: x - dx * 0.035, y: y - dy * 0.035 };
    const scale = shot.missile ? 0.3 : 0.25;
    drawFrame(context, "foes", { row: 12, column: 2, x, y, turn, size: scale });
    drawGlow(context, { ...behind, radius: 20, colour: "255 150 50" });
    return;
  }
  if (shot.flame) {
    const share = age / shot.lasts;
    const radius = 16 + share * 46;
    const hot = share < 0.35 ? "255 230 140" : "255 120 30";
    drawGlow(context, { x, y, radius, colour: hot, alpha: 0.9 - share * 0.7 });
    return;
  }
  if (shot.laser) {
    drawGlow(context, { x, y, radius: 15, long: 6, turn, colour: "255 40 70" });
    context.save();
    context.translate(x, y);
    context.rotate(turn);
    context.fillStyle = "#ff3355";
    context.fillRect(-3.5, -70, 7, 140);
    context.fillStyle = "#ffe6ea";
    context.fillRect(-1.5, -66, 3, 132);
    context.restore();
    return;
  }
  const tint = colour ?? (game.taste > 0 ? "255 190 40" : "50 190 255");
  if (age < 0.04) {
    drawGlow(context, { x, y, radius: 26 * size, colour: tint });
  }
  drawGlow(context, { x, y, radius: 13 * size, long: 2.2, turn, colour: tint });
  context.save();
  context.translate(x, y);
  context.rotate(turn);
  [
    [`rgb(${tint})`, 3.6, 13],
    ["#fffbe8", 1.9, 9],
  ].forEach(([style, wide, long]) => {
    context.fillStyle = style;
    context.beginPath();
    context.ellipse(0, 0, wide * size, long * size, 0, 0, Math.PI * 2);
    context.fill();
  });
  context.restore();
}

export function drawMine(context, { x, y, age }, time) {
  const frame = { row: 13, column: 2, x, y, turn: Math.sin(x) };
  drawFrame(context, "foes", { ...frame, size: 0.24 + age * 0.03 });
  const alpha = 0.5 + 0.4 * Math.sin(time * (10 + age * 16));
  drawGlow(context, { x, y, radius: 34, colour: "255 70 50", alpha });
}

// Drones, blades and the ball, which fly along with the ship.
export function drawExtras(context, game) {
  drawPods(context, game);
  const { ship, time, fitted } = game;
  dronesOf(game).forEach(({ x, y }) => {
    drawGlow(context, {
      x,
      y: y + 30,
      radius: 16,
      long: 1.6,
      colour: "60 160 255",
    });
    drawFrame(context, "foes", { row: 13, column: 4, x, y, size: 0.34 });
  });
  sawsOf(game).forEach((saw) => {
    drawFrame(context, "foes", {
      row: 12,
      column: 3,
      ...saw,
      turn: time * 16,
      size: 0.34,
    });
    drawGlow(context, { ...saw, radius: 44, colour: "80 190 255" });
  });
  if (fitted.ball && ship.ball) {
    const x = ship.x + ship.ball.x;
    const y = ship.y + ship.ball.y;
    const size = 0.3 + fitted.ball * 0.08;
    drawFrame(context, "foes", {
      row: 13,
      column: 3,
      x,
      y,
      turn: Math.floor(time * 20) * 2.4,
      size,
    });
    drawGlow(context, {
      x,
      y,
      radius: 62,
      colour: "110 170 255",
      alpha: 0.75 + 0.25 * Math.sin(time * 31),
    });
  }
}
