import { i18n } from "discourse-i18n";
import { asset } from "../asset.js";
import { recordedSongs } from "../songs/recorded.js";
import SoundSet from "../sound-set.js";
import { art, drawFrame, preload, SHEETS } from "./epochs/art.js";
import { drawElement } from "./epochs/elements.js";
import Panel, { PAGES } from "./epochs/panel.js";
import { ELEMENTS } from "./epochs/recipes.js";
import Scene, { preloadLands, WIDTH as SCENE_WIDTH } from "./epochs/scene.js";
import { MACHINES, POSES } from "./epochs/soldiers.js";
import Voices from "./epochs/voices.js";
import World, {
  armedMen,
  BUILDINGS,
  EPOCHS_AHEAD,
  ISLANDS_PER_EPOCH,
  LAST_EPOCH,
  LAST_ISLAND,
  LEADERS,
  listArms,
  PLAYER,
} from "./epochs/world.js";

// Epochs: lead a tribe, dig up elements, design your way through the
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
const SPEEDS = [1, 3, 9];
// Nobody fights the last battle alone.
const FEWEST_LAST_MEN = 20;
// Those who live in the last epoch when an island is won sleep until the last
// battle, but not all of them wake up.
const SLEEPERS = 0.5;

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
// How many recordings there are of every sound, apart from the speech. The
// weapons of every epoch sound different: w0 are clubs, w9 is the last.
const SOUNDS = new SoundSet("epochs-sounds", {
  w0: 3,
  w1: 3,
  w2: 4,
  w3: 3,
  w4: 2,
  w5: 3,
  w6: 2,
  w7: 2,
  w8: 2,
  w9: 3,
  blast: 3,
  collapse: 1,
  fall: 3,
  launch: 1,
  nuke: 1,
  hammer: 4,
  pick: 4,
  engine: 1,
  epoch: 1,
  design: 1,
  done: 1,
  built: 1,
  produced: 1,
  attacked: 1,
  incoming: 1,
  captured: 1,
  lost: 1,
  settled: 1,
  victory: 1,
  defeat: 1,
  allied: 1,
  broken: 1,
  offered: 1,
  click: 1,
  man: 1,
  back: 1,
  page: 1,
  refuse: 1,
  arm: 1,
  place: 1,
  mend: 1,
  march: 1,
  speed: 1,
  sleep: 1,
  land: 1,
});
// How the buttons sound.
const BUTTONS = {
  page: "page",
  mend: "mend",
  suspend: "sleep",
  rest: "back",
  more: "man",
  less: "back",
  defend: "place",
};
const CAN_REFUSE = ["blueprint", "product", "site", "mend", "suspend"];
// What is heard along with the words when something happens.
const EVENTS = {
  weapon: "design",
  defence: "design",
  shield: "design",
  researched: "done",
  lab: "built",
  mine: "built",
  factory: "built",
  destroyed: "collapse",
  struck: "nuke",
  nuked: "nuke",
  deterred: "launch",
  crumbling: "collapse",
  refused: "refuse",
  repelled: "settled",
};
const ALARMS = ["attacked", "incoming"];
// What needs the player's attention at once.
const SLOW_DOWN = ["attacked", "incoming", "crumbling"];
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

// All islands of the epoch that starts with this one.
function islandsWith(first) {
  const count = Math.min(ISLANDS_PER_EPOCH, LAST_ISLAND - first + 1);
  return Array.from({ length: count }, (_, index) => first + index);
}

export default class Epochs {
  static music = recordedSongs("epochs-music", [
    { name: "Old Gods", file: "soundtrack", bars: 64, bpm: 170 },
    { name: "Firstlight", file: "firstlight", bars: 64, bpm: 170 },
    { name: "Ironworks", file: "ironworks", bars: 64, bpm: 174 },
  ]);
  static usesPointer = true;
  static touch = [];

  static keys = {
    ArrowLeft: "left",
    ArrowRight: "right",
    ArrowUp: "up",
    ArrowDown: "down",
    Digit1: "page:design",
    Digit2: "page:mine",
    Digit3: "page:build",
    Digit4: "page:make",
    Digit5: "page:defend",
    Digit6: "page:army",
    KeyE: "more",
    KeyQ: "less",
    KeyX: "rest",
    KeyD: "design",
    KeyM: "mend",
    KeyI: "island",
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
    SOUNDS.prepare(sound);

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
    // Men in suspended animation, for the last battle.
    this.sleepers = 0;
    // The islands of this epoch that are still to be won, in any order, and what
    // they look like.
    this.islands = islandsWith(1);
    this.charts = new Map();
    this.panelPages = new Panel(this);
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
    this.startIsland(this.islands[0]);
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

  // What this land has in store, below the view.
  get stockCards() {
    const { x, y, width, height } = this.cards;
    const names = Object.keys(this.selected.elements);
    const gap = 6;
    const wide = (width - gap * (names.length - 1)) / names.length;
    return names.map((name, index) => ({
      name,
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
    const always = [this.speedButton, ...this.acceptButton];
    return this.canCommand
      ? [...always, ...this.panelPages.buttons]
      : [...always, ...this.fieldButton, ...this.treatyButton];
  }

  // The men of the player in the selected land, at home or in the field.
  get force() {
    return this.world.forceIn(this.selected, PLAYER);
  }

  get sendButton() {
    const men = Math.floor(this.force?.men ?? 0);
    return {
      action: "send",
      label:
        this.sending === "army"
          ? text("choose_target")
          : text(this.canCommand ? "send" : "move", { count: men }),
      note: this.armsNote,
      ...this.sendAt,
      strong: true,
      off: men < 1,
    };
  }

  get fieldButton() {
    return this.force ? [this.sendButton] : [];
  }

  // Which weapons the army really carries: "12 Pike · 3 Unarmed".
  get armsNote() {
    const { men, arms } = this.force ?? { men: 0, arms: {} };
    return [...listArms(arms), [-1, men - armedMen(arms)]]
      .map(([level, count]) => [level, Math.round(count)])
      .filter(([, count]) => count > 0)
      .slice(0, 3)
      .map(([level, count]) => `${count} ${text(`arms.${level}`)}`)
      .join(" · ");
  }

  get speedButton() {
    return {
      action: "speed",
      label: text("speed", { speed: this.speed }),
      pressed: this.speed > 1,
      x: this.view.x + 144,
      y: this.view.y + 12,
      width: 46,
      height: 38,
      small: true,
    };
  }

  get landButtons() {
    const { x, y, width, row, button } = this.orders;
    const square = { width: button + 10, height: button };
    const others = this.islands.length > 1;
    return [
      {
        action: "land:less",
        label: "−",
        x: x + width - square.width * 2 - 6,
        y,
        off: this.landing <= FEWEST_MEN,
        ...square,
      },
      {
        action: "land:more",
        label: "+",
        x: x + width - square.width,
        y,
        off: this.landing >= this.menLeft,
        ...square,
      },
      ...(others
        ? [
            {
              action: "island",
              label: text("other_island", { count: this.islands.length }),
              x,
              y: y + row * 2,
              width,
              height: this.sendAt.height,
              alarm: false,
              wide: true,
            },
          ]
        : []),
      { action: "send", label: text("land"), ...this.sendAt, strong: true },
    ];
  }

  // The rival whose own offer still stands, if any.
  get suitor() {
    const { world, player } = this;
    return world.players.find(
      (rival) => world.time < rival.offersUntil && world.canOffer(player, rival)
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

  // Offers an alliance to whoever lives here, or ends the one there is.
  get treatyButton() {
    const { owner } = this.selected;
    const { player, world } = this;
    if (owner === null) {
      return [];
    }
    if (player.ally === owner) {
      return [
        {
          action: "special",
          label: text("break_alliance"),
          ...this.specialAt,
          alarm: true,
        },
      ];
    }
    const alive = world.players.filter(({ id }) => world.isAlive(id));
    // With only one rival left there is nobody to fight together.
    if (alive.length <= 2) {
      return [];
    }
    return [
      {
        action: "special",
        label: text("offer"),
        ...this.specialAt,
        strong: true,
        off: !world.canOffer(player, world.players[owner]),
      },
    ];
  }

  // Shares the men out over the islands that are left in this epoch.
  get shareOfMen() {
    return Math.ceil(this.menLeft / this.islands.length);
  }

  // Those who have not been put to sleep yet when the last enemy falls.
  get nightcap() {
    const { world } = this;
    return world.finale
      ? 0
      : Math.floor(
          world
            .owned(PLAYER)
            .filter(({ epoch }) => epoch === LAST_EPOCH)
            .reduce((sum, sector) => sum + world.men(sector), 0) * SLEEPERS
        );
  }

  get sceneView() {
    return this.portrait
      ? { left: 32, top: 108, bottom: 468 }
      : { left: 0, top: 0, bottom: 560 };
  }

  tabAt(index) {
    const { x, y, width, height } = this.tabs;
    const wide = (width - 8) / 3;
    return {
      x: x + (index % 3) * (wide + 4),
      y: y + Math.floor(index / 3) * (height + 4),
      width: wide,
      height,
    };
  }

  layOut() {
    const { portrait, width, height } = this;
    // row, tile, site: how far apart the lines on the panel are. gap is what
    // lines with two texts need on top, and head is for the name of a design.
    if (portrait) {
      this.view = { x: 0, y: 0, width, height: 360 };
      this.cards = { x: 8, y: 366, width: 624, height: 62 };
      this.map = { x: 8, y: 436, width: 250, height: 200 };
      this.info = { x: 10, y: 646, width: 246 };
      this.tabs = { x: 268, y: 436, width: 364, height: 44 };
      this.orders = {
        x: 270,
        y: 540,
        width: 360,
        row: 54,
        button: 48,
        gap: 6,
        head: 52,
        bin: 62,
        tile: 72,
        site: 58,
      };
      this.sendAt = { x: 270, y: 828, width: 360, height: 52 };
      this.specialAt = { x: 270, y: 886, width: 360, height: 46 };
    } else {
      this.view = { x: 256, y: 0, width: width - 256, height };
      this.cards = { x: 266, y: 570, width: 684, height: 62 };
      this.map = { x: 8, y: 8, width: 240, height: 166 };
      this.info = { x: 12, y: 180, width: 232 };
      this.tabs = { x: 10, y: 286, width: 236, height: 27 };
      this.orders = {
        x: 12,
        y: 352,
        width: 232,
        row: 37,
        button: 32,
        gap: 9,
        head: 40,
        bin: 40,
        tile: 52,
        site: 40,
      };
      this.sendAt = { x: 12, y: 548, width: 232, height: 44 };
      this.specialAt = { x: 12, y: 596, width: 232, height: 38 };
    }
  }

  // Moves the panel beside or below the view, with the game as it is.
  resize({ width, height }) {
    const before = this.map;
    this.width = width;
    this.height = height;
    this.portrait = height > width;
    this.layOut();

    const { map } = this;
    const to = ({ x, y }) => ({
      x: map.x + ((x - before.x) / before.width) * map.width,
      y: map.y + ((y - before.y) / before.height) * map.height,
    });
    this.charts.forEach(({ world, scene }) => {
      world.sectors.forEach((sector) => {
        sector.corners = sector.corners.map(to);
        Object.assign(sector, to(sector));
      });
      scene.fit(this.sceneView);
    });
  }

  tribe(id) {
    return TRIBES[this.world.players[id].leader];
  }

  // Every island looks the same when the player comes back to it.
  startIsland(island) {
    const known = this.charts.get(island);
    this.world = known?.world ?? this.discover(island);
    this.scene = known?.scene ?? this.makeScene();
    this.charts.set(island, { world: this.world, scene: this.scene });
    this.nextIslandIn = null;
    this.sending = null;
    this.following = null;
    this.repeating = null;
    this.waited = 0;
    if (!known) {
      this.shapeLand();
    }
    this.selected = this.world.owned(PLAYER)[0];
    this.landing = this.shareOfMen;
    this.selected.idle = this.landing;
    this.panelPages.page = this.world.finale ? "army" : "design";
    preloadLands(island);
    this.preloadEpoch();
  }

  // On to the next of the islands that can be chosen.
  changeIsland() {
    const { islands, world } = this;
    const next = islands.indexOf(world.island) + 1;
    this.startIsland(islands[next % islands.length]);
  }

  discover(island) {
    return new World({
      island,
      random: this.random,
      leader: this.choosing ?? 0,
      onEvent: (event, about) => this.announce(event, about),
    });
  }

  makeScene() {
    return new Scene({
      ...this.sceneView,
      colours: this.world.players.map(({ leader }) => TRIBES[leader].cloth),
      play: (name, { x, ...options }) =>
        this.play(name, { x: (x / SCENE_WIDTH) * this.width, ...options }),
    });
  }

  // Fetches what this epoch and the next one look like.
  preloadEpoch() {
    const { epoch } = this.player;
    const { startEpoch } = this.world;
    this.preloaded = epoch;
    for (let other = startEpoch; other <= epoch + 1; other++) {
      if (other > LAST_EPOCH) {
        continue;
      }
      const names = [`men-${other}`, `tower-${other}`];
      Object.entries(BUILDINGS).forEach(([name, { from }]) => {
        if (other >= from) {
          names.push(`${name}-${other}`);
        }
      });
      // Soldiers who still carry something older.
      for (let level = startEpoch; level < other; level++) {
        if (other - level <= EPOCHS_AHEAD) {
          names.push(`men-${other}-${level}`);
        }
      }
      preload(names.flatMap((name) => [name, `${name}-tint`]));
    }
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
        this.startIsland(this.islands[0]);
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
    // An alarm in between makes the time go slowly again.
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
      this.charts.delete(this.world.island);
      if (this.menLeft < FEWEST_MEN) {
        this.endingIn = ENDING_SECONDS;
      } else {
        this.nextIslandIn = ISLAND_SECONDS;
      }
      this.say("defeat");
      this.play("defeat");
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
    this.sleepers += this.world.frozen + this.nightcap;
    this.islands = this.islands.filter((other) => other !== island);
    this.charts.delete(island);
    if (island === LAST_ISLAND) {
      this.endingIn = ISLAND_SECONDS;
    } else {
      if (!this.islands.length) {
        this.nextEpoch(island);
      }
      this.nextIslandIn = ISLAND_SECONDS;
    }
    this.say("victory");
    this.play("victory");
  }

  // The three islands of the next epoch, and the men for them.
  nextEpoch(island) {
    this.islands = islandsWith(
      Math.ceil(island / ISLANDS_PER_EPOCH) * ISLANDS_PER_EPOCH + 1
    );
    this.charts.clear();
    this.menLeft =
      this.islands[0] === LAST_ISLAND
        ? Math.max(this.menLeft + this.sleepers, FEWEST_LAST_MEN)
        : this.menLeft + MEN_PER_EPOCH;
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
      const digit = PAGES.slice(0, LEADERS.length).findIndex((page) =>
        pressed.has(`page:${page}`)
      );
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
    if (sector) {
      this.selected = sector;
      this.landHere();
      return;
    }
    [...pressed].forEach((action) => {
      if (action !== "send") {
        this.act(action);
        this.repeat(action, false);
      }
    });
    if (pressed.has("send") || late) {
      this.landHere();
    }
  }

  pickLeader(index) {
    this.choosing = index;
    this.charts.clear();
    this.startIsland(this.islands[0]);
    this.phase = "land";
    this.leaderSays("cry", PLAYER);
    this.prepareVoices();
  }

  landHere() {
    const chosen = this.selected;
    this.world.land(chosen, this.landing);
    this.menLeft -= this.landing;
    this.phase = "play";
    this.message = {
      text: islandName(this.world.island),
      until: this.time + 3,
    };
    this.play("land");
  }

  // --- holding a button or key ---

  repeat(action, byPointer) {
    if (/(^|:)(more|less)$/.test(action)) {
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

  // Fighting in view is heard as it is seen. Elsewhere it is a distant noise,
  // and only where the player's men are involved.
  stepClash(dt) {
    this.clashIn -= dt;
    if (this.clashIn > 0) {
      return;
    }
    const { world } = this;
    const field = world.sectors.find(
      (sector) =>
        sector !== this.selected &&
        world.isContested(sector) &&
        world.forceIn(sector, PLAYER)
    );
    if (field && this.sound) {
      this.clashIn = 0.12 + this.random() * 0.25;
      const { sieges, guards } = field;
      const { arms } = sieges[Math.floor(this.random() * sieges.length)];
      const [[carried] = [0]] = listArms(arms);
      const level =
        this.random() < 0.5 && guards.length ? Math.max(...guards) : carried;
      this.play(`w${Math.max(level, 0)}`, { volume: 0.4 });
    }
  }

  // Plays a sound, from the side where it happens.
  play(name, { x = this.width / 2, ...options } = {}) {
    const side = SoundSet.side(x, this.width);
    SOUNDS.play(this.sound, name, { side, ...options });
  }

  // --- messages ---

  announce(event, { rival, building, level } = {}) {
    if (SLOW_DOWN.includes(event)) {
      this.speed = SPEEDS[0];
    }
    if (ALARMS.includes(event)) {
      if (event === "attacked" && this.time < this.quietUntil) {
        return;
      }
      this.quietUntil = this.time + ALARM_EVERY;
    }
    const heard = EVENTS[event] ?? event;
    if (SOUNDS.has(heard)) {
      this.play(heard, { volume: 0.7 });
    }

    if (event === "offered") {
      this.leaderSays("propose", rival);
    } else if (event === "allied" || event === "refused") {
      this.leaderSays(event === "allied" ? "accept" : "refuse", rival);
    } else if (event === "destroyed") {
      const named = Math.random() < BUILDING_LOST_CHANCE;
      this.say(named ? `${building}_lost` : "crumbling");
    } else {
      this.say(event, level);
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
  say(event, level) {
    const { key } = LEADERS[this.player.leader];
    this.utter(this.voices.staff(event, key, level), PLAYER);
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
    if (this.stockCards.some((other) => within(point, other))) {
      this.act("page:mine");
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

  choose(sector) {
    const { sending, world } = this;
    this.sending = null;
    if (sending === "army") {
      if (world.send(this.selected, sector, PLAYER)) {
        this.following = world.marches.at(-1);
        this.play("march");
        return;
      }
      if (sector !== this.selected) {
        this.message = { text: text("blocked"), until: this.time + 4 };
        this.play("refuse", { volume: 0.6 });
      }
    } else if (sending === "missile") {
      if (world.launch(this.player, this.selected, sector)) {
        this.play("launch");
        return;
      }
    }
    this.selected = sector;
  }

  act(action) {
    const { world, selected, panelPages: panel } = this;
    const [what, change] = action.split(":");
    let done = false;

    if (["left", "right", "up", "down"].includes(action)) {
      this.moveSelection(action);
    } else if (this.phase === "land") {
      if (action === "send") {
        this.landHere();
      } else if (action === "island") {
        this.changeIsland();
        done = true;
      } else if (what === "land" || action === "more" || action === "less") {
        const less = action === "less" || change === "less";
        this.landing = Math.min(
          Math.max(this.landing + (less ? -1 : 1), FEWEST_MEN),
          this.menLeft
        );
        world.owned(PLAYER)[0].idle = this.landing;
      }
    } else if (action === "accept") {
      if (this.suitor) {
        world.offerAlliance(this.player, this.suitor);
      }
    } else if (action === "speed") {
      const next = SPEEDS.indexOf(this.speed) + 1;
      this.speed = SPEEDS[next % SPEEDS.length];
      this.play("speed", { rate: 0.8 + (next % SPEEDS.length) * 0.25 });
    } else if (action === "send") {
      const ready = !this.sending && this.force?.men >= 1;
      this.sending = ready ? "army" : null;
      this.play(ready ? "arm" : "refuse");
      if (this.canCommand) {
        panel.page = "army";
      }
    } else if (action === "special" && !this.canCommand) {
      if (this.player.ally === selected.owner) {
        world.breakAlliance(this.player);
      } else if (this.treatyButton.length) {
        world.offerAlliance(this.player, world.players[selected.owner]);
      }
    } else if (!this.canCommand) {
      return;
    } else if (action === "special") {
      const ready = !this.sending && world.canLaunch(this.player);
      this.sending = ready ? "missile" : null;
      this.play(ready ? "arm" : "refuse");
    } else if (action === "design") {
      done = panel.next();
    } else if (action === "more" || action === "less") {
      done = panel.stepRow(action === "more");
    } else if (action === "rest") {
      ["research", "make", "build"].forEach((job) =>
        world.assign(selected, job, -Infinity)
      );
      Object.keys(selected.miners).forEach((name) =>
        world.assignMiners(selected, name, -Infinity)
      );
      done = true;
    } else {
      done = panel.act(action);
    }
    if (done) {
      const last = action.split(":").at(-1);
      const name = (last !== "less" && BUTTONS[what]) || BUTTONS[last];
      this.play(name ?? "click", { volume: 0.6 });
    } else if (CAN_REFUSE.includes(what)) {
      this.play("refuse", { volume: 0.6 });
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
    this.stockCards.forEach((card) => this.drawStock(context, card));

    this.drawMap(context);
    this.drawInfo(context);
    this.buttons.forEach((button) => {
      if (button.tile) {
        this.panelPages.drawTile(context, button);
      } else if (button.site) {
        this.panelPages.drawSite(context, button);
      } else {
        this.drawButton(context, button);
      }
    });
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
    context.fillStyle = "#02020a";
    context.fillRect(0, 0, this.width, this.height);
    const picture = art("void");
    if (picture) {
      context.drawImage(picture, 0, 0);
    }
    // They stay clear of the words on the panel.
    const { view } = this;
    this.stars ??= Array.from({ length: 11 }, () => ({
      x: view.x + Math.random() * view.width,
      y: view.y + Math.random() * view.height,
      size: 5 + Math.random() * 8,
      phase: Math.random() * 6,
    }));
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
    const land = sector.crater
      ? "#3a302c"
      : owner === null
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
    if (this.world.isContested(sector) && Math.floor(this.time * 5) % 2 === 0) {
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
          ? sector !== selected
          : sending === "army"
            ? world.canSend(selected, sector, PLAYER)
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
    const { owner, sieges, x, y } = sector;
    if (owner !== null) {
      const men = String(Math.floor(this.world.men(sector)));
      this.write(context, men, x, y + 1, { align: "center", size: 21 });
    }
    // Armies in the field are flags in the corner.
    sieges.forEach((siege, index) => {
      const left = x + 10 + index * 9;
      const top = y - 20;
      context.fillStyle = COLOURS.text;
      context.fillRect(left, top, 1.5, 13);
      context.fillStyle = this.tribe(siege.owner).light;
      context.fillRect(left + 1.5, top, 8, 6);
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
    const home = { owner, men: this.world.men(this.selected) };
    const sides = owner === null ? sieges : [home, ...sieges];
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

  // --- elements ---

  // What is in store here, and below it how much is left in the ground.
  drawStock(context, card) {
    const { name, x, y, width, height } = card;
    const { selected, canCommand } = this;
    const { stock, ground, from } = selected.elements[name];
    this.panel(context, card);
    this.bevel(context, card, { depth: 2 });
    drawElement(context, name, x + 24, y + height * 0.42, 16);
    const left = x + 47;
    this.write(context, text(`elements.${name}`), left, y + 15, {
      size: this.portrait ? 16 : 17,
      colour: COLOURS.muted,
      limit: width - 52,
    });
    this.write(
      context,
      canCommand ? String(Math.floor(stock)) : "?",
      left,
      y + 36,
      { size: 25, limit: width - 52 }
    );
    const digging = selected.miners[name] >= 1 || ELEMENTS[name] === "surface";
    this.bar(
      context,
      x + 8,
      y + height - 12,
      width - 16,
      ground / from,
      ground < from * 0.2
        ? COLOURS.alarm
        : digging && canCommand
          ? COLOURS.accent
          : "#7d8798"
    );
  }

  // The weapon in use, the same for defence, or the tower itself.
  drawIcon(context, kind, epoch, box) {
    const colour = this.tribe(PLAYER).cloth;
    context.save();
    context.beginPath();
    context.rect(box.x + 2, box.y + 2, box.width - 4, box.height - 4);
    context.clip();
    // Everything below is for a box of 58 by 58.
    context.translate(box.x, box.y);
    context.scale(box.width / 58, box.height / 58);
    const x = 29;
    const floor = 54;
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
    const { world, selected, portrait } = this;
    const { x, y, width } = this.info;
    const face = { x, y, width: 66, height: portrait ? 72 : 64 };
    // The panel shows whoever lives in the selected land.
    const shown = selected.owner ?? PLAYER;
    const { leader } = world.players[shown];
    const { epoch } = selected;
    const talking = this.time < this.talkUntil && shown === this.speaker;
    this.portraitOf(context, leader, face, talking);

    const left = x + 76;
    const limit = width - 76;
    this.write(
      context,
      text(`leaders.${LEADERS[leader].key}.name`),
      left,
      y + 10,
      {
        size: 20,
        colour: TRIBES[leader].light,
        limit,
      }
    );
    this.write(context, text(`epochs.${epoch}`), left, y + 32, {
      size: 23,
      colour: COLOURS.accent,
      limit,
    });
    this.write(context, text(`years.${epoch}`), left, y + 53, {
      size: 18,
      colour: COLOURS.muted,
      limit,
    });

    const lines = [];
    if (this.canCommand) {
      lines.push(["idle", Math.floor(selected.idle)]);
    } else if (selected.owner !== null) {
      lines.push(["men", Math.floor(world.men(selected))]);
    }
    if (selected.owner !== null) {
      lines.push(["tower", Math.ceil(selected.tower)]);
    }
    const box = { x, y: y + (portrait ? 80 : 70), width, height: 30 };
    this.well(context, box);
    lines.forEach(([key, count], index) =>
      this.write(
        context,
        text(key, { count }),
        x + 8 + index * (width / 2),
        box.y + 16,
        {
          size: 19,
          colour: key === "idle" ? COLOURS.accent : COLOURS.text,
          limit: width / 2 - 14,
        }
      )
    );
    if (portrait) {
      this.write(context, text("idle_hint"), x, y + 130, {
        size: 18,
        colour: COLOURS.muted,
        limit: width,
      });
      const { sleepers } = this;
      const asleep = sleepers + world.frozen;
      if (asleep) {
        this.write(context, text("asleep", { count: asleep }), x, y + 156, {
          size: 18,
          colour: COLOURS.muted,
          limit: width,
        });
      }
    }

    if (this.phase === "land") {
      this.drawLanding(context);
    } else if (this.canCommand) {
      this.panelPages.draw(context);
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
    const { x, y, width, row } = this.orders;
    const { owner, claim } = selected;
    const words = selected.crater
      ? text("crater")
      : owner === null
        ? text("empty_land")
        : player.ally === owner
          ? text("ally")
          : text("rival");
    this.write(context, words, x, y + 18, {
      size: 24,
      colour: owner === null ? COLOURS.muted : this.tribe(owner).light,
      limit: width,
    });
    if (player.ally !== null && owner === null && this.force) {
      this.write(context, text("allies_settle"), x, y + row + 4, {
        size: 18,
        colour: COLOURS.muted,
        limit: width,
      });
    } else if (owner === null && claim > 0) {
      this.write(context, text("claiming"), x, y + row + 4, {
        size: 18,
        colour: COLOURS.muted,
        limit: width,
      });
      this.bar(context, x, y + row + 22, width, claim);
    }
  }

  drawButton(context, button) {
    const { x, y, width, height, label, note, strong, alarm, off } = button;
    const [top, bottom] =
      button.pressed && !off
        ? ["#7a6410", "#a88a1a"]
        : off || !(strong || alarm)
          ? ["#646c7c", "#3a404c"]
          : strong
            ? ["#ffe257", "#e0a800"]
            : ["#ff6a5c", "#b3201c"];
    const fill = context.createLinearGradient(0, y, 0, y + height);
    fill.addColorStop(0, top);
    fill.addColorStop(1, bottom);
    context.fillStyle = fill;
    context.fillRect(x, y, width, height);
    this.bevel(context, button, {
      sunk: button.pressed,
      depth: button.small ? 2 : 3,
    });
    const wide = strong || alarm || button.wide;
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
      size: wide ? 22 : button.small ? (this.portrait ? 22 : 18) : 32,
    });
    if (note) {
      this.write(context, note, x + width / 2, middle + 12, {
        ...style,
        size: 16,
      });
    }
  }
}
