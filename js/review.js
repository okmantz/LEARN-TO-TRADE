// What is due, how practice is going, and a weekly review. Every number here carries its sample size,
// and nothing is estimated from the drill bank, which is weighted toward execution.
import { h, icon, state, save, head, row, streak, today, mastery } from './ui.js';
import { dueItems, rate, shortRate, calibration, mistakeTrend, rank, RANKS, TIERS, tierOf, addDays, DAILY_CAP, INTERVALS } from './metrics.js';
import { MISTAKES, remedyHref } from './remedy.js';
import { DRILLS } from './drills.js';
import { SETUPS } from './setups.js';
import { pieceSrc } from './ui.js';

const drillName = id => DRILLS.find(d => d.id === id)?.name || id;
export function dueLabel(it) {
  const [type, a, b] = it.id.split(':');
  return type === 'd' ? [drillName(a), 'Skill drill', `#/drill/${a}/5`] : [MISTAKES[b] || b, `${SETUPS[a]?.short || a} chart`, `#/practice/trade/${a}`];
}
const stat = (k, v) => h('div', {}, h('span', {}, k), h('strong', {}, v));

export function reviewView(root, params) {
  if (params.id === 'week') return weekly(root);
  const due = dueItems(state), all = Object.keys(state.srs || {}).length;
  root.append(head('Due for review', `Misses come back after ${INTERVALS.join(', ')} days. A new miss starts the count over. At most ${DAILY_CAP} a day.`, '#/'));
  if (!due.length) {
    root.append(h('div', { class: 'empty' }, h('h3', {}, 'No review due'), h('p', {}, all ? `${all} item${all === 1 ? ' is' : 's are'} waiting for a later day.` : 'Anything you miss in a drill or a chart lands here.'), h('a', { class: 'btn primary', href: '#/practice' }, 'Practice something new')));
    return;
  }
  root.append(h('div', { class: 'list' }, due.map(it => { const [title, sub, href] = dueLabel(it); return row(href, title, `${sub}, missed ${it.misses} time${it.misses === 1 ? '' : 's'}, step ${it.level + 1} of ${INTERVALS.length}`); })),
    h('a', { class: 'btn primary wide', href: dueLabel(due[0])[2] }, 'Start with the first'));
}

function calibrationBlock(records) {
  const c = calibration(records);
  if (c.n < 5) return h('p', { class: 'sub' }, 'State the chance a setup is valid before you answer a chart drill. After a few, this shows whether "sure" really means right.');
  const trend = c.before === null || c.recent === null ? '' : c.recent < c.before - .01 ? ' Improving over your last 20.' : c.recent > c.before + .01 ? ' Slipping over your last 20.' : ' Holding steady.';
  return h('div', {},
    h('table', { class: 'table' }, h('tr', {}, h('th', {}, 'You said'), h('th', {}, 'You were right')), c.buckets.filter(b => b.n).map(b => h('tr', {}, h('td', {}, `${b.c} of 5`), h('td', {}, shortRate(b.k, b.n))))),
    h('p', { class: 'sub' }, `Brier score ${c.brier.toFixed(2)} over ${c.n} calls (0 is perfect, lower is better).${trend}`));
}
function mistakeBlock(records) {
  const list = mistakeTrend(records).slice(0, 3);
  if (!list.length) return h('p', { class: 'sub' }, 'No mistakes recorded yet.');
  return h('div', { class: 'list' }, list.map(m => row(remedyHref(m.id), MISTAKES[m.id] || m.id, `${m.count} in your last ${m.of} graded charts, ${m.trend}. Tap to fix it.`)));
}
// expectancy by how well the rules were followed, from trades whose results were not filtered
export function expectancy() {
  const rows = [];
  const add = (label, rs) => rows.push({ label, n: rs.length, avg: rs.length ? rs.reduce((a, b) => a + b, 0) / rs.length : null });
  const rp = state.trades.filter(t => t.r !== null && t.grade !== undefined);
  add('Replay: every rule met', rp.filter(t => t.grade === 100).map(t => t.r));
  add('Replay: most rules met (60% or more)', rp.filter(t => t.grade < 100 && t.grade >= 60).map(t => t.r));
  add('Replay: under 60% of rules', rp.filter(t => t.grade < 60).map(t => t.r));
  const j = state.journal.filter(e => e.followed).map(e => { const d = e.side === 'long' ? 1 : -1, risk = e.entry !== null && e.stop !== null ? Math.abs(e.entry - e.stop) : 0; return { f: e.followed, r: risk && e.exit !== null ? (e.exit - e.entry) * d / risk : null }; }).filter(x => x.r !== null);
  add('Journal: plan followed', j.filter(x => x.f === 'yes').map(x => x.r));
  add('Journal: partly', j.filter(x => x.f === 'part').map(x => x.r));
  add('Journal: plan broken', j.filter(x => x.f === 'no').map(x => x.r));
  return rows.filter(r => r.n);
}
function expectancyBlock() {
  const rows = expectancy();
  return h('div', {}, rows.length ? h('table', { class: 'table' }, h('tr', {}, h('th', {}, ''), h('th', {}, 'n'), h('th', {}, 'Average R')), rows.map(r => h('tr', {}, h('td', {}, r.label), h('td', {}, String(r.n)), h('td', {}, r.n < 10 ? `${r.avg.toFixed(2)} (too few)` : r.avg.toFixed(2))))) : h('p', { class: 'sub' }, 'Take replay trades or log journal trades and this fills in.'),
    h('p', { class: 'sub' }, 'Only replay and journal trades count. Drill charts are a weighted sample, so their results say nothing about an edge.'));
}
export function routineDays(n = 7) {
  let done = 0; for (let i = 0; i < n; i++) if (state.routine?.[addDays(today(), -i)]) done++;
  return done;
}
export function progressView(root) {
  const g = state.tradeDrills.filter(x => x.ok !== null), w = state.waits || { streak: 0, best: 0, chances: 0, caught: 0, decisions: 0, waited: 0 }, r = rank(state.tradeDrills);
  const tiers = Object.entries(state.tiers || {}).filter(([, v]) => v.t > 0);
  root.append(head('Progress', 'How you decide, not how much you clicked.', '#/'),
    h('div', { class: 'card rank-card' }, h('img', { src: pieceSrc(r.piece), alt: '', width: 72, height: 72 }), h('div', {}, h('h3', {}, `${r.name}`), h('p', { class: 'sub' }, `${r.n} graded charts, process score ${r.proc} over the last ${Math.min(50, r.n)}.`), r.next ? h('p', { class: 'sub' }, `${r.next[1]} needs ${r.next[2]} graded charts and a process score of ${r.next[3]}.`) : '')),
    h('details', { class: 'card' }, h('summary', {}, 'How ranks are earned'), h('table', { class: 'table' }, h('tr', {}, h('th', {}, 'Rank'), h('th', {}, 'Charts'), h('th', {}, 'Process')), RANKS.map(([, name, n, p]) => h('tr', {}, h('td', {}, name), h('td', {}, String(n)), h('td', {}, String(p)))))),
    h('h2', { class: 'section' }, 'Waiting'),
    h('div', { class: 'ledger' }, stat('Stand-aside streak', String(w.streak)), stat('Best', String(w.best)), stat('Days practiced in a row', String(streak()))),
    h('p', { class: 'sub' }, w.decisions ? `You chose to wait on ${shortRate(w.waited, w.decisions)} of charts. When waiting was right, you waited ${shortRate(w.caught, w.chances)}.` : 'Your wait rate appears after your first chart reads.'),
    h('h2', { class: 'section' }, 'Reading charts'),
    h('p', {}, `Correct reads: ${rate(g.filter(x => x.ok).length, g.length)}.`),
    h('h2', { class: 'section' }, 'Calibration'), calibrationBlock(state.tradeDrills),
    h('h2', { class: 'section' }, 'Top three mistakes'), mistakeBlock(state.tradeDrills),
    h('h2', { class: 'section' }, 'Results by process'), expectancyBlock(),
    h('h2', { class: 'section' }, 'Tiers'),
    h('p', { class: 'sub' }, `Each drill has three tiers: ${TIERS.join(', ')}. You move up at 80% over 20 reps and down under 60%. Guided shows the method and the checklist. Exam hides hints, tools and the instrument.`),
    tiers.length ? h('ul', { class: 'plain' }, tiers.map(([id]) => h('li', {}, `${id.startsWith('t-') ? `${SETUPS[id.slice(2)]?.short || id.slice(2)} charts` : drillName(id)}: ${TIERS[tierOf(state, id)]}`))) : h('p', { class: 'sub' }, 'Everything is in the first tier so far.'),
    h('h2', { class: 'section' }, 'More'),
    h('div', { class: 'list' }, row('#/review/week', 'Weekly review', 'The last seven days and one thing to fix'), row('#/review', 'Review queue', `${dueItems(state).length} due today`), row('#/journal/practice', 'Practice record', 'Per setup and per skill')));
}
function weekly(root) {
  const since = Date.now() - 7 * 864e5, week = state.tradeDrills.filter(x => x.at > since), g = week.filter(x => x.ok !== null);
  const top = mistakeTrend(week, 500)[0], reps = Object.entries(state.days).filter(([d]) => d > addDays(today(), -7)).reduce((a, [, v]) => a + v.drill, 0);
  const waits = g.filter(x => x.pick === 'wait'), days = routineDays();
  const focus = top ? [`Fix "${MISTAKES[top.id] || top.id}". It showed up ${top.count} times.`, remedyHref(top.id)]
    : days < 3 ? [`Run the pre-session routine before you practice. ${days} of 7 days so far.`, '#/routine']
      : g.length < 20 ? ['Get to 20 graded charts this week so the numbers start to mean something.', '#/practice/trade'] : ['Keep the streak: clear your review queue.', '#/review'];
  root.append(head('Weekly review', 'Put together from your last seven days.', '#/progress'),
    h('div', { class: 'card focus-card' }, h('span', { class: 'eyebrow' }, 'One focus for next week'), h('h2', {}, focus[0]), h('a', { class: 'btn primary wide', href: focus[1] }, 'Start')),
    h('div', { class: 'ledger' }, stat('Skill reps', String(reps)), stat('Graded charts', String(g.length)), stat('Routine days', `${days} of 7`)),
    h('p', {}, `Correct reads: ${rate(g.filter(x => x.ok).length, g.length)}.`),
    h('p', {}, `Waited on ${shortRate(waits.length, g.length)} of charts.`),
    h('h2', { class: 'section' }, 'Top mistake'), mistakeBlock(week),
    h('h2', { class: 'section' }, 'Calibration'), calibrationBlock(week),
    h('h2', { class: 'section' }, 'Results by process, all time'), expectancyBlock());
}
