import Component from "@glimmer/component";
import { tracked } from "@glimmer/tracking";
import { concat } from "@ember/helper";
import { action } from "@ember/object";
import { schedule } from "@ember/runloop";
import { service } from "@ember/service";
import { trustHTML } from "@ember/template";
import { modifier } from "ember-modifier";
import { ajax } from "discourse/lib/ajax";
import { extractError, popupAjaxError } from "discourse/lib/ajax-error";
import { eq } from "discourse/truth-helpers";
import DButton from "discourse/ui-kit/d-button";
import dIcon from "discourse/ui-kit/helpers/d-icon";
import { i18n } from "discourse-i18n";
import {
  fullScreenRoom,
  roomFor,
  scrollToPlayer,
  sizeFor,
  undoZoom,
} from "../lib/arcade/fit.js";
import { formatScore } from "../lib/arcade/format.js";
import { gameControls, stageName } from "../lib/arcade/registry.js";
import Runner from "../lib/arcade/runner.js";
import Sound from "../lib/arcade/sound.js";

// How long to wait before trying again to save the score of a stage.
const RETRY_AFTER = [2000, 8000];

// How long the note about a saved stage stays.
const NOTE_FOR = 6000;

// How long after a change of the window everything is in its place.
const SETTLE_AFTER = 250;

const MUTED_KEY = "arcade-muted";
const MUSIC_OFF_KEY = "arcade-music-off";

export default class ArcadePlayer extends Component {
  @service keyValueStore;

  // ready, starting, playing, paused, saving, unsaved or over
  @tracked phase = "ready";
  @tracked score = null;
  @tracked personalBest = false;
  @tracked saveError = null;
  // Whether the score of the last stage was saved: { text, failed }
  @tracked note = null;
  @tracked muted = this.keyValueStore.get(MUTED_KEY) === "true";
  @tracked musicOn = this.keyValueStore.get(MUSIC_OFF_KEY) !== "true";
  @tracked size = sizeFor(this.args.game);
  // How the game fills the screen. "screen" is real full screen. "window" fills
  // the browser window, for browsers without it, like all those on iPhones.
  @tracked fullScreen = null;

  sound = new Sound({ muted: this.muted, musicOn: this.musicOn });
  playId = null;
  // Stages are saved one after the other, and before the final score.
  stagesSaved = Promise.resolve();
  stagesToSave = [];

  setupCanvas = modifier((canvas) => {
    this.canvas = canvas;
    this.drawPreview(this.size);
  });

  // Keeps the field as large as the window allows, also while that changes.
  fitWindow = modifier((player) => {
    this.player = player;
    const stage = player.querySelector(".arcade-player__stage");
    const fit = () => {
      undoZoom(!!this.fullScreen);
      const height = this.fullScreen
        ? fullScreenRoom(player, stage).height
        : roomFor(player, stage);
      stage.style.setProperty("--arcade-room", `${height}px`);
    };
    const settle = () => {
      fit();
      if (!this.fullScreen && (this.playing || this.paused)) {
        scrollToPlayer(player);
      }
    };
    let settling;
    const resized = () => {
      settle();
      // The forum around it may still switch to another layout, and a phone that
      // unfolds goes through sizes that don't last.
      clearTimeout(settling);
      settling = setTimeout(() => {
        this.chooseSize();
        settle();
      }, SETTLE_AFTER);
    };
    this.refit = () => {
      this.chooseSize();
      settle();
    };

    // What is below the field can take up more or fewer lines.
    const observer = new ResizeObserver(fit);
    [...player.children]
      .filter((child) => child !== stage)
      .forEach((child) => observer.observe(child));
    window.addEventListener("resize", resized);
    window.addEventListener("keydown", this.leaveOnEscape, { capture: true });
    document.addEventListener("fullscreenchange", this.fullScreenChanged);
    window.visualViewport?.addEventListener("resize", fit);
    window.visualViewport?.addEventListener("scroll", fit);
    fit();

    return () => {
      observer.disconnect();
      clearTimeout(settling);
      window.removeEventListener("resize", resized);
      window.removeEventListener("keydown", this.leaveOnEscape, {
        capture: true,
      });
      document.removeEventListener("fullscreenchange", this.fullScreenChanged);
      document.documentElement.classList.remove("arcade-full-screen");
      undoZoom(false);
      window.visualViewport?.removeEventListener("resize", fit);
      window.visualViewport?.removeEventListener("scroll", fit);
    };
  });

  // A button that acts for as long as a finger is on it.
  holdable = modifier((element, [name]) => {
    const press = (event) => {
      event.preventDefault();
      element.setPointerCapture(event.pointerId);
      this.runner?.press(name, event.pointerId);
    };
    const release = (event) => this.runner?.release(event.pointerId);
    const ignore = (event) => event.preventDefault();

    element.addEventListener("pointerdown", press);
    element.addEventListener("pointerup", release);
    element.addEventListener("pointercancel", release);
    element.addEventListener("contextmenu", ignore);

    return () => {
      element.removeEventListener("pointerdown", press);
      element.removeEventListener("pointerup", release);
      element.removeEventListener("pointercancel", release);
      element.removeEventListener("contextmenu", ignore);
    };
  });

  willDestroy() {
    super.willDestroy(...arguments);
    clearTimeout(this.noteTimer);
    this.runner?.stop();
    this.sound.destroy();
  }

  get aspect() {
    const { width, height } = this.size;
    return trustHTML(`--arcade-width: ${width}; --arcade-height: ${height}`);
  }

  get hasScore() {
    return this.score !== null;
  }

  get hasTouchControls() {
    return this.args.game.touch.length > 0;
  }

  get playing() {
    return this.phase === "playing";
  }

  get paused() {
    return this.phase === "paused";
  }

  get canSkipTrack() {
    return this.playing && this.musicOn && !this.muted;
  }

  get touchSides() {
    return ["left", "right"].map((side) => ({
      side,
      controls: this.args.game.touch.filter((item) => item.side === side),
    }));
  }

  // Tall or wide. In the middle of a game only some games can change that.
  chooseSize() {
    const size = sizeFor(this.args.game, this.fullScreen && this.size);
    if (size.width === this.size.width) {
      return;
    }
    if (this.runner?.running) {
      if (!this.runner.resize(size)) {
        return;
      }
      // Time to find everything again.
      this.runner.setPaused(true);
    }
    // This also draws a new preview, see setupCanvas.
    this.size = size;
  }

  drawPreview(size) {
    if (this.runner?.running) {
      return;
    }
    const context = this.canvas.getContext("2d");
    this.canvas.width = size.width;
    this.canvas.height = size.height;
    new this.args.game(size).draw(context);
  }

  @action
  async toggleFullScreen() {
    if (this.fullScreen === "screen") {
      this.leaving = true;
      document.exitFullscreen();
    } else if (this.fullScreen) {
      this.setFullScreen(null);
    } else {
      try {
        await this.player.requestFullscreen({ navigationUI: "hide" });
      } catch {
        // Not possible here, or not allowed.
        this.fillWindow();
      }
    }
  }

  // Popovers are above everything else, wherever they are in the page.
  fillWindow() {
    if (this.isDestroying) {
      return;
    }
    this.player.popover = "manual";
    this.player.showPopover?.();
    this.setFullScreen("window");
  }

  // Also when it was the browser that ended it.
  @action
  fullScreenChanged() {
    if (document.fullscreenElement === this.player) {
      this.setFullScreen("screen");
    } else if (this.fullScreen === "screen") {
      if (!this.leaving) {
        this.runner?.setPaused(true);
      }
      this.setFullScreen(null);
    }
  }

  @action
  leaveOnEscape(event) {
    if (event.key === "Escape" && this.fullScreen === "window") {
      event.preventDefault();
      event.stopImmediatePropagation();
      this.setFullScreen(null);
    }
  }

  setFullScreen(fullScreen) {
    this.leaving = false;
    this.fullScreen = fullScreen;
    document.documentElement.classList.toggle(
      "arcade-full-screen",
      !!fullScreen
    );
    if (fullScreen) {
      const touch = window.matchMedia("(pointer: coarse)").matches;
      this.showText(
        i18n(`arcade.leave_full_screen_${touch ? "touch" : "keys"}`),
        { icon: "compress" }
      );
    } else {
      this.player.removeAttribute("popover");
      if (this.note?.icon) {
        this.note = null;
      }
    }
    // Once everything is where it belongs in the new layout.
    schedule("afterRender", () => this.isDestroying || this.refit());
  }

  @action
  async play() {
    if (this.phase === "starting") {
      return;
    }

    // Must happen inside the click for the browser to allow sound.
    this.sound.unlock();
    this.phase = "starting";

    try {
      const { play_id } = await ajax(
        `/arcade/api/games/${this.args.gameKey}/plays.json`,
        { type: "POST" }
      );
      this.playId = play_id;
    } catch (error) {
      if (!this.isDestroying) {
        this.phase = "ready";
        // The message would be behind the game.
        if (this.fullScreen) {
          await this.toggleFullScreen();
        }
        popupAjaxError(error);
      }
      return;
    }

    if (this.isDestroying) {
      return;
    }

    this.score = null;
    this.saveError = null;
    this.personalBest = false;
    this.runner = new Runner({
      canvas: this.canvas,
      game: new this.args.game({ ...this.size, sound: this.sound }),
      onGameOver: this.finished,
      onPauseChange: this.pauseChanged,
      onStageWon: this.stageWon,
    });
    this.phase = "playing";
    if (!this.fullScreen) {
      scrollToPlayer(this.player);
    }
    this.sound.playSong(this.args.game.music ?? null, { anew: true });
    this.runner.start();
  }

  @action
  pauseChanged(paused) {
    this.phase = paused ? "paused" : "playing";
    this.sound.playSong(paused ? null : (this.args.game.music ?? null));
  }

  // The game goes on in the meantime.
  @action
  stageWon(won) {
    this.stagesToSave.push({ ...won, playId: this.playId });
    this.saveStages();
  }

  // The server takes stages in order, so one that could not be sent is tried
  // again before the next one.
  saveStages() {
    this.stagesSaved = this.stagesSaved.then(async () => {
      while (this.stagesToSave.length) {
        if (!(await this.saveStage(this.stagesToSave[0]))) {
          return;
        }
        this.stagesToSave.shift();
      }
    });
    return this.stagesSaved;
  }

  showNote(key, { stage, score }, failed = false) {
    if (this.isDestroying) {
      return;
    }
    const text = i18n(`arcade.${key}`, {
      stage: stageName(this.args.gameKey, stage),
      score: formatScore(score),
    });
    this.showText(text, { failed });
  }

  showText(text, { failed = false, icon = null } = {}) {
    clearTimeout(this.noteTimer);
    this.note = { text, failed, icon };
    this.noteTimer = setTimeout(() => (this.note = null), NOTE_FOR);
  }

  // Returns whether the server has answered, be it with a yes or a no.
  async saveStage(won) {
    const { playId, stage, score, total } = won;
    for (const wait of [...RETRY_AFTER, null]) {
      try {
        await ajax(`/arcade/api/plays/${playId}/stages/${stage}.json`, {
          type: "PUT",
          data: { score, total },
        });
        this.showNote("stage_saved", won);
        if (!this.isDestroying) {
          this.args.onScoreSaved?.();
        }
        return true;
      } catch (error) {
        const refused = error.jqXHR?.status >= 400 && error.jqXHR.status < 500;
        if (wait === null || refused) {
          this.showNote("stage_not_saved", won, true);
          return refused;
        }
        await new Promise((resolve) => setTimeout(resolve, wait));
      }
    }
  }

  @action
  finished(score) {
    this.sound.playSong(null);
    this.score = score;
    return this.save();
  }

  @action
  async save() {
    this.phase = "saving";
    this.saveError = null;
    await this.saveStages();

    try {
      const { personal_best } = await ajax(
        `/arcade/api/plays/${this.playId}.json`,
        { type: "PUT", data: { score: this.score } }
      );
      if (this.isDestroying) {
        return;
      }
      this.personalBest = personal_best;
      this.phase = "over";
      this.args.onScoreSaved?.();
    } catch (error) {
      if (!this.isDestroying) {
        this.saveError = extractError(error);
        this.phase = "unsaved";
      }
    }
  }

  @action
  resume() {
    this.sound.unlock();
    this.runner.setPaused(false);
  }

  @action
  pause() {
    this.runner.setPaused(true);
  }

  @action
  toggleSound() {
    this.muted = !this.muted;
    this.keyValueStore.set({ key: MUTED_KEY, value: this.muted });
    this.sound.setMuted(this.muted);
  }

  @action
  toggleMusic() {
    this.musicOn = !this.musicOn;
    this.keyValueStore.set({ key: MUSIC_OFF_KEY, value: !this.musicOn });
    this.sound.setMusicOn(this.musicOn);
  }

  // Says what is playing now.
  @action
  nextTrack() {
    this.sound.nextTrack();
    const { trackName } = this.sound;
    if (trackName) {
      this.showText(i18n("arcade.now_playing", { track: trackName }));
    }
  }

  <template>
    <div
      class={{concat
        "arcade-player"
        (if @game.hidesCursor " --no-cursor")
        (if this.fullScreen " --full-screen")
      }}
      data-phase={{this.phase}}
      style={{this.aspect}}
      {{this.fitWindow}}
    >
      <div class="arcade-player__stage">
        <canvas
          aria-label={{i18n "arcade.canvas_label"}}
          role="img"
          {{this.setupCanvas}}
        ></canvas>

        <div aria-live="polite" class="arcade-player__notes">
          {{#if this.note}}
            <p
              class={{concat
                "arcade-player__note"
                (if this.note.failed " --failed")
              }}
            >
              {{this.note.text}}
              {{#if this.note.icon}}{{dIcon this.note.icon}}{{/if}}
            </p>
          {{/if}}
        </div>

        {{#unless this.playing}}
          <div aria-live="polite" class="arcade-player__overlay">
            {{#if this.paused}}
              <h2>{{i18n "arcade.paused"}}</h2>
              <DButton
                class="btn-primary arcade-player__resume"
                @action={{this.resume}}
                @icon="play"
                @label="arcade.resume"
              />
            {{else}}
              {{#if this.hasScore}}
                <h2>{{i18n "arcade.game_over"}}</h2>
                <p class="arcade-player__score">{{formatScore this.score}}</p>
              {{/if}}

              {{#if this.personalBest}}
                <p class="arcade-player__best">
                  {{dIcon "trophy"}}
                  {{i18n "arcade.personal_best"}}
                </p>
              {{/if}}

              {{#if this.saveError}}
                <p class="arcade-player__error">{{this.saveError}}</p>
                <DButton
                  class="btn-default arcade-player__retry"
                  @action={{this.save}}
                  @label="arcade.try_saving_again"
                />
              {{/if}}

              {{#if (eq this.phase "saving")}}
                <p>{{i18n "arcade.saving"}}</p>
              {{else}}
                <DButton
                  class="btn-primary arcade-player__play"
                  @action={{this.play}}
                  @icon="play"
                  @isLoading={{eq this.phase "starting"}}
                  @label={{if this.playId "arcade.play_again" "arcade.play"}}
                />
              {{/if}}
            {{/if}}

            {{#unless this.fullScreen}}
              <DButton
                class="btn-default arcade-player__fill"
                @action={{this.toggleFullScreen}}
                @icon="expand"
                @label="arcade.full_screen"
              />
            {{/unless}}
          </div>
        {{/unless}}
      </div>

      {{#if this.hasTouchControls}}
        <div class="arcade-player__touch">
          {{#each this.touchSides key="side" as |group|}}
            <div class="arcade-player__touch-side">
              {{#each group.controls key="action" as |control|}}
                <button
                  aria-label={{i18n (concat "arcade.actions." control.action)}}
                  class="btn btn-default arcade-player__touch-button"
                  data-action={{control.action}}
                  type="button"
                  {{this.holdable control.action}}
                >{{dIcon control.icon}}</button>
              {{/each}}
            </div>
          {{/each}}
        </div>
      {{/if}}

      <div class="arcade-player__bar">
        <p class="arcade-player__controls">{{gameControls @gameKey}}</p>
        {{#if this.playing}}
          <DButton
            class="btn-flat arcade-player__pause"
            @action={{this.pause}}
            @icon="pause"
            @title="arcade.pause"
          />
        {{/if}}
        {{#if @game.music}}
          <DButton
            class={{concat
              "btn-flat arcade-player__music"
              (unless this.musicOn " --off")
            }}
            @action={{this.toggleMusic}}
            @icon="music"
            @title={{if this.musicOn "arcade.music_off" "arcade.music_on"}}
          />
          {{#if this.canSkipTrack}}
            <DButton
              class="btn-flat arcade-player__next-track"
              @action={{this.nextTrack}}
              @icon="forward-step"
              @title="arcade.next_track"
            />
          {{/if}}
        {{/if}}
        <DButton
          class="btn-flat arcade-player__sound"
          @action={{this.toggleSound}}
          @icon={{if this.muted "volume-xmark" "volume-high"}}
          @title={{if this.muted "arcade.sound_on" "arcade.sound_off"}}
        />
        <DButton
          class="btn-flat arcade-player__full-screen"
          @action={{this.toggleFullScreen}}
          @icon={{if this.fullScreen "compress" "expand"}}
          @title={{if
            this.fullScreen
            "arcade.leave_full_screen"
            "arcade.full_screen"
          }}
        />
      </div>
    </div>
  </template>
}
