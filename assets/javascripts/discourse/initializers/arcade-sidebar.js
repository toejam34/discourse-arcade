import { withPluginApi } from "discourse/lib/plugin-api";
import { i18n } from "discourse-i18n";

export default {
  name: "arcade-sidebar",

  initialize(container) {
    const siteSettings = container.lookup("service:site-settings");
    const currentUser = container.lookup("service:current-user");

    if (!siteSettings.arcade_enabled || !currentUser?.can_play_arcade) {
      return;
    }

    withPluginApi((api) => {
      api.addCommunitySectionLink({
        name: "arcade",
        route: "arcade",
        icon: "gamepad",
        text: i18n("arcade.title"),
        title: i18n("arcade.sidebar_title"),
      });
    });
  },
};
