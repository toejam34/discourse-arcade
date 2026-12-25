import { module, test } from "qunit";
import Epochs from "discourse/plugins/discourse-arcade/discourse/lib/arcade/games/epochs";
import {
  art,
  SHEETS,
} from "discourse/plugins/discourse-arcade/discourse/lib/arcade/games/epochs/art";
import {
  figure,
  POSES,
} from "discourse/plugins/discourse-arcade/discourse/lib/arcade/games/epochs/soldiers";
import World, {
  armedMen,
  BUILDINGS,
  epochOf,
  EPOCHS_AHEAD,
  LAST_EPOCH,
  LAST_ISLAND,
  LEADERS,
  NUCLEAR,
  NUKE_COST,
  PLAYER,
} from "discourse/plugins/discourse-arcade/discourse/lib/arcade/games/epochs/world";

const STEP = 1 / 60;

// The same seed always gives the same game.
function seededRandom(seed) {
  let state = seed * 7919;
  return () => {
    state = (state * 16807) % 2147483647;
    return state / 2147483647;
  };
}

function newWorld({ island = 1, seed = 1, men = 20, ...options } = {}) {
  const events = [];
  const world = new World({
    island,
    random: seededRandom(seed),
    onEvent: (event) => events.push(event),
    men,
    ...options,
  });
  return { world, events, home: world.owned(PLAYER)[0] };
}

// A game that has begun: the first leader, in the land that he was given.
function newGame(seed = 1, size = { width: 960, height: 640 }) {
  const game = new Epochs({ ...size, random: seededRandom(seed) });
  step(game, { pressed: new Set(["send"]) });
  step(game, { pressed: new Set(["send"]) });
  return game;
}

function run(world, seconds) {
  for (let i = 0; i < seconds * 60; i++) {
    world.step(STEP);
  }
}

function press(game, action) {
  const { x, y, width, height } = game.buttons.find(
    (button) => button.action === action
  );
  step(game, { taps: [{ x: x + width / 2, y: y + height / 2 }] });
}

function step(game, input = {}) {
  game.step(STEP, { held: new Set(), pressed: new Set(), ...input });
}

function withoutRivals(world) {
  world.players.slice(1).forEach((rival) => (rival.thinkIn = Infinity));
}

module("Discourse Arcade | Unit | epochs", function () {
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

  test("two designs lead to a new epoch", function (assert) {
    const { world, events, home } = newWorld();
    withoutRivals(world);
    const player = world.players[PLAYER];
    world.assign(home, "research", 20);
    world.design(player, "defence");
    run(world, 8);
    assert.deepEqual(events, ["defence"]);
    assert.strictEqual(player.epoch, 0);
    assert.false(world.design(player, "defence"), "that one is finished");

    run(world, 8);
    assert.deepEqual(events, ["defence", "epoch"]);
    assert.strictEqual(player.epoch, 1);
    assert.deepEqual(
      [player.weapons, player.defence, player.shield],
      [[0], 0, -1]
    );
  });

  test("there are three islands in every epoch, and a last one", function (assert) {
    assert.deepEqual([1, 3, 4, 27, 28].map(epochOf), [0, 0, 1, 8, 9]);
    assert.strictEqual(LAST_ISLAND, 28);
  });

  test("mines, factories and laboratories come later and have to be built", function (assert) {
    const { world, events, home } = newWorld();
    withoutRivals(world);
    const player = world.players[PLAYER];
    assert.strictEqual(world.assign(home, "mine", 5), 0, "no Stone Age mines");
    assert.strictEqual(world.nextBuilding(home), undefined);
    player.epoch = 2;
    assert.strictEqual(world.nextBuilding(home), undefined);

    player.epoch = 3;
    world.assign(home, "build", 20);
    run(world, 5);
    assert.deepEqual(events, ["mine"]);
    assert.strictEqual(world.nextBuilding(home), undefined);

    player.epoch = 5;
    assert.false(world.canDesignIn(home), "needs a laboratory");
    world.assign(home, "build", 20);
    run(world, 6);
    assert.deepEqual(events, ["mine", "factory"]);
    world.assign(home, "build", 20);
    run(world, 6);
    assert.deepEqual(events, ["mine", "factory", "lab"]);
    assert.true(world.canDesignIn(home));
  });

  test("whoever finishes a building goes back to idle", function (assert) {
    const { world, home } = newWorld();
    withoutRivals(world);
    world.players[PLAYER].epoch = 4;
    world.assign(home, "build", 15);
    world.assign(home, "army", 3);
    run(world, 1);
    assert.strictEqual(home.build, 15, "still at work");
    run(world, 6);
    assert.true(world.has(home, "mine"));
    assert.strictEqual(home.build, 0);
    assert.strictEqual(home.army, 3, "the others keep their jobs");
    assert.strictEqual(home.built.factory, 0, "nobody starts the next one");
  });

  test("whoever repairs a tower goes back to idle, unless there is a siege", function (assert) {
    const { world, home } = newWorld();
    withoutRivals(world);
    const repair = () => {
      home.tower = world.maxTower(home) - 0.1;
      world.assign(home, "build", 5);
      world.construct(home, world.players[PLAYER], 1);
      return home.build;
    };
    assert.strictEqual(repair(), 0);
    home.sieges.push({ owner: 1, men: 5, arms: {} });
    assert.strictEqual(repair(), 5);
  });

  test("miners dig up minerals until the mine is empty", function (assert) {
    const { world, events, home } = newWorld();
    withoutRivals(world);
    const player = world.players[PLAYER];
    const before = player.minerals;
    home.deposit = 20;
    home.built.mine = 1;
    world.assign(home, "mine", 20);
    run(world, 10);
    assert.strictEqual(home.deposit, 0);
    assert.true(player.minerals >= before + 20);
    assert.deepEqual(events, ["exhausted"]);
    assert.strictEqual(home.mine, 0, "the miners go back to idle");
  });

  test("big weapons are made in a factory", function (assert) {
    const arms = (factory, makers) => {
      const { world, home } = newWorld();
      withoutRivals(world);
      Object.assign(world.players[PLAYER], {
        weapons: [3, 5],
        minerals: 500,
      });
      home.built.factory = factory;
      world.assign(home, "make", makers);
      world.assign(home, "army", 10);
      run(world, 20);
      return Object.keys(home.arms).join();
    };
    assert.strictEqual(arms(0, 0), "3", "longbows");
    assert.strictEqual(arms(1, 0), "", "nobody makes any");
    assert.strictEqual(arms(1, 8), "5", "cannons");
  });

  test("weapons need a design and minerals", function (assert) {
    const armed = (weapons, minerals) => {
      const { world, home } = newWorld();
      withoutRivals(world);
      Object.assign(world.players[PLAYER], { weapons, minerals });
      world.assign(home, "army", 10);
      run(world, 15);
      return Math.round(armedMen(home.arms));
    };
    assert.strictEqual(armed([], 500), 0);
    assert.strictEqual(armed([3], 500), 10);
    assert.true(armed([3], 0) < 5);
  });

  test("an army only carries weapons that were designed", function (assert) {
    for (const island of [1, 4, 13, 22, LAST_ISLAND]) {
      const { world, home } = newWorld({ island, men: 60 });
      withoutRivals(world);
      const player = world.players[PLAYER];
      const start = epochOf(island);
      assert.strictEqual(player.epoch, start);
      home.built = { mine: 1, factory: 1, lab: 1 };
      home.idle = 60;
      world.assign(home, "army", 20);
      world.assign(home, "make", 8);
      run(world, 5);
      assert.deepEqual(home.arms, {}, "nothing is designed yet");

      player.minerals = 9999;
      world.assign(home, "research", 20);
      const seen = new Set();
      for (let i = 0; i < 120 * 60; i++) {
        world.step(STEP);
        Object.keys(home.arms).forEach((level) => seen.add(Number(level)));
      }
      assert.deepEqual(
        [...seen].sort((a, b) => a - b),
        player.weapons,
        `island ${island}: every design, and nothing else`
      );
      assert.strictEqual(player.weapons[0], start);
    }
  });

  test("weapons stay with the men who carry them", function (assert) {
    const { world, home } = newWorld();
    withoutRivals(world);
    Object.assign(home, { army: 10, arms: { 0: 4, 2: 3 } });

    world.assign(home, "army", -5);
    assert.deepEqual(home.arms, { 0: 2, 2: 3 }, "unarmed and rocks go first");

    const target = home.neighbours.find(({ owner }) => owner === null);
    target.owner = 1;
    target.idle = 500;
    world.send(home, target);
    assert.deepEqual(home.arms, {});
    run(world, 2.5);
    const [{ men, arms }] = target.sieges;
    assert.deepEqual(Object.keys(arms), ["0", "2"]);
    assert.true(Math.abs(armedMen(arms) - men) < 0.01, "losses are shared");
  });

  test("bare hands can't damage a tower", function (assert) {
    const tower = (arms) => {
      const { world } = newWorld();
      withoutRivals(world);
      const [target] = world.owned(1);
      target.sieges = [{ owner: PLAYER, men: 20, arms }];
      run(world, 2);
      return target.tower;
    };
    assert.strictEqual(tower({}), 20);
    assert.true(tower({ 0: 20 }) < 20);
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

  test("aircraft reach lands that are not next door", function (assert) {
    const { world, home } = newWorld({ island: 10, seed: 3 });
    const far = world.sectors.find(
      (sector) => world.distance(home, sector) === 2
    );
    const canSend = (level) => {
      Object.assign(home, { army: 10, arms: { [level]: 6 } });
      return world.canSend(home, far);
    };
    assert.false(canSend(5));
    assert.true(canSend(6));
  });

  test("a missile wipes out a land, unless it has the deterrent", function (assert) {
    const strike = (defence) => {
      const { world, events, home } = newWorld();
      withoutRivals(world);
      const [target] = world.owned(1);
      const player = world.players[PLAYER];
      assert.false(world.launch(player, home, target), "nothing to launch");
      Object.assign(player, { weapons: [NUCLEAR], minerals: NUKE_COST });
      assert.false(world.launch(player, home, target), "needs a factory");
      home.built.factory = 1;
      world.players[1].defence = defence;
      assert.true(world.launch(player, home, target));
      assert.false(world.launch(player, home, target), "one at a time");
      run(world, 5);
      return [events.at(-1), target.owner];
    };
    assert.deepEqual(strike(0), ["struck", null]);
    assert.deepEqual(strike(NUCLEAR), ["deterred", 1]);
  });

  test("allies don't attack each other until the alliance ends", function (assert) {
    const { world, events, home } = newWorld({ island: 8, random: () => 0.1 });
    withoutRivals(world);
    const [player, other] = world.players;
    const [target] = world.owned(other.id);
    Object.assign(home, { army: 10, arms: { 9: 10 } });
    assert.true(world.canSend(home, target));
    assert.true(world.offerAlliance(player, other));
    assert.false(world.canSend(home, target));
    assert.false(world.canStrike(player, target));

    world.time = player.allyUntil;
    world.step(STEP);
    assert.deepEqual(events, ["allied", "broken"]);
    assert.true(world.canSend(home, target));
  });

  test("a rival's own offer is always accepted while it stands", function (assert) {
    const { world, events } = newWorld({ island: 8 });
    withoutRivals(world);
    const [player, rival] = world.players;
    // Enough to refuse anybody else, but not to keep a rival from asking.
    world.random = () => 0;
    world.considerOffer(rival);
    assert.deepEqual(events, ["offered"]);
    world.random = () => 0.99;
    player.offerFrom = Infinity;
    assert.true(world.canOffer(player, rival));
    assert.true(world.offerAlliance(player, rival));
    assert.strictEqual(player.ally, rival.id);
    assert.deepEqual(events, ["offered", "allied"]);
  });

  test("the player can accept an offer from any land", function (assert) {
    const game = newGame();
    game.startIsland(8);
    withoutRivals(game.world);
    const rival = game.world.players[1];
    assert.strictEqual(game.suitor, undefined);
    rival.offersUntil = game.world.time + 5;
    press(game, "accept");
    assert.strictEqual(game.player.ally, rival.id);
    assert.strictEqual(game.message.leader, rival.leader);
  });

  test("a leader answers after the others have spoken", function (assert) {
    const spoken = [];
    const game = new Epochs({
      width: 960,
      height: 640,
      random: seededRandom(1),
      sound: {
        speak: (words, file, { after }) => spoken.push([file, after]),
        prepare() {},
        tone() {},
        noise() {},
      },
    });
    game.pickLeader(2);
    game.phase = "play";
    assert.true(spoken.pop()[0].includes("/jinx/leader-cry-"));

    const { leader } = game.world.players[1];
    game.say("defeat");
    game.answerWith("taunt", 1);
    assert.true(spoken.pop()[0].includes("/jinx/defeat-"));
    for (let i = 0; i < 150; i++) {
      step(game);
    }
    const [file, after] = spoken.at(-1);
    assert.true(file.includes(`/${LEADERS[leader].key}/leader-taunt-`));
    assert.true(after);
  });

  test("reports when the ore runs low, and when an army is armed", function (assert) {
    const { world, events, home } = newWorld();
    withoutRivals(world);
    Object.assign(world.players[PLAYER], { weapons: [5], minerals: 500 });
    Object.assign(home, { deposit: 20.2, ore: 100, produced: 0 });
    home.built.mine = 1;
    home.built.factory = 1;
    world.assign(home, "mine", 1);
    world.assign(home, "make", 8);
    world.assign(home, "army", 10);
    run(world, 12);
    assert.deepEqual(events.toSorted(), ["low", "produced"]);
  });

  test("better weapons beat greater numbers", function (assert) {
    const battle = (level) => {
      const { world } = newWorld();
      withoutRivals(world);
      const [target] = world.owned(1);
      Object.assign(target, { idle: 0, army: 30, arms: { 0: 30 }, tower: 0 });
      target.sieges = [{ owner: PLAYER, men: 20, arms: { [level]: 20 } }];
      for (let i = 0; i < 60 * 60 && target.sieges.length; i++) {
        world.step(STEP);
      }
      return target.owner;
    };
    assert.strictEqual(battle(0), 1);
    assert.strictEqual(battle(4), PLAYER);
  });

  test("the player picks a leader and a land to start from", function (assert) {
    [
      { width: 960, height: 640 },
      { width: 640, height: 940 },
    ].forEach((size) => {
      const game = new Epochs({ ...size, random: seededRandom(1) });
      const { x, y } = game.leaderButtons[2];
      step(game, { taps: [{ x: x + 20, y: y + 20 }] });
      assert.strictEqual(game.phase, "land");
      assert.strictEqual(game.player.leader, 2);

      const { landing } = game;
      press(game, "land:less");
      press(game, "land:less");
      press(game, "land:more");
      assert.strictEqual(game.landing, landing - 1);

      const land = game.world.sectors.find(({ owner }) => owner === null);
      step(game, { taps: [{ x: land.x, y: land.y }] });
      assert.strictEqual(game.phase, "play");
      assert.deepEqual(game.world.owned(PLAYER), [land]);
      assert.strictEqual(game.selected, land);
      assert.strictEqual(land.idle, landing - 1);
      assert.strictEqual(game.menLeft, 100 - (landing - 1));
    });
  });

  test("a lost island can be tried again while there are men left", function (assert) {
    const game = newGame();
    const { menLeft } = game;
    game.world.owned(PLAYER).forEach((sector) => (sector.owner = 1));
    step(game);
    assert.strictEqual(game.endingIn, null);
    for (let i = 0; i < 5 * 60; i++) {
      step(game);
    }
    assert.strictEqual(game.phase, "land");
    assert.strictEqual(game.world.island, 1);
    assert.strictEqual(game.menLeft, menLeft);

    game.menLeft = 0;
    game.phase = "play";
    game.world.owned(PLAYER).forEach((sector) => (sector.owner = 1));
    step(game);
    assert.notStrictEqual(game.endingIn, null);
  });

  test("every island that is won gives a score of its own", function (assert) {
    const game = newGame();
    // Fights are worth fractions of points, which the server would refuse.
    game.world.points = 300.7;
    game.world.sectors.forEach((sector) => (sector.owner = PLAYER));
    step(game);
    const [won] = game.stagesWon;
    assert.strictEqual(won.stage, 1);
    assert.strictEqual(won.score, 300 + game.bonus);
    assert.strictEqual(game.score, won.score);
    assert.strictEqual(won.total, won.score);
  });

  test("tapping a card changes what is being designed", function (assert) {
    const game = newGame();
    const { x, y } = game.designCards[2];
    step(game, { taps: [{ x: x + 20, y: y + 20 }] });
    assert.strictEqual(game.player.project, "shield");
    game.act("design");
    assert.strictEqual(game.player.project, "weapon");
  });

  test("a missile is launched from the panel", function (assert) {
    const game = newGame();
    withoutRivals(game.world);
    const { player, world } = game;
    assert.false(game.buttons.some(({ action }) => action === "special"));
    Object.assign(player, { weapons: [NUCLEAR], minerals: 200 });
    game.selected.built.factory = 1;
    const [target] = world.owned(1);
    press(game, "special");
    step(game, { taps: [{ x: target.x, y: target.y }] });
    assert.strictEqual(world.missiles[0].to, target);
  });

  test("every picture is there, in the right size", async function (assert) {
    const names = ["leaders", "fire"];
    const both = ["machines"];
    ["red", "grass", "snow", "sand"].forEach((terrain) =>
      [0, 1, 2].forEach((shape) => names.push(`${terrain}-${shape}`))
    );
    for (let epoch = 0; epoch <= LAST_EPOCH; epoch++) {
      both.push(`men-${epoch}`, `tower-${epoch}`);
      for (
        let level = Math.max(epoch - EPOCHS_AHEAD, 0);
        level < epoch;
        level++
      ) {
        both.push(`men-${epoch}-${level}`);
      }
      Object.entries(BUILDINGS).forEach(([name, { from }]) => {
        if (epoch >= from) {
          both.push(`${name}-${epoch}`);
        }
      });
    }
    names.push(...both, ...both.map((name) => `${name}-tint`));

    let missing = names;
    for (let i = 0; i < 100 && missing.length; i++) {
      missing = missing.filter((name) => !art(name));
      await new Promise((resolve) => setTimeout(resolve, 50));
    }
    assert.deepEqual(missing, []);

    Object.entries({ men: 5, tower: 1 }).forEach(([name, rows]) => {
      const { width, height, columns } = SHEETS[name];
      for (let epoch = 0; epoch <= LAST_EPOCH; epoch++) {
        const sheet = art(`${name}-${epoch}`, "#ff0000");
        assert.deepEqual(
          [sheet.width, sheet.height],
          [width * columns, height * rows]
        );
      }
    });
    assert.strictEqual(art("leaders").width, LEADERS.length * 300);
  });

  test("soldiers wear the clothes of their own epoch", function (assert) {
    const game = newGame();
    withoutRivals(game.world);
    const { player, scene, selected, world } = game;
    Object.assign(player, { epoch: 2, weapons: [0, 1] });
    Object.assign(selected, { idle: 0, army: 12, arms: { 0: 3, 1: 6 } });
    scene.show(world, selected, 1);
    const weapons = scene.group("army").map((man) => scene.weaponOf(man));
    assert.deepEqual(
      weapons.sort((a, b) => a - b),
      [-1, -1, -1, 0, 0, 0, 1, 1, 1, 1, 1, 1]
    );

    const [aim] = POSES.aim;
    assert.strictEqual(figure(2, 1, aim).sheet, "men-2-1");
    assert.strictEqual(figure(2, 2, aim).sheet, "men-2");
    assert.strictEqual(figure(2, -1, aim).sheet, "men-2");
    assert.true(game.armsNote.startsWith("6 "), game.armsNote);
  });

  test("the panel and the map work by tapping", function (assert) {
    [
      { width: 960, height: 640 },
      { width: 640, height: 940 },
    ].forEach((size) => {
      const game = newGame(1, size);
      const home = game.selected;
      press(game, "army:more");
      press(game, "army:more");
      press(game, "army:less");
      assert.strictEqual(home.army, 1);

      press(game, "send");
      const [target] = home.neighbours;
      step(game, { taps: [{ x: target.x, y: target.y }] });
      assert.strictEqual(game.world.marches.length, 1);
      assert.strictEqual(game.world.marches[0].to, target);
      assert.strictEqual(game.selected, home);

      step(game, { taps: [{ x: target.x, y: target.y }] });
      assert.strictEqual(game.selected, target);
    });
  });

  test("holding a button or key moves more and more men", function (assert) {
    const hold = (seconds, first, during) => {
      const game = newGame();
      withoutRivals(game.world);
      step(game, first(game));
      for (let i = 1; i < seconds * 60; i++) {
        step(game, during);
      }
      step(game);
      const { army } = game.selected;
      for (let i = 0; i < 60; i++) {
        step(game);
      }
      assert.strictEqual(game.selected.army, army, "letting go stops it");
      return army;
    };
    const button = (game) => {
      const { x, y } = game.buttons.find(
        ({ action }) => action === "army:more"
      );
      return { taps: [{ x: x + 5, y: y + 5 }], down: true };
    };
    const key = new Set(["army"]);

    assert.strictEqual(hold(0.2, button, { down: true }), 1);
    assert.true(hold(2, button, { down: true }) >= 15);
    assert.true(
      hold(2, () => ({ pressed: key, held: key }), { held: key }) >= 15
    );
  });

  test("the view follows an army to where it arrives", function (assert) {
    const game = newGame();
    withoutRivals(game.world);
    const home = game.selected;
    const [target] = home.neighbours;
    game.world.assign(home, "army", 8);
    game.act("send");
    game.choose(target);
    for (let i = 0; i < 3 * 60; i++) {
      step(game);
    }
    assert.strictEqual(game.selected, target);
  });

  test("the close-up shows everyone, in every epoch and in battle", function (assert) {
    const canvas = document.createElement("canvas");
    canvas.width = 960;
    canvas.height = 640;
    const context = canvas.getContext("2d", { willReadFrequently: true });
    const pictures = new Set();

    for (let epoch = 0; epoch <= 9; epoch++) {
      const game = newGame();
      withoutRivals(game.world);
      const { scene, selected, world } = game;
      world.players.forEach((player) =>
        Object.assign(player, { epoch, weapons: [epoch], defence: epoch - 1 })
      );
      Object.assign(selected, {
        idle: 4,
        research: 3,
        build: 2,
        army: 12,
        arms: {},
      });
      game.draw(context);
      assert.strictEqual(scene.people.length, 21);
      pictures.add(canvas.toDataURL());

      selected.sieges = [{ owner: 1, men: 14, arms: { [epoch]: 14 } }];
      for (let i = 0; i < 8 * 60; i++) {
        step(game);
        if (i % 4 === 0) {
          game.draw(context);
        }
      }
      assert.true(scene.fallen.length > 0, `epoch ${epoch} has losses`);
    }
    assert.strictEqual(pictures.size, 10, "every epoch looks different");
  });

  test("doing nothing loses the game", function (assert) {
    for (let seed = 1; seed <= 8; seed++) {
      const game = new Epochs({
        width: 960,
        height: 640,
        random: seededRandom(seed),
      });
      let seconds = 0;
      while (!game.over && seconds < 2400) {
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
        if (game.phase === "land") {
          game.landHere();
        }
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
