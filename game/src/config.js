// FULCRUM — numerical constants and the exact palette from the design spec.
// One mode only: a 7x10 letter tower on a pivoting fulcrum, harbour water rising.

export const CFG = {
  // Canvas
  W: 960,
  H: 600,

  // Board geometry: 7 columns x 10 rows, 48x40 blocks, 4 px gap.
  COLS: 7,
  ROWS: 10,
  BLOCK_W: 48,
  BLOCK_H: 40,
  GAP: 4,
  PITCH_X: 52, // 48 + 4
  PITCH_Y: 44, // 40 + 4
  BOARD_X0: 300, // left edge of column 0 (board is 360 wide, centred on 480)
  BOARD_Y0: 84, // top edge of row 0 (board is 436 tall, bed at y = 520)

  // Fulcrum
  PIVOT_X: 480,
  PIVOT_Y: 520,

  // Lever math
  TILT_PER_TORQUE: 0.22, // degrees per kg.column
  TILT_MAX: 30, // clamp
  TIP_ANGLE: 18.0, // |theta| >= 18 starts the countdown
  TIP_TIME: 3.0, // seconds of sustained tip before capsize
  TILT_SMOOTH: 0.15, // visual easing factor per frame

  // Water + round
  WATER_Y0: 580, // starting waterline (below the bed)
  ROUND_SECONDS: 150,
  // Rise chosen so the waterline reaches the top row (y = 84) exactly as the
  // 150 s timer expires: (580 - 84) / 150 px per second.
  WATER_RISE: (580 - 84) / 150,

  // Scoring
  BASE_POINTS: { 3: 30, 4: 60, 5: 120, 6: 240, 7: 480 },
  MASS_POINTS: 10, // per kg demolished
  KEYSTONE_POINTS: 500,
  VICTORY_BONUS: 2500,
  TIME_BONUS_PER_SEC: 25,
  COMBO_WINDOW: 6.0, // seconds between valid words to keep the combo alive
  COMBO_STEP: 0.5,
  COMBO_MAX: 3.0,
  INVALID_GRACE_PENALTY: 0.05, // seconds of tip grace lost on an invalid word

  // Word rules
  MIN_WORD: 3,
  MAX_WORD: 7,
  KEYSTONES: 7,

  // Gauge — centred above the tower, clear of the HUD bar: the dial arc
  // spans y 48..54, numbers at radius r+14 stay below the HUD (y >= 36).
  GAUGE_X: 480,
  GAUGE_Y: 88,
  GAUGE_R: 40,
  GAUGE_SAFE: 10, // +/- degrees drawn green
  GAUGE_DANGER: 18, // +/- degrees where the hazard striping starts
};

// Exact palette from the spec (section 2.7).
export const COLORS = {
  bg: '#0e1116',
  girder: '#262d38',
  tile: '#e2e8f0',
  tileText: '#0f172a',
  tileSub: '#64748b',
  keystone: '#1e1b18',
  keystoneTrim: '#f59e0b',
  keystoneText: '#fbbf24',
  select: '#38bdf8',
  water: 'rgba(2, 132, 199, 0.45)',
  waterLine: '#38bdf8',
  safe: '#22c55e',
  caution: '#f59e0b',
  critical: '#ef4444',
  invalid: '#e74c3c',
  gold: '#f59e0b',
  goldBright: '#fbbf24',
  hudText: '#e2e8f0',
  hudDim: '#94a3b8',
  panel: '#1a2230',
  panelEdge: '#334155',
  scrim: 'rgba(4, 8, 16, 0.8)',
};
