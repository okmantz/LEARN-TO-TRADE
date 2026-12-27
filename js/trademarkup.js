// Turns one saved backtest trade back into everything that was on the chart when it was taken:
// the rules are re-run at the exact decision candle, and their zones, levels and legs are returned
// as two sets of drawings (the higher timeframe setup, and the entry and management chart).
import { market, analyzeSide } from './setups.js';
import { beTriggerFor } from './outcome.js';
import { etMin } from './data.js';

export const CHARTS = {
  dtr: { context: [30, 240], entry: 3, contextNote: 'The M30 location and the target liquidity', entryNote: 'The M3 displacement, its 0.50 retrace and the trade' },
  m15: { context: [5, 15], entry: 1, contextNote: 'The area price reacted from and the target liquidity', entryNote: 'The 1m break, order block, gap and the trade' },
  mslsd: { context: [15, 240], entry: 1, contextNote: 'The 15m zone and the 15m swing targeted', entryNote: 'Sweep, change of character, 1m zone and the trade' },
  orb: { context: [1440], entry: 5, contextNote: 'The daily trend filter', entryNote: 'The opening range, the break and the trade' },
};
export const TF_NAME = { 1: '1m', 3: '3m', 5: '5m', 15: '15m', 30: 'M30', 240: 'H4', 1440: 'Daily' };

// which chart each rule's drawings belong on
const WHERE = {
  dtr: { h4: [240], mid: [30, 'entry'], disp: ['entry'], retrace: ['entry'], valid: ['entry'], room: [30, 'entry'] },
  m15: { trend: [15], window: [], poi: [5, 15, 'entry'], trigger: ['entry', 5], tap: ['entry'], room: [5, 15, 'entry'] },
  mslsd: { trend: [240], zone: [15, 'entry'], sweep: ['entry', 15], choch: ['entry'], tap: ['entry'], asia: [], room: [15, 240, 'entry'] },
  orb: { range: ['entry'], trend: [1440], colour: ['entry'], break: ['entry'], chase: ['entry'] },
};

export function decisionIndex(m1, t) {
  let lo = 0, hi = m1.length - 1;
  while (lo < hi) { const m = (lo + hi + 1) >> 1; if (m1[m].t <= t) lo = m; else hi = m - 1; }
  return m1[lo] && m1[lo].t === t ? lo : -1;
}

export function buildMarkup(key, m1, trade, tick) {
  const i = decisionIndex(m1, trade.t);
  if (i < 0) return null;
  const side = trade.side > 0 ? 'long' : 'short', long = side === 'long';
  const mk = market(m1, i, tick), r = analyzeSide(key, mk, side);
  const rules = r.rules.map(rule => ({ id: rule.id, label: rule.label, pass: rule.pass, detail: rule.detail, items: [] }));

  r.rules.forEach((rule, n) => {
    const where = WHERE[key][rule.id] || [], items = rules[n].items;
    let ov = rule.ov || [];
    if (key === 'dtr' && ['disp', 'retrace', 'valid'].includes(rule.id)) {
      // the leg is drawn once, by the displacement rule: a glow over its candles and the body fib
      const leg = r.rules.find(x => x.id === 'disp')?.leg;
      ov = rule.id !== 'disp' || !leg ? [] : [{ kind: 'glow', t: leg.t0, t2: leg.t1 }, ...[[1, leg.o, 'ink'], [.5, (leg.o + leg.c) / 2, 'accent'], [0, leg.c, 'ink']].map(([f, price, color]) => ({ kind: 'seg', t: leg.t0, price, label: `Fib ${f === .5 ? '0.50' : f.toFixed(2)}`, color }))];
    }
    if ((rule.id === 'tap') && rule.zones) {
      // every block and gap on the impulse, each label once; the one entered from says so
      const isUsed = z => rule.used && z.bot === rule.used.bot && z.top === rule.used.top, named = new Set(rule.zones.filter(isUsed).map(z => z.label));
      ov = rule.zones.map(z => {
        const label = isUsed(z) ? `${z.label} (entry)` : named.has(z.label) ? '' : (named.add(z.label), z.label);
        return { kind: 'box', t: z.t, t2: trade.t, bot: z.bot, top: z.top, label, color: long ? 'up' : 'down' };
      });
    }
    // a broken level or a swept swing is a line from the swing to the candle that took it
    const hit = rule.sweep || ov.find(o => o.kind === 'focus' && ['trigger', 'choch'].includes(rule.id));
    if (hit) ov = ov.map(o => (o.kind === 'seg' ? { ...o, t2: hit.t, label: rule.sweep ? o.label : '' } : o));
    if (rule.sweep) ov = [...ov, { kind: 'arrow', t: rule.sweep.t, price: rule.sweep.price, up: long, color: 'accent', label: 'Sweep' }];
    for (const o of ov) for (const w of where) {
      // a focus box on a single candle only makes sense on the timeframe it came from
      if ((o.kind === 'focus' || o.kind === 'mark') && w === 'entry' && !['trigger', 'choch', 'break'].includes(rule.id)) continue;
      items.push({ ...o, on: w });
    }
  });

  // What the rule found, in words, for the pieces that are not a single line or box
  const found = [];
  if (key === 'm15') {
    const tap = r.rules.find(x => x.id === 'tap');
    if (tap?.zones && !tap.zones.some(z => z.label === '1m FVG')) found.push('This impulse left no 1m fair value gap, so the entry came from the 1m order block.');
  }

  // the trade itself, from the saved fills and management events
  const tfill = trade.t + 60, ev = trade.ev || [], marks = [];
  const exitLabel = exitName(trade);
  marks.push({ kind: 'arrow', t: tfill, price: trade.entry, up: long, color: 'ink', label: 'Entry' });
  let stop = trade.sl, from = tfill;
  for (const [t, kind, price] of ev) {
    if (kind === 'half') { marks.push({ kind: 'arrow', t, price, up: !long, color: 'up', label: 'Half off' }); continue; }
    marks.push({ kind: 'seg', t: from, t2: t, price: stop, color: stop === trade.sl ? 'down' : 'accent', thick: true });
    stop = price; from = t;
    marks.push({ kind: 'arrow', t, price, up: long, color: 'accent', label: kind === 'be' ? 'Stop to entry' : 'Trail' });
  }
  marks.push({ kind: 'seg', t: from, t2: trade.tExit, price: stop, color: stop === trade.sl ? 'down' : 'accent', thick: true });
  marks.push({ kind: 'arrow', t: trade.tExit, price: trade.exit, up: !long, color: trade.pts > 0 ? 'up' : 'down', label: exitLabel });
  const levels = [{ key: 'entry', price: trade.entry, label: 'Entry' }, { key: 'sl', price: trade.sl, label: 'Stop' }, { key: 'tp', price: trade.tp, label: 'Target' }];
  if (key === 'm15') levels.push({ key: 'be', price: beTriggerFor(m1, i, side), label: 'Break-even trigger' });
  return { i, side, rules, marks, levels, found, plan: r.plan, valid: r.valid };
}

export function exitName(t) {
  if (t.result === 'target') return 'Target';
  if (t.result === 'stop') return 'Stopped';
  if (t.result === 'time') return etMin(t.tExit) >= 955 && etMin(t.tExit) <= 970 ? 'Closed 4pm' : 'Time exit';
  return (t.exit - t.entry) * t.side > 0 && !t.partial ? 'Trailed out' : 'Break-even';
}

// drawings for one chart, converted from times to candle positions
export function place(chart, items) {
  const n = chart.bars.length, at = t => Math.round(chart.tToIdx(t));
  return items.map(o => {
    const i = at(o.t);
    if (o.kind === 'mark' || o.kind === 'focus' || o.kind === 'arrow') return i >= 0 && i < n ? { ...o, i } : null;
    if (i >= n) return null;
    return { ...o, from: Math.max(-1, i), to: o.t2 === undefined ? undefined : Math.min(n - 1, at(o.t2)) };
  }).filter(Boolean);
}
