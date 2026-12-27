// Management and stop-placement drills. They use the backtest trades, which keep every loser, so what
// each choice "did across similar trades" is measured, not assumed. Also: correct reads that lost.
import { h, state, save, head, row, logRep, seg } from './ui.js';
import * as D from './data.js';
import { SETUPS, market, analyze, macroOf, pt } from './setups.js';
import { simulate } from './outcome.js';
import { CORE, pathKey } from './path.js';
import { chartBox, planLines, rnd } from './moment.js';
import { shortRate } from './metrics.js';

const cache = {};
export async function backtestTrades(key, sym) {
  cache[key + sym] ||= fetch(`data/backtest/${key}-${sym}.json`).then(r => { if (!r.ok) throw new Error('The backtest has not been saved on this device yet. Connect once and it stays.'); return r.json(); })
    .then(j => j.trades.map(row => Object.fromEntries(j.cols.map((c, i) => [c, row[i]])))).catch(e => { delete cache[key + sym]; throw e; });
  return cache[key + sym];
}
const signed = r => `${r > 0 ? '+' : ''}${r.toFixed(2)}R`;
export const CHOICES = [['hold', 'Hold, leave it alone'], ['be', 'Stop to entry'], ['half', 'Take half off'], ['exit', 'Close it all']];
export const TAUGHT = { orb: ['hold', 'ORB takes no management: stop and 0.5R target stay until 16:00.'], dtr: ['be', 'DTR moves the stop to entry halfway to the target.'], m15: ['half', 'M15 takes half off halfway to the target.'], mslsd: ['hold', 'MS-LSD waits for new 5m swings before moving the stop; reaching halfway is not a reason by itself.'] };

// where price first got halfway to the target, and what each choice did from there (in R of the original risk)
export function fromHalfway(m1, t) {
  const cur = m1.findIndex(b => b.t === t.t), end = m1.findIndex(b => b.t === t.tExit);
  if (cur < 0 || end < 0) return null;
  const long = t.side > 0, dir = t.side, risk = Math.abs(t.entry - t.sl), half = (t.entry + t.tp) / 2;
  if (!risk) return null;
  let at = -1;
  for (let i = cur + 1; i <= end; i++) {
    const b = m1[i];
    if (long ? b.l <= t.sl : b.h >= t.sl) return null;
    if (long ? b.h >= half : b.l <= half) { at = i; break; }
  }
  if (at < 0) return null;
  const run = stop => {
    const last = Math.min(m1.length - 1, cur + 480);
    for (let i = at + 1; i <= last; i++) {
      const b = m1[i];
      if (long ? b.l <= stop : b.h >= stop) return (stop - t.entry) * dir / risk;
      if (long ? b.h >= t.tp : b.l <= t.tp) return (t.tp - t.entry) * dir / risk;
      if (pt(b.t) >= 960 && pt(m1[i - 1].t) < 960) return (b.c - t.entry) * dir / risk;
    }
    return (m1[last].c - t.entry) * dir / risk;
  };
  const here = (half - t.entry) * dir / risk, hold = run(t.sl);
  return { at, cur, results: { hold, be: run(t.entry), half: (here + hold) / 2, exit: here } };
}
// one stop distance, as a multiple of the model stop, with the model target left where it is
export function withStop(m1, t, mult, tick) {
  const cur = m1.findIndex(b => b.t === t.t); if (cur < 0) return null;
  const risk = Math.abs(t.entry - t.sl) * mult, sl = t.entry - t.side * risk;
  const x = simulate(m1, cur, { side: t.side > 0 ? 'long' : 'short', entry: m1[cur].c, sl, tp: t.tp }, { tick, minute: pt, maxBars: 480 });
  return x.entry === null ? null : { r: x.r, stopped: x.result === 'stop', hit: x.result === 'target', risk };
}

// run `fn` over about `want` other trades of the same kind, loading each month once
async function across(key, sym, list, fn, want = 20) {
  const picks = [...list].sort(() => Math.random() - .5), out = [];
  for (const t of picks) {
    if (out.length >= want) break;
    const x = fn(await D.loadWindow(sym, t.day, 0), t);
    if (x) out.push(x);
    await new Promise(r => setTimeout(r, 0));
  }
  return out;
}
const mean = a => a.reduce((s, x) => s + x, 0) / a.length;

function frame(root, params, { title, sub, run }) {
  let key = CORE.includes(params.key) ? params.key : pathKey() || 'orb', box = null, token = 0;
  const body = h('div');
  const next = async () => {
    const mine = ++token; box?.destroy(); box = null; body.replaceChildren(h('div', { class: 'loading skeleton' }, 'Loading a real trade'));
    const alive = () => mine === token && body.isConnected;
    try { await run({ key, body, next, alive, keep: b => (box = b) }); }
    catch (e) { console.error(e); if (alive()) body.replaceChildren(h('p', {}, e.message), h('button', { class: 'btn', onclick: next }, 'Try again')); }
  };
  root.append(head(title, sub, '#/practice/trade'), seg(CORE.map(k => [k, SETUPS[k].short]), key, v => { key = v; next(); }), body);
  next();
  return () => { token++; box?.destroy(); };
}
const after = next => h('div', { class: 'actions' }, h('button', { class: 'btn primary grow', onclick: next }, 'One more like this'), h('a', { class: 'btn quiet', href: '#/' }, 'Done for today'));

export function manageView(root, params) {
  return frame(root, params, { title: 'Trade management', sub: 'Price is halfway to the target. Hold, protect, trim or get out?', async run({ key, body, next, alive, keep }) {
    const sym = ['NQ', 'ES', 'GC'][rnd(3)], trades = await backtestTrades(key, sym);
    let t, m1, f = null;
    for (let i = 0; i < 40 && !f; i++) { t = trades[rnd(trades.length)]; m1 = await D.loadWindow(sym, t.day, 0); f = fromHalfway(m1, t); }
    if (!f) throw new Error('Could not find a trade that reached halfway, try again');
    if (!alive()) return;
    const box = keep(chartBox({ sym, m1, cur: f.at }, { tfs: [1, 3, 5, 15], tf: key === 'orb' ? 5 : 3 })), ask = h('div');
    body.replaceChildren(h('p', { class: 'context' }, `${sym} ${SETUPS[key].short}. You are ${t.side > 0 ? 'long' : 'short'} from ${t.entry}. Price has just reached halfway to your target.`), box.el, ask);
    box.mount(); box.set([], planLines(t.entry, t.sl, t.tp));
    ask.replaceChildren(h('div', { class: 'actions stack' }, CHOICES.map(([v, label]) => h('button', { class: 'btn choice', onclick: async () => {
      const [taught, why] = TAUGHT[key], ok = v === taught; logRep('x-manage', ok); (state.modes ||= {}).manage = { n: (state.modes.manage?.n || 0) + 1, k: (state.modes.manage?.k || 0) + (ok ? 1 : 0) }; save();
      box.paint(undefined, Math.min(m1.length - 1, f.at + 150));
      const table = h('div', { class: 'loading skeleton' }, 'Measuring about 20 similar trades');
      ask.replaceChildren(h('div', { class: `verdict4 ${ok ? 'good' : 'break'}` }, h('strong', {}, ok ? 'Followed the plan' : 'Not the taught rule'), h('p', {}, why)), table, after(next));
      const same = await across(key, sym, trades.filter(x => x !== t), (bars, x) => fromHalfway(bars, x)?.results);
      if (!alive()) return;
      table.className = ''; table.replaceChildren(h('table', { class: 'table' }, h('tr', {}, h('th', {}, ''), h('th', {}, 'This trade'), h('th', {}, `Average of ${same.length}`)),
        CHOICES.map(([c, l]) => h('tr', { class: c === v ? 'mine' : '' }, h('td', {}, l), h('td', {}, signed(f.results[c])), h('td', {}, same.length ? signed(mean(same.map(x => x[c]))) : 'n/a')))),
        h('p', { class: 'sub' }, `From the ${sym} backtest, 2019 to 2026, before commissions. ${same.length < 20 ? 'Fewer than 20 similar trades were found. ' : ''}${same.length} trades is a small sample, so read it as a hint, not a verdict.`));
    } }, label))));
  } });
}

const STOPS = [[.5, 'Tight: half the structural distance'], [1, 'Structural: where the idea is proven wrong'], [2, 'Wide: twice the structural distance']];
export function stopsView(root, params) {
  return frame(root, params, { title: 'Stop placement', sub: 'Same entry, same target, three stops. See what each does.', async run({ key, body, next, alive, keep }) {
    const sym = ['NQ', 'ES', 'GC'][rnd(3)], trades = await backtestTrades(key, sym), tick = D.SYMBOLS[sym].tick;
    const t = trades[rnd(trades.length)], m1 = await D.loadWindow(sym, t.day, 0), cur = m1.findIndex(b => b.t === t.t);
    if (!alive()) return;
    const box = keep(chartBox({ sym, m1, cur }, { tfs: [1, 3, 5, 15], tf: key === 'orb' ? 5 : 3 })), ask = h('div'), risk = Math.abs(t.entry - t.sl);
    body.replaceChildren(h('p', { class: 'context' }, `${sym} ${SETUPS[key].short}: you are about to ${t.side > 0 ? 'buy' : 'sell'} at ${t.entry}, target ${t.tp}.`), box.el, ask);
    box.mount(); box.set([], planLines(t.entry, t.entry - t.side * risk, t.tp).filter(l => l.label !== 'Stop'));
    ask.replaceChildren(h('p', { class: 'ask' }, 'Where does the stop go?'), h('div', { class: 'actions stack' }, STOPS.map(([mult, label]) => h('button', { class: 'btn choice', onclick: async () => {
      const ok = mult === 1; logRep('x-stops', ok); (state.modes ||= {}).stops = { n: (state.modes.stops?.n || 0) + 1, k: (state.modes.stops?.k || 0) + (ok ? 1 : 0) }; save();
      box.paint(undefined, Math.min(m1.length - 1, cur + 150)); box.set([], planLines(t.entry, t.entry - t.side * risk * mult, t.tp));
      const table = h('div', { class: 'loading skeleton' }, 'Testing all three on about 20 similar trades');
      ask.replaceChildren(h('div', { class: `verdict4 ${ok ? 'good' : 'break'}` }, h('strong', {}, ok ? 'Good process' : 'Rule break'), h('p', {}, 'The stop goes where the trade is proven wrong. Size is what you change, not the stop.')), table, after(next));
      const same = await across(key, sym, trades.filter(x => x !== t), (bars, x) => { const all = STOPS.map(([m]) => withStop(bars, x, m, tick)); return all.every(Boolean) ? all : null; });
      if (!alive()) return;
      table.className = ''; table.replaceChildren(h('table', { class: 'table' }, h('tr', {}, h('th', {}, ''), h('th', {}, 'Stopped'), h('th', {}, 'Avg R')),
        STOPS.map(([m, l], i) => h('tr', { class: m === mult ? 'mine' : '' }, h('td', {}, l.split(':')[0]), h('td', {}, shortRate(same.filter(x => x[i].stopped).length, same.length)), h('td', {}, same.length ? signed(mean(same.map(x => x[i].r))) : 'n/a')))),
        h('p', { class: 'sub' }, 'R is measured against each stop’s own risk, which is what your account feels when size is set from the stop. Real backtest entries, before commissions.'));
    } }, label))));
  } });
}

// a setup with every rule met that still lost: the read and the result are different things
export function lostView(root, params) {
  return frame(root, params, { title: 'A correct read that lost', sub: 'Every rule was met. It lost anyway. That is a normal trade, not a mistake.', async run({ key, body, next, alive, keep }) {
    const sym = ['NQ', 'ES', 'GC'][rnd(3)], losers = (await backtestTrades(key, sym)).filter(t => t.result === 'stop' && t.pts < 0);
    for (let i = 0; i < 25; i++) {
      const t = losers[rnd(losers.length)], m1 = await D.loadWindow(sym, t.day, 1), cur = m1.findIndex(b => b.t === t.t);
      if (cur < 0) continue;
      const mk = market(m1, cur, D.SYMBOLS[sym].tick), a = analyze(key, mk, key === 'dtr' ? macroOf(mk) : null), side = a.sides.find(x => x.side === (t.side > 0 ? 'long' : 'short'));
      if (!side?.valid) continue;
      if (!alive()) return;
      const out = m1.findIndex(b => b.t === t.tExit), box = keep(chartBox({ sym, m1, cur }, { tfs: SETUPS[key].tfs, tf: SETUPS[key].tf, hideDate: false }));
      body.replaceChildren(h('p', { class: 'context' }, `${sym}, ${t.day}. A valid ${t.side > 0 ? 'buy' : 'sell'} at ${t.entry}.`), box.el,
        h('ul', { class: 'checks' }, side.rules.map(r => h('li', { class: 'ok' }, h('div', {}, `\u2713 ${r.label}`)))), after(next));
      box.mount(); box.paint(undefined, Math.min(m1.length - 1, Math.max(out, cur) + 30)); box.set([], planLines(t.entry, t.sl, t.tp));
      return;
    }
    throw new Error('Could not find one, try again');
  } });
}
