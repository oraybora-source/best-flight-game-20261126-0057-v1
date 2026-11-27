// flight-physics.js — the arcade flight model and the mission state machine.
// One job: move the plane, burn fuel, take damage, collect rings and mail,
// and decide win / lose. No drawing here.

import { PLANE, RINGS, MAIL_POSTS, FUEL_DEPOT, RUNWAY, ASH_COLUMNS } from './flight-config.js';
import { terrainHeight, insideAsh } from './flight-world.js';

export const KTS_TO_MS = 0.514444;
export const MS_TO_FT = 3.28084;

export function newPlaneState() {
  return {
    // Start: south of Pulau Api, heading north toward the first ring.
    x: 0, y: 240, z: 900,
    headingDeg: 0, // 0 = north (-z), 90 = east (+x)
    pitchDeg: 0,
    bankDeg: 0,
    speedKts: 120,
    throttle: 0.62, // 0..1
    fuel: 100,
    hull: 100,
    ringsCollected: 0,
    mailDelivered: 0,
    score: 0,
    timeSec: 0,
    phase: 'title', // title | flying | landed | crashed | outoffuel
    message: '',
    messageTimer: 0,
    ringsDone: new Array(RINGS.length).fill(false),
    mailDone: new Array(MAIL_POSTS.length).fill(false),
    depotUsed: false,
    ashWarning: false,
    lowFuelWarned: false,
    landedTimer: 0,
    shake: 0,
    cameraMode: 'chase', // chase | cockpit
  };
}

function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }

function headingVector(deg) {
  const r = (deg * Math.PI) / 180;
  return { x: Math.sin(r), z: -Math.cos(r) };
}

// One simulation step. input: {left,right,up,down,boost,brake} booleans.
export function stepPlane(s, input, dt) {
  if (s.phase !== 'flying') return;
  s.timeSec += dt;

  // Throttle: Up/W = more, Down/S = less. Boost = Shift, brake = Space.
  if (input.up) s.throttle = clamp(s.throttle + dt * 0.5, 0, 1);
  if (input.down) s.throttle = clamp(s.throttle - dt * 0.6, 0, 1);
  const boosting = input.boost && s.fuel > 0;
  const targetSpeed = PLANE.maxSpeedKts * s.throttle * (boosting ? PLANE.boostSpeedMult : 1)
    * (input.brake ? 0.45 : 1);
  s.speedKts += (targetSpeed - s.speedKts) * Math.min(1, dt * 0.9);

  // Turn: bank into the turn; turn rate grows with bank and speed.
  const turnInput = (input.right ? 1 : 0) - (input.left ? 1 : 0);
  const targetBank = turnInput * 38;
  s.bankDeg += (targetBank - s.bankDeg) * Math.min(1, dt * 4);
  s.headingDeg = (s.headingDeg + (s.bankDeg / 38) * PLANE.turnRateDegPerSec * dt + 360) % 360;

  // Pitch follows speed: fast = climbs gently, slow = sinks (stall below 62 kts).
  const stalling = s.speedKts < PLANE.stallSpeedKts;
  const climbMs = stalling
    ? -14
    : (s.speedKts - 95) * 0.16;
  s.pitchDeg = clamp(climbMs * 1.4, -14, 14);
  const v = headingVector(s.headingDeg);
  const speedMs = s.speedKts * KTS_TO_MS;
  s.x += v.x * speedMs * dt;
  s.z += v.z * speedMs * dt;
  s.y += climbMs * dt;
  if (s.y < 4) s.y = 4;

  // Fuel burn: throttle + boost. Rings give a little back.
  const burn = PLANE.burnPerSec * (0.25 + s.throttle) * (boosting ? PLANE.boostBurnMult : 1);
  s.fuel = Math.max(0, s.fuel - burn * dt);
  if (s.fuel < 25 && !s.lowFuelWarned) {
    s.lowFuelWarned = true;
    setMessage(s, 'LOW FUEL — depot on Pulau Kabut, or land soon', 4);
  }

  // Ash columns damage the hull and shake the plane.
  const ash = insideAsh(s.x, s.y, s.z);
  s.ashWarning = !!ash;
  if (ash) {
    s.hull = Math.max(0, s.hull - 9 * dt);
    s.shake = 1;
    if (s.hull < 40) setMessage(s, 'ASH DAMAGE — get clear of the column!', 2);
  }
  s.shake = Math.max(0, s.shake - dt * 1.5);

  // Rings: fly through the hoop.
  for (let i = 0; i < RINGS.length; i++) {
    if (s.ringsDone[i]) continue;
    const r = RINGS[i];
    const d = Math.hypot(s.x - r.x, s.y - r.y, s.z - r.z);
    if (d < r.r * 0.92) {
      s.ringsDone[i] = true;
      s.ringsCollected++;
      s.fuel = Math.min(100, s.fuel + PLANE.ringFuelBonus);
      s.score += 100;
      setMessage(s, `RING ${s.ringsCollected}/12  +100  +${PLANE.ringFuelBonus} FUEL`, 2.5);
    }
  }

  // Mail posts: fly low over the post.
  for (let i = 0; i < MAIL_POSTS.length; i++) {
    if (s.mailDone[i]) continue;
    const p = MAIL_POSTS[i];
    const d = Math.hypot(s.x - p.x, s.z - p.z);
    if (d < 130 && s.y < p.y + 90) {
      s.mailDone[i] = true;
      s.mailDelivered++;
      s.score += 150;
      setMessage(s, `MAIL DELIVERED ${s.mailDelivered}/3  +150 — ${p.name}`, 2.5);
    }
  }

  // Fuel depot: fly through it, once per sortie.
  if (!s.depotUsed) {
    const d = Math.hypot(s.x - FUEL_DEPOT.x, s.y - FUEL_DEPOT.y, s.z - FUEL_DEPOT.z);
    if (d < FUEL_DEPOT.r) {
      s.depotUsed = true;
      s.fuel = Math.min(100, s.fuel + PLANE.depotFuelBonus);
      s.score += 50;
      setMessage(s, `REFUELLED +${PLANE.depotFuelBonus}  — thank you, Kabut Depot`, 3);
    }
  }

  // Terrain collision.
  const ground = terrainHeight(s.x, s.z);
  if (s.y <= ground + 6) {
    // Landing counts only on the runway, slow and level.
    if (onRunway(s) && s.speedKts < 95 && Math.abs(s.bankDeg) < 18) {
      s.phase = 'landed';
      s.landedTimer = 0;
      s.score += 500;
      s.y = RUNWAY.elevation + 4;
    } else {
      s.phase = 'crashed';
      s.message = s.y <= 8 ? 'DITCHED IN THE SEA' : 'CRASHED INTO TERRAIN';
    }
    return;
  }

  // Out of fuel: glide down, then ditch.
  if (s.fuel <= 0) {
    s.throttle = 0;
    if (s.y <= ground + 8) {
      s.phase = 'outoffuel';
      s.message = 'OUT OF FUEL — ditched short of the runway';
    }
  }

  // Hull destroyed in the ash.
  if (s.hull <= 0) {
    s.phase = 'crashed';
    s.message = 'AIRFRAME LOST IN THE ASH';
  }

  if (s.messageTimer > 0) s.messageTimer -= dt;
}

export function onRunway(s) {
  const hdg = (RUNWAY.headingDeg * Math.PI) / 180;
  const fx = Math.sin(hdg), fz = -Math.cos(hdg);
  const dx = s.x - RUNWAY.x, dz = s.z - RUNWAY.z;
  const along = Math.abs(dx * fx + dz * fz);
  const across = Math.abs(dx * -fz + dz * fx);
  return along < RUNWAY.length / 2 && across < RUNWAY.width / 2 + 12;
}

export function setMessage(s, text, secs) {
  s.message = text;
  s.messageTimer = secs;
}

export function altitudeFt(s) { return Math.round(s.y * MS_TO_FT); }
export function speedKts(s) { return Math.round(s.speedKts); }
export function headingDeg(s) { return Math.round(s.headingDeg); }
