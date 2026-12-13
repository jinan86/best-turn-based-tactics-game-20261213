// Emberward — all drawing. One 1280x800 canvas: turn-order bar on top,
// the 14x10 board on the left, command panel on the right, log strip below.
// Every sprite is drawn with canvas paths; there are no image assets.

import { CLASSES, COLS, ROWS } from './data.js';
import { alive, byId, key, terrainAt, turnOrder, unitAt } from './engine.js';

export const W = 1280;
export const H = 800;
export const BX = 20;
export const BY = 76;
export const TILE = 60;
export const PX = 876; // right panel x
export const PW = 388;

const INK = '#f3ead8';
const DIM = '#b8ab90';
const GOLD = '#d8b45a';
const PANEL = '#241d2e';
const PANEL2 = '#2e2438';

// Deterministic per-tile noise so textures never flicker between frames.
function hash(x, y, n) {
  let h = (x * 374761393 + y * 668265263 + n * 2246822519) >>> 0;
  h = (h ^ (h >> 13)) >>> 0;
  h = Math.imul(h, 1274126177) >>> 0;
  return ((h ^ (h >> 16)) >>> 0) / 4294967296;
}

function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function panel(ctx, x, y, w, h, title) {
  ctx.fillStyle = PANEL;
  rr(ctx, x, y, w, h, 10);
  ctx.fill();
  ctx.strokeStyle = 'rgba(216,180,90,0.45)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  if (title) {
    ctx.fillStyle = GOLD;
    ctx.font = 'bold 13px Georgia, serif';
    ctx.textAlign = 'left';
    ctx.fillText(title, x + 14, y + 22);
  }
}

function text(ctx, str, x, y, size, color = INK, bold = false, align = 'left') {
  ctx.fillStyle = color;
  ctx.font = `${bold ? 'bold ' : ''}${size}px Verdana, sans-serif`;
  ctx.textAlign = align;
  ctx.fillText(str, x, y);
}

// ---- terrain -----------------------------------------------------------

function drawTile(ctx, st, x, y) {
  const px = BX + x * TILE;
  const py = BY + y * TILE;
  const ch = st.terrain[y][x];
  const checker = (x + y) % 2 === 0;
  // Base ground: warm ash-plain with a soft checker.
  const grad = ctx.createLinearGradient(px, py, px, py + TILE);
  if (ch === '~') { grad.addColorStop(0, '#2e6b8a'); grad.addColorStop(1, '#1d4a66'); }
  else if (ch === 'F') { grad.addColorStop(0, checker ? '#3d6b3a' : '#386334'); grad.addColorStop(1, '#2c4f2a'); }
  else if (ch === 'H' || ch === '^') { grad.addColorStop(0, '#8a7358'); grad.addColorStop(1, '#6e5a44'); }
  else if (ch === '+') { grad.addColorStop(0, '#9a8a72'); grad.addColorStop(1, '#7d6f58'); }
  else if (ch === '-' || ch === '=') { grad.addColorStop(0, '#b39a6e'); grad.addColorStop(1, '#9c845c'); }
  else { grad.addColorStop(0, checker ? '#7d9a52' : '#75914c'); grad.addColorStop(1, checker ? '#6b8745' : '#648040'); }
  ctx.fillStyle = grad;
  ctx.fillRect(px, py, TILE, TILE);

  // Speckle texture.
  for (let i = 0; i < 7; i++) {
    const sx = px + 5 + hash(x, y, i) * 50;
    const sy = py + 5 + hash(x, y, i + 20) * 50;
    ctx.fillStyle = ch === '~' ? 'rgba(255,255,255,0.10)' : 'rgba(0,0,0,0.10)';
    ctx.fillRect(sx, sy, 3, 2);
  }

  if (ch === '.' || ch === 'F') {
    // Grass tufts.
    ctx.strokeStyle = 'rgba(30,60,25,0.55)';
    ctx.lineWidth = 1.4;
    for (let i = 0; i < 4; i++) {
      const gx = px + 8 + hash(x, y, i + 40) * 44;
      const gy = py + 14 + hash(x, y, i + 60) * 38;
      ctx.beginPath();
      ctx.moveTo(gx, gy); ctx.lineTo(gx - 2, gy - 6);
      ctx.moveTo(gx + 3, gy); ctx.lineTo(gx + 4, gy - 7);
      ctx.stroke();
    }
  }
  if (ch === 'F') {
    // Three thornwood pines.
    const trees = [[18, 34, 15], [38, 26, 18], [30, 46, 13]];
    for (const [tx, ty, s] of trees) {
      ctx.fillStyle = '#5a4230';
      ctx.fillRect(px + tx - 2, py + ty, 4, 8);
      for (let layer = 0; layer < 3; layer++) {
        const wHalf = s - layer * 4;
        const topY = py + ty - s - layer * 7;
        ctx.fillStyle = layer % 2 ? '#2f5d33' : '#26502c';
        ctx.beginPath();
        ctx.moveTo(px + tx - wHalf, topY + 14);
        ctx.lineTo(px + tx, topY);
        ctx.lineTo(px + tx + wHalf, topY + 14);
        ctx.closePath();
        ctx.fill();
      }
      ctx.fillStyle = '#ffb347';
      ctx.beginPath();
      ctx.arc(px + tx + 4, py + ty - 12, 1.8, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  if (ch === 'H') {
    ctx.fillStyle = 'rgba(60,45,30,0.35)';
    ctx.beginPath();
    ctx.moveTo(px + 6, py + 50); ctx.lineTo(px + 30, py + 16); ctx.lineTo(px + 54, py + 50);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = 'rgba(255,240,210,0.5)';
    ctx.beginPath();
    ctx.moveTo(px + 23, py + 26); ctx.lineTo(px + 30, py + 16); ctx.lineTo(px + 37, py + 26);
    ctx.lineTo(px + 30, py + 30); ctx.closePath(); ctx.fill();
  }
  if (ch === '^') {
    for (const [rx, ry, s] of [[20, 48, 22], [42, 50, 28]]) {
      ctx.fillStyle = '#5c4f42';
      ctx.beginPath();
      ctx.moveTo(px + rx - s / 2, py + ry);
      ctx.lineTo(px + rx - 3, py + ry - s);
      ctx.lineTo(px + rx + s / 2, py + ry);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#ff7a3c';
      ctx.beginPath();
      ctx.arc(px + rx, py + ry - s + 3, 2.4, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  if (ch === '~') {
    ctx.strokeStyle = 'rgba(200,235,255,0.55)';
    ctx.lineWidth = 2;
    for (let i = 0; i < 3; i++) {
      const wy = py + 14 + i * 16 + hash(x, y, i + 80) * 5;
      ctx.beginPath();
      ctx.moveTo(px + 6, wy);
      ctx.quadraticCurveTo(px + 18, wy - 5, px + 30, wy);
      ctx.quadraticCurveTo(px + 42, wy + 5, px + 54, wy);
      ctx.stroke();
    }
  }
  if (ch === '=') {
    // Bridge planks and rails over the river.
    ctx.fillStyle = '#2e6b8a';
    ctx.fillRect(px, py, TILE, 7);
    ctx.fillRect(px, py + TILE - 7, TILE, 7);
    ctx.fillStyle = '#8a6a48';
    for (let i = 0; i < 5; i++) ctx.fillRect(px + 2 + i * 12, py + 8, 9, TILE - 16);
    ctx.fillStyle = '#6e5438';
    ctx.fillRect(px, py + 6, TILE, 4);
    ctx.fillRect(px, py + TILE - 10, TILE, 4);
  }
  if (ch === '-') {
    ctx.fillStyle = 'rgba(90,70,45,0.5)';
    for (let i = 0; i < 4; i++) {
      ctx.beginPath();
      ctx.ellipse(px + 10 + i * 14, py + 30 + (hash(x, y, i + 90) - 0.5) * 14, 5, 3, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  if (ch === '+') {
    // Fort: stone walls, corner towers, ember banner.
    ctx.fillStyle = '#6e6252';
    ctx.fillRect(px + 5, py + 12, TILE - 10, TILE - 17);
    ctx.fillStyle = '#85765e';
    ctx.fillRect(px + 5, py + 12, TILE - 10, 7);
    for (let i = 0; i < 4; i++) ctx.fillRect(px + 7 + i * 13, py + 6, 8, 8);
    ctx.fillStyle = '#4a4034';
    rr(ctx, px + 24, py + 32, 12, 18, 5); ctx.fill();
    ctx.fillStyle = '#c9452e';
    ctx.beginPath();
    ctx.moveTo(px + 30, py + 8); ctx.lineTo(px + 42, py + 12); ctx.lineTo(px + 30, py + 16);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#3a3228';
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(px + 30, py + 4); ctx.lineTo(px + 30, py + 20); ctx.stroke();
  }
  ctx.strokeStyle = 'rgba(20,16,10,0.28)';
  ctx.lineWidth = 1;
  ctx.strokeRect(px + 0.5, py + 0.5, TILE - 1, TILE - 1);
}

// ---- unit figures ------------------------------------------------------
// A little cloaked figure: body, head, class headgear, and weapon.
// scale 1 fits a board tile; larger scales draw panel portraits.

export function drawFigure(ctx, cx, cy, s, unit) {
  const c = CLASSES[unit.cls];
  const enemy = unit.team === 'enemy';
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(s, s);
  // Shadow + team ring.
  ctx.fillStyle = 'rgba(0,0,0,0.30)';
  ctx.beginPath(); ctx.ellipse(0, 20, 15, 5, 0, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = enemy ? '#e04a38' : '#4aa3e0';
  ctx.lineWidth = 2.4;
  ctx.beginPath(); ctx.ellipse(0, 20, 16, 6, 0, 0, Math.PI * 2); ctx.stroke();
  // Cloak body.
  const body = ctx.createLinearGradient(0, -12, 0, 20);
  body.addColorStop(0, c.color);
  body.addColorStop(1, shade(c.color, -45));
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.moveTo(-11, 20);
  ctx.quadraticCurveTo(-12, -4, -6, -10);
  ctx.lineTo(6, -10);
  ctx.quadraticCurveTo(12, -4, 11, 20);
  ctx.closePath(); ctx.fill();
  // Belt / trim.
  ctx.fillStyle = c.trim;
  ctx.fillRect(-9, 6, 18, 3);
  ctx.beginPath(); ctx.arc(0, -4, 3.2, 0, Math.PI * 2); ctx.fill();
  // Head.
  ctx.fillStyle = enemy ? '#c9a68a' : '#f0c8a0';
  ctx.beginPath(); ctx.arc(0, -16, 7.5, 0, Math.PI * 2); ctx.fill();
  // Eyes.
  ctx.fillStyle = enemy ? '#ff5722' : '#2a2118';
  ctx.beginPath(); ctx.arc(-2.6, -16, 1.2, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(2.6, -16, 1.2, 0, Math.PI * 2); ctx.fill();
  drawGear(ctx, unit, c);
  ctx.restore();
}

function shade(hex, amt) {
  const n = parseInt(hex.slice(1), 16);
  const r = Math.max(0, Math.min(255, (n >> 16) + amt));
  const g = Math.max(0, Math.min(255, ((n >> 8) & 255) + amt));
  const b = Math.max(0, Math.min(255, (n & 255) + amt));
  return `rgb(${r},${g},${b})`;
}

function drawGear(ctx, unit, c) {
  ctx.lineCap = 'round';
  switch (c.weapon) {
    case 'sword': // knight: helm plume, sword, shield
      ctx.fillStyle = '#b9c4d4';
      ctx.beginPath(); ctx.arc(0, -18, 8, Math.PI, 0); ctx.fill();
      ctx.fillRect(-8, -18, 16, 3);
      ctx.fillStyle = '#c9452e';
      ctx.beginPath(); ctx.ellipse(0, -27, 3, 5, 0.3, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#dfe6f0'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(12, 4); ctx.lineTo(20, -14); ctx.stroke();
      ctx.strokeStyle = GOLD; ctx.lineWidth = 2.4;
      ctx.beginPath(); ctx.moveTo(9, 0); ctx.lineTo(15, 3); ctx.stroke();
      ctx.fillStyle = '#35507a';
      ctx.beginPath();
      ctx.moveTo(-16, -4); ctx.lineTo(-7, -6); ctx.lineTo(-7, 8);
      ctx.quadraticCurveTo(-11, 14, -16, 8); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = GOLD; ctx.lineWidth = 1.6; ctx.stroke();
      break;
    case 'bow': // archer: hood + bow
      ctx.fillStyle = shade(c.color, -25);
      ctx.beginPath(); ctx.arc(0, -17, 9.5, Math.PI * 0.95, Math.PI * 2.05); ctx.fill();
      ctx.beginPath(); ctx.moveTo(-9, -17); ctx.lineTo(0, -30); ctx.lineTo(9, -17); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = '#7a5230'; ctx.lineWidth = 2.6;
      ctx.beginPath(); ctx.arc(13, -2, 13, -1.2, 1.2); ctx.stroke();
      ctx.strokeStyle = 'rgba(255,255,255,0.8)'; ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(13 + 13 * Math.cos(-1.2), -2 + 13 * Math.sin(-1.2));
      ctx.lineTo(13 + 13 * Math.cos(1.2), -2 + 13 * Math.sin(1.2));
      ctx.stroke();
      break;
    case 'staff': // mage: pointed hat + ember staff
      ctx.fillStyle = shade(c.color, -20);
      ctx.beginPath(); ctx.moveTo(-10, -20); ctx.lineTo(2, -38); ctx.lineTo(10, -20); ctx.closePath(); ctx.fill();
      ctx.fillRect(-11, -21, 22, 3.4);
      ctx.fillStyle = '#ffb347';
      ctx.beginPath(); ctx.arc(2, -38, 2.6, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#6e4a2e'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(13, 16); ctx.lineTo(16, -20); ctx.stroke();
      const glow = ctx.createRadialGradient(16, -24, 1, 16, -24, 10);
      glow.addColorStop(0, 'rgba(255,180,80,0.95)');
      glow.addColorStop(1, 'rgba(255,120,40,0)');
      ctx.fillStyle = glow;
      ctx.beginPath(); ctx.arc(16, -24, 10, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#ffcf7a';
      ctx.beginPath(); ctx.arc(16, -24, 3.6, 0, Math.PI * 2); ctx.fill();
      break;
    case 'lantern': // healer: circlet + glowing lantern
      ctx.strokeStyle = GOLD; ctx.lineWidth = 2.4;
      ctx.beginPath(); ctx.arc(0, -19, 7.6, Math.PI * 1.05, Math.PI * 1.95); ctx.stroke();
      ctx.fillStyle = '#7ac9a8';
      ctx.beginPath(); ctx.arc(0, -26, 2.6, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#5a4a34'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(11, -2); ctx.lineTo(16, -8); ctx.stroke();
      const lg = ctx.createRadialGradient(17, 0, 1, 17, 0, 13);
      lg.addColorStop(0, 'rgba(255,220,140,0.95)');
      lg.addColorStop(1, 'rgba(255,190,80,0)');
      ctx.fillStyle = lg;
      ctx.beginPath(); ctx.arc(17, 0, 13, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#8a6a34'; ctx.lineWidth = 1.8;
      ctx.strokeRect(13, -6, 8, 12);
      ctx.fillStyle = '#ffe9a8';
      ctx.fillRect(15, -4, 4, 8);
      break;
    case 'lance': // cavalry: horse silhouette + lance + helm
      ctx.fillStyle = '#6e4a34';
      ctx.beginPath(); ctx.ellipse(0, 14, 17, 7.5, 0, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath();
      ctx.moveTo(12, 12); ctx.lineTo(20, 0); ctx.lineTo(25, 3); ctx.lineTo(17, 14);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#3a2a1e';
      ctx.beginPath(); ctx.moveTo(13, 10); ctx.lineTo(19, -2); ctx.lineTo(22, 1); ctx.lineTo(16, 12); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = '#5a3d28'; ctx.lineWidth = 3;
      for (const lx of [-12, -6, 8, 14]) {
        ctx.beginPath(); ctx.moveTo(lx, 18); ctx.lineTo(lx - 2, 26); ctx.stroke();
      }
      ctx.fillStyle = '#b9c4d4';
      ctx.beginPath(); ctx.arc(0, -18, 8, Math.PI, 0); ctx.fill();
      ctx.strokeStyle = '#c9a86a'; ctx.lineWidth = 2.6;
      ctx.beginPath(); ctx.moveTo(-8, 10); ctx.lineTo(22, -18); ctx.stroke();
      ctx.fillStyle = '#dfe6f0';
      ctx.beginPath(); ctx.moveTo(22, -18); ctx.lineTo(27, -23); ctx.lineTo(24, -14); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#c9452e';
      ctx.beginPath(); ctx.moveTo(18, -13); ctx.lineTo(8, -8); ctx.lineTo(16, -6); ctx.closePath(); ctx.fill();
      break;
    case 'claw': // husk: horns + claws
      ctx.strokeStyle = '#4a3b2e'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(-6, -21); ctx.quadraticCurveTo(-13, -26, -12, -32); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(6, -21); ctx.quadraticCurveTo(13, -26, 12, -32); ctx.stroke();
      ctx.strokeStyle = '#d8cbb2'; ctx.lineWidth = 2;
      for (const s of [-1, 1]) {
        for (let i = 0; i < 3; i++) {
          ctx.beginPath();
          ctx.moveTo(s * 12, 2 + i * 3);
          ctx.lineTo(s * 19, 5 + i * 3);
          ctx.stroke();
        }
      }
      break;
    case 'spit': // spitter: crest + ember sac
      ctx.fillStyle = '#ff8c42';
      for (let i = -1; i <= 1; i++) {
        ctx.beginPath();
        ctx.moveTo(i * 6 - 3, -22); ctx.lineTo(i * 6, -33); ctx.lineTo(i * 6 + 3, -22);
        ctx.closePath(); ctx.fill();
      }
      const sg = ctx.createRadialGradient(0, 2, 1, 0, 2, 9);
      sg.addColorStop(0, 'rgba(255,170,70,0.95)');
      sg.addColorStop(1, 'rgba(255,110,40,0.15)');
      ctx.fillStyle = sg;
      ctx.beginPath(); ctx.arc(0, 2, 8, 0, Math.PI * 2); ctx.fill();
      break;
    case 'club': // brute: big shoulders + club
      ctx.fillStyle = shade(c.color, 18);
      ctx.beginPath(); ctx.arc(-11, -8, 7, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(11, -8, 7, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#6e5238'; ctx.lineWidth = 5;
      ctx.beginPath(); ctx.moveTo(14, 8); ctx.lineTo(20, -16); ctx.stroke();
      ctx.fillStyle = '#7d6244';
      ctx.beginPath(); ctx.ellipse(21, -19, 5, 8, 0.4, 0, Math.PI * 2); ctx.fill();
      break;
    case 'dagger': // shade: deep hood + twin daggers
      ctx.fillStyle = '#23263c';
      ctx.beginPath(); ctx.arc(0, -16, 10, Math.PI * 0.9, Math.PI * 2.1); ctx.fill();
      ctx.beginPath(); ctx.moveTo(-10, -14); ctx.quadraticCurveTo(0, -34, 10, -14); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = '#cfd6e8'; ctx.lineWidth = 2.4;
      ctx.beginPath(); ctx.moveTo(-12, 4); ctx.lineTo(-19, -6); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(12, 4); ctx.lineTo(19, -6); ctx.stroke();
      break;
    case 'brand': // boss: crown of embers + great brand
      ctx.fillStyle = '#1c1626';
      for (let i = -2; i <= 2; i++) {
        ctx.beginPath();
        ctx.moveTo(i * 5 - 3, -22); ctx.lineTo(i * 5, -34 - (2 - Math.abs(i)) * 3); ctx.lineTo(i * 5 + 3, -22);
        ctx.closePath(); ctx.fill();
      }
      ctx.fillStyle = '#ff5722';
      ctx.beginPath(); ctx.arc(0, -30, 2.6, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#3a2c22'; ctx.lineWidth = 3.4;
      ctx.beginPath(); ctx.moveTo(13, 14); ctx.lineTo(17, -16); ctx.stroke();
      const bg = ctx.createRadialGradient(17, -22, 1, 17, -22, 14);
      bg.addColorStop(0, 'rgba(255,140,60,0.95)');
      bg.addColorStop(1, 'rgba(255,70,30,0)');
      ctx.fillStyle = bg;
      ctx.beginPath(); ctx.arc(17, -22, 14, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#ffd27a';
      ctx.beginPath(); ctx.arc(17, -22, 4.4, 0, Math.PI * 2); ctx.fill();
      break;
    default:
      break;
  }
}

// ---- board -------------------------------------------------------------

function drawHighlights(ctx, st, ui) {
  const sel = st.selectedId ? byId(st, st.selectedId) : null;
  // Movement range (blue) — only before the unit has moved.
  if (sel && st.phase === 'player' && st.mode === 'idle') {
    for (const k of st.moveTiles.keys()) {
      const [x, y] = k.split(',').map(Number);
      if (x === sel.x && y === sel.y) continue;
      ctx.fillStyle = 'rgba(70,150,255,0.38)';
      ctx.fillRect(BX + x * TILE + 1, BY + y * TILE + 1, TILE - 2, TILE - 2);
      ctx.strokeStyle = 'rgba(160,210,255,0.7)';
      ctx.lineWidth = 1.2;
      ctx.strokeRect(BX + x * TILE + 2, BY + y * TILE + 2, TILE - 4, TILE - 4);
    }
  }
  // Attack range (red) and heal range (green).
  if (sel && st.phase === 'player' && !sel.acted) {
    for (const k of st.attackTiles) {
      const [x, y] = k.split(',').map(Number);
      const occ = unitAt(st, x, y);
      ctx.fillStyle = occ && occ.team === 'enemy' ? 'rgba(255,60,40,0.48)' : 'rgba(255,70,50,0.30)';
      ctx.fillRect(BX + x * TILE + 1, BY + y * TILE + 1, TILE - 2, TILE - 2);
      if (occ && occ.team === 'enemy') {
        ctx.strokeStyle = '#ff6b4a';
        ctx.lineWidth = 2.4;
        ctx.strokeRect(BX + x * TILE + 3, BY + y * TILE + 3, TILE - 6, TILE - 6);
      }
    }
    if (sel.cls === 'healer') {
      for (const k of st.healTiles) {
        const [x, y] = k.split(',').map(Number);
        const occ = unitAt(st, x, y);
        if (occ && occ.team === 'player' && occ.id !== sel.id) {
          ctx.strokeStyle = '#5ad98a';
          ctx.lineWidth = 2.4;
          ctx.strokeRect(BX + x * TILE + 3, BY + y * TILE + 3, TILE - 6, TILE - 6);
        }
      }
    }
    // Nova splash preview around the forecast target.
    if (st.forecast && st.forecast.kind === 'nova') {
      const t = byId(st, st.forecast.defenderId);
      if (t) {
        for (const [dx, dy] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const x = t.x + dx, y = t.y + dy;
          if (x < 0 || y < 0 || x >= COLS || y >= ROWS) continue;
          ctx.fillStyle = 'rgba(255,150,50,0.40)';
          ctx.fillRect(BX + x * TILE + 1, BY + y * TILE + 1, TILE - 2, TILE - 2);
        }
      }
    }
  }
  // Grid cursor.
  if (ui.screen === 'battle' && st.phase === 'player') {
    const { x, y } = st.cursor;
    ctx.strokeStyle = '#ffe9a8';
    ctx.lineWidth = 2.6;
    const cx = BX + x * TILE, cy = BY + y * TILE, m = 4, l = 13;
    for (const [sx, sy, dx, dy] of [[cx + m, cy + m, 1, 1], [cx + TILE - m, cy + m, -1, 1], [cx + m, cy + TILE - m, 1, -1], [cx + TILE - m, cy + TILE - m, -1, -1]]) {
      ctx.beginPath();
      ctx.moveTo(sx + dx * l, sy); ctx.lineTo(sx, sy); ctx.lineTo(sx, sy + dy * l);
      ctx.stroke();
    }
  }
}

function drawUnitOnBoard(ctx, st, unit) {
  const cx = BX + unit.px * TILE + TILE / 2;
  const cy = BY + unit.py * TILE + TILE / 2 + 4;
  const sel = st.selectedId === unit.id;
  if (sel) {
    ctx.strokeStyle = '#ffe9a8';
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.ellipse(cx, cy + 20, 21, 8, 0, 0, Math.PI * 2); ctx.stroke();
    // Bouncing marker arrow.
    const bob = Math.sin(performance.now() / 220) * 3;
    ctx.fillStyle = '#ffe9a8';
    ctx.beginPath();
    ctx.moveTo(cx - 7, cy - 46 + bob); ctx.lineTo(cx + 7, cy - 46 + bob); ctx.lineTo(cx, cy - 36 + bob);
    ctx.closePath(); ctx.fill();
  }
  ctx.save();
  if (unit.acted && unit.team === 'player' && st.phase === 'player') ctx.globalAlpha = 0.55;
  drawFigure(ctx, cx, cy, 1, unit);
  ctx.restore();
  if (unit.flash > 0) {
    ctx.fillStyle = `rgba(255,70,50,${0.45 * unit.flash})`;
    ctx.beginPath(); ctx.arc(cx, cy - 6, 24, 0, Math.PI * 2); ctx.fill();
  }
  // Name plate.
  ctx.font = 'bold 10px Verdana, sans-serif';
  const label = unit.cls === 'boss' ? 'ASHLORD' : unit.name;
  const tw = ctx.measureText(label).width + 8;
  ctx.fillStyle = unit.team === 'player' ? 'rgba(24,44,74,0.85)' : 'rgba(74,26,20,0.85)';
  rr(ctx, cx - tw / 2, cy - 40, tw, 13, 4);
  ctx.fill();
  text(ctx, label, cx, cy - 30, 10, INK, true, 'center');
  // HP bar.
  const bw = 44, bx = cx - bw / 2, byy = cy + 24;
  ctx.fillStyle = 'rgba(10,8,6,0.75)';
  ctx.fillRect(bx - 1, byy - 1, bw + 2, 7);
  const frac = unit.hp / unit.maxHp;
  ctx.fillStyle = frac > 0.5 ? '#5ad98a' : frac > 0.25 ? '#ffb347' : '#ff5a4a';
  ctx.fillRect(bx, byy, bw * frac, 5);
  text(ctx, `${unit.hp}`, bx + bw + 4, byy + 6, 10, INK, true);
  if (unit.guard > 0) text(ctx, 'GUARD', cx, byy + 16, 9, '#9fd0ff', true, 'center');
}

function drawBoard(ctx, st, ui) {
  // Frame.
  ctx.fillStyle = '#171221';
  rr(ctx, BX - 8, BY - 8, COLS * TILE + 16, ROWS * TILE + 16, 12);
  ctx.fill();
  ctx.strokeStyle = 'rgba(216,180,90,0.55)';
  ctx.lineWidth = 2;
  ctx.stroke();
  for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) drawTile(ctx, st, x, y);
  drawHighlights(ctx, st, ui);
  const sorted = [...st.units].filter((u) => !u.dead).sort((a, b) => a.py - b.py);
  for (const u of sorted) drawUnitOnBoard(ctx, st, u);
  // Floating combat text.
  for (const f of st.floaters) {
    const cx = BX + f.x * TILE + TILE / 2;
    const cy = BY + f.y * TILE + 6 - f.t * 34;
    ctx.globalAlpha = Math.max(0, 1 - f.t * 0.8);
    ctx.font = 'bold 21px Verdana, sans-serif';
    ctx.textAlign = 'center';
    ctx.lineWidth = 4;
    ctx.strokeStyle = 'rgba(20,12,8,0.9)';
    ctx.strokeText(f.text, cx, cy);
    ctx.fillStyle = f.color;
    ctx.fillText(f.text, cx, cy);
    ctx.globalAlpha = 1;
  }
}

// ---- top turn-order bar ------------------------------------------------

function drawTurnBar(ctx, st, ui) {
  ctx.fillStyle = '#1b1526';
  ctx.fillRect(0, 0, W, 64);
  ctx.fillStyle = GOLD;
  ctx.fillRect(0, 63, W, 1.5);
  ctx.font = 'bold 21px Georgia, serif';
  ctx.fillStyle = INK;
  ctx.textAlign = 'left';
  ctx.fillText('EMBERWARD', 18, 30);
  text(ctx, 'Tactics of the Ashen Vale', 18, 50, 11.5, DIM);
  text(ctx, 'TURN ORDER', 232, 20, 11, GOLD, true);
  const order = turnOrder(st);
  order.forEach((u, i) => {
    const x = 232 + i * 52;
    const active = st.selectedId === u.id
      || (st.phase === 'enemy' && st.enemyQueue[0] === u.id);
    const done = u.team === 'player' ? u.acted && st.phase === 'player' : st.phase === 'player';
    ctx.fillStyle = active ? '#4a3a1e' : PANEL2;
    rr(ctx, x, 26, 46, 34, 7);
    ctx.fill();
    ctx.strokeStyle = active ? '#ffe9a8' : u.team === 'player' ? '#4aa3e0' : '#e04a38';
    ctx.lineWidth = active ? 2.6 : 1.6;
    ctx.stroke();
    ctx.save();
    if (done) ctx.globalAlpha = 0.45;
    drawFigure(ctx, x + 23, 46, 0.52, u);
    ctx.restore();
    // Mini HP.
    ctx.fillStyle = 'rgba(0,0,0,0.6)';
    ctx.fillRect(x + 4, 55, 38, 3.4);
    ctx.fillStyle = u.hp / u.maxHp > 0.35 ? '#5ad98a' : '#ff5a4a';
    ctx.fillRect(x + 4, 55, 38 * (u.hp / u.maxHp), 3.4);
  });
  const phaseLabel = st.phase === 'player' ? 'PLAYER PHASE'
    : st.phase === 'enemy' ? 'ENEMY PHASE'
    : st.phase === 'won' ? 'VICTORY' : 'DEFEAT';
  text(ctx, `ROUND ${st.round}`, 1262, 26, 15, INK, true, 'right');
  text(ctx, phaseLabel, 1262, 48, 13, st.phase === 'enemy' ? '#ff8a70' : '#9fd0ff', true, 'right');
}

// ---- right panel -------------------------------------------------------

function button(ctx, ui, id, x, y, w, h, label, opts = {}) {
  const enabled = opts.enabled !== false;
  ui.buttons.push({ id, x, y, w, h, enabled });
  const hover = ui.hover && ui.hover.x >= x && ui.hover.x <= x + w && ui.hover.y >= y && ui.hover.y <= y + h;
  ctx.fillStyle = !enabled ? '#332b40' : opts.primary ? (hover ? '#a33b28' : '#8c3122') : hover ? '#3d3154' : PANEL2;
  rr(ctx, x, y, w, h, 8);
  ctx.fill();
  ctx.strokeStyle = opts.armed ? '#ffe9a8' : 'rgba(216,180,90,0.55)';
  ctx.lineWidth = opts.armed ? 2.6 : 1.4;
  ctx.stroke();
  text(ctx, label, x + w / 2, y + h / 2 + 5, opts.size || 14, enabled ? INK : DIM, true, 'center');
}

function drawPanel(ctx, st, ui) {
  const sel = st.selectedId ? byId(st, st.selectedId) : null;
  const enemiesLeft = alive(st, 'enemy').length;
  // Objective.
  panel(ctx, PX, BY, PW, 82, 'OBJECTIVE');
  text(ctx, st.mission.name, PX + 14, BY + 44, 14.5, INK, true);
  text(ctx, `${st.mission.objective}  •  Enemies left: ${enemiesLeft}  •  Round ${st.round}`, PX + 14, BY + 66, 13, DIM);

  // Selected / inspected unit.
  const uy = BY + 90;
  panel(ctx, PX, uy, PW, 196, sel ? 'SELECTED UNIT' : 'UNIT');
  const focus = sel || unitAt(st, st.cursor.x, st.cursor.y);
  if (focus) {
    const c = CLASSES[focus.cls];
    ctx.fillStyle = focus.team === 'player' ? '#1d2c46' : '#46201d';
    rr(ctx, PX + 14, uy + 34, 92, 108, 9);
    ctx.fill();
    ctx.strokeStyle = focus.team === 'player' ? '#4aa3e0' : '#e04a38';
    ctx.lineWidth = 1.8;
    ctx.stroke();
    drawFigure(ctx, PX + 60, uy + 96, 1.55, focus);
    text(ctx, focus.name, PX + 120, uy + 52, 19, INK, true);
    text(ctx, `${c.label}  •  ${focus.team === 'player' ? 'Warden' : 'Enemy'}`, PX + 120, uy + 72, 12.5, DIM);
    // HP bar.
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    ctx.fillRect(PX + 120, uy + 80, 240, 13);
    const frac = focus.hp / focus.maxHp;
    ctx.fillStyle = frac > 0.5 ? '#5ad98a' : frac > 0.25 ? '#ffb347' : '#ff5a4a';
    ctx.fillRect(PX + 120, uy + 80, 240 * frac, 13);
    text(ctx, `HP ${focus.hp} / ${focus.maxHp}`, PX + 240, uy + 91, 11.5, '#14100c', true, 'center');
    const stats = [
      ['ATK', focus.atk], ['DEF', focus.def + (focus.guard || 0)],
      ['MOV', focus.mov], ['RNG', focus.rng[0] === focus.rng[1] ? focus.rng[0] : `${focus.rng[0]}-${focus.rng[1]}`],
      ['SPD', focus.spd], ['AP', focus.team === 'player' ? (focus.acted ? 'Spent' : 'Ready') : '—'],
    ];
    stats.forEach(([k2, v], i) => {
      const sx = PX + 120 + (i % 3) * 84;
      const sy = uy + 118 + Math.floor(i / 3) * 26;
      text(ctx, k2, sx, sy, 11, GOLD, true);
      text(ctx, `${v}`, sx + 40, sy, 14, INK, true);
    });
    text(ctx, `Skill: ${c.skill}`, PX + 14, uy + 162, 13, '#ffb347', true);
    text(ctx, c.skillText, PX + 14, uy + 181, 12, DIM);
  } else {
    text(ctx, 'Select a warden to command.', PX + 14, uy + 60, 13.5, DIM);
    text(ctx, 'Blue tiles: move   Red tiles: attack range', PX + 14, uy + 86, 12.5, DIM);
    text(ctx, 'Tab cycles wardens. Space ends the turn.', PX + 14, uy + 108, 12.5, DIM);
  }

  // Forecast or terrain intel.
  const fy = uy + 204;
  panel(ctx, PX, fy, PW, 150, st.forecast ? 'COMBAT FORECAST' : 'BATTLEFIELD');
  if (st.forecast) {
    const a = byId(st, st.forecast.attackerId);
    const d = byId(st, st.forecast.defenderId);
    const kindLabel = { attack: 'Attack', pierce: 'Piercing Shot', charge: 'Lance Charge', nova: 'Ember Nova (splash)' }[st.forecast.kind];
    text(ctx, `${a.name} — ${kindLabel}`, PX + 14, fy + 46, 14.5, '#9fd0ff', true);
    text(ctx, `Damage ${st.forecast.dmg}   Hit ${st.forecast.hit}%`, PX + 14, fy + 70, 14, INK, true);
    text(ctx, `${d.name}  HP ${d.hp} → ${Math.max(0, d.hp - st.forecast.dmg)}`, PX + 14, fy + 92, 13, DIM);
    if (st.forecast.counter) {
      text(ctx, `Counter: ${st.forecast.counter.dmg} dmg, ${st.forecast.counter.hit}% hit`, PX + 14, fy + 114, 13, '#ff8a70', true);
    } else {
      text(ctx, 'No counterattack.', PX + 14, fy + 114, 13, '#5ad98a');
    }
    text(ctx, 'Click target again / Enter to strike — Esc cancels', PX + 14, fy + 136, 11.5, GOLD);
  } else {
    const t = terrainAt(st, st.cursor.x, st.cursor.y);
    const occ = unitAt(st, st.cursor.x, st.cursor.y);
    text(ctx, t.name, PX + 14, fy + 46, 15, INK, true);
    const bits = [];
    bits.push(Number.isFinite(t.cost) ? `Move cost ${t.cost}` : 'Impassable');
    if (t.def) bits.push(`DEF +${t.def}`);
    if (t.avoid) bits.push(`Avoid ${t.avoid}%`);
    if (t.heal) bits.push(`Heals ${t.heal}/round`);
    text(ctx, bits.join('   •   '), PX + 14, fy + 70, 13, DIM);
    text(ctx, occ ? `${occ.name} (${CLASSES[occ.cls].label}) stands here.` : 'No unit on this tile.', PX + 14, fy + 94, 13, DIM);
    text(ctx, st.phase === 'enemy' ? 'The enemy is moving...' : 'Click a blue tile to move, a red enemy to attack.', PX + 14, fy + 122, 12.5, GOLD);
  }

  // Action buttons.
  const by2 = fy + 158;
  const canAct = !!(sel && st.phase === 'player' && !sel.acted && !st.anim);
  button(ctx, ui, 'skill', PX, by2, 188, 46,
    sel ? `Skill: ${CLASSES[sel.cls].skill}` : 'Skill',
    { enabled: canAct, armed: st.skillArmed, size: 13 });
  button(ctx, ui, 'wait', PX + 200, by2, 188, 46, 'Wait', { enabled: canAct });
  button(ctx, ui, 'endturn', PX, by2 + 56, PW, 52, 'END TURN  (Space)',
    { enabled: st.phase === 'player' && !st.anim, primary: true, size: 16 });
  button(ctx, ui, 'help', PX, by2 + 118, 124, 40, 'Help (H)', { size: 12.5 });
  button(ctx, ui, 'mute', PX + 132, by2 + 118, 124, 40, ui.muted ? 'Unmute (M)' : 'Mute (M)', { size: 12.5 });
  button(ctx, ui, 'title', PX + 264, by2 + 118, 124, 40, 'Title', { size: 12.5 });
}

// ---- log strip ---------------------------------------------------------

function drawLog(ctx, st) {
  const ly = BY + ROWS * TILE + 16;
  panel(ctx, BX - 8, ly, COLS * TILE + 16, H - ly - 12, null);
  const lines = st.log.slice(-4);
  lines.forEach((line, i) => {
    text(ctx, line, BX + 8, ly + 24 + i * 19, 13, i === lines.length - 1 ? INK : DIM);
  });
}

// ---- overlays ----------------------------------------------------------

function dim(ctx, alpha = 0.62) {
  ctx.fillStyle = `rgba(12,9,18,${alpha})`;
  ctx.fillRect(0, 0, W, H);
}

function drawTitle(ctx, st, ui) {
  // Live board behind, dimmed, with a title card.
  dim(ctx, 0.55);
  const cx = W / 2;
  panel(ctx, cx - 360, 92, 720, 616, null);
  ctx.font = 'bold 64px Georgia, serif';
  ctx.fillStyle = INK;
  ctx.textAlign = 'center';
  ctx.fillText('EMBERWARD', cx, 196);
  text(ctx, 'Tactics of the Ashen Vale', cx, 230, 19, GOLD, false, 'center');
  text(ctx, 'Five lantern wardens. Three missions. One cold pyre to relight.', cx, 262, 14.5, DIM, false, 'center');
  // Warden lineup.
  const wardens = st.units.filter((u) => u.team === 'player');
  wardens.forEach((u, i) => {
    const x = cx - 240 + i * 120;
    drawFigure(ctx, x, 336, 1.35, u);
    text(ctx, u.name, x, 388, 13, INK, true, 'center');
    text(ctx, CLASSES[u.cls].label, x, 406, 11, DIM, false, 'center');
  });
  text(ctx, 'CHOOSE A MISSION', cx, 448, 13, GOLD, true, 'center');
  const names = ['1 · The Ashen Ford', '2 · Thornwood Hollow', '3 · Cinder Peak'];
  names.forEach((n, i) => {
    button(ctx, ui, `mission${i}`, cx - 330 + i * 226, 462, 214, 54, n, { size: 14 });
  });
  button(ctx, ui, 'help', cx - 110, 532, 220, 46, 'How to Play (H)', { size: 14 });
  text(ctx, 'Click / arrows + Enter to command  •  Tab cycles wardens  •  Space ends turn', cx, 616, 12.5, DIM, false, 'center');
  text(ctx, 'Forest and forts grant cover. Hills grant +1 ATK. Watch the counterattack!', cx, 640, 12.5, DIM, false, 'center');
}

function drawHelp(ctx, ui) {
  dim(ctx, 0.7);
  const x = W / 2 - 380, y = 84;
  panel(ctx, x, y, 760, 632, null);
  ctx.font = 'bold 34px Georgia, serif';
  ctx.fillStyle = INK;
  ctx.textAlign = 'center';
  ctx.fillText('How to Play', W / 2, y + 56);
  const lines = [
    ['Goal', 'Defeat every enemy (or rout Ashlord Vex on Cinder Peak).'],
    ['Select', 'Click a warden, or press Tab to cycle. Blue tiles are movement,'],
    ['', 'red tiles are attack range from where the warden stands.'],
    ['Move', 'Click a blue tile. Then attack, use a skill, heal, or Wait.'],
    ['', 'Esc undoes the move before you commit to an action.'],
    ['Attack', 'Click a red-outlined enemy to see the forecast: damage, hit %,'],
    ['', 'and the counterattack. Click again (or Enter) to strike.'],
    ['Skills', 'Knight guards, Archer pierces DEF, Mage splashes a cross,'],
    ['', 'Healer mends 12 HP, Rider charges harder the farther he rode.'],
    ['Terrain', 'Forest DEF+2, Hill DEF+1 and +1 ATK, Fort DEF+3 and heals.'],
    ['', 'Rivers and cinder rock are impassable; bridges cross the Sarn.'],
    ['Keys', 'Arrows/WASD cursor · Enter confirm · Tab next warden'],
    ['', 'Space/E end turn · H help · M mute · Esc cancel'],
  ];
  lines.forEach(([k2, v], i) => {
    text(ctx, k2, x + 60, y + 104 + i * 30, 14, GOLD, true);
    text(ctx, v, x + 150, y + 104 + i * 30, 14, INK);
  });
  button(ctx, ui, 'closehelp', W / 2 - 110, y + 540, 220, 48, 'Back to Battle', { size: 15, primary: true });
}

function drawEnd(ctx, st, ui) {
  dim(ctx, 0.58);
  const cx = W / 2;
  const won = st.phase === 'won';
  panel(ctx, cx - 320, 170, 640, 460, null);
  ctx.font = 'bold 58px Georgia, serif';
  ctx.fillStyle = won ? '#ffe9a8' : '#ff8a70';
  ctx.textAlign = 'center';
  ctx.fillText(won ? 'VICTORY' : 'DEFEAT', cx, 262);
  text(ctx, won ? 'The lanterns of the vale burn bright again.' : 'The ash settles over the vale...', cx, 298, 15, DIM, false, 'center');
  const survivors = alive(st, 'player');
  survivors.forEach((u, i) => {
    const x = cx - (survivors.length - 1) * 62 + i * 124;
    drawFigure(ctx, x, 372, 1.25, u);
    text(ctx, `${u.name} ${u.hp}HP`, x, 420, 12, INK, true, 'center');
  });
  const stats = [
    ['Rounds', st.round],
    ['Wardens standing', `${survivors.length} / 5`],
    ['Enemies felled', st.stats.kills],
    ['Damage dealt', st.stats.dealt],
  ];
  stats.forEach(([k2, v], i) => {
    const x = cx - 240 + i * 160;
    text(ctx, `${v}`, x, 478, 24, INK, true, 'center');
    text(ctx, k2, x, 500, 11.5, DIM, false, 'center');
  });
  if (won && st.missionIndex < 2) {
    button(ctx, ui, 'next', cx - 230, 528, 220, 52, 'Next Mission', { primary: true, size: 15 });
    button(ctx, ui, 'restart', cx + 10, 528, 220, 52, 'Replay', { size: 15 });
  } else {
    button(ctx, ui, 'restart', cx - 230, 528, 220, 52, won ? 'Play Again' : 'Try Again', { primary: true, size: 15 });
    button(ctx, ui, 'title', cx + 10, 528, 220, 52, 'Title Screen', { size: 15 });
  }
}

function drawBanner(ctx, st) {
  if (!st.banner || st.bannerT <= 0) return;
  const a = Math.min(1, st.bannerT * 1.6);
  ctx.save();
  ctx.globalAlpha = a;
  ctx.fillStyle = st.banner.includes('ENEMY') ? 'rgba(90,24,18,0.88)' : 'rgba(24,44,84,0.88)';
  ctx.fillRect(0, 104, W, 84);
  ctx.fillStyle = GOLD;
  ctx.fillRect(0, 104, W, 2);
  ctx.fillRect(0, 186, W, 2);
  ctx.font = 'bold 44px Georgia, serif';
  ctx.fillStyle = INK;
  ctx.textAlign = 'center';
  ctx.fillText(st.banner, W / 2, 160);
  ctx.restore();
}

// ---- entry -------------------------------------------------------------

export function draw(ctx, st, ui) {
  ui.buttons = [];
  // Backdrop: dusk gradient with ember motes.
  const bg = ctx.createLinearGradient(0, 0, 0, H);
  bg.addColorStop(0, '#2a2138');
  bg.addColorStop(1, '#171221');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);
  for (let i = 0; i < 46; i++) {
    const ex = hash(i, 7, 1) * W;
    const ey = hash(i, 7, 2) * H;
    ctx.fillStyle = `rgba(255,${140 + Math.floor(hash(i, 7, 3) * 80)},60,${0.10 + hash(i, 7, 4) * 0.22})`;
    ctx.beginPath();
    ctx.arc(ex, ey, 1 + hash(i, 7, 5) * 2.2, 0, Math.PI * 2);
    ctx.fill();
  }
  drawTurnBar(ctx, st, ui);
  drawBoard(ctx, st, ui);
  drawPanel(ctx, st, ui);
  drawLog(ctx, st);
  if (ui.screen === 'title') drawTitle(ctx, st, ui);
  else if (ui.screen === 'help') drawHelp(ctx, ui);
  else if (st.phase === 'won' || st.phase === 'lost') drawEnd(ctx, st, ui);
  drawBanner(ctx, st);
}
