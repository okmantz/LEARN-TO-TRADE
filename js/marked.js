// Your own marked trades: built from a drawn Long or Short, played out on 1-minute candles, compared
// with what the app's rules did at the same moment, and exported with the candles around each one.
import { h, icon, head, state, save, toast, today } from './ui.js';
import * as D from './data.js';
import { atr } from './engine.js';
import { simulate } from './outcome.js';
import { zoneHistory, bigCandle, createDTR, RULES } from './dtr.js';
import { gradeOf, GRADES } from './grade.js';
import { GUIDES } from './guides.js';

const et = t => new Date(D.wall(t) * 1000).toISOString().slice(0, 16).replace('T', ' ');
const RESULT = { target: 'target hit', stop: 'stopped', breakeven: 'out at entry', time: 'closed at the time limit', unfilled: 'never filled', open: 'still open' };
const r2 = x => Math.round(x * 100) / 100;
const last = (bars, t) => { let lo = 0, hi = bars.length - 1, out = -1; while (lo <= hi) { const m = (lo + hi) >> 1; if (bars[m].t <= t) { out = m; lo = m + 1; } else hi = m - 1; } return out; };
export const describe = r => `${r.side === 'long' ? 'Long' : 'Short'} ${r.sym}: entry ${r.entry}, stop ${r.sl}, target ${r.tp} (${r.rr}R). Stop is ${r.risk} points.`;

// which M30 candle a drawn zone is, and how it measures against the app's size rules
function zoneFacts(zone, m1) {
  const bars = D.aggregate(m1, 30), a = atr(bars);
  const top = Math.max(...zone.pts.map(p => p.p)), bot = Math.min(...zone.pts.map(p => p.p));
  const at = last(bars, zone.pts[0].t);
  if (at < 1) return null;
  let k = at, best = Infinity;
  for (let i = Math.max(1, at - 12); i <= Math.min(bars.length - 1, at + 12); i++) {
    const b = bars[i], miss = Math.abs(Math.max(b.o, b.c) - top) + Math.abs(Math.min(b.o, b.c) - bot) + Math.abs(i - at) * .01;
    if (miss < best) { best = miss; k = i; }
  }
  const b = bars[k], prev = bars.slice(Math.max(0, k - 200), k), usual = prev.reduce((s, x) => s + Math.abs(x.c - x.o), 0) / (prev.length || 1), body = Math.abs(b.c - b.o);
  return { t: b.t, o: b.o, c: b.c, mid: r2((b.o + b.c) / 2), side: b.c > b.o ? 'long' : 'short', bodyAtr: r2(body / a[k - 1]), bodyUsual: r2(body / usual), bodyShare: r2(body / (b.h - b.l || 1)),
    passes: bigCandle(RULES, b, k, usual) };
}

export function buildRecord(pos, drawings, { key, sym, m1, blind = false }) {
  const [e, s, g] = pos.pts, tick = D.SYMBOLS[sym].tick, snap = p => r2(Math.round(p / tick) * tick);
  const side = pos.type, dir = side === 'long' ? 1 : -1, entry = snap(e.p), sl = snap(s.p), tp = snap(g.p), risk = r2((entry - sl) * dir);
  if (!(risk > 0) || !((tp - entry) * dir > 0)) return null;
  // the marks that belong to this trade: the closest zone and fib drawn within five weeks before it
  const near = type => drawings.filter(d => d.type === type && e.t - d.pts[0].t < 35 * 86400 && d.pts[0].t - e.t < 86400)
    .sort((x, y) => Math.abs((x.pts[0].p + x.pts.at(-1).p) / 2 - entry) - Math.abs((y.pts[0].p + y.pts.at(-1).p) / 2 - entry) || y.pts[0].t - x.pts[0].t)[0];
  const zd = near('zone') || near('rect'), fd = near('fib');
  const rec = { id: `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`, strategy: key, sym, side, t: Math.round(e.t), entry, sl, tp, risk, rr: r2((tp - entry) * dir / risk), blind,
    zone: zd ? zoneFacts(zd, m1) : null, fib: fd ? { from: { t: fd.pts[0].t, p: fd.pts[0].p }, to: { t: fd.pts.at(-1).t, p: fd.pts.at(-1).p }, half: r2((fd.pts[0].p + fd.pts.at(-1).p) / 2) } : null,
    drawings: drawings.filter(d => d === pos || d === zd || d === fd || ['hline', 'ray', 'trend'].includes(d.type) && Math.abs(d.pts[0].t - e.t) < 5 * 86400).map(d => ({ type: d.type, pts: d.pts.map(p => ({ t: Math.round(p.t), p: r2(p.p) })) })),
    grade: '', notes: '', checks: [] };
  if (key === 'dtr') {
    const z = rec.zone;
    if (!z) rec.checks.push('No zone drawn. Mark the M30 candle with the Zone tool so the app can learn which candle you used.');
    else {
      rec.checks.push(`Your zone candle (${et(z.t)} ET): body is ${z.bodyUsual}x the usual body, ${Math.round(z.bodyShare * 100)}% of its range. ${z.passes ? 'It passes the app size rules.' : 'The app size rules would not have marked it.'}`);
      if (z.side !== side) rec.checks.push(`The zone candle points ${z.side}, the trade is ${side}. The rulebook only trades the candle’s side.`);
    }
    if (rec.fib && Math.abs(rec.fib.half - entry) > risk * .25) rec.checks.push(`Your entry is not at the 0.50 of your fib (${rec.fib.half}).`);
    if (rec.rr < RULES.targetR) rec.checks.push(`The target pays ${rec.rr}R. The app’s rules use ${RULES.targetR}R.`);
    const earlier = state.marked.filter(x => x.strategy === 'dtr' && x.sym === sym && z && x.zone?.t === z.t && x.t < rec.t).length;
    const M = createDTR(tick);
    for (const b of m1) { if (b.t >= rec.t) break; M.push(b); }
    const facts = { use: earlier, ageH: z ? (rec.t - z.t) / 3600 : 999, bodyUsual: z ? z.bodyUsual : 0, roomR: M.roomR(dir, entry, risk) };
    const g2 = gradeOf(facts, D.etMin(rec.t));
    rec.grade = z ? g2.grade : ''; rec.traits = g2.met;
    if (z) rec.checks.push(`Suggested grade ${g2.grade}: ${g2.met.length} of 5 (${g2.met.join(', ') || 'none'}).`);
  }
  return rec;
}

// A limit at your entry, placed as your entry candle opens. DTR moves the stop to entry at halfway.
export function outcome(rec, m1) {
  const cur = last(m1, rec.t - 1);
  if (cur < 0 || cur >= m1.length - 1) return { result: 'open', r: 0 };
  const x = simulate(m1, cur, { side: rec.side, entry: rec.entry, sl: rec.sl, tp: rec.tp, resting: true }, { tick: D.SYMBOLS[rec.sym].tick, minute: D.etMin, fillBars: 1380, maxBars: 2760, breakeven: rec.strategy === 'dtr', manage: rec.strategy === 'dtr' ? 'dtr' : null });
  return { result: x.result, r: x.r, mfe: x.mfe, mae: x.mae, exit: x.exit, tExit: m1[x.end].t, tFill: x.entry === null ? null : m1[x.at].t };
}

async function engineView(rec, m1) {
  let json;
  try { const r = await fetch(`data/backtest/${rec.strategy}-${rec.sym}.json`); if (!r.ok) throw 0; json = await r.json(); } catch { return { took: null, note: 'The app backtest is not saved on this device.' }; }
  const col = Object.fromEntries(json.cols.map((k, i) => [k, i])), dir = rec.side === 'long' ? 1 : -1;
  const n = json.trades.findIndex(t => t[col.side] === dir && Math.abs(t[col.t] - rec.t) < 3 * 3600 && Math.abs(t[col.entry] - rec.entry) < Math.max(rec.risk, t[col.risk]));
  if (n >= 0) return { took: true, n: n + 1, entry: json.trades[n][col.entry], grade: json.trades[n][col.meta]?.grade || '', note: `The app’s rules took this too (backtest trade ${n + 1}).` };
  let note = 'The app’s rules did not take this.';
  if (rec.strategy === 'dtr') {
    const live = zoneHistory(m1).filter(z => z.t < rec.t - 1800 && (z.end === null || z.end > rec.t) && z.s === dir);
    const hit = rec.zone && live.find(z => z.t === rec.zone.t);
    if (rec.zone && !hit) note += rec.zone.passes ? ' Your zone candle was no longer live for the app.' : ' Your zone candle is too small for the app’s size rules.';
    else if (hit) note += ' The app had your zone, so the difference is in the return, displacement, target rule, or a trade already open.';
    else note += live.length ? ` It had ${live.length} live zone(s) on this side.` : ' It had no live zone on this side.';
  }
  return { took: false, note };
}

export async function addRecord(rec, { m1 }) {
  const full = await D.loadRange(rec.sym, rec.t - 45 * 86400, rec.t + 4 * 86400);
  const bars = full.length ? full : m1;
  Object.assign(rec, outcome(rec, bars), { engine: await engineView(rec, bars), logged: new Date().toISOString() });
  delete rec.checks;
  state.marked.push(rec);
  if (!save()) toast('This device is out of storage. Export your trades and delete old ones.');
  return rec;
}

// ---- export ----
const download = (name, text, type) => { const a = h('a', { href: URL.createObjectURL(new Blob([text], { type })), download: name }); document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); };
const candles = bars => bars.map(b => [et(b.t), b.o, b.h, b.l, b.c]);
async function exportJson() {
  const trades = [];
  for (const rec of state.marked) {
    const m1 = await D.loadRange(rec.sym, rec.t - 4 * 86400, (rec.tExit || rec.t) + 86400);
    const cut = (from, to) => m1.slice(Math.max(0, last(m1, from)), last(m1, to) + 1);
    trades.push({ ...rec, time_et: et(rec.t), exit_time_et: rec.tExit ? et(rec.tExit) : null,
      candles: { m30: candles(D.aggregate(cut(rec.t - 3 * 86400, (rec.tExit || rec.t) + 7200), 30)), m3: candles(D.aggregate(cut(rec.t - 4 * 3600, Math.min((rec.tExit || rec.t) + 3600, rec.t + 12 * 3600)), 3)) } });
  }
  download(`my-trades-${today()}.json`, JSON.stringify({ app: 'Learn to Trade', note: 'Trades marked by hand. Times are New York. Candles are [time, open, high, low, close].', exported: new Date().toISOString(), trades }), 'application/json');
}
function exportCsv() {
  const cols = ['time_ET', 'strategy', 'market', 'side', 'entry', 'stop', 'target', 'planned_R', 'result', 'R', 'grade', 'blind', 'zone_candle_ET', 'zone_open', 'zone_close', 'zone_body_ATR', 'fib_half', 'app_took_it', 'notes'];
  const rows = state.marked.map(r => [et(r.t), r.strategy, r.sym, r.side, r.entry, r.sl, r.tp, r.rr, r.result, r.r, r.grade, r.blind ? 'yes' : 'no', r.zone ? et(r.zone.t) : '', r.zone?.o, r.zone?.c, r.zone?.bodyAtr, r.fib?.half, r.engine?.took === null ? '' : r.engine?.took ? 'yes' : 'no', r.notes]);
  const cell = v => { let s = String(v ?? ''); if (/^[=+\-@]/.test(s) && !/^-?\d+(\.\d+)?$/.test(s)) s = `'${s}`; return `"${s.replace(/"/g, '""')}"`; };
  download(`my-trades-${today()}.csv`, [cols, ...rows].map(r => r.map(cell).join(',')).join('\n'), 'text/csv');
}

// ---- screen ----
const median = a => { const s = a.filter(Number.isFinite).sort((x, y) => x - y); return s.length ? s[Math.floor(s.length / 2)] : null; };
const inR = v => `${v > 0 ? '+' : ''}${v.toFixed(2)}R`;
export function myTradesView(root) {
  const body = h('div');
  root.append(head('My trades', 'Trades you marked on the charts: how they did, what they share, and the export.', '#/backtest'), body);
  function paint() {
    const all = state.marked;
    if (!all.length) return body.replaceChildren(h('p', {}, 'Nothing logged yet. Open a chart, draw a Long or Short, then tap Log trade.'), h('a', { class: 'btn wide primary', href: '#/mark/dtr' }, 'Mark a trade'));
    const line = (label, list) => { const done = list.filter(x => !['open', 'unfilled'].includes(x.result)), n = done.length;
      return h('tr', {}, h('td', {}, label), h('td', {}, String(list.length)), h('td', {}, n ? `${Math.round(100 * done.filter(x => x.r > 0).length / n)}%` : 'n/a'), h('td', {}, n ? inR(done.reduce((s, x) => s + x.r, 0) / n) : 'n/a')); };
    const table = (title, groups) => h('div', { class: 'card bt-scroll' }, h('table', { class: 'bt-table' },
      h('thead', {}, h('tr', {}, [title, 'Logged', 'In profit', 'Average'].map(x => h('th', {}, x)))),
      h('tbody', {}, groups.filter(([, l]) => l.length).map(([k, l]) => line(k, l)))));
    const dtr = all.filter(x => x.strategy === 'dtr'), checked = all.filter(x => x.engine && x.engine.took !== null);
    const shared = [
      `Typical stop: ${median(all.map(x => x.risk))} points. Typical planned reward: ${median(all.map(x => x.rr))}R.`,
      `Typical entry hour (New York): ${String(median(all.map(x => Math.floor(D.etMin(x.t) / 60)))).padStart(2, '0')}:00.`,
      dtr.some(x => x.zone) ? `Typical DTR zone candle: ${median(dtr.map(x => x.zone?.bodyUsual))}x the usual M30 body (the app needs ${RULES.bodyUsual}x). ${dtr.filter(x => x.zone && !x.zone.passes).length} of your zones are ones the app would not mark.` : '',
      checked.length ? `The app’s rules took ${checked.filter(x => x.engine.took).length} of your ${checked.length}.` : '',
      `${all.filter(x => x.blind).length} of ${all.length} were marked with the future hidden. Only those say anything about live trading.`,
    ].filter(Boolean);
    body.replaceChildren(
      table('Strategy', Object.keys(GUIDES).map(k => [GUIDES[k].name, all.filter(x => x.strategy === k)])),
      table('Grade', [...GRADES, ''].map(g => [g || 'No grade', all.filter(x => x.grade === g)])),
      table('How marked', [['Future hidden', all.filter(x => x.blind)], ['Future visible', all.filter(x => !x.blind)]]),
      h('h2', { class: 'section' }, 'What your trades share'), h('ul', { class: 'plain' }, shared.map(x => h('li', {}, x))),
      h('h2', { class: 'section' }, 'Export'),
      h('button', { class: 'btn wide primary', onclick: async e => { e.currentTarget.disabled = true; const b = e.currentTarget; try { await exportJson(); } catch (err) { console.error(err); toast('Could not load the candles for the export. Connect once and try again.'); } b.disabled = false; } }, icon('download', 16), 'Export for Claude (JSON with candles)'),
      h('button', { class: 'btn wide', onclick: exportCsv }, icon('download', 16), 'Export spreadsheet (CSV)'),
      h('h2', { class: 'section' }, 'Every trade'),
      h('div', { class: 'list' }, [...all].reverse().map(r => h('div', { class: 'row' },
        h('a', { class: 'grow', href: `#/mark/${r.strategy}/${r.sym}/${r.t}` }, h('div', { class: 'title' }, `${r.sym} ${r.side} · ${et(r.t)} ET`), h('div', { class: 'sub' }, `${GUIDES[r.strategy].name} ${r.grade} · ${RESULT[r.result] || r.result} ${inR(r.r || 0)}${r.blind ? ' · hidden' : ''}. ${r.engine?.note || ''}`), r.notes ? h('div', { class: 'sub' }, r.notes) : ''),
        h('button', { class: 'iconbtn', 'aria-label': 'Delete this trade', onclick: () => { if (!confirm('Delete this logged trade?')) return; state.marked.splice(state.marked.indexOf(r), 1); save(); paint(); } }, icon('trash', 17))))));
  }
  paint();
}
