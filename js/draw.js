// Small, sharp candle drawings for teaching. Everything is SVG drawn from numbers, so it stays crisp
// at any size and follows the theme.
import { h } from './ui.js';

// "o,h,l,c o,h,l,c" -> [[o,h,l,c], ...]
export const bars = s => s.split(' ').map(x => x.split(',').map(Number));

// candles plus marks. Marks:
//   ['line', price, from, to, label, tone]   a level
//   ['box', from, to, bottom, top, label, tone]
//   ['tag', index, 'text', 'above'|'below', tone]
//   ['path', [[index, price], ...], tone]     a zigzag through turning points
// `hit` is called with a candle index when candles should be tappable.
export function chart(candles, marks = [], { height = 170, width = 340, hit, label = 'Candle chart', right = 0, range } = {}) {
  const prices = candles.flatMap(c => [c[1], c[2]]);
  for (const m of marks) { if (m[0] === 'line') prices.push(m[1]); if (m[0] === 'box') prices.push(m[3], m[4]); }
  const lo = range ? range[0] : Math.min(...prices), hi = range ? range[1] : Math.max(...prices), n = candles.length, pad = 18;
  const step = (width - 12 - right) / n, x = i => 6 + i * step + step / 2, y = v => height - pad - (v - lo) / (hi - lo || 1) * (height - pad * 2);
  const w = Math.min(22, step * .62);
  let under = '', over = '';
  for (const m of marks) {
    if (m[0] === 'box') {
      const [, from, to, bot, top, text, tone = 'key'] = m, left = x(from) - step / 2;
      under += `<rect class="d-box ${tone}" x="${left}" y="${y(top)}" width="${x(to) + step / 2 - left}" height="${Math.max(2, y(bot) - y(top))}" rx="3"/>`;
      if (text) over += `<text class="d-text ${tone}" x="${left + 4}" y="${y(top) - 4}">${text}</text>`;
    } else if (m[0] === 'line') {
      const [, v, from = 0, to = n - 1, text, tone = 'key'] = m;
      over += `<path class="d-line ${tone}" d="M${x(from) - step / 2} ${y(v)}H${x(to) + step / 2}"/>`;
      if (text) over += `<text class="d-text ${tone}" text-anchor="end" x="${x(to) + step / 2}" y="${y(v) - 4}">${text}</text>`;
    } else if (m[0] === 'path') {
      under += `<path class="d-path ${m[2] || 'key'}" d="${m[1].map(([i, v], k) => `${k ? 'L' : 'M'}${x(i)} ${y(v)}`).join('')}"/>`;
    } else if (m[0] === 'tag') {
      const [, i, text, pos = 'above', tone = 'key'] = m, c = candles[i];
      over += `<text class="d-text ${tone}" text-anchor="middle" x="${x(i)}" y="${pos === 'above' ? y(c[1]) - 5 : y(c[2]) + 13}">${text}</text>`;
    }
  }
  const body = candles.map(([o, top, bot, c], i) => {
    const d = c >= o ? 'up' : 'down';
    return `<g class="d-candle" data-i="${i}"><path class="d-wick ${d}" d="M${x(i)} ${y(top)}V${y(bot)}"/><rect class="d-body ${d}" x="${x(i) - w / 2}" y="${y(Math.max(o, c))}" width="${w}" height="${Math.max(2, Math.abs(y(o) - y(c)))}" rx="2"/>${hit ? `<rect class="d-hit" x="${x(i) - step / 2}" y="0" width="${step}" height="${height}"/>` : ''}</g>`;
  }).join('');
  const el = h('div', { class: 'draw', html: `<svg viewBox="0 0 ${width} ${height}" role="img" aria-label="${label}">${under}${body}${over}</svg>` });
  if (hit) el.addEventListener('click', e => { const g = e.target.closest('[data-i]'); if (g) hit(+g.dataset.i, g); });
  return el;
}

// one big candle whose four parts can be tapped
export function anatomy({ up = true, onPart } = {}) {
  const c = up ? 'up' : 'down';
  const el = h('div', { class: 'draw anatomy', html: `<svg viewBox="0 0 340 230" role="img" aria-label="One ${up ? 'green' : 'red'} candle and its parts">
    <g data-p="high"><path class="d-wick ${c}" d="M170 16V70"/><rect class="d-hit" x="130" y="6" width="80" height="52"/></g>
    <g data-p="body"><rect class="d-body ${c}" x="138" y="70" width="64" height="96" rx="5"/></g>
    <g data-p="low"><path class="d-wick ${c}" d="M170 166V214"/><rect class="d-hit" x="130" y="178" width="80" height="48"/></g>
    <path class="d-lead" d="M176 16H248M204 ${up ? 70 : 166}H248M204 ${up ? 166 : 70}H248M176 214H248"/>
    <text class="d-text ink" x="254" y="20">High</text><text class="d-text ink" x="254" y="${up ? 74 : 170}">Close</text>
    <text class="d-text ink" x="254" y="${up ? 170 : 74}">Open</text><text class="d-text ink" x="254" y="218">Low</text>
    <text class="d-text key" text-anchor="end" x="122" y="40">Wick</text><text class="d-text key" text-anchor="end" x="122" y="122">Body</text><text class="d-text key" text-anchor="end" x="122" y="196">Wick</text>
  </svg>` });
  if (onPart) el.addEventListener('click', e => { const g = e.target.closest('[data-p]'); if (g) onPart(g.dataset.p, g); });
  return el;
}

// the four H4 phases, for a buyer
export function h4Phases() {
  const cases = [
    ['Delivering', 'Newest candle carries on your way', '20,34,18,32 31,46,29,44 43,58,41,56'],
    ['Retracing', 'Newest candle pulls back against you', '20,40,18,38 37,54,35,52 51,53,38,40'],
    ['Resuming', 'Your color swallows the last pullback candle', '24,46,22,44 43,45,30,32 31,52,29,50'],
    ['Unclear', 'None of those', '30,42,26,36 36,44,28,32 33,40,27,34'],
  ];
  return h('div', { class: 'quad' }, cases.map(([name, line, c]) => h('figure', {}, chart(bars(c), [], { height: 110, width: 150, label: name }), h('figcaption', {}, h('b', {}, name), h('span', {}, line)))));
}
