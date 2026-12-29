import { recordedSongs } from "../songs/recorded.js";
import SoundSet from "../sound-set.js";
import Sparks from "../sparks.js";
import { fit, isFull, newParts, priceOf, tune } from "./mudlarks/garage.js";
import Race, { LAPS } from "./mudlarks/race.js";
import { equip, RIVALS } from "./mudlarks/rivals.js";
import Scene, { PICTURES, preloadTrack } from "./mudlarks/scene.js";
import { prepareVoices, say, SOUNDS } from "./mudlarks/sounds.js";
import { buildTrack, TRACKS } from "./mudlarks/tracks.js";
import Truck from "./mudlarks/trucks.js";
import View, { SIZES } from "./mudlarks/view.js";

// Mudlarks: four trucks on eight muddy tracks, each of which fits on one screen.
// Prize money buys better parts between the races. Coming last costs a truck,
// and the race has to be driven again. After the last track the season starts
// over, the other way round and against faster rivals.
const PRIZES = [20_000, 12_000, 6_000, 3_000];
const PRIZE_GROWTH = 0.25;
const FASTEST_LAP = 2_000;
// Every second under the time that a slow truck would need.
const SECOND_WORTH = 200;
const SLOW_SPEED = 170;

const SPARES = 2;
const MOST_SPARES = 3;
const FIRST_NITRO = 8;

const INTRO_SECONDS = 3;
const LAMP_SECONDS = 0.75;
const LAMPS = 3;
const FLAG_SECONDS = 2.4;
// How long the results stay before a tap or a key moves on.
const RESULTS_SECONDS = 1.6;
const ENDING_SECONDS = 7;

const CAPTION_SECONDS = 2.6;
// The commentator doesn't interrupt for something small.
const REMARK_GAP = 6;

const DIRT = {
  quarry: "168 144 111",
  beach: "214 184 124",
  farm: "120 82 48",
  forest: "118 86 56",
  canyon: "196 118 70",
  snow: "222 232 244",
  scrapyard: "118 100 86",
  volcano: "92 74 72",
};
const SPRAY = { water: "190 228 244", mud: "70 46 26", ice: "226 242 255" };

export default class Mudlarks {
  static music = recordedSongs("mudlarks", [
    { name: "Low Range", file: "low_range", bars: 64, bpm: 174 },
    { name: "Washboard", file: "washboard", bars: 64, bpm: 170 },
    { name: "Clutch Kick", file: "clutch_kick", bars: 64, bpm: 176 },
  ]);
  // Only for the garage, and to move on.
  static usesPointer = true;

  static touch = [
    { action: "left", icon: "rotate-left", side: "left" },
    { action: "right", icon: "rotate-right", side: "left" },
    { action: "nitro", icon: "bolt", side: "right" },
    { action: "gas", icon: "angles-up", side: "right" },
  ];

  static keys = {
    ArrowLeft: "left",
    ArrowRight: "right",
    ArrowUp: "gas",
    ArrowDown: "brake",
    KeyA: "left",
    KeyD: "right",
    KeyW: "gas",
    KeyS: "brake",
    Space: "nitro",
    Enter: "go",
    NumpadEnter: "go",
  };

  static size({ portrait }) {
    return { ...(portrait ? SIZES.tall : SIZES.wide) };
  }

  score = 0;
  over = false;
  stagesWon = [];
  time = 0;
  bank = 0;
  spares = SPARES;
  // Counts races that were not lost, so the track and the season follow.
  won = 0;
  caption = null;
  goFor = 0;
  quietFor = 0;

  constructor({ width, height, random = Math.random, sound = null }) {
    this.random = random;
    this.sound = sound;
    this.you = new Truck({
      key: "you",
      parts: newParts(),
      nitro: FIRST_NITRO,
    });
    this.show({ width, height });
    PICTURES.preload([
      "you",
      ...Object.keys(RIVALS),
      "finds",
      "parts",
      "drivers",
      "garage",
    ]);
    SOUNDS.prepare(sound);
    prepareVoices(sound);
    this.startRace();
  }

  get trackIndex() {
    return this.won % TRACKS.length;
  }

  get nextTrack() {
    return this.trackIndex;
  }

  get season() {
    return Math.floor(this.won / TRACKS.length) + 1;
  }

  get reverse() {
    return this.season % 2 === 0;
  }

  get canGoOn() {
    return this.phase === "results" && this.phaseTime > RESULTS_SECONDS;
  }

  // Another shape shows the same world, so the race just goes on.
  resize({ width, height }) {
    this.show({ width, height });
    preloadTrack(this.view, this.trackIndex);
  }

  show({ width, height }) {
    this.width = width;
    this.height = height;
    this.view = new View({ width, height });
    this.scene = new Scene(this.view);
    this.sparks = new Sparks();
  }

  enter(phase) {
    this.phase = phase;
    this.phaseTime = 0;
  }

  step(dt, { held, pressed, taps = [] }) {
    this.time += dt;
    this.phaseTime += dt;
    this.goFor = Math.max(this.goFor - dt, 0);
    this.quietFor -= dt;
    this.sparks.step(dt);
    if (this.caption && (this.caption.left -= dt) <= 0) {
      this.caption = null;
    }

    const confirmed =
      taps.length > 0 || pressed.has("nitro") || pressed.has("go");
    if (this.phase === "intro") {
      if (
        this.phaseTime > INTRO_SECONDS ||
        (confirmed && this.phaseTime > 0.5)
      ) {
        this.enter("lights");
        this.lamps = 0;
      }
    } else if (this.phase === "lights") {
      this.stepLights();
    } else if (this.phase === "race" || this.phase === "flag") {
      this.stepRace(dt, { held });
    } else if (this.phase === "results") {
      const ending = this.spares < 0;
      if (
        (this.canGoOn && confirmed) ||
        (ending && this.phaseTime > ENDING_SECONDS)
      ) {
        this.moveOn();
      }
    } else if (this.phase === "garage") {
      this.stepGarage({ pressed, taps });
    }
    if (this.phase !== "garage" && this.phase !== "results") {
      this.hum();
    }
  }

  // --- before the race ---

  startRace() {
    const races = this.won;
    this.track = buildTrack(this.trackIndex, { reverse: this.reverse });
    this.race = new Race({
      track: this.track,
      // The best start is for the one who needs it least: you are at the back.
      trucks: [
        ...Object.keys(RIVALS).map((key) => new Truck(equip(key, races))),
        this.you,
      ],
      random: this.random,
    });
    this.race.trucks.forEach((truck) => (truck.pitch = 0));
    this.race.rank();
    this.wasPlace = this.you.place;
    this.scene.newTrack();
    preloadTrack(this.view, this.trackIndex);
    this.sparks = new Sparks();
    this.lamps = 0;
    this.enter("intro");
    this.introduced = false;
  }

  stepLights() {
    const lamps = Math.floor(this.phaseTime / LAMP_SECONDS);
    if (lamps === this.lamps) {
      return;
    }
    this.lamps = lamps;
    if (lamps <= LAMPS) {
      this.play("light");
    } else {
      this.play("go");
      this.play("cheer", { volume: 0.5 });
      this.remark("go", { always: true });
      this.goFor = 1;
      this.enter("race");
    }
  }

  // --- the race ---

  stepRace(dt, { held }) {
    const { race, you } = this;
    race.step(dt, {
      you: {
        steer: (held.has("right") ? 1 : 0) - (held.has("left") ? 1 : 0),
        gas: held.has("gas"),
        brake: held.has("brake"),
        nitro: held.has("nitro") && !this.nitroHeld,
      },
    });
    this.nitroHeld = held.has("nitro");
    race.trucks.forEach((truck) => this.stepLook(dt, truck));
    race.news.splice(0).forEach((item) => this.report(item));

    if (this.phase === "race") {
      if (you.place === 1 && this.wasPlace > 1 && you.lap > 0) {
        this.remark("lead");
      } else if (you.place === 4 && this.wasPlace < 4 && race.time > 12) {
        this.remark("fallen");
      }
      this.wasPlace = you.place;
      const others = race.trucks.length - 1;
      if (you.finishedAt !== null || race.finished.length === others) {
        this.endRace();
      }
    } else if (this.phaseTime > FLAG_SECONDS) {
      this.enter("results");
    }
  }

  // Everything that was heard and seen in the last step.
  report(item) {
    const { truck, kind, force = 0 } = item;
    const yours = truck === this.you;
    const at = this.view.place({ x: item.x, y: item.y, z: truck.z });
    const loud = yours ? 1 : 0.4;
    const dirt = DIRT[this.track.key];
    if (kind === "nitro") {
      this.play("nitro", { at, volume: loud });
      if (yours) {
        this.sparks.shake(5);
      }
    } else if (kind === "land") {
      this.play("land", { at, volume: loud * Math.min(force / 220, 1) });
      this.sparks.smoke({
        ...at,
        count: Math.min(Math.round(force / 28), 8),
        size: 20,
        colour: dirt,
        life: 0.9,
      });
      if (yours && item.airtime > 0.72) {
        this.remark("flight");
      }
    } else if (kind === "bump") {
      this.play("bump", {
        at,
        volume: loud * Math.min(force / 130, 0.8),
        gap: 0.12,
      });
    } else if (kind === "wall") {
      this.play("wall", {
        at,
        volume: loud * Math.min(force / 200, 1),
        gap: 0.15,
      });
      this.sparks.scatter({
        x: at.x,
        y: at.y,
        count: Math.min(Math.round(force / 18), 14),
        speed: 60 + force * 0.6,
        colour: dirt,
        life: 0.5,
        size: 3,
      });
      if (yours && force > 190) {
        this.sparks.shake(force / 40);
        this.remark("crash");
      }
    } else if (kind === "shunt") {
      this.play("shunt", {
        at,
        volume: loud * Math.min(force / 160, 1),
        gap: 0.1,
      });
      this.sparks.scatter({
        x: at.x,
        y: at.y,
        count: Math.min(Math.round(force / 12), 16),
        speed: 160,
        colour: "255 210 120",
        life: 0.35,
        size: 2.4,
      });
    } else if (kind === "enter" && item.ground in SPRAY) {
      if (item.ground !== "ice") {
        const name = item.ground === "water" ? "splash" : "squelch";
        this.play(name, { at, volume: loud * 0.8 });
      }
    } else if (kind === "find") {
      const cash = item.what === "cash";
      this.play(cash ? "cash" : "bottle", { at, volume: loud });
      this.sparks.scatter({
        x: at.x,
        y: at.y - 8,
        count: 16,
        speed: 130,
        colour: cash ? "255 214 80" : "110 200 255",
        life: 0.6,
      });
    } else if (kind === "lap" && yours) {
      this.play("lap");
      if (item.lap === LAPS) {
        this.remark("last_lap", { always: true });
      }
    }
  }

  // How a truck sits on its wheels, and what those throw up.
  stepLook(dt, truck) {
    const along =
      Math.cos(truck.angle) * truck.dx + Math.sin(truck.angle) * truck.dy;
    const wanted = truck.flying
      ? Math.atan2(truck.vz * 0.8, Math.max(truck.speed, 120)) + 0.06
      : Math.atan(truck.slope * along);
    truck.pitch += (wanted - truck.pitch) * Math.min(dt * 14, 1);

    if (truck.flying || truck.speed < 40) {
      return;
    }
    const slide = Math.abs(truck.slide);
    const wet = SPRAY[truck.ground];
    const much = wet ? 0.7 : 0.1 + slide / 260 + (truck.boost > 0 ? 0.3 : 0);
    if (Math.random() < much) {
      const cos = Math.cos(truck.angle);
      const sin = Math.sin(truck.angle);
      const side = Math.random() < 0.5 ? -12 : 12;
      const at = this.view.place({
        x: truck.x - cos * 22 - sin * side,
        y: truck.y - sin * 22 + cos * side,
        z: truck.z,
      });
      this.sparks.smoke({
        ...at,
        size: wet ? 11 : 10 + slide / 16,
        colour: wet ?? DIRT[this.track.key],
        life: wet ? 0.5 : 0.8,
        rise: 8,
      });
      if (truck.ground === "water" || truck.ground === "mud") {
        this.sparks.scatter({
          ...at,
          count: 2,
          speed: 150,
          colour: wet,
          life: 0.4,
          size: 2.6,
          fall: 260,
        });
      }
    }
    if (slide > 95) {
      const at = this.view.place(truck);
      this.play("skid", {
        at,
        volume: (truck === this.you ? 0.7 : 0.25) * Math.min(slide / 220, 1),
        gap: 0.32,
      });
    }
  }

  endRace() {
    const { race, you, season } = this;
    const running = race.order.filter(({ finishedAt }) => finishedAt === null);
    const order = [...race.finished, ...running];
    const place = order.indexOf(you) + 1;
    const growth = 1 + (season - 1) * PRIZE_GROWTH;
    const prizeOf = (index) => PRIZES[index] * growth;
    const slow = (LAPS * race.track.length) / SLOW_SPEED;
    const lost = place === order.length;

    const fastest = race.trucks.every(
      ({ bestLap }) => you.bestLap && (bestLap ?? Infinity) >= you.bestLap
    );
    const saved = you.finishedAt === null ? 0 : slow - you.finishedAt;
    const rows = [
      { name: "prize", amount: prizeOf(place - 1) },
      { name: "found", amount: you.cash },
      {
        name: "time",
        amount: lost
          ? 0
          : Math.round(Math.max(saved, 0) * SECOND_WORTH * growth),
      },
      { name: "fastest", amount: fastest && !lost ? FASTEST_LAP * growth : 0 },
    ].filter(({ amount }) => amount > 0);
    const earned = rows.reduce((sum, { amount }) => sum + amount, 0);
    this.score += earned;
    this.bank += earned;
    you.cash = 0;

    this.result = {
      place,
      lost,
      rows,
      earned,
      newSpare: false,
      order: order.map((truck, index) => ({
        key: truck.key,
        prize: prizeOf(index),
        time: truck.finishedAt,
      })),
    };
    if (lost) {
      this.spares -= 1;
      this.play("lost");
    } else {
      this.winStage(earned);
      this.play("flag");
      this.play("cheer", { volume: place === 1 ? 1 : 0.5 });
    }
    this.remark(["first", "second", "third", "last"][place - 1], {
      always: true,
    });
    this.enter("flag");
  }

  // Every track counts for its own scoreboard once: in the first season.
  winStage(earned) {
    if (this.season === 1) {
      this.stagesWon.push({
        stage: this.trackIndex + 1,
        score: earned,
        total: this.score,
      });
    }
    this.won += 1;
    if (this.trackIndex === 0 && this.spares < MOST_SPARES) {
      this.spares += 1;
      this.result.newSpare = true;
    }
  }

  moveOn() {
    if (this.spares < 0) {
      this.over = true;
      return;
    }
    this.enter("garage");
    this.chosen = 0;
    preloadTrack(this.view, this.nextTrack);
    this.remark(this.result.newSpare ? "season" : "garage", { always: true });
  }

  // --- the garage ---

  stepGarage({ pressed, taps }) {
    const shelves = this.scene.shelves();
    const race = shelves.length - 1;
    const columns = 2;
    const move = (to) => {
      this.chosen = Math.max(0, Math.min(race, to));
      this.play("move");
    };
    const { chosen } = this;
    if (pressed.has("left")) {
      move(chosen - 1);
    } else if (pressed.has("right")) {
      move(chosen + 1);
    } else if (pressed.has("gas")) {
      move(
        chosen === race
          ? race - columns
          : Math.max(chosen - columns, chosen % 2)
      );
    } else if (pressed.has("brake")) {
      move(chosen + columns);
    }

    const tapped = taps
      .map(({ x, y }) =>
        shelves.findIndex(
          (shelf) =>
            x >= shelf.x &&
            x <= shelf.x + shelf.width &&
            y >= shelf.y &&
            y <= shelf.y + shelf.height
        )
      )
      .find((index) => index >= 0);
    if (tapped === race || pressed.has("go")) {
      this.leaveGarage();
    } else if (tapped !== undefined) {
      if (tapped === this.chosen) {
        this.buy(shelves[tapped].key);
      } else {
        move(tapped);
      }
    } else if (pressed.has("nitro")) {
      if (this.chosen === race) {
        this.leaveGarage();
      } else {
        this.buy(shelves[this.chosen].key);
      }
    }
  }

  buy(key) {
    const price = priceOf(key, this.you);
    if (isFull(key, this.you) || price > this.bank) {
      this.play("refuse");
      if (price > this.bank) {
        this.remark("poor");
      }
      return;
    }
    this.bank -= price;
    fit(key, this.you);
    this.play("buy");
    this.remark("bought");
  }

  leaveGarage() {
    this.play("go", { volume: 0.5 });
    this.startRace();
  }

  // --- what is heard ---

  play(name, { at = null, ...options } = {}) {
    const side = at ? SoundSet.side(at.x, this.width) * 0.7 : 0;
    SOUNDS.play(this.sound, name, { side, ...options });
  }

  // Four engines, yours the loudest. They change gear as they go faster.
  hum() {
    this.race.trucks.forEach((truck) => {
      const yours = truck === this.you;
      const share = Math.min(truck.speed / tune(truck.parts).speed, 1.4);
      const gear = Math.min(Math.floor(share * 4), 4);
      const revs = share * 4 - gear;
      const racing = this.phase === "race" ? 1 : 0.75;
      const { x } = this.view.place(truck);
      SOUNDS.hum(this.sound, "engine", {
        key: truck.key,
        rate:
          (yours ? 1 : 0.86 + truck.key.length * 0.03) *
          (0.62 + gear * 0.1 + revs * 0.45 + (truck.flying ? 0.3 : 0)),
        volume: (yours ? 0.3 : 0.1) * racing,
        side: SoundSet.side(x, this.width) * 0.6,
      });
    });
    if (this.phase === "intro" && !this.introduced) {
      this.introduced = true;
      this.remark("track", { always: true, take: this.trackIndex + 1 });
    }
  }

  // Small remarks wait their turn; important ones always come through.
  remark(name, { always = false, take = null } = {}) {
    if (!always && this.quietFor > 0) {
      return;
    }
    this.quietFor = REMARK_GAP;
    this.caption = {
      words: say(this.sound, name, take),
      left: CAPTION_SECONDS,
    };
  }

  draw(context) {
    this.scene.draw(context, this);
  }
}
