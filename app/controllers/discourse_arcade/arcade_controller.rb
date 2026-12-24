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
      period = params[:period].presence || "all"
      raise Discourse::InvalidParameters.new(:period) if Scoreboard::PERIODS.exclude?(period)

      board = Scoreboard.new(find_game, period: period)
      render json: {
               game: {
                 key: board.game.key,
               },
               period: period,
               scores: board.top.map { |entry| entry_json(entry) },
               me: entry_json(board.for_user(current_user)),
               can_remove_scores: guardian.can_remove_arcade_score?,
             }
    end

    def start
      game = find_game
      RateLimiter.new(current_user, "arcade-start", 30, 1.minute).performed!
      play = Play.start!(user: current_user, game: game)
      render json: { play_id: play.id }
    end

    def finish
      play = Play.find_by(id: params.require(:id).to_i, user_id: current_user.id)
      raise Discourse::NotFound if !play

      score = Integer(params.require(:score).to_s, 10, exception: false)
      raise Discourse::InvalidParameters.new(:score) if !score

      game = Games.find(play.game_key)
      raise Discourse::NotFound if !game
      previous_best = Scoreboard.new(game).for_user(current_user)&.score || 0

      if !play.finish(score)
        return render_json_error(I18n.t("arcade.errors.score_refused"), status: 422)
      end

      render json: { score: score, personal_best: score > previous_best }
    end

    # Clears a member's scores for a game, not just the best one: otherwise the
    # next best score of the same run of cheating would take its place.
    def remove_scores
      raise Discourse::InvalidAccess if !guardian.can_remove_arcade_score?

      game = find_game
      user = User.find_by(id: params.require(:user_id).to_i)
      raise Discourse::NotFound if !user

      count = Play.finished.where(game_key: game.key, user_id: user.id).delete_all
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

    def game_json(game)
      board = Scoreboard.new(game)
      {
        key: game.key,
        champion: entry_json(board.top(1).first),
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
