import { i18n } from "discourse-i18n";
import { TURBO_EPOCHS_SONG } from "../songs/turbo-epochs.js";
import Scene from "./turbo-epochs/scene.js";
import World, { JOBS, LAST_EPOCH, PLAYER } from "./turbo-epochs/world.js";

// Turbo Epochs: grow a tribe, research through the ages and conquer one
// island after another.
const COLUMNS = 4;
const ROWS = 3;
// Holding a button keeps moving men, one by one, faster and faster.
const HOLD_DELAY = 0.35;
const HOLD_START = 0.14;
const HOLD_FASTEST = 0.03;
const HOLD_QUICKENS = 0.88;
const MESSAGE_SECONDS = 3.5;
const ISLAND_SECONDS = 4;
const ENDING_SECONDS = 3;
const ALARM_EVERY = 12;

const COLOURS = {
  sea: "#0d2233",
  seaLight: "#13304a",
  panel: "#10141c",
  line: "#2a3342",
  land: "#4c5a45",
  text: "#ffffff",
  muted: "#9aa7ba",
  accent: "#ffd400",
  alarm: "#ff4d5a",
  button: "#253044",
};
const TRIBES = [
  { land: "#8f7a14", tower: "#ffd400" },
  { land: "#7d2830", tower: "#ff6b76" },
  { land: "#25548a", tower: "#7db8ff" },
  { land: "#2a6b48", tower: "#6fe0a2" },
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
const RECORDINGS = [
  "epoch",
  "behind",
  "settled",
  "attacked",
  "crumbling",
  "repelled",
  "captured",
  "lost",
  "victory",
  "defeat",
];
const FONT = "'Barlow Condensed', system-ui, sans-serif";

function recording(event) {
  return `/plugins/discourse-arcade/audio/turbo-epochs/${event}.mp3`;
}

function text(key, options) {
  return i18n(`arcade.games.turbo-epochs.ui.${key}`, options);
}

export default class TurboEpochs {
  static music = TURBO_EPOCHS_SONG;
  static usesPointer = true;
  static touch = [];

  static keys = {
    ArrowLeft: "left",
    ArrowRight: "right",
    ArrowUp: "up",
    ArrowDown: "down",
    Digit1: "research",
    Digit2: "build",
    Digit3: "army",
    KeyQ: "research:less",
    KeyW: "build:less",
    KeyE: "army:less",
    Digit4: "rest",
    Space: "send",
  };

  static size({ portrait }) {
    return portrait ? { width: 640, height: 860 } : { width: 960, height: 640 };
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
    this.clashIn = 0;
    sound?.prepare(RECORDINGS.map(recording));

    // A close-up of the selected land fills most of the screen. The island and
    // the orders sit beside it, or below it on a phone.
    this.portrait = height > width;
    this.view = this.portrait
      ? { x: 0, y: 0, width, height: 400 }
      : { x: 256, y: 0, width: width - 256, height };
    this.map = this.portrait
      ? { x: 0, y: 400, width: 280, height: 246 }
      : { x: 0, y: 0, width: 256, height: 206 };
    this.info = this.portrait
      ? { x: 18, y: 662, width: 250 }
      : { x: 18, y: 222, width: 220 };
    this.orders = this.portrait
      ? { x: 296, y: 416, width: 326, row: 104, button: 78, send: 758 }
      : { x: 18, y: 344, width: 220, row: 62, button: 50, send: 574 };
    this.scene = new Scene({
      height: this.portrait ? 200 : 291,
      colours: TRIBES.map(({ tower }) => tower),
    });

    this.startIsland(1);
  }

  get score() {
    return this.earned + Math.floor(this.world.points);
  }

  // --- control ---

  get canCommand() {
    return this.selected?.owner === PLAYER;
  }

  get rows() {
    return JOBS.map((job, index) => ({
      job,
      y: this.orders.y + index * this.orders.row,
    }));
  }

  get buttons() {
    if (!this.canCommand) {
      return [];
    }
    const { x, width, button: size, send } = this.orders;
    const right = x + width;
    const square = { width: size, height: size };
    return [
      ...this.rows.flatMap(({ job, y }) => [
        {
          action: `${job}:less`,
          label: "−",
          x: right - size * 2 - 8,
          y,
          off: this.selected[job] < 1,
          ...square,
        },
        {
          action: `${job}:more`,
          label: "+",
          x: right - size,
          y,
          off: this.selected.idle < 1,
          ...square,
        },
      ]),
      {
        action: "send",
        label: this.sending
          ? text("choose_target")
          : text("send", { count: Math.floor(this.selected.army) }),
        x,
        y: send,
        width,
        height: this.portrait ? 76 : 50,
        strong: true,
        off: this.selected.army < 1,
      },
    ];
  }

  startIsland(island) {
    this.world = new World({
      island,
      random: this.random,
      onEvent: (event) => this.announce(event),
    });
    this.nextIslandIn = null;
    this.sending = false;
    this.following = null;
    this.repeating = null;
    this.shapeLand();
    this.selected = this.world.owned(PLAYER)[0];
    this.message = { text: text("island", { island }), until: this.time + 3 };
  }

  step(dt, { pressed, held = pressed, taps = [], down = false }) {
    this.time += dt;

    if (this.endingIn !== null) {
      this.endingIn -= dt;
      this.over = this.endingIn <= 0;
      return;
    }
    if (this.nextIslandIn !== null) {
      this.nextIslandIn -= dt;
      if (this.nextIslandIn <= 0) {
        this.startIsland(this.world.island + 1);
      }
      return;
    }

    taps.forEach((point) => this.tap(point));
    pressed.forEach((action) => {
      this.act(action);
      this.repeat(action, false);
    });
    this.stepRepeat(dt, held, down);
    this.world.step(dt);
    this.followArmy();
    this.stepClash(dt);

    if (this.world.lost) {
      this.endingIn = ENDING_SECONDS;
      this.say("defeat");
    } else if (this.world.won) {
      this.bonus = this.world.islandBonus();
      this.earned += Math.floor(this.world.points) + this.bonus;
      this.world.points = 0;
      this.nextIslandIn = ISLAND_SECONDS;
      this.say("victory");
      this.sound?.tone({ from: 392, to: 784, seconds: 0.7, type: "triangle" });
    }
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
        sieges.map((other) => ({ defender: owner, attacker: other.owner }))
      )
      .find((sides) => Object.values(sides).includes(PLAYER));
    if (siege && this.sound) {
      this.clashIn = 0.12 + this.random() * 0.25;
      const side = this.random() < 0.5 ? siege.attacker : siege.defender;
      const { epoch } = players[side];
      WEAPONS.find(({ from }) => epoch >= from).play(this.sound);
    }
  }

  // --- messages ---

  announce(event) {
    if (event === "attacked") {
      if (this.time < this.quietUntil) {
        return;
      }
      this.quietUntil = this.time + ALARM_EVERY;
      this.sound?.tone({ from: 700, to: 500, seconds: 0.4, type: "square" });
    } else if (event === "epoch") {
      this.sound?.tone({ from: 440, to: 880, seconds: 0.5, type: "triangle" });
    } else if (event === "lost" || event === "captured") {
      this.sound?.noise({ seconds: 0.7, frequency: 500, volume: 0.2 });
    }
    this.say(event);
  }

  say(event) {
    const words = text(`says.${event}`);
    this.message = { text: words, until: this.time + MESSAGE_SECONDS };
    this.sound?.speak(words, recording(event));
  }

  tap(point) {
    const button = this.buttons.find(
      ({ x, y, width, height }) =>
        point.x >= x &&
        point.x <= x + width &&
        point.y >= y &&
        point.y <= y + height
    );
    if (button) {
      this.act(button.action);
      this.repeat(button.action, true);
      return;
    }

    const sector = this.world.sectors.find((other) =>
      this.contains(other.corners, point)
    );
    if (sector) {
      this.choose(sector);
    }
  }

  choose(sector) {
    if (this.sending) {
      this.sending = false;
      if (this.canCommand && this.world.send(this.selected, sector)) {
        this.following = this.world.marches.at(-1);
        this.sound?.tone({ from: 300, to: 420, seconds: 0.15 });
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
    } else if (!this.canCommand) {
      return;
    } else if (action === "send") {
      this.sending = !this.sending && selected.army >= 1;
    } else if (action === "rest") {
      JOBS.forEach((name) => world.assign(selected, name, -Infinity));
    } else {
      if (world.assign(selected, job, change === "less" ? -1 : 1)) {
        this.sound?.tone({ from: 520, seconds: 0.05, volume: 0.04 });
      }
    }
  }

  // With the keyboard, choosing where to send an army is one arrow key.
  moveSelection(direction) {
    const [dx, dy] = {
      left: [-1, 0],
      right: [1, 0],
      up: [0, -1],
      down: [0, 1],
    }[direction];
    const next = this.world.sectors.find(
      ({ column, row }) =>
        column === this.selected.column + dx && row === this.selected.row + dy
    );
    if (next) {
      this.choose(next);
    }
  }

  // --- layout ---

  // Sectors share jittered corners, which makes a grid look like land.
  shapeLand() {
    const margin = 16;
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
    context.fillStyle = COLOURS.panel;
    context.fillRect(0, 0, this.width, this.height);

    this.scene.show(this.world, this.selected, this.time);
    this.scene.draw(context, this.view);
    this.drawViewText(context);

    this.drawSea(context);
    this.world.sectors.forEach((sector) => this.drawLand(context, sector));
    this.drawSelection(context);
    this.world.sectors.forEach((sector) => this.drawSector(context, sector));
    this.world.marches.forEach((march) => this.drawMarch(context, march));
    this.drawInfo(context);
    this.buttons.forEach((button) => this.drawButton(context, button));
  }

  write(
    context,
    words,
    x,
    y,
    { size = 20, colour = COLOURS.text, align = "left", limit } = {}
  ) {
    context.font = `600 ${size}px ${FONT}`;
    context.fillStyle = colour;
    context.textAlign = align;
    context.textBaseline = "middle";
    context.fillText(words, x, y, limit);
  }

  outline(context, corners) {
    context.beginPath();
    corners.forEach(({ x, y }) => context.lineTo(x, y));
    context.closePath();
  }

  drawSea(context) {
    const { x: left, y: top, width, height } = this.map;
    context.fillStyle = COLOURS.sea;
    context.fillRect(left, top, width, height);
    context.strokeStyle = COLOURS.seaLight;
    context.lineWidth = 2;
    for (let y = 16; y < height; y += 24) {
      for (let x = (y % 48) + 8; x < width - 20; x += 54) {
        const drift = Math.sin(this.time * 0.8 + x + y) * 4;
        context.beginPath();
        context.moveTo(left + x + drift, top + y);
        context.quadraticCurveTo(
          left + x + 6 + drift,
          top + y - 4,
          left + x + 12 + drift,
          top + y
        );
        context.stroke();
      }
    }
  }

  drawLand(context, sector) {
    this.outline(context, sector.corners);
    context.fillStyle = TRIBES[sector.owner]?.land ?? COLOURS.land;
    context.fill();
    context.strokeStyle = COLOURS.sea;
    context.lineWidth = 3;
    context.stroke();
  }

  drawSelection(context) {
    if (this.sending) {
      this.selected.neighbours.forEach(({ corners }) => {
        this.outline(context, corners);
        context.fillStyle = "rgb(255 255 255 / 18%)";
        context.fill();
      });
    }
    this.outline(context, this.selected.corners);
    context.strokeStyle = COLOURS.text;
    context.lineWidth = 3;
    context.stroke();
  }

  drawSector(context, sector) {
    const { x, y, owner, sieges } = sector;
    if (owner === null) {
      return;
    }
    // A land under attack flashes.
    if (sieges.length && Math.floor(this.time * 5) % 2 === 0) {
      this.outline(context, sector.corners);
      context.fillStyle = TRIBES[sieges[0].owner].tower;
      context.globalAlpha = 0.6;
      context.fill();
      context.globalAlpha = 1;
    }
    this.write(context, String(Math.floor(this.world.men(sector))), x, y + 1, {
      align: "center",
      size: 22,
    });
  }

  drawMarch(context, { owner, men, from, to, progress }) {
    const x = from.x + (to.x - from.x) * progress;
    const y = from.y + (to.y - from.y) * progress;
    context.beginPath();
    context.arc(x, y, 11, 0, Math.PI * 2);
    context.fillStyle = TRIBES[owner].tower;
    context.fill();
    context.strokeStyle = COLOURS.sea;
    context.lineWidth = 2;
    context.stroke();
    this.write(context, String(Math.ceil(men)), x, y + 1, {
      align: "center",
      size: 14,
      colour: COLOURS.sea,
    });
  }

  // --- the words over the close-up ---

  plate(context, x, y, width, height) {
    context.fillStyle = "rgb(8 11 18 / 68%)";
    context.beginPath();
    context.roundRect(x, y, width, height, 7);
    context.fill();
  }

  drawViewText(context) {
    const { x, y, width, height } = this.view;
    const middle = x + width / 2;
    this.plate(context, x + 12, y + 12, 124, 40);
    this.write(context, this.score.toLocaleString("en-GB"), x + 24, y + 33, {
      size: 28,
      limit: 100,
    });
    this.plate(context, x + width - 112, y + 12, 100, 40);
    this.write(
      context,
      text("island", { island: this.world.island }),
      x + width - 62,
      y + 33,
      { align: "center", limit: 84 }
    );
    this.drawStrength(context, middle, y + 12);

    if (this.message && this.time < this.message.until) {
      const top = y + height - 50;
      this.plate(context, x + 16, top, width - 32, 38);
      this.write(context, this.message.text, middle, top + 20, {
        align: "center",
        size: 25,
        colour: COLOURS.accent,
        limit: width - 60,
      });
    }
    if (this.nextIslandIn !== null) {
      this.plate(context, middle - 130, y + height / 2 - 40, 260, 80);
      this.write(
        context,
        `+${this.bonus.toLocaleString("en-GB")}`,
        middle,
        y + height / 2 + 2,
        { align: "center", size: 54 }
      );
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
    this.plate(context, left - 6, top, sides.length * wide + 12, 40);
    sides.forEach((side, index) =>
      this.write(
        context,
        String(Math.ceil(side.men)),
        left + (index + 0.5) * wide,
        top + 21,
        { align: "center", size: 28, colour: TRIBES[side.owner].tower }
      )
    );
  }

  // --- the panel ---

  drawInfo(context) {
    const { world, selected } = this;
    const { x, y, width } = this.info;

    // The player's own epoch and how far the research is.
    const player = world.players[PLAYER];
    const done =
      player.epoch === LAST_EPOCH
        ? 1
        : player.research / world.researchCost(player);
    this.write(context, text(`epochs.${player.epoch}`), x, y + 12, {
      size: 26,
      colour: COLOURS.accent,
      limit: width,
    });
    context.fillStyle = COLOURS.line;
    context.fillRect(x, y + 32, width, 10);
    context.fillStyle = COLOURS.accent;
    context.fillRect(x, y + 32, width * Math.min(done, 1), 10);

    if (!this.canCommand) {
      this.drawForeignLand(context);
      return;
    }

    const lines = [
      [text("idle", { count: Math.floor(selected.idle) }), COLOURS.text],
      [text("tower", { count: Math.ceil(selected.tower) }), COLOURS.muted],
    ];
    lines.forEach(([words, colour], index) =>
      this.write(
        context,
        words,
        this.portrait ? x : x + index * (width / 2),
        this.portrait ? y + 66 + index * 30 : y + 64,
        { size: 22, colour, limit: this.portrait ? width : width / 2 - 6 }
      )
    );
    this.write(
      context,
      text("idle_hint"),
      x,
      this.portrait ? y + 128 : y + 90,
      { size: 17, colour: COLOURS.muted, limit: width }
    );

    const { x: left, width: across, button } = this.orders;
    this.rows.forEach(({ job, y: top }) => {
      const limit = across - button * 2 - 18;
      this.write(context, text(`jobs.${job}`), left, top + button * 0.26, {
        size: this.portrait ? 23 : 19,
        limit,
      });
      this.write(
        context,
        String(Math.floor(selected[job])),
        left,
        top + button * 0.76,
        { size: this.portrait ? 34 : 25, colour: COLOURS.accent, limit }
      );
    });
  }

  drawForeignLand(context) {
    const { selected, world } = this;
    const { x, y, width } = this.orders;
    const lines =
      selected.owner === null
        ? [[text("empty_land"), COLOURS.muted]]
        : [
            [text("rival"), TRIBES[selected.owner].tower],
            [
              text(`epochs.${world.players[selected.owner].epoch}`),
              COLOURS.text,
            ],
            [
              text("men", { count: Math.floor(world.men(selected)) }),
              COLOURS.text,
            ],
            [text("tower", { count: Math.ceil(selected.tower) }), COLOURS.text],
          ];
    lines.forEach(([words, colour], index) =>
      this.write(context, words, x, y + 16 + index * 36, {
        size: 24,
        colour,
        limit: width,
      })
    );
  }

  drawButton(context, { x, y, width, height, label, strong, off }) {
    context.beginPath();
    context.roundRect(x, y, width, height, 7);
    context.fillStyle = strong && !off ? COLOURS.accent : COLOURS.button;
    context.fill();
    this.write(context, label, x + width / 2, y + height / 2 + 1, {
      align: "center",
      size: strong ? 21 : 32,
      colour: off ? COLOURS.muted : strong ? COLOURS.panel : COLOURS.text,
      limit: width - 14,
    });
  }
}
