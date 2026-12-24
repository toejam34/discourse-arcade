# frozen_string_literal: true

module Jobs
  # Games that were started but never finished have no score to keep.
  class CleanUpArcadePlays < ::Jobs::Scheduled
    every 1.day

    def execute(_args)
      DiscourseArcade::Play.abandoned.delete_all
    end
  end
end
