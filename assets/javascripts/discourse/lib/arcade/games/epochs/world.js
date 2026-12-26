import { ELEMENTS, isSuited, makeRecipe } from "./recipes.js";
import { think } from "./rivals.js";

// The rules of Epochs, without anything about the screen. The player and the
// rivals act through the same methods, such as assign() and send().
//
// Every sector is a base of its own, with its own tower, elements, designs and
// tech level. Idle men raise families and pick up what lies on the surface.
// The rest is dug up. Elements decide what can be designed in a sector, and
// making anything uses them up. Two designs of an epoch lead to the next one.
export const PLAYER = 0;
export const JOBS = ["research", "make", "build"];
export const DESIGNS = ["shield", "defence", "weapon"];
export const LAST_EPOCH = 9;

// Three islands for every epoch, and a last one where everyone has lasers.
export const ISLANDS_PER_EPOCH = 3;
export const LAST_ISLAND = LAST_EPOCH * ISLANDS_PER_EPOCH + 1;
// How many epochs a sector can move ahead on one island.
export const EPOCHS_AHEAD = 3;

// The epoch from which each building can be put up, how much work it is, and
// how many men with defences fit on it.
export const BUILDINGS = {
  mine: { from: 3, work: 70, turrets: 2 },
  factory: { from: 4, work: 90, turrets: 3 },
  lab: { from: 5, work: 90, turrets: 1 },
};
const TOWER_TURRETS = 4;
// Everything from this epoch on is too big to make by hand.
export const FACTORY_FROM = 4;

const OPEN_FROM = 1;
// Less of an element than this is as good as nothing.
const LEAST = 8;
// How many designs are made of two elements.
const MIXED = 0.6;
const PALETTES = [
  { surface: 3, open: 2, deep: 1 },
  { surface: 2, open: 2, deep: 2 },
  { surface: 2, open: 1, deep: 3 },
];

export const NUCLEAR = 8;
const LASER = 9;
const FLYING = [6, 7, 9];
// How many men it takes to use a weapon of each epoch.
export const CREW = [1, 1, 1, 1, 2, 3, 2, 3, 0, 10];

const COLUMNS = 4;
const ROWS = 4;
const START_MEN = 33;
const RIVAL_MEN = 26;
const MAX_MEN = 250;
const BREED = 0.03;
const MARCH_SECONDS = 2.2;
const CLAIM_SECONDS = 7;
export const SETTLERS = 6;

const DESIGN_COST = 115;
const HARDER = 1.4;
// The latest epochs are not worth the same work on every design.
const EFFORT = { shield: 0.85, defence: 0.95, weapon: 1.1 };
const DESIGNS_PER_EPOCH = 2;
const MINE_RATE = 0.16;
const SURFACE_RATE = 0.16;
const GATHER_RATE = 0.022;
// An item from the factory, for one man.
const MAKE_WORK = 9;

const HIT = 0.1;
const CIVILIAN_HIT = 0.03;
// One man behind a turret is worth so many in the field.
const TURRET_HIT = 0.34;
const TURRET_TOUGH = 4;
const SIEGE_HIT = 0.62;
const EPOCH_POWER = 1.45;
// After this long, attackers get stronger, so that no war lasts forever.
const LONG_WAR = 480;
const LONG_WAR_DOUBLES = 240;
const RETREAT_LOSS = 0.2;

const NUKE_SECONDS = 4;
// A tribe grows tired of an alliance after a while.
const ALLIANCE_SECONDS = 150;
const OFFER_EVERY = 15;
// Now and then a rival offers an alliance himself, and waits for an answer.
const OFFER_CHANCE = 0.012;
const OFFER_SECONDS = 15;
// Running low: this much of an element is left.
const LOW = 0.2;

const POINTS = {
  epoch: 200,
  design: 50,
  settle: 100,
  capture: 500,
  kill: 5,
  firstIsland: 1_000,
  nextIslands: 250,
  secondSaved: 10,
};
const TARGET_SECONDS = 420;

// What each leader is like as a rival: how warlike, how keen on mining, what
// they design first, and how likely they are to accept an alliance.
export const LEADERS = [
  { key: "scarletta", war: 1.25, mine: 1, first: "weapon", friendly: 0.3 },
  { key: "maximus", war: 1, mine: 1.1, first: "shield", friendly: 0.5 },
  { key: "jinx", war: 1.1, mine: 0.8, first: null, friendly: 0.65 },
  { key: "goldbeard", war: 0.9, mine: 1.5, first: "defence", friendly: 0.45 },
];

export function epochOf(island) {
  return Math.min(Math.floor((island - 1) / ISLANDS_PER_EPOCH), LAST_EPOCH);
}

export function rivalsOn(island) {
  return Math.min(1 + Math.floor((island + 1) / 4), 3);
}

export function sizeOf(island) {
  return Math.min(1 + island, COLUMNS * ROWS);
}

// How strong one man is with the weapons of an epoch.
export function might(level) {
  return EPOCH_POWER ** level;
}

// Every soldier carries a weapon of one epoch, or none. An army's arms are how
// many men carry which: { 0: 5, 2: 3 } is five rocks and three pikes. This
// lists them as [epoch, men], from the latest weapon to the oldest.
export function listArms(arms) {
  return Object.entries(arms)
    .map(([level, men]) => [Number(level), men])
    .sort(([a], [b]) => b - a);
}

export function armedMen(arms) {
  return listArms(arms).reduce((sum, [, men]) => sum + men, 0);
}

function addArms(arms, others) {
  const sum = { ...arms };
  listArms(others).forEach(([level, men]) => {
    sum[level] = (sum[level] ?? 0) + men;
  });
  return sum;
}

function shareOfArms(arms, share) {
  return Object.fromEntries(
    listArms(arms)
      .map(([level, men]) => [level, men * share])
      .filter(([, men]) => men > 0.001)
  );
}

function flyingArms(arms) {
  return Object.fromEntries(
    Object.entries(arms).filter(([level]) => FLYING.includes(Number(level)))
  );
}

function onFoot(arms) {
  return Object.fromEntries(
    Object.entries(arms).filter(([level]) => !FLYING.includes(Number(level)))
  );
}

function total(numbers) {
  return Object.values(numbers).reduce((all, number) => all + number, 0);
}

// One piece of an island, and all that stands on it.
export class Sector {
  owner = null;
  sieges = [];
  // Who builds a tower here, and how far it is.
  claim = 0;
  // What everything is made of here.
  recipes = {};
  // Nobody can live here any more, or pass, after a missile.
  crater = false;

  constructor(place, epoch) {
    Object.assign(this, place);
    this.clear(epoch);
  }

  get tower() {
    return this.health.tower;
  }

  set tower(health) {
    this.health.tower = health;
  }

  get mine() {
    return total(this.miners);
  }

  // The men behind the turrets. The last two kinds need nobody.
  get guard() {
    return this.guards.filter((level) => level < NUCLEAR).length;
  }

  get guards() {
    return Object.values(this.turrets).flat();
  }

  clear(epoch) {
    this.idle = 0;
    this.research = 0;
    this.make = 0;
    this.build = 0;
    this.army = 0;
    this.arms = {};
    this.miners = {};
    this.epoch = epoch;
    // Which epochs of each kind were designed here, and how far others are.
    this.designs = { shield: [], defence: [], weapon: [] };
    this.progress = {};
    this.project = null;
    // How far each building is finished, from 0 to 1, and its health.
    this.built = { mine: 0, factory: 0, lab: 0 };
    this.health = { tower: 0, mine: 0, factory: 0, lab: 0 };
    this.building = null;
    // The epochs of the defences on each building.
    this.turrets = { tower: [], mine: [], factory: [], lab: [] };
    // What the factory has finished and what it is working on.
    this.made = {};
    this.product = null;
    this.target = null;
  }
}

export default class World {
  // onEvent gets the name of an event and, where it matters, which rival it is
  // about, or which building.
  constructor({ island, random, onEvent, leader = 0, men = START_MEN }) {
    this.island = island;
    this.random = random;
    this.onEvent = onEvent;
    this.time = 0;
    this.points = 0;
    this.marches = [];
    this.missiles = [];
    this.startMen = men;
    // Men in suspended animation, waiting for the last island.
    this.frozen = 0;

    // The Mother of Battles: no designs, no buildings, lasers for everyone.
    this.finale = island === LAST_ISLAND;
    this.startEpoch = epochOf(island);
    this.lastEpoch = Math.min(this.startEpoch + EPOCHS_AHEAD, LAST_EPOCH);
    const others = LEADERS.map((_, id) => id).filter((id) => id !== leader);
    this.players = Array.from({ length: rivalsOn(island) + 1 }, (_, id) => ({
      id,
      leader:
        id === PLAYER
          ? leader
          : others.splice(Math.floor(this.random() * others.length), 1)[0],
      // The furthest that any of his sectors got.
      epoch: this.startEpoch,
      known: new Set(),
      ally: null,
      allyUntil: 0,
      offerFrom: 0,
      // Until when his own offer to the player stands.
      offersUntil: 0,
      // Rivals work slower than the player at first, and faster later on.
      pace: id === PLAYER ? 1 : Math.min(0.55 + island * 0.022, 1.1),
      thinkIn: 2 + this.random() * 2,
    }));

    this.choosePalette();
    this.sectors = this.makeIsland(sizeOf(island));
    this.placePlayers();
  }

  get won() {
    return this.players.every(({ id }) => id === PLAYER || !this.isAlive(id));
  }

  // Grows when a war takes too long.
  get fury() {
    return 1 + Math.max(this.time - LONG_WAR, 0) / LONG_WAR_DOUBLES;
  }

  get lost() {
    return !this.isAlive(PLAYER);
  }

  // --- setting up ---

  pick(list) {
    return list[Math.floor(this.random() * list.length)];
  }

  // Which elements there are on this island.
  choosePalette() {
    const { startEpoch } = this;
    const palette = PALETTES[startEpoch < 1 ? 0 : startEpoch < 3 ? 1 : 2];
    this.palette = Object.entries(palette).flatMap(([source, count]) => {
      const all = Object.keys(ELEMENTS).filter(
        (name) => ELEMENTS[name] === source
      );
      return Array.from(
        { length: count },
        () => all.splice(Math.floor(this.random() * all.length), 1)[0]
      );
    });
  }

  // What is left in a sector that can be reached by the time of a design.
  usable(sector, level) {
    const sources =
      level < OPEN_FROM
        ? ["surface"]
        : level < BUILDINGS.mine.from || level === this.startEpoch
          ? ["surface", "open"]
          : ["surface", "open", "deep"];
    return Object.keys(sector.elements).filter((name) => {
      const { stock, ground } = sector.elements[name];
      return sources.includes(ELEMENTS[name]) && stock + ground >= LEAST;
    });
  }

  // Every sector makes its designs out of what it has.
  devise(sector, kind, level) {
    const names = this.usable(sector, level);
    if (!names.length) {
      return false;
    }
    // Men rather use what they have to dig for: there is more of it.
    const weighed = names.flatMap((name) =>
      Array(ELEMENTS[name] === "surface" ? 1 : 2).fill(name)
    );
    const now = JSON.stringify(sector.recipes[`${kind}-${level}`]);
    for (let attempt = 0; attempt < 8; attempt++) {
      const recipe = makeRecipe(weighed, kind, level, {
        pick: (list) => this.pick(list),
        mix: this.random() < MIXED,
      });
      if (JSON.stringify(recipe) !== now) {
        sector.recipes[`${kind}-${level}`] = recipe;
        return true;
      }
    }
    return false;
  }

  recipe(sector, kind, level) {
    return sector.recipes[`${kind}-${level}`] ?? {};
  }

  isSuited(sector, kind, level) {
    return isSuited(this.recipe(sector, kind, level), kind, level);
  }

  // If a sector will never have enough of something for a design.
  lacks(sector, kind, level) {
    const recipe = Object.entries(this.recipe(sector, kind, level));
    return (
      !recipe.length ||
      recipe.some(([name, amount]) => {
        const element = sector.elements[name];
        return !element || element.stock + element.ground < amount;
      })
    );
  }

  // Plans that can't be carried out any more are drawn again.
  revise(sector) {
    for (let level = this.startEpoch; level <= this.lastEpoch; level++) {
      DESIGNS.forEach((kind) => {
        if (
          !this.isDesigned(sector, kind, level) &&
          this.lacks(sector, kind, level)
        ) {
          this.devise(sector, kind, level);
        }
      });
    }
  }

  // Bins a finished design, to make it again out of something else.
  bin(sector, kind, level) {
    const key = `${kind}-${level}`;
    const before = sector.recipes[key];
    if (
      !this.isDesigned(sector, kind, level) ||
      !this.devise(sector, kind, level)
    ) {
      return false;
    }
    const { product } = sector;
    if (product?.kind === kind && product.level === level) {
      // What it was being made of goes back first.
      const next = sector.recipes[key];
      sector.recipes[key] = before;
      this.order(sector, kind, level, -Infinity);
      sector.recipes[key] = next;
    }
    sector.designs[kind] = sector.designs[kind].filter(
      (other) => other !== level
    );
    delete sector.progress[key];
    if (!this.design(sector, kind, level)) {
      this.chooseProject(sector);
    }
    return true;
  }

  makeIsland(size) {
    const cells = [];
    for (let row = 0; row < ROWS; row++) {
      for (let column = 0; column < COLUMNS; column++) {
        cells.push({ column, row });
      }
    }

    const adjacent = (a, b) => this.distance(a, b) === 1;
    const chosen = [this.pick(cells)];
    while (chosen.length < size) {
      const shore = cells.filter(
        (cell) =>
          !chosen.includes(cell) &&
          chosen.some((other) => adjacent(cell, other))
      );
      chosen.push(this.pick(shore));
    }

    const sectors = chosen.map((cell, id) => {
      const sector = new Sector({ ...cell, id }, this.startEpoch);
      sector.elements = this.finale ? {} : this.makeElements();
      this.revise(sector);
      return sector;
    });
    sectors.forEach((sector) => {
      sector.neighbours = sectors.filter((other) => adjacent(sector, other));
    });
    return sectors;
  }

  // Not everything is found everywhere. But there is always something for every
  // stage: by hand, in a pit and in a mine.
  makeElements() {
    const names = this.palette.filter(() => this.random() < 0.68);
    ["surface", "surface", "open", "deep"].forEach((source) => {
      const found = names.filter((name) => ELEMENTS[name] === source).length;
      const least = source === "surface" ? 2 : 1;
      const more = this.palette.filter(
        (name) => ELEMENTS[name] === source && !names.includes(name)
      );
      if (found < least && more.length) {
        names.push(this.pick(more));
      }
    });
    const found = this.palette.filter((name) => names.includes(name));
    return Object.fromEntries(
      found.map((name) => {
        const surface = ELEMENTS[name] === "surface";
        const ground = Math.round(
          (surface ? 110 : 90) + this.random() * (surface ? 110 : 130)
        );
        const stock = surface ? 8 + this.startEpoch : 0;
        return [name, { stock, ground, from: ground }];
      })
    );
  }

  placePlayers() {
    const homes = [this.pick(this.sectors)];
    while (homes.length < this.players.length) {
      const free = this.sectors.filter((sector) => !homes.includes(sector));
      const nearest = (sector) =>
        Math.min(...homes.map((home) => this.distance(home, sector)));
      homes.push(free.reduce((a, b) => (nearest(b) > nearest(a) ? b : a)));
    }

    homes.forEach((home, id) => {
      const men = this.finale ? 34 : RIVAL_MEN;
      this.settle(home, id, id === PLAYER ? this.startMen : men);
    });
  }

  settle(sector, owner, men) {
    sector.owner = owner;
    sector.idle = men;
    sector.tower = this.maxHealth(sector);
    sector.claim = 0;
    this.chooseProject(sector);
  }

  // --- what can be asked ---

  owned(id) {
    return this.sectors.filter(({ owner }) => owner === id);
  }

  // The player may choose where to land, and with how many men. A rival who was
  // to start there takes the other place.
  land(sector, men = this.startMen) {
    const [home] = this.owned(PLAYER);
    const { owner, idle } = sector;
    home.owner = null;
    home.clear(this.startEpoch);
    if (owner !== null && owner !== PLAYER) {
      sector.clear(this.startEpoch);
      this.settle(home, owner, idle);
    }
    this.settle(sector, PLAYER, men);
    return true;
  }

  men(sector) {
    return sector.army + this.workers(sector);
  }

  workers({ idle, research, mine, make, build, guard }) {
    return idle + research + mine + make + build + guard;
  }

  // How strong one man is with a weapon of an epoch. Without any he is a little
  // weaker than with the first ones of this island.
  mightOf(level) {
    return might(Math.max(level, this.startEpoch - 1));
  }

  // The strength of an army: so many men, some of them with weapons.
  strength(men, arms) {
    return listArms(arms).reduce(
      (all, [level, armed]) =>
        all + armed * (this.mightOf(level) - this.mightOf(-1)),
      men * this.mightOf(-1)
    );
  }

  // Of the tower and the other buildings. Later ones are stronger.
  maxHealth({ epoch }) {
    return 60 + 14 * (epoch - this.startEpoch) + this.startEpoch * 8;
  }

  designCost(sector, kind, level) {
    return (
      DESIGN_COST *
      EFFORT[kind] *
      HARDER ** (level - this.startEpoch) *
      (this.isSuited(sector, kind, level) ? 0.5 : 1)
    );
  }

  isDesigned(sector, kind, level) {
    return sector.designs[kind].includes(level);
  }

  has(sector, building) {
    return building === "tower"
      ? sector.owner !== null
      : sector.built[building] >= 1;
  }

  // What could be put up in this sector.
  canBuild(sector, name) {
    return (
      !this.finale &&
      sector.epoch >= BUILDINGS[name].from &&
      !this.has(sector, name)
    );
  }

  nextBuilding(sector) {
    if (sector.owner === null) {
      return undefined;
    }
    const { building } = sector;
    return building && this.canBuild(sector, building)
      ? building
      : Object.keys(BUILDINGS).find((name) => this.canBuild(sector, name));
  }

  canDo(sector, job) {
    if (this.finale) {
      return false;
    }
    if (job === "make") {
      return this.has(sector, "factory");
    }
    if (job === "build") {
      return !!this.nextBuilding(sector);
    }
    return !!sector.project;
  }

  // Miners need a pit: an open one, or a mine for what lies deeper.
  canMine(sector, name) {
    const element = sector.elements[name];
    const source = ELEMENTS[name];
    return (
      !!element &&
      element.ground > 0 &&
      ((source === "open" && sector.epoch >= OPEN_FROM) ||
        (source === "deep" && this.has(sector, "mine")))
    );
  }

  // If there are enough elements in stock for so many of a thing.
  canAfford(sector, kind, level, count = 1) {
    return Object.entries(this.recipe(sector, kind, level)).every(
      ([name, amount]) =>
        (sector.elements[name]?.stock ?? 0) >= amount * count - 0.001
    );
  }

  pay(sector, kind, level, count = 1) {
    Object.entries(this.recipe(sector, kind, level)).forEach(
      ([name, amount]) => {
        const element = sector.elements[name];
        if (element) {
          element.stock = Math.max(element.stock - amount * count, 0);
        }
      }
    );
  }

  // What stands in the way of a design in a sector: "done", "epoch" if it is too
  // early, "missing" if there are no such elements here, "lab", "elements" if
  // there are not enough yet, or null if it can be designed now.
  obstacle(sector, kind, level) {
    if (this.isDesigned(sector, kind, level)) {
      return "done";
    }
    if (level > sector.epoch) {
      return "epoch";
    }
    if (this.lacks(sector, kind, level)) {
      return "missing";
    }
    if (level >= BUILDINGS.lab.from && !this.has(sector, "lab")) {
      return "lab";
    }
    return this.canAfford(sector, kind, level) ? null : "elements";
  }

  // All that can be designed in a sector at this moment.
  openDesigns(sector) {
    const open = [];
    for (let level = this.startEpoch; level <= sector.epoch; level++) {
      DESIGNS.forEach((kind) => {
        if (!this.finale && this.obstacle(sector, kind, level) === null) {
          open.push({ kind, level });
        }
      });
    }
    return open;
  }

  // How many weapons, defences or shields there are for use right now.
  available(sector, kind, level) {
    if (this.finale) {
      return kind === "weapon" && level === LASER ? Infinity : 0;
    }
    // Somebody may have brought what was made elsewhere.
    if (level >= FACTORY_FROM) {
      return sector.made[`${kind}-${level}`] ?? 0;
    }
    if (!this.isDesigned(sector, kind, level)) {
      return 0;
    }
    return Math.min(
      ...Object.entries(this.recipe(sector, kind, level)).map(
        ([name, amount]) =>
          Math.floor((sector.elements[name]?.stock ?? 0) / amount + 0.001)
      )
    );
  }

  use(sector, kind, level, count = 1) {
    if (this.finale) {
      return;
    }
    if (level >= FACTORY_FROM) {
      sector.made[`${kind}-${level}`] -= count;
    } else {
      this.pay(sector, kind, level, count);
    }
  }

  // Puts something back that was not used after all.
  giveBack(sector, kind, level, count) {
    if (this.finale) {
      return;
    }
    if (level >= FACTORY_FROM) {
      const key = `${kind}-${level}`;
      sector.made[key] = (sector.made[key] ?? 0) + count;
      return;
    }
    Object.entries(this.recipe(sector, kind, level)).forEach(
      ([name, amount]) => {
        if (sector.elements[name]) {
          sector.elements[name].stock += amount * count;
        }
      }
    );
  }

  // The weapons that can be handed out here, besides the missile.
  weaponsOf(sector) {
    return this.finale
      ? [LASER]
      : sector.designs.weapon.filter((level) => level !== NUCLEAR);
  }

  // What the factory of a sector can make.
  products(sector) {
    return DESIGNS.flatMap((kind) =>
      sector.designs[kind]
        .filter((level) => level >= FACTORY_FROM)
        .map((level) => ({ kind, level }))
    );
  }

  distance(a, b) {
    return Math.abs(a.column - b.column) + Math.abs(a.row - b.row);
  }

  areAllies(a, b) {
    return a !== null && b !== null && a !== b && this.players[a].ally === b;
  }

  areEnemies(a, b) {
    return a !== null && b !== null && a !== b && !this.areAllies(a, b);
  }

  // If somebody hostile stands before the tower.
  isBesieged({ owner, sieges }) {
    return sieges.some((siege) => this.areEnemies(siege.owner, owner));
  }

  // If there is a fight, over a tower or in the open.
  isContested(sector) {
    return (
      this.isBesieged(sector) ||
      sector.sieges.some((a) =>
        sector.sieges.some((b) => this.areEnemies(a.owner, b.owner))
      )
    );
  }

  // The army of a tribe in a sector, either at home or in the field.
  forceIn(sector, owner) {
    return sector.owner === owner
      ? { owner, men: sector.army, arms: sector.arms, epoch: sector.epoch }
      : sector.sieges.find((siege) => siege.owner === owner);
  }

  // Where men on foot can go: over land that is empty, their own or an ally's.
  // They can attack whoever is in the way, but not pass. From where they stand
  // they can leave on every side.
  reach(sector, owner) {
    const reached = new Set([sector]);
    reached.forEach((from) => {
      const open =
        from === sector ||
        from.owner === owner ||
        this.areAllies(from.owner, owner) ||
        (from.owner === null &&
          !from.sieges.some((siege) => this.areEnemies(siege.owner, owner)));
      if (open) {
        from.neighbours
          .filter(({ crater }) => !crater)
          .forEach((next) => reached.add(next));
      }
    });
    return reached;
  }

  // Aircraft go anywhere.
  canSend(sector, target, owner = sector.owner) {
    const force = this.forceIn(sector, owner);
    return (
      sector !== target &&
      !target.crater &&
      (force?.men ?? 0) >= 1 &&
      (this.reach(sector, owner).has(target) ||
        armedMen(flyingArms(force.arms)) >= 1)
    );
  }

  // Where a missile stands ready.
  silo(player) {
    return this.owned(player.id).find(
      (sector) => this.available(sector, "weapon", NUCLEAR) >= 1
    );
  }

  canLaunch(player) {
    return !!this.silo(player);
  }

  canStrike(player, target) {
    return (
      !target.crater &&
      target.owner !== player.id &&
      !this.areAllies(player.id, target.owner)
    );
  }

  // An alliance only makes sense while there is someone else to fight.
  canOffer(player, other) {
    return (
      player.id !== other.id &&
      player.ally === null &&
      other.ally === null &&
      (this.time >= player.offerFrom || this.time < other.offersUntil) &&
      this.players.filter(({ id }) => this.isAlive(id)).length > 2
    );
  }

  isAlive(id) {
    return (
      this.owned(id).length > 0 ||
      this.marches.some(({ owner }) => owner === id) ||
      this.sectors.some(({ sieges }) =>
        sieges.some(({ owner }) => owner === id)
      )
    );
  }

  // --- what can be done ---

  // Moves men between being idle and a job. A negative count takes them off.
  // One man always stays in the tower.
  spare({ idle }) {
    return Math.max(Math.floor(idle) - 1, 0);
  }

  assign(sector, job, count) {
    if (count > 0 && !this.canDo(sector, job)) {
      return 0;
    }
    const moved =
      count > 0
        ? Math.min(count, this.spare(sector))
        : -Math.min(-count, sector[job]);
    sector.idle -= moved;
    sector[job] += moved;
    return moved;
  }

  // The same for the miners of one element.
  assignMiners(sector, name, count) {
    if (count > 0 && !this.canMine(sector, name)) {
      return 0;
    }
    const now = sector.miners[name] ?? 0;
    const moved =
      count > 0 ? Math.min(count, this.spare(sector)) : -Math.min(-count, now);
    sector.idle -= moved;
    sector.miners[name] = now + moved;
    return moved;
  }

  // Hands out weapons, each with the men it takes, or puts them back. Level -1
  // is for men without any. Returns how many men changed places.
  muster(sector, level, count) {
    const crew = level < 0 ? 1 : CREW[level];
    if (count > 0) {
      const stock =
        level < 0 ? Infinity : this.available(sector, "weapon", level);
      const many = Math.min(
        count,
        stock,
        Math.floor(this.spare(sector) / crew)
      );
      if (many <= 0 || level === NUCLEAR) {
        return 0;
      }
      if (level >= 0) {
        this.use(sector, "weapon", level, many);
        sector.arms = addArms(sector.arms, { [level]: many * crew });
      }
      sector.idle -= many * crew;
      sector.army += many * crew;
      return many * crew;
    }
    const carrying =
      level < 0 ? sector.army - armedMen(sector.arms) : sector.arms[level];
    const men = Math.min(-count * crew, carrying ?? 0);
    if (men <= 0) {
      return 0;
    }
    if (level >= 0) {
      this.giveBack(sector, "weapon", level, Math.floor(men / crew + 0.001));
      sector.arms = { ...sector.arms, [level]: carrying - men };
      if (sector.arms[level] < 0.001) {
        delete sector.arms[level];
      }
    }
    sector.army = Math.max(sector.army - men, 0);
    sector.idle += men;
    return -men;
  }

  // The army goes back inside, and puts its weapons away.
  disband(sector) {
    [...listArms(sector.arms).map(([level]) => level), -1].forEach((level) =>
      this.muster(sector, level, -Infinity)
    );
  }

  // How many defences fit on the buildings of a sector.
  room(sector) {
    return Object.keys(sector.turrets).reduce(
      (all, name) => all + this.roomOn(sector, name),
      0
    );
  }

  roomOn(sector, name) {
    return name === "tower"
      ? TOWER_TURRETS
      : this.has(sector, name)
        ? BUILDINGS[name].turrets
        : 0;
  }

  // Puts a man with a defence on the next free turret, or takes one off.
  defend(sector, level, count) {
    const manned = level < NUCLEAR;
    if (count < 0) {
      const name = Object.keys(sector.turrets).findLast((building) =>
        sector.turrets[building].includes(level)
      );
      if (!name) {
        return 0;
      }
      const turrets = sector.turrets[name];
      turrets.splice(turrets.indexOf(level), 1);
      this.giveBack(sector, "defence", level, 1);
      sector.idle += manned ? 1 : 0;
      return -1;
    }
    const name = Object.keys(sector.turrets).find(
      (building) =>
        sector.turrets[building].length < this.roomOn(sector, building)
    );
    if (
      !name ||
      this.available(sector, "defence", level) < 1 ||
      (manned && this.spare(sector) < 1)
    ) {
      return 0;
    }
    this.use(sector, "defence", level);
    sector.turrets[name].push(level);
    sector.idle -= manned ? 1 : 0;
    return 1;
  }

  // The best shield that is ready, or -1.
  bestShield(sector) {
    return Math.max(
      ...sector.designs.shield.filter(
        (level) => this.available(sector, "shield", level) >= 1
      ),
      -1
    );
  }

  // The building that needs a shield the most.
  worstOff(sector) {
    const most = this.maxHealth(sector);
    return Object.keys(sector.health)
      .filter(
        (name) => this.has(sector, name) && sector.health[name] < most - 0.5
      )
      .sort((a, b) => sector.health[a] - sector.health[b])[0];
  }

  // A shield mends a building. Later ones mend more.
  repair(sector) {
    const level = this.bestShield(sector);
    const name = this.worstOff(sector);
    if (level < 0 || !name) {
      return false;
    }
    this.use(sector, "shield", level);
    const most = this.maxHealth(sector);
    const share = 0.25 + 0.2 * (level - this.startEpoch);
    sector.health[name] = Math.min(sector.health[name] + most * share, most);
    return true;
  }

  design(sector, kind, level) {
    if (this.obstacle(sector, kind, level) !== null) {
      return false;
    }
    sector.project = { kind, level };
    return true;
  }

  // The least advanced design comes first. If there is nothing left to design,
  // the researchers stop.
  chooseProject(sector) {
    this.revise(sector);
    const open = this.openDesigns(sector);
    const { first } = LEADERS[this.players[sector.owner].leader];
    const own =
      sector.owner === PLAYER
        ? null
        : open.findLast(({ kind }) => kind === first);
    sector.project =
      own ??
      open.findLast(({ level }) => level === sector.epoch) ??
      open[0] ??
      null;
    if (!sector.project && sector.research > 0) {
      this.assign(sector, "research", -Infinity);
      if (sector.owner === PLAYER) {
        this.onEvent("researched");
      }
    }
  }

  // What the factory makes, and how many of them.
  order(sector, kind, level, count) {
    const { product } = sector;
    if (product?.kind === kind && product.level === level) {
      product.left = Math.max(product.left + count, 0);
    } else if (count > 0) {
      sector.product = { kind, level, left: count, work: 0, paid: false };
    }
    if (sector.product?.left === 0) {
      this.finishRun(sector);
    }
  }

  // Sends the army of a sector, or another one that stands in it.
  send(sector, target, owner = sector.owner) {
    if (!this.canSend(sector, target, owner)) {
      return false;
    }
    let { men, arms } = this.forceIn(sector, owner);
    const { epoch } = this.forceIn(sector, owner);
    // Without a way over land, only the aircraft leave.
    if (!this.reach(sector, owner).has(target)) {
      const all = { men, arms };
      arms = flyingArms(arms);
      men = armedMen(arms);
      const stay = { men: all.men - men, arms: onFoot(all.arms) };
      if (sector.owner === owner) {
        sector.army = stay.men;
        sector.arms = stay.arms;
      } else {
        const force = this.forceIn(sector, owner);
        Object.assign(force, stay);
        sector.sieges = sector.sieges.filter((siege) => siege.men > 0.5);
        if (this.isContested(sector) && target.owner !== owner) {
          men *= 1 - RETREAT_LOSS;
          arms = shareOfArms(arms, 1 - RETREAT_LOSS);
        }
      }
    } else if (sector.owner === owner) {
      sector.army = 0;
      sector.arms = {};
    } else {
      // Running from a fight costs lives, except to a tower of one's own.
      if (this.isContested(sector) && target.owner !== owner) {
        men *= 1 - RETREAT_LOSS;
        arms = shareOfArms(arms, 1 - RETREAT_LOSS);
      }
      sector.sieges = sector.sieges.filter((siege) => siege.owner !== owner);
    }
    const flies = armedMen(flyingArms(arms)) >= men / 2;
    this.marches.push({
      owner,
      men,
      arms,
      epoch,
      flying: flies,
      from: sector,
      to: target,
      seconds:
        (MARCH_SECONDS * this.distance(sector, target) ** 0.8) /
        (flies ? 1.8 : 1),
      progress: 0,
    });
    return true;
  }

  launch(player, from, target) {
    const silo =
      from.owner === player.id && this.available(from, "weapon", NUCLEAR) >= 1
        ? from
        : this.silo(player);
    if (!silo || !this.canStrike(player, target)) {
      return false;
    }
    this.use(silo, "weapon", NUCLEAR);
    this.fly(player.id, silo, target);
    return true;
  }

  fly(owner, from, to) {
    this.missiles.push({ owner, from, to, progress: 0 });
    if (to.owner === PLAYER) {
      this.onEvent("incoming");
    }
  }

  // Everyone in this sector sleeps until the last battle. One sector or an army
  // has to stay behind.
  canSuspend(sector) {
    return (
      !this.finale &&
      sector.owner === PLAYER &&
      sector.epoch >= LASER &&
      !this.isBesieged(sector) &&
      (this.owned(PLAYER).length > 1 ||
        this.marches.some(({ owner }) => owner === PLAYER) ||
        this.sectors.some(({ sieges }) =>
          sieges.some(({ owner }) => owner === PLAYER)
        ))
    );
  }

  suspend(sector) {
    if (!this.canSuspend(sector)) {
      return false;
    }
    this.frozen += Math.floor(this.men(sector));
    this.abandon(sector);
    return true;
  }

  abandon(sector) {
    sector.owner = null;
    sector.claim = 0;
    sector.clear(this.startEpoch);
  }

  // A rival who is not fighting the player may want to fight beside him.
  considerOffer(rival) {
    const player = this.players[PLAYER];
    const fighting = this.sectors.some(({ owner, sieges }) =>
      sieges.some(
        (siege) =>
          (owner === PLAYER && siege.owner === rival.id) ||
          (owner === rival.id && siege.owner === PLAYER)
      )
    );
    if (
      !fighting &&
      this.canOffer(rival, player) &&
      this.players.every(({ offersUntil }) => this.time >= offersUntil) &&
      this.random() < OFFER_CHANCE
    ) {
      rival.offerFrom = this.time + OFFER_EVERY * 4;
      rival.offersUntil = this.time + OFFER_SECONDS;
      this.onEvent("offered", { rival: rival.id });
    }
  }

  offerAlliance(player, other) {
    if (!this.canOffer(player, other)) {
      return false;
    }
    player.offerFrom = this.time + OFFER_EVERY;
    const agreed = this.time < other.offersUntil;
    other.offersUntil = 0;
    if (!agreed && this.random() >= LEADERS[other.leader].friendly) {
      this.onEvent("refused", { rival: other.id });
      return false;
    }
    [
      [player, other],
      [other, player],
    ].forEach(([a, b]) => {
      a.ally = b.id;
      a.allyUntil = this.time + ALLIANCE_SECONDS * (0.7 + this.random());
    });
    this.onEvent("allied", { rival: other.id });
    return true;
  }

  // Either side can end it at any time.
  breakAlliance(player) {
    if (player.ally === null) {
      return false;
    }
    const ally = this.players[player.ally];
    player.ally = null;
    ally.ally = null;
    if (player.id === PLAYER || ally.id === PLAYER) {
      this.onEvent("broken");
    }
    return true;
  }

  // --- time ---

  step(dt) {
    this.time += dt;
    this.sectors.forEach((sector) => this.stepSector(sector, dt));
    this.players.forEach((player) => this.stepPlayer(player));
    this.stepMarches(dt);
    this.stepMissiles(dt);
    this.sectors.forEach((sector) => this.stepFight(sector, dt));
    this.sectors.forEach((sector) => this.stepClaim(sector, dt));

    this.players.slice(1).forEach((rival) => {
      rival.thinkIn -= dt;
      if (rival.thinkIn <= 0) {
        rival.thinkIn = 1.2 / rival.pace;
        think(this, rival);
      }
    });
  }

  stepSector(sector, dt) {
    if (sector.owner === null) {
      return;
    }
    const { pace } = this.players[sector.owner];

    // Only idle men raise families, and less so when it gets crowded.
    const crowd = Math.max(1 - this.men(sector) / MAX_MEN, 0);
    sector.idle +=
      ((sector.idle * BREED + 0.12) * crowd * pace * dt) / this.fury;
    if (this.finale) {
      return;
    }
    this.gather(sector, pace * dt);
    this.dig(sector, pace * dt);
    if (!this.isBesieged(sector)) {
      this.construct(sector, pace * dt);
    }
    this.manufacture(sector, pace * dt);
    this.research(sector, pace * dt);
  }

  // Idle hands pick up what lies on the surface.
  gather(sector, time) {
    const names = Object.keys(sector.elements).filter(
      (name) => ELEMENTS[name] === "surface" && sector.elements[name].ground > 0
    );
    names.forEach((name) => {
      const element = sector.elements[name];
      const found = Math.min(
        element.ground,
        ((SURFACE_RATE + sector.idle * GATHER_RATE) * time) / names.length
      );
      element.ground -= found;
      element.stock += found;
    });
  }

  dig(sector, time) {
    Object.entries(sector.miners).forEach(([name, miners]) => {
      if (miners <= 0) {
        return;
      }
      const element = sector.elements[name];
      const low = element.from * LOW;
      const wasLow = element.ground <= low;
      const dug = Math.min(element.ground, miners * MINE_RATE * time);
      element.ground -= dug;
      element.stock += dug;
      if (element.ground <= 0) {
        this.assignMiners(sector, name, -Infinity);
      }
      if (sector.owner === PLAYER) {
        if (element.ground <= 0) {
          this.onEvent("exhausted");
        } else if (!wasLow && element.ground <= low) {
          this.onEvent("low");
        }
      }
    });
  }

  construct(sector, time) {
    const name = this.nextBuilding(sector);
    if (!name || sector.build <= 0) {
      return;
    }
    sector.built[name] = Math.min(
      sector.built[name] + (sector.build * time) / BUILDINGS[name].work,
      1
    );
    if (this.has(sector, name)) {
      sector.health[name] = this.maxHealth(sector);
      sector.building = null;
      this.assign(sector, "build", -Infinity);
      if (!sector.project) {
        this.chooseProject(sector);
      }
      if (sector.owner === PLAYER) {
        this.onEvent(name);
      }
    }
  }

  // One thing after the other, for as long as there are elements.
  manufacture(sector, time) {
    const { product } = sector;
    if (!product || sector.make <= 0) {
      return;
    }
    const { kind, level } = product;
    if (!product.paid) {
      if (!this.canAfford(sector, kind, level)) {
        return;
      }
      this.pay(sector, kind, level);
      product.paid = true;
    }
    product.work += sector.make * time;
    if (product.work < this.workFor(kind, level)) {
      return;
    }
    const key = `${kind}-${level}`;
    sector.made[key] = (sector.made[key] ?? 0) + 1;
    product.work = 0;
    product.paid = false;
    product.left -= 1;
    if (product.left <= 0) {
      this.finishRun(sector);
      if (sector.owner === PLAYER) {
        this.onEvent("produced");
      }
    }
  }

  workFor(kind, level) {
    const size =
      kind === "weapon"
        ? level === NUCLEAR
          ? 14
          : CREW[level]
        : kind === "shield"
          ? 2
          : 1.5;
    return MAKE_WORK * size * (1 + (level - FACTORY_FROM) * 0.15);
  }

  finishRun(sector) {
    if (sector.product?.paid && sector.product.left <= 0) {
      this.giveUp(sector);
    }
    sector.product = null;
    this.assign(sector, "make", -Infinity);
  }

  // The elements of something that was begun and not finished.
  giveUp(sector) {
    const { kind, level } = sector.product;
    Object.entries(this.recipe(sector, kind, level)).forEach(
      ([name, amount]) => {
        sector.elements[name].stock += amount;
      }
    );
  }

  research(sector, time) {
    if (!sector.project) {
      // Something may have become possible, but nobody waits for it.
      this.chooseProject(sector);
      return;
    }
    const { kind, level } = sector.project;
    const key = `${kind}-${level}`;
    sector.progress[key] = (sector.progress[key] ?? 0) + sector.research * time;
    if (sector.progress[key] >= this.designCost(sector, kind, level)) {
      this.finishDesign(sector, kind, level);
    }
  }

  // Two designs are enough to reach the next epoch, so which two matters.
  finishDesign(sector, kind, level) {
    const player = this.players[sector.owner];
    const isPlayer = player.id === PLAYER;
    sector.designs[kind].push(level);
    sector.designs[kind].sort((a, b) => a - b);
    sector.project = null;

    const key = `${kind}-${level}`;
    if (isPlayer && !player.known.has(key)) {
      this.points += POINTS.design;
    }
    player.known.add(key);

    const done = DESIGNS.filter((other) =>
      this.isDesigned(sector, other, sector.epoch)
    );
    if (done.length >= DESIGNS_PER_EPOCH && sector.epoch < this.lastEpoch) {
      this.advance(sector);
    } else if (isPlayer) {
      this.onEvent(kind, { level });
    }
    this.chooseProject(sector);
  }

  // The buildings get stronger as well.
  advance(sector) {
    const before = this.maxHealth(sector);
    sector.epoch += 1;
    const more = this.maxHealth(sector) / before;
    Object.keys(sector.health).forEach((name) => (sector.health[name] *= more));

    const player = this.players[sector.owner];
    const isFirst = sector.epoch > player.epoch;
    player.epoch = Math.max(player.epoch, sector.epoch);
    if (player.id === PLAYER) {
      this.points += isFirst ? POINTS.epoch : 0;
      this.onEvent("epoch");
    } else if (isFirst && player.epoch > this.players[PLAYER].epoch) {
      this.onEvent("behind");
    }
  }

  stepPlayer(player) {
    if (
      player.ally !== null &&
      ((player.id !== PLAYER && this.time >= player.allyUntil) ||
        this.players.filter(({ id }) => this.isAlive(id)).length <= 2)
    ) {
      this.breakAlliance(player);
    }
  }

  stepMarches(dt) {
    const arrived = [];
    this.marches = this.marches.filter((march) => {
      march.progress += dt / march.seconds;
      if (march.progress >= 1) {
        arrived.push(march);
        return false;
      }
      return true;
    });
    arrived.forEach((march) => this.arrive(march));
  }

  arrive(march) {
    const { owner, men, arms, epoch, from, to } = march;
    // There is nothing left to go to, so they turn round.
    if (to.crater) {
      if (!from.crater) {
        this.marches.push({ ...march, from: to, to: from, progress: 0 });
      }
      return;
    }
    if (to.owner === owner) {
      to.army += men;
      to.arms = addArms(to.arms, arms);
      return;
    }
    const force = this.forceIn(to, owner);
    if (force) {
      force.men += men;
      force.arms = addArms(force.arms, arms);
    } else {
      to.sieges.push({ owner, men, arms, epoch });
    }
    if (to.owner === PLAYER && this.areEnemies(owner, PLAYER)) {
      this.onEvent("attacked", { rival: owner });
    }
  }

  stepMissiles(dt) {
    const landed = [];
    this.missiles = this.missiles.filter((missile) => {
      missile.progress += dt / NUKE_SECONDS;
      if (missile.progress >= 1) {
        landed.push(missile);
        return false;
      }
      return true;
    });
    landed.forEach((missile) => this.explode(missile));
  }

  // Everyone in the sector dies, unless a laser turret hits the missile first.
  // A deterrent doesn't stop it, but sends one back.
  explode({ owner, from, to }) {
    const victim = to.owner;
    const turretOf = (level) =>
      Object.values(to.turrets).find((turrets) => turrets.includes(level));
    const laser = turretOf(LASER);
    if (laser) {
      laser.splice(laser.indexOf(LASER), 1);
      if (victim === PLAYER || owner === PLAYER) {
        this.onEvent("deterred");
      }
      return;
    }
    if (owner === PLAYER && victim !== null) {
      this.points += Math.round(this.men(to)) * POINTS.kill;
    }
    const answers = turretOf(NUCLEAR);
    to.struckAt = this.time;
    to.sieges = [];
    this.abandon(to);
    to.crater = true;
    this.onEvent(victim === PLAYER ? "nuked" : "struck");
    if (answers && from.owner !== null && from.owner !== victim) {
      this.fly(victim, to, from);
    }
  }

  // --- fighting ---

  // Everyone in the open hits their enemies: first other armies, then the men on
  // the turrets, and then the buildings.
  stepFight(sector, dt) {
    if (!sector.sieges.length || !this.isContested(sector)) {
      return;
    }
    const { fury } = this;
    const { owner } = sector;
    const forces = [...sector.sieges];
    if (owner !== null) {
      const home = {
        owner,
        get men() {
          return sector.army;
        },
        set men(men) {
          sector.army = men;
        },
        get arms() {
          return sector.arms;
        },
        set arms(arms) {
          sector.arms = arms;
        },
      };
      forces.push(home);
    }

    // All hits are worked out first, so that nobody has the first blow.
    const hits = forces.map((force) => ({
      force,
      power: this.strength(force.men, force.arms) * HIT * fury * dt,
      armed: force.men > 0 ? armedMen(force.arms) / force.men : 0,
    }));
    const walls = owner === null ? 0 : this.wallPower(sector) * dt;

    hits.forEach(({ force, power, armed }) => {
      const enemies = forces.filter(
        (other) => other.men > 0.01 && this.areEnemies(force.owner, other.owner)
      );
      if (enemies.length) {
        enemies.forEach((enemy) =>
          this.hurt(enemy, power / enemies.length, force.owner)
        );
      } else if (this.areEnemies(force.owner, owner)) {
        this.batter(sector, force, power, armed);
      }
    });
    const hostile = sector.sieges.filter((siege) =>
      this.areEnemies(siege.owner, owner)
    );
    hostile.forEach((siege) => this.hurt(siege, walls / hostile.length, owner));

    if (sector.owner === PLAYER && hostile.length) {
      if (hostile.every(({ men }) => men <= 0.5)) {
        this.onEvent("repelled");
      }
    }
    sector.sieges = sector.sieges.filter(({ men }) => men > 0.5);
    if (sector.army < 0.01) {
      sector.army = 0;
      sector.arms = {};
    }
  }

  // Men on the turrets, and those inside who throw what they can find.
  wallPower(sector) {
    return (
      sector.guards.reduce(
        (all, level) =>
          all + (level === NUCLEAR ? 0 : this.mightOf(level) * TURRET_HIT),
        0
      ) +
      (sector.idle * CIVILIAN_HIT * this.mightOf(-1)) / this.fury
    );
  }

  hurt(force, damage, by) {
    if (force.men <= 0 || damage <= 0) {
      return;
    }
    const skill = this.strength(force.men, force.arms) / force.men;
    const lost = Math.min(damage / skill, force.men);
    force.arms = shareOfArms(force.arms, 1 - lost / force.men);
    force.men -= lost;
    if (by === PLAYER) {
      this.points += lost * POINTS.kill;
    }
  }

  // Pebbles don't hurt a building: armed is the share of real weapons.
  batter(sector, force, power, armed) {
    const { turrets } = sector;
    const manned = Object.keys(turrets).filter((name) =>
      turrets[name].some((level) => level !== NUCLEAR)
    );
    if (manned.length) {
      sector.wounds = (sector.wounds ?? 0) + power;
      const name = manned[0];
      const level = turrets[name].find((other) => other !== NUCLEAR);
      const tough = TURRET_TOUGH * this.mightOf(level);
      if (sector.wounds >= tough) {
        sector.wounds = 0;
        turrets[name].splice(turrets[name].indexOf(level), 1);
        this.points += force.owner === PLAYER ? POINTS.kill : 0;
      }
      return;
    }

    const standing = Object.keys(sector.health).filter((name) =>
      this.has(sector, name)
    );
    if (!standing.includes(sector.target)) {
      // The tower draws the most fire.
      sector.target = this.pick([...standing, "tower", "tower"]);
    }
    const name = sector.target;
    const most = this.maxHealth(sector);
    const before = sector.health[name];
    const wall = this.mightOf(sector.epoch) ** 0.5 * this.mightOf(-1) ** 0.5;
    sector.health[name] -= (power * armed * SIEGE_HIT) / wall;
    if (
      sector.owner === PLAYER &&
      name === "tower" &&
      before >= most * 0.25 &&
      sector.health[name] < most * 0.25
    ) {
      this.onEvent("crumbling");
    }
    if (sector.health[name] <= 0) {
      this.collapse(sector, name, force);
    }
  }

  // Whoever is inside a building is lost with it. With the tower, all is lost,
  // and the men in the other buildings change sides.
  collapse(sector, name, force) {
    const { owner } = sector;
    sector.target = null;
    if (name !== "tower") {
      sector.health[name] = 0;
      sector.built[name] = 0;
      sector.turrets[name] = [];
      if (name === "mine") {
        Object.keys(sector.miners)
          .filter((element) => ELEMENTS[element] === "deep")
          .forEach((element) => (sector.miners[element] = 0));
      } else if (name === "factory") {
        sector.make = 0;
        sector.product = null;
      } else {
        sector.research = 0;
      }
      if (owner === PLAYER) {
        this.onEvent("destroyed", { building: name });
      }
      return;
    }

    const { built, health } = sector;
    const defectors = Math.floor(
      sector.make +
        sector.mine +
        (this.has(sector, "lab") ? sector.research : 0)
    );
    this.abandon(sector);
    // What still stands belongs to whoever takes the sector.
    sector.built = built;
    sector.health = { ...health, tower: 0 };
    sector.claim = 0.5;
    force.men += defectors;
    if (force.owner === PLAYER) {
      this.points += POINTS.capture;
      this.onEvent("captured", { rival: owner });
    } else if (owner === PLAYER) {
      this.onEvent("lost", { rival: force.owner });
    }
    sector.conquered = force.owner;
  }

  // An army that has a sector for itself puts up a tower.
  stepClaim(sector, dt) {
    const { sieges } = sector;
    if (sector.owner !== null || !sieges.length) {
      return;
    }
    // Whoever has an ally can't settle anywhere until he breaks with him.
    if (sieges.length > 1) {
      return;
    }
    const [force] = sieges;
    if (this.players[force.owner].ally !== null) {
      return;
    }
    if (sector.claimant !== force.owner) {
      sector.claimant = force.owner;
      sector.claim =
        sector.conquered === force.owner ? Math.max(sector.claim, 0.5) : 0;
    }
    sector.claim += (dt * (0.8 + force.men / 40)) / CLAIM_SECONDS;
    if (sector.claim >= 1) {
      this.take(sector, force);
    }
  }

  take(sector, { owner, men, arms }) {
    const { built, health, conquered } = sector;
    sector.sieges = [];
    sector.clear(this.startEpoch);
    sector.owner = owner;
    sector.built = built;
    sector.health = health;
    // Settlers move into their new tower. Soldiers stand guard.
    const army = Math.min(armedMen(arms), men);
    sector.army = army;
    sector.arms = arms;
    sector.idle = men - army;
    sector.tower = this.maxHealth(sector) * 0.5;
    sector.claim = 0;
    sector.claimant = null;
    sector.conquered = null;
    this.chooseProject(sector);
    if (owner === PLAYER && conquered !== PLAYER) {
      this.points += POINTS.settle;
      this.onEvent("settled");
    }
  }

  // How hard a sector hits back at somebody.
  resistance(sector, against = null) {
    const field = sector.sieges
      .filter(({ owner }) => this.areEnemies(owner, against))
      .reduce((all, { men, arms }) => all + this.strength(men, arms), 0);
    if (sector.owner === null) {
      return field * HIT;
    }
    return (
      (field + this.strength(sector.army, sector.arms)) * HIT +
      this.wallPower(sector) +
      sector.tower * 0.006 * this.mightOf(sector.epoch)
    );
  }

  islandBonus() {
    const saved = Math.max(0, TARGET_SECONDS - this.time);
    return Math.round(
      POINTS.firstIsland +
        (this.island - 1) * POINTS.nextIslands +
        saved * POINTS.secondSaved
    );
  }
}
