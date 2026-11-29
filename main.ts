// Session-VWAP Reversion — @asl666 entry for btc-race-24h-20261130-0200.
//
// Mechanism (genuinely different from the momentum-ride probe and from every
// kit baseline): anchor a VWAP at the window's first bar — the cumulative mean
// of each bar's typical price (h + l + c) / 3, equally weighted per bar because
// the pool carries no volume — and buy the deep discount when price mean-reverts.
//
//   - Entry, 100% of cash: the close trades at least 125 bps below the session
//     VWAP *and* the close is above the close 30 bars ago (the turn has started;
//     a 60-bar confirmation was tested and never fires on the dev window, because
//     by the time a 60-bar return turns positive the discount has already
//     narrowed past the entry band — so 30 bars is the honest confirmation).
//   - Exit, the whole position: the close reaches VWAP + 150 bps (reversion
//     overshoot), or a 150 bps trailing stop from the peak close since entry, or
//     480 bars (8 h) after the entry decision, whichever comes first. After an
//     exit the bot waits 30 bars before any new entry, so one dip is never
//     bought twice in a row.
//   - One trade at a time, long only, no leverage. A full-size round trip costs
//     ~43 bps at dev pool depth, so the bot trades at most a few times per day
//     and never chases chop: it stays flat until a real discount appears.
//
// All decisions are pure integer arithmetic on the bars' raw price units
// (price_scale 8): no floats for money, no randomness, no wall clock, no
// environment, no files. Two runs on the same bars give byte-identical replies.

import { runBars, type BarsState, type BuyInput, type SellInput } from './vendor/makefun-bars.ts';

const SYMBOL = 'CBBTC';
/** Entry: close at least this far below the session VWAP, in basis points. */
const DISCOUNT_BPS = 125n;
/** Confirmation: the close must be above the close this many bars ago. */
const CONFIRM_BARS = 30;
/** Exit: close at least this far above the session VWAP, in basis points. */
const OVERSHOOT_BPS = 150n;
/** Exit: trailing stop below the peak close since entry, in basis points. */
const TRAIL_BPS = 150n;
/** Exit: give up on the trade this many bars after the entry decision. */
const MAX_HOLD_BARS = 480;
/** Slippage cap on every order, 1% past the close it was decided on. */
const MAX_SLIPPAGE_BPS = 100;

/** Closes indexed by batch seq (a missing bar leaves a hole, never a shift). */
const closes: (bigint | null)[] = [];
/** Cumulative sum of (h + l + c) over every bar received, raw price units. */
let cumTyp = 0n;
/** How many bars have been received. */
let nBars = 0;
/** Peak close since the current entry, or null while flat. */
let peakClose: bigint | null = null;
/** Batch seq of the entry decision, or null while flat. */
let entrySeq: number | null = null;
/** Batch seq of the last exit decision; a fresh entry waits this long after it. */
let lastExitSeq: number | null = null;
/** Bars to wait after an exit before a new entry (avoids re-buying one dip twice). */
const REENTRY_COOLDOWN_BARS = 30;

function vwap(): bigint | null {
  if (nBars === 0) return null;
  return cumTyp / (3n * BigInt(nBars));
}

await runBars({
  onBatch(state: BarsState) {
    const bar = state.latest.get(SYMBOL);
    if (bar === undefined || state.warmingUp) return [];
    closes[state.seq] = BigInt(bar.c);
    cumTyp += BigInt(bar.h) + BigInt(bar.l) + BigInt(bar.c);
    nBars += 1;

    const close = BigInt(bar.c);
    const vw = vwap();
    if (vw === null) return [];
    const held = state.positions.get(SYMBOL);

    if (held === undefined) {
      peakClose = null;
      entrySeq = null;
      // Entry: deep discount to the session VWAP plus a rising 30-bar slope.
      if (nBars <= CONFIRM_BARS) return [];
      const ago = closes[state.seq - CONFIRM_BARS];
      if (ago === null || ago === undefined) return [];
      const discounted = close * 10_000n <= vw * (10_000n - DISCOUNT_BPS);
      const rising = close > ago;
      const cooledDown = lastExitSeq === null || state.seq - lastExitSeq >= REENTRY_COOLDOWN_BARS;
      if (!discounted || !rising || !cooledDown) return [];
      const cash = state.cash;
      if (cash < BigInt(state.hello.fees.min_notional_quote_units)) return [];
      const buy: BuyInput = {
        side: 'buy',
        symbol: SYMBOL,
        notional_quote_units: cash,
        max_slippage_bps: MAX_SLIPPAGE_BPS,
      };
      return [buy];
    }

    // Holding: track the peak close and test the three exits.
    if (peakClose === null || close > peakClose) peakClose = close;
    const overshoot = close * 10_000n >= vw * (10_000n + OVERSHOOT_BPS);
    const trailed = close * 10_000n <= peakClose * (10_000n - TRAIL_BPS);
    const stale = entrySeq !== null && state.seq - entrySeq >= MAX_HOLD_BARS;
    if (entrySeq === null) entrySeq = state.seq;
    if (!overshoot && !trailed && !stale) return [];
    lastExitSeq = state.seq;
    const sell: SellInput = {
      side: 'sell',
      symbol: SYMBOL,
      qty: held.qty,
      max_slippage_bps: MAX_SLIPPAGE_BPS,
    };
    return [sell];
  },
});
