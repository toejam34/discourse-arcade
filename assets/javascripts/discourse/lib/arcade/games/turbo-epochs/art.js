import getURL from "discourse/lib/get-url";

// The pictures of Turbo Epochs. They load when first needed; until then the
// game goes on without them. Anything in a tribe's colour is stored in white,
// next to a "-tint" picture that marks the parts to colour in.
const FOLDER = "/plugins/discourse-arcade/images/turbo-epochs";
// The pictures are this much larger than they are shown.
export const DETAIL = 1.5;
const MOST_TINTED = 28;

const pictures = new Map();
const tinted = new Map();

function picture(name) {
  if (!pictures.has(name)) {
    const image = new Image();
    const entry = { image, ready: false };
    image.onload = () => (entry.ready = true);
    image.src = getURL(`${FOLDER}/${name}.webp`);
    pictures.set(name, entry);
  }
  const { image, ready } = pictures.get(name);
  return ready ? image : null;
}

export function preload(names) {
  names.forEach((name) => picture(name));
}

// A picture as it is, or in the colour of a tribe.
export function art(name, colour = null) {
  if (!colour) {
    return picture(name);
  }

  const key = `${name} ${colour}`;
  const known = tinted.get(key);
  if (known) {
    // Keep what was used last at the end.
    tinted.delete(key);
    tinted.set(key, known);
    return known;
  }

  const [plain, tint] = [picture(name), picture(`${name}-tint`)];
  if (!plain || !tint) {
    return null;
  }
  const { width, height } = plain;
  const layer = makeCanvas(width, height);
  const paint = layer.getContext("2d");
  paint.drawImage(tint, 0, 0);
  paint.globalCompositeOperation = "source-in";
  paint.fillStyle = colour;
  paint.fillRect(0, 0, width, height);

  const canvas = makeCanvas(width, height);
  const context = canvas.getContext("2d");
  context.drawImage(plain, 0, 0);
  context.globalCompositeOperation = "multiply";
  context.drawImage(layer, 0, 0);

  tinted.set(key, canvas);
  if (tinted.size > MOST_TINTED) {
    tinted.delete(tinted.keys().next().value);
  }
  return canvas;
}

export function makeCanvas(width, height) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  return canvas;
}

// A sheet of equally large pictures. x and y are the spot in each of them
// that stands on the ground.
export const SHEETS = {
  men: { width: 152, height: 124, x: 62, y: 104, columns: 7 },
  tower: { width: 480, height: 520, x: 240, y: 410, columns: 3 },
  machines: { width: 224, height: 150, x: 104, y: 122, columns: 4 },
  fire: { width: 240, height: 260, x: 120, y: 225, columns: 8 },
  clouds: { width: 320, height: 150, x: 160, y: 75, columns: 3 },
};

export function drawFrame(
  context,
  source,
  sheet,
  frame,
  x,
  y,
  { flip = false, scale = 1, turn = 0 } = {}
) {
  if (!source) {
    return;
  }
  const { width, height, columns } = sheet;
  const size = scale / DETAIL;
  const left = (frame % columns) * width;
  const top = Math.floor(frame / columns) * height;
  if (flip || turn) {
    context.save();
    context.translate(x, y);
    context.rotate(turn);
    context.scale(flip ? -1 : 1, 1);
    context.drawImage(
      source,
      left,
      top,
      width,
      height,
      -sheet.x * size,
      -sheet.y * size,
      width * size,
      height * size
    );
    context.restore();
    return;
  }
  context.drawImage(
    source,
    left,
    top,
    width,
    height,
    x - sheet.x * size,
    y - sheet.y * size,
    width * size,
    height * size
  );
}
