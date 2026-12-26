import { FIRE, FIRE_FRAMES } from "./gallery.js";
import { drawGlow, drawWave } from "./glow.js";

const MOST = 420;

// Everything short-lived that is only there to be looked at: sparks, smoke,
// explosions and rings of pressure. It uses its own randomness, so it never
// changes how a game goes.
export default class Sparks {
  #all = [];
  #shake = 0;

  between(low, high) {
    return low + Math.random() * (high - low);
  }

  // What is `behind` is drawn first, under everything else.
  add(spark) {
    if (this.#all.length < MOST) {
      this.#all.push({ dx: 0, dy: 0, drag: 0, fall: 0, age: 0, ...spark });
    }
  }

  shake(strength) {
    this.#shake = Math.max(this.#shake, strength);
  }

  // Puts everything elsewhere, when the field gets another shape.
  relocate(to) {
    this.#all.forEach((spark) => Object.assign(spark, to(spark)));
  }

  // Glowing bits that fly in all directions.
  scatter({ x, y, count, speed, colour, life = 0.7, size = 3, fall = 0 }) {
    for (let i = 0; i < count; i++) {
      const angle = Math.random() * Math.PI * 2;
      const pace = speed * this.between(0.2, 1);
      this.add({
        kind: "spark",
        x,
        y,
        dx: Math.cos(angle) * pace,
        dy: Math.sin(angle) * pace,
        drag: 1.6,
        fall,
        life: life * this.between(0.5, 1.2),
        size: size * this.between(0.6, 1.3),
        colour,
      });
    }
  }

  smoke({ x, y, count = 1, size, colour = "60 58 66", life = 1.4, rise = 0 }) {
    for (let i = 0; i < count; i++) {
      this.add({
        kind: "smoke",
        x: x + this.between(-0.5, 0.5) * size,
        y: y + this.between(-0.5, 0.5) * size,
        dx: this.between(-0.4, 0.4) * size,
        dy: this.between(-0.4, 0.4) * size - rise,
        drag: 0.8,
        life: life * this.between(0.7, 1.2),
        size: size * this.between(0.6, 1.1),
        colour,
        behind: true,
      });
    }
  }

  // `size` is how far the fire reaches, more or less.
  explode({ x, y, size, seconds = 0.9, kind = "air", dx = 0, dy = 0 }) {
    this.add({
      kind,
      x,
      y,
      dx,
      dy,
      life: seconds,
      size,
      turn: kind === "air" ? Math.random() * Math.PI * 2 : 0,
    });
    this.wave({ x, y, size: size * 1.5 });
  }

  wave({ x, y, size, colour = "255 200 140", life = 0.45 }) {
    this.add({ kind: "wave", x, y, size, colour, life });
  }

  step(dt) {
    this.#shake = Math.max(this.#shake - dt * 26, 0);
    this.#all = this.#all.filter((spark) => {
      const slower = Math.exp(-spark.drag * dt);
      spark.age += dt;
      spark.dy += spark.fall * dt;
      spark.dx *= slower;
      spark.dy *= slower;
      spark.x += spark.dx * dt;
      spark.y += spark.dy * dt;
      return spark.age < spark.life;
    });
  }

  // Moves everything that is drawn next, for as long as the ground trembles.
  tremble(context) {
    const reach = this.#shake;
    if (reach > 0) {
      context.translate(
        this.between(-reach, reach) * 0.5,
        this.between(-reach, reach) * 0.5
      );
    }
  }

  draw(context, { behind = false } = {}) {
    this.#all
      .filter((spark) => !!spark.behind === behind)
      .forEach((spark) => this.#paint(context, spark));
  }

  #paint(context, spark) {
    const { kind, x, y, size, colour } = spark;
    const share = spark.age / spark.life;
    if (kind === "spark") {
      const speed = Math.hypot(spark.dx, spark.dy);
      drawGlow(context, {
        x,
        y,
        radius: size * (1.3 - share * 0.6),
        colour,
        alpha: 1.5 * (1 - share),
        turn: Math.atan2(spark.dy, spark.dx) + Math.PI / 2,
        long: 1 + Math.min(speed / 110, 3),
      });
    } else if (kind === "smoke") {
      drawGlow(context, {
        x,
        y,
        radius: size * (0.7 + share * 1.1),
        colour,
        alpha: Math.min(share * 6, 1) * (1 - share) * 0.75,
        blend: "source-over",
      });
    } else if (kind === "wave") {
      const out = 1 - (1 - share) ** 3;
      drawWave(context, {
        x,
        y,
        radius: size * out,
        colour,
        alpha: (1 - share) * 0.5,
        wide: 1 + size * 0.09 * (1 - share),
      });
    } else {
      drawGlow(context, {
        x,
        y: kind === "ground" ? y - size * 0.6 : y,
        radius: size * 2.1,
        colour: "255 150 60",
        alpha: (1 - share) ** 2.4,
      });
      FIRE.draw(context, kind, {
        frame: Math.floor(share * FIRE_FRAMES[kind]),
        x,
        y,
        scale: size / 88,
        turn: spark.turn,
      });
    }
  }
}
