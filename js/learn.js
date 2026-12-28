// Learn: concept lessons and whole-strategy guides.
import { h, icon, state, save, seg, toast, head, row, today } from './ui.js';
import * as D from './data.js';
import * as E from './engine.js';
import { Chart } from './chart.js';
import { place, toolbar, expander } from './tools.js';
import { casesView, identifyView, decideView, RULE_TF, IDENTIFY } from './practice.js';
import { CASES } from './cases.js';
import { CONCEPTS, GROUPS, concept } from './concepts.js';
import { GUIDES } from './guides.js';
import { player } from './anim.js';
import { figures } from './figures.js';
import { flowRail } from './flow.js';
import { strategyCard } from './cards.js';
import { CORE, pathKey, status } from './path.js';
import { DRILLS } from './drills.js';
import { CARDS, VIDEOS } from './content.js';
import { sceneArt, tile, tone, groupHead, TONES } from './art.js';
import { SETUPS, market, analyze, analyzeSide } from './setups.js';
import { loadBank } from './tradedrill.js';

const prog = id => state.studied[id] || (state.studied[id] = {});
const done = id => !!state.studied[id]?.quiz;

export function learnView(root, params) {
  if (params.kind === 'concept' && concept(params.id)) return conceptPage(root, concept(params.id), params.sub);
  if (params.kind === 'strategy' && GUIDES[params.id]) return guidePage(root, params.id, params.sub);
  const tab = params.kind === 'concepts' || params.kind === 'videos' ? params.kind : 'strategies';
  root.append(head('Learn', 'Read it, watch it, find it on a chart, then trade it.'),
    h('a', { class: 'searchlink', href: '#/search' }, icon('search', 17), 'Search lessons, drills, terms and documents'),
    seg([['strategies', 'Strategies'], ['concepts', 'Concepts'], ['videos', 'Videos']], tab, v => (location.hash = `#/learn/${v}`)));
  if (tab === 'strategies') {
    root.append(h('p', { class: 'lead' }, 'Each guide shows how the parts fit together, then walks a real chart one rule at a time.'),
      h('div', { class: 'sc-grid' }, CORE.map(k => strategyCard(k, { href: `#/learn/strategy/${k}`, current: pathKey() === k, status: status(k) }))),
      h('h2', { class: 'section' }, 'Reference'), h('div', { class: 'list' }, row('#/library', 'Course library', 'Playbooks, guides and research, readable offline')));
  } else if (tab === 'concepts') {
    const q = h('input', { type: 'search', placeholder: 'Search concepts, for example FVG', 'aria-label': 'Search concepts', oninput: () => render() }), list = h('div');
    const render = () => {
      const t = q.value.trim().toLowerCase(); list.replaceChildren();
      for (const g of GROUPS) {
        const items = CONCEPTS.filter(c => c.group === g && (!t || `${c.title} ${c.short} ${c.id}`.toLowerCase().includes(t))); if (!items.length) continue;
        list.append(groupHead(g, `${items.filter(c => done(c.id)).length} of ${items.length} done`), h('div', { class: 'tile-grid' }, items.map(c => tile({ href: `#/learn/concept/${c.id}`, toneName: g, art: sceneArt(c.scene || c.id), title: c.title, sub: c.short, badge: done(c.id) ? '\u2713 Done' : '' }))));
      }
      if (!list.children.length) list.append(h('p', { class: 'sub' }, 'Nothing matches. Try a shorter word.'));
    };
    root.append(h('p', { class: 'sub' }, `${CONCEPTS.filter(c => done(c.id)).length} of ${CONCEPTS.length} checked off. A concept is checked off when you pass its quiz.`), h('div', { class: 'list' }, row('#/vocab', 'The words first', 'Contracts, ticks, sessions, R, stops, evaluations'), row('#/map', 'Concept map', 'What builds on what')), q, list); render();
  } else {
    for (const g of GROUPS) {
      const items = CONCEPTS.filter(c => c.group === g && c.scene); if (!items.length) continue;
      root.append(groupHead(g, `${items.length} animated`), h('div', { class: 'tile-grid' }, items.map(c => tile({ href: `#/learn/concept/${c.id}/watch`, toneName: g, art: sceneArt(c.scene), play: true, title: c.title, sub: 'Animated, works offline' }))));
    }
    const art = ['candles', 'trend', 'liquidity', 'ob', 'mslsd', 'risk'], tones = ['Foundations', 'Market structure', 'Liquidity', 'Zones', 'Strategy tools', 'Risk'];
    root.append(groupHead('Zones', 'Needs a connection'), h('div', { class: 'tile-grid' }, VIDEOS.map(([id, title], i) => tile({ href: `https://youtu.be/${id}`, ext: true, toneName: tones[i % 6], art: sceneArt(art[i % 6]), play: true, badge: 'YouTube', title, sub: 'Opens YouTube' }))));
    root.lastElementChild.previousElementSibling.querySelector('h2').textContent = 'On YouTube';
  }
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
  const tabs = [['read', 'Read'], ...(c.scene ? [['watch', 'Watch']] : []), ...(CASES[c.id] ? [['cases', 'Cases']] : []), ...(IDENTIFY[c.id] ? [['find', 'Find it']] : []), ...(c.drills?.length || c.setup ? [['drill', 'Drill']] : []), ['quiz', 'Quiz']];
  let tab = tabs.some(t => t[0] === sub) ? sub : 'read';
  const show = () => {
    cleanup.forEach(x => x.destroy()); cleanup = []; body.replaceChildren();
    if (tab === 'read') {
      const card = (toneName, ic, title, ...kids) => h('section', { class: tone(toneName) }, h('h2', {}, icon(ic, 17), title), ...kids);
      body.append(h('article', { class: 'prose cards' },
        card(c.group, 'book', 'What it is', h('div', { html: c.what }), figures(c.id)),
        card('Liquidity', 'bulb', 'Why it matters', h('div', { html: c.why })),
        card('Market structure', 'target', 'How to identify it', h('ol', {}, c.find.map(x => h('li', {}, x)))),
        card('Strategy tools', 'chart', 'How to use it', h('div', { html: c.trade })),
        card('Mark up', 'alert', 'Common mistakes', h('ul', {}, c.mistakes.map(x => h('li', {}, x)))),
        card('Zones', 'help', 'Questions people ask', c.faq.map(([q, a]) => h('details', {}, h('summary', {}, q), h('p', {}, a))))));
    } else if (tab === 'watch') {
      const p = player(c.scene); cleanup.push(p); body.append(p.el);
      if (c.yt) body.append(h('a', { class: 'btn wide', href: `https://youtu.be/${c.yt}`, target: '_blank', rel: 'noopener' }, icon('link', 16), 'Longer video on YouTube (needs a connection)'));
    } else if (tab === 'cases') {
      const v = casesView(c.id); cleanup.push(v); body.append(h('p', { class: 'sub' }, 'Including the near-misses that look right and are not.'), v.el);
    } else if (tab === 'find') {
      const v = identifyView(c.id, c.example?.tf); cleanup.push(v); body.append(v.el);
    } else if (tab === 'drill') {
      if (c.drills?.length) body.append(h('a', { class: 'btn primary wide', href: `#/drill/${c.drills[0]}/5` }, 'Finish with 5 reps'));
      body.append(h('div', { class: 'list' }, (c.drills || []).map(id => { const d = DRILLS.find(x => x.id === id); return d && row(`#/drill/${id}`, d.name, `${d.level}, graded`); }), c.setup ? row(`#/practice/trade/${c.setup}`, `${SETUPS[c.setup].short} trade drill`, 'Buy, sell or wait with your stop and target') : ''));
    } else body.append(quiz(c.quiz, () => { prog(c.id).quiz = today(); save(); toast('Concept checked off'); }));
    // one obvious way on to the next stage of the lesson
    const at = tabs.findIndex(t => t[0] === tab), after = tabs[at + 1];
    if (after) body.append(h('button', { class: 'btn wide', onclick: () => go(after[0]) }, `Next: ${after[1]}`, icon('next', 16)));
    if (c.strategy) body.append(h('a', { class: 'btn wide', href: `#/learn/strategy/${c.strategy}` }, `See the whole ${GUIDES[c.strategy].name} strategy`));
  };
  const i = CONCEPTS.indexOf(c), nx = CONCEPTS[i + 1];
  const bar = h('div', { class: 'tabs-wrap' });
  const paintBar = () => bar.replaceChildren(seg(tabs, tab, v => { tab = v; show(); }));
  const go = v => { tab = v; paintBar(); show(); window.scrollTo({ top: 0 }); };
  paintBar();
  root.append(head(c.title, c.short, '#/learn/concepts'), h('div', { class: `lesson-hero ${tone(c.group)}` }, sceneArt(c.scene || c.id), h('span', { class: 'tile-badge' }, c.group)), bar, body,
    nx ? h('div', { class: 'list nextup' }, row(`#/learn/concept/${nx.id}`, `Next: ${nx.title}`, nx.group)) : '');
  show();
  return () => cleanup.forEach(x => x.destroy());
}

// ---- real walkthrough: reveal a valid setup one rule at a time ----
function walkthrough(key) {
  let chart = null, step = 0, q = null, run = 0, leave = () => {};
  const tools = h('div');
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
    el.replaceChildren(); leave(); chart?.destroy();
    chart = new Chart(el, { tz: state.settings.tz, decimals: sym === 'GC' ? 1 : 2, scrollPage: true });
    tools.replaceChildren(toolbar(chart)); leave = expander(box, chart);
    tfs.replaceChildren(...SETUPS[key].tfs.map(v => h('button', { onclick: () => { q.tf = v; paint(true); } }, D.TFS.find(x => x[0] === v)[1])));
    paint();
  }
  function paint(keepTf) {
    const n = q.rules.length; step = Math.max(0, Math.min(n, step));
    const r = q.rules[step];
    if (!keepTf && r) q.tf = RULE_TF[key][r.id] || q.tf;
    if (!keepTf && !r) q.tf = SETUPS[key].tf;
    [...tfs.children].forEach((b, i) => b.classList.toggle('on', SETUPS[key].tfs[i] === q.tf));
    const at = keepTf ? chart.anchor() : null;
    chart.bars = D.aggregate(q.m1, q.tf, 0, q.cur + 1); chart.tfSec = q.tf * 60;
    chart.resetView(70); chart.keepAt(at);
    chart.overlays = place(chart, r ? r.ov : q.rules.flatMap(x => x.ov).filter(o => o.kind !== 'focus'));
    chart.lines = r ? [] : [{ price: q.plan.entry, color: '#6b7a99', label: 'Entry', fit: true }, { price: q.plan.sl, color: '#d4586a', label: 'Stop', fit: true }, { price: q.plan.tp, color: '#23a07c', label: 'Target', fit: true }];
    chart.draw();
    const head_ = `${q.sym} ${q.day}, ${q.side === 'long' ? 'buy' : 'sell'} setup`;
    text.replaceChildren(h('small', {}, r ? `${head_}, rule ${step + 1} of ${n}` : head_), h('strong', {}, r ? r.label : 'All rules met: the plan'),
      h('p', {}, r ? (r.detail || 'Met.') : `${q.plan.why} Entry ${q.plan.entry.toFixed(2)}, stop ${q.plan.sl.toFixed(2)}, target ${q.plan.tp.toFixed(2)}.`));
    prev.disabled = step === 0; nextB.disabled = step === n; nextB.textContent = step === n - 1 ? 'Show the plan' : 'Next rule';
  }
  const box = h('div', { class: 'lesson-chart' }, el, tools);
  const node = h('div', {}, tfs, box, text, h('div', { class: 'actions' }, prev, nextB), h('button', { class: 'btn quiet wide', onclick: () => load() }, 'Another real example'));
  queueMicrotask(() => load().catch(e => text.replaceChildren(h('p', {}, e.message))));
  return { el: node, destroy() { run++; leave(); chart?.destroy(); } };
}

function guidePage(root, key, sub) {
  const g = GUIDES[key];
  let cleanup = [];
  const body = h('div');
  const tabs = [['map', 'Overview'], ['charts', 'Charts'], ['walk', 'Watch one'], ['decide', 'Finish one'], ['rules', 'Rules']];
  let tab = tabs.some(t => t[0] === sub) ? sub : 'map';
  const show = () => {
    cleanup.forEach(x => x.destroy()); cleanup = []; body.replaceChildren();
    if (tab === 'charts') {
      const p = player(g.scene); cleanup.push(p); body.append(h('h2', { class: 'section' }, 'Watch the whole trade'), p.el);
      if (g.scene2) { const p2 = player(g.scene2); cleanup.push(p2); body.append(p2.el); }
      if (key !== 'orb') body.append(h('h2', { class: 'section' }, 'From your handbooks'), h('p', { class: 'sub' }, 'Tap any page to enlarge it.'), figures('guide-' + key));
    } else if (tab === 'map') {
      body.append(h('article', { class: 'prose', html: g.idea }), h('h2', { class: 'section' }, 'How the parts connect'),
        h('ol', { class: 'pipeline' }, g.steps.map(s => h('li', {}, h('div', { class: 'pipe-head' }, h('strong', {}, s.t), s.tf ? h('span', {}, s.tf) : ''),
          h('p', { class: 'ask' }, s.ask), h('p', {}, s.do), h('p', { class: 'stopif' }, h('b', {}, 'Stop here if: '), s.no), s.link ? h('p', { class: 'link' }, s.link) : '', h('a', { href: `#/learn/concept/${s.c}` }, `Lesson: ${concept(s.c).title}`)))),
        h('h2', { class: 'section' }, 'Once you are in'), h('ul', { class: 'plain' }, g.manage.map(x => h('li', {}, x))),
        h('article', { class: 'prose', html: g.models }));
    } else if (tab === 'decide') {
      const v = decideView(g.setup, { coach: true }); cleanup.push(v);
      body.append(h('p', { class: 'sub' }, 'Run the whole checklist yourself on a real moment. Each rule is marked as you go, then you make the call. Some moments are valid, many are one rule short.'), v.el);
    } else if (tab === 'walk') {
      const w = walkthrough(g.setup); cleanup.push(w);
      body.append(h('p', { class: 'sub' }, 'A real moment from the data where every rule the app checks was met. Step through them in order. This one went on to reach its target.'), w.el);
    } else {
      body.append(h('h2', { class: 'section' }, 'Do not trade'), h('ul', { class: 'plain' }, g.avoid.map(x => h('li', {}, x))),
        h('h2', { class: 'section' }, 'What the written rules leave open'), h('p', { class: 'sub' }, 'Where the course does not set a number, this is what the app does. Your judgment may differ.'),
        g.open.map(([q, a]) => h('details', { class: 'card' }, h('summary', {}, q), h('p', {}, a))),
        h('h2', { class: 'section' }, 'Check yourself'), quiz(CARDS[key].q.slice(0, 5).map(q => q.slice(0, 4)), () => { prog('guide-' + key).quiz = today(); save(); }),
        g.docs.length ? h('h2', { class: 'section' }, 'Source documents') : '', g.docs.length ? h('div', { class: 'list' }, g.docs.map(id => row(`#/library/${id}`, id.replace(/-/g, ' ').replace(/^\w/, x => x.toUpperCase()).replace(/dtr|mslsd|m15/i, x => x.toUpperCase()), 'In the library'))) : '');
    }
    const at = tabs.findIndex(t => t[0] === tab), after = tabs[at + 1];
    if (after) body.append(h('button', { class: 'btn primary wide', onclick: () => { tab = after[0]; location.hash = `#/learn/strategy/${key}/${tab}`; } }, `Next: ${after[1]}`, icon('next', 16)));
    else body.append(h('a', { class: 'btn primary wide', href: `#/practice/trade/${g.setup}` }, 'Next: do one on your own', icon('next', 16)));
    body.append(h('a', { class: 'btn wide', href: `#/lost/${key}` }, 'See a correct read that lost'));
    body.append(h('h2', { class: 'section' }, 'More practice'), h('a', { class: 'btn wide', href: `#/replay/strategy/${key}` }, 'Replay a session'), h('a', { class: 'btn wide', href: `#/drill/rules-${key}` }, 'Rule flashcards'));
  };
  root.append(head(g.name, g.tagline, '#/learn/strategies'), flowRail(key, tab === 'decide' ? 2 : 1), h('a', { class: 'btn wide bt-link', href: `#/backtest/${key}` }, icon('chart', 16), 'See backtest, 2019 to 2026'), seg(tabs, tab, v => { tab = v; show(); }), body);
  show();
  return () => cleanup.forEach(x => x.destroy());
}
