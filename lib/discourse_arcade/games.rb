# frozen_string_literal: true

module DiscourseArcade
  # Every game in the arcade is listed here, and a play can only be started for
  # a listed game. Plays are what scoreboards are built from, so a game cannot
  # exist without a scoreboard.
  #
  # The limits stop made-up scores: a score is refused if it is higher than
  #   burst_points + (seconds played * points_per_second)
  # Set them comfortably above what a very good player can manage.
  module Games
    Game =
      Data.define(:key, :points_per_second, :burst_points) do
        def plausible_score?(score, seconds)
          score <= burst_points + (seconds * points_per_second)
        end
      end

    ALL = [
      Game.new(key: "turbo-rocks", points_per_second: 250, burst_points: 2_000),
      Game.new(key: "turbo-defence", points_per_second: 1_000, burst_points: 5_000),
      Game.new(key: "turbo-epochs", points_per_second: 500, burst_points: 10_000),
    ].freeze

    def self.all
      ALL
    end

    def self.find(key)
      ALL.find { |game| game.key == key }
    end
  end
end
