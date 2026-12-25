# frozen_string_literal: true

module DiscourseArcade
  # The best score of each member for one game, or for one stage of it, over one
  # period.
  class Scoreboard
    PERIODS = %w[all month week].freeze
    LIMIT = 20

    Entry = Data.define(:position, :play_id, :score, :finished_at, :user)

    attr_reader :game, :period, :stage

    def initialize(game, period: "all", stage: nil)
      raise ArgumentError, "unknown period" if PERIODS.exclude?(period)
      raise ArgumentError, "unknown stage" if stage && !game.stage?(stage)
      @game = game
      @period = period
      @stage = stage
    end

    def top(limit = LIMIT)
      entries(DB.query(<<~SQL, **sql_params, limit: limit))
        #{ranked_cte}
        SELECT * FROM ranked ORDER BY position LIMIT :limit
      SQL
    end

    def for_user(user)
      entries(DB.query(<<~SQL, **sql_params, user_id: user.id)).first
        #{ranked_cte}
        SELECT * FROM ranked WHERE user_id = :user_id
      SQL
    end

    private

    def since
      case period
      when "month"
        Time.zone.now.beginning_of_month
      when "week"
        Time.zone.now.beginning_of_week
      end
    end

    def sql_params
      { game_key: game.key, stage: stage, since: since, now: Time.zone.now }
    end

    # Whoever reached a score first ranks above others who only equal it.
    def ranked_cte
      time = stage ? "finished_at" : "scored_at"
      <<~SQL
        WITH best AS (
          SELECT DISTINCT ON (plays.user_id)
            plays.#{stage ? "play_id" : "id"} AS play_id, plays.user_id, plays.score,
            plays.#{time} AS finished_at
          FROM #{stage ? StageScore.table_name : Play.table_name} plays
          JOIN users ON users.id = plays.user_id
          WHERE plays.game_key = :game_key
            AND plays.#{time} IS NOT NULL
            AND plays.score > 0
            #{"AND plays.stage = :stage" if stage}
            #{"AND plays.#{time} >= :since" if since}
            AND users.active
            AND (users.suspended_till IS NULL OR users.suspended_till <= :now)
          ORDER BY plays.user_id, plays.score DESC, plays.#{time}, plays.id
        ),
        ranked AS (
          SELECT best.*,
            ROW_NUMBER() OVER (ORDER BY score DESC, finished_at, play_id) AS position
          FROM best
        )
      SQL
    end

    def entries(rows)
      users = User.where(id: rows.map(&:user_id)).index_by(&:id)
      rows.map do |row|
        Entry.new(
          position: row.position,
          play_id: row.play_id,
          score: row.score,
          finished_at: row.finished_at,
          user: users[row.user_id],
        )
      end
    end
  end
end
