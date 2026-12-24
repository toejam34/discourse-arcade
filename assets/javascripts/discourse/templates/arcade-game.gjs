import { array } from "@ember/helper";
import ArcadeGame from "../components/arcade-game.gjs";

export default <template>
  {{#if @controller.model}}
    {{#each (array @controller.model) key="key" as |model|}}
      <ArcadeGame
        @game={{model.game}}
        @gameKey={{model.key}}
        @scoreboard={{model.scoreboard}}
      />
    {{/each}}
  {{/if}}
</template>
