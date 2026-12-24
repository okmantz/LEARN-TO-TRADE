// Learn: concept lessons and whole-strategy guides.
import { h, icon, state, save, seg, toast, head, row, today } from './ui.js';
import * as D from './data.js';
import * as E from './engine.js';
import { Chart } from './chart.js';
import { toolbar, place } from './tools.js';
import { CONCEPTS, GROUPS, concept } from './concepts.js';
import { GUIDES } from './guides.js';
import { player } from './anim.js';
import { DRILLS } from './drills.js';
import { CARDS, VIDEOS } from './content.js';
import { SETUPS, market, analyze, analyzeSide } from './setups.js';
import { loadBank } from './tradedrill.js';

const prog = id => state.studied[id] || (state.studied[id] = {});
const done = id => !!state.studied[id]?.quiz;

export function learnView(root, params) {
  if (params.kind === 'concept' && concept(params.id)) return conceptPage(root, concept(params.id), params.sub);
  if (params.kind === 'strategy' && GUIDES[params.id]) return guidePage(root, params.id, params.sub);
  const tab = params.kind === 'concepts' || params.kind === 'videos' ? params.kind : 'strategies';
  root.append(head('Learn', 'Read it, watch it, find it on a chart, then trade it.'),
    seg([['strategies', 'Strategies'], ['concepts', 'Concepts'], ['videos', 'Videos']], tab, v => (location.hash = `#/learn/${v}`)));
  if (tab === 'strategies') {
    root.append(h('p', { class: 'lead' }, 'Each guide shows how the parts fit together, then walks a real chart one rule at a time.'),
      h('div', { class: 'strategies' }, Object.entries(GUIDES).map(([k, g]) => h('a', { class: 'card strategy', href: `#/learn/strategy/${k}` },
        h('h3', {}, g.name), h('p', {}, g.tagline), h('div', { class: 'flow' }, g.steps.map(s => h('span', {}, s.t)))))),
      h('h2', { class: 'section' }, 'Reference'), h('div', { class: 'list' }, row('#/library', 'Course library', 'Playbooks, guides and research, readable offline')));
  } else if (tab === 'concepts') {
    const q = h('input', { type: 'search', placeholder: 'Search concepts, for example FVG', 'aria-label': 'Search concepts', oninput: () => render() }), list = h('div');
    const render = () => {
      const t = q.value.trim().toLowerCase(); list.replaceChildren();
      for (const g of GROUPS) {
        const items = CONCEPTS.filter(c => c.group === g && (!t || `${c.title} ${c.short} ${c.id}`.toLowerCase().includes(t))); if (!items.length) continue;
        list.append(h('h2', { class: 'section' }, g), h('div', { class: 'list' }, items.map(c => row(`#/learn/concept/${c.id}`, c.title, c.short, done(c.id) ? h('span', { class: 'done' }, icon('check')) : null))));
      }
      if (!list.children.length) list.append(h('p', { class: 'sub' }, 'Nothing matches. Try a shorter word.'));
    };
    root.append(h('p', { class: 'sub' }, `${CONCEPTS.filter(c => done(c.id)).length} of ${CONCEPTS.length} checked off. A concept is checked off when you pass its quiz.`), q, list); render();
  } else {
    const players = [];
    const grid = h('div', { class: 'list' }, CONCEPTS.filter(c => c.scene).map(c => row(`#/learn/concept/${c.id}/watch`, c.title, 'Animated lesson, works offline', icon('play', 18))));
    root.append(h('h2', { class: 'section' }, 'Animated lessons'), grid,
      h('h2', { class: 'section' }, 'On YouTube (needs a connection)'), h('div', { class: 'list' }, VIDEOS.map(([id, title]) => row(`https://youtu.be/${id}`, title, 'Opens YouTube', icon('link', 18), true))));
    return () => players.forEach(p => p.destroy());
  }
}

// ---- a real chart: find it yourself, then reveal what the rules see ----
function findOnChart(ex) {
  let chart = null, answers = [], shown = false, run = 0;
  const el = h('div', { class: 'chart example' }), cap = h('p', { class: 'sub' }), tools = h('div');
  const reveal = h('button', { class: 'btn primary grow', onclick: () => { shown = !shown; chart.overlays = shown ? answers : []; chart.draw(); reveal.textContent = shown ? 'Hide the answer' : 'Reveal the answer'; } }, 'Reveal the answer');
  async function load() {
    const mine = ++run;
    el.replaceChildren(h('div', { class: 'loading' }, 'Loading chart')); tools.replaceChildren(); chart?.destroy(); chart = null; shown = false; reveal.textContent = 'Reveal the answer';
    const sym = 'NQ', { days } = await D.loadDaily(sym);
    for (let t = 0; t < 40; t++) {
      const day = days[40 + Math.floor(Math.random() * (days.length - 42))]; if (day.roll || day.n < 1000) continue;
      const m1 = await D.loadWindow(sym, day.d, t > 8 ? 0 : ex.tf >= 30 ? 1 : 0), all = D.aggregate(m1, ex.tf);
      const start = all.findIndex(b => D.tradingDay(b.t) === day.d), bars = all.slice(start + 8, start + 68); if (bars.length < 40) continue;
      const ov = find(ex.kind, bars); if (!ov) continue;
      if (mine !== run || !el.isConnected) return;
      el.replaceChildren(); answers = ov;
      chart = new Chart(el, { tz: state.settings.tz }); chart.setBars(bars, ex.tf * 60, { reset: true, fit: bars.length });
      tools.replaceChildren(toolbar(chart));
      cap.textContent = `NQ ${D.TFS.find(x => x[0] === ex.tf)[1]}, ${day.d}. Mark what you find with the tools, then reveal.`;
      return;
    }
    cap.textContent = 'No clean example found this time. Try another chart.';
  }
  const node = h('div', {}, el, tools, h('div', { class: 'actions' }, reveal, h('button', { class: 'btn', onclick: () => load() }, 'New chart')), cap);
  queueMicrotask(() => load().catch(e => (cap.textContent = e.message)));
  return { el: node, destroy() { run++; chart?.destroy(); } };
}
function find(kind, bars) {
  const box = (from, z, color, label, to) => ({ kind: 'box', from, to, bot: z.bot, top: z.top, color, label });
  if (kind === 'swings' || kind === 'trend') {
    const sw = E.swings(bars, kind === 'trend' ? 3 : 1); if (kind === 'trend' && E.trendFrom(sw) === 'range') return null;
    return sw.map(s => ({ kind: 'mark', i: s.i, pos: s.type === 'H' ? 'above' : 'below', color: s.type === 'H' ? 'down' : 'up' }));
  }
  if (kind === 'structure') { const ev = E.structure(bars, 2); return ev.length < 3 ? null : ev.slice(-6).map(e => ({ kind: 'seg', from: e.from, to: e.k, price: e.price, color: e.type === 'sweep' ? 'accent' : e.dir, label: e.type === 'sweep' ? 'Sweep' : e.type, dash: e.type === 'sweep' })); }
  if (kind === 'liquidity') { const lv = E.equalLevels(bars); return lv.length ? lv.slice(0, 3).map(x => ({ kind: 'seg', from: x.idx[0], price: x.price, color: 'accent', label: x.type === 'H' ? 'Equal highs' : 'Equal lows', dash: true })) : null; }
  if (kind === 'fvg') { const g = E.fvgs(bars).filter(g => g.size >= .35); return g.length < 2 ? null : g.slice(0, 4).map(g => box(g.i - 1, g, g.dir, 'FVG', g.i + 1)); }
  if (kind === 'ob') { const z = E.orderBlocks(bars).filter(z => z.d < 50); return z.length ? z.slice(0, 2).flatMap(z => [box(z.s, z, z.dir, z.dir === 'up' ? 'Bullish OB' : 'Bearish OB'), { kind: 'seg', from: z.levelFrom, to: z.d, price: z.level, color: 'ink', label: 'BOS' }, { kind: 'focus', i: z.d }]) : null; }
  if (kind === 'sd') { const p = E.sdPatterns(bars).find(p => p.s > 5 && p.e < 45); return p ? [box(p.s, p, p.demand ? 'up' : 'down', `${p.code} ${p.demand ? 'demand' : 'supply'}`)] : null; }
  return null;
}

function quiz(items, onPass) {
  const answered = new Set(); let right = 0;
  const out = h('p', { class: 'sub', 'aria-live': 'polite' });
  return h('div', {}, items.map(([q, a, ...w], qi) => {
    const opts = [a, ...w].map(v => [Math.random(), v]).sort((x, y) => x[0] - y[0]).map(x => x[1]);
    return h('div', { class: 'question' }, h('p', {}, q), h('div', { class: 'actions stack' }, opts.map(o => h('button', { class: 'btn choice', onclick: e => {
      if (answered.has(qi)) return; answered.add(qi); const ok = o === a; if (ok) right++; e.currentTarget.classList.add(ok ? 'good' : 'bad');
      if (!ok) [...e.currentTarget.parentNode.children].find(b => b.textContent === a)?.classList.add('good');
      if (answered.size === items.length) { out.textContent = `${right} of ${items.length} correct.${right === items.length ? ' Checked off.' : ' Reopen the page to try again.'}`; if (right === items.length) onPass(); }
    } }, o))));
  }), out);
}

function conceptPage(root, c, sub) {
  let cleanup = [];
  const body = h('div');
  const tabs = [['read', 'Read'], ...(c.scene ? [['watch', 'Watch']] : []), ...(c.example || c.drills?.length ? [['find', 'Find it']] : []), ['quiz', 'Quiz']];
  let tab = tabs.some(t => t[0] === sub) ? sub : 'read';
  const show = () => {
    cleanup.forEach(x => x.destroy()); cleanup = []; body.replaceChildren();
    if (tab === 'read') {
      body.append(h('article', { class: 'prose' }, h('div', { html: c.what }), h('h2', {}, 'Why it matters'), h('div', { html: c.why }),
        h('h2', {}, 'How to identify it'), h('ol', {}, c.find.map(x => h('li', {}, x))), h('h2', {}, 'How to use it'), h('div', { html: c.trade }),
        h('h2', {}, 'Common mistakes'), h('ul', {}, c.mistakes.map(x => h('li', {}, x))),
        h('h2', {}, 'Questions people ask'), c.faq.map(([q, a]) => h('details', {}, h('summary', {}, q), h('p', {}, a)))));
    } else if (tab === 'watch') {
      const p = player(c.scene); cleanup.push(p); body.append(p.el);
      if (c.yt) body.append(h('a', { class: 'btn wide', href: `https://youtu.be/${c.yt}`, target: '_blank', rel: 'noopener' }, icon('link', 16), 'Longer video on YouTube (needs a connection)'));
    } else if (tab === 'find') {
      if (c.example) { const f = findOnChart(c.example); cleanup.push(f); body.append(h('h2', { class: 'section' }, 'On a real chart'), f.el); }
      if (c.drills?.length) body.append(h('h2', { class: 'section' }, 'Graded drills'), h('div', { class: 'list' }, c.drills.map(id => { const d = DRILLS.find(x => x.id === id); return d && row(`#/drill/${id}`, d.name, d.level); })));
    } else body.append(quiz(c.quiz, () => { prog(c.id).quiz = today(); save(); toast('Concept checked off'); }));
    if (c.setup) body.append(h('a', { class: 'btn primary wide', href: `#/practice/trade/${c.setup}` }, `Trade it: ${SETUPS[c.setup].short} drill`));
    if (c.strategy) body.append(h('a', { class: 'btn wide', href: `#/learn/strategy/${c.strategy}` }, `See the whole ${GUIDES[c.strategy].name} strategy`));
  };
  const i = CONCEPTS.indexOf(c), nx = CONCEPTS[i + 1];
  root.append(head(c.title, c.short, '#/learn/concepts'), seg(tabs, tab, v => { tab = v; show(); }), body,
    nx ? h('div', { class: 'list nextup' }, row(`#/learn/concept/${nx.id}`, `Next: ${nx.title}`, nx.group)) : '');
  show();
  return () => cleanup.forEach(x => x.destroy());
}

// ---- real walkthrough: reveal a valid setup one rule at a time ----
function walkthrough(key) {
  let chart = null, step = 0, q = null, run = 0;
  const el = h('div', { class: 'chart example' }), text = h('div', { class: 'walk-text', 'aria-live': 'polite' }), tfs = h('div', { class: 'tfs' });
  const prev = h('button', { class: 'btn', onclick: () => { step--; paint(); } }, 'Back'), nextB = h('button', { class: 'btn primary grow', onclick: () => { step++; paint(); } }, 'Next rule');
  async function load() {
    const mine = ++run;
    el.replaceChildren(h('div', { class: 'loading' }, 'Loading a real example'));
    const bank = await loadBank(), list = [...bank[key].long, ...bank[key].short];
    const [sym, day, t, macro] = list[Math.floor(Math.random() * list.length)];
    const m1 = await D.loadWindow(sym, day, 1), cur = m1.findIndex(b => b.t === t);
    if (mine !== run || !el.isConnected) return;
    const mk = market(m1, cur, D.SYMBOLS[sym].tick), a = analyze(key, mk, macro || null);
    q = { sym, day, m1, cur, side: a.best.side, rules: a.best.rules, plan: a.best.plan, tf: SETUPS[key].tf, macro }; step = 0;
    el.replaceChildren(); chart?.destroy();
    chart = new Chart(el, { tz: state.settings.tz, decimals: sym === 'GC' ? 1 : 2 });
    tfs.replaceChildren(...SETUPS[key].tfs.map(v => h('button', { onclick: () => { q.tf = v; paint(true); } }, D.TFS.find(x => x[0] === v)[1])));
    paint();
  }
  // the timeframe each rule is read on
  const RULE_TF = { orb: { range: 5, break: 5, chase: 5, time: 5 }, mslsd: { trend: 240, zone: 15, sweep: 5, choch: 1, asia: 1, room: 15 }, m15: { trend: 15, window: 15, poi: 5, trigger: 1 }, dtr: { h4: 240, mid: 30, disp: 3, retrace: 3, valid: 3 } };
  function paint(keepTf) {
    const n = q.rules.length; step = Math.max(0, Math.min(n, step));
    const r = q.rules[step];
    if (!keepTf && r) q.tf = RULE_TF[key][r.id] || q.tf;
    if (!keepTf && !r) q.tf = SETUPS[key].tf;
    [...tfs.children].forEach((b, i) => b.classList.toggle('on', SETUPS[key].tfs[i] === q.tf));
    chart.bars = D.aggregate(q.m1, q.tf, Math.max(0, q.cur - Math.max(2500, q.tf * 200)), q.cur + 1); chart.tfSec = q.tf * 60;
    chart.offset = 6; chart.yShift = 0; chart.yZoom = 1; chart.bw = Math.max(3.5, (chart.pw || 300) / 75);
    chart.overlays = place(chart, r ? r.ov : q.rules.flatMap(x => x.ov).filter(o => o.kind !== 'focus'));
    chart.lines = r ? [] : [{ price: q.plan.entry, color: '#6b7a99', label: 'Entry', fit: true }, { price: q.plan.sl, color: '#d4586a', label: 'Stop', fit: true }, { price: q.plan.tp, color: '#23a07c', label: 'Target', fit: true }];
    chart.draw();
    const head_ = `${q.sym} ${q.day}, ${q.side === 'long' ? 'buy' : 'sell'} setup`;
    text.replaceChildren(h('small', {}, r ? `${head_}, rule ${step + 1} of ${n}` : head_), h('strong', {}, r ? r.label : 'All rules met: the plan'),
      h('p', {}, r ? (r.detail || 'Met.') : `${q.plan.why} Entry ${q.plan.entry.toFixed(2)}, stop ${q.plan.sl.toFixed(2)}, target ${q.plan.tp.toFixed(2)}.`));
    prev.disabled = step === 0; nextB.disabled = step === n; nextB.textContent = step === n - 1 ? 'Show the plan' : 'Next rule';
  }
  const node = h('div', {}, tfs, el, text, h('div', { class: 'actions' }, prev, nextB), h('button', { class: 'btn quiet wide', onclick: () => load() }, 'Another real example'));
  queueMicrotask(() => load().catch(e => text.replaceChildren(h('p', {}, e.message))));
  return { el: node, destroy() { run++; chart?.destroy(); } };
}

function guidePage(root, key, sub) {
  const g = GUIDES[key];
  let cleanup = [];
  const body = h('div');
  const tabs = [['map', 'The whole picture'], ['walk', 'Walkthrough'], ['rules', 'Rules']];
  let tab = tabs.some(t => t[0] === sub) ? sub : 'map';
  const show = () => {
    cleanup.forEach(x => x.destroy()); cleanup = []; body.replaceChildren();
    if (tab === 'map') {
      body.append(h('article', { class: 'prose', html: g.idea }), h('h2', { class: 'section' }, 'How the parts connect'),
        h('ol', { class: 'pipeline' }, g.steps.map(s => h('li', {}, h('div', { class: 'pipe-head' }, h('strong', {}, s.t), s.tf ? h('span', {}, s.tf) : ''),
          h('p', { class: 'ask' }, s.ask), h('p', {}, s.do), h('p', { class: 'stopif' }, h('b', {}, 'Stop here if: '), s.no), h('a', { href: `#/learn/concept/${s.c}` }, `Lesson: ${concept(s.c).title}`)))),
        h('h2', { class: 'section' }, 'Once you are in'), h('ul', { class: 'plain' }, g.manage.map(x => h('li', {}, x))),
        h('article', { class: 'prose', html: g.models }));
    } else if (tab === 'walk') {
      const w = walkthrough(g.setup), p = player(g.scene); cleanup.push(w, p);
      body.append(h('p', { class: 'sub' }, 'A real moment from the data where every rule the app checks was met. Step through them in order. This shows what a setup looks like, not that it wins.'), w.el,
        h('h2', { class: 'section' }, 'The key pattern, animated'), p.el);
    } else {
      body.append(h('h2', { class: 'section' }, 'Do not trade'), h('ul', { class: 'plain' }, g.avoid.map(x => h('li', {}, x))),
        h('h2', { class: 'section' }, 'What the written rules leave open'), h('p', { class: 'sub' }, 'Where the course does not set a number, this is what the app does. Your judgment may differ.'),
        g.open.map(([q, a]) => h('details', { class: 'card' }, h('summary', {}, q), h('p', {}, a))),
        h('h2', { class: 'section' }, 'Check yourself'), quiz(CARDS[key].q.slice(0, 5).map(q => q.slice(0, 4)), () => { prog('guide-' + key).quiz = today(); save(); }),
        g.docs.length ? h('h2', { class: 'section' }, 'Source documents') : '', g.docs.length ? h('div', { class: 'list' }, g.docs.map(id => row(`#/library/${id}`, id.replace(/-/g, ' ').replace(/^\w/, x => x.toUpperCase()).replace(/dtr|mslsd|m15/i, x => x.toUpperCase()), 'In the library'))) : '');
    }
    body.append(h('h2', { class: 'section' }, 'Practise it'), h('a', { class: 'btn primary wide', href: `#/practice/trade/${g.setup}` }, 'Trade drills'),
      h('a', { class: 'btn wide', href: `#/replay/strategy/${key}` }, 'Replay a session'), h('a', { class: 'btn wide', href: `#/drill/rules-${key}` }, 'Rule flashcards'));
  };
  root.append(head(g.name, g.tagline, '#/learn/strategies'), seg(tabs, tab, v => { tab = v; show(); }), body);
  show();
  return () => cleanup.forEach(x => x.destroy());
}
