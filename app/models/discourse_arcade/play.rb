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
      return false if !believable?(score, now)

      # The condition on finished_at means two requests cannot both succeed.
      updated =
        self.class.where(id: id, finished_at: nil).update_all(score: score, finished_at: now)
      reload
      updated == 1
    end

    # Stages are won one after the other, and each of them once in a game.
    def finish_stage(stage, score)
      now = Time.zone.now
      return false if finished_at || !believable?(score, now)
      return false if !Games.find(game_key).stage?(stage)

      done = StageScore.where(play_id: id)
      return false if stage > 1 && !done.exists?(stage: stage - 1)

      result =
        StageScore.insert_all(
          [
            {
              play_id: id,
              user_id: user_id,
              game_key: game_key,
              stage: stage,
              score: score,
              finished_at: now,
            },
          ],
          unique_by: %i[play_id stage],
        )
      result.any?
    end

    private

    def believable?(score, now)
      seconds = now - started_at
      game = Games.find(game_key)

      game.present? && score.between?(0, MAX_SCORE) && seconds <= MAX_DURATION &&
        game.plausible_score?(score, seconds)
    end
  end
end
