import { i18n } from "discourse-i18n";
import { FIRE, FIRE_FRAMES } from "../gallery.js";
import { drawGlow, drawWave } from "../glow.js";
import { recordedSongs } from "../songs/recorded.js";
import SoundSet from "../sound-set.js";
import {
  bounce,
  corrode,
  drawArsenalShot,
  drawBolts,
  drawShield,
  guideShot,
  splinters,
  stepAcid,
} from "./breakers/arsenal.js";
import { art, drawFrame, preload } from "./breakers/art.js";
import { drawFoe, spawn, stepFoe } from "./breakers/foes.js";
import Guardian, { halfwayKind } from "./breakers/guardians.js";
import {
  CELL,
  HALFWAY,
  LEVEL_ROWS,
  LEVELS,
  makeLevel,
  restartBefore,
} from "./breakers/levels.js";
import {
  drawDarkness,
  drawSpace,
  drawSpores,
  drawWalls,
} from "./breakers/scenery.js";
import {
  find,
  isFull,
  itemOf,
  PICTURES,
  resaleOf,
  STOCK,
} from "./breakers/shop.js";
import { arrivalOf, soundOfFind, SOUNDS } from "./breakers/sounds.js";
import {
  drawExtras,
  drawMine,
  drawShot,
  fire,
  levelOf,
  stepExtras,
} from "./breakers/weapons.js";

// Breakers: a lone gunship against what has nested in a dead colony, down to
// the heart of the hive. Kills leave crystals behind, to spend in the shop.
const SCROLL = 125;
const BACKWARDS = 190;
// How far back the ground can be rolled.
const MOST_BACK = 640;
const SHIP_SPEED = 580;
// How far from the bottom it starts.
const SHIP_START = 240;
// Every engine that is fitted adds this.
const ENGINE_SPEED = 75;
const SHIP_RADIUS = 19;
// The scale of the picture of the ship, and of what is bolted onto it.
const SHIP_SIZE = 0.42;
const KIT_SIZE = 0.3;
// Enemy shots cross the large field faster than their given speed.
const QUICK = 2.25;
const PAGE = 640;
const START_SHIPS = 3;
const ARMOUR = 100;
const PLATING = 50;
const SAFE_SECONDS = 2.6;
// One bump at a time, even in the middle of a swarm.
const TOUCH_SAFE = 0.25;
const RESPAWN_SECONDS = 1.3;
const ENDING_SECONDS = 2.4;
const CLEAR_SECONDS = 2.4;
const MESSAGE_SECONDS = 2.6;

// When the alarm goes off, and how often.
const LOW_ARMOUR = 0.25;
const ALARM_SECONDS = 1.4;
const TASTE_SECONDS = 10;
const DIVE_SECONDS = 10;
const ZAP_DAMAGE = 40;
const ZAP_GUARDIAN_DAMAGE = 14;
// Seconds until a broken shield is back, for each level of it.
const SHIELD_SECONDS = [10, 7, 4.5];
const SHIELD_SAFE = 0.35;
// Armour that grows back every second.
const NANITES = 1.1;
// Every level of these makes a shot stronger, a crystal worth more, a bump
// hurt less, and the shots of others slower.
const ROUNDS = 0.2;
const LURE = 0.25;
const THORNS = 0.35;
const THORNS_DAMAGE = 14;
const DRAG = 0.13;

const HURT = { shot: 16, touch: 20, scrape: 10, arm: 30 };
const COIN_VALUE = 25;
// What the shop adds to its prices on every level.
const DEARER = 0.25;
// For something found that no longer fits on the ship.
const FULL_VALUE = 500;
const COIN_SHARE = 0.5;
const COIN_SECONDS = 9;
const MAGNET_REACH = 450;
const COIN_REACH = 105;
const COIN_SPEED = 860;
// Picking up crystals without being hit makes everything worth more.
const COINS_PER_STEP = 12;
const MOST_TIMES = 5;

// For a whole wave without letting one get away.
const WAVE_POINTS = 150;
const WAVE_FIND = 0.12;
const GUARDIAN_POINTS = 2_000;
const HALFWAY_POINTS = 1_000;
const CLEAR_POINTS = 1_500;
const MOST_SPARKS = 380;
const FONT = "'Barlow Condensed', system-ui, sans-serif";
// The light around what drifts by: weapons are red, things for the ship blue,
// for its armour green, and the rest is yellow.
const LIGHTS = ["255 80 50", "70 170 255", "60 255 140", "255 190 40"];
const FAMILIES = {
  engine: 1,
  dive: 1,
  magnet: 1,
  patch: 2,
  repair: 2,
  plating: 2,
  shield: 2,
  nanites: 2,
  thorns: 2,
  rounds: 1,
  lure: 3,
  drag: 3,
  taster: 3,
  zap: 3,
  spare: 3,
};
// How many pieces of advice there are to buy.
const ADVICE = 12;
const FLYERS = ["saucer", "stinger", "ray", "fighter"];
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
    [y + 6, y + height - 10].forEach((top) => context.fillRect(left, top, 3, 3))
  );
  if (chosen) {
    context.strokeStyle = COLOURS.yellow;
    context.lineWidth = 3;
    context.strokeRect(x, y, width, height);
  }
}

export default class Breakers {
  // A little softer than elsewhere, to leave room for all the noise.
  static music = recordedSongs(
    "breakers",
    [
      { name: "The Nest", file: "soundtrack", bars: 80, bpm: 174 },
      { name: "Brood", file: "brood", bars: 72, bpm: 176 },
      { name: "Airlock", file: "airlock", bars: 72, bpm: 172 },
    ],
    0.33
  );
  static usesPointer = true;
  static touch = [
    { action: "dive", icon: "angles-down", side: "left" },
    { action: "zap", icon: "bolt", side: "right" },
  ];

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
    ShiftLeft: "dive",
    ShiftRight: "dive",
    KeyX: "dive",
    KeyZ: "zap",
    KeyB: "zap",
  };

  static size({ portrait }) {
    return portrait
      ? { width: 1240, height: 2200 }
      : { width: 1520, height: 2100 };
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
    this.flash = 0;
    this.taste = 0;
    this.mines = [];
    this.bolts = [];
    this.endingIn = null;
    this.message = null;
    SOUNDS.prepare(this.sound);
    preload(["ship", "foes", "limbs", "dot"]);
    FIRE.preload(["air"]);
    this.startLevel(0);
    this.spawnShip();
  }

  // Everything gets faster and tougher from level to level.
  get pace() {
    return Math.min(1 + this.level * 0.12, 2.2);
  }

  get most() {
    return ARMOUR + (this.fitted.plating ?? 0) * PLATING;
  }

  get coinValue() {
    return Math.round(COIN_VALUE * (1 + (this.fitted.lure ?? 0) * LURE));
  }

  // How much stronger than usual every shot is.
  get power() {
    return 1 + (this.fitted.rounds ?? 0) * ROUNDS;
  }

  // How much more the creatures can take. The ship gets stronger faster and
  // faster, and so do they.
  get toughness() {
    return 1 + this.level * 0.7 + this.level ** 2 * 0.4;
  }

  get target() {
    return this.ship ?? { x: this.width / 2, y: this.height };
  }

  // Down below, nothing can reach the ship.
  get isDeep() {
    return !!this.ship && this.ship.deepFor > 0;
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
    const columns = 3;
    const gap = 5;
    const tall = this.page.height > 1_000;
    const width = (this.page.width - 32 - gap * (columns - 1)) / columns;
    const height = tall ? 50 : 40;
    const top = tall ? 290 : 190;
    return STOCK.map((item, index) => ({
      item,
      x: 16 + (index % columns) * (width + gap),
      y: top + Math.floor(index / columns) * (height + gap),
      width,
      height,
    }));
  }

  // Below the goods: to sell instead of buy, and to leave.
  get exits() {
    const [first] = this.shelf;
    const { y, width, height } = this.shelf.at(-1);
    const row = { y: y + height + 5, height };
    return [
      { ...row, x: first.x, width },
      { ...row, x: first.x + width + 5, width: width * 2 + 5 },
    ];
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
    this.allWaves = [...waves];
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
    this.mines = [];
    this.bolts = [];
    this.levelStart = this.score;
    const place = level % LEVELS;
    preload([
      `walls${place}`,
      `back${place}`,
      `near${place}`,
      `boss${place}`,
      `boss${halfwayKind(place)}`,
    ]);
    this.say(levelName(level), text("level", { number: level + 1 }));
  }

  // Plays a sound, from the side where it happens.
  play(name, { x = this.width / 2, ...options } = {}) {
    const side = SoundSet.side(x, this.width);
    SOUNDS.play(this.sound, name, { side, ...options });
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
    this.stepCharges(dt, input);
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
    const pulled = held.has("down") || this.goal?.y > this.height - 72;
    const back =
      this.ship && !this.guardian && pulled && this.ship.y >= this.height - 74;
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
        if (foe.root) {
          foe.root.y += moved;
        }
      }
    });
    [...this.coins, ...this.crates, ...this.mines].forEach(
      (thing) => (thing.y += moved)
    );

    if (this.scroll >= guardianAt && !this.guardian && this.clearIn === null) {
      const halfway = this.guardiansDone === 0;
      this.guardian = new Guardian({
        level: this.level % LEVELS,
        halfway,
        toughness: 1.9 + this.level * 1.5 + this.level ** 2 * 0.4,
        width: this.width,
      });
      this.say(text("warning"), text(`guardians.${this.guardian.index}`));
      this.play("warning");
      this.play("roar", { delay: 1.3, rate: halfway ? 1.2 : 0.9 });
      this.sound?.duck(3.5);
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
        height: this.height,
        level: this.level,
      });
      const wave = { left: foes.length };
      foes
        .filter((foe) => FLYERS.includes(foe.kind))
        .forEach((foe) => (foe.wave = wave));
      const arrival = foes.length ? arrivalOf(kind) : null;
      if (arrival) {
        const { name, ...options } = arrival;
        this.play(name, { ...options, x: foes[0].x });
      }
      foes.forEach((foe) => (foe.health *= this.toughness));
      this.foes.push(...foes);
    }
  }

  // --- the ship ---

  spawnShip() {
    this.ship = {
      x: this.width / 2,
      y: this.height - SHIP_START,
      lean: 0,
      safeFor: SAFE_SECONDS,
    };
    this.goal = null;
    this.armour = this.most;
    this.respawnIn = null;
    this.taste = 0;
    this.play("arrive", { volume: 0.7 });
  }

  // Back to the last restart position the lost ship had passed. Guardians wait
  // for the next ship.
  restart() {
    if (this.guardian || this.clearIn !== null) {
      return;
    }
    const row = Math.floor((this.furthest + SHIP_START) / CELL);
    this.scroll = this.furthest = Math.max(
      restartBefore(row) * CELL,
      this.guardiansDone * HALFWAY * CELL - this.height * 0.55,
      0
    );
    const top = Math.floor((this.scroll + this.height) / CELL);
    this.waves = this.allWaves.filter((wave) => wave.row > top);
    this.foes = [];
    this.enemyShots = [];
    this.coins = [];
    this.crates = [];
    this.mines = [];
  }

  stepShip(dt, { held, pointer }) {
    const { ship } = this;
    if (!ship) {
      if (this.respawnIn !== null) {
        this.respawnIn -= dt;
        if (this.respawnIn <= 0) {
          this.restart();
          this.spawnShip();
        }
      }
      return;
    }

    ship.safeFor = Math.max(ship.safeFor - dt, 0);
    if (this.isDeep && ship.deepFor <= dt) {
      this.play("surface");
    }
    ship.deepFor = Math.max((ship.deepFor ?? 0) - dt, 0);
    this.taste = Math.max(this.taste - dt, 0);
    const speed = SHIP_SPEED + (this.fitted.engine ?? 0) * ENGINE_SPEED;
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
    const from = { x: ship.x, y: ship.y };
    this.moveShip(dx, dy, dt);
    if (!this.ship) {
      return;
    }
    stepExtras(this, dt, { x: ship.x - from.x, y: ship.y - from.y });
    this.stepDefences(dt);

    // Guns fire on their own when steering with a finger or the mouse.
    if (!this.isDeep && (held.has("fire") || this.goal || this.autofire)) {
      fire(this, dt);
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
          colour: this.taste ? "255 200 90" : "90 180 255",
        })
      );
    }
  }

  // The shield charges, and the armour heals.
  stepDefences(dt) {
    const { ship, fitted } = this;
    if (fitted.shield && !ship.shielded) {
      ship.shieldIn = (ship.shieldIn ?? 1) - dt;
      if (ship.shieldIn <= 0) {
        ship.shielded = true;
        this.play("shield_up", { x: ship.x });
      }
    }
    const healed = this.armour + (fitted.nanites ?? 0) * NANITES * dt;
    this.armour = Math.min(healed, Math.max(this.armour, this.most));
  }

  // Blocks push the ship out of the way, and scrape off some armour.
  moveShip(dx, dy, dt) {
    const { ship } = this;
    ship.x = Math.min(Math.max(ship.x + dx, 38), this.width - 38);
    ship.y = Math.min(Math.max(ship.y + dy, 80), this.height - 46);

    if (this.isDeep) {
      return;
    }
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
        this.play("scrape", { x: ship.x, gap: 0.18 });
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

  // Diving and zapping: things that are saved up, and used when it matters.
  stepCharges(dt, { pressed }) {
    this.flash = Math.max(this.flash - dt * 2, 0);
    const { ship, fitted } = this;
    if (!ship) {
      return;
    }
    if (this.armour < this.most * LOW_ARMOUR) {
      this.play("alarm", { gap: ALARM_SECONDS });
    }
    if (pressed.has("dive")) {
      if (this.isDeep) {
        ship.deepFor = 0;
        ship.safeFor = Math.max(ship.safeFor, 0.6);
        this.play("surface");
      } else if (fitted.dive) {
        fitted.dive -= 1;
        ship.deepFor = DIVE_SECONDS;
        this.play("dive");
      }
    }
    if (pressed.has("zap") && fitted.zap) {
      fitted.zap -= 1;
      this.zap();
    }
  }

  // Everything on the screen, in a flash.
  zap() {
    this.flash = 1;
    this.shake = 0.9;
    this.enemyShots = [];
    this.foes
      .filter(({ y }) => y > -20)
      .forEach((foe) => this.hitFoe(foe, ZAP_DAMAGE));
    const [spot] = this.guardian?.weakSpots ?? [];
    if (spot && this.guardian.hit(ZAP_GUARDIAN_DAMAGE, spot)) {
      this.beatGuardian();
    }
    this.play("zap");
    this.sound?.duck(1.2);
  }

  // Hurts all that is close to an explosion.
  blast(spot, reach, damage) {
    this.foes
      .filter((foe) => near(foe, spot, reach + foe.radius))
      .forEach((foe) => this.hitFoe(foe, damage));
    this.hurtGuardian(spot, reach, damage);
  }

  // Only if one of its weak spots is that close.
  hurtGuardian(spot, reach, damage) {
    const { guardian } = this;
    const weak = guardian?.weakSpots.find((other) =>
      near(other, spot, reach + other.radius)
    );
    if (weak && guardian.hit(damage, weak)) {
      this.beatGuardian();
    }
  }

  damage(amount, { quiet = false } = {}) {
    if (!this.ship || this.ship.safeFor > 0 || this.isDeep) {
      return;
    }
    if (!quiet && this.fitted.shield && this.ship.shielded) {
      this.ship.shielded = false;
      this.ship.shieldIn = SHIELD_SECONDS[this.fitted.shield - 1];
      this.ship.safeFor = SHIELD_SAFE;
      this.play("shield_hit", { x: this.ship.x });
      return;
    }
    this.armour -= amount * (1 + this.level * 0.16);
    if (!quiet) {
      this.times = 1;
      this.streak = 0;
      this.ship.hitFor = this.time + 0.12;
      this.play("hurt", { x: this.ship.x });
    }
    if (this.armour <= 0) {
      this.loseShip();
    }
  }

  loseShip() {
    this.explode(this.ship.x, this.ship.y, 1.6, { quiet: true });
    this.play("lost", { x: this.ship.x });
    this.sound?.duck(1.5);
    this.ship = null;
    this.goal = null;
    this.times = 1;
    this.streak = 0;
    this.ships -= 1;
    // Only the quick trigger is lost with a ship.
    this.fitted.rapid = 0;
    if (this.ships > 0) {
      this.respawnIn = RESPAWN_SECONDS;
    } else {
      this.endingIn = ENDING_SECONDS;
    }
  }

  // --- the aliens ---

  shootAt(from, speed, lean = 0) {
    const { x, y } = this.target;
    this.shoot(from, Math.atan2(y - from.y, x - from.x) + lean, speed);
  }

  shoot({ x, y }, angle, speed) {
    this.play(this.guardian ? "big_shot" : "spit", { x, gap: 0.09 });
    this.enemyShots.push({
      x,
      y,
      dx: Math.cos(angle) * speed * QUICK * Math.min(this.pace, 1.4),
      dy: Math.sin(angle) * speed * QUICK * Math.min(this.pace, 1.4),
    });
  }

  stepFoes(dt) {
    stepAcid(this, dt);
    const thorns = this.fitted.thorns ?? 0;
    this.foes.forEach((foe) => {
      stepFoe(foe, dt, this);
      if (
        this.ship &&
        !this.isDeep &&
        near(foe, this.ship, foe.radius + SHIP_RADIUS - 3)
      ) {
        this.damage(HURT.touch * (1 - THORNS * thorns));
        if (this.ship) {
          this.ship.safeFor = Math.max(this.ship.safeFor, TOUCH_SAFE);
        }
        const tough = ["worm", "turret", "lasher"].includes(foe.kind);
        this.hitFoe(foe, (tough ? 1 : 9) + THORNS_DAMAGE * thorns);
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
    const big = foe.radius > 22 || foe.kind === "worm";
    this.play(big ? "die_big" : "die_small", { x: foe.x });
    this.dropCoins(foe, this.shareOf(foe.crystals));
    if (foe.kind === "spore") {
      this.play("hatch", { x: foe.x });
      for (let i = 0; i < 8; i++) {
        this.shoot(foe, (i / 8) * Math.PI * 2, 150);
      }
    }
    if (foe.wave) {
      foe.wave.left -= 1;
    }
    const whole = foe.wave?.left === 0;
    if (whole) {
      this.earn(WAVE_POINTS);
      this.play("wave", { x: foe.x });
      this.dropCoins(foe, 4);
    }
    if (foe.cargo || (whole && this.random() < WAVE_FIND)) {
      const kind = find(this.random, this.fitted);
      this.crates.push({ x: foe.x, y: foe.y, kind });
    }
  }

  earn(points) {
    this.score += points * this.times;
  }

  // Large waves would make everybody rich, so not every one of them pays.
  shareOf(crystals) {
    return Math.floor(crystals * COIN_SHARE + this.random());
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
    if (ship && !this.isDeep) {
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
        { wait: i * 0.12, quiet: true }
      );
    }
    this.play("guardian_dies", { x: guardian.x });
    this.sound?.duck(3.5);
    this.dropCoins(guardian, guardian.halfway ? 24 : 44);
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
      this.play("cleared", { delay: 1.4 });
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

    this.bolts = this.bolts.filter((bolt) => (bolt.age += dt) < bolt.life);
    const burst = [];
    this.shots = this.shots.filter((shot) => {
      shot.age += dt;
      guideShot(this, shot, dt);
      if (shot.rocket) {
        this.steer(shot, dt);
      }
      shot.x += shot.dx * dt;
      shot.y += shot.dy * dt;
      const spent = shot.caught || (shot.lasts && shot.age > shot.lasts);
      const flies = inside(shot) || shot.back;
      const goesOn = !spent && flies && (shot.vortex || !this.strike(shot));
      if (!goesOn && shot.cluster && flies) {
        burst.push(...splinters(shot));
        this.explode(shot.x, shot.y, 0.9, { sound: "cluster_blast" });
      }
      return goesOn;
    });
    this.shots.push(...burst);
    const drag = 1 - DRAG * (this.fitted.drag ?? 0);

    this.enemyShots = this.enemyShots.filter((shot) => {
      shot.x += shot.dx * dt * drag;
      shot.y += shot.dy * dt * drag;
      if (this.ship && !this.isDeep && near(shot, this.ship, SHIP_RADIUS + 3)) {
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
    const speed = Math.min(420 + shot.age * 1_200, 1_000);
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
    // Laser beams are long, flames are wide, and both go on through.
    const reach = shot.laser ? 24 : shot.flame ? 12 + shot.age * 80 : 5;
    const foe = this.foes.find(
      (other) =>
        !other.gone &&
        !shot.hits?.has(other) &&
        near(other, shot, other.radius + reach)
    );
    if (foe) {
      this.play("hit", { x: shot.x, gap: 0.06 });
      this.hitFoe(foe, shot.damage);
      if (shot.acid) {
        corrode(foe, shot.acid);
      }
      this.burst(shot);
      shot.hits?.add(foe);
      return !shot.hits;
    }

    const { guardian } = this;
    if (guardian) {
      const spots = guardian.weakSpots;
      const spot = spots.find((other) => near(other, shot, other.radius));
      if (spot) {
        this.play("weak", { x: shot.x, gap: 0.09 });
        this.burst(shot);
        this.earn(10);
        if (guardian.hit(shot.damage + (shot.acid ?? 0), spot)) {
          this.beatGuardian();
        }
        return true;
      }
      // A shot that is on its way to a weak spot flies over the armour.
      if (
        !spots.some((other) => isHeadingFor(shot, other)) &&
        guardian.armour.some((part) => near(part, shot, part.radius))
      ) {
        this.play("clang", { x: shot.x, gap: 0.12, volume: 0.8 });
        this.burst(shot);
        return true;
      }
    }

    const { row, column, cell } = this.cellAt(shot.x, shot.y);
    if (!cell || shot.claw) {
      return false;
    }
    if (shot.bounces > 0 && cell.health === undefined) {
      bounce(this, shot);
      return false;
    }
    this.play("wall", { x: shot.x, gap: 0.15, volume: 0.6 });
    this.burst(shot);
    if (cell.health !== undefined) {
      cell.health -= shot.damage;
      if (cell.health <= 0) {
        const spot = { x: (column + 0.5) * CELL, y: this.rowY(row) + CELL / 2 };
        this.rows[row][column] = null;
        this.earn(30);
        this.explode(spot.x, spot.y, 1.1, { sound: "crumble" });
        this.dropCoins(spot, 1 + Math.floor(this.random() * 2));
      }
    }
    return true;
  }

  stepCoins(dt) {
    const { ship } = this;
    const reach = this.isDeep
      ? 0
      : this.fitted.magnet
        ? MAGNET_REACH
        : COIN_REACH;
    this.coins = this.coins.filter((coin) => {
      coin.age += dt;
      if (ship && near(coin, ship, reach)) {
        const away = Math.max(Math.hypot(ship.x - coin.x, ship.y - coin.y), 1);
        coin.x += ((ship.x - coin.x) / away) * COIN_SPEED * dt;
        coin.y += ((ship.y - coin.y) / away) * COIN_SPEED * dt;
        if (away < 24) {
          this.collect();
          return false;
        }
      }
      return coin.age < COIN_SECONDS && coin.y < this.height + 30;
    });
    this.crates = this.crates.filter((crate) => {
      crate.y += 45 * dt;
      if (ship && !this.isDeep && near(crate, ship, 48)) {
        this.unpack(crate);
        return false;
      }
      return crate.y < this.height + 40;
    });
  }

  collect() {
    this.crystals += this.coinValue;
    this.earn(5);
    this.streak += 1;
    if (this.streak >= COINS_PER_STEP && this.times < MOST_TIMES) {
      this.times += 1;
      this.streak = 0;
      this.play("more", { rate: 0.85 + this.times * 0.08 });
    }
    // Higher and higher, until something hits the ship.
    this.play("crystal", { rate: 1 + this.streak * 0.045 });
  }

  unpack({ kind }) {
    this.play(soundOfFind(kind));
    this.earn(100);
    this.say(text(`stock.${kind}`));
    this.take(itemOf(kind));
  }

  // Puts a thing to use, bought or found.
  take(item) {
    const { key, used } = item;
    if (isFull(item, this.fitted)) {
      this.crystals += FULL_VALUE;
      return;
    }
    if (!used) {
      this.fitted[key] = (this.fitted[key] ?? 0) + 1;
      if (key === "plating") {
        this.armour += PLATING;
      }
      return;
    }
    switch (key) {
      case "patch":
        this.armour = Math.min(this.armour + this.most / 2, this.most);
        break;
      case "repair":
        this.armour = this.most;
        break;
      case "taster":
        this.taste = TASTE_SECONDS;
        break;
      case "spare":
        this.ships += 1;
        break;
      case "mystery":
        this.take(itemOf(find(this.random, this.fitted)));
        break;
    }
  }

  // --- the shop ---

  openShop() {
    if (this.endingIn !== null) {
      return;
    }
    // Whatever was left lying around is picked up first.
    this.crystals += this.coins.length * this.coinValue;
    this.coins = [];
    this.shots = [];
    this.play("shop");
    this.shop = { chosen: 0, selling: false, advice: "hello" };
  }

  leaveShop() {
    this.play("arrive");
    this.shop = null;
    this.goal = null;
    if (this.guardiansDone === 2) {
      this.startLevel(this.level + 1);
    }
    if (this.ship) {
      Object.assign(this.ship, {
        x: this.width / 2,
        y: this.height - SHIP_START,
        safeFor: SAFE_SECONDS,
      });
    }
  }

  stepShop({ pressed, taps = [] }) {
    const { shop } = this;
    const boxes = [...this.shelf, ...this.exits];
    const last = boxes.length - 1;
    const within = ({ x, y }, box) =>
      x >= box.x &&
      x <= box.x + box.width &&
      y >= box.y &&
      y <= box.y + box.height;
    const [tap] = taps;
    if (tap) {
      const point = { x: tap.x / this.zoom, y: tap.y / this.zoom };
      const index = boxes.findIndex((box) => within(point, box));
      if (index >= 0) {
        // The first tap picks something, so that its price can be read.
        const again = shop.chosen === index || index >= STOCK.length;
        shop.chosen = index;
        this.play("move");
        if (again) {
          this.deal(index);
        }
      }
      return;
    }
    const move =
      (pressed.has("right") ? 1 : 0) -
      (pressed.has("left") ? 1 : 0) +
      (pressed.has("down") ? 3 : 0) -
      (pressed.has("up") ? 3 : 0);
    if (move) {
      shop.chosen = Math.min(Math.max(shop.chosen + move, 0), last);
      this.play("move");
    }
    if (pressed.has("leave")) {
      this.leaveShop();
    } else if (pressed.has("fire")) {
      this.deal(shop.chosen);
    }
  }

  // Everything costs more further down, and every spare ship more than the one
  // before.
  priceOf({ key, price }) {
    const deeper = 1 + this.level * DEARER;
    return price * deeper * (key === "spare" ? this.sparesBought + 1 : 1);
  }

  // Buys or sells what is chosen.
  deal(index) {
    const { fitted, shop } = this;
    const item = STOCK[index];
    if (!item) {
      if (index === STOCK.length) {
        shop.selling = !shop.selling;
      } else {
        this.leaveShop();
      }
      return;
    }
    const refuse = (advice) => {
      shop.advice = advice;
      this.play("refuse");
    };
    if (shop.selling) {
      const price = resaleOf(item, fitted);
      if (!price) {
        refuse("nothing");
        return;
      }
      this.crystals += price;
      fitted[item.key] -= 1;
      this.armour = Math.min(this.armour, this.most);
      shop.advice = "sold";
      this.play("sell");
      return;
    }
    const price = this.priceOf(item);
    if (isFull(item, fitted)) {
      refuse("full");
      return;
    }
    if (this.crystals < price) {
      refuse("poor");
      return;
    }
    this.crystals -= price;
    shop.advice = "bought";
    if (item.key === "spare") {
      this.sparesBought += 1;
    } else if (item.key === "advice") {
      shop.advice = Math.floor(this.random() * ADVICE);
    }
    this.take(item);
    this.play("buy");
    if (!["advice", "mystery"].includes(item.key)) {
      this.play(soundOfFind(item.key), { delay: 0.22, volume: 0.8 });
    }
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

  explode(x, y, size, { wait = 0, quiet = false, sound } = {}) {
    this.sparks.push({
      age: -wait,
      x,
      y,
      life: 0.75,
      blast: size,
      turn: Math.random() * 6,
    });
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
        colour: i % 3 ? "170 255 50" : "255 190 90",
      });
    }
    if (!quiet) {
      const usual =
        size < 0.95 ? "boom_small" : size < 1.4 ? "boom" : "boom_big";
      this.play(sound ?? usual, { x, delay: wait });
    }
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
    if (this.isDeep) {
      this.drawShip(context);
    }
    drawWalls(context, this);
    drawDarkness(context, this);

    const grounded = this.foes.filter((foe) => foe.grounded);
    const flying = this.foes.filter((foe) => !foe.grounded);
    grounded.forEach((foe) => drawFoe(context, foe, this.time));
    this.coins.forEach((coin) => this.drawCoin(context, coin));
    this.mines.forEach((mine) => drawMine(context, mine, this.time));
    this.crates.forEach((crate) => this.drawCrate(context, crate));
    flying.forEach((foe) => drawFoe(context, foe, this.time, 22));
    this.guardian?.draw(context, 34);
    if (!this.isDeep) {
      this.drawShip(context, 24);
    }
    flying.forEach((foe) => drawFoe(context, foe, this.time));
    this.guardian?.draw(context);
    this.shots.forEach(
      (shot) =>
        drawArsenalShot(context, this, shot) || drawShot(context, this, shot)
    );
    drawBolts(context, this);
    if (this.isDeep) {
      // Where it is, seen through whatever it is under.
      const { x, y } = this.ship;
      drawGlow(context, { x, y, radius: 70, colour: "80 190 255", alpha: 0.5 });
    } else {
      this.drawShip(context);
    }
    drawSpores(context, this);
    this.drawSparks(context);
    this.enemyShots.forEach((shot) => this.drawEnemyShot(context, shot));
    context.restore();
    if (this.flash > 0) {
      context.fillStyle = `rgb(235 245 255 / ${Math.round(this.flash * 85)}%)`;
      context.fillRect(0, 0, width, height);
    }
    if (this.fitted.shades) {
      context.fillStyle = "rgb(20 8 0 / 34%)";
      context.fillRect(0, 0, width, height);
    }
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
    const { ship } = this;
    if (!ship || (ship.safeFor > 0 && Math.floor(this.time * 14) % 2)) {
      return;
    }
    const { x, y } = ship;
    const has = (key) => levelOf(this, key);
    // Further down, it looks smaller.
    const scale = this.isDeep ? 0.68 : 1;
    const part = (
      column,
      dx,
      dy,
      { row = 12, turn = 0, size = KIT_SIZE } = {}
    ) =>
      drawFrame(context, "foes", {
        row,
        column,
        x: x + dx * scale,
        y: y + dy * scale,
        turn,
        size: size * scale,
        shadow,
      });
    if (!shadow) {
      this.drawFlames(context);
    }
    if (has("side")) {
      part(0, -36, 6, { turn: -Math.PI / 2 });
      part(0, 36, 6, { turn: Math.PI / 2 });
    }
    if (has("tail")) {
      part(0, 0, 40, { turn: Math.PI });
    }
    if (has("ricochet")) {
      part(2, -30, 26, { row: 15, size: 0.2 });
      part(2, 30, 26, { row: 15, size: 0.2 });
    }
    if (has("vortex")) {
      part(0, 0, 34, { row: 16, size: 0.18 });
    }
    if (has("rockets")) {
      part(4, -50, 16);
      part(4, 50, 16);
    }
    const frame = {
      column: Math.round(ship.lean) + 2,
      x,
      y,
      size: SHIP_SIZE * scale,
    };
    drawFrame(context, "ship", { ...frame, shadow });
    if (has("launcher")) {
      part(6, 0, 14, { row: 13, size: 0.24 });
    }
    [
      ["rail", 5, 16, 2],
      ["acid", 4, -16, 2],
      ["cluster", 3, 0, 8],
      ["wave", 1, 0, -30],
      ["arc", 0, 0, -42],
    ]
      .filter(([key]) => has(key))
      .forEach(([, column, dx, dy]) =>
        part(column, dx, dy, { row: 15, size: 0.2 })
      );
    if (has("cannon")) {
      part(1, -25, -14);
      part(1, 25, -14);
    }
    [0, -34, 34]
      .slice(0, has("laser"))
      .forEach((dx) => part(0, dx, dx ? -26 : -46, { row: 13, size: 0.24 }));
    if (has("fan")) {
      part(5, 0, -24, { row: 13, size: 0.24 });
    }
    if (has("flamer")) {
      part(1, 0, -44, { row: 13, size: 0.24 });
    } else if (has("nose")) {
      part(0, 0, -40, { size: KIT_SIZE + has("nose") * 0.03 });
    }
    if (!shadow && !this.isDeep) {
      drawExtras(context, this);
      drawShield(context, this);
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
    const colour = this.taste > 0 ? "255 190 60" : "50 150 255";
    const long = (2 + thrust * 0.7) * flicker;
    [-16, 16].forEach((side) => {
      const at = { x: x + side, y: y + 48 + thrust * 6 };
      drawGlow(context, { ...at, radius: 15, long, colour });
      drawGlow(context, { ...at, radius: 7, long, colour: "225 245 255" });
    });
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

  // A cocoon, with a picture of what is inside.
  drawCrate(context, { x, y, kind }) {
    const family = FAMILIES[kind] ?? 0;
    const alpha = 0.7 + 0.3 * Math.sin(this.time * 6);
    drawGlow(context, { x, y, radius: 66, colour: LIGHTS[family], alpha });
    const cocoon = { row: 10, column: 4 + family, x, y, size: 0.5 };
    drawFrame(context, "foes", cocoon);
    this.drawThing(context, kind, x, y, 58);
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

  drawBlast(context, { x, y, age, life, blast, turn }) {
    const share = age / life;
    FIRE.draw(context, "air", {
      frame: Math.floor(share * FIRE_FRAMES.air),
      x,
      y,
      scale: 0.5 * blast,
      turn,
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

  // A piece of shell, tumbling away.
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
    context.fillStyle = "#1d2a30";
    context.fill();
    context.strokeStyle = "#8fb4c4";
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

    this.drawCharges(context);

    if (this.guardian) {
      const health = Math.max(this.guardian.health / this.guardian.most, 0);
      context.fillStyle = "rgb(5 7 12 / 70%)";
      context.fillRect(40, height - 22, width - 80, 12);
      context.fillStyle = "#ff3f6a";
      context.fillRect(42, height - 20, (width - 84) * health, 8);
    }
  }

  // What is saved up, and how long the ship stays down or armed to the teeth.
  drawCharges(context) {
    const { width } = this.page;
    const { fitted, ship } = this;
    ["dive", "zap"]
      .filter((key) => fitted[key])
      .forEach((key, index) => {
        const x = width - 28 - index * 62;
        drawFrame(context, "foes", { ...PICTURES[key], x, y: 66, size: 0.17 });
        this.write(context, String(fitted[key]), x - 18, 67, {
          size: 20,
          align: "right",
        });
      });
    const left = this.isDeep ? ship.deepFor : this.taste;
    if (left > 0) {
      const key = this.isDeep ? "deep" : "taste";
      const words = `${text(key)} ${Math.ceil(left)}`;
      this.write(context, words, width / 2, 66, {
        size: 24,
        align: "center",
        colour: COLOURS.yellow,
      });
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
    const left = top > 200 ? 236 : 150;
    this.write(context, text("shop"), left, 84, {
      size: 40,
      colour: COLOURS.yellow,
    });
    const item = STOCK[shop.chosen];
    const lines = [text(`advice.${shop.advice}`)];
    if (item) {
      lines.push(text(`about.${item.key}`));
    }
    lines.forEach((line, index) =>
      this.fit(context, line, left, 122 + index * 30, width - left - 24, {
        size: 22,
        colour: index ? COLOURS.text : "#7fe8e0",
      })
    );

    shelf.forEach(({ item: thing, ...box }, index) => {
      const { selling } = shop;
      const full = isFull(thing, fitted);
      const price = selling ? resaleOf(thing, fitted) : this.priceOf(thing);
      const idle = selling ? !price : full || this.crystals < price;
      this.drawShelf(context, box, {
        chosen: index === shop.chosen,
        picture: thing.key,
        name: text(`stock.${thing.key}`),
        price: full && !selling ? text("fitted") : price.toLocaleString(),
        colour: idle ? COLOURS.muted : selling ? "#7fe8e0" : COLOURS.yellow,
        idle,
        steps: thing.used ? 0 : thing.steps,
        owned: fitted[thing.key] ?? 0,
      });
    });
    this.exits.forEach((box, index) =>
      this.drawShelf(context, box, {
        chosen: shop.chosen === shelf.length + index,
        name: index ? text("leave") : text(shop.selling ? "buy" : "sell"),
        strong: !!index,
      })
    );
  }

  fit(context, words, x, y, limit, style) {
    context.font = `600 ${style.size}px ${FONT}`;
    const wide = context.measureText(words).width;
    const size = Math.floor(style.size * Math.min(limit / wide, 1));
    this.write(context, words, x, y, { ...style, size });
  }

  // A picture of something from the shop, `size` wide or tall at most.
  drawThing(context, key, x, y, size) {
    const { sheet = "foes", pair, ...picture } = PICTURES[key];
    const scale =
      size / (sheet === "ship" ? 230 : key === "plating" ? 200 : 150);
    (pair ? [-0.17, 0.17] : [0]).forEach((beside) =>
      drawFrame(context, sheet, {
        ...picture,
        x: x + beside * size,
        y,
        size: scale,
      })
    );
  }

  drawShelf(
    context,
    { x, y, width, height },
    { chosen, name, price, colour, strong, picture, idle, steps, owned }
  ) {
    drawPlate(context, { x, y, width, height, chosen, strong });
    const middle = y + height / 2;
    if (!picture) {
      this.write(context, name, x + width / 2, middle, {
        size: 24,
        align: "center",
      });
      return;
    }
    const wide = Math.min(height, 52);
    this.drawThing(context, picture, x + 8 + wide / 2, middle, wide - 8);
    const left = x + wide + 14;
    this.fit(context, name, left, middle - 8, width - wide - 22, {
      size: 20,
      colour: idle ? "#c4cad6" : COLOURS.text,
    });
    this.write(context, price, left, middle + 11, { size: 16, colour });
    // A light for every time it can be fitted.
    for (let step = 0; step < steps; step++) {
      context.fillStyle = step < owned ? "#7dff5a" : "rgb(255 255 255 / 22%)";
      const right = x + width - 14 - (steps - 1 - step) * 11;
      context.fillRect(right, middle + 8, 7, 7);
    }
  }
}
