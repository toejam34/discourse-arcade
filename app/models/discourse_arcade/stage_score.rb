# frozen_string_literal: true

module DiscourseArcade
  # What a player scored on one stage of a game, such as an island in Epochs.
  # It counts as soon as the stage is won, however the rest of the game goes.
  class StageScore < ActiveRecord::Base
    self.table_name = "arcade_stage_scores"

    belongs_to :user
  end
end

# == Schema Information
#
# Table name: arcade_stage_scores
#
#  id          :bigint           not null, primary key
#  finished_at :datetime         not null
#  game_key    :string(100)      not null
#  score       :integer          not null
#  stage       :integer          not null
#  play_id     :bigint           not null
#  user_id     :bigint           not null
#
# Indexes
#
#  index_arcade_stage_scores_on_game_key_and_stage_and_score  (game_key,stage,score)
#  index_arcade_stage_scores_on_play_id_and_stage             (play_id,stage) UNIQUE
#  index_arcade_stage_scores_on_user_id                       (user_id)
#
