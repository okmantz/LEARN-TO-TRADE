import { REMEDY } from './remedy.js';
import { srsNote, noteTier } from './metrics.js';
// Small DOM helpers, inline icons and persistent store.
export const $ = (s, r = document) => r.querySelector(s);
export const $$ = (s, r = document) => [...r.querySelectorAll(s)];
export function h(tag, attrs = {}, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v === false || v === null || v === undefined) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'class') el.className = v;
    else if (k === 'html') el.innerHTML = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  el.append(...kids.flat(9).filter(x => x !== null && x !== undefined && x !== false));
  return el;
}
const P = {
  bulb: 'M9 18h6M10 21h4M12 3a6 6 0 00-4 10.500c1 1 1 1.500 1 2.500h6c0-1 0-1.500 1-2.500A6 6 0 0012 3z', target: 'M12 3a9 9 0 100 18 9 9 0 000-18zM12 8a4 4 0 100 8 4 4 0 000-8zM12 2v4M12 18v4M2 12h4M18 12h4',
  alert: 'M12 4l9 16H3zM12 10v4M12 17v.100', help: 'M12 3a9 9 0 100 18 9 9 0 000-18zM9.500 9.500a2.500 2.500 0 115 .500c-.500 1.500-2.500 1.500-2.500 3.500M12 17v.100',
  home: 'M3 11l9-7 9 7M5 10v10h5v-6h4v6h5V10', learn: 'M4 5c3-1 6-1 8 1 2-2 5-2 8-1v14c-3-1-6-1-8 1-2-2-5-2-8-1zM12 6v14',
  drill: 'M12 3a9 9 0 100 18 9 9 0 000-18zm0 4a5 5 0 100 10 5 5 0 000-10zm0 4a1 1 0 100 2 1 1 0 000-2z', replay: 'M7 4v16M7 8h0M5 8h4v7H5zM17 4v16M15 6h4v9h-4z',
  more: 'M4 7h16M4 12h16M4 17h16', back: 'M15 5l-7 7 7 7', play: 'M8 5l11 7-11 7z', pause: 'M8 5v14M16 5v14', step: 'M6 5l10 7-10 7zM19 5v14',
  cursor: 'M6 3l12 10h-6l-2 7z', zone: 'M3 6h18M3 18h18M3 12h3M9 12h3M15 12h3', long: 'M4 20h16M12 16V4M7 9l5-5 5 5', short: 'M4 4h16M12 8v12M7 15l5 5 5-5', hline: 'M3 12h18', trend: 'M4 19L20 5', ray: 'M5 12h15M5 12a1 1 0 100 .1', rect: 'M4 6h16v12H4z', fib: 'M3 5h18M3 10h18M3 14h18M3 19h18',
  trash: 'M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13', plus: 'M12 5v14M5 12h14', minus: 'M5 12h14', check: 'M5 12l5 5 9-11', x: 'M6 6l12 12M18 6L6 18',
  brush: 'M4 20c3 0 3-4 6-4 2 0 2 2 5 1M14 13l6-8-2-2-6 7z', undo: 'M9 7L4 12l5 5M4 12h11a5 5 0 010 10h-2', color: 'M12 3a9 9 0 100 18c2 0 2-2 1-3s0-3 2-3h2a4 4 0 004-4c0-4-4-8-9-8zM7 11h.1M10 7h.1M15 7h.1',
  book: 'M6 3h12v18l-6-4-6 4z', chart: 'M4 20V4M4 20h16M8 16v-5M12 16V8M16 16v-7', gear: 'M12 8a4 4 0 100 8 4 4 0 000-8zM12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M19 5l-2 2M7 17l-2 2',
  layers: 'M12 3l9 5-9 5-9-5zM3 13l9 5 9-5', end: 'M5 5l9 7-9 7zM18 5v14', link: 'M14 4h6v6M20 4l-9 9M19 14v6H4V5h6', fire: 'M12 3c1 4 6 6 6 11a6 6 0 01-12 0c0-3 2-4 2-6 2 1 3 2 3 4 1-2 2-5 1-9z', fit: 'M3 12h18M7 8l-4 4 4 4M17 8l4 4-4 4', expand: 'M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5',
  next: 'M9 5l7 7-7 7', sound: 'M4 9v6h4l5 4V5L8 9zM17 9a4 4 0 010 6M19.5 6.5a8 8 0 010 11', user: 'M12 4a4 4 0 100 8 4 4 0 000-8zM4 21c1-4 4-6 8-6s7 2 8 6',
  journal: 'M5 4h13v16H5zM9 4v16M12 8h3M12 12h3', practice: 'M5 4v16M3 8h4v7H3zM13 3v13M11 6h4v7h-4zM20 8v12M18 11h4v6h-4z', search: 'M11 4a7 7 0 100 14 7 7 0 000-14zM16 16l5 5',
  camera: 'M4 8h4l2-3h4l2 3h4v11H4zM12 10a3.5 3.5 0 100 7 3.5 3.5 0 000-7z', edit: 'M4 20h4L19 9l-4-4L4 16zM13 7l4 4', download: 'M12 4v11M7 10l5 5 5-5M5 20h14', eye: 'M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12zM12 9a3 3 0 100 6 3 3 0 000-6z',
};
export const icon = (n, s = 20) => h('span', { class: 'ic', html: `<svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${P[n]}"/></svg>` });

const KEY = 'ltt.v1';
const DEF = { schema: 2, takeSkip: [], tsSeen: {}, labels: [], desk: { zones: [], cards: {}, log: [] }, srs: {}, srsDone: {}, tiers: {}, waits: null, seen: {}, prop: null, routine: {}, vocab: {}, onboarded: false, drillLog: [], settings: { theme: 'dark', tz: 'ET', bsl: 'conventional', account: 50000, riskPct: 1 }, profile: { name: '', avatar: '', bio: '', market: 'NQ', strategy: 'mslsd', goal: 20 }, journal: [], notes: {}, tradeDrills: [], studied: {}, skills: {}, days: {}, lessons: {}, trades: [], drawings: {}, marked: [], scorecards: [], eval: null, sniper: [], forward: { log: [], orb: { lock: null, trades: [] } }, path: { key: null, passed: {}, placement: {}, fixed: {} } };
export let state = structuredClone(DEF);
try { const s = JSON.parse(localStorage.getItem(KEY)); if (s) state = { ...state, ...s, settings: { ...DEF.settings, ...s.settings }, profile: { ...DEF.profile, ...s.profile } }; } catch { /* storage unavailable */ }
export function save() {
  try { localStorage.setItem(KEY, JSON.stringify(state)); return true; }
  catch { if (typeof window !== 'undefined') dispatchEvent(new Event('savefailed')); return false; /* quota or private mode */ }
}
export function replaceState(s) { state = { ...structuredClone(DEF), ...s, settings: { ...DEF.settings, ...s.settings }, profile: { ...DEF.profile, ...s.profile } }; return save(); }
export const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
export function logRep(skill, ok, kind = 'drill') {
  if (skill && kind === 'drill' && !/^(t|walk|r|x)-/.test(skill)) { srsNote(state, 'd:' + skill, ok); if (ok) for (const id of Object.keys(state.srs || {})) if (id.startsWith('m:') && REMEDY[id.split(':')[2]] === skill) srsNote(state, id, true); noteTier(state, skill, ok); state.drillLog = [...(state.drillLog || []), [Date.now(), skill, ok ? 1 : 0]].slice(-2000); }
  if (skill) { const s = state.skills[skill] || (state.skills[skill] = { n: 0, ok: 0, last: [] }); s.n++; if (ok) s.ok++; s.last = [...s.last, ok ? 1 : 0].slice(-20); s.at = Date.now(); s.log = [...(s.log || []), [s.at, ok ? 1 : 0]].slice(-30); }
  const d = state.days[today()] || (state.days[today()] = { drill: 0, ok: 0, replay: 0 });
  if (kind === 'drill') { d.drill++; if (ok) d.ok++; } else d.replay++;
  save();
}
// Mastery: recent accuracy, discounted until there are at least 20 recent reps.
export function mastery(skill) { const s = state.skills[skill]; if (!s || !s.last.length) return 0; return Math.round(100 * s.last.reduce((a, b) => a + b, 0) / Math.max(20, s.last.length)); }
export function streak() {
  let n = 0; const d = new Date();
  for (let i = 0; i < 999; i++) {
    const k = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`, x = state.days[k];
    if (x && (x.drill + x.replay) > 0) n++; else if (i) break;
    d.setDate(d.getDate() - 1);
  }
  return n;
}
export function sheet(title, body) {
  const close = () => wrap.remove();
  const wrap = h('div', { class: 'sheet-wrap', onclick: e => e.target === wrap && close() },
    h('div', { class: 'sheet', role: 'dialog', 'aria-label': title }, h('div', { class: 'sheet-head' }, h('h3', {}, title), h('button', { class: 'iconbtn', 'aria-label': 'Close', onclick: close }, icon('x'))), body));
  document.body.append(wrap);
  return close;
}
export const toast = msg => { $$('.toast').forEach(e => e.remove()); const t = h('div', { class: 'toast' }, msg); document.body.append(t); setTimeout(() => t.remove(), 2600); };
export const seg = (opts, val, onChange) => { const el = h('div', { class: 'seg' }); for (const [v, label] of opts) el.append(h('button', { class: v === val ? 'on' : '', onclick: e => { $$('button', el).forEach(b => b.classList.remove('on')); e.currentTarget.classList.add('on'); onChange(v); } }, label)); return el; };
// The chess set people can wear as a profile picture. Stored as "piece:name", so it costs no storage.
export const PIECES = [['pawn', 'Pawn'], ['knight', 'Knight'], ['bishop', 'Bishop'], ['rook', 'Rook'], ['queen', 'Queen'], ['king', 'King']];
export const pieceSrc = name => `img/pieces/${name}.webp`;
export function avatar(size = 40) {
  const p = state.profile, el = h('span', { class: 'avatar', style: `width:${size}px;height:${size}px;font-size:${Math.round(size * .4)}px` });
  const piece = PIECES.find(x => p.avatar === 'piece:' + x[0]);
  if (piece) el.append(h('img', { src: pieceSrc(piece[0]), alt: `${piece[1]} avatar` }));
  else if (/^data:image\//.test(p.avatar)) el.append(h('img', { src: p.avatar, alt: '' }));
  else el.textContent = (p.name.trim().split(/\s+/).map(w => w[0]).join('').slice(0, 2) || 'T').toUpperCase();
  return el;
}
export const head = (title, sub, back) => h('header', { class: 'page-head' }, back ? h('a', { class: 'back', href: back }, icon('back', 16), 'Back') : '', h('h1', {}, title), sub ? h('p', {}, sub) : '');
export const row = (href, title, sub, right, ext) => h('a', { class: 'row', href, ...(ext ? { target: '_blank', rel: 'noopener' } : {}) }, h('div', { class: 'grow' }, h('div', { class: 'title' }, title), sub ? h('div', { class: 'sub' }, sub) : ''), right || h('span', { class: 'chev' }, icon('next', 16)));
