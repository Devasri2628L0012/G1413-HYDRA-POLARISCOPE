/**
 * Game state constants.
 */
const GAME_STATES = Object.freeze({
  MENU: "MENU",
  PLAYING: "PLAYING",
  PAUSED: "PAUSED",
  LEVEL_COMPLETE: "LEVEL_COMPLETE",
  GAME_OVER: "GAME_OVER",
  VICTORY: "VICTORY",
});

/**
 * Creates a reusable finite state machine for managing game states.
 *
 * Each registered state definition can provide optional lifecycle hooks:
 *   - onEnter(payload, context)
 *   - onExit(context)
 *   - onUpdate(dt, context)
 *   - onRender(ctx, width, height, context)
 */
function createStateManager(context = {}) {
  const states = new Map();
  const listeners = new Set();
  let currentName = null;
  let currentState = null;

  function register(name, definition) {
    states.set(name, definition || {});
    return api;
  }

  function transition(nextName, payload = {}) {
    if (!states.has(nextName)) {
      throw new Error(`Unknown game state: "${nextName}"`);
    }

    const previousName = currentName;

    if (currentState && typeof currentState.onExit === "function") {
      currentState.onExit(context);
    }

    currentName = nextName;
    currentState = states.get(nextName);

    if (typeof currentState.onEnter === "function") {
      currentState.onEnter(payload, context);
    }

    for (const listener of listeners) {
      listener(currentName, previousName, payload);
    }

    return api;
  }

  function update(dt) {
    if (currentState && typeof currentState.onUpdate === "function") {
      currentState.onUpdate(dt, context);
    }
  }

  function render(ctx, width, height) {
    if (currentState && typeof currentState.onRender === "function") {
      currentState.onRender(ctx, width, height, context);
    }
  }

  function getState() {
    return currentName;
  }

  function is(name) {
    return currentName === name;
  }

  function onChange(listener) {
    listeners.add(listener);
    return () => listeners.delete(listener);
  }

  const api = {
    register,
    transition,
    update,
    render,
    getState,
    is,
    onChange,
  };

  return api;
}
