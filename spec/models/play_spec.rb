# frozen_string_literal: true

describe DiscourseArcade::Play do
  fab!(:user)
  fab!(:admin)

  let(:game) { DiscourseArcade::Games.all.first }

  before { SiteSetting.arcade_enabled = true }

  it "is deleted with its member" do
    play = described_class.start!(user: user, game: game)
    UserDestroyer.new(admin).destroy(user)
    expect(described_class.exists?(play.id)).to eq(false)
  end

  it "moves to the remaining member when accounts are merged" do
    target = Fabricate(:user)
    play = described_class.start!(user: user, game: game)
    UserMerger.new(user, target, admin).merge!
    expect(play.reload.user_id).to eq(target.id)
  end

  it "cleans up old games that were never finished" do
    old = described_class.create!(user: user, game_key: game.key, started_at: 2.days.ago)
    recent = described_class.start!(user: user, game: game)
    finished =
      described_class.create!(
        user: user,
        game_key: game.key,
        started_at: 2.days.ago,
        finished_at: 2.days.ago,
        scored_at: 2.days.ago,
        score: 5,
      )

    left_after_a_stage =
      described_class.create!(
        user: user,
        game_key: game.key,
        started_at: 2.days.ago,
        scored_at: 2.days.ago,
        score: 3,
      )

    Jobs::CleanUpArcadePlays.new.execute({})

    expect(described_class.all).to contain_exactly(recent, finished, left_after_a_stage)
    expect(described_class.exists?(old.id)).to eq(false)
  end
end
