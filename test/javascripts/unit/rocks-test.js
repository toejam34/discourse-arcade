import { module, test } from "qunit";
import Rocks from "discourse/plugins/discourse-arcade/discourse/lib/arcade/games/rocks";

const STEP = 1 / 60;

// The same seed always gives the same game.
function seededRandom(seed) {
  let state = seed;
  return () => {
    state = (state * 16807) % 2147483647;
    return state / 2147483647;
  };
}

function newGame(seed = 1) {
  return new Rocks({
    width: 960,
    height: 640,
    random: seededRandom(seed),
  });
}

function run(game, seconds, held = []) {
  for (let i = 0; i < seconds * 60 && !game.over; i++) {
    game.step(STEP, { held: new Set(held), pressed: new Set() });
  }
}

function rockAt(game, size, x, y) {
  const rock = game.makeRock(size, { x, y });
  rock.vx = rock.vy = 0;
  game.rocks = [rock];
  return rock;
}

module("Discourse Arcade | Unit | rocks", function () {
  test("shooting a large rock scores and splits it in two", function (assert) {
    const game = newGame();
    rockAt(game, "large", 480, 200);
    run(game, 0.7, ["fire"]);

    assert.true(game.score >= 20);
    assert.false(game.rocks.some(({ size }) => size === "large"));
  });

  test("breaking rocks goes large, medium, small, gone", function (assert) {
    const game = newGame();
    game.breakRock(rockAt(game, "large", 100, 100));
    assert.deepEqual(
      game.rocks.map(({ size }) => size),
      ["medium", "medium"]
    );
    game.breakRock(rockAt(game, "medium", 100, 100));
    assert.deepEqual(
      game.rocks.map(({ size }) => size),
      ["small", "small"]
    );
    game.breakRock(rockAt(game, "small", 100, 100));
    assert.strictEqual(game.rocks.length, 0);
  });

  test("a new ship is protected, then a rock costs a life", function (assert) {
    const game = newGame();
    rockAt(game, "large", 480, 320);
    run(game, 1);
    assert.strictEqual(game.lives, 3);

    run(game, 2);
    assert.strictEqual(game.lives, 2);
  });

  test("the game ends when the last ship is lost", function (assert) {
    const game = newGame();
    game.lives = 1;
    rockAt(game, "large", 480, 320);
    run(game, 10);

    assert.true(game.over);
    assert.strictEqual(game.lives, 0);
  });

  test("an extra ship arrives every 10,000 points", function (assert) {
    const game = newGame();
    game.addScore(9_990);
    assert.strictEqual(game.lives, 3);
    game.addScore(20);
    assert.strictEqual(game.lives, 4);
  });

  test("clearing the field starts a bigger wave", function (assert) {
    const game = newGame();
    const before = game.rocks.length;
    game.rocks = [];
    run(game, 1.6);

    assert.strictEqual(game.wave, 2);
    assert.strictEqual(game.rocks.length, before + 1);
  });

  test("things leaving one edge come back on the other", function (assert) {
    const game = newGame();
    Object.assign(game.ship, { x: 959, y: 1, vx: 120, vy: -120 });
    run(game, 0.1);

    assert.true(game.ship.x < 20);
    assert.true(game.ship.y > 620);
  });

  test("everything stays in a field of another shape", function (assert) {
    const game = newGame();
    const rock = rockAt(game, "large", 900, 600);
    game.resize({ width: 640, height: 780 });

    assert.true(rock.x < 640);
    assert.strictEqual(game.ship.x, 320);
    assert.strictEqual(game.ship.y, 390);
  });
});
