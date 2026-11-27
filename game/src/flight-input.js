// flight-input.js — keyboard + mouse input for the game.
// One job: turn browser events into a plain input state the physics reads.

export function newInputState() {
  return { left: false, right: false, up: false, down: false, boost: false, brake: false };
}

export function attachInput(state, callbacks) {
  const keys = {};
  function update(e) {
    state.left = !!(keys.ArrowLeft || keys.KeyA);
    state.right = !!(keys.ArrowRight || keys.KeyD);
    state.up = !!(keys.ArrowUp || keys.KeyW);
    state.down = !!(keys.ArrowDown || keys.KeyS);
    state.boost = !!keys.ShiftLeft || !!keys.ShiftRight;
    state.brake = !!keys.Space;
  }
  window.addEventListener('keydown', (e) => {
    if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Space'].includes(e.code)) e.preventDefault();
    if (e.repeat) return;
    keys[e.code] = true;
    update(e);
    if (e.code === 'KeyC' && callbacks.onToggleCamera) callbacks.onToggleCamera();
    if (e.code === 'KeyR' && callbacks.onRestart) callbacks.onRestart();
    if (e.code === 'Enter' && callbacks.onStart) callbacks.onStart();
    if (e.code === 'KeyM' && callbacks.onToggleSound) callbacks.onToggleSound();
  });
  window.addEventListener('keyup', (e) => { keys[e.code] = false; update(e); });
  window.addEventListener('blur', () => {
    for (const k of Object.keys(keys)) keys[k] = false;
    update();
  });
  // Mouse: click the on-screen buttons (camera, sound, restart). Buttons are
  // hit-tested by flight-main against this canvas's button rects.
  window.addEventListener('mousedown', (e) => {
    if (callbacks.onMouseDown) callbacks.onMouseDown(e.clientX, e.clientY);
  });
}

// Shot parameters from the URL: ?shot=1..4&seed=1 loads a fixed game state
// for repeatable screenshots. The game keeps running; it is not a still image.
export function readShotParams() {
  const q = new URLSearchParams(window.location.search);
  const shot = parseInt(q.get('shot') || '0', 10);
  const seed = parseInt(q.get('seed') || '1', 10);
  return { shot: Number.isNaN(shot) ? 0 : shot, seed: Number.isNaN(seed) ? 1 : seed };
}
