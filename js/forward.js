// Forward tests: the only evidence that was not available when the rules were written. Entries are
// stamped when saved, cannot be edited, and can only be voided with a reason that stays on the record.
import { h, icon, head, seg, state, save, toast } from './ui.js';
import { SYMBOLS } from './data.js';
import { GRADES } from './modes.js';
import { planError, exitR, gradeReport, contracts, orbResult, orbReport, ORB_RULES } from './fwdstats.js';

const NAMES = { dtr: 'DTR', m15: 'M15 Pro Trend', mslsd: 'MS-LSD', orb: 'ORB' };
const inR = v => `${v > 0 ? '+' : ''}${v.toFixed(2)}R`, money = v => `${v < 0 ? '-' : '+'}$${Math.round(Math.abs(v)).toLocaleString('en-US')}`;
const tone = v => (v > 0 ? 'up' : v < 0 ? 'down' : '');
const stamp = ms => new Date(ms).toLocaleString('en-US', { month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' });
const store = () => (state.forward ||= { log: [], orb: { lock: null, trades: [] } });
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
const keep = () => { if (!save()) toast('This device would not save it. Free some space and try again.'); };

const field = (label, el) => h('label', { class: 'field' }, label, el);
const num = () => h('input', { type: 'number', step: 'any', inputmode: 'decimal' });
const pick = (options, on = null) => { // a segmented choice that must be made on purpose
  let value = on;
  const el = h('div', { class: 'seg wrap', role: 'group' }, options.map(([v, l]) => h('button', { type: 'button', class: v === on ? 'on' : '', 'aria-pressed': String(v === on), onclick: e => { value = v; for (const b of el.children) { const is = b === e.currentTarget; b.classList.toggle('on', is); b.setAttribute('aria-pressed', String(is)); } } }, l)));
  return { el, get value() { return value; } };
};
const stat = (k, v, cls = '') => h('div', {}, h('span', {}, k), h('strong', { class: cls }, v));
function csv(name, cols, rows) {
  const cell = v => { let s = String(v ?? ''); if (/^[=+\-@]/.test(s) && !/^-?\d+(\.\d+)?$/.test(s)) s = `'${s}`; return `"${s.replace(/"/g, '""')}"`; };
  const a = h('a', { href: URL.createObjectURL(new Blob([[cols, ...rows].map(r => r.map(cell).join(',')).join('\n')], { type: 'text/csv' })), download: name });
  document.body.append(a); a.click(); a.remove();
}

export function forwardView(root, { page }) {
  if (page === 'desk') return desk(root);
  if (page === 'orb') return orbTest(root);
  const { log, orb } = store(), g = gradeReport(log), o = orbReport(orb.trades);
  const card = (href, title, text, meta, ic) => h('a', { class: 'card choice-card tone-cyan', href }, h('h3', {}, title), h('p', {}, text), h('span', { class: 'sub' }, meta), h('span', { class: 'big-icon' }, icon(ic, 30)));
  root.append(head('Forward tests', 'The backtests are finished. What is left to learn can only be logged as it happens.', '#/practice'),
    card('#/forward/desk', 'Graded setup log', 'Grade every setup before you know how it ends, including the ones you skip.', `${g.done} of 50 resolved`, 'journal'),
    card('#/forward/orb', 'ORB forward test', 'Fixed dollar risk, rules unchanged, pass and fail lines written in advance.', `${o.n} of ${ORB_RULES.decide} trades`, 'target'),
    h('p', { class: 'sub' }, 'Both save on this device only. Export from Profile to keep a backup.'));
}

function desk(root) {
  const body = h('div');
  root.append(head('Graded setup log', 'Log it before you know the result. Skips count.', '#/forward'), body);
  function draw() {
    const log = store().log, g = gradeReport(log);
    const strategy = pick([['dtr', 'DTR'], ['m15', 'M15'], ['mslsd', 'MS-LSD']], 'dtr'), sym = pick([['NQ', 'NQ'], ['ES', 'ES'], ['GC', 'Gold']], 'NQ');
    const side = pick([['long', 'Long'], ['short', 'Short']]), macro = pick([['long', 'Up'], ['short', 'Down'], ['none', 'None']]);
    const strength = pick([['weak', 'Weak'], ['medium', 'Medium'], ['strong', 'Strong']]), grade = pick(GRADES.map(([k]) => [k, k])), took = pick([['yes', 'Taking it'], ['no', 'Skipping it']]);
    const entry = num(), stop = num(), target = num(), note = h('textarea', { rows: 2, maxlength: 400 });
    const error = h('p', { class: 'fw-error', role: 'alert' });
    const add = () => {
      const e = { id: uid(), at: Date.now(), strategy: strategy.value, sym: sym.value, side: side.value, macro: macro.value, strength: strength.value, grade: grade.value, taken: took.value === 'yes', entry: parseFloat(entry.value), stop: parseFloat(stop.value), target: parseFloat(target.value), note: note.value.trim(), outcome: null, void: null };
      const missing = !e.side || !e.macro || !e.strength || !e.grade || !took.value ? 'Choose side, macro, strength, grade, and whether you are taking it.' : planError(e);
      if (missing) return (error.textContent = missing);
      store().log.push(e); keep(); draw(); toast('Logged and locked. Add the outcome when it is over.');
    };
    const open = log.filter(e => !e.void && !e.outcome).reverse(), closed = log.filter(e => e.void || e.outcome).reverse();
    body.replaceChildren(
      h('div', { class: 'card' }, h('h3', {}, 'Where this stands'),
        h('div', { class: 'fw-bar' }, h('i', { style: `width:${Math.min(100, g.done * 2)}%` })),
        h('p', { class: 'sub' }, `${g.done} of 50 resolved. A grades ${g.a.n}, B grades ${g.b.n} (at least 10 of each).`),
        h('div', { class: 'bt-stats' }, stat('A+ and A average', g.a.n ? inR(g.a.avgR) : 'n/a', tone(g.a.avgR)), stat('B+ and B average', g.b.n ? inR(g.b.avgR) : 'n/a', tone(g.b.avgR)), stat('Taken', g.taken.n ? inR(g.taken.total) : 'n/a', tone(g.taken.total)), stat('Skipped', g.skipped.n ? inR(g.skipped.total) : 'n/a', tone(g.skipped.total))),
        h('p', { class: 'sub' }, g.verdict === 'informative' ? 'Your A grades have beaten your B grades. Keep logging: one sample is not proof.' : g.verdict === 'noise' ? 'Your A grades have not beaten your B grades. By the rule written in advance, the grade is not information.' : 'No verdict until both counts are met. Do not read the averages early.')),
      h('h2', { class: 'section' }, 'New setup'),
      h('div', { class: 'card fw-form' },
        field('Strategy', strategy.el), field('Market', sym.el), field('Side', side.el), field('Macro direction', macro.el), field('Macro strength', strength.el), field('Grade', grade.el),
        h('p', { class: 'sub' }, GRADES.map(([k, v]) => `${k}: ${v.toLowerCase()}`).join('. ') + '.'),
        h('div', { class: 'fw-prices' }, field('Entry', entry), field('Stop', stop), field('Target', target)),
        field('Are you trading it?', took.el), field('Note (optional)', note), error,
        h('button', { class: 'btn primary wide', onclick: add }, 'Lock it in')),
      h('h2', { class: 'section' }, `Waiting for an outcome (${open.length})`),
      open.length ? h('div', {}, open.map(entryCard)) : h('p', { class: 'sub' }, 'Nothing open.'),
      h('h2', { class: 'section' }, `Resolved (${closed.length})`),
      closed.length ? h('div', {}, closed.slice(0, 60).map(entryCard)) : h('p', { class: 'sub' }, 'Nothing resolved yet.'),
      log.length ? h('button', { class: 'btn wide', onclick: () => csv('graded-log.csv', ['logged', 'strategy', 'market', 'side', 'macro', 'strength', 'grade', 'taken', 'entry', 'stop', 'target', 'resolved', 'result', 'exit', 'R', 'void reason', 'note'],
        log.map(e => [new Date(e.at).toISOString(), e.strategy, e.sym, e.side, e.macro, e.strength, e.grade, e.taken ? 'yes' : 'no', e.entry, e.stop, e.target, e.outcome ? new Date(e.outcome.at).toISOString() : '', e.outcome?.result, e.outcome?.exit, e.outcome?.r, e.void, e.note])) }, 'Export CSV') : '');
  }
  const setOutcome = (e, result, exit) => { e.outcome = { at: Date.now(), result, exit, r: exitR(e, exit) }; keep(); draw(); };
  function resolver(e, done) {
    const other = num();
    return h('div', { class: 'fw-resolve' },
      h('div', { class: 'fw-buttons' }, h('button', { class: 'btn small', onclick: () => done('target', e.target) }, 'Hit target'), h('button', { class: 'btn small', onclick: () => done('stop', e.stop) }, 'Hit stop'), h('button', { class: 'btn small', onclick: () => done('flat', e.entry) }, 'Out at entry')),
      h('div', { class: 'fw-other' }, field('Or the price it came out', other), h('button', { class: 'btn small', onclick: () => Number.isFinite(parseFloat(other.value)) && done('other', parseFloat(other.value)) }, 'Save')));
  }
  function entryCard(e) {
    return h('div', { class: `card fw-entry${e.void ? ' void' : ''}` },
      h('div', { class: 'fw-top' }, h('strong', {}, `${NAMES[e.strategy]} ${e.sym} ${e.side}`), h('span', { class: 'bt-chip' }, e.grade), e.outcome ? h('span', { class: `fw-r ${tone(e.outcome.r)}` }, inR(e.outcome.r)) : ''),
      h('p', { class: 'sub' }, `${stamp(e.at)} · ${e.taken ? 'taken' : 'skipped'} · macro ${e.macro === 'none' ? 'none' : e.macro === 'long' ? 'up' : 'down'}, ${e.strength}`),
      h('p', { class: 'sub' }, `Entry ${e.entry} · stop ${e.stop} · target ${e.target}`),
      e.note ? h('p', { class: 'sub' }, e.note) : '',
      e.void ? h('p', { class: 'sub' }, `Voided: ${e.void}`) : h('div', {}, e.outcome ? '' : resolver(e, (r, x) => setOutcome(e, r, x)), voider(e, draw)));
  }
  draw();
}

// nothing is ever deleted: a mistake is struck through, with the reason
function voider(e, draw) {
  const why = h('input', { type: 'text', maxlength: 120, placeholder: 'Why is this entry wrong?' });
  const box = h('div', { class: 'fw-other', hidden: true }, why, h('button', { class: 'btn small danger', onclick: () => { if (!why.value.trim()) return why.focus(); e.void = why.value.trim(); keep(); draw(); } }, 'Void it'));
  return h('div', {}, h('button', { class: 'btn quiet', onclick: () => { box.hidden = !box.hidden; if (!box.hidden) why.focus(); } }, 'Void this entry'), box);
}

function orbTest(root) {
  const body = h('div');
  root.append(head('ORB forward test', 'The classic rules, unchanged, on paper or small size.', '#/forward'), body);
  function draw() {
    const o = store().orb, lock = o.lock, rep = orbReport(o.trades);
    const rules = h('div', { class: 'card' }, h('h3', {}, 'Written in advance'), h('ul', { class: 'plain' }, [
      `Decide at ${ORB_RULES.decide} trades: an average of +${ORB_RULES.minAvg}R or better continues to ${ORB_RULES.full}. Anything lower ends ORB.`,
      `Stop early if the drawdown passes ${ORB_RULES.maxDd}R.`,
      'One locked dollar risk. No filters added part way. If one contract risks more than that, there is no trade.',
    ].map(x => h('li', {}, x))), h('a', { class: 'btn wide', href: '#/learn/strategy/orb' }, 'Read the ORB rules'));
    if (!lock) {
      const sym = pick([['NQ', 'NQ'], ['ES', 'ES'], ['GC', 'Gold']], 'NQ'), size = pick([['micro', 'Micro'], ['mini', 'Mini']], 'micro'), risk = h('input', { type: 'number', min: 1, inputmode: 'decimal', value: 300 });
      return body.replaceChildren(rules, h('h2', { class: 'section' }, 'Lock the test'), h('div', { class: 'card fw-form' }, field('Market', sym.el), field('Contract', size.el), field('Risk per trade, in dollars', risk),
        h('p', { class: 'sub' }, 'These cannot be changed once you lock them.'),
        h('button', { class: 'btn primary wide', onclick: () => { const r = parseFloat(risk.value); if (!(r > 0)) return risk.focus(); o.lock = { sym: sym.value, size: size.value, risk: r, at: Date.now() }; keep(); draw(); } }, 'Lock and start')));
    }
    const spec = SYMBOLS[lock.sym][lock.size], open = o.trades.filter(t => !t.void && !t.outcome);
    const STATUS = { running: `Running. No verdict before trade ${ORB_RULES.decide}.`, continue: `Passed the ${ORB_RULES.decide}-trade line. Continue to ${ORB_RULES.full}.`, end: `Below +${ORB_RULES.minAvg}R at trade ${ORB_RULES.decide}. By your own rule, ORB is finished.`, drawdown: `Drawdown passed ${ORB_RULES.maxDd}R. By your own rule, stop.`, complete: `${ORB_RULES.full} trades logged. The test is complete.` };
    const over = ['end', 'drawdown', 'complete'].includes(rep.status);
    const side = pick([['long', 'Long'], ['short', 'Short']]), entry = num(), stop = num();
    const size = h('p', { class: 'fw-size', 'aria-live': 'polite' }, 'Enter the entry and stop to size it.');
    const preview = () => { const a = parseFloat(entry.value), b = parseFloat(stop.value); if (!Number.isFinite(a) || !Number.isFinite(b)) return; const q = contracts(lock, a, b); size.textContent = q ? `${q} ${spec.code} (risking $${Math.round(q * Math.abs(a - b) * spec.point)})` : 'No trade: one contract risks more than your locked amount.'; };
    entry.addEventListener('input', preview); stop.addEventListener('input', preview);
    const error = h('p', { class: 'fw-error', role: 'alert' });
    const add = () => {
      const e = parseFloat(entry.value), s = parseFloat(stop.value), d = side.value === 'long' ? 1 : -1;
      // the target is fixed by the rules: half the stop distance
      const bad = !side.value ? 'Choose long or short.' : planError({ side: side.value, entry: e, stop: s, target: e + (e - s) / 2 });
      if (bad) return (error.textContent = bad);
      const qty = contracts(lock, e, s);
      if (!qty) return (error.textContent = 'No trade: one contract risks more than your locked amount.');
      o.trades.push({ id: uid(), at: Date.now(), side: side.value, entry: e, stop: s, target: e + Math.abs(e - s) / 2 * d, qty, outcome: null, void: null }); keep(); draw();
    };
    const finish = (t, exit) => { t.outcome = { at: Date.now(), exit, ...orbResult(lock, t, exit) }; keep(); draw(); };
    const tradeCard = t => {
      const other = num();
      return h('div', { class: `card fw-entry${t.void ? ' void' : ''}` },
        h('div', { class: 'fw-top' }, h('strong', {}, `${t.side === 'long' ? 'Long' : 'Short'} ${t.qty} ${spec.code}`), t.outcome ? h('span', { class: `fw-r ${tone(t.outcome.r)}` }, `${inR(t.outcome.r)} · ${money(t.outcome.usd)}`) : ''),
        h('p', { class: 'sub' }, `${stamp(t.at)} · entry ${t.entry} · stop ${t.stop} · target ${+t.target.toFixed(2)}`),
        t.void ? h('p', { class: 'sub' }, `Voided: ${t.void}`) : h('div', {}, t.outcome ? '' : h('div', { class: 'fw-resolve' },
          h('div', { class: 'fw-buttons' }, h('button', { class: 'btn small', onclick: () => finish(t, t.target) }, 'Hit target'), h('button', { class: 'btn small', onclick: () => finish(t, t.stop) }, 'Hit stop')),
          h('div', { class: 'fw-other' }, field('Or the price at 4pm ET', other), h('button', { class: 'btn small', onclick: () => Number.isFinite(parseFloat(other.value)) && finish(t, parseFloat(other.value)) }, 'Save'))), voider(t, draw)));
    };
    body.replaceChildren(
      h('div', { class: 'card' }, h('h3', {}, `$${lock.risk} risk on ${spec.code}`), h('p', { class: 'sub' }, `Locked ${stamp(lock.at)}`),
        h('div', { class: 'fw-bar' }, h('i', { style: `width:${Math.min(100, 100 * rep.n / (rep.n >= ORB_RULES.decide ? ORB_RULES.full : ORB_RULES.decide))}%` })),
        h('div', { class: 'bt-stats' }, stat('Trades', String(rep.n)), stat('Average', inR(rep.avgR), tone(rep.avgR)), stat('Total', inR(rep.total), tone(rep.total)), stat('P&L', money(rep.usd), tone(rep.usd)), stat('Drawdown now', `${rep.dd.toFixed(2)}R`), stat('Deepest', `${rep.maxDd.toFixed(2)}R`)),
        h('p', { class: `fw-status ${rep.status}` }, STATUS[rep.status])),
      over ? '' : h('div', {}, h('h2', { class: 'section' }, 'Log a trade'), h('div', { class: 'card fw-form' }, field('Side', side.el), h('div', { class: 'fw-prices two-up' }, field('Entry', entry), field('Stop', stop)), size, error, h('button', { class: 'btn primary wide', onclick: add }, 'Lock it in'))),
      open.length ? h('div', {}, h('h2', { class: 'section' }, 'Open'), open.map(tradeCard)) : '',
      h('h2', { class: 'section' }, 'History'),
      o.trades.length > open.length ? h('div', {}, o.trades.filter(t => t.void || t.outcome).reverse().map(tradeCard)) : h('p', { class: 'sub' }, 'No finished trades yet.'),
      o.trades.length ? h('button', { class: 'btn wide', onclick: () => csv('orb-forward.csv', ['logged', 'market', 'side', 'qty', 'entry', 'stop', 'target', 'exit', 'R', 'usd', 'void reason'],
        o.trades.map(t => [new Date(t.at).toISOString(), spec.code, t.side, t.qty, t.entry, t.stop, t.target, t.outcome?.exit, t.outcome?.r, t.outcome?.usd, t.void])) }, 'Export CSV') : '',
      rules);
  }
  draw();
}
