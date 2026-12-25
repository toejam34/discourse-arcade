import { click, render, waitFor } from "@ember/test-helpers";
import { module, test } from "qunit";
import { setupRenderingTest } from "discourse/tests/helpers/component-test";
import pretender, {
  parsePostData,
  response,
} from "discourse/tests/helpers/create-pretender";
import ArcadePlayer from "discourse/plugins/discourse-arcade/discourse/components/arcade-player";

// Wins two islands at once, and is over after that.
class QuickGame {
  static touch = [];

  static size() {
    return { width: 64, height: 48 };
  }

  width = 64;
  height = 48;
  score = 0;
  over = false;
  stagesWon = [];

  step() {
    if (this.score) {
      this.over = true;
      return;
    }
    this.score = 700;
    this.stagesWon.push(
      { stage: 1, score: 300, total: 300 },
      { stage: 2, score: 400, total: 700 }
    );
  }

  draw() {}
}

module("Integration | Component | arcade-player", function (hooks) {
  setupRenderingTest(hooks);

  hooks.beforeEach(function () {
    pretender.post("/arcade/api/games/epochs/plays.json", () =>
      response({ play_id: 5 })
    );
  });

  test("saves every stage in order, says so, and then saves the final score", async function (assert) {
    const save = (name) => (request) => {
      const { score, total } = parsePostData(request.requestBody);
      assert.step([name ?? request.params.stage, score, total].join(" "));
      return response({ personal_best: false });
    };
    pretender.put("/arcade/api/plays/5/stages/:stage", save());
    pretender.put("/arcade/api/plays/5.json", save("final"));

    await render(
      <template>
        <ArcadePlayer @game={{QuickGame}} @gameKey="epochs" />
      </template>
    );
    click(".arcade-player__play");
    await waitFor(".arcade-player[data-phase='over']");

    assert.verifySteps(["1.json 300 300", "2.json 400 700", "final 700 "]);
    assert.dom(".arcade-player__note").includesText("Banjo");
    assert.dom(".arcade-player__note").includesText("400");
  });

  test("says when the score of a stage was not saved", async function (assert) {
    pretender.put("/arcade/api/plays/5/stages/:stage", () =>
      response(422, { errors: ["No"] })
    );
    pretender.put("/arcade/api/plays/5.json", () => response({}));

    await render(
      <template>
        <ArcadePlayer @game={{QuickGame}} @gameKey="epochs" />
      </template>
    );
    click(".arcade-player__play");
    await waitFor(".arcade-player[data-phase='over']");

    assert.dom(".arcade-player__note.--failed").exists();
  });
});
