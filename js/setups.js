// Trade setup rules. Every strategy is a list of checkable rules read from closed candles only,
// at decision bar `cur` of a 1-minute series. The same code builds the scenario bank, grades the
// drills and draws the walkthroughs, so what is taught and what is graded cannot drift apart.
import { aggregate, etMin, tradingDay, dayNum, bucketKey } from './data.js';
import * as E from './engine.js';

export const SETUPS = {
  orb: { name: 'Classic Opening Range Breakout', short: 'ORB', tfs: [1440, 15, 5], tf: 5, minRR: 0.5 },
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
      // the same closed candles are asked for on many decision bars: hand back the same array, so
      // everything computed from it (structure, ATR, zones) is computed once
      const seen = byTf.last || (byTf.last = {});
      if (!seen[key] || seen[key].end !== end) seen[key] = { end, bars: all.slice(Math.max(0, end - count), end) };
      memo[key] = seen[key].bars;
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

// Cached per candle array. Only for arrays from market().tf, which never change after they are made.
const once = fn => { const m = new WeakMap(); return bars => { let v = m.get(bars); if (v === undefined) m.set(bars, v = fn(bars)); return v; }; };
const atrOf = once(b => E.atr(b)), blocksOf = once(E.orderBlocks), sdOf = once(E.sdPatterns);

// overlay helpers in time coordinates; the chart view converts them to bar indexes
const line = (t, price, label, color = 'ink') => ({ kind: 'seg', t, price, label, color });
const zone = (t, bot, top, label, color) => ({ kind: 'box', t, bot, top, label, color });
const mark = (t, label) => ({ kind: 'focus', t, label });
const rule = (id, label, pass, detail = '', ov = [], concept = '') => ({ id, label, pass: !!pass, detail, ov, concept });
const fx = x => x.toFixed(2);

// Direction comes from the SMC engine: the side of the last close through a confirmed swing.
function trendRule(mk, min, count, dir, label, name, concept = 'trend') {
  const bars = mk.tf(min, count), st = E.smc(bars), want = dir === 'up' ? 1 : -1;
  const ov = st.swings.slice(-6).map(x => ({ kind: 'mark', t: bars[x.i].t, pos: x.type === 'H' ? 'above' : 'below', color: 'ink', label: x.label }));
  const ev = last(st.events.filter(e => e.type !== 'sweep'));
  if (ev) ov.push(line(bars[ev.from].t, ev.price, `${name} ${ev.type}`, ev.dir));
  const word = st.bias > 0 ? 'bullish' : st.bias < 0 ? 'bearish' : 'undecided';
  return rule('trend', label, st.bias === want, st.bias ? `${name} is ${word}: ${E.phase(st.streak)} phase.` : `No close through a confirmed ${name} swing yet.`, ov, concept);
}
const events = (bars, sinceT) => E.smc(bars).events.filter(e => bars[e.k].t >= sinceT).map(e => ({ ...e, t: bars[e.k].t, fromT: bars[e.from].t }));
// First trade through each confirmed swing low (long) or high (short): a sweep if that candle closed back.
function sweeps(bars, long, sinceT) {
  const out = [];
  for (const p of E.smc(bars).swings) {
    if (p.type !== (long ? 'L' : 'H')) continue;
    for (let i = p.at + 1; i < bars.length; i++) {
      const b = bars[i]; if (long ? b.l >= p.price : b.h <= p.price) continue;
      if (b.t >= sinceT && (long ? b.c > p.price : b.c < p.price)) out.push({ t: b.t, fromT: bars[p.i].t, price: p.price });
      break;
    }
  }
  return out.sort((a, b) => a.t - b.t);
}
// Confirmed swing levels of one type that price has not traded through since.
const untakenOf = type => once(bars => E.smc(bars).swings.filter(p => {
  if (p.type !== type) return false;
  for (let i = p.i + 1; i < bars.length; i++) if (type === 'H' ? bars[i].h > p.price : bars[i].l < p.price) return false;
  return true;
}));
const untakenH = untakenOf('H'), untakenL = untakenOf('L');
const untaken = (bars, type) => (type === 'H' ? untakenH : untakenL)(bars);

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
// The same zones in time coordinates, so a trade page can draw every one the rule looked at.
const timed = (bars, list) => list.map(z => ({ t: bars[z.s].t, bot: z.bot, top: z.top, label: z.label }));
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

// Regular-session (09:30 to 16:00 ET) closes of the days before this one, for the ORB trend filter.
const rthCache = new WeakMap();
export function priorCloses(m1, cur, n = 20) {
  let days = rthCache.get(m1);
  if (!days) {
    days = [];
    for (const b of m1) { const m = etMin(b.t); if (m < 570 || m >= 960) continue; const d = dayNum(b.t), z = days[days.length - 1]; if (z && z.d === d) z.c = b.c; else days.push({ d, c: b.c }); }
    rthCache.set(m1, days);
  }
  const today = dayNum(m1[cur].t);
  return days.filter(x => x.d < today).slice(-n).map(x => x.c);
}

// ---- strategies ----
// The Classic ORB playbook: trend filter, range-candle color, first 5m close outside by 11:00, 0.5R.
function orb(mk, side) {
  const long = side === 'long', s = long ? 1 : -1, or = mk.range(570, 585), done = mk.min >= 584 && or;
  const rules = [rule('range', 'The 09:30 to 09:45 ET opening range is complete', done, done ? `High ${fx(or.h)}, low ${fx(or.l)}, width ${fx(or.h - or.l)}.` : 'The range is still forming or has not started.', [], 'orb')];
  if (!done) return { rules, plan: null };
  const m1 = mk.m1, t0 = m1[or.a].t, box = zone(t0, or.l, or.h, 'Opening range', 'accent');
  rules[0].ov = [box];
  const closes = priorCloses(m1, mk.cur), enough = closes.length === 20;
  const sma = enough ? closes.reduce((a, b) => a + b, 0) / 20 : 0, y = closes[closes.length - 1];
  const tov = enough ? [line(m1[0].t, sma, '20-day average', 'accent'), line(m1[0].t, y, 'Yesterday close', 'ink')] : [];
  rules.push(rule('trend', `Yesterday closed ${long ? 'above' : 'below'} its 20-day average`, enough && (y - sma) * s > 0, !enough ? 'Not enough history loaded for a 20-day average.' : `Yesterday ${fx(y)}, average ${fx(sma)}: ${y > sma ? 'longs only' : y < sma ? 'shorts only' : 'no trade'} today.`, tov, 'trend'));
  const open = m1[or.a].o, close = m1[or.z].c;
  rules.push(rule('colour', `The 15-minute range candle is ${long ? 'green' : 'red'}`, (close - open) * s > 0, close === open ? 'It opened and closed at the same price: no trade.' : `It is ${close > open ? 'green' : 'red'}: opened ${fx(open)}, closed ${fx(close)}.`, [box], 'orb'));
  const edge = long ? or.h : or.l;
  const after = mk.tf(5, 120).filter(b => b.t >= t0 + 900);
  const firstAny = after.findIndex(b => b.c > or.h || b.c < or.l);
  const mine = firstAny >= 0 && (long ? after[firstAny].c > or.h : after[firstAny].c < or.l);
  const fresh = firstAny >= 0 && firstAny === after.length - 1, inTime = firstAny >= 0 && etMin(after[firstAny].t) + 5 <= 660;
  rules.push(rule('break', 'The first 5m close outside the range is on your side, just now, by 11:00', mine && fresh && inTime,
    firstAny < 0 ? (mk.min + 1 >= 660 ? 'No 5m close outside the range by 11:00. Done for the day.' : 'No 5m candle has closed outside the range yet. A wick does not count.')
      : !mine ? 'The first close outside was on the other side. Done for the day.' : !inTime ? 'The break came after 11:00. Too late.' : !fresh ? `The first close outside was ${after.length - 1 - firstAny} candles ago. Do not enter late.` : 'This candle is the first close outside.',
    [box, ...(firstAny >= 0 ? [mark(after[firstAny].t, 'Break')] : [])], 'orb'));
  const past = Math.abs((fresh && mine ? after[firstAny].c : mk.price) - edge), limit = (or.h - or.l) / 2;
  rules.push(rule('chase', 'It closed no more than half a range past the edge', past <= limit, `${fx(past)} points past the edge. The limit is ${fx(limit)}.`, [box], 'risk'));
  const sl = long ? or.l - mk.tick : or.h + mk.tick;
  return { rules, plan: { sl, rr: 0.5, why: 'Stop one tick beyond the other side of the range. Target half the stop distance (0.5R). Flat at 16:00.' } };
}

function mslsd(mk, side) {
  const long = side === 'long', dir = long ? 'up' : 'down', m15 = mk.tf(15, 300), m5 = mk.tf(5, 300), a15 = last(atrOf(m15));
  const rules = [trendRule(mk, 240, 200, dir, `The 4H structure is ${long ? 'bullish' : 'bearish'}`, '4H')];
  // a 15m order block that was fresh until the current visit
  const visit = mk.now - 90 * 60;
  const zs = blocksOf(m15).filter(z => z.dir === dir && z.broken === null && (z.tapped === null || m15[z.tapped].t >= visit));
  const z = zs.reverse().find(z => { for (let i = mk.cur; i > mk.cur - 90 && i >= 0; i--) { const b = mk.m1[i]; if (b.t <= m15[z.d].t + 1800) break; if (long ? b.l <= z.top : b.h >= z.bot) return true; } return false; });
  const zov = z ? [zone(m15[z.s].t, z.bot, z.top, long ? '15m demand' : '15m supply', dir)] : [];
  rules.push(rule('zone', `Price has returned to an unmitigated 15m ${long ? 'demand' : 'supply'} order block`, z, z ? `Zone ${fx(z.bot)} to ${fx(z.top)}, first visit.` : 'No fresh 15m order block was tapped in the last 90 minutes.', zov, 'ob'));
  // Textbook: internal liquidity must be SWEPT (wick through + close back), not merely broken.
  // A BOS/CHoCH through the swing is a break, not a sweep, and does not pass this rule.
  // Every confirmed 5m swing is internal liquidity until price first trades through it.
  const s = last(sweeps(m5, long, mk.now - 120 * 60));
  rules.push(rule('sweep', `Internal liquidity was swept: a 5m swing ${long ? 'low' : 'high'} was run and reclaimed`, s, s ? `${fx(s.price)} was run and the candle closed back.` : 'No 5m sweep (wick through and close back) in the last two hours. A close through is a break, not a sweep.', s ? [line(s.fromT, s.price, 'Internal liquidity', 'accent')] : [], 'sweep'));
  if (s) rules[rules.length - 1].sweep = { t: s.t, price: s.price };
  const m1 = mk.m1.slice(Math.max(0, mk.cur - 600), mk.cur + 1);
  const ch = last(events(m1, mk.now - 25 * 60).filter(e => e.dir === dir && e.type === 'CHoCH'));
  const sequenced = ch && s && s.t <= ch.t;
  rules.push(rule('choch', `A 1m change of character ${long ? 'up' : 'down'} printed after the sweep`, sequenced, !ch ? 'No 1m CHoCH in your direction in the last 25 minutes. Wait for it.' : !s ? 'A CHoCH before any sweep is the liquidity trap: wait for the sweep first.' : sequenced ? `1m closed beyond ${fx(ch.price)}, after the sweep.` : 'The CHoCH printed before the sweep. Sequence matters: sweep, then turn.', ch ? [line(ch.fromT, ch.price, 'CHoCH', dir), mark(ch.t, 'CHoCH')] : [], 'choch'));
  const o = ch ? originZone(m1, ch.k, long) : null;
  const tap = o ? tapOf(m1, ch.k, o.ob, long) : { pass: false, why: 'There is no 1m zone until the CHoCH prints.' };
  const tov = o ? [zone(m1[o.ob.s].t, o.ob.bot, o.ob.top, '1m OB', dir)] : [];
  rules.push(rule('tap', `Price has returned to the new 1m ${long ? 'demand' : 'supply'} zone and reacted`, tap.pass, tap.why, tov, 'ob'));
  if (o) rules[rules.length - 1].zones = timed(m1, [o.ob, ...o.gaps]);
  const sl = o ? (long ? o.ob.bot - mk.tick * 2 : o.ob.top + mk.tick * 2) : (long ? Math.min(...m1.slice(-30).map(b => b.l)) - mk.tick * 2 : Math.max(...m1.slice(-30).map(b => b.h)) + mk.tick * 2);
  rules.push(rule('asia', 'Not inside the Asian session', !(mk.min >= -240 && mk.min < 0), 'The playbook skips Asian session setups.', [], 'sessions'));
  const risk = Math.abs(mk.price - sl);
  // Target: the previous 15m swing, read as the nearest one ahead that price has not traded through.
  // It must pay 3R or there is no trade, and the order sits on the swing itself (no cap, no multiple).
  const target = untaken(m15, long ? 'H' : 'L').map(p => p.price).filter(p => (long ? p > mk.price : p < mk.price)).sort((a, b) => Math.abs(a - mk.price) - Math.abs(b - mk.price))[0];
  const room = target === undefined ? null : Math.abs(target - mk.price) / risk;
  rules.push(rule('room', 'The nearest untaken 15m swing leaves at least 1:3', room !== null && room >= 3, room === null ? 'There is no untaken 15m swing ahead to aim at.' : `The 15m swing at ${fx(target)} is ${room.toFixed(1)}R away.`, target !== undefined ? [line(m15[0].t, target, 'Target liquidity', 'accent')] : [], 'liquidity'));
  const rr = room === null ? 3 : Math.round(Math.max(3, room) * 10) / 10;
  return { rules, plan: { sl, rr, tp: room !== null && room >= 3 ? target : undefined, why: 'Stop just beyond the 1m zone you enter from, target the nearest untaken 15m swing (at least 3R).', atr: a15 } };
}

function m15model(mk, side) {
  const long = side === 'long', dir = long ? 'up' : 'down', m5 = mk.tf(5, 300), m1 = mk.m1.slice(Math.max(0, mk.cur - 600), mk.cur + 1);
  const rules = [trendRule(mk, 15, 500, dir, `The M15 trend is ${long ? 'up' : 'down'}`, 'M15')];
  rules.push(rule('window', 'Inside the 02:00 to 10:00 ET execution window', mk.min >= 120 && mk.min < 600, '', [], 'sessions'));
  const from = Math.max(0, mk.cur - 45), recent = mk.m1.slice(from, mk.cur + 1);
  let at = 0; for (let i = 1; i < recent.length; i++) if (long ? recent[i].l <= recent[at].l : recent[i].h >= recent[at].h) at = i;
  const ext = long ? recent[at].l : recent[at].h, extT = recent[at].t;
  // a session sweep is the FIRST run of that level, inside the last 45 minutes, with price back on the right side
  const taken = l => { const end = l.from ?? mk.start; for (let i = end; i < from; i++) if (long ? mk.m1[i].l < l.price : mk.m1[i].h > l.price) return true; return false; };
  const swept = keyLevels(mk).filter(l => l.side === (long ? 'low' : 'high')).find(l => (long ? ext < l.price && mk.price > l.price : ext > l.price && mk.price < l.price) && !taken(l));
  const since = mk.now - 45 * 60;
  // Playbook AOI = Strong POI (OB or S&D zone with a BOS and impulse candle) or a session liquidity sweep.
  // A tapped block is Weak / No POI, and an FVG alone is an entry zone, never the POI.
  const ob = blocksOf(m5).filter(z => z.dir === dir && z.broken === null && m5[z.d].t < since && (z.tapped === null || m5[z.tapped].t >= since)).reverse().find(z => ext <= z.top && ext >= z.bot);
  const sd = !ob && sdOf(m5).filter(p => p.demand === long && m5[p.e].t < since).reverse().find(p => {
    if (!(ext <= p.top && ext >= p.bot)) return false;
    const sw = E.swingBefore(m5, long ? 'H' : 'L', p.e + 1); // strong only if the leg out closed through structure
    if (!sw || !m5.slice(p.e + 1, p.e + 7).some(b => (long ? b.c > sw.price : b.c < sw.price))) return false;
    for (let k = p.e + 3; k < m5.length - 9; k++) if (long ? m5[k].l <= p.top : m5[k].h >= p.bot) return false; // visited before = mitigated
    return true;
  });
  const ov = swept ? [line(mk.m1[mk.start].t, swept.price, swept.name, 'accent')] : ob ? [zone(m5[ob.s].t, ob.bot, ob.top, 'Strong POI (M5 OB)', dir)] : sd ? [zone(m5[sd.s].t, sd.bot, sd.top, `Strong POI (S&D ${sd.code})`, dir)] : [];
  rules.push(rule('poi', 'Price reacted from a Strong POI or swept session liquidity', swept || ob || sd, swept ? `${swept.name} was swept and reclaimed.` : ob ? 'First tap of a fresh M5 order block with BOS and impulse: Strong POI.' : sd ? `First return to an S&D ${sd.code} zone: Strong POI.` : 'No Strong POI and no session sweep. A filled gap, a tapped block or a broad cluster is Weak/No POI: leave it.', ov, swept ? 'sweep' : 'ob'));
  if (swept) rules[rules.length - 1].sweep = { t: extT, price: swept.price };
  const ev = last(events(m1, Math.max(mk.now - 25 * 60, extT)).filter(e => e.dir === dir && e.type !== 'sweep'));
  rules.push(rule('trigger', `A 1m CHoCH or BOS ${long ? 'up' : 'down'} has printed from the area`, ev, ev ? `1m ${ev.type} through ${fx(ev.price)}.` : 'No 1m close through structure in your direction since price reached the area.', ev ? [line(ev.fromT, ev.price, ev.type, dir), mark(ev.t, ev.type)] : [], 'bos'));
  const o = ev ? originZone(m1, ev.k, long) : null;
  let tap = { pass: false, why: 'There is no entry zone until the 1m breaks structure.' }, z = null;
  if (o) for (const cand of [...o.gaps.reverse(), o.ob]) { const r = tapOf(m1, ev.k, cand, long); if (!z || r.pass) { z = cand; tap = r; } if (r.pass) break; }
  rules.push(rule('tap', 'Price has pulled back into the 1m order block or gap and reacted', tap.pass, tap.why, z ? [zone(m1[z.s].t, z.bot, z.top, z.label, dir)] : [], 'fvg'));
  if (o) { rules[rules.length - 1].zones = timed(m1, [o.ob, ...o.gaps]); rules[rules.length - 1].used = z && { bot: z.bot, top: z.top }; }
  const sl = o ? (long ? o.extreme - mk.tick * 2 : o.extreme + mk.tick * 2) : (long ? Math.min(...m1.slice(-30).map(b => b.l)) - mk.tick * 2 : Math.max(...m1.slice(-30).map(b => b.h)) + mk.tick * 2);
  const risk = Math.abs(mk.price - sl), m15 = mk.tf(15, 500);
  const ahead = [...untaken(m15, long ? 'H' : 'L').map(p => p.price), ...keyLevels(mk).filter(l => l.side === (long ? 'high' : 'low')).map(l => l.price)]
    .filter(p => (long ? p - mk.price : mk.price - p) >= 3 * risk).sort((a, b) => Math.abs(a - mk.price) - Math.abs(b - mk.price))[0];
  rules.push(rule('room', 'A real liquidity level gives at least 1:3', ahead !== undefined, ahead === undefined ? 'No recent M15 swing or session level sits 3R or more ahead.' : `${fx(ahead)} is ${(Math.abs(ahead - mk.price) / risk).toFixed(1)}R away.`, ahead === undefined ? [] : [line(m15[0].t, ahead, 'Target liquidity', 'accent')], 'liquidity'));
  return { rules, plan: { sl, rr: 3, why: 'Stop beyond the structural swing you entered from, target at least 3R.' } };
}

// The DTR macro is fundamental and cannot be read offline, so drills state one that agrees with
// the higher timeframe delivery: where price has traveled over the last six closed H4 candles.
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
  const rules = [rule('h4', `H4 is delivering or resuming ${dir === 'up' ? 'up' : 'down'} with the macro`, net && now4, !net ? 'H4 has traveled against the macro over the last day: deep retracement, wait.' : !now4 ? 'The latest H4 candles are still retracing. Wait for resumption.' : 'H4 is travelling with the macro and has not broken back.', h1 ? [mark(h1.t, 'H4')] : [], 'dtr')];
  // 2. M30 location: body midpoint of a significant aligned candle that has not been closed through
  const m30 = mk.tf(30, 200), a30 = atrOf(m30), recent = mk.m1.slice(Math.max(0, mk.cur - 90), mk.cur + 1);
  let mid = null;
  for (let i = m30.length - 2; i >= Math.max(1, m30.length - 32); i--) {
    const b = m30[i]; if (!aligned(b) || Math.abs(b.c - b.o) < .8 * a30[i - 1]) continue;
    if (m30.slice(i + 1).some(x => (x.c - b.o) * s < 0)) continue; // closed back through: location failed
    const p = E.midpoint(b), w = .25 * a30[i];
    if (recent.some(x => x.t >= b.t + 1800 && x.l <= p + w && x.h >= p - w)) { mid = { p, t: b.t, w }; break; }
  }
  const midOv = mid ? [mark(mid.t, 'M30'), { kind: 'zone', t: mid.t, bot: mid.p - mid.w, top: mid.p + mid.w, mid: mid.p, label: 'M30 area' }] : [];
  rules.push(rule('mid', 'Price has reached the body midpoint of a significant aligned M30 candle', mid, mid ? `Midpoint ${fx(mid.p)} = (open + close) / 2.` : 'No aligned M30 midpoint has been reached in the last 90 minutes.', midOv, 'midpoint'));
  // 3. M3 displacement: one full directional leg, body extreme to body extreme
  const m3 = mk.tf(3, 90), a3 = atrOf(m3), n = m3.length - 1;
  // Only a leg that still matters is shown: in your direction, recent, and price has not already run a
  // full leg beyond it. Among those, one that launched from the M30 area wins.
  const legs = [];
  for (let i = n - 1; i >= Math.max(3, n - 20); i--) if (aligned(m3[i]) && Math.abs(m3[i].c - m3[i].o) >= 1.3 * a3[i - 1]) {
    const g = E.legAt(m3, i, a3[i - 1], n - 1);
    if (g.size < 2 * a3[i - 1] || (mk.price - g.c) * s > g.size) continue;
    legs.push({ ...g, atr: a3[i - 1] });
  }
  const launched = g => mid && m3.slice(Math.max(0, g.s - 8), g.e + 1).some(b => long ? b.l <= mid.p + mid.w : b.h >= mid.p - mid.w);
  const d = legs.find(launched) || legs[0] || null;
  const fromArea = d && launched(d);
  const leg3 = d ? { t0: m3[d.s].t, t1: m3[d.e].t, o: d.o, c: d.c } : null;
  const dov = d ? [zone(m3[d.s].t, Math.min(d.o, d.c), Math.max(d.o, d.c), 'Displacement', 'accent'), line(m3[d.s].t, d.o, '1.00 (leg start)'), line(m3[d.s].t, d.level, 'M3 0.50', 'accent'), line(m3[d.s].t, d.c, '0.00 (leg end)')] : [];
  rules.push(rule('disp', `An M3 displacement ${dir} has launched from the M30 area`, d && fromArea, !d ? 'No strong leg in the macro direction that still matters to current price: wait.' : !fromArea ? 'There is a strong leg, but it did not start from your M30 location.' : `Body leg ${fx(d.o)} to ${fx(d.c)}.`, dov, 'displacement'));
  rules[rules.length - 1].leg = leg3;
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
  const liq = E.swings(m30).filter(p => p.type === (long ? 'H' : 'L')).map(p => p.price).filter(p => (p - mk.price) * s >= risk).sort((a, b) => Math.abs(a - mk.price) - Math.abs(b - mk.price))[0];
  const rr = liq === undefined ? 0 : Math.abs(liq - mk.price) / risk;
  rules.push(rule('room', 'Opposing M30 liquidity leaves real room to target', liq !== undefined, liq === undefined ? 'No opposing M30 swing is at least 1R ahead. Limited room: reassess.' : `The M30 swing at ${fx(liq)} is ${rr.toFixed(1)}R away.`, liq === undefined ? [] : [line(m30[0].t, liq, 'Target liquidity', 'accent')], 'liquidity'));
  const tp = liq === undefined ? undefined : rr > 5 ? mk.price + s * 5 * risk : liq - s * mk.tick;
  return { rules, plan: { sl, tp, rr: tp === undefined ? 1 : Math.round(Math.abs(tp - mk.price) / risk * 10) / 10, why: 'Stop beyond the completed entry candle, target the nearest opposing M30 swing, stop to entry at halfway to target.' } };
}

function sweep(mk, side) {
  const long = side === 'long', m5 = mk.tf(5, 120), b = last(m5);
  const sw = E.swings(m5.slice(0, -1)).filter(p => p.type === (long ? 'L' : 'H') && p.i < m5.length - 6);
  const levels = [...keyLevels(mk).filter(l => l.side === (long ? 'low' : 'high')).map(l => ({ ...l, t: mk.m1[mk.start].t })), ...sw.slice(-4).map(p => ({ name: long ? 'Swing low' : 'Swing high', price: p.price, t: m5[p.i].t, i: p.i }))];
  const hit = levels.find(l => (long ? b.l < l.price : b.h > l.price) && !m5.slice((l.i ?? m5.length - 25) + 1, -1).some(x => long ? x.c < l.price : x.c > l.price) && !m5.slice((l.i ?? m5.length - 13) + 1, -1).some(x => long ? x.l < l.price : x.h > l.price));
  const ov = hit ? [line(hit.t, hit.price, hit.name, 'accent'), mark(b.t, 'Sweep')] : [];
  const back = hit && (long ? b.c > hit.price : b.c < hit.price);
  const rules = [
    rule('level', 'This candle ran an untouched, obvious level', hit, hit ? `${hit.name} at ${fx(hit.price)}.` : 'No clear level was taken by this candle.', ov, 'liquidity'),
    rule('back', 'It closed back on the other side of the level', back, hit && !back ? 'It closed beyond the level. That is a break, not a sweep.' : '', ov, 'sweep'),
    rule('body', `The candle closed ${long ? 'up' : 'down'}, rejecting the level`, long ? b.c > b.o && b.c - b.l > (b.h - b.l) * .6 : b.c < b.o && b.h - b.c > (b.h - b.l) * .6, 'The close should be in the rejecting part of the candle.', ov, 'sweep'),
  ];
  const t = E.trend(mk.tf(60, 200));
  rules.push(rule('htf', 'Not fighting a clear 1H trend', t !== (long ? 'down' : 'up'), t === 'range' ? '1H is not trending.' : `1H is in a ${t}trend.`, [], 'trend'));
  const sl = long ? b.l - mk.tick * 2 : b.h + mk.tick * 2;
  return { rules, plan: { sl, rr: 2, why: 'Stop beyond the sweep wick, target twice the risk.' } };
}

function retest(mk, side, kind) {
  const long = side === 'long', dir = long ? 'up' : 'down', m5 = mk.tf(5, 160), b = last(m5), n = m5.length - 1;
  const rules = [trendRule(mk, 15, 300, dir, `The 15m trend is ${long ? 'up' : 'down'}`, '15m')];
  let z = null;
  const touches = (k, bot, top) => long ? m5[k].l <= top : m5[k].h >= bot;
  const fresh = (from, bot, top) => { for (let k = from; k < n - 1; k++) if (touches(k, bot, top)) return false; return true; };
  if (kind === 'fvg') {
    const g = E.fvgs(m5).filter(g => g.dir === dir && g.size >= .35 && g.i < n - 3 && g.i > n - 40).reverse().find(g => (touches(n, g.bot, g.top) || touches(n - 1, g.bot, g.top)) && fresh(g.i + 2, g.bot, g.top));
    if (g) z = { bot: g.bot, top: g.top, t: m5[g.i - 1].t, label: 'FVG' };
  } else {
    const o = blocksOf(m5).filter(o => o.dir === dir && o.d < n - 3 && o.d > n - 60).reverse().find(o => (touches(n, o.bot, o.top) || touches(n - 1, o.bot, o.top)) && fresh(o.d + 2, o.bot, o.top));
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
  const complete = key !== 'orb' || (!!r.plan && priorCloses(mk.m1, mk.cur).length === 20);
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
