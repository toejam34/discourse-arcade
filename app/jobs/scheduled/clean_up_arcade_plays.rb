# frozen_string_literal: true

module Jobs
  # Games that were started and left before they had any score to keep.
  class CleanUpArcadePlays < ::Jobs::Scheduled
    every 1.day

    def execute(_args)
      DiscourseArcade::Play.abandoned.delete_all
    end
  end
end
