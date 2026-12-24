// The four strategies as checklists, plus an engine evaluation of each rule using only revealed candles.
import { aggregate, etMin, tradingDay } from './data.js';
import * as E from './engine.js';

export const STRATEGIES = {
  dtr: { name: 'DTR', full: 'Dynamic Trading Range', minRR: 0, tfs: [240, 30, 3],
    check: ['Macro direction declared and trade agrees', 'H4 is delivering or resuming with macro', 'At a significant aligned M30 candle midpoint', 'M3 displacement touched its 0.50 and the candle closed', 'Stop beyond the completed candle extreme', 'Halfway point to target identified for breakeven'] },
  m15: { name: 'M15 Pro Trend', full: 'M15 Pro Trend Intraday Model', minRR: 3, tfs: [15, 5, 1],
    check: ['M15 trend is clear and trade follows it', 'At a strong POI or after a session liquidity sweep', 'M1 CHoCH or BOS in the direction of M15', 'M1 to M5 order block or FVG for entry', 'Target is at least 1:3', 'Inside the 02:00 to 10:00 window, no red-folder news'] },
  orb: { name: 'ORB', full: 'Opening Range Breakout', minRR: 2, tfs: [15, 5, 1],
    check: ['Opening range is complete', 'A candle has closed outside the range', 'Trading in the direction of that break', 'Stop on the other side of the range', 'Target at least 2R', 'Fewer than 3 trades today'] },
  mslsd: { name: 'MS-LSD', full: 'Market Structure, Liquidity, Supply and Demand', minRR: 3, tfs: [240, 15, 1],
    check: ['4H or 1H bias is clear and trade follows it', 'Key liquidity has been swept', 'Entry is from an unmitigated supply or demand zone', 'Lower timeframe CHoCH confirms', 'Stop beyond the zone', 'Target is at least 1:3'] },
  free: { name: 'Free practice', full: 'Any approach', minRR: 0, tfs: [60, 15, 5], check: ['I know why I am entering', 'Stop is placed', 'Risk is 1% or less', 'Target is defined'] },
};
const pt = t => { const m = etMin(t); return m >= 1080 ? m - 1440 : m; }; // minutes relative to midnight of the trading day

export function context(m1, cur) {
  const day = tradingDay(m1[cur].t); let s = cur; while (s > 0 && tradingDay(m1[s - 1].t) === day) s--;
  const agg = (tf, back) => aggregate(m1, tf, Math.max(0, cur - back), cur + 1);
  return { day, start: s, m3: agg(3, 900), m5: agg(5, 1500), m15: agg(15, 6000), m30: agg(30, 9000), h1: agg(60, 16000), h4: agg(240, 40000) };
}
// Returns [{label, ok, detail}] for a proposed entry. side: 'long'|'short'.
export function evaluate(key, m1, cur, { side, entry, sl, tp, riskUsd, maxRisk, macro, tradesToday }) {
  const cx = context(m1, cur), dir = side === 'long' ? 'up' : 'down', out = [];
  const add = (label, ok, detail = '') => out.push({ label, ok: !!ok, detail });
  const rr = sl != null && tp != null && Math.abs(entry - sl) > 0 ? Math.abs(tp - entry) / Math.abs(entry - sl) : null;
  add('Stop placed on the correct side', sl != null && (side === 'long' ? sl < entry : sl > entry));
  add('Risk within your limit', riskUsd != null && riskUsd <= maxRisk * 1.001, riskUsd == null ? 'No stop, risk is undefined' : `$${Math.round(riskUsd)} of $${Math.round(maxRisk)}`);
  const min = STRATEGIES[key].minRR;
  if (min) add(`Target at least 1:${min}`, rr != null && rr >= min - 0.05, rr == null ? 'No target' : `Planned 1:${rr.toFixed(1)}`);
  const now = pt(m1[cur].t);
  const recent = (bars, n, mins, f) => E.structure(bars, n).filter(e => (m1[cur].t - bars[e.k].t) <= mins * 60).some(f);
  if (key === 'm15') {
    const t = E.trend(cx.m15.slice(-120), 2);
    add('Aligned with the M15 trend', t === dir, `M15 is ${t === 'range' ? 'not trending' : t + 'trending'}`);
    add('Recent M1 CHoCH or BOS in your direction', recent(m1.slice(Math.max(0, cur - 240), cur + 1), 2, 30, e => e.type !== 'sweep' && e.dir === dir), 'Looks back 30 minutes');
    add('Inside the 02:00 to 10:00 ET window', now >= 120 && now < 600);
    const zones = [...E.orderBlocks(cx.m5.slice(-150)).map(z => [z, cx.m5.slice(-150)]), ...E.fvgs(cx.m5.slice(-60)).map(z => [z, null])];
    const a = E.atr(cx.m5.slice(-60)).pop();
    add('Near an M5 order block or FVG', zones.some(([z]) => z.dir === dir && entry >= z.bot - a && entry <= z.top + a), 'Within one M5 ATR');
  } else if (key === 'orb') {
    const bars = m1.slice(cx.start, cur + 1), or = E.openingRange(bars, etMin, 570, 15);
    const done = now >= 585 && or;
    add('Opening range (09:30 to 09:45 ET) complete', done);
    const m5 = aggregate(bars.filter(b => pt(b.t) >= 585), 5);
    const closedOut = done && m5.some((b, i) => (i < m5.length - 1 || etMin(bars[bars.length - 1].t) % 5 === 4) && (side === 'long' ? b.c > or.h : b.c < or.l));
    add('A 5m candle closed outside the range your way', closedOut);
    add('Stop on or beyond the other side of the range', done && sl != null && (side === 'long' ? sl <= or.l + (or.h - or.l) * .05 : sl >= or.h - (or.h - or.l) * .05));
    add('Fewer than 3 trades today', tradesToday < 3);
  } else if (key === 'mslsd') {
    const t4 = E.trend(cx.h4.slice(-80), 1), t1 = E.trend(cx.h1.slice(-120), 2);
    add('Aligned with the 4H or 1H bias', t4 === dir || t1 === dir, `4H ${t4}, 1H ${t1}`);
    const m15 = cx.m15.slice(-120), want = side === 'long' ? 'down' : 'up';
    add('Liquidity swept in the last 2 hours', recent(m15, 1, 135, e => e.type === 'sweep' && e.dir === want) || recent(cx.m5.slice(-200), 2, 120, e => e.type === 'sweep' && e.dir === want), '15m or 5m wick through a swing and close back');
    add('CHoCH on 1m in your direction', recent(m1.slice(Math.max(0, cur - 300), cur + 1), 2, 45, e => e.type === 'CHoCH' && e.dir === dir), 'Looks back 45 minutes');
    const zs = E.orderBlocks(m15), a = E.atr(m15).pop();
    add('At a 15m order block that has not been broken', zs.some(z => z.dir === dir && z.broken === null && entry >= z.bot - a && entry <= z.top + a), 'Within one 15m ATR');
    add('Outside the Asian session', !(now >= -240 && now < 0));
  } else if (key === 'dtr') {
    add('Trade agrees with your declared macro', macro === dir, macro ? `Macro declared ${macro === 'up' ? 'long' : 'short'}` : 'No macro declared');
    const h4 = cx.h4.slice(-3), last = h4[h4.length - 1], prev = h4[h4.length - 2] || last;
    add('H4 is delivering with the macro', dir === 'up' ? last.c > last.o || prev.c > prev.o : last.c < last.o || prev.c < prev.o, 'Current or previous H4 candle is aligned');
    const m30 = cx.m30.slice(-80, -1), a30 = E.atr(m30);
    const sig = m30.filter((b, i) => Math.abs(b.c - b.o) >= a30[i] * .8 && (dir === 'up' ? b.c > b.o : b.c < b.o));
    add('Near a significant aligned M30 midpoint', sig.some(b => Math.abs(entry - E.midpoint(b)) <= a30[a30.length - 1] * .5), 'Body of at least 0.8 ATR, entry within 0.5 ATR of its midpoint');
    const m3 = cx.m3.slice(-12, -1), a3 = E.atr(cx.m3).pop();
    add('Recent M3 displacement in your direction', m3.some(b => (dir === 'up' ? b.c - b.o : b.o - b.c) >= a3 * 1.2), 'Body of at least 1.2 ATR in the last 11 candles');
  } else add('Target defined', tp != null);
  return out;
}
export const grade = checks => Math.round(100 * checks.filter(c => c.ok).length / (checks.length || 1));
