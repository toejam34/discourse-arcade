import { art } from "./art.js";
import { ELEMENTS } from "./recipes.js";

// One picture for each, in the same order as the rules list them.
const FRAME = 96;
const COLUMNS = 7;
const ORDER = Object.keys(ELEMENTS);

// `size` is how far it reaches from the middle.
export function drawElement(context, name, x, y, size) {
  const picture = art("elements");
  if (!picture) {
    return;
  }
  const frame = ORDER.indexOf(name);
  const reach = size * 1.3;
  context.imageSmoothingQuality = "high";
  context.drawImage(
    picture,
    (frame % COLUMNS) * FRAME,
    Math.floor(frame / COLUMNS) * FRAME,
    FRAME,
    FRAME,
    x - reach,
    y - reach,
    reach * 2,
    reach * 2
  );
}
