import { h, $, icon, state } from './ui.js';
import * as V from './views.js';
import { drillsView } from './drills.js';
import { replayView } from './replay.js';

const ROUTES = { '': V.home, learn: V.learn, drill: drillsView, replay: replayView, library: V.library, journal: V.journal, settings: V.settings, more: V.more };
const TABS = [['', 'Home', 'home'], ['learn', 'Learn', 'learn'], ['drill', 'Drills', 'drill'], ['replay', 'Replay', 'replay'], ['more', 'More', 'more']];
document.documentElement.dataset.theme = state.settings.theme;
let cleanup = null;
function render() {
  const [, name = '', a, b] = location.hash.split('/');
  cleanup?.(); cleanup = null;
  document.querySelectorAll('.sheet-wrap').forEach(e => e.remove());
  const params = a === 'level' ? { level: b } : a === 'strategy' ? { strategy: b } : { id: a };
  const main = $('#view'); main.replaceChildren();
  const full = (name === 'replay' && a === 'run') || (name === 'drill' && a);
  document.body.classList.toggle('full', !!full);
  cleanup = (ROUTES[name] || V.home)(main, params) || null;
  const tab = ['library', 'journal', 'settings'].includes(name) ? 'more' : name;
  document.querySelectorAll('#nav a').forEach(x => x.classList.toggle('on', x.dataset.tab === tab));
  window.scrollTo(0, 0);
}
$('#nav').replaceChildren(h('div', { class: 'brand' }, 'Learn to Trade'), ...TABS.map(([p, label, ic]) => h('a', { href: `#/${p}`, 'data-tab': p }, icon(ic, 22), h('span', {}, label))));
addEventListener('hashchange', render);
render();
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
