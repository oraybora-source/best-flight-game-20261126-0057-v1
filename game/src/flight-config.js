// flight-config.js — constants for EMBER ISLES AIR MAIL.
// One job: every tunable number, palette entry, island, ring and depot of the game.
// All units: metres, seconds, knots (speed), feet (altitude shown), degrees (heading).

export const VIEW = { width: 1280, height: 720, fovDeg: 74 };

export const PALETTE = {
  skyTop: '#2e5a8f',
  skyMid: '#7fa8c9',
  skyHorizon: '#ffb347',
  sunCore: '#fff3c4',
  sunGlow: '#ff9a3c',
  seaDeep: '#14506e',
  seaShallow: '#2e7d9e',
  seaSun: '#ffcf7d',
  sand: '#d9c08a',
  grass: '#5f8f4d',
  forest: '#3a6b38',
  rock: '#8a6f5c',
  ash: '#6b5a52',
  crater: '#ff7a2a',
  cloudLight: '#ffe9d6',
  cloudShadow: '#b9c4d6',
  ringGold: '#ffd23e',
  ringDone: '#7dff8a',
  hudPanel: 'rgba(10, 22, 38, 0.72)',
  hudPanelEdge: '#ffd23e',
  hudText: '#ffffff',
  hudAmber: '#ffb347',
  hudDanger: '#ff5a4e',
  hudGood: '#7dff8a',
  planeOrange: '#ff7a2a',
  planeCream: '#fff3d6',
  planeDark: '#2b3a4a',
};

// Islands of the Ember Isles archipelago (fictional names).
// Each island: centre (x east, z north), radius, peak height, kind.
export const ISLANDS = [
  { name: 'Pulau Api', x: 0, z: -1600, radius: 1500, peak: 480, kind: 'volcano' },
  { name: 'Pulau Kabut', x: -2400, z: 900, radius: 950, peak: 190, kind: 'green' },
  { name: 'Pulau Karang', x: 2500, z: 1300, radius: 1150, peak: 250, kind: 'green' },
];

// The runway sits on a flat shelf on Pulau Karang's south shore, approached
// over the sea from the south (heading north, so the strip is visible on
// final — a strip behind the island's ridge would be hidden from approach).
export const RUNWAY = {
  name: 'Runway 36 Ember Field',
  x: 2500, z: 2350, headingDeg: 0, length: 620, width: 46, elevation: 26,
};

// Twelve rings: the Ring Run mission. Each ring: centre, radius, heading of approach.
export const RINGS = [
  { x: 0, y: 260, z: -300, r: 55 },
  { x: 700, y: 300, z: -1100, r: 55 },
  { x: -600, y: 330, z: -1900, r: 55 },
  { x: 0, y: 380, z: -2600, r: 55 },
  { x: -1400, y: 260, z: -400, r: 55 },
  { x: -2300, y: 220, z: 500, r: 55 },
  { x: -1800, y: 240, z: 1500, r: 55 },
  { x: -400, y: 280, z: 1600, r: 55 },
  { x: 900, y: 260, z: 1500, r: 55 },
  { x: 2000, y: 240, z: 1100, r: 55 },
  { x: 1400, y: 220, z: 600, r: 55 },
  { x: 2500, y: 180, z: -300, r: 55 },
];

// Mail posts: fly low over each to deliver one letter (Air Mail mission).
export const MAIL_POSTS = [
  { name: 'Api Post', x: 300, z: -900, y: 120 },
  { name: 'Kabut Post', x: -2400, z: 900, y: 110 },
  { name: 'Karang Post', x: 2500, z: 1300, y: 110 },
];

// Fuel depot: a floating refuel platform in the lagoon between Pulau Kabut
// and the ring route — the decision point of the sortie.
export const FUEL_DEPOT = { x: -1200, z: 800, y: 150, r: 70 };

// Volcanic ash columns: cylinders of damage. Centre x/z, radius, base/top height.
export const ASH_COLUMNS = [
  { x: 150, z: -1600, r: 130, base: 380, top: 1500 },
  { x: -350, z: -1400, r: 90, base: 300, top: 1100 },
];

// Ferry crossing the lagoon (moving scenery, never a collision).
export const FERRY = { x0: -1200, z0: 2200, x1: 1800, z1: 2200, speed: 22 };

// Bird flocks (moving scenery).
export const BIRDS = [
  { x: -800, y: 300, z: 400, count: 7 },
  { x: 1500, y: 340, z: -600, count: 5 },
];

// Plane tuning (arcade flight model).
export const PLANE = {
  maxSpeedKts: 210,
  cruiseSpeedKts: 140,
  stallSpeedKts: 62,
  maxFuel: 100,
  // Fuel burn per second at full throttle; boost multiplies burn.
  burnPerSec: 0.55,
  boostBurnMult: 2.4,
  boostSpeedMult: 1.35,
  turnRateDegPerSec: 42,
  climbRateMs: 26,
  maxHull: 100,
  ringFuelBonus: 5,
  depotFuelBonus: 40,
};

// Mission text shown on the HUD.
export const MISSIONS = {
  ringRun: { label: 'RING RUN', total: 12 },
  airMail: { label: 'AIR MAIL', total: 3 },
};
