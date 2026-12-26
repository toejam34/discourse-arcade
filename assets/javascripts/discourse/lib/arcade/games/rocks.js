import { recordedSongs } from "../songs/recorded.js";
import SoundSet from "../sound-set.js";

// Rocks: fly through a field of rocks, shoot them into smaller rocks,
// and stay out of the way of what is left.
const TURN_SPEED = 4.6;
const THRUST = 330;
const DRAG = 0.55;
const MAX_SPEED = 460;
const SHIP_RADIUS = 13;
const SAFE_SECONDS = 2.5;
const RESPAWN_SECONDS = 1.6;
const GAME_OVER_SECONDS = 1.8;

const SHOT_SPEED = 560;
const SHOT_SECONDS = 0.95;
const MAX_SHOTS = 5;
const FIRE_GAP = 0.16;

const START_LIVES = 3;
const HUM_SECONDS = { large: 0.5, small: 0.36 };
const EXTRA_LIFE_EVERY = 10_000;

const ROCKS = {
  large: { radius: 46, points: 20, speed: 55, smaller: "medium" },
  medium: { radius: 25, points: 50, speed: 90, smaller: "small" },
  small: { radius: 13, points: 100, speed: 130, smaller: null },
};

const SAUCERS = {
  large: { radius: 20, points: 200, speed: 110, fireGap: 1.5 },
  small: { radius: 12, points: 1000, speed: 150, fireGap: 1.1 },
};

const COLOURS = {
  background: "#0b0d12",
  ship: "#ffd400",
  flame: "#ff5a36",
  rock: "#dfe5ee",
  saucer: "#ff4d5a",
  shot: "#ffffff",
  enemyShot: "#ff8a92",
  text: "#ffffff",
  star: "#5b6577",
};

// How many recordings there are of every sound.
const SOUNDS = new SoundSet("rocks", {
  fire: 3,
  thrust: 3,
  rock_large: 3,
  rock_medium: 3,
  rock_small: 4,
  lost: 1,
  arrive: 1,
  jump: 1,
  saucer_large: 1,
  saucer_small: 1,
  saucer_fire: 2,
  saucer_dies: 1,
  life: 1,
  wave: 1,
  beat_low: 1,
  beat_high: 1,
  over: 1,
});

export default class Rocks {
  // Buttons for touch screens, in the order they appear.
  static music = recordedSongs("rocks", [
    { name: "Escape Velocity", file: "soundtrack", bars: 80, bpm: 168 },
    { name: "Perihelion", file: "perihelion", bars: 64, bpm: 172 },
    { name: "Ejecta", file: "ejecta", bars: 64, bpm: 174 },
  ]);
  static touch = [
    { action: "left", icon: "rotate-left", side: "left" },
    { action: "right", icon: "rotate-right", side: "left" },
    { action: "jump", icon: "shuffle", side: "right" },
    { action: "thrust", icon: "angles-up", side: "right" },
    { action: "fire", icon: "burst", side: "right" },
  ];

  static keys = {
    ArrowLeft: "left",
    KeyA: "left",
    ArrowRight: "right",
    KeyD: "right",
    ArrowUp: "thrust",
    KeyW: "thrust",
    Space: "fire",
    ArrowDown: "jump",
    KeyS: "jump",
    ShiftLeft: "jump",
    ShiftRight: "jump",
  };

  static size({ portrait }) {
    return portrait ? { width: 640, height: 780 } : { width: 960, height: 640 };
  }

  constructor({ width, height, random = Math.random, sound = null }) {
    this.width = width;
    this.height = height;
    this.random = random;
    this.sound = sound;

    this.score = 0;
    this.lives = START_LIVES;
    this.wave = 0;
    this.over = false;
    this.nextLifeAt = EXTRA_LIFE_EVERY;

    this.rocks = [];
    this.shots = [];
    this.enemyShots = [];
    this.debris = [];
    this.saucer = null;
    this.saucerIn = 18;
    this.fireIn = 0;
    this.beatIn = 0;
    this.beatHigh = false;
    this.waveIn = null;
    this.endingIn = null;
    this.time = 0;

    this.stars = Array.from({ length: 70 }, () => ({
      x: this.random() * width,
      y: this.random() * height,
      size: 0.6 + this.random() * 1.2,
    }));

    SOUNDS.prepare(sound);
    this.spawnShip();
    this.startWave();
  }

  // Plays a sound, from the side where it happens.
  play(name, { x = this.width / 2, ...options } = {}) {
    const side = SoundSet.side(x, this.width);
    SOUNDS.play(this.sound, name, { side, ...options });
  }

  step(dt, { held, pressed }) {
    this.time += dt;
    this.stepShip(dt, held, pressed);
    this.stepSaucer(dt);

    this.rocks.forEach((rock) => {
      this.move(rock, dt);
      rock.angle += rock.spin * dt;
    });
    this.shots = this.stepShort(this.shots, dt);
    this.enemyShots = this.stepShort(this.enemyShots, dt);
    this.debris = this.stepShort(this.debris, dt);

    this.collide();
    this.stepWave(dt);
    this.stepBeat(dt);

    if (this.endingIn !== null) {
      this.endingIn -= dt;
      this.over = this.endingIn <= 0;
    }
  }

  // --- ship ---

  spawnShip() {
    this.ship = {
      x: this.width / 2,
      y: this.height / 2,
      vx: 0,
      vy: 0,
      angle: -Math.PI / 2,
      radius: SHIP_RADIUS,
      thrusting: false,
      safeFor: SAFE_SECONDS,
    };
    this.respawnIn = null;
  }

  stepShip(dt, held, pressed) {
    const ship = this.ship;
    this.fireIn -= dt;

    if (!ship) {
      if (this.respawnIn !== null) {
        this.respawnIn -= dt;
        if (this.respawnIn <= 0) {
          this.spawnShip();
          this.play("arrive");
        }
      }
      return;
    }

    ship.safeFor = Math.max(0, ship.safeFor - dt);
    const turn = (held.has("right") ? 1 : 0) - (held.has("left") ? 1 : 0);
    ship.angle += turn * TURN_SPEED * dt;

    ship.thrusting = held.has("thrust");
    if (ship.thrusting) {
      ship.vx += Math.cos(ship.angle) * THRUST * dt;
      ship.vy += Math.sin(ship.angle) * THRUST * dt;
      if (Math.floor(this.time * 5) !== Math.floor((this.time - dt) * 5)) {
        this.play("thrust", { x: ship.x, volume: 0.5 });
      }
    }

    const drag = Math.exp(-DRAG * dt);
    ship.vx *= drag;
    ship.vy *= drag;
    const speed = Math.hypot(ship.vx, ship.vy);
    if (speed > MAX_SPEED) {
      ship.vx *= MAX_SPEED / speed;
      ship.vy *= MAX_SPEED / speed;
    }
    this.move(ship, dt);

    if (held.has("fire") && this.fireIn <= 0 && this.shots.length < MAX_SHOTS) {
      this.fire();
    }
    if (pressed.has("jump")) {
      this.jump();
    }
  }

  fire() {
    const ship = this.ship;
    const dx = Math.cos(ship.angle);
    const dy = Math.sin(ship.angle);
    this.shots.push({
      x: ship.x + dx * SHIP_RADIUS,
      y: ship.y + dy * SHIP_RADIUS,
      vx: ship.vx + dx * SHOT_SPEED,
      vy: ship.vy + dy * SHOT_SPEED,
      radius: 2,
      life: SHOT_SECONDS,
    });
    this.fireIn = FIRE_GAP;
    // Shooting gives up the protection of a new ship.
    ship.safeFor = 0;
    this.play("fire", { x: ship.x, volume: 0.6 });
  }

  // An emergency escape to a random place, which may be a worse one.
  jump() {
    const ship = this.ship;
    this.burst(ship, COLOURS.ship, 8);
    ship.x = this.random() * this.width;
    ship.y = this.random() * this.height;
    ship.vx = 0;
    ship.vy = 0;
    this.play("jump", { x: ship.x });
  }

  loseShip() {
    this.burst(this.ship, COLOURS.ship, 22);
    this.play("lost", { x: this.ship.x });
    this.ship = null;
    this.lives -= 1;

    if (this.lives > 0) {
      this.respawnIn = RESPAWN_SECONDS;
    } else {
      this.respawnIn = null;
      this.endingIn = GAME_OVER_SECONDS;
      this.play("over", { delay: 0.5 });
    }
  }

  // --- rocks ---

  startWave() {
    this.wave += 1;
    this.waveIn = null;
    const count = Math.min(3 + this.wave, 11);
    for (let i = 0; i < count; i++) {
      this.rocks.push(this.makeRock("large", this.edgePoint()));
    }
  }

  stepWave(dt) {
    if (this.rocks.length || this.saucer || this.endingIn !== null) {
      return;
    }
    this.waveIn = (this.waveIn ?? 1.5) - dt;
    if (this.waveIn <= 0) {
      this.startWave();
      this.play("wave");
    }
  }

  // Rocks always start on the edge, and far enough from the ship to react.
  edgePoint() {
    let point;
    for (let i = 0; i < 20; i++) {
      point =
        this.random() < 0.5
          ? { x: 0, y: this.random() * this.height }
          : { x: this.random() * this.width, y: 0 };
      if (!this.ship || this.distance(point, this.ship) > 200) {
        break;
      }
    }
    return point;
  }

  makeRock(size, { x, y }) {
    const { radius, speed } = ROCKS[size];
    const direction = this.random() * Math.PI * 2;
    const pace = speed * (0.7 + this.random() * 0.6) * (1 + this.wave * 0.05);
    const corners = 11;
    return {
      size,
      x,
      y,
      radius,
      vx: Math.cos(direction) * pace,
      vy: Math.sin(direction) * pace,
      angle: direction,
      spin: (this.random() - 0.5) * 1.6,
      shape: Array.from({ length: corners }, (_, i) => ({
        angle: (i / corners) * Math.PI * 2,
        reach: 0.76 + this.random() * 0.32,
      })),
    };
  }

  breakRock(rock) {
    const { smaller } = ROCKS[rock.size];
    this.rocks = this.rocks.filter((other) => other !== rock);
    if (smaller) {
      this.rocks.push(
        this.makeRock(smaller, rock),
        this.makeRock(smaller, rock)
      );
    }
    this.burst(rock, COLOURS.rock, 8);
    this.play(`rock_${rock.size}`, { x: rock.x });
  }

  // --- saucer ---

  stepSaucer(dt) {
    if (!this.saucer) {
      if (this.endingIn !== null || !this.rocks.length) {
        return;
      }
      this.saucerIn -= dt;
      if (this.saucerIn <= 0) {
        this.launchSaucer();
      }
      return;
    }

    const saucer = this.saucer;
    // It hums for as long as it is there.
    saucer.humIn -= dt;
    if (saucer.humIn <= 0) {
      saucer.humIn = HUM_SECONDS[saucer.size];
      this.play(`saucer_${saucer.size}`, { x: saucer.x, volume: 0.5 });
    }
    saucer.turnIn -= dt;
    if (saucer.turnIn <= 0) {
      saucer.turnIn = 0.8 + this.random();
      saucer.vy = (Math.floor(this.random() * 3) - 1) * saucer.speed * 0.6;
    }
    saucer.x += saucer.vx * dt;
    saucer.y = this.wrap(saucer.y + saucer.vy * dt, this.height);

    saucer.fireIn -= dt;
    if (saucer.fireIn <= 0 && this.ship) {
      saucer.fireIn = saucer.fireGap;
      this.saucerFire(saucer);
    }

    if (saucer.x < -40 || saucer.x > this.width + 40) {
      this.endSaucer();
    }
  }

  launchSaucer() {
    // The small, accurate saucer becomes more common as the score grows.
    const smallChance = Math.min(0.15 + this.score / 40_000, 0.85);
    const size = this.random() < smallChance ? "small" : "large";
    const fromLeft = this.random() < 0.5;
    const type = SAUCERS[size];
    this.saucer = {
      ...type,
      size,
      x: fromLeft ? -30 : this.width + 30,
      y: (0.15 + this.random() * 0.7) * this.height,
      vx: fromLeft ? type.speed : -type.speed,
      vy: 0,
      turnIn: 1,
      humIn: 0,
      fireIn: type.fireGap,
    };
  }

  saucerFire(saucer) {
    const aim = Math.atan2(this.ship.y - saucer.y, this.ship.x - saucer.x);
    const spread =
      saucer.size === "small" ? 0.5 / (1 + this.score / 15_000) : 2.6;
    const angle = aim + (this.random() - 0.5) * spread;
    this.enemyShots.push({
      x: saucer.x,
      y: saucer.y,
      vx: Math.cos(angle) * 330,
      vy: Math.sin(angle) * 330,
      radius: 2.5,
      life: 1.6,
    });
    this.play("saucer_fire", { x: saucer.x, volume: 0.8 });
  }

  endSaucer() {
    this.saucer = null;
    this.saucerIn = Math.max(6, 18 - this.wave) + this.random() * 6;
  }

  breakSaucer() {
    this.burst(this.saucer, COLOURS.saucer, 16);
    this.play("saucer_dies", { x: this.saucer.x });
    this.endSaucer();
  }

  // --- rules ---

  collide() {
    for (const shot of [...this.shots]) {
      const rock = this.rocks.find((other) => this.touching(shot, other));
      if (rock) {
        this.shots = this.shots.filter((other) => other !== shot);
        this.addScore(ROCKS[rock.size].points);
        this.breakRock(rock);
      } else if (this.saucer && this.touching(shot, this.saucer)) {
        this.shots = this.shots.filter((other) => other !== shot);
        this.addScore(this.saucer.points);
        this.breakSaucer();
      }
    }

    const ship = this.ship;
    if (!ship || ship.safeFor > 0) {
      return;
    }

    const rock = this.rocks.find((other) => this.touching(ship, other));
    if (rock) {
      this.addScore(ROCKS[rock.size].points);
      this.breakRock(rock);
      this.loseShip();
    } else if (this.saucer && this.touching(ship, this.saucer)) {
      this.addScore(this.saucer.points);
      this.breakSaucer();
      this.loseShip();
    } else {
      const hit = this.enemyShots.find((shot) => this.touching(ship, shot));
      if (hit) {
        this.enemyShots = this.enemyShots.filter((shot) => shot !== hit);
        this.loseShip();
      }
    }
  }

  addScore(points) {
    this.score += points;
    while (this.score >= this.nextLifeAt) {
      this.nextLifeAt += EXTRA_LIFE_EVERY;
      this.lives += 1;
      this.play("life");
    }
  }

  // The two-note pulse that speeds up as the wave goes on.
  stepBeat(dt) {
    // The soundtrack has a beat of its own.
    if (this.sound?.hasMusic) {
      return;
    }
    if (!this.ship || !this.rocks.length) {
      return;
    }
    this.beatIn -= dt;
    if (this.beatIn <= 0) {
      this.beatIn = Math.min(1, 0.32 + this.rocks.length * 0.05);
      this.beatHigh = !this.beatHigh;
      this.play(this.beatHigh ? "beat_high" : "beat_low");
    }
  }

  // --- movement ---

  wrap(value, size) {
    return ((value % size) + size) % size;
  }

  move(thing, dt) {
    thing.x = this.wrap(thing.x + thing.vx * dt, this.width);
    thing.y = this.wrap(thing.y + thing.vy * dt, this.height);
  }

  stepShort(things, dt) {
    return things.filter((thing) => {
      this.move(thing, dt);
      thing.life -= dt;
      return thing.life > 0;
    });
  }

  // Distance on a field whose opposite edges meet.
  distance(a, b) {
    const dx = Math.abs(a.x - b.x);
    const dy = Math.abs(a.y - b.y);
    return Math.hypot(
      Math.min(dx, Math.abs(this.width - dx)),
      Math.min(dy, Math.abs(this.height - dy))
    );
  }

  touching(a, b) {
    return this.distance(a, b) < a.radius + b.radius * 0.92;
  }

  burst({ x, y }, colour, count) {
    for (let i = 0; i < count; i++) {
      const direction = this.random() * Math.PI * 2;
      const speed = 30 + this.random() * 130;
      this.debris.push({
        x,
        y,
        vx: Math.cos(direction) * speed,
        vy: Math.sin(direction) * speed,
        life: 0.3 + this.random() * 0.6,
        colour,
      });
    }
  }

  // --- drawing ---

  draw(context) {
    context.fillStyle = COLOURS.background;
    context.fillRect(0, 0, this.width, this.height);

    context.fillStyle = COLOURS.star;
    this.stars.forEach(({ x, y, size }) => context.fillRect(x, y, size, size));

    context.lineWidth = 2;
    context.lineJoin = "round";
    context.lineCap = "round";

    this.rocks.forEach((rock) =>
      this.drawWrapped(context, rock, () => this.drawRock(context, rock))
    );
    if (this.saucer) {
      this.at(context, this.saucer.x, this.saucer.y, () =>
        this.drawSaucer(context)
      );
    }
    this.drawDots(context, this.shots, COLOURS.shot);
    this.drawDots(context, this.enemyShots, COLOURS.enemyShot);

    this.debris.forEach(({ x, y, life, colour }) => {
      context.globalAlpha = Math.min(1, life * 2);
      context.fillStyle = colour;
      context.fillRect(x - 1, y - 1, 2.4, 2.4);
    });
    context.globalAlpha = 1;

    // A new ship blinks while nothing can hit it.
    const ship = this.ship;
    if (ship && (ship.safeFor === 0 || Math.floor(this.time * 8) % 2 === 0)) {
      this.drawWrapped(context, ship, () => {
        context.rotate(ship.angle);
        this.drawShip(context, ship.thrusting);
      });
    }

    this.drawStatus(context);
  }

  at(context, x, y, draw) {
    context.save();
    context.translate(x, y);
    draw();
    context.restore();
  }

  // Something crossing an edge shows on both sides at once.
  drawWrapped(context, { x, y, radius }, draw) {
    const reach = radius * 1.6;
    const xs = [x];
    const ys = [y];
    if (x < reach) {
      xs.push(x + this.width);
    }
    if (x > this.width - reach) {
      xs.push(x - this.width);
    }
    if (y < reach) {
      ys.push(y + this.height);
    }
    if (y > this.height - reach) {
      ys.push(y - this.height);
    }
    xs.forEach((dx) => ys.forEach((dy) => this.at(context, dx, dy, draw)));
  }

  drawRock(context, rock) {
    context.rotate(rock.angle);
    context.beginPath();
    rock.shape.forEach(({ angle, reach }) =>
      context.lineTo(
        Math.cos(angle) * rock.radius * reach,
        Math.sin(angle) * rock.radius * reach
      )
    );
    context.closePath();
    context.fillStyle = COLOURS.background;
    context.fill();
    context.strokeStyle = COLOURS.rock;
    context.stroke();
  }

  drawShip(context, thrusting) {
    if (thrusting && Math.floor(this.time * 24) % 2 === 0) {
      context.strokeStyle = COLOURS.flame;
      context.beginPath();
      context.moveTo(-9, -5);
      context.lineTo(-22, 0);
      context.lineTo(-9, 5);
      context.stroke();
    }
    context.strokeStyle = COLOURS.ship;
    context.beginPath();
    context.moveTo(17, 0);
    context.lineTo(-12, -10);
    context.lineTo(-7, 0);
    context.lineTo(-12, 10);
    context.closePath();
    context.stroke();
  }

  drawSaucer(context) {
    const r = this.saucer.radius;
    context.strokeStyle = COLOURS.saucer;
    context.beginPath();
    context.moveTo(-r * 1.3, 0);
    context.lineTo(-r * 0.5, -r * 0.45);
    context.lineTo(r * 0.5, -r * 0.45);
    context.lineTo(r * 1.3, 0);
    context.lineTo(r * 0.5, r * 0.5);
    context.lineTo(-r * 0.5, r * 0.5);
    context.closePath();
    context.moveTo(-r * 1.3, 0);
    context.lineTo(r * 1.3, 0);
    context.moveTo(-r * 0.5, -r * 0.45);
    context.lineTo(-r * 0.25, -r * 0.9);
    context.lineTo(r * 0.25, -r * 0.9);
    context.lineTo(r * 0.5, -r * 0.45);
    context.stroke();
  }

  drawDots(context, dots, colour) {
    context.fillStyle = colour;
    dots.forEach(({ x, y, radius }) => {
      context.beginPath();
      context.arc(x, y, radius, 0, Math.PI * 2);
      context.fill();
    });
  }

  drawStatus(context) {
    context.fillStyle = COLOURS.text;
    context.textBaseline = "top";
    context.textAlign = "left";
    context.font = "600 30px 'Barlow Condensed', ui-monospace, monospace";
    context.fillText(this.score.toLocaleString("en-GB"), 20, 16);

    // More than six spare ships would run into the score.
    for (let i = 0; i < Math.min(this.lives, 6); i++) {
      this.at(context, this.width - 28 - i * 26, 32, () => {
        context.rotate(-Math.PI / 2);
        context.scale(0.7, 0.7);
        this.drawShip(context, false);
      });
    }
  }
}
