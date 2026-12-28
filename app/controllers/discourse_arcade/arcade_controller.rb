# frozen_string_literal: true

module DiscourseArcade
  class ArcadeController < ::ApplicationController
    requires_plugin PLUGIN_NAME

    # The page itself is served to everyone so that a signed-out visitor who
    # follows a link is asked to log in. All data and actions need a member.
    before_action :ensure_can_play, except: :page
    skip_before_action :check_xhr, only: :page

    def page
      render "default/empty"
    end

    def index
      render json: { games: Games.all.map { |game| game_json(game) } }
    end

    def show
      game = find_game
      period = find_period
      stage = find_stage(game) if params[:stage].present?

      board = Scoreboard.new(game, period: period, stage: stage)
      render json: {
               game: {
                 key: game.key,
                 stages: game.stages,
               },
               period: period,
               stage: stage,
               scores: board.top.map { |entry| entry_json(entry) },
               me: entry_json(board.for_user(current_user)),
               can_remove_scores: guardian.can_remove_arcade_score?,
             }
    end

    # Who is the best on each island or level.
    def stages
      game = find_game
      period = find_period
      champions =
        (1..game.stages).map do |stage|
          board = Scoreboard.new(game, period: period, stage: stage)
          { stage: stage, champion: entry_json(board.top(1).first) }
        end
      render json: {
               game: {
                 key: game.key,
                 stages: game.stages,
               },
               period: period,
               stages: champions,
             }
    end

    def start
      game = find_game
      RateLimiter.new(current_user, "arcade-start", 30, 1.minute).performed!
      play = Play.start!(user: current_user, game: game)
      render json: { play_id: play.id }
    end

    def finish
      play = find_play
      score = find_score

      game = Games.find(play.game_key)
      raise Discourse::NotFound if !game
      # This game may already be on the scoreboard, with the total of its stages.
      others =
        Play.scored.where(game_key: game.key, user_id: current_user.id).where.not(id: play.id)
      previous_best = others.maximum(:score) || 0

      if !play.finish(score)
        return render_json_error(I18n.t("arcade.errors.score_refused"), status: 422)
      end

      render json: { score: score, personal_best: score > previous_best }
    end

    def finish_stage
      play = find_play
      stage = find_stage(Games.find(play.game_key) || raise(Discourse::NotFound))
      if !play.finish_stage(stage, find_score, find_score(:total))
        return render_json_error(I18n.t("arcade.errors.score_refused"), status: 422)
      end
      render json: success_json
    end

    # Clears a member's scores for a game, not just the best one: otherwise the
    # next best score of the same run of cheating would take its place.
    def remove_scores
      raise Discourse::InvalidAccess if !guardian.can_remove_arcade_score?

      game = find_game
      user = User.find_by(id: params.require(:user_id).to_i)
      raise Discourse::NotFound if !user

      count = Play.scored.where(game_key: game.key, user_id: user.id).delete_all
      count += StageScore.where(game_key: game.key, user_id: user.id).delete_all
      StaffActionLogger.new(current_user).log_custom(
        "arcade_scores_removed",
        game: game.key,
        username: user.username,
        target_user_id: user.id,
        scores_removed: count,
      )
      render json: success_json
    end

    private

    def ensure_can_play
      ensure_logged_in
      raise Discourse::InvalidAccess if !guardian.can_play_arcade?
    end

    def find_game
      Games.find(params[:key]) || raise(Discourse::NotFound)
    end

    def find_play
      Play.find_by(id: params.require(:id).to_i, user_id: current_user.id) ||
        raise(Discourse::NotFound)
    end

    def find_score(name = :score)
      Integer(params.require(name).to_s, 10, exception: false) ||
        raise(Discourse::InvalidParameters.new(name))
    end

    def find_period
      period = params[:period].presence || "all"
      raise Discourse::InvalidParameters.new(:period) if Scoreboard::PERIODS.exclude?(period)
      period
    end

    def find_stage(game)
      stage = Integer(params.require(:stage).to_s, 10, exception: false)
      raise Discourse::InvalidParameters.new(:stage) if !stage || !game.stage?(stage)
      stage
    end

    def game_json(game)
      board = Scoreboard.new(game)
      {
        key: game.key,
        scores: board.top.map { |entry| entry_json(entry) },
        me: entry_json(board.for_user(current_user)),
      }
    end

    def entry_json(entry)
      return if !entry

      {
        position: entry.position,
        score: entry.score,
        finished_at: entry.finished_at,
        user: BasicUserSerializer.new(entry.user, scope: guardian, root: false).as_json,
      }
    end
  end
end
