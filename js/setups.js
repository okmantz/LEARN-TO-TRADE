// Trade setup rules. Every strategy is a list of checkable rules read from closed candles only,
// at decision bar `cur` of a 1-minute series. The same code builds the scenario bank, grades the
// drills and draws the walkthroughs, so what is taught and what is graded cannot drift apart.
import { aggregate, etMin, tradingDay, dayNum, bucketKey } from './data.js';
import * as E from './engine.js';

export const SETUPS = {
  orb: { name: 'Opening Range Breakout', short: 'ORB', tfs: [15, 5, 1], tf: 5, minRR: 2 },
  mslsd: { name: 'MS-LSD', short: 'MS-LSD', tfs: [240, 15, 5, 1], tf: 1, minRR: 3 },
  m15: { name: 'M15 Pro Trend', short: 'M15 Pro Trend', tfs: [15, 5, 1], tf: 1, minRR: 3 },
  dtr: { name: 'Dynamic Trading Range', short: 'DTR', tfs: [240, 30, 3], tf: 3, minRR: 0 },
  sweep: { name: 'Liquidity sweep reversal', short: 'Sweep', tfs: [60, 15, 5], tf: 5, minRR: 2 },
  fvg: { name: 'Fair value gap retest', short: 'FVG retest', tfs: [60, 15, 5], tf: 5, minRR: 2 },
  ob: { name: 'Order block retest', short: 'OB retest', tfs: [60, 15, 5], tf: 5, minRR: 2 },
};

// minutes relative to midnight of the trading day (the evening before is negative)
export const pt = t => { const m = etMin(t); return m >= 1080 ? m - 1440 : m; };
const last = a => a[a.length - 1];

const cache = new WeakMap();
export function market(m1, cur, tick) {
  const now = m1[cur].t, day = tradingDay(now), num = dayNum(now);
  let start = cur; while (start > 0 && dayNum(m1[start - 1].t) === num) start--;
  const memo = {};
  // closed candles of a timeframe, newest last
  const tf = (min, count = 150) => {
    const key = min + ':' + count;
    if (!memo[key]) {
      // the whole series is aggregated once per timeframe; only candles closed by `cur` are returned
      let byTf = cache.get(m1); if (!byTf) cache.set(m1, byTf = {});
      const all = byTf[min] || (byTf[min] = aggregate(m1, min));
      let lo = 0, hi = all.length - 1; // last candle that started at or before the decision bar
      while (lo < hi) { const m = (lo + hi + 1) >> 1; if (all[m].t <= now) lo = m; else hi = m - 1; }
      // a candle still forming at the decision bar is dropped, so nothing ahead of `cur` is ever read
      const end = bucketKey(now + 60, min) === bucketKey(all[lo].t, min) ? lo : lo + 1;
      const bars = all.slice(Math.max(0, end - count), end);
      memo[key] = bars;
    }
    return memo[key];
  };
  const range = (from, to) => { // high/low of today's bars in an ET window [from,to)
    let h = -Infinity, l = Infinity, a = null, z = null;
    for (let i = start; i <= cur; i++) { const m = pt(m1[i].t); if (m >= from && m < to) { if (m1[i].h > h) h = m1[i].h; if (m1[i].l < l) l = m1[i].l; a ??= i; z = i; } }
    return a === null ? null : { h, l, a, z };
  };
  let prior = null;
  if (start > 0) {
    const pd = dayNum(m1[start - 1].t); let h = -Infinity, l = Infinity;
    for (let i = start - 1; i >= 0 && dayNum(m1[i].t) === pd; i--) { h = Math.max(h, m1[i].h); l = Math.min(l, m1[i].l); }
    prior = { h, l };
  }
  return { m1, cur, tick, now, day, start, min: pt(now), price: m1[cur].c, tf, range, prior };
}

// Named liquidity that is complete at the decision bar.
export function keyLevels(mk) {
  const out = [];
  if (mk.prior) out.push({ name: 'PDH', price: mk.prior.h, side: 'high' }, { name: 'PDL', price: mk.prior.l, side: 'low' });
  for (const [n, a, z] of [['Asia', -240, 0], ['London', 120, 300]]) {
    if (mk.min < z) continue;
    const r = mk.range(a, z); if (r) out.push({ name: `${n} high`, price: r.h, side: 'high' }, { name: `${n} low`, price: r.l, side: 'low' });
  }
  return out;
}

// overlay helpers in time coordinates; the chart view converts them to bar indexes
const line = (t, price, label, color = 'ink') => ({ kind: 'seg', t, price, label, color });
const zone = (t, bot, top, label, color) => ({ kind: 'box', t, bot, top, label, color });
const mark = (t, label) => ({ kind: 'focus', t, label });
const rule = (id, label, pass, detail = '', ov = [], concept = '') => ({ id, label, pass: !!pass, detail, ov, concept });
const fx = x => x.toFixed(2);

function trendRule(mk, min, n, dir, label, concept = 'trend') {
  const bars = mk.tf(min, 120), sw = E.swings(bars, n), t = E.trendFrom(sw);
  const word = t === 'range' ? 'not trending' : t === 'up' ? 'in an uptrend' : 'in a downtrend';
  const ov = sw.slice(-4).map(s => mark(bars[s.i].t, s.type));
  return rule('trend', label, t === dir, `It is ${word}.`, ov, concept);
}
const events = (bars, n, sinceT) => E.structure(bars, n).filter(e => bars[e.k].t >= sinceT).map(e => ({ ...e, t: bars[e.k].t, fromT: bars[e.from].t }));

// Where the turn started: the last opposing candle at the extreme before a 1m break (the 1m order
// block), or a 1m gap left by the impulse. `k` is the index of the breaking candle in `bars`.
function originZone(bars, k, long) {
  let x = k; for (let i = k; i >= Math.max(0, k - 20); i--) if (long ? bars[i].l < bars[x].l : bars[i].h > bars[x].h) x = i;
  let j = x; for (let i = Math.min(x + 1, k - 1); i >= Math.max(0, x - 3); i--) if (long ? bars[i].c < bars[i].o : bars[i].c > bars[i].o) { j = i; break; }
  const cl = bars.slice(Math.min(j, x), Math.max(j, x) + 1);
  const ob = long ? { bot: Math.min(...cl.map(b => b.l)), top: bars[j].h, s: Math.min(j, x), label: '1m OB' } : { bot: bars[j].l, top: Math.max(...cl.map(b => b.h)), s: Math.min(j, x), label: '1m OB' };
  const gaps = [];
  for (let i = x + 1; i < Math.min(bars.length - 1, k + 2); i++) {
    const a = bars[i - 1], z = bars[i + 1];
    if (long ? a.h < z.l : a.l > z.h) gaps.push({ bot: long ? a.h : z.h, top: long ? z.l : a.l, s: i - 1, label: '1m FVG' });
  }
  return { ob, gaps, extreme: long ? bars[x].l : bars[x].h };
}
// Price came back into the zone after the break and the latest candle turned away from it.
function tapOf(bars, k, z, long) {
  const n = bars.length - 1, b = bars[n];
  let touched = -1;
  for (let i = k + 1; i <= n; i++) {
    if (long ? bars[i].c < z.bot : bars[i].c > z.top) return { pass: false, why: 'Price closed through the zone. It failed.' };
    if (long ? bars[i].l <= z.top : bars[i].h >= z.bot) touched = i;
  }
  if (touched < 0) return { pass: false, why: 'Price has not pulled back into the zone yet. Do not chase the break.' };
  if (touched < n - 2) return { pass: false, why: 'The tap was several candles ago. That entry has gone.' };
  const turned = long ? b.c > b.o && b.c > z.bot : b.c < b.o && b.c < z.top;
  return turned ? { pass: true, why: 'Price tapped the zone and the candle closed back your way.' } : { pass: false, why: 'Price is in the zone, but no reaction candle has closed yet.' };
}

// ---- strategies ----
function orb(mk, side) {
  const long = side === 'long', or = mk.range(570, 585), done = mk.min >= 584 && or;
  const rules = [rule('range', 'The 09:30 to 09:45 ET opening range is complete', done, done ? `Range ${fx(or.l)} to ${fx(or.h)}.` : 'The range is still forming or has not started.', [], 'orb')];
  if (!done) return { rules, plan: null };
  const m1 = mk.m1, t0 = m1[or.a].t, box = zone(t0, or.l, or.h, 'Opening range', 'accent');
  const edge = long ? or.h : or.l;
  const after = mk.tf(5, 120).filter(b => b.t >= t0 + 900);
  const first = after.findIndex(b => long ? b.c > or.h : b.c < or.l);
  const firstAny = after.findIndex(b => b.c > or.h || b.c < or.l);
  const flipped = firstAny >= 0 && firstAny !== first;
  rules[0].ov = [box];
  rules.push(rule('break', 'A 5m candle has just closed outside the range, for the first time', !flipped && first >= 0 && first >= after.length - 1, flipped ? 'The range already broke the other way first. Flipping sides is not the setup.' : first < 0 ? 'No 5m close outside the range on this side. A wick does not count.' : first >= after.length - 1 ? 'This candle is the first close outside.' : `The first close outside was ${after.length - 1 - first} candles ago. That entry has gone.`, [box, ...(first >= 0 ? [mark(after[first].t, 'Break')] : [])], 'orb'));
  rules.push(rule('chase', 'Price is not stretched: within half a range of the edge', Math.abs(mk.price - edge) <= (or.h - or.l) * .5, 'A late entry makes the stop wide and the 2R target far. Half a range is the app\'s line for "too far".', [box], 'risk'));
  const sl = long ? or.l - mk.tick : or.h + mk.tick;
  return { rules, plan: { sl, rr: 2, why: 'Stop on the other side of the range, target twice the risk.' } };
}

function mslsd(mk, side) {
  const long = side === 'long', dir = long ? 'up' : 'down', m15 = mk.tf(15, 160), m5 = mk.tf(5, 160), a15 = last(E.atr(m15));
  const rules = [trendRule(mk, 240, 1, dir, `The 4H structure is ${long ? 'bullish' : 'bearish'}`)];
  // a 15m order block that was fresh until the current visit
  const visit = mk.now - 90 * 60;
  const zs = E.orderBlocks(m15).filter(z => z.dir === dir && z.broken === null && (z.tapped === null || m15[z.tapped].t >= visit));
  const z = zs.reverse().find(z => { for (let i = mk.cur; i > mk.cur - 90 && i >= 0; i--) { const b = mk.m1[i]; if (b.t <= m15[z.d].t + 1800) break; if (long ? b.l <= z.top : b.h >= z.bot) return true; } return false; });
  const zov = z ? [zone(m15[z.s].t, z.bot, z.top, long ? '15m demand' : '15m supply', dir)] : [];
  rules.push(rule('zone', `Price has returned to an unmitigated 15m ${long ? 'demand' : 'supply'} order block`, z, z ? `Zone ${fx(z.bot)} to ${fx(z.top)}, first visit.` : 'No fresh 15m order block was tapped in the last 90 minutes.', zov, 'ob'));
  // Textbook: internal liquidity must be SWEPT (wick through + close back), not merely broken.
  // A BOS/CHoCH through the swing is a break, not a sweep, and does not pass this rule.
  const sw = events(m5, 1, mk.now - 120 * 60).filter(e => e.type === 'sweep' && e.dir === (long ? 'down' : 'up'));
  const s = last(sw);
  rules.push(rule('sweep', `Internal liquidity was swept: a 5m swing ${long ? 'low' : 'high'} was run and reclaimed`, s, s ? `${fx(s.price)} was run and the candle closed back.` : 'No 5m sweep (wick through and close back) in the last two hours. A close through is a break, not a sweep.', s ? [line(s.fromT, s.price, 'Internal liquidity', 'accent')] : [], 'sweep'));
  const m1 = mk.m1.slice(Math.max(0, mk.cur - 300), mk.cur + 1);
  const ch = last(events(m1, 2, mk.now - 25 * 60).filter(e => e.dir === dir && e.type === 'CHoCH'));
  const sequenced = ch && s && s.t <= ch.t;
  rules.push(rule('choch', `A 1m change of character ${long ? 'up' : 'down'} printed after the sweep`, sequenced, !ch ? 'No 1m CHoCH in your direction in the last 25 minutes. Wait for it.' : !s ? 'A CHoCH before any sweep is the liquidity trap: wait for the sweep first.' : sequenced ? `1m closed beyond ${fx(ch.price)}, after the sweep.` : 'The CHoCH printed before the sweep. Sequence matters: sweep, then turn.', ch ? [line(ch.fromT, ch.price, 'CHoCH', dir), mark(ch.t, 'CHoCH')] : [], 'choch'));
  const o = ch ? originZone(m1, ch.k, long) : null;
  const tap = o ? tapOf(m1, ch.k, o.ob, long) : { pass: false, why: 'There is no 1m zone until the CHoCH prints.' };
  const tov = o ? [zone(m1[o.ob.s].t, o.ob.bot, o.ob.top, '1m OB', dir)] : [];
  rules.push(rule('tap', `Price has returned to the new 1m ${long ? 'demand' : 'supply'} zone and reacted`, tap.pass, tap.why, tov, 'ob'));
  const sl = o ? (long ? o.ob.bot - mk.tick * 2 : o.ob.top + mk.tick * 2) : (long ? Math.min(...m1.slice(-30).map(b => b.l)) - mk.tick * 2 : Math.max(...m1.slice(-30).map(b => b.h)) + mk.tick * 2);
  rules.push(rule('asia', 'Not inside the Asian session', !(mk.min >= -240 && mk.min < 0), 'The playbook skips Asian session setups.', [], 'sessions'));
  const risk = Math.abs(mk.price - sl);
  // "previous 15m swing high/low": the most recent confirmed one still ahead of price
  const target = last(E.swings(m15.slice(-90), 2).filter(p => p.type === (long ? 'H' : 'L') && (long ? p.price > mk.price : p.price < mk.price)))?.price;
  const room = target === undefined ? null : Math.abs(target - mk.price) / risk;
  rules.push(rule('room', 'The previous 15m swing leaves at least 1:3', room !== null && room >= 3, room === null ? 'There is no 15m swing ahead to aim at.' : `The 15m swing at ${fx(target)} is ${room.toFixed(1)}R away.`, target !== undefined ? [line(m15[0].t, target, 'Target liquidity', 'accent')] : [], 'liquidity'));
  const rr = room === null ? 3 : Math.round(Math.min(8, Math.max(3, room)) * 10) / 10;
  return { rules, plan: { sl, rr, why: 'Stop just beyond the 1m zone you enter from, target the previous 15m swing (at least 3R).', atr: a15 } };
}

function m15model(mk, side) {
  const long = side === 'long', dir = long ? 'up' : 'down', m5 = mk.tf(5, 160), m1 = mk.m1.slice(Math.max(0, mk.cur - 240), mk.cur + 1);
  const rules = [trendRule(mk, 15, 2, dir, `The M15 trend is ${long ? 'up' : 'down'}`)];
  rules.push(rule('window', 'Inside the 02:00 to 10:00 ET execution window', mk.min >= 120 && mk.min < 600, '', [], 'sessions'));
  const recent = mk.m1.slice(Math.max(0, mk.cur - 45), mk.cur + 1), ext = long ? Math.min(...recent.map(b => b.l)) : Math.max(...recent.map(b => b.h));
  const swept = keyLevels(mk).filter(l => l.side === (long ? 'low' : 'high')).find(l => long ? ext < l.price && mk.price > l.price : ext > l.price && mk.price < l.price);
  const since = mk.now - 45 * 60;
  // Playbook AOI = Strong POI (OB/S&D with BOS + impulse) or session sweep ONLY.
  // Engine order blocks already require displacement + FVG + BOS; they must also be FRESH:
  // a previously tapped (mitigated) block is Weak/No POI and does not pass. An FVG alone is
  // an entry zone/confluence, never the POI.
  const ob = E.orderBlocks(m5).filter(z => z.dir === dir && z.broken === null && m5[z.d].t < since && (z.tapped === null || m5[z.tapped].t >= since)).reverse().find(z => long ? ext <= z.top && ext >= z.bot : ext >= z.bot && ext <= z.top);
  const sd = !ob && E.sdPatterns(m5).filter(p => p.demand === long && m5[p.e].t < since).reverse().find(p => {
    if (!(long ? ext <= p.top && ext >= p.bot : ext >= p.bot && ext <= p.top)) return false;
    for (let k = p.e + 3; k < m5.length - 9; k++) if (long ? m5[k].l <= p.top : m5[k].h >= p.bot) return false; // visited before = mitigated
    return true;
  });
  const ov = swept ? [line(mk.m1[mk.start].t, swept.price, swept.name, 'accent')] : ob ? [zone(m5[ob.s].t, ob.bot, ob.top, 'Strong POI (M5 OB)', dir)] : sd ? [zone(m5[sd.s].t, sd.bot, sd.top, `Strong POI (S&D ${sd.code})`, dir)] : [];
  rules.push(rule('poi', 'Price reacted from a Strong POI or swept session liquidity', swept || ob || sd, swept ? `${swept.name} was swept and reclaimed.` : ob ? 'First tap of a fresh M5 order block with BOS and impulse: Strong POI.' : sd ? `First return to an S&D ${sd.code} zone: Strong POI.` : 'No Strong POI and no session sweep. A filled gap, a tapped block or a broad cluster is Weak/No POI: leave it.', ov, swept ? 'sweep' : 'ob'));
  const ev = last(events(m1, 2, mk.now - 25 * 60).filter(e => e.dir === dir && e.type !== 'sweep'));
  rules.push(rule('trigger', `A 1m CHoCH or BOS ${long ? 'up' : 'down'} has printed`, ev, ev ? `1m ${ev.type} through ${fx(ev.price)}.` : 'No 1m close through structure in your direction in the last 25 minutes.', ev ? [line(ev.fromT, ev.price, ev.type, dir), mark(ev.t, ev.type)] : [], 'bos'));
  const o = ev ? originZone(m1, ev.k, long) : null;
  let tap = { pass: false, why: 'There is no entry zone until the 1m breaks structure.' }, z = null;
  if (o) for (const cand of [...o.gaps.reverse(), o.ob]) { const r = tapOf(m1, ev.k, cand, long); if (!z || r.pass) { z = cand; tap = r; } if (r.pass) break; }
  rules.push(rule('tap', 'Price has pulled back into the 1m order block or gap and reacted', tap.pass, tap.why, z ? [zone(m1[z.s].t, z.bot, z.top, z.label, dir)] : [], 'fvg'));
  const sl = o ? (long ? o.extreme - mk.tick * 2 : o.extreme + mk.tick * 2) : (long ? Math.min(...m1.slice(-30).map(b => b.l)) - mk.tick * 2 : Math.max(...m1.slice(-30).map(b => b.h)) + mk.tick * 2);
  const risk = Math.abs(mk.price - sl), m15 = mk.tf(15, 120);
  const ahead = [...E.swings(m15.slice(-90), 2).filter(p => p.type === (long ? 'H' : 'L')).map(p => p.price).slice(-4), ...keyLevels(mk).filter(l => l.side === (long ? 'high' : 'low')).map(l => l.price)]
    .filter(p => (long ? p - mk.price : mk.price - p) >= 3 * risk).sort((a, b) => Math.abs(a - mk.price) - Math.abs(b - mk.price))[0];
  rules.push(rule('room', 'A real liquidity level gives at least 1:3', ahead !== undefined, ahead === undefined ? 'No recent M15 swing or session level sits 3R or more ahead.' : `${fx(ahead)} is ${(Math.abs(ahead - mk.price) / risk).toFixed(1)}R away.`, ahead === undefined ? [] : [line(m15[0].t, ahead, 'Target liquidity', 'accent')], 'liquidity'));
  return { rules, plan: { sl, rr: 3, why: 'Stop beyond the structural swing you entered from, target at least 3R.' } };
}

// The DTR macro is fundamental and cannot be read offline, so drills state one that agrees with
// the higher timeframe delivery: where price has travelled over the last six closed H4 candles.
export function macroOf(mk) {
  const h4 = mk.tf(240, 40);
  if (h4.length < 8) return null;
  return last(h4).c >= h4[h4.length - 7].c ? 'long' : 'short';
}

function dtr(mk, side) {
  const long = side === 'long', dir = long ? 'up' : 'down', s = long ? 1 : -1;
  const aligned = b => (b.c - b.o) * s > 0;
  // 1. H4 phase: net delivery with the macro, and delivering or resuming right now (textbook p.11)
  const h4 = mk.tf(240, 40), h1 = h4[h4.length - 1], h2 = h4[h4.length - 2];
  const net = h4.length > 7 && (h1.c - h4[h4.length - 7].c) * s > 0;
  const now4 = h1 && (aligned(h1) || (h2 && aligned(h2) && (h1.c - h2.o) * s > 0));
  const rules = [rule('h4', `H4 is delivering or resuming ${dir === 'up' ? 'up' : 'down'} with the macro`, net && now4, !net ? 'H4 has travelled against the macro over the last day: deep retracement, wait.' : !now4 ? 'The latest H4 candles are still retracing. Wait for resumption.' : 'H4 is travelling with the macro and has not broken back.', h1 ? [mark(h1.t, 'H4')] : [], 'dtr')];
  // 2. M30 location: body midpoint of a significant aligned candle that has not been closed through
  const m30 = mk.tf(30, 120), a30 = E.atr(m30), recent = mk.m1.slice(Math.max(0, mk.cur - 90), mk.cur + 1);
  let mid = null;
  for (let i = m30.length - 2; i >= Math.max(1, m30.length - 32); i--) {
    const b = m30[i]; if (!aligned(b) || Math.abs(b.c - b.o) < .8 * a30[i - 1]) continue;
    if (m30.slice(i + 1).some(x => (x.c - b.o) * s < 0)) continue; // closed back through: location failed
    const p = E.midpoint(b), w = .25 * a30[i];
    if (recent.some(x => x.t >= b.t + 1800 && x.l <= p + w && x.h >= p - w)) { mid = { p, t: b.t, w }; break; }
  }
  const midOv = mid ? [mark(mid.t, 'M30'), zone(mid.t, mid.p - mid.w, mid.p + mid.w, 'M30 area', 'accent'), line(mid.t, mid.p, 'M30 midpoint', dir)] : [];
  rules.push(rule('mid', 'Price has reached the body midpoint of a significant aligned M30 candle', mid, mid ? `Midpoint ${fx(mid.p)} = (open + close) / 2.` : 'No aligned M30 midpoint has been reached in the last 90 minutes.', midOv, 'midpoint'));
  // 3. M3 displacement: one full directional leg, body extreme to body extreme
  const m3 = mk.tf(3, 90), a3 = E.atr(m3), n = m3.length - 1;
  let d = null;
  for (let i = n - 1; i >= Math.max(3, n - 20); i--) if (aligned(m3[i]) && Math.abs(m3[i].c - m3[i].o) >= 1.3 * a3[i - 1]) {
    let a = i, e = i; while (a > i - 6 && a > 0 && aligned(m3[a - 1])) a--; while (e < i + 6 && e < n - 1 && aligned(m3[e + 1])) e++;
    const o = m3[a].o, c = m3[e].c;
    if (Math.abs(c - o) < 2 * a3[i - 1]) continue;
    d = { s: a, e, o, c, level: (o + c) / 2, atr: a3[i - 1] }; break;
  }
  const fromArea = d && mid && m3.slice(Math.max(0, d.s - 8), d.e + 1).some(b => long ? b.l <= mid.p + 2 * mid.w : b.h >= mid.p - 2 * mid.w);
  const dov = d ? [zone(m3[d.s].t, Math.min(d.o, d.c), Math.max(d.o, d.c), 'Displacement', 'accent'), line(m3[d.s].t, d.o, '1.00 (leg start)'), line(m3[d.s].t, d.level, 'M3 0.50', 'accent'), line(m3[d.s].t, d.c, '0.00 (leg end)')] : [];
  rules.push(rule('disp', `An M3 displacement ${dir} has launched from the M30 area`, d && fromArea, !d ? 'No strong leg in the macro direction. Overlapping, weak candles: wait.' : !fromArea ? 'There is a strong leg, but it did not start from your M30 location.' : `Body leg ${fx(d.o)} to ${fx(d.c)}.`, dov, 'displacement'));
  // 4. retrace to 0.50 and a completed rejection candle, near the level (no chasing)
  let touched = false, broken = false, firstTouch = -1;
  if (d) for (let i = d.e + 1; i <= n; i++) {
    const b = m3[i];
    if (long ? b.l <= d.level : b.h >= d.level) { if (firstTouch < 0) firstTouch = i; if (i >= n - 2) touched = true; }
    if ((b.c - d.o) * s < 0) broken = true;
  }
  const c = m3[n], leg = d ? Math.abs(d.c - d.o) : 0;
  const near50 = d && Math.abs(mk.price - d.level) <= leg * .3;
  const closed = d && touched && aligned(c) && (c.c - d.level) * s >= 0 && near50;
  rules.push(rule('retrace', 'Price retraced to the 0.50 and a candle closed back your way', closed, !d ? 'Nothing to measure yet.' : !touched ? 'The 0.50 has not just been touched. Do not chase.' : closed ? 'Rejection candle closed on the right side of 0.50, still near it.' : aligned(c) && !near50 ? 'Price already ran away from the 0.50. Entering here is chasing.' : 'The 0.50 was touched but no rejection candle has closed yet.', dov, 'dtr'));
  rules.push(rule('valid', 'The displacement has not been closed through', d && !broken, broken ? 'A candle closed beyond the start of the leg: setup invalid.' : d ? 'No close beyond the leg start.' : 'No displacement to protect yet.', dov, 'dtr'));
  // 5. stop beyond the completed touch / rejection candles; target the nearest opposing M30 swing
  const ref = d && firstTouch >= 0 ? m3.slice(Math.max(firstTouch, n - 2)) : [c];
  const sl = long ? Math.min(...ref.map(b => b.l)) - mk.tick * 2 : Math.max(...ref.map(b => b.h)) + mk.tick * 2;
  const risk = Math.abs(mk.price - sl);
  const liq = E.swings(m30, 2).filter(p => p.type === (long ? 'H' : 'L')).map(p => p.price).filter(p => (p - mk.price) * s >= risk).sort((a, b) => Math.abs(a - mk.price) - Math.abs(b - mk.price))[0];
  const rr = liq === undefined ? 0 : Math.abs(liq - mk.price) / risk;
  rules.push(rule('room', 'Opposing M30 liquidity leaves real room to target', liq !== undefined, liq === undefined ? 'No opposing M30 swing is at least 1R ahead. Limited room: reassess.' : `The M30 swing at ${fx(liq)} is ${rr.toFixed(1)}R away.`, liq === undefined ? [] : [line(m30[0].t, liq, 'Target liquidity', 'accent')], 'liquidity'));
  const tp = liq === undefined ? undefined : rr > 5 ? mk.price + s * 5 * risk : liq - s * mk.tick;
  return { rules, plan: { sl, tp, rr: tp === undefined ? 1 : Math.round(Math.abs(tp - mk.price) / risk * 10) / 10, why: 'Stop beyond the completed entry candle, target the nearest opposing M30 swing, stop to entry at halfway to target.' } };
}

function sweep(mk, side) {
  const long = side === 'long', m5 = mk.tf(5, 120), b = last(m5);
  const sw = E.pivots(m5.slice(0, -1), 3).filter(p => p.type === (long ? 'L' : 'H') && p.i < m5.length - 6);
  const levels = [...keyLevels(mk).filter(l => l.side === (long ? 'low' : 'high')).map(l => ({ ...l, t: mk.m1[mk.start].t })), ...sw.slice(-4).map(p => ({ name: long ? 'Swing low' : 'Swing high', price: p.price, t: m5[p.i].t, i: p.i }))];
  const hit = levels.find(l => (long ? b.l < l.price : b.h > l.price) && !m5.slice((l.i ?? m5.length - 25) + 1, -1).some(x => long ? x.c < l.price : x.c > l.price) && !m5.slice((l.i ?? m5.length - 13) + 1, -1).some(x => long ? x.l < l.price : x.h > l.price));
  const ov = hit ? [line(hit.t, hit.price, hit.name, 'accent'), mark(b.t, 'Sweep')] : [];
  const back = hit && (long ? b.c > hit.price : b.c < hit.price);
  const rules = [
    rule('level', 'This candle ran an untouched, obvious level', hit, hit ? `${hit.name} at ${fx(hit.price)}.` : 'No clear level was taken by this candle.', ov, 'liquidity'),
    rule('back', 'It closed back on the other side of the level', back, hit && !back ? 'It closed beyond the level. That is a break, not a sweep.' : '', ov, 'sweep'),
    rule('body', `The candle closed ${long ? 'up' : 'down'}, rejecting the level`, long ? b.c > b.o && b.c - b.l > (b.h - b.l) * .6 : b.c < b.o && b.h - b.c > (b.h - b.l) * .6, 'The close should be in the rejecting part of the candle.', ov, 'sweep'),
  ];
  const t = E.trend(mk.tf(60, 120), 2);
  rules.push(rule('htf', 'Not fighting a clear 1H trend', t !== (long ? 'down' : 'up'), t === 'range' ? '1H is not trending.' : `1H is in a ${t}trend.`, [], 'trend'));
  const sl = long ? b.l - mk.tick * 2 : b.h + mk.tick * 2;
  return { rules, plan: { sl, rr: 2, why: 'Stop beyond the sweep wick, target twice the risk.' } };
}

function retest(mk, side, kind) {
  const long = side === 'long', dir = long ? 'up' : 'down', m5 = mk.tf(5, 160), b = last(m5), n = m5.length - 1;
  const rules = [trendRule(mk, 15, 2, dir, `The 15m trend is ${long ? 'up' : 'down'}`)];
  let z = null;
  const touches = (k, bot, top) => long ? m5[k].l <= top : m5[k].h >= bot;
  const fresh = (from, bot, top) => { for (let k = from; k < n - 1; k++) if (touches(k, bot, top)) return false; return true; };
  if (kind === 'fvg') {
    const g = E.fvgs(m5).filter(g => g.dir === dir && g.size >= .35 && g.i < n - 3 && g.i > n - 40).reverse().find(g => (touches(n, g.bot, g.top) || touches(n - 1, g.bot, g.top)) && fresh(g.i + 2, g.bot, g.top));
    if (g) z = { bot: g.bot, top: g.top, t: m5[g.i - 1].t, label: 'FVG' };
  } else {
    const o = E.orderBlocks(m5).filter(o => o.dir === dir && o.d < n - 3 && o.d > n - 60).reverse().find(o => (touches(n, o.bot, o.top) || touches(n - 1, o.bot, o.top)) && fresh(o.d + 2, o.bot, o.top));
    if (o) z = { bot: o.bot, top: o.top, t: m5[o.s].t, label: long ? 'Demand OB' : 'Supply OB' };
  }
  const what = kind === 'fvg' ? 'fair value gap' : 'order block';
  const ov = z ? [zone(z.t, z.bot, z.top, z.label, dir)] : [];
  rules.push(rule('zone', `This is the first return to a ${long ? 'bullish' : 'bearish'} ${what}`, z, z ? `Zone ${fx(z.bot)} to ${fx(z.top)}.` : `No fresh ${what} is being tested.`, ov, kind));
  const holds = z && (long ? b.c > z.bot : b.c < z.top), reacts = holds && (long ? b.c > b.o : b.c < b.o);
  rules.push(rule('react', `The zone held and a candle closed ${long ? 'up' : 'down'}`, reacts, !z ? 'No zone to react from.' : !holds ? 'Price closed through the zone: it failed.' : reacts ? 'Reaction candle closed.' : 'Still falling into the zone. Wait for a reaction close.', ov, kind));
  const lows = m5.slice(-3);
  const sl = !z ? (long ? b.l : b.h) : long ? Math.min(z.bot, ...lows.map(x => x.l)) - mk.tick * 2 : Math.max(z.top, ...lows.map(x => x.h)) + mk.tick * 2;
  return { rules, plan: { sl, rr: 2, why: 'Stop beyond the far side of the zone, target twice the risk.' } };
}

const FN = { orb, mslsd, m15: m15model, dtr, sweep, fvg: (mk, s) => retest(mk, s, 'fvg'), ob: (mk, s) => retest(mk, s, 'ob') };

export function analyzeSide(key, mk, side, entryPrice = null) {
  const r = FN[key](mk, side);
  const failed = r.rules.filter(x => !x.pass).length;
  const complete = key !== 'orb' || !!r.plan;
  let plan = null;
  if (r.plan) {
    const entry = entryPrice ?? mk.price, risk = Math.abs(entry - r.plan.sl);
    const right = side === 'long' ? r.plan.sl < entry : r.plan.sl > entry;
    const dir = side === 'long' ? 1 : -1;
    if (right && risk > mk.tick * 3) plan = { ...r.plan, entry, risk, tp: r.plan.tp !== undefined && (r.plan.tp - entry) * dir > 0 ? r.plan.tp : entry + dir * risk * r.plan.rr };
  }
  return { side, rules: r.rules, plan, failed: complete ? failed : 9, valid: complete && failed === 0 && !!plan };
}
// The verdict at this bar. `macro` restricts DTR to the declared direction.
export function analyze(key, mk, macro) {
  const sides = (key === 'dtr' && macro ? [macro] : ['long', 'short']).map(s => analyzeSide(key, mk, s));
  const valid = sides.filter(s => s.valid);
  const best = valid[0] || [...sides].sort((a, b) => a.failed - b.failed)[0];
  return { answer: valid.length === 1 ? valid[0].side : valid.length ? 'either' : 'wait', best, sides };
}
