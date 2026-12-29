import { module, test } from "qunit";
import Mudlarks from "discourse/plugins/discourse-arcade/discourse/lib/arcade/games/mudlarks";
import {
  fit,
  isFull,
  MOST,
  newParts,
  priceOf,
} from "discourse/plugins/discourse-arcade/discourse/lib/arcade/games/mudlarks/garage";
import { drive } from "discourse/plugins/discourse-arcade/discourse/lib/arcade/games/mudlarks/rivals";
import {
  buildTrack,
  HALF_WIDTH,
  TRACKS,
  WORLD,
} from "discourse/plugins/discourse-arcade/discourse/lib/arcade/games/mudlarks/tracks";
import Truck from "discourse/plugins/discourse-arcade/discourse/lib/arcade/games/mudlarks/trucks";

const STEP = 1 / 60;

// The same seed always gives the same game.
function seededRandom(seed) {
  let state = seed;
  return () => {
    state = (state * 16807) % 2147483647;
    return state / 2147483647;
  };
}

function newGame({ portrait = false, seed = 1 } = {}) {
  return new Mudlarks({
    ...Mudlarks.size({ portrait }),
    random: seededRandom(seed),
  });
}

function step(game, pressed = [], taps = []) {
  game.step(STEP, { held: new Set(pressed), pressed: new Set(pressed), taps });
}

// Drives like the rivals do, or stands still, until a phase begins.
function playUntil(game, phase, { driving = true, most = 200 } = {}) {
  for (let i = 0; i < most * 60 && game.phase !== phase && !game.over; i++) {
    const keys = [];
    if (driving && game.phase === "race") {
      const { steer } = drive(game.you, game.race);
      keys.push("gas");
      if (Math.abs(steer) > 0.15) {
        keys.push(steer > 0 ? "right" : "left");
      }
    }
    step(game, keys);
  }
}

module("Discourse Arcade | Unit | mudlarks", function () {
  test("every track is a loop that stays on the screen", function (assert) {
    assert.strictEqual(TRACKS.length, 8);
    TRACKS.forEach(({ key }, index) => {
      const { points, spacing } = buildTrack(index);
      const connected = points.every((point, number) => {
        const next = points[(number + 1) % points.length];
        return Math.hypot(next.x - point.x, next.y - point.y) < spacing * 1.05;
      });
      assert.true(connected, `${key} goes round`);
      const inside = points.every(
        ({ x, y }) =>
          Math.min(x, y, WORLD.width - x, WORLD.height - y) > HALF_WIDTH + 20
      );
      assert.true(inside, key);
    });
  });

  test("the other way round has the same bumps in the same places", function (assert) {
    TRACKS.forEach((_, index) => {
      const there = buildTrack(index);
      const back = buildTrack(index, { reverse: true });
      assert.strictEqual(back.points.length, there.points.length);
      assert.strictEqual(back.points[0].x, there.points[0].x);
      const alike = [300, 900, 1700].every((along) => {
        const place = there.at(along);
        const same = back.at(there.length - along);
        return (
          Math.hypot(place.x - same.x, place.y - same.y) < 1 &&
          Math.abs(place.height - same.height) < 1
        );
      });
      assert.true(alike);
    });
  });

  test("a truck takes off from a hump, and lands again", function (assert) {
    const track = buildTrack(0);
    const { middle } = track.bits.find(({ kind }) => kind === "hump");
    const truck = new Truck({ key: "you", parts: newParts() });
    truck.park(track, middle - 400, 0);
    const news = [];
    let highest = 0;
    for (let i = 0; i < 240; i++) {
      truck.step(STEP, track, { gas: true });
      highest = Math.max(highest, truck.z - truck.floor);
      news.push(...truck.news.splice(0));
    }
    assert.true(highest > 8, `${highest} high`);
    assert.true(news.some(({ kind }) => kind === "land"));
    assert.false(truck.flying);
  });

  test("nobody gets off the road, whatever they do", function (assert) {
    const random = seededRandom(5);
    TRACKS.forEach((_, index) => {
      const track = buildTrack(index);
      const truck = new Truck({ key: "you", parts: newParts(MOST), nitro: 9 });
      truck.park(track, 0, 0);
      let furthest = 0;
      let steer = 0;
      for (let i = 0; i < 1800; i++) {
        if (random() < 0.05) {
          steer = Math.round(random() * 2 - 1);
          truck.useNitro();
        }
        truck.step(STEP, track, { gas: true, steer });
        furthest = Math.max(furthest, Math.abs(truck.aside));
      }
      assert.true(furthest <= HALF_WIDTH, `${furthest}`);
    });
  });

  test("driving back over the line doesn't count as a lap", function (assert) {
    const game = newGame();
    playUntil(game, "race");
    const { race, you } = game;
    you.park(race.track, 10, 0);
    step(game);
    assert.strictEqual(you.lap, 1);
    you.park(race.track, -20, 0);
    step(game);
    you.park(race.track, 10, 0);
    step(game);
    assert.strictEqual(you.lap, 1);
  });

  test("a race that goes well pays, and saves a score for the track", function (assert) {
    const game = newGame();
    playUntil(game, "results");
    assert.true(game.result.place < 4, `place ${game.result.place}`);
    assert.true(game.score >= 6_000);
    assert.strictEqual(game.bank, game.score);
    assert.deepEqual(game.stagesWon, [
      { stage: 1, score: game.score, total: game.score },
    ]);
    assert.true(Number.isInteger(game.score));
    assert.strictEqual(game.trackIndex, 1);
    assert.strictEqual(game.track.index, 0, "still shows the finished track");
  });

  test("coming last costs a truck, and without trucks it is over", function (assert) {
    const game = newGame();
    const loseRace = () => {
      playUntil(game, "results", { driving: false });
      assert.strictEqual(game.result.place, 4);
      assert.strictEqual(game.trackIndex, 0, "the same track again");
    };
    [1, 0].forEach((spares) => {
      loseRace();
      assert.strictEqual(game.spares, spares);
      for (let i = 0; i < 120; i++) {
        step(game);
      }
      step(game, ["go"]);
      assert.strictEqual(game.phase, "garage");
      step(game, ["go"]);
      assert.strictEqual(game.phase, "intro");
    });
    loseRace();
    // Also when nobody presses anything any more.
    for (let i = 0; i < 600 && !game.over; i++) {
      step(game);
    }
    assert.true(game.over);
    assert.deepEqual(game.stagesWon, []);
  });

  test("after the last track the season starts again, the other way round", function (assert) {
    const game = newGame();
    game.won = 7;
    game.startRace();
    game.endRace();
    assert.strictEqual(game.season, 1, "not after a race that was lost");

    game.won = 7;
    game.spares = 1;
    game.startRace();
    game.you.finishedAt = 60;
    game.race.finished = [game.you];
    game.endRace();
    assert.strictEqual(game.season, 2);
    assert.true(game.reverse);
    assert.strictEqual(game.spares, 2);
    assert.strictEqual(game.stagesWon.at(-1).stage, 8);
  });

  test("parts cost money, get dearer and run out", function (assert) {
    const game = newGame();
    game.result = {};
    game.moveOn();
    game.bank = 5_000;
    const shelves = game.scene.shelves();
    const middleOf = ({ x, y, width, height }) => ({
      x: x + width / 2,
      y: y + height / 2,
    });
    // The first tap picks another part, the second one buys it.
    const shocks = shelves.findIndex(({ key }) => key === "shocks");
    step(game, [], [middleOf(shelves[shocks])]);
    assert.strictEqual(game.bank, 5_000);
    step(game, [], [middleOf(shelves[shocks])]);
    assert.strictEqual(game.bank, 2_000);
    assert.strictEqual(game.you.parts.shocks, 1);
    step(game, ["nitro"]);
    assert.strictEqual(game.bank, 2_000, "the next step costs more");

    assert.strictEqual(priceOf("shocks", game.you), 4_500);
    while (!isFull("shocks", game.you)) {
      fit("shocks", game.you);
    }
    assert.strictEqual(game.you.parts.shocks, MOST);

    step(game, [], [middleOf(shelves.at(-1))]);
    assert.strictEqual(game.phase, "intro");
  });

  test("money and nitro on the road go to whoever gets there first", function (assert) {
    const game = newGame();
    playUntil(game, "race");
    const { race, you } = game;
    race.finds = [
      { kind: "cash", worth: 1_000, x: you.x, y: you.y, z: 0, age: 0 },
      { kind: "nitro", worth: 3, x: you.x, y: you.y, z: 0, age: 0 },
    ];
    const { nitro } = you;
    step(game);
    assert.strictEqual(you.cash, 1_000);
    assert.strictEqual(you.nitro, nitro + 3);
    assert.strictEqual(race.finds.length, 0);
  });

  test("a phone that is turned shows the same race in another shape", function (assert) {
    const game = newGame({ portrait: true });
    playUntil(game, "race");
    const { race, you } = game;
    const { x, y } = you;
    const canvas = document.createElement("canvas");
    game.resize(Mudlarks.size({ portrait: false }));
    game.draw(canvas.getContext("2d"));
    assert.strictEqual(game.race, race);
    assert.deepEqual([you.x, you.y], [x, y]);
    [true, false].forEach((portrait) => {
      const size = Mudlarks.size({ portrait });
      game.resize(size);
      const visible = race.track.points.every((point) => {
        const at = game.view.place(point);
        return (
          at.x > 0 &&
          at.x < size.width &&
          at.y > game.view.top &&
          at.y < size.height
        );
      });
      assert.true(visible, "the whole road is on the screen");
    });
  });

  test("draws every screen", function (assert) {
    const game = newGame();
    const context = document.createElement("canvas").getContext("2d");
    const seen = new Set();
    for (let i = 0; i < 200 * 60 && !seen.has("garage"); i++) {
      if (!seen.has(game.phase) || i % 300 === 0) {
        game.draw(context);
        seen.add(game.phase);
      }
      step(game, game.canGoOn ? ["go"] : []);
    }
    assert.deepEqual(
      [...seen],
      ["intro", "lights", "race", "flag", "results", "garage"]
    );
  });
});
