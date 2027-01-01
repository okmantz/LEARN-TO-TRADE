// Home, practice hub and library.
import { CORE } from './path.js';
import { basicsCount, basicsDone } from './basics.js';
import { strategyCard } from './cards.js';
import { h, icon, state, save, today, streak, head, row } from './ui.js';
import { DRILLS } from './drills.js';
import { GUIDES } from './guides.js';
import { stats } from './tradedrill.js';
import * as off from './offline.js';
import { pathKey, status } from './path.js';
import { nextCard } from './journey.js';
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

  root.append(h('div', { class: 'list' }, row('#/basics', 'Beginners course', basicsDone() ? 'Trading basics. Open any lesson again.' : `Trading basics, ${basicsCount()} of 9 checked off`), row('#/dtrcourse', 'DTR Full Course', 'Videos, clips, quizzes and trading tools'), row('#/help', 'New here?', 'How to use the app in four steps')));

  // 1. where you are, and one button
  if (st) {
    root.append(h('h2', { class: 'section' }, 'Keep learning'), h('div', { class: `themed sc-${key}` }, nextCard(st)),
      h('div', { class: 'list' }, row('#/start', 'Switch strategy', `You are learning ${GUIDES[key].name}. Progress is kept for each.`)));
  } else {
    root.append(h('h2', { class: 'section' }, 'Pick a strategy to learn'), h('div', { class: 'list' },
      row('#/start', 'Choose a strategy', 'ORB has the shortest rule list')));
  }

  // 2. practice
  const pick = key || (CORE.includes(state.settings.drillKey) ? state.settings.drillKey : 'orb');
  root.append(h('h2', { class: 'section' }, `Practice ${GUIDES[pick].name}`), h('div', { class: 'modes' },
    mode(`#/guided/${pick}`, 'learn', 'Coach me', 'Step by step'),
    mode(spotHref(pick), 'target', 'Spot it', 'On your own'),
    mode(`#/replay/strategy/${pick}`, 'replay', 'Replay', 'Full session')));

  // 3. today
  const due = dueItems(state).length, routineDone = !!state.routine?.[today()], rs = routineStreak();
  root.append(h('h2', { class: 'section' }, 'Today'), h('div', { class: 'list' },
    row('#/review', due ? `${due} skill${due === 1 ? '' : 's'} due for review` : 'No review due', due ? 'Clear these before anything new' : 'Misses come back here when it is time'),
    row('#/routine', routineDone ? 'Plan saved for today' : 'Pre-session routine', rs ? `Streak: ${rs} day${rs === 1 ? '' : 's'}` : 'Three minutes before you trade'),
    row('#/progress', 'Progress', state.waits?.streak ? `Stand-aside streak: ${state.waits.streak}` : 'Calibration, mistakes, rank')),
    h('a', { class: 'searchlink', href: '#/search' }, icon('search', 17), 'Search lessons, drills and terms'));
  return () => stop();
}

const mode = (href, ic, title, note) => h('a', { class: 'mode', href }, icon(ic, 22), h('strong', {}, title), h('small', {}, note));
export const spotHref = k => `#/drill/${k === 'dtr' ? 'dtr-entry' : `spot-${k}`}`;

export function practice(root) {
  const s = stats();
  const choice = (href, title, sub) => row(href, title, sub);
  root.append(head('Practice', 'Pick a strategy.'),
    h('div', { class: 'sc-grid' }, CORE.map(k => strategyCard(k, { href: `#/practice/strategy/${k}`, current: pathKey() === k, status: status(k), backtest: false }))),
    h('details', { class: 'fold' }, h('summary', {}, h('span', {}, 'Mixed practice'), h('small', {}, 'All four, and skill drills')), h('div', { class: 'list' },
      choice('#/practice/takeskip/mix', 'Take or skip, all four', 'Strategies shuffled, one setup after another'),
      choice('#/drill/daily', 'Daily reps', 'A short mixed set'),
      choice('#/drill/mix-weak', 'Weak spots', 'More of what you miss'),
      choice('#/practice/trade', 'Trade charts', s.graded ? `${s.read}% correct reads (n=${s.graded}). Free reps and graded setups.` : 'Free reps and graded setups'),
      choice('#/practice/skills', 'Skill drills', `${DRILLS.length} drills: swings, order blocks, sizing and more`),
      choice('#/replay', 'Market replay', 'A full session with orders and prop rules'))),
    h('details', { class: 'fold' }, h('summary', {}, h('span', {}, 'Live trading tools'), h('small', {}, 'For when you trade')), h('div', { class: 'list' },
      choice('#/desk', 'Trading desk', 'Zones, pre-market card, size math, trade log'),
      choice('#/forward', 'Forward tests', 'Log live setups against pass and fail lines set in advance'),
      choice('#/mytrades', 'My marked trades', 'Trades you marked up, ready to export'),
      choice('#/backtest', 'Backtests', 'Every strategy, 2019 to 2026'))));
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
