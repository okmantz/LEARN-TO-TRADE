// Home, lessons, library, journal and settings.
import { h, $, icon, state, save, replaceState, mastery, streak, today, seg, sheet, toast } from './ui.js';
import * as D from './data.js';
import * as E from './engine.js';
import { Chart } from './chart.js';
import { LESSONS, VIDEOS } from './content.js';
import { DRILLS, dailyPlan } from './drills.js';
import { newEval } from './sim.js';

const head = (title, sub, back) => h('header', { class: 'page-head' }, back ? h('a', { class: 'back', href: back }, icon('back', 16), 'Back') : '', h('h1', {}, title), sub ? h('p', {}, sub) : '');
const stat = (k, v) => h('div', { class: 'stat' }, h('strong', {}, v), h('span', {}, k));
const row = (href, title, sub, right, ext) => h('a', { class: 'row', href, ...(ext ? { target: '_blank', rel: 'noopener' } : {}) }, h('div', { class: 'grow' }, h('div', { class: 'title' }, title), sub ? h('div', { class: 'sub' }, sub) : ''), right || '');

export function home(root) {
  const d = state.days[today()] || { drill: 0, ok: 0, replay: 0 };
  const next = LESSONS.find(l => !state.lessons[l.id]) || LESSONS[0];
  const done = (d.drill >= 20) + (d.replay >= 1);
  root.append(h('header', { class: 'page-head' }, h('div', { class: 'eyebrow' }, 'T58 Trading'), h('h1', {}, 'Get your reps in.')),
    h('div', { class: 'stats' }, stat('day streak', String(streak())), stat('drills today', String(d.drill)), stat('replays today', String(d.replay))),
    h('h2', { class: 'section' }, `Today · ${done} of 2 done`),
    h('div', { class: 'list' },
      row('#/drill/daily', '20 daily drill reps', dailyPlan().map(x => x.name).join(', '), h('span', { class: d.drill >= 20 ? 'done' : 'pct' }, d.drill >= 20 ? icon('check') : `${d.drill}/20`)),
      row('#/replay', 'One replay session', 'Apply it on a live-style chart', h('span', { class: d.replay >= 1 ? 'done' : 'pct' }, d.replay >= 1 ? icon('check') : '0/1')),
      row(`#/learn/${next.id}`, next.title, `Next lesson · ${next.mins} min`, icon('book'))),
    h('h2', { class: 'section' }, 'Choose your practice'),
    h('div', { class: 'levels' }, [['beginner', 'Beginner', 'Guided replay with overlays and a coach'], ['intermediate', 'Intermediate', 'Checklists, graded entries, hints on request'], ['advanced', 'Advanced', 'Blind dates and prop evaluation rules']].map(([k, t, s], i) =>
      h('a', { class: 'card level', href: `#/replay/level/${k}` }, h('span', { class: 'num' }, `0${i + 1}`), h('div', { class: 'title' }, t), h('div', { class: 'sub' }, s)))),
    h('h2', { class: 'section' }, 'Strategies'),
    h('div', { class: 'grid2' }, [['dtr', 'DTR', 'dtr1'], ['m15', 'M15 Pro Trend', 'm15a'], ['orb', 'ORB', 'orb'], ['mslsd', 'MS-LSD', 'mslsd1']].map(([k, n, l]) => h('div', { class: 'card' }, h('div', { class: 'title' }, n), h('div', { class: 'links' }, h('a', { href: `#/learn/${l}` }, 'Learn'), h('a', { href: `#/drill/rules-${k}` }, 'Drill'), h('a', { href: `#/replay/strategy/${k}` }, 'Replay'))))));
}

export function learn(root, params) {
  const l = LESSONS.find(x => x.id === params.id);
  if (l) return lesson(root, l);
  root.append(head('Learn', 'Read it, see it on a real chart, then drill it.'), h('a', { class: 'card cta', href: '#/library' }, h('div', {}, h('div', { class: 'title' }, 'Library'), h('div', { class: 'sub' }, 'Playbooks, guides, research and videos')), icon('book')));
  for (const track of [...new Set(LESSONS.map(l => l.track))]) root.append(h('h2', { class: 'section' }, track), h('div', { class: 'list' }, LESSONS.filter(l => l.track === track).map(l => row(`#/learn/${l.id}`, l.title, `${l.mins} min`, state.lessons[l.id] ? h('span', { class: 'done' }, icon('check')) : ''))));
}

async function example(el, caption, ex, chartRef) {
  const sym = 'NQ', { days } = await D.loadDaily(sym);
  for (let t = 0; t < 30; t++) {
    const day = days[40 + Math.floor(Math.random() * (days.length - 42))]; if (day.roll || day.n < 1000) continue;
    const m1 = await D.loadWindow(sym, day.d, t > 5 ? 0 : ex.tf >= 30 ? 1 : 0), all = D.aggregate(m1, ex.tf);
    let start = all.findIndex(b => D.tradingDay(b.t) === day.d), bars = all.slice(start, start + 60), ov = [], text = '';
    if (ex.kind === 'orb') { const i = all.findIndex((b, k) => k >= start && D.etMin(b.t) === 570); if (i < 20) continue; bars = all.slice(i - 12, i + 36); }
    if (bars.length < 40) continue;
    const box = (from, z, color, label) => ({ kind: 'box', from, bot: z.bot, top: z.top, color, label });
    if (ex.kind === 'swings' || ex.kind === 'trend') { const sw = E.swings(bars, ex.kind === 'trend' ? 3 : 1); ov = sw.map(s => ({ kind: 'mark', i: s.i, pos: s.type === 'H' ? 'above' : 'below', color: s.type === 'H' ? 'down' : 'up' })); if (ex.kind === 'trend') { const tr = E.trendFrom(sw); if (tr === 'range') continue; text = `Major swings marked. The latest pair reads as an ${tr}trend.`; } else text = 'Alternating swing highs and lows.'; }
    else if (ex.kind === 'structure') { ov = E.structure(bars, 2).map(e => ({ kind: 'seg', from: e.from, to: e.k, price: e.price, color: e.type === 'sweep' ? 'accent' : e.dir, label: e.type === 'sweep' ? 'Sweep' : e.type, dash: e.type === 'sweep' })); if (ov.length < 3) continue; ov = ov.slice(-7); text = 'Breaks and sweeps found by the rule engine.'; }
    else if (ex.kind === 'liquidity') { const lv = E.equalLevels(bars); if (!lv.length) continue; ov = lv.slice(0, 3).map(x => ({ kind: 'seg', from: x.idx[0], price: x.price, color: 'accent', label: x.type === 'H' ? 'Equal highs' : 'Equal lows', dash: true })); text = 'Resting liquidity at equal highs or lows.'; }
    else if (ex.kind === 'fvg') { const g = E.fvgs(bars).filter(g => g.size >= .35); if (g.length < 2) continue; ov = g.slice(0, 4).map(g => ({ ...box(g.i - 1, g, g.dir, 'FVG'), to: g.i + 1 })); text = 'Boxes span the three candles of each gap.'; }
    else if (ex.kind === 'ob') { const z = E.orderBlocks(bars).filter(z => z.d < 45); if (!z.length) continue; ov = z.slice(0, 2).flatMap(z => [box(z.s, z, z.dir, z.dir === 'up' ? 'Bullish OB' : 'Bearish OB'), { kind: 'seg', from: z.levelFrom, to: z.d, price: z.level, color: 'ink', label: 'BOS' }, { kind: 'focus', i: z.d }]); text = 'Dashed outline is the displacement candle.'; }
    else if (ex.kind === 'sd') { const p = E.sdPatterns(bars).find(p => p.s > 5 && p.e < 45); if (!p) continue; ov = [box(p.s, p, p.demand ? 'up' : 'down', `${p.code} ${p.demand ? 'demand' : 'supply'}`)]; text = 'A base and the zone it leaves behind.'; }
    else if (ex.kind === 'dtrmid') { const a = E.atr(bars), c = bars.map((b, i) => [b, i]).filter(([b, i]) => i > 5 && Math.abs(b.c - b.o) > a[i] * 1.1).slice(0, 3); if (!c.length) continue; ov = c.flatMap(([b, i]) => [{ kind: 'focus', i }, { kind: 'seg', from: i, price: E.midpoint(b), color: b.c > b.o ? 'up' : 'down', label: 'Midpoint', dash: true }]); text = 'Significant M30 candles and their body midpoints. In a real session you keep only the macro-aligned ones.'; }
    else if (ex.kind === 'dtr50') { const a = E.atr(bars), i = bars.findIndex((b, i) => i > 15 && i < 45 && Math.abs(b.c - b.o) > 2 * a[i - 1]); if (i < 0) continue; const b = bars[i]; ov = [{ kind: 'focus', i }, { kind: 'seg', from: i, price: E.midpoint(b), color: 'accent', label: '0.50', dash: true }]; text = 'A displacement candle and its 0.50.'; }
    else if (ex.kind === 'orb') { const k = bars.findIndex(b => D.etMin(b.t) === 570); const r = bars.slice(k, k + 3), hi = Math.max(...r.map(b => b.h)), lo = Math.min(...r.map(b => b.l)); ov = [{ kind: 'box', from: k, to: k + 2, top: hi, bot: lo, color: 'accent', label: 'OR 15m' }, { kind: 'seg', from: k + 2, price: hi, color: 'ink', label: 'High' }, { kind: 'seg', from: k + 2, price: lo, color: 'ink', label: 'Low' }]; text = 'The 09:30 to 09:45 ET range and what followed.'; }
    if (!el.isConnected) return;
    chartRef.c?.destroy(); el.replaceChildren();
    chartRef.c = new Chart(el, { tz: state.settings.tz }); chartRef.c.overlays = ov; chartRef.c.setBars(bars, ex.tf * 60, { reset: true, fit: bars.length });
    caption.textContent = `NQ ${D.TFS.find(x => x[0] === ex.tf)[1]}, ${day.d}. ${text}`;
    return;
  }
  caption.textContent = 'No clean example found. Try another.';
}

function lesson(root, l) {
  const ref = { c: null };
  root.append(head(l.title, `${l.track} · ${l.mins} min`, '#/learn'), h('article', { class: 'prose', html: l.body }));
  if (l.example) {
    const el = h('div', { class: 'chart example' }, h('div', { class: 'loading' }, 'Loading chart')), cap = h('p', { class: 'sub' });
    const run = () => example(el, cap, l.example, ref).catch(e => (cap.textContent = e.message));
    root.append(h('h2', { class: 'section' }, 'On a real chart'), el, cap, h('button', { class: 'btn small', onclick: run }, 'Another example'));
    queueMicrotask(run);
  }
  const answered = new Set(); let right = 0;
  root.append(h('h2', { class: 'section' }, 'Check yourself'), l.quiz.map(([q, a, ...w], qi) => {
    const opts = [a, ...w].map(v => [Math.random(), v]).sort((x, y) => x[0] - y[0]).map(x => x[1]);
    return h('div', { class: 'card' }, h('p', {}, q), h('div', { class: 'actions stack' }, opts.map(o => h('button', { class: 'btn choice', onclick: e => {
      if (answered.has(qi)) return; answered.add(qi); const ok = o === a; if (ok) right++; e.currentTarget.classList.add(ok ? 'good' : 'bad');
      if (!ok) [...e.currentTarget.parentNode.children].find(b => b.textContent === a)?.classList.add('good');
      if (answered.size === l.quiz.length && right === l.quiz.length) { state.lessons[l.id] = Date.now(); save(); toast('Lesson complete'); }
    } }, o))));
  }));
  const i = LESSONS.indexOf(l), nx = LESSONS[i + 1];
  root.append(h('div', { class: 'actions stack' },
    h('a', { class: 'btn primary wide', href: `#/drill/${l.drill}` }, `Drill: ${DRILLS.find(d => d.id === l.drill)?.name}`),
    VIDEOS[l.track] ? h('a', { class: 'btn wide', href: `https://youtu.be/${VIDEOS[l.track]}`, target: '_blank', rel: 'noopener' }, 'Watch the video') : '',
    h('button', { class: 'btn wide', onclick: () => { state.lessons[l.id] = Date.now(); save(); location.hash = nx ? `#/learn/${nx.id}` : '#/learn'; } }, nx ? `Mark done, next: ${nx.title}` : 'Mark done')));
  return () => ref.c?.destroy();
}

let manifest;
const getManifest = () => (manifest ||= fetch('docs/manifest.json').then(r => r.json()).catch(e => { manifest = null; throw e; }));
export function library(root, params) {
  if (params.id) return reader(root, params.id);
  const list = h('div'), search = h('input', { type: 'search', placeholder: 'Search the library', 'aria-label': 'Search the library' });
  root.append(head('Library', 'Course material reads in the app. Drive items open with your Google account.'), search, list);
  getManifest().then(m => {
    const render = () => {
      const q = search.value.trim().toLowerCase(); list.replaceChildren();
      const items = m.filter(x => !q || (x.title + ' ' + x.cat).toLowerCase().includes(q));
      for (const cat of [...new Set(m.map(x => x.cat))]) {
        const g = items.filter(x => x.cat === cat); if (!g.length) continue;
        g.sort((a, b) => (a.kind === 'link') - (b.kind === 'link'));
        list.append(h('h2', { class: 'section' }, cat), h('div', { class: 'list' }, g.map(x => x.kind === 'link'
          ? row(x.url, x.title, x.url.includes('youtu') ? 'YouTube' : 'Google Drive', icon('link', 18), true)
          : row(`#/library/${x.id}`, x.title, x.kind === 'pages' ? `${x.pages} pages` : `${Math.max(1, Math.round(x.words / 220))} min read`, icon('book', 18)))));
      }
      if (!items.length) list.append(h('p', { class: 'sub' }, 'Nothing matches.'));
    };
    search.addEventListener('input', render); render();
  }).catch(() => list.append(h('p', {}, 'Could not load the library. Check your connection.')));
}
function reader(root, id) {
  const body = h('div', {}, h('div', { class: 'loading' }, 'Loading'));
  root.append(body);
  getManifest().then(async m => {
    const x = m.find(d => d.id === id); if (!x) return body.replaceChildren(head('Not found', '', '#/library'));
    body.replaceChildren(head(x.title, x.cat, '#/library'));
    if (x.kind === 'pages') {
      body.append(h('a', { class: 'btn small', href: x.pdf, target: '_blank', rel: 'noopener' }, 'Open PDF'), h('p', { class: 'sub' }, 'Tap a page to zoom.'));
      for (let i = 1; i <= x.pages; i++) body.append(h('img', { class: 'page', src: `docs/${id}/${i}.webp`, loading: 'lazy', alt: `${x.title}, page ${i}`, onclick: e => e.target.classList.toggle('zoom') }));
    } else {
      const r = await fetch(`docs/${id}.html`); if (!r.ok) throw new Error();
      body.append(h('article', { class: 'prose doc', html: await r.text() }));
    }
  }).catch(() => body.replaceChildren(head('Could not load', 'Check your connection.', '#/library')));
}

export function journal(root) {
  const t = state.trades, wins = t.filter(x => x.net > 0), losses = t.filter(x => x.net < 0), rs = t.filter(x => x.r !== null), graded = t.filter(x => x.checks?.length);
  const gw = wins.reduce((a, x) => a + x.net, 0), gl = -losses.reduce((a, x) => a + x.net, 0);
  const avg = (a, f) => (a.length ? a.reduce((s, x) => s + f(x), 0) / a.length : 0);
  root.append(head('Progress', 'Practice results. Rule adherence matters more than P&L.'),
    h('div', { class: 'stats four' }, stat('trades', String(t.length)), stat('win rate', t.length ? `${Math.round(wins.length / t.length * 100)}%` : 'n/a'), stat('avg R', rs.length ? avg(rs, x => x.r).toFixed(2) : 'n/a'), stat('profit factor', gl ? (gw / gl).toFixed(2) : 'n/a')),
    h('div', { class: 'stats' }, stat('rule adherence', graded.length ? `${Math.round(avg(graded, x => x.grade))}%` : 'n/a'), stat('net practice P&L', `${gw < gl ? '-' : ''}$${Math.abs(Math.round(gw - gl)).toLocaleString()}`), stat('streak', String(streak()))));
  if (graded.length) {
    const miss = {}; for (const x of graded) for (const c of x.checks) if (!c.ok) miss[c.label] = (miss[c.label] || 0) + 1;
    const top = Object.entries(miss).sort((a, b) => b[1] - a[1]).slice(0, 4);
    if (top.length) root.append(h('h2', { class: 'section' }, 'Most broken rules'), h('div', { class: 'list' }, top.map(([k, v]) => h('div', { class: 'row' }, h('div', { class: 'grow' }, k), h('span', { class: 'pct' }, `${v}x`)))));
  }
  const skills = DRILLS.filter(d => state.skills[d.id]);
  root.append(h('h2', { class: 'section' }, 'Skill mastery'), skills.length ? h('div', { class: 'list' }, skills.sort((a, b) => mastery(a.id) - mastery(b.id)).map(d => h('a', { class: 'row', href: `#/drill/${d.id}` }, h('div', { class: 'grow' }, h('div', { class: 'title' }, d.name), h('div', { class: 'bar' }, h('i', { style: `width:${mastery(d.id)}%` }))), h('span', { class: 'pct' }, `${mastery(d.id)}%`)))) : h('p', { class: 'sub' }, 'Run a few drills and your weak spots show up here.'));

  const cats = ['Discipline', 'Patience', 'Risk management', 'Psychology', 'Execution'], scores = cats.map(() => 7), total = h('strong', {}, '35 / 50');
  root.append(h('h2', { class: 'section' }, 'Weekly scorecard'), h('div', { class: 'card' }, cats.map((c, i) => h('label', { class: 'slider' }, h('span', {}, c), h('input', { type: 'range', min: 0, max: 10, value: 7, oninput: e => { scores[i] = +e.target.value; e.target.nextSibling.textContent = e.target.value; total.textContent = `${scores.reduce((a, b) => a + b, 0)} / 50`; } }), h('b', {}, '7'))),
    h('div', { class: 'between' }, total, h('button', { class: 'btn small primary', onclick: () => { state.scorecards.push({ date: today(), scores: [...scores] }); save(); toast('Scorecard saved'); } }, 'Save week')),
    state.scorecards.slice(-6).reverse().map(s => h('div', { class: 'sub' }, `${s.date}: ${s.scores.reduce((a, b) => a + b, 0)} / 50`))));

  root.append(h('h2', { class: 'section' }, 'Trade journal'), t.length ? h('div', {}, t.slice(-60).reverse().map(x => h('details', { class: 'card' }, h('summary', {}, h('span', {}, `${x.sym} ${x.side} · ${x.strategy.toUpperCase()}`), h('span', { class: x.net >= 0 ? 'up' : 'down' }, x.r === null ? `$${Math.round(x.net)}` : `${x.r}R`)),
    h('p', { class: 'sub' }, `${x.day} · ${x.level} · ${x.qty} ${x.code} · in ${x.entry.toFixed(2)} out ${x.exit.toFixed(2)} · $${x.net} · ${x.reason}${x.checks?.length ? ` · rules ${x.grade}%` : ''}`),
    h('textarea', { placeholder: 'What did you see? What would you repeat or change?', onchange: e => { x.note = e.target.value; save(); } }, x.note || '')))) : h('p', { class: 'sub' }, 'Your replay trades appear here with their rule checks.'));
}

export function settings(root) {
  const s = state.settings;
  const set = (k, v) => { s[k] = v; save(); document.documentElement.dataset.theme = s.theme; };
  const num = (k, label, step) => [h('label', { class: 'field' }, label), h('input', { type: 'number', inputmode: 'decimal', step, value: s[k], onchange: e => { const v = parseFloat(e.target.value); if (v > 0) set(k, v); } })];
  const file = h('input', { type: 'file', accept: 'application/json', hidden: true, onchange: async e => { try { const d = JSON.parse(await e.target.files[0].text()); if (!d.settings || !Array.isArray(d.trades)) throw new Error(); replaceState(d); document.documentElement.dataset.theme = state.settings.theme; toast('Progress restored'); location.hash = '#/'; } catch { toast('That is not a progress backup'); } } });
  root.append(head('Settings'),
    h('label', { class: 'field' }, 'Appearance'), seg([['dark', 'Dark'], ['light', 'Light']], s.theme, v => set('theme', v)),
    h('label', { class: 'field' }, 'Chart time'), seg([['ET', 'New York (ET)'], ['CT', 'Chicago (CT)']], s.tz, v => set('tz', v)),
    h('label', { class: 'field' }, 'Liquidity labels'), seg([['conventional', 'BSL above highs'], ['flipped', 'BSL below lows']], s.bsl, v => set('bsl', v)),
    num('account', 'Practice account size ($)', 1000), num('riskPct', 'Maximum risk per trade (%)', .25),
    h('h2', { class: 'section' }, 'Your data'), h('p', { class: 'sub' }, 'Progress is stored in this browser only. Back it up to move between devices.'),
    h('button', { class: 'btn wide', onclick: () => { const a = h('a', { href: URL.createObjectURL(new Blob([JSON.stringify(state)], { type: 'application/json' })), download: `learn-to-trade-${today()}.json` }); a.click(); } }, 'Download backup'),
    h('button', { class: 'btn wide', onclick: () => file.click() }, 'Restore backup'), file,
    h('button', { class: 'btn wide danger', onclick: () => { if (confirm('Erase all progress, trades and settings on this device?')) { replaceState({}); toast('Progress erased'); location.hash = '#/'; } } }, 'Erase progress'),
    h('h2', { class: 'section' }, 'About the simulator'),
    h('p', { class: 'sub' }, 'Data: 1-minute NQ, ES and gold futures, Aug 2019 to 13 Nov 2026, unadjusted. Micro contracts use the same prices. Fills: 1 tick slippage on market and stop orders, round-trip fees of about $1.20 per micro and $4 per mini, stop taken first if one candle touches both. Real fills can be worse, especially around news. Rule grades approximate judgment calls. Education only, not financial advice.'));
}

export function more(root) {
  root.append(head('More'), h('div', { class: 'list' }, row('#/library', 'Library', 'Playbooks, guides, research, videos', icon('book')), row('#/journal', 'Progress and journal', 'Stats, scorecard, trade review', icon('chart')), row('#/settings', 'Settings', 'Theme, time zone, account, backup', icon('gear'))));
}
