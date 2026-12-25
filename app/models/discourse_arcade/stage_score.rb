# frozen_string_literal: true

module DiscourseArcade
  # What a player scored on one stage of a game, such as an island in Epochs.
  # It counts as soon as the stage is won, however the rest of the game goes.
  class StageScore < ActiveRecord::Base
    self.table_name = "arcade_stage_scores"

    belongs_to :user
  end
end
