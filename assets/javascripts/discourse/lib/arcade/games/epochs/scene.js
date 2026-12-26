import { FIRE, FIRE_FRAMES } from "../../gallery.js";
import { drawGlow } from "../../glow.js";
import { art, DETAIL, drawFrame, makeCanvas, preload, SHEETS } from "./art.js";
import {
  ATTACK,
  BARE_HANDS,
  DEFEND,
  figure,
  flies,
  MACHINES,
  POSES,
} from "./soldiers.js";
import { listArms, NUCLEAR } from "./world.js";

// The close-up of one land. It only shows what the rules decide: people
// appear, change jobs, march and fall to match the numbers. It therefore uses
// its own randomness and only moves on while it is being drawn.
export const WIDTH = 704;
// Where everything stands on the land.
const TOWER = { x: 365, y: 205 };
const SITES = {
  mine: { x: 165, y: 215 },
  factory: { x: 535, y: 218 },
  lab: { x: 150, y: 375 },
};
// The open field, where people walk and fight.
const FIELD = { left: 235, right: 592, top: 305 };
// People come and go at the edges of the land.
const WEST = 85;
const EAST = 624;
const TERRAINS = ["red", "grass", "snow", "sand"];
const SHAPES = 3;
const MACHINE_SCALE = 0.6;
const FIRE_SCALE = 0.6;
// Where the smoke comes out of the factory, by epoch.
const CHIMNEYS = { 4: [0, -62], 5: [-32, -80], 6: [-32, -80], any: [30, -55] };
const SPEED = 60;
const RISE_SECONDS = 1.8;
const TOWER_HEIGHT = 190;
const SITE_HEIGHT = 120;
const MEN_PER_MACHINE = 10;
const HEAVY_EVERY = 2.6;
const FALLEN_SECONDS = 6;
const EXPLOSION_SECONDS = 0.9;
const CLOUD_SECONDS = 3.2;
const MOST_PUFFS = 220;
// How many figures of each kind fit; larger groups are shown at this size.
const ROOM = { idle: 18, research: 8, mine: 8, make: 8, build: 8, guard: 10 };
// Where the men with defences stand, in front of each building.
const POSTS = {
  tower: [
    [-66, 34],
    [66, 34],
    [-36, 42],
    [38, 42],
  ],
  mine: [
    [-42, 34],
    [46, 30],
  ],
  factory: [
    [-48, 34],
    [48, 34],
    [0, 40],
  ],
  lab: [[46, 32]],
};
const PLACES = { tower: TOWER, ...SITES };

const between = (low, high) => low + Math.random() * (high - low);
const pick = (list) => list[Math.floor(Math.random() * list.length)];

const puffs = new Map();

// A soft round spot, for smoke, fire and dust.
function puff(colour) {
  if (!puffs.has(colour)) {
    const canvas = makeCanvas(32, 32);
    const context = canvas.getContext("2d");
    const shade = context.createRadialGradient(16, 16, 0, 16, 16, 16);
    shade.addColorStop(0, `rgb(${colour} / 100%)`);
    shade.addColorStop(0.45, `rgb(${colour} / 60%)`);
    shade.addColorStop(1, `rgb(${colour} / 0%)`);
    context.fillStyle = shade;
    context.fillRect(0, 0, 32, 32);
    puffs.set(colour, canvas);
  }
  return puffs.get(colour);
}

function landOf(island, id) {
  return `${TERRAINS[(island - 1) % TERRAINS.length]}-${id % SHAPES}`;
}

export function preloadLands(island) {
  preload(Array.from({ length: SHAPES }, (_, id) => landOf(island, id)));
}

const CRATER = [352, 335];
const CRATER_SIZE = 0.85;

export default class Scene {
  // top and bottom: the part of the scene that is in view.
  // play: how to make a sound at a place in the scene.
  constructor({ left, top, bottom, colours, play = () => {} }) {
    this.play = play;
    this.colours = colours;
    this.time = null;
    this.sector = null;
    this.fit({ left, top, bottom });
    // Lands whose tower was attacked. A new tower is low but not damaged.
    this.scorched = new WeakSet();
    preload(["machines", "machines-tint", "pit"]);
    FIRE.preload(["air", "ground"]);
  }

  // If there is a fight here.
  get besieged() {
    return this.world.isContested(this.sector);
  }

  get besiegers() {
    return this.people.filter(({ role }) => role === "siege");
  }

  // What the builders work on: a building, or else the tower.
  get site() {
    const next = this.besieged ? null : this.world.nextBuilding(this.sector);
    return SITES[next] ?? TOWER;
  }

  fit({ left, top, bottom }) {
    this.left = left;
    this.top = top;
    this.bottom = bottom;
    this.floor = Math.min(bottom - 22, 494);
    this.lanes = Math.floor((this.floor - FIELD.top) / 21);
    if (this.sector) {
      this.arrange();
    }
  }

  // --- keeping up with the rules ---

  show(world, sector, time) {
    const dt = Math.min(Math.max(time - (this.time ?? time), 0), 0.1);
    this.time = time;
    const { epoch } = sector;

    if (this.sector !== sector) {
      this.enter(world, sector, epoch);
    } else if (this.owner !== sector.owner) {
      this.changeOwner(sector.owner);
    } else if (sector.owner !== null && this.epoch < epoch) {
      this.celebrate();
    }
    this.epoch = epoch;
    this.world = world;

    world.sectors
      .filter((other) => world.isBesieged(other))
      .forEach((attacked) => this.scorched.add(attacked));
    if (sector.struckAt !== this.struckAt) {
      this.struckAt = sector.struckAt;
      this.cloudFrom = time;
      this.flash = time;
    }
    this.matchPeople();
    this.move(dt);
    this.fight(dt);
    this.stepPuffs(dt);
    this.risen = Math.min(this.risen + dt / RISE_SECONDS, 1);
  }

  enter(world, sector, epoch) {
    this.sector = sector;
    this.owner = sector.owner;
    this.epoch = epoch;
    this.world = world;
    this.people = [];
    this.fallen = [];
    this.shots = [];
    this.puffs = [];
    this.explosions = [];
    this.machines = new Map();
    this.marches = new Set(world.marches);
    this.struckAt = sector.struckAt;
    this.cloudFrom = -99;
    this.flash = -99;
    this.risen = 1;
    this.cheerUntil = 0;
    this.matchPeople();
    this.arrange();
    // Everyone is already in place when the view opens.
    this.people.forEach((man) => {
      const [x, y] = this.goal(man);
      Object.assign(man, { x, y });
    });
  }

  changeOwner(owner) {
    this.people = this.people.filter((man) => {
      if (owner === null && man.role === "siege") {
        return true;
      }
      if (man.owner !== owner) {
        this.fall(man);
        return false;
      }
      man.role = "army";
      man.spot = null;
      return true;
    });
    this.owner = owner;
    if (owner !== null) {
      this.risen = 0.7;
      this.cheerUntil = this.time + 2.5;
    }
  }

  celebrate() {
    this.risen = 0;
    this.cheerUntil = this.time + 3;
    this.flash = this.time;
    for (let i = 0; i < 50; i++) {
      this.addPuff({
        x: TOWER.x + between(-70, 70),
        y: TOWER.y + between(0, 30),
        dx: between(-90, 90),
        dy: between(-240, -60),
        fall: 210,
        life: between(0.8, 2),
        colour: pick(["255 212 0", "255 255 255", "255 150 60"]),
        size: between(5, 9),
        glow: true,
      });
    }
  }

  group(role, owner = this.owner) {
    return this.people.filter(
      (man) => man.role === role && man.owner === owner && !man.leaving
    );
  }

  matchPeople() {
    const { sector } = this;
    this.sendOff();

    const spare = [];
    const missing = [];
    const armyRoom = this.lanes * 4;
    [...Object.keys(ROOM), "army"].forEach((role) => {
      const wanted =
        sector.owner === null
          ? 0
          : Math.min(
              role === "guard"
                ? sector.guards.length
                : Math.ceil(sector[role] - 0.05),
              ROOM[role] ?? armyRoom
            );
      const group = this.group(role);
      spare.push(...group.slice(wanted));
      for (let i = group.length; i < wanted; i++) {
        missing.push(role);
      }
    });

    // First let people change jobs, then add newcomers or remove the fallen.
    missing.forEach((role) => {
      const man = spare.shift();
      if (man) {
        Object.assign(man, { role, spot: null });
      } else {
        this.arrive(role, sector.owner);
      }
    });
    spare.forEach((man) => this.remove(man, this.besieged));

    const besieging = new Map(
      sector.sieges.map(({ owner, men }) => [owner, men])
    );
    this.world.players.forEach(({ id }) => {
      const group = this.group("siege", id);
      const wanted = Math.min(Math.ceil(besieging.get(id) ?? 0), armyRoom);
      group.slice(wanted).forEach((man) => this.remove(man, true));
      for (let i = group.length; i < wanted; i++) {
        this.arrive("siege", id);
      }
    });

    this.handOut(this.group("army"), sector.army, sector.arms);
    const { guards } = sector;
    this.group("guard").forEach((man, index) => (man.weapon = guards[index]));
    sector.sieges.forEach(({ owner, men, arms }) =>
      this.handOut(this.group("siege", owner), men, arms)
    );
  }

  // Gives as many figures each weapon as there are men with it. Whoever already
  // carries the right one keeps it.
  handOut(group, men, arms) {
    if (!group.length) {
      return;
    }
    const wanted = [];
    let sum = 0;
    listArms(arms).forEach(([level, armed]) => {
      sum += armed;
      const until = Math.round((sum / Math.max(men, 0.01)) * group.length);
      while (wanted.length < Math.min(until, group.length)) {
        wanted.push(level);
      }
    });
    while (wanted.length < group.length) {
      wanted.push(-1);
    }
    group
      .filter((man) => {
        const index = wanted.indexOf(man.weapon);
        if (index >= 0) {
          wanted.splice(index, 1);
        }
        return index < 0;
      })
      .forEach((man) => (man.weapon = wanted.shift()));
  }

  arrive(role, owner) {
    // Soldiers and settlers walk in from the edge; children of the tribe come
    // out of the tower.
    const fromAfar = role === "siege" || role === "army" || this.risen < 0.1;
    this.people.push({
      role,
      owner,
      weapon: -1,
      x: fromAfar ? EAST + between(-20, 0) : TOWER.x + between(-6, 6),
      y: fromAfar ? this.row(Math.random()) : TOWER.y + 38,
      spot: null,
      wait: Math.random() * 1.2,
      stride: Math.random() * 8,
      sway: between(-5, 5),
      pose: "stand",
      poseFor: 0,
      flip: fromAfar,
    });
  }

  remove(man, killed) {
    if (killed) {
      // Anyone in the group may fall; the last man takes over the place.
      const victim = pick(this.group(man.role, man.owner));
      this.people[this.people.indexOf(victim)] = man;
      this.people.splice(this.people.lastIndexOf(man), 1);
      this.fall(victim);
      return;
    }
    this.people.splice(this.people.indexOf(man), 1);
  }

  fall(man) {
    this.play("fall", { x: man.x, volume: 0.5, gap: 0.12 });
    this.fallen.push({
      ...man,
      epoch: this.epochOf(man),
      weapon: this.weaponOf(man),
      since: this.time,
    });
  }

  // When an army leaves this land, its figures walk off in that direction.
  sendOff() {
    this.world.marches.forEach((march) => {
      if (this.marches.has(march)) {
        return;
      }
      this.marches.add(march);
      if (march.from === this.sector) {
        const side = march.to.column < march.from.column ? -1 : 1;
        this.group("army")
          .slice(0, Math.ceil(march.men))
          .forEach((man) => (man.leaving = side));
      }
    });
  }

  // --- who carries what ---

  // Everyone wears what is worn where he comes from.
  epochOf({ role, owner }) {
    const force =
      role === "siege" && this.sector.sieges.find((all) => all.owner === owner);
    return (force || this.sector).epoch;
  }

  // The epoch of what a man fights with, or -1 for bare hands.
  weaponOf(man) {
    return ["army", "siege", "guard"].includes(man.role) ? man.weapon : -1;
  }

  // Men on the turrets use what was designed for defence.
  isDefending({ role }) {
    return role === "guard";
  }

  fightOf(man) {
    const weapon = this.weaponOf(man);
    if (weapon < 0) {
      return BARE_HANDS;
    }
    return (this.isDefending(man) ? DEFEND : ATTACK)[weapon];
  }

  // --- where everyone stands ---

  row(share) {
    return FIELD.top + share * (this.floor - FIELD.top);
  }

  // Attackers come from the right. Two armies that meet on empty land share it.
  isOnTheLeft({ role, owner }) {
    return (
      role !== "siege" ||
      (this.owner === null && this.sector.sieges[0]?.owner === owner)
    );
  }

  goal(man) {
    if (man.leaving) {
      return [man.leaving < 0 ? WEST - 20 : EAST + 20, man.y];
    }
    if (man.role === "guard") {
      return this.postOf(man);
    }
    man.spot ??= this.spotFor(man);
    if (
      (man.role === "siege" && this.besieged) ||
      (man.role === "army" && this.besieged)
    ) {
      return this.battlePlace(man);
    }
    if (man.role === "idle" && this.besieged) {
      // Keep out of the way of the fighting.
      return [FIELD.left - 10 + (man.spot[0] - FIELD.left) * 0.16, man.spot[1]];
    }
    return man.spot;
  }

  // Every defence has its own place on one of the buildings.
  postOf(man) {
    const posts = Object.entries(this.sector.turrets).flatMap(
      ([name, turrets]) =>
        turrets.map((_, index) => {
          const [dx, dy] = POSTS[name][index];
          return [PLACES[name].x + dx, PLACES[name].y + dy];
        })
    );
    const index = this.group("guard").indexOf(man);
    return posts[index] ?? [TOWER.x, TOWER.y + 45];
  }

  spotFor({ role }) {
    const around = ({ x, y }, wide) => [
      x + pick([-1, 1]) * between(8, wide),
      y + between(28, 50),
    ];
    if (role === "research") {
      return this.world.has(this.sector, "lab")
        ? around(SITES.lab, 50)
        : [TOWER.x + between(-115, -65), TOWER.y + between(20, 62)];
    }
    if (role === "mine") {
      return around(SITES.mine, 50);
    }
    if (role === "make") {
      return around(SITES.factory, 55);
    }
    if (role === "build") {
      return around(this.site, 62);
    }
    if (role === "army" || role === "siege") {
      return [FIELD.right, FIELD.top + 40];
    }
    return [between(FIELD.left, 520), this.row(between(0, 1))];
  }

  // Rows of soldiers, front row first.
  arrange() {
    const { lanes } = this;
    const deep = this.floor - FIELD.top;
    const place = (man, index) => {
      man.lane = index % lanes;
      man.rank = Math.floor(index / lanes);
      man.laneY = FIELD.top + (man.lane * deep) / (lanes - 1) + man.sway * 0.5;
    };
    const army = this.group("army");
    const { besiegers } = this;
    const resting = this.besieged ? army : [...army, ...besiegers];
    resting.forEach((man, index) => {
      place(man, index);
      if (!this.besieged) {
        man.spot = [
          FIELD.right - man.rank * 27 - (man.lane % 2) * 11 + man.sway,
          man.laneY,
        ];
      }
    });
    if (this.besieged) {
      const left = besiegers.filter((man) => this.isOnTheLeft(man));
      left.forEach(place);
      besiegers.filter((man) => !left.includes(man)).forEach(place);
    }
  }

  battlePlace(man) {
    const defenders = this.owner === null ? [man] : this.group("army");
    const ranges = [...defenders.slice(0, 1), ...this.besiegers.slice(0, 1)]
      .map((other) => this.fightOf(other).range)
      .sort((a, b) => a - b);
    // Men with clubs and pikes have to come close; others keep a distance.
    const gap = ranges[0] < 100 ? ranges[0] : ranges.at(-1);
    const middle = defenders.length ? 420 : 465 - gap / 2;
    const step = gap / 2 + man.rank * 21 + (man.lane % 2) * 8 + man.sway;
    return [
      Math.min(
        Math.max(middle + (this.isOnTheLeft(man) ? -step : step), 20),
        WIDTH - 20
      ),
      man.laneY,
    ];
  }

  // --- movement ---

  move(dt) {
    this.arrange();
    this.people = this.people.filter((man) => {
      const [goalX, goalY] = this.goal(man);
      const dx = goalX - man.x;
      const dy = goalY - man.y;
      const distance = Math.hypot(dx, dy);
      const soldier = man.role === "siege" || man.role === "army";
      const hurry = soldier ? 1.7 : 1;
      const reach = SPEED * hurry * dt;

      man.poseFor -= dt;
      if (distance > Math.max(reach, 3)) {
        man.x += (dx / distance) * reach;
        man.y += (dy / distance) * reach;
        man.stride += dt * 13 * hurry;
        man.walking = true;
        man.pose = soldier && man.weapon >= 0 ? "march" : "stroll";
        if (Math.abs(dx) > 4) {
          man.flip = dx < 0;
        }
      } else {
        if (man.walking) {
          man.pose = "stand";
        }
        man.walking = false;
        this.work(man, dt);
      }
      return !man.leaving || (man.x > WEST && man.x < EAST);
    });

    this.fallen = this.fallen.filter(
      ({ since }) => this.time - since < FALLEN_SECONDS
    );
  }

  work(man, dt) {
    man.wait -= dt;
    if (man.role === "idle") {
      man.pose = "stand";
      if (man.wait <= 0) {
        man.wait = between(2, 7);
        man.spot = null;
      }
    } else if (["build", "mine", "make"].includes(man.role)) {
      const mining = man.role === "mine";
      const { x: middle } = {
        mine: SITES.mine,
        make: SITES.factory,
        build: this.site,
      }[man.role];
      if (man.role === "build" && this.builtAt !== middle) {
        // The work here is done: everyone goes to the next one.
        this.builtAt = middle;
        this.group("build").forEach((builder) => (builder.spot = null));
        return;
      }
      man.flip = man.x > middle;
      if (man.wait <= 0) {
        man.wait = between(0.35, 0.6);
        man.pose = man.pose === "hit" ? "lift" : "hit";
        if (man.pose === "hit") {
          this.play(mining ? "pick" : "hammer", {
            x: man.x,
            volume: 0.22,
            gap: 0.13,
          });
          const x = man.x + (man.flip ? -19 : 19);
          this.dust(x, man.y - 4, 2, mining ? "190 170 140" : "255 225 150");
        }
      }
    } else if (man.role === "research") {
      man.pose = "read";
      if (man.wait <= 0) {
        man.wait = between(1.5, 5);
        if (Math.random() < 0.35) {
          man.spot = null;
        } else {
          man.flip = !man.flip;
        }
      }
    } else if (man.role === "guard" && !this.besieged) {
      man.flip = man.x < TOWER.x;
      man.pose = "defendRest";
    } else if (["army", "siege"].includes(man.role) && !this.besieged) {
      // Drill: the whole army takes aim together now and then.
      man.flip = false;
      const armed = man.weapon >= 0;
      const pose = armed ? (this.time % 7 > 5.4 ? "aim" : "rest") : "stand";
      man.pose = pose;
    }
  }

  // --- fighting ---

  fight(dt) {
    this.explosions = this.explosions.filter(
      ({ since }) => this.time - since < EXPLOSION_SECONDS
    );
    this.shots = this.shots.filter((shot) => {
      shot.age += dt;
      if (shot.age >= shot.seconds) {
        this.land(shot);
        return false;
      }
      return true;
    });
    if (!this.besieged) {
      return;
    }

    const guards = this.group("guard");
    const { besiegers } = this;
    const left = [
      ...this.group("army"),
      ...besiegers.filter((man) => this.isOnTheLeft(man)),
    ];
    const right = besiegers.filter((man) => !this.isOnTheLeft(man));
    left.forEach((man) => this.strike(man, right, dt));
    guards.forEach((man) => this.strike(man, right, dt));
    right.forEach((man) => this.strike(man, left.length ? left : guards, dt));

    // Those inside throw what they can find.
    this.towerWait = (this.towerWait ?? 0) - dt;
    const target = pick(right);
    if (target && this.towerWait <= 0 && this.owner !== null) {
      this.towerWait = between(0.5, 1.2);
      const { shot, tower } = DEFEND[Math.max(...this.sector.guards, 0)];
      if (tower === "oil") {
        this.pour();
      }
      this.shoot(
        shot ?? "stone",
        { x: TOWER.x + between(-50, 60), y: TOWER.y - between(30, 70) },
        { x: target.x, y: target.y - 15 }
      );
    }

    this.heavies().forEach(({ owner, kind, level, index, side, targets }) => {
      const machine = this.machineOf(owner, index);
      machine.wait -= dt;
      if (machine.wait > 0) {
        return;
      }
      machine.wait = HEAVY_EVERY * between(0.7, 1.3);
      machine.firedAt = this.time;
      const { x, y } = this.machinePlace(owner, index, side, kind);
      this.play(`w${level}`, { x: flies(kind) ? WIDTH / 2 : x, volume: 0.6 });
      const aim = pick(targets);
      const to = aim
        ? { x: aim.x + between(-20, 20), y: aim.y - 6 }
        : { x: TOWER.x + between(-55, 55), y: TOWER.y + between(-60, 25) };
      const from = {
        x: x + (flies(kind) ? 0 : side * 22),
        y: y - (flies(kind) ? 3 : 18),
      };
      const shot = { saucer: "beam", catapult: "rock" }[kind] ?? "shell";
      this.shoot(shot, from, to);
    });
  }

  pour() {
    for (let i = 0; i < 16; i++) {
      this.addPuff({
        x: TOWER.x + between(-75, 75),
        y: TOWER.y - 10,
        dx: between(-14, 14),
        dy: between(10, 70),
        fall: 150,
        life: between(0.5, 0.9),
        colour: "255 140 40",
        size: between(7, 12),
        glow: true,
      });
    }
  }

  // The machines of both sides, a few men to each. side is the direction in
  // which a tribe attacks.
  heavies() {
    const home = {
      owner: this.owner,
      arms: this.sector.arms,
      targets: this.besiegers,
      side: 1,
    };
    const groups = [
      ...(this.owner === null ? [] : [home]),
      ...this.sector.sieges.map(({ owner, arms }) => {
        const left = this.isOnTheLeft({ role: "siege", owner });
        return {
          owner,
          arms,
          targets: left
            ? this.besiegers.filter((man) => man.owner !== owner)
            : this.group("army"),
          side: left ? 1 : -1,
        };
      }),
    ];
    return groups.flatMap((group) => {
      // Those with the latest weapons bring their machines.
      const [[level, men] = [0, 0]] = listArms(group.arms);
      const { heavy: kind } = ATTACK[level];
      const most = this.besieged ? 3 : 1;
      const count = kind
        ? Math.min(Math.floor(men / MEN_PER_MACHINE), most)
        : 0;
      return Array.from({ length: count }, (_, index) => ({
        ...group,
        kind,
        level,
        index,
      }));
    });
  }

  machineOf(owner, index) {
    const key = `${owner} ${index}`;
    if (!this.machines.has(key)) {
      this.machines.set(key, {
        wait: 1 + index * 0.7,
        firedAt: -9,
        phase: owner * 2 + index * 1.7,
      });
    }
    return this.machines.get(key);
  }

  machinePlace(owner, index, side, kind) {
    const { phase } = this.machineOf(owner, index);
    const { time } = this;
    if (kind === "jet" || kind === "biplane") {
      // Flies right across, over and over.
      const span = WIDTH + 420;
      const speed = kind === "jet" ? 330 : 135;
      const along = (time * speed + phase * 260) % span;
      return {
        x: side > 0 ? along - 210 : WIDTH + 210 - along,
        y: 105 + ((phase * 37) % 90) + Math.sin(time * 2 + phase) * 5,
      };
    }
    if (kind === "saucer") {
      return {
        x: (side > 0 ? 260 : 540) + Math.sin(time * 0.8 + phase) * 90 - index,
        y: 225 + Math.sin(time * 2.1 + phase) * 10 + index * 24,
      };
    }
    if (!this.besieged) {
      return { x: 480, y: FIELD.top - 5 };
    }
    return {
      x: side > 0 ? 275 + index * 14 : EAST - 25 - index * 14,
      y: this.row(0.28 + index * 0.36),
    };
  }

  strike(man, enemies, dt) {
    if (man.walking) {
      return;
    }
    const defending = this.isDefending(man);
    const { rate, shot } = this.fightOf(man);
    const armed = this.weaponOf(man) >= 0;
    man.flip = !this.isOnTheLeft(man);
    if (man.poseFor <= 0) {
      man.pose = armed ? (defending ? "defendAim" : "aim") : "lift";
    }
    man.wait -= dt;
    if (man.wait > 0) {
      return;
    }
    man.wait = rate * between(0.7, 1.4);
    man.pose = armed ? (defending ? "defendStrike" : "strike") : "hit";
    man.poseFor = Math.min(0.26, man.wait * 0.6);

    const forward = man.flip ? -1 : 1;
    this.play(`w${Math.max(this.weaponOf(man), 0)}`, {
      x: man.x,
      volume: 0.45,
      gap: 0.07,
    });
    if (!shot) {
      this.dust(man.x + forward * 20, man.y - 16, 2, "255 245 215");
      return;
    }
    const enemy = pick(enemies);
    const from = { x: man.x + forward * 21, y: man.y - 19 };
    const to = enemy
      ? { x: enemy.x, y: enemy.y - 15 }
      : { x: TOWER.x + between(-30, 70), y: TOWER.y + between(-60, 25) };
    this.shoot(shot, from, to);
    if (shot === "ball" || shot === "rocket") {
      this.smoke(from.x, from.y, 3, "225 222 214");
    }
  }

  shoot(kind, from, to) {
    const speed = {
      stone: 300,
      arrow: 360,
      rock: 260,
      shell: 480,
      ball: 1000,
      rocket: 420,
      bullet: 1100,
      tracer: 1050,
      laser: 1500,
      beam: 1400,
    }[kind];
    const distance = Math.hypot(to.x - from.x, to.y - from.y);
    this.shots.push({
      kind,
      from,
      to,
      age: 0,
      seconds: Math.max(distance / speed, 0.07),
      arc: { stone: 0.2, arrow: 0.2, rock: 0.4, shell: 0.06 }[kind] ?? 0,
      distance,
    });
  }

  land({ kind, to }) {
    if (["rock", "shell", "beam", "rocket"].includes(kind)) {
      this.play("blast", { x: to.x, volume: 0.6, gap: 0.12 });
      this.explosions.push({
        x: to.x,
        y: to.y + 6,
        since: this.time,
        scale: FIRE_SCALE * (kind === "rocket" ? 0.6 : between(0.8, 1.05)),
      });
      this.dust(to.x, to.y, 10, "140 115 80");
      this.smoke(to.x, to.y - 10, 4, "70 66 62");
    } else {
      this.dust(
        to.x,
        to.y,
        2,
        kind === "laser" ? "130 255 230" : "255 220 160"
      );
    }
  }

  // --- smoke, sparks and dust ---

  addPuff(grain) {
    if (this.puffs.length < MOST_PUFFS) {
      this.puffs.push({ fall: 0, grow: 0, age: 0, ...grain });
    }
  }

  dust(x, y, count, colour) {
    for (let i = 0; i < count; i++) {
      this.addPuff({
        x,
        y,
        dx: between(-60, 60),
        dy: between(-80, 8),
        fall: 220,
        life: between(0.2, 0.5),
        colour,
        size: between(3, 7),
      });
    }
  }

  smoke(x, y, count, colour) {
    for (let i = 0; i < count; i++) {
      this.addPuff({
        x: x + between(-6, 6),
        y: y + between(-6, 6),
        dx: between(-6, 20),
        dy: between(-42, -16),
        life: between(0.9, 2.3),
        colour,
        size: between(12, 20),
        grow: 26,
        thin: 0.5,
      });
    }
  }

  fire(x, y) {
    this.addPuff({
      x: x + between(-7, 7),
      y,
      dx: between(-6, 9),
      dy: between(-65, -30),
      life: between(0.35, 0.75),
      colour: pick(["255 190 70", "255 120 30", "255 80 20"]),
      size: between(12, 21),
      glow: true,
    });
  }

  stepPuffs(dt) {
    this.puffs = this.puffs.filter((grain) => {
      grain.age += dt;
      grain.x += grain.dx * dt;
      grain.y += grain.dy * dt;
      grain.dy += grain.fall * dt;
      return grain.age < grain.life;
    });
    if (this.owner === null || dt === 0) {
      return;
    }

    if (this.risen < 1) {
      this.smoke(TOWER.x + between(-90, 90), TOWER.y + 35, 1, "196 172 130");
      return;
    }
    const chance = (perSecond) => Math.random() < perSecond * dt;
    const { build, make } = this.sector;
    if (build > 0.5 && this.site !== TOWER && chance(5)) {
      this.dust(
        this.site.x + between(-55, 55),
        this.site.y + between(0, 25),
        3,
        "200 176 134"
      );
    }
    if (make > 0.5 && chance(7)) {
      const [dx, dy] = CHIMNEYS[this.look] ?? CHIMNEYS.any;
      this.smoke(SITES.factory.x + dx, SITES.factory.y + dy, 1, "120 116 112");
    }
    Object.entries(SITES).forEach(([name, { x, y }]) => {
      const { built, health } = this.sector;
      const hurt = 1 - health[name] / this.world.maxHealth(this.sector);
      if (built[name] >= 1 && hurt > 0.3 && chance(30 * hurt)) {
        this.fire(x + between(-30, 30), y + between(-40, 0));
      }
    });
    const spots = [
      [-38, -24],
      [36, -14],
      [3, -52],
      [58, 6],
    ].slice(0, this.damage * 2);
    spots.forEach(([dx, dy]) => {
      if (chance(26)) {
        this.fire(TOWER.x + dx, TOWER.y + dy);
      }
      if (chance(2.5)) {
        this.smoke(TOWER.x + dx, TOWER.y + dy - 18, 1, "48 44 42");
      }
    });
  }

  // --- drawing ---

  draw(context, { x, y, width, height }) {
    context.save();
    context.beginPath();
    context.rect(x, y, width, height);
    context.clip();
    context.translate(x - this.left, y - this.top);
    context.imageSmoothingQuality = "high";
    this.paint(context);
    context.restore();
  }

  paint(context) {
    const colour = this.colours[this.owner];
    // On a slow connection the last epoch stays in view until the pictures of
    // the next one are here.
    const { epoch } = this;
    const pictures = [`tower-${epoch}`, `men-${epoch}`];
    if (pictures.every((name) => art(name))) {
      this.look = epoch;
    }
    this.look ??= epoch;
    this.paintLand(context);
    if (this.sector.crater) {
      this.paintCrater(context);
    }

    const machines = this.heavies();
    this.fallen.forEach((man) => this.paintFallen(context, man));
    [
      ...this.people.map((man) => ({
        y: man.y,
        paint: () => this.paintMan(context, man),
      })),
      ...machines
        .filter(({ kind }) => !flies(kind))
        .map((machine) => this.paintedMachine(context, machine)),
      ...this.pit(context),
      ...this.launcher(context),
      ...this.buildings(context, colour),
    ]
      .sort((a, b) => a.y - b.y)
      .forEach(({ paint }) => paint());

    this.shots.forEach((shot) => this.paintShot(context, shot));
    machines
      .filter(({ kind }) => flies(kind))
      .forEach((machine) => this.paintedMachine(context, machine).paint());
    this.paintPuffs(context);
    this.explosions.forEach(({ x, y, since, scale }) => {
      const share = (this.time - since) / EXPLOSION_SECONDS;
      drawGlow(context, {
        x,
        y: y - 14,
        radius: 78 * scale,
        colour: "255 160 70",
        alpha: (1 - share) ** 2,
      });
      FIRE.draw(context, "air", {
        frame: Math.min(Math.floor(share * FIRE_FRAMES.air), 15),
        x,
        y: y - 12,
        scale: scale * 0.62,
        turn: since * 7,
      });
    });
    this.paintMissiles(context);

    const sinceFlash = this.time - this.flash;
    if (sinceFlash < 0.7) {
      context.globalAlpha = 0.9 * (1 - sinceFlash / 0.7);
      context.fillStyle = "#ffffff";
      context.fillRect(0, 0, WIDTH, 640);
      context.globalAlpha = 1;
    }
  }

  // Every land is a piece of the island, floating in space.
  // What a missile leaves, with burnt ground around it.
  paintCrater(context) {
    const [x, y] = CRATER;
    const picture = art("crater");
    context.save();
    context.translate(x, y);
    context.scale(1, 0.62);
    const burnt = context.createRadialGradient(0, 0, 120, 0, 0, 285);
    burnt.addColorStop(0, "rgb(20 12 10 / 85%)");
    burnt.addColorStop(1, "rgb(20 12 10 / 0%)");
    context.fillStyle = burnt;
    context.fillRect(-300, -300, 600, 600);
    context.restore();
    if (picture) {
      const { width, height } = picture;
      context.drawImage(
        picture,
        x - (width * CRATER_SIZE) / 2,
        y - (height * CRATER_SIZE) / 2,
        width * CRATER_SIZE,
        height * CRATER_SIZE
      );
    }
  }

  paintLand(context) {
    const land = art(landOf(this.world.island, this.sector.id));
    if (land) {
      const { width, height } = land;
      context.drawImage(land, 0, 0, width / DETAIL, height / DETAIL);
    }
  }

  // The tower, and what the builders have put up around it so far.
  buildings(context, tribe) {
    const { built, health, claim, claimant } = this.sector;
    // An army puts up a tower on empty land.
    const claiming = this.owner === null && claim > 0;
    if (this.owner === null && !claiming) {
      return [];
    }
    const colour = claiming ? this.colours[claimant] : tribe;
    const paint = (name, sheet, frame, { x, y }, share, height) => ({
      y: y + 24,
      paint: () => {
        const source = art(`${name}-${this.look}`, colour);
        if (share >= 1) {
          drawFrame(context, source, sheet, frame, x, y);
          return;
        }
        // What is new rises out of the ground.
        context.save();
        context.beginPath();
        context.rect(x - 130, 0, 290, y + 40);
        context.clip();
        const deep = (1 - share) * height;
        drawFrame(context, source, sheet, 0, x, y + deep);
        context.restore();
      },
    });

    // The damage shows in three stages.
    const left =
      this.scorched.has(this.sector) && !claiming
        ? health.tower / this.world.maxHealth(this.sector)
        : 1;
    this.damage = left > 0.66 ? 0 : left > 0.33 ? 1 : 2;
    const rise = claiming ? claim * 0.7 : 1 - (1 - this.risen) ** 2;
    return [
      paint("tower", SHEETS.tower, this.damage, TOWER, rise, TOWER_HEIGHT),
      ...Object.keys(SITES)
        .filter((name) => built[name] > 0)
        .map((name) =>
          paint(name, SHEETS.site, 0, SITES[name], built[name], SITE_HEIGHT)
        ),
    ];
  }

  // Before there is a mine, miners dig an open pit.
  pit(context) {
    const { sector } = this;
    const { x, y } = SITES.mine;
    if (sector.mine < 1 || sector.built.mine > 0) {
      return [];
    }
    return [
      {
        y: y - 30,
        paint: () => drawFrame(context, art("pit"), SHEETS.site, 0, x, y),
      },
    ];
  }

  paintedMachine(context, { owner, kind, index, side }) {
    const { x, y } = this.machinePlace(owner, index, side, kind);
    const { firedAt } = this.machineOf(owner, index);
    const fired =
      kind === "biplane"
        ? Math.floor(this.time * 16) % 2
        : this.time - firedAt < 0.3
          ? 1
          : 0;
    return {
      y,
      paint: () =>
        drawFrame(
          context,
          art("machines", this.colours[owner]),
          SHEETS.machines,
          MACHINES[kind][fired],
          x,
          y,
          { flip: side < 0, scale: MACHINE_SCALE }
        ),
    };
  }

  // A tribe with the nuclear missile keeps it ready next to the camp.
  launcher(context) {
    if (
      this.owner === null ||
      !this.world.isDesigned(this.sector, "weapon", NUCLEAR) ||
      this.besieged
    ) {
      return [];
    }
    const y = FIELD.top - 22;
    const ready = this.world.available(this.sector, "weapon", NUCLEAR) >= 1;
    return [
      {
        y,
        paint: () =>
          drawFrame(
            context,
            art("machines", this.colours[this.owner]),
            SHEETS.machines,
            MACHINES.launcher[ready ? 0 : 1],
            470,
            y,
            { scale: MACHINE_SCALE }
          ),
      },
    ];
  }

  paintMissiles(context) {
    this.world.missiles.forEach(({ owner, from, to, progress }) => {
      const source = art("machines", this.colours[owner]);
      const [frame] = MACHINES.missile;
      if (from === this.sector && progress < 0.35) {
        const y = FIELD.top - 30 - (progress / 0.35) ** 2 * 420;
        this.smoke(476, y + 14, 1, "235 232 226");
        this.fire(476, y + 8);
        drawFrame(context, source, SHEETS.machines, frame, 476, y, {
          scale: MACHINE_SCALE,
        });
      } else if (to === this.sector && progress > 0.8) {
        const y = -90 + ((progress - 0.8) / 0.2) * (TOWER.y + 80);
        this.fire(TOWER.x, y - 32);
        drawFrame(context, source, SHEETS.machines, frame, TOWER.x, y, {
          scale: MACHINE_SCALE,
          turn: Math.PI,
        });
      }
    });

    const since = this.time - this.cloudFrom;
    if (since < CLOUD_SECONDS) {
      const share = since / CLOUD_SECONDS;
      drawGlow(context, {
        x: TOWER.x,
        y: TOWER.y - 40,
        radius: 420,
        colour: "255 170 90",
        alpha: (1 - share) ** 2,
      });
      FIRE.draw(context, "ground", {
        frame: Math.floor(share ** 0.8 * FIRE_FRAMES.ground),
        x: TOWER.x,
        y: TOWER.y + 62,
        scale: 1.75,
      });
    }
  }

  paintMan(context, man) {
    const { x, walking, stride } = man;
    const cheering =
      this.time < this.cheerUntil && man.owner === this.owner && !walking;
    const frames = POSES[cheering ? "cheer" : man.pose];
    // Fade in and out at the edge of the land.
    context.globalAlpha = Math.max(
      0,
      Math.min((x - WEST) / 18, (EAST - x) / 18, 1)
    );
    const step = walking
      ? Math.floor(stride)
      : cheering
        ? Math.floor(this.time * 5 + stride)
        : man.poseFor > 0.13
          ? 0
          : 1;
    this.paintFigure(context, frames[step % frames.length], {
      ...man,
      epoch: this.epochOf(man),
      weapon: this.weaponOf(man),
    });
    context.globalAlpha = 1;
  }

  paintFigure(context, frame, { epoch: worn, weapon, owner, x, y, flip }) {
    const colour = this.colours[owner];
    // Nobody carries something from the future in old clothes.
    const epoch = Math.max(worn, weapon);
    const armed = figure(epoch, weapon, frame);
    const sheet = art(armed.sheet, colour);
    // Until his own sheet has loaded, he looks like the others of his epoch.
    const source = sheet ?? art(`men-${epoch}`, colour);
    const index = sheet ? armed.frame : frame;
    drawFrame(context, source, SHEETS.men, index, x, y, { flip });
  }

  paintFallen(context, man) {
    const age = this.time - man.since;
    context.globalAlpha = Math.min(FALLEN_SECONDS - age, 1);
    this.paintFigure(context, POSES[age < 0.18 ? "fall" : "dead"][0], man);
    context.globalAlpha = 1;
  }

  paintPuffs(context) {
    this.puffs.forEach((grain) => {
      const share = grain.age / grain.life;
      const size = grain.size + grain.grow * share;
      context.globalAlpha = (1 - share) * (grain.thin ?? 1);
      if (grain.glow) {
        context.globalCompositeOperation = "lighter";
      }
      context.drawImage(
        puff(grain.colour),
        grain.x - size / 2,
        grain.y - size / 2,
        size,
        size
      );
      context.globalCompositeOperation = "source-over";
    });
    context.globalAlpha = 1;
  }

  paintShot(context, { kind, from, to, age, seconds, arc, distance }) {
    const at = (share) => ({
      x: from.x + (to.x - from.x) * share,
      y:
        from.y +
        (to.y - from.y) * share -
        Math.sin(share * Math.PI) * arc * distance,
    });
    const share = Math.min(age / seconds, 1);
    const head = at(share);
    const ball = (radius, colour, light) => {
      const shade = context.createRadialGradient(
        head.x - radius / 3,
        head.y - radius / 3,
        0,
        head.x,
        head.y,
        radius
      );
      shade.addColorStop(0, light);
      shade.addColorStop(1, colour);
      context.fillStyle = shade;
      context.beginPath();
      context.arc(head.x, head.y, radius, 0, Math.PI * 2);
      context.fill();
    };
    const line = (length, width, colour) => {
      const tail = at(Math.max(share - length / distance, 0));
      context.strokeStyle = colour;
      context.lineWidth = width;
      context.beginPath();
      context.moveTo(tail.x, tail.y);
      context.lineTo(head.x, head.y);
      context.stroke();
    };

    if (kind === "stone") {
      ball(3.4, "#5b5f66", "#d5d8dc");
    } else if (kind === "rock") {
      ball(9, "#43464c", "#b9bdc3");
    } else if (kind === "ball") {
      ball(2.6, "#111216", "#6d7078");
    } else if (kind === "shell" || kind === "rocket") {
      line(26, 5, "rgb(255 160 60 / 55%)");
      ball(4, "#17181c", "#8a8d95");
    } else if (kind === "arrow") {
      line(24, 1.8, "#6b4526");
      line(5, 3, "#dfe5ea");
    } else if (kind === "bullet") {
      line(20, 1.6, "#fff0b8");
    } else if (kind === "tracer") {
      line(32, 2.2, "#ffc83d");
    } else {
      const wide = kind === "beam" ? 7 : 3;
      line(kind === "beam" ? 400 : 60, wide * 2, "rgb(90 255 220 / 35%)");
      line(kind === "beam" ? 400 : 60, wide * 0.6, "#dffff6");
    }
  }
}
