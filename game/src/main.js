// Emberward — input, animation loop, sound, and screenshot setups.
// Rules live in engine.js, drawing in render.js; this file wires them to
// the mouse, keyboard, and the enemy-phase sequencer.

import {
  afterMove, alive, byId, checkEnd, clearSelection, forecastFor, key,
  logLine, newBattle, pathTo, planEnemy, reachable, resolveAttack,
  resolveHeal, selectUnit, startEnemyPhase, startPlayerPhase, unitAt,
} from './engine.js';
import { BX, BY, TILE, draw } from './render.js';
import { COLS, ROWS } from './data.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');

const params = new URLSearchParams(location.search);
const seed = Number(params.get('seed')) || 1;
const shot = params.get('shot');

let st = newBattle(0, seed);
const ui = {
  screen: 'title', buttons: [], hover: null, muted: false,
  frozen: false, enemyTimer: 0, endSoundPlayed: false,
};

// ---- sound (WebAudio oscillators, created after first interaction) -----

let audio = null;
function ensureAudio() {
  if (!audio) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (AC) audio = new AC();
  }
  if (audio && audio.state === 'suspended') audio.resume();
}
function tone(freq, dur = 0.12, type = 'triangle', vol = 0.16, delay = 0) {
  if (!audio || ui.muted) return;
  const t0 = audio.currentTime + delay;
  const osc = audio.createOscillator();
  const gain = audio.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  gain.gain.setValueAtTime(vol, t0);
  gain.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
  osc.connect(gain).connect(audio.destination);
  osc.start(t0);
  osc.stop(t0 + dur + 0.02);
}
const sfx = {
  select: () => tone(660, 0.07),
  move: () => { tone(330, 0.08); tone(392, 0.08, 'triangle', 0.14, 0.07); },
  swing: () => tone(880, 0.1, 'sawtooth', 0.07),
  hit: () => { tone(160, 0.16, 'square', 0.14); tone(90, 0.2, 'triangle', 0.16, 0.02); },
  miss: () => tone(520, 0.12, 'sine', 0.1),
  heal: () => { tone(523, 0.14, 'sine'); tone(784, 0.18, 'sine', 0.14, 0.1); },
  death: () => { tone(220, 0.25, 'sawtooth', 0.1); tone(110, 0.35, 'triangle', 0.14, 0.08); },
  turn: () => { tone(440, 0.1); tone(587, 0.12, 'triangle', 0.14, 0.09); },
  victory: () => [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.28, 'triangle', 0.16, i * 0.16)),
  defeat: () => [392, 330, 262, 196].forEach((f, i) => tone(f, 0.3, 'triangle', 0.14, i * 0.18)),
};

// ---- helpers -----------------------------------------------------------

function addFloaters(events) {
  for (const e of events) {
    st.floaters.push({
      x: e.unit.x, y: e.unit.y, text: e.text, t: 0,
      color: e.type === 'heal' ? '#5ad98a' : e.type === 'miss' ? '#cfd6e8' : '#ffd27a',
    });
    if (e.type === 'hit') sfx.hit();
    if (e.type === 'miss') sfx.miss();
    if (e.type === 'death') sfx.death();
    if (e.type === 'heal') sfx.heal();
  }
}

function animateMove(unit, path, onDone) {
  if (path.length <= 1) { onDone && onDone(); return; }
  st.anim = { unit, path, i: 0, t: 0, onDone };
}

function finishUnit(unit) {
  unit.acted = true;
  clearSelection(st);
  checkEnd(st);
  maybeEndSound();
}

function maybeEndSound() {
  if ((st.phase === 'won' || st.phase === 'lost') && !ui.endSoundPlayed) {
    ui.endSoundPlayed = true;
    if (st.phase === 'won') sfx.victory(); else sfx.defeat();
  }
}

function confirmForecast() {
  if (!st.forecast) return;
  const attacker = byId(st, st.forecast.attackerId);
  sfx.swing();
  const events = resolveAttack(st, st.forecast);
  st.forecast = null;
  addFloaters(events);
  finishUnit(attacker);
}

function startMission(index) {
  st = newBattle(index, seed);
  ui.screen = 'battle';
  ui.endSoundPlayed = false;
  st.banner = st.mission.name.toUpperCase();
  st.bannerT = 1;
  sfx.turn();
}

// ---- player actions ----------------------------------------------------

function boardClick(x, y) {
  if (ui.screen !== 'battle' || st.phase !== 'player' || st.anim) return;
  st.cursor = { x, y };
  const clicked = unitAt(st, x, y);
  const sel = st.selectedId ? byId(st, st.selectedId) : null;

  // A forecast is open: clicking the target confirms, anything else cancels.
  if (st.forecast) {
    const target = byId(st, st.forecast.defenderId);
    if (target && target.x === x && target.y === y) confirmForecast();
    else { st.forecast = null; sfx.select(); }
    return;
  }

  if (sel && !sel.acted) {
    // Skill targeting.
    if (st.skillArmed) {
      if (clicked && clicked.team === 'enemy' && st.attackTiles.has(key(x, y))) {
        const kind = sel.cls === 'archer' ? 'pierce' : sel.cls === 'mage' ? 'nova' : 'charge';
        st.forecast = forecastFor(st, sel, clicked, kind);
        sfx.select();
        return;
      }
      if (sel.cls === 'healer' && clicked && clicked.team === 'player' && st.healTiles.has(key(x, y))) {
        addFloaters(resolveHeal(st, sel, clicked));
        finishUnit(sel);
        return;
      }
      st.skillArmed = false;
      return;
    }
    // Normal attack / heal.
    if (clicked && clicked.team === 'enemy' && st.attackTiles.has(key(x, y)) && sel.cls !== 'healer') {
      st.forecast = forecastFor(st, sel, clicked, 'attack');
      sfx.select();
      return;
    }
    if (sel.cls === 'healer' && clicked && clicked.team === 'player' && clicked.id !== sel.id
        && st.healTiles.has(key(x, y)) && clicked.hp < clicked.maxHp) {
      addFloaters(resolveHeal(st, sel, clicked));
      finishUnit(sel);
      return;
    }
    // Move to a blue tile.
    if (st.mode === 'idle' && st.moveTiles.has(key(x, y)) && !(x === sel.x && y === sel.y)) {
      const from = { x: sel.x, y: sel.y };
      const reach = { cost: st.moveTiles, prev: st.movePrev };
      const path = pathTo(reach, x, y);
      sel.movedTiles = path.length - 1;
      sel.x = x; sel.y = y;
      sfx.move();
      animateMove(sel, path, () => {
        afterMove(st, sel, from);
        st.cursor = { x, y };
      });
      return;
    }
  }

  // Select one of the wardens.
  if (clicked && clicked.team === 'player' && !clicked.acted) {
    selectUnit(st, clicked);
    sfx.select();
  } else if (!clicked) {
    clearSelection(st);
  }
}

function cancelAction() {
  const sel = st.selectedId ? byId(st, st.selectedId) : null;
  if (st.forecast) { st.forecast = null; return; }
  if (st.skillArmed) { st.skillArmed = false; return; }
  if (sel && st.mode === 'moved' && st.pendingFrom) {
    sel.x = st.pendingFrom.x;
    sel.y = st.pendingFrom.y;
    sel.px = sel.x; sel.py = sel.y;
    sel.movedTiles = 0;
    selectUnit(st, sel);
    sfx.select();
    return;
  }
  clearSelection(st);
}

function pressSkill() {
  const sel = st.selectedId ? byId(st, st.selectedId) : null;
  if (!sel || sel.acted || st.phase !== 'player' || st.anim) return;
  if (sel.cls === 'knight') {
    sel.guard = 4;
    logLine(st, `${sel.name} raises the Aegis Wall (+4 DEF).`);
    st.floaters.push({ x: sel.x, y: sel.y, text: 'GUARD', t: 0, color: '#9fd0ff' });
    sfx.heal();
    finishUnit(sel);
    return;
  }
  st.skillArmed = !st.skillArmed;
  st.forecast = null;
  sfx.select();
}

function pressWait() {
  const sel = st.selectedId ? byId(st, st.selectedId) : null;
  if (!sel || st.phase !== 'player') return;
  logLine(st, `${sel.name} waits.`);
  finishUnit(sel);
}

function pressEndTurn() {
  if (st.phase !== 'player' || st.anim) return;
  st.forecast = null;
  startEnemyPhase(st);
  ui.enemyTimer = 0.55;
  sfx.turn();
}

function handleButton(id) {
  ensureAudio();
  if (id.startsWith('mission')) startMission(Number(id.slice(7)));
  else if (id === 'help') ui.screen = ui.screen === 'help' ? 'battle' : 'help';
  else if (id === 'closehelp') ui.screen = st.phase === 'won' || st.phase === 'lost' ? 'battle' : (ui.screen === 'help' && ui.fromTitle ? 'title' : 'battle');
  else if (id === 'mute') { ui.muted = !ui.muted; if (!ui.muted) sfx.select(); }
  else if (id === 'title') { st = newBattle(st.missionIndex, seed); ui.screen = 'title'; ui.endSoundPlayed = false; }
  else if (id === 'skill') pressSkill();
  else if (id === 'wait') pressWait();
  else if (id === 'endturn') pressEndTurn();
  else if (id === 'restart') startMission(st.missionIndex);
  else if (id === 'next') startMission(Math.min(2, st.missionIndex + 1));
}

// ---- enemy phase sequencer ---------------------------------------------

function stepEnemyPhase(dt) {
  if (st.phase !== 'enemy' || st.anim) return;
  ui.enemyTimer -= dt;
  if (ui.enemyTimer > 0) return;
  const nextId = st.enemyQueue.shift();
  if (nextId === undefined) {
    st.round += 1;
    startPlayerPhase(st);
    sfx.turn();
    return;
  }
  const enemy = byId(st, nextId);
  if (!enemy || enemy.dead) { ui.enemyTimer = 0.05; return; }
  const plan = planEnemy(st, enemy);
  const path = pathTo(plan.reach, plan.moveTo.x, plan.moveTo.y);
  enemy.movedTiles = path.length - 1;
  enemy.x = plan.moveTo.x;
  enemy.y = plan.moveTo.y;
  animateMove(enemy, path, () => {
    enemy.acted = true;
    const target = plan.target && !plan.target.dead ? plan.target : null;
    if (target) {
      const fc = forecastFor(st, enemy, target, 'attack');
      sfx.swing();
      addFloaters(resolveAttack(st, fc));
      maybeEndSound();
    }
    ui.enemyTimer = 0.42;
  });
  if (path.length <= 1) {
    // animateMove already ran the callback synchronously.
  }
}

// ---- main loop ---------------------------------------------------------

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  if (!ui.frozen) {
    if (st.bannerT > 0) st.bannerT = Math.max(0, st.bannerT - dt * 0.55);
    for (const u of st.units) if (u.flash > 0) u.flash = Math.max(0, u.flash - dt * 2.2);
    for (const f of st.floaters) f.t += dt * 0.85;
    st.floaters = st.floaters.filter((f) => f.t < 1.25);
    if (st.anim) {
      const a = st.anim;
      a.t += dt * 5.2; // tiles per second
      while (a.t >= 1 && a.i < a.path.length - 1) { a.t -= 1; a.i += 1; }
      const from = a.path[a.i];
      const to = a.path[Math.min(a.i + 1, a.path.length - 1)];
      a.unit.px = from.x + (to.x - from.x) * Math.min(1, a.t);
      a.unit.py = from.y + (to.y - from.y) * Math.min(1, a.t);
      if (a.i >= a.path.length - 1) {
        a.unit.px = a.unit.x;
        a.unit.py = a.unit.y;
        const done = a.onDone;
        st.anim = null;
        if (done) done();
      }
    }
    stepEnemyPhase(dt);
  }
  draw(ctx, st, ui);
  requestAnimationFrame(frame);
}

// ---- input wiring ------------------------------------------------------

function toCanvas(evt) {
  const rect = canvas.getBoundingClientRect();
  return {
    x: (evt.clientX - rect.left) * (canvas.width / rect.width),
    y: (evt.clientY - rect.top) * (canvas.height / rect.height),
  };
}

canvas.addEventListener('mousemove', (evt) => {
  ui.hover = toCanvas(evt);
  const p = ui.hover;
  if (ui.screen === 'battle' && st.phase === 'player' && !st.anim) {
    const tx = Math.floor((p.x - BX) / TILE);
    const ty = Math.floor((p.y - BY) / TILE);
    if (tx >= 0 && ty >= 0 && tx < COLS && ty < ROWS) st.cursor = { x: tx, y: ty };
  }
});

canvas.addEventListener('click', (evt) => {
  ensureAudio();
  const p = toCanvas(evt);
  for (const b of ui.buttons) {
    if (b.enabled && p.x >= b.x && p.x <= b.x + b.w && p.y >= b.y && p.y <= b.y + b.h) {
      if (b.id === 'help') ui.fromTitle = ui.screen === 'title';
      handleButton(b.id);
      return;
    }
  }
  const tx = Math.floor((p.x - BX) / TILE);
  const ty = Math.floor((p.y - BY) / TILE);
  if (tx >= 0 && ty >= 0 && tx < COLS && ty < ROWS) boardClick(tx, ty);
});

canvas.addEventListener('contextmenu', (evt) => {
  evt.preventDefault();
  if (ui.screen === 'battle') cancelAction();
});

window.addEventListener('keydown', (evt) => {
  ensureAudio();
  const k = evt.key.toLowerCase();
  if (k === 'h') {
    ui.fromTitle = ui.screen === 'title';
    ui.screen = ui.screen === 'help' ? (ui.fromTitle ? 'title' : 'battle') : 'help';
    return;
  }
  if (k === 'm') { ui.muted = !ui.muted; return; }
  if (ui.screen !== 'battle') {
    if (k === 'enter' && ui.screen === 'title') startMission(0);
    if (k === 'escape' && ui.screen === 'help') ui.screen = ui.fromTitle ? 'title' : 'battle';
    return;
  }
  const cur = st.cursor;
  if (k === 'arrowleft' || k === 'a') cur.x = Math.max(0, cur.x - 1);
  else if (k === 'arrowright' || k === 'd') cur.x = Math.min(COLS - 1, cur.x + 1);
  else if (k === 'arrowup' || k === 'w') cur.y = Math.max(0, cur.y - 1);
  else if (k === 'arrowdown' || k === 's') cur.y = Math.min(ROWS - 1, cur.y + 1);
  else if (k === 'enter') boardClick(cur.x, cur.y);
  else if (k === 'escape') cancelAction();
  else if (k === ' ' || k === 'e') { evt.preventDefault(); pressEndTurn(); }
  else if (k === 'tab') {
    evt.preventDefault();
    const ready = alive(st, 'player').filter((u) => !u.acted);
    if (ready.length && st.phase === 'player') {
      const idx = ready.findIndex((u) => u.id === st.selectedId);
      selectUnit(st, ready[(idx + 1) % ready.length]);
      sfx.select();
    }
  }
});

// ---- deterministic screenshot setups -----------------------------------
// Each mode arranges a real mid-battle state through the same engine calls
// a player would trigger, then freezes animation for a stable frame.

function place(unit, x, y, hp) {
  unit.x = x; unit.y = y; unit.px = x; unit.py = y;
  if (hp !== undefined) unit.hp = hp;
}

function setupShot(mode) {
  ui.screen = 'battle';
  ui.frozen = true;
  const [kael, mira, sol, wren, bram] = st.units.filter((u) => u.team === 'player');
  const foes = st.units.filter((u) => u.team === 'enemy');
  st.round = 3;
  place(kael, 7, 4, 24);
  place(mira, 6, 3, 19);
  place(sol, 5, 5, 21);
  place(wren, 5, 4, 22);
  place(bram, 6, 6, 25);
  place(foes[0], 8, 4, 13); // husk on the far bank
  place(foes[1], 9, 3, 20); // husk
  place(foes[2], 10, 5, 17); // spitter
  place(foes[3], 8, 6, 11); // shade
  place(foes[4], 9, 4, 26); // brute
  place(foes[5], 11, 7, 20); // husk
  place(foes[6], 11, 2, 17); // spitter
  st.log = [
    'Round 3 — the wardens hold the bridge.',
    'Kael hits Husk for 8.',
    'Shade strikes Bram for 5.',
    'Mira takes aim across the river...',
  ];
  st.stats = { dealt: 34, taken: 13, kills: 0 };

  if (mode === 'cover') {
    selectUnit(st, mira);
    st.forecast = forecastFor(st, mira, foes[0], 'attack');
    st.cursor = { x: foes[0].x, y: foes[0].y };
  } else if (mode === 'forecast') {
    place(sol, 6, 5, 18);
    place(foes[4], 8, 5, 26);
    selectUnit(st, sol);
    st.skillArmed = true;
    st.forecast = forecastFor(st, sol, foes[4], 'nova');
    st.cursor = { x: foes[4].x, y: foes[4].y };
    st.log.push('Sol gathers an Ember Nova...');
  } else if (mode === 'enemy') {
    st.phase = 'enemy';
    st.banner = 'ENEMY PHASE';
    st.bannerT = 1;
    st.enemyQueue = [foes[4].id, foes[3].id, foes[2].id];
    kael.hp = 15;
    kael.flash = 0.9;
    st.floaters = [{ x: kael.x, y: kael.y, text: '-9', t: 0.25, color: '#ffd27a' }];
    st.cursor = { x: foes[4].x, y: foes[4].y };
    st.log.push('Brute slams Kael for 9!');
  } else if (mode === 'victory') {
    for (const f of foes) { f.dead = true; f.hp = 0; }
    st.phase = 'won';
    st.round = 4;
    st.stats = { dealt: 96, taken: 21, kills: 7 };
    place(kael, 9, 4, 18);
    place(mira, 8, 3, 19);
    place(sol, 8, 5, 14);
    place(wren, 7, 4, 22);
    place(bram, 10, 6, 25);
    st.log.push('Victory! The lanterns burn bright.');
  }
}

if (shot) setupShot(shot);
requestAnimationFrame(frame);
