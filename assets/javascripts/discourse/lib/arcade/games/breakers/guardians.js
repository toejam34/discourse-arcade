import { drawFrame } from "./art.js";

// The large machines at the middle and the end of every level. They are
// armoured, apart from a glowing core that shows now and then, or once other
// parts are broken. Positions are relative to the middle of the machine.
const SIZE = 0.65;
// From the units that the machines were modelled in to those of the field.
const UNIT = 10 * SIZE;

const CRANE = 5;
const KINDS = [
  // The press: the core shows when the jaws open.
  {
    health: 66,
    core: { x: 0, y: 2.6, radius: 4.4 },
    body: [
      { x: -12, y: 2, radius: 8 },
      { x: 12, y: 2, radius: 8 },
      { x: 0, y: -7, radius: 6 },
    ],
    closed: 3,
    open: 3.4,
    arms: [
      { x: -18, y: -7, tip: 3 },
      { x: 18, y: -7, tip: 3 },
    ],
    shots: ["aimed", "fan"],
  },
  // The furnace: turns, and throws sparks to all sides.
  {
    health: 120,
    core: { x: 0, y: 0, radius: 4.6 },
    body: [{ x: 0, y: 0, radius: 15 }],
    closed: 3.6,
    open: 3.2,
    arms: [],
    spins: 0.35,
    shots: ["ring", "spiral"],
  },
  // The pump: four valves have to be broken first.
  {
    health: 110,
    core: { x: 0, y: 0, radius: 5 },
    body: [{ x: 0, y: 0, radius: 9 }],
    valves: [
      { x: -13, y: -6 },
      { x: 13, y: -6 },
      { x: -13, y: 6 },
      { x: 13, y: 6 },
    ],
    arms: [],
    shots: ["jets", "aimed"],
  },
  // The harvester: charges down the field, and shows its core after that.
  {
    health: 150,
    core: { x: 0, y: -2.4, radius: 4.8 },
    body: [
      { x: -12, y: -2, radius: 8 },
      { x: 12, y: -2, radius: 8 },
      { x: -10, y: 8, radius: 6 },
      { x: 0, y: 9, radius: 5 },
      { x: 10, y: 8, radius: 6 },
    ],
    closed: 4.2,
    open: 3.4,
    charges: true,
    arms: [],
    shots: ["fan", "aimed"],
  },
  // The foreman: two long arms, and every way of shooting.
  {
    health: 210,
    core: { x: 0, y: 0, radius: 5.4 },
    body: [{ x: 0, y: 0, radius: 13 }],
    closed: 3.4,
    open: 3,
    arms: [
      { x: -12, y: 2, tip: 1 },
      { x: 12, y: 2, tip: 1 },
    ],
    shots: ["spiral", "fan", "ring", "aimed"],
  },
  // The crane, halfway through every level.
  {
    health: 32,
    core: { x: 0, y: 0, radius: 4.4 },
    body: [{ x: 0, y: 0, radius: 9 }],
    closed: 2.6,
    open: 3.2,
    arms: [{ x: 0, y: 0, tip: 1 }],
    shots: ["aimed", "fan"],
  },
];
const VALVE_HEALTH = 16;
const SEGMENTS = 3;
const SEGMENT = 52;
const ENTER_SECONDS = 2.4;

export default class Guardian {
  constructor({ level, halfway, toughness, width }) {
    this.index = halfway ? CRANE : level;
    this.halfway = halfway;
    this.kind = KINDS[this.index];
    this.most = Math.round(
      this.kind.health * toughness * (halfway ? 1 + level * 0.3 : 1)
    );
    this.health = this.most;
    this.width = width;
    this.x = width / 2;
    this.y = -160;
    this.age = 0;
    this.turn = 0;
    this.phaseFor = this.kind.closed ?? Infinity;
    this.open = false;
    this.shootIn = ENTER_SECONDS + 0.6;
    this.shot = 0;
    this.hitFor = 0;
    this.valves = (this.kind.valves ?? []).map((valve) => ({
      ...valve,
      health: VALVE_HEALTH * toughness,
    }));
    this.arms = this.kind.arms.map((arm, index) => ({
      ...arm,
      side: index % 2 ? 1 : -1,
      joints: [],
    }));
  }

  // What can be hit now, each with its position and radius.
  get weakSpots() {
    const spots = this.valves
      .filter(({ health }) => health > 0)
      .map((valve) => ({ ...this.place(valve), radius: 4.2 * UNIT, valve }));
    if (this.open) {
      const { core } = this.kind;
      spots.push({ ...this.place(core), radius: core.radius * UNIT });
    }
    return spots;
  }

  // Everything that hurts to touch and stops shots.
  get armour() {
    return [
      ...this.kind.body.map((part) => ({
        ...this.place(part),
        radius: part.radius * UNIT,
      })),
      ...this.valves
        .filter(({ health }) => health > 0)
        .map((valve) => ({ ...this.place(valve), radius: 4.4 * UNIT })),
    ];
  }

  get tips() {
    return this.arms
      .filter(({ joints }) => joints.length)
      .map(({ joints }) => ({ ...joints.at(-1), radius: 20 }));
  }

  place({ x, y }) {
    const cos = Math.cos(this.turn);
    const sin = Math.sin(this.turn);
    return {
      x: this.x + (x * cos - y * sin) * UNIT,
      y: this.y + (x * sin + y * cos) * UNIT,
    };
  }

  // Returns true if the hit was the last one.
  hit(damage, { valve }) {
    this.hitFor = 0.06;
    if (valve) {
      this.valves.forEach((other) => {
        if (other.x === valve.x && other.y === valve.y) {
          other.health -= damage;
        }
      });
      this.open = this.valves.every(({ health }) => health <= 0);
      return false;
    }
    this.health -= damage;
    return this.health <= 0;
  }

  step(dt, game) {
    this.age += dt;
    this.hitFor -= dt;
    const { charges, spins = 0, closed, open } = this.kind;
    const entering = this.age < ENTER_SECONDS;
    const homeY = this.halfway ? 150 : 175;

    if (entering) {
      const share = this.age / ENTER_SECONDS;
      this.y = -160 + (homeY + 160) * (1 - (1 - share) ** 2);
    } else {
      this.phaseFor -= dt;
      if (this.phaseFor <= 0) {
        this.open = !this.open;
        this.phaseFor = this.open ? open : closed;
        game.sound?.noise({ seconds: 0.3, frequency: 500, volume: 0.14 });
      }
      const time = this.age - ENTER_SECONDS;
      const reach = this.width / 2 - 170;
      this.x = this.width / 2 + Math.sin(time * 0.55 * game.pace) * reach;
      let dive = Math.sin(time * 0.9) * 14;
      if (charges && !this.open) {
        const share = 1 - this.phaseFor / closed;
        dive += Math.sin(Math.min(share * 1.15, 1) * Math.PI) ** 2 * 330;
      }
      this.y = homeY + dive;
      this.turn = spins
        ? time * spins
        : Math.sin(time * 0.8) * (charges ? 0.05 : 0.1);
      this.shoot(dt, game);
    }
    this.arms.forEach((arm) => this.stepArm(arm, dt, game, entering));
  }

  // Arms are chains that reach for the player, one joint after the other.
  stepArm(arm, dt, { target, pace }, folded) {
    const from = this.place(arm);
    const wanted = Math.atan2(target.y - from.y, target.x - from.x);
    const swing = Math.sin(this.age * 1.7 + arm.side) * 0.9 * arm.side;
    arm.angle ??= Math.PI / 2;
    const angle = folded ? Math.PI / 2 : wanted;
    arm.angle += (angle - arm.angle) * Math.min(dt * 1.1 * pace, 1);
    // Now and then they stretch all the way out.
    const stretch = 0.62 + 0.38 * Math.sin(this.age * 1.2 + arm.side);
    let { x, y } = from;
    arm.joints = [{ x, y, angle: arm.angle }];
    for (let index = 1; index <= SEGMENTS; index++) {
      const bend = arm.angle + swing * (1 - index / (SEGMENTS + 1)) * 1.3;
      x += Math.cos(bend) * SEGMENT * stretch;
      y += Math.sin(bend) * SEGMENT * stretch;
      arm.joints.push({ x, y, angle: bend });
    }
  }

  shoot(dt, game) {
    this.shootIn -= dt;
    if (this.shootIn > 0) {
      return;
    }
    const { shots } = this.kind;
    const turn = Math.floor(this.age / 5) % shots.length;
    const { core } = this.kind;
    const from = this.place({ x: core.x, y: core.y + 4 });
    this.shot += 1;
    const rate = {
      aimed: () => {
        game.shootAt({ ...from, x: from.x - 40 }, 230);
        game.shootAt({ ...from, x: from.x + 40 }, 230);
        return 0.95;
      },
      fan: () => {
        const angle = Math.atan2(
          game.target.y - from.y,
          game.target.x - from.x
        );
        [-0.5, -0.25, 0, 0.25, 0.5].forEach((offset) =>
          game.shoot(from, angle + offset, 200)
        );
        return 1.35;
      },
      ring: () => {
        for (let i = 0; i < 14; i++) {
          game.shoot(from, (i / 14) * Math.PI * 2 + this.shot * 0.2, 150);
        }
        return 1.7;
      },
      spiral: () => {
        [0, Math.PI].forEach((side) =>
          game.shoot(from, this.shot * 0.42 + side, 170)
        );
        return 0.16;
      },
      jets: () => {
        this.valves
          .filter(({ health }) => health > 0)
          .forEach((valve) => game.shoot(this.place(valve), Math.PI / 2, 240));
        if (this.open) {
          [-0.4, 0, 0.4].forEach((offset) =>
            game.shoot(from, Math.PI / 2 + offset, 220)
          );
        }
        return 0.7;
      },
    }[shots[turn]]();
    this.shootIn = rate / game.pace;
  }

  draw(context, shadow = 0) {
    const { x, y, turn, index } = this;
    this.arms.forEach((arm) => this.drawArm(context, arm, shadow));
    const frame = { column: this.open ? 1 : 0, x, y, turn, size: SIZE };
    const name = `boss${index}`;
    drawFrame(context, name, { ...frame, shadow });
    if (shadow) {
      return;
    }
    if (this.hitFor > 0) {
      context.globalCompositeOperation = "lighter";
      drawFrame(context, name, { ...frame, alpha: 0.45 });
      context.globalCompositeOperation = "source-over";
    }
    this.valves
      .filter(({ health }) => health <= 0)
      .forEach((valve) => {
        const spot = this.place(valve);
        context.fillStyle = "rgb(10 10 14 / 72%)";
        context.beginPath();
        context.arc(spot.x, spot.y, 4.3 * UNIT, 0, Math.PI * 2);
        context.fill();
      });
  }

  drawArm(context, { joints, tip }, shadow) {
    for (let index = 1; index < joints.length; index++) {
      const from = joints[index - 1];
      const to = joints[index];
      drawFrame(context, "limbs", {
        x: (from.x + to.x) / 2,
        y: (from.y + to.y) / 2,
        turn: Math.atan2(to.y - from.y, to.x - from.x) + Math.PI / 2,
        size: 0.6,
        shadow,
      });
    }
    const end = joints.at(-1);
    if (end) {
      drawFrame(context, "limbs", {
        column: tip,
        x: end.x,
        y: end.y,
        turn: end.angle - Math.PI / 2,
        size: 0.7,
        shadow,
      });
    }
  }
}
