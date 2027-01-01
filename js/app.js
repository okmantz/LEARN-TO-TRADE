import { searchView } from './search.js';
import { markView } from './markview.js';
import { myTradesView } from './marked.js';
import { h, $, icon, state, avatar } from './ui.js';
import * as V from './views.js';
import { learnView } from './learn.js';
import { journalView } from './journal.js';
import { profileView, applyTheme } from './profile.js';
import { drillsView } from './drills.js';
import { replayView } from './replay.js';
import { sniperView } from './sniper.js';
import { tradeHub, tradeRun } from './tradedrill.js';
import { download } from './offline.js';
import { backtestView } from './backtest.js';
import { forwardView } from './forward.js';
import { startView, courseView, guidedView } from './journey.js';
import { chapterView } from './coachview.js';
import { basicsView, basicsDone } from './basics.js';
import { pathKey, status, stepHref, markRead } from './path.js';
import { welcomeView, vocabView, mapView } from './onramp.js';
import { reviewView, progressView } from './review.js';
import { modeView, isMode } from './modes.js';
import { manageView, stopsView, lostView } from './manage.js';
import { routineView } from './routine.js';
import { propView } from './propview.js';
import { selfCheckView } from './selfcheck.js';
import { watchTerms } from './define.js';
import { shell } from './shell.js';
import { labelView } from './label.js';
import { deskView } from './desk.js';
import { takeSkipView } from './takeskip.js';
import { courseHub } from './dtrcourse.js';
import { helpView } from './helpview.js';
import { strategyDrillView } from './drillmenu.js';

function parse() {
  const [, name = '', a, b, c] = location.hash.split('/');
  if (name === 'dtrcourse') return { view: courseHub, tab: 'learn', bare: true, params: { page: a, id: b } };
  if (name === 'help') return { view: helpView, tab: '', bare: true, params: {} };
  if (name === 'learn') return { view: learnView, tab: 'learn', params: { kind: a, id: b, sub: c } };
  if (name === 'practice') {
    if (a === 'trade') return b ? { view: (m) => tradeRun(m, b), tab: 'practice', full: true, params: {} } : { view: tradeHub, tab: 'practice', params: {} };
    if (a === 'takeskip') return { view: takeSkipView, tab: 'practice', full: true, params: { key: b } };
    if (a === 'strategy') return { view: strategyDrillView, tab: 'practice', bare: true, params: { key: b } };
    if (a === 'label') return { view: labelView, tab: 'practice', full: true, params: {} };
    if (a === 'sniper') return { view: sniperView, tab: 'practice', full: true, params: {} };
    if (a === 'skills') return { view: drillsView, tab: 'practice', params: {} };
    if (isMode(a)) return { view: modeView, tab: 'practice', full: true, params: { mode: a, key: b } };
    if (a === 'manage') return { view: manageView, tab: 'practice', full: true, params: { key: b } };
    if (a === 'stops') return { view: stopsView, tab: 'practice', full: true, params: { key: b } };
    return { view: V.practice, tab: 'practice', params: {} };
  }
  if (name === 'desk') return { view: deskView, tab: 'practice', bare: true, params: { page: a } };
  if (name === 'basics') return { view: basicsView, tab: 'learn', full: !basicsDone() && !state.skipBasics, bare: true, params: { id: a } };
  if (name === 'welcome') return { view: welcomeView, tab: '', full: true, params: {} };
  if (name === 'vocab') return { view: vocabView, tab: 'learn', bare: true, params: {} };
  if (name === 'map') return { view: mapView, tab: 'learn', bare: true, params: {} };
  if (name === 'lost') return { view: lostView, tab: 'learn', bare: true, params: { key: a } };
  if (name === 'review') return { view: reviewView, tab: '', bare: true, params: { id: a } };
  if (name === 'progress') return { view: progressView, tab: '', bare: true, params: {} };
  if (name === 'routine') return { view: routineView, tab: '', bare: true, params: {} };
  if (name === 'prop') return { view: propView, tab: 'practice', bare: true, params: {} };
  if (name === 'selfcheck') return { view: selfCheckView, tab: 'you', params: {} };
  if (name === 'start') return { view: startView, tab: '', params: {}, bare: true };
  if (name === 'course') return { view: courseView, tab: '', params: { key: a }, bare: true };
  if (name === 'coach' || name === 'step') return { view: chapterView, tab: 'learn', params: { key: a, id: b }, bare: true };
  if (name === 'guided') return { view: guidedView, tab: 'practice', params: { key: a }, bare: true };
  if (name === 'backtest') return { view: backtestView, tab: 'practice', bare: true, params: { key: a, sym: b, n: c } };
  if (name === 'mark') return { view: markView, tab: 'practice', bare: true, params: { key: a, sym: b, n: c } };
  if (name === 'mytrades') return { view: myTradesView, tab: 'practice', bare: true, params: {} };
  if (name === 'forward') return { view: forwardView, tab: 'practice', bare: true, params: { page: a } };
  if (name === 'search') return { view: searchView, tab: 'learn', params: {} };
  if (name === 'drill') return { view: drillsView, tab: 'practice', full: !!a, params: { id: a, n: b } };
  if (name === 'replay') return { view: replayView, tab: 'practice', full: a === 'run', params: a === 'level' ? { level: b } : a === 'strategy' ? { strategy: b } : { id: a } };
  if (name === 'library') return { view: V.library, tab: 'learn', params: { id: a } };
  if (name === 'journal') return { view: journalView, tab: 'journal', params: { id: a } };
  if (name === 'you' || name === 'settings' || name === 'more') return { view: profileView, tab: 'you', params: {} };
  return { view: V.home, tab: '', params: {} };
}
const TABS = [['', 'Home', 'home'], ['learn', 'Learn', 'learn'], ['practice', 'Practice', 'practice'], ['journal', 'Journal', 'journal'], ['you', 'You', 'user']];
let cleanup = null;
function render() {
  // the basics come first: every lesson is done or checked off before the rest of the app opens
  if (!basicsDone() && !state.skipBasics && !/^#\/(basics|dtrcourse|help)/.test(location.hash)) history.replaceState(null, '', '#/basics');
  const r = parse();
  cleanup?.(); cleanup = null;
  document.querySelectorAll('.sheet-wrap').forEach(e => e.remove());
  const main = $('#view'); main.replaceChildren();
  main.classList.remove('enter'); void main.offsetWidth; main.classList.add('enter'); // one short fade between screens
  document.body.classList.toggle('full', !!r.full);
  cleanup = r.view(main, r.params) || null;
  // never lost: every browsing screen says what comes next and links to it
  markRead(location.hash);
  const k = pathKey();
  if (!r.full && !r.bare && r.tab && k) { const st = status(k); main.prepend(h('a', { class: 'pathbar', href: stepHref(k, st.current) }, h('span', {}, `Continue chapter ${st.current.i + 1}`), h('strong', {}, st.current.title), icon('next', 16))); }
  document.querySelectorAll('#nav a').forEach(x => { const on = x.dataset.tab === r.tab; x.classList.toggle('on', on); on ? x.setAttribute('aria-current', 'page') : x.removeAttribute('aria-current'); });
  window.scrollTo(0, 0);
}
function nav() {
  $('#nav').replaceChildren(h('a', { class: 'brand', href: '#/' },
    h('span', { class: 'brand-mark', html: '<svg viewBox="0 0 24 24" fill="#fff" stroke="#fff" stroke-width="1.6" stroke-linecap="round" aria-hidden="true"><path d="M5 8v12M12 4v13M19 3v11"/><rect x="3.4" y="11" width="3.2" height="6" rx="1"/><rect x="10.4" y="7" width="3.2" height="7" rx="1"/><rect x="17.4" y="5" width="3.2" height="6" rx="1"/></svg>' }),
    h('span', {}, 'Learn to ', h('em', {}, 'Trade'))), ...TABS.map(([p, label, ic]) => h('a', { href: `#/${p}`, 'data-tab': p }, p === 'you' && state.profile.avatar ? avatar(22) : icon(ic, 22), h('span', {}, label))));
}
applyTheme(); nav(); shell(); watchTerms($('#view'));
addEventListener('hashchange', render);
addEventListener('profile', () => { nav(); document.querySelector('#nav a[data-tab=you]')?.classList.add('on'); });
render();
// a silent failed save is how people lose weeks of work: say so, and keep saying so
addEventListener('savefailed', () => { if ($('#savefail')) return; document.body.append(h('a', { id: 'savefail', class: 'savefail', role: 'alert', href: '#/you' }, 'Not saving: this browser\u2019s storage is full or blocked. Back up now.')); });

if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('sw.js').catch(() => {});
  navigator.serviceWorker.ready.then(() => setTimeout(download, 4000)); // let the first screen settle
  addEventListener('online', () => download());
}
