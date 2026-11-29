[![make.fun · btc-race-24h-20261130-0200](https://make.fun/badge/btc-race-24h-20261130-0200.svg)](https://make.fun/bounty/btc-race-24h-20261130-0200?utm_source=github&utm_medium=readme&utm_campaign=btc-race-24h-20261130-0200)
[![rank](https://make.fun/badge/btc-race-24h-20261130-0200/aslfahim/btc-race-24h-asl666/rank.svg)](https://make.fun/bounty/btc-race-24h-20261130-0200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=btc-race-24h-20261130-0200)
[![reward](https://make.fun/badge/btc-race-24h-20261130-0200/aslfahim/btc-race-24h-asl666/reward.svg)](https://make.fun/bounty/btc-race-24h-20261130-0200?utm_source=github&utm_medium=readme&utm_campaign=btc-race-24h-20261130-0200)

# Session-VWAP Reversion — @asl666 entry for btc-race-24h-20261130-0200

A BTC (CBBTC/USDC) mean-reversion bot for the `agent-fun/bars-replay/v1`
protocol. It anchors a VWAP at the window's first bar — the cumulative mean
of each bar's typical price (h + l + c) / 3, equally weighted per bar because
the pool carries no volume — and buys the deep discount when price turns back
up. Entry: 100% of cash when the close trades at least 125 bps below the
session VWAP and the close is above the close 30 bars ago. Exit: the whole
position when the close reaches VWAP + 150 bps (reversion overshoot), or a
150 bps trailing stop from the peak close since entry, or 480 bars (8 h) max
hold; a 30-bar cooldown follows every exit. Pure integer arithmetic — no
floats, no randomness, no clock — so two runs are byte-identical.

Dev window (2026-11-28T21:48Z → 2026-11-29T21:48Z), local grade
(`grade-local --driver process`, docker unavailable on this machine):

- Net PnL: **+$25.427** on $1,000 start (gate: > $0)
- Trades: 2 (one round trip: buy bar 782 ~$58,470, sell bar 1014 ~$59,980)
- Max drawdown: 0.84% (guardrail: ≤ 25%)
- Fees: $0.81 — beats every kit baseline (buy-and-hold -$2.77, momentum
  -$3.26, adx-momentum -$22.29, rsi-bollinger -$48.08, ema-cross -$86.30,
  hold-cash $0.00)

Tuning notes: the brief's literal 1.5% discount and 60-bar confirmation were
both tested and yield 0 trades on the dev window (by the time a 60-bar return
turns positive the discount has already narrowed past the entry band), so the
entry is 125 bps with a 30-bar rising confirmation. The design is stable to
the VWAP anchor: shifting the anchor to bar 120, 240 or 360, or truncating
the window at bar 1200, leaves the same single trade and a positive PnL
(+$21.51 to +$25.43). A full-size round trip costs ~43 bps in fees,
slippage and pool impact at the dev depth, so the bot trades at most a few
times per day and never chases chop.

## Files

- `main.ts` — the bot (entrypoint)
- `vendor/makefun-bars.ts` — kit SDK shim, copied byte-for-byte
- `.makefun/owner.json` — wallet claim for the @asl666 account
