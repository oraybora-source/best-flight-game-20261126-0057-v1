// flight-world.js — the Ember Isles terrain, runway, rings and hazards.
// One job: answer "what is here?" for any (x, z): ground height, colours, and
// the positions of rings, mail posts, the fuel depot and the ash columns.

import { ISLANDS, RUNWAY, RINGS, MAIL_POSTS, FUEL_DEPOT, ASH_COLUMNS } from './flight-config.js';

// Deterministic value noise (seeded, no Math.random in world shape).
function hash2(ix, iz) {
  let h = (ix * 374761393 + iz * 668265263) | 0;
  h = (h ^ (h >> 13)) | 0;
  h = Math.imul(h, 1274126177);
  h = (h ^ (h >> 16)) >>> 0;
  return h / 4294967295;
}
function smooth(t) { return t * t * (3 - 2 * t); }
function noise2(x, z) {
  const ix = Math.floor(x), iz = Math.floor(z);
  const fx = x - ix, fz = z - iz;
  const a = hash2(ix, iz), b = hash2(ix + 1, iz);
  const c = hash2(ix, iz + 1), d = hash2(ix + 1, iz + 1);
  const u = smooth(fx), v = smooth(fz);
  return (a * (1 - u) + b * u) * (1 - v) + (c * (1 - u) + d * u) * v;
}

// Height of the ground in metres at (x, z). Sea level is 0.
export function groundHeight(x, z) {
  let h = 0;
  for (const isl of ISLANDS) {
    const dx = x - isl.x, dz = z - isl.z;
    const d = Math.sqrt(dx * dx + dz * dz) / isl.radius;
    if (d >= 1) continue;
    // Smooth island profile: flat beach rim, rising cone, crater dip for the volcano.
    const profile = Math.pow(Math.cos(d * Math.PI * 0.5), 0.85);
    let islandH = isl.peak * profile;
    if (isl.kind === 'volcano' && d < 0.16) {
      islandH -= isl.peak * 0.35 * (1 - d / 0.16); // crater bowl
    }
    h += islandH;
  }
  // Gentle rolling noise on land only.
  if (h > 2) {
    h += (noise2(x * 0.004, z * 0.004) - 0.5) * 26;
    h += (noise2(x * 0.02 + 7, z * 0.02 + 3) - 0.5) * 7;
  }
  return Math.max(0, h);
}

// Flattened shelf under the runway so the strip sits on level ground.
// The box is rotated with the runway heading: length along the heading.
export function runwayFlatten(x, z) {
  const hdg = (RUNWAY.headingDeg * Math.PI) / 180;
  const fx = Math.sin(hdg), fz = -Math.cos(hdg);
  const dx = x - RUNWAY.x, dz = z - RUNWAY.z;
  const along = Math.abs(dx * fx + dz * fz);
  const across = Math.abs(dx * -fz + dz * fx);
  if (along > RUNWAY.length / 2 + 160 || across > RUNWAY.width / 2 + 160) return null;
  return RUNWAY.elevation;
}

export function terrainHeight(x, z) {
  const flat = runwayFlatten(x, z);
  const g = groundHeight(x, z);
  if (flat === null) return g;
  const hdg = (RUNWAY.headingDeg * Math.PI) / 180;
  const fx = Math.sin(hdg), fz = -Math.cos(hdg);
  const dx = x - RUNWAY.x, dz = z - RUNWAY.z;
  const along = Math.abs(dx * fx + dz * fz) / (RUNWAY.length / 2 + 160);
  const across = Math.abs(dx * -fz + dz * fx) / (RUNWAY.width / 2 + 160);
  const edge = Math.max(along, across);
  const blend = edge < 0.6 ? 1 : Math.max(0, 1 - (edge - 0.6) / 0.4);
  return g * (1 - blend) + flat * blend;
}

// Colour of the ground at a point, by height and island kind.
export function groundColour(x, z, h) {
  const nearVolcano = Math.hypot(x - ISLANDS[0].x, z - ISLANDS[0].z) < ISLANDS[0].radius * 0.85;
  if (h < 6) return '#d9c08a'; // sand
  if (h < 14) return '#c9b078'; // dry beach grass
  if (nearVolcano && h > 200) return '#6b5a52'; // ash slopes
  if (nearVolcano && h > 120) return '#7d6a58'; // scorched rock
  if (h > 230) return '#8a6f5c'; // high rock
  if (h > 150) return '#4d7a44'; // high grass
  // Patchy forest: deterministic mottling.
  const m = noise2(x * 0.01, z * 0.01);
  if (m > 0.62) return '#3a6b38';
  return '#5f8f4d';
}

// Slope shading: darken faces that tilt away from the sunrise (east).
export function shadeFor(x, z, base) {
  const e = 24;
  const slope = (terrainHeight(x + e, z) - terrainHeight(x - e, z)) / (2 * e);
  const f = 1 - Math.max(-0.22, Math.min(0.22, slope * 0.9));
  return shadeHex(base, f);
}

export function shadeHex(hex, f) {
  let r, g, b;
  if (hex.startsWith('rgb')) {
    [r, g, b] = hex.slice(4, -1).split(',').map(Number);
  } else {
    r = parseInt(hex.slice(1, 3), 16);
    g = parseInt(hex.slice(3, 5), 16);
    b = parseInt(hex.slice(5, 7), 16);
  }
  const cl = (v) => Math.max(0, Math.min(255, Math.round(v * f)));
  return `rgb(${cl(r)},${cl(g)},${cl(b)})`;
}

// World queries used by physics and rendering.
export function ringAt(i) { return RINGS[i]; }
export function mailPostAt(i) { return MAIL_POSTS[i]; }
export function fuelDepot() { return FUEL_DEPOT; }
export function ashColumns() { return ASH_COLUMNS; }
export function runway() { return RUNWAY; }
export function islands() { return ISLANDS; }

// Is the point (x, y, z) inside an ash column?
export function insideAsh(x, y, z) {
  for (const c of ASH_COLUMNS) {
    const d = Math.hypot(x - c.x, z - c.z);
    if (d < c.r && y > c.base && y < c.top) return c;
  }
  return null;
}
