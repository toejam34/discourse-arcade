// The rules of Turbo Epochs, without anything about the screen. The player
// and the rivals act through the same methods: assign() and send().
export const PLAYER = 0;
export const JOBS = ["research", "build", "army"];
export const LAST_EPOCH = 9;

const COLUMNS = 4;
const ROWS = 3;
const START_MEN = 20;
const MAX_MEN = 90;
const BREED = 0.03;
const MARCH_SECONDS = 2.2;
const SETTLERS = 6;

const HIT = 0.1;
const CIVILIAN_HIT = 0.03;
const TOWER_HIT = 0.035;
const EPOCH_POWER = 1.45;

const POINTS = {
  epoch: 250,
  settle: 100,
  capture: 500,
  kill: 5,
  island: 2_000,
  secondSaved: 10,
};
const TARGET_SECONDS = 300;

export default class World {
  constructor({ island, random, onEvent }) {
    this.island = island;
    this.random = random;
    this.onEvent = onEvent;
    this.time = 0;
    this.points = 0;
    this.marches = [];

    const rivals = Math.min(1 + Math.floor(island / 2), 3);
    const epoch = Math.min(island - 1, 6);
    this.players = Array.from({ length: rivals + 1 }, (_, id) => ({
      id,
      epoch,
      startEpoch: epoch,
      research: 0,
      // Rivals work slower than the player at first, and faster later on.
      pace: id === PLAYER ? 1 : Math.min(0.58 + island * 0.08, 1.3),
      thinkIn: 2 + this.random() * 2,
    }));

    this.sectors = this.makeIsland(Math.min(5 + island, 11));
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

    const adjacent = (a, b) =>
      Math.abs(a.column - b.column) + Math.abs(a.row - b.row) === 1;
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
      build: 0,
      army: 0,
      tower: 0,
      sieges: [],
    }));
    sectors.forEach((sector) => {
      sector.neighbours = sectors.filter((other) => adjacent(sector, other));
    });
    return sectors;
  }

  placePlayers() {
    const homes = [
      this.sectors[Math.floor(this.random() * this.sectors.length)],
    ];
    const away = (a, b) =>
      Math.abs(a.column - b.column) + Math.abs(a.row - b.row);

    while (homes.length < this.players.length) {
      const free = this.sectors.filter((sector) => !homes.includes(sector));
      const nearest = (sector) =>
        Math.min(...homes.map((home) => away(home, sector)));
      homes.push(free.reduce((a, b) => (nearest(b) > nearest(a) ? b : a)));
    }

    homes.forEach((home, id) => {
      home.owner = id;
      home.idle = START_MEN;
      home.tower = 20;
    });
  }

  // --- what can be asked ---

  owned(id) {
    return this.sectors.filter(({ owner }) => owner === id);
  }

  men(sector) {
    return sector.idle + sector.research + sector.build + sector.army;
  }

  maxTower(sector) {
    return 40 + 8 * (this.players[sector.owner]?.epoch ?? 0);
  }

  researchCost(player) {
    return 260 * 1.35 ** (player.epoch - player.startEpoch);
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
    const moved =
      count > 0
        ? Math.min(count, Math.floor(sector.idle))
        : -Math.min(-count, sector[job]);
    sector.idle -= moved;
    sector[job] += moved;
    return moved;
  }

  send(sector, target) {
    if (sector.army < 1 || !sector.neighbours.includes(target)) {
      return false;
    }
    this.marches.push({
      owner: sector.owner,
      men: sector.army,
      from: sector,
      to: target,
      progress: 0,
    });
    sector.army = 0;
    return true;
  }

  // --- time ---

  step(dt) {
    this.time += dt;
    this.sectors.forEach((sector) => this.stepSector(sector, dt));
    this.players.forEach((player) => this.stepResearch(player));
    this.stepMarches(dt);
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
    if (sector.tower < this.maxTower(sector)) {
      sector.tower = Math.min(
        this.maxTower(sector),
        sector.tower + sector.build * 0.12 * dt
      );
    }
    if (player.epoch < LAST_EPOCH) {
      player.research += sector.research * player.pace * dt;
    }
  }

  stepResearch(player) {
    const cost = this.researchCost(player);
    if (player.epoch < LAST_EPOCH && player.research >= cost) {
      player.research -= cost;
      player.epoch += 1;
      if (player.id === PLAYER) {
        this.points += POINTS.epoch;
        this.onEvent("epoch");
      } else if (player.epoch > this.players[PLAYER].epoch) {
        this.onEvent("behind");
      }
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

  arrive({ owner, men, to }) {
    if (to.owner === owner) {
      to.army += men;
    } else if (to.owner === null) {
      this.take(to, owner, men);
      if (owner === PLAYER) {
        this.points += POINTS.settle;
        this.onEvent("settled");
      }
    } else {
      const siege = to.sieges.find((other) => other.owner === owner);
      if (siege) {
        siege.men += men;
      } else {
        to.sieges.push({ owner, men });
      }
      if (to.owner === PLAYER) {
        this.onEvent("attacked");
      }
    }
  }

  take(sector, owner, men) {
    Object.assign(sector, {
      owner,
      idle: men,
      research: 0,
      build: 0,
      army: 0,
      tower: 8,
    });
  }

  // How hard one side hits the other, given both epochs.
  edge(attacker, defender) {
    return (
      EPOCH_POWER **
      (this.players[attacker].epoch - this.players[defender].epoch)
    );
  }

  stepSieges(sector, dt) {
    for (const siege of [...sector.sieges]) {
      if (siege.owner === sector.owner) {
        // The besiegers' side already took this sector: join them.
        sector.army += siege.men;
        siege.men = 0;
        continue;
      }

      const defender = sector.owner;
      const attack = siege.men * HIT * this.edge(siege.owner, defender) * dt;
      const workers = sector.idle + sector.research + sector.build;
      const defence =
        (sector.army * HIT +
          workers * CIVILIAN_HIT +
          sector.tower * TOWER_HIT) *
        this.edge(defender, siege.owner) *
        dt;

      const towerBefore = sector.tower / this.maxTower(sector);
      const killedDefenders = this.hurt(sector, attack);
      const killedAttackers = Math.min(siege.men, defence);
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
        this.take(sector, siege.owner, siege.men);
        siege.men = 0;
        if (siege.owner === PLAYER) {
          this.points += POINTS.capture;
          this.onEvent("captured");
        } else if (defender === PLAYER) {
          this.onEvent("lost");
        }
      }
    }
    sector.sieges = sector.sieges.filter(({ men }) => men > 0.5);
  }

  // The tower takes half of the damage while it stands. Soldiers fall before
  // workers. Returns how many men were lost.
  hurt(sector, damage) {
    const onTower = Math.min(sector.tower, damage / 2);
    sector.tower -= onTower;

    let left = damage - onTower;
    ["army", "idle", "build", "research"].forEach((job) => {
      const lost = Math.min(sector[job], left);
      sector[job] -= lost;
      left -= lost;
    });
    return damage - onTower - left;
  }

  islandBonus() {
    const saved = Math.max(0, TARGET_SECONDS - this.time);
    return Math.round(
      POINTS.island * Math.min(this.island, 10) + saved * POINTS.secondSaved
    );
  }

  // --- rivals ---

  think(rival) {
    this.owned(rival.id).forEach((sector) => {
      if (sector.sieges.length) {
        // Everyone defends.
        JOBS.slice(0, 2).forEach((job) => this.assign(sector, job, -99));
        this.assign(sector, "army", 99);
        return;
      }

      this.giveJobs(rival, sector);
      this.march(rival, sector);
    });
  }

  giveJobs(rival, sector) {
    const men = this.men(sector);
    if (sector.idle < 10) {
      return;
    }
    // Rivals become more warlike as time passes, so no island lasts forever.
    const war = Math.min(0.25 + this.time / 500, 0.6);
    const wanted = {
      research: rival.epoch < LAST_EPOCH ? men * 0.28 : 0,
      build: sector.tower < this.maxTower(sector) ? men * 0.1 : 0,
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

    const strength = (other) =>
      (other.army * HIT +
        (this.men(other) - other.army) * CIVILIAN_HIT +
        other.tower * TOWER_HIT) *
      this.edge(other.owner, rival.id);
    const enemies = sector.neighbours
      .filter(({ owner }) => owner !== null && owner !== rival.id)
      .sort((a, b) => strength(a) - strength(b));

    if (enemies.length) {
      const force = sector.army * HIT;
      const boldness = 1.6 - Math.min(this.time / 300, 1.1);
      if (sector.army >= 12 && force > strength(enemies[0]) * boldness) {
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
