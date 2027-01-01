// Spot the setup, then act. One chart from start to finish: candles step forward, you buy, sell or call
// no trade, and then the whole setup is drawn onto that same chart. Valid ones come from the A+ library.
import { h, state, save } from './ui.js';
import * as D from './data.js';
import * as E from './engine.js';
import { SETUPS, market, analyze } from './setups.js';
import { loadBank } from './tradedrill.js';
import { place } from './tools.js';
import { itemsFor, tfForRule, VIEWS } from './trademarkup.js';
import { dealSetup, fullOverlays, frameSetup, contextChart, ruleList, logSheet, fallbackPlan } from './setupview.js';
import { noteDecision } from './metrics.js';
import { CHAPTERS } from './chapters.js';
import { status } from './path.js';

const ENTRY_TF = { dtr: 3, m15: 1, mslsd: 1, orb: 5 };
const TFS = { dtr: [3, 30, 240], m15: [1, 5, 15], mslsd: [1, 5, 15, 240], orb: [5, 15, 1440] };
// how many entry candles you step through before the signal, and how late a click still counts
const LEAD = { dtr: 10, m15: 15, mslsd: 15, orb: 6 }, LATE = { dtr: 1, m15: 3, mslsd: 3, orb: 0 };
const rnd = n => Math.floor(Math.random() * n);
const tfName = v => D.TFS.find(x => x[0] === v)[1];

async function waitCard(key) {
  const list = (await loadBank())[key].wait;
  for (let n = 0; n < 40; n++) {
    const [sym, day, t, macro] = list[rnd(list.length)];
    const m1 = await D.loadWindow(sym, day, 1), cur = m1.findIndex(b => b.t === t), tick = D.SYMBOLS[sym].tick;
    if (cur < 0) continue;
    const a = analyze(key, market(m1, cur, tick), macro || null);
    if (a.best.valid) continue;
    return { key, sym, tick, m1, cur, end: Math.min(m1.length - 1, cur + 60 * ENTRY_TF[key]), side: macro || a.best.side, a, macro: macro || null };
  }
  throw new Error('Could not build a chart, try again');
}

export async function spotSetup(key) {
  const valid = Math.random() < .65;
  const m = valid ? await dealSetup(key, (state.spotSeen ||= {}), state.settings.tsWinners !== false) : await waitCard(key);
  if (valid) save();
  return question(m, valid);
}

// the chapters of the coach, as a checklist to work through on the live chart
function checklist(key) {
  const list = CHAPTERS[key].filter(c => c.kind === 'chapter'), count = h('small', {});
  const boxes = [];
  const sync = () => (count.textContent = `${boxes.filter(b => b.checked).length} of ${list.length} seen`);
  const items = list.map(c => {
    const box = h('input', { type: 'checkbox', onchange: sync, 'aria-label': `Seen: ${c.title}` }); boxes.push(box);
    return h('li', {}, h('label', {}, box, h('span', {}, h('b', {}, c.title), h('small', {}, c.goal))),
      h('details', {}, h('summary', {}, 'How'), h('ul', {}, c.see.map(([w, line]) => h('li', {}, h('b', {}, w), ` ${line}`)))));
  });
  sync();
  return h('details', { class: 'spot-check', open: !status(key).complete },
    h('summary', {}, h('span', {}, 'Checklist: work top to bottom'), count),
    h('ol', {}, items), h('a', { class: 'btn quiet wide', href: `#/coach/${key}/${list[0].id}` }, 'Not sure? Learn it chapter by chapter'));
}

function question(m, valid) {
  const { key, m1, cur, sym } = m, tf = ENTRY_TF[key], dec = sym === 'GC' ? 1 : 2, long = m.side === 'long';
  // the candle of the entry timeframe that completes the setup, and a fixed first candle so the chart never jumps
  const s0 = Math.max(0, cur - Math.max(2400, tf * 480));
  const all = D.aggregate(m1, tf, s0, m.end + 1);
  let signal = all.findIndex(b => b.t > m1[cur].t) - 1; if (signal < 0) signal = all.length - 1;
  const first = Math.max(20, signal - LEAD[key] + rnd(4));
  return {
    kind: 'custom', type: 'live', tf, label: `${sym} ${tfName(tf)}`, sym, decimals: dec, noTrade: true, selfView: true,
    bars: all.slice(0, first + 1), scene: valid ? 'valid' : 'invalid',
    prompt: `${m.macro ? `Your macro is ${m.macro === 'long' ? 'bullish' : 'bearish'}. ` : ''}${SETUPS[key].short}: step the candles. Buy or sell on the candle that completes the setup, or call no trade.`,
    explain: valid ? `A ${long ? 'buy' : 'sell'}: every rule was met on the signal candle.` : 'No trade: at least one rule was missing.',
    mount({ chart, actions, tools, finish }) {
      let k = first, shown = tf, done = false, items = [];
      const upTo = i => (i >= all.length - 1 ? m1.length : all[i + 1].t);
      const view = () => {
        if (shown === tf) return all.slice(0, k + 1);
        // higher timeframes never show past the newest candle on screen
        let end = cur; const limit = upTo(k);
        while (end < m1.length - 1 && m1[end + 1].t < limit) end++; while (end > 0 && m1[end].t >= limit) end--;
        return D.aggregate(m1, shown, 0, end + 1).slice(-300);
      };
      const paint = (reset = false) => { chart.bars = view(); chart.tfSec = shown * 60; if (reset) chart.resetView(60); chart.draw(); };
      const row = h('div', { class: 'tfs' });
      const pick = v => {
        shown = v; [...row.children].forEach(b => b.classList.toggle('on', +b.dataset.tf === v));
        chart.overlays = []; paint(true);
        if (done) reveal();
      };
      row.append(...TFS[key].map(v => h('button', { type: 'button', 'data-tf': v, class: v === tf ? 'on' : '', onclick: () => pick(v) }, tfName(v))));
      tools.replaceChildren(row, checklist(key));
      paint(true);
      requestAnimationFrame(() => { if (!chart.dead && !done) paint(true); });

      // the whole setup, on the timeframe on screen
      function reveal(focusRule) {
        if (valid) {
          if (focusRule) {
            const list = itemsFor(m.marks, key, VIEWS[key].show[shown] ? shown : tf, focusRule.id);
            chart.overlays = place(chart, list); items = list;
          } else {
            const full = fullOverlays(chart, m, shown, { trade: true, levels: false });
            chart.overlays = full.overlays; items = full.items;
          }
        } else {
          // several rules share a drawing (the same range box, the same zone): draw it once
          items = [...new Map((focusRule ? focusRule.ov || [] : m.a.best.rules.flatMap(r => r.ov || [])).map(o => [JSON.stringify(o), o])).values()];
          chart.overlays = place(chart, items);
        }
        chart.draw();
      }
      const answer = act => {
        if (done) return; done = true;
        const side = long ? 'long' : 'short', early = k < signal, late = k > signal + LATE[key];
        let ok, note;
        if (act === 'none') {
          ok = !valid && k >= Math.min(signal, all.length - 1);
          note = ok ? 'Right: this never became a setup.' : valid ? (early ? 'You stood down too early. The setup completed a few candles later.' : 'This was a valid setup and you passed on it.') : 'No trade was right, but the decision candle had not printed yet.';
        } else {
          ok = valid && act === side && !early && !late;
          note = ok ? 'Right side, right candle.' : !valid ? 'That was not a setup. See what was missing below.' : act !== side ? `Wrong side: this one was a ${long ? 'buy' : 'sell'}.` : early ? 'Too early: the setup had not completed yet.' : 'Too late: the entry had gone. Do not chase.';
        }
        noteDecision(state, !valid, act === 'none');
        // carry the same chart forward to where the trade ended
        const asked = k;
        k = valid ? Math.max(k, Math.min(all.length - 1, all.findIndex(b => b.t > m1[m.end].t) - 1 < 0 ? all.length - 1 : all.findIndex(b => b.t > m1[m.end].t) + 4)) : Math.min(all.length - 1, Math.max(k, signal + 12));
        k = Math.min(k, all.length - 1);
        const orderSide = act === 'none' ? (valid ? side : m.side) : act;
        const p = valid ? m.plan : m.a.best.plan, levels = p && [p.entry, p.sl, p.tp].every(Number.isFinite) && orderSide === m.side ? { entry: p.entry, sl: p.sl, tp: p.tp } : null;
        const drawnLevels = valid ? m.plan : levels;
        const ctx = valid ? contextChart(m) : null;
        const result = valid ? h('p', { class: 'sub' }, `${key === 'dtr' || key === 'm15' ? 'The A+ exit' : 'The playbook exit'} ${m.trade.pts > 0 ? 'made' : 'lost'} ${(m.trade.pts / m.trade.risk > 0 ? '+' : '')}${(m.trade.pts / m.trade.risk).toFixed(2)}R before costs.`) : '';
        const log = h('button', { type: 'button', class: 'btn wide', onclick: () => logSheet({ key, sym, m1, cur, side: orderSide, levels: levels || fallbackPlan(m1, cur, orderSide, m.tick), drawings: chart.drawings, marks: valid ? m.marks : null, took: act !== 'none', onDone: () => { log.disabled = true; log.textContent = 'Saved to My trades'; } }) }, 'Log to My trades');
        const rules = valid ? ruleList(m, r => { const want = tfForRule(m.marks, key, r.id, shown); if (want !== shown && TFS[key].includes(want)) pick(want); reveal(r); })
          : h('ul', { class: 'rules' }, m.a.best.rules.map(r => h('li', { class: r.pass ? 'ok' : 'no' }, h('button', { type: 'button', onclick: () => reveal(r) }, h('span', {}, `${r.pass ? '\u2713' : '\u2717'} ${r.label}`, r.detail ? h('small', {}, r.detail) : '')))));
        const node = h('div', {}, result, log, ctx?.el || '',
          h('h3', {}, 'What was there'), h('p', { class: 'sub' }, 'Everything is drawn on the chart. Tap a rule to see it alone.'),
          h('button', { type: 'button', class: 'btn small', onclick: () => reveal() }, 'Show everything'), rules);
        if (shown !== tf) { shown = tf; [...row.children].forEach(b => b.classList.toggle('on', +b.dataset.tf === tf)); }
        finish(ok, [], note, { node });
        const prompt = chart.el.closest('.drill-stage')?.querySelector('.prompt'); if (prompt) prompt.hidden = true;
        paint();
        chart.lines = drawnLevels ? [['entry', 'Entry', '#6b7a99'], ['sl', 'Stop', '#d4586a'], ['tp', 'Target', '#23a07c']].map(([q, label, color]) => ({ price: drawnLevels[q], label, color, fit: true })) : [];
        reveal();
        frameSetup(chart, items);
        if (asked !== signal && valid && asked < all.length) chart.overlays.push({ kind: 'focus', i: asked, label: 'you' });
        chart.draw();
      };
      const step = () => {
        if (done) return;
        if (k >= Math.min(all.length - 1, signal + (valid ? LATE[key] + 3 : 6))) return answer('none');
        k++; paint();
      };
      actions.replaceChildren(
        h('button', { type: 'button', class: 'btn primary wide', onclick: step }, 'Next candle'),
        h('div', { class: 'hands-row' },
          h('button', { type: 'button', class: 'btn sell', onclick: () => answer('short') }, 'Sell now'),
          h('button', { type: 'button', class: 'btn', onclick: () => answer('none') }, 'No trade'),
          h('button', { type: 'button', class: 'btn buy', onclick: () => answer('long') }, 'Buy now')));
    },
  };
}
