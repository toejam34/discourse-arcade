import { recordedSongs } from "../songs/recorded.js";
import SoundSet from "../sound-set.js";

// Defence: missiles fall on six cities. Fire from three bases to put
// explosions in their way, and make the ammunition last.
const GROUND = 46;
const BASE_AMMO = 10;
const CITIES = 6;
const SHOT_SPEED = 620;
const CURSOR_SPEED = 520;

const BLAST_RADIUS = 44;
const BLAST_GROW = 0.45;
const BLAST_HOLD = 0.25;
const BLAST_SHRINK = 0.45;
const BLAST_SECONDS = BLAST_GROW + BLAST_HOLD + BLAST_SHRINK;

const POINTS = { missile: 25, plane: 100, spareShot: 5, city: 100 };
const EXTRA_CITY_EVERY = 10_000;
const READY_SECONDS = 2;
const TALLY_SECONDS = 3;
const ENDING_SECONDS = 2.2;
const HUM_SECONDS = 0.75;

const COLOURS = {
  background: "#0b0d12",
  star: "#5b6577",
  ground: "#2a3342",
  city: "#6fb3ff",
  base: "#ffd400",
  shot: "#ffffff",
  enemy: "#ff4d5a",
  plane: "#ff9f43",
  text: "#ffffff",
  blasts: ["#ffffff", "#ffd400", "#ff9f43", "#ff5a36"],
};

// How many recordings there are of every sound.
const SOUNDS = new SoundSet("defence", {
  launch: 3,
  blast: 4,
  chain: 3,
  impact: 2,
  ground: 2,
  empty: 1,
  warning: 1,
  split: 1,
  plane: 1,
  plane_dies: 1,
  falling: 1,
  count: 1,
  city: 1,
  clear: 1,
  rebuilt: 1,
  over: 1,
});

export default class Defence {
  static music = recordedSongs("defence", [
    { name: "Last Light", file: "soundtrack", bars: 64, bpm: 174 },
    { name: "Blackout", file: "blackout", bars: 64, bpm: 174 },
    { name: "Countermeasure", file: "countermeasure", bars: 64, bpm: 168 },
  ]);
  static usesPointer = true;
  // The game draws its own crosshair.
  static hidesCursor = true;

  // Tapping the field is all a touch screen needs.
  static touch = [];

  static keys = {
    ArrowLeft: "left",
    ArrowRight: "right",
    ArrowUp: "up",
    ArrowDown: "down",
    KeyA: "left",
    KeyD: "right",
    KeyW: "up",
    KeyS: "down",
    Space: "fire",
    Digit1: "base1",
    Digit2: "base2",
    Digit3: "base3",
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
    this.over = false;
    this.wave = 0;
    this.time = 0;
    this.nextCityAt = EXTRA_CITY_EVERY;
    this.spareCities = 0;
    this.endingIn = null;
    this.cursor = { x: width / 2, y: height / 2 };

    this.groundY = height - GROUND;
    // Bases stand at both ends and in the middle, with cities in between.
    const slot = (index) => ((index + 0.5) / (CITIES + 3)) * width;
    this.bases = [0, 4, 8].map((index) => ({ x: slot(index), ammo: 0 }));
    this.cities = [1, 2, 3, 5, 6, 7].map((index) => ({
      x: slot(index),
      alive: true,
    }));
    this.stars = Array.from({ length: 60 }, () => ({
      x: this.random() * width,
      y: this.random() * this.groundY,
      size: 0.6 + this.random() * 1.2,
    }));

    SOUNDS.prepare(sound);
    this.startWave();
  }

  get multiplier() {
    return Math.min(Math.ceil(this.wave / 2), 6);
  }

  get livingCities() {
    return this.cities.filter(({ alive }) => alive);
  }

  // Plays a sound, from the side where it happens.
  play(name, { x = this.width / 2, ...options } = {}) {
    const side = SoundSet.side(x, this.width);
    SOUNDS.play(this.sound, name, { side, ...options });
  }

  step(dt, { held, pressed, pointer = null, taps = [] }) {
    this.time += dt;
    this.aim(dt, held, pointer);

    if (this.endingIn === null && this.tallyIn === null) {
      taps.forEach((point) => this.fireAt(point));
      if (pressed.has("fire")) {
        this.fireAt(this.cursor);
      }
      this.bases.forEach((base, index) => {
        if (pressed.has(`base${index + 1}`)) {
          this.fireAt(this.cursor, base);
        }
      });
    }

    this.stepShots(dt);
    this.stepBlasts(dt);
    this.stepEnemies(dt);
    this.stepPlane(dt);
    this.stepWave(dt);
  }

  // --- aiming and firing ---

  aim(dt, held, pointer) {
    const cursor = this.cursor;
    if (pointer) {
      Object.assign(cursor, pointer);
    }
    const dx = (held.has("right") ? 1 : 0) - (held.has("left") ? 1 : 0);
    const dy = (held.has("down") ? 1 : 0) - (held.has("up") ? 1 : 0);
    cursor.x += dx * CURSOR_SPEED * dt;
    cursor.y += dy * CURSOR_SPEED * dt;
    this.keepInField(cursor);
  }

  // Shots cannot be aimed into the ground, where they would hit the cities.
  keepInField(point) {
    point.x = Math.min(Math.max(point.x, 0), this.width);
    point.y = Math.min(Math.max(point.y, 0), this.groundY - 50);
  }

  // Without a chosen base, the nearest one that still has ammunition fires.
  fireAt({ x, y }, chosen = null) {
    const target = { x, y };
    this.keepInField(target);

    const base =
      chosen ??
      this.bases
        .filter(({ ammo }) => ammo > 0)
        .sort((a, b) => Math.abs(a.x - x) - Math.abs(b.x - x))[0];

    if (!base?.ammo) {
      this.play("empty", { x });
      return;
    }

    base.ammo -= 1;
    this.shots.push(
      this.makeMissile({ x: base.x, y: this.groundY - 18 }, target, SHOT_SPEED)
    );
    this.play("launch", { x: base.x, volume: 0.7 });
  }

  makeMissile(from, target, speed) {
    const length = Math.hypot(target.x - from.x, target.y - from.y) || 1;
    return {
      startX: from.x,
      startY: from.y,
      x: from.x,
      y: from.y,
      target,
      vx: ((target.x - from.x) / length) * speed,
      vy: ((target.y - from.y) / length) * speed,
      left: length / speed,
    };
  }

  // Returns true once the missile has reached its target.
  fly(missile, dt) {
    missile.x += missile.vx * dt;
    missile.y += missile.vy * dt;
    missile.left -= dt;
    return missile.left <= 0;
  }

  stepShots(dt) {
    this.shots = this.shots.filter((shot) => {
      if (this.fly(shot, dt)) {
        this.explode(shot.target);
        return false;
      }
      return true;
    });
  }

  // --- explosions ---

  explode({ x, y }, sound = "blast") {
    this.blasts.push({ x, y, age: 0, radius: 0 });
    if (sound) {
      this.play(sound, { x, volume: 0.8 });
    }
  }

  stepBlasts(dt) {
    this.blasts = this.blasts.filter((blast) => {
      blast.age += dt;
      blast.radius = BLAST_RADIUS * this.blastSize(blast.age);
      return blast.age < BLAST_SECONDS;
    });
  }

  blastSize(age) {
    if (age < BLAST_GROW) {
      return age / BLAST_GROW;
    }
    return Math.min(1, (BLAST_SECONDS - age) / BLAST_SHRINK);
  }

  inBlast({ x, y }, extra = 0) {
    return this.blasts.some(
      (blast) => Math.hypot(blast.x - x, blast.y - y) < blast.radius + extra
    );
  }

  // --- enemies ---

  launch(from = null) {
    const targets = [
      ...this.livingCities.map(({ x }) => x),
      ...this.bases.map(({ x }) => x),
    ];
    const x = targets[Math.floor(this.random() * targets.length)];
    const speed =
      Math.min(38 + this.wave * 9, 170) * (0.85 + this.random() * 0.3);
    const enemy = this.makeMissile(
      from ?? { x: this.random() * this.width, y: 0 },
      { x, y: this.groundY - 6 },
      speed
    );
    // From the third wave on, some missiles split on the way down.
    const splits = !from && this.wave >= 3 && this.random() < 0.3;
    enemy.splitAt = splits ? (0.25 + this.random() * 0.25) * this.height : null;
    this.enemies.push(enemy);
  }

  stepEnemies(dt) {
    if (this.toLaunch > 0 && this.readyIn <= 0) {
      this.launchIn -= dt;
      if (this.launchIn <= 0) {
        const group = Math.min(
          this.toLaunch,
          1 + Math.floor(this.random() * Math.min(2 + this.wave / 3, 5))
        );
        for (let i = 0; i < group; i++) {
          this.launch();
        }
        this.play("falling", { x: this.enemies.at(-1).startX, volume: 0.4 });
        this.toLaunch -= group;
        this.launchIn =
          Math.max(0.9, 3.4 - this.wave * 0.2) * (0.7 + this.random() * 0.6);
      }
    }

    const survivors = [];
    const current = this.enemies;
    this.enemies = [];
    for (const enemy of current) {
      const landed = this.fly(enemy, dt);

      if (this.inBlast(enemy)) {
        this.addScore(POINTS.missile);
        this.explode(enemy, "chain");
      } else if (landed) {
        this.land(enemy.target);
      } else {
        if (enemy.splitAt !== null && enemy.y >= enemy.splitAt) {
          enemy.splitAt = null;
          this.play("split", { x: enemy.x, volume: 0.6 });
          this.launch({ x: enemy.x, y: enemy.y });
          this.launch({ x: enemy.x, y: enemy.y });
        }
        survivors.push(enemy);
      }
    }
    // Missiles that split off during this step are already in the list.
    this.enemies.push(...survivors);
  }

  land({ x, y }) {
    this.explode({ x, y }, null);

    const city = this.cities.find((other) => other.alive && other.x === x);
    if (city) {
      city.alive = false;
    }
    this.play(city ? "impact" : "ground", { x });
    const base = this.bases.find((other) => other.x === x);
    if (base) {
      base.ammo = 0;
    }
  }

  // A plane crosses the field and drops missiles on the way.
  stepPlane(dt) {
    if (!this.plane) {
      if (this.wave >= 2 && this.toLaunch > 0 && this.readyIn <= 0) {
        this.planeIn -= dt;
        if (this.planeIn <= 0) {
          const fromLeft = this.random() < 0.5;
          this.plane = {
            x: fromLeft ? -30 : this.width + 30,
            y: (0.15 + this.random() * 0.25) * this.height,
            vx: (fromLeft ? 1 : -1) * Math.min(70 + this.wave * 6, 150),
            dropIn: 1.5 + this.random() * 1.5,
            humIn: 0,
          };
        }
      }
      return;
    }

    const plane = this.plane;
    plane.humIn -= dt;
    if (plane.humIn <= 0) {
      plane.humIn = HUM_SECONDS;
      this.play("plane", { x: plane.x, volume: 0.5 });
    }
    plane.x += plane.vx * dt;
    plane.dropIn -= dt;
    if (plane.dropIn <= 0 && plane.x > 0 && plane.x < this.width) {
      plane.dropIn = 2 + this.random() * 2;
      this.launch({ x: plane.x, y: plane.y });
    }

    if (this.inBlast(plane, 10)) {
      this.addScore(POINTS.plane);
      this.explode(plane, "plane_dies");
      this.endPlane();
    } else if (plane.x < -40 || plane.x > this.width + 40) {
      this.endPlane();
    }
  }

  endPlane() {
    this.plane = null;
    this.planeIn = 6 + this.random() * 6;
  }

  // --- waves ---

  startWave() {
    this.wave += 1;
    this.readyIn = READY_SECONDS;
    this.play("warning", { volume: 0.6 });
    this.tallyIn = null;
    this.tally = null;
    this.toLaunch = Math.min(8 + this.wave * 2, 30);
    this.launchIn = 0;
    this.planeIn = 4 + this.random() * 5;
    this.plane = null;
    this.shots = [];
    this.enemies = [];
    this.blasts = [];
    this.bases.forEach((base) => (base.ammo = BASE_AMMO));

    while (this.spareCities > 0 && this.livingCities.length < CITIES) {
      const lost = this.cities.filter(({ alive }) => !alive);
      lost[Math.floor(this.random() * lost.length)].alive = true;
      this.spareCities -= 1;
      this.play("rebuilt", { delay: 0.4 });
    }
  }

  stepWave(dt) {
    this.readyIn = Math.max(0, this.readyIn - dt);

    if (this.endingIn !== null) {
      this.endingIn -= dt;
      this.over = this.endingIn <= 0;
      return;
    }
    if (this.tallyIn !== null) {
      this.tallyIn -= dt;
      if (this.tallyIn <= 0) {
        this.startWave();
      }
      return;
    }

    const busy =
      this.toLaunch > 0 ||
      this.enemies.length ||
      this.plane ||
      this.shots.length ||
      this.blasts.length;

    if (!this.livingCities.length && !this.spareCities) {
      this.endingIn = ENDING_SECONDS;
      this.play("over");
    } else if (!busy) {
      this.finishWave();
    }
  }

  finishWave() {
    const spareShots = this.bases.reduce((sum, { ammo }) => sum + ammo, 0);
    const cities = this.livingCities.length;
    const bonus =
      (spareShots * POINTS.spareShot + cities * POINTS.city) * this.multiplier;

    this.tally = { spareShots, cities, bonus };
    this.tallyIn = TALLY_SECONDS;
    this.score += bonus;
    this.earnCities();
    this.play("clear");
    // One after another, like the pictures of what is left.
    for (let i = 0; i < cities; i++) {
      this.play("city", { delay: 0.5 + i * 0.16, gap: 0, volume: 0.6 });
    }
    for (let i = 0; i < spareShots; i++) {
      this.play("count", { delay: 1.6 + i * 0.04, gap: 0, volume: 0.4 });
    }
  }

  addScore(points) {
    // Whatever still blows up after the last city falls no longer counts.
    if (this.endingIn === null) {
      this.score += points * this.multiplier;
      this.earnCities();
    }
  }

  earnCities() {
    while (this.score >= this.nextCityAt) {
      this.nextCityAt += EXTRA_CITY_EVERY;
      this.spareCities += 1;
    }
  }

  // --- drawing ---

  draw(context) {
    context.fillStyle = COLOURS.background;
    context.fillRect(0, 0, this.width, this.height);
    context.fillStyle = COLOURS.star;
    this.stars.forEach(({ x, y, size }) => context.fillRect(x, y, size, size));

    context.lineJoin = "round";
    context.lineCap = "round";

    this.drawGround(context);
    this.enemies.forEach((enemy) =>
      this.drawTrail(context, enemy, COLOURS.enemy, 2)
    );
    this.shots.forEach((shot) => {
      this.drawTrail(context, shot, COLOURS.shot, 1.5);
      this.drawTarget(context, shot.target);
    });
    if (this.plane) {
      this.drawPlane(context);
    }
    this.drawBlasts(context);
    this.drawCursor(context);
    this.drawStatus(context);
  }

  drawGround(context) {
    context.fillStyle = COLOURS.ground;
    context.fillRect(0, this.groundY, this.width, GROUND);

    this.cities.forEach(({ x, alive }) => {
      if (alive) {
        context.fillStyle = COLOURS.city;
        [
          [-24, 14],
          [-14, 26],
          [-4, 18],
          [6, 30],
          [16, 12],
        ].forEach(([dx, tall]) =>
          context.fillRect(x + dx, this.groundY - tall, 8, tall)
        );
      } else {
        context.fillStyle = COLOURS.star;
        context.fillRect(x - 22, this.groundY - 4, 14, 4);
        context.fillRect(x - 2, this.groundY - 6, 9, 6);
        context.fillRect(x + 12, this.groundY - 3, 10, 3);
      }
    });

    context.textAlign = "center";
    context.textBaseline = "middle";
    context.font = "600 20px 'Barlow Condensed', ui-monospace, monospace";
    this.bases.forEach(({ x, ammo }) => {
      context.fillStyle = ammo ? COLOURS.base : COLOURS.star;
      context.beginPath();
      context.moveTo(x - 30, this.groundY);
      context.lineTo(x - 10, this.groundY - 18);
      context.lineTo(x + 10, this.groundY - 18);
      context.lineTo(x + 30, this.groundY);
      context.fill();
      context.fillText(String(ammo), x, this.groundY + GROUND / 2);
    });
  }

  drawTrail(context, missile, colour, width) {
    context.strokeStyle = colour;
    context.lineWidth = width;
    context.globalAlpha = 0.6;
    context.beginPath();
    context.moveTo(missile.startX, missile.startY);
    context.lineTo(missile.x, missile.y);
    context.stroke();
    context.globalAlpha = 1;
    context.fillStyle = COLOURS.shot;
    context.fillRect(missile.x - 2, missile.y - 2, 4, 4);
  }

  drawTarget(context, { x, y }) {
    context.beginPath();
    context.moveTo(x - 5, y - 5);
    context.lineTo(x + 5, y + 5);
    context.moveTo(x + 5, y - 5);
    context.lineTo(x - 5, y + 5);
    context.stroke();
  }

  drawPlane(context) {
    const { x, y, vx } = this.plane;
    const facing = Math.sign(vx);
    context.fillStyle = COLOURS.plane;
    context.beginPath();
    context.moveTo(x + 24 * facing, y);
    context.lineTo(x - 2 * facing, y - 5);
    context.lineTo(x - 20 * facing, y - 14);
    context.lineTo(x - 16 * facing, y);
    context.lineTo(x - 8 * facing, y + 9);
    context.lineTo(x + 4 * facing, y + 4);
    context.fill();
  }

  drawBlasts(context) {
    this.blasts.forEach(({ x, y, age, radius }) => {
      const colours = COLOURS.blasts;
      context.fillStyle = colours[Math.floor(age * 14) % colours.length];
      context.beginPath();
      context.arc(x, y, radius, 0, Math.PI * 2);
      context.fill();
    });
  }

  drawCursor(context) {
    const { x, y } = this.cursor;
    context.strokeStyle = COLOURS.base;
    context.lineWidth = 2;
    context.beginPath();
    context.moveTo(x - 13, y);
    context.lineTo(x - 4, y);
    context.moveTo(x + 4, y);
    context.lineTo(x + 13, y);
    context.moveTo(x, y - 13);
    context.lineTo(x, y - 4);
    context.moveTo(x, y + 4);
    context.lineTo(x, y + 13);
    context.stroke();
  }

  drawStatus(context) {
    const font = "'Barlow Condensed', ui-monospace, monospace";
    context.fillStyle = COLOURS.text;
    context.textBaseline = "top";
    context.textAlign = "left";
    context.font = `600 30px ${font}`;
    context.fillText(this.score.toLocaleString("en-GB"), 20, 16);
    context.textAlign = "right";
    context.fillText(`×${this.multiplier}`, this.width - 20, 16);

    context.textAlign = "center";
    if (this.tally) {
      this.drawTally(context, font);
    } else if (this.readyIn > 0) {
      context.fillText(String(this.wave), this.width / 2, 16);
    }
  }

  // Shown in pictures rather than words, so there is nothing to translate.
  drawTally(context, font) {
    const x = this.width / 2;
    const y = this.height * 0.36;
    const { cities, spareShots, bonus } = this.tally;

    context.fillStyle = COLOURS.city;
    for (let i = 0; i < cities; i++) {
      const left = x - cities * 13 + i * 26 + 3;
      context.fillRect(left, y + 8, 8, 14);
      context.fillRect(left + 10, y, 8, 22);
    }
    context.fillStyle = COLOURS.base;
    for (let i = 0; i < spareShots; i++) {
      context.fillRect(x - spareShots * 4 + i * 8 + 2, y + 34, 4, 12);
    }
    context.fillStyle = COLOURS.text;
    context.font = `600 40px ${font}`;
    context.fillText(`+${bonus.toLocaleString("en-GB")}`, x, y + 60);
  }
}
