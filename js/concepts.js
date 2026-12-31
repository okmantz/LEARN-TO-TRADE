// Concept lessons. Definitions match js/engine.js, so what you read is what the drills grade.
// C(id, group, title, one-line summary, links, body)
const C = (id, group, title, short, links, body) => ({ id, group, title, short, ...links, ...body });

export const GROUPS = ['Foundations', 'Market structure', 'Liquidity', 'Zones', 'Strategy tools'];

export const CONCEPTS = [
C('candles', 'Foundations', 'Candles, timeframes and contracts', 'What each candle records, and what one point is worth.',
  { scene: 'candles', drills: ['rmath'], yt: 'lMpPVd1N11I' }, {
  what: `<p>A candle compresses a period of trading into four prices: <b>open</b>, <b>high</b>, <b>low</b> and <b>close</b>. The <b>body</b> runs from open to close. The <b>wicks</b> reach the highest and lowest prices traded. A candle that closes above its open is bullish; below its open, bearish.</p>
<p>The timeframe is the length of the period. One 15m candle contains fifteen 1m candles: its open is the first one's open, its close the last one's close, its high and low the extremes of all fifteen.</p>
<table><tr><th>Contract</th><th>Dollars per point</th><th>Smallest tick</th><th>One tick is worth</th></tr><tr><td>NQ / MNQ</td><td>$20 / $2</td><td>0.25</td><td>$5 / $0.50</td></tr><tr><td>ES / MES</td><td>$50 / $5</td><td>0.25</td><td>$12.50 / $1.25</td></tr><tr><td>GC / MGC</td><td>$100 / $10</td><td>0.10</td><td>$10 / $1</td></tr></table>`,
  why: `<p>Every rule in every strategy here is read from <b>closed</b> candles. A candle that is still forming can look like a breakout at minute 3 and close back inside at minute 5. Acting on the forming candle is one of the most common ways to take a trade that never existed.</p>`,
  find: ['Check which timeframe you are on before reading anything.', 'Look at the body first: it shows who won the period.', 'Look at the wicks second: they show prices that were tried and rejected.', 'Wait for the close before you call it.'],
  trade: `<p>Candles are not signals on their own. A big green candle into a supply zone and a big green candle out of a demand zone mean opposite things. Location first, then the candle.</p>`,
  mistakes: ['Treating a wick through a level as a break.', 'Reading a candle before it has closed.', 'Sizing with mini contract values while trading micros, or the reverse. Minis are 10 times larger.'],
  faq: [['Why learn on micros?', 'MNQ, MES and MGC move identically to the minis at one tenth of the dollar value, so a normal stop fits inside a small risk limit.'], ['Do the timeframes disagree?', 'Often. A 1m downtrend can be a small pullback inside a 15m uptrend. Each strategy tells you which timeframe decides direction and which only times the entry.']],
  quiz: [['The body of a candle spans', 'open to close', 'high to low', 'close to low'], ['MNQ is worth per point', '$2', '$20', '$5'], ['A 1H candle that has been open for 20 minutes', 'is still forming and can change completely', 'is already a valid signal', 'has a fixed high']] }),

C('risk', 'Foundations', 'Risk, position size and R', 'How many contracts to trade, and how to measure results.',
  { scene: 'risk', drills: ['plan-m15', 'plan-dtr'], yt: '4bv5c2hwNjA' }, {
  what: `<p><b>Risk</b> is what you lose if your stop is hit. <b>R</b> is that amount used as a unit: risk $200 and make $600, that is +3R; get stopped, that is -1R.</p>
<p class="note">Contracts = dollar risk ÷ (stop distance in points × dollars per point), rounded <b>down</b>.</p>
<p>Example: $500 risk, 25 point stop on MNQ. One contract risks 25 × $2 = $50, so you can trade 10.</p>`,
  why: `<p>R lets you compare trades of any size. It also gives you the only two numbers that decide whether a method makes money: how often you win and how much you win when you do.</p>
<p><b>Expectancy</b> = (win rate × average win in R) - (loss rate × average loss in R). At 1:2 you break even by winning 33.3% of the time; at 1:3, 25%. Costs push those break-even rates higher.</p>`,
  find: ['Decide where the trade is wrong. That is the stop.', 'Measure the distance from entry to stop in points.', 'Turn it into dollars for one contract.', 'Divide your risk limit by that, round down.', 'If the answer is 0, the trade is too big: use micros or skip it.'],
  trade: `<p>The stop is placed by the chart, and the size is adjusted to fit it. Never do it the other way round by squeezing the stop to fit the size you wanted.</p><p>On a prop account the number that matters is the distance to the drawdown floor, not the headline balance. A $50,000 evaluation with a $2,000 trailing drawdown is really a $2,000 account.</p>`,
  mistakes: ['Moving a stop further away to avoid being taken out.', 'Rounding contracts up.', 'Increasing size after a loss to win it back.', 'Judging a trade by whether it won instead of whether it followed the rules.'],
  faq: [['What risk percentage should I use?', 'The T58 material caps it at 1% of the account. With a trailing drawdown, many traders risk a smaller fraction of the drawdown per trade so that a normal losing streak cannot end the account.'], ['Is a high win rate enough?', 'No. Winning 80% of the time while losing 5R on each loser loses money.']],
  quiz: [['Stop costs $100 per contract, max risk $500', '5 contracts', '50 contracts', '1 contract'], ['Break-even win rate at 1:3 before costs', '25%', '33%', '50%'], ['A rule-breaking winner is', 'a bad trade', 'a good trade', 'proof of skill']] }),

C('orders', 'Foundations', 'Order types: market, limit and stop', 'How you get in, how you get out, and what can go wrong.',
  { drills: ['rmath'] }, {
  what: `<p>A <b>market order</b> fills now at the best price available. A <b>limit order</b> fills only at your price or better. A <b>stop order</b> waits until price reaches your level, then becomes a market order.</p>
<table><tr><th>You want to</th><th>Order</th><th>Where it sits</th></tr><tr><td>Buy lower than now</td><td>Buy limit</td><td>Below price</td></tr><tr><td>Buy a break upward</td><td>Buy stop</td><td>Above price</td></tr><tr><td>Sell higher than now</td><td>Sell limit</td><td>Above price</td></tr><tr><td>Sell a break downward</td><td>Sell stop</td><td>Below price</td></tr></table><p>A long is protected by a sell stop below and takes profit with a sell limit above. A short is the mirror image.</p>`,
  why: `<p>The order type decides what you can be sure of. A market order guarantees the fill but not the price. A limit guarantees the price but not the fill. A stop loss is a stop order, so in a fast market it can fill worse than your level. That gap is called <b>slippage</b>.</p>`,
  find: ['Decide whether getting in matters more than the exact price.', 'If price is where you want it, use a market order.', 'If you want price to come back to a zone, use a limit.', 'If you only want in once a level breaks, use a stop.', 'Set the stop loss at the same time as the entry, never afterward.'],
  trade: `<p>In the trade drills, drag the Entry line away from the current price to turn a market order into a limit or stop order. An order that price never reaches does not fill, and that is a normal result.</p>`,
  mistakes: ['Placing a buy limit above the market, which fills at once like a market order.', 'Entering first and adding the stop later.', 'Assuming a stop loss always fills at its exact price.'],
  faq: [['Why did my drill stop fill worse than my level?', 'The app adds one tick of slippage to market and stop fills so results are not flattering.']],
  quiz: [['To buy below the current price you place a', 'buy limit', 'buy stop', 'sell stop'], ['A long position is protected by a', 'sell stop below', 'sell limit above', 'buy stop above'], ['A market order guarantees', 'a fill, not a price', 'a price, not a fill', 'both']] }),

C('psychology', 'Foundations', 'Discipline and psychology', 'Patience, losing streaks and a routine you can repeat.',
  { yt: '4bv5c2hwNjA' }, {
  what: `<p>Trading psychology is mostly the gap between your plan and what you do while money is moving. The fix is not more willpower. It is fewer decisions made in the moment.</p>`,
  why: `<p>Even a real edge loses often. At a 40% win rate, a run of five or more losses in a row is close to certain over a few hundred trades. If a normal streak makes you change the rules, you never find out whether the rules worked.</p>`,
  find: ['Before the session: check the news calendar and mark your levels.', 'Write down your maximum loss and maximum number of trades.', 'Trade only a setup you can name out loud.', 'After a loss, step away for 30 minutes.', 'After the session, journal every trade and grade the decision.'],
  trade: `<p>Waiting is a position. The Wait button in trade drills is graded for exactly this reason: skipping a bad trade is worth as much practice as taking a good one.</p>`,
  mistakes: ['Revenge trading after a stop.', 'Entering because price is moving and you fear missing it.', 'Closing winners early and letting losers run.', 'Changing strategy after a few losses.'],
  faq: [['I hesitate on good setups. What helps?', 'Smaller size and more repetitions. Hesitation usually means the risk feels too large or the setup is not yet familiar.']],
  quiz: [['No setup appears all session. You', 'take no trade', 'take the closest thing', 'double size tomorrow'], ['Price is about to hit your stop. You', 'leave the stop where it is', 'move it further away', 'add to the position']] }),

C('sessions', 'Foundations', 'Sessions and time of day', 'Asia, London and New York windows, all in Eastern Time.',
  { scene: 'sessions', drills: ['orb'] }, {
  what: `<p>Futures trade almost around the clock, from 18:00 to 17:00 Eastern. The character of the market changes with who is awake.</p><table><tr><th>Window (ET)</th><th>Name used here</th></tr><tr><td>20:00 to 00:00</td><td>Asia</td></tr><tr><td>02:00 to 05:00</td><td>London</td></tr><tr><td>07:00 to 10:00</td><td>New York</td></tr><tr><td>09:30</td><td>New York cash open</td></tr></table><p>These are the course's session windows, not full exchange hours. Chicago time is one hour behind Eastern.</p>`,
  why: `<p>A finished session leaves a high and a low that many traders can see. Those prices collect stop orders, so later sessions often reach for them.</p>`,
  find: ['Mark the Asia high and low after 00:00.', 'Mark the London high and low after 05:00.', 'Mark yesterday\'s high and low.', 'At New York, ask which of these have been taken and which are still untouched.'],
  trade: `<p>Each strategy has a time rule. M15 Pro Trend trades 02:00 to 10:00. ORB starts after 09:45. MS-LSD skips Asian session setups.</p>`,
  mistakes: ['Reading chart times in local time and applying ET rules.', 'Marking a session high before the session has finished.', 'Trading straight into CPI, NFP or FOMC.'],
  faq: [['What about daylight saving?', 'The app converts automatically. The windows stay on New York wall-clock time all year.']],
  quiz: [['The London window used here is', '02:00 to 05:00 ET', '09:30 to 16:00 ET', '20:00 to 00:00 ET'], ['A session high is final', 'when the window closes', 'as soon as it prints', 'at midnight']] }),

C('swings', 'Market structure', 'Swing highs and swing lows', 'The turning points everything else is built from.',
  { scene: 'swings', drills: ['highs', 'lows'], example: { kind: 'swings', tf: 15 }, yt: '6VaSD6_a4kw' }, {
  what: `<p>A <b>swing high</b> is confirmed once <b>three candles in a row fail to go above it</b>. A <b>swing low</b> is confirmed once three candles fail to go below it. Highs and lows alternate. This is the rule used by the course SMC indicator.</p>`,
  why: `<p>Trend, break of structure and liquidity are all defined by swings. Counting a real pullback, not every one-candle wiggle, is what keeps two traders marking the same points.</p>`,
  find: ['Track the highest wick of the current move up.', 'Count the candles after it that fail to go higher. A new high restarts the count.', 'At three, mark the swing high.', 'Now track the lowest wick since that high, and count three the same way for the swing low.', 'Label each one against the last of its kind: HH or LH, HL or LL.'],
  trade: `<p>Swing points are where stops sit (under lows, over highs) and where structure is measured from. They are not entries by themselves.</p>`,
  mistakes: ['Marking a swing before the three candle pullback is complete.', 'Marking every one-candle wiggle.', 'Marking two swing highs in a row. Keep the higher one.'],
  faq: [['Why three candles?', 'It filters noise. It is the setting in the SMC indicator this app follows, so your TradingView chart and the drills agree.'], ['Do the three candles need to be red?', 'No. They only need to fail to make a new extreme.']],
  quiz: [['A swing high is confirmed', 'after three candles fail to go above it', 'while the candle forms', 'at the daily close'], ['Two swing highs with no swing low between them', 'cannot happen: highs and lows alternate', 'means a strong trend', 'makes both major']] }),

C('trend', 'Market structure', 'Trend: HH, HL, LH, LL', 'Higher highs and higher lows, lower highs and lower lows, or neither.',
  { scene: 'trend', drills: ['trend', 'pullback'], example: { kind: 'trend', tf: 15 }, yt: '6VaSD6_a4kw' }, {
  what: `<ul><li><b>Uptrend (bullish):</b> higher highs (HH) and higher lows (HL).</li><li><b>Downtrend (bearish):</b> lower highs (LH) and lower lows (LL).</li><li><b>Range:</b> highs stop at about the same price and so do lows. There is no trend to trade with until a close outside.</li></ul><p><b>Major and minor swings.</b> The <b>protected</b> low is the one that launched the last break to a new high (in a downtrend, the protected high launched the last break to a new low). Only a <b>close</b> beyond the protected swing changes the trend. Smaller swings inside a pullback break all the time: that is <i>internal</i> structure, and it does not flip the trend.</p><p>The phase builds in steps: <b>change of character</b> (the protected swing breaks), <b>trend confirmation</b> (one BOS after it), then <b>trending</b>.</p>`,
  why: `<p>Every strategy here starts by choosing a side. A good entry pattern against the higher-timeframe trend is usually just a pullback inside it.</p>`,
  find: ['Go to the timeframe your strategy names.', 'Mark confirmed swings with the three candle pullback rule.', 'Compare the last two highs and the last two lows. Level on both sides means a range.', 'Mark the protected swing: the one the last break of structure launched from.', 'The trend holds until a candle closes beyond it.'],
  trade: `<p>In an uptrend look for longs from higher lows. In a downtrend look for shorts from lower highs. In a range, trade nothing or only the edges. A fresh change of character with no further break yet is the least proven.</p>`,
  mistakes: ['Flipping bias because a minor swing inside a pullback broke.', 'Calling a trend change from a wick.', 'Calling a trend from one big candle.', 'Forcing a trend onto a range.'],
  faq: [['When does an uptrend end?', 'At a close below the protected higher low: a change of character. The new downtrend is confirmed by a further break of structure downward.'], ['My indicator prints CHoCH more often than this lesson does. Why?', 'The indicator marks internal structure: every confirmed swing, big or small. The trend drills, MS-LSD and M15 Pro Trend take direction from the protected swing. Both are useful, but only the second is your bias.']],
  quiz: [['An uptrend changes character when', 'a candle closes below the protected low', 'a minor low inside a pullback breaks', 'a wick dips under a low'], ['Highs level with highs and lows level with lows is', 'a range', 'an uptrend', 'a change of character']] }),

C('bos', 'Market structure', 'Break of structure (BOS)', 'A close beyond a swing, in the direction of the trend.',
  { scene: 'bos', drills: ['bos', 'tap-choch'], setup: 'm15', example: { kind: 'structure', tf: 15 }, yt: '6VaSD6_a4kw' }, {
  what: `<p>A <b>bullish BOS</b> prints when a candle <b>closes</b> above the most recent confirmed swing high while structure is bullish. A <b>bearish BOS</b> is a close below the most recent swing low while structure is bearish.</p>`,
  why: `<p>It is evidence of continuation: the side in control was able to push price to a new extreme and hold it there at the close.</p>`,
  find: ['Know the current trend first.', 'Draw a line from the last swing high (uptrend) or low (downtrend).', 'Watch for a candle body to close past the line.', 'Only the first close through a level counts.'],
  trade: `<p>A BOS is not an entry. Entering on the breaking candle usually means a wide stop. Common practice is to wait for the pullback into the order block or gap that the breaking move left behind.</p>`,
  mistakes: ['Calling a wick a BOS.', 'Counting each later close above the same level as another BOS.', 'Chasing the breakout candle.'],
  faq: [['BOS or CHoCH: how do I tell?', 'Direction relative to the trend. With the trend is BOS. Against it is CHoCH.'], ['How often does a wick fail to become a close?', 'Often. In the app data, only about half of the daily breaks of the prior day\'s high or low also close beyond it. Never treat one as the other.']],
  quiz: [['A BOS requires', 'a candle close beyond the swing', 'a wick beyond the swing', 'two green candles'], ['A bullish BOS happens', 'in the direction of a bullish structure', 'against the trend', 'only at the open']] }),

C('choch', 'Market structure', 'Change of character (CHoCH)', 'The first close against the trend.',
  { scene: 'choch', drills: ['bos', 'tap-choch'], setup: 'mslsd', example: { kind: 'structure', tf: 15 } }, {
  what: `<p>In an uptrend, a <b>CHoCH</b> is a candle closing below the last higher low. In a downtrend, a candle closing above the last lower high. Some material calls this a market structure shift (MSS).</p>`,
  why: `<p>It is the earliest structural sign that control may be changing. It is a warning, not proof. A trend is confirmed in the new direction only after a further BOS.</p>`,
  find: ['Identify the trend.', 'Mark the swing that protects it: the last higher low, or the last lower high.', 'Wait for a close through it.', 'A wick through it that closes back is a sweep, not a CHoCH.'],
  trade: `<p>In MS-LSD and M15 Pro Trend, a 1m CHoCH is the trigger that the pullback is over and the higher-timeframe direction is resuming. In that use, the CHoCH is <i>against the pullback</i> and <i>with</i> the higher timeframe.</p>`,
  mistakes: ['Trading a 1m CHoCH with no higher-timeframe reason.', 'Using a minor wiggle instead of the swing that actually protects the trend.', 'Reversing the higher-timeframe bias because of a low-timeframe CHoCH.'],
  faq: [['Why is the CHoCH in my direction if it means reversal?', 'On the 1m, price is trending down while it pulls back inside a bigger uptrend. A bullish 1m CHoCH reverses that small downtrend and puts you back with the big one.']],
  quiz: [['A close below the last higher low in an uptrend is', 'a CHoCH', 'a BOS', 'a sweep'], ['A CHoCH alone', 'warns of a change but does not confirm a new trend', 'confirms a new trend', 'means nothing']] }),

C('topdown', 'Market structure', 'Top-down analysis', 'Higher timeframe for direction, lower timeframe for timing.',
  { drills: ['trend'], strategy: 'mslsd' }, {
  what: `<p>Read the chart from the biggest timeframe you use down to the smallest. The high one answers <b>which way</b>, the middle one <b>where</b>, the low one <b>when</b>.</p><table><tr><th>Strategy</th><th>Direction</th><th>Location</th><th>Trigger</th></tr><tr><td>MS-LSD</td><td>4H</td><td>15m</td><td>1m</td></tr><tr><td>M15 Pro Trend</td><td>15m</td><td>1m to 5m</td><td>1m</td></tr><tr><td>DTR</td><td>Macro and H4</td><td>30m</td><td>3m</td></tr></table>`,
  why: `<p>Each timeframe has its own trend. A 1m uptrend inside a 4H downtrend is usually only a bounce. Deciding the order in advance stops you from picking whichever chart agrees with what you already want to do.</p>`,
  find: ['Start on the direction timeframe and write one word: up, down or unclear.', 'If unclear, stop.', 'Drop to the location timeframe and mark zones and levels on that side only.', 'Wait for price to reach one.', 'Only then open the trigger timeframe.'],
  trade: `<p>While price pulls back to your zone, the trigger timeframe will be trending against you. That is expected. Its change of character is what tells you the pullback is ending.</p>`,
  mistakes: ['Starting on the 1m and looking upward for reasons.', 'Changing the bias because of a small-timeframe move.', 'Using five timeframes until one of them agrees.'],
  faq: [['What if the timeframes disagree?', 'The direction timeframe wins. If it is unclear itself, there is no trade.']],
  quiz: [['Direction is decided on', 'the highest timeframe your plan names', 'the 1m', 'whichever looks cleanest'], ['4H is bullish and the 1m is falling into your demand zone. This is', 'a normal pullback to watch', 'a reason to sell', 'proof the 4H is wrong']] }),

C('liquidity', 'Liquidity', 'Liquidity pools', 'Where stop and pending orders are likely resting.',
  { scene: 'liquidity', drills: ['liquidity', 'draw-liq'], example: { kind: 'liquidity', tf: 15 }, yt: 'IvW0nmaHLrc' }, {
  what: `<p>Liquidity means resting orders. Above an obvious high sit buy stops from short sellers and breakout buyers. Below an obvious low sit sell stops.</p>
<ul><li><b>Equal highs or lows:</b> two or more turns at almost the same price.</li><li><b>Trendline liquidity:</b> stops under a neat run of higher lows.</li><li><b>Range liquidity:</b> both edges of a sideways box.</li><li><b>Previous day and week highs and lows.</b></li><li><b>Session highs and lows.</b></li></ul>
<p><b>Buy-side liquidity (BSL)</b> conventionally sits above highs, <b>sell-side (SSL)</b> below lows. If your notes use the opposite, flip the labels in Settings.</p>`,
  why: `<p>A large order needs someone on the other side. A cluster of stops supplies that, so price is often drawn to these areas. A chart cannot prove how many orders are there; it only shows where they are likely.</p>`,
  find: ['Mark yesterday\'s high and low.', 'Mark finished session highs and lows.', 'Look for two or more swings at nearly the same price with nothing trading through between them.', 'Track each pool: untouched, swept (wick through, close back) or broken (close through).'],
  trade: `<p>Untouched pools are targets. A pool that has just been swept is a possible place for price to turn. Avoid putting your own stop exactly where everyone else's is.</p>`,
  mistakes: ['Drawing liquidity at every swing until the chart is all lines.', 'Assuming price must reach a pool.', 'Still targeting a level that has already been taken.'],
  faq: [['How equal is equal?', 'This app uses within 0.10 of the average true range (ATR). That threshold is an app choice; your eye will use something similar.']],
  quiz: [['Conventional buy-side liquidity sits', 'above highs', 'below lows', 'mid range'], ['A level that was wicked and rejected is', 'swept', 'broken', 'untouched']] }),

C('sweep', 'Liquidity', 'Liquidity sweeps', 'A wick takes a level, then price closes back.',
  { scene: 'sweep', drills: ['tap-sweep', 'bos'], setup: 'sweep', example: { kind: 'structure', tf: 15 }, yt: 'IvW0nmaHLrc' }, {
  what: `<p>A <b>sweep</b> happens when a candle trades beyond a known level and <b>closes back</b> on the original side. A sweep of a low is often called a stop hunt or grab of sell-side liquidity.</p>`,
  why: `<p>Stops were triggered, but price was not accepted beyond the level. That rejection is information: the move through did not find followers.</p>`,
  find: ['Mark the level before price gets there.', 'Watch for a wick beyond it.', 'Wait for the candle to close.', 'Closed back inside: sweep. Closed beyond: break.'],
  trade: `<p>A sweep is strongest at an obvious, untouched level, in line with the higher-timeframe direction. Enter after the close, with the stop beyond the wick. MS-LSD asks for a sweep of small internal swings before price reaches the zone.</p>`,
  mistakes: ['Entering while the wick is still growing.', 'Calling a close through the level a sweep.', 'Fading every new high in a strong trend. Trends break levels; they do not only sweep them.'],
  faq: [['Can a sweep take two candles?', 'In practice traders sometimes accept a close beyond followed quickly by a close back (a failed break). This app counts only the single-candle version so grading stays consistent.']],
  quiz: [['A wick through a swing that closes back inside is', 'a sweep', 'a BOS', 'a CHoCH'], ['The stop on a sweep reversal goes', 'beyond the sweep wick', 'at the level', 'at entry']] }),

C('displacement', 'Zones', 'Displacement', 'A fast, one-sided move with large bodies.',
  { scene: 'displacement', drills: ['tap-displacement'], setup: 'dtr', yt: 'KkPUeRWPLXM' }, {
  what: `<p><b>Displacement</b> is a sharp move where bodies are large, wicks small and candles barely overlap. It often leaves a fair value gap behind.</p>`,
  why: `<p>It shows one side was willing to trade through many prices quickly. Order blocks are only valid if displacement leaves them, and DTR measures its entry level from the displacement leg.</p>`,
  find: ['Compare the body with the candles before it: clearly bigger.', 'Small wicks, closing near the extreme.', 'Little overlap between consecutive candles.', 'Better still if it closes beyond a prior swing.'],
  trade: `<p>Do not buy the displacement candle itself. Wait for the retracement: into the gap, the order block, or the 50% of the leg.</p>`,
  mistakes: ['Calling any green candle displacement.', 'Chasing the move after it has run.'],
  faq: [['How big is big?', 'The order block rules here require at least 1.5 times ATR. DTR itself sets no number and leaves it to judgment; the app uses 1.5 ATR for its M3 drills.']],
  quiz: [['Displacement typically shows', 'large bodies and little overlap', 'long wicks both sides', 'many small candles'], ['After displacement you usually', 'wait for a retracement', 'chase immediately', 'fade it']] }),

C('fvg', 'Zones', 'Fair value gaps (FVG)', 'The space a three-candle move skipped over.',
  { scene: 'fvg', drills: ['fvg', 'draw-fvg'], setup: 'fvg', example: { kind: 'fvg', tf: 5 }, yt: 'KkPUeRWPLXM' }, {
  what: `<p>Take three consecutive candles.</p><ul><li><b>Bullish FVG:</b> the high of candle 1 is below the low of candle 3.</li><li><b>Bearish FVG:</b> the low of candle 1 is above the high of candle 3.</li></ul><p>The gap is the space between those two wicks. Touching wicks are not a gap. Candle 2 is the move that created it.</p>`,
  why: `<p>Price moved so fast that candles 1 and 3 never overlapped. Price often returns to such an area and reacts, though it can also pass straight through.</p>`,
  find: ['Find a large middle candle.', 'Look at the wick of the candle before and the candle after.', 'Do they leave empty space between them? That space is the gap.', 'Box it from the first wick to the third wick.'],
  trade: `<p>With the trend, wait for the first return into the gap, then a candle that closes back your way. Stop beyond the far edge. A close through the whole gap means it failed.</p>`,
  mistakes: ['Drawing the box from candle bodies instead of wicks.', 'Marking tiny gaps that are just noise.', 'Trading a gap that has already been filled.', 'Placing a blind limit order against a strong trend.'],
  faq: [['Is it filled by a touch?', 'A touch is a tap. This app calls a gap filled once price reaches the far edge.'], ['Do tiny gaps count?', 'By definition yes, but they carry little information. Drills ignore gaps under 0.25 ATR.']],
  quiz: [['A bullish FVG exists when', 'candle 1 high is below candle 3 low', 'candle 1 low is above candle 3 high', 'candle 2 is green'], ['An FVG uses how many candles?', 'Three', 'Two', 'Five']] }),

C('ob', 'Zones', 'Order blocks', 'The small cluster just before the move that broke structure.',
  { scene: 'ob', drills: ['ob', 'draw-ob', 'zonestate'], setup: 'ob', example: { kind: 'ob', tf: 15 }, yt: 'KkPUeRWPLXM' }, {
  what: `<p>An <b>order block</b> is the last compression candle or cluster immediately before a displacement. A bullish order block is a demand area; a bearish one is a supply area. All three tests must pass:</p><ol><li>The displacement closes beyond a real swing (a meaningful BOS).</li><li>It leaves a fair value gap.</li><li>Price has not yet returned to the zone.</li></ol>`,
  why: `<p>It marks where the move started. The idea is that unfinished business may remain there, so the first return is watched for a reaction. That is a model of behavior, not something a price chart can verify.</p>`,
  find: ['Find the displacement candle that broke a swing.', 'Step left to the small overlapping candles before it.', 'Stop at the last candle that made a new high (supply) or new low (demand).', 'Box that cluster from highest wick to lowest wick.', 'Check the gap, the break and that it is untouched.'],
  trade: `<p>Wait for the first return, ideally after small internal liquidity has been swept. Either react on the zone itself or drop to the 1m and wait for a CHoCH. Stop beyond the far wick.</p><p>Better zones: in discount for longs or premium for shorts, with the higher-timeframe trend, with a fast departure.</p>`,
  mistakes: ['Boxing the displacement candle instead of the candles before it.', 'Using a zone with no break of structure.', 'Reusing a zone that was already visited.', 'Stretching the box across a whole range.'],
  faq: [['Wick or body?', 'This material marks the whole cluster wick to wick.'], ['What if price closes through it?', 'The block is broken. It may then act from the other side as a breaker.']],
  quiz: [['The order block is', 'just before the displacement', 'the displacement candle', 'any big candle'], ['What breaks an order block?', 'A close beyond its far side', 'Any wick into it', 'Time passing']] }),

C('breaker', 'Zones', 'Breakers and failed zones', 'A broken order block that can flip roles.',
  { scene: 'breaker', drills: ['zonestate'], example: { kind: 'ob', tf: 15 } }, {
  what: `<p>When a candle <b>closes</b> beyond the far side of an order block, the block has failed. A failed demand zone can later act as resistance, and a failed supply zone as support. This flipped zone is a <b>breaker</b>.</p>`,
  why: `<p>Traders who bought from the zone are now losing. A return to their entry is a chance to exit, which adds selling there.</p>`,
  find: ['Find a valid order block.', 'Wait for a close beyond its far edge, not a wick.', 'Keep the same box and relabel it.', 'Watch the first return from the other side.'],
  trade: `<p>Treat it like any zone: it needs the higher-timeframe direction to agree and a reaction close before entry.</p>`,
  mistakes: ['Flipping the zone on a wick.', 'Holding a long because the demand zone "should" hold after a close below it.'],
  faq: [['Is every broken block a breaker trade?', 'No. It is one confluence, not a signal.']],
  quiz: [['A demand zone becomes a bearish breaker after', 'a close below it', 'a wick into it', 'a tap']] }),

C('sd', 'Zones', 'Supply and demand patterns', 'Rally, drop and base: RBR, DBR, RBD, DBD.',
  { scene: 'sd', drills: ['sd'], example: { kind: 'sd', tf: 15 }, yt: 'KkPUeRWPLXM' }, {
  what: `<p>A zone forms when a strong leg pauses in a small <b>base</b> and leaves with another strong leg.</p><table><tr><th>Pattern</th><th>Zone</th></tr><tr><td>Rally, Base, Rally (RBR)</td><td>Demand</td></tr><tr><td>Drop, Base, Rally (DBR)</td><td>Demand</td></tr><tr><td>Rally, Base, Drop (RBD)</td><td>Supply</td></tr><tr><td>Drop, Base, Drop (DBD)</td><td>Supply</td></tr></table><p><b>Demand:</b> lowest wick to at least the top of the bodies. <b>Supply:</b> highest wick to at least the bottom of the bodies.</p>`,
  why: `<p>The exit leg shows which side won the pause. The base is where that happened.</p>`,
  find: ['Find the strong move in.', 'Find 1 to 3 small candles.', 'Find the strong move out.', 'Name it: in-move, base, out-move.', 'The out-move decides demand or supply.'],
  trade: `<p>Higher quality: fast departure, tight base, breaks structure, untested, with the higher-timeframe trend. Lower quality: slow departure, wide base, already tested.</p>`,
  mistakes: ['Naming the pattern from the in-move alone.', 'Using a wide, messy base.'],
  faq: [['How is this different from an order block?', 'They often mark the same area. An order block additionally requires the break of structure and the gap.']],
  quiz: [['Drop, base, rally creates', 'demand', 'supply', 'nothing'], ['The higher quality zone is', 'fresh with a fast departure', 'tested three times', 'wide and slow']] }),

C('premium', 'Zones', 'Premium, discount and Fibonacci', 'Is price expensive or cheap within the current swing?',
  { scene: 'premium', drills: ['premium', 'draw-half'] }, {
  what: `<p>Take a swing range from its low to its high. The 50% line is <b>equilibrium</b>. Above it is <b>premium</b>, below it <b>discount</b>. Common retracement levels are 0.5, 0.618 and 0.786 of the move.</p>`,
  why: `<p>Buying in discount puts your stop nearer the swing low and your target further away, which improves reward to risk. It says nothing about whether price will turn.</p>`,
  find: ['Pick the higher-timeframe swing you are trading inside.', 'Draw from the low to the high (uptrend) or the high to the low (downtrend).', 'Mark 50%.', 'Longs below it, shorts above it.'],
  trade: `<p>Use it as a filter on zones: a demand zone in discount is preferred over one in premium.</p>`,
  mistakes: ['Choosing the range after the fact to make the entry look good.', 'Buying just because price is in discount during a downtrend.'],
  faq: [['Wicks or bodies for the range?', 'For premium and discount of a swing, use the wick extremes. DTR is the exception: its M3 0.50 is measured body to body.']],
  quiz: [['Above 50% of a range is', 'premium', 'discount', 'equilibrium'], ['In an uptrend you prefer to buy', 'in discount', 'in premium', 'anywhere']] }),

C('manage', 'Strategy tools', 'Managing the trade', 'Breakeven, partials, trailing and leaving it alone.',
  { drills: ['plan-dtr'], strategy: 'dtr' }, {
  what: `<p>Management is every decision between the fill and the exit. The choices are few: leave the stop and target, move the stop to <b>breakeven</b>, take a <b>partial</b>, or <b>trail</b> the stop behind new swings.</p><table><tr><th>Strategy</th><th>Written rule</th></tr><tr><td>ORB</td><td>Leave stop and target alone</td></tr><tr><td>DTR</td><td>Stop to entry halfway to the target</td></tr><tr><td>M15 Pro Trend</td><td>Breakeven after the entry swing breaks, half off halfway to target</td></tr><tr><td>MS-LSD</td><td>Breakeven after a 5m swing, then trail behind each new one</td></tr></table>`,
  why: `<p>Every protection has a price. Moving to breakeven removes losses but also removes winners that dip back first. A partial smooths results and makes the average winner smaller. Decide the rule before entry and follow it, so you can measure whether it helps.</p>`,
  find: ['Before entry, write down the event that lets you move the stop.', 'Wait for that event, not for a feeling.', 'Move the stop only toward safety, never away.', 'Record what would have happened if you had done nothing.'],
  trade: `<p>Example: long at 100, stop 95, target 115 (3R). Halfway is 107.5. Under the DTR rule, once price trades there the stop moves to 100. From then on the worst case is about zero, before costs and slippage.</p>`,
  mistakes: ['Moving to breakeven the moment the trade is slightly green.', 'Cutting a winner early and letting a loser run.', 'Widening a stop.'],
  faq: [['Is breakeven always better?', 'No. It depends on how often price returns to your entry before reaching target. Test both on your own trades.']],
  quiz: [['A stop may be moved', 'only toward safety', 'either way if you have a reason', 'away when price gets close'], ['Entry 100, target 115. The DTR breakeven trigger is', '107.5', '105', '110'], ['Taking half off early', 'reduces both risk and the size of the average winner', 'raises the average winner', 'changes nothing']] }),

C('orb', 'Strategy tools', 'The opening range', 'The high and low of 09:30 to 09:45 ET.',
  { scene: 'orb', drills: ['orb', 'draw-or'], setup: 'orb', strategy: 'orb' }, {
  what: `<p>The <b>opening range</b> is the highest and lowest price of the first 15 minutes of the New York cash session.</p>`,
  why: `<p>The open is when the most participants act at once. A close outside the range says one side has taken control of that first auction, at least for now.</p>`,
  find: ['At 09:30 ET start watching.', 'At 09:45 box the high and low of those 15 minutes.', 'Wait for a 5m candle to close outside the box.', 'Wicks outside do not count.'],
  trade: `<p>The Classic ORB adds two filters (the 20-day trend and the color of the range candle), enters on the first 5m close outside, stops beyond the other side and targets 0.5R. See the ORB strategy page.</p>`,
  mistakes: ['Trading inside the range while it forms.', 'Entering on a wick.', 'Chasing a break that happened several candles ago.'],
  faq: [['Why 15 minutes?', 'It is the version this course uses. 5 and 30 minute ranges also exist. Pick one and do not switch day to day.']],
  quiz: [['A breakout needs', 'a close outside the range', 'a wick outside', 'a gap'], ['The range is', '09:30 to 09:45 ET', 'the previous day', 'the Asian session']] }),

C('midpoint', 'Strategy tools', 'Candle midpoints and the 0.50', 'The two DTR reference levels.',
  { scene: 'midpoint', drills: ['dtrmid', 'dtr50', 'plan-dtr'], setup: 'dtr', strategy: 'dtr' }, {
  what: `<p>DTR uses two different halfway levels.</p><ul><li><b>M30 body midpoint</b> = (open + close) ÷ 2 of a significant candle. It marks an <i>area of interest</i>.</li><li><b>M3 displacement 0.50</b> = halfway between the body extremes of the displacement leg. It is the <i>execution reference</i>.</li></ul><p>Wicks are excluded from both.</p>`,
  why: `<p>A strong candle shows delivery; returning to its middle offers a location inside that delivery with a defined place to be wrong.</p>`,
  find: ['Pick M30 candles with large bodies and small wicks that agree with your macro.', 'Average each open and close.', 'At that area, wait for an M3 displacement.', 'Draw from body start to body end and mark 0.50.'],
  trade: `<p>Wait for price to touch the 0.50 area and for a candle to close back your way before entering.</p>`,
  mistakes: ['Using high and low instead of open and close.', 'Entering just because price arrives at a midpoint.', 'Requiring an exact touch.'],
  faq: [['How wide is the area?', 'The method leaves it to judgment. The drills allow 0.25 of the M30 ATR either side. The backtest counts a return within a tenth of the zone body, or through the midpoint.']],
  quiz: [['Midpoint of open 120, close 100', '110', '120', '105'], ['The M3 fib uses', 'body extremes', 'wick extremes', 'session highs']] }),

C('macro', 'Strategy tools', 'Macro bias', 'The fundamental read that chooses DTR direction.',
  { strategy: 'dtr' }, {
  what: `<p>A <b>macro bias</b> is a directional view from the larger economic story: central bank policy, what the market already expects, and new data that changes those expectations.</p>`,
  why: `<p>In DTR the chart does not choose direction. The macro does; the charts only say where and when.</p>`,
  find: ['Is the central bank raising, holding or cutting?', 'What is expected next, and is that already priced in?', 'Does today\'s news support, weaken or challenge the view?', 'Compare actual figures with expectations and revisions.', 'State the thesis in one sentence.'],
  trade: `<p>Strong bias plus supporting news: continuation is plausible. Strong bias plus opposing news: a retracement is plausible. Switch bias only after higher-timeframe structure supports the change.</p><p>Gold can respond to real yields, the dollar, positioning and safe-haven demand, so one headline rarely settles it.</p>`,
  mistakes: ['Flipping bias on a single release.', 'Reading a headline without comparing it to expectations.', 'Treating a lower-timeframe pullback as a new macro direction.'],
  faq: [['Can the app tell me today\'s macro?', 'No. It works offline and has no news feed. In drills the bias is given to you; in replay you declare your own.']],
  quiz: [['In DTR, macro decides', 'direction', 'the stop', 'the size'], ['One weak report against a strong bias usually means', 'assess before changing anything', 'reverse immediately', 'double size']] }),

C('sample', 'Strategy tools', 'Sample size and variance', 'Why twenty trades tell you almost nothing, and what a hundred can.',
  { drills: ['rmath'] }, {
  what: `<p>A <b>sample</b> is the set of trades you are judging from. <b>Variance</b> is how far results swing by luck alone. A method that wins half the time will still produce runs of six or seven losses now and then, with nothing wrong.</p>
<table><tr><th>Trades</th><th>You won half. The true rate is likely between</th></tr><tr><td>10</td><td>24% and 76%</td></tr><tr><td>30</td><td>33% and 67%</td></tr><tr><td>100</td><td>40% and 60%</td></tr><tr><td>400</td><td>45% and 55%</td></tr></table>`,
  why: `<p>Judged on ten trades, a good method gets thrown away and a bad one gets funded. That is why every percentage in this app shows its <b>n</b>, the number of tries behind it.</p>`,
  find: ['Find n first, then read the percentage.', 'Under 30, treat the number as a hint.', 'Compare average R as well as win rate: a low win rate can still make money, and a high one can lose.', 'Judge the process on every trade, the results only over many.'],
  trade: `<p>Set the review point before you start: for example, 50 trades with the rules followed. Until then, change nothing because of results. Fix rule breaks immediately, because those do not need a sample.</p>`,
  mistakes: ['Changing rules after three losses.', 'Calling a method proven after a good week.', 'Counting rule-breaking trades as evidence about the rules.'],
  faq: [['How long a losing run should I expect?', 'At a 50% win rate over 100 trades, a run of five or six losses is normal.'], ['Does practice here count?', 'Drill charts are weighted toward setups to execute, so your drill results say nothing about what a strategy earns. Replay, forward tests and the backtest page do.']],
  quiz: [['You won 7 of your first 10 trades. Your true win rate is', 'still very uncertain', '70%', 'at least 60%'], ['Before judging a change to your method you should', 'collect many trades taken the same way', 'wait for one big winner', 'look at yesterday only'], ['A long losing run in a sound method is', 'possible and normal', 'proof it is broken', 'impossible']] }),
];

export const concept = id => CONCEPTS.find(c => c.id === id);
