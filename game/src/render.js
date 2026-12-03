// FULCRUM — all canvas drawing: HUD, gauge, tilting tower, water, rack,
// title / how-to / pause / end screens. Pure drawing: reads `game` state,
// writes button hit-rects back to `game.uiRects` for the input layer.

import { CFG, COLORS } from './config.js';
import { massSubscript } from './weights.js';
import { cellMidY, isSubmerged } from './physics.js';

const FONT = 'ui-monospace, "SF Mono", "Roboto Mono", monospace';

function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function fmtScore(n) {
  return n.toLocaleString('en-US').padStart(7, '0');
}

function fmtTime(seconds) {
  const s = Math.max(0, Math.ceil(seconds));
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
}

function tiltColor(theta) {
  const a = Math.abs(theta);
  if (a >= CFG.TIP_ANGLE) return COLORS.critical;
  if (a >= 8) return COLORS.caution;
  return COLORS.safe;
}

function button(ctx, rect, label, opts = {}) {
  const { fill = COLORS.panel, edge = COLORS.panelEdge, text = COLORS.hudText, glow = null } = opts;
  if (glow) {
    ctx.save();
    ctx.shadowColor = glow;
    ctx.shadowBlur = 14;
    rr(ctx, rect.x, rect.y, rect.w, rect.h, 6);
    ctx.fillStyle = fill;
    ctx.fill();
    ctx.restore();
  } else {
    rr(ctx, rect.x, rect.y, rect.w, rect.h, 6);
    ctx.fillStyle = fill;
    ctx.fill();
  }
  ctx.strokeStyle = edge;
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.fillStyle = text;
  ctx.font = `bold ${opts.size ?? 15}px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, rect.x + rect.w / 2, rect.y + rect.h / 2 + 1);
}

// ---------------------------------------------------------------- background

function drawBackground(ctx) {
  ctx.fillStyle = COLORS.bg;
  ctx.fillRect(0, 0, CFG.W, CFG.H);
  // Faint girder grid for depth.
  ctx.strokeStyle = 'rgba(38, 45, 56, 0.55)';
  ctx.lineWidth = 1;
  for (let x = 0; x <= CFG.W; x += 60) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, CFG.H);
    ctx.stroke();
  }
  for (let y = 0; y <= CFG.H; y += 60) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(CFG.W, y);
    ctx.stroke();
  }
}

// ---------------------------------------------------------------- HUD + gauge

function drawHUD(ctx, game) {
  ctx.fillStyle = '#161c26';
  ctx.fillRect(0, 0, CFG.W, 30);
  ctx.strokeStyle = COLORS.panelEdge;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(0, 30.5);
  ctx.lineTo(CFG.W, 30.5);
  ctx.stroke();

  ctx.textBaseline = 'middle';
  ctx.font = `bold 16px ${FONT}`;
  ctx.fillStyle = COLORS.goldBright;
  ctx.textAlign = 'left';
  ctx.fillText('◆ FULCRUM', 16, 16);

  ctx.font = `15px ${FONT}`;
  ctx.fillStyle = COLORS.hudText;
  ctx.textAlign = 'center';
  const time = game.state === 'title' || game.state === 'howto'
    ? '02:30'
    : fmtTime(game.timeLeft());
  ctx.fillText(`TIME ${time}`, 330, 16);
  const tilt = game.state === 'title' || game.state === 'howto'
    ? '+0.0°'
    : `${game.tilt >= 0 ? '+' : '−'}${Math.abs(game.tilt).toFixed(1)}°`;
  ctx.fillStyle = tiltColor(game.tilt);
  ctx.fillText(`TILT ${tilt}`, 520, 16);
  ctx.fillStyle = COLORS.hudText;
  ctx.fillText(`SCORE ${fmtScore(game.score)}`, 700, 16);

  const pauseRect = { x: 872, y: 5, w: 72, h: 20 };
  button(ctx, pauseRect, game.state === 'pause' ? 'RESUME' : 'PAUSE', { size: 12 });
  game.uiRects.pause = pauseRect;
}

function drawGauge(ctx, game) {
  const { GAUGE_X: cx, GAUGE_Y: cy, GAUGE_R: r } = CFG;
  const toRad = (deg) => ((deg - 90) * Math.PI) / 180; // 0 deg = needle straight up
  // Dial face.
  ctx.beginPath();
  ctx.arc(cx, cy, r, toRad(-32), toRad(32));
  ctx.strokeStyle = COLORS.panelEdge;
  ctx.lineWidth = 10;
  ctx.stroke();
  // Safe zone (-10..+10) green, danger zones (+/-18..30) crimson.
  ctx.beginPath();
  ctx.arc(cx, cy, r, toRad(-10), toRad(10));
  ctx.strokeStyle = COLORS.safe;
  ctx.lineWidth = 10;
  ctx.stroke();
  for (const [a0, a1] of [[-30, -18], [18, 30]]) {
    ctx.beginPath();
    ctx.arc(cx, cy, r, toRad(a0), toRad(a1));
    ctx.strokeStyle = COLORS.critical;
    ctx.lineWidth = 10;
    ctx.stroke();
    // Hazard striping across the danger arc.
    ctx.save();
    ctx.strokeStyle = 'rgba(255,255,255,0.55)';
    ctx.lineWidth = 2;
    for (let a = a0 + 2; a < a1; a += 4) {
      const p0 = [cx + (r - 6) * Math.cos(toRad(a)), cy + (r - 6) * Math.sin(toRad(a))];
      const p1 = [cx + (r + 6) * Math.cos(toRad(a)), cy + (r + 6) * Math.sin(toRad(a))];
      ctx.beginPath();
      ctx.moveTo(p0[0], p0[1]);
      ctx.lineTo(p1[0], p1[1]);
      ctx.stroke();
    }
    ctx.restore();
  }
  // Tick marks at -30/-18/-10/0/10/18/30; numbers only at -30/0/+30, placed
  // outside the arc (radius r+12) where they clear the HUD bar above.
  ctx.strokeStyle = COLORS.hudDim;
  ctx.lineWidth = 1.5;
  for (const a of [-30, -18, -10, 0, 10, 18, 30]) {
    const p0 = [cx + (r - 7) * Math.cos(toRad(a)), cy + (r - 7) * Math.sin(toRad(a))];
    const p1 = [cx + (r + 7) * Math.cos(toRad(a)), cy + (r + 7) * Math.sin(toRad(a))];
    ctx.beginPath();
    ctx.moveTo(p0[0], p0[1]);
    ctx.lineTo(p1[0], p1[1]);
    ctx.stroke();
  }
  ctx.fillStyle = COLORS.hudDim;
  ctx.font = `bold 11px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (const a of [-30, 0, 30]) {
    const x = cx + (r + 14) * Math.cos(toRad(a));
    const y = cy + (r + 14) * Math.sin(toRad(a));
    ctx.fillText(a === 0 ? '0' : `${a > 0 ? '+' : ''}${a}`, x, y);
  }
  // Needle (eased angle), coloured by zone.
  const theta = game.tiltRender;
  const nx = cx + (r - 6) * Math.cos(toRad(theta));
  const ny = cy + (r - 6) * Math.sin(toRad(theta));
  ctx.strokeStyle = tiltColor(theta);
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(cx, cy);
  ctx.lineTo(nx, ny);
  ctx.stroke();
  ctx.fillStyle = tiltColor(theta);
  ctx.beginPath();
  ctx.arc(cx, cy, 5, 0, Math.PI * 2);
  ctx.fill();
  // No text label under the dial: it would sit on the tower's top row, and
  // the HUD bar already shows the numeric tilt.
}

// ---------------------------------------------------------------- tower

function drawBlock(ctx, game, cell, shakeX) {
  const x = CFG.BOARD_X0 + cell.col * CFG.PITCH_X + shakeX;
  const y = CFG.BOARD_Y0 + cell.row * CFG.PITCH_Y;
  const submerged = isSubmerged(cell.row, game.waterY);
  const selected = game.buffer.includes(cell);
  const goldFlash = game.fx.goldCells.has(cell) && game.elapsed < game.fx.goldUntil;

  ctx.save();
  if (selected) {
    ctx.shadowColor = COLORS.select;
    ctx.shadowBlur = 12;
  }
  rr(ctx, x, y, CFG.BLOCK_W, CFG.BLOCK_H, 4);
  if (cell.keystone) {
    ctx.fillStyle = COLORS.keystone;
    ctx.fill();
    ctx.strokeStyle = COLORS.keystoneTrim;
    ctx.lineWidth = 2;
    ctx.stroke();
    // Tiny gold diamond, top-left.
    ctx.fillStyle = COLORS.goldBright;
    ctx.beginPath();
    ctx.moveTo(x + 9, y + 5);
    ctx.lineTo(x + 13, y + 9);
    ctx.lineTo(x + 9, y + 13);
    ctx.lineTo(x + 5, y + 9);
    ctx.closePath();
    ctx.fill();
  } else {
    ctx.fillStyle = COLORS.tile;
    ctx.fill();
    ctx.strokeStyle = selected ? COLORS.select : '#94a3b8';
    ctx.lineWidth = selected ? 3 : 1;
    ctx.stroke();
  }
  ctx.restore();

  // Glyph.
  ctx.fillStyle = cell.keystone ? COLORS.keystoneText : COLORS.tileText;
  ctx.font = `bold 20px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  if (submerged) {
    ctx.save();
    ctx.strokeStyle = '#7dd3fc';
    ctx.lineWidth = 3;
    ctx.strokeText(cell.letter, x + CFG.BLOCK_W / 2, y + CFG.BLOCK_H / 2 + 1);
    ctx.restore();
  }
  ctx.fillText(cell.letter, x + CFG.BLOCK_W / 2, y + CFG.BLOCK_H / 2 + 1);
  // Mass subscript, bottom-right.
  ctx.fillStyle = cell.keystone ? '#d97706' : COLORS.tileSub;
  ctx.font = `10px ${FONT}`;
  ctx.textAlign = 'right';
  ctx.textBaseline = 'alphabetic';
  ctx.fillText(massSubscript(cell.mass), x + CFG.BLOCK_W - 4, y + CFG.BLOCK_H - 4);
  // Submerged: bright-blue inner stroke so the glyph stays readable.
  if (submerged) {
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.9)';
    ctx.lineWidth = 1.5;
    rr(ctx, x + 2, y + 2, CFG.BLOCK_W - 4, CFG.BLOCK_H - 4, 3);
    ctx.stroke();
  }
  // Valid-word gold flash.
  if (goldFlash) {
    ctx.fillStyle = 'rgba(245, 158, 11, 0.45)';
    rr(ctx, x, y, CFG.BLOCK_W, CFG.BLOCK_H, 4);
    ctx.fill();
  }
}

function drawTower(ctx, game) {
  const shakeX = game.fx.shakeUntil > game.elapsed
    ? Math.sin(game.elapsed * 90) * 5 * ((game.fx.shakeUntil - game.elapsed) / 0.35)
    : 0;
  ctx.save();
  ctx.translate(CFG.PIVOT_X, CFG.PIVOT_Y);
  ctx.rotate((game.tiltRender * Math.PI) / 180);
  ctx.translate(-CFG.PIVOT_X, -CFG.PIVOT_Y);
  // Beam bed under row 9.
  ctx.fillStyle = COLORS.girder;
  rr(ctx, CFG.BOARD_X0 - 8, CFG.PIVOT_Y, CFG.COLS * CFG.PITCH_X - CFG.GAP + 16, 8, 3);
  ctx.fill();
  ctx.fillStyle = '#3a4556';
  for (let i = 0; i < 7; i += 1) {
    ctx.beginPath();
    ctx.arc(CFG.BOARD_X0 + 20 + i * 52, CFG.PIVOT_Y + 4, 1.8, 0, Math.PI * 2);
    ctx.fill();
  }
  for (const cell of game.board.aliveCells()) drawBlock(ctx, game, cell, shakeX);
  ctx.restore();
}

function drawFulcrum(ctx) {
  ctx.fillStyle = COLORS.girder;
  ctx.beginPath();
  ctx.moveTo(CFG.PIVOT_X, CFG.PIVOT_Y + 8);
  ctx.lineTo(CFG.PIVOT_X - 58, 562);
  ctx.lineTo(CFG.PIVOT_X + 58, 562);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = '#3a4556';
  ctx.lineWidth = 2;
  ctx.stroke();
  // Apex pin.
  ctx.fillStyle = COLORS.gold;
  ctx.beginPath();
  ctx.arc(CFG.PIVOT_X, CFG.PIVOT_Y + 8, 5, 0, Math.PI * 2);
  ctx.fill();
}

// ---------------------------------------------------------------- water

function drawWater(ctx, game) {
  const y = game.waterY;
  if (y >= CFG.H) return;
  ctx.fillStyle = COLORS.water;
  ctx.fillRect(0, y, CFG.W, CFG.H - y);
  // Foam line with a slow deterministic wave.
  ctx.strokeStyle = COLORS.waterLine;
  ctx.lineWidth = 3;
  ctx.beginPath();
  for (let x = 0; x <= CFG.W; x += 12) {
    const wy = y + Math.sin(x / 55 + game.elapsed * 1.4) * 2.5;
    if (x === 0) ctx.moveTo(x, wy);
    else ctx.lineTo(x, wy);
  }
  ctx.stroke();
  // Bubbles rising off submerged blocks (deterministic phase).
  ctx.fillStyle = 'rgba(186, 230, 253, 0.75)';
  let i = 0;
  for (const cell of game.board.aliveCells()) {
    if (!isSubmerged(cell.row, y)) continue;
    const bx = CFG.BOARD_X0 + cell.col * CFG.PITCH_X + 12 + ((i * 23) % 28);
    const phase = (game.elapsed * 26 + i * 37) % 34;
    const by = cellMidY(cell.row) - phase;
    if (by > y) {
      ctx.beginPath();
      ctx.arc(bx, by, 2.5, 0, Math.PI * 2);
      ctx.fill();
    }
    i += 1;
  }
}

// ---------------------------------------------------------------- rack + hazard + toast

function drawRack(ctx, game) {
  ctx.fillStyle = 'rgba(22, 28, 38, 0.92)';
  ctx.fillRect(0, 564, CFG.W, 36);
  ctx.strokeStyle = COLORS.panelEdge;
  ctx.beginPath();
  ctx.moveTo(0, 564.5);
  ctx.lineTo(CFG.W, 564.5);
  ctx.stroke();

  ctx.fillStyle = COLORS.hudDim;
  ctx.font = `bold 13px ${FONT}`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText('CURRENT WORD:', 18, 583);

  // Staging slots.
  for (let i = 0; i < CFG.MAX_WORD; i += 1) {
    const x = 168 + i * 36;
    const y = 569;
    rr(ctx, x, y, 30, 26, 4);
    const staged = game.buffer[i];
    ctx.fillStyle = staged ? COLORS.select : '#1e293b';
    ctx.fill();
    ctx.strokeStyle = staged ? COLORS.select : COLORS.panelEdge;
    ctx.lineWidth = 1.5;
    ctx.stroke();
    if (staged) {
      ctx.fillStyle = '#082f49';
      ctx.font = `bold 16px ${FONT}`;
      ctx.textAlign = 'center';
      ctx.fillText(staged.letter, x + 15, y + 14);
    }
  }
  // Invalid-word red flash on the rack.
  if (game.fx.invalidUntil > game.elapsed) {
    ctx.strokeStyle = COLORS.invalid;
    ctx.lineWidth = 3;
    rr(ctx, 164, 566, 7 * 36 + 2, 32, 5);
    ctx.stroke();
  }

  // Keystone progress diamonds.
  const remaining = game.board.keystonesRemaining();
  ctx.fillStyle = COLORS.hudDim;
  ctx.font = `bold 12px ${FONT}`;
  ctx.textAlign = 'left';
  ctx.fillText('KEYSTONES', 440, 583);
  for (let k = 0; k < CFG.KEYSTONES; k += 1) {
    const dx = 528 + k * 17;
    ctx.fillStyle = k < CFG.KEYSTONES - remaining ? COLORS.goldBright : '#475569';
    ctx.beginPath();
    ctx.moveTo(dx, 576);
    ctx.lineTo(dx + 5, 582);
    ctx.lineTo(dx, 588);
    ctx.lineTo(dx - 5, 582);
    ctx.closePath();
    ctx.fill();
  }

  const clearRect = { x: 668, y: 570, w: 84, h: 24 };
  const submitRect = { x: 762, y: 570, w: 120, h: 24 };
  button(ctx, clearRect, 'CLEAR (⌫)', { size: 12 });
  button(ctx, submitRect, 'SUBMIT (⏎)', {
    size: 12,
    fill: '#14532d',
    edge: COLORS.safe,
    text: '#bbf7d0',
  });
  game.uiRects.clear = clearRect;
  game.uiRects.submit = submitRect;
}

function drawTipHazard(ctx, game) {
  if (!game.tipActive) return;
  // Pulsing red vignette on the canvas borders.
  const pulse = 0.35 + 0.25 * Math.sin(game.elapsed * 9);
  ctx.strokeStyle = `rgba(239, 68, 68, ${pulse.toFixed(3)})`;
  ctx.lineWidth = 10;
  ctx.strokeRect(5, 5, CFG.W - 10, CFG.H - 10);
  // Countdown banner over the fulcrum.
  const secs = Math.max(0, game.tipCountdown).toFixed(1);
  ctx.fillStyle = 'rgba(69, 10, 10, 0.92)';
  rr(ctx, 360, 448, 240, 40, 6);
  ctx.fill();
  ctx.strokeStyle = COLORS.critical;
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.fillStyle = '#fecaca';
  ctx.font = `bold 20px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(`⚠ TIP HAZARD ${secs}s`, 480, 469);
}

function drawToast(ctx, game) {
  if (!game.fx.toast || game.elapsed > game.fx.toastUntil) return;
  ctx.font = `bold 18px ${FONT}`;
  const w = ctx.measureText(game.fx.toast).width + 36;
  ctx.fillStyle = 'rgba(22, 28, 38, 0.92)';
  rr(ctx, (CFG.W - w) / 2, 300, w, 36, 6);
  ctx.fill();
  ctx.strokeStyle = COLORS.gold;
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.fillStyle = COLORS.goldBright;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(game.fx.toast, CFG.W / 2, 319);
}

// ---------------------------------------------------------------- screens

function drawTitle(ctx, game) {
  // Gentle rocking mini-lever behind the logo.
  ctx.save();
  ctx.translate(CFG.PIVOT_X, 330);
  ctx.rotate((Math.sin(game.elapsed * 0.9) * 3 * Math.PI) / 180);
  ctx.fillStyle = COLORS.girder;
  rr(ctx, -170, -8, 340, 12, 4);
  ctx.fill();
  const demo = ['F', 'U', 'L', 'C', 'R', 'U', 'M'];
  demo.forEach((letter, i) => {
    const x = -170 + 12 + i * 47;
    rr(ctx, x, -52, 40, 40, 4);
    ctx.fillStyle = i === 3 ? COLORS.keystone : COLORS.tile;
    ctx.fill();
    ctx.fillStyle = i === 3 ? COLORS.keystoneText : COLORS.tileText;
    ctx.font = `bold 20px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(letter, x + 20, -31);
  });
  ctx.restore();
  // Fulcrum under the mini lever.
  ctx.fillStyle = COLORS.girder;
  ctx.beginPath();
  ctx.moveTo(480, 336);
  ctx.lineTo(440, 372);
  ctx.lineTo(520, 372);
  ctx.closePath();
  ctx.fill();

  // Logo.
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  const grad = ctx.createLinearGradient(300, 60, 660, 140);
  grad.addColorStop(0, '#fbbf24');
  grad.addColorStop(1, '#f59e0b');
  ctx.fillStyle = grad;
  ctx.font = `bold 76px ${FONT}`;
  ctx.fillText('FULCRUM', 480, 148);
  ctx.fillStyle = COLORS.hudDim;
  ctx.font = `16px ${FONT}`;
  ctx.fillText('A PHYSICS-DRIVEN DEMOLITION WORD GAME', 480, 178);
  ctx.fillStyle = COLORS.hudText;
  ctx.font = `14px ${FONT}`;
  ctx.fillText('Every letter has weight. Every word shifts the balance.', 480, 204);

  // Rule preview card.
  ctx.fillStyle = 'rgba(26, 34, 48, 0.95)';
  rr(ctx, 230, 392, 500, 92, 8);
  ctx.fill();
  ctx.strokeStyle = COLORS.panelEdge;
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.fillStyle = COLORS.hudText;
  ctx.font = `13px ${FONT}`;
  ctx.textAlign = 'left';
  ctx.fillText('•  Type or click valid 3–7 letter words to dissolve blocks', 250, 418);
  ctx.fillText('•  Keep the tilt inside ±18° — water doubles submerged weight', 250, 442);
  ctx.fillText('•  Excavate all 7 golden Keystones before 150 s run out', 250, 466);

  const btn = { x: 330, y: 500, w: 300, h: 48 };
  button(ctx, btn, 'COMMENCE DEMOLITION', {
    size: 17,
    fill: '#451a03',
    edge: COLORS.gold,
    text: COLORS.goldBright,
    glow: COLORS.gold,
  });
  game.uiRects.commence = btn;

  if (game.highScore > 0) {
    ctx.fillStyle = COLORS.hudDim;
    ctx.font = `13px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.fillText(`HIGH SCORE  ${fmtScore(game.highScore)}`, 480, 576);
  }
}

function drawHowTo(ctx, game) {
  ctx.fillStyle = COLORS.scrim;
  ctx.fillRect(0, 0, CFG.W, CFG.H);
  ctx.fillStyle = COLORS.panel;
  rr(ctx, 180, 70, 600, 460, 10);
  ctx.fill();
  ctx.strokeStyle = COLORS.panelEdge;
  ctx.lineWidth = 2;
  ctx.stroke();

  ctx.fillStyle = COLORS.goldBright;
  ctx.font = `bold 26px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  ctx.fillText('HOW TO PLAY', 480, 116);

  // Lever schematic: beam on a fulcrum, column arms labelled.
  ctx.strokeStyle = COLORS.hudDim;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(300, 190);
  ctx.lineTo(660, 190);
  ctx.stroke();
  ctx.fillStyle = COLORS.girder;
  ctx.beginPath();
  ctx.moveTo(480, 190);
  ctx.lineTo(452, 226);
  ctx.lineTo(508, 226);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = COLORS.hudDim;
  ctx.font = `12px ${FONT}`;
  ctx.textAlign = 'center';
  ['−3', '−2', '−1', '0', '+1', '+2', '+3'].forEach((label, i) => {
    ctx.fillText(label, 300 + i * 60, 246);
  });
  ctx.fillStyle = COLORS.hudText;
  ctx.font = `bold 15px ${FONT}`;
  ctx.fillText('E = 1 kg', 330, 172);
  ctx.fillText('Z = 10 kg', 630, 172);
  ctx.fillStyle = COLORS.critical;
  ctx.fillText('Z', 630, 150);
  ctx.fillStyle = COLORS.safe;
  ctx.fillText('E', 330, 150);

  ctx.fillStyle = COLORS.hudText;
  ctx.font = `15px ${FONT}`;
  ctx.textAlign = 'left';
  const rules = [
    '1.  Type A–Z or click tiles to stage a word, then ENTER',
    '     to submit. Valid words are 3–7 letters long.',
    '2.  Dissolved blocks shift the tower. Keep the tilt',
    '     between −18° and +18° — 3 s past it and you capsize.',
    '3.  Rising water doubles the weight of submerged blocks.',
    '4.  Destroy all 7 golden Keystone blocks at the base',
    '     before the 150 s timer runs out. Good luck.',
  ];
  rules.forEach((line, i) => ctx.fillText(line, 220, 288 + i * 26));

  const btn = { x: 380, y: 470, w: 200, h: 42 };
  button(ctx, btn, 'BEGIN', {
    size: 17,
    fill: '#451a03',
    edge: COLORS.gold,
    text: COLORS.goldBright,
    glow: COLORS.gold,
  });
  game.uiRects.begin = btn;
}

function drawPause(ctx, game) {
  ctx.fillStyle = COLORS.scrim;
  ctx.fillRect(0, 0, CFG.W, CFG.H);
  ctx.fillStyle = COLORS.goldBright;
  ctx.font = `bold 34px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  ctx.fillText('PAUSED', 480, 260);
  ctx.fillStyle = COLORS.hudDim;
  ctx.font = `15px ${FONT}`;
  ctx.fillText('Timer, tilt and water are frozen.', 480, 292);
  const resume = { x: 330, y: 330, w: 300, h: 44 };
  const restart = { x: 330, y: 388, w: 300, h: 44 };
  button(ctx, resume, 'RESUME', { size: 16, fill: '#14532d', edge: COLORS.safe, text: '#bbf7d0' });
  button(ctx, restart, 'RESTART ROUND', { size: 16 });
  game.uiRects.resume = resume;
  game.uiRects.restart = restart;
}

function drawEnd(ctx, game) {
  ctx.fillStyle = 'rgba(4, 8, 16, 0.55)';
  ctx.fillRect(0, 0, CFG.W, CFG.H);
  const won = game.outcome === 'win';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = won ? COLORS.goldBright : COLORS.critical;
  ctx.font = `bold 40px ${FONT}`;
  ctx.fillText(
    won ? 'STRUCTURE SECURED' : game.outcome === 'flood' ? 'TOWER FLOODED' : 'TOWER COLLAPSED',
    480,
    128,
  );
  ctx.fillStyle = COLORS.hudText;
  ctx.font = `15px ${FONT}`;
  ctx.fillText(
    won
      ? 'All 7 Keystones excavated. The beam holds.'
      : game.outcome === 'flood'
        ? 'The harbour water swallowed the tower.'
        : 'The tower tipped past 18° and capsized.',
    480,
    158,
  );

  // Itemised score breakdown.
  const rows = [
    ['WORD DEMOLITION', game.ledger.words],
    ['KEYSTONE EXTRACTION', game.ledger.keystones],
    ['VICTORY BONUS', game.ledger.victory],
    ['TIME SURPLUS', game.ledger.time],
  ];
  ctx.fillStyle = COLORS.panel;
  rr(ctx, 280, 190, 400, 210, 10);
  ctx.fill();
  ctx.strokeStyle = COLORS.panelEdge;
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.font = `15px ${FONT}`;
  rows.forEach(([label, value], i) => {
    const y = 232 + i * 34;
    ctx.fillStyle = COLORS.hudDim;
    ctx.textAlign = 'left';
    ctx.fillText(label, 308, y);
    ctx.fillStyle = COLORS.hudText;
    ctx.textAlign = 'right';
    ctx.fillText(fmtScore(value), 652, y);
  });
  ctx.strokeStyle = COLORS.panelEdge;
  ctx.beginPath();
  ctx.moveTo(308, 368);
  ctx.lineTo(652, 368);
  ctx.stroke();
  ctx.fillStyle = COLORS.goldBright;
  ctx.font = `bold 20px ${FONT}`;
  ctx.textAlign = 'left';
  ctx.fillText('FINAL SCORE', 308, 392);
  ctx.textAlign = 'right';
  ctx.fillText(fmtScore(game.score), 652, 392);

  const btn = { x: 380, y: 430, w: 200, h: 44 };
  button(ctx, btn, 'PLAY AGAIN', {
    size: 16,
    fill: '#451a03',
    edge: COLORS.gold,
    text: COLORS.goldBright,
    glow: COLORS.gold,
  });
  game.uiRects.playAgain = btn;
  if (game.highScore > 0) {
    ctx.fillStyle = COLORS.hudDim;
    ctx.font = `13px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.fillText(`HIGH SCORE  ${fmtScore(game.highScore)}`, 480, 510);
  }
}

// ---------------------------------------------------------------- master draw

export function draw(ctx, game) {
  game.uiRects = {};
  drawBackground(ctx);
  if (game.state === 'title') {
    drawTitle(ctx, game);
    drawHUD(ctx, game);
    return;
  }
  // Water is drawn over the tower so submerged blocks pick up the blue
  // tint; their glyphs keep a bright-blue stroke and stay readable.
  drawTower(ctx, game);
  drawFulcrum(ctx);
  drawWater(ctx, game);
  drawGauge(ctx, game);
  drawHUD(ctx, game);
  drawRack(ctx, game);
  drawTipHazard(ctx, game);
  drawToast(ctx, game);
  if (game.state === 'howto') drawHowTo(ctx, game);
  else if (game.state === 'pause') drawPause(ctx, game);
  else if (game.state === 'over') drawEnd(ctx, game);
}
