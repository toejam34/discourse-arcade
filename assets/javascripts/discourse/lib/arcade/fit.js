// The least that is left for a game, however low the window is.
const LEAST = 160;
// Between the game and the edges of the window.
const MARGIN = 8;

// Phones, and windows that are just as narrow.
export function isPortrait() {
  return window.innerWidth < 600 && window.innerHeight > window.innerWidth;
}

// Low and wide, like a phone on its side. Everything else then sits beside the
// field in full screen. The same condition is in arcade.scss.
const ON_ITS_SIDE = "(orientation: landscape) and (max-height: 560px)";

// The size of the game that suits the window. It is the same in full screen, so
// that going there never shows less of the game. Only a phone that is unfolded in
// full screen keeps the tall size it had, given as `current`.
export function sizeFor(game, current = null) {
  const tall = game.size({ portrait: true });
  const upright = window.innerHeight > window.innerWidth;
  return isPortrait() || (upright && current?.width === tall.width)
    ? tall
    : game.size({ portrait: false });
}

// A page that was zoomed in with two fingers stays that way, and nothing can zoom
// it out again. So in full screen the player goes where the visible part of the
// page is, and is made smaller by as much as the page is larger.
export function undoZoom(fullScreen) {
  const { style } = document.documentElement;
  const visible = window.visualViewport;
  const scale = visible?.scale ?? 1;
  const zoomed = fullScreen && scale > 1.01;
  const place = zoomed && {
    left: `${visible.offsetLeft}px`,
    top: `${visible.offsetTop}px`,
    "width-seen": `${visible.width * scale}px`,
    "height-seen": `${visible.height * scale}px`,
    scale: 1 / scale,
  };
  ["left", "top", "width-seen", "height-seen", "scale"].forEach((name) =>
    zoomed
      ? style.setProperty(`--arcade-${name}`, place[name])
      : style.removeProperty(`--arcade-${name}`)
  );
}

// What is left for the field in full screen.
export function fullScreenRoom(player, stage) {
  const style = getComputedStyle(player);
  const sum = (...names) =>
    names.reduce((total, name) => total + (parseFloat(style[name]) || 0), 0);
  const room = {
    width: player.clientWidth - sum("paddingLeft", "paddingRight"),
    height: player.clientHeight - sum("paddingTop", "paddingBottom"),
  };
  if (!window.matchMedia(ON_ITS_SIDE).matches) {
    [...player.children]
      .filter((child) => child !== stage && child.offsetHeight)
      .forEach((child) => (room.height -= child.offsetHeight + sum("rowGap")));
  }
  return room;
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
