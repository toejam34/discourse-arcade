# frozen_string_literal: true

# name: discourse-arcade
# about: An arcade of browser games for signed-in members, with a scoreboard for every game
# version: 0.17.0
# authors: TurboRenault
# url: https://github.com/toejam34/discourse-arcade
# required_version: 2027.1.0-latest

enabled_site_setting :arcade_enabled

register_asset "stylesheets/arcade.scss"

%w[
  gamepad
  trophy
  volume-high
  volume-xmark
  pause
  play
  rotate-left
  rotate-right
  angles-up
  angles-down
  bolt
  burst
  shuffle
  crown
  forward-step
  music
  expand
  compress
].each { |icon| register_svg_icon icon }

module ::DiscourseArcade
  PLUGIN_NAME = "discourse-arcade"
end

require_relative "lib/discourse_arcade/engine"
require_relative "lib/discourse_arcade/games"
require_relative "lib/discourse_arcade/guardian_extension"

after_initialize do
  reloadable_patch { Guardian.prepend(DiscourseArcade::GuardianExtension) }

  add_to_serializer(:current_user, :can_play_arcade) { scope.can_play_arcade? }

  on(:merging_users) do |source_user, target_user|
    [DiscourseArcade::Play, DiscourseArcade::StageScore].each do |scores|
      scores.where(user_id: source_user.id).update_all(user_id: target_user.id)
    end
  end

  on(:user_destroyed) do |user|
    DiscourseArcade::Play.where(user_id: user.id).delete_all
    DiscourseArcade::StageScore.where(user_id: user.id).delete_all
  end
end
