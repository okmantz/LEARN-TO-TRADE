// The labeling queue: which card comes next, and what your labels add up to. No DOM, so Node can test it.
import { features, fit, predict, MIN_LABELS } from './scorer.js';

export const STRATA = { S1: .25, S2: .25, S3: .25, S4: .1, S5: .15 };
const MARKETS = { NQ: .5, ES: .3, GC: .2 };
const DAY = 86400000, COOL = 14 * DAY;
export const SKIP_REASONS = [['macro', 'Against macro'], ['h4', 'H4 wrong'], ['zone', 'Weak zone'], ['stale', 'Zone stale'], ['messy', 'Messy leg'], ['weak', 'Weak leg'],
  ['chase', 'Chasing'], ['target', 'No clean target'], ['wide', 'Stop too wide'], ['noise', 'Stop in noise'], ['session', 'Wrong time'], ['against', 'Into a level'], ['notrigger', 'No trigger candle'], ['nope', 'Just no']];

const roll = (weights, rand) => { let r = rand() * Object.values(weights).reduce((a, x) => a + x, 0); for (const [k, w] of Object.entries(weights)) if ((r -= w) <= 0) return k; return Object.keys(weights)[0]; };
const pickFrom = (list, rand) => list[Math.floor(rand() * list.length)];
// only a first take or skip of a real candidate teaches the model
export const trainable = labels => labels.filter(l => !l.dup && !l.parent && (l.decision === 'take' || l.decision === 'skip') && l.c.f);
export function model(labels) {
  const rows = trainable(labels);
  if (rows.length < MIN_LABELS || !rows.some(l => l.decision === 'take') || !rows.some(l => l.decision === 'skip')) return null;
  return fit(rows.map(l => features(l.c)), rows.map(l => (l.decision === 'take' ? 1 : 0)));
}

// The next card. `skip` holds ids already on screen or set aside. Returns { c, dup, why } or null.
export function nextCard(pool, labels, { now = Date.now(), rand = Math.random, m = null, skip = new Set() } = {}) {
  const done = new Set(labels.map(l => l.c.id)), dupOf = new Set(labels.map(l => l.dup).filter(Boolean));
  // blind duplicates measure how often you agree with yourself
  if (rand() < .06) {
    const old = labels.filter(l => !l.dup && !l.parent && (l.decision === 'take' || l.decision === 'skip') && now - l.at >= COOL && !dupOf.has(l.id) && !skip.has(l.c.id));
    if (old.length) { const l = pickFrom(old, rand); return { c: l.c, dup: l.id }; }
  }
  // the same market and day stays away for two weeks, so you do not recognize the move
  const cooling = new Set(labels.filter(l => now - l.at < COOL && l.c.day).map(l => `${l.c.s}|${l.c.day}`));
  let open = pool.filter(c => !done.has(c.id) && !skip.has(c.id) && !cooling.has(`${c.s}|${c.day}`));
  if (!open.length) open = pool.filter(c => !done.has(c.id) && !skip.has(c.id));
  if (!open.length) return null;
  if (m && rand() < .5) {
    const sample = Array.from({ length: 300 }, () => pickFrom(open, rand)).filter(c => c.f);
    if (sample.length) return { c: sample.reduce((a, c) => (Math.abs(predict(m, features(c)) - .5) < Math.abs(predict(m, features(a)) - .5) ? c : a)) };
  }
  const k = roll(STRATA, rand), sym = roll(MARKETS, rand);
  const exact = open.filter(c => c.k === k && c.s === sym);
  const loose = exact.length ? exact : open.filter(c => c.k === k);
  return { c: pickFrom(loose.length ? loose : open, rand) };
}

// Cohen's kappa between your first answer and your blind repeat.
export function consistency(labels) {
  const by = new Map(labels.map(l => [l.id, l]));
  const pairs = labels.filter(l => l.dup && by.has(l.dup)).map(l => [by.get(l.dup).decision === 'take' ? 1 : 0, l.decision === 'take' ? 1 : 0]);
  const n = pairs.length; if (!n) return { n: 0, agree: null, kappa: null };
  const agree = pairs.filter(([a, b]) => a === b).length / n, pa = pairs.reduce((s, p) => s + p[0], 0) / n, pb = pairs.reduce((s, p) => s + p[1], 0) / n;
  const chance = pa * pb + (1 - pa) * (1 - pb);
  return { n, agree, kappa: chance < 1 ? (agree - chance) / (1 - chance) : null };
}
export function labelStats(labels, today = new Date().toDateString()) {
  const calls = labels.filter(l => !l.parent && (l.decision === 'take' || l.decision === 'skip'));
  const secs = labels.slice(-10).map(l => l.ms / 1000).filter(x => x > 0).sort((a, b) => a - b);
  return {
    total: labels.length, today: labels.filter(l => new Date(l.at).toDateString() === today).length,
    calls: calls.length, takes: calls.filter(l => l.decision === 'take').length, marks: labels.filter(l => l.decision === 'mark').length,
    edits: labels.filter(l => l.edit).length, seconds: secs.length ? secs[Math.floor(secs.length / 2)] : null,
    rushed: secs.length >= 10 && secs[5] < 4, ...consistency(labels),
  };
}
export const toJSONL = labels => labels.map(l => JSON.stringify({ schema: 1, ...l })).join('\n') + '\n';
