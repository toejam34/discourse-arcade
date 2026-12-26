// What the elements look like: a lump, a crystal, a log and so on, each in its
// own colour. The last two numbers of a facet are how light it is.
const LOOKS = {
  wood: { shape: "log", colour: [28, 48, 38] },
  rock: { shape: "lump", colour: [215, 8, 52] },
  bone: { shape: "bone", colour: [45, 35, 84] },
  slate: { shape: "slab", colour: [235, 22, 40] },
  sunstone: { shape: "crystal", colour: [42, 96, 54] },
  gloomite: { shape: "crystal", colour: [272, 48, 44] },
  bogwax: { shape: "drop", colour: [88, 52, 40] },
  custardite: { shape: "lump", colour: [50, 92, 62] },
  brassic: { shape: "bar", colour: [38, 72, 48] },
  wobblium: { shape: "drop", colour: [322, 80, 62] },
  grumblite: { shape: "lump", colour: [8, 66, 42] },
  fizzium: { shape: "crystal", colour: [176, 82, 50] },
  lintium: { shape: "bar", colour: [205, 24, 70] },
  bafflegab: { shape: "crystal", colour: [120, 78, 46] },
};
// Facets from the back to the front, on a square from -1 to 1.
const SHAPES = {
  lump: [
    [
      -6,
      [-0.9, 0.3],
      [-0.6, -0.5],
      [0, -0.75],
      [0.65, -0.55],
      [0.9, 0.2],
      [0.5, 0.75],
      [-0.5, 0.75],
    ],
    [16, [-0.6, -0.5], [0, -0.75], [0.2, -0.1], [-0.35, 0.15]],
    [6, [0, -0.75], [0.65, -0.55], [0.55, 0], [0.2, -0.1]],
    [-14, [0.2, -0.1], [0.55, 0], [0.9, 0.2], [0.5, 0.75], [0.1, 0.75]],
  ],
  crystal: [
    [-12, [0.1, 0.8], [0.35, -0.1], [0.62, -0.35], [0.85, 0], [0.7, 0.8]],
    [4, [-0.8, 0.8], [-0.85, 0.1], [-0.6, -0.2], [-0.35, 0.1], [-0.2, 0.8]],
    [20, [-0.4, 0.8], [-0.4, -0.5], [0, -0.95], [0, 0.8]],
    [-4, [0, 0.8], [0, -0.95], [0.4, -0.45], [0.35, 0.8]],
  ],
  slab: [
    [16, [-0.9, 0], [-0.2, -0.5], [0.9, -0.2], [0.2, 0.35]],
    [-4, [-0.9, 0], [0.2, 0.35], [0.2, 0.7], [-0.9, 0.35]],
    [-16, [0.2, 0.35], [0.9, -0.2], [0.9, 0.15], [0.2, 0.7]],
  ],
  bar: [
    [20, [-0.55, -0.4], [0.4, -0.55], [0.7, -0.2], [-0.35, 0]],
    [2, [-0.55, -0.4], [-0.35, 0], [-0.5, 0.6], [-0.9, 0.1]],
    [-10, [-0.35, 0], [0.7, -0.2], [0.9, 0.35], [-0.5, 0.6]],
  ],
};

export const elementColour = (name, light = 0) => {
  const [hue, strength, base] = LOOKS[name].colour;
  return `hsl(${hue} ${strength}% ${base + light}%)`;
};

export function drawElement(context, name, x, y, size) {
  const { shape } = LOOKS[name];
  const colour = (light) => elementColour(name, light);
  context.save();
  context.translate(x, y);
  context.scale(size, size);
  context.lineJoin = "round";
  context.lineCap = "round";
  const dark = colour(-32);

  if (SHAPES[shape]) {
    SHAPES[shape].forEach(([light, ...points]) => {
      context.beginPath();
      points.forEach((point) => context.lineTo(...point));
      context.closePath();
      context.fillStyle = colour(light);
      context.strokeStyle = dark;
      context.lineWidth = 0.08;
      context.fill();
      context.stroke();
    });
  } else if (shape === "drop") {
    const shade = context.createRadialGradient(-0.3, -0.05, 0, 0, 0.1, 1);
    shade.addColorStop(0, colour(30));
    shade.addColorStop(0.5, colour(0));
    shade.addColorStop(1, colour(-24));
    context.beginPath();
    context.moveTo(0, -0.95);
    context.bezierCurveTo(0.15, -0.3, 0.8, -0.1, 0.75, 0.35);
    context.bezierCurveTo(0.7, 1, -0.7, 1, -0.75, 0.35);
    context.bezierCurveTo(-0.8, -0.1, -0.15, -0.3, 0, -0.95);
    context.fillStyle = shade;
    context.fill();
    context.strokeStyle = dark;
    context.lineWidth = 0.08;
    context.stroke();
  } else {
    const thick = shape === "log" ? 0.62 : 0.3;
    const stroke = (width, light) => {
      context.beginPath();
      context.moveTo(-0.5, 0.35);
      context.lineTo(0.5, -0.3);
      context.strokeStyle = light === null ? dark : colour(light);
      context.lineWidth = width;
      context.stroke();
    };
    stroke(thick + 0.14, null);
    stroke(thick, 0);
    context.translate(-0.06, -0.12);
    stroke(thick * 0.35, 14);
    context.translate(0.06, 0.12);
    const ends =
      shape === "log"
        ? [[0.56, -0.34, 0.27, 28]]
        : [
            [-0.68, 0.26, 0.2, 4],
            [-0.5, 0.52, 0.2, 0],
            [0.52, -0.52, 0.2, 6],
            [0.68, -0.26, 0.2, 0],
          ];
    ends.forEach(([ex, ey, radius, light]) => {
      context.beginPath();
      context.arc(ex, ey, radius, 0, Math.PI * 2);
      context.fillStyle = colour(light);
      context.fill();
      context.strokeStyle = colour(-14);
      context.lineWidth = 0.06;
      context.stroke();
    });
  }
  context.restore();
}
