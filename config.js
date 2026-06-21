// Shared game configuration. Loaded by the server and also sent to clients
// at match start so the UI can build buttons / labels without hardcoding.

const W = 1000;            // battlefield width in "progress" units
const BASE_HP = 2500;
const POP_CAP = 18;        // max live units per side
const SPACING = 30;        // min gap between friendly units (progress units)
const SPAWN_CD = 0.9;      // seconds between unit spawns from the queue
const QUEUE_MAX = 6;
const TURRET_SLOTS = 4;
const START_GOLD = 180;

const AGES = ['Stone', 'Castle', 'Modern', 'Future'];
const EVOLVE_XP = [1200, 4200, 13000]; // xp needed to reach age 1, 2, 3

// gold income per second, scales with age
const income = (age) => 16 + age * 7;

const UNITS = {
  club:    { age: 0, cost: 55,   reward: 30,  hp: 120,  dmg: 18,  range: 16,  speed: 46, cd: 0.9,  name: 'Clubman',  melee: true  },
  sling:   { age: 0, cost: 95,   reward: 55,  hp: 80,   dmg: 22,  range: 150, speed: 40, cd: 1.4,  name: 'Slinger',  melee: false },
  knight:  { age: 1, cost: 170,  reward: 95,  hp: 340,  dmg: 38,  range: 18,  speed: 44, cd: 1.0,  name: 'Knight',   melee: true  },
  archer:  { age: 1, cost: 230,  reward: 130, hp: 170,  dmg: 42,  range: 185, speed: 38, cd: 1.2,  name: 'Archer',   melee: false },
  rifle:   { age: 2, cost: 380,  reward: 210, hp: 520,  dmg: 66,  range: 200, speed: 50, cd: 0.85, name: 'Rifleman', melee: false },
  tank:    { age: 2, cost: 640,  reward: 360, hp: 1500, dmg: 120, range: 150, speed: 34, cd: 1.5,  name: 'Tank',     melee: false },
  trooper: { age: 3, cost: 760,  reward: 430, hp: 1100, dmg: 135, range: 240, speed: 54, cd: 0.8,  name: 'Trooper',  melee: false },
  mech:    { age: 3, cost: 1300, reward: 760, hp: 3000, dmg: 270, range: 210, speed: 36, cd: 1.4,  name: 'Mech',     melee: false },
};

const TURRETS = {
  t0: { age: 0, cost: 320,  dmg: 14,  range: 260, cd: 0.7,  name: 'Catapult' },
  t1: { age: 1, cost: 760,  dmg: 34,  range: 300, cd: 0.6,  name: 'Ballista' },
  t2: { age: 2, cost: 1600, dmg: 78,  range: 350, cd: 0.45, name: 'Cannon'   },
  t3: { age: 3, cost: 3200, dmg: 165, range: 400, cd: 0.35, name: 'Laser'    },
};

const CONFIG = {
  W, BASE_HP, POP_CAP, SPACING, SPAWN_CD, QUEUE_MAX, TURRET_SLOTS,
  START_GOLD, AGES, EVOLVE_XP, UNITS, TURRETS,
};

module.exports = { CONFIG, income };
