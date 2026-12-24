import { module, test } from "qunit";
import TurboDefence from "discourse/plugins/discourse-arcade/discourse/lib/arcade/games/turbo-defence";
import TurboEpochs from "discourse/plugins/discourse-arcade/discourse/lib/arcade/games/turbo-epochs";
import Music, {
  frequency,
  parseNotes,
} from "discourse/plugins/discourse-arcade/discourse/lib/arcade/music";

module("Discourse Arcade | Unit | music", function () {
  test("reads notes, sharps, rests and held notes", function (assert) {
    const bar = "A4--..a4" + "..".repeat(12);
    assert.deepEqual(parseNotes(bar), [
      { step: 0, note: "A4", length: 2 },
      { step: 3, note: "a4", length: 1 },
    ]);
    assert.strictEqual(frequency("A4"), 440);
    assert.true(Math.abs(frequency("a4") - 466.16) < 0.01);
  });

  test("every bar of the soundtracks is complete and valid", function (assert) {
    [TurboDefence, TurboEpochs]
      .flatMap((game) => game.music.bars)
      .forEach(({ drums, ...voices }) => {
        Object.values(drums).forEach((bar) =>
          assert.true(/^[xo.]{16}$/.test(bar))
        );
        Object.values(voices).forEach((bar) =>
          assert.true(/^(?:[A-Gacdfg]\d|\.\.|--){16}$/.test(bar), bar)
        );
      });
  });

  test("the soundtracks are audible and do not distort", async function (assert) {
    for (const { music: song } of [TurboDefence, TurboEpochs]) {
      const seconds = 40;
      const context = new OfflineAudioContext(1, 22050 * seconds, 22050);
      const music = new Music(context, song);
      music.start();
      music.scheduleUntil(seconds);
      const samples = (await context.startRendering()).getChannelData(0);

      let peak = 0;
      let energy = 0;
      samples.forEach((sample) => {
        peak = Math.max(peak, Math.abs(sample));
        energy += sample * sample;
      });
      assert.true(peak < 1, `peak ${peak}`);
      assert.true(Math.sqrt(energy / samples.length) > 0.03);
    }
  });
});
