import Component from "@glimmer/component";
import { tracked } from "@glimmer/tracking";
import { concat } from "@ember/helper";
import { action } from "@ember/object";
import { service } from "@ember/service";
import { trustHTML } from "@ember/template";
import { modifier } from "ember-modifier";
import { ajax } from "discourse/lib/ajax";
import { extractError, popupAjaxError } from "discourse/lib/ajax-error";
import { eq } from "discourse/truth-helpers";
import DButton from "discourse/ui-kit/d-button";
import dIcon from "discourse/ui-kit/helpers/d-icon";
import { i18n } from "discourse-i18n";
import { formatScore } from "../lib/arcade/format.js";
import { gameControls } from "../lib/arcade/registry.js";
import Runner from "../lib/arcade/runner.js";
import Sound from "../lib/arcade/sound.js";

// How long to wait before trying again to save the score of a stage.
const RETRY_AFTER = [2000, 8000];

const MUTED_KEY = "arcade-muted";
const MUSIC_OFF_KEY = "arcade-music-off";

export default class ArcadePlayer extends Component {
  @service keyValueStore;

  // ready, starting, playing, paused, saving, unsaved or over
  @tracked phase = "ready";
  @tracked score = null;
  @tracked personalBest = false;
  @tracked saveError = null;
  @tracked muted = this.keyValueStore.get(MUTED_KEY) === "true";
  @tracked musicOn = this.keyValueStore.get(MUSIC_OFF_KEY) !== "true";
  size = this.args.game.size({
    portrait: window.innerWidth < 600 && window.innerHeight > window.innerWidth,
  });

  sound = new Sound({ muted: this.muted, musicOn: this.musicOn });
  playId = null;
  // Stages are saved one after the other, and before the final score.
  stagesSaved = Promise.resolve();

  setupCanvas = modifier((canvas) => {
    this.canvas = canvas;
    this.drawPreview();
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

  get touchSides() {
    return ["left", "right"].map((side) => ({
      side,
      controls: this.args.game.touch.filter((item) => item.side === side),
    }));
  }

  drawPreview() {
    const context = this.canvas.getContext("2d");
    this.canvas.width = this.size.width;
    this.canvas.height = this.size.height;
    new this.args.game(this.size).draw(context);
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
    this.sound.playSong(this.args.game.music ?? null);
    this.runner.start();
  }

  @action
  pauseChanged(paused) {
    this.phase = paused ? "paused" : "playing";
    this.sound.playSong(paused ? null : (this.args.game.music ?? null));
  }

  // The game goes on in the meantime.
  @action
  stageWon({ stage, score }) {
    const { playId } = this;
    this.stagesSaved = this.stagesSaved.then(() =>
      this.saveStage(playId, stage, score)
    );
  }

  async saveStage(playId, stage, score) {
    for (const wait of [...RETRY_AFTER, null]) {
      try {
        await ajax(`/arcade/api/plays/${playId}/stages/${stage}.json`, {
          type: "PUT",
          data: { score },
        });
        if (!this.isDestroying) {
          this.args.onScoreSaved?.();
        }
        return;
      } catch (error) {
        const refused = error.jqXHR?.status >= 400 && error.jqXHR.status < 500;
        if (wait === null || refused) {
          return;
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
    await this.stagesSaved;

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

  <template>
    <div
      class={{concat "arcade-player" (if @game.hidesCursor " --no-cursor")}}
      data-phase={{this.phase}}
      style={{this.aspect}}
    >
      <div class="arcade-player__stage">
        <canvas
          aria-label={{i18n "arcade.canvas_label"}}
          role="img"
          {{this.setupCanvas}}
        ></canvas>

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
        {{/if}}
        <DButton
          class="btn-flat arcade-player__sound"
          @action={{this.toggleSound}}
          @icon={{if this.muted "volume-xmark" "volume-high"}}
          @title={{if this.muted "arcade.sound_on" "arcade.sound_off"}}
        />
      </div>
    </div>
  </template>
}
