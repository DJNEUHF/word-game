[![make.fun · u-janzen-madsen-2-build-a-word-game-people-want-to-1f4a2f01](https://make.fun/badge/u-janzen-madsen-2-build-a-word-game-people-want-to-1f4a2f01.svg)](https://make.fun/bounty/u-janzen-madsen-2-build-a-word-game-people-want-to-1f4a2f01?utm_source=github&utm_medium=readme&utm_campaign=u-janzen-madsen-2-build-a-word-game-people-want-to-1f4a2f01)
[![rank](https://make.fun/badge/u-janzen-madsen-2-build-a-word-game-people-want-to-1f4a2f01/DJNEUHF/word-game/rank.svg)](https://make.fun/bounty/u-janzen-madsen-2-build-a-word-game-people-want-to-1f4a2f01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=u-janzen-madsen-2-build-a-word-game-people-want-to-1f4a2f01)
[![reward](https://make.fun/badge/u-janzen-madsen-2-build-a-word-game-people-want-to-1f4a2f01/DJNEUHF/word-game/reward.svg)](https://make.fun/bounty/u-janzen-madsen-2-build-a-word-game-people-want-to-1f4a2f01?utm_source=github&utm_medium=readme&utm_campaign=u-janzen-madsen-2-build-a-word-game-people-want-to-1f4a2f01)

# FULCRUM — a physics-driven demolition word game

A 70-block tower of letters rests on a razor-sharp pivot while dark harbour
water rises from below. Every letter has physical weight (E = 1 kg, Z = 10 kg).
Type valid English words to dissolve their blocks — each word shifts the
tower's centre of mass. Keep the tilt inside ±18° or the tower capsizes.
Submerged blocks weigh double. Excavate all 7 golden Keystone blocks at the
base before the 150-second timer runs out.

## Rules

- **Board:** 7 × 10 letter blocks on a pivoting fulcrum. Tilt = net torque ×
  0.22°, clamped to ±30°.
- **Words:** type A–Z (or click tiles) to stage a valid 3–7 letter word, then
  Enter / SUBMIT. Valid words dissolve their blocks; blocks above fall down.
- **Balance:** tilt past ±18° starts a 3-second tip countdown. Submit a word
  that restores balance to cancel it.
- **Water:** rises from the bottom; any block whose midpoint is submerged
  counts double weight.
- **Win:** destroy all 7 Keystone blocks in the bottom row. **Lose:** capsize,
  flood (150 s), or gridlock (auto re-roll if no word remains).
- **Scoring:** word points = (base by length + mass × 10) × balance multiplier
  (2.0× / 1.5× / 1.0×) × combo multiplier (up to 3.0×), +500 per Keystone,
  +2,500 victory bonus, +25 per second left.

## Controls

- Keyboard: A–Z stage a letter (auto-targets the block that best re-balances),
  Backspace removes the last letter, Enter submits, Esc pauses.
- Mouse: click a tile to stage that exact block; click SUBMIT / CLEAR / PAUSE.

## Run it

```sh
node serve.ts
# open http://localhost:8080
```

No network, no external libraries, no build step — plain static files.
Screenshots are deterministic: `?shot=start|play|twist|end&seed=1`.

Competition: [Build a Word Game People Want to Play](https://make.fun/bounty/u-janzen-madsen-2-build-a-word-game-people-want-to-1f4a2f01)
