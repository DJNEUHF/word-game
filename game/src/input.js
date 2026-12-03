// FULCRUM — unified keyboard + mouse input.
// Keyboard: A-Z appends a letter (auto-targets the best block), Backspace
// removes the last letter, Enter submits, Esc toggles pause.
// Mouse: click a board tile to toggle that exact tile; click a UI button.

import { CFG } from './config.js';

export class Input {
  constructor(canvas, game) {
    this.canvas = canvas;
    this.game = game;
    this.onKeyDown = this.onKeyDown.bind(this);
    this.onMouseDown = this.onMouseDown.bind(this);
    window.addEventListener('keydown', this.onKeyDown);
    canvas.addEventListener('mousedown', this.onMouseDown);
  }

  onKeyDown(event) {
    const game = this.game;
    game.sfx.unlock();
    if (event.key === 'Escape') {
      game.togglePause();
      return;
    }
    if (game.state === 'title' && (event.key === 'Enter' || event.key === ' ')) {
      game.showHowTo();
      event.preventDefault();
      return;
    }
    if (game.state === 'howto' && (event.key === 'Enter' || event.key === ' ')) {
      game.beginRound();
      event.preventDefault();
      return;
    }
    if (game.state === 'over' && (event.key === 'Enter' || event.key === ' ')) {
      game.beginRound();
      event.preventDefault();
      return;
    }
    if (game.state !== 'play') return;
    if (/^[a-zA-Z]$/.test(event.key)) {
      game.typeLetter(event.key.toUpperCase());
    } else if (event.key === 'Backspace') {
      game.backspace();
      event.preventDefault();
    } else if (event.key === 'Enter') {
      game.submitWord();
      event.preventDefault();
    }
  }

  onMouseDown(event) {
    const game = this.game;
    game.sfx.unlock();
    const rect = this.canvas.getBoundingClientRect();
    const scaleX = this.canvas.width / rect.width;
    const scaleY = this.canvas.height / rect.height;
    const x = (event.clientX - rect.left) * scaleX;
    const y = (event.clientY - rect.top) * scaleY;
    game.handleClick(x, y);
  }

  /**
   * Which board cell sits under a canvas point, accounting for the tower's
   * current rendered tilt (inverse rotation about the pivot).
   */
  static hitCell(x, y, tiltDeg) {
    const rad = (-tiltDeg * Math.PI) / 180;
    const dx = x - CFG.PIVOT_X;
    const dy = y - CFG.PIVOT_Y;
    const cos = Math.cos(rad);
    const sin = Math.sin(rad);
    const lx = dx * cos - dy * sin + CFG.PIVOT_X;
    const ly = dx * sin + dy * cos + CFG.PIVOT_Y;
    const col = Math.floor((lx - CFG.BOARD_X0) / CFG.PITCH_X);
    const row = Math.floor((ly - CFG.BOARD_Y0) / CFG.PITCH_Y);
    if (col < 0 || col >= CFG.COLS || row < 0 || row >= CFG.ROWS) return null;
    // Reject clicks that land in the 4 px gaps between blocks.
    const inBlockX = (lx - CFG.BOARD_X0) % CFG.PITCH_X < CFG.BLOCK_W;
    const inBlockY = (ly - CFG.BOARD_Y0) % CFG.PITCH_Y < CFG.BLOCK_H;
    if (!inBlockX || !inBlockY) return null;
    return { row, col };
  }
}
