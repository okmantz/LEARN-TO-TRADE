// The guided analysis: each strategy broken into the questions a trader actually answers on the chart,
// in order. Pure: it reads only closed candles up to `cur` through the same rule engine that grades the
// drills, and returns plain step objects, so every step can be checked in Node (tools/test.mjs).
//
// A step is one of
//   { type: 'choice', options: [[value, label]], answer }
//   { type: 'candle', targets: [{ t, price? }], none? }   tap a candle (`none` = label for "it is not there")
//   { type: 'price', price, tol }                        tap a price level
// plus: phase, tf, ask, how (how to find it), why (shown after), reveal (overlays), rule (id logged),
// stop (set when this step is where the trade dies, with the reason).
import { aggregate, etMin } from './data.js';
import * as E from './engine.js';
import { market, analyzeSide, priorCloses, macroOf, dtrZone } from './setups.js';
import { h4Phase as h4PhaseOf } from './dtr.js';

export const PHASES = {
  orb: ['Side', 'Range', 'Break', 'Plan'],
  m15: ['Trend', 'Time', 'Location', 'Trigger', 'Entry', 'Plan'],
  mslsd: ['Bias', 'Zone', 'Sweep', 'Turn', 'Entry', 'Plan'],
  dtr: ['H4', 'Location', 'Leg', 'Entry', 'Plan'],
};

const last = a => a[a.length - 1];
const fx = (x, d) => x.toFixed(d);
const clock = t => { const m = etMin(t); return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`; };
const opts = (...list) => list;
const seg = (t, price, label, color = 'accent') => ({ kind: 'seg', t, price, label, color });
const focus = (t, label) => ({ kind: 'focus', t, label });
const box = (t, bot, top, label, color = 'accent') => ({ kind: 'box', t, bot, top, label, color });

export function buildWalk(key, m1, cur, tick, macro = null) {
  const mk = market(m1, cur, tick), dec = tick === .1 ? 1 : 2, f = x => fx(x, dec);
  const bars = tf => aggregate(m1, tf, 0, cur + 1);
  const tolOf = (tf, k = .3) => Math.max(tick * 6, k * last(E.atr(bars(tf).slice(-60))));
  const steps = [];
  const add = s => { steps.push({ overlays: [], reveal: [], how: [], ...s }); return !s.stop; };
  const done = (side, a) => ({ key, side, steps, valid: !!a && a.valid && !steps.some(s => s.stop), plan: a?.plan || null, stop: steps.find(s => s.stop)?.stop || null });
  const build = { orb, m15, mslsd, dtr }[key];
  return build({ mk, m1, cur, tick, dec, f, bars, tolOf, add, done, macro, steps });
}

const rulesOf = a => Object.fromEntries(a.rules.map(r => [r.id, r]));
// does the step list end here? every failed rule is a hard stop
const stopIf = (rule, reason) => (rule.pass ? undefined : reason || rule.detail || `${rule.label}: not met.`);

// ---- shared: direction from structure ----
function biasStep(x, { tf, name, rule = 'trend', phase }) {
  const bars = x.mk.tf(tf, tf === 240 ? 200 : 500), st = E.major(bars);
  const sw = E.smc(bars).swings.slice(-8).map(p => ({ kind: 'mark', t: bars[p.i].t, pos: p.type === 'H' ? 'above' : 'below', color: 'ink', label: p.label }));
  const ev = last(st.events);
  if (ev) sw.push({ kind: 'seg', t: bars[ev.from].t, price: ev.price, label: ev.type, color: ev.dir });
  const word = st.bias > 0 ? 'up' : st.bias < 0 ? 'down' : 'none';
  x.add({
    phase, tf, rule, type: 'choice', ask: `Which way is the ${name} trend?`,
    how: ['Find the last few turning points (swing highs and lows).', 'Higher highs and higher lows is up. Lower highs and lower lows is down.', 'The trend only flips when a candle CLOSES beyond the swing that launched the last break. Wicks do not count.'],
    options: opts(['up', 'Up (bullish): look for buys'], ['down', 'Down (bearish): look for sells'], ['none', 'No clear trend: stand aside']),
    answer: word, reveal: sw,
    // enough history to see the swings the answer rests on
    far: true, show: [...sw.filter(m => m.kind === 'mark').slice(-6).map(m => m.t), ...(ev ? [bars[ev.from].t] : []), ...(st.protected ? [bars[st.protected.i].t] : [])],
    why: ev ? `The last ${name} break was a ${ev.type} ${ev.dir} through ${x.f(ev.price)}, so structure is ${st.bias > 0 ? 'bullish' : 'bearish'}.` : `No candle has closed through a confirmed ${name} swing yet.`,
    stop: st.bias ? undefined : `No clear ${name} trend. No side, no trade.`,
  });
  if (!st.bias || !st.protected) return { bias: st.bias, st, bars };
  const p = st.protected, low = st.bias > 0;
  x.add({
    phase, tf, type: 'price', ask: `Tap the protected ${low ? 'low' : 'high'}: the level that would flip this trend.`,
    how: [`It is the ${low ? 'lowest point of the pullback' : 'highest point of the bounce'} that launched the latest break ${low ? 'up' : 'down'}.`, `If a ${name} candle closes ${low ? 'below' : 'above'} it, the trend has changed.`],
    price: p.price, tol: x.tolOf(tf, .4), target: { t: bars[p.i].t }, reveal: [seg(bars[p.i].t, p.price, `Protected ${low ? 'low' : 'high'}`, 'ink')],
    why: `${x.f(p.price)} is where the move that broke structure started. Small breaks inside it change nothing.`,
  });
  return { bias: st.bias, st, bars };
}

// ---- shared: stop, target, reward ----
function stopStep(x, a, how, why) {
  const long = a.side === 'long', p = a.plan;
  x.add({
    phase: 'Plan', tf: x.entryTf, rule: null, type: 'price', ask: `Entry is ${x.f(p.entry)}. Tap where your stop goes.`,
    how, price: p.sl, tol: Math.max(x.tolOf(x.entryTf, .8), p.risk * .2), lines: [{ price: p.entry, label: 'Entry', color: '#6b7a99' }],
    reveal: [seg(x.mk.now, p.sl, 'Stop', long ? 'down' : 'up')],
    why: `${why} That is ${x.f(p.sl)}, ${x.f(p.risk)} points of risk.`,
  });
}

function orb(x) {
  x.entryTf = 5;
  const { mk, m1, cur, f, add, done, tick } = x;
  const closes = priorCloses(m1, cur), sma = closes.reduce((a, b) => a + b, 0) / (closes.length || 1), y = closes[closes.length - 1];
  const side = y > sma ? 'long' : 'short', long = side === 'long', a = analyzeSide('orb', mk, side), R = rulesOf(a);
  add({
    phase: 'Side', tf: 15, rule: 'trend', type: 'choice', ask: `Yesterday closed at ${f(y)}. Its 20-day average is ${f(sma)}. Which side may you trade today?`,
    how: ['Close above the average: longs only.', 'Close below the average: shorts only.', 'Decide this before 9:30 and do not change it.'],
    options: opts(['long', 'Longs only'], ['short', 'Shorts only'], ['none', 'Nothing today']),
    answer: y > sma ? 'long' : y < sma ? 'short' : 'none', why: `Yesterday closed ${long ? 'above' : 'below'} its average, so only ${long ? 'buys' : 'sells'} are allowed.`,
  });
  const or = mk.range(570, 585);
  if (!R.range || !R.range.pass || !or) { add({ phase: 'Range', tf: 5, rule: 'range', type: 'choice', ask: 'Is the opening range complete?', options: opts(['no', 'No, wait'], ['yes', 'Yes']), answer: 'no', why: 'The range runs 09:30 to 09:45 ET.', stop: 'The range is not complete yet.' }); return done(side, a); }
  const window = bars => bars.slice(or.a, or.z + 1);
  const open930 = { kind: 'session', t: m1[or.a].t, label: '9:30' };
  const hiAt = window(m1).find(b => b.h === or.h), loAt = window(m1).find(b => b.l === or.l);
  add({
    phase: 'Range', tf: 5, rule: 'range', type: 'price', ask: 'Mark the top of the opening range.',
    how: ['The range is the first three 5m candles from the 9:30 line: 9:30, 9:35 and 9:40.', 'Tap the highest wick of those three.'],
    price: or.h, tol: x.tolOf(5, .25), target: { t: hiAt.t }, overlays: [open930], reveal: [seg(m1[or.a].t, or.h, 'Range high', 'ink')],
    why: `The range high is ${f(or.h)}. Wicks count here.`,
  });
  add({
    phase: 'Range', tf: 5, type: 'price', ask: 'Now mark the bottom of the opening range.',
    how: ['Same three candles. Tap the lowest wick.'],
    price: or.l, tol: x.tolOf(5, .25), target: { t: loAt.t }, overlays: [open930, seg(m1[or.a].t, or.h, 'Range high', 'ink')], reveal: [box(m1[or.a].t, or.l, or.h, 'Opening range')],
    why: `The range low is ${f(or.l)}. The box is ${f(or.h - or.l)} points tall.`,
  });
  const rbox = box(m1[or.a].t, or.l, or.h, 'Opening range');
  const open = m1[or.a].o, close = m1[or.z].c, colour = close > open ? 'green' : close < open ? 'red' : 'flat';
  if (!add({
    phase: 'Range', tf: 15, rule: 'colour', type: 'choice', ask: `You are looking to ${long ? 'buy' : 'sell'}. What colour is the 9:30 to 9:45 candle, and what does that mean?`,
    how: ['Look at the single 15m candle that opened at 9:30.', 'Buys need it green. Sells need it red.'], overlays: [open930],
    options: opts(['green', long ? 'Green: it agrees, carry on' : 'Green: it disagrees, no trade today'], ['red', long ? 'Red: it disagrees, no trade today' : 'Red: it agrees, carry on']),
    answer: colour === 'flat' ? (long ? 'red' : 'green') : colour, why: `It opened ${f(open)} and closed ${f(close)}.`, stop: stopIf(R.colour, `The range candle is ${colour}. It does not agree with your side, so the day is over.`),
  })) return done(side, a);
  const after = mk.tf(5, 120).filter(b => b.t >= m1[or.a].t + 900);
  const k = after.findIndex(b => b.c > or.h || b.c < or.l), brk = k >= 0 ? after[k] : null;
  add({
    phase: 'Break', tf: 5, rule: 'break', type: 'candle', ask: 'Tap the first 5m candle that CLOSED outside the box, on either side.',
    how: ['Start right after 9:45 and check each close, left to right.', 'A wick outside the box does not count.'],
    none: 'None has closed outside yet', targets: brk ? [{ t: brk.t }] : [], overlays: [rbox], reveal: brk ? [focus(brk.t, 'First close out')] : [],
    why: brk ? `The ${clock(brk.t)} candle was the first to close ${brk.c > or.h ? 'above' : 'below'} the box.` : 'Every close so far is inside the box.',
    stop: brk ? undefined : (R.break.detail || 'No break yet.'),
  });
  if (!brk) return done(side, a);
  const mine = long ? brk.c > or.h : brk.c < or.l, inTime = etMin(brk.t) + 5 <= 660, fresh = k === after.length - 1;
  if (!add({
    phase: 'Break', tf: 5, type: 'choice', ask: 'Can you still enter on that break?',
    how: ['It must be on your side.', 'It must have closed by 11:00 ET.', 'You enter as that candle closes, not later. The newest candle on the chart is "now".'],
    overlays: [rbox, focus(brk.t, 'Break')],
    options: opts(['yes', 'Yes: my side, by 11:00, and it just closed'], ['side', 'No: the first close went the wrong way'], ['late', 'No: it closed after 11:00'], ['old', 'No: it happened candles ago']),
    answer: !mine ? 'side' : !inTime ? 'late' : !fresh ? 'old' : 'yes', why: R.break.pass ? 'This is the signal candle.' : R.break.detail, stop: stopIf(R.break),
  })) return done(side, a);
  const edge = long ? or.h : or.l, past = Math.abs(brk.c - edge), half = (or.h - or.l) / 2;
  if (!add({
    phase: 'Break', tf: 5, rule: 'chase', type: 'choice', ask: `The close is ${f(past)} points past the edge. Half the box is ${f(half)}. Is this chasing?`,
    how: ['More than half a box past the edge means you are late: skip it.'], overlays: [rbox, focus(brk.t, 'Break')],
    options: opts(['ok', 'No: within half a box, take it'], ['chase', 'Yes: too far, skip']), answer: past <= half ? 'ok' : 'chase',
    why: `${f(past)} against a limit of ${f(half)}.`, stop: stopIf(R.chase, `Price closed ${f(past)} past the edge, more than half the box. Skip it.`),
  })) return done(side, a);
  if (!a.plan) return done(side, a);
  stopStep(x, a, ['The idea is wrong if price crosses the whole box.', `Put it one tick ${long ? 'below the range low' : 'above the range high'}.`], 'One tick beyond the far side of the range.');
  const tp = k2 => E.roundTick(a.plan.entry + (long ? 1 : -1) * a.plan.risk * k2, tick);
  add({
    phase: 'Plan', tf: 5, type: 'choice', ask: `Entry ${f(a.plan.entry)}, stop ${f(a.plan.sl)}. Where is the target?`,
    how: ['This playbook takes a small target: half the stop distance (0.5R).'],
    options: [0.5, 1, 2].map(n => [String(n), f(tp(n))]), answer: '0.5', why: `Half of ${f(a.plan.risk)} points from entry. Then leave both orders alone until 4:00 pm.`,
    lines: [{ price: a.plan.entry, label: 'Entry', color: '#6b7a99' }, { price: a.plan.sl, label: 'Stop', color: '#d4586a' }],
  });
  return done(side, a);
}

// The nearest opposing liquidity and whether it pays. Shared by M15 and MS-LSD.
function roomSteps(x, a, R, what) {
  const { mk, f, add } = x, long = a.side === 'long';
  const goalLine = R.room.ov[0];
  if (goalLine) {
    add({
      phase: 'Plan', tf: 15, type: 'price', ask: `Tap your target: the nearest ${what} ${long ? 'above' : 'below'} price that has not been taken.`,
      how: [`Look ${long ? 'above' : 'below'} current price for the closest ${long ? 'high' : 'low'} no later candle has traded through.`, what.includes('session') ? 'Session highs and lows count too.' : 'Only 15m swings count here.'],
      price: goalLine.price, tol: x.tolOf(15, .35), reveal: [seg(mk.tf(15, 500)[0].t, goalLine.price, 'Target liquidity')], far: true,
      lines: [{ price: mk.price, label: 'Now', color: '#6b7a99' }],
      why: `${f(goalLine.price)} is the first pool of resting orders in the way.`,
    });
  }
  const noise = /noise/.test(R.room.detail);
  add({
    phase: 'Plan', tf: 15, rule: 'room', type: 'choice',
    ask: goalLine ? `Stop is ${f(Math.abs(mk.price - (a.plan?.sl ?? mk.price)))} points away, target ${f(Math.abs(goalLine.price - mk.price))}. Is it worth taking?` : 'Is there anything ahead to aim at?',
    how: ['Reward divided by risk must be at least 1.', 'A stop tighter than normal 1m movement gets hit by noise.'],
    lines: a.plan ? [{ price: mk.price, label: 'Now', color: '#6b7a99' }, { price: a.plan.sl, label: 'Stop', color: '#d4586a' }] : [],
    reveal: goalLine ? [seg(mk.tf(15, 500)[0].t, goalLine.price, 'Target liquidity')] : [],
    options: opts(['ok', 'Yes: at least 1:1 and the stop is sensible'], ['small', 'No: the reward is smaller than the risk'], ['noise', 'No: the stop is so tight noise will hit it'], ['none', 'No: nothing ahead to aim at']),
    answer: R.room.pass ? 'ok' : !goalLine ? 'none' : noise ? 'noise' : 'small',
    why: R.room.detail, stop: stopIf(R.room),
  });
}

// the zone(s) the entry may be taken from, as tap targets on the 1m
const zoneTargets = rule => (rule.zones || []).map(z => ({ t: z.t, bot: z.bot, top: z.top }));
const ENTRY_OPTIONS = opts(['ok', 'Price came back, tapped it and closed back my way'], ['away', 'Not back yet: do not chase'], ['noreact', 'In the zone, but no candle has turned yet'], ['gone', 'It tapped several candles ago: that entry has gone'], ['failed', 'A candle closed through the zone: it failed'], ['nogap', 'The break left no gap: no real force behind it'], ['price', 'The zone is on the expensive side of the range'], ['nozone', 'The move left no order block to enter from']);

function entrySteps(x, a, R, side) {
  const { add, f } = x, long = side === 'long', zs = zoneTargets(R.tap), z = R.tap.ov[0];
  if (zs.length) {
    add({
      phase: 'Entry', tf: 1, type: 'candle', ask: `Tap the candle you would enter from: the 1m ${long ? 'demand' : 'supply'} zone behind the break.`,
      how: [`Order block: the last ${long ? 'red' : 'green'} candle at the ${long ? 'low' : 'high'}, just before the hard move.`, 'Gap: three candles where the first and third wicks do not overlap. Tap the first of the three.'],
      targets: zs, reveal: (R.tap.zones || []).map(q => box(q.t, q.bot, q.top, q.label, long ? 'up' : 'down')),
      why: z ? `The zone to watch is ${f(z.bot)} to ${f(z.top)}.` : 'These are the zones the move left behind.',
    });
  }
  add({
    phase: 'Entry', tf: 1, rule: 'tap', type: 'choice', ask: 'What has price done with that zone?',
    how: ['Look at the candles after the break.', 'You want a return into the zone and a candle closing away from it, right now.'],
    overlays: z ? [box(z.t, z.bot, z.top, z.label || '1m zone', long ? 'up' : 'down')] : [],
    options: ENTRY_OPTIONS.filter(o => !['price', 'nozone'].includes(o[0]) || R.tap.code === o[0]),
    answer: R.tap.pass ? 'ok' : R.tap.code === 'ok' ? 'nogap' : R.tap.code, why: R.tap.detail, stop: stopIf(R.tap),
  });
}

function m15(x) {
  x.entryTf = 1;
  const { mk, f, add, done, steps } = x;
  const { bias } = biasStep(x, { tf: 15, name: 'M15', phase: 'Trend' });
  const side = bias < 0 ? 'short' : 'long';
  const a = analyzeSide('m15', mk, side), R = rulesOf(a), long = side === 'long';
  if (!bias) return done(side, a);
  if (!add({
    phase: 'Time', tf: 15, rule: 'window', type: 'choice', ask: `It is ${clock(mk.now + 60)} New York. Are you allowed to trade?`,
    how: ['The execution window is 02:00 to 10:00 ET.'],
    options: opts(['yes', 'Yes, inside the window'], ['no', 'No, stand down']), answer: R.window.pass ? 'yes' : 'no', why: 'The window is 02:00 to 10:00 ET.', stop: stopIf(R.window, 'Outside the 02:00 to 10:00 ET window.'),
  })) return done(side, a);
  const poi = R.poi, L = long ? 'low' : 'high';
  const found = poi.pass ? poi.ov[0] : null;
  const kind = !poi.pass ? 'none' : /London order block|LDN POI/.test(poi.detail) ? 'poi' : /Frankfurt low|Frankfurt high/.test(poi.detail) ? 'frank' : /Asia (low|high) at/.test(poi.detail) ? 'asia' : 'london';
  if (!add({
    phase: 'Location', tf: 5, rule: 'poi', type: 'choice', ask: `What has given you a place to ${long ? 'buy' : 'sell'}?`,
    how: [`A session ${L} that price ran through and then closed back inside (a sweep).`, 'Or, in New York, a return to an order block London left.', 'Sessions (ET): Asia 20:00 to 00:00, Frankfurt 02:00 to 03:00, London 02:00 to 05:00.'],
    overlays: sessionLevels(mk, long),
    options: opts(['asia', `The Asia ${L} was swept`], ['frank', `The Frankfurt ${L} was swept`], ['london', `The London ${L} was swept`], ['poi', 'Price returned to a London order block'], ['none', 'Nothing: no named setup']),
    answer: kind, why: poi.detail, reveal: poi.ov, stop: stopIf(poi),
  })) return done(side, a);
  if (R.poi.sweep) {
    add({
      phase: 'Location', tf: 5, type: 'candle', ask: 'Tap the candle whose wick made the sweep.',
      how: [`Find where price poked ${long ? 'below' : 'above'} the level and came back. Tap the ${long ? 'lowest' : 'highest'} of those candles.`],
      targets: [{ t: R.poi.sweep.t }], overlays: found ? [found] : [], reveal: [focus(R.poi.sweep.t, 'Sweep')],
      why: `The wick ran ${f(R.poi.sweep.price)} and the stops resting there.`,
    });
  }
  const trig = R.trigger, ev = trig.ov[0], evAt = trig.ov[1];
  const veto = !trig.pass && /stands this/.test(trig.detail);
  add({
    phase: 'Trigger', tf: 1, rule: 'trigger', type: 'candle', ask: `Has the 1m turned back ${long ? 'up' : 'down'}? Tap the candle that closed through structure.`,
    how: [`Find the last small swing ${long ? 'high' : 'low'} on the way into your location.`, `Tap the first candle that CLOSED ${long ? 'above' : 'below'} it.`, 'If the newest break points the other way, it does not count.'],
    none: 'No valid break yet', targets: evAt ? [{ t: evAt.t }] : [], overlays: found ? [found] : [], reveal: ev ? [ev, evAt] : [],
    why: trig.detail, stop: stopIf(trig, veto ? trig.detail : 'No 1m close through structure your way yet. Wait.'),
  });
  if (steps.some(s => s.stop)) return done(side, a);
  entrySteps(x, a, R, side);
  if (steps.some(s => s.stop) || !a.plan) return done(side, a);
  stopStep(x, a, [`Beyond the swing you are entering from: just ${long ? 'below the low' : 'above the high'} that started the 1m move.`], 'Just past the swing that made the 1m turn.');
  roomSteps(x, a, R, '15m swing or session level');
  return done(side, a);
}

function sessionLevels(mk, long) {
  const out = [];
  for (const [n, a, z] of [['Asia', -240, 0], ['Frankfurt', 120, 180], ['London', 120, 300]]) {
    if (mk.min < z) continue;
    const r = mk.range(a, z); if (r) out.push({ kind: 'seg', t: mk.m1[r.a].t, price: long ? r.l : r.h, label: `${n} ${long ? 'low' : 'high'}`, color: 'ink' });
  }
  return out;
}

function mslsd(x) {
  x.entryTf = 1;
  const { mk, f, add, done, steps } = x;
  const { bias } = biasStep(x, { tf: 240, name: '4H', phase: 'Bias' });
  const side = bias < 0 ? 'short' : 'long';
  const a = analyzeSide('mslsd', mk, side), R = rulesOf(a), long = side === 'long';
  if (!bias) return done(side, a);
  const m15 = mk.tf(15, 500), s15 = E.major(m15), want = long ? 1 : -1;
  if (!add({
    phase: 'Bias', tf: 15, type: 'choice', ask: `Now the 15m. Does it still agree with ${long ? 'buying' : 'selling'}?`,
    how: [`On 15m, find the protected ${long ? 'low' : 'high'}. A candle close beyond it cancels ${long ? 'buys' : 'sells'}.`],
    options: opts(['yes', 'Yes: its protected swing is holding'], ['no', 'No: the 15m has changed character against the 4H']), answer: s15.bias === want ? 'yes' : 'no',
    reveal: s15.protected ? [seg(m15[s15.protected.i].t, s15.protected.price, `15m protected ${s15.bias > 0 ? 'low' : 'high'}`, 'ink')] : [],
    why: R.trend.detail, stop: stopIf(R.trend),
  })) return done(side, a);
  const z = R.zone.ov[0];
  add({
    phase: 'Zone', tf: 15, rule: 'zone', type: 'candle', ask: `Tap the 15m ${long ? 'demand' : 'supply'} order block price has just come back to.`,
    how: [`Find a big ${long ? 'bullish' : 'bearish'} candle that broke structure and left a gap.`, `The order block is the last ${long ? 'red' : 'green'} candle before it.`, `It must be untouched before this visit, and in the ${long ? 'lower (discount)' : 'upper (premium)'} half of the range.`],
    none: 'There is no fresh zone being tested', targets: z ? [{ t: z.t, bot: z.bot, top: z.top }] : [], reveal: z ? [z] : [],
    why: R.zone.detail, stop: stopIf(R.zone),
  });
  if (steps.some(s => s.stop)) return done(side, a);
  const sw = R.sweep.sweep;
  add({
    phase: 'Sweep', tf: 5, rule: 'sweep', type: 'candle', ask: `On the way into the zone, tap the 5m candle that swept a minor swing ${long ? 'low' : 'high'}.`,
    how: [`Look for a small ${long ? 'low' : 'high'} near the zone.`, 'A wick through it that closes back is a sweep. A close through it is a break.'],
    none: 'No sweep yet', targets: sw ? [{ t: sw.t }] : [], overlays: z ? [z] : [], reveal: sw ? [R.sweep.ov[0], focus(sw.t, 'Sweep')] : [],
    why: R.sweep.detail, stop: stopIf(R.sweep),
  });
  if (steps.some(s => s.stop)) return done(side, a);
  const ch = R.choch.ov[0], chAt = R.choch.ov[1];
  add({
    phase: 'Turn', tf: 1, rule: 'choch', type: 'candle', ask: `After the sweep, tap the 1m candle that changed character ${long ? 'up' : 'down'}.`,
    how: [`Find the last 1m swing ${long ? 'high' : 'low'} of the pullback.`, `Tap the first candle that CLOSED ${long ? 'above' : 'below'} it, after the sweep.`],
    none: 'No valid change of character after the sweep', targets: R.choch.pass && chAt ? [{ t: chAt.t }] : [], overlays: [focus(sw.t, 'Sweep')], reveal: ch ? [ch, chAt] : [],
    why: R.choch.detail, stop: stopIf(R.choch),
  });
  if (steps.some(s => s.stop)) return done(side, a);
  entrySteps(x, a, R, side);
  if (steps.some(s => s.stop)) return done(side, a);
  if (!add({
    phase: 'Entry', tf: 15, rule: 'asia', type: 'choice', ask: `It is ${clock(mk.now + 60)} New York. Is this session allowed?`,
    how: ['The playbook skips the Asian session: 20:00 to midnight ET.'],
    options: opts(['yes', 'Yes, not the Asian session'], ['no', 'No, Asian session']), answer: R.asia.pass ? 'yes' : 'no', why: 'Asian session setups are skipped.', stop: stopIf(R.asia),
  })) return done(side, a);
  if (!a.plan) return done(side, a);
  stopStep(x, a, [`Just ${long ? 'below the low' : 'above the high'} that made the 1m turn.`], 'Just past the swing that made the 1m turn.');
  roomSteps(x, a, R, '15m swing');
  return done(side, a);
}

const PHASE_WORDS = { delivering: 'Delivering', resuming: 'Resuming', retracing: 'Retracing', unclear: 'Unclear' };
function dtr(x) {
  x.entryTf = 3;
  const { mk, m1, cur, f, add, done, steps, tick } = x;
  const side = x.macro || macroOf(mk) || 'long', long = side === 'long', s = long ? 1 : -1;
  const a = analyzeSide('dtr', mk, side), R = rulesOf(a), z = dtrZone(mk, side), leg = z?.leg, o = z?.order;
  const h4 = mk.tf(240, 40), word = long ? 'bullish' : 'bearish';
  const phase = h4PhaseOf(h4, s);
  add({
    phase: 'H4', tf: 240, rule: 'h4', type: 'choice', ask: `Your macro is ${word}. Look at the two marked H4 candles. What is H4 doing?`,
    how: [`Delivering: the newest candle is ${long ? 'green and closing higher' : 'red and closing lower'}, carrying on your way.`, `Retracing: the newest candle is ${long ? 'red and closing lower' : 'green and closing higher'}, pulling back against you.`, `Resuming: a ${long ? 'green' : 'red'} candle swallows the previous ${long ? 'red' : 'green'} one.`, 'Unclear: none of the above.'],
    overlays: h4.slice(-2).map((b, i) => focus(b.t, i ? 'Newest' : undefined)), near: true,
    options: Object.entries(PHASE_WORDS), answer: phase,
    why: `${PHASE_WHY[phase]} The phase is context: it tells you how patient to be, it does not cancel the setup.`,
  });
  add({ phase: 'H4', tf: 240, rule: 'macro', type: 'choice', ask: `With a ${word} macro, which trades may you take from here?`,
    how: ['DTR standard trades follow the macro. The zone candle is the same colour as the trade.'],
    options: opts(['long', 'Buys only, from bullish M30 candles'], ['short', 'Sells only, from bearish M30 candles'], ['both', 'Either, whatever M3 does']), answer: side,
    why: `${word[0].toUpperCase() + word.slice(1)} macro: ${long ? 'buys' : 'sells'} only.` });
  const m30 = mk.tf(30, 300);
  add({
    phase: 'Location', tf: 30, type: 'candle', ask: z ? `Tap the big ${word} M30 candle whose midpoint price has come back to.` : `Is price at the midpoint of a big ${word} M30 candle? Tap it if so.`,
    how: [`Scroll back up to five days. Look for a ${long ? 'green' : 'red'} candle with a body much bigger than its neighbours.`, 'Price must have left it and now be back at about the middle of its body.', `It is dead if an M30 candle later closed ${long ? 'below' : 'above'} its open.`],
    none: 'No live M30 level is being revisited', targets: z ? [{ t: z.t }] : [], lines: [{ price: mk.price, label: 'Price now', color: '#6b7a99' }],
    reveal: z ? [focus(z.t, 'Zone candle')] : [], far: true,
    why: z ? `This candle ran ${f(z.o)} to ${f(z.c)}, about ${Math.max(1, Math.round((mk.now - z.t) / 3600))} hours ago.` : R.mid.detail,
    stop: z ? undefined : 'No M30 location is in play. There is nothing to trade yet.',
  });
  if (!z) return done(side, a);
  add({
    phase: 'Location', tf: 30, rule: 'mid', type: 'price', ask: `Tap the body midpoint of that candle. It opened ${f(z.o)} and closed ${f(z.c)}.`,
    how: ['(Open + close) / 2. Leave the wicks out.'], overlays: [focus(z.t, 'Zone candle')], price: z.mid, tol: Math.max(tick * 4, Math.abs(z.c - z.o) * .12), target: { t: z.t },
    reveal: [seg(z.t, z.mid, 'M30 midpoint')], why: `(${f(z.o)} + ${f(z.c)}) / 2 = ${f(z.mid)}. This is your area of interest.`,
  });
  const midLine = seg(z.t, z.mid, 'M30 midpoint');
  add({
    phase: 'Leg', tf: 3, rule: 'disp', type: 'choice', ask: `On M3, has a strong ${long ? 'up' : 'down'} move left the midpoint?`,
    how: [`Large ${long ? 'green' : 'red'} bodies with little overlap, moving away from the level.`, 'Small choppy candles do not count. Only closed candles count.'],
    overlays: [midLine], options: opts(['yes', 'Yes, a clear displacement'], ['no', 'No, not yet: wait']), answer: leg ? 'yes' : 'no',
    reveal: R.disp.ov.filter(q => q.kind === 'box'), why: leg ? `A body leg from ${f(leg.o)} to ${f(leg.c)}.` : R.disp.detail, stop: leg ? undefined : 'No M3 displacement yet. Wait. No leg, no fib, no order.',
  });
  if (!leg) return done(side, a);
  add({
    phase: 'Leg', tf: 3, rule: 'close', type: 'price', ask: 'Draw the fib. First tap where the leg STARTS (the 1.00).',
    how: [`The ${long ? 'lowest' : 'highest'} candle body where the move began. Body, not wick.`, 'Only measure with closed candles. If the leg extends, the fib moves with it.'],
    overlays: [midLine], price: leg.o, tol: x.tolOf(3, .5), target: { t: leg.t0 }, reveal: [seg(leg.t0, leg.o, '1.00 leg start', 'ink')], why: `The body leg starts at ${f(leg.o)}.`,
  });
  add({
    phase: 'Leg', tf: 3, type: 'price', ask: 'Now tap where the leg ENDS (the 0.00).',
    how: [`The ${long ? 'highest' : 'lowest'} candle body the move has reached. Body, not wick.`],
    overlays: [midLine, seg(leg.t0, leg.o, '1.00 leg start', 'ink')], price: leg.c, tol: x.tolOf(3, .5), target: { t: leg.t1 || leg.t0 },
    reveal: [seg(leg.t0, leg.c, '0.00 leg end', 'ink'), ...R.disp.ov.filter(q => q.kind === 'box')], why: `The body leg ends at ${f(leg.c)}.`,
  });
  const level = (leg.o + leg.c) / 2, fib = [seg(leg.t0, leg.o, '1.00', 'ink'), seg(leg.t0, leg.c, '0.00', 'ink')];
  add({
    phase: 'Entry', tf: 3, type: 'price', ask: 'Tap the level you will watch for a reaction.',
    how: ['Halfway between the start and the end of the leg: the 0.50. You watch it. You do not rest a blind order there.'], overlays: fib, price: level, tol: Math.max(tick * 6, Math.abs(leg.c - leg.o) * .08),
    reveal: [seg(leg.t0, level, '0.50 watch')], why: `0.50 of ${f(leg.o)} to ${f(leg.c)} is ${f(level)}.`,
  });
  const half = seg(leg.t0, level, '0.50');
  if (!add({
    phase: 'Entry', tf: 3, rule: 'retrace', type: 'choice', ask: `The last closed candle is at ${f(mk.price)} and the 0.50 is ${f(level)}. What do you do?`,
    how: [`Enter only after price reaches the 0.50 and a completed M3 candle closes back ${long ? 'up' : 'down'}.`, 'No candle, no trade. A touch alone is not a trigger.'],
    overlays: [...fib, half], options: opts(['enter', `${long ? 'Buy' : 'Sell'} now: this close shows the level holding`], ['watch', 'Keep watching: no trigger candle yet'], ['done', 'Leave it: this leg has had its chance']),
    answer: R.retrace.pass ? 'enter' : z.spent ? 'done' : 'watch', why: R.retrace.detail, stop: stopIf(R.retrace),
  })) return done(side, a);
  add({
    phase: 'Entry', tf: 3, rule: 'valid', type: 'choice', ask: 'What would have cancelled this setup?',
    how: ['Think about where the idea is proven wrong.'], overlays: [...fib, half],
    options: opts(['close', `An M3 candle CLOSING ${long ? 'below' : 'above'} the start of the leg`], ['wick', 'A wick touching the start of the leg'], ['half', 'A candle closing past the 0.50']), answer: 'close',
    why: 'Only a completed close beyond the leg start cancels it. Closing past the 0.50 and reclaiming it is still alive.',
  });
  if (!R.room.pass || !a.plan || !o) {
    add({ phase: 'Plan', tf: 3, rule: 'room', type: 'choice', ask: 'Is there room for a sensible stop beyond the start of the leg?', how: ['The stop must be at least 0.8 of a typical M3 candle range (ATR) away.'], overlays: [...fib, half],
      options: opts(['yes', 'Yes'], ['no', 'No: it would sit inside ordinary noise']), answer: R.room.pass ? 'yes' : 'no', why: R.room.detail, stop: stopIf(R.room) || (!a.plan || !o ? 'No entry here yet.' : undefined) });
    if (steps.some(q => q.stop)) return done(side, a);
  }
  if (!a.plan || !o) return done(side, a);
  stopStep(x, a, [`Just past the WICK where the leg started, two ticks ${long ? 'below' : 'above'} it.`], 'Two ticks past the wick the leg started from.');
  steps[steps.length - 1].rule = R.room.pass ? 'room' : null;
  const lines = [{ price: a.plan.entry, label: 'Entry', color: '#6b7a99' }, { price: a.plan.sl, label: 'Stop', color: '#d4586a' }];
  const near = E.roundTick(a.plan.entry + (a.plan.tp - a.plan.entry) * .4, tick), far = E.roundTick(a.plan.entry + (a.plan.tp - a.plan.entry) * 2, tick);
  add({
    phase: 'Plan', tf: 3, type: 'choice', ask: `Entry ${f(a.plan.entry)}, stop ${f(a.plan.sl)}. Where is the target?`, how: ['The nearest M30 swing that has not been traded through: that is where the orders are.', 'With no usable swing in range, twice the risk.'], lines,
    options: [[near, 'n'], [a.plan.tp, 't'], [far, 'f']].map(([p, v]) => [v, f(p)]), answer: 't', why: `${f(a.plan.tp)}: ${o.tpWhat}, ${a.plan.rr}R.`,
  });
  add({
    phase: 'Plan', tf: 3, type: 'price', ask: `Target is ${f(a.plan.tp)}. Tap the price where you move your stop to entry.`, how: ['Halfway between entry and target.'],
    lines: [...lines, { price: a.plan.tp, label: 'Target', color: '#23a07c' }], price: (a.plan.entry + a.plan.tp) / 2, tol: Math.max(tick * 6, a.plan.risk * .25),
    why: `(entry + target) / 2 = ${f((a.plan.entry + a.plan.tp) / 2)}.`,
  });
  return done(side, a);
}
const PHASE_WHY = { delivering: 'The newest H4 candle is carrying on your way.', resuming: 'A supporting candle has swallowed the pullback candle.', retracing: 'The newest H4 candle is pulling back against you.', unclear: 'The last two candles do not show any of the three clearly.' };
