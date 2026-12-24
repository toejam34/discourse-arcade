import Component from "@glimmer/component";
import { concat, fn } from "@ember/helper";
import { action } from "@ember/object";
import { service } from "@ember/service";
import { ajax } from "discourse/lib/ajax";
import { popupAjaxError } from "discourse/lib/ajax-error";
import { userPath } from "discourse/lib/url";
import DButton from "discourse/ui-kit/d-button";
import dAvatar from "discourse/ui-kit/helpers/d-avatar";
import dIcon from "discourse/ui-kit/helpers/d-icon";
import { i18n } from "discourse-i18n";
import { formatScore } from "../lib/arcade/format.js";

const PERIODS = ["all", "month", "week"];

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

  get rows() {
    const { scores, me } = this.args.board;
    const rows = scores.map((entry) => ({
      ...entry,
      isMe: entry.user.id === this.currentUser.id,
    }));

    // Members outside the top scores still see where they stand.
    if (me && !rows.some(({ isMe }) => isMe)) {
      rows.push({ ...me, isMe: true, isApart: true });
    }
    return rows;
  }

  @action
  remove(user) {
    const { key } = this.args.board.game;

    this.dialog.deleteConfirm({
      message: i18n("arcade.remove_scores_confirm", {
        username: user.username,
      }),
      didConfirm: async () => {
        try {
          await ajax(`/arcade/api/games/${key}/scores/${user.id}.json`, {
            type: "DELETE",
          });
          await this.args.onChange(this.args.board.period);
        } catch (error) {
          popupAjaxError(error);
        }
      },
    });
  }

  <template>
    <aside aria-busy={{if @loading "true"}} class="arcade-scoreboard">
      <h2>{{dIcon "trophy"}} {{i18n "arcade.scoreboard"}}</h2>

      <div class="arcade-scoreboard__periods">
        {{#each this.periods key="key" as |period|}}
          <DButton
            class={{concat
              "btn-small arcade-scoreboard__period "
              (if period.active "btn-primary" "btn-default")
            }}
            data-period={{period.key}}
            @action={{fn @onChange period.key}}
            @ariaPressed={{period.active}}
            @label={{period.label}}
          />
        {{/each}}
      </div>

      {{#if this.rows}}
        <ol class="arcade-scoreboard__rows">
          {{#each this.rows key="user.id" as |row|}}
            <li
              class={{concat
                "arcade-scoreboard__row"
                (if row.isMe " --me")
                (if row.isApart " --apart")
              }}
              data-position={{row.position}}
            >
              <span class="arcade-scoreboard__position">{{row.position}}</span>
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
