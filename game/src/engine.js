// Emberward — battle engine: state, movement, combat, and enemy AI.
// Pure logic with no DOM access, so the same rules drive play and the
// deterministic screenshot setups.

import { CLASSES, COLS, MISSIONS, ROWS, TERRAIN, WARDENS } from './data.js';

export const key = (x, y) => `${x},${y}`;
export const dist = (a, b) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
export const inBounds = (x, y) => x >= 0 && y >= 0 && x < COLS && y < ROWS;

// Small seeded PRNG (mulberry32) so battles and screenshots are repeatable.
export function makeRng(seed) {
  let s = seed >>> 0 || 1;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

let nextId = 1;
function makeUnit(cls, name, x, y, team) {
  const c = CLASSES[cls];
  return {
    id: nextId++, cls, name, x, y, team,
    hp: c.hp, maxHp: c.hp, atk: c.atk, def: c.def, mov: c.mov,
    rng: c.rng, spd: c.spd, acted: false, movedTiles: 0, guard: 0,
    px: x, py: y, flash: 0, dead: false,
  };
}

export function newBattle(missionIndex, seed = 1) {
  const mission = MISSIONS[missionIndex];
  nextId = 1;
  const units = [];
  WARDENS.forEach((w, i) => {
    const [x, y] = mission.starts[i];
    units.push(makeUnit(w.cls, w.name, x, y, 'player'));
  });
  for (const [cls, name, x, y] of mission.enemies) {
    units.push(makeUnit(cls, name, x, y, 'enemy'));
  }
  return {
    missionIndex, mission, units,
    terrain: mission.map.map((row) => [...row]),
    round: 1, phase: 'player', // 'player' | 'enemy' | 'won' | 'lost'
    selectedId: null, mode: 'idle', // idle | moved | skill | forecast
    moveTiles: new Map(), attackTiles: new Set(), healTiles: new Set(),
    forecast: null, pendingFrom: null, skillArmed: false,
    cursor: { x: mission.starts[0][0], y: mission.starts[0][1] },
    log: [`${mission.name}`, mission.objective + '.'],
    floaters: [], rng: makeRng(seed), seed,
    banner: null, bannerT: 0, enemyQueue: [], anim: null,
    stats: { dealt: 0, taken: 0, kills: 0 },
  };
}

export const unitAt = (st, x, y) => st.units.find((u) => !u.dead && u.x === x && u.y === y);
export const byId = (st, id) => st.units.find((u) => u.id === id);
export const alive = (st, team) => st.units.filter((u) => !u.dead && u.team === team);
export const terrainAt = (st, x, y) => TERRAIN[st.terrain[y][x]];

export function logLine(st, text) {
  st.log.push(text);
  if (st.log.length > 40) st.log.shift();
}

// Dijkstra over terrain costs. Enemy-occupied tiles block passage for the
// opposing team; friendly tiles can be passed through but not stopped on.
export function reachable(st, unit) {
  const cost = new Map([[key(unit.x, unit.y), 0]]);
  const prev = new Map();
  const queue = [[0, unit.x, unit.y]];
  while (queue.length) {
    queue.sort((a, b) => a[0] - b[0]);
    const [c, x, y] = queue.shift();
    if (c > cost.get(key(x, y))) continue;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = x + dx, ny = y + dy;
      if (!inBounds(nx, ny)) continue;
      const step = terrainAt(st, nx, ny).cost;
      if (!Number.isFinite(step)) continue;
      const occupant = unitAt(st, nx, ny);
      if (occupant && occupant.team !== unit.team) continue;
      const nc = c + step;
      if (nc > unit.mov) continue;
      if (nc < (cost.get(key(nx, ny)) ?? Infinity)) {
        cost.set(key(nx, ny), nc);
        prev.set(key(nx, ny), key(x, y));
        queue.push([nc, nx, ny]);
      }
    }
  }
  // Remove tiles occupied by anyone (except the unit's own start).
  for (const k of [...cost.keys()]) {
    const [x, y] = k.split(',').map(Number);
    const occ = unitAt(st, x, y);
    if (occ && occ.id !== unit.id) cost.delete(k);
  }
  return { cost, prev };
}

export function pathTo(reach, x, y) {
  const path = [];
  let k = key(x, y);
  while (k) {
    const [px, py] = k.split(',').map(Number);
    path.unshift({ x: px, y: py });
    k = reach.prev.get(k);
  }
  return path;
}

// Tiles a unit could strike from where it currently stands.
export function strikeTiles(st, unit, range = unit.rng) {
  const tiles = new Set();
  for (let y = 0; y < ROWS; y++) {
    for (let x = 0; x < COLS; x++) {
      const d = Math.abs(x - unit.x) + Math.abs(y - unit.y);
      if (d >= range[0] && d <= range[1]) tiles.add(key(x, y));
    }
  }
  return tiles;
}

export function selectUnit(st, unit) {
  st.selectedId = unit.id;
  st.mode = 'idle';
  st.skillArmed = false;
  st.forecast = null;
  st.pendingFrom = null;
  const reach = reachable(st, unit);
  st.moveTiles = reach.cost;
  st.movePrev = reach.prev;
  st.attackTiles = strikeTiles(st, unit);
  st.healTiles = unit.cls === 'healer' ? strikeTiles(st, unit, [1, 2]) : new Set();
  st.cursor = { x: unit.x, y: unit.y };
}

export function clearSelection(st) {
  st.selectedId = null;
  st.mode = 'idle';
  st.moveTiles = new Map();
  st.attackTiles = new Set();
  st.healTiles = new Set();
  st.forecast = null;
  st.skillArmed = false;
  st.pendingFrom = null;
}

// After a move, the unit may still act: refresh strike tiles from the
// new position and remember where it came from so Esc can undo the move.
export function afterMove(st, unit, from) {
  st.mode = 'moved';
  st.pendingFrom = from;
  st.moveTiles = new Map();
  st.attackTiles = strikeTiles(st, unit);
  st.healTiles = unit.cls === 'healer' ? strikeTiles(st, unit, [1, 2]) : new Set();
}

// ---- combat math -------------------------------------------------------

export function hitChance(st, attacker, defender) {
  const avoid = terrainAt(st, defender.x, defender.y).avoid;
  return Math.max(45, Math.min(100, 92 - avoid));
}

export function damageOf(st, attacker, defender, opts = {}) {
  let atk = attacker.atk + (opts.bonus || 0);
  if (st.terrain[attacker.y][attacker.x] === 'H') atk += 1; // high ground
  const def = opts.ignoreDef
    ? 0
    : defender.def + terrainAt(st, defender.x, defender.y).def + (defender.guard || 0);
  return Math.max(1, atk - def);
}

// What the forecast panel shows before the player commits to an attack.
export function forecastFor(st, attacker, defender, kind = 'attack') {
  const opts = {};
  if (kind === 'pierce') opts.ignoreDef = true;
  if (kind === 'charge') opts.bonus = Math.min(4, attacker.movedTiles);
  const dmg = damageOf(st, attacker, defender, opts);
  const hit = hitChance(st, attacker, defender);
  const d = dist(attacker, defender);
  let counter = null;
  if (defender.hp - dmg > 0 && d >= defender.rng[0] && d <= defender.rng[1] && kind !== 'nova') {
    counter = {
      dmg: damageOf(st, defender, attacker),
      hit: hitChance(st, defender, attacker),
    };
  }
  return { attackerId: attacker.id, defenderId: defender.id, kind, dmg, hit, counter };
}

function applyHit(st, attacker, defender, dmg, hit, events) {
  if (st.rng() * 100 >= hit) {
    events.push({ type: 'miss', unit: defender, text: 'MISS' });
    logLine(st, `${attacker.name} misses ${defender.name}.`);
    return 0;
  }
  defender.hp = Math.max(0, defender.hp - dmg);
  defender.flash = 1;
  events.push({ type: 'hit', unit: defender, text: `-${dmg}` });
  logLine(st, `${attacker.name} hits ${defender.name} for ${dmg}.`);
  if (attacker.team === 'player') st.stats.dealt += dmg; else st.stats.taken += dmg;
  if (defender.hp <= 0 && !defender.dead) {
    defender.dead = true;
    events.push({ type: 'death', unit: defender, text: 'DOWN' });
    logLine(st, `${defender.name} falls!`);
    if (defender.team === 'enemy') st.stats.kills += 1;
  }
  return dmg;
}

// Resolve an attack (or skill strike) plus a possible counterattack.
// Returns animation events; the caller turns them into floaters/sound.
export function resolveAttack(st, fc) {
  const attacker = byId(st, fc.attackerId);
  const defender = byId(st, fc.defenderId);
  const events = [];
  if (fc.kind === 'nova') {
    // Ember Nova splashes every enemy on or beside the target tile.
    const targets = alive(st, 'enemy').filter(
      (u) => Math.abs(u.x - defender.x) + Math.abs(u.y - defender.y) <= 1,
    );
    for (const t of targets) {
      applyHit(st, attacker, t, damageOf(st, attacker, t), hitChance(st, attacker, t), events);
    }
  } else {
    applyHit(st, attacker, defender, fc.dmg, fc.hit, events);
    if (fc.counter && !defender.dead && !attacker.dead) {
      applyHit(st, defender, attacker, fc.counter.dmg, fc.counter.hit, events);
    }
  }
  attacker.acted = true;
  checkEnd(st);
  return events;
}

export function resolveHeal(st, healer, ally) {
  const amount = Math.min(12, ally.maxHp - ally.hp);
  ally.hp += amount;
  healer.acted = true;
  logLine(st, `${healer.name} mends ${ally.name} (+${amount} HP).`);
  return [{ type: 'heal', unit: ally, text: `+${amount}` }];
}

export function checkEnd(st) {
  if (st.phase === 'won' || st.phase === 'lost') return;
  const boss = st.units.find((u) => u.cls === 'boss');
  if (alive(st, 'enemy').length === 0 || (boss && boss.dead)) {
    st.phase = 'won';
    logLine(st, 'Victory! The lanterns burn bright.');
  } else if (alive(st, 'player').length === 0) {
    st.phase = 'lost';
    logLine(st, 'The wardens have fallen...');
  }
}

// ---- phase flow --------------------------------------------------------

export function startPlayerPhase(st) {
  st.phase = 'player';
  for (const u of alive(st, 'player')) {
    u.acted = false;
    u.movedTiles = 0;
    u.guard = 0;
    const heal = terrainAt(st, u.x, u.y).heal;
    if (heal && u.hp < u.maxHp) {
      u.hp = Math.min(u.maxHp, u.hp + heal);
      logLine(st, `${u.name} recovers ${heal} HP at the fort.`);
    }
  }
  clearSelection(st);
  st.banner = 'PLAYER PHASE';
  st.bannerT = 1;
}

export function startEnemyPhase(st) {
  st.phase = 'enemy';
  clearSelection(st);
  for (const u of alive(st, 'enemy')) { u.acted = false; u.movedTiles = 0; }
  // Fastest enemies move first, matching the turn-order bar.
  st.enemyQueue = alive(st, 'enemy').sort((a, b) => b.spd - a.spd).map((u) => u.id);
  st.banner = 'ENEMY PHASE';
  st.bannerT = 1;
}

// One enemy decision: prefer a tile it can attack from (weakest target),
// otherwise advance toward the nearest warden.
export function planEnemy(st, enemy) {
  const reach = reachable(st, enemy);
  const wardens = alive(st, 'player');
  let best = null;
  for (const k of reach.cost.keys()) {
    const [x, y] = k.split(',').map(Number);
    for (const w of wardens) {
      const d = Math.abs(x - w.x) + Math.abs(y - w.y);
      if (d >= enemy.rng[0] && d <= enemy.rng[1]) {
        const score = w.hp - damageOf(st, enemy, w) * 2 + reach.cost.get(k);
        if (!best || score < best.score) best = { x, y, target: w, score };
      }
    }
  }
  if (best) return { moveTo: { x: best.x, y: best.y }, target: best.target, reach };
  let nearest = null;
  for (const k of reach.cost.keys()) {
    const [x, y] = k.split(',').map(Number);
    const d = Math.min(...wardens.map((w) => Math.abs(x - w.x) + Math.abs(y - w.y)));
    const score = d * 10 + reach.cost.get(k);
    if (!nearest || score < nearest.score) nearest = { x, y, score };
  }
  return { moveTo: nearest ? { x: nearest.x, y: nearest.y } : { x: enemy.x, y: enemy.y }, target: null, reach };
}

// Initiative order for the top bar: everyone alive, fastest first.
export function turnOrder(st) {
  return st.units.filter((u) => !u.dead).sort((a, b) => b.spd - a.spd || a.id - b.id);
}
