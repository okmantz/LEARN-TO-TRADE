// A page that says what this copy of the app actually contains. Nothing is sent anywhere.
import { h, head, state } from './ui.js';
import * as D from './data.js';
import { loadBank } from './tradedrill.js';
import { SETUPS } from './setups.js';
import { VERSION } from './version.js';

export function selfCheckView(root) {
  const out = h('div', {}, h('div', { class: 'loading skeleton' }, 'Checking'));
  root.append(head('Self-check', 'What is in this copy of the app. Nothing is sent anywhere.', '#/you'), out);
  (async () => {
    const bank = await loadBank(), rows = [];
    const cache = 'caches' in window ? (await caches.keys()).filter(k => k.startsWith('ltt-')).join(', ') : 'not supported';
    rows.push(['App version', VERSION], ['Saved caches', cache || 'none yet']);
    for (const sym of ['NQ', 'ES', 'GC']) { const { days } = await D.loadDaily(sym); rows.push([`${sym} data`, `${days[0].d} to ${days[days.length - 1].d}`]); }
    rows.push(['Saved data on this device', `${(JSON.stringify(state).length / 1024).toFixed(0)} KB`]);
    out.replaceChildren(h('table', { class: 'table' }, rows.map(([k, v]) => h('tr', {}, h('td', {}, k), h('td', {}, v)))),
      h('h2', { class: 'section' }, 'Drill bank: moments per class'),
      h('table', { class: 'table' }, h('tr', {}, h('th', {}, 'Setup'), h('th', {}, 'Buy'), h('th', {}, 'Sell'), h('th', {}, 'Wait')), Object.keys(SETUPS).map(k => h('tr', {}, h('td', {}, SETUPS[k].short), ...['long', 'short', 'wait'].map(c => h('td', { class: bank[k][c].length < 50 ? 'thin' : '' }, String(bank[k][c].length)))))));
  })().catch(e => out.replaceChildren(h('p', {}, e.message)));
}
