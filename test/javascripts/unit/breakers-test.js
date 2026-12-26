import { module, test } from "qunit";
import Breakers from "discourse/plugins/discourse-arcade/discourse/lib/arcade/games/breakers";
import {
  CELL,
  HALFWAY,
  LEVEL_ROWS,
  makeLevel,
} from "discourse/plugins/discourse-arcade/discourse/lib/arcade/games/breakers/levels";
import { STOCK } from "discourse/plugins/discourse-arcade/discourse/lib/arcade/games/breakers/shop";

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
  return new Breakers({
    width: 1520,
    height: 2100,
    random: seededRandom(seed),
  });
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

    game.ship.y = game.height - 46;
    run(game, 10, { held: ["down"] });
    assert.true(game.scroll < furthest);
    assert.true(game.scroll >= furthest - 645);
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

  test("wrecks leave crystals, which raise the multiplier until a hit", function (assert) {
    const game = emptyGame();
    game.dropCoins({ x: game.ship.x, y: game.ship.y - 30 }, 14);
    run(game, 2);
    assert.strictEqual(game.crystals, 350);
    assert.strictEqual(game.times, 2);

    game.enemyShots.push({ x: game.ship.x, y: game.ship.y, dx: 0, dy: 0 });
    run(game, STEP);
    assert.strictEqual(game.times, 1);
    assert.strictEqual(game.armour, 84);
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
    shootFor(60);
    assert.strictEqual(game.guardian, null);
    run(game, 3);
    assert.true(!!game.shop, "the shop opens");
  });

  test("the shop sells, buys back and refuses", function (assert) {
    const game = emptyGame();
    game.crystals = 2500;
    game.openShop();
    const indexOf = (key) => STOCK.findIndex((item) => item.key === key);

    game.deal(indexOf("double"));
    assert.strictEqual(game.fitted.double, undefined);
    game.deal(indexOf("side"));
    game.deal(indexOf("side"));
    assert.deepEqual([game.fitted.side, game.crystals], [2, 500]);

    const tap = ({ x, y }) =>
      run(game, STEP, {
        taps: [{ x: (x + 5) * game.zoom, y: (y + 5) * game.zoom }],
      });
    const [sell, leave] = game.exits;
    tap(sell);
    game.deal(indexOf("side"));
    assert.deepEqual([game.fitted.side, game.crystals], [1, 1000]);
    tap(leave);
    assert.strictEqual(game.shop, null);
  });

  test("nothing can be fitted more often than it has room for", function (assert) {
    const game = emptyGame();
    STOCK.filter(({ used }) => !used).forEach((item) => {
      for (let i = 0; i < 5; i++) {
        game.take(item);
      }
      assert.strictEqual(game.fitted[item.key], item.steps, item.key);
    });
    run(game, 2, { held: ["fire", "left"] });
    assert.true(game.shots.length > 10);
  });

  test("a shield takes one hit, then has to charge again", function (assert) {
    const game = emptyGame();
    const hit = () => {
      game.ship.safeFor = 0;
      game.enemyShots.push({ x: game.ship.x, y: game.ship.y, dx: 0, dy: 0 });
      run(game, STEP);
    };
    game.fitted = { shield: 1 };
    run(game, 1.1);
    hit();
    assert.strictEqual(game.armour, 100);
    hit();
    assert.strictEqual(game.armour, 84);
    run(game, 10.1);
    hit();
    assert.strictEqual(game.armour, 84);
  });

  test("every gun hurts what is in front of it", function (assert) {
    [
      "wave",
      "ricochet",
      "acid",
      "arc",
      "claw",
      "cluster",
      "pod",
      "rail",
      "vortex",
    ].forEach((key) => {
      const game = emptyGame();
      game.fitted = { [key]: 2 };
      const { x, y } = game.ship;
      // A row of them, and none of them moves.
      for (let i = -9; i <= 9; i++) {
        game.foes.push({
          kind: "still",
          x: x + i * 45,
          y: y - 420,
          radius: 22,
          health: 1_000,
          points: 0,
          crystals: 0,
        });
      }
      // Without the usual guns, which hurt them too.
      game.ship.due = { guns: Infinity };
      run(game, 3, { held: ["fire"] });
      assert.true(
        game.foes.some(({ health }) => health < 1_000),
        key
      );
    });
  });

  test("a dive keeps the ship out of reach, a zap clears the screen", function (assert) {
    const game = emptyGame();
    game.fitted = { dive: 1, zap: 1 };
    run(game, STEP, { pressed: ["dive"] });
    assert.true(game.isDeep);
    game.enemyShots.push({ x: game.ship.x, y: game.ship.y, dx: 0, dy: 0 });
    run(game, STEP);
    assert.strictEqual(game.armour, 100);
    run(game, 10.1);
    assert.false(game.isDeep);

    game.enemyShots.push({ x: 50, y: 50, dx: 0, dy: 0 });
    run(game, STEP, { pressed: ["zap"] });
    assert.strictEqual(game.enemyShots.length, 0);
    assert.deepEqual(game.fitted, { dive: 0, zap: 0 });
  });

  test("a lost ship starts again at the last restart position", function (assert) {
    const game = emptyGame();
    game.fitted = { rapid: 2, laser: 1 };
    game.scroll = game.furthest = 90 * CELL;
    game.loseShip();
    run(game, 1.5);
    assert.true(!!game.ship);
    assert.true(game.scroll >= 74 * CELL);
    assert.true(game.scroll < 77 * CELL);
    assert.deepEqual(game.fitted, { rapid: 0, laser: 1 });
  });

  test("every level can be flown through", function (assert) {
    // From the start to the end, moving one block at a time past the walls.
    [15, 16, 19].forEach((columns) => {
      for (let level = 0; level < 5; level++) {
        const { rows } = makeLevel(level, seededRandom(level + 5), columns);
        let open = new Set(rows[0].keys());
        const solid = (cell) => cell && cell.health === undefined;
        rows.forEach((row) => {
          const next = new Set([...open].filter((at) => !solid(row[at])));
          [...next].forEach((at) => {
            for (const step of [-1, 1]) {
              for (
                let to = at + step;
                to in row && !solid(row[to]);
                to += step
              ) {
                next.add(to);
              }
            }
          });
          open = next;
        });
        assert.true(open.size > 0, `level ${level + 1}, ${columns} wide`);
      }
    });
  });

  test("the score of a level is reported once it is cleared", function (assert) {
    const game = emptyGame();
    game.guardiansDone = 1;
    goToGuardian(game, LEVEL_ROWS);
    game.beatGuardian();
    assert.deepEqual(game.stagesWon, [
      { stage: 1, score: game.score, total: game.score },
    ]);
    run(game, 4);
    game.leaveShop();
    assert.strictEqual(game.level, 1);
  });

  test("doing nothing loses in the end", function (assert) {
    const game = newGame(3);
    run(game, 1200);
    assert.true(game.over);
    assert.strictEqual(game.ships, 0);
  });
});
