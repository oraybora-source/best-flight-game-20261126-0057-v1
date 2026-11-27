// flight-hud.js — the heads-up display, minimap, tower dialog and menus.
// One job: every 2D overlay the pilot reads. Screen-space only; the world
// is drawn by flight-render.js. All HUD text uses system fonts (no downloads).

import { PALETTE, ISLANDS, RUNWAY, RINGS, MAIL_POSTS, FUEL_DEPOT } from './flight-config.js';

function panel(ctx, x, y, w, h) {
  ctx.fillStyle = PALETTE.hudPanel;
  ctx.fillRect(x, y, w, h);
  ctx.strokeStyle = 'rgba(255, 210, 62, 0.55)';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
}

function bar(ctx, x, y, w, h, frac, colour) {
  ctx.fillStyle = 'rgba(0,0,0,0.55)';
  ctx.fillRect(x, y, w, h);
  ctx.fillStyle = colour;
  ctx.fillRect(x, y, Math.max(0, Math.min(1, frac)) * w, h);
  ctx.strokeStyle = 'rgba(255,255,255,0.5)';
  ctx.lineWidth = 1;
  ctx.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
}

function compassLabel(deg) {
  const dirs = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
  return dirs[Math.round((((deg % 360) + 360) % 360) / 45) % 8];
}

// Top-centre compass strip.
function drawCompass(ctx, s, W) {
  const cy = 30;
  ctx.fillStyle = PALETTE.hudPanel;
  ctx.fillRect(W / 2 - 210, 10, 420, 40);
  ctx.strokeStyle = 'rgba(255, 210, 62, 0.55)';
  ctx.strokeRect(W / 2 - 210 + 0.5, 10.5, 419, 39);
  ctx.save();
  ctx.beginPath();
  ctx.rect(W / 2 - 210, 10, 420, 40);
  ctx.clip();
  ctx.font = 'bold 15px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (let d = -60; d <= 60; d += 15) {
    const deg = Math.round(s.headingDeg) + d;
    const x = W / 2 + d * 3.1;
    const norm = ((deg % 360) + 360) % 360;
    const label = d % 45 === 0 ? compassLabel(norm) : String(Math.round(norm / 10) * 10).padStart(3, '0');
    ctx.fillStyle = d === 0 ? PALETTE.hudAmber : '#ffffff';
    ctx.fillText(label, x, cy + 1);
  }
  ctx.restore();
  // Centre caret + heading readout.
  ctx.fillStyle = PALETTE.hudAmber;
  ctx.beginPath();
  ctx.moveTo(W / 2 - 7, 10);
  ctx.lineTo(W / 2 + 7, 10);
  ctx.lineTo(W / 2, 20);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 13px system-ui, sans-serif';
  ctx.fillText(`HDG ${String(Math.round(s.headingDeg)).padStart(3, '0')}° ${compassLabel(s.headingDeg)}`, W / 2, 62);
}

function drawMissionPanel(ctx, s) {
  const x = 16, y = 14, w = 300, h = 96;
  panel(ctx, x, y, w, h);
  ctx.fillStyle = PALETTE.hudAmber;
  ctx.font = 'bold 15px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.fillText('MISSION — EMBER ISLES AIR MAIL', x + 12, y + 22);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 19px system-ui, sans-serif';
  ctx.fillText(`RING RUN  ${s.ringsCollected}/12`, x + 12, y + 48);
  ctx.fillText(`AIR MAIL   ${s.mailDelivered}/3`, x + 12, y + 74);
  ctx.fillStyle = s.fuel < 25 ? PALETTE.hudDanger : PALETTE.hudGood;
  ctx.font = 'bold 14px system-ui, sans-serif';
  const next = s.ringsCollected < 12 ? `NEXT RING ${s.ringsCollected + 1}/12` : 'ALL RINGS — LAND ON RUNWAY 36';
  ctx.fillText(next, x + 12, y + 92 - 4);
}

function drawScorePanel(ctx, s, W) {
  const x = W - 316, y = 14, w = 300, h = 96;
  panel(ctx, x, y, w, h);
  ctx.textAlign = 'right';
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 26px system-ui, sans-serif';
  ctx.fillText(`SCORE ${s.score}`, x + w - 12, y + 34);
  const mm = String(Math.floor(s.timeSec / 60)).padStart(2, '0');
  const ss = String(Math.floor(s.timeSec % 60)).padStart(2, '0');
  ctx.font = 'bold 19px system-ui, sans-serif';
  ctx.fillText(`TIME ${mm}:${ss}`, x + w - 12, y + 62);
  ctx.fillStyle = PALETTE.hudAmber;
  ctx.font = 'bold 15px system-ui, sans-serif';
  ctx.fillText('TOWER 118.10  •  ATIS EMBER', x + w - 12, y + 86);
  ctx.textAlign = 'left';
}

function drawFlightData(ctx, s, W, H) {
  // Bottom-right: the three numbers the brief demands, big and readable.
  const x = W - 316, y = H - 128, w = 300, h = 112;
  panel(ctx, x, y, w, h);
  const altFt = Math.round(s.y * 3.28084);
  const rows = [
    { label: 'ALT', value: `${altFt.toLocaleString('en-US')} FT`, warn: altFt < 150 },
    { label: 'SPD', value: `${Math.round(s.speedKts)} KT`, warn: s.speedKts < 62 },
    { label: 'HDG', value: `${String(Math.round(s.headingDeg)).padStart(3, '0')}°`, warn: false },
  ];
  ctx.textAlign = 'left';
  rows.forEach((r, i) => {
    const yy = y + 27 + i * 24;
    ctx.fillStyle = '#cfe3f5';
    ctx.font = 'bold 14px system-ui, sans-serif';
    ctx.fillText(r.label, x + 12, yy);
    ctx.fillStyle = r.warn ? PALETTE.hudDanger : '#ffffff';
    ctx.font = 'bold 23px system-ui, sans-serif';
    ctx.fillText(r.value, x + 78, yy + 1);
  });
  // Throttle bar under the numbers.
  bar(ctx, x + 12, y + h - 15, w - 24, 8, s.throttle, '#7dff8a');
  ctx.fillStyle = '#cfe3f5';
  ctx.font = 'bold 11px system-ui, sans-serif';
  ctx.fillText('THR', x + 12, y + h - 22);
}

function drawFuelHull(ctx, s, W, H) {
  const x = 16, y = H - 118, w = 300, h = 102;
  panel(ctx, x, y, w, h);
  ctx.textAlign = 'left';
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 15px system-ui, sans-serif';
  ctx.fillText('FUEL', x + 12, y + 24);
  bar(ctx, x + 70, y + 12, 180, 16, s.fuel / 100, s.fuel < 25 ? PALETTE.hudDanger : '#ffb347');
  ctx.fillStyle = s.fuel < 25 ? PALETTE.hudDanger : '#ffffff';
  ctx.font = 'bold 16px system-ui, sans-serif';
  ctx.fillText(`${Math.round(s.fuel)}%`, x + 258, y + 26);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 15px system-ui, sans-serif';
  ctx.fillText('HULL', x + 12, y + 52);
  bar(ctx, x + 70, y + 40, 180, 16, s.hull / 100, s.hull < 40 ? PALETTE.hudDanger : '#7dff8a');
  ctx.fillText(`${Math.round(s.hull)}%`, x + 258, y + 54);
  if (s.ashWarning) {
    ctx.fillStyle = PALETTE.hudDanger;
    ctx.font = 'bold 15px system-ui, sans-serif';
    ctx.fillText('⚠ ASH — HULL TAKING DAMAGE', x + 12, y + 82);
  } else if (s.fuel < 25) {
    ctx.fillStyle = PALETTE.hudDanger;
    ctx.font = 'bold 15px system-ui, sans-serif';
    ctx.fillText('⚠ LOW FUEL — DEPOT ON KABUT', x + 12, y + 82);
  } else {
    ctx.fillStyle = PALETTE.hudGood;
    ctx.font = 'bold 15px system-ui, sans-serif';
    ctx.fillText('✓ ENGINE NOMINAL', x + 12, y + 82);
  }
}

function drawMinimap(ctx, s, W, H) {
  const size = 168;
  const x = W - size - 16, y = H - size - 138;
  panel(ctx, x, y, size, size);
  // World bounds: x,z in [-3600, 3600] -> map.
  const toMap = (wx, wz) => ({
    x: x + 10 + ((wx + 3600) / 7200) * (size - 20),
    y: y + 10 + ((wz + 3600) / 7200) * (size - 20),
  });
  // Sea background.
  ctx.fillStyle = '#14506e';
  ctx.fillRect(x + 6, y + 6, size - 12, size - 12);
  // Islands.
  for (const isl of ISLANDS) {
    const c = toMap(isl.x, isl.z);
    const r = (isl.radius / 7200) * (size - 20);
    ctx.fillStyle = isl.kind === 'volcano' ? '#8a6f5c' : '#5f8f4d';
    ctx.beginPath();
    ctx.arc(c.x, c.y, Math.max(4, r), 0, Math.PI * 2);
    ctx.fill();
  }
  // Runway (drawn along its heading: north-south here).
  const rw = toMap(RUNWAY.x, RUNWAY.z);
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(rw.x, rw.y - 14);
  ctx.lineTo(rw.x, rw.y + 14);
  ctx.stroke();
  // Route line: plane -> next ring -> runway.
  const plane = toMap(s.x, s.z);
  ctx.strokeStyle = '#ffd23e';
  ctx.lineWidth = 1.5;
  ctx.setLineDash([4, 3]);
  ctx.beginPath();
  ctx.moveTo(plane.x, plane.y);
  if (s.ringsCollected < 12) {
    const ring = RINGS[s.ringsCollected];
    const rp = toMap(ring.x, ring.z);
    ctx.lineTo(rp.x, rp.y);
    ctx.lineTo(rw.x, rw.y);
  } else {
    ctx.lineTo(rw.x, rw.y);
  }
  ctx.stroke();
  ctx.setLineDash([]);
  // Next ring.
  if (s.ringsCollected < 12) {
    const ring = RINGS[s.ringsCollected];
    const rp = toMap(ring.x, ring.z);
    ctx.strokeStyle = '#ffd23e';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(rp.x, rp.y, 6, 0, Math.PI * 2);
    ctx.stroke();
  }
  // Fuel depot.
  const dep = toMap(FUEL_DEPOT.x, FUEL_DEPOT.z);
  ctx.fillStyle = '#ff7a2a';
  ctx.fillRect(dep.x - 4, dep.y - 4, 8, 8);
  // Plane arrow.
  ctx.save();
  ctx.translate(plane.x, plane.y);
  ctx.rotate((s.headingDeg * Math.PI) / 180);
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.moveTo(0, -8);
  ctx.lineTo(5, 6);
  ctx.lineTo(-5, 6);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 11px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('EMBER ISLES', x + 8, y + size - 6);
}

// Tower dialog with a drawn portrait (not a letter icon).
function drawDialog(ctx, s, W, H) {
  if (!s.message || s.messageTimer <= 0) return;
  const w = 560, h = 74;
  // In cockpit view the dashboard fills the bottom, so the dialog rides
  // high under the compass instead of covering the gauges.
  const y = s.cameraMode === 'cockpit' ? 168 : H - 210;
  const x = W / 2 - w / 2;
  panel(ctx, x, y, w, h);
  // Portrait: Sari, tower controller — drawn face with headset.
  const px = x + 40, py = y + h / 2;
  ctx.save();
  ctx.fillStyle = '#f2c9a0';
  ctx.beginPath(); ctx.arc(px, py, 24, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#2b2b2b';
  ctx.beginPath(); ctx.arc(px, py - 10, 24, Math.PI, 0); ctx.fill();
  ctx.fillRect(px - 24, py - 12, 8, 22);
  ctx.fillRect(px + 16, py - 12, 8, 22);
  ctx.fillStyle = '#2b3a4a';
  ctx.beginPath(); ctx.arc(px - 8, py - 2, 2.5, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(px + 8, py - 2, 2.5, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#2b3a4a';
  ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(px, py + 10, 7, 0.15 * Math.PI, 0.85 * Math.PI); ctx.stroke();
  // Headset band + mic.
  ctx.strokeStyle = '#ffd23e';
  ctx.lineWidth = 3;
  ctx.beginPath(); ctx.arc(px, py - 4, 26, Math.PI * 1.15, Math.PI * 1.85); ctx.stroke();
  ctx.restore();
  ctx.fillStyle = '#ffd23e';
  ctx.font = 'bold 13px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('SARI — EMBER TOWER', x + 76, y + 24);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 17px system-ui, sans-serif';
  ctx.fillText(s.message, x + 76, y + 50);
}

function drawButtons(ctx, W) {
  // On-screen buttons (mouse): camera, sound, restart. Rects returned for hit-testing.
  const btns = [
    { id: 'camera', label: 'CAM [C]', x: W - 316, y: 122, w: 96, h: 30 },
    { id: 'sound', label: 'SOUND [M]', x: W - 212, y: 122, w: 96, h: 30 },
    { id: 'restart', label: 'RESTART [R]', x: W - 108, y: 122, w: 92, h: 30 },
  ];
  for (const b of btns) {
    panel(ctx, b.x, b.y, b.w, b.h);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 13px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(b.label, b.x + b.w / 2, b.y + b.h / 2 + 1);
  }
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  return btns;
}

function centreText(ctx, text, x, y, font, colour) {
  ctx.fillStyle = colour;
  ctx.font = font;
  ctx.textAlign = 'center';
  ctx.fillText(text, x, y);
  ctx.textAlign = 'left';
}

export function drawHUD(ctx, s, W, H) {
  drawCompass(ctx, s, W);
  drawMissionPanel(ctx, s);
  drawScorePanel(ctx, s, W);
  if (s.cameraMode !== 'cockpit') {
    // In cockpit view the dashboard gauges ARE the flight data (including
    // its own fuel gauge), and the minimap would sit on top of the panel —
    // all three are skipped there.
    drawFlightData(ctx, s, W, H);
    drawFuelHull(ctx, s, W, H);
    drawMinimap(ctx, s, W, H);
  }
  drawDialog(ctx, s, W, H);
  return drawButtons(ctx, W);
}

export function drawTitle(ctx, s, W, H) {
  ctx.fillStyle = 'rgba(8, 18, 32, 0.45)';
  ctx.fillRect(0, 0, W, H);
  // The parked plane sits behind the middle lines — a second band keeps
  // the controls and the fuel note readable over its bright fuselage.
  ctx.fillStyle = 'rgba(8, 18, 32, 0.4)';
  ctx.fillRect(0, 300, W, 170);
  centreText(ctx, 'EMBER ISLES AIR MAIL', W / 2, 150, 'bold 64px system-ui, sans-serif', '#ffffff');
  centreText(ctx, '12 RINGS  •  3 ISLANDS  •  1 TANK OF FUEL', W / 2, 196, 'bold 24px system-ui, sans-serif', '#ffd23e');
  centreText(ctx, 'Fly the mail run over a smoking volcanic archipelago at sunrise.', W / 2, 236, '20px system-ui, sans-serif', '#ffffff');
  centreText(ctx, 'Thread all 12 rings, deliver 3 letters, then land on Runway 36.', W / 2, 266, '20px system-ui, sans-serif', '#ffffff');
  centreText(ctx, 'ARROWS / WASD — steer & throttle      SHIFT — boost (burns fuel)      SPACE — brake', W / 2, 330, 'bold 19px system-ui, sans-serif', '#ffffff');
  centreText(ctx, 'C — cockpit / chase camera      M — sound      R — restart', W / 2, 362, 'bold 19px system-ui, sans-serif', '#ffffff');
  centreText(ctx, 'Fuel is the decision: rings give +5, the Kabut depot gives +40 —', W / 2, 420, '19px system-ui, sans-serif', '#ffb347');
  centreText(ctx, 'but the far ring and the depot cannot both be reached on one tank.', W / 2, 446, '19px system-ui, sans-serif', '#ffb347');
  centreText(ctx, 'PRESS ENTER TO FLY', W / 2, 520, 'bold 28px system-ui, sans-serif', '#7dff8a');
}

export function drawEnd(ctx, s, W, H) {
  const won = s.phase === 'landed';
  ctx.fillStyle = 'rgba(8, 18, 32, 0.55)';
  ctx.fillRect(0, 0, W, H);
  const title = won ? 'DELIVERED — WELCOME HOME' : (s.phase === 'outoffuel' ? 'OUT OF FUEL' : 'CRASHED');
  const colour = won ? '#7dff8a' : '#ff5a4e';
  centreText(ctx, title, W / 2, 220, 'bold 56px system-ui, sans-serif', colour);
  if (won) {
    centreText(ctx, 'All 12 rings, all 3 letters, and a safe landing on Runway 36.', W / 2, 272, '22px system-ui, sans-serif', '#ffffff');
  } else {
    centreText(ctx, s.message || 'The sortie is over.', W / 2, 272, '22px system-ui, sans-serif', '#ffffff');
    centreText(ctx, 'Tip: rings give +5 fuel, the Kabut depot gives +40 — plan the tank.', W / 2, 306, '20px system-ui, sans-serif', '#ffb347');
  }
  centreText(ctx, `SCORE ${s.score}   •   RINGS ${s.ringsCollected}/12   •   MAIL ${s.mailDelivered}/3`, W / 2, 360, 'bold 24px system-ui, sans-serif', '#ffffff');
  centreText(ctx, 'PRESS R TO FLY AGAIN', W / 2, 430, 'bold 24px system-ui, sans-serif', '#7dff8a');
}
