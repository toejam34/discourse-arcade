# frozen_string_literal: true

class CreateArcadeStageScores < ActiveRecord::Migration[8.0]
  def change
    create_table :arcade_stage_scores do |t|
      t.bigint :play_id, null: false
      t.bigint :user_id, null: false
      t.string :game_key, null: false, limit: 100
      t.integer :stage, null: false
      t.integer :score, null: false
      t.datetime :finished_at, null: false
    end

    add_index :arcade_stage_scores, %i[play_id stage], unique: true
    add_index :arcade_stage_scores, %i[game_key stage score]
    add_index :arcade_stage_scores, :user_id
  end
end
