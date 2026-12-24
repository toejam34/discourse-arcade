import { i18n } from "discourse-i18n";

// One line per game, with the same key as in lib/discourse_arcade/games.rb.
// Each game is a separate file that is only downloaded when someone opens it.
const LOADERS = {
  "turbo-rocks": () => import("./games/turbo-rocks.js"),
  "turbo-defence": () => import("./games/turbo-defence.js"),
  "turbo-epochs": () => import("./games/turbo-epochs.js"),
};

export async function loadGame(key) {
  const loader = LOADERS[key];
  return loader ? (await loader()).default : null;
}

export function hasGame(key) {
  return Object.hasOwn(LOADERS, key);
}

export function gameName(key) {
  return i18n(`arcade.games.${key}.name`);
}

export function gameDescription(key) {
  return i18n(`arcade.games.${key}.description`);
}

export function gameControls(key) {
  return i18n(`arcade.games.${key}.controls`);
}
