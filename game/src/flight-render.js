// flight-render.js — the chase / cockpit view over the Ember Isles.
// One job: draw the world (sky, sun, sea, terrain, runway, rings, ash, plane)
// from the plane's state onto the canvas. No HUD here (see flight-hud.js).

import { VIEW, PALETTE, ISLANDS, RUNWAY, RINGS, MAIL_POSTS, FUEL_DEPOT, ASH_COLUMNS, FERRY, BIRDS } from './flight-config.js';
import { terrainHeight, groundColour, shadeFor, shadeHex } from './flight-world.js';

// Deterministic pseudo-random (mulberry32) for clouds and particles.
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Deterministic hash for terrain jitter / tint (0..1).
function hashGrid(ix, iz) {
  let h = (ix * 374761393 + iz * 668265263) | 0;
  h = (h ^ (h >> 13)) | 0;
  h = Math.imul(h, 1274126177);
  h = (h ^ (h >> 16)) >>> 0;
  return h / 4294967295;
}

// Clouds: fixed world positions, seeded once.
const CLOUDS = (() => {
  const rnd = mulberry32(7);
  const list = [];
  for (let i = 0; i < 34; i++) {
    list.push({
      x: (rnd() - 0.5) * 14000,
      y: 520 + rnd() * 420,
      z: (rnd() - 0.5) * 14000,
      s: 160 + rnd() * 260,
      a: 0.55 + rnd() * 0.35,
    });
  }
  return list;
})();

function headingVector(deg) {
  const r = (deg * Math.PI) / 180;
  return { x: Math.sin(r), z: -Math.cos(r) };
}

// Camera basis from the plane state. Chase camera sits behind and above the
// plane; cockpit camera sits at the nose. Returns {pos, fwd, right, up, focal}.
export function cameraFor(s, W, H) {
  const fwd2 = headingVector(s.headingDeg);
  const pitch = -0.07; // look slightly down (radians)
  const cp = Math.cos(pitch), sp = Math.sin(pitch);
  const fwd = { x: fwd2.x * cp, y: -sp, z: fwd2.z * cp };
  const right = { x: -fwd2.z, y: 0, z: fwd2.x };
  const up = {
    x: -fwd2.x * sp, y: cp, z: -fwd2.z * sp,
  };
  let pos;
  if (s.cameraMode === 'cockpit') {
    pos = { x: s.x + fwd2.x * 2.5, y: s.y + 1.2, z: s.z + fwd2.z * 2.5 };
  } else {
    pos = {
      x: s.x - fwd2.x * 34, y: s.y + 9, z: s.z - fwd2.z * 34,
    };
  }
  const focal = (H / 2) / Math.tan(((VIEW.fovDeg / 2) * Math.PI) / 180);
  return { pos, fwd, right, up, focal, W, H };
}

function project(cam, p) {
  const dx = p.x - cam.pos.x, dy = p.y - cam.pos.y, dz = p.z - cam.pos.z;
  const cz = dx * cam.fwd.x + dy * cam.fwd.y + dz * cam.fwd.z;
  if (cz < 6) return null;
  const cx = dx * cam.right.x + dy * cam.right.y + dz * cam.right.z;
  const cy = dx * cam.up.x + dy * cam.up.y + dz * cam.up.z;
  return {
    x: cam.W / 2 + (cx / cz) * cam.focal,
    y: cam.H * 0.55 - (cy / cz) * cam.focal,
    d: cz,
    scale: cam.focal / cz,
  };
}

function drawSky(ctx, cam, s) {
  const W = cam.W, H = cam.H;
  const g = ctx.createLinearGradient(0, 0, 0, H * 0.62);
  g.addColorStop(0, PALETTE.skyTop);
  g.addColorStop(0.55, PALETTE.skyMid);
  g.addColorStop(1, PALETTE.skyHorizon);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H * 0.62);
  // Sun: a far point north-east, low over the sea (sunrise ahead-right when
  // heading north, so it stays inside the 68-degree field of view).
  const sunAz = (38 * Math.PI) / 180;
  const sunDir = { x: Math.sin(sunAz) * 20000, y: 2900, z: -Math.cos(sunAz) * 20000 };
  const sp = project(cam, { x: cam.pos.x + sunDir.x, y: cam.pos.y + sunDir.y, z: cam.pos.z + sunDir.z });
  if (sp && sp.x > -100 && sp.x < W + 100 && sp.y > -60 && sp.y < H) {
    const glow = ctx.createRadialGradient(sp.x, sp.y, 4, sp.x, sp.y, 190);
    glow.addColorStop(0, 'rgba(255, 220, 140, 0.95)');
    glow.addColorStop(0.25, 'rgba(255, 154, 60, 0.55)');
    glow.addColorStop(1, 'rgba(255, 154, 60, 0)');
    ctx.fillStyle = glow;
    ctx.fillRect(sp.x - 200, sp.y - 200, 400, 400);
    ctx.fillStyle = PALETTE.sunCore;
    ctx.beginPath();
    ctx.arc(sp.x, sp.y, 26, 0, Math.PI * 2);
    ctx.fill();
  }
  // Sea: below the horizon line.
  const horizonY = H * 0.55 + Math.tan(0.07) * cam.focal * 0.0 + 8;
  const sea = ctx.createLinearGradient(0, horizonY, 0, H);
  sea.addColorStop(0, PALETTE.seaShallow);
  sea.addColorStop(0.35, PALETTE.seaDeep);
  sea.addColorStop(1, '#0a2f47');
  ctx.fillStyle = sea;
  ctx.fillRect(0, horizonY, W, H - horizonY);
  // Sun glitter on the water, under the sun.
  if (sp) {
    ctx.save();
    ctx.globalAlpha = 0.20;
    ctx.fillStyle = PALETTE.seaSun;
    for (let i = 0; i < 8; i++) {
      const yy = horizonY + 12 + i * 20;
      const wob = Math.sin(i * 2.7 + s.timeSec * 0.8) * 30;
      const w = 50 + i * 18;
      ctx.fillRect(sp.x - w / 2 + wob, yy, w, 3);
    }
    ctx.restore();
  }
  return horizonY;
}

function drawCloud(ctx, cam, c, timeSec) {
  const p = project(cam, { x: c.x, y: c.y, z: c.z });
  if (!p || p.x < -400 || p.x > cam.W + 400 || p.y < -120 || p.y > cam.H) return;
  const s = c.s * p.scale;
  if (s < 4) return;
  ctx.save();
  ctx.globalAlpha = c.a;
  ctx.fillStyle = PALETTE.cloudLight;
  const bob = Math.sin(timeSec * 0.25 + c.x * 0.01) * s * 0.03;
  for (let i = 0; i < 4; i++) {
    const ox = (i - 1.5) * s * 0.55;
    const oy = Math.abs(i - 1.5) * s * 0.12 + bob;
    ctx.beginPath();
    ctx.ellipse(p.x + ox, p.y + oy, s * 0.62, s * 0.30, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = PALETTE.cloudShadow;
  ctx.globalAlpha = c.a * 0.5;
  ctx.beginPath();
  ctx.ellipse(p.x, p.y + s * 0.16, s * 1.15, s * 0.16, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawTerrain(ctx, cam, s) {
  // Grid of cells around the plane, drawn far-to-near (painter's algorithm).
  // Vertices are jittered deterministically so the grid never reads as rows.
  const step = 200;
  const range = 5200;
  const jx = (ix, iz) => (hashGrid(ix, iz) - 0.5) * 70;
  const jz = (ix, iz) => (hashGrid(ix + 31, iz + 17) - 0.5) * 70;
  const cx0 = Math.floor((s.x - range) / step), cx1 = Math.floor((s.x + range) / step);
  const cz0 = Math.floor((s.z - range) / step), cz1 = Math.floor((s.z + range) / step);
  const quads = [];
  for (let ix = cx0; ix <= cx1; ix++) {
    for (let iz = cz0; iz <= cz1; iz++) {
      const x0 = ix * step + jx(ix, iz), z0 = iz * step + jz(ix, iz);
      const x1 = (ix + 1) * step + jx(ix + 1, iz), z1 = (iz + 1) * step + jz(ix, iz + 1);
      const h00 = terrainHeight(x0, z0), h10 = terrainHeight(x1, z0);
      const h01 = terrainHeight(x0, z1), h11 = terrainHeight(x1, z1);
      const maxH = Math.max(h00, h10, h01, h11);
      const avgH = (h00 + h10 + h01 + h11) / 4;
      // Skip open sea cells (sea is the background gradient), but keep a
      // shallow-water tint near shores.
      let kind = 'land';
      if (maxH <= 0.5) {
        let near = false;
        for (const isl of ISLANDS) {
          const dc = Math.hypot((x0 + x1) / 2 - isl.x, (z0 + z1) / 2 - isl.z);
          if (dc < isl.radius * 1.3) { near = true; break; }
        }
        if (!near) continue;
        kind = 'shallow';
      }
      const p00 = project(cam, { x: x0, y: h00, z: z0 });
      const p10 = project(cam, { x: x1, y: h10, z: z0 });
      const p11 = project(cam, { x: x1, y: h11, z: z1 });
      const p01 = project(cam, { x: x0, y: h01, z: z1 });
      if (!p00 || !p10 || !p11 || !p01) continue;
      const dAvg = (p00.d + p10.d + p11.d + p01.d) / 4;
      const tint = 0.92 + hashGrid(ix * 3 + 5, iz * 7 + 2) * 0.16;
      quads.push({ p00, p10, p11, p01, dAvg, avgH, kind, x: (x0 + x1) / 2, z: (z0 + z1) / 2, tint });
    }
  }
  quads.sort((a, b) => b.dAvg - a.dAvg);
  for (const q of quads) {
    ctx.beginPath();
    ctx.moveTo(q.p00.x, q.p00.y);
    ctx.lineTo(q.p10.x, q.p10.y);
    ctx.lineTo(q.p11.x, q.p11.y);
    ctx.lineTo(q.p01.x, q.p01.y);
    ctx.closePath();
    if (q.kind === 'shallow') {
      ctx.fillStyle = 'rgba(46, 125, 158, 0.55)';
    } else {
      const base = groundColour(q.x, q.z, q.avgH);
      ctx.fillStyle = shadeHex(shadeFor(q.x, q.z, base), q.tint);
    }
    ctx.fill();
  }
}

function drawRunway(ctx, cam) {
  const r = RUNWAY;
  const hdg = (r.headingDeg * Math.PI) / 180;
  const fx = Math.sin(hdg), fz = -Math.cos(hdg);
  const rx = -fz, rz = fx; // across the runway
  const L = r.length / 2, Wd = r.width / 2;
  const corners = [
    { x: r.x - fx * L - rx * Wd, y: r.elevation, z: r.z - fz * L - rz * Wd },
    { x: r.x + fx * L - rx * Wd, y: r.elevation, z: r.z + fz * L - rz * Wd },
    { x: r.x + fx * L + rx * Wd, y: r.elevation, z: r.z + fz * L + rz * Wd },
    { x: r.x - fx * L + rx * Wd, y: r.elevation, z: r.z - fz * L + rz * Wd },
  ];
  const ps = corners.map((c) => project(cam, c));
  if (ps.some((p) => !p)) return;
  ctx.beginPath();
  ctx.moveTo(ps[0].x, ps[0].y);
  for (let i = 1; i < 4; i++) ctx.lineTo(ps[i].x, ps[i].y);
  ctx.closePath();
  ctx.fillStyle = '#3a3f46';
  ctx.fill();
  ctx.strokeStyle = '#e8e8e8';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  // Centreline dashes.
  ctx.fillStyle = '#f5f5f5';
  for (let t = -0.42; t <= 0.42; t += 0.12) {
    const cxp = r.x + fx * L * t, czp = r.z + fz * L * t;
    const a = project(cam, { x: cxp - fx * 14, y: r.elevation + 0.6, z: czp - fz * 14 });
    const b = project(cam, { x: cxp + fx * 14, y: r.elevation + 0.6, z: czp + fz * 14 });
    if (!a || !b) continue;
    ctx.strokeStyle = '#f5f5f5';
    ctx.lineWidth = Math.max(2, 3 * a.scale);
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();
  }
  // Edge lights (amber, glowing).
  for (let t = -0.5; t <= 0.5; t += 0.1) {
    for (const side of [-1, 1]) {
      const p = project(cam, {
        x: r.x + fx * L * t + rx * Wd * side,
        y: r.elevation + 2,
        z: r.z + fz * L * t + rz * Wd * side,
      });
      if (!p) continue;
      ctx.fillStyle = '#ffb347';
      ctx.beginPath();
      ctx.arc(p.x, p.y, Math.max(2.5, 3 * p.scale), 0, Math.PI * 2);
      ctx.fill();
    }
  }
  // Runway number, drawn at the near threshold.
  const num = project(cam, { x: r.x - fx * L * 0.86, y: r.elevation + 2, z: r.z - fz * L * 0.86 });
  if (num && num.scale > 0.02) {
    ctx.fillStyle = '#ffffff';
    ctx.font = `bold ${Math.max(12, Math.round(26 * num.scale))}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('36', num.x, num.y);
  }
}

function drawRing(ctx, cam, ring, done, timeSec) {
  const p = project(cam, { x: ring.x, y: ring.y, z: ring.z });
  if (!p || p.d < 10) return;
  const rPx = ring.r * p.scale;
  if (rPx < 2) return;
  const pulse = 1 + Math.sin(timeSec * 3) * 0.05;
  ctx.save();
  ctx.globalAlpha = 0.95;
  // Glow.
  ctx.strokeStyle = done ? PALETTE.ringDone : PALETTE.ringGold;
  ctx.lineWidth = Math.max(2, rPx * 0.16 * pulse);
  ctx.globalAlpha = 0.25;
  ctx.beginPath();
  ctx.arc(p.x, p.y, rPx * pulse, 0, Math.PI * 2);
  ctx.stroke();
  // Hoop.
  ctx.globalAlpha = 0.95;
  ctx.lineWidth = Math.max(2, rPx * 0.09);
  ctx.beginPath();
  ctx.arc(p.x, p.y, rPx * pulse, 0, Math.PI * 2);
  ctx.stroke();
  // Chevrons on the hoop.
  ctx.fillStyle = done ? PALETTE.ringDone : PALETTE.ringGold;
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + timeSec * 0.4;
    ctx.beginPath();
    ctx.arc(p.x + Math.cos(a) * rPx * pulse, p.y + Math.sin(a) * rPx * pulse, Math.max(2, rPx * 0.06), 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawAshColumn(ctx, cam, c, timeSec) {
  // One tapered smoke silhouette rising from the crater, with a soft
  // gradient and a few puffs at the top — not a stack of discs.
  const base = project(cam, { x: c.x, y: c.base, z: c.z });
  const top = project(cam, { x: c.x, y: c.top, z: c.z });
  if (!base || !top) return;
  const wBase = Math.max(3, c.r * base.scale * 0.8);
  const wTop = Math.max(6, c.r * top.scale * 2.0);
  const sway = Math.sin(timeSec * 0.4) * (top.x - base.x) * 0.08;
  ctx.save();
  const grad = ctx.createLinearGradient(base.x, base.y, top.x + sway, top.y);
  grad.addColorStop(0, 'rgba(93, 79, 71, 0.38)');
  grad.addColorStop(0.7, 'rgba(122, 106, 94, 0.28)');
  grad.addColorStop(1, 'rgba(150, 138, 128, 0.10)');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.moveTo(base.x - wBase, base.y);
  ctx.bezierCurveTo(
    base.x - wBase * 1.3, base.y - (base.y - top.y) * 0.45,
    top.x + sway - wTop, top.y + (base.y - top.y) * 0.25,
    top.x + sway - wTop * 0.7, top.y,
  );
  ctx.bezierCurveTo(
    top.x + sway + wTop * 0.7, top.y,
    base.x + wBase * 1.3, base.y - (base.y - top.y) * 0.45,
    base.x + wBase, base.y,
  );
  ctx.closePath();
  ctx.fill();
  // Soft puffs drifting off the top.
  for (let i = 0; i < 3; i++) {
    const px = top.x + sway + (i - 1) * wTop * 0.9 + Math.sin(timeSec * 0.5 + i * 2) * 6;
    const py = top.y - i * wTop * 0.35;
    ctx.globalAlpha = 0.22 - i * 0.05;
    ctx.fillStyle = '#9a8a7e';
    ctx.beginPath();
    ctx.ellipse(px, py, wTop * (0.8 - i * 0.15), wTop * 0.4, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawBillboard(ctx, cam, x, y, z, draw) {
  const p = project(cam, { x, y, z });
  if (!p) return;
  draw(p);
}

function drawDepot(ctx, cam, timeSec) {
  // Beacon beam above the depot so it can be found from far away.
  const topPt = project(cam, { x: FUEL_DEPOT.x, y: FUEL_DEPOT.y + 480, z: FUEL_DEPOT.z });
  const basePt = project(cam, { x: FUEL_DEPOT.x, y: FUEL_DEPOT.y, z: FUEL_DEPOT.z });
  if (topPt && basePt) {
    ctx.save();
    ctx.strokeStyle = 'rgba(255, 122, 42, 0.35)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(basePt.x, basePt.y);
    ctx.lineTo(topPt.x, topPt.y);
    ctx.stroke();
    ctx.restore();
  }
  drawBillboard(ctx, cam, FUEL_DEPOT.x, FUEL_DEPOT.y, FUEL_DEPOT.z, (p) => {
    const r = Math.max(10, 34 * p.scale);
    ctx.save();
    ctx.globalAlpha = 0.95;
    ctx.fillStyle = '#ff7a2a';
    ctx.beginPath();
    ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.font = `bold ${Math.max(9, Math.round(r * 0.42))}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('FUEL', p.x, p.y);
    ctx.strokeStyle = '#ffd23e';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(p.x, p.y, r + 5 + Math.sin(timeSec * 3) * 2, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  });
}

function drawMailPosts(ctx, cam, s) {
  MAIL_POSTS.forEach((post, i) => {
    drawBillboard(ctx, cam, post.x, post.y + 26, post.z, (p) => {
      const done = s.mailDone[i];
      ctx.save();
      ctx.fillStyle = done ? '#7dff8a' : '#ffffff';
      ctx.fillRect(p.x - 2, p.y - 26 * p.scale, 4, 26 * p.scale);
      ctx.fillStyle = done ? '#7dff8a' : '#ff5a4e';
      ctx.beginPath();
      ctx.moveTo(p.x + 2, p.y - 26 * p.scale);
      ctx.lineTo(p.x + 18 * p.scale + 6, p.y - 20 * p.scale);
      ctx.lineTo(p.x + 2, p.y - 14 * p.scale);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    });
  });
}

function drawFerry(ctx, cam, timeSec) {
  const t = (timeSec * FERRY.speed) % 3000;
  const x = FERRY.x0 + t;
  drawBillboard(ctx, cam, x, 4, FERRY.z0, (p) => {
    const w = Math.max(6, 46 * p.scale);
    ctx.save();
    ctx.fillStyle = '#f5f5f5';
    ctx.fillRect(p.x - w / 2, p.y - w * 0.18, w, w * 0.36);
    ctx.fillStyle = '#2b6cb0';
    ctx.fillRect(p.x - w / 2, p.y - w * 0.34, w * 0.7, w * 0.18);
    ctx.strokeStyle = 'rgba(255,255,255,0.6)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(p.x - w / 2, p.y + w * 0.22);
    ctx.lineTo(p.x - w * 1.4, p.y + w * 0.34);
    ctx.moveTo(p.x - w / 2, p.y + w * 0.22);
    ctx.lineTo(p.x - w * 1.4, p.y + w * 0.10);
    ctx.stroke();
    ctx.restore();
  });
}

function drawBirds(ctx, cam, timeSec) {
  for (const flock of BIRDS) {
    for (let i = 0; i < flock.count; i++) {
      const bx = flock.x + i * 26 - Math.sin(timeSec * 0.5 + i) * 8;
      const bz = flock.z + (i % 3) * 30;
      const by = flock.y + Math.sin(timeSec * 1.2 + i * 1.7) * 6;
      const p = project(cam, { x: bx, y: by, z: bz });
      if (!p) continue;
      const w = Math.max(3, 9 * p.scale);
      const flap = Math.sin(timeSec * 6 + i * 2) * w * 0.5;
      ctx.save();
      ctx.strokeStyle = '#2b3a4a';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(p.x - w, p.y - flap);
      ctx.lineTo(p.x, p.y);
      ctx.lineTo(p.x + w, p.y - flap);
      ctx.stroke();
      ctx.restore();
    }
  }
}

// The hero aircraft, drawn from behind-above in chase view.
function drawPlaneChase(ctx, cam, s) {
  const W = cam.W, H = cam.H;
  const cx = W / 2, cy = H * 0.56;
  const shakeX = s.shake > 0 ? (Math.random() - 0.5) * 6 * s.shake : 0;
  const shakeY = s.shake > 0 ? (Math.random() - 0.5) * 6 * s.shake : 0;
  const scale = 0.92;
  ctx.save();
  ctx.translate(cx + shakeX, cy + shakeY);
  ctx.rotate((s.bankDeg * Math.PI) / 180);
  ctx.scale(scale, scale);
  // Tailplane + fin sit at the TAIL (bottom of the sprite, nearest the
  // camera in chase view); the nose and canopy are at the top (far).
  ctx.fillStyle = PALETTE.planeOrange;
  ctx.beginPath();
  ctx.moveTo(-52, 52);
  ctx.lineTo(52, 52);
  ctx.lineTo(44, 62);
  ctx.lineTo(-44, 62);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = PALETTE.planeDark;
  ctx.beginPath();
  ctx.moveTo(-6, 58);
  ctx.lineTo(-16, 92);
  ctx.lineTo(12, 92);
  ctx.lineTo(14, 58);
  ctx.closePath();
  ctx.fill();
  // Tail strobe (blinks).
  if (Math.sin(s.timeSec * 6) > 0.2) {
    ctx.fillStyle = '#ffffff';
    ctx.beginPath(); ctx.arc(0, 94, 4, 0, Math.PI * 2); ctx.fill();
  }
  // Main wing (wide, slight dihedral).
  ctx.fillStyle = PALETTE.planeOrange;
  ctx.beginPath();
  ctx.moveTo(-150, 6);
  ctx.lineTo(-30, -6);
  ctx.lineTo(30, -6);
  ctx.lineTo(150, 6);
  ctx.lineTo(138, 20);
  ctx.lineTo(-138, 20);
  ctx.closePath();
  ctx.fill();
  // Wingtip nav lights.
  ctx.fillStyle = '#ff2a2a';
  ctx.beginPath(); ctx.arc(-146, 12, 5, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#2aff5a';
  ctx.beginPath(); ctx.arc(146, 12, 5, 0, Math.PI * 2); ctx.fill();
  // Fuselage: tapered body, cream belly, orange top.
  ctx.fillStyle = PALETTE.planeOrange;
  ctx.beginPath();
  ctx.moveTo(-16, -92);
  ctx.quadraticCurveTo(-26, -30, -20, 42);
  ctx.quadraticCurveTo(-14, 62, 0, 64);
  ctx.quadraticCurveTo(14, 62, 20, 42);
  ctx.quadraticCurveTo(26, -30, 16, -92);
  ctx.quadraticCurveTo(0, -100, -16, -92);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = PALETTE.planeCream;
  ctx.beginPath();
  ctx.moveTo(-19, 10);
  ctx.lineTo(19, 10);
  ctx.lineTo(15, 58);
  ctx.quadraticCurveTo(0, 64, -15, 58);
  ctx.closePath();
  ctx.fill();
  // Canopy (dark glass).
  ctx.fillStyle = '#1c2f42';
  ctx.beginPath();
  ctx.ellipse(0, -58, 11, 26, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.35)';
  ctx.beginPath();
  ctx.ellipse(-3, -66, 4, 12, 0.2, 0, Math.PI * 2);
  ctx.fill();
  // Tail fin + tailplane. (Drawn in the tail block above, near the camera.)
  // Registration on the wing.
  ctx.fillStyle = '#2b3a4a';
  ctx.font = 'bold 13px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('PK-EMI', 0, 16);
  ctx.restore();
}

// Cockpit view: dashboard with lit gauges over the windscreen.
function drawCockpit(ctx, cam, s) {
  const W = cam.W, H = cam.H;
  const panelY = H * 0.66;
  // Windscreen pillars.
  ctx.fillStyle = '#1c2f42';
  ctx.fillRect(0, 0, 26, H);
  ctx.fillRect(W - 26, 0, 26, H);
  ctx.beginPath();
  ctx.moveTo(W * 0.5 - 9, 0);
  ctx.lineTo(W * 0.5 + 9, 0);
  ctx.lineTo(W * 0.5 + 6, panelY);
  ctx.lineTo(W * 0.5 - 6, panelY);
  ctx.closePath();
  ctx.fill();
  // Nose tip.
  ctx.fillStyle = PALETTE.planeOrange;
  ctx.beginPath();
  ctx.moveTo(W * 0.5 - 60, H);
  ctx.lineTo(W * 0.5, panelY + 26);
  ctx.lineTo(W * 0.5 + 60, H);
  ctx.closePath();
  ctx.fill();
  // Dashboard panel.
  const g = ctx.createLinearGradient(0, panelY, 0, H);
  g.addColorStop(0, '#232c38');
  g.addColorStop(1, '#10161f');
  ctx.fillStyle = g;
  ctx.fillRect(0, panelY, W, H - panelY);
  ctx.strokeStyle = '#ffd23e';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(0, panelY);
  ctx.lineTo(W, panelY);
  ctx.stroke();
  // Gauges: altimeter, airspeed, heading.
  const gauges = [
    { x: W * 0.30, label: 'ALT', value: Math.round(s.y * 3.28084), max: 3000, unit: 'FT' },
    { x: W * 0.50, label: 'SPD', value: Math.round(s.speedKts), max: 220, unit: 'KT' },
    { x: W * 0.70, label: 'HDG', value: Math.round(s.headingDeg), max: 360, unit: 'DEG' },
  ];
  for (const gg of gauges) {
    const r = 52;
    const cy = panelY + 78;
    ctx.save();
    ctx.fillStyle = '#0b1220';
    ctx.strokeStyle = '#e8e8e8';
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(gg.x, cy, r, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    // Lit dial ticks.
    ctx.strokeStyle = '#ffd23e';
    ctx.lineWidth = 2;
    for (let i = 0; i <= 10; i++) {
      const a = Math.PI * 0.75 + (i / 10) * Math.PI * 1.5;
      ctx.beginPath();
      ctx.moveTo(gg.x + Math.cos(a) * (r - 8), cy + Math.sin(a) * (r - 8));
      ctx.lineTo(gg.x + Math.cos(a) * (r - 2), cy + Math.sin(a) * (r - 2));
      ctx.stroke();
    }
    const frac = Math.min(1, gg.value / gg.max);
    const na = Math.PI * 0.75 + frac * Math.PI * 1.5;
    ctx.strokeStyle = '#ff5a4e';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(gg.x, cy);
    ctx.lineTo(gg.x + Math.cos(na) * (r - 12), cy + Math.sin(na) * (r - 12));
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 22px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(String(gg.value), gg.x, cy + 8);
    ctx.font = 'bold 13px system-ui, sans-serif';
    ctx.fillStyle = '#ffd23e';
    ctx.fillText(`${gg.label} ${gg.unit}`, gg.x, cy + r + 22);
    ctx.restore();
  }
  // Fuel gauge bar on the dashboard.
  const fx = W * 0.86, fy = panelY + 40;
  ctx.fillStyle = '#0b1220';
  ctx.fillRect(fx, fy, 26, 110);
  ctx.fillStyle = s.fuel < 25 ? '#ff5a4e' : '#7dff8a';
  const fh = 110 * (s.fuel / 100);
  ctx.fillRect(fx, fy + 110 - fh, 26, fh);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 13px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('FUEL', fx + 13, fy + 128);
  ctx.fillText(`${Math.round(s.fuel)}%`, fx + 13, fy - 8);
  // Side labels so the dashboard reads as flown, not empty.
  ctx.textAlign = 'left';
  ctx.fillStyle = '#ffd23e';
  ctx.font = 'bold 14px system-ui, sans-serif';
  ctx.fillText('COM 118.10', 44, panelY + 52);
  ctx.fillStyle = '#ffffff';
  ctx.font = '14px system-ui, sans-serif';
  ctx.fillText('NAV 112.50  •  ATIS EMBER', 44, panelY + 76);
  ctx.fillText('SARI — EMBER TOWER', 44, panelY + 100);
  ctx.textAlign = 'right';
  ctx.fillStyle = '#ffd23e';
  ctx.font = 'bold 14px system-ui, sans-serif';
  ctx.fillText('FLAPS UP', W - 190, panelY + 52);
  ctx.fillStyle = '#ffffff';
  ctx.font = '14px system-ui, sans-serif';
  ctx.fillText('GEAR DOWN', W - 190, panelY + 76);
  ctx.fillText('HULL ' + Math.round(s.hull) + '%', W - 190, panelY + 100);
  ctx.textAlign = 'left';
}

// Full world render. Returns the camera (HUD needs it for nothing — HUD is screen-space).
export function renderWorld(ctx, s, W, H, timeSec) {
  const cam = cameraFor(s, W, H);
  ctx.save();
  // Slight horizon tilt with bank (camera never fights the pilot: small factor).
  ctx.translate(W / 2, H * 0.55);
  ctx.rotate((-s.bankDeg * 0.12 * Math.PI) / 180);
  ctx.translate(-W / 2, -H * 0.55);
  drawSky(ctx, cam, s);
  // Far clouds before terrain; near clouds after.
  for (const c of CLOUDS) {
    const d = Math.hypot(c.x - s.x, c.z - s.z);
    if (d > 2600) drawCloud(ctx, cam, c, timeSec);
  }
  drawTerrain(ctx, cam, s);
  drawRunway(ctx, cam);
  for (const c of CLOUDS) {
    const d = Math.hypot(c.x - s.x, c.z - s.z);
    if (d <= 2600) drawCloud(ctx, cam, c, timeSec);
  }
  // Rings (uncollected first, then collected as green).
  for (let i = 0; i < RINGS.length; i++) drawRing(ctx, cam, RINGS[i], s.ringsDone[i], timeSec);
  for (const c of ASH_COLUMNS) drawAshColumn(ctx, cam, c, timeSec);
  drawDepot(ctx, cam, timeSec);
  drawMailPosts(ctx, cam, s);
  drawFerry(ctx, cam, timeSec);
  drawBirds(ctx, cam, timeSec);
  ctx.restore();
  // Aircraft / cockpit on top (not tilted with the world).
  if (s.cameraMode === 'cockpit') drawCockpit(ctx, cam, s);
  else drawPlaneChase(ctx, cam, s);
  return cam;
}
