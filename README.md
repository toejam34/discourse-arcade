# Discourse Arcade

An arcade of browser games for a Discourse forum. Only signed-in members can
play, and every game has a scoreboard for all time, this month and this week.

The first game is **Rocks**: fly through a field of rocks, blast them
into smaller ones, and watch out for saucers. It works with a keyboard or on a
touch screen.

The second is **Defence**: missiles fall on six cities, and you blow them
up before they land. Click or tap to fire.

The third is **Epochs**, a strategy game in the style of the early 90s:
pick one of four leaders, dig up elements, design weapons and defences, build
mines and factories, and fight your way through ten epochs, from rocks to flying saucers, on 28
islands. Every land is a base of its own, with its own elements, designs and
tech level. You look down on each of them, where the people, buildings and weapons
change with every epoch. Big moments are announced aloud, in browsers that can
play sound.

The fourth is **Breakers**, a scrolling shooter in the tradition of the great
Amiga ones: take a lone gunship down through five levels of an alien hive. Kills
leave crystals, which buy lasers, drones, acid, lightning and some forty other things at
Ooma's outpost, twice in every level. Most of them also drift by during play.
Every half of a level ends with a large guardian that can only be hurt in its
weak spots. The ground also rolls back, if you fly to the bottom and keep going.

The fifth is **Mudlarks**, a race of four trucks on tracks that each fit on one
screen, like the off-road cabinets of around 1990. Slide through the mud, fly off the
bumps and fire off nitro. Prize money buys tyres, shocks, engines and turbos in the
garage between the races. Coming last costs a truck. After eight tracks the season
starts again, the other way round and against faster rivals.

Every game has its own drum and bass soundtrack, which players can turn off
separately from the other sounds.

## Install

1. Add the plugin to `containers/app.yml`, next to your other plugins:

   ```yaml
   hooks:
     after_code:
       - exec:
           cd: $home/plugins
           cmd:
             - git clone https://github.com/toejam34/discourse-arcade.git
   ```

2. Rebuild: `./launcher rebuild app`
3. In the site settings, turn on `arcade_enabled`.

To try it before your members see it, first set `arcade_allowed_groups` to
`admins`. Set it back to include `trust_level_0` to open it to everyone.

## Scores

- Every game has a top 10. A member can hold several places.
- Games with islands or levels also have a scoreboard for each of them. That
  score counts as soon as the island is won, even if the game is never finished.
- The server records when a game starts. It takes one score for each game, and
  refuses a score that is too high for the time played. This stops simple
  cheating. The games run in the browser, so a determined cheat can still get
  a believable false score through.
- Staff can remove a member's scores for a game with the bin icon on the
  scoreboard. This is recorded in the staff action log.

## Add a game

A game needs these three entries, all under the same key, such as `my-game`:

1. **Server:** add it to `ALL` in `lib/discourse_arcade/games.rb`, with limits
   for believable scores. This also gives it its scoreboard. A game that isn't
   listed here can't be started.
2. **Browser:** add `assets/javascripts/discourse/lib/arcade/games/my-game.js`
   and one line for it in `lib/arcade/registry.js`.
3. **Text:** add its name, description and controls under `arcade.games` in
   `config/locales/client.en.yml`, and any new touch actions under
   `arcade.actions`.

The game file exports a class like this. Timing, pausing, input, screen size,
starting, saving scores and scoreboards are done for you.

```js
export default class MyGame {
  // Which keys do what. The names are up to you.
  static keys = { Space: "jump" };

  // Buttons for touch screens. New icons must also be listed in plugin.rb.
  static touch = [{ action: "jump", icon: "angles-up", side: "right" }];

  // The size of the playing field in the game's own units.
  static size({ portrait }) {
    return portrait ? { width: 640, height: 780 } : { width: 960, height: 640 };
  }

  score = 0; // a whole number, higher is better
  over = false; // set to true to end the game and save the score

  constructor({ width, height, random = Math.random, sound = null }) {}

  // Called 60 times a second. `held` and `pressed` are Sets of action names.
  // With `static usesPointer = true` you also get `pointer`, the new position
  // of the mouse or finger if it moved, and `taps`, a list of clicked points.
  // `down` tells whether the button or finger is still down.
  step(dt, { held, pressed, pointer, taps, down }) {}

  // Called for every frame, with a canvas 2D context.
  draw(context) {}
}
```

For music, set `static music` to a song. Songs are written as text in
`lib/arcade/songs` and played on synthesised instruments. A song can also be a
recording: see `songs/recorded.js`. Only use tunes you wrote or have the
rights to.

Every game has three soundtracks, which follow each other without a gap. They are
original pieces. Their drums are real recordings
from [Virtuosity Drums](https://github.com/sfzinstruments/virtuosity_drums),
which are in the public domain (CC0). Everything else in them is synthesised.

The voice clips for Epochs are in `public/audio/epochs`, in a folder for each of
the four factions, whose staff all have their own voices. They were made with the
[Kokoro](https://github.com/thewh1teagle/kokoro-onnx) text-to-speech model and
given a slightly low-quality sound to suit the period. The words are in
`config/locales/client.en.yml`, and `lib/arcade/games/epochs/voices.js` says how
many lines there are for each event. To use a real voice, record the same lines
and save them as MP3 files under the same names.

The pictures are in `public/images`, in a folder for each game. They are
original 3D models, made and rendered with Blender. The skies, and the fire that
all games share, are computed from noise. A `Gallery` draws the frames of a sheet,
and `Sparks` takes care of explosions, smoke and sparks. A `-tint` picture marks the
parts of its namesake that take the colour of a tribe. The rules of the game
are in `lib/arcade/games/epochs/world.js`, apart from everything that
draws, and how the rivals play is in `rivals.js`. What everything is made of is
in `recipes.js`. The minerals and most rules follow the manual of Mega-Lo-Mania;
what designs cost, and what they are best made of, was checked against
[Gigalomania](https://github.com/rhunter/gigalomania), an open source remake.

The tracks of Mudlarks are plain geometry in `lib/arcade/games/mudlarks/tracks.js`. The
pictures of the landscapes were rendered from those same numbers, once for a wide
screen and once for a tall one. So a road or a bump that is moved needs a new render.
Its commentator and mechanic are in `public/audio/mudlarks-voices`, also made with
Kokoro.

The sound effects are in `public/audio/rocks`, `defence`, `epochs-sounds`,
`breakers` and `mudlarks`. They were made from oscillators and noise, without samples. Each game
lists its own in a `SoundSet`, with the number of recordings of each, so that
something heard over and over varies. `play(sound, name, options)` plays one, and
`hum(sound, name, options)` keeps one going for as long as it is called, like an engine.

Every game has a full screen button. iPhones have no full screen for web pages, so
there the game fills the browser window instead. A game that can change
its shape while it is played has a `resize({ width, height })` method. Others are
only scaled when a phone is turned or unfolded.

Browsers keep pictures and sounds for a year. So when you raise the version in
`plugin.rb`, raise it in `lib/arcade/asset.js` and `arcade.scss` too. A test
checks that they are the same.

For a picture in the arcade, add an image to `public/images` and a
`--my-game` rule next to the others in `arcade.scss`.

## Tests

From a Discourse checkout with this plugin in `plugins/`:

```sh
bin/rspec plugins/discourse-arcade/spec
bin/qunit --standalone plugins/discourse-arcade/test/javascripts
```
