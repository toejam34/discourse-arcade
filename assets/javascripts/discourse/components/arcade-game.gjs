import Component from "@glimmer/component";
import { tracked } from "@glimmer/tracking";
import { action } from "@ember/object";
import { LinkTo } from "@ember/routing";
import { ajax } from "discourse/lib/ajax";
import { popupAjaxError } from "discourse/lib/ajax-error";
import dIcon from "discourse/ui-kit/helpers/d-icon";
import { i18n } from "discourse-i18n";
import { gameName } from "../lib/arcade/registry.js";
import ArcadePlayer from "./arcade-player.gjs";
import ArcadeScoreboard from "./arcade-scoreboard.gjs";

export default class ArcadeGame extends Component {
  @tracked updatedBoard = null;
  @tracked loading = false;

  #latest = 0;

  get board() {
    return this.updatedBoard ?? this.args.scoreboard;
  }

  @action
  async load({
    period = this.board.period,
    stage = this.board.stage,
    list = !!this.board.stages,
  } = {}) {
    const request = ++this.#latest;
    this.loading = true;

    try {
      const path = `/arcade/api/games/${this.args.gameKey}`;
      const board = list
        ? await ajax(`${path}/stages.json`, { data: { period } })
        : await ajax(`${path}.json`, { data: { period, stage } });
      // A slower, older answer must not replace a newer one.
      if (request === this.#latest) {
        this.updatedBoard = board;
      }
    } catch (error) {
      popupAjaxError(error);
    } finally {
      if (request === this.#latest) {
        this.loading = false;
      }
    }
  }

  @action
  scoreSaved() {
    return this.load();
  }

  <template>
    <section class="arcade arcade-game" data-game={{@gameKey}}>
      <header class="arcade__header">
        <LinkTo class="arcade__back" @route="arcade">
          {{dIcon "chevron-left"}}
          {{i18n "arcade.title"}}
        </LinkTo>
        <h1>{{gameName @gameKey}}</h1>
      </header>

      <div class="arcade-game__columns">
        <ArcadePlayer
          @game={{@game}}
          @gameKey={{@gameKey}}
          @onScoreSaved={{this.scoreSaved}}
        />
        <ArcadeScoreboard
          @board={{this.board}}
          @loading={{this.loading}}
          @onChange={{this.load}}
        />
      </div>
    </section>
  </template>
}
