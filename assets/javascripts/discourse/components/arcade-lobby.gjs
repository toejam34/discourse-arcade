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
            <span class="arcade-card__body">
              <span class="arcade-card__name">{{gameName game.key}}</span>
              <span class="arcade-card__description">
                {{gameDescription game.key}}
              </span>
              <span class="arcade-card__champion">
                {{#if game.champion}}
                  {{dIcon "crown"}}
                  {{dAvatar game.champion.user imageSize="tiny"}}
                  <span class="arcade-card__champion-name">
                    {{game.champion.user.username}}
                  </span>
                  <strong>{{formatScore game.champion.score}}</strong>
                {{else}}
                  {{i18n "arcade.no_champion"}}
                {{/if}}
              </span>
              {{#if game.me}}
                <span class="arcade-card__me">
                  {{i18n
                    "arcade.your_best"
                    score=(formatScore game.me.score)
                    position=game.me.position
                  }}
                </span>
              {{/if}}
            </span>
          </LinkTo>
        </li>
      {{/each}}
    </ul>
  </section>
</template>;

export default ArcadeLobby;
