// Browsers keep the files of plugins for a year, and don't ask for them again.
// So every address carries the version of the plugin: after an update all
// pictures and sounds are fetched anew. Keep it equal to that in plugin.rb.
export const VERSION = "0.12.0";

export function asset(path) {
  return `/plugins/discourse-arcade/${path}?v=${VERSION}`;
}
