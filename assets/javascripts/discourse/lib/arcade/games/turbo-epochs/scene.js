import { drawCamp, drawSchool, drawTower } from "./buildings.js";
import { brush, makeCanvas } from "./pixels.js";
import { horizon, paintScenery } from "./scenery.js";
import { drawFallen, drawMachine, drawMan, FIGHT, flies } from "./soldiers.js";

// The close-up of one land. It only shows what the rules decide: people
// appear, change jobs, march and fall to match the numbers. It therefore uses
// its own randomness and only moves on while it is being drawn.
const WIDTH = 320;
const TOWER_X = 160;
const SCHOOL_X = 58;
const CAMP_X = 262;
const SPEED = 38;
const RISE_SECONDS = 1.6;
const HEAVY_FROM = 10;
const HEAVY_EVERY = 2.4;
const FALLEN_SECONDS = 5;
const MAX_SPECKS = 260;
// How many figures of each kind fit; larger groups are shown at this size.
const ROOM = { idle: 22, research: 12, build: 10, army: 32, siege: 32 };

const between = (low, high) => low + Math.random() * (high - low);

export default class Scene {
  constructor({ height, colours }) {
    this.width = WIDTH;
    this.height = height;
    this.colours = colours;
    this.line = horizon(height);
    this.time = null;
    this.sector = null;
    // Lands whose tower was attacked. A new tower is low but not damaged.
    this.scorched = new WeakSet();
  }

  get besieged() {
    return this.sector.sieges.length > 0;
  }

  // --- keeping up with the rules ---

  show(world, sector, time) {
    const dt = Math.min(Math.max(time - (this.time ?? time), 0), 0.1);
    this.time = time;
    const epoch = world.players[sector.owner ?? 0].epoch;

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
    this.matchPeople();
    this.move(dt);
    this.fight(dt);
    this.stepSpecks(dt);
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
    this.specks = [];
    this.machines = new Map();
    this.marches = new Set(world.marches);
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
      man.role = "idle";
      man.spot = null;
      return true;
    });
    this.owner = owner;
    this.risen = 0;
    this.cheerUntil = this.time + 2.5;
  }

  celebrate() {
    this.risen = 0;
    this.cheerUntil = this.time + 3;
    this.flash = this.time;
    for (let i = 0; i < 60; i++) {
      this.speck({
        x: TOWER_X + between(-40, 40),
        y: this.line + 44,
        dx: between(-45, 45),
        dy: between(-95, -20),
        fall: 90,
        life: between(0.7, 1.8),
        colour: ["#ffd400", "#ffffff", this.colours[this.owner]][i % 3],
        size: 2,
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

    const roles = ["idle", "research", "build", "army"];
    const spare = [];
    const missing = [];
    roles.forEach((role) => {
      const wanted =
        sector.owner === null
          ? 0
          : Math.min(Math.ceil(sector[role] - 0.05), ROOM[role]);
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

    // Besiegers.
    const attackers = new Map(
      sector.sieges.map(({ owner, men }) => [owner, men])
    );
    this.world.players.forEach(({ id }) => {
      const group = this.group("siege", id);
      const wanted = Math.min(Math.ceil(attackers.get(id) ?? 0), ROOM.siege);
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
      x: fromAfar ? this.width + between(6, 50) : TOWER_X + between(-4, 4),
      y: fromAfar ? this.frontRow(Math.random()) : this.line + 46,
      spot: null,
      wait: Math.random() * 1.2,
      stride: Math.random() * 4,
      sway: between(-3, 3),
      pose: "rest",
      poseFor: 0,
      flip: fromAfar,
    });
  }

  remove(man, killed) {
    if (killed) {
      // Anyone in the group may fall; the last man takes over the place.
      const group = this.group(man.role, man.owner);
      const victim = group[Math.floor(Math.random() * group.length)];
      this.people[this.people.indexOf(victim)] = man;
      this.people.splice(this.people.lastIndexOf(man), 1);
      this.fall(victim);
      return;
    }
    this.people.splice(this.people.indexOf(man), 1);
  }

  fall({ x, y, owner, flip }) {
    this.fallen.push({
      x,
      y,
      flip,
      epoch: this.epochOf(owner),
      tribe: this.colours[owner],
      since: this.time,
    });
  }

  epochOf(owner) {
    return this.world.players[owner].epoch;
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

  // --- where everyone stands ---

  frontRow(share) {
    const top = this.line + 60;
    return top + share * (this.height - 12 - top);
  }

  goal(man) {
    if (man.leaving) {
      return [man.leaving < 0 ? -30 : this.width + 30, man.y];
    }
    man.spot ??= this.spotFor(man);
    if (man.role === "siege" || (man.role === "army" && this.besieged)) {
      return this.battlePlace(man);
    }
    if (man.role === "idle" && this.besieged) {
      // Keep out of the way of the fighting.
      return [6 + man.spot[0] * 0.38, man.spot[1]];
    }
    return man.spot;
  }

  spotFor({ role }) {
    const { line } = this;
    if (role === "research") {
      return [SCHOOL_X + between(-34, 34), line + between(44, 60)];
    }
    if (role === "build") {
      const side = Math.random() < 0.5 ? -1 : 1;
      return [TOWER_X + side * between(26, 50), line + between(45, 53)];
    }
    if (role === "army") {
      return null;
    }
    return [between(16, 186), this.frontRow(between(0.18, 1))];
  }

  // Rows of soldiers, front row first.
  arrange() {
    const deep = this.height - 12 - (this.line + 62);
    const lanes = Math.max(4, Math.floor(deep / 16));
    const army = this.group("army");
    army.forEach((man, index) => {
      man.lane = index % lanes;
      man.rank = Math.floor(index / lanes);
      if (!this.besieged) {
        man.spot = [
          296 - man.rank * 15 - (man.lane % 2) * 5 + man.sway,
          this.line + 64 + (man.lane * deep) / lanes + man.sway / 2,
        ];
      }
    });
    const besiegers = this.people.filter(({ role }) => role === "siege");
    besiegers.forEach((man, index) => {
      man.lane = index % lanes;
      man.rank = Math.floor(index / lanes);
    });
    this.lanes = { count: lanes, deep, defended: army.length > 0 };
  }

  battlePlace(man) {
    const { count, deep, defended } = this.lanes;
    const { range } = FIGHT[this.epochOf(man.owner)];
    // Both sides keep to the distance of the longer-ranged weapon.
    const gap = Math.max(
      range,
      ...this.sector.sieges.map(({ owner }) => FIGHT[this.epochOf(owner)].range)
    );
    const middle = defended ? 178 : 208 - gap / 2;
    const step = gap / 2 + man.rank * 13 + (man.lane % 2) * 4 + man.sway;
    return [
      Math.min(
        Math.max(middle + (man.role === "siege" ? step : -step), 8),
        this.width - 8
      ),
      this.line + 62 + (man.lane * deep) / count + man.sway,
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
      const hurry = man.role === "siege" || man.role === "army" ? 1.7 : 1;
      const reach = SPEED * hurry * dt;

      man.poseFor -= dt;
      if (distance > Math.max(reach, 1.5)) {
        man.x += (dx / distance) * reach;
        man.y += (dy / distance) * reach;
        man.stride += dt * 9 * hurry;
        man.walking = true;
        man.pose = "rest";
        if (Math.abs(dx) > 2) {
          man.flip = dx < 0;
        }
      } else {
        man.walking = false;
        this.work(man, dt);
      }
      return man.x > -25 && (!man.leaving || man.x < this.width + 25);
    });

    this.fallen = this.fallen.filter(
      ({ since }) => this.time - since < FALLEN_SECONDS
    );
  }

  work(man, dt) {
    man.wait -= dt;
    if (man.role === "idle" && man.wait <= 0) {
      man.wait = between(2, 7);
      man.spot = null;
    } else if (man.role === "build") {
      man.flip = man.x > TOWER_X;
      if (man.wait <= 0) {
        man.wait = between(0.45, 0.7);
        man.pose = man.pose === "strike" ? "rest" : "strike";
        if (man.pose === "strike") {
          this.dust(man.x + (man.flip ? -9 : 9), man.y - 6, 2, "#ffe9a8");
        }
      }
    } else if (man.role === "research" && man.wait <= 0) {
      man.wait = between(1.5, 5);
      if (Math.random() < 0.35) {
        man.spot = null;
      } else {
        man.flip = !man.flip;
      }
    } else if (man.role === "army" && !this.besieged) {
      // Drill: the whole army takes aim together now and then.
      man.flip = false;
      man.pose = this.time % 6 > 4.6 ? "aim" : "rest";
    }
  }

  // --- fighting ---

  fight(dt) {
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
    const defenders = this.group("army");
    const besiegers = this.people.filter(({ role }) => role === "siege");
    defenders.forEach((man) => this.strike(man, besiegers, dt));
    besiegers.forEach((man) => this.strike(man, defenders, dt));

    // Defenders without an army still shoot from the tower.
    this.towerWait = (this.towerWait ?? 0) - dt;
    const target = besiegers[Math.floor(Math.random() * besiegers.length)];
    if (target && this.towerWait <= 0 && this.sector.tower > 1) {
      this.towerWait = between(0.7, 1.4);
      this.shoot(
        FIGHT[this.epoch].shot,
        { x: TOWER_X + 10, y: this.line + 4 },
        { x: target.x, y: target.y - 8 }
      );
    }

    this.sides().forEach(({ owner, men, targets, side }) => {
      const { heavy } = FIGHT[this.epochOf(owner)];
      if (!heavy || men < HEAVY_FROM) {
        return;
      }
      const machine = this.machineOf(owner);
      machine.wait -= dt;
      const aim = targets[Math.floor(Math.random() * targets.length)];
      if (machine.wait <= 0) {
        machine.wait = HEAVY_EVERY * between(0.8, 1.2);
        machine.firedAt = this.time;
        const { x, y } = this.machinePlace(owner, side, heavy);
        const to = aim
          ? { x: aim.x + between(-8, 8), y: aim.y }
          : { x: TOWER_X + between(-14, 24), y: this.line + between(10, 36) };
        const muzzle = flies(heavy) ? 0 : side * 18;
        const kind =
          heavy === "saucer" ? "beam" : heavy === "catapult" ? "rock" : "shell";
        this.shoot(kind, { x: x + muzzle, y: y - (flies(heavy) ? 2 : 14) }, to);
      }
    });
  }

  // side is the direction in which a tribe attacks.
  sides() {
    const defenders = this.group("army");
    const besiegers = this.people.filter(({ role }) => role === "siege");
    return [
      {
        owner: this.owner,
        men: this.sector.army,
        targets: besiegers,
        side: 1,
      },
      ...this.sector.sieges.map(({ owner, men }) => ({
        owner,
        men,
        targets: defenders,
        side: -1,
      })),
    ].filter(({ owner }) => owner !== null);
  }

  machineOf(owner) {
    if (!this.machines.has(owner)) {
      this.machines.set(owner, { wait: 1, firedAt: -9, phase: owner * 2 });
    }
    return this.machines.get(owner);
  }

  machinePlace(owner, side, kind) {
    const { phase } = this.machineOf(owner);
    const { time } = this;
    if (kind === "jet") {
      // Flies right across, over and over.
      const span = this.width + 160;
      const along = (time * 130 + phase * 90) % span;
      return {
        x: side > 0 ? along - 80 : this.width + 80 - along,
        y: this.line - 22 + phase * 5,
      };
    }
    if (flies(kind)) {
      return {
        x: (side > 0 ? 90 : 235) + Math.sin(time * 0.9 + phase) * 38,
        y: this.line - 14 + Math.sin(time * 2.1 + phase) * 6 + phase * 4,
      };
    }
    return {
      x: this.besieged ? (side > 0 ? 34 : this.width - 30) : 214,
      y: this.besieged ? this.height - 16 : this.line + 74,
    };
  }

  strike(man, enemies, dt) {
    if (man.walking) {
      return;
    }
    const { rate, shot, thrown } = FIGHT[this.epochOf(man.owner)];
    man.flip = man.role === "siege";
    if (man.poseFor <= 0) {
      man.pose = "aim";
    }
    man.wait -= dt;
    if (man.wait > 0) {
      return;
    }
    man.wait = rate * between(0.7, 1.4);
    man.pose = "strike";
    man.poseFor = 0.16;

    const forward = man.flip ? -1 : 1;
    if (Math.random() > thrown) {
      this.dust(man.x + forward * 12, man.y - 9, 2, "#ffffff");
      return;
    }
    const enemy = enemies[Math.floor(Math.random() * enemies.length)];
    const from = { x: man.x + forward * 13, y: man.y - 9 };
    const to = enemy
      ? { x: enemy.x, y: enemy.y - 8 }
      : { x: TOWER_X + between(-8, 24), y: this.line + between(8, 38) };
    this.shoot(shot, from, to);
    if (shot === "ball") {
      this.smoke(from.x, from.y, 4, "#d9d9d2");
    }
  }

  shoot(kind, from, to) {
    const speed = {
      stone: 120,
      spear: 130,
      arrow: 150,
      rock: 110,
      shell: 210,
      ball: 420,
      bullet: 480,
      tracer: 460,
      laser: 700,
      beam: 700,
    }[kind];
    const distance = Math.hypot(to.x - from.x, to.y - from.y);
    this.shots.push({
      kind,
      from,
      to,
      age: 0,
      seconds: Math.max(distance / speed, 0.07),
      arc:
        { stone: 0.2, spear: 0.15, arrow: 0.28, rock: 0.45, shell: 0.12 }[
          kind
        ] ?? 0,
      distance,
    });
  }

  land({ kind, to }) {
    if (kind === "rock" || kind === "shell" || kind === "beam") {
      for (let i = 0; i < 16; i++) {
        this.speck({
          x: to.x,
          y: to.y,
          dx: between(-55, 55),
          dy: between(-80, 0),
          fall: 130,
          life: between(0.3, 0.8),
          colour:
            kind === "rock"
              ? "#8c7446"
              : ["#fff3b0", "#ff9f43", "#ff4d3a"][i % 3],
          size: 2 + (i % 2),
        });
      }
      this.smoke(to.x, to.y, 5, "#55524e");
    } else {
      this.dust(
        to.x,
        to.y,
        3,
        kind === "laser" ? "#7fffe1" : kind === "arrow" ? "#e8dfc4" : "#ffd9a0"
      );
    }
  }

  // --- smoke, sparks and dust ---

  speck(speck) {
    if (this.specks.length < MAX_SPECKS) {
      this.specks.push({ fall: 0, size: 1, age: 0, ...speck });
    }
  }

  dust(x, y, count, colour) {
    for (let i = 0; i < count; i++) {
      this.speck({
        x,
        y,
        dx: between(-26, 26),
        dy: between(-34, 4),
        fall: 90,
        life: between(0.15, 0.4),
        colour,
      });
    }
  }

  smoke(x, y, count, colour) {
    for (let i = 0; i < count; i++) {
      this.speck({
        x: x + between(-3, 3),
        y: y + between(-3, 3),
        dx: between(-4, 9),
        dy: between(-17, -6),
        life: between(0.7, 1.8),
        colour,
        size: 3,
        grows: 3,
      });
    }
  }

  stepSpecks(dt) {
    this.specks = this.specks.filter((speck) => {
      speck.age += dt;
      speck.x += speck.dx * dt;
      speck.y += speck.dy * dt;
      speck.dy += speck.fall * dt;
      return speck.age < speck.life;
    });

    // Every settled land has a hearth, chimneys or steam.
    if (this.owner !== null && dt > 0 && this.risen === 1) {
      if (this.epoch <= 4 && Math.random() < dt * 5) {
        this.smoke(112, this.line + 58, 1, "#8f8d88");
      }
      if (this.epoch === 5 && Math.random() < dt * 9) {
        const side = Math.random() < 0.5 ? -27 : 27;
        this.smoke(TOWER_X + side, this.line - 38, 1, "#4a4644");
      }
      if (this.damage >= 2 && Math.random() < dt * 9) {
        this.smoke(TOWER_X + between(-24, 24), this.line + 8, 1, "#33302e");
      }
    }
  }

  // --- drawing ---

  draw(target, { x, y, width, height }) {
    this.canvas ??= makeCanvas(this.width, this.height);
    const context = this.canvas.getContext("2d");
    this.paint(context);
    target.imageSmoothingEnabled = false;
    target.drawImage(this.canvas, x, y, width, height);
    target.imageSmoothingEnabled = true;
  }

  background() {
    const settled = this.owner !== null;
    const key = [this.epoch, settled, this.sector.id, this.world.island].join();
    if (this.scenery?.key !== key) {
      this.scenery = {
        key,
        picture: paintScenery({
          width: this.width,
          height: this.height,
          epoch: this.epoch,
          seed: this.world.island * 20 + this.sector.id,
          settled,
        }),
      };
    }
    return this.scenery.picture;
  }

  paint(context) {
    const p = brush(context);
    context.drawImage(this.background(), 0, 0);
    this.paintSky(p);

    if (this.owner !== null) {
      this.paintBuildings(context, p);
    }
    this.paintMachines(context, false);

    this.fallen.forEach((man) => {
      const left = FALLEN_SECONDS - (this.time - man.since);
      context.globalAlpha = Math.min(left, 1);
      drawFallen(context, man);
    });
    context.globalAlpha = 1;

    [...this.people]
      .sort((a, b) => a.y - b.y)
      .forEach((man) => this.paintMan(context, p, man));

    this.shots.forEach((shot) => this.paintShot(p, shot));
    this.paintMachines(context, true);
    this.specks.forEach(({ x, y, size, grows, age, life, colour }) => {
      const now = Math.round(size + (grows ? (age / life) * grows : 0));
      context.globalAlpha = grows ? 0.55 * (1 - age / life) : 1;
      p(colour, Math.round(x - now / 2), Math.round(y - now / 2), now, now);
    });
    context.globalAlpha = 1;

    const sinceFlash = this.time - (this.flash ?? -9);
    if (sinceFlash < 0.6) {
      context.globalAlpha = 0.85 * (1 - sinceFlash / 0.6);
      p("#ffffff", 0, 0, this.width, this.height);
      context.globalAlpha = 1;
    }
  }

  paintSky(p) {
    const { time, epoch, line } = this;
    if (epoch < 8) {
      for (let i = 0; i < 3; i++) {
        const span = this.width + 80;
        const x = Math.round((time * (3 + i) + i * 140) % span) - 60;
        const y = 12 + i * 13;
        const colour = epoch === 5 || epoch === 6 ? "#a9a49b" : "#f4f8fb";
        p(colour, x, y, 34, 4);
        p(colour, x + 6, y - 3, 18, 3);
        p(colour, x + 11, y - 5, 8, 2);
      }
      for (let i = 0; i < 4; i++) {
        const x = Math.round((time * 17 + i * 13) % (this.width + 60)) - 20;
        const y = line - 40 + (i % 2) * 6;
        const up = Math.floor(time * 5 + i) % 2;
        p("#2b3340", x - 2, y - up, 2, 1);
        p("#2b3340", x, y, 1, 1);
        p("#2b3340", x + 1, y - up, 2, 1);
      }
    } else {
      // Traffic between the towers.
      for (let i = 0; i < 5; i++) {
        const x = Math.round((time * (22 + i * 7) + i * 80) % this.width);
        p(i % 2 ? "#ff6bd0" : "#7fffe1", x, line - 34 + i * 5, 4, 1);
      }
    }
  }

  paintBuildings(context, p) {
    const { epoch, line } = this;
    const tribe = this.colours[this.owner];
    drawSchool(context, { x: SCHOOL_X, y: line + 38, epoch, tribe });
    drawCamp(context, { x: CAMP_X, y: line + 38, epoch, tribe });

    // A new tower rises out of the ground.
    const base = line + 44;
    context.save();
    context.beginPath();
    context.rect(0, 0, this.width, base + 4);
    context.clip();
    this.damage = drawTower(context, {
      x: TOWER_X,
      y: base + Math.round((1 - this.risen) * 96),
      epoch,
      tribe,
      health: this.scorched.has(this.sector)
        ? this.sector.tower / this.world.maxTower(this.sector)
        : 1,
    });
    context.restore();
    if (this.risen < 1) {
      this.dust(TOWER_X + between(-44, 44), base, 2, "#c9b48a");
    }

    const flicker = Math.floor(this.time * 9);
    const flame = (x, y, size) => {
      const tall = size + ((flicker + x) % 3);
      p("#ff5a2a", x - 2, y - tall, 5, tall);
      p("#ffb13d", x - 1, y - tall + 1, 3, tall - 1);
      p("#fff3b0", x, y - 3, 1, 3);
    };
    if (epoch <= 4) {
      p("#4a2f1c", 107, line + 61, 11, 2);
      flame(112, line + 61, 6);
    }
    if (this.risen === 1 && this.damage >= 2) {
      flame(TOWER_X - 18, line + 30, 7);
      if (this.damage === 3) {
        flame(TOWER_X + 14, line + 24, 9);
        flame(TOWER_X + 1, line + 38, 6);
      }
    }
  }

  paintMachines(context, inTheAir) {
    this.sides().forEach(({ owner, men, side }) => {
      const { heavy } = FIGHT[this.epochOf(owner)];
      if (!heavy || men < HEAVY_FROM || flies(heavy) !== inTheAir) {
        return;
      }
      drawMachine(context, {
        ...this.machinePlace(owner, side, heavy),
        kind: heavy,
        tribe: this.colours[owner],
        fired: this.time - this.machineOf(owner).firedAt < 0.25,
        flip: side < 0,
      });
    });
  }

  paintMan(context, p, man) {
    const { x, y, role, owner, walking, stride, flip, pose } = man;
    const cheering =
      this.time < this.cheerUntil && owner === this.owner && !walking;
    const hop = cheering
      ? Math.round(Math.abs(Math.sin(this.time * 8 + stride)) * 4)
      : 0;
    p("rgb(0 0 0 / 22%)", Math.round(x) - 4, Math.round(y) - 1, 9, 2);
    drawMan(context, {
      x,
      y: y - hop,
      role: role === "siege" ? "army" : role,
      epoch: this.epochOf(owner),
      tribe: this.colours[owner],
      pose,
      frame: walking ? Math.floor(stride) % 4 : 0,
      flip,
    });
  }

  paintShot(p, { kind, from, to, age, seconds, arc, distance }) {
    const at = (share) => ({
      x: from.x + (to.x - from.x) * share,
      y:
        from.y +
        (to.y - from.y) * share -
        Math.sin(share * Math.PI) * arc * distance,
    });
    const share = age / seconds;
    const dots = (count, spread, colour, size = 1) => {
      for (let i = 0; i < count; i++) {
        const { x, y } = at(Math.max(share - (i * spread) / distance, 0));
        p(colour, Math.round(x), Math.round(y), size, size);
      }
    };

    if (kind === "stone") {
      dots(1, 0, "#d5d9de", 2);
    } else if (kind === "rock") {
      dots(1, 0, "#7f8894", 5);
    } else if (kind === "shell") {
      dots(1, 0, "#1a1c22", 3);
      dots(4, 3, "#ffb13d");
    } else if (kind === "spear") {
      dots(9, 1, "#7a5230");
      dots(2, 1, "#f2c96b");
    } else if (kind === "arrow") {
      dots(7, 1, "#4a2f1c");
      dots(1, 1, "#e9eef5");
    } else if (kind === "ball") {
      dots(1, 0, "#1a1c22", 2);
    } else if (kind === "bullet") {
      dots(5, 1, "#ffe9a8");
    } else if (kind === "tracer") {
      dots(9, 1, "#ffcf4a");
    } else {
      dots(kind === "beam" ? 60 : 22, 1, "#7fffe1", kind === "beam" ? 2 : 1);
    }
  }
}
