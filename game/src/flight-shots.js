// flight-shots.js — fixed, repeatable states for the four screenshots.
// One job: given ?shot=N, place the plane, the fuel, the rings and the
// camera so the screenshot shows the system the shot list names. The game
// keeps running (the loop, the HUD, the clouds all live); only the starting
// state is fixed, so a retake after a fix is identical except what changed.

import { newPlaneState } from './flight-physics.js';

// Shot 1 — cover: chase view, ring 5 ahead, volcano smoking, runway far.
// Shot 2 — decision: fuel 31, far ring vs Kabut depot, tower dialog.
// Shot 3 — cockpit: inside the ash column's edge, instruments lit.
// Shot 4 — landing: final approach to Runway 36, all rings and mail done.
export function applyShot(s, shot) {
  const base = newPlaneState();
  Object.assign(s, base);
  s.phase = 'flying';
  switch (shot) {
    case 1: // Cover — chase view over the lagoon toward Pulau Api.
      s.x = 150; s.y = 320; s.z = 1100;
      s.headingDeg = 4; s.speedKts = 148; s.throttle = 0.72;
      s.fuel = 78; s.hull = 100;
      s.ringsCollected = 4;
      s.ringsDone = s.ringsDone.map((_, i) => i < 4);
      s.mailDelivered = 1;
      s.mailDone = [true, false, false];
      s.score = 550; s.timeSec = 142;
      s.cameraMode = 'chase';
      s.message = 'Ring 5 ahead — volcano on your nose, Sari.';
      s.messageTimer = 30;
      break;
    case 2: // Decision — fuel 31: far ring or depot, not both.
      // Plane sits south of both options, heading north: the depot (lagoon,
      // left) and ring 11 (right) both stand inside the frame.
      s.x = 100; s.y = 300; s.z = 2600;
      s.headingDeg = 0; s.speedKts = 132; s.throttle = 0.55;
      s.fuel = 31; s.hull = 88;
      s.ringsCollected = 10;
      s.ringsDone = s.ringsDone.map((_, i) => i < 10);
      s.mailDelivered = 2;
      s.mailDone = [true, true, false];
      s.score = 1450; s.timeSec = 386;
      s.cameraMode = 'chase';
      s.message = 'Fuel 31 — ring or depot, not both. Your call.';
      s.messageTimer = 30;
      break;
    case 3: // Cockpit — instruments lit, ash column ahead-right.
      s.x = -900; s.y = 600; s.z = 200;
      s.headingDeg = 10; s.speedKts = 156; s.throttle = 0.8;
      s.fuel = 54; s.hull = 62;
      s.ringsCollected = 7;
      s.ringsDone = s.ringsDone.map((_, i) => i < 7);
      s.mailDelivered = 2;
      s.mailDone = [true, true, false];
      s.score = 1050; s.timeSec = 268;
      s.cameraMode = 'cockpit';
      s.ashWarning = true;
      s.message = 'Ash ahead — keep the needles green, climb if you must.';
      s.messageTimer = 30;
      break;
    case 4: // Landing — final approach to Runway 36, all rings and mail done.
      // South of the strip over the sea, heading north straight down the
      // centreline; the strip is visible on the shore ahead.
      // The plane sits 120 m west of the centreline so the strip itself —
      // drawn behind the centred plane sprite — stays visible beside it.
      s.x = 2380; s.y = 100; s.z = 3200;
      s.headingDeg = 0; s.speedKts = 88; s.throttle = 0.3;
      s.fuel = 22; s.hull = 100;
      s.lowFuelWarned = true; // staged fuel is low; do not overwrite the message
      s.ringsCollected = 12;
      s.ringsDone = s.ringsDone.map(() => true);
      s.mailDelivered = 3;
      s.mailDone = [true, true, true];
      s.score = 2450; s.timeSec = 512;
      s.cameraMode = 'chase';
      s.message = 'Cleared to land, Runway 36 — bring her home.';
      s.messageTimer = 30;
      break;
    default:
      s.phase = 'title';
      s.cameraMode = 'chase';
      break;
  }
  // The staged tower line is the shot's message: the loop re-applies it so
  // a mid-settle warning never replaces it.
  s.stagedMessage = s.message;
  return s;
}
