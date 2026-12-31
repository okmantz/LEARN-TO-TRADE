// Backtest screens: every valid setup of a strategy from 2019 to 2026, winners and losers, on a full
// history chart. The trades are computed ahead of time by tools/backtest.mjs from the drill rules.
import { h, icon, head, seg, state } from './ui.js';
import * as D from './data.js';
import { wall } from './data.js';
import { Chart } from './chart.js';
import { GUIDES } from './guides.js';
import { summarize, netUsd, netR, isFlat } from './btstats.js';
import { tradeViewer, toneOf } from './tradepage.js';
import { exitName } from './trademarkup.js';
import { GRADES } from './grade.js';
import { markTools, attachMarks, storedDrawings } from './markbar.js';
import { loadSetups } from './setupview.js';

const KEYS = ['dtr', 'm15', 'orb', 'mslsd'], SYMS = ['NQ', 'ES', 'GC'], PAGE = 100;
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const money = v => `${v < 0 ? '-' : '+'}$${Math.round(Math.abs(v)).toLocaleString('en-US')}`;
const inR = v => `${v > 0 ? '+' : ''}${v.toFixed(Math.abs(v) < 10 ? 2 : 1)}R`;
const tone = v => (v > 0 ? 'up' : v < 0 ? 'down' : '');
const nice = d => `${MON[+d.slice(5, 7) - 1]} ${+d.slice(8)}, ${d.slice(0, 4)}`;
const clock = (t, tz) => { const d = new Date((wall(t) - (tz === 'CT' ? 3600 : 0)) * 1000); return `${String(d.getUTCHours()).padStart(2, '0')}:${String(d.getUTCMinutes()).padStart(2, '0')} ${tz}`; };
const RISK = 300; // the fixed dollar risk used to put R into money
const sets = {}; // 'a' = the A+ library, 'all' = every setup the rules marked
const kept = {}; // the year and page you were on, so coming back from a trade does not lose your place
const NOTES = {
  dtr: 'Every time a closed candle held the 0.50 under the DTR rules (a mechanical stand-in for your judgment), at any hour, one position at a time, with the stop to entry at halfway. No trade is removed for a macro reason. Grades count five qualities known at entry: see the DTR rulebook. Every number is the app’s own. The mechanical rules have no proven edge after costs: compare the variants in the test below. Your labels are what test whether your selection adds one.',
  m15: 'Takes setups 02:00 to 10:00 ET and skips NFP Fridays. CPI and FOMC days are not filtered, because the data has no news calendar.',
  orb: 'One trade a day, first 5m close outside the range by 11:00 ET. Contract roll days and early closes are skipped.',
  mslsd: 'New setups 02:00 to 15:00 ET (no Asian session). Target is the nearest untaken 15m swing, paying at least 1:1. The stop goes to entry on the first 5m swing made in your favor, then trails each better one.',
};
const get = async f => { const r = await fetch(`data/backtest/${f}.json`); if (!r.ok) throw new Error('The backtest has not been saved on this device yet. Connect once and it stays.'); return r.json(); };
const rows = j => j.trades.map((row, n) => ({ ...Object.fromEntries(j.cols.map((k, i) => [k, row[i]])), n }));

export function backtestView(root, params) {
  if (!GUIDES[params.key] || !KEYS.includes(params.key)) return overview(root);
  return strategy(root, params.key, params.sym, Math.round(+params.n) || 0);
}

const VERDICT = {
  m15: 'M15 Pro Trend breakeven test',
  mslsd: 'MS-LSD playbook exits test',
  dtr: 'DTR entry, stop and target test',
};
// The pre-registered tests (docs/preregistration.md): pass means average R is not below zero on NQ,
// 2024 onward, at twice the costs. ES and GC are shown but do not decide.
function testCard(key, markets) {
  const arms = markets.NQ;
  if (!arms) return '';
  const passed = arms.filter(a => a.beRule !== 'shipped' || key === 'mslsd').filter(a => a.x2.check.avgR >= 0);
  const cell = x => h('td', { class: tone(x.avgR) }, `${x.avgR > 0 ? '+' : ''}${x.avgR.toFixed(3)}`);
  return h('div', { class: 'card' },
    h('div', { class: 'bt-verdict' }, h('h3', {}, VERDICT[key]), h('span', { class: `bt-chip ${passed.length ? 'up' : 'down'}` }, passed.length ? 'Passed: paper trade only' : key === 'dtr' ? 'No variant passed' : 'Failed: dropped')),
    h('div', { class: 'bt-scroll' }, h('table', { class: 'bt-table bt-test' },
      h('thead', {}, h('tr', {}, ['Rule', '2019–23', '2024–26', 'Trades'].map(x => h('th', {}, x)))),
      h('tbody', {}, SYMS.filter(s => markets[s]).flatMap(s => [h('tr', { class: 'bt-group' }, h('td', { colspan: 4 }, s === 'NQ' ? 'NQ (decides)' : `${s} (shown only)`)), ...markets[s].map(a => h('tr', {}, h('td', {}, a.label), cell(a.x2.design), cell(a.x2.check), h('td', {}, String(a.x2.check.n))))])))),
    h('p', { class: 'sub' }, 'Average R per trade after twice the normal slippage and commission. The rule was written before the run, and NQ 2024 to 2026 decides.'));
}

function overview(root) {
  const body = h('div', {}, h('div', { class: 'loading' }, 'Loading'));
  root.append(head('Backtests', 'Every valid setup from 2019 to 2026, winners and losers, each one drawn on its own chart.', '#/'), body);
  Promise.all([get('summary'), get('summary-tests').catch(() => ({}))]).then(([sum, tests]) => {
    body.replaceChildren(h('div', { class: 'sc-grid' }, KEYS.filter(k => sum[k]).map(k => {
      const { markets } = sum[k];
      return h('a', { class: `card sc-${k}`, href: `#/backtest/${k}` },
        h('h3', {}, GUIDES[k].name),
        h('table', { class: 'bt-table' },
          h('thead', {}, h('tr', {}, ['Market', 'Trades', 'Total', 'Per trade', `At $${RISK} risk`].map(x => h('th', {}, x)))),
          h('tbody', {}, SYMS.filter(s => markets[s]).map(s => { const m = markets[s]; return h('tr', {}, h('td', {}, s), h('td', {}, m.n.toLocaleString('en-US')), h('td', { class: tone(m.r) }, inR(m.r)), h('td', { class: tone(m.avgR) }, `${m.avgR > 0 ? '+' : ''}${m.avgR.toFixed(3)}R`), h('td', { class: tone(m.r) }, money(m.r * RISK))); }))),
        h('p', { class: 'sub bt-go' }, 'See every trade', icon('next', 14)));
    })),
    Object.keys(VERDICT).some(k => tests[k]) ? h('h2', { class: 'section' }, 'Tests run on the rules') : '',
    ...Object.keys(VERDICT).filter(k => tests[k]).map(k => testCard(k, tests[k])),
    h('h2', { class: 'section' }, 'Still unproven'),
    h('ul', { class: 'plain' }, [
      'Your own discretionary versions of these strategies. Only a graded forward log can test them.',
      'ORB outside the years it was looked at. The forward test is there for that.',
      'DTR’s news-based macro, and CPI and FOMC filters. The data has no news calendar.',
    ].map(x => h('li', {}, x))),
    h('a', { class: 'btn wide', href: '#/mark/dtr' }, icon('edit', 16), 'Mark and log your own trades'),
    h('a', { class: 'btn wide', href: '#/mytrades' }, icon('journal', 16), 'My trades and export'),
    h('a', { class: 'btn wide primary', href: '#/forward' }, icon('journal', 16), 'Open the forward tests'));
  }).catch(e => body.replaceChildren(h('p', {}, e.message)));
}

const TABS = [['chart', 'Chart'], ['results', 'Results'], ['list', 'All trades']];

function strategy(root, key, wanted, number) {
  const body = h('div', {}, h('div', { class: 'loading' }, 'Loading seven years of trades'));
  root.append(h('div', { class: `themed sc-${key}` }, head(`${GUIDES[key].name} backtest`, 'Each setup marked up on its chart, winners and losers.', '#/backtest'), body));
  let viewer = null, map = null, dead = false;
  const destroy = () => { dead = true; viewer?.destroy(); map?.destroy(); };
  (async () => {
    const summary = await get('summary'), best = summary[key]?.best || 'NQ';
    const sym = SYMS.includes(wanted) ? wanted : best;
    // ORB is one strict rule set already, so it has no separate A+ list
    const set = key === 'orb' ? 'all' : (sets[key] ||= 'a');
    const lib = key === 'orb' ? null : await loadSetups(key);
    const [all, daily] = await Promise.all([set === 'all' ? get(`${key}-${sym}`).then(j => ({ ...j, list: rows(j) })) : Promise.resolve({ ...lib, list: lib.trades.filter(t => t.sym === sym).map((t, n) => ({ ...t, n })) }), D.loadDaily(sym)]);
    const json = all;
    if (dead) return;
    draw(best, sym, json, daily, set, lib);
  })().catch(e => { console.error(e); body.replaceChildren(h('p', {}, e.message)); });

  function setBar(set, lib, sym) {
    if (!lib) return '';
    const pick = seg([['a', key === 'mslsd' ? 'Textbook setups' : 'A+ setups'], ['all', 'Every setup']], set, v => { sets[key] = v; if (number) location.hash = `#/backtest/${key}/${sym}`; else dispatchEvent(new HashChangeEvent('hashchange')); });
    if (set === 'all') return h('div', {}, pick);
    const part = (from, to, list) => { const s = list.filter(t => t.day >= from && t.day < to); return { n: s.length, avg: s.length ? s.reduce((a, t) => a + netR(t, t.sym, 'mini'), 0) / s.length : 0 }; };
    const row = (label, list) => h('tr', {}, h('td', {}, label), ...[part('2019', '2024', list), part('2024', '2028', list)].map(p => h('td', { class: tone(p.avg) }, p.n ? `${p.avg > 0 ? '+' : ''}${p.avg.toFixed(3)}R (${p.n})` : 'none')));
    return h('div', {}, pick, h('div', { class: 'card' },
      h('h3', {}, lib.title), h('p', { class: 'sub' }, 'Average per trade after costs, with the number of trades.'),
      h('ul', { class: 'plain' }, lib.rules.map(r => h('li', {}, r))),
      h('p', { class: 'sub' }, lib.exit),
      h('div', { class: 'bt-scroll' }, h('table', { class: 'bt-table' },
        h('thead', {}, h('tr', {}, ['Per trade', '2019–23', '2024–26'].map(x => h('th', {}, x)))),
        h('tbody', {}, row(sym, lib.trades.filter(t => t.sym === sym)), row('All three markets', lib.trades)))),
      h('p', { class: 'sub' }, { dtr: 'Slightly positive since 2024, but too thin to tell apart from luck. The filters were chosen with 2024–26 partly in view, so only a forward log can confirm them.',
        m15: 'Positive on 2019–23, about breakeven since 2024. Better than every setup, but no proven edge. Your own selection is what has to add it.',
        mslsd: 'Positive on 2019–23 and losing since 2024. No filter tried made MS-LSD profitable on recent data. Use these to learn the shape, not to trade money.' }[key])));
  }

  function draw(best, sym, json, daily, set, lib) {
    const at = kept[key + sym + set] ||= { year: 'all', page: 0, size: 'mini', tab: 'chart', n: null };
    let { size, year, page, tab } = at;
    const all = json.list, graded = () => (key !== 'dtr' || !at.grade || at.grade === 'all' ? all : all.filter(t => t.meta?.grade === at.grade));
    const trades = all, dec = sym === 'GC' ? 1 : 2, tz = state.settings.tz;
    if (number) { tab = 'chart'; at.n = Math.min(trades.length, number) - 1; }
    const dayIdx = daily.index, bars = daily.days.map(d => ({ t: d.t, o: d.o, h: d.h, l: d.l, c: d.c, v: d.v }));
    const usd = t => netUsd(t, sym, size), when = t => `${nice(t.day)} ${clock(t.t + 60, tz)}`;
    const viewerHost = h('div'), mapWrap = h('div'), top = h('div'), eq = h('div'), yearsBox = h('div'), listBox = h('div');
    const fullEl = h('div', { class: 'chart bt-full' }), mapTools = h('div');
    let current = at.n ?? trades.length - 1;

    const marks = () => graded().filter(t => dayIdx.has(t.day)).map(t => ({ t, i: dayIdx.get(t.day), price: t.entry, sl: t.sl, tp: t.tp, long: t.side > 0, usd: usd(t), tone: toneOf(t, sym) }));
    function paintMap() {
      if (!map) return;
      const list = marks();
      map.overlays = [{ kind: 'trades', list, money, selected: list.find(x => x.t.n === current) }];
      map.draw();
    }
    const open = t => { show('chart'); viewer.go(t.n); viewerHost.scrollIntoView({ block: 'start' }); };
    function totals() {
      const s = summarize(graded(), sym, size), spec = D.SYMBOLS[sym][size], fees = graded().length * 2 * spec.fee;
      const stat = (k, v, cls = '') => h('div', {}, h('span', {}, k), h('strong', { class: cls }, v));
      top.replaceChildren(h('div', { class: 'card' },
        h('div', { class: 'sub' }, `Total profit and loss, 1 ${spec.code} contract, ${nice(json.from)} to ${nice(json.to)}`),
        h('div', { class: `bt-total ${tone(s.usd)}` }, money(s.usd)),
        h('div', { class: 'bt-stats' }, stat('Total R', inR(s.r), tone(s.r)), stat('Average per trade', inR(s.avgR), tone(s.avgR)), stat('Trades', s.n.toLocaleString('en-US')),
          stat('Winners', `${s.win}%`), stat('Won/lost/even', `${s.wins}/${s.losses}/${s.be}`), stat('Profit factor', s.pf === null ? 'n/a' : s.pf.toFixed(2)),
          stat('Deepest drawdown', money(-s.dd), 'down'), stat('Longest losing run', String(s.worstRun)), stat('Commissions paid', `$${Math.round(fees).toLocaleString('en-US')}`))));
      equity(s);
      yearsBox.replaceChildren(h('div', { class: 'card bt-scroll' }, h('table', { class: 'bt-table' },
        h('thead', {}, h('tr', {}, ['Year', 'Trades', 'Winners', 'R', 'P&L'].map(x => h('th', {}, x)))),
        h('tbody', {}, Object.entries(s.years).map(([y, v]) => h('tr', {}, h('td', {}, y), h('td', {}, String(v.n)), h('td', {}, `${Math.round(100 * v.wins / v.n)}%`), h('td', { class: tone(v.r) }, inR(v.r)), h('td', { class: tone(v.usd) }, money(v.usd))))))));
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
      const shown = graded().filter(t => (year === 'all' || t.day.startsWith(year)) && (!at.winners || netUsd(t, sym, 'mini') > 0)).reverse(), pages = Math.max(1, Math.ceil(shown.length / PAGE));
      page = Math.min(page, pages - 1);
      Object.assign(at, { year, page, size });
      const chips = h('div', { class: 'chips' }, ['all', ...new Set(trades.map(t => t.day.slice(0, 4)))].map(y => h('button', { class: y === year ? 'on' : '', onclick: () => { year = y; page = 0; list(); } }, y === 'all' ? 'All years' : y)));
      const flip = (d, label) => h('button', { class: 'btn small', disabled: page + d < 0 || page + d >= pages, onclick: () => { page += d; list(); listBox.scrollIntoView(); } }, label);
      const winners = h('div', { class: 'chips' }, [[false, 'Every result'], [true, 'Winners only']].map(([v, label]) => h('button', { class: !!at.winners === v ? 'on' : '', onclick: () => { at.winners = v; page = 0; list(); } }, label)));
      listBox.replaceChildren(chips, winners,
        at.winners ? h('p', { class: 'sub' }, 'Winners are picked after the result, so this list is all winners by construction. Use it to study, not to judge the rules.') : '',
        h('p', { class: 'sub' }, `${shown.length.toLocaleString('en-US')} trades, newest first. Tap one to see it marked up on the chart.`),
        h('div', { class: 'list' }, shown.slice(page * PAGE, (page + 1) * PAGE).map(t => h('button', { class: `row bt-row${t.n === current ? ' on' : ''}`, onclick: () => open(t) },
          h('div', { class: 'grow' }, h('div', { class: 'title' }, `${t.side > 0 ? 'Long' : 'Short'} · ${when(t)}`), h('div', { class: 'sub' }, `${t.entry.toFixed(dec)} to ${t.exit.toFixed(dec)} · ${exitName(t)}`)),
          h('div', { class: `bt-pnl ${tone(usd(t))}` }, money(usd(t)), h('div', { class: 'sub' }, inR(netR(t, sym, size))))))),
        pages > 1 ? h('div', { class: 'actions' }, flip(-1, 'Newer'), h('span', { class: 'sub' }, `Page ${page + 1} of ${pages}`), flip(1, 'Older')) : '');
    }

    const panes = {
      chart: h('div', {}, viewerHost, mapWrap),
      results: h('div', {}, top, eq, h('h2', { class: 'section' }, 'Year by year'), yearsBox,
        h('h2', { class: 'section' }, 'How to read this'),
        h('ul', { class: 'plain' }, [NOTES[key],
          key === 'dtr' ? 'Stop fills lose 1 tick to slippage, targets fill on touch, and if one candle reaches both stop and target the stop counts. One position at a time, out by 16:00 ET.' : 'Entry is at the close of the first candle where every rule passes. Market and stop fills lose 1 tick to slippage, targets fill on touch, and if one candle reaches both stop and target the stop counts. If the candle that moves the stop to entry also closes back through it, the trade is out at entry. One position at a time, out by 16:00 ET or after 8 hours, whichever comes first.',
          'Trade drills keep valid moments win or lose, but they are still selected examples. This page keeps every setup, so its win rate is the one to believe.',
          'These are fixed rules run over past, unadjusted data. It is not your live trading and not a promise about the future.'].map(x => h('li', {}, x)))),
      list: listBox,
    };
    const tabHost = h('div'), pane = h('div');
    function show(name) {
      tab = at.tab = name;
      tabHost.replaceChildren(seg(TABS, tab, show));
      pane.replaceChildren(panes[tab]);
      if (tab === 'chart') requestAnimationFrame(() => { viewer?.redraw(); map?.resize(); });
      if (tab === 'list') list();
    }

    const gradeBar = h('div');
    function paintGrades() {
      if (key !== 'dtr') return;
      gradeBar.replaceChildren(h('div', { class: 'chips' }, ['all', ...GRADES].map(g => h('button', { class: (at.grade || 'all') === g ? 'on' : '', onclick: () => {
        at.grade = g; page = 0; paintGrades(); totals(); paintMap(); viewer?.setGrade(g); if (tab === 'list') list();
      } }, g === 'all' ? 'All grades' : `${g} (${all.filter(t => t.meta?.grade === g).length})`))),
        h('p', { class: 'sub' }, h('a', { href: '#/library/dtr-rulebook' }, 'What the grades mean'), ' · ', h('a', { href: `data/backtest/dtr-zones-${sym}.csv`, download: `dtr-zones-${sym}.csv` }, 'Download every M30 zone (CSV)')));
    }
    paintGrades();

    body.replaceChildren(
      h('a', { class: 'btn wide primary', href: `#/mark/${key}/${sym}` }, icon('edit', 16), 'Mark and log your own trades'),
      h('div', { class: 'bt-pick' },
        seg(SYMS.map(s => [s, s === best ? `${s} (best)` : s]), sym, v => (location.hash = `#/backtest/${key}/${v}`)),
        seg([['mini', `1 ${D.SYMBOLS[sym].mini.code}`], ['micro', `1 ${D.SYMBOLS[sym].micro.code}`]], size, v => { size = at.size = v; totals(); paintMap(); viewer.setSize(v); if (tab === 'list') list(); })),
      setBar(set, lib, sym), gradeBar, tabHost, pane);
    totals(); show(tab);
    if (!trades.length) return viewerHost.replaceChildren(h('p', {}, 'No trades.'));

    viewer = tradeViewer(viewerHost, { key, sym, trades, n: Math.min(current, trades.length - 1), size, onChange: k => {
      current = at.n = k; paintMap();
      // the address follows the trade, so it can be shared or reloaded without rebuilding the page
      history.replaceState(null, '', `#/backtest/${key}/${sym}/${k + 1}`);
    } });
    if (key === 'dtr' && at.grade) viewer.setGrade(at.grade);

    mapWrap.replaceChildren(h('h2', { class: 'section' }, 'Full history'),
      h('p', { class: 'sub' }, 'Daily candles with every trade. Tap one to open it above. Zoom in to see each position and the day’s result.'),
      fullEl, mapTools,
      h('div', { class: 'actions' }, h('button', { class: 'btn small', onclick: () => map.fitAll() }, 'Fit all years'),
        h('button', { class: 'btn small', onclick: () => { map.manual = null; map.bw = 18; map.offset = (dayIdx.get(trades[current].day) ?? bars.length - 1) - (bars.length - 1) + 6; map.clampView(); map.draw(); } }, 'Zoom to this trade')));
    map = new Chart(fullEl, { decimals: dec, tz, minBw: .08, drawings: storedDrawings(sym), scrollPage: true, axisFmt: (t, bw) => { const d = new Date((t + 43200) * 1000); return bw < 4 ? `${MON[d.getUTCMonth()]} ’${String(d.getUTCFullYear()).slice(2)}` : `${MON[d.getUTCMonth()]} ${d.getUTCDate()}`; } });
    map.tfSec = 86400; map.bars = bars;
    attachMarks(map, key);
    mapTools.replaceChildren(markTools(map, () => ({ key, sym, m1: [], blind: false })));
    map.onTap = ({ i, price }) => {
      const reach = Math.max(1, Math.round(7 / map.bw));
      const near = trades.filter(t => Math.abs((dayIdx.get(t.day) ?? -1e9) - i) <= reach);
      near.sort((a, b) => Math.hypot((dayIdx.get(a.day) - i) * map.bw, map.y(a.entry) - map.y(price)) - Math.hypot((dayIdx.get(b.day) - i) * map.bw, map.y(b.entry) - map.y(price)));
      if (near[0]) open(near[0]);
    };
    paintMap();
    requestAnimationFrame(() => map?.fitAll());
  }
  return destroy;
}
