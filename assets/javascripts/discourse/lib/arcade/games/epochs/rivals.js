import {
  CREW,
  DESIGNS,
  LEADERS,
  listArms,
  NUCLEAR,
  SETTLERS,
} from "./world.js";

// How a rival plays. He sees and does nothing that the player can't.
export function think(world, rival) {
  world.owned(rival.id).forEach((sector) => {
    if (world.isBesieged(sector)) {
      callToArms(world, sector);
      return;
    }
    giveJobs(world, rival, sector);
    if (sector.tower < world.maxHealth(sector) * 0.7) {
      world.repair(sector);
    }
    march(world, rival, sector);
  });
  world.sectors.forEach((sector) => leadArmy(world, rival, sector));
  useMissile(world, rival);
  world.considerOffer(rival);
}

// Everyone defends.
function callToArms(world, sector) {
  ["research", "make", "build"].forEach((job) =>
    world.assign(sector, job, -Infinity)
  );
  Object.keys(sector.miners).forEach((name) =>
    world.assignMiners(sector, name, -Infinity)
  );
  fillTurrets(world, sector, world.room(sector));
  recruit(world, sector, sector.idle * 0.7);
  if (sector.tower < world.maxHealth(sector) * 0.5) {
    world.repair(sector);
  }
}

function giveJobs(world, rival, sector) {
  const men = world.men(sector);
  const character = LEADERS[rival.leader];
  // Rivals become more warlike as time passes, so no island lasts forever.
  const war = Math.min((0.2 + world.time / 600) * character.war, 0.6);
  if (sector.idle > 8) {
    recruit(world, sector, Math.min(men * war - sector.army, 5));
  }
  if (world.finale) {
    return;
  }

  thinkAgain(world, sector);
  const make = chooseProduct(world, sector);
  const wanted = {
    research: sector.project ? men * 0.26 : 0,
    build: world.nextBuilding(sector) ? men * 0.18 : 0,
    make: make ? men * 0.14 : 0,
  };
  Object.entries(wanted).forEach(([job, count]) => {
    const missing = Math.round(count - sector[job]);
    if (missing < 0 || sector.idle > 8) {
      world.assign(sector, job, Math.min(missing, 4));
    }
  });
  mine(world, sector, men * 0.16 * character.mine);
  if (sector.epoch > world.startEpoch) {
    fillTurrets(world, sector, 2 + sector.epoch - world.startEpoch);
  }
}

// Bins what can't be made any more because something has run out.
function thinkAgain(world, sector) {
  const spent = DESIGNS.map((kind) => ({
    kind,
    level: Math.max(...sector.designs[kind]),
  })).find(
    ({ kind, level }) =>
      level >= world.startEpoch && world.lacks(sector, kind, level)
  );
  if (spent) {
    world.bin(sector, spent.kind, spent.level);
  }
}

// Digs for whatever there is the least of.
function mine(world, sector, wanted) {
  const open = Object.keys(sector.elements)
    .filter((name) => world.canMine(sector, name))
    .sort((a, b) => sector.elements[a].stock - sector.elements[b].stock);
  open.forEach((name, index) => {
    const enough = sector.elements[name].stock > 60;
    const share = enough
      ? 0
      : index < 2
        ? wanted / Math.min(open.length, 2)
        : 0;
    const missing = Math.round(share - (sector.miners[name] ?? 0));
    if (missing < 0 || sector.idle > 8) {
      world.assignMiners(sector, name, Math.min(missing, 3));
    }
  });
}

function chooseProduct(world, sector) {
  if (!world.has(sector, "factory")) {
    return null;
  }
  if (sector.product) {
    return sector.product;
  }
  const have = (kind, level) => sector.made[`${kind}-${level}`] ?? 0;
  const enough = { weapon: 8, defence: 3, shield: 2 };
  const wanted = world
    .products(sector)
    .filter(({ kind, level }) => world.canAfford(sector, kind, level))
    .filter(
      ({ kind, level }) =>
        have(kind, level) < (level === NUCLEAR ? 1 : enough[kind])
    )
    .sort(
      (a, b) =>
        b.level +
        (b.kind === "weapon") * 1.5 -
        a.level -
        (a.kind === "weapon") * 1.5
    )[0];
  if (wanted) {
    const { kind, level } = wanted;
    const count = kind === "weapon" && level !== NUCLEAR ? 6 : 1;
    world.order(sector, kind, level, count);
  }
  return wanted;
}

function fillTurrets(world, sector, wanted) {
  const levels = [...sector.designs.defence].reverse();
  let missing = Math.min(wanted, world.room(sector)) - sector.guards.length;
  while (
    missing > 0 &&
    levels.some((level) => world.defend(sector, level, 1))
  ) {
    missing -= 1;
  }
}

// The best weapons first. Whoever is left goes along without one.
function recruit(world, sector, count) {
  let left = Math.floor(Math.min(count, sector.idle - 4));
  if (left <= 0) {
    return;
  }
  [...world.weaponsOf(sector)].reverse().forEach((level) => {
    if (left > 0) {
      left -= world.muster(sector, level, Math.ceil(left / CREW[level]));
    }
  });
  const armed = listArms(sector.arms).length > 0;
  if (left > 0 && (!armed || world.time < 60)) {
    world.muster(sector, -1, left);
  }
}

function march(world, rival, sector) {
  if (sector.army < SETTLERS) {
    return;
  }
  const byDistance = (a, b) =>
    world.distance(sector, a) - world.distance(sector, b);
  const empty = world.sectors
    .filter(
      (other) =>
        other.owner === null &&
        rival.ally === null &&
        world.canSend(sector, other) &&
        !other.sieges.length &&
        !world.marches.some(
          ({ owner, to }) => owner === rival.id && to === other
        )
    )
    .sort(byDistance)[0];
  if (empty && world.distance(sector, empty) <= 2) {
    world.send(sector, empty);
    return;
  }

  // To the rescue of a tower, or after an army that is still out there.
  const force = world.strength(sector.army, sector.arms) * 0.1;
  const [raided] = world.sectors
    .filter(
      (other) =>
        !world.areEnemies(other.owner, rival.id) &&
        other.sieges.some(({ owner }) => world.areEnemies(owner, rival.id)) &&
        world.canSend(sector, other) &&
        force > world.resistance(other, rival.id) * 0.8
    )
    .sort(byDistance);
  if (raided) {
    world.send(sector, raided);
    return;
  }

  // The weakest sector that he can beat, and rather one that is close.
  const boldness = 1.7 - Math.min(world.time / 320, 1.15);
  const [target] = world.sectors
    .filter(
      (other) =>
        world.areEnemies(other.owner, rival.id) && world.canSend(sector, other)
    )
    .map((other) => ({
      other,
      cost:
        world.resistance(other, rival.id) *
        (1 + world.distance(sector, other) * 0.12),
    }))
    .sort((a, b) => a.cost - b.cost);
  if (target && sector.army >= 12 && force > target.cost * boldness) {
    world.send(sector, target.other);
  }
}

// Armies in the field go home when a fight is hopeless, and don't stand about.
function leadArmy(world, rival, sector) {
  const force = world.forceIn(sector, rival.id);
  if (!force || sector.owner === rival.id) {
    return;
  }
  const [home] = world
    .owned(rival.id)
    .filter((own) => world.canSend(sector, own, rival.id))
    .sort((a, b) => world.distance(sector, a) - world.distance(sector, b));
  if (!home) {
    return;
  }
  const own = world.strength(force.men, force.arms) * 0.1;
  const hopeless = world.resistance(sector, rival.id) > own * 3;
  const stuck = !world.isContested(sector) && sector.owner !== null;
  if ((hopeless && world.random() < 0.35) || stuck) {
    world.send(sector, home, rival.id);
  }
}

function useMissile(world, rival) {
  if (!world.canLaunch(rival)) {
    return;
  }
  const [target] = world.sectors
    .filter((sector) => sector.owner !== null && world.canStrike(rival, sector))
    .sort((a, b) => world.men(b) - world.men(a));
  if (target && world.random() < 0.3) {
    world.launch(rival, world.silo(rival), target);
  }
}
