# frozen_string_literal: true

class AddScoredAtToArcadePlays < ActiveRecord::Migration[8.0]
  def up
    add_column :arcade_plays, :scored_at, :datetime
    execute "UPDATE arcade_plays SET scored_at = finished_at WHERE finished_at IS NOT NULL"
  end

  def down
    remove_column :arcade_plays, :scored_at
  end
end
