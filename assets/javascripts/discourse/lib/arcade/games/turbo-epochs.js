import { i18n } from "discourse-i18n";
import { TURBO_EPOCHS_SONG } from "../songs/turbo-epochs.js";
import World, { JOBS, LAST_EPOCH, PLAYER } from "./turbo-epochs/world.js";

// Turbo Epochs: grow a tribe, research through the ages and conquer one
// island after another.
const COLUMNS = 4;
const ROWS = 3;
const MEN_PER_CLICK = 5;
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

    const portrait = height > width;
    this.map = portrait
      ? { x: 0, y: 0, width, height: 500 }
      : { x: 0, y: 0, width: 650, height };
    this.panel = portrait
      ? { x: 0, y: 500, width, height: height - 500 }
      : { x: 650, y: 0, width: width - 650, height };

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
      y: this.panel.y + (this.panel.y ? 118 : 252) + index * 62,
    }));
  }

  get buttons() {
    if (!this.canCommand) {
      return [];
    }
    const { x, y, width, height } = this.panel;
    const size = 50;
    const right = x + width - 20;
    return [
      ...this.rows.flatMap((row) => [
        {
          action: `${row.job}:less`,
          label: "−",
          x: right - size * 2 - 10,
          y: row.y,
          width: size,
          height: size,
        },
        {
          action: `${row.job}:more`,
          label: "+",
          x: right - size,
          y: row.y,
          width: size,
          height: size,
        },
      ]),
      {
        action: "send",
        label: this.sending
          ? text("choose_target")
          : text("send", { count: Math.floor(this.selected.army) }),
        x: x + 20,
        y: y + height - 54,
        width: width - 40,
        height: 44,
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
    this.shapeLand();
    this.selected = this.world.owned(PLAYER)[0];
    this.message = { text: text("island", { island }), until: this.time + 3 };
  }

  step(dt, { pressed, taps = [] }) {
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
    pressed.forEach((action) => this.act(action));
    this.world.step(dt);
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
      const count = change === "less" ? -MEN_PER_CLICK : MEN_PER_CLICK;
      if (world.assign(selected, job, count)) {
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
    const margin = 46;
    const stepX = (this.map.width - margin * 2) / COLUMNS;
    const stepY = (this.map.height - margin * 2 - 30) / ROWS;
    const corners = [];
    for (let row = 0; row <= ROWS; row++) {
      for (let column = 0; column <= COLUMNS; column++) {
        corners.push({
          x: margin + (column + (this.random() - 0.5) * 0.34) * stepX,
          y: margin + 30 + (row + (this.random() - 0.5) * 0.34) * stepY,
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
    this.drawSea(context);
    this.world.sectors.forEach((sector) => this.drawLand(context, sector));
    this.drawSelection(context);
    this.world.sectors.forEach((sector) => this.drawSector(context, sector));
    this.world.marches.forEach((march) => this.drawMarch(context, march));
    this.drawMapText(context);
    this.drawPanel(context);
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
    context.fillStyle = COLOURS.sea;
    context.fillRect(0, 0, this.width, this.height);
    context.strokeStyle = COLOURS.seaLight;
    context.lineWidth = 2;
    for (let y = 24; y < this.map.height; y += 34) {
      for (let x = (y % 68) + 10; x < this.map.width; x += 88) {
        const drift = Math.sin(this.time * 0.8 + x + y) * 5;
        context.beginPath();
        context.moveTo(x + drift, y);
        context.quadraticCurveTo(x + 9 + drift, y - 5, x + 18 + drift, y);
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
    const { x, y, owner } = sector;
    if (owner === null) {
      return;
    }
    const { world } = this;
    const { epoch } = world.players[owner];
    const colour = TRIBES[owner].tower;

    // The tower grows taller with each epoch and crumbles when damaged.
    const tall = 20 + epoch * 2.6;
    const health = Math.max(0.12, sector.tower / world.maxTower(sector));
    context.fillStyle = "rgb(0 0 0 / 35%)";
    context.fillRect(x - 13, y - tall, 26, tall + 4);
    context.fillStyle = colour;
    context.fillRect(x - 11, y + 2 - tall * health, 22, tall * health);
    [-11, -3, 5].forEach((dx) =>
      context.fillRect(x + dx, y - 3 - tall * health, 6, 5)
    );
    context.fillStyle = COLOURS.sea;
    context.fillRect(x - 3, y - 6, 6, 8);

    this.write(context, String(Math.floor(world.men(sector))), x, y + 17, {
      align: "center",
      size: 21,
    });

    sector.sieges.forEach((siege, index) => {
      const count = Math.min(Math.ceil(siege.men / 3), 12);
      context.fillStyle = TRIBES[siege.owner].tower;
      for (let i = 0; i < count; i++) {
        const angle = (i / count) * Math.PI * 2 + this.time * 1.5;
        const reach = 34 + index * 9 + Math.sin(this.time * 9 + i) * 3;
        context.fillRect(
          x + Math.cos(angle) * reach - 2.5,
          y + Math.sin(angle) * reach * 0.8 - 2.5,
          5,
          5
        );
      }
      if (Math.floor(this.time * 6) % 2 === 0) {
        context.fillStyle = COLOURS.text;
        context.fillRect(x + 15, y - 18, 4, 4);
        context.fillRect(x - 21, y - 9, 4, 4);
      }
    });
  }

  drawMarch(context, { owner, men, from, to, progress }) {
    const x = from.x + (to.x - from.x) * progress;
    const y = from.y + (to.y - from.y) * progress;
    context.beginPath();
    context.arc(x, y, 13, 0, Math.PI * 2);
    context.fillStyle = TRIBES[owner].tower;
    context.fill();
    this.write(context, String(Math.ceil(men)), x, y + 1, {
      align: "center",
      size: 16,
      colour: COLOURS.sea,
    });
  }

  drawMapText(context) {
    this.write(context, this.score.toLocaleString("en-GB"), 20, 30, {
      size: 30,
    });
    this.write(
      context,
      text("island", { island: this.world.island }),
      this.map.width - 20,
      30,
      { align: "right", colour: COLOURS.muted }
    );

    const x = this.map.width / 2;
    if (this.message && this.time < this.message.until) {
      const y = this.map.height - 26;
      context.fillStyle = "rgb(0 0 0 / 60%)";
      context.fillRect(20, y - 18, this.map.width - 40, 36);
      this.write(context, this.message.text, x, y, {
        align: "center",
        size: 23,
        colour: COLOURS.accent,
        limit: this.map.width - 60,
      });
    }
    if (this.nextIslandIn !== null) {
      this.write(
        context,
        `+${this.bonus.toLocaleString("en-GB")}`,
        x,
        this.map.height / 2,
        { align: "center", size: 54 }
      );
    }
  }

  drawPanel(context) {
    const { x, y, width, height } = this.panel;
    const side = y === 0;
    const left = x + 20;
    const inner = width - 40;
    context.fillStyle = COLOURS.panel;
    context.fillRect(x, y, width, height);

    // The tribe's epoch and its research.
    const player = this.world.players[PLAYER];
    this.write(context, text(`epochs.${player.epoch}`), left, y + 28, {
      size: 27,
      colour: COLOURS.accent,
      limit: inner,
    });
    const done =
      player.epoch === LAST_EPOCH
        ? 1
        : player.research / this.world.researchCost(player);
    context.fillStyle = COLOURS.line;
    context.fillRect(left, y + 50, inner, 10);
    context.fillStyle = COLOURS.accent;
    context.fillRect(left, y + 50, inner * Math.min(done, 1), 10);

    const { selected } = this;
    const infoY = y + (side ? 100 : 88);
    if (selected.owner === null) {
      this.write(context, text("empty_land"), left, infoY, {
        colour: COLOURS.muted,
        limit: inner,
      });
      return;
    }

    const { epoch } = this.world.players[selected.owner];
    if (!this.canCommand) {
      const lines = [
        [text("rival"), TRIBES[selected.owner].tower],
        [text(`epochs.${epoch}`), COLOURS.text],
        [
          text("men", { count: Math.floor(this.world.men(selected)) }),
          COLOURS.text,
        ],
        [text("tower", { count: Math.ceil(selected.tower) }), COLOURS.text],
      ];
      lines.forEach(([words, colour], index) =>
        this.write(context, words, left, infoY + index * 34, {
          size: 22,
          colour,
          limit: inner,
        })
      );
      return;
    }

    this.write(
      context,
      text("idle", { count: Math.floor(selected.idle) }),
      left,
      infoY,
      { size: 22, limit: side ? inner : inner / 2 }
    );
    this.write(
      context,
      text("tower", { count: Math.ceil(selected.tower) }),
      side ? left : x + width / 2,
      side ? infoY + 34 : infoY,
      { size: 22, colour: COLOURS.muted, limit: side ? inner : inner / 2 }
    );
    if (side) {
      this.write(context, text("idle_hint"), left, infoY + 70, {
        size: 17,
        colour: COLOURS.muted,
        limit: inner,
      });
    }

    this.rows.forEach(({ job, y: top }) => {
      this.write(context, text(`jobs.${job}`), left, top + 15, {
        size: 21,
        limit: inner - 125,
      });
      this.write(context, String(Math.floor(selected[job])), left, top + 39, {
        size: 23,
        colour: COLOURS.accent,
      });
    });
    this.buttons.forEach((button) => this.drawButton(context, button));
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
