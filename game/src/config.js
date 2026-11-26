// AURORA COURIER — Island Ring Run. A golden-hour courier flight game.
// Fly the prop plane KAKATUA-7 through glowing rings over an island chain,
// deliver the parcels, and land on the runway before the fuel runs out.
// Chase view, vanilla canvas 2D, no libraries, no network.

// Canvas the game draws on (screenshots are 1280 x 720).
var VIEW_W = 1280;
var VIEW_H = 720;

// Fixed simulation step (seconds).
var STEP = 1 / 60;

// How far ahead the camera sees (world units); objects past this are not drawn.
var VIEW_DIST = 5200;
// Perspective strength: bigger = flatter, smaller = stronger depth.
var FOCAL = 900;
// Horizon line on screen (pixels from the top).
var HORIZON_Y = 330;

// The three legs (routes). Each leg is 12 rings + one runway landing.
var LEGS = [
  { name: 'PALM', island: 'Pulau Palm', rings: 12, time: 75, wind: 0, gust: 0, storm: false, ringR: 95, speed: 150 },
  { name: 'CORAL', island: 'Pulau Coral', rings: 12, time: 75, wind: 26, gust: 0, storm: false, ringR: 85, speed: 160 },
  { name: 'STORM', island: 'Pulau Storm', rings: 12, time: 90, wind: 40, gust: 55, storm: true, ringR: 80, speed: 170 },
];

// Flight model.
var PLANE = {
  minSpeed: 70, maxSpeed: 230, cruise: 150,
  climb: 260, // ft per second at full climb
  turn: 620, // lateral units per second at full steer
  minAlt: 120, // ft — below this over land you crash
  maxAlt: 2600,
  ringGap: 430, // world units between rings
};

// Scoring.
var SCORE = {
  ringBase: 100, // x combo multiplier
  ringCoin: 15,
  parcelCoin: 25,
  legBonus: 500,
  perfectBonus: 250, // all 12 rings in a leg
  fuelPerRing: 9, // fuel points back per ring
  fuelDrain: 0.5, // fuel points per second at cruise (faster = more)
};

// Upgrades drafted between legs (pick 1 of 3, keys 1-3).
var UPGRADES = [
  { key: '1', name: 'BIG TANK', desc: '+40% fuel capacity', apply: 'tank' },
  { key: '2', name: 'TURBO PROP', desc: '+15% top speed', apply: 'speed' },
  { key: '3', name: 'RING MAGNET', desc: '+25% ring radius', apply: 'magnet' },
];
var REROLL_COST = 25;

// Lives, fuel, grades.
var LIVES = 3;
var FUEL_MAX = 100;
var BEST_KEY = 'auroraCourierBest';
var RUNS_KEY = 'auroraCourierRuns';

// Grade thresholds on final score (a full 3-leg perfect run scores ~22,000).
var GRADES = [
  { min: 18000, grade: 'S' },
  { min: 12000, grade: 'A' },
  { min: 8000, grade: 'B' },
  { min: 4500, grade: 'C' },
  { min: 0, grade: 'D' },
];
