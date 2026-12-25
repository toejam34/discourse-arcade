import { i18n } from "discourse-i18n";
import { recordedSong } from "../songs/recorded.js";
import { art, drawFrame, preload } from "./breakers/art.js";
import { drawFoe, spawn, stepFoe } from "./breakers/foes.js";
import { isFull, priceOf, resaleOf, STOCK } from "./breakers/garage.js";
import Guardian from "./breakers/guardians.js";
import {
  BREAKABLE,
  CELL,
  HALFWAY,
  LEVEL_ROWS,
  LEVELS,
  makeLevel,
} from "./breakers/levels.js";

// Breakers: fly a breakdown truck through five places that are overrun by
// rogue scrapyard machines. Wrecks leave bolts behind, to spend in the garage.
const SCROLL = 62;
const BACKWARDS = 90;
// How far back the ground can be rolled.
const MOST_BACK = 240;
const SHIP_SPEED = 270;
const ENGINE_SPEED = 370;
const SHIP_RADIUS = 17;
const START_SHIPS = 3;
const ARMOUR = 100;
const PLATING = 60;
const SAFE_SECONDS = 2.6;
const RESPAWN_SECONDS = 1.3;
const ENDING_SECONDS = 2.4;
const CLEAR_SECONDS = 2.4;
const MESSAGE_SECONDS = 2.6;

const FIRE_GAP = 0.14;
const SHOT_SPEED = 720;
const TWIN_GAP = 0.3;
const ROCKET_GAP = 0.85;
const OVERCHARGE_SECONDS = 10;
const SAW_REACH = 62;
const SAW_DAMAGE = 9;

const HURT = { shot: 12, touch: 20, scrape: 14, arm: 24 };
const COIN_VALUE = 10;
const COIN_SECONDS = 9;
const MAGNET_REACH = 210;
const COIN_REACH = 60;
// Picking up bolts without being hit makes everything worth more.
const COINS_PER_STEP = 12;
const MOST_TIMES = 5;

const GUARDIAN_POINTS = 2_000;
const HALFWAY_POINTS = 1_000;
const CLEAR_POINTS = 1_500;
const MOST_SPARKS = 260;
const FONT = "'Barlow Condensed', system-ui, sans-serif";
const CARGO = ["overcharge", "repair", "plates", "part"];
const PARTS = ["side", "tail", "rockets", "saw", "twin", "nose"];
const COLOURS = {
  yellow: "#ffd400",
  text: "#ffffff",
  muted: "#aab3c2",
  panel: "rgb(12 15 24 / 90%)",
};

function text(key, options) {
  return i18n(`arcade.games.breakers.ui.${key}`, options);
}

function levelName(level) {
  return i18n(`arcade.games.breakers.stage_names.${(level % LEVELS) + 1}`);
}

function near(a, b, reach) {
  return Math.hypot(a.x - b.x, a.y - b.y) < reach;
}

function isHeadingFor({ x, y, dx, dy }, spot) {
  const speed = Math.hypot(dx, dy);
  const ahead = ((spot.x - x) * dx + (spot.y - y) * dy) / speed;
  const beside = ((spot.x - x) * dy - (spot.y - y) * dx) / speed;
  return ahead > 0 && Math.abs(beside) < spot.radius;
}

export default class Breakers {
  static music = recordedSong("breakers", { bars: 80, bpm: 174 });
  static usesPointer = true;
  static touch = [];

  static keys = {
    ArrowLeft: "left",
    KeyA: "left",
    ArrowRight: "right",
    KeyD: "right",
    ArrowUp: "up",
    KeyW: "up",
    ArrowDown: "down",
    KeyS: "down",
    Space: "fire",
    Enter: "leave",
  };

  static size({ portrait }) {
    return portrait ? { width: 640, height: 960 } : { width: 640, height: 720 };
  }

  constructor({ width, height, random = Math.random, sound = null }) {
    this.width = width;
    this.height = height;
    this.random = random;
    this.sound = sound;
    this.time = 0;
    this.score = 0;
    this.over = false;
    this.ships = START_SHIPS;
    this.bolts = 0;
    this.fitted = {};
    this.sparesBought = 0;
    this.armour = ARMOUR;
    this.times = 1;
    this.streak = 0;
    this.stagesWon = [];
    this.levelStart = 0;
    this.floor = 0;
    this.sparks = [];
    this.endingIn = null;
    this.message = null;
    preload(["ship", "foes", "limbs", "blocks", "fire", "dot"]);
    this.startLevel(0);
    this.spawnShip();
  }

  // Everything gets faster and tougher from level to level.
  get pace() {
    return Math.min(1 + this.level * 0.08, 2);
  }

  get most() {
    return ARMOUR + (this.fitted.plating ? PLATING : 0);
  }

  get target() {
    return this.ship ?? { x: this.width / 2, y: this.height };
  }

  get saw() {
    const angle = this.time * 3.2;
    return {
      x: this.ship.x + Math.cos(angle) * SAW_REACH,
      y: this.ship.y + Math.sin(angle) * SAW_REACH,
    };
  }

  get shelf() {
    const columns = 2;
    const gap = 10;
    const width = (this.width - 60 - gap) / columns;
    const height = this.height > 800 ? 72 : 58;
    const top = this.height > 800 ? 300 : 214;
    return STOCK.map((item, index) => ({
      item,
      x: 30 + (index % columns) * (width + gap),
      y: top + Math.floor(index / columns) * (height + 8),
      width,
      height,
    }));
  }

  get exit() {
    const last = this.shelf.at(-1);
    return {
      x: this.width / 2 + 5,
      y: last.y,
      width: last.width,
      height: last.height,
    };
  }

  startLevel(level) {
    this.level = level;
    const { rows, waves } = makeLevel(level, this.random);
    this.rows = rows;
    this.waves = waves;
    this.scroll = 0;
    this.furthest = 0;
    this.guardiansDone = 0;
    this.guardian = null;
    this.garage = null;
    this.clearIn = null;
    this.foes = [];
    this.shots = [];
    this.enemyShots = [];
    this.coins = [];
    this.crates = [];
    this.levelStart = this.score;
    const place = level % LEVELS;
    preload([`floor${place}`, "boss5", `boss${place}`]);
    this.say(levelName(level), text("level", { number: level + 1 }));
  }

  say(title, note = null) {
    this.message = { title, note, until: this.time + MESSAGE_SECONDS };
  }

  // --- time ---

  step(dt, input) {
    this.time += dt;
    if (this.garage) {
      this.stepGarage(input);
      return;
    }
    if (this.endingIn !== null) {
      this.endingIn -= dt;
      this.over = this.endingIn <= 0;
    }

    this.stepShip(dt, input);
    this.stepScroll(dt, input);
    this.stepWaves();
    this.stepFoes(dt);
    this.stepGuardian(dt);
    this.stepShots(dt);
    this.stepCoins(dt);
    this.sparks = this.sparks.filter((spark) => {
      spark.age += dt;
      spark.x += (spark.dx ?? 0) * dt;
      spark.y += (spark.dy ?? 0) * dt;
      return spark.age < spark.life;
    });
    this.fallCheck();
  }

  // --- the ground ---

  // The top of a row on the screen.
  rowY(row) {
    return this.height - (row + 1) * CELL + this.scroll;
  }

  cellAt(x, y) {
    const row = Math.floor((this.height + this.scroll - y) / CELL);
    const column = Math.floor(x / CELL);
    return { row, column, cell: this.rows[row]?.[column] ?? null };
  }

  stepScroll(dt, { held }) {
    const guardianAt =
      (this.guardiansDone === 0 ? HALFWAY : LEVEL_ROWS) * CELL -
      this.height * 0.55;
    const back =
      this.ship &&
      !this.guardian &&
      held.has("down") &&
      this.ship.y >= this.height - 46;
    let speed = back ? -BACKWARDS : SCROLL * Math.min(this.pace, 1.35);
    if (back && this.scroll <= Math.max(this.furthest - MOST_BACK, 0)) {
      speed = 0;
    }
    if (this.guardian || this.scroll >= guardianAt) {
      speed = 0;
    }
    const moved = speed * dt;
    this.scroll += moved;
    this.furthest = Math.max(this.furthest, this.scroll);
    // The floor lies deeper, so it moves more slowly. It never stops.
    this.floor += (speed ? moved : SCROLL * dt) * 0.55;

    this.foes.forEach((foe) => {
      if (foe.grounded) {
        foe.y += moved;
      }
    });
    [...this.coins, ...this.crates].forEach((thing) => (thing.y += moved));

    if (this.scroll >= guardianAt && !this.guardian && this.clearIn === null) {
      const halfway = this.guardiansDone === 0;
      this.guardian = new Guardian({
        level: this.level % LEVELS,
        halfway,
        toughness: 1 + this.level * 0.25,
        width: this.width,
      });
      this.say(text("warning"), text(`guardians.${this.guardian.index}`));
      this.sound?.tone({ from: 220, to: 110, seconds: 0.9, type: "sawtooth" });
    }
  }

  stepWaves() {
    const top = Math.floor((this.furthest + this.height) / CELL);
    while (this.waves.length && this.waves[0].row <= top) {
      const { row, kind } = this.waves.shift();
      const foes = spawn(kind, {
        width: this.width,
        random: this.random,
        row: this.rows[row],
        rowY: this.rowY(row),
      });
      foes.forEach((foe) => (foe.health *= 1 + this.level * 0.15));
      this.foes.push(...foes);
    }
  }

  // --- the ship ---

  spawnShip() {
    this.ship = {
      x: this.width / 2,
      y: this.height - 110,
      lean: 0,
      safeFor: SAFE_SECONDS,
    };
    this.goal = null;
    this.armour = this.most;
    this.respawnIn = null;
    this.fireIn = 0;
    this.twinIn = 0;
    this.rocketIn = 0;
    this.overcharge = 0;
  }

  stepShip(dt, { held, pointer }) {
    const { ship } = this;
    if (!ship) {
      if (this.respawnIn !== null) {
        this.respawnIn -= dt;
        if (this.respawnIn <= 0) {
          this.spawnShip();
        }
      }
      return;
    }

    ship.safeFor = Math.max(ship.safeFor - dt, 0);
    this.overcharge = Math.max(this.overcharge - dt, 0);
    const speed = this.fitted.engine ? ENGINE_SPEED : SHIP_SPEED;
    let dx = (held.has("right") ? 1 : 0) - (held.has("left") ? 1 : 0);
    let dy = (held.has("down") ? 1 : 0) - (held.has("up") ? 1 : 0);
    if (dx || dy) {
      this.goal = null;
      const length = Math.hypot(dx, dy);
      dx *= (speed * dt) / length;
      dy *= (speed * dt) / length;
    } else {
      if (pointer) {
        // Stay in view above a finger.
        this.goal = { x: pointer.x, y: pointer.y - 44 };
      }
      if (this.goal) {
        dx = this.goal.x - ship.x;
        dy = this.goal.y - ship.y;
        const length = Math.hypot(dx, dy);
        const reach = Math.min(speed * 1.5 * dt, length);
        dx *= length ? reach / length : 0;
        dy *= length ? reach / length : 0;
      }
    }

    const wanted = Math.max(-2, Math.min(2, (dx / dt / speed) * 2));
    ship.lean += (wanted - ship.lean) * Math.min(dt * 9, 1);
    this.moveShip(dx, dy, dt);

    // Guns fire on their own when steering with a finger or the mouse.
    if (held.has("fire") || this.goal || this.autofire) {
      this.fire(dt);
    }
    if (this.fitted.saw) {
      this.stepSaw(dt);
    }
    if (Math.floor(this.time * 30) !== Math.floor((this.time - dt) * 30)) {
      [-21, 21].forEach((side) =>
        this.spark({
          x: ship.x + side,
          y: ship.y + 24,
          dx: this.random() * 20 - 10,
          dy: 140,
          life: 0.22,
          size: 9,
          colour: this.overcharge ? "120 230 255" : "255 150 50",
        })
      );
    }
  }

  // Blocks push the ship out of the way, and scrape off some armour.
  moveShip(dx, dy, dt) {
    const { ship } = this;
    ship.x = Math.min(Math.max(ship.x + dx, 26), this.width - 26);
    ship.y = Math.min(Math.max(ship.y + dy, 40), this.height - 34);

    let touched = false;
    for (let pass = 0; pass < 2; pass++) {
      const middle = this.cellAt(ship.x, ship.y);
      for (let row = middle.row - 1; row <= middle.row + 1; row++) {
        for (let column = middle.column - 1; column <= middle.column + 1; ) {
          if (this.rows[row]?.[column]) {
            touched = this.pushOut(row, column) || touched;
          }
          column += 1;
        }
      }
    }
    if (touched) {
      if (ship.safeFor <= 0) {
        this.damage(HURT.scrape * dt, { quiet: true });
      }
      this.spark({
        x: ship.x + this.random() * 40 - 20,
        y: ship.y - 14 + this.random() * 20,
        dx: this.random() * 160 - 80,
        dy: 120,
        life: 0.25,
        size: 6,
        colour: "255 220 130",
      });
    }
  }

  pushOut(row, column) {
    const { ship } = this;
    const left = column * CELL;
    const top = this.rowY(row);
    const x = Math.max(left, Math.min(ship.x, left + CELL));
    const y = Math.max(top, Math.min(ship.y, top + CELL));
    let dx = ship.x - x;
    let dy = ship.y - y;
    let away = Math.hypot(dx, dy);
    if (away >= SHIP_RADIUS) {
      return false;
    }
    if (away === 0) {
      // Right inside: leave by the nearest side.
      const ways = [
        [ship.x - left, -1, 0],
        [left + CELL - ship.x, 1, 0],
        [top + CELL - ship.y, 0, 1],
      ].sort((a, b) => a[0] - b[0]);
      const [deep, sideX, sideY] = ways[0];
      ship.x += sideX * (deep + SHIP_RADIUS);
      ship.y += sideY * (deep + SHIP_RADIUS);
      return true;
    }
    away = SHIP_RADIUS - away;
    const length = Math.hypot(dx, dy);
    dx /= length;
    dy /= length;
    ship.x += dx * away;
    ship.y += dy * away;
    return true;
  }

  // Whoever gets stuck between the ground and the edge is lost.
  fallCheck() {
    if (this.ship && this.ship.y > this.height + 6) {
      this.loseShip();
    }
  }

  fire(dt) {
    const { ship, fitted } = this;
    this.fireIn -= dt;
    this.twinIn -= dt;
    this.rocketIn -= dt;
    const charged = this.overcharge > 0;
    const shot = (x, y, angle, more = {}) =>
      this.shots.push({
        x: ship.x + x,
        y: ship.y + y,
        dx: Math.sin(angle) * SHOT_SPEED,
        dy: -Math.cos(angle) * SHOT_SPEED,
        damage: 1,
        age: 0,
        size: 1,
        ...more,
      });

    if (this.fireIn <= 0) {
      this.fireIn = charged ? FIRE_GAP * 0.55 : FIRE_GAP;
      const nose = fitted.nose ?? 0;
      shot(0, -30, 0, { damage: 1 + nose * 0.7, size: 1 + nose * 0.45 });
      if (charged) {
        [-0.3, -0.15, 0.15, 0.3].forEach((angle) => shot(0, -24, angle));
      }
      if (fitted.side) {
        shot(-28, 0, -Math.PI / 2);
        shot(28, 0, Math.PI / 2);
      }
      if (fitted.tail) {
        shot(0, 30, Math.PI);
      }
      this.sound?.tone({
        from: 900 - nose * 160,
        to: 180,
        seconds: 0.07,
        type: "sawtooth",
        volume: 0.03,
      });
    }
    if (fitted.twin && this.twinIn <= 0) {
      this.twinIn = TWIN_GAP;
      [-22, 22].forEach((x) =>
        shot(x, -12, 0, { damage: 2, size: 1.5, colour: "255 110 60" })
      );
    }
    if (fitted.rockets && this.rocketIn <= 0) {
      this.rocketIn = ROCKET_GAP;
      [-1, 1].forEach((side) =>
        shot(side * 26, 4, side * 0.6, { damage: 3, rocket: true })
      );
      this.sound?.noise({ seconds: 0.18, frequency: 1200, volume: 0.05 });
    }
  }

  stepSaw(dt) {
    const { saw } = this;
    this.foes
      .filter((foe) => near(foe, saw, foe.radius + 20))
      .forEach((foe) => this.hitFoe(foe, SAW_DAMAGE * dt));
    this.enemyShots = this.enemyShots.filter((shot) => !near(shot, saw, 24));
  }

  damage(amount, { quiet = false } = {}) {
    if (!this.ship || this.ship.safeFor > 0) {
      return;
    }
    this.armour -= amount * (1 + this.level * 0.12);
    if (!quiet) {
      this.times = 1;
      this.streak = 0;
      this.ship.hitFor = this.time + 0.12;
      this.sound?.noise({ seconds: 0.2, frequency: 700, volume: 0.16 });
    }
    if (this.armour <= 0) {
      this.loseShip();
    }
  }

  loseShip() {
    this.explode(this.ship.x, this.ship.y, 1.6);
    this.ship = null;
    this.goal = null;
    this.times = 1;
    this.streak = 0;
    this.ships -= 1;
    if (this.fitted.nose) {
      this.fitted.nose -= 1;
    }
    if (this.ships > 0) {
      this.respawnIn = RESPAWN_SECONDS;
    } else {
      this.endingIn = ENDING_SECONDS;
    }
  }

  // --- the machines ---

  shootAt(from, speed) {
    const { x, y } = this.target;
    this.shoot(from, Math.atan2(y - from.y, x - from.x), speed);
  }

  shoot({ x, y }, angle, speed) {
    this.enemyShots.push({
      x,
      y,
      dx: Math.cos(angle) * speed * Math.min(this.pace, 1.4),
      dy: Math.sin(angle) * speed * Math.min(this.pace, 1.4),
    });
  }

  stepFoes(dt) {
    this.foes.forEach((foe) => {
      stepFoe(foe, dt, this);
      if (this.ship && near(foe, this.ship, foe.radius + SHIP_RADIUS - 3)) {
        this.damage(HURT.touch);
        this.hitFoe(foe, foe.kind === "drill" || foe.kind === "turret" ? 1 : 9);
      }
    });
    this.foes = this.foes.filter(
      ({ y, gone, grounded }) =>
        !gone && y < this.height + (grounded ? MOST_BACK + 60 : 60)
    );
  }

  hitFoe(foe, amount) {
    if (foe.gone) {
      return;
    }
    foe.health -= amount;
    foe.hitFor = 0.05;
    if (foe.health <= 0) {
      this.wreck(foe);
    }
  }

  wreck(foe) {
    foe.gone = true;
    this.earn(foe.points);
    this.explode(foe.x, foe.y, foe.radius / 24);
    this.dropCoins(foe, foe.bolts);
    if (foe.kind === "mine") {
      for (let i = 0; i < 8; i++) {
        this.shoot(foe, (i / 8) * Math.PI * 2, 150);
      }
    }
    if (foe.cargo) {
      const kind = CARGO[Math.floor(this.random() * CARGO.length)];
      this.crates.push({ x: foe.x, y: foe.y, kind });
    }
  }

  earn(points) {
    this.score += points * this.times;
  }

  dropCoins({ x, y }, count) {
    for (let i = 0; i < count; i++) {
      this.coins.push({
        x: x + (this.random() - 0.5) * 24 * count ** 0.6,
        y: y + (this.random() - 0.5) * 24 * count ** 0.6,
        age: this.random(),
      });
    }
  }

  stepGuardian(dt) {
    if (this.clearIn !== null) {
      this.clearIn -= dt;
      if (this.clearIn <= 0) {
        this.clearIn = null;
        this.openGarage();
      }
      return;
    }
    const { guardian, ship } = this;
    if (!guardian) {
      return;
    }
    guardian.step(dt, this);
    if (ship) {
      if (guardian.armour.some((part) => near(part, ship, part.radius + 12))) {
        this.damage(HURT.touch * 4 * dt, { quiet: true });
        ship.y += 260 * dt;
      }
      if (guardian.tips.some((tip) => near(tip, ship, tip.radius + 12))) {
        this.damage(HURT.arm);
        ship.safeFor = Math.max(ship.safeFor, 0.7);
      }
    }
  }

  beatGuardian() {
    const { guardian } = this;
    this.earn(guardian.halfway ? HALFWAY_POINTS : GUARDIAN_POINTS);
    for (let i = 0; i < 9; i++) {
      this.explode(
        guardian.x + (this.random() - 0.5) * 240,
        guardian.y + (this.random() - 0.5) * 150,
        0.8 + this.random() * 1.4,
        i * 0.12
      );
    }
    this.dropCoins(guardian, guardian.halfway ? 18 : 34);
    this.enemyShots = [];
    this.guardian = null;
    this.guardiansDone += 1;
    this.clearIn = CLEAR_SECONDS;
    if (this.ship) {
      this.ship.safeFor = Math.max(this.ship.safeFor, CLEAR_SECONDS);
    }
    if (this.guardiansDone === 2) {
      this.score += CLEAR_POINTS + Math.max(Math.round(this.armour), 0) * 10;
      this.say(text("cleared"), levelName(this.level));
      if (this.level < LEVELS) {
        this.stagesWon.push({
          stage: this.level + 1,
          score: this.score - this.levelStart,
        });
      }
    }
  }

  // --- shots, bolts and crates ---

  stepShots(dt) {
    const inside = ({ x, y }) =>
      x > -20 && x < this.width + 20 && y > -20 && y < this.height + 20;

    this.shots = this.shots.filter((shot) => {
      shot.age += dt;
      if (shot.rocket) {
        this.steer(shot, dt);
      }
      shot.x += shot.dx * dt;
      shot.y += shot.dy * dt;
      return inside(shot) && !this.strike(shot);
    });

    this.enemyShots = this.enemyShots.filter((shot) => {
      shot.x += shot.dx * dt;
      shot.y += shot.dy * dt;
      if (this.ship && near(shot, this.ship, SHIP_RADIUS + 3)) {
        this.damage(HURT.shot);
        return false;
      }
      return inside(shot) && !this.cellAt(shot.x, shot.y).cell;
    });
  }

  // Rockets look for something to hit.
  steer(shot, dt) {
    const spots = [
      ...this.foes.filter(({ y }) => y > 0),
      ...(this.guardian?.weakSpots ?? []),
    ];
    const [nearest] = spots
      .map((spot) => ({
        spot,
        away: Math.hypot(spot.x - shot.x, spot.y - shot.y),
      }))
      .sort((a, b) => a.away - b.away);
    const speed = Math.min(260 + shot.age * 700, 560);
    let angle = Math.atan2(shot.dy, shot.dx);
    if (nearest) {
      const { x, y } = nearest.spot;
      const wanted = Math.atan2(y - shot.y, x - shot.x);
      const turn = Math.atan2(
        Math.sin(wanted - angle),
        Math.cos(wanted - angle)
      );
      angle += Math.max(-7 * dt, Math.min(7 * dt, turn));
    }
    shot.dx = Math.cos(angle) * speed;
    shot.dy = Math.sin(angle) * speed;
    this.spark({
      x: shot.x,
      y: shot.y,
      life: 0.3,
      size: 8,
      colour: "255 170 90",
    });
  }

  // Returns true if the shot hit something.
  strike(shot) {
    const foe = this.foes.find(
      (other) => !other.gone && near(other, shot, other.radius + 5)
    );
    if (foe) {
      this.hitFoe(foe, shot.damage);
      this.burst(shot);
      return true;
    }

    const { guardian } = this;
    if (guardian) {
      const spots = guardian.weakSpots;
      const spot = spots.find((other) => near(other, shot, other.radius));
      if (spot) {
        this.burst(shot);
        this.earn(10);
        if (guardian.hit(shot.damage, spot)) {
          this.beatGuardian();
        }
        return true;
      }
      // A shot that is on its way to a weak spot flies over the armour.
      if (
        !spots.some((other) => isHeadingFor(shot, other)) &&
        guardian.armour.some((part) => near(part, shot, part.radius))
      ) {
        this.burst(shot);
        return true;
      }
    }

    const { row, column, cell } = this.cellAt(shot.x, shot.y);
    if (!cell) {
      return false;
    }
    this.burst(shot);
    if (cell.health !== undefined) {
      cell.health -= shot.damage;
      if (cell.health <= 0) {
        const spot = { x: (column + 0.5) * CELL, y: this.rowY(row) + CELL / 2 };
        this.rows[row][column] = null;
        this.earn(30);
        this.explode(spot.x, spot.y, 1.1);
        this.dropCoins(spot, 1 + Math.floor(this.random() * 2));
      }
    }
    return true;
  }

  stepCoins(dt) {
    const { ship } = this;
    const reach = this.fitted.magnet ? MAGNET_REACH : COIN_REACH;
    this.coins = this.coins.filter((coin) => {
      coin.age += dt;
      if (ship && near(coin, ship, reach)) {
        const away = Math.max(Math.hypot(ship.x - coin.x, ship.y - coin.y), 1);
        coin.x += ((ship.x - coin.x) / away) * 420 * dt;
        coin.y += ((ship.y - coin.y) / away) * 420 * dt;
        if (away < 24) {
          this.collect();
          return false;
        }
      }
      return coin.age < COIN_SECONDS && coin.y < this.height + 30;
    });
    this.crates = this.crates.filter((crate) => {
      crate.y += 34 * dt;
      if (ship && near(crate, ship, 40)) {
        this.unpack(crate);
        return false;
      }
      return crate.y < this.height + 40;
    });
  }

  collect() {
    this.bolts += COIN_VALUE;
    this.earn(5);
    this.streak += 1;
    if (this.streak >= COINS_PER_STEP && this.times < MOST_TIMES) {
      this.times += 1;
      this.streak = 0;
    }
    this.sound?.tone({
      from: 1300,
      to: 1900,
      seconds: 0.06,
      type: "triangle",
      volume: 0.05,
    });
  }

  unpack({ kind }) {
    this.sound?.tone({ from: 500, to: 1200, seconds: 0.3, type: "triangle" });
    this.earn(100);
    if (kind === "overcharge") {
      this.overcharge = OVERCHARGE_SECONDS;
      this.say(text("overcharge"));
      return;
    }
    if (kind === "repair" || kind === "plates") {
      const share = kind === "repair" ? 0.5 : 1;
      this.armour = Math.min(this.armour + this.most * share, this.most);
      this.say(text("repaired"));
      return;
    }
    const part = PARTS.map((key) =>
      STOCK.find((item) => item.key === key)
    ).find((item) => !isFull(item, this.fitted));
    if (part) {
      this.fitted[part.key] = (this.fitted[part.key] ?? 0) + 1;
      this.say(text(`stock.${part.key}`));
    } else {
      this.bolts += 200;
      this.say(text("bolts", { count: 200 }));
    }
  }

  // --- the garage ---

  openGarage() {
    if (this.endingIn !== null) {
      return;
    }
    // Whatever was left lying around is picked up first.
    this.bolts += this.coins.length * COIN_VALUE;
    this.coins = [];
    this.shots = [];
    this.garage = { chosen: 0, advice: Math.floor(this.random() * 5) };
  }

  leaveGarage() {
    this.garage = null;
    this.goal = null;
    if (this.guardiansDone === 2) {
      this.startLevel(this.level + 1);
    }
    if (this.ship) {
      Object.assign(this.ship, {
        x: this.width / 2,
        y: this.height - 110,
        safeFor: SAFE_SECONDS,
      });
    }
  }

  stepGarage({ pressed, taps = [] }) {
    const { garage, shelf } = this;
    const last = shelf.length;
    const within = ({ x, y }, box) =>
      x >= box.x &&
      x <= box.x + box.width &&
      y >= box.y &&
      y <= box.y + box.height;
    const [point] = taps;
    if (point) {
      const index = [...shelf, this.exit].findIndex((box) =>
        within(point, box)
      );
      if (index >= 0) {
        // The first tap picks something, so that its price can be read.
        const again = garage.chosen === index || index === last;
        garage.chosen = index;
        if (again) {
          this.deal(index);
        }
      }
      return;
    }
    const move =
      (pressed.has("right") ? 1 : 0) -
      (pressed.has("left") ? 1 : 0) +
      (pressed.has("down") ? 2 : 0) -
      (pressed.has("up") ? 2 : 0);
    if (move) {
      garage.chosen = Math.min(Math.max(garage.chosen + move, 0), last);
    }
    if (pressed.has("leave")) {
      this.leaveGarage();
    } else if (pressed.has("fire")) {
      this.deal(garage.chosen);
    }
  }

  // Every spare truck costs more than the one before.
  priceOf(item) {
    const times = item.key === "spare" ? this.sparesBought + 1 : 1;
    return priceOf(item, this.fitted) * times;
  }

  // Buys what is chosen, or sells it if it is fitted already.
  deal(index) {
    const { fitted } = this;
    const item = STOCK[index];
    if (!item) {
      this.leaveGarage();
      return;
    }
    if (isFull(item, fitted)) {
      this.bolts += resaleOf(item, fitted);
      fitted[item.key] -= 1;
      this.armour = Math.min(this.armour, this.most);
      this.garage.advice = "sold";
      this.sound?.tone({ from: 700, to: 350, seconds: 0.2, type: "triangle" });
      return;
    }
    const price = this.priceOf(item);
    if (this.bolts < price) {
      this.garage.advice = "poor";
      this.sound?.tone({ from: 160, to: 120, seconds: 0.2 });
      return;
    }
    this.bolts -= price;
    if (item.key === "repair") {
      this.armour = this.most;
    } else if (item.key === "spare") {
      this.ships += 1;
      this.sparesBought += 1;
    } else {
      fitted[item.key] = (fitted[item.key] ?? 0) + 1;
      if (item.key === "plating") {
        this.armour += PLATING;
      }
    }
    this.garage.advice = "bought";
    this.sound?.tone({ from: 600, to: 1200, seconds: 0.2, type: "triangle" });
  }

  // --- sparks and explosions ---

  spark(spark) {
    if (this.sparks.length < MOST_SPARKS) {
      this.sparks.push({ age: 0, ...spark });
    }
  }

  burst({ x, y }) {
    for (let i = 0; i < 3; i++) {
      this.spark({
        x,
        y,
        dx: (this.random() - 0.5) * 220,
        dy: (this.random() - 0.5) * 220,
        life: 0.16,
        size: 7,
        colour: "255 230 150",
      });
    }
  }

  explode(x, y, size, wait = 0) {
    this.sparks.push({ age: -wait, x, y, life: 0.6, blast: size });
    for (let i = 0; i < 9 * size; i++) {
      this.spark({
        x,
        y,
        dx: (this.random() - 0.5) * 420,
        dy: (this.random() - 0.5) * 420,
        life: 0.3 + this.random() * 0.4,
        size: 5 + this.random() * 6,
        colour: i % 3 ? "255 170 70" : "190 200 215",
      });
    }
    this.sound?.noise({
      seconds: 0.25 + size * 0.3,
      frequency: 1100 / (0.6 + size),
      volume: Math.min(0.1 + size * 0.07, 0.26),
    });
  }

  // --- drawing ---

  draw(context) {
    const { width, height } = this;
    context.fillStyle = "#0b0d12";
    context.fillRect(0, 0, width, height);
    context.imageSmoothingQuality = "high";
    this.drawFloor(context);
    this.drawBlocks(context);

    const grounded = this.foes.filter((foe) => foe.grounded);
    const flying = this.foes.filter((foe) => !foe.grounded);
    grounded.forEach((foe) => drawFoe(context, foe, this.time));
    this.coins.forEach((coin) => this.drawCoin(context, coin));
    this.crates.forEach((crate) => this.drawCrate(context, crate));
    flying.forEach((foe) => drawFoe(context, foe, this.time, 22));
    this.guardian?.draw(context, 34);
    this.drawShip(context, 24);
    flying.forEach((foe) => drawFoe(context, foe, this.time));
    this.guardian?.draw(context);
    this.shots.forEach((shot) => this.drawShot(context, shot));
    this.drawShip(context);
    this.drawSparks(context);
    this.enemyShots.forEach((shot) => this.drawEnemyShot(context, shot));
    this.drawStatus(context);
    if (this.garage) {
      this.drawGarage(context);
    } else {
      this.drawMessage(context);
    }
  }

  drawFloor(context) {
    const floor = art(`floor${this.level % LEVELS}`);
    if (!floor) {
      return;
    }
    const tall = (floor.height / floor.width) * this.width;
    let y = (this.floor % tall) - tall;
    while (y < this.height) {
      context.drawImage(floor, 0, y, this.width, tall + 1);
      y += tall;
    }
  }

  drawBlocks(context) {
    const blocks = art("blocks");
    const first = Math.max(Math.floor(this.scroll / CELL) - 1, 0);
    const last = Math.ceil((this.scroll + this.height) / CELL);
    const cells = [];
    for (let row = first; row <= last; row++) {
      this.rows[row]?.forEach((cell, column) => {
        if (cell) {
          cells.push({ cell, x: column * CELL, y: this.rowY(row) });
        }
      });
    }
    context.fillStyle = "rgb(0 0 0 / 42%)";
    cells.forEach(({ x, y }) => context.fillRect(x + 16, y + 20, CELL, CELL));
    if (!blocks) {
      return;
    }
    const size = CELL * 2;
    cells.forEach(({ cell, x, y }) => {
      context.drawImage(
        blocks,
        cell.kind * size,
        (this.level % LEVELS) * size,
        size,
        size,
        x,
        y,
        CELL,
        CELL
      );
      if (cell.kind === BREAKABLE) {
        // Cracks that glow show that it can be broken.
        context.strokeStyle = `rgb(255 200 60 / ${35 + 25 * Math.sin(this.time * 5)}%)`;
        context.lineWidth = 3;
        context.strokeRect(x + 5, y + 5, CELL - 10, CELL - 10);
      }
    });
  }

  drawShip(context, shadow = 0) {
    const { ship, fitted } = this;
    if (!ship || (ship.safeFor > 0 && Math.floor(this.time * 14) % 2)) {
      return;
    }
    const { x, y } = ship;
    const part = (column, dx, dy, turn = 0, size = 0.42) =>
      drawFrame(context, "foes", {
        row: 12,
        column,
        x: x + dx,
        y: y + dy,
        turn,
        size,
        shadow,
      });
    if (fitted.side) {
      part(0, -22, 4, -Math.PI / 2);
      part(0, 22, 4, Math.PI / 2);
    }
    if (fitted.tail) {
      part(0, 0, 24, Math.PI);
    }
    if (fitted.rockets) {
      part(2, -30, 6);
      part(2, 30, 6);
    }
    drawFrame(context, "ship", {
      column: Math.round(ship.lean) + 2,
      x,
      y,
      size: 0.52,
      shadow,
    });
    if (fitted.twin) {
      part(1, -14, -4, 0, 0.36);
      part(1, 14, -4, 0, 0.36);
    }
    if (fitted.nose) {
      part(0, 0, -20, 0, 0.36 + fitted.nose * 0.08);
    }
    if (fitted.saw) {
      const { saw } = this;
      part(3, saw.x - x, saw.y - y, this.time * 16, 0.4);
    }
    if (ship.hitFor > this.time && !shadow) {
      context.globalCompositeOperation = "lighter";
      drawFrame(context, "ship", { column: 2, x, y, size: 0.52, alpha: 0.8 });
      context.globalCompositeOperation = "source-over";
    }
  }

  drawShot(context, { x, y, dx, dy, size, rocket, colour }) {
    const angle = Math.atan2(dy, dx);
    if (rocket) {
      drawFrame(context, "foes", {
        row: 12,
        column: 2,
        x,
        y,
        turn: angle + Math.PI / 2,
        size: 0.36,
      });
      return;
    }
    const blue = this.overcharge > 0 ? "110 220 255" : "255 214 60";
    const long = 11 * size;
    const end = {
      x: x - Math.cos(angle) * long,
      y: y - Math.sin(angle) * long,
    };
    context.lineCap = "round";
    [
      [`rgb(${colour ?? blue} / 40%)`, 9 * size],
      [`rgb(${colour ?? blue})`, 4.5 * size],
      ["#ffffff", 1.8 * size],
    ].forEach(([style, wide]) => {
      context.strokeStyle = style;
      context.lineWidth = wide;
      context.beginPath();
      context.moveTo(end.x, end.y);
      context.lineTo(x, y);
      context.stroke();
    });
  }

  drawEnemyShot(context, { x, y }) {
    const beat = 1 + 0.15 * Math.sin(this.time * 24);
    [
      ["rgb(255 40 90 / 35%)", 11 * beat],
      ["#ff2f62", 7],
      ["#ffe3ea", 3.4],
    ].forEach(([style, radius]) => {
      context.fillStyle = style;
      context.beginPath();
      context.arc(x, y, radius, 0, Math.PI * 2);
      context.fill();
    });
  }

  drawCoin(context, { x, y, age }) {
    if (age > COIN_SECONDS - 2 && Math.floor(age * 10) % 2) {
      return;
    }
    const column = Math.floor(age * 9) % 4;
    drawFrame(context, "foes", { row: 11, column, x, y, size: 0.42 });
  }

  drawCrate(context, { x, y, kind }) {
    context.fillStyle = `rgb(255 255 255 / ${14 + 8 * Math.sin(this.time * 6)}%)`;
    context.beginPath();
    context.arc(x, y, 30, 0, Math.PI * 2);
    context.fill();
    const column = CARGO.indexOf(kind);
    drawFrame(context, "foes", { row: 10, column, x, y, size: 0.55 });
  }

  drawSparks(context) {
    context.globalCompositeOperation = "lighter";
    this.sparks.forEach(({ x, y, age, life, size, colour, blast }) => {
      if (age < 0 || blast) {
        return;
      }
      const share = 1 - age / life;
      context.fillStyle = `rgb(${colour} / ${Math.round(share * 90)}%)`;
      context.beginPath();
      context.arc(x, y, (size * (0.4 + share * 0.6)) / 2, 0, Math.PI * 2);
      context.fill();
    });
    context.globalCompositeOperation = "source-over";
    this.sparks
      .filter(({ blast, age }) => blast && age >= 0)
      .forEach(({ x, y, age, life, blast }) =>
        drawFrame(context, "fire", {
          column: Math.min(Math.floor((age / life) * 8), 7),
          x,
          y,
          size: 0.5 * blast,
        })
      );
  }

  write(
    context,
    words,
    x,
    y,
    { size = 22, colour = COLOURS.text, align } = {}
  ) {
    context.font = `600 ${size}px ${FONT}`;
    context.textAlign = align ?? "left";
    context.textBaseline = "middle";
    context.lineWidth = Math.max(size / 7, 3);
    context.lineJoin = "round";
    context.strokeStyle = "rgb(5 7 12 / 80%)";
    context.strokeText(words, x, y);
    context.fillStyle = colour;
    context.fillText(words, x, y);
  }

  drawStatus(context) {
    const { width } = this;
    const shade = context.createLinearGradient(0, 0, 0, 76);
    shade.addColorStop(0, "rgb(5 7 12 / 75%)");
    shade.addColorStop(1, "rgb(5 7 12 / 0%)");
    context.fillStyle = shade;
    context.fillRect(0, 0, width, 76);

    const score = Math.floor(this.score).toLocaleString();
    this.write(context, score, 16, 24, { size: 32 });
    if (this.times > 1) {
      this.write(context, `×${this.times}`, 16, 54, {
        size: 24,
        colour: COLOURS.yellow,
      });
    }

    const wide = 190;
    const left = width / 2 - wide / 2;
    const share = Math.max(this.ship ? this.armour / this.most : 0, 0);
    context.fillStyle = "rgb(5 7 12 / 70%)";
    context.fillRect(left - 3, 13, wide + 6, 18);
    context.fillStyle =
      share > 0.5 ? "#4fd06f" : share > 0.25 ? "#ffb01f" : "#ff3f3f";
    context.fillRect(left, 16, wide * share, 12);
    for (let i = 0; i < Math.min(this.ships - 1, 6); i++) {
      drawFrame(context, "ship", {
        column: 2,
        x: left + 12 + i * 27,
        y: 48,
        size: 0.2,
      });
    }

    drawFrame(context, "foes", {
      row: 11,
      x: width - 24,
      y: 25,
      size: 0.42,
    });
    this.write(context, String(this.bolts), width - 42, 25, {
      size: 28,
      align: "right",
      colour: COLOURS.yellow,
    });

    if (this.guardian) {
      const health = Math.max(this.guardian.health / this.guardian.most, 0);
      context.fillStyle = "rgb(5 7 12 / 70%)";
      context.fillRect(40, this.height - 22, width - 80, 12);
      context.fillStyle = "#ff3f6a";
      context.fillRect(42, this.height - 20, (width - 84) * health, 8);
    }
  }

  drawMessage(context) {
    const { message } = this;
    if (!message || message.until < this.time) {
      return;
    }
    context.globalAlpha = Math.min((message.until - this.time) * 2, 1);
    const y = this.height * 0.42;
    this.write(context, message.title, this.width / 2, y, {
      size: 52,
      align: "center",
      colour: COLOURS.yellow,
    });
    if (message.note) {
      this.write(context, message.note, this.width / 2, y + 42, {
        size: 26,
        align: "center",
      });
    }
    context.globalAlpha = 1;
  }

  drawGarage(context) {
    const { width, height, garage, fitted, shelf } = this;
    context.fillStyle = "rgb(5 7 12 / 78%)";
    context.fillRect(0, 0, width, height);
    const top = shelf[0].y;
    const dot = art("dot");
    if (dot) {
      const tall = top - 76;
      const wide = (dot.width / dot.height) * tall;
      const bob = Math.sin(this.time * 2.4) * 3;
      context.drawImage(dot, 24, 62 + bob, wide, tall);
    }
    const left = this.height > 800 ? 245 : 170;
    this.write(context, text("garage"), left, 92, {
      size: 40,
      colour: COLOURS.yellow,
    });
    const item = STOCK[garage.chosen];
    const lines = [text(`advice.${garage.advice}`)];
    if (item) {
      lines.push(text(`about.${item.key}`));
    }
    lines.forEach((line, index) =>
      this.fit(context, line, left, 130 + index * 32, width - left - 24, {
        size: 24,
        colour: index ? COLOURS.text : "#7fe8e0",
      })
    );

    shelf.forEach(({ item: thing, ...box }, index) => {
      const full = isFull(thing, fitted);
      const price = full ? resaleOf(thing, fitted) : this.priceOf(thing);
      const poor = !full && this.bolts < price;
      this.drawShelf(context, box, {
        chosen: index === garage.chosen,
        name: text(`stock.${thing.key}`),
        price: full ? text("sell", { price }) : text("buy", { price }),
        colour: full ? "#7fe8e0" : poor ? COLOURS.muted : COLOURS.yellow,
      });
    });
    this.drawShelf(context, this.exit, {
      chosen: garage.chosen === shelf.length,
      name: text("leave"),
      strong: true,
    });
  }

  fit(context, words, x, y, limit, style) {
    context.font = `600 ${style.size}px ${FONT}`;
    const wide = context.measureText(words).width;
    const size = Math.floor(style.size * Math.min(limit / wide, 1));
    this.write(context, words, x, y, { ...style, size });
  }

  drawShelf(
    context,
    { x, y, width, height },
    { chosen, name, price, colour, strong }
  ) {
    context.fillStyle = strong ? "#7a6400" : chosen ? "#26324a" : COLOURS.panel;
    context.fillRect(x, y, width, height);
    context.strokeStyle = chosen ? COLOURS.yellow : "#39435a";
    context.lineWidth = chosen ? 3 : 1.5;
    context.strokeRect(x, y, width, height);
    const middle = y + height / 2;
    if (price) {
      this.fit(context, name, x + 14, middle - 11, width - 28, { size: 24 });
      this.write(context, price, x + 14, middle + 14, { size: 19, colour });
    } else {
      this.write(context, name, x + width / 2, middle, {
        size: 26,
        align: "center",
      });
    }
  }
}
