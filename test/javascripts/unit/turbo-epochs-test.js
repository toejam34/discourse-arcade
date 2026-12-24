import { module, test } from "qunit";
import TurboEpochs from "discourse/plugins/discourse-arcade/discourse/lib/arcade/games/turbo-epochs";
import World, {
  PLAYER,
} from "discourse/plugins/discourse-arcade/discourse/lib/arcade/games/turbo-epochs/world";

const STEP = 1 / 60;

// The same seed always gives the same game.
function seededRandom(seed) {
  let state = seed * 7919;
  return () => {
    state = (state * 16807) % 2147483647;
    return state / 2147483647;
  };
}

function newWorld({ island = 1, seed = 1 } = {}) {
  const events = [];
  const world = new World({
    island,
    random: seededRandom(seed),
    onEvent: (event) => events.push(event),
  });
  return { world, events, home: world.owned(PLAYER)[0] };
}

function newGame(seed = 1, size = { width: 960, height: 640 }) {
  return new TurboEpochs({ ...size, random: seededRandom(seed) });
}

function step(game, input = {}) {
  game.step(STEP, { held: new Set(), pressed: new Set(), ...input });
}

function withoutRivals(world) {
  world.players.slice(1).forEach((rival) => (rival.thinkIn = Infinity));
}

module("Discourse Arcade | Unit | turbo-epochs", function () {
  test("every island is connected and every tribe has a home", function (assert) {
    for (let seed = 1; seed <= 30; seed++) {
      const { world, home } = newWorld({ island: seed, seed });
      const reached = new Set([home]);
      reached.forEach((sector) =>
        sector.neighbours.forEach((other) => reached.add(other))
      );
      assert.strictEqual(reached.size, world.sectors.length);
      world.players.forEach(({ id }) =>
        assert.strictEqual(world.owned(id).length, 1)
      );
    }
  });

  test("only idle men can be given jobs, and they can be taken off", function (assert) {
    const { world, home } = newWorld();
    assert.strictEqual(world.assign(home, "research", 15), 15);
    assert.strictEqual(world.assign(home, "army", 15), 5);
    assert.strictEqual(world.assign(home, "research", -5), -5);
    assert.strictEqual(world.men(home), 20);
    assert.strictEqual(home.idle, 5);
  });

  test("research reaches a new epoch and announces it", function (assert) {
    const { world, events, home } = newWorld();
    withoutRivals(world);
    world.assign(home, "research", 20);
    for (let i = 0; i < 20 * 60; i++) {
      world.step(STEP);
    }
    assert.strictEqual(world.players[PLAYER].epoch, 1);
    assert.deepEqual(events, ["epoch"]);
  });

  test("an army settles empty land next door, but goes no further", function (assert) {
    const { world, events, home } = newWorld();
    withoutRivals(world);
    const target = home.neighbours.find(({ owner }) => owner === null);
    const far = world.sectors.find(
      (sector) => sector !== home && !home.neighbours.includes(sector)
    );
    world.assign(home, "army", 8);
    assert.false(world.send(home, far));
    assert.true(world.send(home, target));
    for (let i = 0; i < 3 * 60; i++) {
      world.step(STEP);
    }
    assert.strictEqual(target.owner, PLAYER);
    assert.deepEqual(events, ["settled"]);
  });

  test("a later epoch beats greater numbers", function (assert) {
    const battle = (epoch) => {
      const { world } = newWorld();
      withoutRivals(world);
      const [target] = world.owned(1);
      Object.assign(target, { idle: 0, army: 30, tower: 0 });
      target.sieges = [{ owner: PLAYER, men: 20 }];
      world.players[PLAYER].epoch = epoch;
      for (let i = 0; i < 60 * 60 && target.sieges.length; i++) {
        world.step(STEP);
      }
      return target.owner;
    };
    assert.strictEqual(battle(0), 1);
    assert.strictEqual(battle(3), PLAYER);
  });

  test("the panel and the map work by tapping", function (assert) {
    [
      { width: 960, height: 640 },
      { width: 640, height: 860 },
    ].forEach((size) => {
      const game = newGame(1, size);
      const home = game.selected;
      const press = (action) => {
        const { x, y, width, height } = game.buttons.find(
          (button) => button.action === action
        );
        step(game, { taps: [{ x: x + width / 2, y: y + height / 2 }] });
      };
      press("army:more");
      press("army:more");
      press("army:less");
      assert.strictEqual(home.army, 5);

      press("send");
      const [target] = home.neighbours;
      step(game, { taps: [{ x: target.x, y: target.y }] });
      assert.strictEqual(game.world.marches.length, 1);
      assert.strictEqual(game.world.marches[0].to, target);
      assert.strictEqual(game.selected, home);

      step(game, { taps: [{ x: target.x, y: target.y }] });
      assert.strictEqual(game.selected, target);
    });
  });

  test("doing nothing loses the game", function (assert) {
    for (let seed = 1; seed <= 8; seed++) {
      const game = newGame(seed);
      let seconds = 0;
      while (!game.over && seconds < 900) {
        step(game);
        seconds += STEP;
      }
      assert.true(
        game.over,
        `seed ${seed} ended after ${Math.round(seconds)} s`
      );
    }
  });

  test("a sensible player wins islands, within the server's score limit", function (assert) {
    let islands = 0;
    for (let seed = 1; seed <= 8; seed++) {
      const game = newGame(seed);
      let seconds = 0;
      let worst = -Infinity;
      while (!game.over && seconds < 1800) {
        // Play like a rival would, at a rival's best pace.
        if (Math.round(seconds * 60) % 50 === 0 && !game.world.won) {
          game.world.think(game.world.players[PLAYER]);
        }
        step(game);
        seconds += STEP;
        worst = Math.max(worst, game.score - 10_000 - seconds * 500);
      }
      islands += game.world.island - 1;
      assert.true(
        worst <= 0,
        `seed ${seed}: island ${game.world.island}, ${game.score} points, ${Math.round(seconds)} s`
      );
    }
    assert.true(islands >= 8, `${islands} islands won in 8 games`);
  });
});
