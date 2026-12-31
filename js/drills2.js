// More drills. Like the rest, every question comes from real candles (or plain arithmetic) and is graded by
// the same rules the strategies use. Coin-flip cases are thrown away instead of being asked.
import * as D from './data.js';
import * as E from './engine.js';
import { priorCloses, pt } from './setups.js';
import { dtrScene, sample, search, mark, box, seg_, swingsIn, eventsIn, rnd, pick, shuffle, fx, majorAgrees } from './drills.js';
import { state } from './ui.js';
import { h4Phase } from './dtr.js';
import { cut, areaOverlays, legGlow } from './dtrscene.js';

const none = () => { throw new Error('Could not build a question, try again'); };
const choice = (label, prompt, right, options, explain) => ({ kind: 'choice', label, prompt, answer: right, options: options.map(v => [v, v]), explain });
const clockText = m => `${String(Math.floor(((m + 1440) % 1440) / 60)).padStart(2, '0')}:${String(((m % 60) + 60) % 60).padStart(2, '0')}`;
const inZone = m => clockText(state.settings.tz === 'CT' ? m - 60 : m);
const zoneName = () => (state.settings.tz === 'CT' ? 'Chicago' : 'New York');
// minutes from midnight ET: the course windows
const WINDOWS = { Asia: [-240, 0], London: [120, 300], 'New York': [420, 600] };

// today's candles of one timeframe, with the day before when asked
async function dayBars(tf, symbols) {
  const s = await sample([tf], 0, symbols), days = [...new Set(s.bars.map(b => D.tradingDay(b.t)))], at = days.indexOf(s.day.d);
  return { ...s, today: s.bars.filter(b => D.tradingDay(b.t) === s.day.d), prior: at > 0 ? s.bars.filter(b => D.tradingDay(b.t) === days[at - 1]) : [] };
}
const meta = s => ({ tf: s.tf, label: s.label, sym: s.sym, m1: s.m1, decimals: s.sym === 'GC' ? 1 : 2 });
const lows = bars => Math.min(...bars.map(b => b.l)), highs = bars => Math.max(...bars.map(b => b.h));

async function openingRange(after) {
  for (let t = 0; t < 40; t++) {
    const s = await dayBars(5, ['NQ', 'ES', 'GC']), day = s.today;
    const i0 = day.findIndex(b => D.etMin(b.t) === 570);
    if (i0 < 20 || day.length < i0 + 30 || D.etMin(day[i0 + 2].t) !== 580) continue;
    const bars = day.slice(i0 - 18, i0 + 27), or = bars.slice(18, 21);
    const q = await after(s, bars, lows(or), highs(or), or);
    if (q) return q;
  }
  return none();
}

async function legDrill(want) {
  const { sc, meta } = await dtrScene(want);
  const w = cut(meta.m1, sc, want === 'valid' ? sc.confirm : sc.invalid + 1), up = sc.side === 'long';
  return { ...meta, bars: w.bars, kind: 'choice', prompt: `Macro is ${up ? 'bullish' : 'bearish'}. The glowing M3 leg launched from your M30 area and price came back to it. Is the setup still valid?`,
    overlays: [...areaOverlays(sc), legGlow(w), seg_(w.s, undefined, sc.o, 'ink', 'Leg start')],
    options: [['valid', 'Still valid'], ['invalid', 'Invalid: closed through']], answer: want, reveal: [seg_(w.s, undefined, sc.level, 'accent', '0.50'), ...(want === 'invalid' ? [{ kind: 'focus', i: w.invalid }] : [])],
    explain: want === 'valid' ? 'No candle closed beyond the start of the leg. Price retraced to the 0.50 and a candle closed back with the macro.' : 'A candle closed beyond the start of the whole displacement. The setup is dead until a new leg forms.' };
}

const d = (id, group, name, level, make) => ({ id, group, name, level, make });

// Macro step: which M30 candles are worth a midpoint? Only clear cases are asked.
function macroMark() {
  const bull = Math.random() < .5, want = pick(['mark', 'mark', 'colour', 'small']);
  return search([30], 24, bars => {
    const a = E.atr(bars), fit = bars.map((b, i) => i).filter(i => {
      if (i < 12) return false;
      const b = bars[i], body = Math.abs(b.c - b.o), up = b.c > b.o;
      const usual = bars.slice(i - 12, i).reduce((n, x) => n + Math.abs(x.c - x.o), 0) / 12;
      if (want === 'small') return body > 0 && up === bull && body < .5 * usual && body < .35 * a[i];
      return body > 2 * usual && body > 1.1 * a[i] && body > .6 * (b.h - b.l) && up === (want === 'mark' ? bull : !bull);
    });
    if (!fit.length) return null;
    const i = pick(fit), b = bars[i], way = bull ? 'bullish' : 'bearish', colour = b.c > b.o ? 'green' : 'red';
    return { bars: bars.slice(0, i + 1), kind: 'choice', label: 'Macro and M30', prompt: `Your macro is ${way}. Do you mark the midpoint of the highlighted M30 candle?`, overlays: [{ kind: 'focus', i }],
      options: [['mark', 'Yes, mark it'], ['colour', 'No: wrong colour for my macro'], ['small', 'No: too small to matter']], answer: want,
      reveal: want === 'mark' ? [seg_(i - 6, undefined, E.midpoint(b), 'accent', `Midpoint ${fx(E.midpoint(b))}`)] : [],
      explain: want === 'mark' ? `A big ${colour} candle agrees with a ${way} macro, so its body midpoint is an area to watch.` : want === 'colour' ? `It is big, but it is ${colour}. With a ${way} macro you only mark ${bull ? 'green' : 'red'} candles.` : 'Its body is tiny next to the candles around it. Only candles that stand out carry an area.' };
  }, 240);
}

// Entry step: enter, keep waiting, or cancelled? Read off real sequences.
async function entryDrill() {
  const want = pick(['enter', 'enter', 'wait', 'wait', 'cancel']);
  for (let t = 0; t < 30; t++) {
    const { sc, meta } = await dtrScene(want === 'cancel' ? 'invalid' : 'valid'), k = sc.side === 'long' ? 1 : -1;
    const all = cut(meta.m1, sc, sc.e + 40);
    let to = sc.confirm, why = '';
    if (want === 'enter') why = 'Price reached the 0.50 and this candle closed back with the macro, still close to it. That is the confirmed entry.';
    if (want === 'cancel') { to = sc.invalid; why = 'This candle closed beyond the start of the whole leg. The setup is cancelled.'; }
    if (want === 'wait') {
      const cand = [];
      for (let j = sc.e + 1; j < sc.confirm; j++) {
        if (j < sc.touch) cand.push([j, 'Price has not come back to the 0.50 yet. Nothing to do.']);
        else {
          const q = all.bars[j - all.from];
          if ((q.c - q.o) * k <= 0 || (q.c - sc.level) * k < 0) cand.push([j, 'Price is at the 0.50, but no candle has closed back your way yet. A touch is not an entry.']);
        }
      }
      if (!cand.length) continue;
      [to, why] = pick(cand);
    }
    const w = cut(meta.m1, sc, to), up = k > 0;
    return { ...meta, bars: w.bars, kind: 'choice', label: 'Enter at the 0.50', prompt: `Macro is ${up ? 'bullish' : 'bearish'}. The newest candle has just closed. What do you do?`,
      overlays: [...areaOverlays(sc), legGlow(w), seg_(w.s, undefined, sc.level, 'accent', '0.50'), seg_(w.s, undefined, sc.o, 'ink', 'Leg start')],
      options: [['enter', `Enter: ${up ? 'buy' : 'sell'} now`], ['wait', 'Keep waiting'], ['cancel', 'Cancelled: stand down']], answer: want,
      reveal: [{ kind: 'focus', i: w.bars.length - 1 }], explain: why };
  }
  return none();
}

export const NEW_DRILLS = [
  d('dtr-macro', 'DTR', 'Which candles to mark', 'Beginner', async () => macroMark()),
  d('dtr-entry', 'DTR', 'Enter, wait or cancelled', 'Intermediate', entryDrill),
  d('candle', 'Basics', 'Read a candle', 'Beginner', () => {
    const [key, word] = pick([['o', 'open'], ['h', 'high'], ['l', 'low'], ['c', 'close']]);
    return search([5, 15], 18, bars => {
      const a = E.atr(bars), fit = bars.map((b, i) => i).filter(i => { const b = bars[i], m = .15 * a[i]; return i >= 4 && i < 15 && Math.abs(b.c - b.o) > 2 * m && b.h - Math.max(b.o, b.c) > m && Math.min(b.o, b.c) - b.l > m; });
      if (!fit.length) return null;
      const i = pick(fit), b = bars[i];
      return { bars, kind: 'tapPrice', target: b[key], tol: .1 * a[i], prompt: `Tap the price of the ${word} of the highlighted candle.`, overlays: [{ kind: 'focus', i }],
        reveal: [seg_(i - 3, i + 3, b[key], 'accent', word)], explain: `The highlighted candle is ${b.c > b.o ? 'bullish, so it opened at the bottom of the body and closed at the top' : 'bearish, so it opened at the top of the body and closed at the bottom'}. The wicks mark the high and the low.` };
    });
  }),
  d('session', 'Basics', 'Name the session', 'Beginner', async () => {
    const want = pick([...Object.keys(WINDOWS), 'Outside all three']);
    for (let t = 0; t < 30; t++) {
      const s = await dayBars(15, ['NQ', 'ES', 'GC']);
      const end = s.today.findIndex(b => pt(b.t) >= 660); if (end < 56) continue;
      const bars = s.today.slice(0, end);
      const fits = bars.map((b, i) => [i, pt(b.t)]).filter(([i, m]) => i > 3 && (want === 'Outside all three' ? !Object.values(WINDOWS).some(([a, z]) => m >= a - 15 && m < z + 15) : m >= WINDOWS[want][0] + 15 && m < WINDOWS[want][1] - 15));
      if (!fits.length) continue;
      const [i, m] = pick(fits);
      return { ...meta(s), bars, kind: 'choice', prompt: `Which session window did the highlighted candle open in? Times on the chart are ${zoneName()} time.`, overlays: [{ kind: 'focus', i }],
        options: [...Object.keys(WINDOWS), 'Outside all three'].map(v => [v, v]), answer: want, reveal: [],
        explain: `It opened at ${inZone(m)}. ${Object.entries(WINDOWS).map(([n, [a, z]]) => `${n} ${inZone(a)} to ${inZone(z)}`).join(', ')}.` };
    }
    return none();
  }),
  d('draw-asia', 'Mark up', 'Draw a session range', 'Beginner', async () => {
    const name = pick(['Asia', 'London']), [from, to] = WINDOWS[name];
    for (let t = 0; t < 30; t++) {
      const s = await dayBars(15, ['NQ', 'ES', 'GC']);
      const end = s.today.findIndex(b => pt(b.t) >= 480); if (end < 48) continue;
      const bars = s.today.slice(0, end), idx = bars.map((b, i) => [pt(b.t), i]).filter(([m]) => m >= from && m < to).map(x => x[1]);
      if (idx.length < (to - from) / 15 - 1) continue;
      const part = idx.map(i => bars[i]), bot = lows(part), top = highs(part), z = { bot, top, from: idx[0], to: idx[idx.length - 1] };
      return { ...meta(s), bars, kind: 'draw', tool: 'rect', zone: z, prompt: `Box the ${name} range: ${inZone(from)} to ${inZone(to)} ${zoneName()} time, highest high to lowest low.`,
        reveal: [box(z.from, z.to, bot, top, 'accent', `${name} range`)], explain: 'A session range runs from its highest wick to its lowest wick. Its high and low become liquidity for later in the day.' };
    }
    return none();
  }),
  d('draw-pdh', 'Mark up', 'Draw yesterday\u2019s high or low', 'Beginner', async () => {
    const high = Math.random() < .5;
    for (let t = 0; t < 30; t++) {
      const s = await dayBars(30, ['NQ', 'ES', 'GC']);
      const end = s.today.findIndex(b => pt(b.t) >= 600);
      if (end < 20 || s.prior.length < 40) continue;
      const bars = [...s.prior, ...s.today.slice(0, end)], line = high ? highs(s.prior) : lows(s.prior), at = s.prior.findIndex(b => (high ? b.h : b.l) === line), a = E.atr(bars);
      return { ...meta(s), bars, kind: 'draw', tool: 'hline', line, tol: a[a.length - 1] * .25, prompt: `The highlighted candle starts today. Draw a line at yesterday\u2019s ${high ? 'high' : 'low'}.`,
        overlays: [{ kind: 'focus', i: s.prior.length, label: 'Today' }], reveal: [seg_(at, undefined, line, 'accent', high ? 'PDH' : 'PDL')], explain: 'The futures day runs from 18:00 to 17:00 New York time. Yesterday\u2019s high and low are obvious places for stops to rest.' };
    }
    return none();
  }),
  d('draw-sd', 'Mark up', 'Draw the supply or demand zone', 'Intermediate', () => search([5, 15, 60], 40, bars => {
    const a = E.atr(bars), found = E.sdPatterns(bars).filter(p => p.s > 10 && p.e < 32); if (found.length !== 1) return null;
    const p = found[0]; if (p.top - p.bot < .5 * a[p.s]) return null;
    const word = p.demand ? 'demand' : 'supply';
    return { bars, kind: 'draw', tool: 'rect', zone: { bot: p.bot, top: p.top, from: p.s, to: p.e }, prompt: `A base is marked before a strong ${p.demand ? 'rally' : 'drop'}. Draw its ${word} zone.`,
      overlays: [{ kind: 'focus', i: p.s, label: 'Base' }], reveal: [box(p.s, undefined, p.bot, p.top, p.demand ? 'up' : 'down', `${word} zone`)],
      explain: p.demand ? 'Demand runs from the lowest wick of the base to the top of its bodies.' : 'Supply runs from the highest wick of the base to the bottom of its bodies.' };
  }, 160)),
  d('label-swing', 'Structure', 'HH, HL, LH or LL', 'Beginner', () => {
    const want = pick(['HH', 'HL', 'LH', 'LL']);
    return search([5, 15, 60], 50, (bars, s, a) => {
      const atr = E.atr(bars), sw = swingsIn(E.smc(s.bars).swings, a, bars.length);
      for (let j = sw.length - 1; j >= 0; j--) {
        const p = sw[j]; if (p.label !== want || p.i < 8) continue;
        const prev = sw.slice(0, j).reverse().find(x => x.type === p.type);
        if (!prev || prev.i < 1 || Math.abs(p.price - prev.price) < .4 * atr[p.i]) continue;
        const pos = p.type === 'H' ? 'above' : 'below', word = p.type === 'H' ? 'high' : 'low';
        return { bars: bars.slice(0, p.at + 1), kind: 'choice', prompt: `Compare the swing ${word} marked "?" with the one before it. What is it?`,
          overlays: [mark(prev.i, pos, 'ink', 'previous'), mark(p.i, pos, 'accent', '?')], options: [['HH', 'Higher high (HH)'], ['HL', 'Higher low (HL)'], ['LH', 'Lower high (LH)'], ['LL', 'Lower low (LL)']], answer: want,
          reveal: [seg_(prev.i, p.i, prev.price, 'accent', `previous ${word}`)], explain: `It is a swing ${word}, and it sits ${p.price > prev.price ? 'above' : 'below'} the previous swing ${word}.` };
      }
      return null;
    });
  }),
  d('tap-bos', 'Structure', 'Spot the break of structure', 'Intermediate', () => search([5, 15, 60], 50, (bars, s, a) => {
    const all = eventsIn(E.smc(s.bars).events, a, bars.length).filter(e => e.type === 'BOS'); if (all.length !== 1 || all[0].k <= 20 || all[0].from < 0) return null;
    if (!majorAgrees(s.bars, all[0].k + a, 'BOS', all[0].dir)) return null;
    const e = all[0];
    return { bars, kind: 'tapOne', targets: [e.k], prompt: 'Tap the candle that printed the break of structure.', reveal: [seg_(e.from, e.k, e.price, e.dir, 'BOS'), { kind: 'focus', i: e.k }],
      explain: 'A break of structure is a close beyond a confirmed swing in the direction structure was already going.' };
  }, 160)),
  d('dtr-h4', 'DTR', 'Read the H4 phase', 'Intermediate', () => {
    const want = pick(['delivering', 'retracing', 'resuming']), long = Math.random() < .5, sign = long ? 1 : -1;
    return search([240], 24, (_, s) => {
     // try many places in the loaded months, so the rarer phases turn up too
     for (const from of shuffle(Array.from({ length: Math.max(0, s.bars.length - 25) }, (_, i) => i))) {
      const bars = s.bars.slice(from, from + 24), a = E.atr(bars), n = bars.length - 1, c = bars[n], p = bars[n - 1];
      if (h4Phase(bars, sign) !== want || Math.abs(c.c - c.o) < .4 * a[n]) continue;
      // only clear examples: a visible move with the macro, and margins nobody has to squint at
      const lead = (bars[want === 'delivering' ? n : n - 2].c - bars[n - 10].c) * sign;
      if (lead < 1.5 * a[n]) continue;
      if (want === 'delivering' && ((p.c - p.o) * sign <= 0 || (c.c - p.c) * sign < .25 * a[n])) continue;
      if (want === 'retracing' && (c.c - p.c) * sign > -.25 * a[n]) continue;
      if (want === 'resuming' && (Math.abs(p.c - p.o) < .3 * a[n] || (c.c - p.o) * sign < .1 * a[n])) continue;
      return { bars, kind: 'choice', prompt: `Your macro is ${long ? 'bullish' : 'bearish'}. Which H4 phase is at the right edge?`,
        options: [['delivering', 'Active delivery'], ['retracing', 'Retracement'], ['resuming', 'Potential resumption']], answer: want,
        reveal: [{ kind: 'focus', i: n - 1 }, { kind: 'focus', i: n }],
        explain: want === 'delivering' ? `Price is already traveling ${long ? 'up' : 'down'}: candle after candle closing further with the macro.` : want === 'retracing' ? 'The macro move is being pulled back. A retracement is allowed by the method: note it, and let M30 and M3 time the turn.' : 'A candle with the macro has closed back through the whole body of the last counter candle. That is the engulfing or supporting candle the method looks for. It is potential, not proof.' };
     }
     return null;
    }, 160);
  }),
  d('dtr-valid', 'DTR', 'Is the displacement still valid?', 'Intermediate', () => legDrill(pick(['valid', 'invalid']))),
  d('orb-side', 'ORB', 'Which side may you trade?', 'Beginner', async () => {
    const want = pick(['long', 'short', 'none']);
    let spare = null;
    const q = await openingRange(async (s0, bars, lo, hi, or) => {
      const s = { ...s0, m1: await D.loadWindow(s0.sym, s0.day.d, 1) };   // the 20-day average needs the month before
      const i = s.m1.findIndex(b => b.t >= or[2].t), closes = priorCloses(s.m1, i);
      if (closes.length !== 20) return null;
      const avg = closes.reduce((a, b) => a + b, 0) / 20, y = closes[19], color = Math.sign(or[2].c - or[0].o), trend = Math.sign(y - avg);
      if (Math.abs(y - avg) < .001 * y || Math.abs(or[2].c - or[0].o) < (hi - lo) * .12) return null;
      const got = trend > 0 && color > 0 ? 'long' : trend < 0 && color < 0 ? 'short' : 'none';
      const out = { ...meta(s), bars: bars.slice(0, 21), kind: 'choice', prompt: `Yesterday closed ${fx(y)}. Its 20-day average is ${fx(avg)}. The 09:30 to 09:45 ET range is boxed. What may you trade today?`,
        overlays: [box(18, 20, lo, hi, 'accent', 'Opening range')], options: [['long', 'Longs only'], ['short', 'Shorts only'], ['none', 'No trade today']], answer: got, reveal: [],
        explain: `The trend filter allows ${trend > 0 ? 'longs' : 'shorts'} (close ${trend > 0 ? 'above' : 'below'} average). The range candle is ${color > 0 ? 'green' : 'red'}. ${got === 'none' ? 'They disagree, so there is no trade.' : 'They agree.'}` };
      if (got === want) return out;
      spare = out; return null;
    }).catch(e => { if (spare) return spare; throw e; });
    return q;
  }),
  d('orb-plan', 'ORB', 'Place the ORB stop or target', 'Beginner', () => {
    const stop = Math.random() < .5;
    return openingRange((s, bars, lo, hi) => {
      const k = bars.findIndex((b, i) => i > 20 && (b.c > hi || b.c < lo)); if (k < 0 || k > 35) return null;
      const long = bars[k].c > hi, entry = bars[k].c, past = long ? entry - hi : lo - entry, tick = D.SYMBOLS[s.sym].tick, width = hi - lo;
      if (past > width / 2 || width < 20 * tick) return null;
      const sl = long ? lo - tick : hi + tick, tp = entry + (long ? 1 : -1) * Math.abs(entry - sl) * .5;
      return { ...meta(s), bars: bars.slice(0, k + 1), pad: .5, kind: 'tapPrice', target: stop ? sl : tp, tol: Math.max(2 * tick, width * .07),
        prompt: stop ? `You enter ${long ? 'long' : 'short'} on the highlighted breakout close. Tap where the stop goes.` : `You enter ${long ? 'long' : 'short'} at ${fx(entry)} with the stop at ${fx(sl)}. Tap the playbook target.`,
        overlays: [box(18, 20, lo, hi, 'accent', 'Opening range'), { kind: 'focus', i: k }, ...(stop ? [] : [seg_(18, undefined, sl, 'down', 'Stop')])],
        reveal: [seg_(k - 4, undefined, stop ? sl : tp, 'accent', stop ? 'Stop' : 'Target 0.5R')],
        explain: stop ? 'The stop sits one tick beyond the other side of the opening range.' : `The risk is ${fx(Math.abs(entry - sl))} points. The playbook targets half of that (0.5R): ${fx(tp)}.` };
    });
  }),
  d('rr', 'Risk', 'Reward to risk and break-even', 'Beginner', async () => {
    if (Math.random() < .35) {
      const r = pick([.5, 1, 2, 3, 4]), right = `${Math.round(100 / (1 + r))}%`;
      return choice('Risk math', `Your average winner is ${r}R and your average loser is 1R. What win rate breaks even before costs?`, right, shuffle([right, ...shuffle(['20%', '25%', '33%', '40%', '50%', '60%', '67%', '75%'].filter(v => v !== right)).slice(0, 3)]),
        `Break-even win rate = 1 / (1 + ${r}) = ${right}. Costs push the real figure higher.`);
    }
    const long = Math.random() < .5, entry = 5000 + rnd(400), risk = pick([4, 5, 8, 10, 20]), r = pick([1, 1.5, 2, 2.5, 3, 4, 5]), sg = long ? 1 : -1, right = `1:${r}`;
    return choice('Risk math', `${long ? 'Long' : 'Short'} from ${entry}, stop ${entry - sg * risk}, target ${entry + sg * risk * r}. What is the reward to risk?`, right,
      shuffle([right, ...shuffle(['1:0.5', '1:1', '1:1.5', '1:2', '1:2.5', '1:3', '1:4', '1:5'].filter(v => v !== right)).slice(0, 3)]),
      `Risk is ${risk} points, reward is ${risk * r} points. ${risk * r} / ${risk} = ${r}. ${r >= 3 ? 'It meets the 1:3 aim of MS-LSD and M15.' : r >= 1 ? 'Short of the 1:3 aim, but tradable when that is where structure sits.' : 'Under the 1:1 floor: pass.'}`);
  }),
  d('ticks', 'Risk', 'Ticks into dollars', 'Beginner', async () => {
    const sym = pick(['NQ', 'ES', 'GC']), spec = D.SYMBOLS[sym], size = pick(['micro', 'mini']), c = spec[size], n = pick([4, 8, 12, 20, 40, 60]), q = pick([1, 2, 3, 5]);
    const cash = v => `$${(Math.round(v * 100) / 100).toLocaleString('en-US')}`, val = n * spec.tick * c.point * q, right = cash(val);
    return choice('Risk math', `Price moves ${n} ticks in your favor with ${q} ${c.code}. One tick is ${spec.tick} points and ${c.code} is $${c.point} per point. What is the gross profit?`, right,
      shuffle([right, cash(val * 10), cash(val / 2), cash(val * 2)]), `${n} ticks x ${spec.tick} = ${fx(n * spec.tick)} points. ${fx(n * spec.tick)} x $${c.point} x ${q} = ${right}.`);
  }),
];
