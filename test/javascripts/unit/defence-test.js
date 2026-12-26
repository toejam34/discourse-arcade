import { module, test } from "qunit";
import Defence from "discourse/plugins/discourse-arcade/discourse/lib/arcade/games/defence";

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
  return new Defence({
    width: 960,
    height: 640,
    random: seededRandom(seed),
  });
}

function step(game, input = {}) {
  game.step(STEP, { held: new Set(), pressed: new Set(), ...input });
}

function run(game, seconds) {
  for (let i = 0; i < seconds * 60 && !game.over; i++) {
    step(game);
  }
}

module("Discourse Arcade | Unit | defence", function () {
  test("a tap fires from the nearest base and explodes there", function (assert) {
    const game = newGame();
    step(game, { taps: [{ x: 60, y: 300 }] });
    assert.deepEqual(
      game.bases.map(({ ammo }) => ammo),
      [9, 10, 10]
    );

    run(game, 0.6);
    assert.strictEqual(game.shots.length, 0);
    assert.strictEqual(game.blasts[0].x, 60);
    assert.strictEqual(game.blasts[0].y, 300);
  });

  test("an empty base is skipped, and no ammunition means no shot", function (assert) {
    const game = newGame();
    game.bases[0].ammo = 0;
    step(game, { taps: [{ x: 60, y: 300 }] });
    assert.strictEqual(game.bases[1].ammo, 9);

    game.bases.forEach((base) => (base.ammo = 0));
    step(game, { taps: [{ x: 60, y: 300 }] });
    assert.strictEqual(game.shots.length, 1);
  });

  test("a missile in an explosion scores and explodes itself", function (assert) {
    const game = newGame();
    game.toLaunch = 0;
    game.launch({ x: 400, y: 200 });
    game.blasts = [{ x: 400, y: 200, age: 0.45, radius: 44 }];
    step(game);

    assert.strictEqual(game.score, 25);
    assert.strictEqual(game.enemies.length, 0);
    assert.strictEqual(game.blasts.length, 2);
  });

  test("missiles that land destroy cities and empty bases", function (assert) {
    const game = newGame();
    game.land({ x: game.cities[0].x, y: 590 });
    game.land({ x: game.bases[2].x, y: 590 });

    assert.strictEqual(game.livingCities.length, 5);
    assert.strictEqual(game.bases[2].ammo, 0);
  });

  test("finishing a wave pays a bonus and refills the bases", function (assert) {
    const game = newGame();
    game.toLaunch = 0;
    game.bases[0].ammo = 0;
    step(game);
    assert.strictEqual(game.score, 20 * 5 + 6 * 100);

    run(game, 3.1);
    assert.strictEqual(game.wave, 2);
    assert.strictEqual(game.bases[0].ammo, 10);
  });

  test("10,000 points bring a lost city back in the next wave", function (assert) {
    const game = newGame();
    game.cities[0].alive = false;
    game.addScore(10_000);
    game.startWave();

    assert.strictEqual(game.livingCities.length, 6);
    assert.strictEqual(game.spareCities, 0);
  });

  test("the game ends if nobody defends the cities", function (assert) {
    for (const seed of [1, 2, 3]) {
      const game = newGame(seed);
      run(game, 900);
      assert.true(game.over);
      assert.strictEqual(game.livingCities.length, 0);
    }
  });

  test("a perfect defence stays within the server's score limit", function (assert) {
    const game = newGame();
    let seconds = 0;
    let worst = 0;
    while (seconds < 600) {
      // Stop every missile the moment it can be reached.
      game.enemies.forEach(({ x, y }) => {
        if (y > 120) {
          game.blasts.push({ x, y, age: 0.45, radius: 44 });
        }
      });
      if (game.plane) {
        const { x, y } = game.plane;
        game.blasts.push({ x, y, age: 0.45, radius: 44 });
      }
      step(game);
      seconds += STEP;
      worst = Math.max(worst, game.score - 5_000 - seconds * 1_000);
    }
    assert.false(game.over);
    assert.true(worst <= 0, `score ${game.score} after ${seconds} s`);
  });

  test("a missile still hits its city, at the same moment, in a field of another shape", function (assert) {
    const game = newGame();
    game.enemies = [
      game.makeMissile(
        { x: 100, y: 0 },
        { x: game.cities[5].x, y: game.groundY - 6 },
        100
      ),
    ];
    const [missile] = game.enemies;
    run(game, 1);
    const { left } = missile;
    game.resize({ width: 640, height: 780 });

    assert.strictEqual(missile.left, left);
    assert.strictEqual(missile.target.x, game.cities[5].x);
    assert.true(Math.abs(missile.x + missile.vx * left - missile.target.x) < 1);
    assert.true(Math.abs(missile.y + missile.vy * left - missile.target.y) < 1);
  });
});
