// FULCRUM — the 7x10 letter tower: generation, gravity, Keystones, gridlock.
// Cells are plain objects: { row, col, colOffset, letter, mass, keystone, alive }.
// Row 9 (the bottom row) holds the 7 golden Keystone blocks.

import { CFG } from './config.js';
import { weightOf } from './weights.js';
import { WORD_LIST, pickWord } from './words.js';
import { computeTorque, tiltFromTorque, mulberry32 } from './physics.js';

const VOWELS = 'AEIOU';
const FILL_CONSONANTS = 'DLMNRST';
const EMBED_WORDS = 12;

export class Board {
  constructor(seed) {
    this.seed = seed;
    this.rng = mulberry32(seed);
    this.cells = [];
    this.generate();
  }

  /** Column offset for a column index (0..6) -> -3..+3. */
  static colOffset(col) {
    return col - 3;
  }

  cellAt(row, col) {
    return this.cells[row * CFG.COLS + col];
  }

  aliveCells() {
    return this.cells.filter((c) => c.alive);
  }

  keystonesRemaining() {
    return this.cells.filter((c) => c.alive && c.keystone).length;
  }

  /** Build a fresh tower: embed words, fill the rest, balance the torque. */
  generate() {
    this.cells = [];
    for (let row = 0; row < CFG.ROWS; row += 1) {
      for (let col = 0; col < CFG.COLS; col += 1) {
        this.cells.push({
          row,
          col,
          colOffset: Board.colOffset(col),
          letter: '',
          mass: 1,
          keystone: row === CFG.ROWS - 1,
          alive: true,
        });
      }
    }
    this.embedWords();
    this.fillEmpty();
    this.balance();
  }

  /** Stamp 12 valid 4-6 letter words across the matrix so the start is playable. */
  embedWords() {
    const rng = this.rng;
    let placed = 0;
    for (let tries = 0; tries < 400 && placed < EMBED_WORDS; tries += 1) {
      const word = pickWord(rng, 4, 6).toUpperCase();
      const horizontal = rng() < 0.5;
      const maxRow = horizontal ? CFG.ROWS - 1 : CFG.ROWS - word.length;
      const maxCol = horizontal ? CFG.COLS - word.length : CFG.COLS - 1;
      const row0 = Math.floor(rng() * (maxRow + 1));
      const col0 = Math.floor(rng() * (maxCol + 1));
      // Only stamp where the cells are empty or already hold the same letter.
      let ok = true;
      for (let i = 0; i < word.length; i += 1) {
        const cell = this.cellAt(horizontal ? row0 : row0 + i, horizontal ? col0 + i : col0);
        if (cell.letter !== '' && cell.letter !== word[i]) { ok = false; break; }
      }
      if (!ok) continue;
      for (let i = 0; i < word.length; i += 1) {
        const cell = this.cellAt(horizontal ? row0 : row0 + i, horizontal ? col0 + i : col0);
        cell.letter = word[i];
      }
      placed += 1;
    }
  }

  /** Fill every empty cell: 40% vowels, 60% common consonants. */
  fillEmpty() {
    const rng = this.rng;
    for (const cell of this.cells) {
      if (cell.letter !== '') continue;
      if (rng() < 0.4) cell.letter = VOWELS[Math.floor(rng() * VOWELS.length)];
      else cell.letter = FILL_CONSONANTS[Math.floor(rng() * FILL_CONSONANTS.length)];
      cell.mass = weightOf(cell.letter);
    }
    for (const cell of this.cells) cell.mass = weightOf(cell.letter);
  }

  /**
   * Near-perfect starting balance: swap letters between symmetric non-Keystone
   * cells across the centre column until |tilt| <= 3 degrees (or we give up).
   */
  balance() {
    const rng = this.rng;
    for (let tries = 0; tries < 600; tries += 1) {
      const torque = computeTorque(this.aliveCells(), Infinity);
      if (Math.abs(tiltFromTorque(torque)) <= 3.0) return;
      // Try a few random symmetric swaps, keep the one that helps most.
      let best = null;
      let bestTorque = torque;
      for (let k = 0; k < 8; k += 1) {
        const col = 1 + Math.floor(rng() * 3); // 1..3 (offset from centre)
        const row = Math.floor(rng() * (CFG.ROWS - 1)); // never the Keystone row
        const a = this.cellAt(row, 3 + col);
        const b = this.cellAt(row, 3 - col);
        if (a.letter === b.letter) continue;
        const trial = torque + 2 * col * (b.mass - a.mass);
        if (Math.abs(trial) < Math.abs(bestTorque)) {
          bestTorque = trial;
          best = [a, b];
        }
      }
      if (!best) return;
      const [a, b] = best;
      const tmp = a.letter;
      a.letter = b.letter;
      b.letter = tmp;
      a.mass = weightOf(a.letter);
      b.mass = weightOf(b.letter);
    }
  }

  /** Net torque at the given waterline. */
  torque(waterY) {
    return computeTorque(this.aliveCells(), waterY);
  }

  /** Remove cells, then let everything above fall straight down its column. */
  removeCells(targets) {
    let mass = 0;
    let keystones = 0;
    for (const cell of targets) {
      if (!cell.alive) continue;
      cell.alive = false;
      mass += cell.mass;
      if (cell.keystone) keystones += 1;
    }
    this.applyGravity();
    return { mass, keystones, count: targets.length };
  }

  /** Compact each column downwards; surviving blocks keep their letters. */
  applyGravity() {
    for (let col = 0; col < CFG.COLS; col += 1) {
      const stack = [];
      for (let row = CFG.ROWS - 1; row >= 0; row -= 1) {
        const cell = this.cellAt(row, col);
        if (cell.alive) stack.push(cell);
      }
      // Dead cells stay dead; live cells sink to the bottom rows.
      for (let row = CFG.ROWS - 1; row >= 0; row -= 1) {
        const cell = this.cellAt(row, col);
        const next = stack.shift();
        if (next) {
          cell.letter = next.letter;
          cell.mass = next.mass;
          cell.keystone = next.keystone;
          cell.alive = true;
        } else {
          cell.letter = '';
          cell.alive = false;
          cell.keystone = false;
        }
      }
    }
  }

  /** Letter counts of all standing blocks (for the gridlock check). */
  letterCounts() {
    const counts = {};
    for (const cell of this.aliveCells()) {
      const letter = cell.letter.toLowerCase();
      counts[letter] = (counts[letter] ?? 0) + 1;
    }
    return counts;
  }

  /** True when some dictionary word of length >= 3 can still be formed. */
  hasAnyWord() {
    const counts = this.letterCounts();
    for (const word of WORD_LIST) {
      const need = {};
      let ok = true;
      for (const ch of word) {
        need[ch] = (need[ch] ?? 0) + 1;
        if (need[ch] > (counts[ch] ?? 0)) { ok = false; break; }
      }
      if (ok) return true;
    }
    return false;
  }

  /**
   * Find a playable word and the exact cells to dissolve for it.
   * `preferKeystone` favours words that excavate a Keystone block.
   * Returns { word, cells } or null.
   */
  findPlayableWord(preferKeystone) {
    const counts = this.letterCounts();
    const pool = [...WORD_LIST];
    // Deterministic shuffle so the same seed picks the same word.
    for (let i = pool.length - 1; i > 0; i -= 1) {
      const j = Math.floor(this.rng() * (i + 1));
      [pool[i], pool[j]] = [pool[j], pool[i]];
    }
    let fallback = null;
    for (const word of pool) {
      const need = {};
      let ok = true;
      for (const ch of word) {
        need[ch] = (need[ch] ?? 0) + 1;
        if (need[ch] > (counts[ch] ?? 0)) { ok = false; break; }
      }
      if (!ok) continue;
      const cells = this.cellsForWord(word);
      if (!cells) continue;
      const hitsKeystone = cells.some((c) => c.keystone);
      if (preferKeystone && hitsKeystone) return { word, cells };
      if (!fallback) fallback = { word, cells };
      if (!preferKeystone) return { word, cells };
    }
    return fallback;
  }

  /** The exact standing cells spelling `word` (uppercase), or null. */
  cellsForWord(word) {
    const used = new Set();
    const picked = [];
    for (const ch of word.toUpperCase()) {
      let found = null;
      for (const cell of this.aliveCells()) {
        if (cell.letter === ch && !used.has(cell)) { found = cell; break; }
      }
      if (!found) return null;
      used.add(found);
      picked.push(found);
    }
    return picked;
  }

  /**
   * Gridlock rescue: re-roll every standing non-Keystone letter so new words
   * appear, then re-balance the tower. Keystones never move.
   */
  scramble() {
    const rng = this.rng;
    for (const cell of this.aliveCells()) {
      if (cell.keystone) continue;
      if (rng() < 0.4) cell.letter = VOWELS[Math.floor(rng() * VOWELS.length)];
      else cell.letter = FILL_CONSONANTS[Math.floor(rng() * FILL_CONSONANTS.length)];
      cell.mass = weightOf(cell.letter);
    }
    this.balance();
  }
}
