# frozen_string_literal: true

module DiscourseArcade
  # One attempt at a game. It is created when the player presses start and gets
  # its score, once, when the game ends.
  class Play < ActiveRecord::Base
    self.table_name = "arcade_plays"

    MAX_SCORE = 2_000_000_000
    MAX_DURATION = 12.hours

    belongs_to :user

    scope :finished, -> { where.not(finished_at: nil) }
    scope :abandoned, -> { where(finished_at: nil).where(started_at: ...MAX_DURATION.ago) }

    def self.start!(user:, game:)
      create!(user: user, game_key: game.key, started_at: Time.zone.now)
    end

    # Returns false if the score is not believable or was already sent.
    def finish(score)
      now = Time.zone.now
      seconds = now - started_at
      game = Games.find(game_key)

      return false if !game || !score.between?(0, MAX_SCORE)
      return false if seconds > MAX_DURATION || !game.plausible_score?(score, seconds)

      # The condition on finished_at means two requests cannot both succeed.
      updated =
        self.class.where(id: id, finished_at: nil).update_all(score: score, finished_at: now)
      reload
      updated == 1
    end
  end
end
