// Pixel art for Turbo Epochs is drawn with plain rectangles on a small canvas,
// which is then enlarged without smoothing.
const cache = new Map();
const CACHE_LIMIT = 1500;

export function makeCanvas(width, height) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  return canvas;
}

// Returns a function that paints a rectangle relative to an origin.
export function brush(context, originX = 0, originY = 0) {
  return (colour, x, y, width = 1, height = 1) => {
    context.fillStyle = colour;
    context.fillRect(originX + x, originY + y, width, height);
  };
}

// Paints a picture once and then stamps it. The origin is where (0, 0) of the
// painting ends up.
export function stamp(context, key, box, paint, x, y, flip = false) {
  let picture = cache.get(key);
  if (!picture) {
    picture = makeCanvas(box.width, box.height);
    paint(brush(picture.getContext("2d"), box.x, box.y));
    if (cache.size >= CACHE_LIMIT) {
      cache.clear();
    }
    cache.set(key, picture);
  }

  if (flip) {
    context.save();
    context.translate(Math.round(x), Math.round(y));
    context.scale(-1, 1);
    context.drawImage(picture, -box.x, -box.y);
    context.restore();
  } else {
    context.drawImage(picture, Math.round(x) - box.x, Math.round(y) - box.y);
  }
}

// The same number always gives the same scenery.
export function scatter(seed) {
  let state = (seed * 7919 + 13) % 2147483647;
  return () => {
    state = (state * 16807) % 2147483647;
    return state / 2147483647;
  };
}

export function mix(from, to, amount) {
  const read = (colour) =>
    [1, 3, 5].map((at) => parseInt(colour.slice(at, at + 2), 16));
  const [a, b] = [read(from), read(to)];
  return `rgb(${a.map((value, i) => Math.round(value + (b[i] - value) * amount)).join(" ")})`;
}
