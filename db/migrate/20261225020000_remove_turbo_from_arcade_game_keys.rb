# frozen_string_literal: true

class RemoveTurboFromArcadeGameKeys < ActiveRecord::Migration[8.0]
  def up
    execute <<~SQL
      UPDATE arcade_plays
      SET game_key = substr(game_key, 7)
      WHERE game_key IN ('turbo-rocks', 'turbo-defence', 'turbo-epochs')
    SQL
  end

  def down
    execute <<~SQL
      UPDATE arcade_plays
      SET game_key = 'turbo-' || game_key
      WHERE game_key IN ('rocks', 'defence', 'epochs')
    SQL
  end
end
