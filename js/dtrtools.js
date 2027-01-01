// Course tools: the calculators, the take-or-pass gate and the morning routine. No course text needed.
import { h, icon, state, save, head, toast, today, seg } from './ui.js';
import { POINT, size, halfway, lossesSurvived, requiredTotal, trailingFloor } from './dtrmath.js';

const store = () => { const c = (state.dtrc ||= {}); c.gates ||= []; c.morning ||= {}; return c; };
const money = v => `$${(Math.round(v * 100) / 100).toLocaleString('en-US')}`;
const field = (label, el) => h('label', { class: 'field' }, h('span', {}, label), el);
const num = (value, on) => h('input', { type: 'number', inputmode: 'decimal', step: 'any', value, oninput: e => on(e.target.value === '' ? NaN : +e.target.value) });

function calculator(title, note, inputs, result) {
  const v = Object.fromEntries(inputs.map(i => [i[0], i[2]]));
  const out = h('p', { class: 'calc-out', 'aria-live': 'polite' });
  const paint = () => { out.textContent = Object.values(v).some(Number.isNaN) ? 'Fill in every box.' : result(v); };
  const els = inputs.map(([k, label, init, choices]) => field(label, choices
    ? h('select', { onchange: e => { v[k] = e.target.value; paint(); } }, choices.map(c => h('option', { value: c, selected: c === init }, c)))
    : num(init, x => { v[k] = x; paint(); })));
  paint();
  return h('section', { class: 'card tool' }, h('h2', {}, title), h('p', { class: 'sub' }, note), h('div', { class: 'tool-grid' }, els), out);
}

function calculators() {
  const syms = Object.keys(POINT);
  return [
    calculator('Position size', 'Contracts = risk dollars / loss per contract, rounded down. Zero means skip.',
      [['sym', 'Contract', 'MNQ', syms], ['stop', 'Stop distance (points)', 14], ['risk', 'Dollars you will lose if wrong', 100]],
      v => { const r = size(v.sym, v.stop, v.risk); return r.contracts ? `${r.contracts} ${v.sym} (${money(r.each)} each, ${money(r.each * r.contracts)} total, before fees and slippage)` : `0 contracts: one would risk ${money(r.each)}. Skip the trade.`; }),
    calculator('Halfway price', 'When price gets here, move the stop to your entry.', [['e', 'Entry', 3628], ['t', 'Target', 3614]], v => `Halfway: ${Math.round(halfway(v.e, v.t) * 100) / 100}`),
    calculator('Losses you can survive', 'Your real account size is the maximum loss.', [['max', 'Maximum loss ($)', 2000], ['risk', 'Risk per trade ($)', 200]],
      v => { const n = lossesSurvived(v.max, v.risk); return `${n} losses in a row. ${n >= 10 ? 'Meets the course readiness bar of 10.' : 'Below the course readiness bar of 10.'}`; }),
    calculator('Consistency rule', 'How much total profit you need after a big day.', [['target', 'Profit target ($)', 3000], ['best', 'Best single day ($)', 1800], ['pct', 'Consistency cap (%)', 50]],
      v => `Total profit needed: ${money(requiredTotal(v.target, v.best, v.pct))}. A day up to ${money(v.target * v.pct / 100)} keeps the target at ${money(v.target)}.`),
    calculator('End of day trailing floor', 'The floor follows your highest closing balance and never comes down.', [['start', 'Starting balance', 50000], ['peak', 'Highest closing balance', 50900], ['now', 'Balance now', 50300], ['max', 'Maximum loss', 2000]],
      v => { const f = trailingFloor(v.start, v.peak, v.max); return `Floor ${money(f)}. Room left: ${money(Math.max(0, v.now - f))}. Check your firm: some floors stop rising at some level.`; }),
  ];
}

export const GATES = [
  ['Macro', 'I can write today\u2019s bias and its reason in one sentence.'],
  ['4H', '4H is clearly moving with my bias, or has turned back with a strong close. Not sideways.'],
  ['30m', 'Price is at a midpoint zone I marked before it arrived, with room to a target.'],
  ['3m', 'Price displaced, came back to the 0.50, and a candle CLOSED my way.'],
  ['Risk', 'Stop is placed, and the loss fits my limit with at least 1 contract.'],
  ['Timing', 'No major report within the last 1 to 2 hours or about to print. I am calm and focused.'],
];
function gateView() {
  const answers = {}, result = h('div', { 'aria-live': 'polite' }), log = h('div');
  const drawLog = () => {
    const g = store().gates, fails = g.filter(x => x.failed), count = {};
    for (const x of fails) count[x.failed] = (count[x.failed] || 0) + 1;
    const top = Object.entries(count).sort((a, b) => b[1] - a[1])[0];
    log.replaceChildren(h('p', { class: 'sub' }, g.length ? `${g.length} logged: ${g.length - fails.length} takes, ${fails.length} passes.${top ? ` Most common stop: ${top[0]}.` : ''}` : 'Nothing logged yet.'),
      h('div', { class: 'list' }, g.slice(-5).reverse().map(x => h('div', { class: 'row static' }, h('div', { class: 'grow' }, h('div', { class: 'title' }, x.failed ? `Passed: ${x.failed} failed` : 'All six passed'), h('div', { class: 'sub' }, x.date))))));
  };
  const record = failed => { store().gates = [...store().gates, { date: today(), failed }].slice(-500); save(); drawLog(); toast('Logged'); };
  const paint = () => {
    const first = GATES.find(([k]) => answers[k] !== true);
    result.replaceChildren();
    if (first && answers[first[0]] === false) result.append(h('div', { class: 'gate-result no' }, h('strong', {}, `PASS. ${first[0]} failed.`), h('button', { class: 'btn small', onclick: () => record(first[0]) }, 'Log this pass')));
    else if (!first) result.append(h('div', { class: 'gate-result yes' }, h('strong', {}, 'All six gates pass. The trade is allowed.'), h('button', { class: 'btn small', onclick: () => record('') }, 'Log this take')));
    else result.append(h('p', { class: 'sub' }, `Next: ${first[0]}`));
  };
  const list = GATES.map(([k, q]) => h('div', { class: 'gate' }, h('div', { class: 'grow' }, h('strong', {}, k), h('p', {}, q)),
    seg([['y', 'Yes'], ['n', 'No']], '', v => { answers[k] = v === 'y'; paint(); })));
  paint(); drawLog();
  return [h('section', { class: 'card tool' }, h('p', { class: 'sub' }, 'Go top down. The first No ends it.'), list, result), h('h2', { class: 'section' }, 'Your log'), log];
}

function morningView() {
  const d = (store().morning[today()] ||= { market: 'Gold', steps: {}, dir: '', reason: '', change: '', conviction: '' });
  const out = h('div', { 'aria-live': 'polite' });
  const steps = [['news', 'What changed overnight? 7:30 AM CT reports, big tech headlines, world events.'], ['rates', 'Where are the 10 year yield and the dollar (DXY)?'], ['calendar', 'What is on the calendar today? (CPI, PCE, jobs, claims, ISM, Fed)']];
  const paint = () => {
    save();
    const missing = !steps.every(([k]) => d.steps[k]) ? 'Tick the three checks.' : !d.dir || !d.reason.trim() || !d.change.trim() ? 'Finish the bias sentence.' : !d.conviction ? 'Rate your conviction.' : '';
    const act = { high: 'High: look for the setup and execute it.', medium: 'Medium: wait for 4H to turn back your way.', low: 'Low or none: watch only. No trade.' }[d.conviction];
    out.replaceChildren(missing ? h('p', { class: 'sub' }, missing) : h('div', { class: `gate-result ${d.conviction === 'low' ? 'no' : 'yes'}` }, h('strong', {}, `${d.market}: ${d.dir}, because ${d.reason.trim()}. I change my mind if ${d.change.trim()}.`), h('p', {}, act)));
  };
  const text = (k, hint) => h('input', { type: 'text', value: d[k], placeholder: hint, oninput: e => { d[k] = e.target.value; paint(); } });
  paint();
  return [h('section', { class: 'card tool' }, h('p', { class: 'sub' }, 'Fifteen minutes, in order, before you open a chart. Saved for today.'),
    field('Market', h('select', { onchange: e => { d.market = e.target.value; paint(); } }, ['Gold', 'NQ', 'ES'].map(c => h('option', { selected: c === d.market }, c)))),
    steps.map(([k, q], i) => h('label', { class: 'check' }, h('input', { type: 'checkbox', checked: !!d.steps[k], onchange: e => { d.steps[k] = e.target.checked; paint(); } }), h('span', {}, `${i + 1}. ${q}`))),
    h('p', { class: 'field' }, 'Direction'), seg([['bullish', 'Bullish'], ['bearish', 'Bearish']], d.dir, v => { d.dir = v; paint(); }),
    field('Because', text('reason', 'yields and the dollar are falling')), field('I change my mind if', text('change', 'the 10 year closes higher on hot data')),
    h('p', { class: 'field' }, 'Conviction'), seg([['high', 'High'], ['medium', 'Medium'], ['low', 'Low or none']], d.conviction, v => { d.conviction = v; paint(); }),
    out)];
}

export function toolsView(root, tab) {
  const tabs = [['gate', 'Take or pass'], ['morning', 'Morning bias'], ['calc', 'Calculators']];
  const t = tabs.some(x => x[0] === tab) ? tab : 'gate';
  root.append(head('Trading tools', 'Use these before you click.', '#/dtrcourse'), seg(tabs, t, v => (location.hash = `#/dtrcourse/tools/${v}`)),
    ...(t === 'gate' ? gateView() : t === 'morning' ? morningView() : calculators()));
}
