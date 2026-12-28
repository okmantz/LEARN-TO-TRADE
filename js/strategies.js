// The four strategies as checklists, plus an engine evaluation of each rule using only revealed candles.
import { aggregate, etMin, tradingDay } from './data.js';
import * as E from './engine.js';

export const STRATEGIES = {
  dtr: { name: 'DTR', full: 'Dynamic Trading Range', minRR: 0, tfs: [240, 30, 3],
    check: ['Macro stated and the trade agrees', 'H4 phase read (delivering, retracing or resuming)', 'Price left a big M30 midpoint and came back', 'M3 displacement, then a retrace to its 0.50', 'A completed candle confirmed (rejection, reclaim or direct)', 'Stop past the completed candles, target realistic, halfway noted'] },
  m15: { name: 'M15 Pro Trend', full: 'M15 Pro Trend Intraday Model', minRR: 1, tfs: [15, 5, 1],
    check: ['M15 trend is clear and trade follows it', 'A named session setup (sweep, or NY return to a London POI)', 'M1 CHoCH or BOS in the direction of M15', 'M1 to M5 order block or FVG for entry', 'Target is at least 1:1 to real liquidity', 'Inside the 02:00 to 10:00 window, no red-folder news'] },
  orb: { name: 'ORB', full: 'Classic Opening Range Breakout', minRR: 0.5, tfs: [15, 5, 1],
    check: ['Yesterday\'s close vs 20-day average gives my side', 'Range candle color matches', 'First 5m close outside, by 11:00', 'No more than half a range past the edge', 'Stop 1 tick beyond the far side, target 0.5R', 'First and only trade today'] },
  mslsd: { name: 'MS-LSD', full: 'Market Structure, Liquidity, Supply and Demand', minRR: 1, tfs: [240, 15, 1],
    check: ['4H bias is clear, 15m has not changed character against it', 'Key liquidity has been swept', 'Entry is from an unmitigated supply or demand zone', 'Lower timeframe CHoCH confirms', 'Stop beyond the zone', 'Target is at least 1:1 to real liquidity'] },
  free: { name: 'Free practice', full: 'Any approach', minRR: 0, tfs: [60, 15, 5], check: ['I know why I am entering', 'Stop is placed', 'Risk is 1% or less', 'Target is defined'] },
};
import { market, analyzeSide } from './setups.js';
const pt = t => { const m = etMin(t); return m >= 1080 ? m - 1440 : m; }; // minutes relative to midnight of the trading day

export function context(m1, cur) {
  const day = tradingDay(m1[cur].t); let s = cur; while (s > 0 && tradingDay(m1[s - 1].t) === day) s--;
  const agg = (tf, back) => aggregate(m1, tf, Math.max(0, cur - back), cur + 1);
  return { day, start: s, m3: agg(3, 900), m5: agg(5, 1500), m15: agg(15, 6000), m30: agg(30, 9000), h1: agg(60, 16000), h4: agg(240, 40000) };
}
// Replay entries are graded by the SAME rule engine as trade drills (js/setups.js, closed
// candles only), so taught = graded cannot drift. Stop/risk/RR/macro/trade-count checks are
// added on top. Returns [{label, ok, detail}].
export function evaluate(key, m1, cur, { side, entry, sl, tp, riskUsd, maxRisk, macro, tradesToday, tick = .25 }) {
  const out = [];
  const add = (label, ok, detail = '') => out.push({ label, ok: !!ok, detail });
  const rr = sl != null && tp != null && Math.abs(entry - sl) > 0 ? Math.abs(tp - entry) / Math.abs(entry - sl) : null;
  add('Stop placed on the correct side', sl != null && (side === 'long' ? sl < entry : sl > entry));
  add('Risk within your limit', riskUsd != null && riskUsd <= maxRisk * 1.001, riskUsd == null ? 'No stop, risk is undefined' : `$${Math.round(riskUsd)} of $${Math.round(maxRisk)}`);
  const min = STRATEGIES[key].minRR;
  if (min) add(`Target at least 1:${min}`, rr != null && rr >= min - 0.05, rr == null ? 'No target' : `Planned 1:${rr.toFixed(1)}`);
  if (key === 'dtr') add('Trade agrees with your declared macro', macro === (side === 'long' ? 'up' : 'down'), macro ? `Macro declared ${macro === 'up' ? 'long' : 'short'}` : 'No macro declared');
  if (key === 'orb') add('One trade a day', !tradesToday);
  if (key === 'free') { add('Target defined', tp != null); return out; }
  const a = analyzeSide(key, market(m1, cur, tick), side, entry);
  for (const r of a.rules) add(r.label, r.pass, r.detail);
  return out;
}
export const grade = checks => Math.round(100 * checks.filter(c => c.ok).length / (checks.length || 1));
