// Tap-to-define: the first time a glossary term appears in a lesson, a drill or a feedback message,
// it becomes a button that explains it in place.
import { h, sheet } from './ui.js';
import { GLOSSARY } from './glossary.js';

const WORDS = { 'Ask and bid': ['bid', 'spread'], 'BSL and SSL': ['BSL', 'SSL'], 'HH HL LH LL': ['HH', 'HL', 'LH', 'LL'], 'Long and short': [], 'Micro contract': ['MNQ', 'MES', 'MGC', 'micros'], 'Premium and discount': ['premium', 'discount'], 'PDH and PDL': ['PDH', 'PDL'], 'Wick and body': ['wick', 'wicks'], R: [], Bias: ['bias'], BOS: ['BOS', 'break of structure'], CHoCH: ['CHoCH', 'change of character'], FVG: ['FVG', 'fair value gap'], OB: ['order block'], Sweep: ['sweep', 'swept'], Tick: ['tick', 'ticks'], 'Stop loss': ['stop loss'], 'Take profit': ['take profit'] };
export const TERMS = GLOSSARY.flatMap(([term, , text, id]) => (WORDS[term] || [term]).map(w => ({ word: w, term, text, id }))).sort((a, b) => b.word.length - a.word.length);
const exact = /^[A-Z]{2,}$|^CHoCH$/; // abbreviations match as written, words match any case
const pattern = new RegExp(`(?<![A-Za-z0-9])(${TERMS.map(t => t.word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')})(?![A-Za-z0-9])`, 'i');
export function findTerm(text) {
  const m = pattern.exec(text); if (!m) return null;
  const t = TERMS.find(x => x.word.toLowerCase() === m[1].toLowerCase());
  return !t || (exact.test(t.word) && m[1] !== t.word) ? null : { ...t, index: m.index, match: m[1] };
}
function define(t) {
  sheet(t.term, h('div', {}, h('p', {}, t.text), t.id ? h('a', { class: 'btn wide', href: `#/learn/concept/${t.id}` }, 'Open the lesson') : ''));
}
const AREAS = '.prose, .prompt p, .feedback p, .walk-text p, .coach p, .caption, .verdict4 p';
export function annotate(root) {
  const seen = (root._terms ||= new Set());
  for (const area of root.querySelectorAll(AREAS)) {
    if (area.dataset.defined) continue;
    area.dataset.defined = '1';
    const walker = document.createTreeWalker(area, NodeFilter.SHOW_TEXT), nodes = [];
    while (walker.nextNode()) if (!walker.currentNode.parentElement.closest('button, a, summary, h1, h2, h3, th, .term')) nodes.push(walker.currentNode);
    for (let node of nodes) {
      for (let guard = 0; node && guard < 6; guard++) {
        const t = findTerm(node.data);
        if (!t) break;
        const mid = node.splitText(t.index), rest = mid.splitText(t.match.length);
        if (!seen.has(t.term)) { seen.add(t.term); mid.replaceWith(h('button', { type: 'button', class: 'term', onclick: () => define(t) }, t.match)); }
        node = rest;
      }
    }
  }
}
export function watchTerms(root) {
  let queued = false;
  new MutationObserver(() => { if (queued) return; queued = true; requestAnimationFrame(() => { queued = false; annotate(root); }); }).observe(root, { childList: true, subtree: true });
}
