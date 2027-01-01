// Learn: concept lessons and whole-strategy guides.
import { h, icon, state, save, seg, toast, head, row, today } from './ui.js';
import { casesView, identifyView, IDENTIFY } from './practice.js';
import { watchView } from './guided.js';
import { CASES } from './cases.js';
import { CONCEPTS, GROUPS, concept } from './concepts.js';
import { GUIDES } from './guides.js';
import { player } from './anim.js';
import { figures } from './figures.js';
import { videoCard, videosFor } from './video.js';
import { chapterChain } from './coachview.js';
import { basicsCount, basicsDone } from './basics.js';
import { strategyCard } from './cards.js';
import { CORE, pathKey, status, stepHref } from './path.js';
import { DRILLS } from './drills.js';
import { CARDS, VIDEOS } from './content.js';
import { sceneArt, tile, tone, groupHead } from './art.js';
import { SETUPS } from './setups.js';

const prog = id => state.studied[id] || (state.studied[id] = {});
const done = id => !!state.studied[id]?.quiz;

export function learnView(root, params) {
  if (params.kind === 'concept' && concept(params.id)) return conceptPage(root, concept(params.id), params.sub);
  if (params.kind === 'strategy' && GUIDES[params.id]) return guidePage(root, params.id, params.sub);
  const tab = params.kind === 'concepts' || params.kind === 'videos' ? params.kind : 'strategies';
  root.append(head('Learn', 'See it, watch it, then do it with a coach.'),
    h('a', { class: 'searchlink', href: '#/search' }, icon('search', 17), 'Search lessons, drills, terms and documents'),
    seg([['strategies', 'Strategies'], ['concepts', 'Concepts'], ['videos', 'Videos']], tab, v => (location.hash = `#/learn/${v}`)));
  if (tab === 'strategies') {
    root.append(h('div', { class: 'list' }, row('#/dtrcourse', 'DTR Full Course', '8 modules, 36 lessons, videos and quizzes'), row('#/basics', 'Start here: trading basics', basicsDone() ? 'Done. Open any lesson again.' : `${basicsCount()} of 9 checked off`)),
      h('h2', { class: 'section' }, 'Pick a strategy'),
      h('div', { class: 'sc-grid' }, CORE.map(k => strategyCard(k, { href: `#/learn/strategy/${k}`, current: pathKey() === k, status: status(k), backtest: false }))),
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
    root.append(h('h2', { class: 'section' }, 'Videos'), h('div', { class: 'videos' }, VIDEOS.map(([id, title]) => videoCard(id, title))));
    for (const g of GROUPS) {
      const items = CONCEPTS.filter(c => c.group === g && c.scene); if (!items.length) continue;
      root.append(groupHead(g, `${items.length} animated`), h('div', { class: 'tile-grid' }, items.map(c => tile({ href: `#/learn/concept/${c.id}/watch`, toneName: g, art: sceneArt(c.scene), play: true, title: c.title, sub: 'Animated, works offline' }))));
    }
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
      if (c.yt) body.append(videoCard(c.yt, VIDEOS.find(v => v[0] === c.yt)?.[1] || c.title));
    } else if (tab === 'cases') {
      const v = casesView(c.id); cleanup.push(v); body.append(h('p', { class: 'sub' }, 'Including the near-misses that look right and are not.'), v.el);
    } else if (tab === 'find') {
      const v = identifyView(c.id, c.example?.tf); cleanup.push(v); body.append(v.el);
    } else if (tab === 'drill') {
      if (c.drills?.length) body.append(h('a', { class: 'btn primary wide', href: `#/drill/${c.drills[0]}/5` }, 'Finish with 5 reps'));
      body.append(h('div', { class: 'list' }, (c.drills || []).map(id => { const d = DRILLS.find(x => x.id === id); return d && row(`#/drill/${id}`, d.name, `${d.level}, graded`); }), c.setup ? row(`#/guided/${c.setup}`, `Guided ${SETUPS[c.setup].short}`, 'Step by step on a real chart') : '', c.setup ? row(`#/practice/takeskip/${c.setup}`, `${SETUPS[c.setup].short} take or skip`, 'Mark up, take or skip, manage the trade') : '', c.setup ? row(`#/practice/trade/${c.setup}`, `${SETUPS[c.setup].short} trade drill`, 'Buy, sell or wait with your stop and target') : ''));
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

function guidePage(root, key, sub) {
  const g = GUIDES[key], st = status(key), s = st.current;
  let cleanup = [];
  const body = h('div');
  const tabs = [['map', 'See it'], ['walk', 'Real example'], ['videos', 'Videos'], ['rules', 'Rules']];
  let tab = tabs.some(t => t[0] === sub) ? sub : sub === 'decide' ? 'walk' : 'map';
  const fold = (title, note, ...kids) => h('details', { class: 'fold' }, h('summary', {}, h('span', {}, title), h('small', {}, note)), ...kids);
  const show = () => {
    cleanup.forEach(x => x.destroy()); cleanup = []; body.replaceChildren();
    if (tab === 'map') {
      const p = player(g.scene); cleanup.push(p);
      body.append(h('p', { class: 'sub' }, 'The whole trade, start to finish. Press play.'), p.el,
        h('h2', { class: 'section' }, `The trade in ${g.steps.length} moves`), h('p', { class: 'sub' }, 'Tap a move to open it.'),
        h('ol', { class: 'moves' }, g.steps.map((m, i) => h('li', {}, h('details', {}, h('summary', {}, h('b', {}, String(i + 1)), h('span', {}, h('strong', {}, m.t), h('small', {}, m.ask))),
          h('p', {}, m.do), h('p', { class: 'stopif' }, h('b', {}, 'Stop here if: '), m.no), h('a', { href: `#/learn/concept/${m.c}` }, `Picture it: ${concept(m.c).title}`))))));
    } else if (tab === 'walk') {
      const w = watchView(g.setup); cleanup.push(w);
      body.append(h('p', { class: 'sub' }, 'A real setup, one question at a time, with each answer drawn on the chart.'), w.el);
      if (g.scene2) { const p = player(g.scene2); cleanup.push(p); body.append(h('h2', { class: 'section' }, 'Another way it looks'), p.el); }
      if (key !== 'orb') body.append(fold('Pages from your handbooks', 'Tap a page to enlarge', figures('guide-' + key)));
    } else if (tab === 'videos') {
      body.append(h('div', { class: 'videos' }, videosFor(key)));
    } else {
      body.append(fold('The idea behind it', 'Why this works', h('article', { class: 'prose', html: g.idea })),
        fold('Once you are in', 'Managing the trade', h('ul', { class: 'plain' }, g.manage.map(x => h('li', {}, x)))),
        fold('Do not trade when', `${g.avoid.length} rules`, h('ul', { class: 'plain' }, g.avoid.map(x => h('li', {}, x)))),
        fold('Entry models', 'Variations', h('article', { class: 'prose', html: g.models })),
        fold('What the written rules leave open', 'What the app does', g.open.map(([q, a]) => h('details', { class: 'card' }, h('summary', {}, q), h('p', {}, a)))),
        fold('Quick quiz', '5 questions', quiz(CARDS[key].q.slice(0, 5).map(q => q.slice(0, 4)), () => { prog('guide-' + key).quiz = today(); save(); })),
        g.docs.length ? fold('Source documents', `${g.docs.length}`, h('div', { class: 'list' }, g.docs.map(id => row(`#/library/${id}`, id.replace(/-/g, ' ').replace(/^\w/, x => x.toUpperCase()).replace(/dtr|mslsd|m15/i, x => x.toUpperCase()), 'In the library')))) : '');
    }
  };
  root.append(h('div', { class: `themed sc-${key}` }, head(g.name, g.tagline, '#/learn/strategies'),
    chapterChain(st, s.i),
    h('a', { class: 'btn primary wide', href: stepHref(key, s) }, st.started ? `Continue: ${s.title}` : 'Learn it from zero', icon('next', 16)),
    h('a', { class: 'btn quiet wide', href: `#/course/${key}` }, `See all ${st.total} chapters`),
    seg(tabs, tab, v => { tab = v; show(); }), body,
    h('div', { class: 'list nextup' }, row(`#/practice/strategy/${key}`, 'Practice it', 'Coach me, spot it solo, replay'), row(`#/backtest/${key}`, 'Backtest', 'Every setup, 2019 to 2026'), row(`#/lost/${key}`, 'A correct read that lost', 'Why good trades still fail'))));
  show();
  return () => cleanup.forEach(x => x.destroy());
}
