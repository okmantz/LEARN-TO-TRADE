// The prop account screen: rules, where the attempt stands, and every past attempt.
import { h, state, save, head, seg, row } from './ui.js';
import { RULESETS, rulesOf, newProp, floor, buffer, total, consistency, winningDays, blockers, restart } from './prop.js';
import { shortRate } from './metrics.js';

const money = v => `${v < 0 ? '-' : ''}$${Math.abs(Math.round(v)).toLocaleString('en-US')}`;
export function propView(root) {
  state.prop ||= newProp();
  const body = h('div');
  const draw = () => {
    const p = state.prop, R = rulesOf(p), c = consistency(p), passes = p.attempts.filter(a => a.pass).length;
    const stat = (k, v) => h('div', {}, h('span', {}, k), h('strong', {}, v));
    body.replaceChildren(
      h('div', { class: 'card focus-card' }, h('span', { class: 'eyebrow' }, `${R.name}, ${p.status}`), h('h2', {}, money(p.balance)),
        h('div', { class: 'progress' }, h('i', { style: `width:${Math.max(0, Math.min(100, total(p) / R.target * 100))}%` })),
        h('p', { class: 'sub' }, p.status === 'active' ? blockers(p).join(', ') + '.' : p.status === 'passed' ? 'Every condition met.' : 'The trailing drawdown was hit.'),
        h('a', { class: 'btn primary wide', href: '#/replay/level/advanced' }, p.status === 'active' ? 'Trade the next day' : 'Open replay')),
      h('div', { class: 'ledger' }, stat('Room to floor', money(buffer(p))), stat('Floor', money(floor(p))), stat('Days', String(p.pnl.length))),
      h('div', { class: 'ledger' }, stat('Max drawdown', money(p.maxDd)), stat('Winning days', `${winningDays(p)} of ${R.winDays}`), stat('Consistency', c === null ? 'n/a' : `${Math.round(c * 100)}%`)),
      h('h2', { class: 'section' }, 'Rules'),
      h('ul', { class: 'plain' }, [`Profit target ${money(R.target)}`, `Trailing drawdown ${money(R.dd)}, measured end of day, stops at the starting balance. Touching it during a trade fails the attempt.`, `Daily loss guard ${money(R.daily)}: trading stops for the day`, `Consistency: best day no more than ${R.consistency * 100}% of total profit`, `${R.winDays} winning days of at least ${money(R.winDayMin)}`, `At most ${R.minis} minis (${R.minis * 10} micros)`, 'No new orders within 2 minutes of 08:30 or 14:00, standing in for a news calendar', 'Flat by 16:00'].map(x => h('li', {}, x))),
      p.violations.length ? h('h2', { class: 'section' }, 'Violations') : '', p.violations.length ? h('ul', { class: 'plain' }, p.violations.slice(-20).map(v => h('li', {}, `Day ${v.day}: ${v.what}`))) : '',
      h('h2', { class: 'section' }, 'Attempts'),
      h('p', {}, p.attempts.length ? `Passed ${shortRate(passes, p.attempts.length)} of finished attempts.` : 'No finished attempts yet.'),
      p.attempts.length ? h('table', { class: 'table' }, h('tr', {}, h('th', {}, 'Result'), h('th', {}, 'Days'), h('th', {}, 'Max DD'), h('th', {}, 'P&L')), p.attempts.slice(-10).reverse().map(a => h('tr', {}, h('td', {}, a.pass ? 'Passed' : a.failed ? 'Failed' : 'Abandoned'), h('td', {}, String(a.days)), h('td', {}, money(a.maxDd)), h('td', {}, money(a.total))))) : '',
      h('h2', { class: 'section' }, 'New attempt'),
      seg(Object.entries(RULESETS).map(([k, r]) => [k, r.name.split(' ')[0]]), p.rules, v => { if (v !== p.rules && (!p.pnl.length || confirm('Start over with these rules?'))) { state.prop = restart(p, v); save(); draw(); } }),
      h('button', { class: 'btn wide', onclick: () => { if (!p.pnl.length || confirm('Start a new attempt? This one is kept in the list.')) { state.prop = restart(p); save(); draw(); } } }, 'Start a new attempt'),
      h('p', { class: 'sub' }, 'Generic example rules, not any firm’s. Read your firm’s own terms. This is practice on past data with simple fills, not a promise about any real evaluation.'));
  };
  root.append(head('Prop-firm mode', 'Trade replay sessions day by day with one persistent account.', '#/practice'), body);
  draw();
}
