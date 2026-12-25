// The rules of Epochs, without anything about the screen. The player
// and the rivals act through the same methods, such as assign() and send().
//
// Men, minerals and designs depend on each other: idle men breed, researchers
// design things, and an army needs both a design and minerals before it carries
// weapons. Nobody has any weapons at first: until the first design, soldiers
// throw pebbles. A few minerals lie on the surface. Mines have to be built, and
// so do the factories and laboratories that later weapons need.
export const PLAYER = 0;
export const JOBS = ["research", "mine", "make", "build", "army"];
export const DESIGNS = ["weapon", "defence", "shield"];
export const LAST_EPOCH = 9;

// Three islands for every epoch, and a last one where everything is allowed.
export const ISLANDS_PER_EPOCH = 3;
export const LAST_ISLAND = LAST_EPOCH * ISLANDS_PER_EPOCH + 1;
// How many epochs a tribe can move ahead on one island.
export const EPOCHS_AHEAD = 3;

// The epoch from which each building can be put up, and how much work it is.
export const BUILDINGS = {
  mine: { from: 3, work: 70 },
  factory: { from: 4, work: 90 },
  lab: { from: 5, work: 90 },
};
// These weapons are too big to make by hand.
const FACTORY_WEAPONS = 4;
const FACTORY_RATE = 0.16;

// Aircraft reach lands that are not next door: how many steps, by epoch.
const BIPLANES = 6;
export const NUCLEAR = 8;
const REACH = { 6: 2, 7: 3, 8: 3, 9: 99 };

const COLUMNS = 4;
const ROWS = 4;
const START_MEN = 33;
const RIVAL_MEN = 26;
const MAX_MEN = 90;
const BREED = 0.03;
const MARCH_SECONDS = 2.2;
const SETTLERS = 6;

const DESIGN_COST = 125;
const DESIGNS_PER_EPOCH = 2;
const START_MINERALS = 25;
const MINE_RATE = 0.16;
// What is picked up from the surface of every land.
const SURFACE_RATE = 0.22;

const HIT = 0.1;
const CIVILIAN_HIT = 0.045;
const TOWER_HIT = 0.035;
const EPOCH_POWER = 1.45;
// After this long, attackers get stronger, so that no war lasts forever.
const LONG_WAR = 420;
const LONG_WAR_DOUBLES = 240;

export const NUKE_COST = 80;
const NUKE_SECONDS = 4;
const NUKE_EVERY = 40;
const ALLIANCE_SECONDS = 90;
const OFFER_EVERY = 15;
// Now and then a rival offers an alliance himself, and waits for an answer.
const OFFER_CHANCE = 0.012;
const OFFER_SECONDS = 15;
// Running low: this much of the ore is left.
const LOW = 0.2;
// A factory reports once it has armed so many men.
const BATCH = 8;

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
const TARGET_SECONDS = 300;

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

function nothingBuilt() {
  return { mine: 0, factory: 0, lab: 0 };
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

// Takes away the weapons of so many men, the oldest ones first.
function withoutOldest(arms, count) {
  const rest = { ...arms };
  let left = count;
  listArms(arms)
    .reverse()
    .forEach(([level, men]) => {
      const taken = Math.min(men, left);
      left -= taken;
      rest[level] = men - taken;
      if (rest[level] <= 0.001) {
        delete rest[level];
      }
    });
  return rest;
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

    const rivals = Math.min(1 + Math.floor((island + 1) / 4), 3);
    const epoch = epochOf(island);
    this.startEpoch = epoch;
    this.lastEpoch = Math.min(epoch + EPOCHS_AHEAD, LAST_EPOCH);
    const others = LEADERS.map((_, id) => id).filter((id) => id !== leader);
    this.players = Array.from({ length: rivals + 1 }, (_, id) => ({
      id,
      leader:
        id === PLAYER
          ? leader
          : others.splice(Math.floor(this.random() * others.length), 1)[0],
      epoch,
      // The epochs whose weapon was designed on this island, and the latest
      // epoch for which the other things were. Everyone starts with nothing.
      weapons: [],
      get weapon() {
        return this.weapons.at(-1) ?? -1;
      },
      defence: -1,
      shield: -1,
      project: "weapon",
      progress: { weapon: 0, defence: 0, shield: 0 },
      minerals: START_MINERALS + epoch * 5,
      ally: null,
      allyUntil: 0,
      offerFrom: 0,
      // Until when his own offer to the player stands.
      offersUntil: 0,
      nukeFrom: 0,
      // Minerals kept back for a missile.
      reserve: 0,
      // Rivals work slower than the player at first, and faster later on.
      pace: id === PLAYER ? 1 : Math.min(0.62 + island * 0.02, 1.1),
      thinkIn: 2 + this.random() * 2,
    }));
    this.players.slice(1).forEach((rival) => this.chooseProject(rival));

    this.sectors = this.makeIsland(Math.min(4 + island, COLUMNS * ROWS));
    this.placePlayers();
  }

  get won() {
    return this.players.every(({ id }) => id === PLAYER || !this.isAlive(id));
  }

  get lost() {
    return !this.isAlive(PLAYER);
  }

  // --- setting up ---

  makeIsland(size) {
    const cells = [];
    for (let row = 0; row < ROWS; row++) {
      for (let column = 0; column < COLUMNS; column++) {
        cells.push({ column, row });
      }
    }

    const adjacent = (a, b) => this.distance(a, b) === 1;
    const chosen = [cells[Math.floor(this.random() * cells.length)]];
    while (chosen.length < size) {
      const shore = cells.filter(
        (cell) =>
          !chosen.includes(cell) &&
          chosen.some((other) => adjacent(cell, other))
      );
      chosen.push(shore[Math.floor(this.random() * shore.length)]);
    }

    const sectors = chosen.map((cell, id) => ({
      ...cell,
      id,
      owner: null,
      idle: 0,
      research: 0,
      mine: 0,
      make: 0,
      build: 0,
      army: 0,
      // How far each building is finished, from 0 to 1.
      built: nothingBuilt(),
      // Which weapons the soldiers carry.
      arms: {},
      tower: 0,
      deposit: Math.round(250 + this.random() * 300),
      produced: 0,
      sieges: [],
    }));
    sectors.forEach((sector) => {
      sector.ore = sector.deposit;
      sector.neighbours = sectors.filter((other) => adjacent(sector, other));
    });
    return sectors;
  }

  placePlayers() {
    const homes = [
      this.sectors[Math.floor(this.random() * this.sectors.length)],
    ];

    while (homes.length < this.players.length) {
      const free = this.sectors.filter((sector) => !homes.includes(sector));
      const nearest = (sector) =>
        Math.min(...homes.map((home) => this.distance(home, sector)));
      homes.push(free.reduce((a, b) => (nearest(b) > nearest(a) ? b : a)));
    }

    homes.forEach((home, id) => {
      home.owner = id;
      home.idle = id === PLAYER ? this.startMen : RIVAL_MEN;
      home.tower = 20;
    });
  }

  // --- what can be asked ---

  owned(id) {
    return this.sectors.filter(({ owner }) => owner === id);
  }

  // The player may choose where to land, as long as nobody else lives there,
  // and with how many men.
  land(sector, men = this.startMen) {
    const [home] = this.owned(PLAYER);
    if (sector.owner !== null && sector !== home) {
      return false;
    }
    const { tower } = home;
    Object.assign(home, { owner: null, idle: 0, tower: 0 });
    Object.assign(sector, { owner: PLAYER, idle: men, tower });
    return true;
  }

  men(sector) {
    return sector.army + this.workers(sector);
  }

  workers({ idle, research, mine, make, build }) {
    return idle + research + mine + make + build;
  }

  // How strong one man is with a weapon, or a design, of an epoch. Without any
  // he is a little weaker than with the first ones of this island.
  mightOf(level) {
    return might(Math.max(level, this.startEpoch - 1));
  }

  // The strength of an army: so many men, some of them with weapons.
  strength(men, arms) {
    return listArms(arms).reduce(
      (sum, [level, armed]) =>
        sum + armed * (this.mightOf(level) - this.mightOf(-1)),
      men * this.mightOf(-1)
    );
  }

  // Defenders use whichever is better: the weapons that they were given or
  // the ones that were designed to defend the tower.
  guard({ owner, army, arms }) {
    const own = army > 0 ? this.strength(army, arms) / army : 0;
    return Math.max(own, this.mightOf(this.players[owner].defence));
  }

  maxTower({ owner }) {
    const shield = this.players[owner]?.shield ?? -1;
    return 45 + 10 * (Math.max(shield, this.startEpoch - 1) + 1);
  }

  designCost(player) {
    return DESIGN_COST * 1.3 ** (player.epoch - this.startEpoch);
  }

  hasDesigned(player, kind) {
    return player[kind] >= player.epoch;
  }

  has(sector, building) {
    return sector.built[building] >= 1;
  }

  // What the builders in this land put up next, if anything.
  nextBuilding(sector) {
    const { epoch } = this.players[sector.owner];
    return Object.keys(BUILDINGS).find(
      (name) => epoch >= BUILDINGS[name].from && !this.has(sector, name)
    );
  }

  canDo(sector, job) {
    const needed = { mine: "mine", make: "factory" }[job];
    return !needed || this.has(sector, needed);
  }

  // Later designs are only made in a laboratory.
  canDesignIn(sector) {
    const { epoch } = this.players[sector.owner];
    return epoch < BUILDINGS.lab.from || this.has(sector, "lab");
  }

  // The latest weapon that this land can give its army, or -1 for none.
  weaponIn(sector) {
    const { weapons } = this.players[sector.owner];
    return (
      weapons.findLast(
        (level) => level < FACTORY_WEAPONS || this.has(sector, "factory")
      ) ?? -1
    );
  }

  distance(a, b) {
    return Math.abs(a.column - b.column) + Math.abs(a.row - b.row);
  }

  // How far the army of this land can go. Aircraft take everyone along if at
  // least half of the men have them.
  reach({ army, arms }) {
    let flying = 0;
    const [level] =
      listArms(arms).find(([epoch, men]) => {
        flying += epoch >= BIPLANES ? men : 0;
        return flying > 0 && flying >= army / 2;
      }) ?? [];
    return REACH[level] ?? 1;
  }

  areAllies(a, b) {
    return a !== null && b !== null && a !== b && this.players[a].ally === b;
  }

  canSend(sector, target) {
    return (
      sector !== target &&
      sector.army >= 1 &&
      !this.areAllies(sector.owner, target.owner) &&
      (sector.neighbours.includes(target) ||
        this.distance(sector, target) <= this.reach(sector))
    );
  }

  canLaunch(player) {
    return (
      player.weapons.includes(NUCLEAR) &&
      player.minerals >= NUKE_COST &&
      this.time >= player.nukeFrom &&
      this.owned(player.id).some((sector) => this.has(sector, "factory"))
    );
  }

  canStrike(player, target) {
    return (
      target.owner !== null &&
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
  assign(sector, job, count) {
    if (count > 0 && !this.canDo(sector, job)) {
      return 0;
    }
    const moved =
      count > 0
        ? Math.min(count, Math.floor(sector.idle))
        : -Math.min(-count, sector[job]);
    if (job === "army" && moved < 0) {
      // Those without a weapon leave first, then those with the oldest ones.
      const unarmed = sector.army - armedMen(sector.arms);
      sector.arms = withoutOldest(sector.arms, Math.max(-moved - unarmed, 0));
    }
    sector.idle -= moved;
    sector[job] += moved;
    return moved;
  }

  // The work is done, so the player's men wait for new orders. Rivals give their
  // own men something else to do.
  rest(sector, job) {
    this.assign(sector, job, -sector[job]);
  }

  design(player, kind) {
    if (this.hasDesigned(player, kind)) {
      return false;
    }
    player.project = kind;
    return true;
  }

  send(sector, target) {
    if (!this.canSend(sector, target)) {
      return false;
    }
    this.marches.push({
      owner: sector.owner,
      men: sector.army,
      arms: sector.arms,
      flying: !sector.neighbours.includes(target),
      from: sector,
      to: target,
      progress: 0,
    });
    sector.army = 0;
    sector.arms = {};
    return true;
  }

  launch(player, from, target) {
    if (!this.canLaunch(player) || !this.canStrike(player, target)) {
      return false;
    }
    player.minerals -= NUKE_COST;
    player.nukeFrom = this.time + NUKE_EVERY;
    this.missiles.push({ owner: player.id, from, to: target, progress: 0 });
    if (target.owner === PLAYER) {
      this.onEvent("incoming");
    }
    return true;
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
      a.allyUntil = this.time + ALLIANCE_SECONDS;
    });
    this.onEvent("allied", { rival: other.id });

    // Allies stop fighting: the besiegers go home.
    this.sectors.forEach((sector) => {
      sector.sieges = sector.sieges.filter((siege) => {
        if (!this.areAllies(siege.owner, sector.owner)) {
          return true;
        }
        this.goHome(siege);
        return false;
      });
    });
    return true;
  }

  goHome({ owner, men, arms }) {
    const [home] = this.owned(owner);
    if (home) {
      home.army += men;
      home.arms = addArms(home.arms, arms);
    }
  }

  // --- time ---

  step(dt) {
    this.time += dt;
    this.sectors.forEach((sector) => this.stepSector(sector, dt));
    this.players.forEach((player) => this.stepPlayer(player));
    this.stepMarches(dt);
    this.stepMissiles(dt);
    this.sectors.forEach((sector) => this.stepSieges(sector, dt));

    this.players.slice(1).forEach((rival) => {
      rival.thinkIn -= dt;
      if (rival.thinkIn <= 0) {
        rival.thinkIn = 1.2 / rival.pace;
        this.think(rival);
      }
    });
  }

  stepSector(sector, dt) {
    if (sector.owner === null) {
      return;
    }
    const player = this.players[sector.owner];

    // Only idle men breed, so putting everyone to work stops growth.
    if (this.men(sector) < MAX_MEN) {
      sector.idle += (sector.idle * BREED + 0.12) * player.pace * dt;
    }
    this.construct(sector, player, dt);

    const dug = Math.min(
      sector.deposit,
      sector.mine * MINE_RATE * player.pace * dt
    );
    if (dug > 0) {
      const low = sector.ore * LOW;
      const wasLow = sector.deposit <= low;
      sector.deposit -= dug;
      if (sector.owner === PLAYER) {
        if (sector.deposit <= 0) {
          this.rest(sector, "mine");
          this.onEvent("exhausted");
        } else if (!wasLow && sector.deposit <= low) {
          this.onEvent("low");
        }
      }
    }
    player.minerals += dug + SURFACE_RATE * player.pace * dt;

    this.arm(sector, player, dt);
    if (!this.hasDesigned(player, player.project) && this.canDesignIn(sector)) {
      player.progress[player.project] += sector.research * player.pace * dt;
    }
  }

  // Builders put up new buildings first. If there are none, or in a siege, they
  // repair the tower.
  construct(sector, player, dt) {
    const name = sector.sieges.length ? null : this.nextBuilding(sector);
    if (name) {
      sector.built[name] = Math.min(
        1,
        sector.built[name] +
          (sector.build * player.pace * dt) / BUILDINGS[name].work
      );
      if (this.has(sector, name) && sector.owner === PLAYER) {
        this.rest(sector, "build");
        this.onEvent(name);
      }
    } else if (sector.tower < this.maxTower(sector)) {
      sector.tower = Math.min(
        this.maxTower(sector),
        sector.tower + sector.build * 0.12 * dt
      );
      // In a siege the next hit is on its way.
      if (
        sector.tower >= this.maxTower(sector) &&
        !sector.sieges.length &&
        sector.owner === PLAYER
      ) {
        this.rest(sector, "build");
      }
    }
  }

  // Minerals turn into weapons of the latest design, for one man after another.
  // Men make the simple ones themselves, and a factory makes the others.
  arm(sector, player, dt) {
    const level = this.weaponIn(sector);
    if (level < 0) {
      return;
    }
    const upToDate = listArms(sector.arms)
      .filter(([epoch]) => epoch >= level)
      .reduce((sum, [, men]) => sum + men, 0);
    const missing = sector.army - upToDate;
    if (missing <= 0.001) {
      return;
    }
    const price = 1 + level * 0.35;
    const speed =
      level < FACTORY_WEAPONS
        ? sector.army * 0.3 + 1
        : sector.make * FACTORY_RATE * player.pace;
    const made = Math.min(
      missing,
      speed * dt,
      Math.max(player.minerals - player.reserve, 0) / price
    );
    if (made <= 0) {
      return;
    }
    const unarmed = sector.army - armedMen(sector.arms);
    sector.arms = addArms(
      withoutOldest(sector.arms, Math.max(made - unarmed, 0)),
      { [level]: made }
    );
    player.minerals -= made * price;

    if (level >= FACTORY_WEAPONS && sector.owner === PLAYER) {
      sector.produced += made;
      if (missing - made <= 0.001 && sector.produced >= BATCH) {
        sector.produced = 0;
        this.onEvent("produced");
      }
    }
  }

  stepPlayer(player) {
    const { project, epoch } = player;
    if (
      !this.hasDesigned(player, project) &&
      player.progress[project] >= this.designCost(player)
    ) {
      if (project === "weapon") {
        player.weapons.push(epoch);
      } else {
        player[project] = epoch;
      }
      this.finishDesign(player, project);
    }

    if (
      player.ally !== null &&
      (this.time >= player.allyUntil ||
        this.players.filter(({ id }) => this.isAlive(id)).length <= 2)
    ) {
      const ally = this.players[player.ally];
      player.ally = null;
      ally.ally = null;
      if (player.id === PLAYER || ally.id === PLAYER) {
        this.onEvent("broken");
      }
    }
  }

  // Two designs are enough to reach the next epoch, so which two matters.
  finishDesign(player, kind) {
    const done = DESIGNS.filter((other) => this.hasDesigned(player, other));
    const isPlayer = player.id === PLAYER;
    if (isPlayer) {
      this.points += POINTS.design;
    }

    if (done.length >= DESIGNS_PER_EPOCH && player.epoch < this.lastEpoch) {
      player.epoch += 1;
      player.progress = { weapon: 0, defence: 0, shield: 0 };
      if (isPlayer) {
        this.points += POINTS.epoch;
        this.onEvent("epoch");
      } else if (player.epoch > this.players[PLAYER].epoch) {
        this.onEvent("behind");
      }
    } else if (isPlayer) {
      this.onEvent(kind);
    }

    if (isPlayer) {
      const next = DESIGNS.find((other) => !this.hasDesigned(player, other));
      player.project = next ?? player.project;
    } else {
      this.chooseProject(player);
    }
  }

  stepMarches(dt) {
    const arrived = [];
    this.marches = this.marches.filter((march) => {
      march.progress += dt / MARCH_SECONDS;
      if (march.progress >= 1) {
        arrived.push(march);
        return false;
      }
      return true;
    });
    arrived.forEach((march) => this.arrive(march));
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

  // Everyone in the land dies, unless its tribe has the deterrent.
  explode({ owner, to }) {
    if (to.owner === null) {
      return;
    }
    const victim = to.owner;
    if (this.players[victim].defence >= NUCLEAR) {
      if (victim === PLAYER || owner === PLAYER) {
        this.onEvent("deterred");
      }
      return;
    }
    if (owner === PLAYER) {
      this.points += Math.round(this.men(to)) * POINTS.kill;
    }
    to.struckAt = this.time;
    to.sieges = [];
    Object.assign(to, {
      owner: null,
      idle: 0,
      research: 0,
      mine: 0,
      make: 0,
      build: 0,
      army: 0,
      arms: {},
      tower: 0,
      built: nothingBuilt(),
    });
    this.onEvent(victim === PLAYER ? "nuked" : "struck");
  }

  arrive(march) {
    const { owner, men, arms, to } = march;
    if (to.owner === owner) {
      to.army += men;
      to.arms = addArms(to.arms, arms);
    } else if (this.areAllies(owner, to.owner)) {
      this.goHome(march);
    } else if (to.owner === null) {
      this.take(to, owner, men, arms);
      if (owner === PLAYER) {
        this.points += POINTS.settle;
        this.onEvent("settled");
      }
    } else {
      const siege = to.sieges.find((other) => other.owner === owner);
      if (siege) {
        siege.men += men;
        siege.arms = addArms(siege.arms, arms);
      } else {
        to.sieges.push({ owner, men, arms });
      }
      if (to.owner === PLAYER) {
        this.onEvent("attacked", { rival: owner });
      }
    }
  }

  // Settlers move into their new tower. Conquerors with weapons stand guard.
  take(sector, owner, men, arms) {
    const kept = sector.owner === null ? {} : arms;
    const army = Math.min(armedMen(kept), men);
    Object.assign(sector, {
      owner,
      idle: men - army,
      research: 0,
      mine: 0,
      make: 0,
      build: 0,
      built: nothingBuilt(),
      army,
      arms: kept,
      tower: 8,
    });
  }

  stepSieges(sector, dt) {
    for (const siege of [...sector.sieges]) {
      if (siege.owner === sector.owner) {
        // The besiegers' side already took this sector: join them.
        sector.army += siege.men;
        sector.arms = addArms(sector.arms, siege.arms);
        siege.men = 0;
        continue;
      }

      const defender = sector.owner;
      const power = this.strength(siege.men, siege.arms);
      const skill = power / siege.men;
      const fury = 1 + Math.max(this.time - LONG_WAR, 0) / LONG_WAR_DOUBLES;
      const attack = power * HIT * fury * dt;
      const defence = (this.resistance(sector) * dt) / skill;

      const towerBefore = sector.tower / this.maxTower(sector);
      const killedDefenders = this.hurt(
        sector,
        attack,
        armedMen(siege.arms) / siege.men
      );
      const killedAttackers = Math.min(siege.men, defence);
      siege.arms = shareOfArms(siege.arms, 1 - killedAttackers / siege.men);
      siege.men -= killedAttackers;

      if (siege.owner === PLAYER) {
        this.points += killedDefenders * POINTS.kill;
      } else if (defender === PLAYER) {
        this.points += killedAttackers * POINTS.kill;
      }

      if (defender === PLAYER) {
        const tower = sector.tower / this.maxTower(sector);
        if (siege.men <= 0.5) {
          this.onEvent("repelled");
        } else if (towerBefore >= 0.25 && tower < 0.25) {
          this.onEvent("crumbling");
        }
      }

      if (siege.men > 0.5 && this.men(sector) < 0.5) {
        const building = Object.keys(BUILDINGS).findLast((name) =>
          this.has(sector, name)
        );
        this.take(sector, siege.owner, siege.men, siege.arms);
        siege.men = 0;
        if (siege.owner === PLAYER) {
          this.points += POINTS.capture;
          this.onEvent("captured", { rival: defender });
        } else if (defender === PLAYER) {
          this.onEvent("lost", { rival: siege.owner, building });
        }
      }
    }
    sector.sieges = sector.sieges.filter(({ men }) => men > 0.5);
  }

  // How hard a land hits back.
  resistance(sector) {
    const { defence } = this.players[sector.owner];
    return (
      sector.army * this.guard(sector) * HIT +
      (this.workers(sector) * CIVILIAN_HIT * this.mightOf(defence)) /
        EPOCH_POWER +
      sector.tower * TOWER_HIT * this.mightOf(defence)
    );
  }

  // The tower takes half of the damage while it stands, but pebbles don't hurt
  // it: armed is the share of the attackers with real weapons. Soldiers fall
  // before workers. Returns how many men were lost.
  hurt(sector, damage, armed) {
    const { defence, shield } = this.players[sector.owner];
    const wall = this.mightOf(shield);
    const onTower = Math.min(sector.tower, (damage * armed) / 2 / wall);
    sector.tower -= onTower;

    let left = damage - onTower * wall;
    let killed = 0;
    ["army", "idle", "build", "make", "mine", "research"].forEach((job) => {
      const toughness =
        job === "army"
          ? this.guard(sector)
          : this.mightOf(defence) / EPOCH_POWER;
      const lost = Math.min(sector[job], left / toughness);
      if (job === "army" && lost > 0) {
        sector.arms = shareOfArms(sector.arms, 1 - lost / sector.army);
      }
      sector[job] -= lost;
      left -= lost * toughness;
      killed += lost;
    });
    return killed;
  }

  islandBonus() {
    const saved = Math.max(0, TARGET_SECONDS - this.time);
    return Math.round(
      POINTS.firstIsland +
        (this.island - 1) * POINTS.nextIslands +
        saved * POINTS.secondSaved
    );
  }

  // --- rivals ---

  think(rival) {
    this.owned(rival.id).forEach((sector) => {
      if (sector.sieges.length) {
        // Everyone defends.
        JOBS.slice(0, -1).forEach((job) => this.assign(sector, job, -99));
        this.assign(sector, "army", 99);
        return;
      }

      this.giveJobs(rival, sector);
      this.march(rival, sector);
    });
    this.useMissile(rival);
    this.considerOffer(rival);
  }

  chooseProject(rival) {
    const open = DESIGNS.filter((kind) => !this.hasDesigned(rival, kind));
    const { first } = LEADERS[rival.leader];
    // The nuclear epoch is a race for the missile and the deterrent.
    const wanted = rival.epoch === NUCLEAR ? "weapon" : first;
    if (open.length) {
      rival.project =
        open.includes(wanted) && this.random() < 0.7
          ? wanted
          : open[Math.floor(this.random() * open.length)];
    }
  }

  giveJobs(rival, sector) {
    const men = this.men(sector);
    if (sector.idle < 10) {
      return;
    }
    const character = LEADERS[rival.leader];
    // Rivals become more warlike as time passes, so no island lasts forever.
    const war = Math.min((0.22 + this.time / 500) * character.war, 0.6);
    const short = rival.minerals < 30 + rival.epoch * 8;
    const building = this.nextBuilding(sector);
    const damaged = sector.tower < this.maxTower(sector);
    const designing =
      this.canDesignIn(sector) &&
      DESIGNS.some((kind) => !this.hasDesigned(rival, kind));
    const wanted = {
      research: designing ? men * 0.26 : 0,
      mine:
        short && this.has(sector, "mine") && sector.deposit > 0
          ? men * 0.13 * character.mine
          : 0,
      make: this.weaponIn(sector) >= FACTORY_WEAPONS ? men * 0.12 : 0,
      build: building ? men * 0.18 : damaged ? men * 0.08 : 0,
      army: men * war,
    };
    JOBS.forEach((job) => {
      const missing = Math.round(wanted[job] - sector[job]);
      if (missing && (job !== "army" || missing > 0)) {
        this.assign(sector, job, Math.min(missing, 4));
      }
    });
  }

  march(rival, sector) {
    const empty = sector.neighbours.find(
      (other) =>
        other.owner === null &&
        !this.marches.some(
          ({ owner, to }) => owner === rival.id && to === other
        )
    );
    if (empty) {
      if (sector.army >= SETTLERS) {
        this.send(sector, empty);
      }
      return;
    }

    const enemies = this.sectors
      .filter(
        (other) =>
          other.owner !== null &&
          other.owner !== rival.id &&
          this.canSend(sector, other)
      )
      .sort((a, b) => this.resistance(a) - this.resistance(b));

    if (enemies.length) {
      const force = this.strength(sector.army, sector.arms) * HIT;
      const boldness = 1.6 - Math.min(this.time / 300, 1.1);
      if (sector.army >= 12 && force > this.resistance(enemies[0]) * boldness) {
        this.send(sector, enemies[0]);
      }
    } else if (sector.army >= 12) {
      // Nothing to fight here: move towards the nearest border.
      const next = this.stepToBorder(sector, rival.id);
      if (next) {
        this.send(sector, next);
      }
    }
  }

  useMissile(rival) {
    const [target] = this.sectors
      .filter(
        (sector) =>
          this.canStrike(rival, sector) &&
          this.players[sector.owner].defence < NUCLEAR
      )
      .sort((a, b) => this.men(b) - this.men(a));
    const ready =
      rival.weapons.includes(NUCLEAR) && this.time >= rival.nukeFrom;
    rival.reserve = ready && target ? NUKE_COST : 0;
    const [home] = this.owned(rival.id);
    if (target && home && this.canLaunch(rival)) {
      this.launch(rival, home, target);
    }
  }

  stepToBorder(start, owner) {
    const seen = new Set([start]);
    let paths = start.neighbours.map((sector) => ({ sector, first: sector }));
    while (paths.length) {
      const next = [];
      for (const { sector, first } of paths) {
        if (sector.owner !== owner) {
          return first;
        }
        if (!seen.has(sector)) {
          seen.add(sector);
          sector.neighbours.forEach((other) =>
            next.push({ sector: other, first })
          );
        }
      }
      paths = next;
    }
    return null;
  }
}
