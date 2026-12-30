// Home, practice hub and library.
import { CORE } from './path.js';
import { flowRail } from './flow.js';
import { strategyCard, glyph } from './cards.js';
import { h, icon, state, today, streak, head, row } from './ui.js';
import * as D from './data.js';
import * as E from './engine.js';
import { Chart } from './chart.js';
import { DRILLS, dailyPlan } from './drills.js';
import { CONCEPTS } from './concepts.js';
import { GUIDES } from './guides.js';
import { stats } from './tradedrill.js';
import * as off from './offline.js';
import { pathKey, status } from './path.js';
import { nextCard, stepList } from './journey.js';
import { sceneArt, tile, tone, bigIcon, groupHead } from './art.js';
import { dueItems } from './metrics.js';
import { routineStreak } from './routine.js';
import { TAUGHT } from './manage.js';

const sniperCard = () => h('a', { class: 'card choice-card sniper-card tone-violet', href: '#/practice/sniper' },
  h('h3', {}, 'DTR Sniper'), h('p', {}, 'A real setup plays candle by candle. Pull the trigger at the right moment, or stand aside.'),
  h('span', { class: 'big-icon' }, h('span', { class: 'reticle' }, icon('target', 32))));

export function home(root) {
  const d = state.days[today()] || { drill: 0, ok: 0, replay: 0 }, goal = state.profile.goal || 20;
  const s = stats(), key = pathKey(), st = key && status(key);
  const chartEl = h('div', { class: 'chart hero-chart', 'aria-hidden': 'true' });
  const hello = state.profile.name ? `Your move, ${state.profile.name}.` : 'Your move.';
  const net = h('p', { class: 'netline' });
  const stop = off.watch(x => { net.hidden = x.state === 'ready' || x.state === 'idle'; net.textContent = off.label(x) || ''; });
  root.append(h('header', { class: 'home-head' }, h('div', { class: 'grow' }, h('h1', {}, hello), h('p', {}, `${streak()} day streak, ${d.drill} of ${goal} reps today`))),
    h('div', { class: 'progress', role: 'progressbar', 'aria-valuenow': d.drill, 'aria-valuemax': goal, 'aria-label': 'Daily goal' }, h('i', { style: `width:${Math.min(100, d.drill / goal * 100)}%` })), net);
  const due = dueItems(state).length, routineDone = !!state.routine?.[today()];
  root.append(h('div', { class: 'today list' },
    row('#/review', due ? `${due} skill${due === 1 ? '' : 's'} due for review` : 'No review due', due ? 'Clear these before anything new' : 'Misses come back here when it is time'),
    row('#/routine', routineDone ? 'Plan saved for today' : 'Pre-session routine', routineStreak() ? `Streak: ${routineStreak()} day${routineStreak() === 1 ? '' : 's'}` : 'Three minutes before you trade'),
    row('#/progress', 'Progress', state.waits?.streak ? `Stand-aside streak: ${state.waits.streak}` : 'Waiting, calibration, mistakes, rank')));
  if (!st) {
    root.append(h('h2', { class: 'section' }, 'Start with one strategy'), h('p', { class: 'sub' }, 'ORB has the shortest rule list. If you came from T58, start with DTR.'),
      h('div', { class: 'sc-grid' }, strategyCard('orb', { href: '#/start' })),
      h('a', { class: 'btn primary wide', href: '#/welcome' }, 'Find my starting point (1 minute)'),
      h('h2', { class: 'section' }, 'Later'), h('div', { class: 'list' }, ['dtr', 'm15', 'mslsd'].map(k => row('#/start', GUIDES[k].name, 'Later, or now if you already know it'))));
  } else {
    root.append(h('div', { class: `themed sc-${key}` }, nextCard(st)), flowRail(key),
      h('div', { class: 'path-head' }, h('h2', { class: 'section' }, `Your ${GUIDES[key].name} path`), h('a', { class: 'btn small', href: '#/start' }, 'Switch')),
      h('p', { class: 'sub' }, `${st.done} of ${st.total} steps done. Tap any step to look ahead.`), stepList(st),
      h('a', { class: 'hero', href: `#/practice/trade/${key}` }, chartEl,
        h('div', { class: 'hero-calls', 'aria-hidden': 'true' }, h('span', { class: 'sell' }, 'Sell'), h('span', {}, 'Wait'), h('span', { class: 'buy' }, 'Buy')),
        h('div', { class: 'hero-text' }, h('strong', {}, `Trade a ${GUIDES[key].name} chart`), h('span', {}, s.graded ? s.graded < 10 ? `${s.graded} chart${s.graded === 1 ? '' : 's'} read so far` : `${s.read}% correct reads (n=${s.graded})` : 'A real market moment. Make the call, then see what happened.'))));
  }
  if (!key || key === 'dtr') root.append(h('a', { class: 'btn primary wide', href: '#/practice/label', style: 'margin-top:14px' }, 'Take or skip: keep the reps going'), h('a', { class: 'btn wide', href: '#/desk', style: 'margin-top:8px' }, 'Trading desk'), sniperCard());
  root.append(h('a', { class: 'searchlink', href: '#/search', style: 'margin-top:14px' }, icon('search', 17), 'Search lessons, drills and terms'),
    h('h2', { class: 'section' }, 'Jump to'), h('div', { class: 'tile-grid quick' },
      tile({ href: '#/drill/daily', toneName: 'Liquidity', art: bigIcon('fire'), title: 'Daily reps', sub: dailyPlan().map(x => x.name).join(', ') }),
      tile({ href: '#/drill/mix-weak', toneName: 'Mark up', art: bigIcon('target'), title: 'Weak spots', sub: 'Your six lowest scores, mixed' }),
      tile({ href: '#/learn/concepts', toneName: 'Foundations', art: sceneArt('ob'), title: 'All lessons', sub: `${CONCEPTS.length} concepts and the strategy guides` }),
      tile({ href: '#/learn/videos', toneName: 'Zones', art: sceneArt('sweep'), play: true, title: 'Videos', sub: 'Animated and YouTube' }),
      tile({ href: '#/backtest', toneName: 'Risk', art: bigIcon('chart'), title: 'Backtests', sub: 'Every setup, 2019 to 2026, with profit and loss' }),
      tile({ href: '#/replay', toneName: 'Market structure', art: sceneArt('trend'), title: 'Market replay', sub: 'A full session, candle by candle' }),
      tile({ href: '#/journal', toneName: 'Strategy tools', art: bigIcon('journal'), title: 'Journal', sub: state.journal.length ? `${state.journal.length} trades logged` : 'Log your first trade' }),
      key ? tile({ href: `#/guided/${key}`, toneName: 'Zones', art: bigIcon('bulb'), title: 'Guided chart', sub: 'The coach walks you through every rule' }) : ''));

  // the hero is a real recent chart, so it looks like the thing you are about to do
  let chart = null, dead = false;
  (async () => {
    const { days } = await D.loadDaily('NQ'), day = days[days.length - 2 - Math.floor(Math.random() * 40)];
    const all = D.aggregate(await D.loadWindow('NQ', day.d, 0), 5), i = all.findIndex(b => D.tradingDay(b.t) === day.d && D.etMin(b.t) === 630);
    if (dead || i < 50 || !chartEl.isConnected) return;
    if (!chartEl.isConnected) return;
    chart = new Chart(chartEl, { static: true, axisTime: false, decimals: 0, tz: state.settings.tz });
    chart.setBars(all.slice(i - 44, i), 300, { reset: true, fit: 44 });
  })().catch(() => chartEl.classList.add('blank'));
  return () => { dead = true; chart?.destroy(); stop(); };
}

export function practice(root, params) {
  const s = stats();
  const choice = (href, title, text, meta, toneName, ic) => h('a', { class: `card choice-card ${tone(toneName)}`, href }, h('h3', {}, title), h('p', {}, text), h('span', { class: 'sub' }, meta), bigIcon(ic));
  root.append(head('Practice', 'Go in order for each strategy: learn, guided, drill, replay.'),
    h('div', { class: 'sc-grid' }, CORE.map(k => strategyCard(k, { href: `#/learn/strategy/${k}`, extra: flowRail(k), current: pathKey() === k, status: status(k) }))),
    h('h2', { class: 'section' }, 'Other reps'),
    choice('#/practice/label', 'Take or skip', 'Real DTR moments from seven years, one after another, as many as you like. Take, skip, edit or draw your own.', state.labels?.length ? `${state.labels.length} labeled` : 'Your endless queue', 'Mark up', 'target'),
    choice('#/desk', 'Trading desk', 'Your zones, the pre-market card, size and consistency math, and a 20-second trade log.', 'For live sessions', 'Risk', 'journal'),
    sniperCard(),
    choice('#/practice/trade', 'Trade charts', 'A real chart stops. Mark it up, choose buy, sell or wait, set your stop and target, and see whether you win. Free reps or graded strategy setups.', s.graded ? `${s.read}% correct reads (n=${s.graded})` : s.trades ? `${s.trades} trades taken` : 'Start here', 'Market structure', 'chart'),
    choice('#/practice/skills', 'Skill drills', 'One skill at a time: find the swing, draw the order block, size the position.', `${DRILLS.length} drills and mixed sets`, 'Liquidity', 'target'),
    choice('#/replay', 'Market replay', 'A full session one candle at a time, with orders, a position and prop evaluation rules.', 'NQ, ES and gold, 2019 to 2026', 'Strategy tools', 'play'),
    choice('#/forward', 'Forward tests', 'Log graded setups and ORB trades as they happen, with the pass and fail lines written in advance.', 'The part a backtest cannot tell you', 'Risk', 'journal'));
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
