// FULCRUM — deterministic lever math. No physics engine, no momentum:
// net torque -> tilt angle, waterline rise, and submersion doubling.

import { CFG } from './config.js';

/** Seeded RNG (mulberry32) so a seed always builds the same tower. */
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function rng() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Pixel y of a block's midpoint (row 0 is the top row). */
export function cellMidY(row) {
  return CFG.BOARD_Y0 + row * CFG.PITCH_Y + CFG.BLOCK_H / 2;
}

/** True when a block's midpoint sits below the waterline. */
export function isSubmerged(row, waterY) {
  return cellMidY(row) >= waterY;
}

/**
 * Net torque of the tower in kg.columns.
 * A standing block contributes mass x column offset (-3..+3); a submerged
 * block's effective mass doubles, so a flooded side gets much more unstable.
 */
export function computeTorque(cells, waterY) {
  let total = 0;
  for (const cell of cells) {
    if (!cell.alive) continue;
    const mass = isSubmerged(cell.row, waterY) ? cell.mass * 2 : cell.mass;
    total += mass * cell.colOffset;
  }
  return total;
}

/** Tilt in degrees from net torque, clamped to +/-30. */
export function tiltFromTorque(torque) {
  const t = torque * CFG.TILT_PER_TORQUE;
  return Math.max(-CFG.TILT_MAX, Math.min(CFG.TILT_MAX, t));
}

/** Waterline pixel y after `elapsed` seconds of play. */
export function waterYAt(elapsed) {
  return CFG.WATER_Y0 - CFG.WATER_RISE * elapsed;
}

/** Seconds of round time left. */
export function timeLeft(elapsed) {
  return Math.max(0, CFG.ROUND_SECONDS - elapsed);
}
