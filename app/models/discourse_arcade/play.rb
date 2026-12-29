# frozen_string_literal: true

module DiscourseArcade
  # One attempt at a game. It is created when the player presses start and gets
  # its final score, once, when the game ends. In games with stages it already
  # has a score before that: the total so far, saved with every stage.
  class Play < ActiveRecord::Base
    self.table_name = "arcade_plays"

    MAX_SCORE = 2_000_000_000
    MAX_DURATION = 12.hours

    belongs_to :user

    scope :scored, -> { where.not(scored_at: nil) }
    scope :abandoned, -> { where(scored_at: nil).where(started_at: ...MAX_DURATION.ago) }

    def self.start!(user:, game:)
      create!(user: user, game_key: game.key, started_at: Time.zone.now)
    end

    # Returns false if the score is not believable or was already sent.
    def finish(score)
      now = Time.zone.now
      return false if !believable?(score, now)

      # The condition on finished_at means two requests cannot both succeed.
      updated =
        self
          .class
          .where(id: id, finished_at: nil)
          .update_all(score: score, scored_at: now, finished_at: now)
      reload
      updated == 1
    end

    # Stages are won in the order that the game allows, each of them once.
    # The total is what the whole game is worth so far.
    def finish_stage(stage, score, total)
      now = Time.zone.now
      return false if finished_at || !believable?(score, now) || !believable?(total, now)

      game = Games.find(game_key)
      return false if !game.stage?(stage)

      before = game.stages_before(stage)
      return false if StageScore.where(play_id: id, stage: before).count < before.size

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
      return false if result.none?

      self.class.where(id: id, finished_at: nil).update_all(score: total, scored_at: now)
      true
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

# == Schema Information
#
# Table name: arcade_plays
#
#  id          :bigint           not null, primary key
#  finished_at :datetime
#  game_key    :string(100)      not null
#  score       :integer
#  scored_at   :datetime
#  started_at  :datetime         not null
#  user_id     :bigint           not null
#
# Indexes
#
#  index_arcade_plays_on_game_key_and_user_id_and_score  (game_key,user_id,score)
#  index_arcade_plays_on_started_at                      (started_at) WHERE (finished_at IS NULL)
#  index_arcade_plays_on_user_id                         (user_id)
#
