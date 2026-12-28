import Component from "@glimmer/component";
import { concat, fn, hash } from "@ember/helper";
import { action } from "@ember/object";
import { service } from "@ember/service";
import { ajax } from "discourse/lib/ajax";
import { popupAjaxError } from "discourse/lib/ajax-error";
import { userPath } from "discourse/lib/url";
import { not } from "discourse/truth-helpers";
import DButton from "discourse/ui-kit/d-button";
import dAvatar from "discourse/ui-kit/helpers/d-avatar";
import dIcon from "discourse/ui-kit/helpers/d-icon";
import { i18n } from "discourse-i18n";
import { formatScore } from "../lib/arcade/format.js";
import { stageName, stagesName } from "../lib/arcade/registry.js";

const PERIODS = ["all", "month", "week"];

const PLACES = 10;

export default class ArcadeScoreboard extends Component {
  @service currentUser;
  @service dialog;

  get periods() {
    return PERIODS.map((key) => ({
      key,
      label: `arcade.periods.${key}`,
      active: key === this.args.board.period,
    }));
  }

  get key() {
    return this.args.board.game.key;
  }

  get stagesName() {
    return stagesName(this.key);
  }

  // The name of the island or level that this scoreboard is about.
  get stageName() {
    const { stage } = this.args.board;
    return stage ? stageName(this.key, stage) : null;
  }

  // The best player on each island or level.
  get stages() {
    return this.args.board.stages?.map((item) => ({
      ...item,
      name: stageName(this.key, item.stage),
    }));
  }

  get showsStages() {
    return !!this.stages || !!this.stageName;
  }

  get rows() {
    const { scores = [], me } = this.args.board;
    const rows = scores.map((entry) => ({
      ...entry,
      isMe: entry.user.id === this.currentUser.id,
    }));
    if (!rows.length) {
      return rows;
    }
    while (rows.length < PLACES) {
      rows.push({ position: rows.length + 1 });
    }

    // Members outside the top scores still see where they stand.
    if (me && !rows.some(({ isMe }) => isMe)) {
      rows.push({ ...me, isMe: true, isApart: true });
    }
    return rows;
  }

  @action
  remove(user) {
    this.dialog.deleteConfirm({
      message: i18n("arcade.remove_scores_confirm", {
        username: user.username,
      }),
      didConfirm: async () => {
        try {
          await ajax(`/arcade/api/games/${this.key}/scores/${user.id}.json`, {
            type: "DELETE",
          });
          await this.args.onChange();
        } catch (error) {
          popupAjaxError(error);
        }
      },
    });
  }

  <template>
    <aside aria-busy={{if @loading "true"}} class="arcade-scoreboard">
      <h2>{{dIcon "trophy"}} {{i18n "arcade.top_ten"}}</h2>

      {{#if @board.game.stages}}
        <div class="arcade-scoreboard__views">
          <DButton
            class={{concat
              "btn-small arcade-scoreboard__whole "
              (if this.showsStages "btn-default" "btn-primary")
            }}
            @action={{fn @onChange (hash list=false stage=null)}}
            @ariaPressed={{not this.showsStages}}
            @label="arcade.whole_game"
          />
          <DButton
            class={{concat
              "btn-small arcade-scoreboard__stages-button "
              (if this.showsStages "btn-primary" "btn-default")
            }}
            @action={{fn @onChange (hash list=true stage=null)}}
            @ariaPressed={{this.showsStages}}
            @translatedLabel={{this.stagesName}}
          />
        </div>
      {{/if}}

      {{#if this.stageName}}
        <h3 class="arcade-scoreboard__stage-name">{{this.stageName}}</h3>
      {{/if}}

      <div class="arcade-scoreboard__periods">
        {{#each this.periods key="key" as |period|}}
          <DButton
            class={{concat
              "btn-small arcade-scoreboard__period "
              (if period.active "btn-primary" "btn-default")
            }}
            data-period={{period.key}}
            @action={{fn @onChange (hash period=period.key)}}
            @ariaPressed={{period.active}}
            @label={{period.label}}
          />
        {{/each}}
      </div>

      {{#if this.stages}}
        <ol class="arcade-scoreboard__stages">
          {{#each this.stages key="stage" as |item|}}
            <li>
              <DButton
                class="btn-flat arcade-scoreboard__stage"
                data-stage={{item.stage}}
                @action={{fn @onChange (hash list=false stage=item.stage)}}
              >
                <span
                  class="arcade-scoreboard__stage-title"
                >{{item.name}}</span>
                {{#if item.champion}}
                  {{dAvatar item.champion.user imageSize="tiny"}}
                  <span class="arcade-scoreboard__stage-champion">
                    {{item.champion.user.username}}
                  </span>
                  <span class="arcade-scoreboard__score">
                    {{formatScore item.champion.score}}
                  </span>
                {{else}}
                  <span class="arcade-scoreboard__stage-champion --nobody">
                    {{i18n "arcade.nobody_yet"}}
                  </span>
                {{/if}}
              </DButton>
            </li>
          {{/each}}
        </ol>
      {{else if this.rows}}
        <ol class="arcade-scoreboard__rows">
          {{#each this.rows key="position" as |row|}}
            <li
              class={{concat
                "arcade-scoreboard__row"
                (if row.isMe " --me")
                (if row.isApart " --apart")
                (unless row.user " --free")
              }}
              data-position={{row.position}}
            >
              <span class="arcade-scoreboard__position">{{row.position}}</span>
              {{#if row.user}}
                <a
                  class="arcade-scoreboard__user"
                  data-user-card={{row.user.username}}
                  href={{userPath row.user.username}}
                >
                  {{dAvatar row.user imageSize="small"}}
                  <span>{{row.user.username}}</span>
                </a>
                <span class="arcade-scoreboard__score">
                  {{formatScore row.score}}
                </span>
                {{#if @board.can_remove_scores}}
                  <DButton
                    class="btn-flat btn-small arcade-scoreboard__remove"
                    @action={{fn this.remove row.user}}
                    @icon="trash-can"
                    @title="arcade.remove_scores"
                  />
                {{/if}}
              {{else}}
                <span>{{i18n "arcade.free_place"}}</span>
              {{/if}}
            </li>
          {{/each}}
        </ol>
      {{else}}
        <p class="arcade-scoreboard__empty">
          {{i18n (concat "arcade.empty." @board.period)}}
        </p>
      {{/if}}
    </aside>
  </template>
}
