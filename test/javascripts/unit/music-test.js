import { module, test } from "qunit";
import Breakers from "discourse/plugins/discourse-arcade/discourse/lib/arcade/games/breakers";
import Defence from "discourse/plugins/discourse-arcade/discourse/lib/arcade/games/defence";
import Epochs from "discourse/plugins/discourse-arcade/discourse/lib/arcade/games/epochs";
import Mudlarks from "discourse/plugins/discourse-arcade/discourse/lib/arcade/games/mudlarks";
import Rocks from "discourse/plugins/discourse-arcade/discourse/lib/arcade/games/rocks";
import Music, {
  frequency,
  parseNotes,
} from "discourse/plugins/discourse-arcade/discourse/lib/arcade/music";
import Playlist from "discourse/plugins/discourse-arcade/discourse/lib/arcade/playlist";
import Recording from "discourse/plugins/discourse-arcade/discourse/lib/arcade/recording";
import SoundSet from "discourse/plugins/discourse-arcade/discourse/lib/arcade/sound-set";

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

  test("one soundtrack follows the other without a gap", async function (assert) {
    const rate = 22050;
    const levels = { first: 0.5, second: 0.25, third: 0.125 };
    const tracks = Object.keys(levels).map((name) => ({
      name,
      recording: name,
      loopStart: 0.5,
      loopEnd: 1.5,
      volume: 1,
    }));
    const context = new OfflineAudioContext(1, rate * 4, rate);
    context.decodeAudioData = async (data) => {
      const buffer = new AudioBuffer({ length: rate * 2, sampleRate: rate });
      buffer.getChannelData(0).fill(new Float32Array(data)[0]);
      return buffer;
    };
    const load = async (name) => new Float32Array([levels[name]]).buffer;
    const playlist = new Playlist(context, { tracks }, load, 3);
    await playlist.start();
    assert.strictEqual(playlist.track.name, "first");
    // Everything is planned before the clock starts.
    for (let i = 0; i < 20; i++) {
      await new Promise((resolve) => setTimeout(resolve, 5));
      playlist.scheduleUntil(3.5);
    }
    assert.strictEqual(
      playlist.track.name,
      "first",
      "third is followed by first"
    );

    const samples = (await context.startRendering()).getChannelData(0);
    const at = (second) => samples[Math.round(second * rate)];
    assert.deepEqual(
      [0.5, 0.99, 1.01, 1.99, 2.01, 2.99, 3.01].map(at),
      [0.5, 0.5, 0.25, 0.25, 0.125, 0.125, 0.5]
    );
  });

  test("every game has three soundtracks that loop on a whole bar", function (assert) {
    [
      [Rocks, [114.286, 89.302, 88.276]],
      [Defence, [88.276, 88.276, 91.429]],
      [Epochs, [90.353, 90.353, 88.276]],
      [Breakers, [110.345, 98.182, 100.465]],
      [Mudlarks, [88.276, 90.353, 87.273]],
    ].forEach(([game, seconds]) =>
      game.music.tracks.forEach(({ recording, loopStart, loopEnd }, index) =>
        assert.true(
          Math.abs(loopEnd - loopStart - seconds[index]) < 0.01,
          recording
        )
      )
    );
  });

  test("a sound with several recordings never repeats itself at once", function (assert) {
    const set = new SoundSet("things", { bang: 3, click: 1 });
    assert.deepEqual(set.files, ["bang", "bang-2", "bang-3", "click"]);

    const heard = [];
    const sound = {
      effect: (address, { kind }) => heard.push({ address, kind }),
    };
    for (let i = 0; i < 40; i++) {
      set.play(sound, "bang");
    }
    assert.true(
      heard.every(
        ({ address, kind }, i) =>
          address !== heard[i - 1]?.address && kind === "things/bang"
      )
    );
    set.play(null, "click");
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
