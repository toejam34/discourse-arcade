import { LinkTo } from "@ember/routing";
import dAvatar from "discourse/ui-kit/helpers/d-avatar";
import dIcon from "discourse/ui-kit/helpers/d-icon";
import { i18n } from "discourse-i18n";
import { formatScore } from "../lib/arcade/format.js";
import { gameDescription, gameName } from "../lib/arcade/registry.js";

const ArcadeLobby = <template>
  <section class="arcade">
    <header class="arcade__header">
      <h1>{{i18n "arcade.title"}}</h1>
      <p>{{i18n "arcade.intro"}}</p>
    </header>

    <ul class="arcade__games">
      {{#each @games key="key" as |game|}}
        <li>
          <LinkTo
            class="arcade-card"
            data-game={{game.key}}
            @model={{game.key}}
            @route="arcadeGame"
          >
            <span class="arcade-card__art --{{game.key}}">
              {{dIcon "gamepad"}}
            </span>
            <div class="arcade-card__body">
              <span class="arcade-card__name">{{gameName game.key}}</span>
              <span class="arcade-card__description">
                {{gameDescription game.key}}
              </span>
              {{#if game.scores}}
                <span class="arcade-card__top">
                  {{dIcon "trophy"}}
                  {{i18n "arcade.top_ten"}}
                </span>
                <ol class="arcade-card__scores">
                  {{#each game.scores key="position" as |entry|}}
                    <li class="arcade-card__score">
                      <span
                        class="arcade-card__position"
                      >{{entry.position}}</span>
                      {{dAvatar entry.user imageSize="tiny"}}
                      <span class="arcade-card__player">
                        {{entry.user.username}}
                      </span>
                      <strong>{{formatScore entry.score}}</strong>
                    </li>
                  {{/each}}
                </ol>
              {{else}}
                <span>{{i18n "arcade.no_champion"}}</span>
              {{/if}}
              {{#if game.me}}
                <span class="arcade-card__me">
                  {{i18n
                    "arcade.your_best"
                    score=(formatScore game.me.score)
                    position=game.me.position
                  }}
                </span>
              {{/if}}
            </div>
          </LinkTo>
        </li>
      {{/each}}
    </ul>
  </section>
</template>;

export default ArcadeLobby;
