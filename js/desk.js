// The trading desk for live sessions: your zones, the locked pre-market card, size and payout math, and
// a 20-second log. The app has no live prices and cannot push alerts, so it does not pretend to.
import { h, state, save, head, seg, toast, today } from './ui.js';
import { saveFile } from './label.js';
import * as M from './deskmath.js';

const money = v => `${v < 0 ? '-' : ''}$${Math.abs(v).toLocaleString('en-US', { maximumFractionDigits: 2 })}`;
const desk = () => { const d = (state.desk ||= {}); d.zones ||= []; d.cards ||= {}; d.log ||= []; d.days ||= ''; d.rules = { ...M.DEFAULT_RULES, ...d.rules }; return d; };
const num = v => (v === '' || v === null ? NaN : Number(v));
const field = (label, el) => h('label', { class: 'field' }, h('span', {}, label), el);
const input = (value, oninput, type = 'number', hint = '') => h('input', { type, inputmode: type === 'number' ? 'decimal' : undefined, step: 'any', value: value ?? '', placeholder: hint, oninput: e => oninput(e.target.value) });
const kv = rows => h('dl', { class: 'kv' }, rows.flatMap(([k, v, cls]) => [h('dt', {}, k), h('dd', { class: cls || '' }, v)]));
const PAGES = [['plan', 'Plan'], ['zones', 'Zones'], ['size', 'Size'], ['log', 'Log']];

export function deskView(root, params) {
  let page = PAGES.some(p => p[0] === params.page) ? params.page : 'plan';
  const body = h('div');
  const draw = () => { body.replaceChildren(); ({ plan, zones, size, log })[page](); };
  const keep = () => { if (!save()) toast('Not saved: storage is full or blocked'); };
  root.append(head('Trading desk', 'Plan before the open. Watch your own zones. Size before you click. Log in 20 seconds.', '#/practice'), seg(PAGES, page, v => { page = v; draw(); }), body);

  function plan() {
    const d = desk(), card = d.cards[today()], st = M.dayState(d.log, today(), d.rules);
    if (st.stop) body.append(h('div', { class: 'callout' }, h('strong', { class: 'warn' }, st.stop)));
    if (card) {
      body.append(h('div', { class: 'card locked' }, h('h3', {}, `Locked ${new Date(card.at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`),
        kv([['Macro', card.macro], ['Watching', card.watch || '-'], ['Red-folder news', card.news || 'none'], ['Max risk', money(d.rules.maxRisk)], ['Halt', `${d.rules.maxTrades} trades or -${money(d.rules.halt)}`]]),
        h('p', {}, card.thesis), h('p', { class: 'sub' }, 'No new orders within 2 minutes of red-folder news. Flat by 3:15 PM CT. A trade that is not on this card scores 0 on "on the card".')));
      return;
    }
    const c = { macro: 'none', thesis: '', watch: d.zones.filter(z => !z.dead).map(z => `${z.sym} ${(z.o + z.c) / 2}`).join(', '), news: '' };
    body.append(h('p', { class: 'field' }, 'Macro today'), seg([['long', 'Long'], ['short', 'Short'], ['none', 'No view']], c.macro, v => (c.macro = v)),
      field('Why, in one sentence', input('', v => (c.thesis = v), 'text', 'What is driving price?')),
      field('Zones I am watching', input(c.watch, v => (c.watch = v), 'text', 'NQ 21450, ES 6010')),
      field('Red-folder news times', input('', v => (c.news = v), 'text', '7:30 CT CPI, or none')),
      h('button', { class: 'btn primary wide', onclick: () => {
        if (!c.thesis.trim()) return toast('Write the one sentence first');
        if (!c.news.trim()) return toast('Check the calendar and write the times, or none');
        d.cards[today()] = { ...c, at: Date.now() }; keep(); draw();
      } }, 'Lock the card'), h('p', { class: 'sub' }, 'Locked means no edits today. That is the point.'));
  }

  function zones() {
    const d = desk(), z = { sym: 'NQ', o: '', c: '', label: '' };
    const live = d.zones.filter(x => !x.dead).sort((a, b) => M.completeness(b) - M.completeness(a));
    body.append(h('h2', { class: 'section' }, 'What am I waiting for?'), h('p', { class: 'sub' }, 'Ranked by how complete the setup is, never by how much it could pay. Tick each step as it happens.'),
      ...(live.length ? live.map(x => {
        let close = '';
        return h('div', { class: 'card' },
          h('h3', {}, `${x.sym} ${x.side === 'long' ? 'buy' : 'sell'} at ${Math.round((x.o + x.c) * 50) / 100}`),
          h('p', { class: 'sub' }, `${x.label ? `${x.label}. ` : ''}Body ${x.o} to ${x.c}. ${x.uses} of 2 uses. ${M.completeness(x)} of 4 steps.`),
          h('div', {}, M.STEPS.map(([id, label]) => h('label', { class: 'check' }, h('input', { type: 'checkbox', checked: !!x.steps?.[id], onchange: e => { (x.steps ||= {})[id] = e.target.checked; keep(); draw(); } }), h('span', {}, label)))),
          M.completeness(x) === 4 ? h('p', {}, h('strong', {}, 'Complete. Size it, then decide.')) : '',
          field('Latest M30 close', input('', v => (close = v))),
          h('div', { class: 'actions' },
            h('button', { class: 'btn small', onclick: () => { const v = num(close); if (!(v > 0)) return toast('Type the M30 close first'); if (M.zoneDead(x, v)) { x.dead = today(); keep(); draw(); toast('Closed beyond the open: zone removed'); } else toast('Zone still valid'); } }, 'Check'),
            h('button', { class: 'btn small', onclick: () => { x.uses++; x.steps = {}; if (x.uses >= 2) x.dead = today(); keep(); draw(); } }, 'Traded it'),
            h('button', { class: 'btn small', onclick: () => { x.steps = {}; keep(); draw(); } }, 'Reset'),
            h('button', { class: 'btn small danger', onclick: () => { if (!confirm('Remove this zone?')) return; d.zones = d.zones.filter(y => y !== x); keep(); draw(); } }, 'Remove')));
      }) : [h('p', {}, 'No live zones. Add the big M30 candles from your chart below.')]),
      h('h2', { class: 'section' }, 'Add a zone'), seg([['NQ', 'NQ'], ['ES', 'ES'], ['GC', 'GC']], z.sym, v => (z.sym = v)),
      h('div', { class: 'two-up' }, field('M30 candle open', input('', v => (z.o = v))), field('M30 candle close', input('', v => (z.c = v)))),
      field('Note', input('', v => (z.label = v), 'text', 'Tue 9:30 CT')),
      h('button', { class: 'btn primary wide', onclick: () => {
        const o = num(z.o), c = num(z.c);
        if (!(o > 0 && c > 0) || o === c) return toast('Enter the candle open and close');
        d.zones.push({ sym: z.sym, o, c, side: c > o ? 'long' : 'short', label: z.label, uses: 0, steps: {}, at: Date.now() }); keep(); draw();
      } }, 'Add zone'));
    if (live.length) body.append(h('div', { class: 'actions stack' },
      h('button', { class: 'btn', onclick: () => navigator.clipboard?.writeText(M.alertList(d.zones)).then(() => toast('Copied. Set these alerts in TradingView.'), () => toast('Copy is blocked here: use the download')) }, 'Copy alert list'),
      h('button', { class: 'btn', onclick: () => saveFile(`alerts-${today()}.txt`, M.alertList(d.zones), 'text/plain') }, 'Download alert list')));
  }

  function size() {
    const d = desk(), t = { symbol: 'MNQ', entry: '', stop: '', target: '', reversal: false };
    const out = h('div'), payOut = h('div');
    const calc = () => {
      const s = M.size({ symbol: t.symbol, entry: num(t.entry), stop: num(t.stop), target: num(t.target), maxRisk: t.reversal ? Math.min(150, d.rules.maxRisk) : d.rules.maxRisk, minTarget: d.rules.minTarget });
      if (!s) return out.replaceChildren(h('p', { class: 'sub' }, 'Enter your entry and stop.'));
      const qty = t.reversal ? Math.min(1, s.qty) : s.qty, scale = s.qty ? qty / s.qty : 0;
      out.replaceChildren(h('div', { class: 'card' }, h('h3', {}, s.tooSmall ? 'Too wide: skip or use micros' : `${qty} ${t.symbol}`),
        kv([['Risk', money(Math.round(s.risk * scale * 100) / 100)], ['Per contract', money(s.perContract)], ...(s.reward === null ? [] : [['Target pays', money(Math.round(s.reward * scale * 100) / 100), s.belowMin ? 'warn' : 'up'], ['Reward to risk', `${s.rr}R`]])]),
        s.wrongSide ? h('p', { class: 'warn' }, 'The target is on the wrong side of the entry.') : s.belowMin ? h('p', { class: 'warn' }, `Under your ${money(d.rules.minTarget)} minimum target.`) : ''));
    };
    const pay = () => {
      const days = d.days.split(/[\s,;]+/).filter(Boolean).map(Number).filter(Number.isFinite), p = M.payout(days, d.rules);
      if (!days.length) return payOut.replaceChildren(h('p', { class: 'sub' }, 'Type each day’s net since your last payout to see where you stand.'));
      payOut.replaceChildren(h('div', { class: 'card' }, h('h3', {}, p.ok ? `Eligible: request up to ${money(p.request)}` : 'Not eligible yet'),
        kv([['Total', money(p.total)], ['Best day', p.share === null ? money(p.best) : `${money(p.best)} (${p.share}%)`, p.share > d.rules.consistency ? 'warn' : ''], [`Days of ${money(d.rules.dayMin)}+`, `${p.winning} of ${d.rules.daysNeeded}`], ['More profit needed for consistency', money(p.moreForConsistency)],
          ...(p.maxToday === null ? [] : [['Biggest day that keeps you inside', money(p.maxToday)]]), ...(p.ok ? [['You receive', money(p.youGet), 'up']] : [])])));
    };
    body.append(seg(Object.keys(M.POINT).map(k => [k, k]), t.symbol, v => { t.symbol = v; calc(); }),
      h('div', { class: 'two-up' }, field('Entry', input('', v => { t.entry = v; calc(); })), field('Stop', input('', v => { t.stop = v; calc(); }))),
      field('Target', input('', v => { t.target = v; calc(); })),
      h('label', { class: 'check' }, h('input', { type: 'checkbox', onchange: e => { t.reversal = e.target.checked; calc(); } }), h('span', {}, 'Counter-macro reversal: one contract, $150 cap')), out,
      h('h2', { class: 'section' }, 'Payout and consistency'),
      field('Daily results', h('textarea', { placeholder: '320, -180, 410, 260', rows: 2, oninput: e => { d.days = e.target.value; keep(); pay(); } }, d.days)), payOut,
      h('details', { class: 'more-detail' }, h('summary', {}, 'My account rules'), h('div', {}, [['maxRisk', 'Max risk per trade ($)'], ['minTarget', 'Minimum target ($)'], ['maxTrades', 'Trades per day'], ['halt', 'Daily halt ($ lost)'], ['consistency', 'Consistency limit (%)'], ['dayMin', 'Winning day ($)'], ['daysNeeded', 'Winning days needed'], ['payoutMin', 'Smallest payout ($)'], ['payoutMax', 'Largest payout ($)'], ['payoutShare', 'Share of profit you may request (%)'], ['split', 'Your split (%)']]
        .map(([k, label]) => field(label, input(d.rules[k], v => { if (num(v) > 0) { d.rules[k] = num(v); keep(); calc(); pay(); } })))), h('p', { class: 'sub' }, 'Check these against your firm’s current rules. They change.')));
    calc(); pay();
  }

  function log() {
    const d = desk(), st = M.dayState(d.log, today(), d.rules), e = { sym: 'MNQ', pnl: '', checks: {}, note: '' };
    body.append(h('p', { class: st.stop ? 'warn' : 'sub' }, st.stop || `Today: ${st.trades} of ${d.rules.maxTrades} trades, ${money(st.pnl)}.`),
      seg(Object.keys(M.POINT).map(k => [k, k]), e.sym, v => (e.sym = v)),
      h('div', {}, M.LOG_CHECKS.map(([id, label]) => h('label', { class: 'check' }, h('input', { type: 'checkbox', onchange: ev => (e.checks[id] = ev.target.checked) }), h('span', {}, label)))),
      field('Net result ($)', input('', v => (e.pnl = v))), field('One line', input('', v => (e.note = v), 'text')),
      h('button', { class: 'btn primary wide', onclick: () => {
        if (!Number.isFinite(num(e.pnl))) return toast('Enter the result, 0 is fine');
        d.log.push({ date: today(), at: Date.now(), sym: e.sym, pnl: num(e.pnl), checks: e.checks, note: e.note, proc: M.processScore(e.checks) }); keep(); draw(); toast('Logged');
      } }, 'Log it'),
      h('h2', { class: 'section' }, 'Recent'), d.log.length ? h('div', { class: 'list' }, d.log.slice(-15).reverse().map(x => h('div', { class: 'row' }, h('div', { class: 'grow' }, h('div', { class: 'title' }, `Process ${x.proc}`), h('div', { class: 'sub' }, `${x.date} ${x.sym}${x.note ? `: ${x.note}` : ''}`)), h('span', { class: `pct ${x.pnl > 0 ? 'up' : x.pnl < 0 ? 'down' : ''}` }, money(x.pnl))))) : h('p', { class: 'sub' }, 'Nothing logged yet.'),
      d.log.length ? h('button', { class: 'btn small', onclick: () => { if (!confirm('Delete the last log entry?')) return; d.log.pop(); keep(); draw(); } }, 'Delete last entry') : '');
  }
  draw();
}
