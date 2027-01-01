// The personal path: which chapter a person is on and what to do next. Chapters come from
// chapters.js; progress is what they have learned, watched and done on the coached charts.
import { state, save } from './ui.js';
import { CHAPTERS } from './chapters.js';

export const CORE = ['dtr', 'm15', 'orb', 'mslsd'];
export const PATHS = CHAPTERS;

const P = () => (state.path ||= { key: null });
export const pathKey = () => (CORE.includes(state.path?.key) ? state.path.key : null);
export function markRead(hash) { if (hash.startsWith('#/learn/')) { (P().read ||= {})[hash] = 1; save(); } }
export function choosePath(key) { const p = P(); p.key = key; state.profile.strategy = key; save(); }

// clean practice runs a chapter needs before the next one opens up
export const NEED = { chapter: 2, full: 3, solo: 5 };
// a run counts as clean when most answers were right the first time
export const CLEAN = .75;

export const record = (key, id) => (((state.coach ||= {})[key] ||= {})[id] ||= { learned: 0, watched: 0, runs: 0, clean: 0, done: 0 });
const peek = (key, id) => state.coach?.[key]?.[id] || {};
const soloIds = key => (key === 'dtr' ? ['dtr-entry'] : [`spot-${key}`]);

export function progress(key, s) {
  const need = NEED[s.kind], r = peek(key, s.id);
  if (s.kind === 'solo') {
    const last = soloIds(key).flatMap(id => state.skills[id]?.last || []).slice(-8), right = last.reduce((a, b) => a + b, 0);
    return { n: right, need, runs: last.length, met: right >= need, ratio: Math.min(1, right / need) };
  }
  const n = r.clean || 0;
  return { n, need, runs: r.runs || 0, met: n >= need, ratio: Math.min(1, n / need) };
}

// one finished run on a practice chart
export function recordRun(key, id, { good, total, right = true }) {
  const r = record(key, id), clean = right && total > 0 && good / total >= CLEAN;
  r.runs++; if (clean) r.clean++;
  if (r.clean >= (NEED[id] || NEED.chapter) && !r.done) r.done = Date.now();
  save();
  return { clean, done: !!r.done, left: Math.max(0, (NEED[id] || NEED.chapter) - r.clean) };
}
export function setStage(key, id, field, value = 1) { record(key, id)[field] = value; save(); }
export const checkOff = (key, id, on = true) => setStage(key, id, 'done', on ? Date.now() : 0);

export function status(key) {
  const steps = CHAPTERS[key].map((s, i) => {
    const pr = progress(key, s), r = peek(key, s.id);
    return { ...s, i, pr, done: !!r.done || pr.met, learned: !!r.learned, watched: !!r.watched, drills: s.kind === 'solo' ? soloIds(key) : [] };
  });
  const current = steps.find(s => !s.done) || steps[steps.length - 1];
  const done = steps.filter(s => s.done).length;
  return { key, steps, current, done, total: steps.length, pct: Math.round(100 * done / steps.length), complete: done === steps.length, started: done > 0 || steps.some(s => s.learned || s.pr.runs) };
}

// where a chapter lives: every "continue" in the app goes here
export const stepHref = (key, s) => `#/coach/${key}/${s.id}`;
