import { i18n } from "discourse-i18n";
import { drawElement } from "./elements.js";
import { ELEMENTS, writeAmount } from "./recipes.js";
import {
  armedMen,
  BUILDINGS,
  CREW,
  DESIGNS,
  FACTORY_FROM,
  listArms,
  NUCLEAR,
  PLAYER,
} from "./world.js";

// The control panel of a sector in Epochs, with a page for everything that can
// be done there. It turns what is on the page into buttons and tiles, and what
// is pressed into orders.
export const PAGES = ["design", "mine", "build", "make", "defend", "army"];
const FINALE_PAGES = ["army"];
const GREEN = "#5fd47a";
const YELLOW = "#ffd400";
const GREY = "#b9c0cb";

function text(key, options) {
  return i18n(`arcade.games.epochs.ui.${key}`, options);
}

export default class Panel {
  page = "design";
  // Which row the keys for more and less are for.
  focus = 0;
  // A finished design that is looked at, and in which sector.
  viewed = null;

  constructor(game) {
    this.game = game;
  }

  get world() {
    return this.game.world;
  }

  get sector() {
    return this.game.selected;
  }

  get pages() {
    return this.world.finale ? FINALE_PAGES : PAGES;
  }

  get canMend() {
    return this.sector.designs.shield.length > 0;
  }

  // --- what is on the page ---

  // Everything that can be counted, with a button for less and one for more.
  get rows() {
    const { sector, world, game } = this;
    const { x, y, width, row } = game.orders;
    const line = (index, tall = row) => ({ x, y: y + index * tall, width });
    const spare = world.spare(sector);

    if (this.page === "design" || this.page === "build") {
      const job = this.page === "design" ? "research" : "build";
      return [
        {
          id: `job:${job}`,
          label: text(`jobs.${job}`),
          count: Math.floor(sector[job]),
          least: sector[job] < 1,
          most: spare < 1 || !world.canDo(sector, job),
          ...line(0),
        },
      ];
    }
    if (this.page === "mine") {
      const tall = row + game.orders.gap;
      return Object.keys(sector.elements).map((name, index) => {
        const { ground } = sector.elements[name];
        const miners = sector.miners[name] ?? 0;
        const byHand = ELEMENTS[name] === "surface";
        return {
          id: `mine:${name}`,
          label: text(`elements.${name}`),
          note: byHand
            ? text("by_hand", { count: Math.ceil(ground) })
            : ground <= 0
              ? text("used_up")
              : world.canMine(sector, name)
                ? text("in_ground", { count: Math.ceil(ground) })
                : text(ELEMENTS[name] === "deep" ? "needs_mine" : "needs_pit"),
          element: name,
          count: byHand ? null : Math.floor(miners),
          fixed: byHand,
          least: miners < 1,
          most: spare < 1 || !world.canMine(sector, name),
          ...line(index, tall),
        };
      });
    }
    if (this.page === "make") {
      const { product } = sector;
      return [
        {
          id: "job:make",
          label: text("jobs.make"),
          count: Math.floor(sector.make),
          least: sector.make < 1,
          most: spare < 1 || !world.canDo(sector, "make"),
          ...line(0),
        },
        {
          id: "order",
          label: product ? this.nameOf(product) : text("no_order"),
          count: product?.left ?? 0,
          least: !product,
          most: !product,
          ...line(1),
        },
      ];
    }
    if (this.page === "defend") {
      const tall = row + game.orders.gap;
      return this.known("defence").map((level, index) => {
        const { guards } = sector;
        const placed = guards.filter((other) => other === level).length;
        const ready = world.available(sector, "defence", level);
        return {
          id: `defend:${level}`,
          label: text(`defences.${level}`),
          note: text("ready", { count: ready }),
          count: placed,
          least: placed < 1,
          most:
            ready < 1 ||
            guards.length >= world.room(sector) ||
            (spare < 1 && level < NUCLEAR),
          ...line(index, tall),
        };
      });
    }
    const unarmed = sector.army - armedMen(sector.arms);
    return [...this.weapons, -1].map((level, index) => {
      const crew = level < 0 ? 1 : CREW[level];
      const men = level < 0 ? unarmed : (sector.arms[level] ?? 0);
      const ready =
        level < 0 ? spare : world.available(sector, "weapon", level);
      return {
        id: `arm:${level}`,
        label: text(`arms.${level}`),
        note:
          level < 0 || ready === Infinity
            ? null
            : text("ready", { count: ready }),
        count: Math.round(men / crew),
        least: men < 1,
        most: ready < 1 || spare < crew,
        ...line(index),
      };
    });
  }

  // The finished design that was tapped, as long as it is there.
  get finished() {
    const { viewed, sector, world } = this;
    return viewed?.sector === sector &&
      world.isDesigned(sector, viewed.kind, viewed.level)
      ? viewed
      : null;
  }

  // Bins a finished design, so that it is made out of something else.
  get binButton() {
    if (this.page !== "design" || !this.finished) {
      return [];
    }
    const { x, y, width, row, head, bin } = this.game.orders;
    return [
      {
        action: "bin",
        label: text("bin"),
        x: x + width - bin,
        y: y + row + 1,
        width: bin,
        height: head - 8,
        small: true,
      },
    ];
  }

  get weapons() {
    const { sector, world } = this;
    const carried = listArms(sector.arms).map(([level]) => level);
    return [
      ...new Set([
        ...(world.finale ? world.weaponsOf(sector) : this.known("weapon")),
        ...carried,
      ]),
    ]
      .filter((level) => level !== NUCLEAR)
      .sort((a, b) => b - a)
      .slice(0, 4);
  }

  // A picture for every design, a row for each epoch.
  get tiles() {
    const { world, page, game } = this;
    if (!["design", "make"].includes(page)) {
      return [];
    }
    const { x, y, width, row, tile } = game.orders;
    const top = page === "design" ? y + row + game.orders.head : y + row * 2;
    const wide = (width - 8) / DESIGNS.length;
    const levels = [];
    for (let level = world.startEpoch; level <= world.lastEpoch; level++) {
      levels.push(level);
    }
    return levels.flatMap((level, line) =>
      DESIGNS.map((kind, column) => ({
        action: `${page === "design" ? "blueprint" : "product"}:${kind}:${level}`,
        kind,
        level,
        tile: true,
        x: x + column * (wide + 4),
        y: top + line * tile,
        width: wide,
        height: tile - 4,
      }))
    );
  }

  // The tower and the other buildings of this sector.
  get sites() {
    if (this.page !== "build") {
      return [];
    }
    const { x, y, width, row, site } = this.game.orders;
    return ["tower", ...Object.keys(BUILDINGS)].map((name, index) => ({
      action: `site:${name}`,
      name,
      site: true,
      x,
      y: y + row + index * site,
      width,
      height: site - 4,
    }));
  }

  get buttons() {
    const { game, sector, world } = this;
    const { orders, sendAt, specialAt } = game;
    const { button } = orders;
    const tabs = this.pages.map((page, index) => ({
      action: `page:${page}`,
      label: text(`pages.${page}`),
      small: true,
      pressed: page === this.page,
      off: !this.isOpen(page),
      ...game.tabAt(index),
    }));
    const steps = this.rows
      .filter(({ fixed }) => !fixed)
      .flatMap(({ id, x, y, width, least, most }) => [
        {
          action: `${id}:less`,
          label: "−",
          x: x + width - (button + 8) * 2 - 6,
          y,
          width: button + 8,
          height: button,
          off: least,
        },
        {
          action: `${id}:more`,
          label: "+",
          x: x + width - button - 8,
          y,
          width: button + 8,
          height: button,
          off: most,
        },
      ]);

    const special = [];
    if (this.page === "build") {
      const best = world.bestShield(sector);
      special.push({
        action: "mend",
        label:
          best >= 0
            ? text("mend", {
                name: this.nameOf({ kind: "shield", level: best }),
              })
            : text("mend_none"),
        ...sendAt,
        strong: true,
        off: best < 0 || !world.worstOff(sector),
      });
      if (world.lastEpoch === 9 && sector.epoch >= 9) {
        special.push({
          action: "suspend",
          label: text("suspend"),
          ...specialAt,
          alarm: true,
          off: !world.canSuspend(sector),
        });
      }
    } else if (this.page === "army") {
      special.push(game.sendButton);
      if (world.isDesigned(sector, "weapon", NUCLEAR)) {
        special.push({
          action: "special",
          label:
            game.sending === "missile"
              ? text("choose_strike")
              : text("missile", {
                  count: world.available(sector, "weapon", NUCLEAR),
                }),
          ...specialAt,
          alarm: true,
          off: !world.canLaunch(world.players[PLAYER]),
        });
      }
    }
    return [
      ...tabs,
      ...steps,
      ...this.binButton,
      ...this.tiles,
      ...this.sites,
      ...special,
    ];
  }

  // Why nothing can be designed right now, if something still could later.
  get waitsFor() {
    const { sector, world } = this;
    const reasons = new Set();
    for (let level = world.startEpoch; level <= sector.epoch; level++) {
      DESIGNS.forEach((kind) =>
        reasons.add(world.obstacle(sector, kind, level))
      );
    }
    return reasons.has("elements")
      ? "needs_elements"
      : reasons.has("lab")
        ? "needs_lab"
        : null;
  }

  // Before there is anything on a page, it isn't worth looking at.
  isOpen(page) {
    const { sector } = this;
    return (
      (page !== "make" || sector.epoch >= FACTORY_FROM) &&
      (page !== "build" || sector.epoch >= BUILDINGS.mine.from || this.canMend)
    );
  }

  turnTo(page) {
    const { pages } = this;
    if (!pages.includes(page)) {
      return;
    }
    if (page === this.page) {
      this.focus = (this.focus + 1) % Math.max(this.rows.length, 1);
    } else {
      this.page = page;
      this.focus = 0;
    }
  }

  // All that was designed here, and what somebody brought along.
  known(kind) {
    const { sector, world } = this;
    const made = Object.keys(sector.made)
      .filter((key) => key.startsWith(kind) && sector.made[key] >= 1)
      .map((key) => Number(key.split("-")[1]));
    const used = kind === "defence" ? sector.guards : [];
    return [...new Set([...sector.designs[kind], ...made, ...used])]
      .filter((level) => level >= world.startEpoch)
      .sort((a, b) => b - a)
      .slice(0, 4);
  }

  // Shields have no names. Their numbers show how strong they are.
  nameOf({ kind, level }) {
    if (kind === "shield") {
      return text("shield", { number: level - this.world.startEpoch + 1 });
    }
    return text(`${kind}s.${level}`);
  }

  // --- orders ---

  // Returns if something happened.
  act(action) {
    const { sector, world } = this;
    const [what, which, last] = action.split(":");
    const less = action.endsWith(":less");
    const step = less ? -1 : 1;

    switch (what) {
      case "page":
        this.turnTo(which);
        return true;
      case "job":
        return !!world.assign(sector, which, step);
      case "mine":
        return !!world.assignMiners(sector, which, step);
      case "arm":
        return !!world.muster(sector, Number(which), step);
      case "defend":
        return !!world.defend(sector, Number(which), step);
      case "order": {
        const { product } = sector;
        if (product) {
          world.order(sector, product.kind, product.level, step);
        }
        return !!product;
      }
      case "blueprint":
        return this.pickDesign(which, Number(last));
      case "bin": {
        const { finished } = this;
        this.viewed = null;
        return !!finished && world.bin(sector, finished.kind, finished.level);
      }
      case "product":
        return this.produce(which, Number(last));
      case "site":
        if (which !== "tower" && world.canBuild(sector, which)) {
          sector.building = which;
          return true;
        }
        return false;
      case "mend":
        return world.repair(sector);
      case "suspend":
        return world.suspend(sector);
    }
    return false;
  }

  pickDesign(kind, level) {
    const { sector, world } = this;
    const done = world.isDesigned(sector, kind, level);
    const again = this.finished?.kind === kind && this.finished.level === level;
    this.viewed = done && !again ? { sector, kind, level } : null;
    return done || world.design(sector, kind, level);
  }

  produce(kind, level) {
    const { sector, world } = this;
    if (
      level < FACTORY_FROM ||
      !world.isDesigned(sector, kind, level) ||
      !world.has(sector, "factory")
    ) {
      return false;
    }
    world.order(sector, kind, level, 1);
    return true;
  }

  // The next thing to design, to build or to make.
  next() {
    const { page, sector, world } = this;
    const after = (list, index) => list[(index + 1) % list.length];
    if (page === "build") {
      const open = Object.keys(BUILDINGS).filter((name) =>
        world.canBuild(sector, name)
      );
      if (open.length) {
        sector.building = after(open, open.indexOf(world.nextBuilding(sector)));
      }
      return open.length > 0;
    }
    const isSame = (a, b) => a.kind === b?.kind && a.level === b?.level;
    const make = page === "make";
    const list = make ? world.products(sector) : world.openDesigns(sector);
    const now = make ? sector.product : sector.project;
    const chosen = after(
      list,
      list.findIndex((other) => isSame(other, now))
    );
    if (!chosen) {
      return false;
    }
    return make
      ? this.produce(chosen.kind, chosen.level)
      : world.design(sector, chosen.kind, chosen.level);
  }

  stepRow(more) {
    const row = this.rows[this.focus % Math.max(this.rows.length, 1)];
    return row && !row.fixed
      ? this.act(`${row.id}:${more ? "more" : "less"}`)
      : false;
  }

  // --- drawing ---

  draw(context) {
    this.rows.forEach((row, index) => this.drawRow(context, row, index));
    if (this.page === "design") {
      this.drawProject(context);
    } else if (this.page === "defend") {
      this.drawTurrets(context);
    }
  }

  drawRow(context, row, index) {
    const { game } = this;
    const { button, portrait } = { ...game.orders, portrait: game.portrait };
    const { x, y, width, label, note, count, element } = row;
    const right = row.fixed ? x + width : x + width - (button + 8) * 2 - 12;
    const middle = y + button / 2 + 1;
    if (index === this.focus && this.rows.length > 1 && !row.fixed) {
      context.fillStyle = YELLOW;
      context.fillRect(x - 5, y + 4, 3, button - 8);
    }
    if (count !== null) {
      game.write(context, String(count), right, middle, {
        align: "right",
        size: portrait ? 30 : 25,
        colour: YELLOW,
      });
    }
    const left = element ? x + (portrait ? 40 : 32) : x + 2;
    if (element) {
      const size = portrait ? 15 : 12;
      drawElement(context, element, x + size + 2, middle, size);
    }
    const limit = right - left - (count === null ? 0 : count > 9 ? 34 : 22);
    const shift = note ? (portrait ? 11 : 8) : 0;
    game.write(context, label, left, middle - shift, {
      size: portrait ? 23 : 19,
      limit,
    });
    if (note) {
      game.write(context, note, left, middle + shift + 1, {
        size: portrait ? 17 : 15,
        colour: GREY,
        limit,
      });
    }
  }

  // What the researchers are working on, and what it is made of.
  drawProject(context) {
    const { game, sector, world } = this;
    const { x, y, width, row, head } = game.orders;
    const { finished } = this;
    const project = finished ?? sector.project;
    const top = y + row;
    if (!project) {
      game.write(
        context,
        text(this.waitsFor ?? "all_designed"),
        x + 2,
        top + head / 2 - 2,
        { size: game.portrait ? 21 : 18, colour: GREY, limit: width }
      );
      return;
    }
    const { kind, level } = project;
    const recipe = Object.entries(world.recipe(sector, kind, level));
    const wide = 38;
    const space = recipe.length * wide + (finished ? game.orders.bin + 4 : 0);
    const suited = world.isSuited(sector, kind, level);
    game.write(context, this.nameOf(project), x + 2, top + head * 0.32, {
      size: game.portrait ? 23 : 19,
      limit: width - space - 6,
    });
    recipe.forEach(([name, amount], index) => {
      const left = x + width - space + index * wide + 10;
      drawElement(context, name, left, top + head * 0.32, 9);
      game.write(context, writeAmount(amount), left + 11, top + head * 0.34, {
        size: 16,
        colour: GREY,
      });
    });
    if (suited) {
      game.write(context, text("suited"), x + 2, top + head - 11, {
        size: game.portrait ? 17 : 14,
        colour: GREEN,
        limit: width - (finished ? game.orders.bin + 8 : 0),
      });
    }
    if (finished) {
      return;
    }
    const share =
      (sector.progress[`${kind}-${level}`] ?? 0) /
      world.designCost(sector, kind, level);
    const length = suited ? width * 0.36 : width - 2;
    game.bar(context, x + width - length, top + head - 14, length, share);
  }

  drawTurrets(context) {
    const { game, sector, world } = this;
    const { x, y, width, row, gap } = game.orders;
    const lines = this.rows.length;
    const top = y + lines * (row + gap) + 14;
    const words = [
      text("turrets", { used: sector.guards.length, all: world.room(sector) }),
      lines ? text("turrets_hint") : text("no_defence"),
    ];
    words.forEach((line, index) =>
      game.write(context, line, x + 2, top + index * 24, {
        size: game.portrait ? 20 : 17,
        colour: index ? GREY : YELLOW,
        limit: width,
      })
    );
  }

  drawTile(context, tile) {
    const { game, sector, world, page } = this;
    const { kind, level, x, y, width, height } = tile;
    const making = page === "make";
    const obstacle = world.obstacle(sector, kind, level);
    const done = obstacle === "done";
    const chosen = making ? sector.product : sector.project;
    const active = chosen?.kind === kind && chosen.level === level;
    const viewed =
      !making && this.finished?.kind === kind && this.finished.level === level;
    const usable = making ? done && level >= FACTORY_FROM : obstacle === null;

    game.panel(context, tile);
    game.bevel(context, tile, { sunk: active, depth: 2 });
    const middle = y + height / 2;
    if (obstacle === "epoch" || obstacle === "missing" || (making && !usable)) {
      context.fillStyle = "rgb(0 0 0 / 45%)";
      context.fillRect(x, y, width, height);
      const words =
        obstacle === "missing"
          ? text("impossible")
          : obstacle === "epoch"
            ? text(`years.${level}`)
            : making && done
              ? text("by_hand_short")
              : "–";
      game.write(context, words, x + width / 2, middle, {
        align: "center",
        size: game.portrait ? 18 : 15,
        colour: "#7f8796",
        limit: width - 8,
      });
      return;
    }

    const icon = { x: x + 3, y: y + 3, width: height - 6, height: height - 6 };
    context.globalAlpha = usable || done ? 1 : 0.5;
    game.well(context, icon);
    game.drawIcon(context, kind, level, icon);
    context.globalAlpha = 1;
    const left = icon.x + icon.width + 4;
    if (making) {
      const count = sector.made[`${kind}-${level}`] ?? 0;
      game.write(context, String(count), left + 2, middle, {
        size: game.portrait ? 26 : 20,
        colour: count ? YELLOW : GREY,
        limit: x + width - left - 4,
      });
    } else if (done) {
      context.strokeStyle = GREEN;
      context.lineWidth = 3;
      context.beginPath();
      context.moveTo(left + 3, middle);
      context.lineTo(left + 8, middle + 6);
      context.lineTo(left + 18, middle - 7);
      context.stroke();
    } else if (obstacle === "lab") {
      game.write(context, text("lab"), left, middle, {
        size: 15,
        colour: GREY,
        limit: x + width - left - 3,
      });
    } else {
      Object.keys(world.recipe(sector, kind, level)).forEach((name, index) =>
        drawElement(
          context,
          name,
          left + 9,
          middle + (index - 0.5) * height * 0.42,
          height * 0.16
        )
      );
    }
    if (active || viewed) {
      context.strokeStyle = viewed ? "#ffffff" : YELLOW;
      context.lineWidth = 2;
      context.strokeRect(x + 1, y + 1, width - 2, height - 2);
    }
    if (active || (making && active)) {
      const share = making
        ? chosen.work / world.workFor(kind, level)
        : (sector.progress[`${kind}-${level}`] ?? 0) /
          world.designCost(sector, kind, level);
      context.fillStyle = YELLOW;
      context.fillRect(x + 2, y + height - 5, (width - 4) * share, 3);
    }
  }

  drawSite(context, site) {
    const { game, sector, world } = this;
    const { name, x, y, width, height } = site;
    const here = world.has(sector, name);
    const next = world.nextBuilding(sector) === name;
    game.panel(context, site);
    game.bevel(context, site, { sunk: next, depth: 2 });
    game.write(context, text(`buildings.${name}`), x + 9, y + height * 0.36, {
      size: game.portrait ? 21 : 17,
      colour: next ? YELLOW : here ? "#ffffff" : GREY,
      limit: width * 0.62,
    });
    const from = BUILDINGS[name]?.from ?? 0;
    const words = here
      ? text("standing")
      : sector.epoch < from
        ? text(`years.${from}`)
        : `${Math.floor(sector.built[name] * 100)}%`;
    game.write(context, words, x + width - 9, y + height * 0.36, {
      align: "right",
      size: game.portrait ? 18 : 15,
      colour: here ? GREEN : GREY,
      limit: width * 0.35,
    });
    const share = here
      ? sector.health[name] / world.maxHealth(sector)
      : sector.built[name];
    const colour = !here ? YELLOW : share > 0.5 ? GREEN : "#ff5a5f";
    game.bar(context, x + 9, y + height - 13, width - 18, share, colour);
  }
}
