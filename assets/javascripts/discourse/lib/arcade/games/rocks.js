import Gallery, { FIRE } from "../gallery.js";
import { drawGlow } from "../glow.js";
import { recordedSongs } from "../songs/recorded.js";
import SoundSet from "../sound-set.js";
import Sparks from "../sparks.js";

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

// The kinds of rock: plain, with molten veins, and frozen. The dust and the
// sparks of each have their own colours.
const KINDS = [
  { name: "rock0", dust: "150 138 122", spark: "255 226 180" },
  { name: "rock1", dust: "120 70 46", spark: "255 130 40" },
  { name: "rock2", dust: "110 140 180", spark: "120 220 255" },
];
const TUMBLE_FRAMES = 32;
const SHIP_FRAMES = 32;
const SAUCER_FRAMES = 8;
const PICTURES = new Gallery("rocks", {
  rock0: { width: 192, height: 192 },
  rock1: { width: 192, height: 192 },
  rock2: { width: 192, height: 192 },
  ship: { width: 144, height: 144 },
  saucers: { width: 208, height: 208 },
  space0: {},
  space1: {},
  space2: {},
});
const SPACES = 3;
const SPACE_FADE = 2.5;
const SPACE_SCALE = 0.84;
// Dark enough to see at once what is near.
const SPACE_LIGHT = 0.68;

const COLOURS = {
  background: "#05070d",
  ship: "255 190 60",
  engine: "90 180 255",
  shot: "255 214 90",
  enemyShot: "255 70 120",
  shield: "110 200 255",
  saucer: "255 90 90",
  text: "#ffffff",
};
const FULL_TURN = Math.PI * 2;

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
    this.sparks = new Sparks();
    this.chips = [];
    this.spaceSince = -SPACE_FADE;
    this.saucer = null;
    this.saucerIn = 18;
    this.fireIn = 0;
    this.beatIn = 0;
    this.beatHigh = false;
    this.waveIn = null;
    this.endingIn = null;
    this.time = 0;

    PICTURES.preload(["rock0", "rock1", "rock2", "ship", "saucers"]);
    FIRE.preload();
    SOUNDS.prepare(sound);
    this.spawnShip();
    this.startWave();
  }

  // Everything keeps its place in a field of another shape.
  resize({ width, height }) {
    const to = ({ x, y }) => ({
      x: (x / this.width) * width,
      y: (y / this.height) * height,
    });
    [
      this.ship,
      this.saucer,
      ...this.rocks,
      ...this.shots,
      ...this.enemyShots,
      ...this.chips,
    ].forEach((thing) => thing && Object.assign(thing, to(thing)));
    this.sparks.relocate(to);
    this.width = width;
    this.height = height;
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
    this.sparks.step(dt);
    this.chips = this.stepShort(this.chips, dt);
    this.chips.forEach((chip) => (chip.angle += chip.spin * dt));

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
      this.exhaust(ship);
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
    this.sparks.scatter({
      x: ship.x + dx * 20,
      y: ship.y + dy * 20,
      count: 3,
      speed: 70,
      colour: COLOURS.shot,
      life: 0.2,
    });
    this.play("fire", { x: ship.x, volume: 0.6 });
  }

  // An emergency escape to a random place, which may be a worse one.
  jump() {
    const ship = this.ship;
    this.vanish(ship);
    ship.x = this.random() * this.width;
    ship.y = this.random() * this.height;
    ship.vx = 0;
    ship.vy = 0;
    this.vanish(ship);
    this.play("jump", { x: ship.x });
  }

  loseShip() {
    const { x, y, vx, vy } = this.ship;
    this.sparks.explode({
      x,
      y,
      size: 62,
      seconds: 1.3,
      dx: vx / 4,
      dy: vy / 4,
    });
    this.sparks.scatter({
      x,
      y,
      count: 46,
      speed: 330,
      colour: COLOURS.ship,
      life: 1.3,
      size: 5,
    });
    this.sparks.shake(14);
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
    this.spaceSince = this.wave > 1 ? this.time : -SPACE_FADE;
    PICTURES.preload([this.spaceOf(this.wave), this.spaceOf(this.wave + 1)]);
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

  // Pieces are of the same kind as the rock they come from.
  makeRock(size, { x, y, kind = Math.floor(this.random() * KINDS.length) }) {
    const { radius, speed } = ROCKS[size];
    const direction = this.random() * Math.PI * 2;
    const pace = speed * (0.7 + this.random() * 0.6) * (1 + this.wave * 0.05);
    return {
      size,
      x,
      y,
      radius,
      vx: Math.cos(direction) * pace,
      vy: Math.sin(direction) * pace,
      angle: direction,
      spin: (this.random() - 0.5) * (size === "large" ? 2 : 3.6),
      kind,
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
    this.shatter(rock);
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
    const { x, y, radius } = this.saucer;
    this.sparks.explode({ x, y, size: 34 + radius, seconds: 1.1 });
    this.sparks.scatter({
      x,
      y,
      count: 34,
      speed: 300,
      colour: COLOURS.saucer,
      life: 1.1,
      size: 5,
    });
    this.sparks.shake(7);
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

  // --- things to look at ---

  // Dust, chips and a flash, more of it for a larger rock.
  shatter({ x, y, vx, vy, radius, kind }) {
    const { name, dust, spark } = KINDS[kind];
    const { sparks } = this;
    sparks.explode({ x, y, size: radius * 0.95, seconds: 0.7 });
    sparks.smoke({
      x,
      y,
      count: Math.ceil(radius / 6),
      size: radius * 0.75,
      colour: dust,
      life: 1.3,
    });
    sparks.scatter({
      x,
      y,
      count: 6 + Math.ceil(radius / 3),
      speed: 130 + radius * 3,
      colour: spark,
    });
    for (let i = 0; i < 3 + radius / 6; i++) {
      const angle = Math.random() * FULL_TURN;
      const speed = sparks.between(40, 190);
      this.chips.push({
        name,
        x,
        y,
        vx: vx / 2 + Math.cos(angle) * speed,
        vy: vy / 2 + Math.sin(angle) * speed,
        life: sparks.between(0.5, 1.3),
        radius: sparks.between(1.5, 2 + radius / 11),
        angle,
        spin: sparks.between(-9, 9),
      });
    }
    sparks.shake(radius / 11);
  }

  exhaust({ x, y, vx, vy, angle }) {
    const { sparks } = this;
    [-1, 1].forEach((side) => {
      const back = 17;
      const push = sparks.between(150, 260);
      sparks.add({
        kind: "spark",
        x: x - Math.cos(angle) * back - Math.sin(angle) * side * 4,
        y: y - Math.sin(angle) * back + Math.cos(angle) * side * 4,
        dx: vx - Math.cos(angle) * push + sparks.between(-22, 22),
        dy: vy - Math.sin(angle) * push + sparks.between(-22, 22),
        life: sparks.between(0.12, 0.34),
        size: sparks.between(4, 7),
        colour: Math.random() < 0.7 ? COLOURS.engine : "255 170 90",
      });
    });
  }

  vanish({ x, y }) {
    this.sparks.wave({ x, y, size: 70, colour: COLOURS.shield, life: 0.6 });
    this.sparks.scatter({
      x,
      y,
      count: 26,
      speed: 220,
      colour: COLOURS.shield,
    });
  }

  // --- drawing ---

  draw(context) {
    context.fillStyle = COLOURS.background;
    context.fillRect(0, 0, this.width, this.height);
    context.save();
    this.sparks.tremble(context);
    this.drawSpace(context);
    this.sparks.draw(context, { behind: true });

    this.chips.forEach((chip) => {
      context.globalAlpha = Math.min(1, chip.life * 3);
      this.drawRock(context, chip, chip.name);
    });
    context.globalAlpha = 1;
    this.rocks.forEach((rock) =>
      this.drawWrapped(rock, (x, y) =>
        this.drawRock(context, { ...rock, x, y }, KINDS[rock.kind].name)
      )
    );
    if (this.saucer) {
      this.drawSaucer(context, this.saucer);
    }
    this.shots.forEach((shot) => this.drawShot(context, shot, COLOURS.shot));
    this.enemyShots.forEach((shot) =>
      this.drawShot(context, shot, COLOURS.enemyShot)
    );
    if (this.ship) {
      this.drawWrapped(this.ship, (x, y) =>
        this.drawShip(context, { ...this.ship, x, y })
      );
    }
    this.sparks.draw(context);
    context.restore();

    this.drawStatus(context);
  }

  spaceOf(wave) {
    return `space${(wave - 1) % SPACES}`;
  }

  // Another part of space for every wave. It drifts by slowly.
  drawSpace(context) {
    const since = (this.time - this.spaceSince) / SPACE_FADE;
    const layers = [[this.spaceOf(this.wave), Math.min(since, 1)]];
    if (since < 1) {
      layers.unshift([this.spaceOf(this.wave - 1), 1]);
    }
    layers.forEach(([name, alpha]) => {
      const picture = PICTURES.picture(name);
      if (!picture) {
        return;
      }
      const width = picture.width * SPACE_SCALE;
      const height = picture.height * SPACE_SCALE;
      const roomX = width - this.width;
      const roomY = height - this.height;
      context.globalAlpha = alpha * SPACE_LIGHT;
      context.drawImage(
        picture,
        -roomX * (0.5 + 0.45 * Math.sin(this.time / 41)),
        -roomY * (0.5 + 0.45 * Math.sin(this.time / 57 + 1)),
        width,
        height
      );
    });
    context.globalAlpha = 1;
  }

  // Something crossing an edge shows on both sides at once.
  drawWrapped({ x, y, radius }, draw) {
    const reach = radius * 1.8;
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
    xs.forEach((dx) => ys.forEach((dy) => draw(dx, dy)));
  }

  // The rock tumbles, so the light always comes from the same side. In between
  // two frames, the next one shines through.
  drawRock(context, { x, y, radius, angle }, name) {
    const turns = (((angle / FULL_TURN) % 1) + 1) % 1;
    const place = turns * TUMBLE_FRAMES;
    const frame = Math.floor(place);
    const scale = radius / 77;
    const alpha = context.globalAlpha;
    PICTURES.draw(context, name, { frame, x, y, scale, alpha });
    PICTURES.draw(context, name, {
      frame: (frame + 1) % TUMBLE_FRAMES,
      x,
      y,
      scale,
      alpha: alpha * (place - frame),
    });
  }

  drawShip(context, { x, y, angle, thrusting, safeFor }) {
    if (thrusting) {
      const flicker = 0.75 + 0.25 * Math.sin(this.time * 70);
      drawGlow(context, {
        x: x - Math.cos(angle) * 21,
        y: y - Math.sin(angle) * 21,
        radius: 11,
        long: 2,
        turn: angle + Math.PI / 2,
        colour: COLOURS.engine,
        alpha: flicker,
      });
    }
    this.drawHull(context, { x, y, angle });

    // Nothing can hit a new ship for a while.
    if (safeFor > 0) {
      const alpha =
        Math.min(safeFor, 1) * (0.7 + 0.3 * Math.sin(this.time * 9));
      const bubble = context.createRadialGradient(x, y, 14, x, y, 31);
      bubble.addColorStop(0, `rgb(${COLOURS.shield} / 0%)`);
      bubble.addColorStop(0.8, `rgb(${COLOURS.shield} / ${alpha * 30}%)`);
      bubble.addColorStop(0.95, `rgb(${COLOURS.shield} / ${alpha * 90}%)`);
      bubble.addColorStop(1, `rgb(${COLOURS.shield} / 0%)`);
      context.fillStyle = bubble;
      context.beginPath();
      context.arc(x, y, 31, 0, FULL_TURN);
      context.fill();
    }
  }

  // The nearest picture, turned the last bit.
  drawHull(context, { x, y, angle, scale = 0.38 }) {
    const step = FULL_TURN / SHIP_FRAMES;
    const nearest = Math.round(angle / step);
    PICTURES.draw(context, "ship", {
      frame: ((nearest % SHIP_FRAMES) + SHIP_FRAMES) % SHIP_FRAMES,
      x,
      y,
      scale,
      turn: angle - nearest * step,
    });
  }

  drawSaucer(context, { x, y, size, radius, vx, vy }) {
    const small = size === "small";
    const beat = 0.6 + 0.4 * Math.sin(this.time * 12);
    drawGlow(context, {
      x,
      y: y + radius * 0.3,
      radius: radius * 2.3,
      colour: small ? "255 60 190" : "255 120 60",
      alpha: 0.45 * beat,
    });
    PICTURES.draw(context, "saucers", {
      frame:
        (Math.floor(this.time * (small ? 24 : 14)) % SAUCER_FRAMES) +
        (small ? SAUCER_FRAMES : 0),
      x,
      y,
      scale: radius / (small ? 58 : 64),
      turn: Math.sign(vx) * 0.05 + vy / 900,
    });
  }

  drawShot(context, { x, y, vx, vy }, colour) {
    const turn = Math.atan2(vy, vx) + Math.PI / 2;
    drawGlow(context, { x, y, radius: 11, long: 2, turn, colour });
    drawGlow(context, {
      x,
      y,
      radius: 4.5,
      long: 2.8,
      turn,
      colour: "255 255 255",
    });
  }

  drawStatus(context) {
    context.fillStyle = COLOURS.text;
    context.shadowColor = "rgb(0 0 0 / 80%)";
    context.shadowBlur = 6;
    context.textBaseline = "top";
    context.textAlign = "left";
    context.font = "600 32px 'Barlow Condensed', ui-monospace, monospace";
    context.fillText(this.score.toLocaleString("en-GB"), 20, 14);
    context.shadowBlur = 0;

    // More than six spare ships would run into the score.
    for (let i = 0; i < Math.min(this.lives, 6); i++) {
      this.drawHull(context, {
        x: this.width - 30 - i * 32,
        y: 32,
        angle: -Math.PI / 2,
        scale: 0.25,
      });
    }
  }
}
