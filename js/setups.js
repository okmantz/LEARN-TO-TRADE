// Trade setup rules. Every strategy is a list of checkable rules read from closed candles only,
// at decision bar `cur` of a 1-minute series. The same code builds the scenario bank, grades the
// drills and draws the walkthroughs, so what is taught and what is graded cannot drift apart.
import { aggregate, etMin, tradingDay, dayNum, bucketKey } from './data.js';
import * as E from './engine.js';
import { createDTR, bigCandle, RULES as DTR } from './dtr.js';

export const SETUPS = {
  orb: { name: 'Classic Opening Range Breakout', short: 'ORB', tfs: [1440, 15, 5], tf: 5, minRR: 0.5 },
  mslsd: { name: 'MS-LSD', short: 'MS-LSD', tfs: [240, 15, 5, 1], tf: 1, minRR: 1 },
  m15: { name: 'M15 Pro Trend', short: 'M15 Pro Trend', tfs: [15, 5, 1], tf: 1, minRR: 1 },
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
const atrOf = once(b => E.atr(b)), blocksOf = once(E.orderBlocks), smcBlocksOf = once(E.smcBlocks), rangeOf = once(E.dealingRange), sdOf = once(E.sdPatterns);

// overlay helpers in time coordinates; the chart view converts them to bar indexes
const line = (t, price, label, color = 'ink') => ({ kind: 'seg', t, price, label, color });
const zone = (t, bot, top, label, color) => ({ kind: 'box', t, bot, top, label, color });
const mark = (t, label) => ({ kind: 'focus', t, label });
const rule = (id, label, pass, detail = '', ov = [], concept = '') => ({ id, label, pass: !!pass, detail, ov, concept });
const fx = x => x.toFixed(2);

// Direction is the major (protected swing) structure, the same read MS-LSD and M15 Pro Trend use.
function trendRule(mk, min, count, dir, label, name, concept = 'trend') {
  const bars = mk.tf(min, count), st = E.major(bars), want = dir === 'up' ? 1 : -1;
  const ov = E.smc(bars).swings.slice(-6).map(x => ({ kind: 'mark', t: bars[x.i].t, pos: x.type === 'H' ? 'above' : 'below', color: 'ink', label: x.label }));
  const ev = last(st.events);
  if (ev) ov.push(line(bars[ev.from].t, ev.price, `${name} ${ev.type}`, ev.dir));
  if (st.protected) ov.push(line(bars[st.protected.i].t, st.protected.price, st.bias > 0 ? 'Protected low' : 'Protected high', 'ink'));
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
    if (long ? bars[i].c < z.bot : bars[i].c > z.top) return { pass: false, code: 'failed', why: 'Price closed through the zone. It failed.' };
    if (long ? bars[i].l <= z.top : bars[i].h >= z.bot) touched = i;
  }
  if (touched < 0) return { pass: false, code: 'away', why: 'Price has not pulled back into the zone yet. Do not chase the break.' };
  if (touched < n - 2) return { pass: false, code: 'gone', why: 'The tap was several candles ago. That entry has gone.' };
  const turned = long ? b.c > b.o && b.c > z.bot : b.c < b.o && b.c < z.top;
  return turned ? { pass: true, code: 'ok', why: 'Price tapped the zone and the candle closed back your way.' } : { pass: false, code: 'noreact', why: 'Price is in the zone, but no reaction candle has closed yet.' };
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

// ---- Major structure (engine.major): what sets the direction for MS-LSD and M15 Pro Trend ----
const majorEvents = (bars, name, n = 3) => E.major(bars).events.slice(-n).map(e => ({ ...line(bars[e.from].t, e.price, `${name} ${e.type}`, e.dir), t2: bars[e.k].t }));
function majorOverlay(bars, name) {
  const st = E.major(bars), ov = majorEvents(bars, name);
  // draw the confirmed swings the bias is read from, so the chart shows what gates the trade
  for (const x of E.smc(bars).swings.slice(-8)) ov.push({ kind: 'mark', t: bars[x.i].t, pos: x.type === 'H' ? 'above' : 'below', color: 'ink', label: x.label });
  if (st.protected) ov.push(line(bars[st.protected.i].t, st.protected.price, st.bias > 0 ? `${name} protected low` : `${name} protected high`, 'ink'));
  if (st.level) ov.push(line(bars[st.level.i].t, st.level.price, st.bias > 0 ? `${name} level to break (BOS)` : `${name} level to break (BOS)`, 'accent'));
  return ov;
}
const word = b => (b > 0 ? 'bullish' : b < 0 ? 'bearish' : 'undecided');

function mslsd(mk, side) {
  const long = side === 'long', dir = long ? 'up' : 'down', m15 = mk.tf(15, 500), m5 = mk.tf(5, 300), a15 = last(atrOf(m15));
  // 4H major structure picks the side; a 15m change of character against it stands the trade down
  const h4 = mk.tf(240, 200), st4 = E.major(h4), st15 = E.major(m15), want = long ? 1 : -1;
  const rules = [rule('trend', `The 4H structure is ${long ? 'bullish' : 'bearish'} and the 15m has not changed character against it`, st4.bias === want && st15.bias === want,
    st4.bias !== want ? `4H major structure is ${word(st4.bias)}.` : st15.bias !== want ? `4H is ${word(st4.bias)}, but the 15m closed through its protected ${long ? 'low' : 'high'}: change of character. No ${long ? 'buys' : 'sells'}.` : `4H and 15m major structure are ${word(want)}.`,
    [...majorOverlay(h4, '4H'), ...majorOverlay(m15, '15m')], 'trend')];
  // a 15m order block that was fresh until the current visit
  const visit = mk.now - 90 * 60;
  // discount for buys, premium for sells: the block has to sit on the right half of the 15m dealing range
  const dr = rangeOf(m15), priced = z => dr && (long ? z.bot <= dr.mid : z.top >= dr.mid);
  const zs = smcBlocksOf(m15).filter(z => z.dir === dir && z.broken === null && priced(z) && (z.tapped === null || m15[z.tapped].t >= visit));
  const z = zs.reverse().find(z => { for (let i = mk.cur; i > mk.cur - 90 && i >= 0; i--) { const b = mk.m1[i]; if (b.t <= m15[z.d].t + 1800) break; if (long ? b.l <= z.top : b.h >= z.bot) return true; } return false; });
  const zov = z ? [zone(m15[z.s].t, z.bot, z.top, long ? '15m demand' : '15m supply', dir)] : [];
  rules.push(rule('zone', `Price has returned to an unmitigated 15m ${long ? 'demand' : 'supply'} order block in ${long ? 'discount' : 'premium'}`, z, z ? `Zone ${fx(z.bot)} to ${fx(z.top)}, first visit.` : `No fresh 15m order block in ${long ? 'discount' : 'premium'} was tapped in the last 90 minutes.`, zov, 'ob'));
  // Textbook: internal liquidity must be SWEPT (wick through + close back), not merely broken.
  // A BOS/CHoCH through the swing is a break, not a sweep, and does not pass this rule.
  // Every confirmed 5m swing is internal liquidity until price first trades through it.
  // The sweep must be on the approach into this zone, not anywhere on the chart: its level sits
  // at or just beyond the zone edge price is arriving from (app default proximity, playbook is silent).
  const nearZone = x => !z || (long ? x.price <= z.top + .5 * a15 && x.price >= z.bot - a15 : x.price >= z.bot - .5 * a15 && x.price <= z.top + a15);
  const s = last(sweeps(m5, long, mk.now - 120 * 60).filter(nearZone));
  rules.push(rule('sweep', `Internal liquidity was swept on the way into the zone: a 5m swing ${long ? 'low' : 'high'} was run and reclaimed`, s, s ? `${fx(s.price)} was run and the candle closed back.` : 'No 5m sweep (wick through and close back) into this zone in the last two hours. A close through is a break, not a sweep.', s ? [line(s.fromT, s.price, 'Internal liquidity', 'accent')] : [], 'sweep'));
  if (s) rules[rules.length - 1].sweep = { t: s.t, price: s.price };
  const m1 = mk.m1.slice(Math.max(0, mk.cur - 600), mk.cur + 1);
  const evs = events(m1, mk.now - 25 * 60).filter(e => e.type !== 'sweep');
  const latestEv = last(evs);
  const ch = last(evs.filter(e => e.dir === dir && e.type === 'CHoCH'));
  // A later opposite CHoCH/BOS cancels an earlier trigger: never long into a fresh bearish CHoCH.
  const vetoed = latestEv && latestEv.dir !== dir;
  const sequenced = ch && s && s.t + 300 <= ch.t && !vetoed;
  rules.push(rule('choch', `A 1m change of character ${long ? 'up' : 'down'} printed after the sweep`, sequenced, vetoed ? `The latest 1m structure event is a ${latestEv.type} ${latestEv.dir}: that stands this ${long ? 'long' : 'short'} down.` : !ch ? 'No 1m CHoCH in your direction in the last 25 minutes. Wait for it.' : !s ? 'A CHoCH before any sweep is the liquidity trap: wait for the sweep first.' : sequenced ? `1m closed beyond ${fx(ch.price)}, after the sweep closed back.` : 'The CHoCH printed before the sweep candle closed. Sequence matters: sweep, then turn.', ch ? [line(ch.fromT, ch.price, 'CHoCH', dir), mark(ch.t, 'CHoCH')] : [], 'choch'));
  const o = ch ? originZone(m1, ch.k, long) : null;
  const tap = o ? tapOf(m1, ch.k, o.ob, long) : { pass: false, why: 'There is no 1m zone until the CHoCH prints.' };
  const tov = o ? [zone(m1[o.ob.s].t, o.ob.bot, o.ob.top, '1m OB', dir)] : [];
  const gapped = !!o && o.gaps.length > 0; // displacement, not a drift through the level
  rules.push(rule('tap', `The turn left a gap, and price has returned to the new 1m ${long ? 'demand' : 'supply'} zone and reacted`, tap.pass && gapped, o && !gapped ? 'The 1m break left no fair value gap: no displacement behind it.' : tap.why, tov, 'ob'));
  if (o) rules[rules.length - 1].zones = timed(m1, [o.ob, ...o.gaps]);
  rules[rules.length - 1].code = !o ? 'nozone' : !gapped ? 'nogap' : tap.code;
  const sl = o ? o.extreme - (long ? 1 : -1) * mk.tick * 2 : (long ? Math.min(...m1.slice(-30).map(b => b.l)) - mk.tick * 2 : Math.max(...m1.slice(-30).map(b => b.h)) + mk.tick * 2);
  rules.push(rule('asia', 'Not inside the Asian session', !(mk.min >= -240 && mk.min < 0), 'The playbook skips Asian session setups.', [], 'sessions'));
  const risk = Math.abs(mk.price - sl);
  // Target: structure decides. The nearest untaken 15m swing ahead, one tick in front of it. 1:3 is the aim,
  // 1:1 or 1:2 is taken when that is where the structure is. Under 1:1 there is no trade.
  const target = untaken(m15, long ? 'H' : 'L').map(p => p.price).filter(p => (long ? p > mk.price : p < mk.price)).sort((a, b) => Math.abs(a - mk.price) - Math.abs(b - mk.price))[0];
  const goal = target === undefined ? undefined : target - want * mk.tick, noise = risk < 1.5 * last(E.atr(m1.slice(-60)));
  const room = goal === undefined ? null : (goal - mk.price) * want / risk;
  rules.push(rule('room', 'The stop is outside 1m noise and the nearest untaken 15m swing pays at least 1:1', room !== null && room >= 1 && !noise, room === null ? 'There is no untaken 15m swing ahead to aim at.' : noise ? 'The stop is tighter than 1.5 one-minute ATRs: noise would take it.' : `The 15m swing at ${fx(target)} is ${room.toFixed(1)}R away.`, target !== undefined ? [line(m15[0].t, target, 'Target liquidity', 'accent')] : [], 'liquidity'));
  const ok = room !== null && room >= 1;
  return { rules, plan: { sl, rr: ok ? Math.round(room * 10) / 10 : 3, tp: ok ? goal : undefined, why: 'Stop just past the swing that made the 1m turn, target the nearest untaken 15m swing (1:3 is the aim, 1:1 the floor).', atr: a15 } };
}

function m15model(mk, side) {
  const long = side === 'long', dir = long ? 'up' : 'down', s = long ? 1 : -1;
  const m15 = mk.tf(15, 500), m5 = mk.tf(5, 300), m1 = mk.m1.slice(Math.max(0, mk.cur - 600), mk.cur + 1);
  // 1. Bias: M15 pro trend only. A change of character flips it.
  const st = E.major(m15);
  const rules = [rule('trend', `The M15 trend is ${long ? 'up' : 'down'}`, st.bias === s, st.bias ? `M15 is ${word(st.bias)}: ${E.phase(st.streak)} phase.` : 'No close through a confirmed M15 swing yet.', majorOverlay(m15, 'M15'), 'trend')];
  rules.push(rule('window', 'Inside the 02:00 to 10:00 ET execution window', mk.min >= 120 && mk.min < 600, '', [], 'sessions'));
  // 2. One of the playbook's session setups
  const found = sessionSetup(mk, long, m5);
  rules.push(rule('poi', 'A playbook session setup is in play (session sweep, or NY return to a London POI)', found, found ? found.why : 'No Asia, Frankfurt or London level was run and reclaimed, and no London POI is being tested.', found ? found.ov : [], found && found.sweep ? 'sweep' : 'ob'));
  if (found?.sweep) rules[rules.length - 1].sweep = found.sweep;
  // 3. M1 CHoCH or BOS back with M15
  const since = found ? found.at : mk.now - 25 * 60;
  const evs = events(m1, Math.max(mk.now - 25 * 60, since)).filter(e => e.type !== 'sweep');
  const latestEv = last(evs), vetoed = latestEv && latestEv.dir !== dir;
  const ev = vetoed ? null : last(evs.filter(e => e.dir === dir));
  rules.push(rule('trigger', `A 1m CHoCH or BOS ${long ? 'up' : 'down'} has printed from the area, with no opposite break after it`, ev, vetoed ? `The latest 1m structure event is a ${latestEv.type} ${latestEv.dir}: that stands this ${long ? 'long' : 'short'} down.` : ev ? `1m ${ev.type} through ${fx(ev.price)}.` : 'No 1m close through structure in your direction since price reached the area.', ev ? [line(ev.fromT, ev.price, ev.type, dir), mark(ev.t, ev.type)] : [], 'bos'));
  // 4. M1 order block or gap
  const o = ev ? originZone(m1, ev.k, long) : null;
  let tap = { pass: false, why: 'There is no entry zone until the 1m breaks structure.' }, z = null;
  if (o) for (const cand of [...o.gaps.reverse(), o.ob]) { const r = tapOf(m1, ev.k, cand, long); if (!z || r.pass) { z = cand; tap = r; } if (r.pass) break; }
  const gapped = !!o && o.gaps.length > 0, dr = rangeOf(m15), priced = !!z && !!dr && (long ? z.bot <= dr.mid : z.top >= dr.mid);
  rules.push(rule('tap', `Displacement left a gap, and price reacted from the 1m order block or gap in ${long ? 'discount' : 'premium'}`, tap.pass && gapped && priced, o && !gapped ? 'The 1m break left no fair value gap: no displacement behind it.' : o && !priced ? `The entry zone is not in ${long ? 'discount' : 'premium'} of the M15 range. Do not chase.` : tap.why, z ? [zone(m1[z.s].t, z.bot, z.top, z.label, dir)] : [], 'fvg'));
  if (o) { rules[rules.length - 1].zones = timed(m1, [o.ob, ...o.gaps]); rules[rules.length - 1].used = z && { bot: z.bot, top: z.top }; }
  rules[rules.length - 1].code = !o ? 'nozone' : !gapped ? 'nogap' : !priced ? 'price' : tap.code;
  const sl = o ? (long ? o.extreme - mk.tick * 2 : o.extreme + mk.tick * 2) : (long ? Math.min(...m1.slice(-30).map(b => b.l)) - mk.tick * 2 : Math.max(...m1.slice(-30).map(b => b.h)) + mk.tick * 2);
  const risk = Math.abs(mk.price - sl);
  // Target is the NEAREST untaken opposing liquidity: M15 swing or session level. 1:3 is the aim; 1:1 or 1:2
  // is taken when that is where the structure is. Under 1:1 there is no trade.
  const ahead = [...untaken(m15, long ? 'H' : 'L').map(p => p.price), ...keyLevels(mk).filter(l => l.side === (long ? 'high' : 'low')).map(l => l.price)]
    .filter(p => (p - mk.price) * s > 0).sort((a, b) => Math.abs(a - mk.price) - Math.abs(b - mk.price))[0];
  const goal = ahead === undefined ? undefined : ahead - s * mk.tick, noise = risk < 1.5 * last(E.atr(m1.slice(-60)));
  const roomR = goal === undefined ? null : (goal - mk.price) * s / risk;
  rules.push(rule('room', 'The stop is outside 1m noise and the nearest untaken liquidity pays at least 1:1', roomR !== null && roomR >= 1 && !noise, ahead === undefined ? 'No untaken M15 swing or session level ahead to aim at.' : noise ? 'The stop is tighter than 1.5 one-minute ATRs: noise would take it.' : `Nearest liquidity ${fx(ahead)} is ${roomR.toFixed(1)}R away${roomR < 1 ? ': under 1:1, pass' : ''}.`, ahead === undefined ? [] : [line(m15[0].t, ahead, 'Target liquidity', 'accent')], 'liquidity'));
  const ok = roomR !== null && roomR >= 1;
  return { rules, setup: found?.name, plan: { sl, tp: ok ? goal : undefined, rr: ok ? Math.round(roomR * 10) / 10 : 3, why: 'Stop beyond the structural swing you entered from, target the nearest untaken liquidity (1:3 is the aim, 1:1 the floor).' } };
}

// The named setups of the M15 playbook. Windows in ET: Asia 20:00-00:00, Frankfurt 02:00-03:00,
// London 03:00-05:00, lull 05:00-07:00, New York 07:00-10:00.
function sessionSetup(mk, long, m5) {
  const t = mk.min, side = long ? 'l' : 'h';
  if (t < 120 || t >= 600) return null;
  const bars = r => (r ? mk.m1.slice(r.a, r.z + 1) : []);
  // the first run of a level between two clock times: when it happened, and whether price is back inside
  const run = (price, from, to) => {
    for (let i = mk.start; i <= mk.cur; i++) {
      const m = pt(mk.m1[i].t); if (m < from) continue;
      if (long ? mk.m1[i].l < price : mk.m1[i].h > price) return m < to && (mk.price - price) * (long ? 1 : -1) > 0 ? i : null;
    }
    return null;
  };
  const sweepOf = (name, range, from, to, level) => {
    if (!range) return null;
    const price = range[side], i = run(price, from, to);
    if (i === null) return null;
    let at = i; for (let k = i + 1; k <= mk.cur; k++) if (long ? mk.m1[k].l <= mk.m1[at].l : mk.m1[k].h >= mk.m1[at].h) at = k;
    if (mk.cur - at > 45) return null;
    const ext = long ? mk.m1[at].l : mk.m1[at].h;
    return { name, why: `${name}: the ${level} at ${fx(price)} was run and reclaimed.`, ov: [line(bars(range)[0].t, price, level, 'accent')], sweep: { t: mk.m1[at].t, price }, at: mk.m1[at].t, ext };
  };
  const asia = mk.range(-240, 0), frank = mk.range(120, 180), london = mk.range(120, 300);
  const L = long ? 'low' : 'high';
  if (t < 180) return sweepOf('LDN sweep Asia', asia, 120, 180, `Asia ${L}`);
  if (t < 300) {
    // Asia taken during the Frankfurt hour, London continues
    const early = asia && run(asia[side], 0, 180);
    if (early !== null && asia) { const r = sweepOf('Frank sweep Asia, LDN continuation', asia, 120, 180, `Asia ${L}`); if (r) return r; }
    return sweepOf('LDN sweep Asia', asia, 180, 300, `Asia ${L}`) || sweepOf('Frank sweep LDN continuation', frank, 180, 300, `Frankfurt ${L}`);
  }
  // did London travel with the trend? names the lull and New York variants
  const ld = bars(london), withTrend = ld.length && (ld[ld.length - 1].c - ld[0].o) * (long ? 1 : -1) > 0;
  if (t < 420) return sweepOf(`Lull sweep LDN, NY ${withTrend ? 'continuation' : 'reversal'}`, london, 300, 420, `London ${L}`);
  const swept = sweepOf('NY sweep LDN', london, 420, 600, `London ${L}`) || sweepOf('NY sweep Asia', asia, 420, 600, `Asia ${L}`);
  if (swept) return swept;
  // NY continuation from a London POI: a strong M5 order block left by London, first tapped in New York
  if (!london) return null;
  const dir = long ? 'up' : 'down', from = mk.m1[london.a].t, to = mk.m1[london.z].t;
  const ob = blocksOf(m5).filter(z => z.dir === dir && z.broken === null && m5[z.d].t >= from && m5[z.d].t <= to && z.tapped !== null && pt(m5[z.tapped].t) >= 420 && mk.now - m5[z.tapped].t <= 45 * 60).pop();
  if (!ob) return null;
  return { name: 'NY continuation from LDN POI', why: 'NY continuation from LDN POI: New York returned to a London order block that broke structure.', ov: [zone(m5[ob.s].t, ob.bot, ob.top, 'London POI', dir)], at: m5[ob.tapped].t };
}

// ---- DTR location: the body midpoint of a big M30 candle, waiting for price to come back ----
// "Significant" is judged against the candles around it: mostly body, and well above the usual body of
// the last several days (the same test the DTR machine uses). The level stays on the chart for up to
// DTR_AGE M30 candles (a few trading days) until price returns to it or an M30 candle closes back through
// the whole candle.
const DTR_AGE = DTR.maxAge;
export const bigCandles = once(bars => {
  const a = E.atr(bars), out = [], body = b => Math.abs(b.c - b.o);
  let sum = 0;
  for (let i = 0; i < bars.length; i++) {
    const b = bars[i], n = Math.min(i, 200);
    const usual = n ? sum / n : 0;
    // A zone candle must be a BIG displacement candle, judged against its neighbours (thresholds
    // live in dtr.js, measured from marked-up charts). A pair of
    // moderate candles does not qualify either candle: tiny moves do not create DTR zones.
    const big = bigCandle(DTR, b, i, usual);
    if (big) {
      const s = b.c > b.o ? 1 : -1, z = { i, s, t: b.t, o: b.o, c: b.c, size: body(b), mid: E.midpoint(b), w: Math.max(.1 * body(b), .2 * a[i]), left: null, touch: null, touches: [], dead: null };
      let away = false;
      for (let k = i + 1; k < bars.length; k++) {
        const x = bars[k];
        if ((x.c - z.o) * s < 0) { z.dead = k; break; }
        // Price has to be away from the midpoint (closing in the far quarter of the candle) before
        // a return means anything. (The old gate demanded another full body beyond the midpoint,
        // which permanently disabled exactly the climax displacement candles Owen marks: price
        // ranges or reverses after them and may never close beyond their close.)
        if (z.left === null && (x.c - z.mid) * s >= .25 * z.size) { z.left = k; away = true; }
        if (z.left === null) continue;
        // A return is price actually AT the midpoint band: the candle's range must intersect
        // [mid-w, mid+w]. The old test was one-sided, so plunging far THROUGH the midpoint (or
        // rallying far above it) counted as a touch and fired trades nowhere near the level.
        const atBand = x.l <= z.mid + z.w && x.h >= z.mid - z.w;
        if (away && k - i >= 2 && atBand) { z.touches.push(k); if (z.touch === null) z.touch = k; away = false; }
        // Re-arm only after price leaves the area again, so a later return (days/weeks later is
        // fine: the textbook sets no expiry) can be traded; one touch does not consume the zone.
        if (!away && (x.c - z.mid) * s >= .5 * z.size) away = true;
      }
      out.push(z);
    }
    sum += body(b); if (i >= 200) sum -= body(bars[i - 200]);
  }
  return out;
});
// The DTR machine (dtr.js) replayed over a 1m series once, remembering what was in play after each
// candle. It only ever reads closed candles, so the state at `cur` is the same with or without the
// candles that follow.
const replays = new WeakMap();
function dtrAt(mk) {
  let states = replays.get(mk.m1);
  if (!states) {
    const M = createDTR(mk.tick); states = new Map();
    for (let i = 0; i < mk.m1.length; i++) {
      M.push(mk.m1[i]);
      // drills decide on 3-minute closes, so only those are kept
      if (etMin(mk.m1[i].t) % 3 === 2) { const w = M.watch(); if (w.length) states.set(i, w); }
    }
    replays.set(mk.m1, states);
  }
  for (let i = mk.cur; i >= 0 && i > mk.cur - 3; i--) if (etMin(mk.m1[i].t) % 3 === 2) return states.get(i) || [];
  return [];
}
// The zone in play for one side: a confirmed order first, then a touched leg, a ready leg, the biggest candle.
export function dtrZone(mk, side) {
  const s = side === 'long' ? 1 : -1, rank = x => (x.order ? 3 : x.touched ? 2 : x.leg ? 1 : 0);
  return dtrAt(mk).filter(x => x.side === s).sort((a, b) => rank(b) - rank(a) || b.size - a.size)[0] || null;
}

// The macro is fundamental and cannot be read offline. Drills state one: the side with a confirmed
// entry, otherwise the side the daily trend does not oppose.
export function macroOf(mk) {
  const l = dtrZone(mk, 'long'), s = dtrZone(mk, 'short');
  if (!l && !s) return null;
  if (!s) return 'long';
  if (!l) return 'short';
  const score = x => (x.order ? 4 : 0) + x.macro * 2 + (x.h4 > 0 ? 1 : 0);
  if (score(l) !== score(s)) return score(l) > score(s) ? 'long' : 'short';
  return l.size >= s.size ? 'long' : 'short';
}

const PHASE = { delivering: 'H4 is actively delivering your way.', resuming: 'H4 shows a supporting candle after a pullback: potential resumption.', retracing: 'H4 is retracing against the trade. Allowed, but note it.', unclear: 'H4 phase is not clear.' };
function dtr(mk, side) {
  const long = side === 'long', dir = long ? 'up' : 'down', z = dtrZone(mk, side), leg = z?.leg, o = z?.order;
  const h4 = mk.tf(240, 40);
  const rules = [
    rule('macro', 'The side is the side of the zone candle', z, !z ? 'No location is in play yet.' : `A ${long ? 'bullish' : 'bearish'} M30 candle made this zone, so only ${long ? 'buys' : 'sells'}. ${z.macro > 0 ? 'The daily trend agrees.' : z.macro < 0 ? 'The daily trend points the other way: check your own macro read.' : 'The daily trend is flat.'}`, [], 'macro'),
    rule('h4', 'The H4 phase is read', z, z ? PHASE[z.phase] : 'No M30 location is in play, so there is no trade to time.', h4.length ? [mark(last(h4).t, 'H4')] : [], 'dtr'),
  ];
  const midOv = z ? [mark(z.t, 'M30'), line(z.t, z.mid, 'M30 midpoint', 'accent')] : [];
  rules.push(rule('mid', 'Price has come back to the body midpoint of a big M30 candle', z, z ? `Midpoint ${fx(z.mid)} of a ${fx(Math.abs(z.c - z.o))} point M30 ${long ? 'bullish' : 'bearish'} candle, ${Math.max(1, Math.round((mk.now - z.t) / 3600))} hours ago.` : 'No big M30 candle midpoint is being revisited.', midOv, 'midpoint'));
  const level = leg ? (leg.o + leg.c) / 2 : null;
  const dov = leg ? [zone(leg.t0, Math.min(leg.o, leg.c), Math.max(leg.o, leg.c), 'Displacement', 'accent'), line(leg.t0, leg.o, '1.00 (leg start)'), line(leg.t0, level, 'M3 0.50', 'accent'), line(leg.t0, leg.c, '0.00 (leg end)')] : [];
  rules.push(rule('disp', `An M3 displacement ${dir} has left the M30 midpoint`, leg, !z ? 'Wait for price to reach an M30 location first.' : !leg ? 'Price is at the level but no clean, strong M3 leg has left it yet.' : `Body leg ${fx(leg.o)} to ${fx(leg.c)}.`, dov, 'displacement'));
  rules[rules.length - 1].leg = leg ? { ...leg } : null;
  rules.push(rule('retrace', 'A completed M3 candle shows the 0.50 holding', o, !leg ? 'Nothing to measure yet.' : o ? `Price came back to ${fx(level)} and a candle closed ${long ? 'up' : 'down'} off it. That close is your trigger.` : z.spent ? 'This leg has had its chance: it was traded, ran away, or was closed through.' : z.touched ? `Price reached ${fx(level)} but no candle has closed back ${dir} yet. Watch, do not rest an order.` : `Price has not come back to ${fx(level)} yet.`, dov, 'dtr'));
  rules.push(rule('valid', 'The start of the leg has not been closed through', !!leg, leg ? 'A close beyond the leg start cancels it.' : 'No displacement to protect yet.', dov, 'dtr'));
  rules.push(rule('close', 'The leg and the trigger are read on closed M3 candles', !!leg, leg ? 'A wick is not a decision. Wait for the candle to finish, then judge it.' : 'Wait for a displacement to close.', dov, 'dtr'));
  const rr = o ? Math.round(Math.abs(o.tp - o.entry) / Math.abs(o.entry - o.sl) * 100) / 100 : null;
  rules.push(rule('room', `The stop has room: at least ${DTR.minStopAtr} M3 ATR from the entry`, z?.room, o ? `Stop ${fx(o.sl)}, just past the wick the leg started from. Target ${fx(o.tp)}: ${o.tpWhat} (${rr}R).` : z?.room ? 'The wick the leg started from leaves a usable stop. The target is the nearest untaken M30 swing.' : 'The stop would sit inside ordinary noise, or there is no leg yet.', o ? [line(o.tpT, o.tp, 'Target', 'accent')] : [], 'risk'));
  const plan = o ? { entry: o.entry, sl: o.sl, tp: o.tp, rr, why: 'Enter on the close that held the 0.50, stop just past the start of the leg, target the nearest untaken M30 swing, stop to entry halfway there.' }
    : { sl: mk.price - (long ? 1 : -1) * 40 * mk.tick, rr: 2, why: 'No entry is confirmed.' };
  return { rules, plan };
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
    const entry = entryPrice ?? r.plan.entry ?? mk.price, risk = Math.abs(entry - r.plan.sl);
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
