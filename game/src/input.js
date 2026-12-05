// PETA BINTANG v2 — input.js
// One job: read the keyboard and the mouse, and hand the game a clean
// input state each frame. No game logic here.

/**
 * Attach keyboard + mouse listeners to `element` (the canvas) and return
 * a live input object. `toWorld` converts a screen point to world
 * coordinates (the camera does that); `onAction` gets named actions
 * ('start', 'restart', 'pause', 'mute') so main.js can react.
 */
export function makeInput(element, toWorld, onAction) {
  const keys = new Set();
  const input = {
    keys,
    click: null, // a world-space {x, y} nav target, consumed by the world
    mouse: { x: 0, y: 0 },
  };

  const KEY_ACTIONS = {
    Enter: 'start',
    KeyR: 'restart',
    KeyP: 'pause',
    KeyM: 'mute',
  };

  function keyName(event) {
    return event.code;
  }

  element.addEventListener('keydown', (event) => {
    const code = keyName(event);
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(code)) {
      event.preventDefault();
    }
    if (KEY_ACTIONS[code] && !event.repeat) onAction(KEY_ACTIONS[code]);
    keys.add(code);
  });
  element.addEventListener('keyup', (event) => {
    keys.delete(keyName(event));
  });
  element.addEventListener('blur', () => keys.clear());
  // The canvas is focusable (tabindex); keep it focused so keys land here.
  element.addEventListener('mousedown', (event) => {
    element.focus();
    const rect = element.getBoundingClientRect();
    input.mouse = { x: event.clientX - rect.left, y: event.clientY - rect.top };
    const world = toWorld(input.mouse.x, input.mouse.y);
    if (world) input.click = world;
  });
  element.addEventListener('mousemove', (event) => {
    const rect = element.getBoundingClientRect();
    input.mouse = { x: event.clientX - rect.left, y: event.clientY - rect.top };
  });

  return input;
}

/** Thrust direction from the held keys: {tx, ty}, each -1, 0 or 1. */
export function thrustFromKeys(keys) {
  const left = keys.has('KeyA') || keys.has('ArrowLeft');
  const right = keys.has('KeyD') || keys.has('ArrowRight');
  const up = keys.has('KeyW') || keys.has('ArrowUp');
  const down = keys.has('KeyS') || keys.has('ArrowDown');
  return {
    tx: (right ? 1 : 0) - (left ? 1 : 0),
    ty: (down ? 1 : 0) - (up ? 1 : 0),
  };
}

/** True while the scan key is held. */
export function scanHeld(keys) {
  return keys.has('Space') || keys.has('KeyE');
}
