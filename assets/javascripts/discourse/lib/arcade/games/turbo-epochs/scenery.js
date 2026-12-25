import { brush, makeCanvas, mix, scatter } from "./pixels.js";

// What the land looks like in each epoch.
const LOOKS = [
  {
    sky: ["#3d6fb0", "#bfe0ee"],
    far: "#6f8f8c",
    ground: ["#5f9a48", "#3f7434"],
    dirt: "#8c7446",
    tree: "wild",
  },
  {
    sky: ["#3a74bd", "#d6e6da"],
    far: "#7d9a7c",
    ground: ["#7aa24a", "#54803a"],
    dirt: "#a5864e",
    tree: "wild",
  },
  {
    sky: ["#4a7fc0", "#e6ddc0"],
    far: "#87966b",
    ground: ["#86a34a", "#5f8038"],
    dirt: "#ad9058",
    tree: "olive",
  },
  {
    sky: ["#54749e", "#c9d3d8"],
    far: "#5e7a6d",
    ground: ["#4f8d43", "#356a33"],
    dirt: "#857352",
    tree: "fir",
  },
  {
    sky: ["#4c6fa8", "#f0d2a6"],
    far: "#6c7f78",
    ground: ["#64923f", "#466f33"],
    dirt: "#94784c",
    tree: "fir",
  },
  {
    sky: ["#6d6f7d", "#d8b991"],
    far: "#6a625f",
    ground: ["#6d8145", "#4d5f36"],
    dirt: "#75624c",
    tree: "bare",
  },
  {
    sky: ["#5c6b78", "#c3bfae"],
    far: "#565d5c",
    ground: ["#707c4a", "#4f5937"],
    dirt: "#6d5f4c",
    tree: "bare",
  },
  {
    sky: ["#2f62a8", "#c2dcf0"],
    far: "#5d6f84",
    ground: ["#5e8a4c", "#41693b"],
    dirt: "#70757c",
    tree: "round",
  },
  {
    sky: ["#1b1f4a", "#d1688f"],
    far: "#2b2a55",
    ground: ["#3c6a5c", "#274a46"],
    dirt: "#4a5160",
    tree: "round",
  },
  {
    sky: ["#05061a", "#2b1c5c"],
    far: "#1b1740",
    ground: ["#5b4f8a", "#3a3263"],
    dirt: "#7f8bb0",
    tree: "crystal",
  },
];

export function horizon(height) {
  return Math.round(height * 0.34);
}

export function paintScenery({ width, height, epoch, seed, settled }) {
  const canvas = makeCanvas(width, height);
  const p = brush(canvas.getContext("2d"));
  const look = LOOKS[epoch];
  const random = scatter(seed + 1);
  const line = horizon(height);

  paintSky(p, look, width, line, random, epoch);
  paintDistance(p, look, width, line, random, epoch, settled);
  paintGround(p, look, width, height, line, random, settled);
  paintTrees(p, look, width, height, line, random, settled);
  return canvas;
}

function paintSky(p, { sky }, width, line, random, epoch) {
  const bands = 14;
  for (let i = 0; i < bands; i++) {
    const top = Math.round((i / bands) * line);
    const tall = Math.ceil(line / bands) + 1;
    p(mix(sky[0], sky[1], i / (bands - 1)), 0, top, width, tall);
    // Dither the edge between two bands.
    for (let x = i % 2; x < width; x += 2) {
      p(mix(sky[0], sky[1], Math.max(0, i - 1) / (bands - 1)), x, top);
    }
  }

  if (epoch >= 8) {
    for (let i = 0; i < 70; i++) {
      p(
        random() < 0.2 ? "#ffffff" : "#8f93c4",
        Math.floor(random() * width),
        Math.floor(random() * line * 0.9)
      );
    }
  }
  if (epoch === 9) {
    // A ringed planet hangs over the colony.
    disc(p, 246, 26, 17, "#d98a5a");
    disc(p, 242, 22, 11, "#f0b27c");
    p("#f5dfb8", 220, 27, 52, 2);
    p("#a3603f", 232, 33, 28, 2);
  } else {
    disc(
      p,
      epoch === 8 ? 212 : 220,
      epoch < 5 ? 20 : 26,
      9,
      epoch === 8 ? "#ffd9a0" : "#fff2b8"
    );
  }
}

function disc(p, x, y, radius, colour) {
  for (let dy = -radius; dy <= radius; dy++) {
    const half = Math.round(Math.sqrt(radius * radius - dy * dy));
    p(colour, x - half, y + dy, half * 2, 1);
  }
}

function paintDistance(p, look, width, line, random, epoch, settled) {
  const phase = random() * 9;
  for (let x = 0; x < width; x += 2) {
    const tall =
      9 + Math.sin(x / 31 + phase) * 6 + Math.sin(x / 13 + phase * 2) * 3;
    p(look.far, x, line - Math.round(tall), 2, Math.round(tall));
  }
  if (!settled) {
    return;
  }

  for (let x = 6 + random() * 10; x < width - 14; x += 13 + random() * 15) {
    const left = Math.round(x);
    if (epoch <= 1) {
      // Round huts.
      p("#8c6b42", left, line - 5, 9, 5);
      p("#b58f55", left - 1, line - 8, 11, 3);
      p("#b58f55", left + 2, line - 10, 5, 2);
      p("#2c2118", left + 3, line - 4, 3, 4);
    } else if (epoch === 2) {
      // Temples and villas.
      p("#e3d8bd", left, line - 8, 12, 8);
      p("#b3563c", left - 1, line - 11, 14, 3);
      for (let column = 1; column < 12; column += 3) {
        p("#b8ab8a", left + column, line - 8, 1, 8);
      }
    } else if (epoch <= 4) {
      // Timber houses and a church.
      const tall = 7 + Math.floor(random() * 4);
      p("#dccfae", left, line - tall, 10, tall);
      p("#5a3b28", left, line - tall, 10, 1);
      p("#5a3b28", left + 4, line - tall, 1, tall);
      p("#8f4630", left - 1, line - tall - 3, 12, 3);
      p("#8f4630", left + 1, line - tall - 5, 8, 2);
      if (random() < 0.25) {
        p("#a7adb5", left + 3, line - tall - 13, 5, 13);
        p("#4b5a6b", left + 4, line - tall - 17, 3, 4);
      }
    } else if (epoch <= 6) {
      // Brick factories.
      const tall = 9 + Math.floor(random() * 6);
      p("#7d4636", left, line - tall, 13, tall);
      p("#5f3429", left + 9, line - tall - 11, 4, 11);
      for (let window = 1; window < 8; window += 3) {
        p("#f0c96b", left + window, line - tall + 3, 2, 2);
      }
    } else {
      // Towers of glass, and later of light.
      const tall = 12 + Math.floor(random() * (epoch === 7 ? 14 : 24));
      const wall =
        epoch === 7 ? "#7f8fa3" : epoch === 8 ? "#232a4d" : "#3b3c78";
      const light =
        epoch === 7 ? "#c8e2f5" : epoch === 8 ? "#ffd36b" : "#7fffe1";
      p(wall, left, line - tall, 10, tall);
      for (let y = 2; y < tall - 1; y += 3) {
        for (let window = 1; window < 9; window += 3) {
          if (random() < 0.7) {
            p(light, left + window, line - tall + y, 2, 1);
          }
        }
      }
      if (epoch === 9) {
        p("#7fffe1", left + 4, line - tall - 5, 1, 5);
      }
    }
  }
}

function paintGround(p, look, width, height, line, random, settled) {
  const deep = height - line;
  for (let y = 0; y < deep; y++) {
    p(mix(look.ground[0], look.ground[1], y / deep), 0, line + y, width, 1);
  }
  // Tufts and stones, larger nearer the front.
  for (let i = 0; i < 420; i++) {
    const depth = random();
    const x = Math.floor(random() * width);
    const y = line + 2 + Math.floor(depth * (deep - 3));
    const colour = random() < 0.5 ? look.ground[0] : look.ground[1];
    p(
      mix(colour, random() < 0.5 ? "#ffffff" : "#000000", 0.13),
      x,
      y,
      1 + Math.round(depth * 3),
      1
    );
  }

  if (settled) {
    // Trodden ground around the buildings, and a road out to the right.
    const patch = (cx, cy, rx, ry) => {
      for (let y = -ry; y <= ry; y++) {
        const half = Math.round(
          rx * Math.sqrt(1 - (y / ry) ** 2) + random() * 4
        );
        p(look.dirt, cx - half, cy + y, half * 2, 1);
      }
    };
    patch(160, line + 46, 52, 11);
    patch(58, line + 40, 36, 8);
    patch(262, line + 40, 36, 8);
    for (let x = 60; x < width; x++) {
      const y = line + 50 + Math.round(Math.sin(x / 40) * 2);
      p(look.dirt, x, y, 1, 7);
      if (x % 9 < 4) {
        p(mix(look.dirt, "#000000", 0.18), x, y + 3);
      }
    }
  }
}

function paintTrees(p, look, width, height, line, random, settled) {
  const spots = [];
  const count = settled ? 9 : 26;
  for (let i = 0; i < count; i++) {
    const x = Math.floor(random() * width);
    // Keep the middle of a settled land free.
    const y = settled
      ? line + 5 + Math.floor(random() * 10)
      : line + 6 + Math.floor(random() * (height - line - 14));
    spots.push({ x, y });
  }
  spots.sort((a, b) => a.y - b.y);
  spots.forEach(({ x, y }) => tree(p, look.tree, x, y));
}

function tree(p, kind, x, y) {
  p("rgb(0 0 0 / 22%)", x - 6, y - 1, 13, 2);
  if (kind === "crystal") {
    p("#7fffe1", x - 1, y - 15, 3, 15);
    p("#c9fff4", x - 1, y - 15, 1, 15);
    p("#b18cff", x - 5, y - 9, 3, 9);
    p("#b18cff", x + 3, y - 11, 3, 11);
    return;
  }
  p("#5a3d26", x - 1, y - 7, 3, 7);
  if (kind === "fir") {
    [4, 6, 8].forEach((half, i) => {
      p("#2d5a3a", x - half, y - 20 + i * 5, half * 2 + 1, 5);
      p("#3f7a4c", x - half, y - 20 + i * 5, half, 1);
    });
    p("#2d5a3a", x - 1, y - 23, 3, 3);
  } else if (kind === "bare") {
    p("#5a3d26", x, y - 18, 1, 12);
    p("#5a3d26", x - 5, y - 14, 5, 1);
    p("#5a3d26", x + 1, y - 11, 5, 1);
    p("#5a3d26", x - 5, y - 17, 1, 3);
    p("#5a3d26", x + 5, y - 15, 1, 4);
  } else {
    const leaf =
      kind === "olive" ? ["#6d7f4a", "#8ea05f"] : ["#2f6b35", "#4c9348"];
    p(leaf[0], x - 6, y - 17, 13, 10);
    p(leaf[0], x - 4, y - 20, 9, 3);
    p(leaf[1], x - 4, y - 19, 5, 3);
    p(leaf[1], x - 6, y - 15, 4, 3);
    p(leaf[1], x + 2, y - 14, 3, 2);
  }
}
