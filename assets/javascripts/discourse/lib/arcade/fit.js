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

// The size of the game that suits the window. A game that has the whole screen
// gets the one that fills the most of it.
export function sizeFor(game, room = null) {
  const tall = game.size({ portrait: true });
  const wide = game.size({ portrait: false });
  if (!room) {
    return isPortrait() ? tall : wide;
  }
  const covers = ({ width, height }) =>
    width * height * Math.min(room.width / width, room.height / height) ** 2;
  return covers(tall) > covers(wide) ? tall : wide;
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
