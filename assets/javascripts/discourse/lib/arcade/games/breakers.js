import { i18n } from "discourse-i18n";
import { recordedSong } from "../songs/recorded.js";
import { art, drawFrame, preload } from "./breakers/art.js";
import { drawFoe, spawn, stepFoe } from "./breakers/foes.js";
import { drawGlow, drawWave } from "./breakers/glow.js";
import Guardian from "./breakers/guardians.js";
import {
  CELL,
  HALFWAY,
  LEVEL_ROWS,
  LEVELS,
  makeLevel,
} from "./breakers/levels.js";
import { drawSpace, drawWalls } from "./breakers/scenery.js";
import { isFull, priceOf, resaleOf, STOCK } from "./breakers/shop.js";

// Breakers: break through the fleet of an alien empire in a lone starfighter,
// across five of its worlds. Wrecks leave crystals behind, to spend in the shop.
const SCROLL = 82;
const BACKWARDS = 120;
// How far back the ground can be rolled.
const MOST_BACK = 400;
const SHIP_SPEED = 370;
const ENGINE_SPEED = 490;
const SHIP_RADIUS = 19;
// The scale of the picture of the ship, and of what is bolted onto it.
const SHIP_SIZE = 0.42;
const KIT_SIZE = 0.3;
// Enemy shots cross the large field faster than their given speed.
const QUICK = 1.25;
const PAGE = 640;
const START_SHIPS = 3;
const ARMOUR = 100;
const PLATING = 60;
const SAFE_SECONDS = 2.6;
const RESPAWN_SECONDS = 1.3;
const ENDING_SECONDS = 2.4;
const CLEAR_SECONDS = 2.4;
const MESSAGE_SECONDS = 2.6;

const FIRE_GAP = 0.14;
const SHOT_SPEED = 1_000;
const TWIN_GAP = 0.3;
const ROCKET_GAP = 0.85;
const OVERCHARGE_SECONDS = 10;
const SAW_REACH = 78;
const SAW_DAMAGE = 9;

const HURT = { shot: 12, touch: 20, scrape: 14, arm: 24 };
const COIN_VALUE = 10;
const COIN_SECONDS = 9;
const MAGNET_REACH = 290;
const COIN_REACH = 80;
// Picking up crystals without being hit makes everything worth more.
const COINS_PER_STEP = 12;
const MOST_TIMES = 5;

const GUARDIAN_POINTS = 2_000;
const HALFWAY_POINTS = 1_000;
const CLEAR_POINTS = 1_500;
const MOST_SPARKS = 320;
const FONT = "'Barlow Condensed', system-ui, sans-serif";
const CARGO = ["overcharge", "repair", "plates", "part"];
const CARGO_LIGHTS = ["255 190 40", "60 255 140", "70 170 255", "255 80 60"];
const PARTS = ["side", "tail", "rockets", "saw", "twin", "nose"];
const COLOURS = {
  yellow: "#ffd400",
  crystal: "#6fe3ff",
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

// How everything in the shop looks on its shelf.
const PICTURES = {
  nose: { row: 12, column: 0, size: 0.4 },
  side: { row: 12, column: 0, size: 0.38, turn: Math.PI / 2 },
  tail: { row: 12, column: 0, size: 0.38, turn: Math.PI },
  twin: { row: 12, column: 1, size: 0.34 },
  rockets: { row: 12, column: 4, size: 0.34 },
  saw: { row: 12, column: 3, size: 0.28 },
  engine: { row: 12, column: 6, size: 0.34 },
  magnet: { row: 12, column: 5, size: 0.32 },
  plating: { row: 10, column: 2, size: 0.32 },
  repair: { row: 10, column: 1, size: 0.32 },
  spare: { sheet: "ship", column: 2, size: 0.21 },
};

// A plate of metal to write on.
function drawPlate(context, { x, y, width, height, chosen, strong }) {
  const metal = context.createLinearGradient(0, y, 0, y + height);
  const [light, dark] = strong
    ? ["#c08a08", "#5a3c02"]
    : chosen
      ? ["#4a5f86", "#1b2438"]
      : ["#38404e", "#12161e"];
  metal.addColorStop(0, light);
  metal.addColorStop(1, dark);
  context.fillStyle = metal;
  context.fillRect(x, y, width, height);
  context.fillStyle = "rgb(255 255 255 / 28%)";
  context.fillRect(x, y, width, 2);
  context.fillStyle = "rgb(0 0 0 / 55%)";
  context.fillRect(x, y + height - 3, width, 3);
  context.fillStyle = "rgb(220 230 245 / 55%)";
  [x + 6, x + width - 9].forEach((left) =>
    [y + 6, y + height - 10].forEach((top) =>
      context.fillRect(left, top, 3, 3)
    )
  );
  if (chosen) {
    context.strokeStyle = COLOURS.yellow;
    context.lineWidth = 3;
    context.strokeRect(x, y, width, height);
  }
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
    return portrait
      ? { width: 800, height: 1360 }
      : { width: 960, height: 1200 };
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
    this.crystals = 0;
    this.fitted = {};
    this.sparesBought = 0;
    this.armour = ARMOUR;
    this.times = 1;
    this.streak = 0;
    this.stagesWon = [];
    this.levelStart = 0;
    this.floor = 0;
    this.sparks = [];
    this.shake = 0;
    this.endingIn = null;
    this.message = null;
    preload(["ship", "foes", "limbs", "fire", "dot"]);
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

  // Words, bars and the shop are laid out on a page that is 640 wide, and then
  // enlarged to fit the field.
  get zoom() {
    return this.width / PAGE;
  }

  get page() {
    return { width: PAGE, height: this.height / this.zoom };
  }

  get shelf() {
    const columns = 2;
    const gap = 10;
    const width = (this.page.width - 60 - gap) / columns;
    const height = this.page.height > 780 ? 72 : 58;
    const top = this.page.height > 780 ? 300 : 214;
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
      x: this.page.width / 2 + 5,
      y: last.y,
      width: last.width,
      height: last.height,
    };
  }

  startLevel(level) {
    this.level = level;
    const { rows, waves } = makeLevel(
      level,
      this.random,
      Math.ceil(this.width / CELL)
    );
    this.rows = rows;
    this.waves = waves;
    this.scroll = 0;
    this.furthest = 0;
    this.guardiansDone = 0;
    this.guardian = null;
    this.shop = null;
    this.clearIn = null;
    this.foes = [];
    this.shots = [];
    this.enemyShots = [];
    this.coins = [];
    this.crates = [];
    this.levelStart = this.score;
    const place = level % LEVELS;
    preload([
      `walls${place}`,
      `back${place}`,
      `near${place}`,
      "boss5",
      `boss${place}`,
    ]);
    this.say(levelName(level), text("level", { number: level + 1 }));
  }

  say(title, note = null) {
    this.message = { title, note, until: this.time + MESSAGE_SECONDS };
  }

  // --- time ---

  step(dt, input) {
    this.time += dt;
    if (this.shop) {
      this.stepShop(input);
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
    this.shake = Math.max(this.shake - dt * 1.6, 0);
    this.sparks = this.sparks.filter((spark) => {
      spark.age += dt;
      if (spark.age < 0) {
        return true;
      }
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
      this.ship.y >= this.height - 58;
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
        toughness: 1 + this.level * 0.3,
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
      y: this.height - 150,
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
        this.goal = { x: pointer.x, y: pointer.y - 60 };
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
    const push = Math.max(-1, Math.min(1, -dy / dt / speed));
    ship.thrust = (ship.thrust ?? 0) * 0.85 + push * 0.15;
    this.moveShip(dx, dy, dt);

    // Guns fire on their own when steering with a finger or the mouse.
    if (held.has("fire") || this.goal || this.autofire) {
      this.fire(dt);
    }
    if (this.fitted.saw) {
      this.stepSaw(dt);
    }
    if (Math.floor(this.time * 30) !== Math.floor((this.time - dt) * 30)) {
      [-16, 16].forEach((side) =>
        this.spark({
          x: ship.x + side,
          y: ship.y + 56,
          dx: this.random() * 20 - 10,
          dy: 140,
          life: 0.22,
          size: 9,
          colour: this.overcharge ? "255 200 90" : "90 180 255",
        })
      );
    }
  }

  // Blocks push the ship out of the way, and scrape off some armour.
  moveShip(dx, dy, dt) {
    const { ship } = this;
    ship.x = Math.min(Math.max(ship.x + dx, 38), this.width - 38);
    ship.y = Math.min(Math.max(ship.y + dy, 80), this.height - 46);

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
      shot(0, -58, 0, { damage: 1 + nose * 0.7, size: 1 + nose * 0.45 });
      if (charged) {
        [-0.3, -0.15, 0.15, 0.3].forEach((angle) => shot(0, -46, angle));
      }
      if (fitted.side) {
        shot(-58, 6, -Math.PI / 2);
        shot(58, 6, Math.PI / 2);
      }
      if (fitted.tail) {
        shot(0, 62, Math.PI);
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
      [-25, 25].forEach((x) =>
        shot(x, -38, 0, { damage: 2, size: 1.5, colour: "150 110 255" })
      );
    }
    if (fitted.rockets && this.rocketIn <= 0) {
      this.rocketIn = ROCKET_GAP;
      [-1, 1].forEach((side) =>
        shot(side * 48, 4, side * 0.6, { damage: 3, rocket: true })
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

  // --- the aliens ---

  shootAt(from, speed) {
    const { x, y } = this.target;
    this.shoot(from, Math.atan2(y - from.y, x - from.x), speed);
  }

  shoot({ x, y }, angle, speed) {
    this.enemyShots.push({
      x,
      y,
      dx: Math.cos(angle) * speed * QUICK * Math.min(this.pace, 1.4),
      dy: Math.sin(angle) * speed * QUICK * Math.min(this.pace, 1.4),
    });
  }

  stepFoes(dt) {
    this.foes.forEach((foe) => {
      stepFoe(foe, dt, this);
      if (this.ship && near(foe, this.ship, foe.radius + SHIP_RADIUS - 3)) {
        this.damage(HURT.touch);
        this.hitFoe(foe, foe.kind === "worm" || foe.kind === "turret" ? 1 : 9);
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
    this.dropCoins(foe, foe.crystals);
    if (foe.kind === "spore") {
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
        this.openShop();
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
          total: this.score,
        });
      }
    }
  }

  // --- shots, crystals and crates ---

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
    const speed = Math.min(340 + shot.age * 900, 760);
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
        coin.x += ((ship.x - coin.x) / away) * 560 * dt;
        coin.y += ((ship.y - coin.y) / away) * 560 * dt;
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
    this.crystals += COIN_VALUE;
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
      this.crystals += 200;
      this.say(text("crystals", { count: 200 }));
    }
  }

  // --- the shop ---

  openShop() {
    if (this.endingIn !== null) {
      return;
    }
    // Whatever was left lying around is picked up first.
    this.crystals += this.coins.length * COIN_VALUE;
    this.coins = [];
    this.shots = [];
    this.shop = { chosen: 0, advice: Math.floor(this.random() * 5) };
  }

  leaveShop() {
    this.shop = null;
    this.goal = null;
    if (this.guardiansDone === 2) {
      this.startLevel(this.level + 1);
    }
    if (this.ship) {
      Object.assign(this.ship, {
        x: this.width / 2,
        y: this.height - 150,
        safeFor: SAFE_SECONDS,
      });
    }
  }

  stepShop({ pressed, taps = [] }) {
    const { shop, shelf } = this;
    const last = shelf.length;
    const within = ({ x, y }, box) =>
      x >= box.x &&
      x <= box.x + box.width &&
      y >= box.y &&
      y <= box.y + box.height;
    const [tap] = taps;
    if (tap) {
      const point = { x: tap.x / this.zoom, y: tap.y / this.zoom };
      const index = [...shelf, this.exit].findIndex((box) =>
        within(point, box)
      );
      if (index >= 0) {
        // The first tap picks something, so that its price can be read.
        const again = shop.chosen === index || index === last;
        shop.chosen = index;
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
      shop.chosen = Math.min(Math.max(shop.chosen + move, 0), last);
    }
    if (pressed.has("leave")) {
      this.leaveShop();
    } else if (pressed.has("fire")) {
      this.deal(shop.chosen);
    }
  }

  // Every spare ship costs more than the one before.
  priceOf(item) {
    const times = item.key === "spare" ? this.sparesBought + 1 : 1;
    return priceOf(item, this.fitted) * times;
  }

  // Buys what is chosen, or sells it if it is fitted already.
  deal(index) {
    const { fitted } = this;
    const item = STOCK[index];
    if (!item) {
      this.leaveShop();
      return;
    }
    if (isFull(item, fitted)) {
      this.crystals += resaleOf(item, fitted);
      fitted[item.key] -= 1;
      this.armour = Math.min(this.armour, this.most);
      this.shop.advice = "sold";
      this.sound?.tone({ from: 700, to: 350, seconds: 0.2, type: "triangle" });
      return;
    }
    const price = this.priceOf(item);
    if (this.crystals < price) {
      this.shop.advice = "poor";
      this.sound?.tone({ from: 160, to: 120, seconds: 0.2 });
      return;
    }
    this.crystals -= price;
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
    this.shop.advice = "bought";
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
    this.shake = Math.min(this.shake + (size > 1 ? size * 0.25 : 0), 0.9);
    for (let i = 0; i < 5 * size; i++) {
      this.spark({
        age: -wait,
        x,
        y,
        dx: (this.random() - 0.5) * 380,
        dy: (this.random() - 0.5) * 380,
        life: 0.6 + this.random() * 0.5,
        shard: 3 + this.random() * 6,
        turn: this.random() * 6,
      });
    }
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
    context.fillStyle = "#000000";
    context.fillRect(0, 0, width, height);
    context.imageSmoothingQuality = "high";
    context.save();
    if (this.shake > 0) {
      const far = Math.min(this.shake * 12, 7);
      context.translate(
        Math.sin(this.time * 71) * far,
        Math.cos(this.time * 83) * far
      );
    }
    drawSpace(context, this);
    drawWalls(context, this);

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
    context.restore();
    context.save();
    context.scale(this.zoom, this.zoom);
    this.drawStatus(context);
    if (this.shop) {
      this.drawShop(context);
    } else {
      this.drawMessage(context);
    }
    context.restore();
  }

  drawShip(context, shadow = 0) {
    const { ship, fitted } = this;
    if (!ship || (ship.safeFor > 0 && Math.floor(this.time * 14) % 2)) {
      return;
    }
    const { x, y } = ship;
    const part = (column, dx, dy, { turn = 0, size = KIT_SIZE } = {}) =>
      drawFrame(context, "foes", {
        row: 12,
        column,
        x: x + dx,
        y: y + dy,
        turn,
        size,
        shadow,
      });
    if (!shadow) {
      this.drawFlames(context);
    }
    if (fitted.side) {
      part(0, -36, 6, { turn: -Math.PI / 2 });
      part(0, 36, 6, { turn: Math.PI / 2 });
    }
    if (fitted.tail) {
      part(0, 0, 40, { turn: Math.PI });
    }
    if (fitted.rockets) {
      part(4, -48, 12);
      part(4, 48, 12);
    }
    const frame = { column: Math.round(ship.lean) + 2, x, y, size: SHIP_SIZE };
    drawFrame(context, "ship", { ...frame, shadow });
    if (fitted.twin) {
      part(1, -25, -14);
      part(1, 25, -14);
    }
    if (fitted.nose) {
      part(0, 0, -40, { size: KIT_SIZE + fitted.nose * 0.03 });
    }
    if (fitted.saw) {
      const { saw } = this;
      part(3, saw.x - x, saw.y - y, { turn: this.time * 16 });
      if (!shadow) {
        drawGlow(context, { ...saw, radius: 40, colour: "80 190 255" });
      }
    }
    if (ship.hitFor > this.time && !shadow) {
      context.globalCompositeOperation = "lighter";
      drawFrame(context, "ship", { ...frame, alpha: 0.9 });
      context.globalCompositeOperation = "source-over";
    }
  }

  // Two jets, longer when flying up and shorter when braking.
  drawFlames(context) {
    const { x, y, thrust = 0 } = this.ship;
    const flicker = 1 + 0.18 * Math.sin(this.time * 60);
    const colour = this.overcharge > 0 ? "255 190 60" : "50 150 255";
    const long = (2 + thrust * 0.7) * flicker;
    [-16, 16].forEach((side) => {
      const at = { x: x + side, y: y + 48 + thrust * 6 };
      drawGlow(context, { ...at, radius: 15, long, colour });
      drawGlow(context, { ...at, radius: 7, long, colour: "225 245 255" });
    });
  }

  drawShot(context, { x, y, dx, dy, size, rocket, colour, age }) {
    const turn = Math.atan2(dy, dx) + Math.PI / 2;
    if (rocket) {
      drawFrame(context, "foes", { row: 12, column: 2, x, y, turn, size: 0.25 });
      const behind = { x: x - dx * 0.035, y: y - dy * 0.035 };
      drawGlow(context, { ...behind, radius: 18, colour: "255 150 50" });
      return;
    }
    const tint = colour ?? (this.overcharge > 0 ? "255 190 40" : "50 190 255");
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

  drawEnemyShot(context, { x, y }) {
    const beat = 1 + 0.2 * Math.sin(this.time * 24);
    drawGlow(context, { x, y, radius: 23 * beat, colour: "255 40 110" });
    [
      ["#d3104f", 8, 0],
      ["#ff6a9c", 5.6, 1],
      ["#ffffff", 2.6, 2],
    ].forEach(([style, radius, up]) => {
      context.fillStyle = style;
      context.beginPath();
      context.arc(x - up, y - up, radius, 0, Math.PI * 2);
      context.fill();
    });
  }

  drawCoin(context, { x, y, age }) {
    if (age > COIN_SECONDS - 2 && Math.floor(age * 10) % 2) {
      return;
    }
    const column = Math.floor(age * 14) % 8;
    drawFrame(context, "foes", { row: 11, column, x, y, size: 0.3 });
  }

  drawCrate(context, { x, y, kind }) {
    const column = CARGO.indexOf(kind);
    const alpha = 0.7 + 0.3 * Math.sin(this.time * 6);
    const colour = CARGO_LIGHTS[column];
    drawGlow(context, { x, y, radius: 58, colour, alpha });
    drawFrame(context, "foes", { row: 10, column, x, y, size: 0.43 });
    drawGlow(context, { x, y, radius: 24, colour, alpha: alpha * 0.5 });
  }

  drawSparks(context) {
    const seen = this.sparks.filter(({ age }) => age >= 0);
    seen
      .filter(({ shard }) => shard)
      .forEach((spark) => this.drawShard(context, spark));
    seen
      .filter(({ blast, shard }) => !blast && !shard)
      .forEach(({ x, y, age, life, size, colour }) => {
        const share = 1 - age / life;
        const radius = size * (0.5 + share);
        drawGlow(context, { x, y, radius, colour, alpha: share });
      });
    seen
      .filter(({ blast }) => blast)
      .forEach((spark) => this.drawBlast(context, spark));
  }

  drawBlast(context, { x, y, age, life, blast }) {
    const share = age / life;
    drawFrame(context, "fire", {
      column: Math.min(Math.floor(share * 8), 7),
      x,
      y,
      size: 0.62 * blast,
    });
    drawGlow(context, {
      x,
      y,
      radius: 95 * blast,
      colour: "255 150 60",
      alpha: (1 - share) ** 2,
    });
    drawWave(context, {
      x,
      y,
      radius: 14 + 95 * blast * (1 - (1 - share) ** 2),
      colour: "255 200 140",
      alpha: (1 - share) * 0.5,
      wide: 7 * (1 - share) + 1,
    });
  }

  // A torn piece of metal, tumbling away.
  drawShard(context, { x, y, age, life, shard, turn }) {
    context.save();
    context.globalAlpha = Math.min((1 - age / life) * 2, 1);
    context.translate(x, y);
    context.rotate(turn + age * 9);
    context.scale(1, Math.abs(Math.cos(age * 8 + turn)) * 0.8 + 0.2);
    context.beginPath();
    context.moveTo(-shard, -shard * 0.5);
    context.lineTo(shard * 0.7, -shard * 0.7);
    context.lineTo(shard, shard * 0.4);
    context.lineTo(-shard * 0.4, shard * 0.6);
    context.closePath();
    context.fillStyle = "#59636f";
    context.fill();
    context.strokeStyle = "#cbd6e2";
    context.lineWidth = 1;
    context.stroke();
    context.restore();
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
    const { width, height } = this.page;
    drawPlate(context, { x: -6, y: -6, width: width + 12, height: 50 });

    const score = Math.floor(this.score).toLocaleString();
    this.write(context, score, 16, 24, { size: 32 });
    if (this.times > 1) {
      this.write(context, `×${this.times}`, 16, 66, {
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
    context.fillStyle = "rgb(255 255 255 / 30%)";
    context.fillRect(left, 16, wide * share, 4);
    context.fillStyle = "rgb(5 7 12 / 80%)";
    for (let notch = 1; notch < 10; notch++) {
      context.fillRect(left + (wide / 10) * notch - 1, 16, 2, 12);
    }
    for (let i = 0; i < Math.min(this.ships - 1, 4); i++) {
      drawFrame(context, "ship", {
        column: 2,
        x: left + wide + 20 + i * 21,
        y: 22,
        size: 0.1,
      });
    }

    drawFrame(context, "foes", {
      row: 11,
      x: width - 24,
      y: 23,
      size: 0.27,
    });
    this.write(context, String(this.crystals), width - 42, 25, {
      size: 28,
      align: "right",
      colour: COLOURS.crystal,
    });

    if (this.guardian) {
      const health = Math.max(this.guardian.health / this.guardian.most, 0);
      context.fillStyle = "rgb(5 7 12 / 70%)";
      context.fillRect(40, height - 22, width - 80, 12);
      context.fillStyle = "#ff3f6a";
      context.fillRect(42, height - 20, (width - 84) * health, 8);
    }
  }

  drawMessage(context) {
    const { message } = this;
    if (!message || message.until < this.time) {
      return;
    }
    context.globalAlpha = Math.min((message.until - this.time) * 2, 1);
    const y = this.page.height * 0.42;
    this.write(context, message.title, this.page.width / 2, y, {
      size: 52,
      align: "center",
      colour: COLOURS.yellow,
    });
    if (message.note) {
      this.write(context, message.note, this.page.width / 2, y + 42, {
        size: 26,
        align: "center",
      });
    }
    context.globalAlpha = 1;
  }

  drawShop(context) {
    const { shop, fitted, shelf } = this;
    const { width, height } = this.page;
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
    const left = this.page.height > 780 ? 245 : 170;
    this.write(context, text("shop"), left, 92, {
      size: 40,
      colour: COLOURS.yellow,
    });
    const item = STOCK[shop.chosen];
    const lines = [text(`advice.${shop.advice}`)];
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
      const poor = !full && this.crystals < price;
      this.drawShelf(context, box, {
        chosen: index === shop.chosen,
        picture: PICTURES[thing.key],
        name: text(`stock.${thing.key}`),
        price: full ? text("sell", { price }) : text("buy", { price }),
        colour: full ? "#7fe8e0" : poor ? COLOURS.muted : COLOURS.yellow,
      });
    });
    this.drawShelf(context, this.exit, {
      chosen: shop.chosen === shelf.length,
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
    { chosen, name, price, colour, strong, picture }
  ) {
    drawPlate(context, { x, y, width, height, chosen, strong });
    const middle = y + height / 2;
    if (price) {
      const { sheet = "foes", ...frame } = picture;
      drawFrame(context, sheet, { ...frame, x: x + 34, y: middle });
      const left = x + 66;
      this.fit(context, name, left, middle - 11, width - 76, { size: 24 });
      this.write(context, price, left, middle + 14, { size: 19, colour });
    } else {
      this.write(context, name, x + width / 2, middle, {
        size: 26,
        align: "center",
      });
    }
  }
}
