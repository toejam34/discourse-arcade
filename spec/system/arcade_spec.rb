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
      game_key: "turbo-rocks",
      score: 1_230,
      started_at: 1.hour.ago,
      finished_at: 50.minutes.ago,
    )
  end

  it "asks signed-out visitors to log in" do
    visit("/arcade/turbo-rocks")
    expect(page).to have_css("#login-account-name")
    expect(page).to have_no_css(".arcade-player")
  end

  it "lets a member open the game, play it and land on the scoreboard" do
    sign_in(user)
    visit("/")
    find(".sidebar-section-link[data-link-name='arcade']").click
    expect(page).to have_css(".arcade-card__champion", text: rival.username)

    find(".arcade-card[data-game='turbo-rocks']").click
    expect(page).to have_css(".arcade-scoreboard__row", text: "1,230")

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
    expect(DiscourseArcade::Play.finished.where(user: user).count).to eq(1)
  end

  it "plays Turbo Defence with the mouse and saves the score" do
    sign_in(user)
    visit("/arcade/turbo-defence")
    find(".arcade-player__play").click
    expect(page).to have_css(".arcade-player[data-phase='playing']")

    find(".arcade-player__stage canvas").click
    find(".arcade-player__music").click
    expect(page).to have_css(".arcade-player__music.--off")
    find(".arcade-player__pause").click
    expect(page).to have_css(".arcade-player[data-phase='paused']")
    find(".arcade-player__resume").click

    # Undefended, the cities last for a few waves.
    expect(page).to have_css(".arcade-player[data-phase='over']", wait: 150)
    expect(DiscourseArcade::Play.finished.where(user: user).count).to eq(1)
  end

  it "lets staff remove a member's scores" do
    sign_in(admin)
    visit("/arcade/turbo-rocks")
    find(".arcade-scoreboard__remove").click
    find(".dialog-footer .btn-danger").click
    expect(page).to have_css(".arcade-scoreboard__empty")
  end
end
