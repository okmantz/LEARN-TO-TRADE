// The course: every strategy as named phases, and a full lesson for every step on the path.
// Words only. journey.js draws it; path.js decides what counts as passed.

// [phase name, one line about it, step ids in order]
export const COURSE = {
  dtr: [
    ['Direction', 'Which way are you allowed to trade?', ['trend', 'macro', 'h4']],
    ['Location', 'Where on the chart do you wait?', ['mid']],
    ['Trigger', 'What has to happen there, and how to measure it', ['disp', 'fib']],
    ['Entry', 'Spot the whole setup and act on the exact candle', ['half']],
    ['Manage', 'Stop, target, size and the halfway rule', ['risk']],
    ['Put it together', 'Prove you can run the whole thing', ['rules', 'guided', 'solo', 'replay']],
  ],
  m15: [
    ['Read structure', 'Swings and trend: your only side', ['swings', 'trend']],
    ['Turns', 'How you know price has turned', ['breaks']],
    ['Location', 'Where on the chart do you wait?', ['liquidity', 'ob', 'fvg']],
    ['Spot it', 'Recognize the whole setup and act on it', ['spot']],
    ['Manage', 'Stop, target and size', ['risk']],
    ['Put it together', 'Prove you can run the whole thing', ['rules', 'guided', 'solo', 'replay']],
  ],
  orb: [
    ['The range', 'The box everything is measured from', ['range']],
    ['The breakout', 'The one signal', ['break']],
    ['Spot it', 'Recognize the whole setup and act on it', ['spot']],
    ['Manage', 'Stop, target and size', ['risk']],
    ['Put it together', 'Prove you can run the whole thing', ['rules', 'guided', 'solo', 'replay']],
  ],
  mslsd: [
    ['Read structure', 'Swings, trend and turns', ['swings', 'trend', 'breaks']],
    ['Location', 'Liquidity and the zone', ['liquidity', 'ob']],
    ['Spot it', 'Recognize the whole setup and act on it', ['spot']],
    ['Manage', 'Stop, target and size', ['risk']],
    ['Put it together', 'Prove you can run the whole thing', ['rules', 'guided', 'solo', 'replay']],
  ],
};

// What a lesson holds. does: what this part decides. chart: timeframe to open. how: numbered actions.
// scene: [scene id, first step shown, last step shown]. figs: textbook pages. done: what you can say when you have it.
const L = (does, chart, how, extra = {}) => ({ does, chart, how, ...extra });

const DTR = {
  trend: L('Before any view, you see what price is already doing. It is context for your macro view, not an entry signal.', 'Daily, then H4',
    ['Mark the last few swing highs and swing lows.', 'Higher highs and higher lows: uptrend. Lower highs and lower lows: downtrend. Neither: range.', 'Only a candle CLOSE beyond the protected swing changes the trend. A wick does not.', 'Say it out loud: "the trend is up", "down" or "a range".'],
    { scene: ['trend'], miss: ['Calling a change of trend on a wick.', 'Reading the trend off M3. M3 is for the entry only.'], done: 'You can say up, down or range for any chart in a few seconds.' }),
  macro: L('The macro read is your one sentence view of where the market should go. It is the authority on direction: it chooses buys or sells.', 'News, then the higher timeframes',
    ['Write one sentence: "I am bullish because ..." or "I am bearish because ...". No sentence, no trade.', 'Bullish: you only look for buys, and only mark GREEN M30 candles.', 'Bearish: you only look for sells, and only mark RED M30 candles.', 'A lower timeframe moving against your macro is usually the pullback you are waiting for, not a reason to flip.', 'In the drills the macro is given to you, so you can practice the chart work.'],
    { miss: ['Flipping your view because one M3 candle moved against you.', 'Marking an M30 candle of the opposite color to your macro.'], done: 'You know which color of M30 candle to mark, and which to ignore.' }),
  h4: L('H4 tells you what phase price is in right now: already moving your way, pulling back, or turning back your way.', 'H4',
    ['Look at the two newest CLOSED H4 candles.', 'Delivering: the newest candle is carrying on in your macro direction.', 'Retracing: the newest candle closed against your macro. Price is still pulling back.', 'Resuming: a candle your way swallows the pullback candle. The pullback looks finished.', 'Unclear: none of the three. Do not force a label.', 'Delivering or resuming supports the trade. A deep retracement with no sign of resuming means wait.'],
    { figs: ['dtr-h4'], miss: ['Judging a candle before it has closed.', 'Using H4 to pick the direction. Macro picks the direction. H4 only says the phase.'], done: 'You can name the phase: delivering, retracing, resuming or unclear.' }),
  mid: L('This is your location. DTR only looks for a trade when price comes back to the middle of the body of a big M30 candle that agrees with your macro.', 'M30',
    ['Scroll back over the last few days.', 'Find a BIG candle that agrees with your macro (green if bullish, red if bearish). It should stand out from the candles around it.', 'Midpoint = (open + close) / 2. Leave the wicks out.', 'Mark that price. Example: open 100, close 120, midpoint 110.', 'Now wait for price to come back to it. It can take hours or days. Until then there is nothing to do.'],
    { scene: ['midpoint', 0, 1], figs: ['dtr-m30-candles', 'dtr-midpoints', 'dtr-targets'], miss: ['Using high and low instead of open and close.', 'Marking small candles, so the chart fills with lines.', 'Entering just because price arrived. Arriving is not a signal.'], done: 'You can pick the candle and draw a line at its midpoint.' }),
  disp: L('Price is at your level. Now it has to push away from it with force, in your direction. That push is the displacement.', 'M3',
    ['Drop to the M3 chart once price reaches your M30 midpoint.', 'Look for a run of large bodies, little overlap, moving away from the level your way.', 'It must start at your level. A push somewhere else is not your setup.', 'Slow, overlapping, small candles are not a displacement. Keep waiting.', 'Breaking a previous M3 swing adds confidence but is not required.'],
    { scene: ['dtrbuy', 0, 0], figs: ['dtr-displacement'], miss: ['Entering during the push. Chasing it is the most expensive mistake in DTR.', 'Accepting a weak, overlapping drift as displacement.'], done: 'You can point at the leg, and say where it starts and where it ends.' }),
  fib: L('You measure the displacement with a fib so you know the half way price: the 0.50.', 'M3',
    ['Wait until the displacement has finished (price has stopped making new extremes).', 'Fib from BODY to BODY, not wick to wick.', 'Buy: drag from the lowest body where the leg starts up to the highest body where it ends.', 'Sell: drag from the highest body where the leg starts down to the lowest body where it ends.', '1.00 is the start of the leg, 0.00 is the end. Keep only 0, 0.50 and 1.', 'Example: a leg from 100 to 120 has its 0.50 at 110.'],
    { scene: ['dtrbuy', 1, 1], figs: ['dtr-fib'], miss: ['Fibbing wick to wick.', 'Drawing before the leg is finished, so the 0.50 moves.', 'Fibbing the whole session instead of the one leg that left your level.'], done: 'You can draw the fib and read the 0.50 without help.' }),
  half: L('This is the entry. Price pulls back to the 0.50, and a completed M3 candle has to close back your way before you do anything.', 'M3',
    ['Watch the 0.50. Do not rest a limit order there.', 'Price touches it: that is not the entry yet.', 'Wait for a candle in your direction to CLOSE back on your side of the 0.50 (above for a buy, below for a sell). Enter then.', 'Price closing past the 0.50 and then reclaiming it is still alive.', 'Canceled: a candle closes beyond the start of the whole leg.', 'Missed: price never comes back to the 0.50, or the rejection candle has already run far from it. Do not chase.'],
    { scene: ['dtrbuy', 2, 3], figs: ['dtr-entries', 'dtr-past-50', 'dtr-invalid'], miss: ['Entering on the touch before the candle closes.', 'Chasing after price has left the 0.50.', 'Holding on to a setup after the leg start was closed through.'], done: 'For any candle you can say: enter, keep waiting, or canceled.' }),
  risk: L('Before you click, you know where you are wrong, where you get paid, and how big to trade.', 'M3 for the stop, M30 for the target',
    ['Stop: two ticks past the BODY of the confirmation candle (below for a buy, above for a sell). If that candle has a skinny body and a long wick, go past the wick.', 'Target: the nearest M30 swing ahead that has not been traded through. No visible target, or one right in front of price: no trade. There is no fixed reward ratio.', 'Size: money you can afford to lose, divided by (stop distance x point value). Round down. The practice shows the contract count for your stop.', 'Halfway = (entry + target) / 2. When price gets there, move your stop to your entry.', 'This is the DTR Full Course rule (lessons 6.3 and 7.1). Your handbooks also describe a stop beyond the whole rejection candle or the leg start; those are wider variants. Never move a stop further away.'],
    { scene: ['dtrbuy', 4, 6], figs: ['dtr-halfway'], miss: ['Trading within 1 to 2 hours after a major report.', 'Choosing the size first and the stop second.', 'Moving the stop further away once the trade is on.', 'Forgetting the halfway rule.'], done: 'You can place the stop and target on a chart and move to breakeven at halfway.' }),
};

const SHARED = {
  swings: L('Swings are the turning points. Trend, breaks and liquidity are all measured from them.', 'The strategy timeframes',
    ['A swing high is confirmed when three candles in a row fail to go above it.', 'A swing low is confirmed when three candles in a row fail to go below it.', 'Highs and lows alternate. Compare each with the last of its kind: HH, LH, HL or LL.'],
    { scene: ['swings'], done: 'You can label a chart HH, HL, LH, LL.' }),
  trend: L('The trend decides which side you are allowed to trade.', 'The higher timeframe',
    ['Higher highs and higher lows: up. Lower highs and lower lows: down. Neither: range.', 'The protected swing is the one the last break of structure launched from.', 'Only a candle CLOSE beyond the protected swing changes the trend.'],
    { scene: ['trend'], done: 'You can say up, down or range, and point at the swing that would change it.' }),
  breaks: L('A break tells you price has turned or is continuing. A sweep tells you it only hunted stops.', 'The entry timeframe',
    ['A candle that CLOSES beyond a swing is a break.', 'A wick through the swing that closes back is a sweep, not a break.', 'A break with the trend is a break of structure (BOS). Against the trend it is a change of character (CHoCH).'],
    { scene: ['bos'], done: 'You can tell BOS, CHoCH and sweep apart.' }),
  liquidity: L('Stop orders rest above highs and below lows. When price runs them and snaps back, the turn often follows.', 'M15',
    ['Mark equal highs and lows, session highs and lows, and yesterday\u2019s high and low.', 'A sweep runs the level with a wick and closes back on the original side.', 'No sweep or point of interest, no trade.'],
    { scene: ['sweep'], done: 'You can mark the level and spot the candle that swept it.' }),
  ob: L('The order block is where you enter. A wrong box means a wrong entry and a wrong stop.', 'M15, then M1',
    ['Find a big displacement candle that broke a swing and left a gap.', 'Step left: the small cluster just before it is the block, drawn wick to wick.', 'Once price has revisited it, it is no longer fresh.'],
    { scene: ['ob'], done: 'You can box the block and say if it is fresh, tapped or broken.' }),
  fvg: L('A fair value gap is a second place to enter from on the 1m.', 'M1 to M5',
    ['Take three candles. The wicks of the first and third do not overlap.', 'The box runs from wick to wick across that gap.'],
    { scene: ['fvg'], done: 'You can box a gap correctly.' }),
};

export const LESSONS = {
  dtr: DTR,
  m15: { ...SHARED,
    spot: L('One real chart, one question: is the whole M15 Pro Trend setup there, and on which candle do you act?', 'M15, then 1m',
      ['Mark the M15 swings first: they give you the only side you may trade.', 'Find the sweep or point of interest, then the 1m break and the order block or gap.', 'Press Next candle and watch each one close.', 'Press Buy now or Sell now on the candle that completes the setup. If it never completes, press No trade.', 'Read the marked-up chart afterward, tap each rule to see it, then log the ones worth keeping to My trades.'],
      { miss: ['Trading against the M15 trend.', 'Acting on the sweep before the 1m break.'], done: 'You act on the completing candle, and stay out when the setup never completes.' }),
    risk: L('Know where you are wrong and where you get paid before you click.', 'M1 and M15',
      ['Stop: just beyond the swing you entered from.', 'Target: the nearest untaken M15 swing or session level. 1:3 is the aim, 1:1 the floor. Under 1:1, pass.', 'Size: money you can lose divided by (stop distance x point value). Round down.', 'Take half off halfway. Move to breakeven after the entry swing breaks.'],
      { scene: ['risk'], done: 'You can place the stop and target on a chart and manage the trade.' }) },
  orb: {
    range: L('Every price in this strategy is measured from the opening range box.', '5m',
      ['Wait for 09:45 New York time.', 'Box the highest high and lowest low of 09:30 to 09:45: three 5m candles.', 'The range must be green overall to buy, red overall to sell.'],
      { scene: ['orb', 0, 1], done: 'You can box the range and say which side its color allows.' }),
    break: L('Only a candle CLOSE outside the range counts, and only the first one.', '5m, plus the daily for the filter',
      ['Trend filter: yesterday\u2019s close above its 20 day average allows buys only, below allows sells only.', 'Take the first 5m candle that closes outside the range, by 11:00.', 'A wick outside is nothing.', 'If the first close is the other way, stand down for the day.', 'Too far gone (more than half the range past the edge): skip.'],
      { scene: ['orb', 2, 3], done: 'You can say trade or stand down, and why.' }),
    spot: L('One real chart, one question: is this an opening range breakout you should take?', '5m, plus the daily',
      ['Box 09:30 to 09:45 and note its color.', 'Check the daily filter, then wait for the first 5m close outside the box.', 'Press Next candle and watch each one close.', 'Press Buy now or Sell now on the candle that completes the setup. If it never completes, press No trade.', 'Read the marked-up chart afterward, tap each rule to see it, then log the ones worth keeping to My trades.'],
      { miss: ['Acting on a wick outside the range.', 'Buying a red range or selling a green one.'], done: 'You act on the completing candle, and stay out when the setup never completes.' }),
    risk: L('The ORB plan is fixed, so there is nothing to decide in the moment.', '5m',
      ['Stop: one tick beyond the other side of the range.', 'Target: half of your risk (0.5R).', 'Set both at once. Flat at 16:00. One trade a day.', 'Size: money you can lose divided by (stop distance x point value). Round down.'],
      { scene: ['orb', 4, 4], done: 'You can place the stop and target on a chart, then leave them alone.' }) },
  mslsd: { ...SHARED,
    liquidity: L(SHARED.liquidity.does, '15m', SHARED.liquidity.how, SHARED.liquidity),
    ob: L(SHARED.ob.does, '15m, then 1m', SHARED.ob.how, SHARED.ob),
    spot: L('One real chart, one question: is the whole MS-LSD sequence there, and on which candle do you act?', '15m, then 1m',
      ['Get the bias from the higher timeframe, then mark the 15m zone.', 'Wait for the sweep, then the 1m change of character.', 'Press Next candle and watch each one close.', 'Press Buy now or Sell now on the candle that completes the setup. If it never completes, press No trade.', 'Read the marked-up chart afterward, tap each rule to see it, then log the ones worth keeping to My trades.'],
      { miss: ['Entering at the zone before price has swept.', 'Acting without a change of character.'], done: 'You act on the completing candle, and stay out when the setup never completes.' }),
    risk: L('Know where you are wrong and where you get paid before you click.', '1m and 15m',
      ['Stop: just beyond the 1m zone.', 'Target: the previous 15m swing. 1:3 is the aim, 1:1 the floor.', 'Size: money you can lose divided by (stop distance x point value). Round down.', 'Breakeven after a new 5m swing, then trail behind each one.'],
      { scene: ['mslsd', 4, 6], done: 'You can place the stop and target on a chart and manage the trade.' }) },
};

const END = key => ({
  rules: L('The whole rule list, run on real charts before you trade without help.', 'Real charts',
    ['Read the chart, then tick only the rules it really meets.', 'Make the call: one missing rule is enough to skip.', 'After a miss, tap the rule to see it drawn on the chart.'], { done: 'You get the call right with no more than one tick wrong.' }),
  guided: L('Every step you learned, in order, on a real chart. The coach asks one question at a time, then you make the call.', key === 'dtr' ? 'H4, M30, M3' : 'Real charts',
    ['Answer each question by tapping the chart or a button.', 'Stuck? Open "How to find it" or tap "Show me".', 'Pass: 4 of your last 5 final calls correct.'], { done: 'You can walk a chart from direction to plan.' }),
  solo: L('Same rules, no coach. Buy, sell or wait, with your own stop and target.', 'Real charts',
    ['Run the phases of this course in order in your head.', 'If any one is missing, press Wait and say which one.', 'Pass: 7 of your last 10 reads correct.'], { done: 'You wait when a rule is missing, and act when all are there.' }),
  replay: L('Full real sessions, candle by candle. This is where patience gets built.', 'Replay',
    ['Run a session and take only complete setups.', 'Read the grade after every trade.', 'Pass: 5 replay trades with this strategy.'], { done: 'You have finished the course. Keep your reps up.' }),
});

export const lesson = (key, id) => LESSONS[key]?.[id] || END(key)[id];
export const phaseOf = (key, id) => COURSE[key].findIndex(p => p[2].includes(id));
