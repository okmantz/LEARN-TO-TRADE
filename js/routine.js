// The pre-session routine: three minutes, five answers, one plan card saved to the journal. And the
// journal's deviation flags, which use the same names as drill mistakes.
import { h, state, save, head, today, toast, seg } from './ui.js';
import { addDays } from './metrics.js';

export function routineStreak() {
  let n = 0, d = today();
  if (!state.routine?.[d]) d = addDays(d, -1); // today not done yet does not break the streak
  while (state.routine?.[d]) { n++; d = addDays(d, -1); }
  return n;
}
// what a journal trade did against the plan and the account
export function deviations(e, ctx = state) {
  const out = [], card = ctx.routine?.[e.date];
  const risk = e.entry !== null && e.stop !== null && e.qty && e.point ? Math.abs(e.entry - e.stop) * e.qty * e.point : null;
  const max = card?.maxRisk || ctx.settings.account * ctx.settings.riskPct / 100;
  if (risk !== null && risk > max * 1.001) out.push('oversize');
  if (e.time) {
    const [hh, mm] = e.time.split(':').map(Number), m = hh * 60 + mm, win = { m15: [120, 600], orb: [585, 660] }[e.setup];
    if (win && (m < win[0] || m > win[1])) out.push('window');
    if (e.setup === 'mslsd' && m >= 1080) out.push('asia');
  }
  if (card?.macro && card.macro !== 'none' && (card.macro === 'long') !== (e.side === 'long')) out.push('macro');
  if (!card) out.push('no-routine');
  return out;
}

export function routineView(root) {
  const have = state.routine?.[today()];
  const card = have ? structuredClone(have) : { macro: '', note: '', news: false, levels: '', maxRisk: Math.round(state.settings.account * state.settings.riskPct / 100), halt: '' };
  let left = 180, timer = null;
  const clock = h('span', { class: 'routine-clock', role: 'timer' }, '3:00');
  const field = (label, el) => h('label', { class: 'field' }, h('span', {}, label), el);
  const text = (k, hint, type = 'text') => h(type === 'area' ? 'textarea' : 'input', { ...(type === 'area' ? {} : { type, inputmode: type === 'number' ? 'decimal' : undefined }), placeholder: hint, value: type === 'area' ? undefined : card[k], oninput: e => { card[k] = type === 'number' ? +e.target.value : e.target.value; start(); } }, type === 'area' ? card[k] : null);
  const start = () => { if (timer || have) return; timer = setInterval(() => { left = Math.max(0, left - 1); clock.textContent = `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`; if (!left) { clearInterval(timer); clock.classList.add('over'); } }, 1000); };
  const done = h('div');
  const planCard = c => h('div', { class: 'card plan-card' }, h('span', { class: 'eyebrow' }, `Plan for ${today()}`),
    h('h3', {}, c.macro === 'long' ? 'Bias: long' : c.macro === 'short' ? 'Bias: short' : 'No bias: both sides or nothing'), h('p', {}, c.note),
    h('p', { class: 'sub' }, `Levels: ${c.levels}`), h('p', { class: 'sub' }, `Max risk per trade $${c.maxRisk}. Stop for the day: ${c.halt}`));
  const submit = () => {
    if (!card.macro) return toast('Pick a bias, even if it is none');
    if (!card.note.trim()) return toast('Write the macro in one sentence');
    if (!card.news) return toast('Check the news calendar first');
    if (!card.levels.trim()) return toast('Mark your levels');
    if (!(card.maxRisk > 0) || !card.halt.trim()) return toast('Set your max risk and your halt rule');
    state.routine[today()] = { ...card, at: Date.now(), seconds: 180 - left };
    const n = state.notes[today()] || { bias: '', plan: '', review: '' };
    n.bias = n.bias || card.note; n.plan = n.plan || `Levels: ${card.levels}. Max risk $${card.maxRisk}. Halt: ${card.halt}.`;
    state.notes[today()] = n; save(); clearInterval(timer);
    done.replaceChildren(planCard(state.routine[today()]), h('p', { class: 'sub' }, `Saved to your journal. Routine streak: ${routineStreak()} day${routineStreak() === 1 ? '' : 's'}.`), h('a', { class: 'btn primary wide', href: '#/practice' }, 'Start practicing'));
    form.hidden = true; window.scrollTo({ top: 0, behavior: 'smooth' });
  };
  const form = h('div', {},
    h('p', { class: 'field' }, 'Macro bias today'), seg([['long', 'Long'], ['short', 'Short'], ['none', 'None']], card.macro, v => { card.macro = v; start(); }),
    field('The macro in one sentence', text('note', 'What is driving price, and which way?')),
    h('label', { class: 'check' }, h('input', { type: 'checkbox', checked: card.news, onchange: e => { card.news = e.target.checked; start(); } }), h('span', {}, 'I checked the calendar for red-folder news and know the times')),
    field('Levels marked', text('levels', 'Prior day high and low, session levels, zones', 'area')),
    field('Max risk per trade ($)', text('maxRisk', '300', 'number')),
    field('Halt rule', text('halt', 'For example: stop after two losses or -$600')),
    h('button', { class: 'btn primary wide', onclick: submit }, have ? 'Update the plan' : 'Save the plan'));
  root.append(head('Pre-session routine', `Three minutes before you look for a trade. Streak: ${routineStreak()}.`, '#/'), have ? planCard(have) : h('p', { class: 'sub' }, 'Time: ', clock), form, done);
  return () => clearInterval(timer);
}
