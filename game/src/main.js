// FULCRUM — game state, master loop, scoring, and the deterministic
// ?shot= scene staging used for the screenshots. One mode, no network.

import { CFG } from './config.js';
import { Board } from './board.js';
import { isWord } from './words.js';
import { tiltFromTorque, waterYAt, isSubmerged } from './physics.js';
import { weightOf } from './weights.js';
import { Input } from './input.js';
import { Sfx } from './audio.js';
import { draw } from './render.js';

const NUDGE_LETTERS = ['E', 'D', 'B', 'F', 'K', 'J', 'Q']; // masses 1,2,3,4,5,8,10

export class Game {
  constructor(canvas) {
    this.canvas = canvas ?? null;
    this.ctx = canvas ? canvas.getContext('2d') : null;
    this.sfx = new Sfx();
    this.state = 'title'; // title | howto | play | pause | over
    this.seed = 1;
    this.board = new Board(this.seed);
    this.score = 0;
    this.ledger = { words: 0, keystones: 0, victory: 0, time: 0 };
    this.elapsed = 0;
    this.tilt = 0;
    this.tiltRender = 0;
    this.tipActive = false;
    this.tipCountdown = CFG.TIP_TIME;
    this.buffer = [];
    this.combo = { mult: 1, lastAt: -99 };
    this.outcome = null; // 'win' | 'capsize' | 'flood'
    this.submergedCount = 0;
    this.fx = { invalidUntil: 0, shakeUntil: 0, goldCells: new Set(), goldUntil: 0, toast: '', toastUntil: 0 };
    this.uiRects = {};
    this.highScore = this.loadHighScore();
    this.shotMode = false;
    if (canvas) {
      this.input = new Input(canvas, this);
      this.lastNow = 0;
    }
  }

  // ------------------------------------------------------------ persistence

  loadHighScore() {
    try {
      const v = Number(window.localStorage.getItem('fulcrum-high-score'));
      return Number.isFinite(v) && v > 0 ? v : 0;
    } catch {
      return 0;
    }
  }

  saveHighScore() {
    try {
      if (this.score > this.highScore) {
        this.highScore = this.score;
        window.localStorage.setItem('fulcrum-high-score', String(this.score));
      }
    } catch {
      // Storage must never break the game.
    }
  }

  // ------------------------------------------------------------ derived state

  get waterY() {
    return waterYAt(this.elapsed);
  }

  timeLeft() {
    return Math.max(0, CFG.ROUND_SECONDS - this.elapsed);
  }

  recomputeTilt() {
    this.tilt = tiltFromTorque(this.board.torque(this.waterY));
  }

  // ------------------------------------------------------------ round flow

  showHowTo() {
    this.state = 'howto';
  }

  beginRound() {
    this.seed = Math.floor(Math.random() * 1000000) + 1;
    this.board = new Board(this.seed);
    this.score = 0;
    this.ledger = { words: 0, keystones: 0, victory: 0, time: 0 };
    this.elapsed = 0;
    this.tilt = 0;
    this.tiltRender = 0;
    this.tipActive = false;
    this.tipCountdown = CFG.TIP_TIME;
    this.buffer = [];
    this.combo = { mult: 1, lastAt: -99 };
    this.outcome = null;
    this.submergedCount = 0;
    this.fx = { invalidUntil: 0, shakeUntil: 0, goldCells: new Set(), goldUntil: 0, toast: '', toastUntil: 0 };
    this.recomputeTilt();
    this.state = 'play';
  }

  togglePause() {
    if (this.state === 'play') {
      this.state = 'pause';
      this.sfx.alarmStop();
    } else if (this.state === 'pause') {
      this.state = 'play';
      if (this.tipActive) this.sfx.alarmStart();
    }
  }

  endRound(reason) {
    this.outcome = reason;
    this.state = 'over';
    this.sfx.alarmStop();
    if (reason === 'win') this.sfx.fanfare();
    else this.sfx.crash();
    this.saveHighScore();
  }

  // ------------------------------------------------------------ update

  update(dt) {
    if (this.state !== 'play') return;
    this.elapsed += dt;
    this.recomputeTilt();
    // Visual tilt eases toward the true tilt (no momentum, no velocity).
    this.tiltRender += (this.tilt - this.tiltRender) * CFG.TILT_SMOOTH;

    // Tip hazard: |theta| >= 18 deg sustained 3 s = capsize.
    if (Math.abs(this.tilt) >= CFG.TIP_ANGLE) {
      if (!this.tipActive) {
        this.tipActive = true;
        this.tipCountdown = CFG.TIP_TIME;
        this.sfx.alarmStart();
      } else {
        this.tipCountdown -= dt;
        if (this.tipCountdown <= 0) {
          this.endRound('capsize');
          return;
        }
      }
    } else if (this.tipActive) {
      this.tipActive = false;
      this.tipCountdown = CFG.TIP_TIME;
      this.sfx.alarmStop();
    }

    // Combo expires after a 6 s gap between valid words.
    if (this.combo.mult > 1 && this.elapsed - this.combo.lastAt > CFG.COMBO_WINDOW) {
      this.combo.mult = 1;
    }

    // Newly submerged blocks glug.
    let submerged = 0;
    for (const cell of this.board.aliveCells()) {
      if (isSubmerged(cell.row, this.waterY)) submerged += 1;
    }
    if (submerged > this.submergedCount) this.sfx.glug();
    this.submergedCount = submerged;

    // Flood: the timer is up.
    if (this.elapsed >= CFG.ROUND_SECONDS) this.endRound('flood');
  }

  // ------------------------------------------------------------ input

  /** Keyboard: pick the available block of `letter` that best re-balances. */
  typeLetter(letter) {
    if (this.state !== 'play' || this.buffer.length >= CFG.MAX_WORD) return;
    let best = null;
    let bestScore = Infinity;
    const now = this.board.torque(this.waterY);
    for (const cell of this.board.aliveCells()) {
      if (cell.letter !== letter || this.buffer.includes(cell)) continue;
      const effMass = isSubmerged(cell.row, this.waterY) ? cell.mass * 2 : cell.mass;
      const after = Math.abs(now - effMass * cell.colOffset);
      if (after < bestScore) {
        bestScore = after;
        best = cell;
      }
    }
    if (!best) return;
    this.buffer.push(best);
    this.sfx.select();
  }

  backspace() {
    if (this.state !== 'play') return;
    this.buffer.pop();
  }

  clearBuffer() {
    if (this.state !== 'play') return;
    this.buffer = [];
  }

  /** Mouse: toggle one exact tile in or out of the staging buffer. */
  toggleCell(cell) {
    if (this.state !== 'play') return;
    const at = this.buffer.indexOf(cell);
    if (at >= 0) this.buffer.splice(at, 1);
    else if (this.buffer.length < CFG.MAX_WORD) {
      this.buffer.push(cell);
      this.sfx.select();
    }
  }

  handleClick(x, y) {
    const r = this.uiRects;
    const hit = (rect) => rect && x >= rect.x && x <= rect.x + rect.w && y >= rect.y && y <= rect.y + rect.h;
    if (this.state === 'title') {
      if (hit(r.commence)) this.showHowTo();
      return;
    }
    if (this.state === 'howto') {
      if (hit(r.begin)) this.beginRound();
      return;
    }
    if (this.state === 'pause') {
      if (hit(r.resume)) this.togglePause();
      else if (hit(r.restart)) this.beginRound();
      return;
    }
    if (this.state === 'over') {
      if (hit(r.playAgain)) this.beginRound();
      return;
    }
    if (this.state !== 'play') return;
    if (hit(r.pause)) { this.togglePause(); return; }
    if (hit(r.submit)) { this.submitWord(); return; }
    if (hit(r.clear)) { this.clearBuffer(); return; }
    const pos = Input.hitCell(x, y, this.tiltRender);
    if (pos) {
      const cell = this.board.cellAt(pos.row, pos.col);
      if (cell.alive) this.toggleCell(cell);
    }
  }

  // ------------------------------------------------------------ scoring

  balanceMultiplier() {
    const a = Math.abs(this.tilt);
    if (a <= 3.0) return { mult: 2.0, label: 'PERFECT EQUILIBRIUM' };
    if (a <= 8.0) return { mult: 1.5, label: 'STABLE' };
    return { mult: 1.0, label: 'UNSTABLE' };
  }

  submitWord() {
    if (this.state !== 'play') return;
    const word = this.buffer.map((c) => c.letter).join('').toLowerCase();
    if (this.buffer.length < CFG.MIN_WORD || !isWord(word)) {
      // Invalid: red flash + shake, combo resets, tip grace shrinks.
      this.fx.invalidUntil = this.elapsed + 0.35;
      this.fx.shakeUntil = this.elapsed + 0.35;
      this.combo.mult = 1;
      if (this.tipActive) this.tipCountdown -= CFG.INVALID_GRACE_PENALTY;
      this.buffer = [];
      this.sfx.invalid();
      return;
    }

    const len = word.length;
    const mass = this.buffer.reduce((sum, c) => sum + c.mass, 0);
    const balance = this.balanceMultiplier();
    if (this.elapsed - this.combo.lastAt <= CFG.COMBO_WINDOW) {
      this.combo.mult = Math.min(CFG.COMBO_MAX, this.combo.mult + CFG.COMBO_STEP);
    } else {
      this.combo.mult = 1;
    }
    this.combo.lastAt = this.elapsed;
    const points = Math.round(
      (CFG.BASE_POINTS[len] + mass * CFG.MASS_POINTS) * balance.mult * this.combo.mult,
    );
    const removed = this.board.removeCells([...this.buffer]);
    const keystoneBonus = removed.keystones * CFG.KEYSTONE_POINTS;
    this.score += points + keystoneBonus;
    this.ledger.words += points;
    this.ledger.keystones += keystoneBonus;
    this.fx.goldCells = new Set(this.buffer);
    this.fx.goldUntil = this.elapsed + 0.6;
    this.fx.toast = removed.keystones > 0
      ? `+${(points + keystoneBonus).toLocaleString('en-US')}  ·  KEYSTONE +${keystoneBonus}`
      : `+${points.toLocaleString('en-US')}  ·  ${balance.label}`;
    this.fx.toastUntil = this.elapsed + 1.4;
    this.buffer = [];
    if (removed.keystones > 0) this.sfx.keystone();
    else this.sfx.dissolve();
    this.recomputeTilt();

    // Win: all 7 Keystones excavated.
    if (this.board.keystonesRemaining() === 0) {
      this.ledger.victory = CFG.VICTORY_BONUS;
      this.ledger.time = Math.floor(this.timeLeft()) * CFG.TIME_BONUS_PER_SEC;
      this.score += this.ledger.victory + this.ledger.time;
      this.endRound('win');
      return;
    }
    // Gridlock: no word left — re-roll the tower and tell the player.
    if (!this.board.hasAnyWord()) {
      this.board.scramble();
      this.recomputeTilt();
      this.fx.toast = 'STABILIZING REROLL — NEW LETTERS';
      this.fx.toastUntil = this.elapsed + 1.8;
    }
  }

  // ------------------------------------------------------------ shot staging

  /** Nudge the tower's torque to an exact target by re-lettering single cells. */
  nudgeTorqueTo(target, exclude = new Set()) {
    for (let step = 0; step < 14; step += 1) {
      const now = this.board.torque(this.waterY);
      if (now === target) return now;
      let bestCell = null;
      let bestLetter = null;
      let bestTorque = now;
      let bestErr = Math.abs(now - target);
      for (const cell of this.board.aliveCells()) {
        if (cell.keystone || exclude.has(cell)) continue;
        for (const letter of NUDGE_LETTERS) {
          if (letter === cell.letter) continue;
          const oldLetter = cell.letter;
          const oldMass = cell.mass;
          cell.letter = letter;
          cell.mass = weightOf(letter);
          const trial = this.board.torque(this.waterY);
          const err = Math.abs(trial - target);
          if (err < bestErr) {
            bestErr = err;
            bestTorque = trial;
            bestCell = cell;
            bestLetter = letter;
          }
          cell.letter = oldLetter;
          cell.mass = oldMass;
        }
      }
      if (!bestCell) return now;
      bestCell.letter = bestLetter;
      bestCell.mass = weightOf(bestLetter);
      if (bestTorque === target) return target;
    }
    return this.board.torque(this.waterY);
  }

  /** Overwrite one alive non-Keystone cell at `colOffset` with `letter`. */
  placeLetter(letter, colOffset) {
    for (let row = 0; row < CFG.ROWS - 1; row += 1) {
      const cell = this.board.cellAt(row, 3 + colOffset);
      if (cell.alive && !cell.keystone) {
        cell.letter = letter;
        cell.mass = weightOf(letter);
        return cell;
      }
    }
    return null;
  }

  /** Play `n` real words from the board (used to age the play/twist scenes). */
  scriptedPlays(n) {
    for (let i = 0; i < n; i += 1) {
      const found = this.board.findPlayableWord(false);
      if (!found) break;
      this.buffer = found.cells;
      this.submitWord();
      if (this.state !== 'play') break;
    }
  }

  /**
   * Build one of the four deterministic screenshot scenes, then render it once.
   * No animation loop runs in shot mode, so the frame is byte-identical
   * across runs for the same seed.
   */
  stageShot(name, seed = 1) {
    this.shotMode = true;
    this.seed = seed;
    this.board = new Board(seed);
    this.score = 0;
    this.ledger = { words: 0, keystones: 0, victory: 0, time: 0 };
    this.buffer = [];
    this.combo = { mult: 1, lastAt: -99 };
    this.fx = { invalidUntil: 0, shakeUntil: 0, goldCells: new Set(), goldUntil: 0, toast: '', toastUntil: 0 };
    this.tipActive = false;
    this.tipCountdown = CFG.TIP_TIME;
    this.outcome = null;

    if (name === 'play') {
      this.state = 'play';
      this.elapsed = 45;
      this.scriptedPlays(3);
      this.elapsed = 45;
      // Stage CRANE in the highest row with five consecutive live blocks.
      let staged = null;
      for (let row = 0; row < CFG.ROWS - 1 && !staged; row += 1) {
        for (let col0 = 0; col0 <= CFG.COLS - 5; col0 += 1) {
          const cells = [0, 1, 2, 3, 4].map((k) => this.board.cellAt(row, col0 + k));
          if (cells.every((c) => c.alive && !c.keystone)) {
            staged = cells;
            break;
          }
        }
      }
      if (staged) {
        'CRANE'.split('').forEach((letter, i) => {
          staged[i].letter = letter;
          staged[i].mass = weightOf(letter);
        });
        this.buffer = staged;
        const torque = this.nudgeTorqueTo(19, new Set(staged));
        this.recomputeTilt();
        this.tiltRender = this.tilt;
        void torque;
      }
    } else if (name === 'twist') {
      this.state = 'play';
      this.elapsed = 100;
      this.scriptedPlays(1);
      this.elapsed = 100;
      // Heavy letters on the right arm: Q (+3) and Z (+2).
      this.placeLetter('Q', 3);
      this.placeLetter('Z', 2);
      this.nudgeTorqueTo(89);
      this.recomputeTilt();
      this.tiltRender = this.tilt;
      this.tipActive = true;
      this.tipCountdown = 1.8;
      let submerged = 0;
      for (const cell of this.board.aliveCells()) {
        if (isSubmerged(cell.row, this.waterY)) submerged += 1;
      }
      this.submergedCount = submerged;
    } else if (name === 'end') {
      this.state = 'over';
      this.outcome = 'win';
      this.elapsed = 110; // 40 s left, water frozen at row 3
      const keys = this.board.cells.filter((c) => c.keystone && c.alive);
      this.board.removeCells(keys);
      this.nudgeTorqueTo(0);
      this.recomputeTilt();
      this.tiltRender = 0;
      // Internally consistent breakdown: 11,420 + 3,500 + 2,500 + 1,000 = 18,420.
      this.ledger = { words: 11420, keystones: 3500, victory: 2500, time: 1000 };
      this.score = 18420;
      this.highScore = 18420;
    } else {
      // start (and any unknown name): the title screen, lever frozen mid-rock.
      this.state = 'title';
      this.elapsed = 2.0;
      this.tilt = 0;
      this.tiltRender = 0;
      this.highScore = 0;
    }
    // A staged scene must not show a stale "+points" toast left over from
    // the scripted plays: the frame is the scene, not the last move.
    this.fx.toast = '';
    if (this.ctx) draw(this.ctx, this);
  }

  // ------------------------------------------------------------ main loop

  frame(now) {
    const dt = Math.min(0.05, Math.max(0, (now - this.lastNow) / 1000 || 0));
    this.lastNow = now;
    this.update(dt);
    if (this.ctx) draw(this.ctx, this);
    if (!this.shotMode) requestAnimationFrame((t) => this.frame(t));
  }

  start() {
    this.lastNow = performance.now();
    requestAnimationFrame((t) => this.frame(t));
  }
}

// ------------------------------------------------------------ boot

if (typeof document !== 'undefined') {
  const canvas = document.getElementById('game');
  const game = new Game(canvas);
  const params = new URLSearchParams(window.location.search);
  const shot = params.get('shot');
  const seed = Number(params.get('seed')) || 1;
  if (shot) {
    game.stageShot(shot, seed);
  } else {
    game.start();
  }
  window.__fulcrum = game;
}
