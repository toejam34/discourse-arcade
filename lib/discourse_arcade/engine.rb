# frozen_string_literal: true

module ::DiscourseArcade
  class Engine < ::Rails::Engine
    engine_name PLUGIN_NAME
    isolate_namespace DiscourseArcade
    config.autoload_paths << File.join(config.root, "lib")
  end
end
