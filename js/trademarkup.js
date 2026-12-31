// Turns one saved backtest trade back into everything that was on the chart when it was taken:
// the rules are re-run at the exact decision candle, and their zones, levels and legs are returned
// as two sets of drawings (the higher timeframe setup, and the entry and management chart).
import { market, analyzeSide } from './setups.js';
import { entrySwingFor } from './outcome.js';
import { etMin } from './data.js';
import * as E from './engine.js';
import { TRAITS } from './grade.js';

// The timeframes a trade can be read on, and which set of marks each one shows.
export const VIEWS = {
  dtr: { tfs: [1, 3, 5, 15, 30, 240], show: { 1: ['entry'], 3: ['entry'], 5: ['entry'], 15: [30], 30: [30], 240: [240], 1440: [240] } },
  m15: { tfs: [1, 3, 5, 15, 60], show: { 1: ['entry'], 3: ['entry'], 5: [5], 15: [15], 60: [15] } },
  mslsd: { tfs: [1, 5, 15, 60, 240], show: { 1: ['entry'], 5: ['entry', 15], 15: [15], 60: [240], 240: [240] } },
  orb: { tfs: [1, 5, 15, 30, 1440], show: { 1: ['entry'], 5: ['entry'], 15: ['entry'], 30: ['entry'], 1440: [1440] } },
};

// the marks for one timeframe, each drawn once, optionally for a single rule
export function itemsFor(marks, key, tf, focus = null) {
  const on = VIEWS[key].show[tf] || ['entry'], seen = new Set();
  return marks.rules.filter(r => !focus || r.id === focus).flatMap(r => r.items).filter(o => {
    if (!on.includes(o.on)) return false;
    const id = JSON.stringify([o.kind, o.t, o.price, o.bot, o.top, o.label]);
    return !seen.has(id) && seen.add(id);
  });
}
// the timeframe on which a rule is easiest to read
export function tfForRule(marks, key, id, current) {
  const items = marks.rules.find(r => r.id === id)?.items || [];
  const has = tf => (VIEWS[key].show[tf] || []).some(w => items.some(o => o.on === w));
  if (has(current)) return current;
  if (has(CHARTS[key].entry)) return CHARTS[key].entry;
  return VIEWS[key].tfs.find(has) ?? current;
}

export const CHARTS = {
  dtr: { context: [30, 240], entry: 3, contextNote: 'The M30 location and the target liquidity', entryNote: 'The M3 displacement, its 0.50 retrace and the trade' },
  m15: { context: [5, 15], entry: 1, contextNote: 'The area price reacted from and the target liquidity', entryNote: 'The 1m break, order block, gap and the trade' },
  mslsd: { context: [15, 240], entry: 1, contextNote: 'The 15m zone and the 15m swing targeted', entryNote: 'Sweep, change of character, 1m zone and the trade' },
  orb: { context: [1440], entry: 5, contextNote: 'The daily trend filter', entryNote: 'The opening range, the break and the trade' },
};
export const TF_NAME = { 1: '1m', 3: '3m', 5: '5m', 15: '15m', 30: 'M30', 240: 'H4', 1440: 'Daily' };

// which chart each rule's drawings belong on
const WHERE = {
  dtr: { macro: [], h4: [240], mid: [30, 'entry'], disp: ['entry'], retrace: ['entry'], valid: ['entry'], close: ['entry'], room: [30, 'entry'] },
  m15: { trend: [15], window: [], poi: [5, 15, 'entry'], trigger: ['entry', 5], tap: ['entry'], room: [5, 15, 'entry'] },
  mslsd: { trend: [240, 15], zone: [15, 'entry'], sweep: ['entry', 15], choch: ['entry'], tap: ['entry'], asia: [], room: [15, 240, 'entry'] },
  orb: { range: ['entry'], trend: [1440], colour: ['entry'], break: ['entry'], chase: ['entry'] },
};

export function decisionIndex(m1, t) {
  let lo = 0, hi = m1.length - 1;
  while (lo < hi) { const m = (lo + hi + 1) >> 1; if (m1[m].t <= t) lo = m; else hi = m - 1; }
  return m1[lo] && m1[lo].t === t ? lo : -1;
}

// DTR trades carry what the machine saw when the entry confirmed, so they are drawn from that record.
function buildDTR(m1, trade, i) {
  const m = trade.meta, long = trade.side > 0, [zt, zo, zc] = m.zone, [t0, t1, o, c, origin] = m.leg;
  const mid = (zo + zc) / 2, level = (o + c) / 2, fill = m1[i + 1]?.t ?? trade.t, n = x => x.toFixed(2);
  const slab = on => ({ kind: 'zone', t: zt, bot: Math.min(zo, zc), top: Math.max(zo, zc), mid, label: 'M30 midpoint', on });
  const candle = on => ({ kind: 'box', t: zt, t2: zt + 1740, bot: Math.min(zo, zc), top: Math.max(zo, zc), label: 'M30 candle', color: 'accent', on });
  const rule = (id, label, pass, detail, items) => ({ id, label, pass, detail, items });
  const fib = [[1, o, 'ink'], [.5, level, 'accent'], [0, c, 'ink']].map(([f, price, color]) => ({ kind: 'seg', t: t0, price, label: `Fib ${f === .5 ? '0.50' : f}`, color, on: 'entry' }));
  const phase = { delivering: 'actively delivering with the trade', resuming: 'showing a supporting candle after a pullback', retracing: 'retracing against the trade', unclear: 'not clear' }[m.phase] || 'not recorded';
  const how = m.style === 'confirmed' ? `A closed candle held the 0.50 (${n(level)}). Entry ${n(trade.entry)}.` : `Limit at the 0.50 (${n(level)}) filled at ${n(trade.entry)}.`;
  const rules = [
    rule('mid', 'Price left and came back to the midpoint of a big M30 candle', true, `M30 body ${n(zo)} to ${n(zc)}, midpoint ${n(mid)}. Price came back ${Math.max(1, Math.round((m.tap - zt) / 3600))} hours after the candle opened.`, [slab(30), slab('entry'), candle(30), candle('entry')]),
    rule('disp', 'M3 displacement away from the midpoint', true, `Body leg ${n(o)} to ${n(c)}.`, [{ kind: 'glow', t: t0, t2: t1, on: 'entry' }, ...fib]),
    rule('close', 'Entry on a closed candle holding the 0.50', true, how, [...fib, { kind: 'arrow', t: fill, price: trade.entry, up: long, color: 'accent', label: '50% entry', on: 'entry' }]),
    rule('valid', 'Stop at the start of the leg', true, `Stop ${n(trade.sl)}. The leg started at ${n(origin)}.`, [{ kind: 'seg', t: t0, price: origin, label: 'Leg start', color: 'down', on: 'entry' }]),
    rule('room', m.aplus ? 'Untaken liquidity is at least 2R away' : 'Target at untaken liquidity', true, m.aplus ? `Liquidity at ${n(m.liq)}. The A+ exit is taken at 2R, ${n(trade.tp)}.` : `Target ${n(trade.tp)}: ${m.tpw || 'twice the risk'}.`,
      [30, 'entry'].flatMap(on => [{ kind: 'seg', t: m.tpT, price: trade.tp, label: 'Target', color: 'accent', on }, ...(m.aplus ? [{ kind: 'seg', t: zt, price: m.liq, label: 'Liquidity', color: 'ink', on }] : [])])),
    rule('h4', 'Context (recorded, never blocks a trade)', true, `H4 was ${phase}. Daily trend ${m.macro > 0 ? 'agreed' : m.macro < 0 ? 'disagreed' : 'was flat'}.`, [slab(240)]),
    ...(m.facts ? TRAITS.map(([id, label, test]) => rule('g-' + id, `${m.grade} check: ${label}`, m.met.includes(id), '', [])) : []),
  ];
  const marks = [{ kind: 'arrow', t: fill, price: trade.entry, up: long, color: 'ink', label: 'Entry' }];
  let stop = trade.sl, from = fill;
  for (const [t, , price] of trade.ev || []) {
    marks.push({ kind: 'seg', t: from, t2: t, price: stop, color: 'down', thick: true }, { kind: 'arrow', t, price, up: long, color: 'accent', label: 'Stop to entry' });
    stop = price; from = t;
  }
  marks.push({ kind: 'seg', t: from, t2: trade.tExit, price: stop, color: stop === trade.sl ? 'down' : 'accent', thick: true },
    { kind: 'arrow', t: trade.tExit, price: trade.exit, up: !long, color: trade.pts > 0 ? 'up' : 'down', label: exitName(trade) });
  const levels = [{ key: 'entry', price: trade.entry, label: 'Entry' }, { key: 'sl', price: trade.sl, label: 'Stop' }, { key: 'tp', price: trade.tp, label: 'Target' }];
  return { i, side: long ? 'long' : 'short', rules, marks, levels, found: m.grade ? [`Grade ${m.grade}: ${m.met.length} of 5 quality checks. A grade is not a result.`] : [how], plan: { sl: trade.sl, tp: trade.tp }, valid: true, mismatch: false };
}

export function buildMarkup(key, m1, trade, tick) {
  const i = decisionIndex(m1, trade.t);
  if (i < 0) return null;
  if (key === 'dtr' && trade.meta) return buildDTR(m1, trade, i);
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
      if (o.kind === 'focus' && o.label === 'M30') continue; // the M30 candle gets its own box below
      // a focus box on a single candle only makes sense on the timeframe it came from
      if ((o.kind === 'focus' || o.kind === 'mark') && w === 'entry' && !['trigger', 'choch', 'break'].includes(rule.id)) continue;
      items.push({ ...o, on: w });
    }
  });

  // What the rule found, in words, for the pieces that are not a single line or box
  const found = [];
  const setupName = key === 'm15' && r.rules.find(x => x.id === 'poi')?.detail.split(':')[0];
  if (setupName && r.rules.find(x => x.id === 'poi').pass) found.push(`Playbook setup: ${setupName}.`);
  const add = (id, on, o) => { const x = rules.find(v => v.id === id); if (x) for (const w of on) x.items.push({ ...o, on: w }); };
  // the candle whose high or low made a level, so a target line starts where the liquidity was left
  const origin = (bars, price) => { for (let k = bars.length - 1; k >= 0; k--) if (Math.abs((long ? bars[k].h : bars[k].l) - price) < tick / 2) return bars[k]; return null; };
  const liquidityTf = key === 'dtr' ? 30 : key === 'orb' ? 0 : 15;
  if (liquidityTf) {
    const bars = mk.tf(liquidityTf, key === 'dtr' ? 1500 : 500), room = rules.find(x => x.id === 'room');
    for (const o of room?.items || []) if (o.label === 'Target liquidity') {
      const c = origin(bars, o.price) || (key === 'm15' ? origin(mk.tf(1, 3000), o.price) : null);
      if (c) o.t = c.t;
    }
    const liq = room?.items.find(o => o.label === 'Target liquidity');
    if (liq && Math.abs(liq.price - trade.tp) > tick * 2) found.push(key === 'dtr' ? 'The target sits just in front of the M30 swing.'
      : 'The target sits at the liquidity level shown.');
  }
  if (key === 'dtr') {
    // the M30 candle whose midpoint made the area
    const at = rules.find(x => x.id === 'mid')?.items.find(o => o.kind === 'zone');
    const c = at && mk.tf(30, 1500).find(b => b.t === at.t);
    if (c) add('mid', [240, 30], { kind: 'seg', t: c.t, price: c.o, label: 'Location fails beyond', color: 'down' });
    if (c) add('mid', ['entry', 30], { kind: 'box', t: c.t, t2: c.t + 1800 - 60, bot: Math.min(c.o, c.c), top: Math.max(c.o, c.c), label: 'M30 candle', color: 'accent' });
    const leg = r.rules.find(x => x.id === 'disp')?.leg;
    if (leg) {
      const m3 = mk.tf(3, 90), level = (leg.o + leg.c) / 2;
      const touch = m3.find(b => b.t > leg.t1 && (long ? b.l <= level : b.h >= level));
      if (touch) add('retrace', ['entry'], { kind: 'arrow', t: touch.t, price: level, up: long, color: 'accent', label: '0.50 touch' });
      add('retrace', ['entry'], { kind: 'focus', t: m3[m3.length - 1].t, label: 'Rejection' });
      add('valid', ['entry'], { kind: 'seg', t: leg.t0, price: leg.o, label: 'Invalid beyond', color: 'down' });
    }
  }
  if (key === 'm15' || key === 'mslsd') {
    const tap = r.rules.find(x => x.id === 'tap');
    if (key === 'mslsd' && tap?.zones && !tap.zones.some(z => z.label === '1m FVG')) found.push('This impulse left no 1m fair value gap.');
  }
  if (key === 'm15') {
    const tap = r.rules.find(x => x.id === 'tap');
    if (tap?.zones && !tap.zones.some(z => z.label === '1m FVG')) found.push('This impulse left no 1m fair value gap, so the entry came from the 1m order block.');
  }

  // the trade itself, from the saved fills and management events
  const tfill = trade.t, ev = trade.ev || [], marks = [];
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
  if (key === 'm15' && !trade.meta?.aplus) { const be = entrySwingFor(m1, i, side); if (be != null) levels.push({ key: 'be', price: be, label: 'Break-even on close through' }); }
  const mismatch = !trade.meta?.aplus && (!r.valid || !r.plan || Math.abs(r.plan.sl - trade.sl) > tick * 2 || Math.abs(r.plan.tp - trade.tp) > tick * 2);
  return { i, side, rules, marks, levels, found, plan: r.plan, valid: r.valid, mismatch };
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
