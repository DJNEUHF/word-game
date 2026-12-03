// FULCRUM — letter weights by English rarity (immutable, from the spec).
// Common letters are light, rare letters are heavy: E is 1 kg, Z is 10 kg.
// A heavy letter on an outer column is what tips the tower.

export const WEIGHTS = {
  E: 1, A: 1, I: 1, O: 1, N: 1, R: 1, T: 1, L: 1, S: 1, U: 1,
  D: 2, G: 2,
  B: 3, C: 3, M: 3, P: 3,
  F: 4, H: 4, V: 4, W: 4, Y: 4,
  K: 5,
  J: 8, X: 8,
  Q: 10, Z: 10,
};

/** Mass in kg of a single letter (defaults to 1 for safety, never 0). */
export function weightOf(letter) {
  return WEIGHTS[letter] ?? 1;
}

// Unicode subscript digits for the mass shown at a tile's bottom-right corner.
const SUB = { 0: '₀', 1: '₁', 2: '₂', 3: '₃', 4: '₄', 5: '₅', 6: '₆', 7: '₇', 8: '₈', 9: '₉' };

/** Mass rendered as subscript glyphs, e.g. 10 -> "₁₀", 3 -> "₃". */
export function massSubscript(mass) {
  return String(mass).split('').map((d) => SUB[d] ?? d).join('');
}
