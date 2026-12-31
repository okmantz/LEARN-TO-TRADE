// Home, practice hub and library.
import { CORE } from './path.js';
import { strategyCard } from './cards.js';
import { h, icon, state, save, today, streak, head, row } from './ui.js';
import { DRILLS } from './drills.js';
import { GUIDES } from './guides.js';
import { stats } from './tradedrill.js';
import * as off from './offline.js';
import { pathKey, status } from './path.js';
import { nextCard, stepList } from './journey.js';
import { sceneArt, tile, bigIcon, groupHead } from './art.js';
import { dueItems } from './metrics.js';
import { routineStreak } from './routine.js';

export function home(root) {
  const d = state.days[today()] || { drill: 0, ok: 0, replay: 0 }, goal = state.profile.goal || 20;
  const key = pathKey(), st = key && status(key), days = streak();
  const hello = state.profile.name ? `Your move, ${state.profile.name}.` : 'Your move.';
  const net = h('p', { class: 'netline' });
  const stop = off.watch(x => { net.hidden = x.state === 'ready' || x.state === 'idle'; net.textContent = off.label(x) || ''; });
  root.append(h('header', { class: 'home-head' }, h('div', { class: 'grow' }, h('h1', {}, hello), h('p', {}, `${days} day streak, ${d.drill} of ${goal} reps today`))),
    h('div', { class: 'progress', role: 'progressbar', 'aria-valuenow': d.drill, 'aria-valuemax': goal, 'aria-label': 'Daily goal' }, h('i', { style: `width:${Math.min(100, d.drill / goal * 100)}%` })), net);

  // 1. drill now
  let pick = CORE.includes(state.settings.drillKey) ? state.settings.drillKey : key || 'orb';
  const drill = h('div', { class: 'card drill-now' });
  const paintDrill = () => drill.replaceChildren(
    h('div', { class: 'seg', role: 'group', 'aria-label': 'Strategy' }, CORE.map(k => h('button', { type: 'button', class: k === pick ? 'on' : '', onclick: () => { pick = k; state.settings.drillKey = k; save(); paintDrill(); } }, k === 'm15' ? 'M15' : GUIDES[k].name))),
    h('a', { class: 'btn primary wide drill-big', href: `#/practice/takeskip/${pick}` }, icon('target', 20), 'Take or skip'),
    h('div', { class: 'two-up' }, h('a', { class: 'btn', href: `#/practice/trade/${pick}` }, 'Trade a chart'), h('a', { class: 'btn', href: `#/practice/strategy/${pick}` }, 'All drills')));
  paintDrill();
  root.append(h('h2', { class: 'section' }, 'Drill now'), drill);

  // 2. the one next step, with the full path folded away
  if (st) {
    root.append(h('h2', { class: 'section' }, `Your ${GUIDES[key].name} path`), h('div', { class: `themed sc-${key}` }, nextCard(st)),
      h('details', { class: 'fold' }, h('summary', {}, h('span', {}, 'All steps'), h('small', {}, `${st.done} of ${st.total} done`)), stepList(st), h('a', { class: 'btn wide', href: '#/start' }, 'Switch strategy')));
  } else {
    root.append(h('h2', { class: 'section' }, 'Pick your path'), h('div', { class: 'list' },
      row('#/welcome', 'Find my starting point', 'A one minute check'), row('#/start', 'Choose a strategy', 'ORB has the shortest rule list')));
  }

  // 3. today
  const due = dueItems(state).length, routineDone = !!state.routine?.[today()], rs = routineStreak();
  root.append(h('h2', { class: 'section' }, 'Today'), h('div', { class: 'list' },
    row('#/review', due ? `${due} skill${due === 1 ? '' : 's'} due for review` : 'No review due', due ? 'Clear these before anything new' : 'Misses come back here when it is time'),
    row('#/routine', routineDone ? 'Plan saved for today' : 'Pre-session routine', rs ? `Streak: ${rs} day${rs === 1 ? '' : 's'}` : 'Three minutes before you trade'),
    row('#/progress', 'Progress', state.waits?.streak ? `Stand-aside streak: ${state.waits.streak}` : 'Calibration, mistakes, rank')));

  // 4. everything else, one tap each
  const link = (href, label, ic) => h('a', { class: 'quicklink', href }, icon(ic, 20), h('span', {}, label));
  root.append(h('h2', { class: 'section' }, 'Explore'), h('div', { class: 'quicklinks' },
    link('#/learn', 'Lessons', 'learn'), link('#/drill/daily', 'Daily reps', 'fire'), link('#/drill/mix-weak', 'Weak spots', 'target'),
    link('#/replay', 'Replay', 'replay'), link('#/backtest', 'Backtests', 'chart'), link('#/desk', 'Trading desk', 'journal')),
    h('a', { class: 'searchlink', href: '#/search' }, icon('search', 17), 'Search lessons, drills and terms'));
  return () => stop();
}

export function practice(root) {
  const s = stats();
  const choice = (href, title, sub) => row(href, title, sub);
  root.append(head('Practice', 'Pick a strategy, then pick a drill.'),
    h('div', { class: 'sc-grid' }, CORE.map(k => strategyCard(k, { href: `#/practice/strategy/${k}`, current: pathKey() === k, status: status(k), backtest: false }))),
    h('h2', { class: 'section' }, 'Mixed reps'),
    h('div', { class: 'list' },
      choice('#/practice/takeskip/mix', 'Take or skip, all four', 'Strategies shuffled, one setup after another'),
      choice('#/practice/trade', 'Trade charts', s.graded ? `${s.read}% correct reads (n=${s.graded}). Free reps and graded setups.` : 'Free reps and graded setups'),
      choice('#/practice/skills', 'Skill drills', `${DRILLS.length} drills: swings, order blocks, sizing and more`),
      choice('#/replay', 'Market replay', 'A full session with orders and prop rules')),
    h('h2', { class: 'section' }, 'Live trading tools'),
    h('div', { class: 'list' },
      choice('#/desk', 'Trading desk', 'Zones, pre-market card, size math, trade log'),
      choice('#/forward', 'Forward tests', 'Log live setups against pass and fail lines set in advance'),
      choice('#/mytrades', 'My marked trades', 'Trades you marked up, ready to export')));
}

let manifest;
const getManifest = () => (manifest ||= fetch('docs/manifest.json').then(r => r.json()).catch(e => { manifest = null; throw e; }));
export function library(root, params) {
  if (params.id) return reader(root, params.id);
  const list = h('div'), search = h('input', { type: 'search', placeholder: 'Search documents', 'aria-label': 'Search documents' });
  root.append(head('Course library', 'Course documents are readable offline. Drive and YouTube links need a connection.', '#/learn'), search, list);
  getManifest().then(m => {
    const render = () => {
      const q = search.value.trim().toLowerCase(); list.replaceChildren();
      const items = m.filter(x => !q || (x.title + ' ' + x.cat).toLowerCase().includes(q));
      for (const cat of [...new Set(m.map(x => x.cat))]) {
        const g = items.filter(x => x.cat === cat); if (!g.length) continue;
        g.sort((a, b) => (a.kind === 'link') - (b.kind === 'link'));
        list.append(groupHead(cat, `${g.length}`), h('div', { class: 'tile-grid' }, g.map(x => tile(x.kind === 'link'
          ? { href: x.url, ext: true, toneName: cat, art: bigIcon('link'), title: x.title, sub: `${x.url.includes('youtu') ? 'YouTube' : 'Google Drive'}, needs a connection` }
          : { href: `#/library/${x.id}`, toneName: cat, art: x.kind === 'pages' ? h('img', { src: `docs/${x.id}/1.webp`, loading: 'lazy', alt: '' }) : bigIcon('book'), title: x.title, sub: x.kind === 'pages' ? `${x.pages} pages` : `${Math.max(1, Math.round(x.words / 220))} min read` }))));
      }
      if (!items.length) list.append(h('p', { class: 'sub' }, 'Nothing matches. Try one word.'));
    };
    search.addEventListener('input', render); render();
  }).catch(() => list.append(h('p', {}, 'The library has not been saved on this device yet. Connect once and it stays.')));
}
function reader(root, id) {
  const body = h('div', {}, h('div', { class: 'loading' }, 'Loading'));
  root.append(body);
  getManifest().then(async m => {
    const x = m.find(d => d.id === id); if (!x) return body.replaceChildren(head('Not found', '', '#/library'));
    body.replaceChildren(head(x.title, x.cat, '#/library'));
    if (x.kind === 'pages') {
      body.append(h('a', { class: 'btn small', href: x.pdf, target: '_blank', rel: 'noopener' }, 'Open PDF'), h('p', { class: 'sub' }, 'Tap a page to zoom.'));
      for (let i = 1; i <= x.pages; i++) body.append(h('img', { class: 'page', src: `docs/${id}/${i}.webp`, loading: 'lazy', alt: `${x.title}, page ${i}`, onclick: e => e.target.classList.toggle('zoom') }));
    } else {
      const r = await fetch(`docs/${id}.html`); if (!r.ok) throw new Error();
      body.append(h('article', { class: 'prose doc', html: await r.text() }));
    }
  }).catch(() => body.replaceChildren(head('Could not load', 'This document has not been saved on this device yet.', '#/library')));
}
