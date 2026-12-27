// The front door: a 60-second placement, one first strategy, and the vocabulary that lessons assume.
// Also the concept map, so it is clear what comes before what.
import { h, icon, state, save, head, row, toast } from './ui.js';
import { choosePath } from './path.js';
import { GUIDES } from './guides.js';
import { CONCEPTS, GROUPS } from './concepts.js';

export const QUESTIONS = [
  { id: 'from', q: 'How did you get here?', a: [['t58', 'From T58 Trading'], ['other', 'Somewhere else']] },
  { id: 'exp', q: 'How much have you traded futures?', a: [['none', 'Never'], ['some', 'A few months'], ['lots', 'A year or more']] },
  { id: 'point', q: 'You buy 1 MNQ and price rises 10 points. You made about', a: [['right', '$20'], ['wrong', '$10'], ['wrong2', '$200'], ['dunno', 'Not sure']] },
  { id: 'r', q: 'You risk $100 and make $250. That is', a: [['wrong', '$250R'], ['right', '2.5R'], ['wrong2', '0.4R'], ['dunno', 'Not sure']] },
  { id: 'time', q: 'How long will you practice most days?', a: [['10', 'About 5 minutes'], ['20', '10 to 15 minutes'], ['40', '30 minutes or more']] },
];
// one first strategy: DTR for people who came from T58, ORB for everyone new, chosen by the answers
export function placeFrom(a) {
  const vocab = a.point !== 'right' || a.r !== 'right';
  const key = a.from === 't58' ? 'dtr' : 'orb';
  const why = key === 'dtr' ? 'You came from T58, and DTR is the method taught there.' : 'ORB has the shortest rule list: two filters, one candle, one trade a day.';
  return { key, vocab, why, goal: +a.time || 20 };
}

export function welcomeView(root) {
  const answers = {}; let n = 0;
  const body = h('div');
  const skip = () => { state.onboarded = true; save(); location.hash = '#/'; };
  const ask = () => {
    const x = QUESTIONS[n];
    body.replaceChildren(h('div', { class: 'progress' }, h('i', { style: `width:${n / QUESTIONS.length * 100}%` })), h('p', { class: 'sub' }, `Question ${n + 1} of ${QUESTIONS.length}`), h('h2', { class: 'ask big-ask' }, x.q),
      h('div', { class: 'actions stack' }, x.a.map(([v, label]) => h('button', { class: 'btn choice', onclick: () => { answers[x.id] = v; if (++n < QUESTIONS.length) ask(); else result(); } }, label))));
  };
  const result = () => {
    const p = placeFrom(answers);
    state.onboarded = true; state.profile.goal = p.goal; choosePath(p.key);
    body.replaceChildren(h('div', { class: 'card focus-card' }, h('span', { class: 'eyebrow' }, 'Start here'), h('h2', {}, GUIDES[p.key].name), h('p', {}, p.why), h('p', { class: 'sub' }, `Daily goal: ${p.goal} reps. The other three strategies are there when you are ready.`),
      p.vocab ? h('a', { class: 'btn primary wide', href: '#/vocab' }, 'First, learn the words') : h('a', { class: 'btn primary wide', href: '#/' }, 'See my path'),
      p.vocab ? h('a', { class: 'btn quiet wide', href: '#/' }, 'Skip to my path') : h('a', { class: 'btn quiet wide', href: '#/vocab' }, 'Review the vocabulary')),
      h('a', { class: 'btn wide', href: '#/start' }, 'Choose a different strategy'));
  };
  root.append(head('Find your starting point', 'Five questions, about a minute. No score, it only decides where you begin.'), body, h('button', { class: 'btn quiet wide', onclick: skip }, 'Skip'));
  ask();
}

// term, plain words first, then one check
export const VOCAB = [
  { id: 'contract', title: 'A futures contract', text: 'A contract tracks an index or a metal. NQ follows the Nasdaq 100, ES the S&P 500, GC gold. You can profit from price going up (long) or down (short).', q: 'Selling first and buying back later profits when price', a: ['falls', 'rises', 'stays flat'] },
  { id: 'tick', title: 'Ticks and points', text: 'A point is 1.00 of price. A tick is the smallest step: 0.25 on NQ and ES, 0.10 on gold.', q: 'How many NQ ticks make one point?', a: ['4', '1', '10'] },
  { id: 'point', title: 'Dollars per point', text: 'NQ pays $20 a point, ES $50, GC $100. A 10 point move on one NQ is $200.', q: 'A 4 point move on one ES is', a: ['$200', '$80', '$40'] },
  { id: 'micro', title: 'Micro contracts', text: 'MNQ, MES and MGC are one tenth the size: $2, $5 and $10 a point. Same chart, smaller money.', q: 'MNQ pays per point', a: ['$2', '$20', '$5'] },
  { id: 'session', title: 'Sessions and time', text: 'Times here are New York time. The futures day starts at 18:00 the evening before. Asia runs 20:00 to 00:00, London 02:00 to 05:00, New York opens stocks at 09:30.', q: 'A new futures day starts at', a: ['18:00 New York', 'Midnight', '09:30'] },
  { id: 'r', title: 'R multiples', text: 'R is what you risk on one trade. Risk $100 and make $300: +3R. Get stopped: -1R. It lets you compare trades of any size.', q: 'Risk $200, lose at the stop. That is', a: ['-1R', '-200R', '-2R'] },
  { id: 'stop', title: 'Stop and target', text: 'The stop closes the trade where your idea is proven wrong. The target closes it at your planned profit. Both are decided before you enter.', q: 'A stop for a buy sits', a: ['below the entry', 'above the entry', 'at the target'] },
  { id: 'prop', title: 'Prop evaluations', text: 'A prop firm gives an account with rules: a profit target, a trailing drawdown that fails you if touched, often a daily loss limit. The drawdown, not the headline size, is your real money at risk.', q: 'On a $50,000 evaluation with a $2,000 drawdown, you can really lose about', a: ['$2,000', '$50,000', '$25,000'] },
];
export function vocabView(root) {
  const list = h('div');
  const count = () => VOCAB.filter(v => state.vocab[v.id]).length;
  const bar = h('p', { class: 'sub' });
  const paint = () => { bar.textContent = `${count()} of ${VOCAB.length} checked off.`; };
  for (const v of VOCAB) {
    const opts = v.a.map((x, i) => [Math.random(), x, i === 0]).sort((a, b) => a[0] - b[0]);
    const out = h('p', { class: 'sub', 'aria-live': 'polite' });
    list.append(h('details', { class: 'card', open: !state.vocab[v.id] && !list.querySelector('[open]') }, h('summary', {}, h('span', {}, v.title), state.vocab[v.id] ? h('span', { class: 'done' }, '\u2713') : ''), h('p', {}, v.text), h('p', { class: 'ask' }, v.q),
      h('div', { class: 'actions stack' }, opts.map(([, label, right]) => h('button', { class: 'btn choice', onclick: e => {
        e.currentTarget.classList.add(right ? 'good' : 'bad');
        out.textContent = right ? 'Right.' : 'Not that one. Read it once more.';
        if (right) { state.vocab[v.id] = Date.now(); save(); paint(); }
      } }, label))), out));
  }
  paint();
  root.append(head('The words first', 'Eight ideas everything else is built on. About three minutes.', '#/'), bar, list, h('a', { class: 'btn primary wide', href: '#/' }, 'Done, see my path'));
}

// what to know before each concept
export const PREREQ = { swings: ['candles'], trend: ['swings'], bos: ['trend'], choch: ['bos'], liquidity: ['swings'], sweep: ['liquidity', 'bos'], fvg: ['candles'], displacement: ['candles'], ob: ['bos', 'fvg'], breaker: ['ob'], sd: ['displacement'], premium: ['swings'], midpoint: ['candles'], macro: ['trend'], topdown: ['trend'], orders: ['candles'], manage: ['risk', 'orders'], sessions: ['candles'], orb: ['sessions'], risk: ['candles'], sample: ['risk'] };
export function mapView(root) {
  const passed = id => !!state.studied[id]?.quiz, byId = id => CONCEPTS.find(c => c.id === id);
  root.append(head('Concept map', 'What builds on what. A concept is checked off when you pass its quiz.', '#/learn/concepts'));
  for (const g of GROUPS) {
    const items = CONCEPTS.filter(c => c.group === g); if (!items.length) continue;
    root.append(h('h2', { class: 'section' }, g), h('div', { class: 'list' }, items.map(c => {
      const need = (PREREQ[c.id] || []).filter(byId), missing = need.filter(id => !passed(id));
      return row(`#/learn/concept/${c.id}`, `${passed(c.id) ? '\u2713 ' : ''}${c.title}`, need.length ? `After: ${need.map(id => byId(id).title).join('; ')}${missing.length ? '' : '. Ready.'}` : 'Start anywhere');
    })));
  }
}
