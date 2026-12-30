// The endless labeling loop: a real moment, take it or leave it, as many as you like. One screen, built
// for a thumb. No outcome is ever shown, and the chart holds nothing after the decision candle.
import { h, icon, state, save, today, toast, sheet } from './ui.js';
import * as D from './data.js';
import { Chart } from './chart.js';
import { place } from './tools.js';
import { createDTR } from './dtr.js';
import { nextCard, model, labelStats, toJSONL, SKIP_REASONS } from './labelq.js';
import { MIN_LABELS } from './scorer.js';

export function saveFile(name, text, type = 'application/json') {
  const a = h('a', { href: URL.createObjectURL(new Blob([text], { type })), download: name });
  document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}

let poolCache = null;
const loadPool = () => (poolCache ||= fetch('data/label/pool.json').then(r => { if (!r.ok) throw new Error('The chart pool is not saved on this device yet. Connect once to load it.'); return r.json(); }).catch(e => { poolCache = null; throw e; }));
const LOOSE = { bodyUsual: .8, bodyShare: .35, legAtr: .8, clean: .45, minStopAtr: .6, chase: .6, maxUses: 6 };
const DOW = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const COLOR = { entry: '#6b7a99', sl: '#d4586a', tp: '#23a07c' };
const NAME = { e: 'Entry', sl: 'Stop', tp: 'Target' };
const tfName = v => (v >= 60 ? `H${v / 60}` : `M${v}`);

export function labelView(root) {
  let dead = false, pool = null, fitted = null, q = null, charts = [], stage = 'decide', draft = null, field = 'sl', shown = 0, confidence = 'solid', preview = null;
  const tfs = { top: 30, bottom: 3 };
  const skipped = new Set();
  const title = h('div', { class: 'title' }), count = h('span', { class: 'lb-count' });
  const topEl = h('div', { class: 'chart lb-top' }), botEl = h('div', { class: 'chart lb-bottom' });
  const topTfs = h('div', { class: 'lb-tfs' }), botTfs = h('div', { class: 'lb-tfs' });
  const ticket = h('div', { class: 'lb-ticket' }), dock = h('div', { class: 'lb-dock' });
  root.append(h('div', { class: 'label-run' },
    h('header', { class: 'subhead' }, h('a', { class: 'iconbtn', href: '#/practice', 'aria-label': 'Back' }, icon('back')), h('div', { class: 'grow' }, title), count,
      h('button', { type: 'button', class: 'iconbtn lb-more', 'aria-label': 'Stats, export and help', onclick: menu }, '\u22ef')),
    h('div', { class: 'lb-charts' }, h('div', { class: 'lb-box lb-box-top' }, topEl, topTfs), h('div', { class: 'lb-box lb-box-bottom' }, botEl, botTfs)),
    ticket, dock));

  const labels = () => (state.labels ||= []);
  const stop = () => { charts.forEach(c => c.destroy()); charts = []; };
  const fx = v => v.toFixed(q.dec);
  const snap = v => Math.round(Math.round(v / q.tick) * q.tick * 100) / 100;
  const long = () => (draft ? draft.d : q.c.d) > 0;

  async function load(card) {
    stage = 'loading'; preview = null; confidence = 'solid';
    const next = card || nextCard(pool.candidates, labels(), { m: fitted, skip: skipped });
    stop(); topEl.replaceChildren(h('div', { class: 'loading' }, 'Loading')); botEl.replaceChildren(); ticket.replaceChildren(); dock.replaceChildren();
    if (!next) { stage = 'empty'; topEl.replaceChildren(); title.textContent = 'All done'; dock.replaceChildren(h('p', {}, 'You have labeled every card in the pool. Export your labels from the menu.')); return; }
    const c = next.c;
    let m1;
    try { m1 = await D.loadWindow(c.s, c.day || D.tradingDay(c.t), 1); }
    catch { if (dead) return; stage = 'error'; topEl.replaceChildren(); dock.replaceChildren(h('p', {}, 'That chart month is not saved on this device.'), h('button', { class: 'btn primary wide', onclick: () => { skipped.add(c.id); load(); } }, 'Next card')); return; }
    if (dead) return;
    // only candles that closed before the decision ever reach the screen
    let n = m1.length; while (n && m1[n - 1].t >= c.t) n--;
    if (!n) { skipped.add(c.id); return load(); }
    const tick = D.SYMBOLS[c.s].tick;
    q = { c, dup: next.dup || null, m1: m1.slice(0, n), tick, dec: c.s === 'GC' ? 1 : 2, start: Date.now(), macro: c.d > 0 ? 'long' : c.d < 0 ? 'short' : 'flat', knew: false, ideas: null };
    draft = null; stage = 'decide'; shown++;
    topEl.replaceChildren(); botEl.replaceChildren();
    charts = [topEl, botEl].map((el, i) => new Chart(el, { tz: state.settings.tz, decimals: q.dec, hideDate: true, onLineDrag: drag, onTap: p => tap(i, p) }));
    frame(true); paintAll();
  }

  function frame(reset) {
    charts.forEach((chart, i) => {
      const tf = i ? tfs.bottom : tfs.top;
      chart.bars = D.aggregate(q.m1, tf, 0, q.m1.length); chart.tfSec = tf * 60;
      if (reset) {
        let want = i ? 70 : 60;
        const from = q.c.d ? (i ? q.c.l[0] : q.c.z[0]) : null;
        if (from) { const k = Math.round(chart.tToIdx(from)); want = Math.max(want, Math.min(i ? 130 : 110, chart.bars.length - k + 8)); }
        chart.resetView(want); chart.bw = Math.max(1.5, chart.pw / (want + 5)); chart.offset = 4; chart.pad = .08;
      }
    });
    paintCharts();
  }

  // the plan on screen: your draft if you are editing, an idea you are previewing, or the card itself
  const plan = () => preview || draft || (q.c.d ? { d: q.c.d, e: q.c.e, sl: q.c.sl, tp: q.c.tp } : null);
  function marks(i) {
    const c = q.c, out = [];
    if (!c.d) return out;
    const z = draft?.z || c.z, mid = (z[1] + z[2]) / 2;
    out.push({ kind: 'seg', t: z[0], price: mid, label: 'M30 mid', color: 'accent' });
    if (!i) out.push({ kind: 'box', t: z[0], bot: Math.min(z[1], z[2]), top: Math.max(z[1], z[2]), label: 'Zone', color: 'accent' });
    else {
      const [t0, , o, cl] = c.l;
      for (const [price, label] of [[o, '1.00'], [(o + cl) / 2, '0.50'], [cl, '0']]) out.push({ kind: 'seg', t: t0, price, label, color: 'ink' });
    }
    return out;
  }
  function paintCharts() {
    const p = plan(), editing = stage === 'edit';
    charts.forEach((chart, i) => {
      chart.overlays = place(chart, marks(i));
      chart.lines = p ? [['e', COLOR.entry], ['sl', COLOR.sl], ['tp', COLOR.tp]].map(([k, color]) => ({ key: k, price: p[k], color, label: NAME[k], fit: true, drag: editing && i === 1 })) : [];
      chart.draw();
    });
  }
  function paintHead() {
    const c = q.c, w = new Date(D.wall(c.t) * 1000), at = `${DOW[w.getUTCDay()]} ${String(w.getUTCHours()).padStart(2, '0')}:${String(w.getUTCMinutes()).padStart(2, '0')}`;
    const d = draft?.d ?? c.d;
    title.replaceChildren(h('strong', {}, c.s), ' ', d ? h('span', { class: d > 0 ? 'up' : 'down' }, d > 0 ? 'Buy' : 'Sell') : h('span', {}, 'Any trade?'), h('span', { class: 'sub' }, ` ${at}${state.settings.tz === 'ET' ? ' ET' : ''}`));
    count.textContent = `${labelStats(labels()).today} today`;
    for (const [el, key, list] of [[topTfs, 'top', [240, 30]], [botTfs, 'bottom', [15, 3, 1]]]) {
      el.replaceChildren(...list.map(v => h('button', { type: 'button', class: tfs[key] === v ? 'on' : '', onclick: () => { tfs[key] = v; frame(true); paintHead(); } }, tfName(v))));
    }
  }
  function paintTicket() {
    const p = plan();
    if (!p) return ticket.replaceChildren(h('p', { class: 'sub' }, 'No setup is drawn. Is there a trade here? Look at both charts.'));
    const spec = D.SYMBOLS[q.c.s].micro, risk = Math.abs(p.e - p.sl), rr = risk ? Math.abs(p.tp - p.e) / risk : 0;
    const cell = (label, value, note, cls = '') => h('div', { class: cls }, h('span', {}, label), h('b', {}, value), h('small', {}, note));
    ticket.replaceChildren(
      cell('Entry', fx(p.e), preview ? 'idea' : draft ? 'yours' : 'at close'),
      cell('Stop', fx(p.sl), `${fx(risk)} pt, $${Math.round(risk * spec.point)} ${spec.code}`, 'down'),
      cell('Target', fx(p.tp), `${rr.toFixed(1)}R`, 'up'),
      h('button', { type: 'button', class: 'lb-macro', 'aria-label': 'Your macro here', onclick: () => { q.macro = { long: 'short', short: 'flat', flat: 'long' }[q.macro]; paintTicket(); } }, h('span', {}, 'Macro'), h('b', {}, q.macro), h('small', {}, 'tap')));
  }
  function paintAll() { paintHead(); paintTicket(); paintDock(); paintCharts(); }

  const btn = (label, onclick, cls = '') => h('button', { type: 'button', class: `btn ${cls}`, onclick }, label);
  function paintDock() {
    const c = q.c, undo = btn('Undo', undoLast, 'small');
    undo.disabled = !labels().length;
    if (stage === 'decide' && c.d) {
      dock.replaceChildren(
        h('div', { class: 'lb-main' }, btn('Skip', () => go('skip'), 'lb-skip'), btn('Take', () => go('grade'), `lb-take ${long() ? 'buy' : 'sell'}`)),
        h('div', { class: 'lb-sub' }, btn('Edit', startEdit, 'small'), btn('Other ideas', ideas, 'small'), undo));
    } else if (stage === 'decide') {
      dock.replaceChildren(
        h('div', { class: 'lb-main' }, btn('Nothing here', () => commit('nothing'), 'lb-skip'), btn('Mark a trade', () => startEdit(), 'lb-take primary')),
        h('div', { class: 'lb-sub' }, btn('Other ideas', ideas, 'small'), undo));
    } else if (stage === 'grade') {
      dock.replaceChildren(
        h('div', { class: 'seg', role: 'group', 'aria-label': 'Confidence' }, [['coin', 'Coin flip'], ['solid', 'Solid'], ['strong', 'Strong']].map(([v, l]) => h('button', { type: 'button', class: confidence === v ? 'on' : '', onclick: () => { confidence = v; paintDock(); } }, l))),
        h('div', { class: 'lb-grades' }, [['A', 'Press it'], ['B', 'Good'], ['C', 'Marginal']].map(([g, l]) => h('button', { type: 'button', class: 'btn', onclick: () => commit(c.d ? 'take' : 'mark', { grade: g, confidence }) }, h('b', {}, g), h('small', {}, l)))),
        h('div', { class: 'lb-sub' }, btn('Back', () => go(draft ? 'edit' : 'decide'), 'small')));
    } else if (stage === 'skip') {
      dock.replaceChildren(h('p', { class: 'sub' }, 'Why not? One tap saves it.'),
        h('div', { class: 'chips lb-reasons' }, SKIP_REASONS.map(([v, l]) => h('button', { type: 'button', onclick: () => commit('skip', { reasons: [v] }) }, l))),
        h('div', { class: 'lb-sub' }, btn('Back', () => go('decide'), 'small')));
    } else if (stage === 'edit') paintEdit();
  }

  function startEdit(from) {
    const last = q.m1[q.m1.length - 1].c;
    if (from && from.e !== undefined) draft = { d: from.d, e: from.e, sl: from.sl, tp: from.tp };
    else if (!draft) {
      const c = q.c, d = c.d || 1;
      draft = c.d ? { d, e: c.e, sl: c.sl, tp: c.tp } : sensible(d, last);
    }
    preview = null; stage = 'edit'; paintAll();
  }
  // a starting plan for a hand mark: at the last close, stop past the last ten M3 candles, two times risk
  function sensible(d, price) {
    const m3 = D.aggregate(q.m1, 3, Math.max(0, q.m1.length - 30), q.m1.length);
    const sl = snap(d > 0 ? Math.min(...m3.map(b => b.l)) - 2 * q.tick : Math.max(...m3.map(b => b.h)) + 2 * q.tick);
    return { d, e: snap(price), sl, tp: snap(price + d * 2 * Math.max(q.tick * 8, Math.abs(price - sl))) };
  }
  function paintEdit() {
    const step = Math.max(q.tick, Math.abs(draft.e - draft.sl) / 20), by = n => { draft[field] = snap(draft[field] + n * step); paintTicket(); paintCharts(); paintDock(); };
    const bad = !((draft.e - draft.sl) * draft.d > 0 && (draft.tp - draft.e) * draft.d > 0);
    dock.replaceChildren(
      h('div', { class: 'seg', role: 'group', 'aria-label': 'Line to move' }, ['e', 'sl', 'tp'].map(k => h('button', { type: 'button', class: field === k ? 'on' : '', onclick: () => { field = k; paintDock(); } }, NAME[k]))),
      h('div', { class: 'lb-step' }, btn('\u2212\u2212', () => by(-5)), btn('\u2212', () => by(-1)), h('b', {}, fx(draft[field])), btn('+', () => by(1)), btn('++', () => by(5))),
      h('p', { class: 'sub' }, bad ? 'The stop must be on the losing side of the entry and the target on the winning side.' : 'Use the buttons, drag a line by its right grip, or tap a price on the lower chart. Tap a candle on the top chart to move the zone.'),
      h('div', { class: 'lb-sub' },
        btn(draft.d > 0 ? 'Make it a sell' : 'Make it a buy', () => { const s = sensible(-draft.d, draft.e); Object.assign(draft, s); paintAll(); }, 'small'),
        btn('Cancel', () => { draft = null; stage = 'decide'; paintAll(); }, 'small'),
        btn('Skip anyway', () => go('skip'), 'small'),
        Object.assign(btn('Take mine', () => go('grade'), 'primary small'), { disabled: bad })));
  }
  function tap(i, p) {
    if (stage !== 'edit' || !draft) return;
    if (i === 1) draft[field] = snap(p.price);
    else { const b = charts[0].bars[p.i]; if (!b || tfs.top !== 30) return toast('Switch the top chart to M30 to pick the zone candle'); draft.z = [b.t, b.o, b.c]; toast('Zone moved to that candle'); }
    paintTicket(); paintCharts(); paintDock();
  }
  function drag(line, done) {
    if (stage !== 'edit' || !draft) return;
    field = line.key; draft[line.key] = snap(line.price);
    charts.forEach(c => { const l = c.lines.find(x => x.key === line.key); if (l && l !== line) { l.price = draft[line.key]; c.draw(); } });
    paintTicket(); if (done) { paintCharts(); paintDock(); }
  }

  // Other ways to trade the same moment, built only from candles already closed.
  function findIdeas() {
    if (q.ideas) return q.ideas;
    const c = q.c, last = q.m1[q.m1.length - 1].c, out = [];
    const rrOf = p => Math.abs(p.tp - p.e) / (Math.abs(p.e - p.sl) || 1);
    const add = (label, why, d, e, sl, tp) => {
      const p = { label, why, d, e: snap(e), sl: snap(sl), tp: snap(tp) };
      if ((p.e - p.sl) * d > 2 * q.tick && (p.tp - p.e) * d > 2 * q.tick && !out.some(x => x.d === d && x.e === p.e && x.sl === p.sl && x.tp === p.tp)) out.push({ ...p, rr: rrOf(p) });
    };
    const M = createDTR(q.tick, LOOSE);
    for (const b of q.m1) M.push(b);
    if (c.d) {
      const risk = Math.abs(c.e - c.sl), bar = D.aggregate(q.m1, 3, Math.max(0, q.m1.length - 9), q.m1.length).at(-1), half = (c.l[2] + c.l[3]) / 2;
      add('Tighter stop, past the trigger candle', 'The textbook stop. Smaller risk, easier to get tagged.', c.d, c.e, c.d > 0 ? bar.l - 2 * q.tick : bar.h + 2 * q.tick, c.tp);
      if ((c.e - half) * c.d > 2 * q.tick) add('Only at the 0.50', 'Better price, but you may be left behind.', c.d, half, c.sl, c.tp);
      add('Fixed 2R target', 'The old rule.', c.d, c.e, c.sl, c.e + c.d * 2 * risk);
      const beyond = M.m30.length > 4 ? M.m30.slice(-400).map(b => (c.d > 0 ? b.h : -b.l)).filter((v, i, a) => i > 1 && i < a.length - 2 && v > a[i - 1] && v > a[i - 2] && v >= a[i + 1] && v >= a[i + 2] && v > c.tp * c.d + risk * .5).sort((a, b) => a - b)[0] : undefined;
      if (beyond !== undefined && beyond - c.e * c.d < 8 * risk) add('Reach for the next swing', 'A further pool of orders.', c.d, c.e, c.sl, beyond * c.d - c.d * q.tick);
    }
    for (const z of M.watch()) {
      if (!z.leg || (c.d && z.t === c.z[0] && z.side === c.d)) continue;
      const d = z.side, e = (z.leg.o + z.leg.c) / 2, sl = z.leg.origin - d * 2 * q.tick;
      add(`Another zone: ${d > 0 ? 'buy' : 'sell'} at its 0.50`, `M30 midpoint ${fx(z.mid)} is also in play.`, d, e, sl, e + d * 2 * Math.abs(e - sl));
      if (out.length > 5) break;
    }
    const d = c.d ? -c.d : 0;
    for (const side of d ? [d] : [1, -1]) { const s = sensible(side, last); add(`The other side: ${side > 0 ? 'buy' : 'sell'} here`, 'Stop past the last ten M3 candles, 2R.', side, s.e, s.sl, s.tp); }
    return (q.ideas = out);
  }
  function ideas() {
    const list = findIdeas();
    let close;
    const show = p => { close(); preview = p; paintHead(); paintTicket(); paintCharts();
      dock.replaceChildren(h('p', {}, h('strong', {}, p.label), ` ${p.rr.toFixed(1)}R. ${p.why}`),
        h('div', { class: 'lb-main' }, btn('Back', () => { preview = null; go('decide'); }, 'lb-skip'), btn('Trade this one', () => startEdit(p), 'lb-take primary')),
        h('div', { class: 'lb-sub' }, btn('Also valid: save it, keep judging the card', () => { push('mark', { grade: null, idea: p.label, edit: { d: p.d, e: p.e, sl: p.sl, tp: p.tp }, parent: q.c.id }); preview = null; toast('Saved as a second trade'); go('decide'); }, 'small'))); };
    close = sheet('Other ideas here', h('div', {},
      list.length ? h('div', { class: 'list' }, list.map(p => h('button', { type: 'button', class: 'row lb-idea', onclick: () => show(p) }, h('div', { class: 'grow' }, h('div', { class: 'title' }, p.label), h('div', { class: 'sub' }, p.why)), h('span', { class: 'pct' }, `${p.rr.toFixed(1)}R`)))) : h('p', {}, 'Nothing else stands out from the closed candles.'),
      btn('Draw my own instead', () => { close(); startEdit(sensible(q.c.d || 1, q.m1[q.m1.length - 1].c)); }, 'wide primary')));
  }

  function push(decision, extra = {}) {
    const c = q.c;
    const edit = extra.edit || (draft && (decision === 'take' || decision === 'mark') ? { d: draft.d, e: draft.e, sl: draft.sl, tp: draft.tp, ...(draft.z ? { z: draft.z } : {}) } : null);
    labels().push({ id: `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`, at: Date.now(), c, decision, ms: Date.now() - q.start, macro: q.macro, dup: q.dup, knew: q.knew, blind: true, grade: null, confidence: null, reasons: [], ...extra, edit });
    if (!save()) toast('Not saved: browser storage is full. Export your labels now.');
  }
  function commit(decision, extra) {
    if (stage === 'loading') return;
    push(decision, extra); navigator.vibrate?.(8); stage = 'loading';
    const day = state.days[today()] || (state.days[today()] = { drill: 0, ok: 0, replay: 0 });
    day.labels = (day.labels || 0) + 1; save();
    const n = labels().length;
    if (n >= MIN_LABELS && n % 100 === 0) fitted = model(labels());
    if (n === 1 || n % 200 === 0) toast(n === 1 ? 'Saved. Keep going as long as you like.' : `${n} labels. Export a copy from the menu.`);
    load();
  }
  function undoLast() {
    const list = labels(); if (!list.length) return;
    const l = list.pop(); save(); load({ c: l.c, dup: l.dup }); toast('Undone');
  }
  function go(next) { stage = next; if (next === 'decide') draft = null; paintAll(); }

  function menu() {
    if (!q) return;
    const s = labelStats(labels()), pct = (a, b) => (b ? `${Math.round(a / b * 100)}%` : '-');
    const line = (k, v) => h('tr', {}, h('th', {}, k), h('td', {}, v));
    let close;
    close = sheet('Your labels', h('div', {},
      h('table', { class: 'table' }, line('Saved', s.total), line('Today', s.today), line('Take rate', s.calls >= 50 ? `${pct(s.takes, s.calls)} of ${s.calls}` : `shown after 50 calls (${s.calls} so far)`), line('Your own trades', s.marks), line('Edited', s.edits),
        line('Agree with yourself', s.n >= 5 ? `${Math.round(s.agree * 100)}% over ${s.n} repeats${s.kappa === null ? '' : `, kappa ${s.kappa.toFixed(2)}`}` : `needs ${5 - s.n} more repeats (they start after 14 days)`),
        line('Seconds per card', s.seconds === null ? '-' : Math.round(s.seconds)), line('Smart queue', fitted ? 'on: half your cards are the ones it is least sure about' : `starts at ${MIN_LABELS} takes and skips`)),
      s.rushed ? h('p', { class: 'sub' }, 'Your last ten went very fast. Rushed labels teach the wrong thing.') : '',
      h('div', { class: 'actions stack' },
        btn('Export labels (.jsonl)', () => saveFile(`dtr-labels-${today()}.jsonl`, toJSONL(labels()), 'application/x-ndjson'), 'primary'),
        btn(q.knew ? 'Marked as recognised' : 'I recognise this chart', () => { q.knew = true; close(); toast('Noted on this card'); })),
      h('p', { class: 'sub' }, 'Judge it as if it were live. You will not see what happened next: that keeps your labels honest. 2022 and the last six months are held back for testing.'),
      h('p', { class: 'sub' }, 'Shortcuts: swipe the price strip right to take, left to skip. Keys: T, S, E, I, U, then 1 2 3 for A B C.')));
  }

  // swipe the price strip: right takes, left skips
  let sx = null;
  ticket.addEventListener('pointerdown', e => (sx = e.clientX));
  ticket.addEventListener('pointerup', e => { const dx = sx === null ? 0 : e.clientX - sx; sx = null; if (stage === 'decide' && q?.c.d && Math.abs(dx) > 70) go(dx > 0 ? 'grade' : 'skip'); });
  const key = e => {
    if (!q || document.querySelector('.sheet-wrap') || e.metaKey || e.ctrlKey) return;
    const k = e.key.toLowerCase();
    if (stage === 'grade' && '123'.includes(k)) return commit(q.c.d ? 'take' : 'mark', { grade: 'ABC'[k - 1], confidence });
    if (stage === 'decide') { if (k === 't') q.c.d ? go('grade') : startEdit(); else if (k === 's') q.c.d ? go('skip') : commit('nothing'); else if (k === 'e') startEdit(); else if (k === 'i') ideas(); else if (k === 'u') undoLast(); }
    else if (k === 'escape') go('decide');
  };
  addEventListener('keydown', key);

  (async () => {
    try { pool = await loadPool(); } catch (e) { dock.replaceChildren(h('p', {}, e.message), h('button', { class: 'btn', onclick: () => location.reload() }, 'Retry')); return; }
    if (dead) return;
    fitted = model(labels());
    load();
  })();
  return () => { dead = true; removeEventListener('keydown', key); stop(); };
}
