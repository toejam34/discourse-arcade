# frozen_string_literal: true

describe DiscourseArcade::ArcadeController do
  fab!(:user)
  fab!(:other_user, :user)
  fab!(:admin)

  let(:game) { DiscourseArcade::Games.all.first }

  before do
    SiteSetting.arcade_enabled = true
    Group.refresh_automatic_groups!
  end

  def start_play
    post "/arcade/api/games/#{game.key}/plays.json"
    expect(response.status).to eq(200)
    response.parsed_body["play_id"]
  end

  def add_score(player, score, at: Time.zone.now)
    DiscourseArcade::Play.create!(
      user: player,
      game_key: game.key,
      score: score,
      started_at: at - 5.minutes,
      finished_at: at,
      scored_at: at,
    )
  end

  context "when signed out" do
    it "refuses every game action" do
      play = add_score(user, 100)

      get "/arcade/api/games.json"
      expect(response.status).to eq(403)
      get "/arcade/api/games/#{game.key}.json"
      expect(response.status).to eq(403)
      post "/arcade/api/games/#{game.key}/plays.json"
      expect(response.status).to eq(403)
      put "/arcade/api/plays/#{play.id}.json", params: { score: 5 }
      expect(response.status).to eq(403)
      put "/arcade/api/plays/#{play.id}/stages/1.json", params: { score: 5 }
      expect(response.status).to eq(403)
      get "/arcade/api/games/epochs/stages.json"
      expect(response.status).to eq(403)
      delete "/arcade/api/games/#{game.key}/scores/#{user.id}.json"
      expect(response.status).to eq(403)
      expect(DiscourseArcade::Play.count).to eq(1)
    end
  end

  it "refuses members outside the allowed groups" do
    SiteSetting.arcade_allowed_groups = Group::AUTO_GROUPS[:admins].to_s
    sign_in(user)

    post "/arcade/api/games/#{game.key}/plays.json"

    expect(response.status).to eq(403)
  end

  it "is not available when the arcade is off" do
    SiteSetting.arcade_enabled = false
    sign_in(user)

    get "/arcade/api/games.json"

    expect(response.status).to eq(404)
  end

  context "when signed in" do
    before { sign_in(user) }

    it "gives every registered game a working scoreboard" do
      get "/arcade/api/games.json"
      keys = response.parsed_body["games"].map { |item| item["key"] }
      expect(keys).to eq(DiscourseArcade::Games.all.map(&:key))

      keys.each do |key|
        get "/arcade/api/games/#{key}.json"
        expect(response.status).to eq(200)
        expect(response.parsed_body["scores"]).to eq([])
      end
    end

    it "saves a score and shows it on the scoreboard" do
      freeze_time
      play_id = start_play
      freeze_time(2.minutes.from_now)

      put "/arcade/api/plays/#{play_id}.json", params: { score: 4_200 }
      expect(response.status).to eq(200)
      expect(response.parsed_body["personal_best"]).to eq(true)

      get "/arcade/api/games/#{game.key}.json"
      expect(response.parsed_body["me"]["score"]).to eq(4_200)
      expect(response.parsed_body["scores"].first["user"]["username"]).to eq(user.username)

      get "/arcade/api/games.json"
      listed = response.parsed_body["games"].find { |item| item["key"] == game.key }
      expect(listed["scores"].map { |entry| entry["score"] }).to eq([4_200])
    end

    it "only calls a better score a personal best" do
      add_score(user, 1_000)

      put "/arcade/api/plays/#{start_play}.json", params: { score: 900 }
      expect(response.parsed_body["personal_best"]).to eq(false)
    end

    it "accepts one score for each play" do
      play_id = start_play
      put "/arcade/api/plays/#{play_id}.json", params: { score: 100 }
      put "/arcade/api/plays/#{play_id}.json", params: { score: 200 }

      expect(response.status).to eq(422)
      expect(DiscourseArcade::Play.find(play_id).score).to eq(100)
    end

    it "refuses a score that is too high for the time played" do
      play_id = start_play
      put "/arcade/api/plays/#{play_id}.json", params: { score: 500_000 }

      expect(response.status).to eq(422)
      expect(DiscourseArcade::Play.find(play_id).finished_at).to eq(nil)
    end

    it "refuses scores that are negative, not whole numbers or missing" do
      play_id = start_play
      put "/arcade/api/plays/#{play_id}.json", params: { score: -1 }
      expect(response.status).to eq(422)
      put "/arcade/api/plays/#{play_id}.json", params: { score: "12abc" }
      expect(response.status).to eq(400)
      put "/arcade/api/plays/#{play_id}.json"
      expect(response.status).to eq(400)
    end

    it "refuses a score for someone else's play" do
      play = DiscourseArcade::Play.start!(user: other_user, game: game)

      put "/arcade/api/plays/#{play.id}.json", params: { score: 10 }

      expect(response.status).to eq(404)
      expect(play.reload.score).to eq(nil)
    end

    context "with stages" do
      let(:game) { DiscourseArcade::Games.find("epochs") }

      def win(play_id, stage, score, total = score)
        put "/arcade/api/plays/#{play_id}/stages/#{stage}.json",
            params: {
              score: score,
              total: total,
            }
        response.status
      end

      it "keeps the score of every stage, also when the game is never finished" do
        play_id = start_play
        expect(win(play_id, 1, 700)).to eq(200)
        expect(win(play_id, 2, 900, 1600)).to eq(200)

        get "/arcade/api/games/epochs/stages.json"
        stages = response.parsed_body["stages"]
        expect(stages.size).to eq(28)
        expect(stages.map { |item| item.dig("champion", "score") }.first(3)).to eq([700, 900, nil])

        get "/arcade/api/games/epochs.json", params: { stage: 2 }
        expect(response.parsed_body["stage"]).to eq(2)
        expect(response.parsed_body["me"]["score"]).to eq(900)
        get "/arcade/api/games/epochs.json"
        expect(response.parsed_body["scores"].map { |entry| entry["score"] }).to eq([1600])
      end

      it "replaces the total so far by the final score" do
        play_id = start_play
        win(play_id, 1, 700)
        put "/arcade/api/plays/#{play_id}.json", params: { score: 950 }
        expect(response.parsed_body["personal_best"]).to eq(true)
        expect(DiscourseArcade::Play.find(play_id).score).to eq(950)

        play_id = start_play
        win(play_id, 1, 800)
        put "/arcade/api/plays/#{play_id}.json", params: { score: 800 }
        expect(response.parsed_body["personal_best"]).to eq(false)
      end

      it "refuses a stage without a believable total" do
        play_id = start_play
        expect(win(play_id, 1, 700, 500_000)).to eq(422)
        expect(win(play_id, 1, 700, "1.5")).to eq(400)
        expect(DiscourseArcade::StageScore.count).to eq(0)
        expect(DiscourseArcade::Play.find(play_id).score).to eq(nil)
      end

      it "refuses stages out of order, twice, unknown, or with impossible scores" do
        play_id = start_play
        expect(win(play_id, 4, 100)).to eq(422)
        expect(win(play_id, 1, 500_000)).to eq(422)
        expect(win(play_id, 1, 100)).to eq(200)
        expect(win(play_id, 1, 200)).to eq(422)
        expect(win(play_id, 29, 100)).to eq(400)
        expect(win(play_id, 0, 100)).to eq(400)

        put "/arcade/api/plays/#{play_id}.json", params: { score: 100 }
        expect(win(play_id, 2, 100)).to eq(422)
        expect(DiscourseArcade::StageScore.pluck(:stage, :score)).to eq([[1, 100]])
      end

      it "takes the three islands of an epoch in any order" do
        play_id = start_play
        expect(win(play_id, 3, 100)).to eq(200)
        expect(win(play_id, 1, 100, 200)).to eq(200)
        expect(win(play_id, 4, 100, 300)).to eq(422)
        expect(win(play_id, 2, 100, 300)).to eq(200)
        expect(win(play_id, 4, 100, 400)).to eq(200)
      end

      it "takes the levels of other games one after the other" do
        play =
          DiscourseArcade::Play.start!(user: user, game: DiscourseArcade::Games.find("breakers"))
        expect(win(play.id, 2, 100)).to eq(422)
        expect(win(play.id, 1, 100)).to eq(200)
        expect(win(play.id, 2, 100, 200)).to eq(200)
      end

      it "refuses stages of someone else's play and of games without any" do
        play = DiscourseArcade::Play.start!(user: other_user, game: game)
        expect(win(play.id, 1, 100)).to eq(404)
        rocks = DiscourseArcade::Games.find("rocks")
        play = DiscourseArcade::Play.start!(user: user, game: rocks)
        expect(win(play.id, 1, 100)).to eq(400)
      end
    end

    it "refuses unknown games and periods" do
      post "/arcade/api/games/nope/plays.json"
      expect(response.status).to eq(404)
      get "/arcade/api/games/#{game.key}.json", params: { period: "century" }
      expect(response.status).to eq(400)
    end

    it "limits how quickly games can be started" do
      RateLimiter.enable
      30.times { start_play }
      post "/arcade/api/games/#{game.key}/plays.json"
      expect(response.status).to eq(429)
    end

    it "does not let members remove scores" do
      add_score(other_user, 100)
      delete "/arcade/api/games/#{game.key}/scores/#{other_user.id}.json"
      expect(response.status).to eq(403)
      expect(DiscourseArcade::Play.count).to eq(1)
    end
  end

  it "lets staff remove all of a member's scores for a game, and logs it" do
    add_score(user, 100)
    add_score(user, 200)
    kept = add_score(other_user, 50)
    DiscourseArcade::StageScore.create!(
      play_id: kept.id + 1,
      user: user,
      game_key: game.key,
      stage: 1,
      score: 100,
      finished_at: Time.zone.now,
    )
    sign_in(admin)

    delete "/arcade/api/games/#{game.key}/scores/#{user.id}.json"

    expect(response.status).to eq(200)
    expect(DiscourseArcade::Play.all).to contain_exactly(kept)
    expect(DiscourseArcade::StageScore.count).to eq(0)
    expect(UserHistory.last.custom_type).to eq("arcade_scores_removed")
  end

  it "serves the page itself so that signed-out visitors can be sent to log in" do
    get "/arcade"
    expect(response.status).to eq(200)
    get "/arcade/#{game.key}"
    expect(response.status).to eq(200)
  end
end
