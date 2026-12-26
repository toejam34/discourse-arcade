import getURL from "discourse/lib/get-url";
import { asset } from "./asset.js";

const pictures = new Map();

// The pictures of one game: sheets of frames of the same size, that load when
// they are first needed. Until then the game goes on without them.
//
// A sheet has a width and height for its frames, and x and y for the point in a
// frame that is put in place, by default its middle.
export default class Gallery {
  #folder;
  #sheets;

  constructor(folder, sheets = {}) {
    this.#folder = folder;
    this.#sheets = sheets;
  }

  preload(names = Object.keys(this.#sheets)) {
    names.forEach((name) => this.picture(name));
  }

  picture(name) {
    const address = asset(`images/${this.#folder}/${name}.webp`);
    if (!pictures.has(address)) {
      const image = new Image();
      const entry = { image, ready: false };
      image.onload = () => (entry.ready = true);
      image.src = getURL(address);
      pictures.set(address, entry);
    }
    const { image, ready } = pictures.get(address);
    return ready ? image : null;
  }

  // `frame` counts from left to right and then down, `turn` is in radians, and
  // `flip` mirrors the picture.
  draw(
    context,
    name,
    { frame = 0, x, y, scale = 1, turn = 0, alpha = 1, flip = false }
  ) {
    const picture = this.picture(name);
    if (!picture || alpha <= 0) {
      return;
    }
    const { width, height, ...point } = this.#sheets[name];
    const columns = Math.floor(picture.width / width);
    context.save();
    context.globalAlpha = Math.min(alpha, 1);
    context.imageSmoothingQuality = "high";
    context.translate(x, y);
    context.rotate(turn);
    context.scale(flip ? -scale : scale, scale);
    context.drawImage(
      picture,
      (frame % columns) * width,
      Math.floor(frame / columns) * height,
      width,
      height,
      -(point.x ?? width / 2),
      -(point.y ?? height / 2),
      width,
      height
    );
    context.restore();
  }
}

// Fire looks the same in every game: a burst in the air, one that rises from
// the ground, and a ball of burning gas that keeps churning.
export const FIRE = new Gallery("fire", {
  air: { width: 240, height: 240 },
  ground: { width: 240, height: 260, y: 228 },
  orb: { width: 160, height: 160 },
});
export const FIRE_FRAMES = { air: 16, ground: 16, orb: 12 };
