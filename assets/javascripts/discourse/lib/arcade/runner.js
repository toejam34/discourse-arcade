const STEP = 1 / 60;
const MAX_CATCH_UP = 0.25;

// Runs one game on a canvas: timing, drawing size, keyboard and touch input.
// Games always advance in steps of 1/60 s, so they play at the same speed on
// every screen.
export default class Runner {
  #keys = {};
  #frame = null;
  #lastTime = null;
  #pending = 0;
  #pressed = new Set();
  #held = new Map();
  #resizeObserver = null;
  #pointer = null;
  #taps = [];
  #down = false;

  // Runs before the forum's own shortcuts, which would otherwise navigate away
  // or scroll the page in the middle of a game.
  #onKeyDown = (event) => {
    if (
      this.#isTyping(event) ||
      event.ctrlKey ||
      event.metaKey ||
      event.altKey
    ) {
      return;
    }

    if (event.code === "KeyP" || event.code === "Escape") {
      this.#claim(event);
      if (!event.repeat) {
        this.setPaused(!this.paused);
      }
      return;
    }

    const action = this.#keys[event.code];
    if (!action || this.paused) {
      return;
    }

    this.#claim(event);
    if (!event.repeat) {
      this.press(action, event.code);
    }
  };

  #onKeyUp = (event) => this.release(event.code);

  #onPointerMove = (event) => (this.#pointer = this.#toField(event));

  #onPointerDown = (event) => {
    if (event.button === 0) {
      event.preventDefault();
      this.#pointer = this.#toField(event);
      this.#taps.push(this.#pointer);
      this.#down = true;
    }
  };

  #onPointerUp = () => (this.#down = false);

  #onAway = () => {
    if (document.hidden || !document.hasFocus()) {
      this.setPaused(true);
    }
  };

  constructor({ canvas, game, onGameOver, onPauseChange, onStageWon }) {
    this.canvas = canvas;
    this.context = canvas.getContext("2d");
    this.game = game;
    this.onGameOver = onGameOver;
    this.onPauseChange = onPauseChange;
    this.onStageWon = onStageWon;
    this.paused = false;
    this.running = false;
    this.#keys = game.constructor.keys;
  }

  start() {
    this.running = true;
    window.addEventListener("keydown", this.#onKeyDown, { capture: true });
    window.addEventListener("keyup", this.#onKeyUp, { capture: true });
    window.addEventListener("blur", this.#onAway);
    document.addEventListener("visibilitychange", this.#onAway);
    if (this.game.constructor.usesPointer) {
      this.canvas.addEventListener("pointermove", this.#onPointerMove);
      this.canvas.addEventListener("pointerdown", this.#onPointerDown);
      window.addEventListener("pointerup", this.#onPointerUp);
      window.addEventListener("pointercancel", this.#onPointerUp);
    }

    this.#resizeObserver = new ResizeObserver(() => this.#resize());
    this.#resizeObserver.observe(this.canvas);
    this.#resize();
    this.#schedule();
  }

  stop() {
    this.running = false;
    cancelAnimationFrame(this.#frame);
    window.removeEventListener("keydown", this.#onKeyDown, { capture: true });
    window.removeEventListener("keyup", this.#onKeyUp, { capture: true });
    window.removeEventListener("blur", this.#onAway);
    document.removeEventListener("visibilitychange", this.#onAway);
    this.canvas.removeEventListener("pointermove", this.#onPointerMove);
    this.canvas.removeEventListener("pointerdown", this.#onPointerDown);
    window.removeEventListener("pointerup", this.#onPointerUp);
    window.removeEventListener("pointercancel", this.#onPointerUp);
    this.#resizeObserver?.disconnect();
  }

  setPaused(paused) {
    if (!this.running || this.paused === paused) {
      return;
    }

    this.paused = paused;
    this.#held.clear();
    this.#pressed.clear();
    this.#pointer = null;
    this.#taps = [];
    this.#down = false;
    this.#lastTime = null;
    this.onPauseChange?.(paused);
    if (paused) {
      // Not when the player went to another window.
      if (!document.hidden && document.hasFocus()) {
        this.game.onPause?.();
        this.#draw();
      }
      cancelAnimationFrame(this.#frame);
    } else {
      this.#schedule();
    }
  }

  // Gives the field another shape in the middle of a game. Returns whether the
  // game can do that.
  resize(size) {
    if (!this.game.resize) {
      return false;
    }
    this.game.resize(size);
    // A finger or the mouse is now somewhere else in the field.
    this.#pointer = null;
    this.#taps = [];
    this.#resize();
    return true;
  }

  // `source` keeps two fingers, or a finger and a key, on one action apart.
  press(action, source = action) {
    if (this.paused) {
      return;
    }
    if (![...this.#held.values()].includes(action)) {
      this.#pressed.add(action);
    }
    this.#held.set(source, action);
  }

  release(source) {
    this.#held.delete(source);
  }

  advance(seconds) {
    this.#pending += Math.min(seconds, MAX_CATCH_UP);

    while (this.#pending >= STEP && this.running) {
      this.#pending -= STEP;
      const held = new Set(this.#held.values());
      // A tap shorter than one step still counts.
      this.#pressed.forEach((action) => held.add(action));
      this.game.step(STEP, {
        held,
        pressed: this.#pressed,
        pointer: this.#pointer,
        taps: this.#taps,
        down: this.#down,
      });
      this.#pressed.clear();
      // Only a pointer that moved is passed on, so keys can aim as well.
      this.#pointer = null;
      this.#taps = [];

      this.game.stagesWon?.splice(0).forEach((won) => this.onStageWon?.(won));
      if (this.game.over) {
        this.#draw();
        this.stop();
        this.onGameOver?.(this.game.score);
      }
    }
  }

  #toField(event) {
    const box = this.canvas.getBoundingClientRect();
    return {
      x: ((event.clientX - box.left) / box.width) * this.game.width,
      y: ((event.clientY - box.top) / box.height) * this.game.height,
    };
  }

  #schedule() {
    this.#frame = requestAnimationFrame((time) => {
      if (!this.running || this.paused) {
        return;
      }
      this.advance((time - (this.#lastTime ?? time)) / 1000);
      this.#lastTime = time;
      if (this.running) {
        this.#draw();
        this.#schedule();
      }
    });
  }

  #resize() {
    const ratio = window.devicePixelRatio || 1;
    const width = Math.round(this.canvas.clientWidth * ratio);
    const height = Math.round(this.canvas.clientHeight * ratio);
    if (this.canvas.width !== width || this.canvas.height !== height) {
      this.canvas.width = width;
      this.canvas.height = height;
    }
    this.#draw();
  }

  #draw() {
    const { width, height } = this.canvas;
    if (!width || !height) {
      return;
    }
    this.context.setTransform(
      width / this.game.width,
      0,
      0,
      height / this.game.height,
      0,
      0
    );
    this.game.draw(this.context);
  }

  #isTyping(event) {
    return !!event.target?.closest?.(
      "input, textarea, select, [contenteditable='true']"
    );
  }

  #claim(event) {
    event.preventDefault();
    event.stopImmediatePropagation();
  }
}
