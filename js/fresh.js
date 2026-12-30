// When every stored chart of a kind has been seen, find a new one in the price history on the device,
// with the same rules the bank is built with (tools/build.mjs): a valid setup is kept win or lose.
import * as D from './data.js';
import { SETUPS, market, analyze, macroOf, pt } from './setups.js';
import { playModel } from './outcome.js';

const WINDOWS = { orb: [584, 660], mslsd: [120, 900], m15: [120, 600], dtr: [120, 900], sweep: [120, 900], fvg: [120, 900], ob: [120, 900] };
export const won = x => x.result === 'target' || ((x.result === 'stop' || x.result === 'breakeven') && x.r >= 1);

export async function freshMoment(key, cls, seen, budget = 2500) {
  const stop = Date.now() + budget, [from, to] = WINDOWS[key], tf = SETUPS[key].tf;
  while (Date.now() < stop) {
    const sym = ['NQ', 'ES', 'GC'][Math.floor(Math.random() * 3)];
    let m1, day;
    try {
      const { days } = await D.loadDaily(sym), d = days[40 + Math.floor(Math.random() * (days.length - 42))];
      if (d.roll || d.n < 1200 || d.rth <= 300) continue;
      day = d.d; m1 = await D.loadWindow(sym, day, 1);
    } catch { return null; }
    const tick = D.SYMBOLS[sym].tick, marks = [];
    for (let i = 3000; i < m1.length - 60; i++) if (D.tradingDay(m1[i].t) === day && pt(m1[i].t) >= from && pt(m1[i].t) < to && D.etMin(m1[i].t) % tf === tf - 1) marks.push(i);
    const off = Math.floor(Math.random() * (marks.length || 1));
    for (let j = 0; j < marks.length && Date.now() < stop; j++) {
      const i = marks[(off + j) % marks.length];
      if (seen.has(`${key}|${sym}|${m1[i].t}`)) continue;
      const mk = market(m1, i, tick), macro = key === 'dtr' ? macroOf(mk) : null;
      if (key === 'dtr' && !macro) continue;
      const a = analyze(key, mk, macro);
      if (cls === 'wait') { if (a.answer !== 'wait' || a.best.failed !== 1) continue; }
      else if (a.answer !== cls) continue;
      const r = a.best.plan ? playModel(key, m1, i, a.best.side, a.best.plan, tick, pt) : null;
      if (cls === 'wait' ? !r || (!won(r) && r.r <= .25) : r && r.result !== 'unfilled') return [sym, day, m1[i].t, macro || 0];
      if (j % 20 === 19) await new Promise(res => setTimeout(res, 0)); // let the screen breathe
    }
  }
  return null;
}
