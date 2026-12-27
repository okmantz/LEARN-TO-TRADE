// Totals for a backtest. Shared by tools/backtest.mjs and the app so the two can never disagree.
import { SYMBOLS } from './data.js';

// dollars for one contract after commissions (both sides). Slippage is already in the fill prices.
export const netUsd = (t, sym, size = 'mini') => { const s = SYMBOLS[sym][size]; return t.pts * s.point - 2 * s.fee; };
// the same result in R: net of commissions, divided by the dollars risked to the stop
export const netR = (t, sym, size = 'mini') => netUsd(t, sym, size) / (t.risk * SYMBOLS[sym][size].point);

// stopped at the entry price: costs a tick and commissions, not a full stop. A trailed stop that locked
// in points is a win, not a flat trade.
export const isFlat = t => t.result === 'breakeven' && !t.partial && !(t.pts > 0);

export function summarize(trades, sym, size = 'mini') {
  let usd = 0, r = 0, wins = 0, losses = 0, be = 0, gain = 0, loss = 0, peak = 0, dd = 0, peakR = 0, ddR = 0, run = 0, worstRun = 0;
  const years = {}, curve = [];
  for (const t of trades) {
    const d = netUsd(t, sym, size), R = netR(t, sym, size);
    usd += d; r += R;
    if (d > 0) { wins++; gain += d; run = 0; }
    else { loss -= d; if (isFlat(t)) be++; else { losses++; worstRun = Math.max(worstRun, ++run); } }
    peak = Math.max(peak, usd); dd = Math.max(dd, peak - usd);
    peakR = Math.max(peakR, r); ddR = Math.max(ddR, peakR - r);
    const y = (years[t.day.slice(0, 4)] ||= { n: 0, wins: 0, usd: 0, r: 0 });
    y.n++; y.usd += d; y.r += R; if (d > 0) y.wins++;
    curve.push({ day: t.day, usd, r });
  }
  const n = trades.length, round = x => Math.round(x * 10) / 10;
  return {
    n, wins, losses, be, win: n ? round(100 * wins / n) : 0, usd: Math.round(usd), r: round(r), avgR: n ? Math.round(1000 * r / n) / 1000 : 0,
    pf: loss ? Math.round(100 * gain / loss) / 100 : null, dd: Math.round(dd), ddR: round(ddR), worstRun, years, curve,
  };
}
