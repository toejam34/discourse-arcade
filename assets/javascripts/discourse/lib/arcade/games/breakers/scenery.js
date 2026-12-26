import Gallery from "../../gallery.js";
import { drawGlow } from "../../glow.js";
import { art, drawFrame } from "./art.js";
import { CELL, LEVELS } from "./levels.js";

// What the player flies past, from the back to the front: dust, two layers
// that drift by more slowly, and the walls.
const SPACE = [
  ["#020407", "#0a1118"],
  ["#060202", "#1a0a06"],
  ["#020604", "#08160c"],
  ["#060403", "#170e08"],
  ["#040309", "#120a1e"],
];
const LAMPS = [
  "120 200 255",
  "255 110 30",
  "170 255 50",
  "255 180 50",
  "255 70 110",
];
// The gas far behind everything, for every level. It moves by very slowly.
const SKIES = new Gallery("rocks");
const GAS = ["space1", "space2", "space1", "space2", "space0"];
const GAS_LIGHT = [0.5, 0.55, 0.45, 0.4, 0.6];
// Glowing specks that float about, some of them close by.
const SPORES = Array.from({ length: 46 }, (_, index) => ({
  x: (index * 0.4142135) % 1,
  y: (index * 0.7320508) % 1,
  near: 0.35 + ((index * 0.2360679) % 1) ** 2,
  phase: index * 1.7,
}));
const STARS = Array.from({ length: 150 }, (_, index) => ({
  x: (index * 0.6180339) % 1,
  y: (index * 0.7548776) % 1,
  size: index % 9 === 0 ? 2.4 : index % 3 === 0 ? 1.6 : 1,
  speed: 0.12 + (index % 3) * 0.09,
}));
const WALL_SIZE = 0.53;
const BREAKABLE_SIZE = 0.54;
// Where the pictures of things that stick out of a wall are on its sheet.
const TO_RIGHT = 10;
const TO_LEFT = 11;

function askew(row, column) {
  return ((row * 7 + column * 13) % 11) - 5;
}

function drawLayer(context, name, moved, { width, height }) {
  const picture = art(name);
  if (!picture) {
    return;
  }
  const tall = (picture.height / picture.width) * width;
  for (let y = (moved % tall) - tall; y < height; y += tall) {
    context.drawImage(picture, 0, y, width, tall + 0.5);
  }
}

export function drawSpace(context, { level, floor, time, width, height }) {
  const place = level % LEVELS;
  const [top, bottom] = SPACE[place];
  const sky = context.createLinearGradient(0, 0, 0, height);
  sky.addColorStop(0, top);
  sky.addColorStop(1, bottom);
  context.fillStyle = sky;
  context.fillRect(0, 0, width, height);

  const gas = SKIES.picture(GAS[place]);
  if (gas) {
    const scale = Math.max(width / gas.width, height / gas.height) * 1.25;
    const [wide, tall] = [gas.width * scale, gas.height * scale];
    const along = 0.5 + 0.5 * Math.sin(floor / 9000);
    context.globalAlpha = GAS_LIGHT[place];
    context.drawImage(
      gas,
      (width - wide) / 2,
      (height - tall) * (1 - along),
      wide,
      tall
    );
    context.globalAlpha = 1;
  }

  context.fillStyle = "#dfe8ff";
  STARS.forEach(({ x, y, size, speed }, index) => {
    context.globalAlpha = 0.45 + 0.3 * Math.sin(time * 2 + index);
    const at = (y * height + floor * speed) % height;
    context.fillRect(x * width, at, size, size);
  });
  context.globalAlpha = 1;

  drawLayer(context, `back${place}`, floor * 0.5, { width, height });
  drawLayer(context, `near${place}`, floor * 1.05, { width, height });
}

export function drawWalls(context, game) {
  const { rows, scroll, level, time, height } = game;
  const place = level % LEVELS;
  const name = `walls${place}`;
  const first = Math.max(Math.floor(scroll / CELL) - 1, 0);
  const last = Math.ceil((scroll + height) / CELL);
  const cells = [];
  for (let row = last; row >= first; row--) {
    rows[row]?.forEach((cell, column) => {
      if (cell) {
        cells.push({
          cell,
          // Pieces sit a little askew, which hides that they lie on a grid.
          x: (column + 0.5) * CELL + (cell.health ? 0 : askew(row, column)),
          y:
            game.rowY(row) +
            CELL / 2 +
            (cell.health ? 0 : askew(column + 3, row)),
          turn: cell.health === undefined ? askew(row + 4, column) * 0.05 : 0,
          // The free side of a wall, if something may stick out there.
          openRight: column < 4 && !rows[row][column + 1],
          openLeft: column > rows[row].length - 5 && !rows[row][column - 1],
        });
      }
    });
  }
  const frame = (kind) => ({ column: kind % 4, row: Math.floor(kind / 4) });
  const draw = ({ cell, x, y, turn }, shadow) =>
    drawFrame(context, name, {
      ...frame(cell.kind),
      x,
      y,
      turn,
      size: cell.health === undefined ? WALL_SIZE : BREAKABLE_SIZE,
      shadow,
    });

  cells.forEach((item) => draw(item, 14));
  cells
    .filter(({ cell }) => cell.health === undefined && cell.kind % 3 === 0)
    .forEach(({ x, y, openLeft, openRight }) => {
      if (openRight || openLeft) {
        const side = openRight ? 1 : -1;
        drawFrame(context, name, {
          ...frame(openRight ? TO_RIGHT : TO_LEFT),
          x: x + side * 42,
          y,
          size: 0.42,
        });
        drawGlow(context, {
          x: x + side * 68,
          y,
          radius: 24,
          colour: LAMPS[place],
          alpha: 0.4 + 0.2 * Math.sin(time * 3 + y * 0.01),
        });
      }
    });
  cells.forEach((item) => draw(item, 0));
  // A pulse of light shows what can be broken.
  cells
    .filter(({ cell }) => cell.health !== undefined)
    .forEach(({ x, y }) =>
      drawGlow(context, {
        x,
        y,
        radius: 56,
        colour: LAMPS[place],
        alpha: 0.35 + 0.25 * Math.sin(time * 5),
      })
    );
}

// The dark, thinner where the lamps of the ship shine. Nothing alive is hidden
// by it, only the place itself. It is soft, so it is painted small.
const DARK_SCALE = 1 / 8;
const DARKNESS = 0.5;
const MIST = 9;
let dark = null;

export function drawDarkness(
  context,
  { ship, width, height, level, time, floor }
) {
  dark ??= document.createElement("canvas");
  dark.width = Math.ceil(width * DARK_SCALE);
  dark.height = Math.ceil(height * DARK_SCALE);
  const shade = dark.getContext("2d");
  shade.scale(DARK_SCALE, DARK_SCALE);
  shade.fillStyle = `rgb(1 3 6 / ${DARKNESS * 100}%)`;
  shade.fillRect(0, 0, width, height);
  if (ship) {
    shade.globalCompositeOperation = "destination-out";
    const { x, y } = ship;
    const beam = shade.createRadialGradient(x, y, 40, x, y, 1350);
    beam.addColorStop(0, "rgb(0 0 0 / 80%)");
    beam.addColorStop(1, "rgb(0 0 0 / 0%)");
    shade.fillStyle = beam;
    // Wide and faint at the edge, narrow and bright in the middle.
    [420, 290, 160].forEach((wide) => {
      shade.beginPath();
      shade.moveTo(x - 24, y - 20);
      shade.lineTo(x - wide, y - 1350);
      shade.lineTo(x + wide, y - 1350);
      shade.lineTo(x + 24, y - 20);
      shade.fill();
    });
    const halo = shade.createRadialGradient(x, y, 0, x, y, 390);
    halo.addColorStop(0, "rgb(0 0 0 / 85%)");
    halo.addColorStop(1, "rgb(0 0 0 / 0%)");
    shade.fillStyle = halo;
    shade.fillRect(x - 390, y - 390, 780, 780);
  }
  context.drawImage(dark, 0, 0, width, height);

  // Mist that drifts through the light.
  for (let index = 0; index < MIST; index++) {
    const tall = height + 700;
    drawGlow(context, {
      x: ((index * 0.618) % 1) * width + Math.sin(time * 0.2 + index * 2) * 90,
      y: ((index * 0.755 * tall + floor * 1.2) % tall) - 350,
      radius: 300 + (index % 3) * 60,
      colour: LAMPS[level % LEVELS],
      alpha: 0.1 + 0.03 * Math.sin(time * 0.7 + index),
    });
  }
}

export function drawSpores(context, { width, height, level, time, floor }) {
  const tall = height + 80;
  SPORES.forEach(({ x, y, near, phase }) =>
    drawGlow(context, {
      x: x * width + Math.sin(time * 0.5 + phase) * 46 * near,
      y: ((y * tall + floor * (0.8 + near) + time * 14) % tall) - 40,
      radius: 3 + near * 9,
      colour: LAMPS[level % LEVELS],
      alpha: (0.35 + 0.3 * Math.sin(time * 1.6 + phase)) * (1.15 - near * 0.5),
    })
  );
}
