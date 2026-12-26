// The least that is left for a game, however low the window is.
const LEAST = 160;
// Between the game and the edges of the window.
const MARGIN = 8;

// Phones, and windows that are just as narrow.
export function isPortrait() {
  return window.innerWidth < 600 && window.innerHeight > window.innerWidth;
}

// How much height there is for the field itself: the window, without the header
// of the forum and without the buttons and the text below the field.
export function roomFor(player, stage) {
  const visible = window.visualViewport;
  // Zooming in with two fingers is not a smaller window.
  const height =
    visible && Math.abs(visible.scale - 1) < 0.01
      ? visible.height
      : window.innerHeight;
  const below = player.offsetHeight - stage.offsetHeight;
  return Math.max(
    Math.floor(height - headerHeight() - below - MARGIN * 2),
    LEAST
  );
}

// The header stays at the top of the window while scrolling.
export function headerHeight() {
  return document.querySelector(".d-header")?.offsetHeight ?? 0;
}

export function scrollToPlayer(player) {
  player.style.scrollMarginTop = `${headerHeight() + MARGIN}px`;
  player.scrollIntoView({ block: "start" });
}
