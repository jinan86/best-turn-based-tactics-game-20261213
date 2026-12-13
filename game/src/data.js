// Emberward — static game data: terrain, unit classes, and the three missions.
// Everything here is plain data; the engine in engine.js interprets it.

export const COLS = 14;
export const ROWS = 10;

// Terrain legend used by the ASCII maps below.
//   cost   movement points to enter (Infinity = impassable)
//   def    bonus added to a defender standing here
//   avoid  hit-chance penalty for attackers shooting into this tile
//   heal   HP restored at the start of the owner's phase
export const TERRAIN = {
  '.': { name: 'Ember Plain', cost: 1, def: 0, avoid: 0, heal: 0 },
  '-': { name: 'Old Road', cost: 1, def: 0, avoid: 0, heal: 0 },
  F: { name: 'Thornwood', cost: 2, def: 2, avoid: 15, heal: 0 },
  H: { name: 'Ashen Hill', cost: 2, def: 1, avoid: 10, heal: 0 },
  '~': { name: 'River Sarn', cost: Infinity, def: 0, avoid: 0, heal: 0 },
  '=': { name: 'Stone Bridge', cost: 1, def: 0, avoid: 0, heal: 0 },
  '+': { name: 'Warden Fort', cost: 1, def: 3, avoid: 20, heal: 3 },
  '^': { name: 'Cinder Rock', cost: Infinity, def: 0, avoid: 0, heal: 0 },
};

// Unit classes. rng is [min, max] Manhattan distance. skill names the
// class action described in engine.js; spd drives the turn-order bar.
export const CLASSES = {
  knight: {
    label: 'Knight', hp: 32, atk: 11, def: 6, mov: 4, rng: [1, 1], spd: 5,
    skill: 'Aegis Wall', skillText: 'Raise shield: +4 DEF until next round.',
    color: '#4a7fc9', trim: '#d8b45a', weapon: 'sword',
  },
  archer: {
    label: 'Archer', hp: 23, atk: 10, def: 3, mov: 5, rng: [2, 3], spd: 8,
    skill: 'Piercing Shot', skillText: 'A shot that ignores all DEF.',
    color: '#3f9e63', trim: '#e8dcc0', weapon: 'bow',
  },
  mage: {
    label: 'Ember Mage', hp: 21, atk: 12, def: 2, mov: 4, rng: [1, 2], spd: 6,
    skill: 'Ember Nova', skillText: 'Blast a tile and all beside it.',
    color: '#9b59c9', trim: '#ffb347', weapon: 'staff',
  },
  healer: {
    label: 'Lantern Healer', hp: 22, atk: 6, def: 3, mov: 5, rng: [1, 2], spd: 7,
    skill: 'Mend', skillText: 'Restore 12 HP to an ally in range.',
    color: '#e8e3d5', trim: '#d8b45a', weapon: 'lantern',
  },
  cavalry: {
    label: 'Lance Rider', hp: 29, atk: 11, def: 4, mov: 7, rng: [1, 1], spd: 9,
    skill: 'Lance Charge', skillText: 'Bonus damage for tiles ridden.',
    color: '#c96a4a', trim: '#f0e0c8', weapon: 'lance',
  },
  husk: {
    label: 'Ash Husk', hp: 20, atk: 9, def: 2, mov: 4, rng: [1, 1], spd: 4,
    skill: 'Rust Claw', skillText: 'A shambling ember husk.',
    color: '#7a6a5a', trim: '#c9452e', weapon: 'claw',
  },
  spitter: {
    label: 'Cinder Spitter', hp: 17, atk: 9, def: 1, mov: 4, rng: [2, 2], spd: 6,
    skill: 'Cinder Spit', skillText: 'Lobs burning cinders.',
    color: '#8a5a3a', trim: '#ff8c42', weapon: 'spit',
  },
  brute: {
    label: 'Slag Brute', hp: 34, atk: 12, def: 4, mov: 3, rng: [1, 1], spd: 3,
    skill: 'Slag Slam', skillText: 'Slow, huge, and furious.',
    color: '#5a4a52', trim: '#c9452e', weapon: 'club',
  },
  shade: {
    label: 'Ember Shade', hp: 18, atk: 10, def: 2, mov: 6, rng: [1, 1], spd: 10,
    skill: 'Shade Strike', skillText: 'Fast as falling ash.',
    color: '#3a3f5c', trim: '#ff6b4a', weapon: 'dagger',
  },
  boss: {
    label: 'Ashlord Vex', hp: 42, atk: 13, def: 5, mov: 4, rng: [1, 2], spd: 7,
    skill: 'Pyre Brand', skillText: 'Lord of the cold pyres.',
    color: '#2e2438', trim: '#ff5722', weapon: 'brand',
  },
};

// The five wardens the player commands in every mission.
export const WARDENS = [
  { cls: 'knight', name: 'Kael' },
  { cls: 'archer', name: 'Mira' },
  { cls: 'mage', name: 'Sol' },
  { cls: 'healer', name: 'Wren' },
  { cls: 'cavalry', name: 'Bram' },
];

// Three missions. Player start tiles are given per warden in WARDENS order;
// enemies list [class, name, x, y].
export const MISSIONS = [
  {
    name: 'Mission 1 — The Ashen Ford',
    objective: 'Defeat all enemies',
    intro: 'Husks hold the bridge over the River Sarn. Cross and clear the ford.',
    map: [
      '....F..~...F..',
      '..F....~..H...',
      '....H..~......',
      '..F....~..F.H.',
      '-------=------',
      '....F..~...F..',
      '.H.....~....H.',
      '....F..~..F...',
      '..+....~......',
      '....H..~..F.+.',
    ],
    starts: [[2, 4], [1, 3], [1, 5], [0, 4], [2, 6]],
    enemies: [
      ['husk', 'Husk', 9, 4],
      ['husk', 'Husk', 10, 3],
      ['spitter', 'Spitter', 11, 5],
      ['shade', 'Shade', 10, 6],
      ['brute', 'Brute', 11, 4],
      ['husk', 'Husk', 12, 7],
      ['spitter', 'Spitter', 12, 2],
    ],
  },
  {
    name: 'Mission 2 — Thornwood Hollow',
    objective: 'Defeat all enemies',
    intro: 'Shades nest in the thornwood. Forest cover cuts both ways — use it.',
    map: [
      '.FF...F...FF..',
      '.F..H...F...F.',
      '...FF....HH...',
      'F....+....F...',
      '..F......F..H.',
      '....F.F.......',
      '.H....F...FF..',
      '...F......F...',
      '..+..F.H......',
      '.F......F..+F.',
    ],
    starts: [[1, 4], [0, 3], [1, 5], [0, 5], [2, 4]],
    enemies: [
      ['shade', 'Shade', 9, 3],
      ['shade', 'Shade', 10, 5],
      ['husk', 'Husk', 8, 4],
      ['spitter', 'Spitter', 11, 4],
      ['brute', 'Brute', 10, 6],
      ['husk', 'Husk', 9, 7],
      ['spitter', 'Spitter', 12, 2],
      ['shade', 'Shade', 12, 7],
    ],
  },
  {
    name: 'Mission 3 — Cinder Peak',
    objective: 'Rout Ashlord Vex',
    intro: 'The Ashlord waits on the peak fort. Bring the lanterns home.',
    map: [
      '^^...H....^^..',
      '^..F....H...^.',
      '...HH..F......',
      '.F....^^..H...',
      '....H.....+...',
      '..F.....H.....',
      '.....^^....F..',
      '.H......F.....',
      '...+...H....F.',
      '....F......+..',
    ],
    starts: [[1, 4], [0, 3], [1, 5], [0, 4], [2, 6]],
    enemies: [
      ['husk', 'Husk', 8, 4],
      ['shade', 'Shade', 9, 3],
      ['spitter', 'Spitter', 10, 6],
      ['brute', 'Brute', 9, 5],
      ['shade', 'Shade', 11, 4],
      ['spitter', 'Spitter', 12, 7],
      ['boss', 'Ashlord Vex', 10, 4],
    ],
  },
];
