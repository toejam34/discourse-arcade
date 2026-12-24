import { module, test } from "qunit";
import Runner from "discourse/plugins/discourse-arcade/discourse/lib/arcade/runner";

class FakeGame {
  static keys = { Space: "fire", KeyG: "left" };
  width = 100;
  height = 100;
  score = 0;
  over = false;
  steps = [];

  step(_, { held, pressed }) {
    this.steps.push({ held: [...held], pressed: [...pressed] });
  }

  draw() {}
}

function key(type, code) {
  const event = new KeyboardEvent(type, {
    code,
    bubbles: true,
    cancelable: true,
  });
  document.body.dispatchEvent(event);
  return event;
}

module("Discourse Arcade | Unit | runner", function (hooks) {
  hooks.beforeEach(function () {
    this.game = new FakeGame();
    this.ended = [];
    this.runner = new Runner({
      canvas: document.createElement("canvas"),
      game: this.game,
      onGameOver: (score) => this.ended.push(score),
    });
    this.runner.start();
  });

  hooks.afterEach(function () {
    this.runner.stop();
  });

  test("a quick tap still reaches the game, once", function (assert) {
    key("keydown", "Space");
    key("keyup", "Space");
    this.runner.advance(2.5 / 60);

    assert.deepEqual(this.game.steps, [
      { held: ["fire"], pressed: ["fire"] },
      { held: [], pressed: [] },
    ]);
  });

  test("game keys do not reach the forum's shortcuts, others do", function (assert) {
    const seen = [];
    const listener = (event) => seen.push(event.code);
    document.addEventListener("keydown", listener);
    key("keydown", "KeyG");
    key("keydown", "KeyZ");
    this.runner.stop();
    key("keydown", "KeyG");
    document.removeEventListener("keydown", listener);

    assert.deepEqual(seen, ["KeyZ", "KeyG"]);
  });

  test("a long gap does not fast-forward the game", function (assert) {
    this.runner.advance(60);
    assert.true(this.game.steps.length <= 16);
  });

  test("the score is reported once, when the game is over", function (assert) {
    this.game.step = () => {
      this.game.over = true;
      this.game.score = 70;
    };
    this.runner.advance(0.2);
    this.runner.advance(0.2);

    assert.deepEqual(this.ended, [70]);
    assert.false(this.runner.running);
  });
});
