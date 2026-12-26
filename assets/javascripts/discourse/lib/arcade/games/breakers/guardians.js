import { FIRE } from "../../gallery.js";
import { drawGlow } from "../../glow.js";
import { drawFrame } from "./art.js";

// The large aliens at the middle and the end of every level. They are armoured,
// apart from an eye that opens now and then, or once other parts are broken.
// Positions are relative to the middle of the alien.
const SIZE = 1;
// The pixels on the sheets for every unit that the guardians were modelled in.
const PIXELS = 16;

// Which of them wait halfway through each level: the Watcher, or a smaller one
// of a kind that has the last word elsewhere.
const HALFWAY_KINDS = [5, 0, 5, 1, 3];
const HALFWAY_HEALTH = 0.6;
const WATCHER = 5;
const KINDS = [
  // The Maw: its eye shows when the mandibles open.
  {
    health: 76,
    light: "255 90 40",
    core: { x: 0, y: 2.6, radius: 4.4 },
    body: [
      { x: -13, y: 4, radius: 6 },
      { x: 13, y: 4, radius: 6 },
      { x: 0, y: -8, radius: 6 },
      { x: -9, y: -7, radius: 5 },
      { x: 9, y: -7, radius: 5 },
    ],
    closed: 3,
    open: 3.4,
    arms: [
      { x: -18, y: -9, tip: 1 },
      { x: 18, y: -9, tip: 1 },
    ],
    shots: ["aimed", "fan"],
  },
  // The Widow: a cage of ribs over its eye, and shots to all sides.
  {
    health: 150,
    light: "255 190 60",
    core: { x: 0, y: 0, radius: 4.6 },
    body: [
      { x: 0, y: 0, radius: 8 },
      { x: 0, y: 10, radius: 5 },
      { x: 0, y: -12, radius: 6 },
      { x: -13, y: 8, radius: 2.5 },
      { x: 13, y: 8, radius: 2.5 },
      { x: -17, y: 3, radius: 2.5 },
      { x: 17, y: 3, radius: 2.5 },
      { x: -17, y: -5, radius: 2.5 },
      { x: 17, y: -5, radius: 2.5 },
      { x: -14, y: -12, radius: 2.5 },
      { x: 14, y: -12, radius: 2.5 },
    ],
    closed: 3.6,
    open: 3.2,
    arms: [],
    shots: ["ring", "spiral"],
  },
  // The Hatchery: four egg sacs have to be broken first.
  {
    health: 140,
    light: "180 255 60",
    core: { x: 0, y: 0, radius: 5 },
    body: [{ x: 0, y: 0, radius: 9 }],
    sacs: [
      { x: -13, y: -6 },
      { x: 13, y: -6 },
      { x: -13, y: 6 },
      { x: 13, y: 6 },
    ],
    arms: [],
    shots: ["jets", "aimed"],
  },
  // The Devourer: charges down the field, and shows its eye after that.
  {
    health: 180,
    light: "190 255 60",
    core: { x: 0, y: -2.4, radius: 4.8 },
    body: [
      { x: -13, y: 0, radius: 7 },
      { x: 13, y: 0, radius: 7 },
      { x: -14, y: 9, radius: 5 },
      { x: -7, y: 10, radius: 5 },
      { x: 0, y: 10, radius: 5 },
      { x: 7, y: 10, radius: 5 },
      { x: 14, y: 9, radius: 5 },
    ],
    closed: 4.2,
    open: 3.4,
    charges: true,
    arms: [],
    shots: ["fan", "aimed"],
  },
  // The Brood Mother: two long arms, and every way of shooting.
  {
    health: 260,
    light: "255 70 90",
    core: { x: 0, y: 0, radius: 5.4 },
    body: [
      { x: 0, y: 1, radius: 8 },
      { x: 0, y: 13, radius: 5 },
      { x: 0, y: -12, radius: 8.5 },
      { x: -11, y: 0, radius: 3 },
      { x: 11, y: 0, radius: 3 },
      { x: -14, y: 12, radius: 2.5 },
      { x: 14, y: 12, radius: 2.5 },
    ],
    closed: 3.4,
    open: 3,
    arms: [
      { x: -12, y: 2, tip: 1 },
      { x: 12, y: 2, tip: 1 },
    ],
    shots: ["spiral", "fan", "ring", "aimed"],
  },
  // The Watcher, halfway through every level.
  {
    health: 42,
    size: 1.12,
    light: "255 110 40",
    core: { x: 0, y: 0, radius: 4.4 },
    body: [
      { x: 0, y: 0, radius: 8 },
      { x: -9, y: 0, radius: 4 },
      { x: 9, y: 0, radius: 4 },
    ],
    closed: 2.6,
    open: 3.2,
    arms: [{ x: 0, y: 5, tip: 1 }],
    shots: ["aimed", "fan"],
  },
];
const SAC_HEALTH = 16;
const SEGMENTS = 7;
// Where a guardian catches fire as it gets weaker.
const FIRES = [
  { x: 6, y: -6 },
  { x: -8, y: 3 },
  { x: 9, y: 4 },
  { x: -5, y: -7 },
  { x: 2, y: 8 },
  { x: -10, y: -4 },
];
const SEGMENT = 64;
const ABOVE = -450;
const ENTER_SECONDS = 2.4;

export function halfwayKind(level) {
  return HALFWAY_KINDS[level];
}

export default class Guardian {
  constructor({ level, halfway, toughness, width }) {
    this.index = halfway ? halfwayKind(level) : level;
    this.halfway = halfway;
    this.kind = KINDS[this.index];
    this.most = Math.round(
      this.kind.health *
        toughness *
        (!halfway
          ? 1
          : this.index === WATCHER
            ? 1 + level * 0.3
            : HALFWAY_HEALTH)
    );
    this.health = this.most;
    this.width = width;
    this.size = this.kind.size ?? SIZE;
    // From the units of the models to those of the field.
    this.unit = PIXELS * this.size;
    this.x = width / 2;
    this.y = ABOVE;
    this.age = 0;
    this.turn = 0;
    this.phaseFor = this.kind.closed ?? Infinity;
    this.open = false;
    this.shootIn = ENTER_SECONDS + 0.6;
    this.shot = 0;
    this.hitFor = 0;
    this.sacs = (this.kind.sacs ?? []).map((sac) => ({
      ...sac,
      health: SAC_HEALTH * toughness,
    }));
    this.arms = this.kind.arms.map((arm, index) => ({
      ...arm,
      side: index % 2 ? 1 : -1,
      joints: [],
    }));
  }

  // What can be hit now, each with its position and radius.
  get weakSpots() {
    const spots = this.sacs
      .filter(({ health }) => health > 0)
      .map((sac) => ({ ...this.place(sac), radius: 4.2 * this.unit, sac }));
    if (this.open) {
      const { core } = this.kind;
      spots.push({ ...this.place(core), radius: core.radius * this.unit });
    }
    return spots;
  }

  // Everything that hurts to touch and stops shots.
  get armour() {
    return [
      ...this.kind.body.map((part) => ({
        ...this.place(part),
        radius: part.radius * this.unit,
      })),
      ...this.sacs
        .filter(({ health }) => health > 0)
        .map((sac) => ({ ...this.place(sac), radius: 4.4 * this.unit })),
    ];
  }

  get tips() {
    return this.arms
      .filter(({ joints }) => joints.length)
      .map(({ joints }) => ({ ...joints.at(-1), radius: 25 }));
  }

  place({ x, y }) {
    const cos = Math.cos(this.turn);
    const sin = Math.sin(this.turn);
    return {
      x: this.x + (x * cos - y * sin) * this.unit,
      y: this.y + (x * sin + y * cos) * this.unit,
    };
  }

  // Returns true if the hit was the last one.
  hit(damage, { sac }) {
    this.hitFor = 0.06;
    if (sac) {
      this.sacs.forEach((other) => {
        if (other.x === sac.x && other.y === sac.y) {
          other.health -= damage;
        }
      });
      this.open = this.sacs.every(({ health }) => health <= 0);
      return false;
    }
    this.health -= damage;
    return this.health <= 0;
  }

  step(dt, game) {
    this.age += dt;
    this.hitFor -= dt;
    const { charges, closed, open } = this.kind;
    const entering = this.age < ENTER_SECONDS;
    const homeY = this.halfway ? 430 : 490;

    if (entering) {
      const share = this.age / ENTER_SECONDS;
      this.y = ABOVE + (homeY - ABOVE) * (1 - (1 - share) ** 2);
    } else {
      this.phaseFor -= dt;
      if (this.phaseFor <= 0) {
        this.open = !this.open;
        this.phaseFor = this.open ? open : closed;
        game.play(this.open ? "eye_opens" : "eye_shuts", { x: this.x });
        if (charges && !this.open) {
          game.play("charge", { x: this.x, delay: 0.9 });
        }
      }
      const time = this.age - ENTER_SECONDS;
      const reach = this.width / 2 - 390;
      this.x = this.width / 2 + Math.sin(time * 0.55 * game.pace) * reach;
      let dive = Math.sin(time * 0.9) * 20;
      if (charges && !this.open) {
        const share = 1 - this.phaseFor / closed;
        dive +=
          Math.sin(Math.min(share * 1.15, 1) * Math.PI) ** 2 *
          0.47 *
          game.height;
      }
      this.y = homeY + dive;
      this.turn = Math.sin(time * 0.8) * (charges ? 0.05 : 0.1);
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
        game.shootAt({ ...from, x: from.x - 50 }, 230);
        game.shootAt({ ...from, x: from.x + 50 }, 230);
        return 0.65;
      },
      fan: () => {
        const angle = Math.atan2(
          game.target.y - from.y,
          game.target.x - from.x
        );
        [-0.6, -0.4, -0.2, 0, 0.2, 0.4, 0.6].forEach((offset) =>
          game.shoot(from, angle + offset, 200)
        );
        return 1.05;
      },
      ring: () => {
        for (let i = 0; i < 20; i++) {
          game.shoot(from, (i / 20) * Math.PI * 2 + this.shot * 0.2, 150);
        }
        return 1.3;
      },
      spiral: () => {
        [0, 2.1, 4.2].forEach((side) =>
          game.shoot(from, this.shot * 0.42 + side, 170)
        );
        return 0.16;
      },
      jets: () => {
        this.sacs
          .filter(({ health }) => health > 0)
          .forEach((sac) => game.shoot(this.place(sac), Math.PI / 2, 240));
        if (this.open) {
          [-0.6, -0.3, 0, 0.3, 0.6].forEach((offset) =>
            game.shoot(from, Math.PI / 2 + offset, 220)
          );
        }
        return 0.5;
      },
    }[shots[turn]]();
    this.shootIn = rate / game.pace;
  }

  draw(context, shadow = 0) {
    const { x, y, turn, index } = this;
    this.arms.forEach((arm) => this.drawArm(context, arm, shadow));
    const frame = { column: this.open ? 1 : 0, x, y, turn, size: this.size };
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
    this.drawLights(context);
    this.sacs
      .filter(({ health }) => health <= 0)
      .forEach((sac) => {
        const spot = this.place(sac);
        context.fillStyle = "rgb(12 6 14 / 78%)";
        context.beginPath();
        context.arc(spot.x, spot.y, 4.3 * this.unit, 0, Math.PI * 2);
        context.fill();
      });
  }

  // The eye lights up its surroundings, and a beaten guardian burns.
  drawLights(context) {
    const { core, light } = this.kind;
    if (this.open) {
      const beat = 1 + 0.12 * Math.sin(this.age * 9);
      const radius = core.radius * this.unit * 2.3 * beat;
      const spot = this.place(core);
      drawGlow(context, { ...spot, radius, colour: light, alpha: 0.8 });
    }
    const damage = 1 - this.health / this.most;
    for (let index = 0; index < Math.floor(damage * 7); index++) {
      const { x, y } = this.place(FIRES[index]);
      const beat = Math.sin(this.age * 13 + index * 2);
      drawGlow(context, {
        x,
        y,
        radius: 26 + beat * 6,
        colour: "255 120 30",
        alpha: 0.75 + beat * 0.2,
      });
      // Only the frames that burn.
      const frame = 2 + (Math.floor(this.age * 12 + index * 3) % 7);
      FIRE.draw(context, "air", { frame, x, y, scale: 0.26, turn: index * 2 });
    }
  }

  drawArm(context, { joints, tip }, shadow) {
    for (let index = 1; index < joints.length; index++) {
      const from = joints[index - 1];
      const to = joints[index];
      drawFrame(context, "limbs", {
        x: (from.x + to.x) / 2,
        y: (from.y + to.y) / 2,
        turn: Math.atan2(to.y - from.y, to.x - from.x) + Math.PI / 2,
        size: 0.48,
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
        size: 0.74,
        shadow,
      });
    }
  }
}
