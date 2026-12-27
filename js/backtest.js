// Backtest screens: every valid setup of a strategy from 2019 to 2026, winners and losers, on a full
// history chart. The trades are computed ahead of time by tools/backtest.mjs from the drill rules.
import { h, icon, head, seg, state } from './ui.js';
import * as D from './data.js';
import { wall } from './data.js';
import { Chart } from './chart.js';
import { GUIDES } from './guides.js';
import { summarize, netUsd, netR, isFlat } from './btstats.js';

const KEYS = ['dtr', 'm15', 'orb', 'mslsd'], SYMS = ['NQ', 'ES', 'GC'], PAGE = 100;
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const money = v => `${v < 0 ? '-' : '+'}$${Math.round(Math.abs(v)).toLocaleString('en-US')}`;
const inR = v => `${v > 0 ? '+' : ''}${v.toFixed(Math.abs(v) < 10 ? 2 : 1)}R`;
const tone = v => (v > 0 ? 'up' : v < 0 ? 'down' : '');
const nice = d => `${MON[+d.slice(5, 7) - 1]} ${+d.slice(8)}, ${d.slice(0, 4)}`;
const clock = (t, tz) => { const d = new Date((wall(t) - (tz === 'CT' ? 3600 : 0)) * 1000); return `${String(d.getUTCHours()).padStart(2, '0')}:${String(d.getUTCMinutes()).padStart(2, '0')} ${tz}`; };
const EXIT = { target: 'Target', stop: 'Stop', breakeven: 'Breakeven stop', time: 'Time exit' };
const NOTES = {
  dtr: 'DTR’s macro is a news judgment that price data cannot supply. This test uses H4 direction in its place, so it is not a test of your macro reads. New setups 02:00 to 15:00 ET.',
  m15: 'Takes setups 02:00 to 10:00 ET and skips NFP Fridays. CPI and FOMC days are not filtered, because the data has no news calendar.',
  orb: 'One trade a day, first 5m close outside the range by 11:00 ET. Contract roll days and early closes are skipped.',
  mslsd: 'New setups 02:00 to 15:00 ET (no Asian session). The app’s written-rule reading is used where the playbook sets no number.',
};
const get = async f => { const r = await fetch(`data/backtest/${f}.json`); if (!r.ok) throw new Error('The backtest has not been saved on this device yet. Connect once and it stays.'); return r.json(); };
const rows = j => j.trades.map((row, n) => ({ ...Object.fromEntries(j.cols.map((k, i) => [k, row[i]])), n }));

export function backtestView(root, params) {
  if (!GUIDES[params.key] || !KEYS.includes(params.key)) return overview(root);
  return strategy(root, params.key, params.sym);
}

function overview(root) {
  const body = h('div', {}, h('div', { class: 'loading' }, 'Loading'));
  root.append(head('Backtests', 'Every valid setup from 2019 to 2026, on each strategy’s best market. One mini contract, after costs.', '#/'), body);
  get('summary').then(sum => {
    body.replaceChildren(...KEYS.filter(k => sum[k]).map(k => {
      const { best, markets } = sum[k], s = markets[best];
      return h('a', { class: `card sc-${k}`, href: `#/backtest/${k}` },
        h('h3', {}, `${GUIDES[k].name} on ${best}`), h('div', { class: `bt-total ${tone(s.usd)}` }, money(s.usd)),
        h('p', { class: 'sub' }, `${inR(s.r)} over ${s.n.toLocaleString('en-US')} trades, ${s.win}% winners`),
        h('p', { class: 'sub' }, SYMS.filter(x => x !== best && markets[x]).map(x => `${x} ${money(markets[x].usd)} (${inR(markets[x].r)})`).join(' · ')));
    }), h('p', { class: 'sub' }, 'Best market means the highest total R. It was picked after seeing all three, so treat it as the flattering case.'));
  }).catch(e => body.replaceChildren(h('p', {}, e.message)));
}

function strategy(root, key, wanted) {
  const body = h('div', {}, h('div', { class: 'loading' }, 'Loading seven years of trades'));
  root.append(h('div', { class: `themed sc-${key}` }, head(`${GUIDES[key].name} backtest`, 'Every setup the app’s rules marked valid, winners and losers.', '#/backtest'), body));
  let full = null, one = null, dead = false, ask = 0;
  const destroy = () => { dead = true; full?.destroy(); one?.destroy(); };
  (async () => {
    const summary = await get('summary'), best = summary[key]?.best || 'NQ';
    const sym = SYMS.includes(wanted) ? wanted : best;
    const [json, daily] = await Promise.all([get(`${key}-${sym}`), D.loadDaily(sym)]);
    if (dead) return;
    draw(best, sym, json, daily);
  })().catch(e => { console.error(e); body.replaceChildren(h('p', {}, e.message)); });

  function draw(best, sym, json, daily) {
    let size = 'mini', year = 'all', page = 0, sel = null, tf = key === 'orb' ? 5 : key === 'dtr' ? 3 : 1;
    const trades = rows(json), dec = sym === 'GC' ? 1 : 2, tz = state.settings.tz;
    const dayIdx = daily.index, bars = daily.days.map(d => ({ t: d.t, o: d.o, h: d.h, l: d.l, c: d.c, v: d.v }));
    const usd = t => netUsd(t, sym, size), when = t => `${nice(t.day)} ${clock(t.t + 60, tz)}`;
    const top = h('div'), eq = h('div'), yearsBox = h('div'), listBox = h('div'), detail = h('div');
    const fullEl = h('div', { class: 'chart bt-full' });

    const marks = () => trades.filter(t => dayIdx.has(t.day)).map(t => ({ t, i: dayIdx.get(t.day), price: t.entry, long: t.side > 0, usd: usd(t), tone: isFlat(t) ? 'flat' : usd(t) > 0 ? 'up' : 'down' }));
    function paintMarks() {
      const list = marks();
      full.overlays = [{ kind: 'trades', list, money, selected: sel && list.find(m => m.t === sel) }];
      full.draw();
    }
    function totals() {
      const s = summarize(trades, sym, size), spec = D.SYMBOLS[sym][size], fees = trades.length * 2 * spec.fee;
      const stat = (k, v, cls = '') => h('div', {}, h('span', {}, k), h('strong', { class: cls }, v));
      top.replaceChildren(h('div', { class: 'card' },
        h('div', { class: 'sub' }, `Total profit and loss, 1 ${spec.code} contract, ${nice(json.from)} to ${nice(json.to)}`),
        h('div', { class: `bt-total ${tone(s.usd)}` }, money(s.usd)),
        h('div', { class: 'bt-stats' }, stat('Total R', inR(s.r), tone(s.r)), stat('Average per trade', inR(s.avgR), tone(s.avgR)), stat('Trades', s.n.toLocaleString('en-US')),
          stat('Winners', `${s.win}%`), stat('Won/lost/even', `${s.wins}/${s.losses}/${s.be}`), stat('Profit factor', s.pf === null ? 'n/a' : s.pf.toFixed(2)),
          stat('Deepest drawdown', money(-s.dd), 'down'), stat('Longest losing run', String(s.worstRun)), stat('Commissions paid', `$${Math.round(fees).toLocaleString('en-US')}`))));
      equity(s);
      const years = Object.entries(s.years);
      yearsBox.replaceChildren(h('div', { class: 'card bt-scroll' }, h('table', { class: 'bt-table' },
        h('thead', {}, h('tr', {}, ['Year', 'Trades', 'Winners', 'R', 'P&L'].map(x => h('th', {}, x)))),
        h('tbody', {}, years.map(([y, v]) => h('tr', {}, h('td', {}, y), h('td', {}, String(v.n)), h('td', {}, `${Math.round(100 * v.wins / v.n)}%`), h('td', { class: tone(v.r) }, inR(v.r)), h('td', { class: tone(v.usd) }, money(v.usd))))))));
    }
    function equity(s) {
      if (!s.n) return eq.replaceChildren();
      const W = 700, H = 130, t0 = Date.parse(json.from), t1 = Date.parse(json.to);
      const vals = s.curve.map(p => p.usd), lo = Math.min(0, ...vals), hi = Math.max(0, ...vals), span = hi - lo || 1;
      const X = d => ((Date.parse(d) - t0) / (t1 - t0 || 1)) * W, Y = v => 8 + (hi - v) / span * (H - 16);
      const path = 'M0 ' + Y(0) + s.curve.map(p => `L${X(p.day).toFixed(1)} ${Y(p.usd).toFixed(1)}`).join('');
      eq.replaceChildren(h('div', { html: `<svg class="bt-equity" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" role="img" aria-label="Running total from ${money(0)} to ${money(s.usd)}">
        <line x1="0" x2="${W}" y1="${Y(0)}" y2="${Y(0)}" stroke="var(--muted)" stroke-dasharray="4 4" vector-effect="non-scaling-stroke"/>
        <path d="${path}" fill="none" stroke="var(${s.usd >= 0 ? '--up' : '--down'})" stroke-width="1.6" vector-effect="non-scaling-stroke"/></svg>` }),
        h('p', { class: 'sub' }, `Running total, trade by trade. High ${money(hi)}, low ${money(lo)}, finish ${money(s.usd)}.`));
    }
    function list() {
      const shown = trades.filter(t => year === 'all' || t.day.startsWith(year)).reverse(), pages = Math.max(1, Math.ceil(shown.length / PAGE));
      page = Math.min(page, pages - 1);
      const chips = h('div', { class: 'chips' }, ['all', ...new Set(trades.map(t => t.day.slice(0, 4)))].map(y => h('button', { class: y === year ? 'on' : '', onclick: () => { year = y; page = 0; list(); } }, y === 'all' ? 'All years' : y)));
      const flip = (d, label) => h('button', { class: 'btn small', disabled: page + d < 0 || page + d >= pages, onclick: () => { page += d; list(); listBox.scrollIntoView(); } }, label);
      listBox.replaceChildren(chips,
        h('p', { class: 'sub' }, `${shown.length.toLocaleString('en-US')} trades, newest first. Tap one to see it on the chart.`),
        h('div', { class: 'list' }, shown.slice(page * PAGE, (page + 1) * PAGE).map(t => h('button', { class: `row bt-row${t === sel ? ' on' : ''}`, onclick: () => select(t, true) },
          h('div', { class: 'grow' }, h('div', { class: 'title' }, `${t.side > 0 ? 'Long' : 'Short'} · ${when(t)}`), h('div', { class: 'sub' }, `${t.entry.toFixed(dec)} to ${t.exit.toFixed(dec)} · ${EXIT[t.result] || t.result}`)),
          h('div', { class: `bt-pnl ${tone(usd(t))}` }, money(usd(t)), h('div', { class: 'sub' }, inR(netR(t, sym, size))))))),
        pages > 1 ? h('div', { class: 'actions' }, flip(-1, 'Newer'), h('span', { class: 'sub' }, `Page ${page + 1} of ${pages}`), flip(1, 'Older')) : '');
    }
    async function trade() {
      const t = sel, mine = ++ask;
      one?.destroy(); one = null;
      if (!t) return detail.replaceChildren(h('p', { class: 'sub' }, 'Tap a marker on the chart above, or a row below, to open that trade candle by candle.'));
      const el = h('div', { class: 'chart bt-one' }), u = usd(t);
      const step = (d, label) => h('button', { class: 'btn small', disabled: !trades[t.n + d], onclick: () => select(trades[t.n + d]) }, label);
      detail.replaceChildren(h('div', { class: `banner ${u >= 0 ? 'up' : 'down'}` }, h('strong', {}, `${money(u)} (${inR(netR(t, sym, size))})`), h('span', {}, ` ${t.side > 0 ? 'Long' : 'Short'}, ${when(t)}`)),
        h('p', { class: 'sub' }, `Entry ${t.entry.toFixed(dec)} · stop ${t.sl.toFixed(dec)} · target ${t.tp.toFixed(dec)} · out ${t.exit.toFixed(dec)} (${EXIT[t.result] || t.result})${t.partial ? ' · half taken at the halfway point, so dollars are the average per contract' : ''}`),
        seg([[1, '1m'], [3, '3m'], [5, '5m'], [15, '15m']], tf, v => { tf = v; trade(); }), el,
        h('div', { class: 'actions' }, step(-1, 'Previous trade'), step(1, 'Next trade')));
      const m1 = await D.loadWindow(sym, t.day, 1);
      if (dead || mine !== ask) return;
      const all = D.aggregate(m1, tf), find = x => { let lo = 0, hi = all.length - 1; while (lo < hi) { const m = (lo + hi + 1) >> 1; if (all[m].t <= x) lo = m; else hi = m - 1; } return lo; };
      const a = find(t.t), z = find(t.tExit), from = Math.max(0, a - 90), view = all.slice(from, z + 40);
      one = new Chart(el, { decimals: dec, tz });
      one.tfSec = tf * 60; one.bars = view;
      one.lines = [{ key: 'entry', from: a - from, price: t.entry, color: '#7d8799', label: 'Entry', fit: true }, { key: 'sl', price: t.sl, color: '#d65a68', label: 'Stop', fit: true, dash: true }, { key: 'tp', price: t.tp, color: '#2aa57c', label: 'Target', fit: true, dash: true }];
      one.overlays = [{ kind: 'focus', i: a - from, label: 'In' }, { kind: 'focus', i: z - from, label: `Out ${money(u)}` }];
      one.bw = Math.max(2.5, Math.min(12, one.pw / (Math.min(view.length, (z - a) + 110) + 4))); one.offset = Math.max(2, view.length - 1 - (z - from) - 25); one.draw();
    }
    function select(t, scroll) {
      sel = t; paintMarks(); trade(); list();
      if (scroll) detail.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }

    body.replaceChildren(
      seg(SYMS.map(s => [s, s === best ? `${s} (best)` : s]), sym, v => (location.hash = `#/backtest/${key}/${v}`)),
      seg([['mini', `1 ${D.SYMBOLS[sym].mini.code}`], ['micro', `1 ${D.SYMBOLS[sym].micro.code}`]], size, v => { size = v; totals(); paintMarks(); trade(); list(); }),
      top, eq,
      h('h2', { class: 'section' }, 'Every setup on the chart'),
      h('p', { class: 'sub' }, 'Daily candles. Up triangles are longs, down triangles are shorts; green made money, red lost, gray got out at breakeven. Pinch or scroll to zoom in and each day’s profit and loss appears.'),
      fullEl,
      h('div', { class: 'actions' }, h('button', { class: 'btn small', onclick: () => full.fitAll() }, 'Full history'), h('button', { class: 'btn small', onclick: () => { full.manual = null; full.bw = 16; full.offset = 2; full.draw(); } }, 'Zoom to recent')),
      h('h2', { class: 'section' }, 'One trade'), detail,
      h('h2', { class: 'section' }, 'Year by year'), yearsBox,
      h('h2', { class: 'section' }, 'All trades'), listBox,
      h('h2', { class: 'section' }, 'How to read this'),
      h('ul', { class: 'plain' }, [NOTES[key],
        'Entry is at the close of the first candle where every rule passes. Market and stop fills lose 1 tick to slippage, targets fill on touch, and if one candle reaches both stop and target the stop counts. One position at a time, out by 16:00 ET.',
        'Trade drills only keep moments that went on to win. This page keeps everything, so its win rate is the one to believe.',
        'These are fixed rules run over past, unadjusted data. It is not your live trading and not a promise about the future.'].map(x => h('li', {}, x))));

    full = new Chart(fullEl, { decimals: dec, tz, minBw: .08, axisFmt: (t, bw) => { const d = new Date((t + 43200) * 1000); return bw < 4 ? `${MON[d.getUTCMonth()]} ’${String(d.getUTCFullYear()).slice(2)}` : `${MON[d.getUTCMonth()]} ${d.getUTCDate()}`; } });
    full.tfSec = 86400; full.bars = bars;
    full.onTap = ({ i, price }) => {
      const reach = Math.max(1, Math.round(7 / full.bw));
      const near = trades.filter(t => Math.abs((dayIdx.get(t.day) ?? -1e9) - i) <= reach);
      near.sort((a, b) => Math.hypot((dayIdx.get(a.day) - i) * full.bw, full.y(a.entry) - full.y(price)) - Math.hypot((dayIdx.get(b.day) - i) * full.bw, full.y(b.entry) - full.y(price)));
      if (near[0]) select(near[0], true);
    };
    totals(); paintMarks(); trade(); list();
    requestAnimationFrame(() => full?.fitAll());
  }
  return destroy;
}
