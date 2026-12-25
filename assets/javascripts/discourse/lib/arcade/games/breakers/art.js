import getURL from "discourse/lib/get-url";

// The pictures of Breakers. They load when first needed. Until then nothing is
// drawn in their place, and the game goes on.
const IMAGES = "/plugins/discourse-arcade/images";

const pictures = new Map();
const shadows = new Map();

export function art(name) {
  if (!pictures.has(name)) {
    const image = new Image();
    const entry = { image, ready: false };
    image.onload = () => (entry.ready = true);
    // Explosions look the same in every game.
    const folder = name === "fire" ? "epochs" : "breakers";
    image.src = getURL(`${IMAGES}/${folder}/${name}.webp`);
    pictures.set(name, entry);
  }
  const { image, ready } = pictures.get(name);
  return ready ? image : null;
}

export function preload(names) {
  names.forEach((name) => art(name));
}

// The same picture in black, for the shadow on the ground.
function shadowOf(name) {
  const picture = art(name);
  if (picture && !shadows.has(name)) {
    const canvas = document.createElement("canvas");
    // Shadows are soft, so half the size will do.
    canvas.width = picture.width / 2;
    canvas.height = picture.height / 2;
    const context = canvas.getContext("2d");
    context.drawImage(picture, 0, 0, canvas.width, canvas.height);
    context.globalCompositeOperation = "source-in";
    context.fillRect(0, 0, canvas.width, canvas.height);
    shadows.set(name, canvas);
  }
  return shadows.get(name);
}

// Sheets of equally large frames. x and y are the middle of a frame.
const SHEETS = {
  ship: { width: 256, height: 256, x: 128, y: 128 },
  foes: { width: 192, height: 192, x: 96, y: 96 },
  limbs: { width: 192, height: 192, x: 96, y: 96 },
  boss: { width: 768, height: 704, x: 384, y: 352 },
  walls: { width: 256, height: 256, x: 128, y: 128 },
  fire: { width: 240, height: 260, x: 120, y: 160 },
};

export function drawFrame(
  context,
  name,
  { column = 0, row = 0, x, y, size = 0.5, turn = 0, alpha = 1, shadow = 0 }
) {
  const source = shadow ? shadowOf(name) : art(name);
  if (!source) {
    return;
  }
  const sheet = SHEETS[name.replace(/\d+$/, "")];
  const scale = shadow ? 0.5 : 1;
  context.save();
  context.globalAlpha = shadow ? 0.38 : alpha;
  context.translate(x + shadow * 0.7, y + shadow);
  if (turn) {
    context.rotate(turn);
  }
  context.drawImage(
    source,
    column * sheet.width * scale,
    row * sheet.height * scale,
    sheet.width * scale,
    sheet.height * scale,
    -sheet.x * size,
    -sheet.y * size,
    sheet.width * size,
    sheet.height * size
  );
  context.restore();
}
