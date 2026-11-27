// flight-main.js — the game loop and state machine.
// One job: wire input, physics, rendering, HUD and audio together, and run
// the animation loop. No game logic lives here beyond phase transitions.

import { VIEW } from './flight-config.js';
import { newPlaneState, stepPlane } from './flight-physics.js';
import { newInputState, attachInput, readShotParams } from './flight-input.js';
import { renderWorld } from './flight-render.js';
import { drawHUD, drawTitle, drawEnd } from './flight-hud.js';
import { applyShot } from './flight-shots.js';
import { newAudio, unlockAudio, setEngineHum, playRingChime, playMailChime, playAlarm, playThud } from './flight-audio.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const statusEl = document.getElementById('status');

function fitCanvas() {
  canvas.width = VIEW.width;
  canvas.height = VIEW.height;
}
fitCanvas();

const params = readShotParams();
let state = newPlaneState();
if (params.shot >= 1 && params.shot <= 4) {
  applyShot(state, params.shot);
}
const input = newInputState();
const audio = newAudio();
let buttons = [];
let soundOn = true;
let lastRings = state.ringsCollected;
let lastMail = state.mailDelivered;
let lastPhase = state.phase;
let lowFuelBeeped = false;

attachInput(input, {
  onToggleCamera: () => {
    state.cameraMode = state.cameraMode === 'chase' ? 'cockpit' : 'chase';
  },
  onRestart: () => {
    state = params.shot >= 1 ? applyShot(newPlaneState(), params.shot) : newPlaneState();
    lastRings = state.ringsCollected;
    lastMail = state.mailDelivered;
    lastPhase = state.phase;
  },
  onStart: () => {
    if (state.phase === 'title') {
      state.phase = 'flying';
      unlockAudio(audio);
    }
  },
  onToggleSound: () => { soundOn = !soundOn; },
  onMouseDown: (mx, my) => {
    unlockAudio(audio);
    // Scale mouse coords to canvas coords (canvas is stretched by CSS).
    const rect = canvas.getBoundingClientRect();
    const x = ((mx - rect.left) / rect.width) * VIEW.width;
    const y = ((my - rect.top) / rect.height) * VIEW.height;
    for (const b of buttons) {
      if (x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h) {
        if (b.id === 'camera') state.cameraMode = state.cameraMode === 'chase' ? 'cockpit' : 'chase';
        if (b.id === 'sound') soundOn = !soundOn;
        if (b.id === 'restart') {
          state = params.shot >= 1 ? applyShot(newPlaneState(), params.shot) : newPlaneState();
          lastRings = state.ringsCollected;
          lastMail = state.mailDelivered;
          lastPhase = state.phase;
        }
      }
    }
    if (state.phase === 'title') {
      state.phase = 'flying';
    }
  },
});

function announce() {
  if (!statusEl) return;
  const phase = state.phase;
  const text = phase === 'title'
    ? 'Ember Isles Air Mail. Press Enter to fly.'
    : phase === 'flying'
      ? `Flying. Altitude ${Math.round(state.y * 3.28)} feet, speed ${Math.round(state.speedKts)} knots, fuel ${Math.round(state.fuel)} percent, rings ${state.ringsCollected} of 12.`
      : phase === 'landed'
        ? `Landed safely. Score ${state.score}.`
        : `Sortie over: ${state.message || ''}`;
  if (statusEl.textContent !== text) statusEl.textContent = text;
}

let lastT = performance.now();
let elapsed = 0;

function frame(now) {
  const dt = Math.min(0.05, (now - lastT) / 1000);
  lastT = now;
  elapsed += dt;

  // In shot mode the clock is fixed-ish: advance slowly so clouds shimmer
  // but the state stays the staged one (fuel/messages frozen by long timers).
  if (state.phase === 'flying') {
    stepPlane(state, input, dt);
    // Shot states are staged: keep their fuel/message from draining away
    // while the screenshot settles (the game still flies and turns).
    if (params.shot >= 1) {
      if (state.stagedMessage) state.message = state.stagedMessage;
      state.messageTimer = Math.max(state.messageTimer, 25);
    }
  } else if (state.phase === 'landed' || state.phase === 'crashed' || state.phase === 'outoffuel') {
    state.landedTimer += dt;
  }

  // Sound cues on transitions.
  if (state.ringsCollected > lastRings) playRingChime(audio);
  if (state.mailDelivered > lastMail) playMailChime(audio);
  if (state.phase !== lastPhase && (state.phase === 'crashed' || state.phase === 'outoffuel')) playThud(audio);
  if (state.fuel < 25 && !lowFuelBeeped && state.phase === 'flying') {
    playAlarm(audio);
    lowFuelBeeped = true;
  }
  if (state.fuel >= 25) lowFuelBeeped = false;
  lastRings = state.ringsCollected;
  lastMail = state.mailDelivered;
  lastPhase = state.phase;
  setEngineHum(audio, state.phase === 'flying' ? state.throttle : 0, state.speedKts);

  // Draw.
  ctx.clearRect(0, 0, VIEW.width, VIEW.height);
  const t = params.shot >= 1 ? elapsed : elapsed;
  renderWorld(ctx, state, VIEW.width, VIEW.height, t);
  if (state.phase === 'title') {
    drawTitle(ctx, state, VIEW.width, VIEW.height);
  } else {
    buttons = drawHUD(ctx, state, VIEW.width, VIEW.height);
    if (state.phase !== 'flying') drawEnd(ctx, state, VIEW.width, VIEW.height);
  }
  announce();
  requestAnimationFrame(frame);
}

requestAnimationFrame(frame);
