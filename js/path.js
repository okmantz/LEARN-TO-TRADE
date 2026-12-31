// The personal path: which step a person is on, why, and what to do next. Pure reads of saved
// practice results, so it adapts by itself as they drill, run guided charts and trade.
import { state, save } from './ui.js';

export const CORE = ['dtr', 'm15', 'orb', 'mslsd'];
const skill = (id, title, why, how, learn, drills, rules = [], mistakes = []) => ({ id, title, why, how, learn, drills, rules, mistakes, kind: 'skill' });
const concept = id => `#/learn/concept/${id}`;

const swings = skill('swings', 'Mark swing highs and lows', 'Trend, breaks and liquidity are all measured from swings.', ['A swing high is confirmed when three candles in a row fail to go above it. A swing low, when three fail to go below.', 'Highs and lows alternate. Label each HH, LH, HL or LL.'], concept('swings'), ['highs', 'lows', 'label-swing']);
const trend = rules => skill('trend', 'Read the trend', 'It decides which side you are allowed to trade.', ['Higher highs and higher lows: up. Lower highs and lower lows: down. Level on both sides: range.', 'The trend changes only on a close beyond the protected swing, the one the last break of structure launched from. Wicks and minor swings change nothing.'], concept('trend'), ['tap-protected', 'trend'], rules, ['trend', 'htf']);
const breaks = rules => skill('breaks', 'Break, change of character or sweep', 'This is how you tell that price has turned.', ['Only a candle CLOSE beyond a swing is a break. A wick that closes back is a sweep.', 'A break against the trend is a change of character. With it, a break of structure.'], concept('bos'), ['bos', 'tap-choch', 'tap-bos'], rules, ['choch', 'trigger']);
const liquidity = rules => skill('liquidity', 'Find liquidity and sweeps', 'Stops resting above highs and below lows are what fuel the turn.', ['Look for equal highs or lows, session highs and lows, and yesterday\u2019s high and low.', 'A sweep runs the level with a wick and closes back on the original side.'], concept('sweep'), ['liquidity', 'tap-sweep'], rules, ['sweep', 'poi', 'level', 'back']);
const zones = rules => skill('ob', 'Identify order blocks', 'The order block is where you enter. A wrong box means a wrong entry and a wrong stop.', ['Find the big displacement candle that broke a swing and left a gap.', 'Step left: the small cluster just before it is the block, drawn wick to wick.', 'Once price has revisited it, it is no longer fresh.'], concept('ob'), ['ob', 'draw-ob', 'zonestate'], rules, ['zone', 'tap', 'poi']);
const gaps = rules => skill('fvg', 'Spot fair value gaps', 'M15 Pro Trend can enter from a 1m gap as well as a 1m order block.', ['Three candles: the first and third wicks do not overlap.', 'The box runs from wick to wick across that gap.'], concept('fvg'), ['fvg', 'draw-fvg'], rules);
// place the stop and target on a real chart and manage the trade; five good reps pass
const spot = (key, title, why, how) => ({ ...skill('spot', title, why, how, `#/learn/strategy/${key}`, [`spot-${key}`]), need: 8, place: false });
const risk = (key, mistakes = ['stop-tight', 'stop-wide', 'rr-low', 'room']) => ({ ...skill('risk', 'Place and manage the trade', 'A right read with a wrong stop is still a bad trade.', ['Tap where the idea is proven wrong: that is the stop.', 'Tap the target, then run the trade candle by candle and manage it.'], concept('risk'), [`plan-${key}`], [], mistakes), need: 5, place: false });
const rulesStep = key => ({ ...skill('rules', 'Run the checklist on real charts', 'Knowing a rule is not the same as seeing it on a chart.', ['Tick only what the chart really shows, then take or skip.', 'After a miss, tap the rule to see it drawn.'], `#/learn/strategy/${key}`, [`audit-${key}`]), need: 5, place: false });
const finish = key => [
  { id: 'guided', kind: 'guided', title: 'Guided charts', why: 'The coach walks you through every rule on real charts, then you make the call.', how: ['Check one rule at a time on the timeframe shown.', 'Pass: 4 of your last 5 calls correct.'] },
  { id: 'solo', kind: 'solo', title: 'Trade it on your own', why: 'Same rules, no coach. Buy, sell or wait with your own stop and target.', how: ['Say which rule is missing before you press Wait.', 'Pass: 7 of your last 10 reads correct.'] },
  { id: 'replay', kind: 'replay', title: 'Replay full sessions', why: 'Real sessions are mostly waiting. Candle by candle is where patience gets built.', how: ['Take 5 replay trades with this strategy and read each grade.'] },
];

export const PATHS = {
  dtr: [
    { ...trend([]), title: 'Read the trend' },
    skill('macro', 'Set the macro', 'Macro chooses the direction: buys or sells.', ['One sentence: bullish or bearish, and why.', 'Only mark M30 candles of that colour.'], concept('macro'), ['dtr-macro'], ['macro'], ['macro']),
    skill('h4', 'Read the H4 phase', 'H4 says whether price is delivering, retracing or resuming.', ['Read the two newest closed H4 candles.', 'Retracing with no sign of resuming means wait.'], concept('macro'), ['dtr-h4'], ['h4'], ['h4']),
    skill('mid', 'M30 body midpoints', 'This is the only place DTR looks for a trade.', ['Pick a big M30 candle that agrees with the macro.', 'Midpoint = (open + close) / 2. Wicks are left out.'], concept('midpoint'), ['dtrmid'], ['mid'], ['mid']),
    skill('disp', 'M3 displacement', 'It shows force in your direction at the location.', ['Large bodies, little overlap, moving away from the level.', 'A structure break adds confidence but is not required.'], concept('displacement'), ['tap-displacement'], ['disp'], ['disp']),
    skill('fib', 'Draw the fib', 'The fib gives you the 0.50, the price you wait for.', ['Body extreme to body extreme of the displacement.', 'Keep only 0, 0.50 and 1.'], concept('midpoint'), ['dtr50']),
    skill('half', 'Spot the setup and enter', 'The whole sequence on one chart: M30 candle, displacement, 0.50, then act.', ['Find the big M30 candle and its midpoint, then the M3 leg away from it.', 'Enter on the completed candle that holds the 0.50, not with a resting limit.'], concept('midpoint'), ['dtr-entry'], ['retrace', 'close', 'valid'], ['retrace', 'close', 'valid']),
    { ...risk('dtr', ['stop-tight', 'stop-wide', 'room']), rules: ['room'], title: 'Stop, target and halfway' },
    rulesStep('dtr'), ...finish('dtr')],
  m15: [
    swings, trend(['trend']), breaks(['trigger']), liquidity(['poi']), zones(['poi', 'tap']), gaps([]),
    spot('m15', 'Spot the setup and enter', 'Recognising the whole sequence live is the job.', ['M15 trend, session sweep or point of interest, 1m break, order block or gap.', 'Buy or sell on the candle that completes it. Otherwise call no trade.']),
    { ...risk('m15'), rules: ['room'] }, rulesStep('m15'), ...finish('m15')],
  orb: [
    skill('range', 'Draw the opening range', 'Every price in this strategy is measured from this box.', ['Highest high and lowest low from 09:30 to 09:45 ET: three 5m candles.', 'Its color must match your side: green to buy, red to sell.'], concept('orb'), ['draw-or'], ['range', 'colour'], ['range', 'colour']),
    skill('break', 'Spot the real breakout', 'Only a close outside counts, and only the first one.', ['Yesterday\u2019s close against its 20-day average gives the only side.', 'Take the first 5m close outside, by 11:00. A wick is nothing.', 'If the first close is the other way, stand down.'], concept('orb'), ['orb-live'], ['trend', 'break', 'chase'], ['trend', 'break', 'chase', 'entry']),
    spot('orb', 'Spot the setup and enter', 'Recognising the whole sequence live is the job.', ['Right side, right range colour, first 5m close outside.', 'Act on that candle or call no trade.']),
    risk('orb'), rulesStep('orb'), ...finish('orb')],
  mslsd: [
    swings, trend(['trend']), breaks(['choch']), liquidity(['sweep']), zones(['zone', 'tap']),
    spot('mslsd', 'Spot the setup and enter', 'Recognising the whole sequence live is the job.', ['4H bias, 15m zone, sweep, 1m change of character.', 'Buy or sell on the candle that completes it. Otherwise call no trade.']),
    { ...risk('mslsd'), rules: ['room'] }, rulesStep('mslsd'), ...finish('mslsd')],
};

const P = () => (state.path ||= { key: null, passed: {}, placement: {}, fixed: {} });
export const pathKey = () => (CORE.includes(state.path?.key) ? state.path.key : null);
export function markRead(hash) { if (hash.startsWith('#/learn/')) { (P().read ||= {})[hash] = 1; save(); } }
export function choosePath(key) { const p = P(); p.key = key; state.profile.strategy = key; save(); }

// every id a step's practice is logged under
export const stepSkills = (key, s) => s.kind === 'guided' ? ['walk-' + key] : s.kind === 'solo' ? ['t-' + key]
  : [...(s.drills || []), ...(s.rules || []).map(r => `r-${key}-${r}`), ...(s.learn?.includes('/concept/') ? ['id-' + s.learn.split('/').pop()] : [])];
function reps(ids, since = 0) {
  return ids.flatMap(id => { const k = state.skills[id]; if (!k) return []; return k.log || (k.last || []).map(v => [k.at || 0, v]); })
    .filter(x => x[0] > since || !since).sort((a, b) => a[0] - b[0]).map(x => x[1]);
}
const NEED = { skill: [10, 80], guided: [5, 80], solo: [10, 70], replay: [5, 0] };

export function progress(key, s) {
  const [need, bar] = NEED[s.kind];
  if (s.kind === 'replay') { const n = state.trades.filter(t => t.strategy === key).length; return { n: Math.min(n, need), need, acc: null, met: n >= need, ratio: Math.min(1, n / need) }; }
  // a rule with no drill of its own only collects one rep per guided chart, so it asks for fewer
  const count = s.need || (s.kind === 'skill' && !s.drills.length ? 5 : need);
  const last = reps(stepSkills(key, s)).slice(-count), n = last.length, acc = n ? Math.round(100 * last.reduce((a, b) => a + b, 0) / n) : null;
  return { n, need: count, bar, acc, met: n >= count && acc >= bar, ratio: n ? Math.min(1, n / count) * Math.min(1, acc / bar) : 0 };
}

// Mistakes made on real charts send a person back to the step that teaches them.
export function flags(key, s) {
  if (s.kind !== 'skill' || !s.mistakes?.length) return 0;
  const recent = state.tradeDrills.filter(x => x.key === key && x.ok !== null).slice(-12);
  const since = P().fixed[`${key}.${s.id}`] || 0;
  const bad = recent.filter(x => x.at > since && x.mistakes.some(m => s.mistakes.includes(m)));
  if (bad.length < 3) return 0;
  // cleared once they drill it again, after the latest miss, at 80% or better
  const after = reps(stepSkills(key, s), bad[bad.length - 1].at).slice(-8);
  if (after.length >= 8 && after.reduce((a, b) => a + b, 0) / after.length >= .8) { P().fixed[`${key}.${s.id}`] = Date.now(); save(); return 0; }
  return bad.length;
}

export function status(key) {
  const p = P();
  const steps = PATHS[key].map((s, i) => {
    const id = `${key}.${s.id}`, pr = progress(key, s), flag = flags(key, s);
    if (pr.met && !p.passed[id]) { p.passed[id] = Date.now(); save(); }
    const placed = p.placement[id] === 2;
    // a passed skill that has since slipped below 60% is reopened
    const slipped = s.kind === 'skill' && pr.n >= pr.need && pr.acc < 60;
    return { ...s, i, pr, flag, placed, done: !flag && !slipped && (!!p.passed[id] || placed), slipped };
  });
  const focus = steps.filter(s => s.flag).sort((a, b) => b.flag - a.flag)[0];
  const current = focus || steps.find(s => !s.done) || steps[steps.length - 1];
  const done = steps.filter(s => s.done).length;
  return { key, steps, current, done, total: steps.length, pct: Math.round(100 * done / steps.length), complete: done === steps.length };
}

// why this is the next thing, in words about this person
export function reason(st) {
  const s = st.current;
  if (s.flag) return `You missed this on ${s.flag} of your last chart reads, so it comes before anything new.`;
  if (s.slipped) return `Your recent score here fell to ${s.pr.acc}%. Win it back before moving on.`;
  const weak = state.path?.placement?.[`${st.key}.${s.id}`];
  if (weak !== undefined && weak < 2 && !s.pr.n) return `Your placement check showed this needs work (${weak} of 2).`;
  if (s.kind === 'skill' && s.pr.n >= 5 && s.pr.acc < s.pr.bar) return `You are at ${s.pr.acc}%. You need ${s.pr.bar}% to move on.`;
  return s.why;
}
export const goal = s => s.kind === 'replay' ? `${s.pr.n} of ${s.pr.need} replay trades` : s.pr.n ? `${s.pr.acc}% over your last ${s.pr.n} (need ${s.pr.bar}% of ${s.pr.need})` : `Goal: ${s.pr.bar}% over ${s.pr.need} reps`;

// the single best thing to tap to practise a step
export function action(key, s) {
  if (s.kind === 'guided') return ['Start a guided chart', `#/guided/${key}`];
  if (s.kind === 'solo') return ['Trade a chart', `#/practice/trade/${key}`];
  if (s.kind === 'replay') return ['Open a replay session', `#/replay/strategy/${key}`];
  if (!s.drills.length) return ['Practise on guided charts', `#/guided/${key}`];
  // the weakest drill in the step, untouched ones first
  const score = id => { const l = state.skills[id]?.last; return l?.length ? l.reduce((a, b) => a + b, 0) / l.length : -1; };
  return ['Practise this step', `#/drill/${[...s.drills].sort((a, b) => score(a) - score(b))[0]}`];
}
// where a step's lesson lives: every "continue" in the app goes here
export const stepHref = (key, s) => `#/step/${key}/${s.id}`;
