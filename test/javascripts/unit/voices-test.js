import { module, test } from "qunit";
import I18n from "discourse-i18n";
import Voices, {
  LEADER_LINES,
  LINES,
  MADE,
  OWN_LINES,
} from "discourse/plugins/discourse-arcade/discourse/lib/arcade/games/epochs/voices";
import {
  LAST_EPOCH,
  LEADERS,
} from "discourse/plugins/discourse-arcade/discourse/lib/arcade/games/epochs/world";

const KEYS = LEADERS.map(({ key }) => key);

function wordsOf(path) {
  return path
    .split(".")
    .reduce(
      (texts, key) => texts?.[key],
      I18n.translations.en.js.arcade.games.epochs.ui
    );
}

function countOf(path) {
  return Object.keys(wordsOf(path) ?? {}).length;
}

module("Discourse Arcade | Unit | voices", function () {
  test("there are as many lines as there are words for them", function (assert) {
    Object.entries(LINES).forEach(([event, count]) =>
      assert.strictEqual(countOf(`says.${event}`), count, event)
    );
    MADE.forEach((kind) =>
      assert.strictEqual(countOf(`made.${kind}`), LAST_EPOCH + 1, kind)
    );
    KEYS.forEach((key) => {
      Object.entries(OWN_LINES).forEach(([event, count]) =>
        assert.strictEqual(countOf(`own.${key}.${event}`), count, key)
      );
      Object.entries(LEADER_LINES).forEach(([mood, count]) =>
        assert.strictEqual(countOf(`leaders.${key}.${mood}`), count, mood)
      );
    });
  });

  test("every line is said before any is repeated, and none twice in a row", function (assert) {
    const voices = new Voices();
    const count = LINES.captured + OWN_LINES.captured;
    let last = null;
    for (let round = 0; round < 30; round++) {
      const said = Array.from(
        { length: count },
        () => voices.staff("captured", "jinx").file
      );
      assert.strictEqual(new Set(said).size, count);
      assert.notStrictEqual(said[0], last);
      last = said.at(-1);
    }
  });

  test("a design is sometimes called by its name", function (assert) {
    const voices = new Voices();
    const said = Array.from({ length: 200 }, () =>
      voices.staff("weapon", "maximus", 3)
    );
    const named = said.filter(({ text }) => text === "made.weapon.3");
    assert.true(named.length > 50, `${named.length}`);
    assert.true(named.length < 130, `${named.length}`);
    assert.strictEqual(named[0].file, "maximus/weapon-made-3");
  });

  test("knows what comes next", function (assert) {
    const voices = new Voices();
    const coming = voices.coming("scarletta", 0);
    assert.true(coming.includes(voices.staff("mine", "scarletta").file));
    assert.true(coming.includes("scarletta/shield-made-0"));
  });
});
