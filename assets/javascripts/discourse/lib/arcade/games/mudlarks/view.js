import { WORLD } from "./tracks.js";

// The pictures of the tracks were taken from this high up.
const ELEVATION = Math.PI / 3;
const SIN = Math.sin(ELEVATION);
const COS = Math.cos(ELEVATION);

const BARS = { wide: 76, tall: 160 };
export const SIZES = {
  wide: {
    width: WORLD.width,
    height: BARS.wide + Math.round(WORLD.height * SIN),
  },
  tall: {
    width: WORLD.height,
    height: BARS.tall + Math.round(WORLD.width * SIN),
  },
};

// Where things of the world are on the screen. A phone that is held upright sees
// the same world, turned by a quarter.
export default class View {
  constructor({ width, height }) {
    this.tall = height > width;
    this.name = this.tall ? "tall" : "wide";
    this.width = width;
    this.height = height;
    this.top = BARS[this.name];
    // On a phone everything is small, so words are made larger.
    this.letters = this.tall ? 1.32 : 1;
  }

  place({ x, y, z = 0 }) {
    return this.tall
      ? { x: y, y: this.top + (WORLD.width - x) * SIN - z * COS }
      : { x, y: this.top + y * SIN - z * COS };
  }

  // A direction in the world, as a direction on ground seen like this.
  turn(angle) {
    return this.tall ? angle - Math.PI / 2 : angle;
  }

  // The same direction once it is flat on the screen.
  flat(angle) {
    const turned = this.turn(angle);
    return Math.atan2(Math.sin(turned) * SIN, Math.cos(turned));
  }
}
