import { module, test } from "qunit";
import Epochs from "discourse/plugins/discourse-arcade/discourse/lib/arcade/games/epochs";
import {
  art,
  SHEETS,
} from "discourse/plugins/discourse-arcade/discourse/lib/arcade/games/epochs/art";
import { ELEMENTS } from "discourse/plugins/discourse-arcade/discourse/lib/arcade/games/epochs/recipes";
import { think } from "discourse/plugins/discourse-arcade/discourse/lib/arcade/games/epochs/rivals";
import {
  figure,
  POSES,
} from "discourse/plugins/discourse-arcade/discourse/lib/arcade/games/epochs/soldiers";
import World, {
  BUILDINGS,
  epochOf,
  EPOCHS_AHEAD,
  LAST_EPOCH,
  LAST_ISLAND,
  LEADERS,
  NUCLEAR,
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

// Enough of everything to design and make whatever there is.
function enrich(world, sector, { epoch = sector.epoch, designs = [] } = {}) {
  sector.epoch = epoch;
  world.palette.forEach((name) => {
    sector.elements[name] = { stock: 900, ground: 900, from: 900 };
  });
  designs.forEach(([kind, level]) => sector.designs[kind].push(level));
}

function raise(world, sector) {
  Object.keys(BUILDINGS).forEach((name) => {
    sector.built[name] = 1;
    sector.health[name] = world.maxHealth(sector);
  });
}

function farthest(world, home) {
  return world.sectors.reduce((a, b) =>
    world.distance(home, b) > world.distance(home, a) ? b : a
  );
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
    assert.strictEqual(world.muster(home, -1, 15), 4, "one stays inside");
    assert.strictEqual(world.assign(home, "research", -5), -5);
    assert.strictEqual(world.men(home), 20);
    assert.strictEqual(home.idle, 6);
  });

  test("two designs take a sector to a new epoch, and only that sector", function (assert) {
    const { world, events, home } = newWorld();
    withoutRivals(world);
    enrich(world, home);
    const [other] = home.neighbours;
    world.settle(other, PLAYER, 5);
    world.assign(home, "research", 20);
    assert.true(world.design(home, "defence", 0));
    run(world, 7);
    assert.deepEqual(events, ["defence"]);
    assert.strictEqual(home.epoch, 0);
    assert.false(world.design(home, "defence", 0), "that one is finished");
    assert.false(world.design(home, "weapon", 1), "too early");

    run(world, 7);
    assert.deepEqual(events, ["defence", "epoch"]);
    assert.strictEqual(home.epoch, 1);
    assert.strictEqual(other.epoch, 0);
    assert.deepEqual(home.designs, { shield: [], defence: [0], weapon: [0] });
  });

  test("when everything is designed, all researchers are free", function (assert) {
    const { world, events, home } = newWorld({ men: 60 });
    withoutRivals(world);
    enrich(world, home);
    raise(world, home);
    world.assign(home, "research", 60);
    run(world, 90);
    assert.strictEqual(home.epoch, EPOCHS_AHEAD);
    assert.deepEqual(home.designs.weapon, [0, 1, 2, 3]);
    assert.deepEqual(home.designs.shield, [0, 1, 2, 3]);
    assert.strictEqual(home.project, null);
    assert.strictEqual(home.research, 0);
    assert.strictEqual(world.assign(home, "research", 1), 0);
    assert.strictEqual(events.at(-1), "researched");
  });

  test("a design needs the right elements, and a laboratory later on", function (assert) {
    const { world, home } = newWorld({ island: 13 });
    withoutRivals(world);
    const start = world.startEpoch;
    enrich(world, home, { epoch: start + 1 });
    assert.strictEqual(world.obstacle(home, "weapon", start + 2), "epoch");
    assert.strictEqual(world.obstacle(home, "weapon", start + 1), "lab");
    raise(world, home);
    assert.strictEqual(world.obstacle(home, "weapon", start + 1), null);
    const [name] = Object.keys(world.recipe(home, "weapon", start + 1));
    home.elements[name].stock = 0;
    assert.strictEqual(world.obstacle(home, "weapon", start + 1), "elements");
    delete home.elements[name];
    assert.strictEqual(world.obstacle(home, "weapon", start + 1), "missing");
  });

  test("no sector is a dead end", function (assert) {
    for (let island = 1; island < LAST_ISLAND; island++) {
      const { world } = newWorld({ island, seed: island });
      world.sectors.forEach((sector) => {
        for (let level = world.startEpoch; level <= world.lastEpoch; level++) {
          const open = ["shield", "defence", "weapon"].filter((kind) =>
            Object.keys(world.recipe(sector, kind, level)).every(
              (name) => sector.elements[name]
            )
          );
          assert.true(open.length >= 2, `island ${island}, epoch ${level}`);
        }
      });
    }
  });

  test("there are three islands in every epoch, and a last one", function (assert) {
    assert.deepEqual([1, 3, 4, 27, 28].map(epochOf), [0, 0, 1, 8, 9]);
    assert.strictEqual(LAST_ISLAND, 28);
  });

  test("mines, factories and laboratories come later and have to be built", function (assert) {
    const { world, events, home } = newWorld();
    withoutRivals(world);
    assert.strictEqual(
      world.nextBuilding(home),
      undefined,
      "no Stone Age mine"
    );
    assert.strictEqual(world.assign(home, "build", 5), 0);
    home.epoch = 2;
    assert.strictEqual(world.nextBuilding(home), undefined);

    home.epoch = 5;
    ["mine", "factory", "lab"].forEach((name) => {
      assert.strictEqual(world.nextBuilding(home), name);
      world.assign(home, "build", 20);
      run(world, 5.5);
      assert.strictEqual(events.at(-1), name);
      assert.strictEqual(home.build, 0, "the builders go back to idle");
    });
    assert.strictEqual(world.nextBuilding(home), undefined);
  });

  test("elements are picked up by hand, or dug from a pit or a mine", function (assert) {
    const { world, home } = newWorld({ island: 5 });
    withoutRivals(world);
    enrich(world, home, { epoch: 1 });
    const from = (source) =>
      world.palette.find((name) => ELEMENTS[name] === source);
    const [surface, open, deep] = ["surface", "open", "deep"].map(from);
    assert.strictEqual(world.assignMiners(home, surface, 3), 0);
    assert.strictEqual(world.assignMiners(home, open, 3), 3);
    assert.strictEqual(world.assignMiners(home, deep, 3), 0, "needs a mine");
    raise(world, home);
    assert.strictEqual(world.assignMiners(home, deep, 3), 3);
    assert.strictEqual(home.mine, 6);
    run(world, 5);
    [surface, open, deep].forEach((name) => {
      const { stock, ground } = home.elements[name];
      assert.true(stock > 900, name);
      assert.true(ground < 900, name);
    });
  });

  test("miners go back to idle when there is nothing left", function (assert) {
    const { world, events, home } = newWorld();
    withoutRivals(world);
    const name = world.palette.find((other) => ELEMENTS[other] === "deep");
    home.elements[name] = { stock: 0, ground: 25, from: 100 };
    raise(world, home);
    world.assignMiners(home, name, 20);
    run(world, 10);
    assert.strictEqual(Math.round(home.elements[name].stock), 25);
    assert.strictEqual(home.mine, 0);
    assert.deepEqual(events, ["low", "exhausted"]);
  });

  test("early weapons are made by hand from what is in store", function (assert) {
    const { world, home } = newWorld();
    withoutRivals(world);
    assert.strictEqual(world.muster(home, 0, 5), 0, "not designed yet");
    enrich(world, home, { designs: [["weapon", 0]] });
    const [[name, amount]] = Object.entries(world.recipe(home, "weapon", 0));
    home.elements[name].stock = amount * 3;
    assert.strictEqual(world.muster(home, 0, 5), 3, "enough for three");
    assert.deepEqual(home.arms, { 0: 3 });
    assert.strictEqual(home.elements[name].stock, 0);
    world.muster(home, 0, -2);
    assert.strictEqual(home.elements[name].stock, amount * 2, "put back");
    assert.strictEqual(home.army, 1);
  });

  test("later weapons come from the factory, and take a crew", function (assert) {
    const { world, events, home } = newWorld();
    withoutRivals(world);
    enrich(world, home, { epoch: 5, designs: [["weapon", 5]] });
    raise(world, home);
    assert.strictEqual(world.muster(home, 5, 1), 0);
    world.order(home, "weapon", 5, 2);
    world.assign(home, "make", 10);
    run(world, 9);
    assert.strictEqual(world.available(home, "weapon", 5), 2);
    assert.strictEqual(home.make, 0, "the workers are free again");
    assert.true(events.includes("produced"));
    assert.strictEqual(world.muster(home, 5, 9), 6, "three men to each cannon");
    assert.deepEqual(home.arms, { 5: 6 });
  });

  test("defences go on the turrets, one man each", function (assert) {
    const { world, home } = newWorld();
    withoutRivals(world);
    enrich(world, home, { designs: [["defence", 0]] });
    for (let i = 0; i < 4; i++) {
      assert.strictEqual(world.defend(home, 0, 1), 1);
    }
    assert.strictEqual(world.defend(home, 0, 1), 0, "the tower is full");
    assert.strictEqual(home.guard, 4);
    assert.strictEqual(home.idle, 16);
    raise(world, home);
    assert.strictEqual(world.room(home), 10);
    world.defend(home, 0, -1);
    assert.strictEqual(home.idle, 17);
  });

  test("shields mend the buildings", function (assert) {
    const { world, home } = newWorld();
    withoutRivals(world);
    assert.false(world.repair(home));
    enrich(world, home, { designs: [["shield", 0]] });
    assert.false(world.repair(home), "nothing is broken");
    home.tower = 20;
    assert.true(world.repair(home));
    assert.true(home.tower > 20);
  });

  test("bare hands can't damage a tower", function (assert) {
    const tower = (arms) => {
      const { world } = newWorld();
      withoutRivals(world);
      const [target] = world.owned(1);
      target.idle = 0;
      target.sieges = [{ owner: PLAYER, men: 20, arms, epoch: 0 }];
      run(world, 2);
      return target.tower;
    };
    assert.strictEqual(tower({}), 60);
    assert.true(tower({ 0: 20 }) < 60);
  });

  test("an army goes to any sector, and puts up a tower on empty land", function (assert) {
    const { world, events, home } = newWorld({ island: 6, seed: 3 });
    withoutRivals(world);
    world.muster(home, -1, 8);
    world.sectors
      .filter((sector) => sector !== home)
      .forEach((sector) => assert.true(world.canSend(home, sector)));
    const free = world.sectors.filter(({ owner }) => owner === null);
    const target = free.reduce((a, b) =>
      world.distance(home, b) > world.distance(home, a) ? b : a
    );
    assert.true(world.distance(home, target) > 1);
    assert.true(world.send(home, target));
    run(world, 9);
    assert.strictEqual(target.owner, null);
    assert.true(target.claim > 0, "the tower is going up");
    run(world, 9);
    assert.strictEqual(target.owner, PLAYER);
    assert.strictEqual(
      target.epoch,
      world.startEpoch,
      "it starts from the beginning"
    );
    assert.deepEqual(events, ["settled"]);
  });

  test("an army in the field can go on, and running from a fight costs men", function (assert) {
    const { world, home } = newWorld({ island: 4 });
    withoutRivals(world);
    const [enemy] = world.owned(1);
    const free = world.sectors.find(({ owner }) => owner === null);
    const leave = (target) => {
      enemy.sieges = [{ owner: PLAYER, men: 10, arms: { 0: 10 }, epoch: 1 }];
      assert.true(world.send(enemy, target, PLAYER));
      assert.deepEqual(enemy.sieges, []);
      return world.marches.at(-1).men;
    };
    assert.strictEqual(leave(free), 8);
    assert.strictEqual(leave(home), 10, "home is safe");
  });

  test("aircraft are faster", function (assert) {
    const seconds = (level) => {
      const { world, home } = newWorld({ island: 10, seed: 3 });
      Object.assign(home, { army: 10, arms: { [level]: 6 } });
      world.send(home, farthest(world, home));
      return world.marches[0].seconds;
    };
    assert.true(seconds(6) < seconds(5));
  });

  test("whoever tears down a tower takes the sector and its workers", function (assert) {
    const { world, events, home } = newWorld();
    withoutRivals(world);
    const [target] = world.owned(1);
    raise(world, target);
    // Of all buildings, they aim at the tower.
    world.random = () => 0.99;
    Object.assign(target, { idle: 0, make: 6, tower: 1 });
    target.sieges = [{ owner: PLAYER, men: 30, arms: { 0: 30 }, epoch: 0 }];
    run(world, 8);
    assert.strictEqual(target.owner, PLAYER);
    assert.deepEqual(events, ["captured"]);
    assert.true(world.men(target) > 35, "the workers changed sides");
    assert.true(world.has(target, "mine"), "what stood still stands");
    assert.true(home.idle > 0);
  });

  test("a missile wipes out a sector, unless a laser stops it", function (assert) {
    const strike = (defence) => {
      const { world, events, home } = newWorld();
      withoutRivals(world);
      const [target] = world.owned(1);
      const player = world.players[PLAYER];
      assert.false(world.launch(player, home, target), "nothing to launch");
      home.made[`weapon-${NUCLEAR}`] = 1;
      target.turrets.tower = defence;
      assert.true(world.launch(player, home, target));
      assert.false(world.launch(player, home, target), "there was only one");
      run(world, 9);
      return [events.join(), target.owner, home.owner];
    };
    assert.deepEqual(strike([0]), ["struck", null, PLAYER]);
    assert.deepEqual(strike([9]), ["deterred", 1, PLAYER]);
    // The deterrent sends one back.
    assert.deepEqual(strike([NUCLEAR]), ["struck,incoming,nuked", null, null]);
  });

  test("in the last epoch men can sleep until the last battle", function (assert) {
    const { world, home } = newWorld({ island: 25 });
    withoutRivals(world);
    assert.false(world.suspend(home), "too early");
    home.epoch = 9;
    assert.false(world.suspend(home), "somebody has to stay");
    const [other] = home.neighbours;
    other.owner = null;
    world.settle(other, PLAYER, 9);
    assert.true(world.suspend(home));
    assert.strictEqual(world.frozen, 20);
    assert.strictEqual(home.owner, null);
  });

  test("the last island is fought with lasers only", function (assert) {
    const { world, home } = newWorld({ island: LAST_ISLAND });
    assert.strictEqual(world.assign(home, "research", 5), 0);
    assert.strictEqual(world.muster(home, 9, 5), 10);
    assert.deepEqual(home.arms, { 9: 10 });
  });

  test("allies don't fight, until one of them ends it", function (assert) {
    const { world, events } = newWorld({ island: 8, random: () => 0.1 });
    withoutRivals(world);
    const [player, other] = world.players;
    const [target] = world.owned(other.id);
    target.sieges = [{ owner: PLAYER, men: 9, arms: { 0: 9 }, epoch: 0 }];
    assert.true(world.isContested(target));
    assert.true(world.offerAlliance(player, other));
    assert.false(world.isContested(target));
    assert.false(world.canStrike(player, target));

    assert.true(world.breakAlliance(player));
    assert.true(world.isContested(target));
    assert.deepEqual(events, ["allied", "broken"]);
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

  test("better weapons beat greater numbers", function (assert) {
    const battle = (level) => {
      const { world } = newWorld();
      withoutRivals(world);
      const [target] = world.owned(1);
      Object.assign(target, { idle: 0, army: 30, arms: { 0: 30 } });
      const arms = { [level]: 20 };
      target.sieges = [{ owner: PLAYER, men: 20, arms, epoch: 0 }];
      run(world, 60);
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

      const land = game.world.sectors.find(({ owner }) => owner !== PLAYER);
      step(game, { taps: [{ x: land.x, y: land.y }] });
      assert.strictEqual(game.phase, "play");
      assert.deepEqual(game.world.owned(PLAYER), [land]);
      assert.true(game.world.isAlive(1), "the rival moved over");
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

  test("the islands of an epoch can be won in any order", function (assert) {
    const game = new Epochs({
      width: 960,
      height: 640,
      random: seededRandom(1),
    });
    step(game, { pressed: new Set(["send"]) });
    const { world } = game;
    press(game, "island");
    assert.strictEqual(game.world.island, 2);
    press(game, "island");
    press(game, "island");
    assert.strictEqual(game.world, world, "it looks the same as before");

    const won = [];
    [3, 1, 2, 4].forEach((island) => {
      while (game.world.island !== island) {
        game.changeIsland();
      }
      game.landHere();
      game.world.sectors.forEach((sector) => (sector.owner = PLAYER));
      step(game);
      won.push(game.stagesWon.at(-1).stage);
      for (let i = 0; i < 5 * 60; i++) {
        step(game);
      }
      assert.strictEqual(game.phase, "land");
    });
    assert.deepEqual(won, [3, 1, 2, 4]);
    assert.deepEqual(game.islands, [5, 6]);
  });

  test("an attack slows time down", function (assert) {
    const game = newGame();
    withoutRivals(game.world);
    game.act("speed");
    assert.strictEqual(game.speed, 3);
    game.act("speed");
    const { time } = game.world;
    step(game);
    assert.true(Math.abs(game.world.time - time - 9 * STEP) < 0.001);
    game.announce("attacked", { rival: 1 });
    assert.strictEqual(game.speed, 1);
  });

  test("every page of the panel does what it says", function (assert) {
    [
      { width: 960, height: 640 },
      { width: 640, height: 940 },
    ].forEach((size) => {
      const canvas = document.createElement("canvas");
      Object.assign(canvas, size);
      const context = canvas.getContext("2d");
      const game = new Epochs({ ...size, random: seededRandom(2) });
      game.islands = [16];
      game.startIsland(16);
      game.phase = "play";
      const { world, selected } = game;
      withoutRivals(world);
      const start = world.startEpoch;
      enrich(world, selected, {
        epoch: start + 1,
        designs: [
          ["weapon", start],
          ["defence", start],
          ["shield", start],
        ],
      });
      const page = (name) => {
        press(game, `page:${name}`);
        assert.strictEqual(game.panelPages.page, name);
        game.draw(context);
        const outside = game.buttons.filter(
          ({ x, y, width, height }) =>
            Math.min(x, y) < 0 ||
            x + width > size.width ||
            y + height > size.height
        );
        assert.deepEqual(outside, [], "everything is on the screen");
      };

      page("build");
      press(game, "site:lab");
      press(game, "job:build:more");
      assert.strictEqual(selected.build, 1);
      step(game);
      assert.true(selected.built.lab > 0);
      raise(world, selected);
      selected.tower = 10;
      press(game, "mend");
      game.draw(context);

      page("design");
      press(game, `blueprint:weapon:${start + 1}`);
      assert.deepEqual(selected.project, { kind: "weapon", level: start + 1 });
      press(game, "job:research:more");
      assert.strictEqual(selected.research, 1);

      page("mine");
      const name = world.palette.find((other) => ELEMENTS[other] === "deep");
      press(game, `mine:${name}:more`);
      assert.strictEqual(selected.miners[name], 1);

      page("make");
      press(game, `product:weapon:${start}`);
      press(game, "order:more");
      assert.strictEqual(selected.product.left, 2);
      press(game, "job:make:more");
      assert.strictEqual(selected.make, 1);

      selected.made[`defence-${start}`] = 1;
      selected.made[`weapon-${start}`] = 1;
      page("defend");
      press(game, `defend:${start}:more`);
      assert.deepEqual(selected.guards, [start]);

      page("army");
      press(game, `arm:${start}:more`);
      press(game, "arm:-1:more");
      assert.strictEqual(Object.keys(selected.arms).join(), String(start));
      assert.true(selected.army > 1);
      step(game, { pressed: new Set(["rest"]) });
      assert.strictEqual(selected.research, 0);
    });
  });

  test("a missile is launched from the panel", function (assert) {
    const game = newGame();
    withoutRivals(game.world);
    const { world, selected } = game;
    press(game, "page:army");
    assert.false(game.buttons.some(({ action }) => action === "special"));
    selected.designs.weapon.push(NUCLEAR);
    selected.made[`weapon-${NUCLEAR}`] = 1;
    const [target] = world.owned(1);
    press(game, "special");
    step(game, { taps: [{ x: target.x, y: target.y }] });
    assert.strictEqual(world.missiles[0].to, target);
  });

  test("every picture is there, in the right size", async function (assert) {
    const names = ["leaders", "elements", "pit", "crater", "void"];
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
    const { scene, selected, world } = game;
    Object.assign(selected, {
      epoch: 2,
      idle: 0,
      army: 12,
      arms: { 0: 3, 1: 6 },
    });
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
      press(game, "page:army");
      press(game, "arm:-1:more");
      press(game, "arm:-1:more");
      press(game, "arm:-1:less");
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
      press(game, "page:army");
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
        ({ action }) => action === "arm:-1:more"
      );
      return { taps: [{ x: x + 5, y: y + 5 }], down: true };
    };
    const key = new Set(["more"]);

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
    const target = farthest(game.world, home);
    game.world.muster(home, -1, 8);
    game.act("send");
    game.choose(target);
    for (let i = 0; i < 9 * 60; i++) {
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
      const { scene, selected } = game;
      selected.turrets.tower = [epoch, epoch];
      Object.assign(selected, {
        epoch,
        idle: 4,
        research: 3,
        build: 2,
        army: 12,
        arms: {},
      });
      game.draw(context);
      assert.strictEqual(scene.people.length, 23);
      pictures.add(canvas.toDataURL());

      selected.sieges = [{ owner: 1, men: 14, arms: { [epoch]: 14 }, epoch }];
      let losses = 0;
      for (let i = 0; i < 8 * 60; i++) {
        step(game);
        if (i % 4 === 0) {
          game.draw(context);
          losses = Math.max(losses, scene.fallen.length);
        }
      }
      assert.true(losses > 0, `epoch ${epoch} has losses`);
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
      while (!game.over && seconds < 1200) {
        game.speed = 9;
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
    for (let seed = 1; seed <= 6; seed++) {
      const game = newGame(seed);
      let seconds = 0;
      let worst = -Infinity;
      while (!game.over && seconds < 400) {
        // Play like a rival would, at a rival's best pace and as fast as it
        // goes.
        if (game.phase === "land") {
          game.landHere();
        }
        game.speed = 9;
        if (Math.round(seconds * 60) % 6 === 0 && !game.world.won) {
          think(game.world, game.player);
        }
        step(game);
        seconds += STEP;
        worst = Math.max(worst, game.score - 20_000 - seconds * 1500);
      }
      islands += game.stagesWon.length;
      assert.true(
        worst <= 0,
        `seed ${seed}: island ${game.world.island}, ${game.score} points, ${Math.round(seconds)} s`
      );
    }
    assert.true(islands >= 12, `${islands} islands won in 6 games`);
  });

  test("the panel and the map move when the field gets another shape", function (assert) {
    const game = newGame();
    const { world } = game;
    game.resize({ width: 640, height: 940 });

    assert.strictEqual(game.world, world);
    const { x, y, width, height } = game.map;
    world.sectors.forEach((sector) => {
      assert.strictEqual(game.sectorAt(sector), sector);
      assert.strictEqual(sector.x, Math.min(Math.max(sector.x, x), x + width));
      assert.strictEqual(sector.y, Math.min(Math.max(sector.y, y), y + height));
    });
    game.draw(document.createElement("canvas").getContext("2d"));
    step(game);
  });

  test("the minerals are those of the original", function (assert) {
    const found = (source) =>
      Object.keys(ELEMENTS)
        .filter((name) => ELEMENTS[name] === source)
        .join(" ");
    assert.strictEqual(found("surface"), "wood rock bone slate");
    assert.strictEqual(found("open"), "moonlite planetarium bethlium solarium");
    assert.strictEqual(
      found("deep"),
      "aruldite herbirite yeridium valium parasite aquarium paladium onion tedium moron meermite alien"
    );
  });

  // Three lands in a row, with a rival in the middle.
  function blockedIn() {
    const { world, home } = newWorld({ island: 16, men: 60 });
    withoutRivals(world);
    const [enemy, far] = world.sectors.filter((other) => other !== home);
    world.sectors = [home, enemy, far];
    [home, enemy, far].forEach((sector) => {
      sector.owner = null;
      sector.clear(world.startEpoch);
    });
    home.neighbours = [enemy];
    enemy.neighbours = [home, far];
    far.neighbours = [enemy];
    world.settle(home, PLAYER, 60);
    world.settle(enemy, 1, 20);
    return { world, home, enemy, far };
  }

  test("men on foot can't pass an enemy, but aircraft can", function (assert) {
    const { world, home, enemy, far } = blockedIn();
    world.muster(home, -1, 20);
    assert.true(world.canSend(home, enemy));
    assert.false(world.canSend(home, far));
    assert.false(world.send(home, far));

    home.army += 4;
    home.idle -= 4;
    home.arms = { 6: 4 };
    assert.true(world.send(home, far));
    assert.strictEqual(world.marches[0].men, 4, "only the biplanes left");
    assert.strictEqual(home.army, 20);

    [world.players[PLAYER].ally, world.players[1].ally] = [1, PLAYER];
    assert.true(world.reach(home, PLAYER).has(far), "allies let them through");
  });

  test("nobody goes to a crater, or through it", function (assert) {
    const { world, home, enemy, far } = blockedIn();
    world.muster(home, -1, 20);
    world.fly(PLAYER, home, enemy);
    run(world, 5);
    assert.true(enemy.crater);
    assert.false(world.canSend(home, enemy));
    assert.false(world.canSend(home, far));
  });

  test("an army puts up no tower while its leader has an ally", function (assert) {
    const { world, home, far } = blockedIn();
    [world.players[PLAYER].ally, world.players[1].ally] = [1, PLAYER];
    world.players[1].allyUntil = Infinity;
    world.players[2].thinkIn = Infinity;
    world.muster(home, -1, 30);
    world.send(home, far);
    world.isAlive = () => true;
    run(world, 20);
    assert.strictEqual(far.owner, null);
    world.breakAlliance(world.players[PLAYER]);
    run(world, 20);
    assert.strictEqual(far.owner, PLAYER);
  });

  test("a finished design can be binned, and made of something else", function (assert) {
    const game = newGame();
    const { world, selected } = game;
    const before = world.recipe(selected, "weapon", 0);
    selected.designs.weapon.push(0);
    game.panelPages.page = "design";
    press(game, "blueprint:weapon:0");
    press(game, "bin");
    assert.false(world.isDesigned(selected, "weapon", 0));
    assert.notDeepEqual(world.recipe(selected, "weapon", 0), before);
    assert.deepEqual(selected.project, { kind: "weapon", level: 0 });
  });

  test("a design made of what suits it best takes half the time", function (assert) {
    const { world, home } = newWorld();
    home.recipes["weapon-0"] = { slate: 1.5 };
    const slow = world.designCost(home, "weapon", 0);
    home.recipes["weapon-0"] = { wood: 1.5 };
    assert.strictEqual(world.designCost(home, "weapon", 0), slow / 2);
  });
});
