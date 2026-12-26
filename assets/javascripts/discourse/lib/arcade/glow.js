// Light, drawn on top of the pictures. Every colour is painted only once.
const SIZE = 64;
const lights = new Map();

function light(colour) {
  if (!lights.has(colour)) {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = SIZE;
    const context = canvas.getContext("2d");
    const fade = context.createRadialGradient(32, 32, 0, 32, 32, 32);
    fade.addColorStop(0, `rgb(${colour} / 95%)`);
    fade.addColorStop(0.25, `rgb(${colour} / 48%)`);
    fade.addColorStop(0.6, `rgb(${colour} / 12%)`);
    fade.addColorStop(1, `rgb(${colour} / 0%)`);
    context.fillStyle = fade;
    context.fillRect(0, 0, SIZE, SIZE);
    lights.set(colour, canvas);
  }
  return lights.get(colour);
}

// Colours are written as "255 120 40". A long light is `long` times as tall
// as it is wide. Smoke uses another blend, because it only covers.
export function drawGlow(
  context,
  { x, y, radius, colour, alpha = 1, turn = 0, long = 1, blend = "lighter" }
) {
  context.save();
  context.globalCompositeOperation = blend;
  context.globalAlpha = Math.min(alpha, 1);
  context.translate(x, y);
  if (turn) {
    context.rotate(turn);
  }
  context.drawImage(
    light(colour),
    -radius,
    -radius * long,
    radius * 2,
    radius * 2 * long
  );
  context.restore();
}

// A ring of pressure that spreads from an explosion.
export function drawWave(context, { x, y, radius, colour, alpha, wide }) {
  context.save();
  context.globalCompositeOperation = "lighter";
  context.strokeStyle = `rgb(${colour} / ${Math.round(alpha * 100)}%)`;
  context.lineWidth = wide;
  context.beginPath();
  context.arc(x, y, radius, 0, Math.PI * 2);
  context.stroke();
  context.restore();
}
