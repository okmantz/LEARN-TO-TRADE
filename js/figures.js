// Charts and pages taken from the course handbooks, shown beside the lessons they belong to.
import { h } from './ui.js';

const F = {
  'dtr-h4': 'H4 is the phase: delivering, retracing or resuming (DTR textbook).',
  'dtr-m30-candles': 'Which M30 candles are worth marking (DTR textbook).',
  'dtr-midpoints': 'Mark every relevant body midpoint: (open + close) ÷ 2 (DTR textbook).',
  'dtr-targets': 'Mark the opposing liquidity target before you enter (DTR textbook).',
  'dtr-displacement': 'What M3 displacement looks like (DTR textbook).',
  'dtr-fib': 'Fib body extreme to body extreme: 0, 0.50, 1 (DTR textbook).',
  'dtr-entries': 'Direct and confirmed entry at the same setup (DTR textbook).',
  'dtr-past-50': 'Overshoot, reclaim and failure around 0.50 (DTR textbook).',
  'dtr-invalid': 'Full invalidation versus a reclaim (DTR textbook).',
  'dtr-stop': 'The stop uses completed candles only (DTR textbook).',
  'dtr-halfway': 'The halfway rule (DTR textbook).',
  'dtr-real-m30': 'Real gold chart, M30 location (DTR textbook).',
  'dtr-real-m3': 'The same trade on M3: impulse, 0.50 retrace, reaction (DTR textbook).',
  'dtr-sell': 'Full worked sell (DTR textbook).',
  'dtr-buy': 'Full worked buy (DTR textbook).',
  'dtr-checklist': 'The pre-trade checklist (DTR textbook).',
  'dtr-liquidity': 'Types of chart liquidity (DTR textbook).',
  'dtr-sweeps': 'Sweep versus break (DTR textbook).',
  'mslsd-overview': 'The four steps and timeframe alignment (MS-LSD playbook).',
  'mslsd-structure': 'Reading external and internal structure (MS-LSD playbook).',
  'mslsd-liquidity': 'Liquidity and trendline liquidity (MS-LSD playbook).',
  'mslsd-liquidity-2': 'Range and equal-high liquidity (MS-LSD playbook).',
  'mslsd-zones': 'Supply and demand zones (MS-LSD playbook).',
  'mslsd-ob': 'How to mark the order block (MS-LSD playbook).',
  'mslsd-entry-reaction': 'Reaction entry model (MS-LSD playbook).',
  'mslsd-entry-confirm': 'Confirmation entry and management (MS-LSD playbook).',
  'm15-1': 'The one-page model (M15 playbook).',
  'm15-2': 'New York and London setups (M15 playbook).',
  'm15-3': 'Weak, strong, broad and no POI (M15 playbook).',
  'm15-4': 'Trend phases (M15 playbook).',
  'm15-5': 'Structure flow and time windows (M15 playbook).',
};
const list = s => s.split(' ');
const MAP = {
  'guide-dtr': list('dtr-h4 dtr-m30-candles dtr-midpoints dtr-targets dtr-displacement dtr-fib dtr-entries dtr-stop dtr-halfway dtr-sell dtr-buy dtr-real-m30 dtr-real-m3 dtr-past-50 dtr-invalid dtr-checklist'),
  'guide-mslsd': list('mslsd-overview mslsd-structure mslsd-liquidity mslsd-liquidity-2 mslsd-zones mslsd-ob mslsd-entry-reaction mslsd-entry-confirm'),
  'guide-m15': list('m15-1 m15-2 m15-3 m15-4 m15-5'),
  'guide-orb': [],
  midpoint: list('dtr-midpoints dtr-fib dtr-real-m30 dtr-real-m3 dtr-sell dtr-buy'),
  macro: list('dtr-h4'),
  displacement: list('dtr-displacement dtr-past-50'),
  liquidity: list('dtr-liquidity mslsd-liquidity mslsd-liquidity-2'),
  sweep: list('dtr-sweeps mslsd-liquidity-2'),
  swings: list('mslsd-structure'), trend: list('mslsd-structure m15-4'), bos: list('mslsd-structure m15-4'), choch: list('mslsd-structure mslsd-entry-confirm'),
  topdown: list('mslsd-overview m15-5'),
  ob: list('mslsd-ob mslsd-zones m15-3'), sd: list('mslsd-zones m15-3'),
  risk: list('dtr-stop dtr-targets'), manage: list('dtr-halfway mslsd-entry-confirm'),
  sessions: list('m15-2 m15-5'),
};

function zoom(src, caption) {
  const img = h('img', { src, alt: caption, onclick: e => { e.stopPropagation(); e.target.classList.toggle('big'); } });
  const box = h('div', { class: 'lightbox', role: 'dialog', 'aria-label': caption }, h('button', { class: 'btn small', onclick: () => box.remove() }, 'Close'), img, h('p', {}, `${caption} Tap the image to zoom.`));
  addEventListener('hashchange', () => box.remove(), { once: true });
  document.body.append(box);
}
export function figures(id) {
  const items = MAP[id];
  if (!items?.length) return id === 'guide-orb' ? h('p', { class: 'note' }, 'ORB is not in your handbooks, so there are no handbook pages for it. Use the animation above.') : '';
  return h('div', { class: 'figs' }, items.map(n => h('figure', {}, h('button', { 'aria-label': `Enlarge: ${F[n]}`, onclick: () => zoom(`docs/figures/${n}.webp`, F[n]) }, h('img', { src: `docs/figures/${n}.webp`, loading: 'lazy', alt: F[n] })), h('figcaption', {}, F[n]))));
}
