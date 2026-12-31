// Rote drills. Every question is generated from real candles and graded by the rule engine.
import { trader } from './tradedrill.js';
import { h, icon, state, save, logRep, mastery, seg, head, toast } from './ui.js';
import { toolbar, place as placeOverlays } from './tools.js';
import * as D from './data.js';
import * as E from './engine.js';
import { Chart } from './chart.js';
import { CARDS } from './content.js';
import { HINTS } from './coach.js';
import { dtrScenes, cut, areaOverlays, legGlow, fibOverlays, gradeFib } from './dtrscene.js';
import { HANDS } from './hands.js';
export { gradeFib };
import { noteDecision, tierOf, TIERS, shortRate } from './metrics.js';
import { PATHS, pathKey, status, stepHref } from './path.js';
import { NEW_DRILLS } from './drills2.js';
import { sceneArt, tile, ring, tone, groupHead, bigIcon } from './art.js';
import { glyph } from './cards.js';
import { pieceSrc } from './ui.js';

export const rnd = n => Math.floor(Math.random() * n);
export const pick = a => a[rnd(a.length)];
export const shuffle = a => a.map(x => [Math.random(), x]).sort((p, q) => p[0] - q[0]).map(p => p[1]);
export const fx = (x, d = 2) => x.toFixed(d);

// Practice options. A timeframe choice applies to drills that work on any chart (more than one timeframe listed).
let opt = { sym: 'any', tf: 'auto' };
export const useOptions = o => (opt = { sym: o?.sym || 'any', tf: o?.tf || 'auto' });
export async function sample(tfs, len = 48, symbols = ['NQ', 'ES', 'GC']) {
  const sym = symbols.includes(opt.sym) ? opt.sym : pick(symbols), tf = tfs.length > 1 && opt.tf !== 'auto' ? +opt.tf : pick(tfs);
  const { days } = await D.loadDaily(sym);
  let day; do { day = days[30 + rnd(days.length - 32)]; } while (day.roll || day.n < 1000);
  const m1 = await D.loadWindow(sym, day.d, tf >= 60 ? 1 : 0);
  const bars = D.aggregate(m1, tf);
  const from = Math.max(0, bars.findIndex(b => D.tradingDay(b.t) === day.d));
  return { sym, tf, bars, from, len, m1, day, label: `${sym} ${D.TFS.find(x => x[0] === tf)[1]}` };
}
// Try random windows until `find` returns a question.
export async function search(tfs, len, find, tries = 60) {
  let s;
  for (let t = 0; t < tries; t++) {
    if (t % 8 === 0) s = await sample(tfs, len);
    const max = s.bars.length - len - 1; if (max < 1) continue;
    const a = rnd(max), q = find(s.bars.slice(a, a + len), s, a);
    if (q) return { tf: s.tf, label: s.label, sym: s.sym, decimals: s.sym === 'GC' ? 1 : 2, m1: s.m1, ...q };
  }
  throw new Error('Could not build a question, try again');
}
// A real DTR sequence of the wanted kind, from a random market month.
export async function dtrScene(kind) {
  for (let t = 0; t < 40; t++) {
    const s = await sample([3], 0), list = dtrScenes(s.m1).filter(x => x.kind === kind);
    if (list.length) { const sc = pick(list); return { s, sc, meta: { tf: 3, label: `${s.sym} 3m`, sym: s.sym, m1: s.m1, decimals: s.sym === 'GC' ? 1 : 2 } }; }
  }
  throw new Error('Could not build a question, try again');
}
const macroWord = sc => (sc.side === 'long' ? 'bullish' : 'bearish');
export const mark = (i, pos, color, label) => ({ kind: 'mark', i, pos, color, label });
export const box = (from, to, bot, top, color, label) => ({ kind: 'box', from, to, bot, top, color, label });
export const seg_ = (from, to, price, color, label, dash = true) => ({ kind: 'seg', from, to, price, color, label, dash });

// Swings, breaks and sweeps are read by the SMC engine over the whole loaded history, then cut to the window shown.
export const swingsIn = (all, a, len) => all.filter(p => p.i >= a && p.i < a + len && p.at < a + len).map(p => ({ ...p, i: p.i - a }));
export const eventsIn = (all, a, len) => all.filter(e => e.k >= a && e.k < a + len).map(e => ({ ...e, k: e.k - a, from: e.from - a }));
const biasBefore = (all, k) => { const e = all.filter(x => x.k < k && x.type !== 'sweep').pop(); return e ? e.dir : null; };
// Internal breaks are only asked about where the bigger picture tells the same story: a BOS or sweep while the
// major trend points the same way, a CHoCH only when the protected swing itself gave way.
export function majorAgrees(bars, k, type, bias) {
  const st = E.major(bars), want = bias === 'up' ? 1 : -1;
  if (E.major(bars.slice(0, k)).bias !== want) return false;
  return type !== 'CHoCH' || st.events.some(e => e.k === k && e.type === 'CHoCH');
}
const EVENT_WHY = { BOS: 'It closed beyond a confirmed swing in the direction structure was already going: continuation.', CHoCH: 'It closed beyond a confirmed swing against the direction structure was going: the first sign of a change in control.', sweep: 'Price wicked beyond the level but closed back inside. A wick is never a BOS or a CHoCH.' };
function swingDrill(type) {
  return () => search([5, 15, 60], 44, (bars, s, a) => {
    const sw = swingsIn(E.smc(s.bars).swings, a, bars.length), pos = type === 'H' ? 'above' : 'below', at = i => (type === 'H' ? bars[i].h : bars[i].l);
    const t = sw.filter(p => p.type === type && p.i >= 2);
    if (t.length < 3 || t.length > 7) return null;
    // never marked wrong: turns too close to the left edge, the newest unconfirmed extreme, and exact twins of a target
    const neutral = new Set([0, 1]);
    const lastAt = sw.length ? sw[sw.length - 1].i : 0;
    let best = null; for (let i = lastAt + 1; i < bars.length; i++) if (best === null || (type === 'H' ? at(i) > at(best) : at(i) < at(best))) best = i;
    if (best !== null) for (let i = lastAt + 1; i < bars.length; i++) if (at(i) === at(best)) neutral.add(i);
    for (const p of t) for (let i = Math.max(0, p.i - 3); i <= Math.min(bars.length - 1, p.i + 3); i++) if (i !== p.i && at(i) === p.price) neutral.add(i);
    return { bars, kind: 'tapMany', targets: t.map(p => p.i), neutral: [...neutral].filter(i => !t.some(p => p.i === i)), pos, prompt: `Tap every confirmed swing ${type === 'H' ? 'high' : 'low'}.`,
      reveal: sw.map(p => mark(p.i, p.type === 'H' ? 'above' : 'below', 'ink', p.label)),
      explain: `A swing ${type === 'H' ? 'high' : 'low'} is confirmed once three candles in a row fail to go ${type === 'H' ? 'above' : 'below'} it. Highs and lows alternate, and one-candle wiggles are ignored. The newest extreme is not confirmed yet, so it is not scored.` };
  });
}
export const DRILLS = [
  { id: 'highs', group: 'Structure', name: 'Swing highs', level: 'Beginner', make: swingDrill('H') },
  { id: 'lows', group: 'Structure', name: 'Swing lows', level: 'Beginner', make: swingDrill('L') },
  { id: 'trend', group: 'Structure', name: 'Uptrend, downtrend or range', level: 'Beginner', make: () => {
    const want = pick(['up', 'down', 'range']), options = [['up', 'Uptrend (bullish)'], ['down', 'Downtrend (bearish)'], ['range', 'Range (no trend)']];
    const prompt = 'What is structure doing on this chart?';
    return search([5, 15, 60], 70, (bars, s, a) => {
      const swings = E.smc(bars).swings, marks = swings.map(p => mark(p.i, p.type === 'H' ? 'above' : 'below', 'ink', p.label));
      const range = E.rangeOf(bars);
      if (want === 'range') {
        // a box inside the window, and no trend readable from the last two highs and lows
        if (!range || E.trendFrom(swings) !== 'range') return null;
        return { bars, kind: 'choice', prompt, options, answer: want,
          reveal: [...marks.filter(m => m.i >= range.from).map(m => ({ ...m, label: m.pos === 'above' ? 'H' : 'L' })), seg_(range.from, undefined, range.top, 'accent', 'Range high'), seg_(range.from, undefined, range.bot, 'accent', 'Range low')],
          explain: 'The highs stop at about the same price and so do the lows, and no candle has closed outside. A break inside a range does not make a trend. Wait for a close outside it.' };
      }
      // Only charts where every read agrees: the visible window, the full history and the HH/HL or LH/LL pattern.
      const st = E.major(bars), s2 = want === 'up' ? 1 : -1;
      if (range || st.bias !== s2 || !st.protected || E.trendFrom(swings) !== want || E.major(s.bars.slice(0, a + bars.length)).bias !== s2) return null;
      const ev = st.events[st.events.length - 1];
      return { bars, kind: 'choice', prompt, options, answer: want,
        reveal: [...marks, seg_(ev.from, ev.k, ev.price, ev.dir, ev.type), seg_(st.protected.i, undefined, st.protected.price, 'accent', want === 'up' ? 'Protected low' : 'Protected high')],
        explain: want === 'up' ? 'Higher highs and higher lows, and no close below the protected low. Small breaks down inside a pullback do not change the trend.' : 'Lower highs and lower lows, and no close above the protected high. Small breaks up inside a bounce do not change the trend.' };
    }, 320);
  } },
  { id: 'tap-protected', group: 'Structure', name: 'Tap the swing that flips the trend', level: 'Intermediate', make: () => search([5, 15, 60], 70, (bars, s, a) => {
    const st = E.major(bars), p = st.protected;
    if (!st.bias || !p || p.i < 4 || p.i > bars.length - 10 || E.rangeOf(bars) || E.major(s.bars.slice(0, a + bars.length)).bias !== st.bias) return null;
    const at = i => (st.bias > 0 ? bars[i].l : bars[i].h), ev = st.events[st.events.length - 1];
    const targets = bars.map((b, i) => i).filter(i => Math.abs(i - p.i) <= 1 && at(i) === p.price);
    if (!targets.length) return null;
    return { bars, kind: 'tapOne', targets, prompt: 'Tap the swing that protects this trend: the one a candle would have to close beyond to flip it.',
      reveal: [seg_(p.i, undefined, p.price, 'accent', st.bias > 0 ? 'Protected low' : 'Protected high'), ...(ev && ev.from >= 0 ? [seg_(ev.from, ev.k, ev.price, ev.dir, ev.type)] : []), { kind: 'focus', i: p.i }],
      explain: `The trend is ${st.bias > 0 ? 'up' : 'down'}. The protected ${st.bias > 0 ? 'low' : 'high'} is the swing that launched the last break of structure. Smaller swings inside the move do not count.` };
  }, 240) },
  { id: 'pullback', group: 'Structure', name: 'Pullback or change of trend', level: 'Intermediate', make: () => {
    const changed = Math.random() < .5, side = pick([1, -1]);
    return search([5, 15, 60], 70, (bars, s, a) => {
      const inner = E.smc(s.bars).events, outer = E.major(s.bars).events;
      for (let k = a + 40; k < a + bars.length; k++) {
        const flip = outer.find(e => e.k === k && e.type === 'CHoCH'), end = k - a;
        const e = changed ? flip : inner.find(x => x.k === k && x.type === 'CHoCH' && x.dir === (side > 0 ? 'down' : 'up'));
        if (!e || (changed && (e.dir === 'up') === (side > 0))) continue;
        // the trend and its protected swing as they stood before this candle, readable from the chart shown
        const before = E.major(s.bars.slice(0, k)), shown = E.major(bars.slice(0, end));
        if (before.bias !== side || shown.bias !== side || !before.protected || !shown.protected || before.protected.price !== shown.protected.price) continue;
        const p = shown.protected, x = E.atr(bars)[end];
        if (!changed && (flip || (s.bars[k].c - p.price) * side < .5 * x)) continue;
        if (changed && (p.price - s.bars[k].c) * side < .2 * x) continue;
        const up = side > 0;
        return { bars: bars.slice(0, end + 1), kind: 'choice', prompt: `The trend was ${up ? 'up' : 'down'}. The last candle closed ${up ? 'below a recent low' : 'above a recent high'}. Is this a pullback, or has the trend changed?`,
          options: [['pullback', `Pullback: still ${up ? 'an uptrend' : 'a downtrend'}`], ['changed', 'Change of character: the trend is in question']], answer: changed ? 'changed' : 'pullback',
          overlays: [{ kind: 'focus', i: end }],
          reveal: [seg_(p.i, undefined, p.price, 'accent', up ? 'Protected low' : 'Protected high'), seg_(e.from - a, end, e.price, 'ink', changed ? 'Broken' : 'Minor level')],
          explain: changed ? `It closed beyond the protected ${up ? 'low' : 'high'}, the swing that launched the last break of structure. That is a change of character. It takes a further break ${up ? 'down' : 'up'} to confirm the new trend.`
            : `It only broke a minor swing inside the move. The protected ${up ? 'low' : 'high'} still holds, so the trend has not changed.` };
      }
      return null;
    }, 160);
  } },
  { id: 'bos', group: 'Structure', name: 'BOS, CHoCH or sweep', level: 'Intermediate', make: () => {
    const want = pick(['BOS', 'CHoCH', 'sweep']);
    return search([5, 15, 60], 70, (bars, s, a) => {
      const all = E.smc(s.bars).events, e = eventsIn(all, a, bars.length).find(x => x.type === want && x.k >= 35 && x.from >= 0);
      if (!e) return null;
      const bias = biasBefore(all, e.k + a); if (!bias || all.filter(x => x.k === e.k + a).length !== 1) return null;
      if (!majorAgrees(s.bars, e.k + a, want, bias)) return null;
      const up = e.dir === 'up';
      return { bars: bars.slice(0, e.k + 1), kind: 'choice', prompt: `Structure was ${bias === 'up' ? 'bullish' : 'bearish'}. What did the last candle do at the marked swing ${up ? 'high' : 'low'}?`,
        overlays: [seg_(e.from, undefined, e.price, 'ink', `Swing ${up ? 'high' : 'low'}`), { kind: 'focus', i: e.k }],
        options: [['BOS', 'Break of structure'], ['CHoCH', 'Change of character'], ['sweep', 'Liquidity sweep']], answer: want, explain: EVENT_WHY[want] };
    });
  } },
  { id: 'liquidity', group: 'Liquidity', name: 'Equal highs and lows', level: 'Intermediate', make: () => search([5, 15], 48, bars => {
    const found = E.equalLevels(bars).filter(x => x.idx[x.idx.length - 1] - x.idx[0] >= 3), lv = found.filter(x => !x.taken); if (!lv.length || lv.length > 4) return null;
    const g = pick(lv);
    const conv = state.settings.bsl === 'conventional';
    const side = g.type === 'H' ? (conv ? 'buy-side' : 'sell-side') : (conv ? 'sell-side' : 'buy-side');
    const all = lv.filter(x => x.type === g.type).flatMap(x => x.idx);
    const neutral = E.equalLevels(bars).filter(x => x.type === g.type).flatMap(x => x.idx).filter(i => !all.includes(i));
    return { bars, kind: 'tapMany', targets: all, neutral, pos: g.type === 'H' ? 'above' : 'below', prompt: `Tap the candles forming equal ${g.type === 'H' ? 'highs' : 'lows'} that have not been traded through yet (resting ${side} liquidity).`,
      reveal: lv.filter(x => x.type === g.type).map(x => seg_(x.idx[0], undefined, x.price, 'accent', g.type === 'H' ? 'EQH' : 'EQL')),
      explain: `Two or more swing ${g.type === 'H' ? 'highs' : 'lows'} within 0.10 ATR of each other, not traded through since. Stops cluster just beyond, so price is often drawn to it.` };
  }) },
  { id: 'fvg', group: 'Zones', name: 'Fair value gaps', level: 'Beginner', make: () => search([3, 5, 15], 36, bars => {
    const all = E.fvgs(bars), big = all.filter(g => g.size >= .25);
    if (big.length < 2 || big.length > 5) return null;
    return { bars, kind: 'tapMany', targets: big.map(g => g.i), neutral: all.filter(g => g.size < .25).map(g => g.i), pos: 'above', prompt: 'Tap the middle candle of every fair value gap.',
      reveal: big.map(g => box(g.i - 1, g.i + 1, g.bot, g.top, g.dir, 'FVG')),
      explain: 'Bullish: the high of candle 1 is below the low of candle 3. Bearish: the low of candle 1 is above the high of candle 3. Tiny gaps under 0.25 ATR are not scored either way.' };
  }) },
  { id: 'ob', group: 'Zones', name: 'Find the order block', level: 'Intermediate', make: () => search([5, 15, 60], 50, bars => {
    const z = E.orderBlocks(bars).find(z => z.d > 25 && z.d < 44); if (!z) return null;
    const idx = []; for (let i = z.s; i <= z.e; i++) idx.push(i);
    return { bars, kind: 'tapOne', targets: idx, prompt: `A ${z.dir === 'up' ? 'bullish' : 'bearish'} displacement broke the marked swing. Tap a candle inside the order block that started it.`,
      overlays: [seg_(z.levelFrom, z.d, z.level, 'ink', 'Broken swing')],
      reveal: [box(z.s, undefined, z.bot, z.top, z.dir, z.dir === 'up' ? 'Bullish OB' : 'Bearish OB'), { kind: 'focus', i: z.d }],
      explain: 'The order block is the compression cluster immediately before the displacement candle (1.5 ATR or larger) that left a fair value gap and closed beyond a swing. The zone runs wick to wick.' };
  }) },
  { id: 'zonestate', group: 'Zones', name: 'Fresh, tapped or broken', level: 'Intermediate', make: () => {
    const want = pick(['fresh', 'tapped', 'broken']);
    return search([5, 15, 60], 70, bars => {
      const atr = E.atr(bars);
      const z = E.orderBlocks(bars).find(z => {
        if (!(z.d < 50 && z.d > 8) || (z.broken !== null ? 'broken' : z.tapped !== null ? 'tapped' : 'fresh') !== want) return false;
        const up = z.dir === 'up', after = bars.slice(z.d + 1), m = atr[z.d] * .1;
        const depth = Math.max(...after.map(b => up ? z.top - b.l : b.h - z.bot));        // how far in price came
        const past = Math.max(...after.map(b => up ? z.bot - b.c : b.c - z.top));         // how far a close went through
        return want === 'fresh' ? depth < -m : want === 'tapped' ? depth > m && past < -m / 2 : past > m;
      });
      if (!z) return null;
      return { bars, kind: 'choice', prompt: 'What is the state of this zone at the right edge?', overlays: [box(z.s, undefined, z.bot, z.top, 'accent', z.dir === 'up' ? 'Demand' : 'Supply')],
        options: [['fresh', 'Fresh, not revisited'], ['tapped', 'Tapped, still valid'], ['broken', 'Broken, closed through']], answer: want,
        reveal: want === 'broken' ? [{ kind: 'focus', i: z.broken }] : want === 'tapped' ? [{ kind: 'focus', i: z.tapped }] : [],
        explain: 'Any wick into the zone is a tap. Only a close beyond the far side breaks it, at which point it can act as a breaker in the other direction.' };
    });
  } },
  { id: 'sd', group: 'Zones', name: 'Supply and demand patterns', level: 'Beginner', make: () => search([5, 15, 60], 36, bars => {
    const p = E.sdPatterns(bars).find(p => p.s > 12 && p.e < 30); if (!p) return null;
    return { bars, kind: 'choice', prompt: 'Which pattern formed around the highlighted base?', overlays: [box(p.s, p.e, Math.min(...bars.slice(p.s, p.e + 1).map(b => b.l)), Math.max(...bars.slice(p.s, p.e + 1).map(b => b.h)), 'accent', 'Base')],
      options: [['RBR', 'Rally, Base, Rally'], ['DBR', 'Drop, Base, Rally'], ['RBD', 'Rally, Base, Drop'], ['DBD', 'Drop, Base, Drop']], answer: p.code,
      reveal: [box(p.s, undefined, p.bot, p.top, p.demand ? 'up' : 'down', p.demand ? 'Demand zone' : 'Supply zone')],
      explain: `The move into the base and the move out name the pattern. Leaving upward makes it demand, leaving downward makes it supply. Demand is drawn from the lowest wick to the top of the bodies, supply from the highest wick to the bottom of the bodies.` };
  }) },
  { id: 'premium', group: 'Zones', name: 'Premium or discount', level: 'Beginner', make: () => search([15, 60], 48, bars => {
    const lo = Math.min(...bars.map(b => b.l)), hi = Math.max(...bars.map(b => b.h)), pos = (bars[bars.length - 1].c - lo) / (hi - lo);
    const ans = pos > .6 ? 'premium' : pos < .4 ? 'discount' : null; if (!ans) return null;
    return { bars, kind: 'choice', prompt: 'Within the range shown, where is current price?', overlays: [seg_(0, undefined, hi, 'ink', 'Range high'), seg_(0, undefined, lo, 'ink', 'Range low')],
      options: [['premium', 'Premium (look to sell)'], ['discount', 'Discount (look to buy)']], answer: ans, reveal: [seg_(0, undefined, (hi + lo) / 2, 'accent', '50%')],
      explain: `Price sits ${Math.round(pos * 100)}% up the range. Above 50% is premium, below 50% is discount.` };
  }) },
  { id: 'dtrmid', group: 'DTR', name: 'Draw the M30 midpoint', level: 'Beginner', make: () => search([30], 24, bars => {
    const a = E.atr(bars), i = bars.length - 6 - rnd(6), b = bars[i];
    if (Math.abs(b.c - b.o) < a[i] * 1.1 || b.h - b.l - Math.abs(b.c - b.o) < a[i] * .2) return null;
    const mid = E.midpoint(b);
    return { bars: bars.slice(0, i + 1), kind: 'draw', tool: 'hline', magnet: false, line: mid, tol: Math.max(Math.abs(b.c - b.o) * .08, a[i] * .1), prompt: 'Draw a line at the DTR area of interest on the highlighted M30 candle.',
      overlays: [{ kind: 'focus', i }], reveal: [seg_(i - 6, undefined, mid, 'accent', 'Body midpoint'), seg_(i - 1, i + 1, b.o, 'ink', 'Open'), seg_(i - 1, i + 1, b.c, 'ink', 'Close')],
      explain: 'Half way up the BODY: between the open and the close. The wicks are left out.' };
  }, 240) }, // a large body with real wicks is rare enough to need more tries
  { id: 'dtr50', group: 'DTR', name: 'Draw the M3 fib', level: 'Intermediate', make: async () => {
    const { sc, meta } = await dtrScene('valid'), w = cut(meta.m1, sc, sc.e + 2 + rnd(Math.max(1, sc.touch - sc.e - 2)));
    return { ...meta, bars: w.bars, kind: 'draw', tool: 'fib', fib: { o: sc.o, c: sc.c, level: sc.level },
      prompt: `Macro is ${macroWord(sc)}. Draw the fib on the glowing displacement: drag from the body where it starts to the body where it ends.`,
      overlays: [...areaOverlays(sc), legGlow(w)], reveal: fibOverlays(w, sc),
      explain: `Body extreme to body extreme: ${fx(sc.o, meta.decimals)} to ${fx(sc.c, meta.decimals)}, so the 0.50 is ${fx(sc.level, meta.decimals)}. Then wait for price to come back to it and for that candle to close.` };
  } },
  { id: 'dtrbe', group: 'DTR', name: 'Halfway breakeven', level: 'Beginner', make: async () => {
    const long = Math.random() < .5, entry = 20000 + rnd(400) * .25 * 8, dist = (20 + rnd(60)) * 2, target = entry + (long ? dist : -dist), ans = (entry + target) / 2;
    const opts = shuffle([ans, entry + (ans - entry) * 1.5, entry + (ans - entry) * .5, entry + (ans - entry) * .764]).map(v => [fx(v), fx(v)]);
    return { kind: 'choice', label: 'DTR management', prompt: `You are ${long ? 'long' : 'short'} from ${fx(entry)} with a target of ${fx(target)}. At what price does your stop move to entry?`, options: opts, answer: fx(ans),
      explain: '(entry + target) / 2. When price reaches the halfway point, move the stop to entry.' };
  } },
  { id: 'orb', group: 'ORB', name: 'Opening range breakout', level: 'Beginner', make: async () => {
    for (let t = 0; t < 40; t++) {
      const s = await sample([5], 0, ['NQ', 'ES']), day = s.bars.filter(b => D.tradingDay(b.t) === s.day.d);
      const i0 = day.findIndex(b => D.etMin(b.t) === 570); if (i0 < 20 || day.length < i0 + 30) continue;
      const bars = day.slice(i0 - 18, i0 + 27), or = bars.slice(18, 21), hi = Math.max(...or.map(b => b.h)), lo = Math.min(...or.map(b => b.l));
      const k = bars.findIndex((b, i) => i > 20 && (b.c > hi || b.c < lo)); if (k < 0 || k > 35) continue; // closes by 11:00
      return { tf: 5, label: s.label, sym: s.sym, m1: s.m1, bars, kind: 'tapOne', targets: [k], prompt: 'The 09:30 to 09:45 ET range is boxed. Tap the first candle that confirms a breakout.',
        overlays: [box(18, 20, lo, hi, 'accent', 'Opening range'), seg_(20, undefined, hi, 'ink', 'OR high'), seg_(20, undefined, lo, 'ink', 'OR low')],
        reveal: [{ kind: 'focus', i: k }], explain: 'A breakout needs a candle close outside the range. Wicks through the level do not count.' };
    }
    throw new Error('Could not build a question, try again');
  } },
  { id: 'tap-sweep', group: 'Liquidity', name: 'Spot the sweep', level: 'Intermediate', make: () => search([5, 15], 44, (bars, s, a) => {
    const ev = eventsIn(E.smc(s.bars).events, a, bars.length).filter(e => e.type === 'sweep'); if (ev.length !== 1 || ev[0].from < 0 || ev[0].k <= 15) return null;
    return { bars, kind: 'tapOne', targets: [ev[0].k], prompt: 'Tap the candle that swept a confirmed swing: traded through it and closed back.', reveal: [seg_(ev[0].from, ev[0].k, ev[0].price, 'accent', 'Swept'), { kind: 'focus', i: ev[0].k }], explain: 'A sweep trades beyond the level and closes back on the original side. Find the level first, then the wick.' };
  }) },
  { id: 'tap-choch', group: 'Structure', name: 'Spot the change of character', level: 'Intermediate', make: () => search([5, 15, 60], 50, (bars, s, a) => {
    const all = E.smc(s.bars).events, ch = eventsIn(all, a, bars.length).filter(e => e.type === 'CHoCH'); if (ch.length !== 1 || ch[0].k <= 20 || ch[0].from < 0 || !biasBefore(all, ch[0].k + a) || !majorAgrees(s.bars, ch[0].k + a, 'CHoCH', biasBefore(all, ch[0].k + a))) return null;
    const e = ch[0];
    return { bars, kind: 'tapOne', targets: [e.k], prompt: 'Tap the candle that printed the change of character.', reveal: [seg_(e.from, e.k, e.price, e.dir, 'CHoCH'), { kind: 'focus', i: e.k }], explain: 'The first candle to close beyond the swing that was protecting the trend. A break of a smaller swing inside a pullback does not count.' };
  }, 240) },
  { id: 'tap-displacement', group: 'DTR', name: 'Spot the displacement', level: 'Beginner', make: async () => {
    const { sc, meta } = await dtrScene('valid'), end = sc.e + 2 + rnd(Math.max(1, sc.touch - sc.e - 2)), w = cut(meta.m1, sc, end), targets = [];
    for (let i = w.s; i <= w.e; i++) { const b = w.bars[i]; if ((b.c - b.o) * (sc.side === 'long' ? 1 : -1) > 0) targets.push(i); }
    return { ...meta, bars: w.bars, kind: 'tapOne', targets,
      prompt: `Macro is ${macroWord(sc)}. Price tapped the half point of the M30 area. Tap a candle in the ${macroWord(sc)} displacement that launched from it.`,
      overlays: areaOverlays(sc), reveal: [legGlow(w), ...fibOverlays(w, sc)],
      explain: `The displacement is the whole glowing leg, ${targets.length} candle${targets.length > 1 ? 's' : ''} moving with the macro, straight out of the M30 area. Any candle in it counts. It is ${fx(sc.size / sc.atr, 1)} times the average 3m candle range.` };
  } },
  { id: 'draw-fvg', group: 'Mark up', name: 'Draw the fair value gap', level: 'Beginner', make: () => search([3, 5, 15], 36, bars => {
    const pts = x => x.top - x.bot, g = E.fvgs(bars).sort((x, y) => pts(y) - pts(x)); if (!g.length || g[0].size < .7 || (g[1] && pts(g[0]) < pts(g[1]) * 1.4)) return null;
    const z = g[0];
    return { bars, kind: 'draw', tool: 'rect', zone: { bot: z.bot, top: z.top, from: z.i - 1, to: z.i + 1 }, prompt: 'Draw a box over the largest fair value gap: drag from one corner to the opposite corner.', reveal: [box(z.i - 1, z.i + 6, z.bot, z.top, z.dir, 'FVG')], explain: 'The box runs from the wick of candle 1 to the wick of candle 3, not over the whole middle candle.' };
  }) },
  { id: 'draw-ob', group: 'Mark up', name: 'Draw the order block', level: 'Intermediate', make: () => search([5, 15, 60], 50, bars => {
    const z = E.orderBlocks(bars).find(z => z.d > 25 && z.d < 44); if (!z) return null;
    return { bars, kind: 'draw', tool: 'rect', zone: { bot: z.bot, top: z.top, from: z.s, to: z.e }, prompt: `A ${z.dir === 'up' ? 'bullish' : 'bearish'} displacement broke the marked swing. Draw the order block wick to wick.`, overlays: [seg_(z.levelFrom, z.d, z.level, 'ink', 'Broken swing')], reveal: [box(z.s, undefined, z.bot, z.top, z.dir, 'Order block')], explain: 'Box the compression cluster just before the displacement, from its highest wick to its lowest wick.' };
  }) },
  { id: 'draw-liq', group: 'Mark up', name: 'Draw the liquidity line', level: 'Beginner', make: () => search([5, 15], 48, bars => {
    const lv = E.equalLevels(bars).filter(x => !x.taken); if (lv.length !== 1) return null;
    const g = lv[0], a = E.atr(bars);
    return { bars, kind: 'draw', tool: 'hline', line: g.price, tol: a[a.length - 1] * .2, prompt: 'Draw a horizontal line at the equal highs or equal lows that have not been traded through yet.', reveal: [seg_(g.idx[0], undefined, g.price, 'accent', g.type === 'H' ? 'Equal highs' : 'Equal lows')], explain: 'Two or more turns at almost the same price. Stops are likely resting just beyond.' };
  }) },
  { id: 'draw-half', group: 'Mark up', name: 'Draw the 50% line', level: 'Beginner', make: () => search([15, 60], 48, bars => {
    const lo = Math.min(...bars.map(b => b.l)), hi = Math.max(...bars.map(b => b.h)), mid = (hi + lo) / 2;
    return { bars, kind: 'draw', tool: 'hline', line: mid, tol: (hi - lo) * .045, prompt: 'Draw the equilibrium: the 50% level between the marked high and low.', overlays: [seg_(0, undefined, hi, 'ink', 'High'), seg_(0, undefined, lo, 'ink', 'Low')], reveal: [seg_(0, undefined, mid, 'accent', '50%')], explain: '(high + low) / 2. Above it is premium, below it discount.' };
  }) },
  { id: 'draw-or', group: 'Mark up', name: 'Draw the opening range', level: 'Beginner', make: async () => {
    for (let t = 0; t < 40; t++) {
      const s = await sample([5], 0, ['NQ', 'ES']), day = s.bars.filter(b => D.tradingDay(b.t) === s.day.d);
      const i0 = day.findIndex(b => D.etMin(b.t) === 570); if (i0 < 20 || day.length < i0 + 20) continue;
      const bars = day.slice(i0 - 18, i0 + 18), or = bars.slice(18, 21), hi = Math.max(...or.map(b => b.h)), lo = Math.min(...or.map(b => b.l));
      return { tf: 5, label: s.label, sym: s.sym, m1: s.m1, bars, kind: 'draw', tool: 'rect', zone: { bot: lo, top: hi, from: 18, to: 20 }, prompt: 'The focused candle opened at 09:30 ET. Draw the 15 minute opening range.', overlays: [{ kind: 'focus', i: 18 }], reveal: [box(18, 20, lo, hi, 'accent', 'Opening range')], explain: 'Three 5 minute candles, from the highest high to the lowest low.' };
    }
    throw new Error('Could not build a question, try again');
  } },
  { id: 'size', group: 'Risk', name: 'Position sizing', level: 'Beginner', make: async () => {
    const spec = pick([D.SYMBOLS.NQ.micro, D.SYMBOLS.ES.micro, D.SYMBOLS.GC.micro, D.SYMBOLS.NQ.mini, D.SYMBOLS.ES.mini]);
    const risk = pick([250, 500, 750, 1000]), stop = spec.code.includes('GC') ? pick([3, 4, 5, 8]) : spec.code.includes('NQ') ? pick([15, 20, 25, 40, 60]) : pick([4, 6, 8, 10, 12]);
    const ans = Math.floor(risk / (stop * spec.point));
    const set = new Set([ans, ans + 1 + rnd(3), Math.max(0, ans - 1 - rnd(2)), ans * 2 + 1, ans * 10 + 2]);
    for (let x = ans + 2; set.size < 4; x++) set.add(x);
    const opts = [...set].slice(0, 4);
    return { kind: 'choice', label: 'Risk math', prompt: `Max risk $${risk}. Stop is ${stop} points. ${spec.code} is $${spec.point} per point. Most contracts you can trade, ignoring fees?`, options: shuffle(opts).map(v => [String(v), String(v)]), answer: String(ans),
      explain: `Risk per contract = ${stop} x $${spec.point} = $${stop * spec.point}. $${risk} / $${stop * spec.point} = ${fx(risk / (stop * spec.point))}, rounded down to ${ans}. Zero means the trade is too big: skip it or use micros.` };
  } },
  { id: 'rmath', group: 'Risk', name: 'R multiples and P&L', level: 'Beginner', make: async () => {
    const spec = pick([D.SYMBOLS.NQ.micro, D.SYMBOLS.ES.mini, D.SYMBOLS.NQ.mini]), q = 1 + rnd(4), long = Math.random() < .5, entry = 5000 + rnd(200), stop = pick([5, 8, 10, 20]), mult = pick([-1, .5, 1.5, 2, 3, 4]);
    const sl = entry - (long ? stop : -stop), exit = entry + (long ? 1 : -1) * stop * mult, usd = stop * mult * spec.point * q;
    const askR = Math.random() < .5;
    const cash = v => `${v < 0 ? '-' : ''}$${Math.abs(v)}`;
    const ans = askR ? `${mult}R` : cash(usd);
    const alts = askR ? ['-1R', '0.5R', '1R', '1.5R', '2R', '3R', '4R'].filter(v => v !== ans) : [cash(-usd), cash(usd * 2), cash(usd / 2), cash(stop * mult * q)].filter(v => v !== ans);
    return { kind: 'choice', label: 'Risk math', prompt: `${long ? 'Long' : 'Short'} ${q} ${spec.code} at ${entry}, stop ${sl}, exit ${exit}. ${askR ? 'What R multiple is this?' : `Gross P&L at $${spec.point} per point?`}`,
      options: shuffle([ans, ...shuffle([...new Set(alts)]).slice(0, 3)]).map(v => [v, v]), answer: ans, explain: `Move = ${stop * mult} points = ${mult}R of a ${stop} point stop. P&L = ${stop * mult} x $${spec.point} x ${q} = ${cash(usd)}.` };
  } },
  ...Object.entries(CARDS).map(([key, set]) => ({ id: 'rules-' + key, group: 'Rules', name: `${set.name} rules`, level: 'Beginner', make: async () => {
    const [prompt, right, ...wrong] = set.q[nextCard(key, set.q.length)];
    return { kind: 'choice', label: set.name, prompt, options: shuffle([right, ...wrong]).map(v => [v, v]), answer: right, explain: right };
  } })),
  ...NEW_DRILLS,
  ...HANDS,
];
const QUIZ = new Set(['size', 'rmath', 'rr', 'ticks', 'dtrbe']);
const quiz = d => QUIZ.has(d.id) || d.id.startsWith('rules-');
// what Daily reps, Weak spots and the mixes are dealt from: chart work only
const training = () => DRILLS.filter(d => !quiz(d));
const decks = {};
function nextCard(k, n) { if (!decks[k]?.length) decks[k] = shuffle([...Array(n).keys()]); return decks[k].pop(); }

// Weakest skills first; never-practiced count as zero.
const weakest = (list, n) => [...list].map(d => [mastery(d.id), Math.random(), d]).sort((a, b) => a[0] - b[0] || a[1] - b[1]).slice(0, n).map(x => x[2]);
export const dailyPlan = () => weakest(training(), 4);

// Ready-made sets that shuffle several drills together.
export const MIXES = {
  weak: { name: 'Weak spots', sub: 'Your six lowest scores', icon: 'fire', tone: 'Mark up', ids: () => weakest(training(), 6).map(d => d.id) },
  all: { name: 'Everything', sub: 'Every chart drill, shuffled', icon: 'layers', tone: 'Basics', ids: () => training().map(d => d.id) },
  draw: { name: 'Draw only', sub: 'Mark up real charts', icon: 'brush', tone: 'Mark up', ids: () => DRILLS.filter(d => d.group === 'Mark up').map(d => d.id) },
  trade: { name: 'Place trades', sub: 'Stop, target, manage', icon: 'chart', tone: 'Risk', ids: () => ['plan-dtr', 'plan-m15', 'plan-orb', 'plan-mslsd'] },
  dtr: { name: 'DTR', sub: 'H4, M30 and M3', key: 'dtr', tone: 'DTR', ids: () => ['dtr-macro', 'dtr-h4', 'dtrmid', 'tap-displacement', 'dtr50', 'dtr-entry', 'plan-dtr', 'audit-dtr'] },
  m15: { name: 'M15 Pro Trend', sub: 'Trend, area, trigger', key: 'm15', tone: 'M15 Pro Trend', ids: () => ['spot-m15', 'label-swing', 'tap-protected', 'draw-asia', 'draw-pdh', 'tap-sweep', 'tap-bos', 'tap-choch', 'draw-ob', 'fvg', 'plan-m15', 'audit-m15'] },
  orb: { name: 'ORB', sub: 'Filters, range, break', key: 'orb', tone: 'ORB', ids: () => ['spot-orb', 'draw-or', 'orb', 'orb-live', 'plan-orb', 'audit-orb'] },
  mslsd: { name: 'MS-LSD', sub: 'Bias, zone, sweep, turn', key: 'mslsd', tone: 'MS-LSD', ids: () => ['spot-mslsd', 'tap-protected', 'draw-ob', 'draw-sd', 'draw-liq', 'tap-sweep', 'tap-choch', 'ob', 'plan-mslsd', 'audit-mslsd'] },
};
const byId = id => DRILLS.find(d => d.id === id);
const options = () => (state.settings.drill ||= { len: 10, sym: 'any', tf: 'auto', timer: 0, auto: false });

export function placementView(root, key) {
  const steps = (PATHS[key] || []).filter(s => s.kind === 'skill' && s.drills.length && s.place !== false);
  if (!steps.length) { location.hash = '#/start'; return; }
  const pool = steps.flatMap(s => [0, 1].map(n => ({ step: s.id, drill: byId(s.drills[n % s.drills.length]) })));
  return runner(root, pool, 'Placement check', { steps: pool.map(x => x.step), key });
}

const ART = { highs: 'swings', lows: 'swings', 'label-swing': 'trend', trend: 'trend', pullback: 'choch', bos: 'bos', 'tap-bos': 'bos', 'tap-choch': 'choch', liquidity: 'liquidity', 'draw-liq': 'liquidity', 'tap-sweep': 'sweep',
  fvg: 'fvg', 'draw-fvg': 'fvg', ob: 'ob', 'draw-ob': 'ob', zonestate: 'breaker', sd: 'sd', 'draw-sd': 'sd', premium: 'premium', 'draw-half': 'premium', dtrmid: 'midpoint', dtr50: 'displacement', 'tap-displacement': 'displacement', 'dtr-macro': 'midpoint', 'dtr-entry': 'dtrbuy', 'spot-m15': 'choch', 'spot-orb': 'orb', 'spot-mslsd': 'ob',
  dtrbe: 'dtrbuy', 'dtr-h4': 'trend', 'dtr-valid': 'dtrsell', 'tap-protected': 'trend', 'orb-live': 'orb',
  'plan-dtr': 'dtrbuy', 'plan-m15': 'risk', 'plan-orb': 'orb', 'plan-mslsd': 'risk', 'audit-dtr': 'dtrsell', 'audit-m15': 'choch', 'audit-orb': 'orb', 'audit-mslsd': 'ob', orb: 'orb', 'draw-or': 'orb', 'orb-side': 'orb', 'orb-plan': 'orb', candle: 'candles', session: 'sessions', 'draw-asia': 'sessions', 'draw-pdh': 'sessions', size: 'risk', rmath: 'risk', rr: 'risk', ticks: 'candles' };
export function drillArt(d) {
  if (ART[d.id]) return sceneArt(ART[d.id]);
  const key = d.id.replace('rules-', '');
  return ['dtr', 'm15', 'orb', 'mslsd'].includes(key) ? glyph(key) : sceneArt('risk');
}
const drillTile = d => tile({ href: `#/drill/${d.id}`, toneName: d.group, art: drillArt(d), title: d.name, sub: `${d.level}${state.skills[d.id] ? `, ${state.skills[d.id].n} reps, ${TIERS[tierOf(state, d.id)]}` : ''}`, corner: ring(mastery(d.id)) });

export function drillsView(root, params) {
  const o = options();
  if (params.id === 'daily') { const total = Math.max(4, state.profile.goal || 20), pool = dailyPlan(), each = Math.ceil(total / pool.length); return runner(root, Array.from({ length: total }, (_, i) => ({ drill: pool[Math.floor(i / each)] })), 'Daily reps', null, o); }
  if (params.id?.startsWith('mix-')) {
    const mix = MIXES[params.id.slice(4)];
    if (mix) {
      const pool = shuffle(mix.ids().map(byId).filter(Boolean)), total = +o.len;
      return runner(root, Array.from({ length: total }, (_, i) => ({ drill: pool[i % pool.length] })), `${mix.name} mix`, null, o);
    }
  }
  const one = params.id && byId(params.id);
  if (one) return runner(root, Array.from({ length: +params.n || +o.len }, () => ({ drill: one })), one.name, null, o);

  let level = 'All';
  const list = h('div');
  const render = () => {
    list.replaceChildren();
    for (const g of ['Trade it', 'Mark up', 'Basics', 'Structure', 'Liquidity', 'Zones', 'DTR', 'ORB', 'Risk', 'Rules']) {
      const items = DRILLS.filter(d => d.group === g && (level === 'All' || d.level === level)); if (!items.length) continue;
      const avg = Math.round(items.reduce((a, d) => a + mastery(d.id), 0) / items.length);
      const gh = groupHead(g, `${avg}% mastery`); const title = { 'Mark up': 'Draw it yourself', Risk: 'Optional quiz: risk math', Rules: 'Optional quiz: rule flashcards' }[g];
      if (title) gh.querySelector('h2').textContent = title;
      list.append(gh, h('div', { class: 'tile-grid' }, items.map(drillTile)));
    }
  };
  const set = (k, v) => { o[k] = v; save(); };
  const opts = h('details', { class: 'panel-card' }, h('summary', {}, 'Practice options'),
    h('label', { class: 'field' }, 'Questions per set'), seg([[5, '5'], [10, '10'], [20, '20'], [30, '30']], +o.len, v => set('len', v)),
    h('label', { class: 'field' }, 'Market'), seg([['any', 'Any'], ['NQ', 'Nasdaq'], ['ES', 'S&P'], ['GC', 'Gold']], o.sym, v => set('sym', v)),
    h('label', { class: 'field' }, 'Chart timeframe'), seg([['auto', 'Auto'], [1, '1m'], [3, '3m'], [5, '5m'], [15, '15m'], [60, '1H']], o.tf === 'auto' ? 'auto' : +o.tf, v => set('tf', v)),
    h('p', { class: 'sub' }, 'Market and timeframe apply where a drill allows them. DTR and ORB drills keep the timeframes their rules use.'),
    h('label', { class: 'field' }, 'Timer per question'), seg([[0, 'Off'], [45, '45s'], [20, '20s'], [10, '10s']], +o.timer, v => set('timer', v)),
    h('label', { class: 'check' }, h('input', { type: 'checkbox', checked: !!o.auto, onchange: e => set('auto', e.target.checked) }), h('span', {}, 'Go to the next question by itself after a correct answer')));
  root.append(head('Skill drills', 'Find it, tap it, draw it. Every answer is checked against the rules.', '#/practice'), opts,
    h('h2', { class: 'section' }, 'Mixed sets'),
    h('div', { class: 'tile-grid mixes' }, Object.entries(MIXES).map(([k, m]) => tile({ href: `#/drill/mix-${k}`, toneName: m.tone, art: m.key ? glyph(m.key) : bigIcon(m.icon), title: m.name, sub: m.sub }))),
    seg([['All', 'All'], ['Beginner', 'Beginner'], ['Intermediate', 'Intermediate']], level, v => { level = v; render(); }), list);
  render();
}

// `queue` is one entry per question: { drill, q? }. A stored q replays a missed question exactly.
function runner(root, queue, title, place = null, settings = null) {
  useOptions(settings);
  const results = {};
  let n = 0, correct = 0, best = 0, streakNow = 0, chart = null, dead = false, run = 0, clock = null, advance = null, missed = [];
  let total = queue.length;
  const bar = h('div', { class: 'bar' }, h('i')), count = h('span', { class: 'sub' });
  const stage = h('div', { class: 'drill-stage' }), side = h('div', { hidden: true });
  let endTrade = null;
  const wrap = h('div', { class: 'drill' }, h('header', { class: 'subhead' }, h('a', { class: 'iconbtn', href: '#/practice/skills', 'aria-label': 'Back' }, icon('back')), h('div', { class: 'grow' }, h('div', { class: 'title' }, title), bar), count), stage);
  root.append(wrap, side);
  const stopClocks = () => { clearInterval(clock); clearTimeout(advance); clock = advance = null; };
  // trade on from the exact candle the drill stopped at, then come back
  function tradeThis(q, moment) {
    stopClocks(); wrap.hidden = true; side.hidden = false; side.className = 'run';
    const back = () => { endTrade?.(); endTrade = null; side.hidden = true; side.replaceChildren(); wrap.hidden = false; chart?.resize(); };
    endTrade = trader(side, { moment, onBack: back });
  }
  async function next() {
    stopClocks(); chart?.destroy(); chart = null; stage.className = 'drill-stage';
    if (n >= total) return done();
    bar.firstChild.style.width = `${n / total * 100}%`; count.textContent = `${n + 1} / ${total}`;
    stage.replaceChildren(h('div', { class: 'loading' }, 'Loading candles'));
    const { drill, q: saved } = queue[n];
    const mine = ++run;
    let q; try { q = saved || await drill.make(); } catch (e) { if (dead) return; stage.replaceChildren(h('div', { class: 'loading' }, e.message, h('button', { class: 'btn', onclick: next }, 'Retry'))); return; }
    if (dead || mine !== run) return;
    show(drill, q);
  }
  function show(drill, q) {
    const picked = new Set(); let answered = false, price = null;
    const actions = h('div', { class: 'actions' }), feedback = h('div', { class: 'feedback', hidden: true });
    const chartEl = q.bars ? h('div', { class: 'chart' }) : null;
    const tools = h('div'), panel = h('div', { class: 'panel' }, feedback, actions);
    stage.className = `drill-stage ${chartEl ? 'with-chart' : ''}`;
    const prompt = h('div', { class: `prompt ${tone(drill.group)}` }, h('span', { class: 'chip' }, q.label || drill.name), h('p', {}, q.prompt));
    stage.replaceChildren(prompt, chartEl || '', tools, panel);
    stage.classList.toggle('hands', q.kind === 'custom');
    // where this chart sits in the 1 minute data, if there is enough after it to trade
    const moment = () => {
      if (!q.m1 || !q.bars || q.noTrade) return null;
      const end = q.bars[q.bars.length - 1].t + q.tf * 60;
      let lo = 0, hi = q.m1.length - 1;
      while (lo < hi) { const m = (lo + hi + 1) >> 1; if (q.m1[m].t < end) lo = m; else hi = m - 1; }
      return lo > 200 && lo < q.m1.length - 90 ? { sym: q.sym, m1: q.m1, cur: lo, tf: q.tf, key: 'free', drawings: chart?.drawings || [] } : null;
    };
    const base = q.overlays || [];
    // guided help: a method hint before answering (never during the placement check)
    // tiers: Guided shows the method up front, Standard offers it, Exam removes it and tightens price tolerance
    const tier = place ? 1 : tierOf(state, drill.id);
    if (tier === 2 && q.tol) q.tol *= .75;
    if (!place) prompt.querySelector('.chip').after(h('span', { class: 'tier' }, TIERS[tier]));
    const hint = !place && tier < 2 && HINTS[drill.id] ? h('button', { class: 'btn small hint-btn', onclick: e => e.currentTarget.replaceWith(h('div', { class: 'coach' }, h('strong', {}, 'How to find it'), h('p', {}, HINTS[drill.id]))) }, 'Guide me') : null;
    if (hint) { prompt.append(hint); if (tier === 0 && state.skills[drill.id]?.n) queueMicrotask(() => hint.click()); }
    const finish = (ok, extra = [], note = '', after = {}) => {
      stopClocks(); timerBar?.remove();
      if (place) { const id = `${place.key}.${place.steps[n]}`; results[id] = (results[id] || 0) + (ok ? 1 : 0); }
      answered = true; n++; if (ok) { correct++; best = Math.max(best, ++streakNow); } else { streakNow = 0; missed.push({ drill, q }); }
      logRep(drill.id, ok); hint?.remove();
      if (chart) { chart.placing = false; chart.onTap = null; chart.setTool('cursor'); chart.lines = after.lines || []; chart.overlays = placeOverlays(chart, [...base, ...(q.reveal || []), ...extra]); chart.animate(); }
      feedback.hidden = false;
      feedback.className = `feedback ${ok ? 'good' : 'bad'}`;
      // verdict, then the one reason, then what to do next
      feedback.replaceChildren(h('strong', {}, ok ? (streakNow >= 3 ? `Correct, ${streakNow} in a row` : 'Correct') : 'Not quite'), h('p', { class: 'why' }, note || q.explain), note ? h('p', {}, q.explain) : '', after.node || '');
      const m = moment();
      actions.className = 'actions sticky';
      actions.replaceChildren(
        h('button', { class: 'btn', onclick: () => { queue.splice(n, 0, { drill }); total = queue.length; next(); } }, 'One more like this'),
        m ? h('button', { class: 'btn', onclick: () => tradeThis(q, moment()) }, 'Trade this chart') : '',
        h('button', { class: 'btn primary grow', onclick: next }, n >= total ? 'See results' : 'Next'));
      actions.append(h('a', { class: 'btn quiet', href: '#/' }, 'Done for today'));
      panel.scrollTop = 0;
      if (ok && settings?.auto) advance = setTimeout(() => { if (!dead) next(); }, 1400);
    };
    if (chartEl) {
      chart = new Chart(chartEl, { decimals: q.decimals ?? 2, tz: state.settings.tz, hideDate: true });
      chart.magnet = false; chart.pad = q.pad ?? .18;
      if (drill.group === 'DTR') { chart.fibSet = [0, .5, 1]; chart.bodySnap = true; } // DTR: 0 / 0.50 / 1, on candle bodies
      chart.overlays = [...base];
      tools.replaceChildren(toolbar(chart));
      chart.setBars(q.bars, q.tf * 60, { reset: true, fit: q.bars.length });
      requestAnimationFrame(() => { if (chart && !answered && !q.selfView) chart.setBars(q.bars, q.tf * 60, { fit: q.bars.length }); });
      if (q.kind.startsWith('tap')) chart.placing = true;
    }
    let timeUp = () => finish(false, [], 'Time ran out.');
    if (q.kind === 'custom') {
      actions.className = 'actions stack';
      q.mount({ chart, actions, tools, finish });
    } else if (q.kind === 'choice') {
      actions.className = 'actions stack';
      const right = q.options.find(o => o[0] === q.answer)[1];
      timeUp = () => finish(false, [], `Time ran out. Answer: ${right}`);
      for (const [v, label] of q.options) actions.append(h('button', { class: 'btn choice', onclick: e => {
        if (answered) return; const ok = v === q.answer;
        e.currentTarget.classList.add(ok ? 'good' : 'bad'); finish(ok, [], ok ? '' : `Answer: ${right}`);
      } }, label));
    } else if (q.kind === 'tapMany') {
      const sync = () => { chart.overlays = [...base, ...[...picked].map(i => mark(i, q.pos, 'ink'))]; chart.draw(); };
      chart.onTap = ({ i, inRange }) => { if (answered || !inRange) return; picked.has(i) ? picked.delete(i) : picked.add(i); sync(); };
      timeUp = () => finish(false, q.targets.map(t => mark(t, q.pos, 'accent')), 'Time ran out.');
      actions.append(h('button', { class: 'btn', onclick: () => { picked.clear(); sync(); } }, 'Reset'), h('button', { class: 'btn primary grow', onclick: () => {
        // one-candle tolerance when candles are too narrow for a finger, each target claimed once
        const left = new Set(q.targets), extra = []; let hit = 0, wrong = 0;
        for (const exact of chart.bw < 12 ? [0, 1] : [0]) for (const i of picked) {
          if (extra.some(o => o.src === i)) continue;
          const t = exact === 0 ? (left.has(i) ? i : undefined) : (q.neutral || []).includes(i) ? undefined : [i - 1, i + 1].find(j => left.has(j));
          if (t !== undefined) { left.delete(t); hit++; extra.push({ ...mark(t, q.pos, 'up'), src: i }); }
        }
        for (const i of picked) if (!extra.some(o => o.src === i) && !(q.neutral || []).includes(i)) { wrong++; extra.push(mark(i, q.pos, 'down')); }
        for (const t of left) extra.push(mark(t, q.pos, 'accent'));
        const ok = hit / q.targets.length >= .8 && wrong <= 1;
        finish(ok, extra, `Found ${hit} of ${q.targets.length}${wrong ? `, ${wrong} wrong` : ''}. Green is correct, gold was missed, red was wrong.`);
      } }, 'Check'));
    } else if (q.kind === 'tapOne') {
      // Candles are narrower than a fingertip, so a tap only selects. Nudge if needed, then lock it in.
      let sel = null;
      const show_ = i => {
        sel = Math.max(0, Math.min(q.bars.length - 1, i)); lock.disabled = prevB.disabled = nextB.disabled = false;
        chart.overlays = [...base, { kind: 'pick', i: sel }]; chart.draw();
      };
      const nudge = (d, name, label) => h('button', { class: 'btn nudge', disabled: true, 'aria-label': label, onclick: () => show_(sel + d) }, icon(name));
      const prevB = nudge(-1, 'back', 'Select the candle to the left'), nextB = nudge(1, 'next', 'Select the candle to the right');
      const lock = h('button', { class: 'btn primary grow', disabled: true, onclick: () => {
        const ok = q.targets.includes(sel);
        finish(ok, [mark(sel, 'below', ok ? 'up' : 'down', 'you')]);
      } }, 'Lock it in');
      chart.onTap = ({ i, inRange }) => { if (!answered && inRange) show_(i); };
      actions.append(prevB, lock, nextB);
    } else if (q.kind === 'draw' && q.tool === 'fib') {
      chart.magnet = true; chart.drawings.length = 0; chart.setTool('fib');
      actions.append(h('button', { class: 'btn', onclick: () => { chart.clearDrawings(); chart.setTool('fib'); } }, 'Redraw'), h('button', { class: 'btn primary grow', onclick: () => {
        const d = [...chart.drawings].reverse().find(x => x.type === 'fib'); if (!d) return toast('Draw the fib first: drag from one end of the leg to the other');
        const g = gradeFib(d.pts[0].p, d.pts[1].p, q, chart);
        finish(g.ok, [], g.note);
      } }, 'Check'));
    } else if (q.kind === 'draw') {
      chart.magnet = q.magnet ?? true; chart.drawings.length = 0; chart.setTool(q.tool);
      const check = h('button', { class: 'btn primary grow', onclick: () => {
        const d = [...chart.drawings].reverse().find(x => q.tool === 'hline' ? x.type === 'hline' || x.type === 'ray' : x.type === 'rect'); if (!d) return toast(q.tool === 'hline' ? 'Draw a horizontal line first' : 'Draw a box first');
        let ok, note;
        if (q.tool === 'hline') { const err = Math.abs(d.pts[0].p - q.line); ok = err <= q.tol * 1.25; note = `Your line was ${fx(err)} points from the level.`; }
        else {
          const top = Math.max(d.pts[0].p, d.pts[1].p), bot = Math.min(d.pts[0].p, d.pts[1].p), z = q.zone;
          const overlap = Math.max(0, Math.min(top, z.top) - Math.max(bot, z.bot)) / (Math.max(top, z.top) - Math.min(bot, z.bot));
          const i = d.pts.map(p => chart.tToIdx(p.t)), left = Math.min(...i), right = Math.max(...i);
          const near = left <= z.to + 3 && right >= z.from - 1;
          ok = overlap >= .5 && near;
          note = !near ? 'Your box is over a different part of the chart.' : `Your box matches ${Math.round(overlap * 100)}% of the price range. 50% passes.`;
        }
        finish(ok, [], note);
      } }, 'Check');
      actions.append(h('button', { class: 'btn', onclick: () => { chart.clearDrawings(); chart.setTool(q.tool); } }, 'Redraw'), check);
    } else if (q.kind === 'tapPrice') {
      const check = h('button', { class: 'btn primary wide', disabled: true, onclick: () => {
        const err = Math.abs(price - q.target), ok = err <= q.tol * 1.35;
        finish(ok, [seg_(0, undefined, price, ok ? 'up' : 'down', 'you', false)], `You were ${fx(err)} points from the level.`);
      } }, 'Check');
      const place_ = p => { price = p; check.disabled = false; chart.lines = [{ price: p, color: '#7d8799', label: fx(p), drag: true }]; chart.draw(); };
      chart.onTap = ({ price: p }) => { if (!answered) place_(p); };
      chart.onLineDrag = l => { if (answered) return; price = l.price; l.label = fx(l.price); };
      actions.append(check);
    }
    const secs = !place && q.kind !== 'custom' && +settings?.timer;
    const timerBar = secs ? h('div', { class: 'timer', role: 'timer' }, h('i'), h('span', {}, `${secs}s`)) : null;
    if (timerBar) {
      prompt.append(timerBar);
      const end = Date.now() + secs * 1000;
      clock = setInterval(() => {
        if (dead || answered) return stopClocks();
        const left = Math.max(0, end - Date.now());
        timerBar.firstChild.style.width = `${left / secs / 10}%`; timerBar.lastChild.textContent = `${Math.ceil(left / 1000)}s`;
        if (!left) timeUp();
      }, 200);
    }
  }
  function done() {
    bar.firstChild.style.width = '100%'; count.textContent = `${total} / ${total}`;
    const pct = Math.round(correct / total * 100);
    if (place) {
      state.path.placement = { ...state.path.placement, ...results }; save();
      const known = Object.values(results).filter(v => v === 2).length;
      return stage.replaceChildren(h('div', { class: 'card result' }, h('div', { class: 'big' }, `${known}/${Object.keys(results).length}`), h('p', {}, 'steps you already know'),
        h('p', { class: 'sub' }, 'Those are marked done. Your path now starts at the first one that needs work.'), h('a', { class: 'btn primary wide', href: '#/' }, 'Open my course')));
    }
    const k = pathKey(), st = k && status(k), same = st && st.current.drills?.includes(queue[0]?.drill.id);
    const go = st && [same ? `Back to step ${st.current.i + 1}: ${st.current.title}` : `Next step: ${st.current.title}`, stepHref(k, st.current)];
    const [piece, rank] = pct === 100 ? ['king', 'King'] : pct >= 85 ? ['queen', 'Queen'] : pct >= 75 ? ['rook', 'Rook'] : pct >= 65 ? ['bishop', 'Bishop'] : pct >= 50 ? ['knight', 'Knight'] : ['pawn', 'Pawn'];
    const again = list => { queue = list; total = list.length; n = correct = streakNow = best = 0; missed = []; next(); };
    const wrong = missed.slice();
    stage.replaceChildren(h('div', { class: 'card result' }, h('img', { class: 'rank', src: pieceSrc(piece), alt: '' }), h('span', { class: 'eyebrow' }, `${rank} round`), h('div', { class: 'big' }, `${correct}/${total}`), h('p', {}, `${shortRate(correct, total)} correct, best run ${best}`), h('p', { class: 'sub' }, total < 30 ? 'One short set is a small sample. Watch the trend over weeks, not one round.' : ''),
      h('p', { class: 'sub' }, st ? `Your course is on step ${st.current.i + 1} of ${st.total}.` : pct >= 85 ? 'Solid. Move to a harder drill or a replay session.' : 'Run it again while the corrections are fresh.'),
      wrong.length ? h('button', { class: 'btn primary wide', onclick: () => again(wrong) }, `Retry the ${wrong.length} you missed`) : '',
      go ? h('a', { class: `btn wide ${wrong.length ? '' : 'primary'}`, href: go[1], onclick: () => { if (location.hash === go[1]) location.reload(); } }, go[0]) : '',
      h('button', { class: 'btn wide', onclick: () => dispatchEvent(new HashChangeEvent('hashchange')) }, 'Another set'), h('a', { class: 'btn wide', href: '#/practice/skills' }, 'All drills')));
  }
  // 1, 2, 3 ... pick the matching answer
  const onKey = e => {
    if (wrap.hidden || /INPUT|TEXTAREA|SELECT/.test(e.target.tagName) || e.metaKey || e.ctrlKey) return;
    const b = stage.querySelectorAll('.actions .choice')[+e.key - 1]; if (b) b.click();
    else if (e.key === 'Enter' && e.target === document.body) stage.querySelector('.actions.sticky .btn.primary')?.click();
  };
  addEventListener('keydown', onKey);
  next();
  return () => { dead = true; removeEventListener('keydown', onKey); stopClocks(); chart?.destroy(); endTrade?.(); useOptions(null); };
}
