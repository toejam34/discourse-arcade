# frozen_string_literal: true

class CreateArcadePlays < ActiveRecord::Migration[8.0]
  def change
    create_table :arcade_plays do |t|
      t.bigint :user_id, null: false
      t.string :game_key, null: false, limit: 100
      t.integer :score
      t.datetime :started_at, null: false
      t.datetime :finished_at
    end

    add_index :arcade_plays, %i[game_key user_id score]
    add_index :arcade_plays, :user_id
    add_index :arcade_plays, :started_at, where: "finished_at IS NULL"
  end
end
