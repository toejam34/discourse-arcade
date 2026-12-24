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

  #onAway = () => {
    if (document.hidden || !document.hasFocus()) {
      this.setPaused(true);
    }
  };

  constructor({ canvas, game, onGameOver, onPauseChange }) {
    this.canvas = canvas;
    this.context = canvas.getContext("2d");
    this.game = game;
    this.onGameOver = onGameOver;
    this.onPauseChange = onPauseChange;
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
    this.#resizeObserver?.disconnect();
  }

  setPaused(paused) {
    if (!this.running || this.paused === paused) {
      return;
    }

    this.paused = paused;
    this.#held.clear();
    this.#pressed.clear();
    this.#lastTime = null;
    this.onPauseChange?.(paused);
    if (paused) {
      cancelAnimationFrame(this.#frame);
    } else {
      this.#schedule();
    }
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
      this.game.step(STEP, { held, pressed: this.#pressed });
      this.#pressed.clear();

      if (this.game.over) {
        this.#draw();
        this.stop();
        this.onGameOver?.(this.game.score);
      }
    }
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
