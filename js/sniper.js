// DTR Sniper: a real sequence plays one candle at a time. Pull the trigger on the right candle, or
// stand aside. It records whether you tend to be early, on time, late or absent.
import { h, icon, state, save, logRep, toast } from './ui.js';
import { toolbar } from './tools.js';
import * as D from './data.js';
import * as E from './engine.js';
import { noteDecision } from './metrics.js';
import { Chart } from './chart.js';
import { dtrScene, rnd } from './drills.js';
import { cut, judge, areaOverlays, legGlow, fibOverlays } from './dtrscene.js';
import { simulate } from './outcome.js';
import { pt } from './setups.js';

const BUCKETS = [['early', 'Early', ['early', 'lucky', 'dead']], ['on', 'On time', ['ontime', 'direct', 'skip']], ['late', 'Late', ['late']], ['missed', 'Missed', ['missed']]];
const ADVICE = {
  early: 'You jump the gun. Say it out loud before you click: touched the 0.50, and the candle has closed.',
  on: 'Your timing is disciplined. Start drawing the fib yourself each round, as you would live.',
  late: 'You hesitate, then chase. Set an alert just before the 0.50 so you are already watching when price gets there.',
  missed: 'You freeze or give up early. Once the leg prints, your only job is to wait for the 0.50.',
};

function profile() {
  const all = (state.sniper || []).slice(-40);
  if (!all.length) return h('p', { class: 'sub' }, 'Your trigger profile builds as you play.');
  const counts = BUCKETS.map(([k, label, vs]) => [k, label, all.filter(v => vs.includes(v)).length]);
  const worst = counts.filter(x => x[0] !== 'on').sort((a, b) => b[2] - a[2])[0], on = counts[1][2];
  return h('div', { class: 'trigger-profile' }, h('h3', {}, 'Your trigger profile'),
    h('div', { class: 'tp-bar', role: 'img', 'aria-label': counts.map(c => `${c[1]} ${c[2]}`).join(', ') }, counts.filter(c => c[2]).map(c => h('i', { class: `tp-${c[0]}`, style: `flex:${c[2]}` }))),
    h('div', { class: 'tp-key' }, counts.map(c => h('span', { class: `tp-${c[0]}` }, `${c[1]} ${Math.round(c[2] / all.length * 100)}%`))),
    all.length >= 5 ? h('p', { class: 'sub' }, ADVICE[on / all.length >= .7 || !worst[2] ? 'on' : worst[0]]) : h('p', { class: 'sub' }, `${5 - all.length} more rounds until your coaching note.`));
}

export function sniperView(root) {
  let chart = null, dead = false, timer = null, run = 0, round = 0, streak = 0;
  const stop = () => { clearInterval(timer); timer = null; };
  const chartEl = h('div', { class: 'chart' }), tools = h('div'), panel = h('div', { class: 'panel' }), prompt = h('div', { class: 'prompt tone-violet' }), count = h('span', { class: 'sub' });
  root.append(h('div', { class: 'drill sniper' }, h('header', { class: 'subhead' }, h('a', { class: 'iconbtn', href: '#/practice', 'aria-label': 'Back' }, icon('back')), h('div', { class: 'grow' }, h('div', { class: 'title' }, 'DTR Sniper')), count), h('div', { class: 'drill-stage with-chart' }, prompt, chartEl, tools, panel)));

  async function next() {
    stop(); const mine = ++run; chart?.destroy(); chart = null;
    panel.replaceChildren(); tools.replaceChildren(); prompt.replaceChildren(h('p', {}, 'Finding a real setup'));
    chartEl.replaceChildren(h('div', { class: 'loading' }, 'Loading candles'));
    let got;
    try { got = await dtrScene(Math.random() < .65 ? 'valid' : 'invalid'); }
    catch (e) { if (!dead) chartEl.replaceChildren(h('div', { class: 'loading' }, e.message, h('button', { class: 'btn', onclick: next }, 'Retry'))); return; }
    if (dead || mine !== run) return;
    play(got);
  }

  function play({ sc, meta }) {
    const tick = D.SYMBOLS[meta.sym].tick, long = sc.side === 'long', k_ = long ? 1 : -1;
    const last = sc.kind === 'valid' ? sc.confirm + 5 : sc.invalid + 2;
    const w = cut(meta.m1, sc, last);
    let k = Math.max(20, w.s - 4 - rnd(6)), done = false;
    round++; count.textContent = `Round ${round}${streak > 1 ? `, ${streak} in a row` : ''}`;
    chartEl.replaceChildren(); chartEl.classList.remove('done');
    chart = new Chart(chartEl, { decimals: meta.decimals, tz: state.settings.tz, hideDate: true });
    chart.magnet = true; chart.fibSet = [0, .5, 1]; chart.bodySnap = true; chart.pad = .14;
    tools.replaceChildren(toolbar(chart));
    chart.overlays = areaOverlays(sc);
    chart.setBars(w.bars.slice(0, k + 1), 180, { reset: true, fit: 40 });
    requestAnimationFrame(() => { if (chart && !done) chart.setBars(w.bars.slice(0, k + 1), 180, { fit: 40 }); });
    prompt.replaceChildren(h('span', { class: 'chip' }, `${meta.label}, macro ${long ? 'bullish' : 'bearish'}`), h('p', {}, `Price is working toward your M30 area. ${long ? 'Buy' : 'Sell'} on the exact candle the setup completes, or stand aside if it dies.`));

    const step = () => {
      if (done) return;
      if (k >= w.bars.length - 1) return answer('end');
      k++; chart.setBars(w.bars.slice(0, k + 1), 180);
    };
    const playB = h('button', { class: 'btn', onclick: () => { if (timer) { stop(); playB.textContent = 'Play'; } else { timer = setInterval(step, 850); playB.textContent = 'Pause'; } } }, 'Play');
    const enter = h('button', { class: `btn grow ${long ? 'buy' : 'sell'}`, onclick: () => answer('enter') }, long ? '\u25b2 Buy now' : '\u25bc Sell now');
    panel.replaceChildren(h('div', { class: 'actions' }, playB, h('button', { class: 'btn grow', onclick: () => { stop(); playB.textContent = 'Play'; step(); } }, 'Next candle')),
      h('div', { class: 'actions' }, h('button', { class: 'btn', onclick: () => answer('skip') }, 'Stand aside'), enter));

    // the order a trader following the rules would place after candle `at`, played out on 1 minute data
    function result(at) {
      const bar = w.bars[at]; let cur = meta.m1.findIndex(b => b.t >= bar.t + 180) - 1;
      if (cur < 0) return null;
      const recent = w.bars.slice(Math.max(0, at - 2), at + 1), sl = long ? Math.min(...recent.map(b => b.l)) - 2 * tick : Math.max(...recent.map(b => b.h)) + 2 * tick;
      const entry = meta.m1[cur].c, risk = (entry - sl) * k_; if (risk <= 3 * tick) return null;
      const m30 = D.aggregate(meta.m1, 30, Math.max(0, cur - 6000), cur + 1).slice(0, -1);
      const liq = E.swings(m30).filter(p => p.type === (long ? 'H' : 'L')).map(p => p.price).filter(p => (p - entry) * k_ >= .8 * risk).sort((a, b) => Math.abs(a - entry) - Math.abs(b - entry))[0];
      const tp = liq !== undefined && Math.abs(liq - entry) <= 5 * risk ? liq : entry + k_ * 2 * risk;
      const res = simulate(meta.m1, cur, { side: sc.side, entry, sl, tp }, { tick, minute: pt, maxBars: 480, breakeven: true, manage: 'dtr' });
      return { ...res, entryPrice: entry, sl, tp };
    }

    function answer(act) {
      if (done) return; done = true; stop(); chartEl.classList.add('done'); tools.replaceChildren();
      const at = k, g = judge(w, sc.kind, at, act);
      noteDecision(state, sc.kind !== 'valid', act !== 'enter');
      (state.sniper ||= []).push(g.v); state.sniper = state.sniper.slice(-100); save(); logRep('sniper', g.ok);
      streak = g.ok ? streak + 1 : 0;
      const yours = act === 'enter' ? result(at) : null, model = sc.kind === 'valid' ? result(w.confirm) : null;
      const shown = yours || model, endT = shown ? meta.m1[Math.min(meta.m1.length - 1, shown.end)].t : 0;
      const all = D.aggregate(meta.m1, 3), upto = Math.max(w.bars.length, Math.min(w.bars.length + 50, all.findIndex(b => b.t > endT) - w.from));
      chart.setBars(all.slice(w.from, w.from + upto), 180);
      chart.overlays = [...areaOverlays(sc), legGlow(w), ...fibOverlays(w, sc), ...(act === 'end' ? [] : [{ kind: 'focus', i: at, label: 'you' }])];
      chart.lines = shown ? [{ price: shown.entryPrice, color: '#6b7a99', label: yours ? 'Your entry' : 'Model entry', fit: true }, { price: shown.sl, color: '#d4586a', label: 'Stop', fit: true }, { price: shown.tp, color: '#23a07c', label: 'Target', fit: true }] : [];
      chart.fitAll(); chart.animate(900);
      const stages = [['4H macro', true], ['M30 half tapped', at >= w.s - 1], ['Displacement', at > w.e], ['0.50 touched', w.touch !== null && at >= w.touch], ['Rejection closed', w.confirm !== null && at >= w.confirm]];
      const r = v => `${v > 0 ? '+' : ''}${v.toFixed(2)}R`;
      panel.replaceChildren(h('div', { class: `feedback ${g.ok ? 'good' : 'bad'}` }, h('strong', {}, g.title), h('p', {}, g.why),
        yours ? h('p', {}, `Your entry finished ${r(yours.r)}.${model && at !== w.confirm ? ` The confirmed entry finished ${r(model.r)}.` : ''}`) : model ? h('p', {}, `The confirmed entry finished ${r(model.r)}.`) : ''),
        h('p', { class: 'sub' }, act === 'end' ? 'What the chart had shown by the end:' : 'What the chart had shown when you decided:'),
        h('ol', { class: 'rail5' }, stages.map(([label, on], i) => h('li', { class: on ? 'on' : '', style: `--d:${i * 110}ms` }, label))),
        profile(),
        h('div', { class: 'actions sticky' }, h('button', { class: 'btn primary grow', onclick: next }, 'Next setup')));
      panel.scrollTop = 0;
    }
  }
  next().catch(e => { console.error(e); toast(e.message); });
  return () => { dead = true; stop(); chart?.destroy(); };
}
