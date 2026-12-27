// Trading journal: your own trades and days, plus everything practiced in the app.
import { h, icon, state, save, toast, seg, head, today, mastery, sheet } from './ui.js';
import { DRILLS } from './drills.js';
import { SETUPS } from './setups.js';
import { stats as drillStats, topMistakes } from './tradedrill.js';
import { deviations } from './routine.js';
import { MISTAKES, remedyHref } from './remedy.js';

// ---- screenshots live in IndexedDB, they are too big for localStorage ----
const DB = () => new Promise((ok, no) => { const r = indexedDB.open('ltt-journal', 1); r.onupgradeneeded = () => r.result.createObjectStore('img'); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
const tx = async (mode, fn) => { const db = await DB(); return new Promise((ok, no) => { const t = db.transaction('img', mode), r = fn(t.objectStore('img')); t.oncomplete = () => { db.close(); ok(r?.result); }; t.onerror = () => { db.close(); no(t.error); }; }); };
export const images = {
  get: id => tx('readonly', s => s.get(id)), put: (id, v) => tx('readwrite', s => s.put(v, id)), del: id => tx('readwrite', s => s.delete(id)), clear: () => tx('readwrite', s => s.clear()),
  async all() { const out = {}; for (const e of state.journal) if (e.image) { const v = await this.get(e.id); if (v) out[e.id] = v; } return out; },
};
export function shrink(file, max, quality = .82, square = false) {
  return new Promise((ok, no) => {
    const url = URL.createObjectURL(file), img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      const side = Math.min(img.width, img.height);
      const sw = square ? side : img.width, sh = square ? side : img.height, k = Math.min(1, max / Math.max(sw, sh));
      const c = document.createElement('canvas'); c.width = Math.round(sw * k); c.height = Math.round(sh * k);
      c.getContext('2d').drawImage(img, (img.width - sw) / 2, (img.height - sh) / 2, sw, sh, 0, 0, c.width, c.height);
      ok(c.toDataURL('image/jpeg', quality));
    };
    img.onerror = () => { URL.revokeObjectURL(url); no(new Error('That file is not a picture the browser can read')); };
    img.src = url;
  });
}

const MARKETS = { NQ: 20, MNQ: 2, ES: 50, MES: 5, GC: 100, MGC: 10, Other: null };
const EMOTIONS = ['Calm', 'Confident', 'Hesitant', 'Anxious', 'FOMO', 'Frustrated', 'Revenge', 'Bored'];
const TAGS = ['Followed the plan', 'Chased', 'Moved stop', 'Early exit', 'Oversized', 'No setup', 'Traded news', 'Overtraded'];
const STRAT = { mslsd: 'MS-LSD', m15: 'M15 Pro Trend', orb: 'ORB', dtr: 'DTR', other: 'Other' };
const money = v => `${v < 0 ? '-' : ''}$${Math.abs(v).toLocaleString('en-US', { maximumFractionDigits: 2 })}`;
const num = v => (v === '' || v === null || v === undefined ? null : Number.isFinite(+v) ? +v : null);

export function results(e) {
  const d = e.side === 'long' ? 1 : -1, { entry, stop, exit, qty, point, fees } = e;
  const risk = entry !== null && stop !== null ? Math.abs(entry - stop) : null;
  const r = risk && exit !== null ? (exit - entry) * d / risk : null;
  const pnl = entry !== null && exit !== null && qty && point ? (exit - entry) * d * qty * point - (fees || 0) : null;
  return { r, pnl, riskCash: risk && qty && point ? risk * qty * point : null };
}
const outcomeOf = e => { const x = results(e); return x.pnl ?? x.r; };

function form(entry, done) {
  const e = entry ? structuredClone(entry) : { id: `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`, date: today(), market: MARKETS[state.profile.market] ? state.profile.market : 'NQ', point: MARKETS[state.profile.market] || 20, side: 'long', setup: STRAT[state.profile.strategy] ? state.profile.strategy : 'mslsd', entry: null, stop: null, target: null, exit: null, qty: 1, fees: 0, followed: null, emotion: '', tags: [], note: '', lesson: '', image: false };
  let image = null, removed = false;
  const field = (label, el) => h('label', { class: 'field' }, h('span', {}, label), el);
  const input = (key, type = 'number', extra = {}) => h('input', { type, value: e[key] ?? '', ...(type === 'number' ? { step: 'any', inputmode: 'decimal' } : {}), ...extra, oninput: ev => { e[key] = type === 'number' ? num(ev.target.value) : ev.target.value; calc(); } });
  const out = h('p', { class: 'calc', 'aria-live': 'polite' });
  const calc = () => { const x = results(e); out.textContent = [x.riskCash !== null ? `Risking ${money(x.riskCash)}` : '', x.r !== null ? `Result ${x.r > 0 ? '+' : ''}${x.r.toFixed(2)}R` : '', x.pnl !== null ? money(x.pnl) : ''].filter(Boolean).join(', ') || 'Add entry, stop and exit to see R and P&L.'; };
  const chips = (list, isOn, toggle) => { const el = h('div', { class: 'chips' }); const paint = () => el.replaceChildren(...list.map(t => h('button', { type: 'button', class: isOn(t) ? 'on' : '', 'aria-pressed': String(isOn(t)), onclick: () => { toggle(t); paint(); } }, t))); paint(); return el; };
  const point = input('point'); const pointField = field('Dollars per point', point); pointField.hidden = e.market !== 'Other';
  const preview = h('div');
  const showImg = src => preview.replaceChildren(...(src ? [h('img', { class: 'shot', src, alt: 'Trade screenshot' }), h('button', { class: 'btn small', onclick: () => { image = null; removed = true; e.image = false; showImg(null); } }, 'Remove screenshot')] : []));
  if (e.image) images.get(e.id).then(showImg).catch(() => {});
  const file = h('input', { type: 'file', accept: 'image/*', hidden: true, onchange: async ev => { const f = ev.target.files[0]; if (!f) return; try { image = await shrink(f, 1400); removed = false; e.image = true; showImg(image); } catch (err) { toast(err.message); } } });
  const close = sheet(entry ? 'Edit trade' : 'Log a trade', h('div', {},
    h('div', { class: 'two' }, field('Date', input('date', 'date')), field('Market', h('select', { onchange: ev => { e.market = ev.target.value; if (MARKETS[e.market]) { e.point = MARKETS[e.market]; point.value = e.point; } pointField.hidden = e.market !== 'Other'; calc(); } }, Object.keys(MARKETS).map(m => h('option', { value: m, selected: m === e.market }, m))))), pointField,
    seg([['long', 'Buy'], ['short', 'Sell']], e.side, v => { e.side = v; calc(); }),
    field('Setup', h('select', { onchange: ev => (e.setup = ev.target.value) }, Object.entries(STRAT).map(([k, v]) => h('option', { value: k, selected: k === e.setup }, v)))),
    h('div', { class: 'two' }, field('Entry time (New York)', input('time', 'time')), field('Entry', input('entry')), field('Stop', input('stop')), field('Target', input('target')), field('Exit', input('exit')), field('Contracts', input('qty')), field('Fees ($)', input('fees'))), out,
    h('p', { class: 'field' }, 'Did you follow your rules?'), seg([['yes', 'Yes'], ['part', 'Partly'], ['no', 'No']], e.followed, v => (e.followed = v)),
    h('p', { class: 'field' }, 'How did you feel?'), chips(EMOTIONS, t => e.emotion === t, t => (e.emotion = e.emotion === t ? '' : t)),
    h('p', { class: 'field' }, 'Tags'), chips(TAGS, t => e.tags.includes(t), t => (e.tags = e.tags.includes(t) ? e.tags.filter(x => x !== t) : [...e.tags, t])),
    field('Why did you take it?', h('textarea', { oninput: ev => (e.note = ev.target.value) }, e.note)),
    field('What would you repeat or change?', h('textarea', { oninput: ev => (e.lesson = ev.target.value) }, e.lesson)),
    preview, h('button', { class: 'btn wide', onclick: () => file.click() }, icon('camera', 16), 'Add chart screenshot'), file,
    h('button', { class: 'btn primary wide', onclick: async () => {
      if (!e.date) return toast('Add a date');
      try { if (image) await images.put(e.id, image); else if (removed) await images.del(e.id); } catch { e.image = false; toast('The screenshot could not be stored'); }
      const i = state.journal.findIndex(x => x.id === e.id); if (i >= 0) state.journal[i] = e; else state.journal.push(e);
      state.journal.sort((a, b) => a.date.localeCompare(b.date));
      if (!save()) return toast('Storage is full. Download a backup from You.');
      close(); toast('Trade saved'); done();
    } }, 'Save trade'),
    entry ? h('button', { class: 'btn wide danger', onclick: async () => { if (!confirm('Delete this trade from the journal?')) return; state.journal = state.journal.filter(x => x.id !== e.id); save(); await images.del(e.id).catch(() => {}); close(); done(); } }, 'Delete trade') : ''));
  calc();
}

const ledger = items => h('div', { class: 'ledger' }, items.map(([k, v, c]) => h('div', {}, h('span', {}, k), h('strong', { class: c || '' }, v))));
function curve(values) {
  let t = 0; const pts = [0, ...values.map(v => (t += v))], lo = Math.min(...pts), hi = Math.max(...pts), W = 320, H = 110;
  const xy = pts.map((v, i) => `${(i / (pts.length - 1) * W).toFixed(1)},${(H - 6 - (v - lo) / (hi - lo || 1) * (H - 12)).toFixed(1)}`);
  const zero = (H - 6 - (0 - lo) / (hi - lo || 1) * (H - 12)).toFixed(1);
  return h('figure', { class: 'curve' }, h('div', { html: `<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" role="img" aria-label="Cumulative R"><line x1="0" x2="${W}" y1="${zero}" y2="${zero}" stroke="var(--line)" stroke-dasharray="3 4"/><polyline points="${xy.join(' ')}" fill="none" stroke="var(--accent)" stroke-width="2" vector-effect="non-scaling-stroke"/></svg>` }), h('figcaption', {}, `Cumulative ${t > 0 ? '+' : ''}${t.toFixed(2)}R over ${values.length} trades`));
}
const download = (name, text, type) => { const a = h('a', { href: URL.createObjectURL(new Blob([text], { type })), download: name }); document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); };
function drillCsv() {
  const cell = v => `"${String(v ?? '').replaceAll('"', '""')}"`;
  return ['type,when,id,pick,correct,process,r,confidence,mistakes',
    ...state.tradeDrills.map(x => ['chart', new Date(x.at).toISOString(), x.id, x.pick, x.ok, x.proc, x.r, x.confidence, (x.mistakes || []).join('; ')].map(cell).join(',')),
    ...(state.drillLog || []).map(([at, skill, ok]) => ['skill', new Date(at).toISOString(), skill, '', !!ok, '', '', '', ''].map(cell).join(','))].join('\n');
}
function csv() {
  const cols = ['date', 'market', 'side', 'setup', 'entry', 'stop', 'target', 'exit', 'qty', 'fees', 'r', 'pnl', 'followed', 'emotion', 'tags', 'note', 'lesson'];
  const cell = v => { let s = String(v ?? ''); if (/^[=+\-@]/.test(s) && !Number.isFinite(+s)) s = `'${s}`; return `"${s.replaceAll('"', '""')}"`; };
  return [cols.join(','), ...state.journal.map(e => { const x = results(e); return cols.map(c => cell(c === 'r' ? x.r?.toFixed(2) : c === 'pnl' ? x.pnl?.toFixed(2) : c === 'tags' ? e.tags.join('; ') : e[c])).join(','); })].join('\n');
}

export function journalView(root, params) {
  let tab = ['trades', 'days', 'stats', 'practice'].includes(params.id) ? params.id : 'trades';
  let month = today().slice(0, 7);
  const body = h('div');
  const show = () => { body.replaceChildren(); ({ trades, days, stats, practice })[tab](); };

  function trades() {
    body.append(h('button', { class: 'btn primary wide', onclick: () => form(null, show) }, icon('plus', 16), 'Log a trade'));
    if (!state.journal.length) { body.replaceChildren(); return body.append(h('div', { class: 'empty' }, h('h3', {}, 'No trades logged yet'), h('p', {}, 'Log every trade, including the ones you regret. Ten honest entries will show you more than a month of charts.'), h('button', { class: 'btn primary', onclick: () => form(null, show) }, 'Log your first trade'))); }
    let last = '';
    for (const e of state.journal.slice(-200).reverse()) {
      if (e.date.slice(0, 7) !== last) { last = e.date.slice(0, 7); body.append(h('h2', { class: 'section' }, new Date(`${last}-15`).toLocaleDateString('en-US', { month: 'long', year: 'numeric' }))); }
      const x = results(e), v = outcomeOf(e);
      body.append(h('button', { class: 'entry', onclick: () => form(e, show) },
        h('span', { class: `side ${e.side}` }, e.side === 'long' ? '\u25b2 Long' : '\u25bc Short'),
        h('span', { class: 'grow' }, h('strong', {}, `${e.market}, ${STRAT[e.setup]}`), deviations(e).length ? h('span', { class: 'flags' }, deviations(e).map(f => h('em', {}, MISTAKES[f]))) : '', h('small', {}, `${e.date}${e.followed ? `, rules: ${{ yes: 'followed', part: 'partly', no: 'broken' }[e.followed]}` : ''}${e.emotion ? `, ${e.emotion.toLowerCase()}` : ''}`)),
        e.image ? icon('camera', 14) : '',
        h('span', { class: `result-r ${v > 0 ? 'up' : v < 0 ? 'down' : ''}` }, x.r !== null ? `${x.r > 0 ? '+' : ''}${x.r.toFixed(1)}R` : x.pnl !== null ? money(x.pnl) : 'Open')));
    }
    body.append(h('button', { class: 'btn wide', onclick: () => download(`journal-${today()}.csv`, csv(), 'text/csv') }, icon('download', 16), 'Export as CSV'),
      h('button', { class: 'btn wide', onclick: () => download(`journal-${today()}.json`, JSON.stringify(state.journal.map(e => ({ ...e, ...results(e), deviations: deviations(e) })), null, 2), 'application/json') }, icon('download', 16), 'Export as JSON'),
      h('button', { class: 'btn wide', onclick: () => download(`drills-${today()}.csv`, drillCsv(), 'text/csv') }, icon('download', 16), 'Export drill data (CSV)'),
      h('button', { class: 'btn wide', onclick: () => download(`drills-${today()}.json`, JSON.stringify({ charts: state.tradeDrills, skills: state.drillLog }, null, 2), 'application/json') }, icon('download', 16), 'Export drill data (JSON)'));
  }
  function days() {
    const date = h('input', { type: 'date', value: today(), onchange: () => load() });
    const form_ = h('div');
    const load = () => {
      const n = structuredClone(state.notes[date.value] || { bias: '', plan: '', review: '' });
      const area = (k, label, hint) => h('label', { class: 'field' }, h('span', {}, label), h('textarea', { placeholder: hint, oninput: e => (n[k] = e.target.value) }, n[k]));
      form_.replaceChildren(area('bias', 'Bias before the open', 'Which way, and what on the chart says so?'), area('plan', 'Plan and limits', 'Levels, setups you will take, maximum trades and loss'), area('review', 'End of day review', 'What did you do well? What one thing changes tomorrow?'),
        h('button', { class: 'btn primary wide', onclick: () => { if (n.bias || n.plan || n.review) state.notes[date.value] = n; else delete state.notes[date.value]; toast(save() ? 'Day saved' : 'Storage is full'); list(); } }, 'Save day'));
    };
    const past = h('div');
    const list = () => past.replaceChildren(...Object.keys(state.notes).sort().reverse().slice(0, 30).map(d => h('button', { class: 'entry', onclick: () => { date.value = d; load(); window.scrollTo({ top: 0, behavior: 'smooth' }); } }, h('span', { class: 'grow' }, h('strong', {}, d), h('small', {}, (state.notes[d].review || state.notes[d].plan || state.notes[d].bias).slice(0, 90))))));
    body.append(h('label', { class: 'field' }, h('span', {}, 'Day'), date), form_, h('h2', { class: 'section' }, 'Earlier days'), past); load(); list();
  }
  function stats() {
    const closed = state.journal.map(e => ({ e, ...results(e) })).filter(x => x.r !== null || x.pnl !== null);
    if (!closed.length) return body.append(h('div', { class: 'empty' }, h('h3', {}, 'Nothing to measure yet'), h('p', {}, 'Log trades with an entry, stop and exit and your numbers appear here.')));
    const val = x => x.pnl ?? x.r, rs = closed.filter(x => x.r !== null).map(x => x.r), wins = closed.filter(x => val(x) > 0);
    const gw = rs.filter(r => r > 0).reduce((a, b) => a + b, 0), gl = -rs.filter(r => r < 0).reduce((a, b) => a + b, 0), pnl = closed.reduce((a, x) => a + (x.pnl || 0), 0);
    body.append(ledger([['Trades', String(closed.length)], ['Win rate', `${Math.round(wins.length / closed.length * 100)}% (n=${closed.length})`], ['Average', rs.length ? `${(rs.reduce((a, b) => a + b, 0) / rs.length).toFixed(2)}R` : 'n/a']]),
      ledger([['Profit factor', gl ? (gw / gl).toFixed(2) : 'n/a'], ['Net P&L', money(Math.round(pnl)), pnl > 0 ? 'up' : pnl < 0 ? 'down' : ''], ['Sample', closed.length < 30 ? 'Too small' : closed.length < 100 ? 'Early' : 'Useful']]));
    if (rs.length > 1) body.append(curve(rs));
    const group = (title, key) => {
      const g = {}; for (const x of closed) for (const k of [key(x.e)].flat()) if (k && x.r !== null) (g[k] ||= []).push(x.r);
      const rows = Object.entries(g).map(([k, a]) => [k, a.length, a.reduce((s, r) => s + r, 0) / a.length]).sort((a, b) => b[2] - a[2]);
      if (rows.length) body.append(h('h2', { class: 'section' }, title), h('table', { class: 'table' }, h('tr', {}, h('th', {}, ''), h('th', {}, 'Trades'), h('th', {}, 'Average R')), rows.map(([k, n, a]) => h('tr', {}, h('td', {}, k), h('td', {}, String(n)), h('td', { class: a > 0 ? 'up' : a < 0 ? 'down' : '' }, a.toFixed(2))))));
    };
    group('By setup', e => STRAT[e.setup]); group('Flagged deviations', e => deviations(e).map(f => MISTAKES[f])); group('Rules followed', e => ({ yes: 'Followed', part: 'Partly', no: 'Broken' })[e.followed]); group('By feeling', e => e.emotion); group('By tag', e => e.tags);
    // calendar
    const cal = h('div');
    const drawCal = () => {
      const [y, m] = month.split('-').map(Number), first = new Date(y, m - 1, 1).getDay(), n = new Date(y, m, 0).getDate();
      const move = d => { const t = new Date(y, m - 1 + d, 1); month = `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, '0')}`; drawCal(); };
      cal.replaceChildren(h('div', { class: 'between' }, h('button', { class: 'iconbtn', 'aria-label': 'Previous month', onclick: () => move(-1) }, icon('back')), h('strong', {}, new Date(y, m - 1, 1).toLocaleDateString('en-US', { month: 'long', year: 'numeric' })), h('button', { class: 'iconbtn', 'aria-label': 'Next month', onclick: () => move(1) }, icon('next'))),
        h('div', { class: 'calendar' }, ['S', 'M', 'T', 'W', 'T', 'F', 'S'].map(d => h('b', {}, d)), Array.from({ length: first }, () => h('span')), Array.from({ length: n }, (_, i) => {
          const d = `${month}-${String(i + 1).padStart(2, '0')}`, day = closed.filter(x => x.e.date === d), r = day.reduce((a, x) => a + (x.r || 0), 0);
          return h('span', { class: day.length ? (r > 0 ? 'good' : r < 0 ? 'bad' : 'flat') : '' }, h('i', {}, String(i + 1)), day.length ? h('em', {}, `${r > 0 ? '+' : ''}${r.toFixed(1)}`) : '');
        })));
    };
    body.append(h('h2', { class: 'section' }, 'Calendar, in R'), cal); drawCal();
  }
  function practice() {
    const d = drillStats(), miss = topMistakes(5);
    body.append(h('h2', { class: 'section' }, 'Trade drills'), d.n ? ledger([['Charts', String(d.n)], ['Win rate', d.win === null ? 'n/a' : `${d.win}% (n=${d.trades})`], ['Correct reads', d.read === null ? 'n/a' : `${d.read}% (n=${d.graded})`], ['Average result', d.avgR === null ? 'n/a' : `${d.avgR.toFixed(2)}R`]]) : h('p', { class: 'sub' }, 'No trade drills yet.'));
    if (d.n) body.append(h('table', { class: 'table' }, h('tr', {}, h('th', {}, 'Setup'), h('th', {}, 'Charts'), h('th', {}, 'Correct'), h('th', {}, 'Average R')), Object.entries(SETUPS).map(([k, s]) => { const x = drillStats(k); return x.n ? h('tr', {}, h('td', {}, s.short), h('td', {}, String(x.n)), h('td', {}, x.read === null ? 'n/a' : `${x.read}%`), h('td', {}, x.avgR === null ? 'n/a' : x.avgR.toFixed(2))) : ''; })));
    if (miss.length) body.append(h('h2', { class: 'section' }, 'Most common mistakes, last 100 charts'), h('ul', { class: 'plain' }, miss.map(m => h('li', {}, `${m.label}, ${m.count} times`))));
    const skills = DRILLS.filter(x => state.skills[x.id]);
    if (skills.length) body.append(h('h2', { class: 'section' }, 'Skill mastery, weakest first'), h('div', { class: 'list' }, skills.sort((a, b) => mastery(a.id) - mastery(b.id)).map(x => h('a', { class: 'row', href: `#/drill/${x.id}` }, h('div', { class: 'grow' }, h('div', { class: 'title' }, x.name), h('div', { class: 'bar' }, h('i', { style: `width:${mastery(x.id)}%` }))), h('span', { class: 'pct' }, `${mastery(x.id)}%`)))));
    if (state.trades.length) body.append(h('h2', { class: 'section' }, 'Replay trades'), ...state.trades.slice(-40).reverse().map(x => h('details', { class: 'card' }, h('summary', {}, h('span', {}, `${x.sym} ${x.side}, ${x.strategy.toUpperCase()}`), h('span', { class: x.net >= 0 ? 'up' : 'down' }, x.r === null ? money(x.net) : `${x.r}R`)),
      h('p', { class: 'sub' }, `${x.day}, ${x.level}, ${x.qty} ${x.code}, in ${x.entry.toFixed(2)}, out ${x.exit.toFixed(2)}, ${money(x.net)}, ${x.reason}${x.checks?.length ? `, rules ${x.grade}%` : ''}`),
      h('textarea', { placeholder: 'What would you repeat or change?', onchange: e => { x.note = e.target.value; save(); } }, x.note || ''))));
    const cats = ['Discipline', 'Patience', 'Risk management', 'Psychology', 'Execution'], scores = cats.map(() => 7), total = h('strong', {}, '35 / 50');
    body.append(h('h2', { class: 'section' }, 'Weekly scorecard'), h('div', { class: 'card' }, cats.map((c, i) => h('label', { class: 'slider' }, h('span', {}, c), h('input', { type: 'range', min: 0, max: 10, value: 7, oninput: e => { scores[i] = +e.target.value; e.target.nextSibling.textContent = e.target.value; total.textContent = `${scores.reduce((a, b) => a + b, 0)} / 50`; } }), h('b', {}, '7'))),
      h('div', { class: 'between' }, total, h('button', { class: 'btn small primary', onclick: () => { state.scorecards.push({ date: today(), scores: [...scores] }); save(); toast('Scorecard saved'); } }, 'Save week')),
      state.scorecards.slice(-6).reverse().map(s => h('div', { class: 'sub' }, `${s.date}: ${s.scores.reduce((a, b) => a + b, 0)} / 50`))));
  }
  root.append(head('Journal', 'Your trades, your days, and what the numbers say.'), seg([['trades', 'Trades'], ['days', 'Days'], ['stats', 'Stats'], ['practice', 'Practice']], tab, v => { tab = v; show(); }), body);
  show();
}
