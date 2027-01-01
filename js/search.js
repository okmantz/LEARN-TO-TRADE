// One search box over lessons, strategies, drills, glossary terms and documents. Works offline.
import { h, head, row, icon } from './ui.js';
import { CONCEPTS } from './concepts.js';
import { GUIDES } from './guides.js';
import { DRILLS } from './drills.js';
import { SETUPS } from './setups.js';
import { GLOSSARY } from './glossary.js';

const strip = s => String(s || '').replace(/<[^>]+>/g, ' ');
let docs = null;
function index() {
  return [
    ...GLOSSARY.map(([term, also, text, id]) => ({ type: 'Terms', title: term, sub: text, words: `${term} ${also} ${text}`, href: id ? `#/learn/concept/${id}` : null })),
    ...Object.entries(GUIDES).map(([k, g]) => ({ type: 'Strategies', title: g.name, sub: g.tagline, words: `${g.name} ${g.full} ${g.tagline} ${strip(g.idea)} ${g.steps.map(s => s.do).join(' ')}`, href: `#/learn/strategy/${k}` })),
    ...CONCEPTS.map(c => ({ type: 'Lessons', title: c.title, sub: c.short, words: `${c.title} ${c.short} ${c.id} ${strip(c.what)} ${strip(c.trade)}`, href: `#/learn/concept/${c.id}` })),
    { type: 'Strategies', title: 'Choose a strategy', sub: 'Pick a strategy and see your next step', words: 'start path next step beginner where do i begin choose strategy', href: '#/start' },
    ...['dtr', 'm15', 'orb', 'mslsd'].map(k => ({ type: 'Drills', title: `Coach me: ${GUIDES[k].name}`, sub: 'Coach walks you through each rule', words: `guided coach step by step ${k} ${GUIDES[k].name}`, href: `#/guided/${k}` })),
    ...DRILLS.map(d => ({ type: 'Drills', title: d.name, sub: `${d.group}, ${d.level}`, words: `${d.name} ${d.group} drill`, href: `#/drill/${d.id}` })),
    ...Object.entries(SETUPS).map(([k, s]) => ({ type: 'Drills', title: `${s.short} trade drill`, sub: s.name, words: `${s.name} ${s.short} trade drill buy sell`, href: `#/practice/trade/${k}` })),
    ...(docs || []).map(d => ({ type: 'Documents', title: d.title, sub: d.cat, words: `${d.title} ${d.cat}`, href: d.kind === 'link' ? d.url : `#/library/${d.id}`, ext: d.kind === 'link' })),
  ];
}
let last = '';
export function searchView(root) {
  const input = h('input', { type: 'search', placeholder: 'Try FVG, stop, or New York', 'aria-label': 'Search', value: last }), out = h('div');
  function render() {
    last = input.value;
    const words = input.value.trim().toLowerCase().split(/\s+/).filter(Boolean);
    const all = index();
    const hits = words.length ? all.filter(x => words.every(w => x.words.toLowerCase().includes(w))) : all.filter(x => x.type === 'Terms');
    // matches in the title come first
    hits.sort((a, b) => Number(!words.some(w => a.title.toLowerCase().includes(w))) - Number(!words.some(w => b.title.toLowerCase().includes(w))));
    out.replaceChildren();
    for (const type of ['Terms', 'Strategies', 'Lessons', 'Drills', 'Documents']) {
      const list = hits.filter(x => x.type === type).slice(0, words.length ? 8 : 100); if (!list.length) continue;
      out.append(h('h2', { class: 'section' }, words.length ? type : 'Glossary'), h('div', { class: 'list' }, list.map(x => x.href
        ? row(x.href, x.title, x.sub, x.ext ? icon('link', 18) : undefined, x.ext)
        : h('div', { class: 'row' }, h('div', { class: 'grow' }, h('div', { class: 'title' }, x.title), h('div', { class: 'sub' }, x.sub))))));
    }
    if (!out.children.length) out.append(h('p', { class: 'sub' }, 'Nothing matches. Try one shorter word.'));
  }
  input.addEventListener('input', render);
  root.append(head('Search', 'Everything in the app, plus a glossary.', '#/learn'), input, out);
  render();
  if (!docs) fetch('docs/manifest.json').then(r => r.json()).then(m => { docs = m; if (out.isConnected) render(); }).catch(() => {});
}
