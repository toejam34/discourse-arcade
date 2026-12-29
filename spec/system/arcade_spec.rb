# frozen_string_literal: true

describe "Arcade" do
  fab!(:user)
  fab!(:rival, :user)
  fab!(:admin)

  before do
    SiteSetting.arcade_enabled = true
    Group.refresh_automatic_groups!
    DiscourseArcade::Play.create!(
      user: rival,
      game_key: "rocks",
      score: 1_230,
      started_at: 1.hour.ago,
      finished_at: 50.minutes.ago,
      scored_at: 50.minutes.ago,
    )
  end

  it "asks signed-out visitors to log in" do
    visit("/arcade/rocks")
    expect(page).to have_css("#login-account-name")
    expect(page).to have_no_css(".arcade-player")
  end

  it "lets a member open the game, play it and land on the scoreboard" do
    sign_in(user)
    visit("/")
    find(".sidebar-section-link[data-link-name='arcade']").click
    expect(page).to have_css(".arcade-card__score", text: rival.username)

    find(".arcade-card[data-game='rocks']").click
    expect(page).to have_css(".arcade-scoreboard__row", text: "1,230")
    expect(page).to have_css(".arcade-scoreboard__row.--free", count: 9)

    find(".arcade-player__play").click
    expect(page).to have_css(".arcade-player[data-phase='playing']")

    page.send_keys("p")
    expect(page).to have_css(".arcade-player[data-phase='paused']")
    find(".arcade-player__resume").click
    expect(page).to have_css(".arcade-player[data-phase='playing']")

    # Holding thrust flies the ship into rocks until the game ends.
    page.execute_script(<<~JS)
      window.dispatchEvent(new KeyboardEvent("keydown", { code: "ArrowUp" }));
    JS
    expect(page).to have_css(".arcade-player[data-phase='over']", wait: 90)

    expect(page).to have_css(".arcade-scoreboard__row.--me", text: user.username)
    expect(DiscourseArcade::Play.where.not(finished_at: nil).where(user: user).count).to eq(1)
  end

  it "plays Defence with the mouse, and turns off the music" do
    sign_in(user)
    visit("/arcade/defence")
    find(".arcade-player__play").click
    expect(page).to have_css(".arcade-player[data-phase='playing']")

    find(".arcade-player__stage canvas").click
    find(".arcade-player__music").click
    expect(page).to have_css(".arcade-player__music.--off")
    expect(page).to have_no_css(".arcade-player__next-track")
    find(".arcade-player__music").click
    find(".arcade-player__next-track").click
    expect(page).to have_css(".arcade-player__note", text: "Now playing")
    find(".arcade-player__pause").click
    expect(page).to have_css(".arcade-player[data-phase='paused']")
    find(".arcade-player__resume").click

    expect(page).to have_css(".arcade-player[data-phase='playing']")
  end

  it "starts Epochs with all of its recordings" do
    sign_in(user)
    visit("/arcade/epochs")
    find(".arcade-player__play").click
    expect(page).to have_css(".arcade-player[data-phase='playing']")
    expect(page).to have_css(".arcade-player__music .d-icon-music")

    root = File.expand_path("../..", __dir__)
    ui =
      YAML.load_file("#{root}/config/locales/client.en.yml").dig(*%w[en js arcade games epochs ui])
    names = ->(texts, infix) do
      texts.flat_map { |name, lines| lines.keys.map { |index| "#{name}-#{infix}#{index}" } }
    end
    files =
      ui["leaders"].flat_map do |leader, texts|
        [
          *names.call(ui["says"], ""),
          *names.call(ui["own"][leader], "own-"),
          *names.call(ui["made"], "made-"),
          *names.call(texts.except("name", "about"), "").map { |name| "leader-#{name}" },
        ].map { |name| "#{leader}/#{name}.mp3" }
      end
    folder = "#{root}/public/audio/epochs"
    expect(Dir.glob("**/*.mp3", base: folder)).to match_array(files)

    get_status = <<~JS
      const done = arguments[arguments.length - 1];
      fetch("/plugins/discourse-arcade/audio/epochs/#{files.first}").then((r) => done(r.status));
    JS
    expect(page.evaluate_async_script(get_status)).to eq(200)
  end

  it "plays Breakers with its own soundtrack" do
    sign_in(user)
    visit("/arcade")
    find(".arcade-card[data-game='breakers']").click
    find(".arcade-player__play").click
    expect(page).to have_css(".arcade-player[data-phase='playing']")
    expect(page).to have_css(".arcade-scoreboard__stages-button", text: "Levels")

    %w[breakers defence epochs-music rocks].each do |folder|
      get_status = <<~JS
        const done = arguments[arguments.length - 1];
        fetch("/plugins/discourse-arcade/audio/#{folder}/soundtrack.mp3").then((r) => done(r.status));
      JS
      expect(page.evaluate_async_script(get_status)).to eq(200)
    end
  end

  it "starts Mudlarks with all of its recordings and pictures" do
    sign_in(user)
    visit("/arcade")
    find(".arcade-card[data-game='mudlarks']").click
    find(".arcade-player__play").click
    expect(page).to have_css(".arcade-player[data-phase='playing']")
    expect(page).to have_css(".arcade-scoreboard__stages-button", text: "Tracks")

    root = File.expand_path("../..", __dir__)
    says =
      YAML.load_file("#{root}/config/locales/client.en.yml").dig(
        *%w[en js arcade games mudlarks ui says],
      )
    lines = says.flat_map { |name, words| words.keys.map { |index| "#{name}-#{index}.mp3" } }
    expect(Dir.children("#{root}/public/audio/mudlarks-voices")).to match_array(lines)

    script = File.read("#{root}/assets/javascripts/discourse/lib/arcade/games/mudlarks/tracks.js")
    tracks = script.scan(/^    key: "(\w+)"/).flatten
    expect(tracks.size).to eq(8)
    tracks
      .product(%w[wide tall])
      .each do |track, shape|
        expect(File).to exist("#{root}/public/images/mudlarks/#{track}-#{shape}.webp")
      end
  end

  it "has a recording of every sound" do
    root = File.expand_path("../..", __dir__)
    scripts =
      Dir["#{root}/assets/javascripts/discourse/lib/arcade/games/**/*.js"].map { File.read(_1) }
    sets = scripts.flat_map { |script| script.scan(/new SoundSet\("([\w-]+)", \{(.*?)\n\}\)/m) }
    expect(sets.map(&:first)).to contain_exactly(
      "breakers",
      "defence",
      "epochs-sounds",
      "mudlarks",
      "rocks",
    )

    sets.each do |folder, takes|
      wanted =
        takes
          .scan(/^\s*(\w+): (\d+)/)
          .flat_map { |name, count| [name] + (2..count.to_i).map { |take| "#{name}-#{take}" } }
      tracks =
        scripts
          .filter_map { |script| script[/recordedSongs\(\s*"#{folder}",\s*\[(.*?)\]/m, 1] }
          .flat_map { |songs| songs.scan(/file: "(\w+)"/).flatten }
      recorded = Dir["#{root}/public/audio/#{folder}/*.mp3"].map { File.basename(_1, ".mp3") }
      expect(recorded).to match_array(wanted + tracks)
    end
  end

  it "shows who is the best on every island" do
    DiscourseArcade::StageScore.create!(
      play_id: 1,
      user: rival,
      game_key: "epochs",
      stage: 2,
      score: 4_321,
      finished_at: 1.hour.ago,
    )
    sign_in(user)
    visit("/arcade/epochs")
    find(".arcade-scoreboard__stages-button").click
    expect(page).to have_css(".arcade-scoreboard__stage", count: 28)
    find(".arcade-scoreboard__stage[data-stage='2']", text: rival.username).click
    expect(page).to have_css(".arcade-scoreboard__stage-name", text: "Bazooka")
    expect(page).to have_css(".arcade-scoreboard__row", text: "4,321")

    find(".arcade-scoreboard__whole").click
    expect(page).to have_no_css(".arcade-scoreboard__row")
  end

  it "lets staff remove a member's scores" do
    sign_in(admin)
    visit("/arcade/rocks")
    find(".arcade-scoreboard__remove").click
    find(".dialog-footer .btn-danger").click
    expect(page).to have_css(".arcade-scoreboard__empty")
  end

  it "fits the game to the window, also while playing" do
    sign_in(user)
    visit("/arcade/breakers")
    find(".arcade-player__play").click
    expect(page).to have_css(".arcade-player[data-phase='playing']")

    [[1400, 1000], [1000, 620], [760, 900], [1400, 1300]].each do |width, height|
      resize_window(width:, height:) do
        try_until_success do
          box = page.evaluate_script(<<~JS)
            (() => {
              const { top, bottom, left, right } = document
                .querySelector(".arcade-player__stage")
                .getBoundingClientRect();
              const player = document.querySelector(".arcade-player");
              const header = document.querySelector(".d-header").offsetHeight;
              return {
                above: top - header,
                below: innerHeight - player.getBoundingClientRect().bottom,
                beside: Math.min(left, innerWidth - right),
                size: Math.max((bottom - top) / innerHeight, (right - left) / player.offsetWidth),
              };
            })()
          JS
          expect(box["above"]).to be >= 0
          expect(box["below"]).to be >= 0
          expect(box["beside"]).to be >= 0
          expect(box["size"]).to be > 0.6
        end
      end
    end
  end

  it "has real full screen where the browser allows it" do
    sign_in(user)
    visit("/arcade/rocks")
    find(".arcade-player__play").click
    find(".arcade-player__full-screen").click
    expect(page).to have_css(".arcade-player.--full-screen:fullscreen")
    expect(page).to have_css(
      ".arcade-player__note",
      text: I18n.t("js.arcade.leave_full_screen_keys"),
    )

    # Like leaving with Escape or a gesture.
    page.execute_script("document.exitFullscreen()")
    expect(page).to have_css(".arcade-player[data-phase='paused']")
    expect(page).to have_no_css(".arcade-player.--full-screen")
  end

  context "when on a phone", mobile: true do
    # The outer and the inner screen of a folding phone, both ways up.
    let(:screens) { [[382, 580], [669, 825], [951, 543], [678, 340], [390, 660]] }

    let(:shape) { <<~JS }
        (() => {
          const canvas = document.querySelector(".arcade-player canvas");
          const { width, height } = canvas.getBoundingClientRect();
          return {
            style: document.querySelector(".arcade-player").getAttribute("style"),
            width,
            height,
            scale: Math.round(visualViewport.scale * 100) / 100,
          };
        })()
      JS

    %w[rocks defence epochs breakers mudlarks].each do |game|
      it "shows just as much of #{game} in full screen as before" do
        sign_in(user)
        [*screens, [820, 1100]].each do |width, height|
          resize_window(width:, height:) do
            visit("/arcade/#{game}")
            expect(page).to have_css(".arcade-player__play")
            page.execute_script("Element.prototype.requestFullscreen = undefined")
            before = page.evaluate_script(shape)
            find(".arcade-player__full-screen").click
            expect(page).to have_css(".arcade-player.--full-screen")

            try_until_success do
              after = page.evaluate_script(shape)
              expect(after["style"]).to eq(before["style"])
              expect(after["width"]).to be >= before["width"]
              expect(after["height"]).to be >= before["height"]
            end
          end
        end
      end
    end

    %w[rocks defence epochs breakers mudlarks].each do |game|
      it "fills the screen with #{game}, also when the phone unfolds or turns" do
        sign_in(user)
        visit("/arcade/#{game}")
        # Phones without full screen for web pages, like all iPhones.
        page.execute_script("Element.prototype.requestFullscreen = undefined")
        find(".arcade-player__fill").click
        expect(page).to have_css(
          ".arcade-player__note",
          text: I18n.t("js.arcade.leave_full_screen_touch"),
        )
        find(".arcade-player__play").click
        expect(page).to have_css(".arcade-player[data-phase='playing']")

        screens.each do |width, height|
          resize_window(width:, height:) do
            try_until_success do
              box = page.evaluate_script(<<~JS)
                (() => {
                  const box = (name) =>
                    document.querySelector(name).getBoundingClientRect();
                  const player = box(".arcade-player");
                  const stage = box(".arcade-player__stage");
                  const others = [
                    ...document.querySelectorAll(
                      ".arcade-player__bar .btn, .arcade-player__touch-button"
                    ),
                  ].map((button) => button.getBoundingClientRect());
                  const inside = ({ left, right, top, bottom }) =>
                    left >= 0 && top >= 0 && right <= innerWidth && bottom <= innerHeight;
                  return {
                    player: [player.left, player.top, player.width, player.height],
                    inside: [stage, ...others].every(inside),
                    apart: others.every(
                      (other) =>
                        other.right <= stage.left ||
                        other.left >= stage.right ||
                        other.bottom <= stage.top ||
                        other.top >= stage.bottom
                    ),
                    fills: Math.max(
                      stage.width / innerWidth,
                      stage.height / innerHeight
                    ),
                  };
                })()
              JS
              expect(box["player"]).to eq([0, 0, width, height])
              expect(box["inside"]).to eq(true)
              expect(box["apart"]).to eq(true)
              expect(box["fills"]).to be > 0.7
            end
          end
        end

        find(".arcade-player__full-screen").click
        expect(page).to have_no_css(".arcade-player.--full-screen")
      end
    end
  end
end
