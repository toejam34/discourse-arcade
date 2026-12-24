import { ajax } from "discourse/lib/ajax";
import DiscourseRoute from "discourse/routes/discourse";
import { i18n } from "discourse-i18n";
import { gameName, loadGame } from "../lib/arcade/registry.js";

export default class ArcadeGameRoute extends DiscourseRoute {
  beforeModel(transition) {
    if (!this.currentUser) {
      transition.send("showLogin");
    }
  }

  titleToken() {
    const key = this.currentModel?.key;
    return key ? [gameName(key), i18n("arcade.title")] : i18n("arcade.title");
  }

  async model({ game_key: key }) {
    if (!this.currentUser) {
      return null;
    }
    const [scoreboard, game] = await Promise.all([
      ajax(`/arcade/api/games/${encodeURIComponent(key)}.json`),
      loadGame(key),
    ]);
    return { key, scoreboard, game };
  }

  serialize(model) {
    return { game_key: model.key };
  }
}
