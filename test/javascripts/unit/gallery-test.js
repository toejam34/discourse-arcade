import { module, test } from "qunit";
import Gallery, {
  FIRE,
} from "discourse/plugins/discourse-arcade/discourse/lib/arcade/gallery";
import Sparks from "discourse/plugins/discourse-arcade/discourse/lib/arcade/sparks";

async function sizesOf(gallery, names) {
  const sizes = {};
  for (let i = 0; i < 100 && Object.keys(sizes).length < names.length; i++) {
    names.forEach((name) => {
      const picture = gallery.picture(name);
      if (picture) {
        sizes[name] = [picture.width, picture.height];
      }
    });
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
  return sizes;
}

module("Discourse Arcade | Unit | gallery", function () {
  test("every picture of Rocks, Defence and the fire is there", async function (assert) {
    const check = async (gallery, sizes) =>
      assert.deepEqual(await sizesOf(gallery, Object.keys(sizes)), sizes);

    await check(new Gallery("rocks"), {
      rock0: [8 * 192, 4 * 192],
      rock1: [8 * 192, 4 * 192],
      rock2: [8 * 192, 4 * 192],
      ship: [8 * 144, 4 * 144],
      saucers: [8 * 208, 2 * 208],
      space0: [1440, 1200],
      space1: [1440, 1200],
      space2: [1440, 1200],
    });
    await check(new Gallery("defence"), {
      cities: [6 * 192, 2 * 176],
      launchers: [5 * 160, 2 * 128],
      planes: [4 * 176, 2 * 88],
      dusk: [1200, 780],
    });
    await check(FIRE, {
      air: [8 * 240, 2 * 240],
      ground: [8 * 240, 2 * 260],
      orb: [6 * 160, 2 * 160],
    });
  });

  test("draws the right frame of a sheet", async function (assert) {
    const gallery = new Gallery("fire", { air: { width: 240, height: 240 } });
    await sizesOf(gallery, ["air"]);
    const calls = [];
    const context = document.createElement("canvas").getContext("2d");
    context.drawImage = (picture, ...numbers) => calls.push(numbers);
    gallery.draw(context, "air", { frame: 10, x: 50, y: 60, scale: 0.5 });
    gallery.draw(context, "air", { frame: 1, x: 50, y: 60, alpha: 0 });
    assert.deepEqual(calls, [[480, 240, 240, 240, -120, -120, 240, 240]]);
  });

  test("explosions and sparks burn out", function (assert) {
    const sparks = new Sparks();
    const context = document.createElement("canvas").getContext("2d");
    let painted = 0;
    context.drawImage = () => painted++;
    sparks.explode({ x: 10, y: 10, size: 40 });
    sparks.scatter({ x: 10, y: 10, count: 5, speed: 90, colour: "9 9 9" });
    sparks.smoke({ x: 10, y: 10, count: 2, size: 9 });
    sparks.step(0.1);
    sparks.draw(context);
    assert.true(painted >= 6);

    for (let i = 0; i < 180; i++) {
      sparks.step(1 / 60);
    }
    painted = 0;
    sparks.draw(context);
    sparks.draw(context, { behind: true });
    assert.strictEqual(painted, 0);
  });
});
