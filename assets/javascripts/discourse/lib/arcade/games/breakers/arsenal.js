import { drawFrame } from "./art.js";
import { drawGlow, drawWave } from "./glow.js";

// The stranger half of what the ship can shoot with. Each has a level from 1,
// like everything in weapons.js, which calls this.
export const ARSENAL_GAPS = {
  wave: 0.3,
  ricochet: 0.42,
  acid: 0.55,
  arc: 0.6,
  claw: 1.2,
  cluster: 1.15,
  pod: 0.3,
  rail: 1.7,
  vortex: 5,
};
const ARC_REACH = 620;
const ARC_JUMP = 330;
const WAVE_SWING = 85;
const WAVE_BEAT = 9;
const ACID_SECONDS = 3;
const CLAW_SECONDS = 0.55;
const RAIL_WIDTH = 34;
const VORTEX_REACH = 210;
const VORTEX_SECONDS = 2.6;
const VORTEX_DAMAGE = 7;

function away(a, b) {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

// Everything that can be aimed at right now.
function targetsOf({ foes, guardian }) {
  return [
    ...foes.filter(({ y, gone }) => y > 0 && !gone),
    ...(guardian?.weakSpots ?? []).map((spot) => ({ ...spot, weak: true })),
  ];
}

function nearest(spots, from, reach) {
  let best = null;
  let least = reach;
  spots.forEach((spot) => {
    const far = away(spot, from);
    if (far < least) {
      least = far;
      best = spot;
    }
  });
  return best;
}

function strikeSpot(game, spot, damage) {
  if (spot.weak) {
    game.hurtGuardian(spot, 4, damage);
  } else {
    game.hitFoe(spot, damage);
  }
}

export function podsOf({ ship, fitted }) {
  return [-1, 1].slice(0, fitted.pod ?? 0).map((side) => ({
    x: ship.x + side * 64,
    y: ship.y + 34,
  }));
}

export function fireArsenal(game, { due, has, shot, power }) {
  const { ship } = game;
  if (due("wave")) {
    game.play("wave_gun", { x: ship.x });
    for (let i = 0; i < has("wave"); i++) {
      [-1, 1].forEach((side) =>
        shot(0, -56 - i * 40, 0, {
          damage: 1.4,
          wave: side,
          colour: "200 90 255",
          size: 1.3,
        })
      );
    }
  }
  if (due("ricochet")) {
    game.play("ricochet", { x: ship.x });
    for (let i = 1; i <= has("ricochet"); i++) {
      [-1, 1].forEach((side) =>
        shot(side * 26, -30, side * (0.35 + i * 0.3), {
          damage: 1.6,
          bounces: 2 + has("ricochet"),
          colour: "90 255 200",
          size: 1.2,
        })
      );
    }
  }
  if (due("acid")) {
    game.play("acid", { x: ship.x });
    const count = 1 + has("acid");
    for (let i = 0; i < count; i++) {
      shot(0, -50, (i - (count - 1) / 2) * 0.16, {
        damage: 1,
        speed: 950,
        acid: 2 + has("acid") * 2,
      });
    }
  }
  if (due("claw")) {
    game.play("claw", { x: ship.x });
    for (let i = 0; i < has("claw"); i++) {
      const angle = has("claw") > 1 ? (i ? 0.3 : -0.3) : 0;
      shot(0, -50, angle, {
        damage: 5,
        speed: 1_300,
        claw: true,
        hits: new Set(),
      });
    }
  }
  if (due("cluster")) {
    game.play("cluster", { x: ship.x });
    shot(0, -50, 0, {
      damage: 4,
      speed: 900,
      lasts: 0.8,
      cluster: 6 + has("cluster") * 4,
    });
  }
  if (has("pod")) {
    const pods = podsOf(game);
    const target = nearest(targetsOf(game), ship, 1_100);
    if (target && due("pod")) {
      const spots = pods.length ? pods : [{ x: ship.x, y: ship.y }];
      spots.forEach(({ x, y }) => {
        const angle = Math.atan2(target.x - x, y - target.y);
        shot(x - ship.x, y - ship.y, angle, {
          damage: 1.3,
          colour: "255 225 90",
        });
      });
      ship.podTurn = Math.atan2(target.x - ship.x, ship.y - target.y);
      game.play("pod", { x: ship.x });
    }
  }
  if (due("rail")) {
    fireRail(game, 7 + has("rail") * 7 * power);
  }
  if (
    has("arc") &&
    targetsOf(game).some((spot) => away(spot, ship) < ARC_REACH)
  ) {
    if (due("arc")) {
      fireArc(game, 1 + has("arc") * 2, (1.5 + has("arc")) * power);
    }
  }
  if (due("vortex")) {
    game.play("vortex", { x: ship.x });
    shot(0, -90, 0, {
      speed: 260,
      vortex: VORTEX_REACH * (0.8 + has("vortex") * 0.2),
      lasts: VORTEX_SECONDS,
      damage: VORTEX_DAMAGE * has("vortex"),
    });
  }
}

// A beam through everything ahead, walls and all.
function fireRail(game, damage) {
  const { ship } = game;
  game.play("rail", { x: ship.x });
  game.bolts.push({
    rail: true,
    x: ship.x,
    y: ship.y - 60,
    age: 0,
    life: 0.35,
  });
  targetsOf(game)
    .filter(
      ({ x, y, radius }) =>
        y < ship.y && Math.abs(x - ship.x) < radius + RAIL_WIDTH / 2
    )
    .forEach((spot) => strikeSpot(game, spot, damage));
}

// Lightning that jumps from one to the next.
function fireArc(game, jumps, damage) {
  const { ship } = game;
  const points = [{ x: ship.x, y: ship.y - 50 }];
  const left = targetsOf(game);
  for (let i = 0; i < jumps; i++) {
    const spot = nearest(left, points.at(-1), i ? ARC_JUMP : ARC_REACH);
    if (!spot) {
      break;
    }
    left.splice(left.indexOf(spot), 1);
    points.push({ x: spot.x, y: spot.y });
    strikeSpot(game, spot, damage);
  }
  game.play("arc", { x: ship.x });
  game.bolts.push({ points, age: 0, life: 0.18 });
}

// Moves the shots that don't just fly straight on.
export function guideShot(game, shot, dt) {
  const { ship, width } = game;
  if (shot.wave) {
    shot.dx =
      Math.cos(shot.age * WAVE_BEAT) * WAVE_SWING * WAVE_BEAT * shot.wave;
  }
  if (shot.bounces > 0) {
    if ((shot.x < 8 && shot.dx < 0) || (shot.x > width - 8 && shot.dx > 0)) {
      shot.dx *= -1;
      shot.bounces -= 1;
    } else if (shot.y < 8 && shot.dy < 0) {
      shot.dy *= -1;
      shot.bounces -= 1;
    }
  }
  if (shot.claw && shot.age > CLAW_SECONDS && ship) {
    if (!shot.back) {
      shot.back = true;
      shot.hits.clear();
    }
    const far = Math.max(away(ship, shot), 1);
    shot.dx = ((ship.x - shot.x) / far) * 1_300;
    shot.dy = ((ship.y - shot.y) / far) * 1_300;
    shot.caught = far < 40;
  }
  if (shot.vortex) {
    swallow(game, shot, dt);
  }
}

// Pulls in and grinds down whatever comes near, shots included.
function swallow(game, shot, dt) {
  const { x, y, vortex: reach } = shot;
  game.enemyShots = game.enemyShots.filter(
    (other) => away(other, shot) > reach
  );
  game.foes
    .filter((foe) => !foe.gone && away(foe, shot) < reach + foe.radius)
    .forEach((foe) => {
      if (!foe.grounded) {
        foe.x += (x - foe.x) * dt * 2.5;
        foe.y += (y - foe.y) * dt * 2.5;
      }
      game.hitFoe(foe, shot.damage * dt);
    });
  game.hurtGuardian(shot, reach * 0.6, shot.damage * dt);
}

// Off a wall, by the side it came from.
export function bounce(game, shot) {
  const before = { x: shot.x - shot.dx / 60, y: shot.y - shot.dy / 60 };
  if (game.cellAt(before.x, shot.y).cell) {
    shot.dy *= -1;
  } else {
    shot.dx *= -1;
  }
  Object.assign(shot, before);
  shot.bounces -= 1;
  game.play("ricochet", { x: shot.x, volume: 0.5, rate: 1.4, gap: 0.1 });
}

export function corrode(foe, acid) {
  foe.acid = { left: ACID_SECONDS, damage: acid };
}

export function stepAcid(game, dt) {
  game.foes.forEach((foe) => {
    if (foe.acid) {
      foe.acid.left -= dt;
      game.hitFoe(foe, foe.acid.damage * dt);
      if (foe.acid.left <= 0) {
        foe.acid = null;
      }
    }
  });
}

// What is left of a bomb: splinters to all sides.
export function splinters({ x, y, cluster }) {
  return Array.from({ length: cluster }, (_, index) => {
    const angle = (index / cluster) * Math.PI * 2;
    return {
      x,
      y,
      dx: Math.sin(angle) * 900,
      dy: -Math.cos(angle) * 900,
      damage: 2,
      age: 0,
      size: 1.1,
      lasts: 0.55,
      colour: "255 170 60",
    };
  });
}

// Returns true if it was one of these.
export function drawArsenalShot(context, game, shot) {
  const { x, y, dx, dy, age } = shot;
  if (shot.claw) {
    drawGlow(context, { x, y, radius: 50, colour: "255 120 60", alpha: 0.7 });
    drawFrame(context, "foes", {
      row: 15,
      column: 6,
      x,
      y,
      turn: age * 22,
      size: 0.36,
    });
    return true;
  }
  if (shot.cluster) {
    const turn = Math.atan2(dy, dx) + Math.PI / 2;
    drawFrame(context, "foes", { row: 15, column: 3, x, y, turn, size: 0.34 });
    drawGlow(context, {
      x,
      y: y + 36,
      radius: 28,
      long: 1.5,
      colour: "255 150 50",
    });
    return true;
  }
  if (shot.acid) {
    const wobble = 1 + 0.2 * Math.sin(age * 40);
    drawGlow(context, { x, y, radius: 34, colour: "150 255 30" });
    context.fillStyle = "#c8ff5a";
    context.beginPath();
    context.ellipse(x, y, 9 * wobble, 13 / wobble, 0, 0, Math.PI * 2);
    context.fill();
    return true;
  }
  if (shot.vortex) {
    const share = Math.min(age * 4, (shot.lasts - age) * 4, 1);
    const radius = shot.vortex * share;
    drawGlow(context, {
      x,
      y,
      radius: radius * 1.2,
      colour: "120 60 255",
      alpha: 0.8,
    });
    for (let i = 0; i < 3; i++) {
      const phase = (age * 1.6 + i / 3) % 1;
      drawWave(context, {
        x,
        y,
        radius: Math.max(radius * (1 - phase), 1),
        colour: "170 120 255",
        alpha: phase * 0.8,
        wide: 5,
      });
    }
    context.fillStyle = "#05020c";
    context.beginPath();
    context.arc(x, y, 26 * share, 0, Math.PI * 2);
    context.fill();
    return true;
  }
  return false;
}

export function drawPods(context, game) {
  const turn = game.ship.podTurn ?? 0;
  podsOf(game).forEach(({ x, y }) =>
    drawFrame(context, "foes", { row: 15, column: 7, x, y, turn, size: 0.3 })
  );
}

export function drawShield(context, { ship, time, fitted }) {
  if (!fitted.shield || !ship.shielded) {
    return;
  }
  const { x, y } = ship;
  const alpha = 0.5 + 0.15 * Math.sin(time * 5);
  drawGlow(context, { x, y, radius: 105, colour: "60 170 255", alpha: 0.45 });
  drawWave(context, {
    x,
    y,
    radius: 72,
    colour: "120 210 255",
    alpha,
    wide: 4,
  });
}

// A jagged line, new in every frame.
function drawLightning(context, from, to, time) {
  const steps = Math.max(Math.round(away(from, to) / 34), 2);
  context.beginPath();
  context.moveTo(from.x, from.y);
  for (let i = 1; i < steps; i++) {
    const share = i / steps;
    context.lineTo(
      from.x + (to.x - from.x) * share + Math.sin(time * 173 + i * 9.1) * 17,
      from.y + (to.y - from.y) * share + Math.cos(time * 211 + i * 7.3) * 17
    );
  }
  context.lineTo(to.x, to.y);
  context.stroke();
}

export function drawBolts(context, { bolts, time }) {
  context.save();
  context.globalCompositeOperation = "lighter";
  bolts.forEach(({ rail, points, x, y, age, life }) => {
    const share = 1 - age / life;
    if (rail) {
      [
        ["80 160 255", RAIL_WIDTH * 1.6, 0.35],
        ["170 220 255", RAIL_WIDTH * 0.7, 0.7],
        ["255 255 255", RAIL_WIDTH * 0.25, 1],
      ].forEach(([colour, wide, alpha]) => {
        context.fillStyle = `rgb(${colour} / ${Math.round(alpha * share * 100)}%)`;
        context.fillRect(x - (wide * share) / 2, 0, wide * share, y);
      });
      drawGlow(context, {
        x,
        y,
        radius: 90,
        colour: "150 210 255",
        alpha: share,
      });
      return;
    }
    [
      ["90 140 255", 11, 45],
      ["225 240 255", 3.5, 100],
    ].forEach(([colour, wide, alpha]) => {
      context.strokeStyle = `rgb(${colour} / ${alpha}%)`;
      context.lineWidth = wide;
      for (let i = 1; i < points.length; i++) {
        drawLightning(context, points[i - 1], points[i], time);
      }
    });
    points
      .slice(1)
      .forEach((spot) =>
        drawGlow(context, {
          ...spot,
          radius: 52,
          colour: "120 170 255",
          alpha: share,
        })
      );
  });
  context.restore();
}
