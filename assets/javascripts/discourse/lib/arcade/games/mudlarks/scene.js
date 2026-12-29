import { i18n } from "discourse-i18n";
import { formatScore } from "../../format.js";
import Gallery from "../../gallery.js";
import { drawGlow } from "../../glow.js";
import { isFull, MOST, priceOf, STOCK } from "./garage.js";
import { LAPS } from "./race.js";
import { TRACKS } from "./tracks.js";

const HEADINGS = 32;
// The slopes that a truck was rendered on, in radians.
const SLOPE_STEP = (12 * Math.PI) / 180;
const SLOPES = 5;
const TRUCK_SCALE = 10 / 17.5;
const TRUCK = { width: 140, height: 140, y: 81 };
const FIND_FRAMES = 12;

export const PICTURES = new Gallery("mudlarks", {
  you: TRUCK,
  bev: TRUCK,
  colonel: TRUCK,
  kev: TRUCK,
  finds: { width: 96, height: 96, y: 72 },
  parts: { width: 200, height: 200 },
  drivers: { width: 200, height: 200 },
  garage: {},
});
const FACES = ["you", "bev", "colonel", "kev"];

const COLOURS = {
  you: "#ffc400",
  bev: "#ff4a3d",
  colonel: "#8fb04a",
  kev: "#4b95ff",
  ink: "#15120f",
  panel: "rgb(21 18 15 / 88%)",
  line: "rgb(255 255 255 / 16%)",
  text: "#fdf7ea",
  muted: "rgb(253 247 234 / 62%)",
  good: "#8fe05a",
  bad: "#ff6a55",
};
const FONT = "'Barlow Condensed', 'Arial Narrow', sans-serif";

export const text = (key, options) =>
  i18n(`arcade.games.mudlarks.ui.${key}`, options);
export const money = (amount) => `£${formatScore(Math.round(amount))}`;
export const trackName = (index) =>
  i18n(`arcade.games.mudlarks.stage_names.${index + 1}`);

// The pictures of the tracks are large, so they come one or two at a time.
export function preloadTrack(view, index) {
  PICTURES.preload([`${TRACKS[index].key}-${view.name}`]);
}

// Draws everything. It only looks at the game, and never changes how it goes.
export default class Scene {
  #marks = null;
  #lastWheels = new Map();

  constructor(view) {
    this.view = view;
  }

  newTrack() {
    this.#marks = null;
    this.#lastWheels.clear();
  }

  draw(context, game) {
    const { view } = this;
    context.fillStyle = COLOURS.ink;
    context.fillRect(0, 0, view.width, view.height);
    if (game.phase === "garage") {
      this.drawGarage(context, game);
      return;
    }

    context.save();
    context.beginPath();
    context.rect(0, view.top, view.width, view.height - view.top);
    context.clip();
    game.sparks.tremble(context);
    this.drawTrack(context, game);
    this.drawTrucks(context, game);
    game.sparks.draw(context);
    context.restore();

    this.drawBar(context, game);
    if (game.phase === "intro") {
      this.drawIntro(context, game);
    } else if (game.phase === "lights" || game.goFor > 0) {
      this.drawLights(context, game);
    } else if (game.phase === "results") {
      this.drawResults(context, game);
    }
    if (game.phase !== "results") {
      this.drawCaption(context, game);
    }
  }

  // --- the race ---

  drawTrack(context, { trackIndex }) {
    const { view } = this;
    const name = `${TRACKS[trackIndex].key}-${view.name}`;
    const picture = PICTURES.picture(name);
    const height = view.height - view.top;
    if (picture) {
      context.drawImage(picture, 0, view.top, view.width, height);
    } else {
      context.fillStyle = "#5d5143";
      context.fillRect(0, view.top, view.width, height);
    }
  }

  // Tyres leave marks that stay until the end of the race.
  mark(trucks) {
    const { view } = this;
    if (!this.#marks) {
      const canvas = document.createElement("canvas");
      canvas.width = view.width;
      canvas.height = view.height;
      this.#marks = canvas.getContext("2d");
      this.#marks.lineCap = "round";
    }
    trucks.forEach((truck) => {
      const cos = Math.cos(truck.angle);
      const sin = Math.sin(truck.angle);
      const wheels = [-12, 12].map((side) =>
        view.place({
          x: truck.x - cos * 15 - sin * side,
          y: truck.y - sin * 15 + cos * side,
          z: truck.z,
        })
      );
      const before = this.#lastWheels.get(truck);
      this.#lastWheels.set(truck, truck.flying ? null : wheels);
      const wet = truck.ground === "water" || truck.ground === "ice";
      if (!before || truck.flying || wet) {
        return;
      }
      const sliding = Math.min(Math.abs(truck.slide) / 160, 1);
      this.#marks.strokeStyle = `rgb(30 18 10 / ${5 + sliding * 20}%)`;
      this.#marks.lineWidth = 4 + sliding * 2;
      wheels.forEach((wheel, index) => {
        this.#marks.beginPath();
        this.#marks.moveTo(before[index].x, before[index].y);
        this.#marks.lineTo(wheel.x, wheel.y);
        this.#marks.stroke();
      });
    });
  }

  drawTrucks(context, { race, time, sparks }) {
    const { view } = this;
    this.mark(race.trucks);
    context.drawImage(this.#marks.canvas, 0, 0);
    race.trucks.forEach((truck) => this.drawShadow(context, truck));
    sparks.draw(context, { behind: true });

    const things = [
      ...race.trucks.map((truck) => ({
        at: view.place(truck),
        draw: (at) => this.drawTruck(context, truck, at),
      })),
      ...race.finds.map((find) => ({
        at: view.place(find),
        draw: (at) => this.drawFind(context, find, at, time),
      })),
    ];
    things.sort((a, b) => a.at.y - b.at.y);
    things.forEach(({ at, draw }) => draw(at));

    const you = race.trucks.find(({ key }) => key === "you");
    if (race.time < 5) {
      this.drawPointer(context, view.place(you), time);
    }
  }

  // The sun is in the lower left, so in the air the shadow moves away.
  drawShadow(context, truck) {
    const { view } = this;
    const lift = truck.z - truck.floor;
    const { x, y } = view.place({ ...truck, z: truck.floor });
    context.save();
    context.translate(x + 4 + lift * 0.75, y - 1 - lift * 0.45);
    context.rotate(view.flat(truck.angle));
    context.fillStyle = `rgb(12 8 14 / ${Math.max(27 - lift * 0.25, 12)}%)`;
    [1.12, 1, 0.88].forEach((size) => {
      context.beginPath();
      context.roundRect(-29 * size, -15 * size, 58 * size, 30 * size, 9);
      context.fill();
    });
    context.restore();
  }

  drawTruck(context, truck, { x, y }) {
    const angle = this.view.turn(truck.angle);
    const step = (Math.PI * 2) / HEADINGS;
    const number = Math.round(angle / step);
    const heading = ((number % HEADINGS) + HEADINGS) % HEADINGS;
    const slope = Math.max(
      0,
      Math.min(SLOPES - 1, Math.round(truck.pitch / SLOPE_STEP) + 2)
    );
    if (truck.boost > 0) {
      const flat = this.view.flat(truck.angle);
      const flicker = 0.8 + Math.random() * 0.5;
      [
        { colour: "255 120 30", radius: 17, far: 38 },
        { colour: "120 200 255", radius: 10, far: 32 },
      ].forEach(({ colour, radius, far }) =>
        drawGlow(context, {
          x: x - Math.cos(flat) * far,
          y: y - Math.sin(flat) * far - 5,
          radius: radius * flicker,
          colour,
          alpha: 1,
          turn: flat + Math.PI / 2,
          long: 1.7,
        })
      );
    }
    PICTURES.draw(context, truck.key, {
      frame: slope * HEADINGS + heading,
      x,
      y,
      scale: TRUCK_SCALE * (1 + Math.max(truck.z - truck.floor, 0) * 0.0025),
      turn: angle - number * step,
    });
  }

  drawFind(context, { kind, worth, age }, { x, y }, time) {
    const big = kind === "cash" ? worth > 1_000 : worth > 1;
    const ending = age > 11 && Math.floor(age * 6) % 2;
    if (ending) {
      return;
    }
    const arrival = Math.min(age * 4, 1);
    const bob = Math.sin(time * 4) * 2;
    drawGlow(context, {
      x,
      y: y - 8,
      radius: big ? 38 : 28,
      colour: kind === "cash" ? "255 210 70" : "80 190 255",
      alpha: 0.5 + Math.sin(time * 6) * 0.15,
    });
    PICTURES.draw(context, "finds", {
      frame:
        (kind === "cash" ? 0 : FIND_FRAMES) +
        (Math.floor(time * 12) % FIND_FRAMES),
      x,
      y: y - bob - (1 - arrival) * 60,
      scale: (big ? 0.72 : 0.54) * (0.4 + arrival * 0.6),
    });
  }

  // Which of them is yours.
  drawPointer(context, { x, y }, time) {
    const top = y - 46 - Math.abs(Math.sin(time * 5)) * 9;
    context.save();
    context.fillStyle = COLOURS.you;
    context.strokeStyle = COLOURS.ink;
    context.lineWidth = 4;
    context.beginPath();
    context.moveTo(x, top + 16);
    context.lineTo(x - 13, top - 5);
    context.lineTo(x + 13, top - 5);
    context.closePath();
    context.stroke();
    context.fill();
    this.write(context, text("you"), {
      x,
      y: top - 22,
      size: 24,
      colour: COLOURS.you,
      align: "center",
      edge: true,
    });
    context.restore();
  }

  // --- around the race ---

  // One field for each truck, with yours first.
  drawBar(context, { race, spares, bank, score }) {
    const { view } = this;
    const [you] = race.trucks.filter(({ key }) => key === "you");
    const all = [you, ...race.trucks.filter((truck) => truck !== you)];
    const columns = view.tall ? 2 : 4;
    const width = view.width / columns;
    const height = view.top / (4 / columns);
    const { letters } = view;
    const face = (height - 8) / 200;
    const left = 74 * (view.tall ? 1.1 : 1);
    all.forEach((truck, index) => {
      const x = (index % columns) * width;
      const y = Math.floor(index / columns) * height;
      const colour = COLOURS[truck.key];
      context.fillStyle = truck === you ? "#3a2f12" : "#211d19";
      context.fillRect(x, y, width, height);
      context.fillStyle = colour;
      context.fillRect(x, y + height - 5, width, 5);
      context.fillStyle = COLOURS.ink;
      context.fillRect(x + width - 2, y, 2, height);
      PICTURES.draw(context, "drivers", {
        frame: FACES.indexOf(truck.key),
        x: x + 36,
        y: y + height / 2 - 2,
        scale: face,
      });
      const lap = Math.min(Math.max(truck.lap, 1), LAPS);
      const done = truck.finishedAt !== null;
      const middle = y + height / 2 - 3;
      this.write(context, text(`drivers.${truck.key}`), {
        x: x + left,
        y: middle - 13 * letters,
        size: 25 * letters,
        colour,
        width: width - left - 84,
      });
      this.write(
        context,
        done ? text("home") : text("lap", { lap, laps: LAPS }),
        {
          x: x + left,
          y: middle + 15 * letters,
          size: 21 * letters,
          colour: COLOURS.text,
        }
      );
      this.drawBottles(context, truck, {
        x: x + left + 84 * letters,
        y: middle + 15 * letters,
      });
      this.write(context, text(`places.${truck.place}`), {
        x: x + width - 12,
        y: middle + 2,
        size: 44,
        colour: truck.place === 1 ? "#ffd84a" : COLOURS.text,
        align: "right",
      });
    });

    const line = `${text("spares", { count: spares })}   ·   ${text("won", {
      amount: money(score),
    })}   ·   ${text("bank", { amount: money(bank + you.cash) })}`;
    this.write(context, line, {
      x: view.width / 2,
      y: view.height - 17,
      size: 21 * letters,
      width: view.width - 20,
      colour: COLOURS.text,
      align: "center",
      edge: true,
    });
  }

  drawBottles(context, { nitro, boost }, { x, y }) {
    context.fillStyle = boost > 0 ? "#ffffff" : "#58b8ff";
    context.beginPath();
    context.roundRect(x, y - 8, 8, 16, 3);
    context.fill();
    context.fillRect(x + 2.5, y - 11, 3, 4);
    this.write(context, `${nitro}`, {
      x: x + 13,
      y,
      size: 21 * this.view.letters,
      colour: nitro ? COLOURS.text : COLOURS.bad,
    });
  }

  drawIntro(context, { trackIndex, season, reverse, race }) {
    const { view } = this;
    const width = Math.min(view.width - 60, 720);
    const box = this.panel(context, { width, height: 220 });
    const middle = view.width / 2;
    this.write(context, text("round", { round: trackIndex + 1, season }), {
      x: middle,
      y: box.y + 44,
      size: 30,
      colour: COLOURS.muted,
      align: "center",
    });
    this.write(context, trackName(trackIndex), {
      x: middle,
      y: box.y + 104,
      size: 72,
      colour: COLOURS.you,
      align: "center",
      width: width - 40,
    });
    this.write(context, text(reverse ? "backwards" : "laps", { laps: LAPS }), {
      x: middle,
      y: box.y + 172,
      size: 30,
      colour: COLOURS.text,
      align: "center",
    });
    this.drawPointer(
      context,
      view.place(race.trucks.find(({ key }) => key === "you")),
      0
    );
  }

  drawLights(context, { lamps, goFor }) {
    const { view } = this;
    const middle = view.width / 2;
    const y = view.top + 96;
    context.save();
    context.globalAlpha = goFor > 0 ? Math.min(goFor * 2, 1) : 1;
    context.fillStyle = "#1b1a1c";
    context.strokeStyle = "#000000";
    context.lineWidth = 3;
    context.beginPath();
    context.roundRect(middle - 132, y - 46, 264, 92, 18);
    context.fill();
    context.stroke();
    [-84, 0, 84].forEach((offset, index) => {
      const on = goFor > 0 || index < lamps;
      const colour = goFor > 0 ? "90 255 100" : "255 60 40";
      context.fillStyle = on ? `rgb(${colour})` : "#3a3436";
      context.beginPath();
      context.arc(middle + offset, y, 32, 0, Math.PI * 2);
      context.fill();
      if (on) {
        drawGlow(context, {
          x: middle + offset,
          y,
          radius: 74,
          colour,
          alpha: 0.8,
        });
      }
    });
    context.restore();
  }

  // What is said is also shown, for whoever plays without sound.
  drawCaption(context, { caption }) {
    if (!caption) {
      return;
    }
    const { view } = this;
    const size = 30 * view.letters;
    context.font = `600 ${size}px ${FONT}`;
    const width = Math.min(
      context.measureText(caption.words).width + 48,
      view.width - 24
    );
    const y = view.height - (view.tall ? 76 : 62);
    context.save();
    context.globalAlpha = Math.min(caption.left * 3, 1);
    context.fillStyle = COLOURS.panel;
    context.beginPath();
    context.roundRect(view.width / 2 - width / 2, y - 24, width, 48, 24);
    context.fill();
    this.write(context, caption.words, {
      x: view.width / 2,
      y,
      size,
      colour: COLOURS.text,
      align: "center",
      width: width - 40,
    });
    context.restore();
  }

  drawResults(context, game) {
    const { view } = this;
    const { result, phaseTime, spares } = game;
    const width = Math.min(view.width - 40, 760);
    const rows = result.rows.length;
    const box = this.panel(context, { width, height: 420 + rows * 38 });
    const left = box.x + 34;
    const right = box.x + width - 34;
    const middle = view.width / 2;
    this.write(context, text(`finish.${result.place}`), {
      x: middle,
      y: box.y + 54,
      size: 62,
      colour:
        result.place === 1
          ? "#ffd84a"
          : result.place === 4
            ? COLOURS.bad
            : COLOURS.text,
      align: "center",
      width: width - 40,
    });
    result.order.forEach(({ key, prize, time }, index) => {
      const y = box.y + 122 + index * 50;
      context.fillStyle =
        key === "you" ? "rgb(255 196 0 / 20%)" : "rgb(255 255 255 / 6%)";
      context.beginPath();
      context.roundRect(left - 14, y - 22, right - left + 28, 44, 8);
      context.fill();
      this.write(context, text(`places.${index + 1}`), {
        x: left,
        y,
        size: 30,
        colour: COLOURS.text,
      });
      PICTURES.draw(context, "drivers", {
        frame: FACES.indexOf(key),
        x: left + 82,
        y: y - 1,
        scale: 0.21,
      });
      this.write(context, text(`drivers.${key}`), {
        x: left + 116,
        y,
        size: 30,
        colour: COLOURS[key],
        width: width * 0.36,
      });
      this.write(context, time ? `${time.toFixed(2)}` : "–", {
        x: right - 150,
        y,
        size: 28,
        colour: COLOURS.muted,
        align: "right",
      });
      this.write(context, money(prize), {
        x: right,
        y,
        size: 30,
        colour: COLOURS.text,
        align: "right",
      });
    });
    const below = box.y + 334;
    result.rows.forEach(({ name, amount }, index) => {
      if (phaseTime < 0.4 + index * 0.35) {
        return;
      }
      const y = below + index * 38;
      this.write(context, text(`earned.${name}`), {
        x: left,
        y,
        size: 27,
        colour: COLOURS.muted,
      });
      this.write(context, `+ ${money(amount)}`, {
        x: right,
        y,
        size: 27,
        colour: COLOURS.good,
        align: "right",
      });
    });
    const bottom = below + rows * 38 + 8;
    let status = text("spares", { count: spares });
    if (result.lost) {
      status = text(spares >= 0 ? "truck_lost" : "no_trucks", {
        count: Math.max(spares, 0),
      });
    } else if (result.newSpare) {
      status = text("new_spare", { count: spares });
    }
    this.write(context, status, {
      x: middle,
      y: bottom,
      size: 27,
      colour: result.lost ? COLOURS.bad : COLOURS.good,
      align: "center",
      width: width - 40,
    });
    if (game.canGoOn && Math.floor(phaseTime * 2) % 3) {
      this.write(context, text("carry_on"), {
        x: middle,
        y: bottom + 42,
        size: 28,
        colour: COLOURS.you,
        align: "center",
      });
    }
  }

  // --- the garage ---

  // Where everything in the garage is, also for whoever taps on it.
  shelves() {
    const { view } = this;
    const { width, height } = view;
    const area = view.tall
      ? { x: 24, y: 540, width: width - 48, height: 584 }
      : { x: 590, y: 112, width: width - 614, height: 596 };
    const gap = 14;
    const itemWidth = (area.width - gap) / 2;
    const itemHeight = (area.height - gap * 2) / 3;
    const items = STOCK.map(({ key }, index) => ({
      key,
      x: area.x + (index % 2) * (itemWidth + gap),
      y: area.y + Math.floor(index / 2) * (itemHeight + gap),
      width: itemWidth,
      height: itemHeight,
    }));
    return [
      ...items,
      {
        key: "race",
        x: area.x,
        y: height - (view.tall ? 122 : 128),
        width: area.width,
        height: 88,
      },
    ];
  }

  drawGarage(context, game) {
    const { view } = this;
    const { you, bank, chosen, phaseTime, nextTrack } = game;
    const picture = PICTURES.picture("garage");
    if (picture) {
      // As large as it takes to cover the place, with the truck in view.
      const area = view.tall
        ? { width: view.width, height: 600 }
        : { width: 760, height: view.height };
      const scale = Math.max(
        area.width / picture.width,
        area.height / picture.height
      );
      const width = picture.width * scale;
      const height = picture.height * scale;
      context.drawImage(
        picture,
        (area.width - width) / 2,
        (area.height - height) / 2,
        width,
        height
      );
      const fade = view.tall
        ? context.createLinearGradient(0, 400, 0, 600)
        : context.createLinearGradient(440, 0, 760, 0);
      fade.addColorStop(0, "rgb(21 18 15 / 0%)");
      fade.addColorStop(1, "rgb(21 18 15 / 100%)");
      context.fillStyle = fade;
      context.fillRect(0, 0, area.width + 1, area.height + 1);
    }

    this.write(context, text("garage"), {
      x: 30,
      y: 52,
      size: 60,
      colour: COLOURS.you,
      edge: true,
    });
    this.write(context, text("bank", { amount: money(bank) }), {
      x: view.width - 28,
      y: 54,
      size: 46,
      colour: COLOURS.good,
      align: "right",
      edge: true,
    });
    if (game.caption) {
      this.write(context, `“${game.caption.words}”`, {
        x: 30,
        y: view.tall ? 502 : view.height - 44,
        size: view.tall ? 36 : 29,
        colour: COLOURS.text,
        width: view.tall ? view.width - 60 : 530,
        edge: true,
      });
    }

    this.shelves().forEach((shelf, index) => {
      const selected = index === chosen;
      if (shelf.key === "race") {
        this.drawRaceButton(context, shelf, selected, nextTrack, phaseTime);
      } else {
        this.drawPart(context, shelf, selected, { you, bank, index });
      }
    });
  }

  drawPart(
    context,
    { key, x, y, width, height },
    selected,
    { you, bank, index }
  ) {
    const { letters } = this.view;
    const full = isFull(key, you);
    const price = priceOf(key, you);
    const poor = price > bank;
    context.fillStyle = selected ? "#4a3a12" : "rgb(46 40 35 / 94%)";
    context.strokeStyle = selected ? COLOURS.you : COLOURS.line;
    context.lineWidth = selected ? 4 : 2;
    context.beginPath();
    context.roundRect(x, y, width, height, 12);
    context.fill();
    context.stroke();
    const size = Math.min(height - 70, 116);
    PICTURES.draw(context, "parts", {
      frame: index,
      x: x + 12 + size / 2,
      y: y + 10 + size / 2,
      scale: size / 200,
      alpha: full ? 0.45 : 1,
    });
    const left = x + size + 24;
    this.write(context, text(`parts.${key}`), {
      x: left,
      y: y + 32,
      size: 33 * letters,
      colour: COLOURS.text,
      width: width - size - 34,
    });
    this.write(context, full ? text("full") : money(price), {
      x: left,
      y: y + 34 + 36 * letters,
      size: 31 * letters,
      colour: full ? COLOURS.muted : poor ? COLOURS.bad : COLOURS.good,
    });
    if (key === "nitro") {
      this.write(context, text("on_board", { count: you.nitro }), {
        x: left,
        y: y + 32 + 72 * letters,
        size: 26 * letters,
        colour: "#7cc8ff",
        width: width - size - 34,
      });
    } else {
      const step = Math.min((width - size - 40) / MOST, 26);
      for (let i = 0; i < MOST; i++) {
        context.fillStyle =
          i < you.parts[key] ? COLOURS.you : "rgb(255 255 255 / 16%)";
        context.beginPath();
        context.roundRect(
          left + i * step,
          y + 25 + 72 * letters,
          step - 5,
          13,
          3
        );
        context.fill();
      }
    }
    this.write(context, text(`about.${key}`), {
      x: x + 16,
      y: y + height - 25,
      size: 23 * letters,
      colour: COLOURS.muted,
      width: width - 32,
    });
  }

  drawRaceButton(context, { x, y, width, height }, selected, next, time) {
    context.fillStyle = COLOURS.you;
    context.globalAlpha = selected ? 0.9 + Math.sin(time * 6) * 0.1 : 0.72;
    context.beginPath();
    context.roundRect(x, y, width, height, 14);
    context.fill();
    context.globalAlpha = 1;
    if (selected) {
      context.strokeStyle = COLOURS.text;
      context.lineWidth = 4;
      context.stroke();
    }
    this.write(context, text("next", { track: trackName(next) }), {
      x: x + width / 2,
      y: y + height / 2 + 2,
      size: 42,
      colour: COLOURS.ink,
      align: "center",
      width: width - 40,
    });
  }

  // --- helpers ---

  panel(context, { width, height }) {
    const { view } = this;
    const x = (view.width - width) / 2;
    const y = view.top + (view.height - view.top - height) / 2;
    context.fillStyle = COLOURS.panel;
    context.strokeStyle = COLOURS.you;
    context.lineWidth = 3;
    context.beginPath();
    context.roundRect(x, y, width, height, 18);
    context.fill();
    context.stroke();
    return { x, y };
  }

  write(
    context,
    words,
    { x, y, size, colour, align = "left", width = undefined, edge = false }
  ) {
    context.font = `600 ${size}px ${FONT}`;
    context.textAlign = align;
    context.textBaseline = "middle";
    if (edge) {
      context.lineJoin = "round";
      context.lineWidth = size / 5;
      context.strokeStyle = "rgb(21 18 15 / 85%)";
      context.strokeText(words, x, y, width);
    }
    context.fillStyle = colour;
    context.fillText(words, x, y, width);
  }
}
