# frozen_string_literal: true

module DiscourseArcade
  module GuardianExtension
    def can_play_arcade?
      SiteSetting.arcade_enabled && authenticated? &&
        @user.in_any_groups?(SiteSetting.arcade_allowed_groups_map)
    end

    def can_remove_arcade_score?
      SiteSetting.arcade_enabled && is_staff?
    end
  end
end
