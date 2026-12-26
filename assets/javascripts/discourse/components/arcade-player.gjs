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
import { isPortrait, roomFor, scrollToPlayer } from "../lib/arcade/fit.js";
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
  @tracked size = this.args.game.size({ portrait: isPortrait() });

  sound = new Sound({ muted: this.muted, musicOn: this.musicOn });
  playId = null;
  // Stages are saved one after the other, and before the final score.
  stagesSaved = Promise.resolve();
  stagesToSave = [];

  setupCanvas = modifier((canvas) => {
    this.canvas = canvas;
    this.drawPreview();
  });

  // Keeps the field as large as the window allows, also while that changes.
  fitWindow = modifier((player) => {
    this.player = player;
    const stage = player.querySelector(".arcade-player__stage");
    const fit = () => {
      stage.style.setProperty("--arcade-room", `${roomFor(player, stage)}px`);
    };
    const settle = () => {
      fit();
      if (this.playing || this.paused) {
        scrollToPlayer(player);
      }
    };
    let settling;
    const resized = () => {
      this.chooseSize();
      settle();
      // The forum around it may still switch to another layout.
      clearTimeout(settling);
      settling = setTimeout(settle, SETTLE_AFTER);
    };

    // What is below the field can take up more or fewer lines.
    const observer = new ResizeObserver(fit);
    [...player.children]
      .filter((child) => child !== stage)
      .forEach((child) => observer.observe(child));
    window.addEventListener("resize", resized);
    window.visualViewport?.addEventListener("resize", fit);
    fit();

    return () => {
      observer.disconnect();
      clearTimeout(settling);
      window.removeEventListener("resize", resized);
      window.visualViewport?.removeEventListener("resize", fit);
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

  // Tall or wide. That can't change in the middle of a game.
  chooseSize() {
    const size = this.args.game.size({ portrait: isPortrait() });
    // A new size also draws a new preview, see setupCanvas.
    if (!this.runner?.running && size.width !== this.size.width) {
      this.size = size;
    }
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
    scrollToPlayer(this.player);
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
    this.showText(text, failed);
  }

  showText(text, failed = false) {
    clearTimeout(this.noteTimer);
    this.note = { text, failed };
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
      class={{concat "arcade-player" (if @game.hidesCursor " --no-cursor")}}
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
            >{{this.note.text}}</p>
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
      </div>
    </div>
  </template>
}
