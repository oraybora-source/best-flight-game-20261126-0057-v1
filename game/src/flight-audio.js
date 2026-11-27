// flight-audio.js — tiny WebAudio sound: engine hum, ring chime, alarms.
// One job: all sound, synthesised in code. No audio files, no network.
// Sound starts only after a user gesture (browser rule); screenshots are silent.

export function newAudio() {
  return { ctx: null, enabled: true, humOsc: null, humGain: null, master: null };
}

function ensure(a) {
  if (a.ctx) return true;
  try {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return false;
    a.ctx = new AC();
    a.master = a.ctx.createGain();
    a.master.gain.value = 0.16;
    a.master.connect(a.ctx.destination);
    a.humOsc = a.ctx.createOscillator();
    a.humOsc.type = 'sawtooth';
    a.humOsc.frequency.value = 70;
    const filt = a.ctx.createBiquadFilter();
    filt.type = 'lowpass';
    filt.frequency.value = 320;
    a.humGain = a.ctx.createGain();
    a.humGain.gain.value = 0;
    a.humOsc.connect(filt).connect(a.humGain).connect(a.master);
    a.humOsc.start();
    return true;
  } catch (_e) { return false; }
}

export function unlockAudio(a) {
  if (ensure(a) && a.ctx.state === 'suspended') a.ctx.resume().catch(() => {});
}

export function setEngineHum(a, throttle, speedKts) {
  if (!a.ctx || !a.enabled) return;
  const t = a.ctx.currentTime;
  a.humOsc.frequency.setTargetAtTime(55 + throttle * 70 + speedKts * 0.25, t, 0.1);
  a.humGain.gain.setTargetAtTime(0.05 + throttle * 0.10, t, 0.1);
}

function blip(a, freq, dur, type, vol) {
  if (!ensure(a) || !a.enabled) return;
  const t = a.ctx.currentTime;
  const o = a.ctx.createOscillator();
  const g = a.ctx.createGain();
  o.type = type || 'sine';
  o.frequency.value = freq;
  g.gain.setValueAtTime(vol || 0.25, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  o.connect(g).connect(a.master);
  o.start(t);
  o.stop(t + dur);
}

export function playRingChime(a) { blip(a, 880, 0.25, 'sine', 0.3); setTimeout(() => blip(a, 1320, 0.3, 'sine', 0.25), 90); }
export function playMailChime(a) { blip(a, 660, 0.2, 'triangle', 0.25); setTimeout(() => blip(a, 990, 0.25, 'triangle', 0.22), 110); }
export function playAlarm(a) { blip(a, 220, 0.3, 'square', 0.12); }
export function playThud(a) { blip(a, 70, 0.4, 'sine', 0.4); }
