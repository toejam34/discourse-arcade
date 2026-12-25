import { module, test } from "qunit";
import Breakers from "discourse/plugins/discourse-arcade/discourse/lib/arcade/games/breakers";
import Defence from "discourse/plugins/discourse-arcade/discourse/lib/arcade/games/defence";
import Epochs from "discourse/plugins/discourse-arcade/discourse/lib/arcade/games/epochs";
import Rocks from "discourse/plugins/discourse-arcade/discourse/lib/arcade/games/rocks";
import Music, {
  frequency,
  parseNotes,
} from "discourse/plugins/discourse-arcade/discourse/lib/arcade/music";
import Recording from "discourse/plugins/discourse-arcade/discourse/lib/arcade/recording";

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

  test("a recorded soundtrack loops, and stays silent if stopped while loading", async function (assert) {
    const seconds = 3;
    const rate = 22050;
    // One second of lead-in silence, then a loop of half a second.
    const buffer = new AudioBuffer({ length: rate * 2, sampleRate: rate });
    buffer.getChannelData(0).fill(0.5, rate, rate * 1.5);
    const song = { recording: "song", loopStart: 1, loopEnd: 1.5, volume: 1 };
    const render = async (use) => {
      const context = new OfflineAudioContext(1, rate * seconds, rate);
      context.decodeAudioData = async () => buffer;
      await use(new Recording(context, song, async () => new ArrayBuffer(8)));
      return (await context.startRendering()).getChannelData(0);
    };

    const played = await render((recording) => recording.start());
    assert.true(played.every((sample) => Math.abs(sample - 0.5) < 0.01));

    const stopped = await render((recording) => {
      const starting = recording.start();
      recording.stop();
      return starting;
    });
    assert.true(stopped.every((sample) => sample === 0));
  });

  test("every game has a soundtrack that loops on a whole bar", async function (assert) {
    for (const [game, seconds] of [
      [Rocks, 114.286],
      [Defence, 88.276],
      [Epochs, 90.353],
      [Breakers, 110.345],
    ]) {
      const { recording, loopStart, loopEnd } = game.music;
      assert.true(Math.abs(loopEnd - loopStart - seconds) < 0.01, recording);
    }
  });

  test("a song written as text is audible and does not distort", async function (assert) {
    const song = {
      bpm: 170,
      bars: [
        {
          drums: { kick: "x.........x.....", snare: "....x.......x..." },
          bass: "A2----..A2--C3--A2----..A2--G2--",
        },
      ],
    };
    const seconds = 6;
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
    assert.true(Math.sqrt(energy / samples.length) > 0.01);
  });
});
