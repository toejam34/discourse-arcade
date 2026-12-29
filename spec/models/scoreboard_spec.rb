# frozen_string_literal: true

describe DiscourseArcade::Scoreboard do
  fab!(:first, :user)
  fab!(:second, :user)
  fab!(:third, :user)

  let(:game) { DiscourseArcade::Games.all.first }

  # A Wednesday in the middle of a month.
  before { freeze_time(Time.zone.local(2026, 7, 15, 12)) }

  def add_score(user, score, at: 1.hour.ago)
    DiscourseArcade::Play.create!(
      user: user,
      game_key: game.key,
      score: score,
      started_at: at - 1.hour,
      finished_at: at,
      scored_at: at,
    )
  end

  def standings(period: "all")
    described_class.new(game, period: period).top.map { |e| [e.position, e.user, e.score] }
  end

  it "ranks all scores, also several of one member" do
    add_score(first, 100)
    add_score(first, 300)
    add_score(second, 500)
    add_score(third, 200)

    expect(standings).to eq([[1, second, 500], [2, first, 300], [3, third, 200], [4, first, 100]])
    expect(described_class.new(game).for_user(first)).to have_attributes(position: 2, score: 300)
  end

  it "is a top 10" do
    11.times { |i| add_score(Fabricate(:user), 100 + i) }

    expect(standings.map(&:first)).to eq((1..10).to_a)
    expect(standings.map(&:last)).to eq(110.downto(101).to_a)
  end

  it "moves lower scores down when a member beats one of their own" do
    9.times { |i| add_score(first, 1_000 - i * 100) }
    add_score(second, 50)
    expect(standings.last).to eq([10, second, 50])

    add_score(first, 850)
    expect(standings[2..3]).to eq([[3, first, 850], [4, first, 800]])
    expect(standings.map(&:second)).not_to include(second)
  end

  it "puts whoever reached a score first above others who equal it" do
    add_score(first, 100, at: 1.hour.ago)
    add_score(second, 100, at: 2.hours.ago)

    expect(standings.map(&:second)).to eq([second, first])
  end

  it "limits the week and month boards to their period" do
    add_score(first, 900, at: 2.months.ago)
    add_score(second, 500, at: 10.days.ago)
    add_score(third, 100, at: 1.day.ago)

    expect(standings(period: "week").map(&:second)).to eq([third])
    expect(standings(period: "month").map(&:second)).to eq([second, third])
    expect(standings.map(&:second)).to eq([first, second, third])
  end

  it "leaves out unfinished games, zero scores and suspended members" do
    DiscourseArcade::Play.start!(user: first, game: game)
    add_score(second, 0)
    add_score(third, 100)
    third.update!(suspended_at: 1.day.ago, suspended_till: 1.day.from_now)

    expect(standings).to eq([])
  end

  it "finds the position of a member below the visible scores" do
    add_score(first, 300)
    add_score(second, 200)
    add_score(third, 100)
    board = described_class.new(game)

    expect(board.top(2).map(&:user)).to eq([first, second])
    expect(board.for_user(third).position).to eq(3)
  end
end
