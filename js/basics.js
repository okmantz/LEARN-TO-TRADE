// The beginner course. It opens the first time the app does: every lesson is either done or checked
// off before going on. Mostly pictures you touch, with a line or two of words.
import { h, icon, state, save, head, toast } from './ui.js';
import { bars, chart, anatomy } from './draw.js';

const say = (...text) => h('p', { class: 'say' }, ...text);
const panel = (...kids) => h('div', { class: 'card lesson-panel' }, ...kids);
const terms = list => h('dl', { class: 'terms' }, list.map(([t, d]) => h('div', {}, h('dt', {}, t), h('dd', {}, d))));

// ---- tasks: something to do with your finger. Each calls done() when it is right. ----
const tapCandle = (q, data, answer, marks, after, why) => ({ q, mount(done, miss) {
  const box = h('div');
  const paint = (extra = [], hit) => box.replaceChildren(chart(bars(data), [...marks, ...extra], { hit, label: q }));
  const hit = (i, g) => {
    if (answer.includes(i)) { paint(after); done(why); }
    else { g.classList.remove('wrong'); void g.getBoundingClientRect(); g.classList.add('wrong'); miss(); }
  };
  paint([], hit);
  return box;
} });
const choose = (q, picture, options, answer, why) => ({ q, mount(done, miss) {
  const row = h('div', { class: `actions ${options.length > 3 ? 'stack' : ''}` }, options.map(o => h('button', { type: 'button', class: 'btn choice grow', onclick: e => {
    if (o === answer) { e.currentTarget.classList.add('good'); [...row.children].forEach(b => (b.disabled = true)); done(why); }
    else { e.currentTarget.classList.add('bad'); e.currentTarget.disabled = true; miss(); }
  } }, o)));
  return h('div', {}, picture ? picture() : '', row);
} });
const tapPart = (q, want, why, up = true) => ({ q, mount(done, miss) {
  return anatomy({ up, onPart: (p, g) => { if (p === want) { g.classList.add('right'); done(why); } else miss(); } });
} });

// ---- pictures you can play with ----
function tugOfWar() {
  const out = h('div'), line = h('p', { class: 'say center', 'aria-live': 'polite' });
  const paint = v => {
    const close = 50 + v * 4, o = 50;
    out.replaceChildren(chart([[o, Math.max(o, close) + 6, Math.min(o, close) - 6, close]], [['line', 50, 0, 0, '', 'ink']], { height: 190, width: 140, range: [2, 98], label: 'A candle that grows as buyers or sellers push' }));
    line.textContent = v > 6 ? 'Buyers are far stronger: a big green candle.' : v > 0 ? 'Buyers are winning: price closes higher.' : v < -6 ? 'Sellers are far stronger: a big red candle.' : v < 0 ? 'Sellers are winning: price closes lower.' : 'Even fight: price ends where it started.';
  };
  paint(3);
  return h('div', { class: 'toy' }, out, h('input', { type: 'range', min: -10, max: 10, value: 3, 'aria-label': 'Who is pushing harder', oninput: e => paint(+e.target.value) }),
    h('div', { class: 'ends' }, h('span', { class: 'down' }, 'Sellers push'), h('span', { class: 'up' }, 'Buyers push')), line);
}
function zoomTf() {
  const m5 = bars('10,14,9,13 13,15,11,12 12,18,11,17 17,20,16,19 19,21,15,16 16,17,13,14 14,19,13,18 18,24,17,23 23,26,21,22 22,28,21,27 27,29,24,25 25,31,24,30');
  const group = n => { const out = []; for (let i = 0; i < m5.length; i += n) { const g = m5.slice(i, i + n); out.push([g[0][0], Math.max(...g.map(c => c[1])), Math.min(...g.map(c => c[2])), g[g.length - 1][3]]); } return out; };
  const box = h('div'), row = h('div', { class: 'seg' });
  const paint = n => { box.replaceChildren(chart(group(n), [], { height: 180, label: 'The same hour on different timeframes' })); [...row.children].forEach(b => b.classList.toggle('on', +b.dataset.n === n)); };
  row.append(...[[1, '5 minute'], [3, '15 minute'], [12, '1 hour']].map(([n, l]) => h('button', { type: 'button', 'data-n': n, onclick: () => paint(n) }, l)));
  paint(1);
  return h('div', { class: 'toy' }, row, box, h('p', { class: 'say center' }, 'Same hour, same prices. A bigger timeframe packs more time into each candle.'));
}
function rToy() {
  const box = h('div'), line = h('p', { class: 'say center', 'aria-live': 'polite' });
  const data = bars('20,24,18,22 22,26,20,25 25,27,21,22 22,30,21,29 29,36,28,35 35,39,33,38 38,46,37,45 45,52,43,50');
  const paint = r => {
    const entry = 29, stop = 21, target = entry + (entry - stop) * r;
    box.replaceChildren(chart(data, [['box', 3, 7, stop, entry, '', 'down'], ['box', 3, 7, entry, target, '', 'up'], ['line', target, 3, 7, 'Target', 'up'], ['line', entry, 3, 7, 'Entry', 'ink'], ['line', stop, 3, 7, 'Stop', 'down']], { height: 200, range: [17, 54], label: 'Entry, stop and target' }));
    line.textContent = `Risk $100 to make $${Math.round(r * 100)}. That is ${r}R.`;
  };
  paint(2);
  return h('div', { class: 'toy' }, box, h('input', { type: 'range', min: 1, max: 3, step: .5, value: 2, 'aria-label': 'How far the target is', oninput: e => paint(+e.target.value) }), line);
}

const SWING = '100,102,99,101 101,104,100,103 103,108,102,106 106,107,103,104 104,105,101,102 102,103,97,99 99,102,98,101 101,105,100,104 104,111,103,109 109,110,105,106 106,107,102,103 103,104,100,101 101,106,101,105';
const UP = '10,16,9,15 15,22,14,20 20,21,15,16 16,17,13,15 15,24,14,23 23,30,22,28 28,29,22,23 23,25,20,22 22,33,21,31 31,38,30,36';
const DOWN = '90,91,84,85 85,86,78,80 80,85,79,84 84,87,83,85 85,86,76,77 77,78,70,72 72,78,71,77 77,80,75,78 78,79,67,69 69,70,62,64';
const FLAT = '20,28,19,26 26,27,21,22 22,23,18,20 20,28,19,26 26,27,21,22 22,24,18,20 20,28,19,26 26,27,21,22 22,23,18,21';
const BOS = '10,16,9,15 15,24,14,22 22,23,17,18 18,19,14,16 16,21,15,20 20,23,19,22 22,30,21,29 29,33,27,32';
const CHOCH = '10,18,9,17 17,25,16,23 23,24,18,19 19,32,18,30 30,38,29,36 36,37,30,31 31,32,28,30 30,44,29,42 42,46,40,41 41,42,33,34 34,35,23,25';
const SWEEP = '20,22,14,15 15,18,10,17 17,24,16,22 22,23,18,19 19,20,13,14 14,15,6,13 13,22,12,21 21,28,20,27';
const ZONE = '30,33,28,31 31,34,29,30 30,32,26,27 27,42,26,41 41,48,38,47 47,49,42,44 44,45,31,33 33,46,32,45';
const pic = (data, marks, opts) => () => chart(bars(data), marks, opts);

export const LESSONS = [
  { id: 'market', title: 'Buyers and sellers', sub: 'Why price moves at all',
    show: () => [say('Every trade has a buyer and a seller. Price moves toward whoever is in more of a hurry. Drag to see it.'), tugOfWar()],
    tasks: [choose('Buyers are rushing to get in. What does price do?', null, ['Goes up', 'Goes down', 'Stays put'], 'Goes up', 'They keep paying more, so price rises.'),
      choose('You think price will fall. What do you do?', null, ['Buy', 'Sell'], 'Sell', 'Selling first and buying back lower is called going short. Buying first is going long.')] },
  { id: 'candles', title: 'Reading a candle', sub: 'Open, high, low, close',
    show: () => [say('One candle is one slice of time. Green closed higher than it opened. Red closed lower.'), h('div', { class: 'pair' }, h('figure', {}, anatomy({ up: true }), h('figcaption', {}, 'Green: buyers won')), h('figure', {}, anatomy({ up: false }), h('figcaption', {}, 'Red: sellers won'))),
      terms([['Body', 'Open to close. Who won the slice of time.'], ['Wick', 'How far price went and came back.']])],
    tasks: [tapPart('Tap the body of this candle.', 'body', 'The body is the part between the open and the close.'),
      tapPart('Tap the part that shows the highest price reached.', 'high', 'The tip of the upper wick is the high.'),
      tapCandle('Tap the candle where buyers won by the most.', '50,54,48,52 52,53,46,47 47,49,45,48 48,66,47,64 64,67,60,62', [3], [], [['tag', 3, 'Strongest', 'above']], 'The biggest green body.')] },
  { id: 'timeframes', title: 'Timeframes', sub: 'Zooming in and out',
    show: () => [say('A 5 minute chart makes a new candle every 5 minutes. A 1 hour chart, every hour.'), zoomTf(),
      terms([['Higher timeframe', 'H4 or M30. Shows the direction and the important places.'], ['Lower timeframe', 'M1 to M5. Shows the exact moment to enter.']])],
    tasks: [choose('How many 5 minute candles make one 15 minute candle?', null, ['3', '5', '15'], '3', 'Three times five is fifteen.'),
      choose('Where do you look first for the overall direction?', null, ['A higher timeframe', 'The 1 minute chart'], 'A higher timeframe', 'Big picture first, then zoom in.')] },
  { id: 'swings', title: 'Swing highs and swing lows', sub: 'The turning points',
    show: () => [say('Price zigzags. The peaks are swing highs. The dips are swing lows.'), chart(bars(SWING), [['path', [[0, 99], [2, 108], [5, 97], [8, 111], [11, 100], [12, 106]]], ['tag', 2, 'Swing high', 'above'], ['tag', 5, 'Swing low', 'below'], ['tag', 8, 'Swing high', 'above'], ['tag', 11, 'Swing low', 'below']], { height: 220 }),
      say('A peak counts once three candles in a row fail to beat it.')],
    tasks: [tapCandle('Tap a swing high.', SWING, [2, 8], [], [['tag', 2, 'Swing high', 'above'], ['tag', 8, 'Swing high', 'above']], 'Both peaks count. Nothing beside them went higher.'),
      tapCandle('Now tap a swing low.', SWING, [5, 11], [], [['tag', 5, 'Swing low', 'below'], ['tag', 11, 'Swing low', 'below']], 'The bottom of each dip.')] },
  { id: 'trend', title: 'Trend', sub: 'HH, HL, LH, LL',
    show: () => [h('div', { class: 'quad' },
      h('figure', {}, chart(bars(UP), [['tag', 5, 'HH'], ['tag', 7, 'HL', 'below']], { height: 130, width: 170 }), h('figcaption', {}, h('b', {}, 'Uptrend'), h('span', {}, 'Higher highs and higher lows. Look for buys.'))),
      h('figure', {}, chart(bars(DOWN), [['tag', 5, 'LL', 'below'], ['tag', 7, 'LH']], { height: 130, width: 170 }), h('figcaption', {}, h('b', {}, 'Downtrend'), h('span', {}, 'Lower highs and lower lows. Look for sells.')))),
      terms([['HH / HL', 'Higher high, higher low'], ['LH / LL', 'Lower high, lower low'], ['Range', 'Turning at the same prices. Wait.']])],
    tasks: [choose('What is this?', pic(DOWN, []), ['Uptrend', 'Downtrend', 'Range'], 'Downtrend', 'Each peak and dip is lower than the last.'),
      choose('And this?', pic(FLAT, []), ['Uptrend', 'Downtrend', 'Range'], 'Range', 'Same ceiling, same floor. No side yet.'),
      choose('And this?', pic(UP, []), ['Uptrend', 'Downtrend', 'Range'], 'Uptrend', 'Higher highs and higher lows.')] },
  { id: 'structure', title: 'BOS and CHoCH', sub: 'Carrying on, or turning',
    show: () => [say('A break of structure (BOS) is a candle closing past the last swing, with the trend.'), chart(bars(BOS), [['line', 24, 1, 6, 'Old swing high'], ['tag', 6, 'BOS', 'above', 'up']], { height: 190 }),
      say('A change of character (CHoCH) is the first close past a swing against the trend.'), chart(bars(CHOCH), [['line', 28, 6, 10, 'Higher low', 'down'], ['tag', 10, 'CHoCH', 'below', 'down']], { height: 190 })],
    tasks: [tapCandle('Tap the candle that broke structure (closed above the line).', BOS, [6], [['line', 24, 1, 7, 'Swing high']], [['tag', 6, 'BOS', 'above', 'up']], 'The first close above the old high.'),
      tapCandle('This uptrend is turning. Tap the candle that changed character.', CHOCH, [10], [['line', 28, 6, 10, 'Last higher low', 'down']], [['tag', 10, 'CHoCH', 'below', 'down']], 'First close below the last higher low.')] },
  { id: 'liquidity', title: 'Liquidity and sweeps', sub: 'Why price pokes and snaps back',
    show: () => [say('Traders park stop orders just past obvious highs and lows. That pile of orders is liquidity.'), chart(bars(SWEEP), [['line', 10, 1, 7, 'Stops rest below'], ['tag', 5, 'Sweep', 'below', 'up']], { height: 200 }),
      terms([['Sweep', 'A wick runs the level, the candle closes back.'], ['Break', 'The candle body closes past the level.']])],
    tasks: [tapCandle('Tap the candle that swept the stops.', SWEEP, [5], [['line', 10, 1, 7, 'Swing low']], [['tag', 5, 'Sweep', 'below', 'up']], 'Its wick went under the line, but it closed back above.'),
      choose('A candle body CLOSES below a swing low. That is a...', null, ['Sweep', 'Break'], 'Break', 'Wick and close back is a sweep. A close beyond is a break.')] },
  { id: 'zones', title: 'Order blocks and gaps', sub: 'Places price comes back to',
    show: () => [say('A hard push leaves footprints. The last red candle before a push up is an order block. The space the push jumped over is a fair value gap.'),
      chart(bars(ZONE), [['box', 2, 6, 26, 32, 'Order block', 'key'], ['box', 2, 4, 32, 38, 'Gap', 'up']], { height: 220 }),
      terms([['Demand', 'A zone where buyers stepped in.'], ['Supply', 'A zone where sellers stepped in.'], ['FVG', 'Three candles where the outer wicks do not touch.']])],
    tasks: [tapCandle('Tap the order block: the last red candle before the push up.', ZONE, [2], [], [['box', 2, 7, 26, 32, 'Order block']], 'Right before the big green candle.'),
      tapCandle('Tap the middle candle of the fair value gap.', ZONE, [3], [], [['box', 2, 4, 32, 38, 'Gap', 'up']], 'The wicks either side of it do not overlap.')] },
  { id: 'risk', title: 'Stop, target and R', sub: 'Know your risk before you click',
    show: () => [say('A stop gets you out when you are wrong. A target takes profit. R is what you risk. Drag the target.'), rToy(),
      terms([['Entry', 'The price you get in.'], ['Stop', 'Where the idea is proven wrong.'], ['2R', 'You make twice what you risked.']])],
    tasks: [choose('You risk $100 and make $250. That is...', null, ['2.5R', '250R', '0.4R'], '2.5R', '$250 divided by $100.'),
      choose('When do you decide where the stop goes?', null, ['Before entering', 'Once it moves against you'], 'Before entering', 'A stop chosen in a panic is not a stop.')] },
];

const B = () => (state.basics ||= { ok: {}, done: 0 });
export const basicsDone = () => !!state.basics?.done;
export const basicsCount = () => LESSONS.filter(l => state.basics?.ok?.[l.id]).length;
function tick(id, on = true) {
  const b = B();
  if (on) b.ok[id] ||= Date.now(); else delete b.ok[id];
  if (!b.done && basicsCount() === LESSONS.length) b.done = Date.now();
  save();
}
const leave = () => { location.hash = state.onboarded ? '#/' : '#/welcome'; };

export function basicsView(root, { id }) {
  const lesson = LESSONS.find(l => l.id === id);
  if (lesson) return lessonView(root, lesson);
  const box = h('div');
  const paint = () => {
    const n = basicsCount(), all = n === LESSONS.length, first = LESSONS.find(l => !B().ok[l.id]);
    box.replaceChildren(
      h('div', { class: 'progress', role: 'progressbar', 'aria-valuenow': n, 'aria-valuemax': LESSONS.length, 'aria-label': 'Lessons finished' }, h('i', { style: `width:${n / LESSONS.length * 100}%` })),
      h('p', { class: 'sub' }, `${n} of ${LESSONS.length} checked off`),
      all ? h('button', { type: 'button', class: 'btn primary wide', onclick: () => { B().done ||= Date.now(); save(); leave(); } }, basicsDone() && state.onboarded ? 'Back to the app' : 'Enter the app', icon('next', 16))
        : h('a', { class: 'btn primary wide', href: `#/basics/${first.id}` }, n ? `Continue: ${first.title}` : 'Start lesson 1', icon('next', 16)),
      h('ol', { class: 'basics-list' }, LESSONS.map((l, i) => {
        const done = !!B().ok[l.id];
        return h('li', { class: done ? 'done' : '' },
          h('button', { type: 'button', class: 'tickbox', role: 'checkbox', 'aria-checked': String(done), 'aria-label': `I know ${l.title}`, title: done ? 'Checked off' : 'I already know this', onclick: () => { tick(l.id, !done); paint(); } }, done ? icon('check', 16) : ''),
          h('a', { href: `#/basics/${l.id}` }, h('span', {}, h('b', {}, `${i + 1}. ${l.title}`), h('small', {}, l.sub)), icon('next', 16)));
      })),
      all || basicsDone() || state.skipBasics ? '' : h('button', { type: 'button', class: 'btn quiet wide', onclick: () => { state.skipBasics = true; save(); location.hash = '#/'; } }, 'Skip for now and look around'),
      all ? '' : h('p', { class: 'sub center' }, 'Already know one? Tick its box. New to trading? Go through them: every strategy uses these words.'));
  };
  root.append(head('Start here: the basics', 'Nine short lessons, mostly pictures. About ten minutes.', basicsDone() ? '#/learn' : null), box);
  paint();
}

function lessonView(root, l) {
  const i = LESSONS.indexOf(l), next = LESSONS[i + 1];
  let at = -1;
  const body = h('div'), dots = h('div', { class: 'dots-row', 'aria-hidden': 'true' });
  const paint = () => {
    dots.replaceChildren(...[...Array(l.tasks.length + 1)].map((_, k) => h('i', { class: k <= at + 1 ? 'on' : '' })));
    window.scrollTo(0, 0);
    if (at < 0) {
      body.replaceChildren(panel(...l.show()), h('button', { type: 'button', class: 'btn primary wide', onclick: () => { at = 0; paint(); } }, 'Now you try', icon('next', 16)));
      return;
    }
    const task = l.tasks[at], out = h('div', { 'aria-live': 'polite' });
    const done = why => {
      const last = at === l.tasks.length - 1;
      if (last) tick(l.id);
      out.replaceChildren(h('div', { class: 'feedback good' }, h('strong', {}, 'Yes!'), h('p', {}, why)),
        h('button', { type: 'button', class: 'btn primary wide', onclick: () => { if (!last) { at++; return paint(); } location.hash = next && !state.basics.done ? `#/basics/${next.id}` : '#/basics'; } },
          last ? (next && !state.basics.done ? `Next: ${next.title}` : 'Finish') : 'Next', icon('next', 16)));
      out.scrollIntoView({ block: 'nearest' });
    };
    const miss = () => out.replaceChildren(h('div', { class: 'feedback bad' }, h('strong', {}, 'Not that one'), h('p', {}, 'Try again.')));
    body.replaceChildren(panel(h('p', { class: 'ask' }, task.q), task.mount(done, miss)), out,
      h('button', { type: 'button', class: 'btn quiet wide', onclick: () => { at = -1; paint(); } }, 'See the lesson again'));
  };
  root.append(h('div', { class: 'lesson-top' }, h('a', { href: '#/basics' }, icon('back', 15), 'All basics'), h('span', {}, `Lesson ${i + 1} of ${LESSONS.length}`)),
    head(l.title, l.sub), dots, body,
    h('button', { type: 'button', class: 'btn quiet wide', onclick: () => { tick(l.id); toast('Checked off'); location.hash = next && !state.basics.done ? `#/basics/${next.id}` : '#/basics'; } }, 'I know this. Check it off'));
  paint();
}
