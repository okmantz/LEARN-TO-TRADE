// The strategy cards: each carries a small drawing of its own setup, so the four are told apart at a glance.
import { h, icon } from './ui.js';
import { GUIDES } from './guides.js';

// Candles are [open, high, low, close] on a 0-100 price scale.
const k = s => s.split(' ').map(x => x.split(',').map(Number));
const ART = {
  dtr: { tfs: ['H4', 'M30', 'M3'], risk: 'Target at untaken liquidity',
    c: k('18,24,15,22 22,27,19,20 20,36,18,34 34,52,32,50 50,70,48,68 68,82,66,80 80,83,68,70 70,72,58,60 60,63,49,52 52,66,48,64 64,76,62,74 74,90,72,88'),
    marks: [['line', 2, 11, 51, '0.50', 'key'], ['line', 8, 11, 43, 'Stop', 'down']] },
  m15: { tfs: ['M15', 'M5', 'M1'], risk: 'At least 1:1',
    c: k('22,34,20,32 32,44,30,42 42,46,33,35 35,37,26,30 30,48,29,46 46,60,44,58 58,62,48,50 50,52,40,43 43,45,31,44 44,58,42,56 56,72,54,70 70,88,68,86'),
    marks: [['line', 3, 8, 40, 'Swept', 'key'], ['tag', 5, 62, 'HH'], ['tag', 8, 31, 'HL', true]] },
  orb: { tfs: ['Daily', 'M15', 'M5'], risk: 'Target 0.5R',
    c: k('40,54,36,50 50,62,46,48 48,60,44,57 57,61,49,52 52,59,47,55 55,64,53,58 58,60,50,54 54,74,53,72 72,78,66,70 70,84,69,82 82,88,78,80 80,90,77,87'),
    box: [0, 2, 36, 62], marks: [['line', 3, 11, 62, '', 'key'], ['line', 3, 11, 36, 'Stop', 'down'], ['line', 7, 11, 85, 'Target', 'up']] },
  mslsd: { tfs: ['H4', 'M15', 'M1'], risk: 'At least 1:1',
    c: k('30,36,26,34 34,37,27,29 29,52,28,50 50,66,48,64 64,68,54,56 56,58,44,46 46,50,40,48 48,49,36,38 38,40,24,37 37,54,35,52 52,70,50,68 68,90,66,88'),
    box: [1, 11, 26, 37], marks: [['line', 6, 9, 40, 'Sweep', 'key'], ['line', 7, 10, 50, 'CHoCH', 'up']] },
};
export const STRATEGY_META = ART;

export function glyph(key) {
  const a = ART[key], W = 320, H = 128, n = a.c.length, step = (W - 60) / n, x = i => 12 + i * step + step / 2, y = v => H - 10 - v * (H - 22) / 100;
  let s = '';
  if (a.box) { const [from, to, lo, hi] = a.box; s += `<rect class="g-box" x="${x(from) - step / 2}" y="${y(hi)}" width="${x(to) - x(from) + step}" height="${y(lo) - y(hi)}" rx="3"/>`; }
  a.c.forEach(([o, hi, lo, c], i) => {
    const up = c >= o ? 'up' : 'down';
    s += `<path class="g-wick ${up}" d="M${x(i)} ${y(hi)}V${y(lo)}"/><rect class="g-body ${up}" x="${x(i) - step * .29}" y="${y(Math.max(o, c))}" width="${step * .58}" height="${Math.max(2, Math.abs(y(o) - y(c)))}" rx="1.5"/>`;
  });
  for (const m of a.marks) {
    if (m[0] === 'line') { const [, from, to, v, label, tone] = m; s += `<path class="g-line ${tone}" d="M${x(from)} ${y(v)}H${x(to) + 6}"/>${label ? `<text class="g-text ${tone}" x="${x(to) + 9}" y="${y(v) + 3}">${label}</text>` : ''}`; }
    else { const [, i, v, label, below] = m; s += `<text class="g-text key" text-anchor="middle" x="${x(i)}" y="${y(v) + (below ? 12 : -5)}">${label}</text>`; }
  }
  return h('span', { class: 'glyph', 'aria-hidden': 'true', html: `<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid meet">${s}</svg>` });
}

// timeframes read top-down, the order you actually work in
export const ladder = key => h('ol', { class: 'ladder', 'aria-label': 'Timeframes, highest first' }, ART[key].tfs.map(t => h('li', {}, t)));

// One card per strategy. `status` (from path.js) adds a progress bar; `extra` goes underneath.
export function strategyCard(key, { href, onclick, text, note, status, current, extra, level = 'h3', backtest = true } = {}) {
  const g = GUIDES[key], a = ART[key];
  const inner = [
    h('div', { class: 'sc-art' }, glyph(key), current ? h('span', { class: 'sc-badge' }, 'Your path') : ''),
    h('div', { class: 'sc-body' },
      h('div', { class: 'sc-head' }, h(level, {}, g.name), h('span', { class: 'sc-go' }, icon('next', 18))),
      h('p', {}, text || g.tagline), note ? h('p', { class: 'sc-note' }, note) : '',
      h('div', { class: 'sc-meta' }, ladder(key), h('span', { class: 'sc-risk' }, a.risk)),
      status && status.done ? h('div', { class: 'sc-progress' }, h('div', { class: 'progress' }, h('i', { style: `width:${Math.round(100 * status.done / status.total)}%` })), h('span', {}, `${status.done} of ${status.total} chapters`)) : '')];
  const cls = `sc sc-${key} ${current ? 'on' : ''}`;
  if (onclick) return h('button', { type: 'button', class: `${cls} sc-link`, onclick }, inner);
  return h('article', { class: cls }, h('a', { class: 'sc-link', href }, inner), extra || '',
    backtest ? h('a', { class: 'btn wide sc-backtest', href: `#/backtest/${key}` }, icon('chart', 16), 'See backtest') : '');
}
