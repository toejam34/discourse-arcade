import Gallery, { FIRE, FIRE_FRAMES } from "../gallery.js";
import { drawGlow } from "../glow.js";
import { recordedSongs } from "../songs/recorded.js";
import SoundSet from "../sound-set.js";
import Sparks from "../sparks.js";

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

const PICTURES = new Gallery("defence", {
  // The top row stands, the bottom row is what is left.
  cities: { width: 192, height: 176, y: 160 },
  // From left to right they aim from left to right. The bottom row is empty.
  launchers: { width: 160, height: 128, y: 114 },
  planes: { width: 176, height: 88 },
  dusk: {},
});
const CITY_WIDTH = 176;
const LAUNCHER_WIDTH = 142;
const AIMS = 5;
const PLANES = 2;
const PLANE_FRAMES = 4;

const COLOURS = {
  background: "#0b0d1c",
  text: "#ffffff",
  muted: "rgb(255 255 255 / 35%)",
  sight: "255 212 0",
  alarm: "255 80 60",
  shot: "130 210 255",
  enemy: "255 90 50",
  ground: ["#2b2136", "#120e1c", "#07060c"],
};
const FONT = "'Barlow Condensed', ui-monospace, monospace";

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
    this.slot = width / (CITIES + 3);
    this.sparks = new Sparks();
    PICTURES.preload();
    FIRE.preload();
    SOUNDS.prepare(sound);
    this.startWave();
  }

  get multiplier() {
    return Math.min(Math.ceil(this.wave / 2), 6);
  }

  get livingCities() {
    return this.cities.filter(({ alive }) => alive);
  }

  // Everything keeps its place in a field of another shape, and missiles still
  // arrive at the same moment.
  resize({ width, height }) {
    const groundY = height - GROUND;
    const across = width / this.width;
    const down = groundY / this.groundY;
    const to = ({ x, y }) => ({ x: x * across, y: y * down });

    [...this.shots, ...this.enemies].forEach((missile) => {
      const start = to({ x: missile.startX, y: missile.startY });
      Object.assign(missile, to(missile), {
        startX: start.x,
        startY: start.y,
        target: to(missile.target),
        vx: missile.vx * across,
        vy: missile.vy * down,
        splitAt: missile.splitAt && missile.splitAt * down,
      });
    });
    [this.cursor, this.plane, ...this.blasts].forEach(
      (thing) => thing && Object.assign(thing, to(thing))
    );
    [...this.bases, ...this.cities].forEach((place) => (place.x *= across));
    this.sparks.relocate(to);
    this.slot *= across;
    this.groundY = groundY;
    this.width = width;
    this.height = height;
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
    this.stepSights(dt);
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
    this.sparks.scatter({
      x: base.x,
      y: this.groundY - 40,
      count: 10,
      speed: 120,
      colour: "255 200 110",
      life: 0.35,
    });
    this.sparks.smoke({ x: base.x, y: this.groundY - 28, count: 4, size: 13 });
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
    this.blasts.push({ x, y, age: 0, radius: 0, turn: Math.random() * 6 });
    this.sparks.wave({ x, y, size: BLAST_RADIUS * 1.7 });
    this.sparks.scatter({
      x,
      y,
      count: 12,
      speed: 170,
      colour: "255 180 80",
      fall: 60,
    });
    if (sound) {
      this.play(sound, { x, volume: 0.8 });
    }
  }

  stepBlasts(dt) {
    this.blasts = this.blasts.filter((blast) => {
      blast.age += dt;
      blast.radius = BLAST_RADIUS * this.blastSize(blast.age);
      if (blast.age >= BLAST_SECONDS) {
        const { x, y } = blast;
        this.sparks.smoke({ x, y, count: 4, size: 20, colour: "70 60 74" });
        return false;
      }
      return true;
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
    this.sparks.explode({
      x,
      y: this.groundY,
      size: this.slot * (city ? 0.85 : 0.7),
      seconds: 1.9,
      kind: "ground",
    });
    this.sparks.scatter({
      x,
      y,
      count: 40,
      speed: 300,
      colour: "255 150 60",
      life: 1.3,
      size: 4,
      fall: 320,
    });
    this.sparks.shake(city ? 14 : 8);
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
            kind: this.wave % PLANES,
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
      this.sparks.explode({
        x: plane.x,
        y: plane.y,
        size: 52,
        dx: plane.vx / 2,
        dy: 30,
      });
      this.sparks.shake(5);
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

  // --- things to look at ---

  stepSights(dt) {
    const { sparks } = this;
    sparks.step(dt);
    const every = (seconds, act) => {
      const now = Math.floor(this.time / seconds);
      if (now !== Math.floor((this.time - dt) / seconds)) {
        act();
      }
    };
    every(0.03, () =>
      this.shots.forEach(({ x, y, vx, vy }) =>
        sparks.add({
          kind: "spark",
          x,
          y,
          dx: -vx * 0.15 + sparks.between(-20, 20),
          dy: -vy * 0.15,
          life: 0.3,
          size: 5,
          colour: "255 190 90",
        })
      )
    );
    every(0.12, () =>
      this.enemies.forEach(({ x, y }) =>
        sparks.smoke({ x, y: y - 4, size: 5, colour: "120 90 100", life: 1 })
      )
    );
    // What is left of a city keeps smouldering.
    every(0.25, () =>
      this.cities
        .filter(({ alive }) => !alive)
        .forEach(({ x }) => {
          const near = sparks.between(-0.35, 0.35) * this.slot;
          sparks.smoke({
            x: x + near,
            y: this.groundY - 14,
            size: this.slot * 0.14,
            colour: "38 32 40",
            life: 2.6,
            rise: 24,
          });
          sparks.add({
            kind: "spark",
            x: x + near,
            y: this.groundY - 8,
            dx: sparks.between(-10, 14),
            dy: sparks.between(-60, -25),
            life: 1.2,
            size: 2.4,
            colour: "255 130 50",
          });
        })
    );
  }

  // --- drawing ---

  draw(context) {
    context.fillStyle = COLOURS.background;
    context.fillRect(0, 0, this.width, this.height);
    context.save();
    this.sparks.tremble(context);
    this.drawSky(context);
    this.sparks.draw(context, { behind: true });
    this.drawGround(context);

    this.enemies.forEach((enemy) => {
      this.drawTrail(context, enemy, COLOURS.enemy, 2.6);
      this.drawWarhead(context, enemy);
    });
    this.shots.forEach((shot) => {
      this.drawTrail(context, shot, COLOURS.shot, 3.2);
      drawGlow(context, {
        x: shot.x,
        y: shot.y,
        radius: 11,
        colour: COLOURS.shot,
      });
      this.drawTarget(context, shot.target);
    });
    if (this.plane) {
      this.drawPlane(context, this.plane);
    }
    this.drawBlasts(context);
    this.sparks.draw(context);
    context.restore();

    this.drawCursor(context);
    this.drawStatus(context);
  }

  // The horizon stays behind the cities, whatever the shape of the field.
  drawSky(context) {
    const picture = PICTURES.picture("dusk");
    if (!picture) {
      return;
    }
    const scale = Math.max(
      (this.width + 16) / picture.width,
      (this.groundY + 24) / picture.height
    );
    const width = picture.width * scale;
    context.drawImage(
      picture,
      // Where the moon can be seen on a narrow field too.
      (this.width - width) * 0.62,
      this.groundY + 12 - picture.height * scale,
      width,
      picture.height * scale
    );
  }

  drawGround(context) {
    const { groundY } = this;
    const earth = context.createLinearGradient(0, groundY - 6, 0, this.height);
    COLOURS.ground.forEach((colour, index) =>
      earth.addColorStop(index / 2, colour)
    );
    context.fillStyle = earth;
    context.fillRect(-20, groundY - 5, this.width + 40, GROUND + 25);
    context.fillStyle = "rgb(255 150 90 / 35%)";
    context.fillRect(-20, groundY - 5, this.width + 40, 1.2);
    // The lights of a road along the front.
    for (let x = 9; x < this.width; x += 26) {
      drawGlow(context, {
        x,
        y: groundY + 7,
        radius: 5,
        colour: "255 190 110",
        alpha: 0.55,
      });
    }

    this.cities.forEach(({ x, alive }, index) => {
      if (alive) {
        drawGlow(context, {
          x,
          y: groundY - 16,
          radius: this.slot * 0.75,
          colour: "255 170 90",
          alpha: 0.22,
        });
      }
      PICTURES.draw(context, "cities", {
        frame: index + (alive ? 0 : CITIES),
        x,
        y: groundY,
        scale: (this.slot * 0.97) / CITY_WIDTH,
      });
    });

    context.textAlign = "center";
    context.textBaseline = "middle";
    context.font = `600 22px ${FONT}`;
    this.bases.forEach(({ x, ammo }) => {
      const { cursor } = this;
      const aim = Math.atan2(cursor.x - x, groundY - cursor.y) / 0.36;
      const middle = (AIMS - 1) / 2;
      const frame = Math.round(Math.max(-middle, Math.min(middle, aim)));
      PICTURES.draw(context, "launchers", {
        frame: frame + middle + (ammo ? 0 : AIMS),
        x,
        y: groundY + 5,
        scale: (this.slot * 0.95) / LAUNCHER_WIDTH,
      });
      this.drawAmmo(context, x, ammo);
    });
  }

  // One small bar for every shot that is left, and their number.
  drawAmmo(context, x, ammo) {
    const y = this.groundY + 14;
    for (let i = 0; i < BASE_AMMO; i++) {
      context.fillStyle = i < ammo ? "#ffd400" : COLOURS.muted;
      context.fillRect(x - 29.5 + i * 6, y, 4, 7);
    }
    const low = ammo <= 3 && Math.floor(this.time * 4) % 2;
    context.fillStyle = low ? `rgb(${COLOURS.alarm})` : COLOURS.text;
    context.fillText(String(ammo), x, y + 19);
  }

  // A trail fades towards where it began.
  drawTrail(context, { startX, startY, x, y }, colour, width) {
    const fade = context.createLinearGradient(startX, startY, x, y);
    fade.addColorStop(0, `rgb(${colour} / 4%)`);
    fade.addColorStop(0.6, `rgb(${colour} / 38%)`);
    fade.addColorStop(1, `rgb(${colour} / 95%)`);
    context.save();
    context.globalCompositeOperation = "lighter";
    context.strokeStyle = fade;
    context.lineCap = "round";
    [width * 2.6, width].forEach((lineWidth, index) => {
      context.globalAlpha = index ? 1 : 0.28;
      context.lineWidth = lineWidth;
      context.beginPath();
      context.moveTo(startX, startY);
      context.lineTo(x, y);
      context.stroke();
    });
    context.restore();
  }

  drawWarhead(context, { x, y, vx, vy }) {
    const flicker = 0.8 + 0.2 * Math.sin(this.time * 40 + x);
    drawGlow(context, {
      x,
      y,
      radius: 17,
      colour: COLOURS.enemy,
      alpha: flicker,
    });
    context.save();
    context.translate(x, y);
    context.rotate(Math.atan2(vy, vx));
    context.fillStyle = "#d9dde6";
    context.beginPath();
    context.moveTo(7, 0);
    context.quadraticCurveTo(2, -3.4, -6, -2.6);
    context.lineTo(-6, 2.6);
    context.quadraticCurveTo(2, 3.4, 7, 0);
    context.fill();
    context.fillStyle = "#ff4d3a";
    context.fillRect(-3, -2.8, 2.2, 5.6);
    context.restore();
  }

  drawTarget(context, { x, y }) {
    const beat = 7 + Math.sin(this.time * 16) * 1.5;
    context.strokeStyle = `rgb(${COLOURS.shot})`;
    context.lineWidth = 1.8;
    context.beginPath();
    [0, 1, 2, 3].forEach((quarter) => {
      const angle = (quarter + 0.5) * (Math.PI / 2);
      context.moveTo(x + Math.cos(angle) * 3, y + Math.sin(angle) * 3);
      context.lineTo(x + Math.cos(angle) * beat, y + Math.sin(angle) * beat);
    });
    context.stroke();
  }

  drawPlane(context, { x, y, vx, kind }) {
    const facing = Math.sign(vx);
    const beat = 0.75 + 0.25 * Math.sin(this.time * 60);
    drawGlow(context, {
      x: x - facing * 34,
      y: y + 2,
      radius: 9,
      long: 3,
      turn: Math.PI / 2,
      colour: kind ? "110 180 255" : "255 150 70",
      alpha: beat,
    });
    PICTURES.draw(context, "planes", {
      frame: kind * PLANE_FRAMES + (Math.floor(this.time * 6) % PLANE_FRAMES),
      x,
      y,
      scale: 0.5,
      flip: facing < 0,
    });
  }

  drawBlasts(context) {
    this.blasts.forEach(({ x, y, age, radius, turn }) => {
      const fading = Math.min((BLAST_SECONDS - age) / BLAST_SHRINK, 1);
      const flash = Math.max(1 - age * 5, 0);
      drawGlow(context, {
        x,
        y,
        radius: radius * 2.3 + flash * 60,
        colour: "255 150 60",
        alpha: 0.55 * fading + flash * 0.5,
      });
      FIRE.draw(context, "orb", {
        frame: Math.floor(age * 18) % FIRE_FRAMES.orb,
        x,
        y,
        scale: radius / 70,
        turn: turn + age * 0.6,
      });
      drawGlow(context, {
        x,
        y,
        radius: radius * 0.8,
        colour: "255 236 190",
        alpha: 0.75 * (1 - age / BLAST_SECONDS),
      });
    });
  }

  drawCursor(context) {
    const { x, y } = this.cursor;
    const empty = this.bases.every(({ ammo }) => !ammo);
    const colour = empty ? COLOURS.alarm : COLOURS.sight;
    context.save();
    context.shadowColor = "rgb(0 0 0 / 70%)";
    context.shadowBlur = 4;
    context.strokeStyle = `rgb(${colour})`;
    context.lineWidth = 2;
    context.beginPath();
    [0, 1, 2, 3].forEach((quarter) => {
      const angle = quarter * (Math.PI / 2);
      const [dx, dy] = [Math.cos(angle), Math.sin(angle)];
      context.moveTo(x + dx * 5, y + dy * 5);
      context.lineTo(x + dx * 17, y + dy * 17);
      context.moveTo(
        x + Math.cos(angle + 0.4) * 12,
        y + Math.sin(angle + 0.4) * 12
      );
      context.arc(x, y, 12, angle + 0.4, angle + Math.PI / 2 - 0.4);
    });
    context.stroke();
    context.fillStyle = `rgb(${colour})`;
    context.fillRect(x - 1, y - 1, 2, 2);
    context.restore();
  }

  drawStatus(context) {
    context.save();
    context.shadowColor = "rgb(0 0 0 / 80%)";
    context.shadowBlur = 6;
    context.fillStyle = COLOURS.text;
    context.textBaseline = "top";
    context.textAlign = "left";
    context.font = `600 32px ${FONT}`;
    context.fillText(this.score.toLocaleString("en-GB"), 20, 14);
    context.textAlign = "right";
    context.fillStyle = "#ffd400";
    context.fillText(`×${this.multiplier}`, this.width - 20, 14);

    context.fillStyle = COLOURS.text;
    context.textAlign = "center";
    if (this.tally) {
      this.drawTally(context);
    } else if (this.readyIn > 0) {
      // The number of the wave comes in large, and then fades.
      const age = READY_SECONDS - this.readyIn;
      const size = 74 + 60 * Math.max(0, 1 - age * 5);
      context.globalAlpha = Math.min(1, this.readyIn * 1.6);
      context.font = `600 ${Math.round(size)}px ${FONT}`;
      context.textBaseline = "middle";
      context.fillText(String(this.wave), this.width / 2, this.height * 0.32);
    }
    context.restore();
  }

  // Shown in pictures rather than words, so there is nothing to translate.
  drawTally(context) {
    const x = this.width / 2;
    const y = this.height * 0.34;
    const { spareShots, bonus } = this.tally;
    const age = TALLY_SECONDS - this.tallyIn;
    const across = Math.min(64, this.width / 9);

    const living = this.cities.flatMap(({ alive }, index) =>
      alive ? [index] : []
    );
    // They appear as they are heard, see finishWave.
    living
      .slice(0, Math.max(0, Math.floor((age - 0.5) / 0.16) + 1))
      .forEach((frame, i) =>
        PICTURES.draw(context, "cities", {
          frame,
          x: x + (i - (living.length - 1) / 2) * across,
          y,
          scale: (across * 0.92) / CITY_WIDTH,
        })
      );
    context.fillStyle = "#ffd400";
    const counted = Math.min(spareShots, Math.floor((age - 1.6) / 0.04) + 1);
    for (let i = 0; i < counted; i++) {
      context.fillRect(x - spareShots * 4 + i * 8 + 2, y + 18, 4, 13);
    }
    context.fillStyle = COLOURS.text;
    context.font = `600 46px ${FONT}`;
    context.fillText(`+${bonus.toLocaleString("en-GB")}`, x, y + 44);
  }
}
