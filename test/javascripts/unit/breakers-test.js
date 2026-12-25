import { module, test } from "qunit";
import Breakers from "discourse/plugins/discourse-arcade/discourse/lib/arcade/games/breakers";
import { STOCK } from "discourse/plugins/discourse-arcade/discourse/lib/arcade/games/breakers/garage";
import {
  CELL,
  HALFWAY,
  LEVEL_ROWS,
} from "discourse/plugins/discourse-arcade/discourse/lib/arcade/games/breakers/levels";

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
  return new Breakers({ width: 640, height: 720, random: seededRandom(seed) });
}

function run(game, seconds, { held = [], pressed = [], ...input } = {}) {
  for (let i = 0; i < seconds * 60 && !game.over; i++) {
    game.step(STEP, {
      held: new Set(held),
      pressed: new Set(pressed),
      taps: [],
      ...input,
    });
  }
}

// An empty level, so that nothing gets in the way.
function emptyGame() {
  const game = newGame();
  game.rows.forEach((row) => row.fill(null));
  game.waves = [];
  game.ship.safeFor = 0;
  return game;
}

function goToGuardian(game, row) {
  game.scroll = game.furthest = row * CELL - game.height * 0.55 - 1;
  run(game, 3);
}

module("Discourse Arcade | Unit | breakers", function () {
  test("the ground scrolls, and rolls back only so far", function (assert) {
    const game = emptyGame();
    run(game, 10);
    const furthest = game.scroll;
    assert.true(furthest > 500);

    game.ship.y = game.height - 34;
    run(game, 10, { held: ["down"] });
    assert.true(game.scroll < furthest);
    assert.true(game.scroll >= furthest - 245);
    assert.strictEqual(game.ships, 3);
  });

  test("walls push the ship and scrape its armour", function (assert) {
    const game = emptyGame();
    const { row, column } = game.cellAt(game.ship.x + 10, game.ship.y - 100);
    game.rows[row][column] = { kind: 0 };
    game.ship.x = (column + 0.5) * CELL;
    run(game, 2, { held: ["up"] });
    assert.true(game.armour < 100);
    assert.strictEqual(game.cellAt(game.ship.x, game.ship.y).cell, null);
  });

  test("wrecks leave bolts, which raise the multiplier until a hit", function (assert) {
    const game = emptyGame();
    game.dropCoins({ x: game.ship.x, y: game.ship.y - 30 }, 14);
    run(game, 2);
    assert.strictEqual(game.bolts, 140);
    assert.strictEqual(game.times, 2);

    game.enemyShots.push({ x: game.ship.x, y: game.ship.y, dx: 0, dy: 0 });
    run(game, STEP);
    assert.strictEqual(game.times, 1);
    assert.strictEqual(game.armour, 88);
  });

  test("a guardian is only hurt in its weak spot", function (assert) {
    const game = emptyGame();
    goToGuardian(game, HALFWAY);
    const { guardian } = game;
    guardian.phaseFor = Infinity;
    guardian.shootIn = Infinity;
    game.ship.safeFor = Infinity;
    const shootFor = (seconds) => {
      for (let i = 0; i < seconds * 60 && game.guardian; i++) {
        game.ship.x = guardian.x;
        run(game, STEP, { held: ["fire"] });
      }
    };

    guardian.open = false;
    shootFor(2);
    assert.strictEqual(guardian.health, guardian.most);
    guardian.open = true;
    shootFor(12);
    assert.strictEqual(game.guardian, null);
    run(game, 3);
    assert.true(!!game.garage, "the garage opens");
  });

  test("the garage sells, buys back and refuses", function (assert) {
    const game = emptyGame();
    game.bolts = 400;
    game.openGarage();
    const side = STOCK.findIndex(({ key }) => key === "side");
    const twin = STOCK.findIndex(({ key }) => key === "twin");

    game.deal(twin);
    assert.strictEqual(game.fitted.twin, undefined);
    game.deal(side);
    assert.deepEqual([game.fitted.side, game.bolts], [1, 50]);
    game.deal(side);
    assert.deepEqual([game.fitted.side, game.bolts], [0, 225]);

    const { x, y } = game.exit;
    run(game, STEP, { taps: [{ x: x + 5, y: y + 5 }] });
    assert.strictEqual(game.garage, null);
  });

  test("the score of a level is reported once it is cleared", function (assert) {
    const game = emptyGame();
    game.guardiansDone = 1;
    goToGuardian(game, LEVEL_ROWS);
    game.beatGuardian();
    assert.deepEqual(game.stagesWon, [{ stage: 1, score: game.score }]);
    run(game, 4);
    game.leaveGarage();
    assert.strictEqual(game.level, 1);
  });

  test("doing nothing loses in the end", function (assert) {
    const game = newGame(3);
    run(game, 1200);
    assert.true(game.over);
    assert.strictEqual(game.ships, 0);
  });
});
