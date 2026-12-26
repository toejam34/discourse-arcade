import { i18n } from "discourse-i18n";
import { asset } from "../asset.js";
import { recordedSong } from "../songs/recorded.js";
import { art, drawFrame, makeCanvas, preload, SHEETS } from "./epochs/art.js";
import Scene, { preloadLands } from "./epochs/scene.js";
import { MACHINES, POSES } from "./epochs/soldiers.js";
import Voices from "./epochs/voices.js";
import World, {
  armedMen,
  BUILDINGS,
  DESIGNS,
  epochOf,
  EPOCHS_AHEAD,
  ISLANDS_PER_EPOCH,
  JOBS,
  LAST_EPOCH,
  LAST_ISLAND,
  LEADERS,
  listArms,
  NUCLEAR,
  NUKE_COST,
  PLAYER,
} from "./epochs/world.js";

// Epochs: lead a tribe, dig up minerals, design your way through the
// ages and conquer one island after another.
const COLUMNS = 4;
const ROWS = 4;
// Holding a button keeps moving men, one by one, faster and faster.
const HOLD_DELAY = 0.35;
const HOLD_START = 0.14;
const HOLD_FASTEST = 0.03;
const HOLD_QUICKENS = 0.88;
const MESSAGE_SECONDS = 3.5;
const TALK_SECONDS = 1.8;
const ISLAND_SECONDS = 4;
const ENDING_SECONDS = 5;
// A leader who answers or taunts waits for the others to finish, and does not
// always feel like it.
const ANSWER_AFTER = 2.2;
const TAUNT_CHANCE = 0.4;
const BUILDING_LOST_CHANCE = 0.65;
const ALARM_EVERY = 12;
// Nobody has to choose: the game goes on by itself after a while.
const CHOOSE_LEADER_SECONDS = 25;
const CHOOSE_LAND_SECONDS = 15;
// Every epoch brings this many men, to share out over its islands.
const MEN_PER_EPOCH = 100;
const FEWEST_MEN = 5;
const SPEEDS = 2;

const COLOURS = {
  panel: "#23262d",
  line: "#14161b",
  land: "#6d7a5c",
  text: "#ffffff",
  muted: "#b9c0cb",
  accent: "#ffd400",
  alarm: "#ff5a5f",
  button: "#4a5160",
};
// Empty land on the map, in the order of the terrains.
const GROUND = ["#b4501f", "#4c8a34", "#b9c6da", "#c39c55"];
// The colours of the four leaders.
const TRIBES = [
  { land: "#a03038", light: "#ff7078", cloth: "#e8323c" },
  { land: "#2f8048", light: "#74e494", cloth: "#2fb85a" },
  { land: "#2f5fae", light: "#86b8ff", cloth: "#3f7dff" },
  { land: "#a3831a", light: "#ffd84a", cloth: "#ffc814" },
];
// How the fighting sounds, from clubs to lasers: the first epoch it applies
// to and the sound itself.
const WEAPONS = [
  {
    from: 7,
    play: (sound) =>
      sound.tone({ from: 1800, to: 240, seconds: 0.16, volume: 0.05 }),
  },
  {
    from: 4,
    play: (sound) =>
      sound.noise({ seconds: 0.16, frequency: 2600, volume: 0.16 }),
  },
  {
    from: 1,
    play: (sound) =>
      sound.tone({
        from: 2300,
        to: 1700,
        seconds: 0.07,
        type: "triangle",
        volume: 0.09,
      }),
  },
  {
    from: 0,
    play: (sound) =>
      sound.tone({
        from: 190,
        to: 90,
        seconds: 0.08,
        type: "triangle",
        volume: 0.22,
      }),
  },
];
const ALARMS = ["attacked", "incoming"];
const FONT = "'Barlow Condensed', system-ui, sans-serif";

function recording(file) {
  return asset(`audio/epochs/${file}.mp3`);
}

function text(key, options) {
  return i18n(`arcade.games.epochs.ui.${key}`, options);
}

function islandName(island) {
  return i18n(`arcade.games.epochs.stage_names.${island}`);
}

function within(point, { x, y, width, height }) {
  return (
    point.x >= x &&
    point.x <= x + width &&
    point.y >= y &&
    point.y <= y + height
  );
}

export default class Epochs {
  static music = recordedSong("epochs-music", { bars: 64, bpm: 170 });
  static usesPointer = true;
  static touch = [];

  static keys = {
    ArrowLeft: "left",
    ArrowRight: "right",
    ArrowUp: "up",
    ArrowDown: "down",
    Digit1: "research",
    Digit2: "mine",
    Digit3: "make",
    Digit4: "build",
    Digit5: "army",
    KeyQ: "research:less",
    KeyW: "mine:less",
    KeyE: "make:less",
    KeyR: "build:less",
    KeyT: "army:less",
    KeyX: "rest",
    KeyD: "design",
    KeyS: "speed",
    Space: "send",
    KeyF: "special",
    KeyA: "accept",
  };

  static size({ portrait }) {
    return portrait ? { width: 640, height: 940 } : { width: 960, height: 640 };
  }

  constructor({ width, height, random = Math.random, sound = null }) {
    this.width = width;
    this.height = height;
    this.random = random;
    this.sound = sound;

    this.over = false;
    this.time = 0;
    this.earned = 0;
    this.endingIn = null;
    this.nextIslandIn = null;
    this.bonus = 0;
    this.quietUntil = 0;
    this.talkUntil = 0;
    this.clashIn = 0;
    // The islands that were just won, for their own scoreboards.
    this.stagesWon = [];
    this.speed = 1;
    this.menLeft = MEN_PER_EPOCH;
    // Not the random numbers of the game itself: what people say must not change
    // how it goes.
    this.voices = new Voices();
    this.speaker = PLAYER;
    this.answer = null;

    // A close-up of the selected land fills most of the screen. The island and
    // the orders sit beside it, or below it on a phone.
    this.portrait = height > width;
    this.layOut();

    // First the player picks a leader, then a land to start from.
    this.phase = "leader";
    this.choosing = 0;
    this.waited = 0;
    preload(["leaders"]);
    this.startIsland(1);
  }

  get score() {
    return this.earned + Math.floor(this.world.points);
  }

  get player() {
    return this.world.players[PLAYER];
  }

  // --- control ---

  get canCommand() {
    return this.selected?.owner === PLAYER;
  }

  get rows() {
    const jobs =
      this.phase === "land"
        ? ["land"]
        : JOBS.filter((job) => this.world.canDo(this.selected, job));
    return jobs.map((job, index) => ({
      job,
      y: this.orders.y + index * this.orders.row,
    }));
  }

  get leaderButtons() {
    const { width, height, portrait } = this;
    const across = portrait ? 2 : 4;
    const wide = portrait ? 290 : 222;
    const tall = portrait ? 330 : 340;
    const gap = 14;
    const left = (width - across * wide - (across - 1) * gap) / 2;
    const top = portrait ? 180 : (height - tall) / 2 + 40;
    return LEADERS.map(({ key }, index) => ({
      key,
      index,
      x: left + (index % across) * (wide + gap),
      y: top + Math.floor(index / across) * (tall + gap),
      width: wide,
      height: tall,
    }));
  }

  get designCards() {
    const { x, y, width, height } = this.cards;
    const gap = 8;
    const wide = (width - gap * (DESIGNS.length - 1)) / DESIGNS.length;
    return DESIGNS.map((kind, index) => ({
      kind,
      x: x + index * (wide + gap),
      y,
      width: wide,
      height,
    }));
  }

  get buttons() {
    if (this.phase === "leader") {
      return [];
    }
    if (this.phase === "land") {
      return this.landButtons;
    }
    if (!this.canCommand) {
      return [this.speedButton, ...this.acceptButton, ...this.offerButton];
    }

    return [
      this.speedButton,
      ...this.acceptButton,
      ...this.rows.flatMap((row) =>
        this.stepper(row, this.selected[row.job] < 1, this.selected.idle < 1)
      ),
      {
        action: "send",
        label:
          this.sending === "army"
            ? text("choose_target")
            : text("send", { count: Math.floor(this.selected.army) }),
        note: this.armsNote,
        ...this.sendAt,
        strong: true,
        off: this.selected.army < 1,
      },
      ...this.missileButton,
    ];
  }

  // Which weapons the army of this land really carries: "12 Pike · 3 Unarmed".
  get armsNote() {
    const { army, arms } = this.selected;
    return [...listArms(arms), [-1, army - armedMen(arms)]]
      .map(([level, men]) => [level, Math.round(men)])
      .filter(([, men]) => men > 0)
      .slice(0, 3)
      .map(([level, men]) => `${men} ${text(`arms.${level}`)}`)
      .join(" · ");
  }

  get speedButton() {
    return {
      action: "speed",
      label: text("speed", { speed: this.speed }),
      x: this.view.x + 144,
      y: this.view.y + 12,
      width: 46,
      height: 38,
      small: true,
    };
  }

  get landButtons() {
    const [row] = this.rows;
    return [
      ...this.stepper(
        row,
        this.landing <= FEWEST_MEN,
        this.landing >= this.menLeft
      ),
      { action: "send", label: text("land"), ...this.sendAt, strong: true },
    ];
  }

  get missileButton() {
    const { player, world } = this;
    if (!player.weapons.includes(NUCLEAR)) {
      return [];
    }
    const ready = world.canLaunch(player);
    return [
      {
        action: "special",
        label:
          this.sending === "missile"
            ? text("choose_strike")
            : world.time < player.nukeFrom
              ? text("missile_wait", {
                  seconds: Math.ceil(player.nukeFrom - world.time),
                })
              : text("missile", { cost: NUKE_COST }),
        ...this.specialAt,
        alarm: true,
        off: !ready,
      },
    ];
  }

  // The rival whose own offer still stands, if any.
  get suitor() {
    const { world, player } = this;
    return world.players.find(
      (rival) =>
        world.time < rival.offersUntil && world.canOffer(player, rival)
    );
  }

  get acceptButton() {
    const { suitor, view } = this;
    if (!suitor) {
      return [];
    }
    const { key } = LEADERS[suitor.leader];
    return [
      {
        action: "accept",
        label: text("accept", { name: text(`leaders.${key}.name`) }),
        x: view.x + view.width / 2 - 125,
        y: view.y + 60,
        width: 250,
        height: 46,
        strong: true,
      },
    ];
  }

  get offerButton() {
    const { owner } = this.selected;
    const { player, world } = this;
    const alive = world.players.filter(({ id }) => world.isAlive(id));
    // With only one rival left there is nobody to fight together.
    if (owner === null || player.ally === owner || alive.length <= 2) {
      return [];
    }
    return [
      {
        action: "special",
        label: text("offer"),
        ...this.sendAt,
        strong: true,
        off: !world.canOffer(player, world.players[owner]),
      },
    ];
  }

  // The two buttons that take a man off or put one on.
  stepper({ job, y }, least, most) {
    const { x, width, button: size } = this.orders;
    const right = x + width;
    const square = { width: size + 10, height: size };
    return [
      {
        action: `${job}:less`,
        label: "−",
        x: right - square.width * 2 - 6,
        y,
        off: least,
        ...square,
      },
      {
        action: `${job}:more`,
        label: "+",
        x: right - square.width,
        y,
        off: most,
        ...square,
      },
    ];
  }

  layOut() {
    const { portrait, width, height } = this;
    if (portrait) {
      this.view = { x: 0, y: 0, width, height: 420 };
      this.cards = { x: 8, y: 426, width: 624, height: 74 };
      this.map = { x: 8, y: 508, width: 272, height: 218 };
      this.info = { x: 14, y: 736, width: 260 };
      this.orders = { x: 294, y: 508, width: 338, row: 62, button: 56 };
      this.sendAt = { x: 294, y: 818, width: 338, height: 56 };
      this.specialAt = { x: 294, y: 880, width: 338, height: 52 };
    } else {
      this.view = { x: 256, y: 0, width: width - 256, height };
      this.cards = { x: 266, y: 556, width: 684, height: 76 };
      this.map = { x: 8, y: 8, width: 240, height: 186 };
      this.info = { x: 12, y: 202, width: 232 };
      this.orders = { x: 12, y: 346, width: 232, row: 39, button: 34 };
      this.sendAt = { x: 12, y: 542, width: 232, height: 44 };
      this.specialAt = { x: 12, y: 591, width: 232, height: 40 };
    }
  }

  tribe(id) {
    return TRIBES[this.world.players[id].leader];
  }

  startIsland(island) {
    this.world = new World({
      island,
      random: this.random,
      leader: this.choosing ?? 0,
      onEvent: (event, about) => this.announce(event, about),
    });
    this.scene = new Scene({
      ...(this.portrait
        ? { left: 32, top: 78, bottom: 498 }
        : { left: 0, top: 0, bottom: 546 }),
      colours: this.world.players.map(({ leader }) => TRIBES[leader].cloth),
    });
    this.nextIslandIn = null;
    this.sending = null;
    this.following = null;
    this.repeating = null;
    this.waited = 0;
    this.shapeLand();
    this.selected = this.world.owned(PLAYER)[0];
    // Share the men out over the islands that are left in this epoch.
    const islands = ISLANDS_PER_EPOCH - ((island - 1) % ISLANDS_PER_EPOCH);
    this.landing =
      island === LAST_ISLAND ? this.menLeft : Math.ceil(this.menLeft / islands);
    this.selected.idle = this.landing;
    preloadLands(island);
    this.preloadEpoch();
  }

  // Fetches what this epoch and the next one look like.
  preloadEpoch() {
    const { epoch } = this.player;
    this.preloaded = epoch;
    [epoch - 1, epoch, epoch + 1]
      .filter((other) => other >= 0 && other <= LAST_EPOCH)
      .forEach((other) => {
        const names = [`men-${other}`, `tower-${other}`];
        Object.entries(BUILDINGS).forEach(([name, { from }]) => {
          if (other >= from) {
            names.push(`${name}-${other}`);
          }
        });
        // Soldiers who still carry something older.
        const { weapons, defence } = this.player;
        [...weapons, defence]
          .filter((level) => level >= 0 && level < other)
          .filter((level) => other - level <= EPOCHS_AHEAD)
          .forEach((level) => names.push(`men-${other}-${level}`));
        preload(names.flatMap((name) => [name, `${name}-tint`]));
      });
  }

  step(dt, { pressed, held = pressed, taps = [], down = false }) {
    this.time += dt;
    if (this.answer && this.time >= this.answer.at) {
      const { mood, id } = this.answer;
      this.leaderSays(mood, id, { after: true });
    }

    if (this.endingIn !== null) {
      this.endingIn -= dt;
      this.over = this.endingIn <= 0;
      return;
    }
    if (this.nextIslandIn !== null) {
      this.nextIslandIn -= dt;
      if (this.nextIslandIn <= 0) {
        this.startIsland(this.world.island + (this.world.won ? 1 : 0));
        this.phase = "land";
      }
      return;
    }
    if (this.phase !== "play") {
      this.stepChoice(dt, { pressed, held, taps, down });
      return;
    }

    taps.forEach((point) => this.tap(point));
    pressed.forEach((action) => {
      this.act(action);
      this.repeat(action, false);
    });
    this.stepRepeat(dt, held, down);
    for (let i = 0; i < this.speed; i++) {
      this.world.step(dt);
    }
    this.followArmy();
    this.stepClash(dt);
    if (this.preloaded !== this.player.epoch) {
      this.preloadEpoch();
      this.prepareVoices();
    }

    if (this.world.lost) {
      // As long as there are men left, there is another try.
      this.earned = this.score;
      this.world.points = 0;
      this.bonus = 0;
      if (this.menLeft < FEWEST_MEN) {
        this.endingIn = ENDING_SECONDS;
      } else {
        this.nextIslandIn = ISLAND_SECONDS;
      }
      this.say("defeat");
      const winner = this.world.players.find(({ id }) =>
        this.world.isAlive(id)
      );
      if (winner) {
        this.answerWith("taunt", winner.id);
      }
    } else if (this.world.won) {
      this.finishIsland();
    }
  }

  finishIsland() {
    const { island } = this.world;
    this.bonus = this.world.islandBonus();
    // Fights are worth fractions of points, and scores are whole numbers.
    const score = Math.floor(this.world.points) + this.bonus;
    this.earned += score;
    this.world.points = 0;
    this.stagesWon.push({ stage: island, score, total: this.earned });
    if (island === LAST_ISLAND) {
      this.endingIn = ISLAND_SECONDS;
    } else {
      if (epochOf(island + 1) > epochOf(island)) {
        this.menLeft += MEN_PER_EPOCH;
      }
      this.nextIslandIn = ISLAND_SECONDS;
    }
    this.say("victory");
    this.sound?.tone({ from: 392, to: 784, seconds: 0.7, type: "triangle" });
  }

  // --- choosing a leader and a first land ---

  stepChoice(dt, { pressed, held, taps, down }) {
    this.waited += dt;
    const leader = this.phase === "leader";
    const [point] = taps;
    const late =
      this.waited > (leader ? CHOOSE_LEADER_SECONDS : CHOOSE_LAND_SECONDS);

    if (leader) {
      const tapped =
        point && this.leaderButtons.find((button) => within(point, button));
      const digit = JOBS.findIndex((job) => pressed.has(job));
      const move =
        (pressed.has("right") || pressed.has("down") ? 1 : 0) -
        (pressed.has("left") || pressed.has("up") ? 1 : 0);
      this.choosing = (this.choosing + move + 4) % 4;
      if (tapped || digit >= 0) {
        this.choosing = tapped?.index ?? digit;
      }
      if (tapped || digit >= 0 || pressed.has("send") || late) {
        this.pickLeader(this.choosing);
      }
      return;
    }

    const button = point && this.buttons.find((other) => within(point, other));
    if (button) {
      this.act(button.action);
      this.repeat(button.action, true);
      return;
    }
    this.stepRepeat(dt, held, down);

    const sector = point && this.sectorAt(point);
    if (sector?.owner === null) {
      this.selected = sector;
      this.landHere();
      return;
    }
    ["left", "right", "up", "down"]
      .filter((direction) => pressed.has(direction))
      .forEach((direction) => this.moveSelection(direction));
    if (pressed.has("send") || late) {
      this.landHere();
    }
  }

  pickLeader(index) {
    this.choosing = index;
    this.startIsland(1);
    this.phase = "land";
    this.leaderSays("cry", PLAYER);
    this.prepareVoices();
  }

  landHere() {
    const chosen = this.selected;
    if (!this.world.land(chosen, this.landing)) {
      return;
    }
    this.menLeft -= this.landing;
    this.phase = "play";
    this.message = {
      text: islandName(this.world.island),
      until: this.time + 3,
    };
    this.sound?.tone({ from: 220, to: 440, seconds: 0.4, type: "triangle" });
  }

  // --- holding a button or key ---

  repeat(action, byPointer) {
    if (JOBS.includes(action.split(":")[0])) {
      this.repeating = {
        action,
        byPointer,
        wait: HOLD_DELAY,
        gap: HOLD_START,
      };
    }
  }

  stepRepeat(dt, held, down) {
    const { repeating } = this;
    if (!repeating) {
      return;
    }
    if (!(repeating.byPointer ? down : held.has(repeating.action))) {
      this.repeating = null;
      return;
    }
    repeating.wait -= dt;
    if (repeating.wait <= 0) {
      repeating.wait = repeating.gap;
      repeating.gap = Math.max(repeating.gap * HOLD_QUICKENS, HOLD_FASTEST);
      this.act(repeating.action);
    }
  }

  // The view goes along with an army, unless another land was picked since.
  followArmy() {
    const { following, world } = this;
    if (following && !world.marches.includes(following)) {
      if (this.selected === following.from && !this.sending) {
        this.selected = following.to;
      }
      this.following = null;
    }
  }

  // Fighting is only heard where the player's men are involved.
  stepClash(dt) {
    this.clashIn -= dt;
    if (this.clashIn > 0) {
      return;
    }
    const { players, sectors } = this.world;
    const siege = sectors
      .flatMap(({ owner, sieges }) =>
        sieges.map((attacker) => ({ defender: owner, attacker }))
      )
      .find(({ defender, attacker }) =>
        [defender, attacker.owner].includes(PLAYER)
      );
    if (siege && this.sound) {
      this.clashIn = 0.12 + this.random() * 0.25;
      const [[carried] = [0]] = listArms(siege.attacker.arms);
      const { defence } = players[siege.defender];
      const level = this.random() < 0.5 ? carried : Math.max(defence, 0);
      WEAPONS.find(({ from }) => level >= from).play(this.sound);
    }
  }

  // --- messages ---

  announce(event, { rival, building } = {}) {
    if (ALARMS.includes(event)) {
      if (event === "attacked" && this.time < this.quietUntil) {
        return;
      }
      this.quietUntil = this.time + ALARM_EVERY;
      this.sound?.tone({ from: 700, to: 500, seconds: 0.4, type: "square" });
    } else if (event === "epoch" || DESIGNS.includes(event)) {
      this.sound?.tone({ from: 440, to: 880, seconds: 0.5, type: "triangle" });
    } else if (["lost", "captured", "nuked", "struck"].includes(event)) {
      this.sound?.noise({ seconds: 1.1, frequency: 420, volume: 0.26 });
    }

    if (event === "offered") {
      this.leaderSays("propose", rival);
    } else if (event === "allied" || event === "refused") {
      this.leaderSays(event === "allied" ? "accept" : "refuse", rival);
    } else if (event === "lost" && building) {
      const named = Math.random() < BUILDING_LOST_CHANCE;
      this.say(named ? `${building}_lost` : "lost");
    } else {
      this.say(event);
    }

    if (event === "captured" && !this.world.isAlive(rival)) {
      this.answerWith("beaten", rival);
    } else if (
      ["attacked", "lost"].includes(event) &&
      Math.random() < TAUNT_CHANCE
    ) {
      this.answerWith("taunt", rival);
    }
  }

  // The staff of the player's leader report something.
  say(event) {
    const { key } = LEADERS[this.player.leader];
    this.utter(this.voices.staff(event, key, this.player[event]), PLAYER);
  }

  // Fetches what the staff could say next, so that they never speak too late.
  prepareVoices() {
    const { leader, epoch } = this.player;
    const files = this.voices.coming(LEADERS[leader].key, epoch);
    this.sound?.prepare(files.map(recording));
  }

  // One of the leaders speaks: the player's own or a rival.
  leaderSays(mood, id, options) {
    const { leader } = this.world.players[id];
    const line = this.voices.leader(mood, LEADERS[leader].key);
    this.utter(line, id, { ...options, leader });
  }

  answerWith(mood, id) {
    this.answer = { mood, id, at: this.time + ANSWER_AFTER };
  }

  utter({ text: key, file }, id, { leader = null, after = false } = {}) {
    const words = text(key);
    this.answer = null;
    this.message = {
      text: words,
      until: this.time + MESSAGE_SECONDS,
      leader,
    };
    this.speaker = id;
    this.talkUntil = this.time + TALK_SECONDS;
    this.sound?.speak(words, recording(file), { after });
  }

  // While the game is paused.
  onPause() {
    if (this.phase === "play") {
      this.say("pause");
    }
  }

  tap(point) {
    const button = this.buttons.find((other) => within(point, other));
    if (button) {
      this.act(button.action);
      this.repeat(button.action, true);
      return;
    }
    const card = this.designCards.find((other) => within(point, other));
    if (card) {
      this.design(card.kind);
      return;
    }
    const sector = this.sectorAt(point);
    if (sector) {
      this.choose(sector);
    }
  }

  sectorAt(point) {
    return this.world.sectors.find(({ corners }) =>
      this.contains(corners, point)
    );
  }

  design(kind) {
    if (this.world.design(this.player, kind)) {
      this.sound?.tone({ from: 660, seconds: 0.06, volume: 0.05 });
    }
  }

  choose(sector) {
    const { sending, world } = this;
    this.sending = null;
    if (sending === "army" && this.canCommand) {
      if (world.send(this.selected, sector)) {
        this.following = world.marches.at(-1);
        this.sound?.tone({ from: 300, to: 420, seconds: 0.15 });
        return;
      }
    } else if (sending === "missile") {
      if (world.launch(this.player, this.selected, sector)) {
        this.sound?.noise({ seconds: 2, frequency: 900, volume: 0.22 });
        return;
      }
    }
    this.selected = sector;
  }

  act(action) {
    const { world, selected } = this;
    const [job, change] = action.split(":");

    if (["left", "right", "up", "down"].includes(action)) {
      this.moveSelection(action);
    } else if (job === "land") {
      this.landing = Math.min(
        Math.max(this.landing + (change === "less" ? -1 : 1), FEWEST_MEN),
        this.menLeft
      );
      this.world.owned(PLAYER)[0].idle = this.landing;
    } else if (this.phase === "land") {
      if (action === "send") {
        this.landHere();
      }
    } else if (action === "accept") {
      if (this.suitor) {
        world.offerAlliance(this.player, this.suitor);
      }
    } else if (action === "speed") {
      this.speed = (this.speed % SPEEDS) + 1;
    } else if (action === "design") {
      const open = DESIGNS.filter(
        (kind) => !world.hasDesigned(this.player, kind)
      );
      const next = open.indexOf(this.player.project) + 1;
      this.design(open[next % open.length]);
    } else if (!this.canCommand) {
      if (action === "special" && this.offerButton.length) {
        world.offerAlliance(this.player, world.players[selected.owner]);
      }
    } else if (action === "send") {
      const ready = !this.sending && selected.army >= 1;
      this.sending = ready ? "army" : null;
    } else if (action === "special") {
      const ready = !this.sending && world.canLaunch(this.player);
      this.sending = ready ? "missile" : null;
    } else if (action === "rest") {
      JOBS.forEach((name) => world.assign(selected, name, -Infinity));
    } else {
      if (world.assign(selected, job, change === "less" ? -1 : 1)) {
        this.sound?.tone({ from: 520, seconds: 0.05, volume: 0.04 });
      }
    }
  }

  // The arrow keys jump to the nearest land on that side.
  moveSelection(direction) {
    const [dx, dy] = {
      left: [-1, 0],
      right: [1, 0],
      up: [0, -1],
      down: [0, 1],
    }[direction];
    const { column, row } = this.selected;
    const [next] = this.world.sectors
      .map((sector) => {
        const [x, y] = [sector.column - column, sector.row - row];
        const ahead = x * dx + y * dy;
        const aside = Math.abs(x * dy) + Math.abs(y * dx);
        return { sector, ahead, cost: ahead + aside * 3 };
      })
      .filter(({ ahead }) => ahead > 0)
      .sort((a, b) => a.cost - b.cost);
    if (next) {
      if (this.phase === "play") {
        this.choose(next.sector);
      } else {
        this.selected = next.sector;
      }
    }
  }

  // --- layout ---

  // Sectors share jittered corners, which makes a grid look like land.
  shapeLand() {
    const margin = 13;
    const stepX = (this.map.width - margin * 2) / COLUMNS;
    const stepY = (this.map.height - margin * 2) / ROWS;
    const corners = [];
    for (let row = 0; row <= ROWS; row++) {
      for (let column = 0; column <= COLUMNS; column++) {
        corners.push({
          x:
            this.map.x +
            margin +
            (column + (this.random() - 0.5) * 0.34) * stepX,
          y: this.map.y + margin + (row + (this.random() - 0.5) * 0.34) * stepY,
        });
      }
    }
    const corner = (column, row) => corners[row * (COLUMNS + 1) + column];

    this.world.sectors.forEach((sector) => {
      const { column, row } = sector;
      sector.corners = [
        corner(column, row),
        corner(column + 1, row),
        corner(column + 1, row + 1),
        corner(column, row + 1),
      ];
      sector.x = sector.corners.reduce((sum, { x }) => sum + x, 0) / 4;
      sector.y = sector.corners.reduce((sum, { y }) => sum + y, 0) / 4;
    });
  }

  contains(corners, { x, y }) {
    let inside = false;
    corners.forEach((a, i) => {
      const b = corners[(i + 1) % corners.length];
      if (
        a.y > y !== b.y > y &&
        x < ((b.x - a.x) * (y - a.y)) / (b.y - a.y) + a.x
      ) {
        inside = !inside;
      }
    });
    return inside;
  }

  // --- drawing ---

  draw(context) {
    context.lineJoin = "round";
    context.lineCap = "round";
    this.drawSpace(context);
    if (this.phase === "leader") {
      this.drawLeaders(context);
      return;
    }

    this.scene.show(this.world, this.selected, this.time);
    this.scene.draw(context, this.view);
    this.drawViewText(context);
    this.designCards.forEach((card) => this.drawDesign(context, card));

    this.drawMap(context);
    this.drawInfo(context);
    this.buttons.forEach((button) => this.drawButton(context, button));
  }

  write(
    context,
    words,
    x,
    y,
    { size = 20, colour = COLOURS.text, align = "left", limit, dark } = {}
  ) {
    context.font = `600 ${size}px ${FONT}`;
    context.textAlign = align;
    context.textBaseline = "middle";
    if (!dark) {
      context.fillStyle = "rgb(0 0 0 / 70%)";
      context.fillText(words, x + 1, y + 1.5, limit);
    }
    context.fillStyle = colour;
    context.fillText(words, x, y, limit);
  }

  // --- space, and the panels that float in it ---

  drawSpace(context) {
    this.space ??= this.makeSpace();
    context.drawImage(this.space, 0, 0);
    // A few of the stars twinkle.
    this.stars.forEach(({ x, y, size, phase }) => {
      const glint = size * (0.7 + 0.3 * Math.sin(this.time * 2 + phase));
      context.fillStyle = "#ffffff";
      context.fillRect(x - glint, y - 0.75, glint * 2, 1.5);
      context.fillRect(x - 0.75, y - glint, 1.5, glint * 2);
      context.fillStyle = "rgb(140 190 255 / 45%)";
      context.beginPath();
      context.arc(x, y, glint * 0.38, 0, Math.PI * 2);
      context.fill();
    });
  }

  makeSpace() {
    const { width, height } = this;
    const canvas = makeCanvas(width, height);
    const context = canvas.getContext("2d");
    context.fillStyle = "#02020a";
    context.fillRect(0, 0, width, height);
    const spread = (size) =>
      (Math.random() + Math.random() + Math.random() - 1.5) * size;
    // Clouds of blue dust.
    for (let cloud = 0; cloud < 9; cloud++) {
      const x = Math.random() * width;
      const y = Math.random() * height;
      const size = 110 + Math.random() * 190;
      for (let i = 0; i < 2600; i++) {
        context.fillStyle = ["#1a2a9c", "#101a66", "#3f5fe0", "#0b1040"][i % 4];
        const dot = i % 9 ? 1.5 : 2.5;
        context.fillRect(x + spread(size), y + spread(size), dot, dot);
      }
    }
    // The bright ones stay clear of the words on the panel.
    const { view } = this;
    this.stars = Array.from({ length: 11 }, () => ({
      x: view.x + Math.random() * view.width,
      y: view.y + Math.random() * view.height,
      size: 5 + Math.random() * 8,
      phase: Math.random() * 6,
    }));
    return canvas;
  }

  panel(context, { x, y, width, height }) {
    const fill = context.createLinearGradient(0, y, 0, y + height);
    fill.addColorStop(0, "rgb(38 46 84 / 88%)");
    fill.addColorStop(1, "rgb(14 18 40 / 88%)");
    context.fillStyle = fill;
    context.fillRect(x, y, width, height);
  }

  // Light comes from the upper left. sunk turns a raised edge into a hollow.
  bevel(context, { x, y, width, height }, { sunk = false, depth = 3 } = {}) {
    const light = "rgb(255 255 255 / 34%)";
    const shade = "rgb(0 0 0 / 55%)";
    const edge = (colour, points) => {
      context.fillStyle = colour;
      context.beginPath();
      points.forEach(([px, py]) => context.lineTo(px, py));
      context.fill();
    };
    const [r, b] = [x + width, y + height];
    edge(sunk ? shade : light, [
      [x, b],
      [x, y],
      [r, y],
      [r - depth, y + depth],
      [x + depth, y + depth],
      [x + depth, b - depth],
    ]);
    edge(sunk ? light : shade, [
      [r, y],
      [r, b],
      [x, b],
      [x + depth, b - depth],
      [r - depth, b - depth],
      [r - depth, y + depth],
    ]);
  }

  well(context, box) {
    context.fillStyle = "rgb(8 10 14 / 62%)";
    context.fillRect(box.x, box.y, box.width, box.height);
    this.bevel(context, box, { sunk: true, depth: 2 });
  }

  bar(context, x, y, width, share, colour = COLOURS.accent) {
    context.fillStyle = COLOURS.line;
    context.fillRect(x, y, width, 8);
    context.fillStyle = colour;
    context.fillRect(x, y, width * Math.min(Math.max(share, 0), 1), 8);
    context.fillStyle = "rgb(255 255 255 / 30%)";
    context.fillRect(x, y, width * Math.min(Math.max(share, 0), 1), 2);
  }

  portraitOf(context, leader, box, talking = false) {
    context.save();
    context.beginPath();
    context.rect(box.x, box.y, box.width, box.height);
    context.clip();
    const glow = context.createLinearGradient(0, box.y, 0, box.y + box.height);
    glow.addColorStop(0, TRIBES[leader].land);
    glow.addColorStop(1, "#0d0f14");
    context.fillStyle = glow;
    context.fillRect(box.x, box.y, box.width, box.height);
    const heads = art("leaders");
    if (heads) {
      // Each head is 300 wide, with the talking ones in the second row.
      const mouth = talking && Math.floor(this.time * 9) % 2 ? 300 : 0;
      const size = Math.min(box.height * 1.1, box.width * 1.36);
      context.drawImage(
        heads,
        leader * 300,
        mouth,
        300,
        300,
        box.x + box.width / 2 - size / 2,
        box.y + box.height - size * 0.86,
        size,
        size
      );
    }
    context.restore();
    this.bevel(context, box, { sunk: true, depth: 2 });
  }

  drawLeaders(context) {
    const { width, portrait } = this;
    this.write(context, text("choose_leader"), width / 2, portrait ? 90 : 64, {
      align: "center",
      size: portrait ? 46 : 50,
      colour: COLOURS.accent,
      limit: width - 40,
    });
    this.leaderButtons.forEach((button) => {
      const { x, y, height, key, index } = button;
      const chosen = index === this.choosing;
      this.panel(context, button);
      this.bevel(context, button, { depth: 4 });
      this.portraitOf(
        context,
        index,
        {
          x: x + 12,
          y: y + 12,
          width: button.width - 24,
          height: height - 100,
        },
        chosen
      );
      if (chosen) {
        context.strokeStyle = COLOURS.accent;
        context.lineWidth = 4;
        context.strokeRect(x, y, button.width, height);
      }
      const middle = x + button.width / 2;
      const limit = button.width - 20;
      this.write(
        context,
        text(`leaders.${key}.name`),
        middle,
        y + height - 64,
        {
          align: "center",
          size: 32,
          colour: TRIBES[index].light,
          limit,
        }
      );
      this.write(
        context,
        text(`leaders.${key}.about`),
        middle,
        y + height - 30,
        { align: "center", size: 19, colour: COLOURS.muted, limit }
      );
    });
  }

  // --- the island ---

  drawMap(context) {
    const { sectors, marches, missiles } = this.world;
    // The coast glows, and the island floats in space.
    [
      ["#1c3fd6", 15],
      ["#4f86ff", 9],
      ["#e6f1ff", 5],
    ].forEach(([colour, width]) => {
      context.strokeStyle = colour;
      context.lineWidth = width;
      sectors.forEach(({ corners }) => {
        this.outline(context, corners);
        context.stroke();
      });
    });
    sectors.forEach((sector) => this.drawLand(context, sector));
    this.drawSelection(context);
    sectors.forEach((sector) => this.drawSector(context, sector));
    marches.forEach((march) => this.drawMarch(context, march));
    missiles.forEach((missile) => this.drawMissile(context, missile));
  }

  outline(context, corners) {
    context.beginPath();
    corners.forEach(({ x, y }) => context.lineTo(x, y));
    context.closePath();
  }

  drawLand(context, sector) {
    const { corners, owner, sieges } = sector;
    const land =
      owner === null
        ? GROUND[(this.world.island - 1) % GROUND.length]
        : this.tribe(owner).land;
    const [top, , bottom] = corners;
    const shade = context.createLinearGradient(
      top.x,
      top.y,
      bottom.x,
      bottom.y
    );
    shade.addColorStop(0, `color-mix(in srgb, ${land} 78%, white)`);
    shade.addColorStop(1, `color-mix(in srgb, ${land} 82%, black)`);
    this.outline(context, corners);
    context.fillStyle = shade;
    context.fill();
    context.strokeStyle = "rgb(0 0 0 / 55%)";
    context.lineWidth = 1.5;
    context.stroke();
    // A land under attack flashes.
    if (sieges.length && Math.floor(this.time * 5) % 2 === 0) {
      context.fillStyle = this.tribe(sieges[0].owner).light;
      context.globalAlpha = 0.6;
      context.fill();
      context.globalAlpha = 1;
    }
  }

  drawSelection(context) {
    const { sending, selected, world, player } = this;
    world.sectors
      .filter((sector) =>
        this.phase === "land"
          ? sector.owner === null
          : sending === "army"
            ? world.canSend(selected, sector)
            : sending === "missile" && world.canStrike(player, sector)
      )
      .forEach(({ corners }) => {
        this.outline(context, corners);
        const pulse = 26 + Math.sin(this.time * 6) * 14;
        context.fillStyle = `rgb(255 255 255 / ${pulse}%)`;
        context.fill();
      });
    this.outline(context, selected.corners);
    context.strokeStyle = COLOURS.text;
    context.lineWidth = 3;
    context.stroke();
  }

  drawSector(context, sector) {
    if (sector.owner === null) {
      return;
    }
    const men = String(Math.floor(this.world.men(sector)));
    this.write(context, men, sector.x, sector.y + 1, {
      align: "center",
      size: 21,
    });
  }

  drawMarch(context, { owner, men, from, to, progress }) {
    const x = from.x + (to.x - from.x) * progress;
    const y = from.y + (to.y - from.y) * progress;
    context.beginPath();
    context.arc(x, y, 11, 0, Math.PI * 2);
    context.fillStyle = this.tribe(owner).light;
    context.fill();
    context.strokeStyle = COLOURS.line;
    context.lineWidth = 2;
    context.stroke();
    this.write(context, String(Math.ceil(men)), x, y + 1, {
      align: "center",
      size: 14,
      colour: COLOURS.line,
      dark: true,
    });
  }

  drawMissile(context, { from, to, progress }) {
    const spot = (share) => ({
      x: from.x + (to.x - from.x) * share,
      y: from.y + (to.y - from.y) * share - Math.sin(share * Math.PI) * 46,
    });
    context.beginPath();
    for (let share = 0; share <= progress; share += 0.04) {
      const { x, y } = spot(share);
      context.lineTo(x, y);
    }
    context.strokeStyle = "rgb(255 255 255 / 75%)";
    context.lineWidth = 2;
    context.stroke();
    const { x, y } = spot(progress);
    context.beginPath();
    context.arc(x, y, 5, 0, Math.PI * 2);
    context.fillStyle = COLOURS.alarm;
    context.fill();
  }

  // --- the words over the close-up ---

  plate(context, x, y, width, height) {
    context.fillStyle = "rgb(8 11 18 / 66%)";
    context.fillRect(x, y, width, height);
    this.bevel(context, { x, y, width, height }, { depth: 1.5 });
  }

  drawViewText(context) {
    const { x, y, width } = this.view;
    const middle = x + width / 2;
    this.plate(context, x + 12, y + 12, 124, 38);
    this.write(context, this.score.toLocaleString("en-GB"), x + 22, y + 32, {
      size: 27,
      limit: 104,
    });
    this.plate(context, x + width - 172, y + 12, 160, 38);
    this.write(context, islandName(this.world.island), x + width - 92, y + 32, {
      align: "center",
      limit: 146,
    });
    this.drawStrength(context, middle, y + 12);

    const message = this.time < this.message?.until ? this.message : null;
    const words =
      message?.text ?? (this.phase === "land" ? text("choose_land") : null);
    if (words) {
      const top = (this.portrait ? y + this.view.height : this.cards.y) - 46;
      this.plate(context, x + 12, top, width - 24, 38);
      const { leader = null } = message ?? {};
      const face = leader === null ? 0 : 72;
      this.write(context, words, middle + face / 2, top + 20, {
        align: "center",
        size: 25,
        colour: face ? TRIBES[leader].light : COLOURS.accent,
        limit: width - 60 - face,
      });
      if (face) {
        const box = { x: x + 16, y: top - 42, width: 72, height: 78 };
        const talking = this.time < this.talkUntil;
        this.portraitOf(context, leader, box, talking);
      }
    }
    if (this.bonus && this.nextIslandIn !== null) {
      const top = y + this.view.height / 2 - 80;
      this.plate(context, middle - 130, top, 260, 80);
      const bonus = `+${this.bonus.toLocaleString("en-GB")}`;
      this.write(context, bonus, middle, top + 42, {
        align: "center",
        size: 54,
      });
    }
  }

  // In a battle: how many men each side has left.
  drawStrength(context, middle, top) {
    const { owner, sieges } = this.selected;
    if (!sieges.length) {
      return;
    }
    const sides = [{ owner, men: this.world.men(this.selected) }, ...sieges];
    const wide = 62;
    const left = middle - (sides.length * wide) / 2;
    this.plate(context, left - 6, top, sides.length * wide + 12, 38);
    sides.forEach((side, index) =>
      this.write(
        context,
        String(Math.ceil(side.men)),
        left + (index + 0.5) * wide,
        top + 20,
        { align: "center", size: 28, colour: this.tribe(side.owner).light }
      )
    );
  }

  // --- designs ---

  drawDesign(context, card) {
    const { kind, x, y, width, height } = card;
    const { player, world } = this;
    const { epoch, project, progress } = player;
    const done = world.hasDesigned(player, kind);
    const active = !done && project === kind;

    this.panel(context, card);
    this.bevel(context, card, { sunk: active });
    if (active) {
      context.strokeStyle = COLOURS.accent;
      context.lineWidth = 2.5;
      context.strokeRect(x + 1, y + 1, width - 2, height - 2);
    }
    const icon = { x: x + 8, y: y + 8, width: 56, height: height - 16 };
    this.well(context, icon);
    this.drawIcon(context, kind, epoch, icon);

    const left = x + 72;
    const limit = width - 80;
    this.write(context, text(`designs.${kind}`), left, y + 17, {
      size: 16,
      colour: active ? COLOURS.accent : COLOURS.muted,
      limit,
    });
    this.write(context, text(`${kind}s.${epoch}`), left, y + 37, {
      size: 21,
      limit,
    });
    const share = done ? 1 : progress[kind] / world.designCost(player);
    this.bar(
      context,
      left,
      y + height - 20,
      limit,
      share,
      done ? "#5fd47a" : COLOURS.accent
    );
  }

  // The weapon in use, the same for defence, or the tower itself.
  drawIcon(context, kind, epoch, box) {
    const colour = this.tribe(PLAYER).cloth;
    context.save();
    context.beginPath();
    context.rect(box.x + 2, box.y + 2, box.width - 4, box.height - 4);
    context.clip();
    const x = box.x + box.width / 2;
    const floor = box.y + box.height - 4;
    const machine = {
      4: "catapult",
      5: "cannon",
      6: "biplane",
      7: "jet",
      8: "missile",
      9: "saucer",
    }[epoch];
    if (kind === "shield") {
      const tower = art(`tower-${epoch}`, colour);
      drawFrame(context, tower, SHEETS.tower, 0, x, floor - 13, {
        scale: 0.36,
      });
    } else if (kind === "weapon" && machine) {
      const source = art("machines", colour);
      const [frame] = MACHINES[machine];
      const scale = machine === "missile" ? 0.62 : 0.5;
      drawFrame(context, source, SHEETS.machines, frame, x - 3, floor - 5, {
        scale,
      });
    } else {
      const pose = kind === "weapon" ? "aim" : "defendAim";
      drawFrame(
        context,
        art(`men-${epoch}`, colour),
        SHEETS.men,
        POSES[pose][0],
        x - 6,
        floor - 1,
        { scale: 1.45 }
      );
    }
    context.restore();
  }

  // --- the panel ---

  drawInfo(context) {
    const { world, selected, player, portrait } = this;
    const { x, y, width } = this.info;
    const face = { x, y, width: 66, height: 72 };
    // The panel shows whoever lives in the selected land.
    const shown = selected.owner ?? PLAYER;
    const { leader, epoch } = world.players[shown];
    const talking = this.time < this.talkUntil && shown === this.speaker;
    this.portraitOf(context, leader, face, talking);

    const left = x + 76;
    const limit = width - 76;
    this.write(
      context,
      text(`leaders.${LEADERS[leader].key}.name`),
      left,
      y + 12,
      {
        size: 20,
        colour: TRIBES[leader].light,
        limit,
      }
    );
    this.write(context, text(`epochs.${epoch}`), left, y + 36, {
      size: 23,
      colour: COLOURS.accent,
      limit,
    });
    this.write(context, text(`years.${epoch}`), left, y + 59, {
      size: 18,
      colour: COLOURS.muted,
      limit,
    });

    const lines = [];
    if (this.canCommand) {
      lines.push(
        ["idle", Math.floor(selected.idle)],
        ["minerals", Math.floor(player.minerals)]
      );
    } else if (selected.owner !== null) {
      lines.push(["men", Math.floor(world.men(selected))]);
    }
    if (selected.owner !== null) {
      lines.push(["tower", Math.ceil(selected.tower)]);
    }
    // Nobody knows about the ore below before there are mines.
    if (player.epoch >= BUILDINGS.mine.from) {
      lines.push(["ore", Math.ceil(selected.deposit)]);
    }
    const box = { x, y: y + 80, width, height: portrait ? 66 : 58 };
    this.well(context, box);
    lines.forEach(([key, count], index) => {
      const column = index % 2;
      const row = Math.floor(index / 2);
      this.write(
        context,
        text(key, { count }),
        x + 8 + column * (width / 2),
        box.y + box.height * (row ? 0.74 : 0.28),
        {
          size: 19,
          colour: key === "minerals" ? COLOURS.accent : COLOURS.text,
          limit: width / 2 - 14,
        }
      );
    });
    if (portrait) {
      this.write(context, text("idle_hint"), x, y + 166, {
        size: 18,
        colour: COLOURS.muted,
        limit: width,
      });
    }

    if (this.phase === "land") {
      this.drawLanding(context);
    } else if (this.canCommand) {
      this.drawOrders(context);
    } else {
      this.drawForeignLand(context);
    }
  }

  drawLanding(context) {
    const { x, y, width, row } = this.orders;
    this.drawCount(context, y, text("men_to_land"), this.landing);
    this.write(
      context,
      text("men_left", { count: this.menLeft - this.landing }),
      x + 2,
      y + row * 1.4,
      { size: 19, colour: COLOURS.muted, limit: width }
    );
  }

  drawOrders(context) {
    const { selected, world } = this;
    const next = world.nextBuilding(selected);
    this.rows.forEach(({ job, y }) => {
      const building = job === "build" && next;
      const label = text(building ? `builds.${next}` : `jobs.${job}`);
      this.drawCount(context, y, label, Math.floor(selected[job]));
      if (building) {
        const { x, button } = this.orders;
        this.bar(context, x + 2, y + button - 5, 90, selected.built[next]);
      }
    });
  }

  // What a row of buttons is for, and how many men there are.
  drawCount(context, y, label, count) {
    const { x, width, button } = this.orders;
    const right = x + width - (button + 10) * 2 - 14;
    const middle = y + button / 2 + 1;
    this.write(context, String(count), right, middle, {
      align: "right",
      size: this.portrait ? 30 : 25,
      colour: COLOURS.accent,
    });
    this.write(context, label, x + 2, middle, {
      size: this.portrait ? 21 : 18,
      limit: right - x - (count > 9 ? 38 : 24),
    });
  }

  drawForeignLand(context) {
    const { selected, player } = this;
    const { x, y, width } = this.orders;
    const { owner } = selected;
    const words =
      owner === null
        ? text("empty_land")
        : player.ally === owner
          ? text("ally")
          : text("rival");
    this.write(context, words, x, y + 18, {
      size: 24,
      colour: owner === null ? COLOURS.muted : this.tribe(owner).light,
      limit: width,
    });
  }

  drawButton(context, button) {
    const { x, y, width, height, label, note, strong, alarm, off } = button;
    const [top, bottom] =
      off || !(strong || alarm)
        ? ["#646c7c", "#3a404c"]
        : strong
          ? ["#ffe257", "#e0a800"]
          : ["#ff6a5c", "#b3201c"];
    const fill = context.createLinearGradient(0, y, 0, y + height);
    fill.addColorStop(0, top);
    fill.addColorStop(1, bottom);
    context.fillStyle = fill;
    context.fillRect(x, y, width, height);
    this.bevel(context, button);
    const wide = strong || alarm;
    const onYellow = strong && !off;
    const style = {
      align: "center",
      colour: off ? "#98a0ae" : onYellow ? "#1b1606" : COLOURS.text,
      dark: onYellow,
      limit: width - 14,
    };
    const middle = y + height / 2 + 1;
    this.write(context, label, x + width / 2, middle - (note ? 8 : 0), {
      ...style,
      size: wide ? 22 : button.small ? 20 : 34,
    });
    if (note) {
      this.write(context, note, x + width / 2, middle + 12, {
        ...style,
        size: 16,
      });
    }
  }
}
