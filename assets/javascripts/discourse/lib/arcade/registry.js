import { i18n } from "discourse-i18n";

// One line per game, with the same key as in lib/discourse_arcade/games.rb.
// Each game is a separate file that is only downloaded when someone opens it.
const LOADERS = {
  rocks: () => import("./games/rocks.js"),
  defence: () => import("./games/defence.js"),
  epochs: () => import("./games/epochs.js"),
  breakers: () => import("./games/breakers.js"),
  mudlarks: () => import("./games/mudlarks.js"),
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

// What the stages of a game are called, such as "Islands", and one of them.
export function stagesName(key) {
  return i18n(`arcade.games.${key}.stages`);
}

export function stageName(key, stage) {
  return `${stage}. ${i18n(`arcade.games.${key}.stage_names.${stage}`)}`;
}

export function gameControls(key) {
  return i18n(`arcade.games.${key}.controls`);
}
