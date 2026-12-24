import { ajax } from "discourse/lib/ajax";
import DiscourseRoute from "discourse/routes/discourse";
import { i18n } from "discourse-i18n";
import { hasGame } from "../lib/arcade/registry.js";

export default class ArcadeRoute extends DiscourseRoute {
  beforeModel(transition) {
    if (!this.currentUser) {
      transition.send("showLogin");
    }
  }

  titleToken() {
    return i18n("arcade.title");
  }

  async model() {
    if (!this.currentUser) {
      return { games: [] };
    }
    const { games } = await ajax("/arcade/api/games.json");
    return { games: games.filter(({ key }) => hasGame(key)) };
  }
}
