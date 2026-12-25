import { art, DETAIL, drawFrame, makeCanvas, preload, SHEETS } from "./art.js";
import {
  ATTACK,
  BARE_HANDS,
  DEFEND,
  flies,
  MACHINES,
  POSES,
} from "./soldiers.js";
import { levelOf, NUCLEAR } from "./world.js";

// The close-up of one land. It only shows what the rules decide: people
// appear, change jobs, march and fall to match the numbers. It therefore uses
// its own randomness and only moves on while it is being drawn.
const WIDTH = 704;
const GROUND = 330;
const TOWER_X = 352;
const CAMP_X = 587;
const SKY_HEIGHT = 230;
const SPEED = 74;
const RISE_SECONDS = 1.8;
const TOWER_HEIGHT = 300;
const MEN_PER_MACHINE = 10;
const HEAVY_EVERY = 2.6;
const FALLEN_SECONDS = 6;
const EXPLOSION_SECONDS = 0.7;
const CLOUD_SECONDS = 3.2;
const MOST_PUFFS = 220;
// How many figures of each kind fit; larger groups are shown at this size.
const ROOM = { idle: 16, research: 9, mine: 9, build: 7 };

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

export default class Scene {
  // top and bottom: the part of the scene that is in view.
  constructor({ left, top, bottom, colours }) {
    this.left = left;
    this.top = top;
    this.bottom = bottom;
    this.colours = colours;
    this.time = null;
    this.sector = null;
    this.lanes = Math.max(3, Math.floor((bottom - 408) / 23));
    // Lands whose tower was attacked. A new tower is low but not damaged.
    this.scorched = new WeakSet();
    preload(["fire", "clouds", "machines", "machines-tint"]);
  }

  get besieged() {
    return this.sector.sieges.length > 0;
  }

  get besiegers() {
    return this.people.filter(({ role }) => role === "siege");
  }

  // --- keeping up with the rules ---

  show(world, sector, time) {
    const dt = Math.min(Math.max(time - (this.time ?? time), 0), 0.1);
    this.time = time;
    const { epoch } = world.players[sector.owner ?? 0];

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
      .filter(({ sieges }) => sieges.length)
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
      this.risen = 0;
      this.cheerUntil = this.time + 2.5;
    }
  }

  celebrate() {
    this.risen = 0;
    this.cheerUntil = this.time + 3;
    this.flash = this.time;
    for (let i = 0; i < 50; i++) {
      this.addPuff({
        x: TOWER_X + between(-110, 110),
        y: GROUND + between(0, 40),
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
    const armyRoom = this.lanes * 5;
    [...Object.keys(ROOM), "army"].forEach((role) => {
      const wanted =
        sector.owner === null
          ? 0
          : Math.min(Math.ceil(sector[role] - 0.05), ROOM[role] ?? armyRoom);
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
  }

  arrive(role, owner) {
    // Soldiers and settlers walk in from the edge; children of the tribe come
    // out of the tower.
    const fromAfar = role === "siege" || role === "army" || this.risen < 0.1;
    this.people.push({
      role,
      owner,
      x: fromAfar ? WIDTH + between(16, 140) : TOWER_X + between(-9, 9),
      y: fromAfar ? this.row(Math.random()) : 384,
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
    this.fallen.push({ ...man, sheet: this.sheetOf(man), since: this.time });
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

  // The epoch of the weapons that a group carries, or -1 for bare hands.
  levelFor({ role, owner }) {
    if (role === "siege") {
      const siege = this.sector.sieges.find((other) => other.owner === owner);
      return siege ? levelOf(siege.power / siege.men) : -1;
    }
    const { army, power } = this.sector;
    return army > 0.5 ? levelOf(power / army) : -1;
  }

  // Which sheet of clothes and weapons: that of the weapon's epoch.
  sheetOf(man) {
    const { epoch, defence } = this.world.players[man.owner];
    if (man.role !== "army" && man.role !== "siege") {
      return epoch;
    }
    const level = Math.max(
      this.levelFor(man),
      man.role === "army" && this.besieged ? defence : -1
    );
    return Math.min(level < 0 ? epoch : level, 9);
  }

  isDefending(man) {
    return (
      man.role === "army" &&
      this.besieged &&
      this.world.players[man.owner].defence >= 0
    );
  }

  fightOf(man) {
    if (this.isDefending(man)) {
      return DEFEND[this.sheetOf(man)];
    }
    const level = this.levelFor(man);
    return level < 0 ? BARE_HANDS : ATTACK[Math.min(level, 9)];
  }

  // --- where everyone stands ---

  row(share) {
    return 408 + share * (this.bottom - 14 - 408);
  }

  goal(man) {
    if (man.leaving) {
      return [man.leaving < 0 ? -60 : WIDTH + 60, man.y];
    }
    man.spot ??= this.spotFor(man);
    if (man.role === "siege" || (man.role === "army" && this.besieged)) {
      return this.battlePlace(man);
    }
    if (man.role === "idle" && this.besieged) {
      // Keep out of the way of the fighting.
      return [96 + (man.spot[0] - 170) * 0.45, man.spot[1]];
    }
    return man.spot;
  }

  spotFor({ role }) {
    if (role === "research") {
      return [between(128, 216), between(346, 376)];
    }
    if (role === "mine") {
      return [between(26, 158), between(430, 462)];
    }
    if (role === "build") {
      return [TOWER_X + pick([-1, 1]) * between(60, 140), between(390, 400)];
    }
    if (role === "army") {
      return [CAMP_X, 420];
    }
    return [between(176, 440), this.row(between(0.05, 1))];
  }

  // Rows of soldiers, front row first.
  arrange() {
    const { lanes } = this;
    const deep = this.bottom - 14 - 412;
    const place = (man, index) => {
      man.lane = index % lanes;
      man.rank = Math.floor(index / lanes);
      man.laneY = 412 + (man.lane * deep) / (lanes - 1) + man.sway * 0.7;
    };
    const army = this.group("army");
    army.forEach((man, index) => {
      place(man, index);
      if (!this.besieged) {
        man.spot = [
          655 - man.rank * 32 - (man.lane % 2) * 13 + man.sway,
          man.laneY,
        ];
      }
    });
    this.besiegers.forEach(place);
  }

  battlePlace(man) {
    const defenders = this.group("army");
    const ranges = [...defenders.slice(0, 1), ...this.besiegers.slice(0, 1)]
      .map((other) => this.fightOf(other).range)
      .sort((a, b) => a - b);
    // Men with clubs and pikes have to come close; others keep a distance.
    const gap = ranges[0] < 100 ? ranges[0] : ranges.at(-1);
    const middle = defenders.length ? 400 : 470 - gap / 2;
    const step = gap / 2 + man.rank * 25 + (man.lane % 2) * 9 + man.sway;
    return [
      Math.min(
        Math.max(middle + (man.role === "siege" ? step : -step), 20),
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
        man.pose = soldier && this.levelFor(man) >= 0 ? "march" : "stroll";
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
      return man.x > -55 && (!man.leaving || man.x < WIDTH + 55);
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
    } else if (man.role === "build" || man.role === "mine") {
      const mining = man.role === "mine";
      man.flip = mining ? man.x > 78 : man.x > TOWER_X;
      const empty = mining && this.sector.deposit <= 0;
      if (empty) {
        man.pose = "stand";
      } else if (man.wait <= 0) {
        man.wait = between(0.35, 0.6);
        man.pose = man.pose === "hit" ? "lift" : "hit";
        if (man.pose === "hit") {
          const x = man.x + (man.flip ? -30 : 30);
          this.dust(x, man.y - 8, 2, mining ? "190 170 140" : "255 225 150");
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
    } else if (man.role === "army" && !this.besieged) {
      // Drill: the whole army takes aim together now and then.
      man.flip = false;
      const armed = this.levelFor(man) >= 0;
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
    if (!this.besieged || this.owner === null) {
      return;
    }

    const defenders = this.group("army");
    const { besiegers } = this;
    defenders.forEach((man) => this.strike(man, besiegers, dt));
    besiegers.forEach((man) => this.strike(man, defenders, dt));

    // The tower defends itself with the latest design.
    this.towerWait = (this.towerWait ?? 0) - dt;
    const target = pick(besiegers);
    const { defence } = this.world.players[this.owner];
    if (target && this.towerWait <= 0 && this.sector.tower > 1) {
      this.towerWait = between(0.5, 1.2);
      const { shot, tower } = DEFEND[Math.max(defence, 0)];
      if (tower === "oil") {
        this.pour();
      }
      this.shoot(
        shot ?? "stone",
        { x: TOWER_X + between(-70, 90), y: GROUND - between(60, 110) },
        { x: target.x, y: target.y - 24 }
      );
    }

    this.heavies().forEach(({ owner, kind, index, side, targets }) => {
      const machine = this.machineOf(owner, index);
      machine.wait -= dt;
      if (machine.wait > 0) {
        return;
      }
      machine.wait = HEAVY_EVERY * between(0.7, 1.3);
      machine.firedAt = this.time;
      const { x, y } = this.machinePlace(owner, index, side, kind);
      const aim = pick(targets);
      const to = aim
        ? { x: aim.x + between(-20, 20), y: aim.y - 6 }
        : { x: TOWER_X + between(-90, 90), y: GROUND + between(-90, 30) };
      const from = {
        x: x + (flies(kind) ? 0 : side * 38),
        y: y - (flies(kind) ? 4 : 34),
      };
      const shot = { saucer: "beam", catapult: "rock" }[kind] ?? "shell";
      this.shoot(shot, from, to);
    });
  }

  pour() {
    for (let i = 0; i < 16; i++) {
      this.addPuff({
        x: TOWER_X + between(-120, 120),
        y: GROUND - 20,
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
    if (this.owner === null) {
      return [];
    }
    const groups = [
      {
        owner: this.owner,
        role: "army",
        men: this.sector.army,
        targets: this.besiegers,
        side: 1,
      },
      ...this.sector.sieges.map(({ owner, men }) => ({
        owner,
        role: "siege",
        men,
        targets: this.group("army"),
        side: -1,
      })),
    ];
    return groups.flatMap((group) => {
      const level = this.levelFor(group);
      const kind = level < 0 ? null : ATTACK[Math.min(level, 9)].heavy;
      const most = this.besieged ? 3 : 1;
      const count = kind
        ? Math.min(Math.floor(group.men / MEN_PER_MACHINE), most)
        : 0;
      return Array.from({ length: count }, (_, index) => ({
        ...group,
        kind,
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
        y: 215 + ((phase * 37) % 70) + Math.sin(time * 2 + phase) * 5,
      };
    }
    if (kind === "saucer") {
      return {
        x: (side > 0 ? 210 : 520) + Math.sin(time * 0.8 + phase) * 110 - index,
        y: 235 + Math.sin(time * 2.1 + phase) * 12 + index * 22,
      };
    }
    if (!this.besieged) {
      return { x: 480, y: 424 };
    }
    return {
      x: side > 0 ? 66 + index * 30 : WIDTH - 60 - index * 30,
      y: this.row(0.28 + index * 0.36),
    };
  }

  strike(man, enemies, dt) {
    if (man.walking) {
      return;
    }
    const defending = this.isDefending(man);
    const { rate, shot } = this.fightOf(man);
    const armed = defending || this.levelFor(man) >= 0;
    man.flip = man.role === "siege";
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
    if (!shot) {
      this.dust(man.x + forward * 32, man.y - 26, 2, "255 245 215");
      return;
    }
    const enemy = pick(enemies);
    const from = { x: man.x + forward * 34, y: man.y - 31 };
    const to = enemy
      ? { x: enemy.x, y: enemy.y - 24 }
      : { x: TOWER_X + between(-40, 110), y: GROUND + between(-90, 40) };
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
      this.explosions.push({
        x: to.x,
        y: to.y + 6,
        since: this.time,
        scale: kind === "rocket" ? 0.55 : between(0.7, 0.95),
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
      this.smoke(TOWER_X + between(-150, 150), GROUND + 50, 1, "196 172 130");
      return;
    }
    const chance = (perSecond) => Math.random() < perSecond * dt;
    if (this.epoch <= 4 && chance(4)) {
      this.smoke(CAMP_X, GROUND - 50, 1, "190 186 178");
    }
    if (this.epoch === 5 && chance(12)) {
      const right = Math.random() < 0.5;
      this.smoke(
        TOWER_X + (right ? 75 : -75),
        right ? GROUND - 228 : GROUND - 206,
        1,
        "74 70 68"
      );
    }
    const spots = [
      [-62, -46],
      [58, -30],
      [4, -96],
      [96, 6],
    ].slice(0, this.damage * 2);
    spots.forEach(([dx, dy]) => {
      if (chance(26)) {
        this.fire(TOWER_X + dx, GROUND + dy);
      }
      if (chance(2.5)) {
        this.smoke(TOWER_X + dx, GROUND + dy - 26, 1, "48 44 42");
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
    const pictures = [`sky-${epoch}`, `tower-${epoch}`, `land-${epoch}`];
    if (pictures.every((name) => art(name))) {
      this.look = epoch;
    }
    this.look ??= epoch;
    this.paintSky(context);
    const land =
      this.owner === null
        ? art(`wild-${this.look}`)
        : art(`land-${this.look}`, colour);
    if (land) {
      context.drawImage(land, 0, 0, WIDTH, land.height / DETAIL);
    }
    if (this.owner !== null) {
      this.paintTower(context, colour);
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
      ...this.launcher(context),
    ]
      .sort((a, b) => a.y - b.y)
      .forEach(({ paint }) => paint());

    this.shots.forEach((shot) => this.paintShot(context, shot));
    machines
      .filter(({ kind }) => flies(kind))
      .forEach((machine) => this.paintedMachine(context, machine).paint());
    this.paintPuffs(context);
    this.explosions.forEach(({ x, y, since, scale }) => {
      const frame = ((this.time - since) / EXPLOSION_SECONDS) * 8;
      drawFrame(context, art("fire"), SHEETS.fire, Math.floor(frame), x, y, {
        scale,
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

  paintSky(context) {
    const sky = art(`sky-${this.look}`);
    context.fillStyle = this.look < 8 ? "#6b93c0" : "#15153a";
    context.fillRect(0, 0, WIDTH, 640);
    if (sky) {
      context.drawImage(sky, 0, 0, WIDTH, SKY_HEIGHT);
    }
    if (this.look < 9) {
      context.globalAlpha = this.look < 8 ? 0.85 : 0.35;
      for (let i = 0; i < 4; i++) {
        const span = WIDTH + 260;
        const x = ((this.time * (5 + i * 2) + i * 270) % span) - 130;
        drawFrame(
          context,
          art("clouds"),
          SHEETS.clouds,
          i % 3,
          x,
          this.top + 22 + ((i * 29) % 58),
          { scale: 0.7 + (i % 2) * 0.35 }
        );
      }
      context.globalAlpha = 1;
    }
  }

  // The damage shows in three stages.
  paintTower(context, colour) {
    const health = this.scorched.has(this.sector)
      ? this.sector.tower / this.world.maxTower(this.sector)
      : 1;
    this.damage = health > 0.66 ? 0 : health > 0.33 ? 1 : 2;
    const tower = art(`tower-${this.look}`, colour);
    if (this.risen === 1) {
      drawFrame(context, tower, SHEETS.tower, this.damage, TOWER_X, GROUND);
      return;
    }
    // A new tower rises out of the ground.
    context.save();
    context.beginPath();
    context.rect(0, 0, WIDTH, GROUND + 58);
    context.clip();
    drawFrame(
      context,
      tower,
      SHEETS.tower,
      0,
      TOWER_X,
      GROUND + (1 - this.risen) ** 2 * TOWER_HEIGHT
    );
    context.restore();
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
          { flip: side < 0 }
        ),
    };
  }

  // A tribe with the nuclear missile keeps it ready next to the camp.
  launcher(context) {
    const player = this.world.players[this.owner];
    if (this.owner === null || player.weapon < NUCLEAR || this.besieged) {
      return [];
    }
    const y = 408;
    return [
      {
        y,
        paint: () =>
          drawFrame(
            context,
            art("machines", this.colours[this.owner]),
            SHEETS.machines,
            MACHINES.launcher[this.world.canLaunch(player) ? 0 : 1],
            510,
            y
          ),
      },
    ];
  }

  paintMissiles(context) {
    this.world.missiles.forEach(({ owner, from, to, progress }) => {
      const source = art("machines", this.colours[owner]);
      const [frame] = MACHINES.missile;
      if (from === this.sector && progress < 0.35) {
        const y = 390 - (progress / 0.35) ** 2 * 520;
        this.smoke(520, y + 20, 1, "235 232 226");
        this.fire(520, y + 12);
        drawFrame(context, source, SHEETS.machines, frame, 520, y);
      } else if (to === this.sector && progress > 0.8) {
        const y = -90 + ((progress - 0.8) / 0.2) * (GROUND + 60);
        this.fire(TOWER_X, y - 50);
        drawFrame(context, source, SHEETS.machines, frame, TOWER_X, y, {
          turn: Math.PI,
        });
      }
    });

    const since = this.time - this.cloudFrom;
    if (since < CLOUD_SECONDS) {
      const share = since / CLOUD_SECONDS;
      context.globalAlpha = Math.min(1, (1 - share) * 3);
      drawFrame(
        context,
        art("fire"),
        SHEETS.fire,
        8 + Math.floor(share ** 0.7 * 8),
        TOWER_X,
        GROUND + 50,
        { scale: 2.3 }
      );
      context.globalAlpha = 1;
    }
  }

  paintMan(context, man) {
    const { x, y, owner, walking, stride, flip } = man;
    const cheering =
      this.time < this.cheerUntil && owner === this.owner && !walking;
    const frames = POSES[cheering ? "cheer" : man.pose];
    const step = walking
      ? Math.floor(stride)
      : cheering
        ? Math.floor(this.time * 5 + stride)
        : man.poseFor > 0.13
          ? 0
          : 1;
    drawFrame(
      context,
      art(`men-${this.sheetOf(man)}`, this.colours[owner]),
      SHEETS.men,
      frames[step % frames.length],
      x,
      y,
      { flip }
    );
  }

  paintFallen(context, { x, y, owner, flip, sheet, since }) {
    const age = this.time - since;
    context.globalAlpha = Math.min(FALLEN_SECONDS - age, 1);
    drawFrame(
      context,
      art(`men-${sheet}`, this.colours[owner]),
      SHEETS.men,
      POSES[age < 0.18 ? "fall" : "dead"][0],
      x,
      y,
      { flip }
    );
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
