// Lessons, quizzes and rule flashcards, written from the T58 course material.
// Card format: [question, correct answer, ...wrong answers]
export const CARDS = {
  dtr: { name: 'DTR', q: [
    ['What chooses trade direction in DTR?', 'The macro read', 'The M3 candle', 'A 50 EMA cross', 'The last wick'],
    ['Which timeframe shows the delivery phase?', 'H4', 'M30', 'M3', 'M1'],
    ['Where do areas of interest come from?', 'Body midpoints of significant aligned M30 candles', 'M3 order blocks', 'Daily pivot points', 'Round numbers'],
    ['How is the M30 midpoint calculated?', '(open + close) / 2', '(high + low) / 2', '(high + close) / 2', '(open + low) / 2'],
    ['How is the M3 fib drawn?', 'Body extreme to body extreme of the displacement', 'Wick to wick of the whole session', 'Previous day high to low', 'Across the M30 wicks'],
    ['When do you move the stop to entry?', 'When price is halfway from entry to target', 'At 1R', 'After two M3 swings', 'Never'],
    ['What confirms a structural break?', 'A completed candle closing beyond the level', 'A wick through the level', 'A large forming candle', 'An indicator signal'],
    ['Price never retraces to your 0.50. What now?', 'Do not chase, wait for a new setup', 'Enter at market', 'Double the size next time', 'Move the fib'],
    ['The whole displacement is closed through. What now?', 'The setup is invalid until fresh confirmation', 'Add to the position', 'Widen the stop', 'Enter the same direction immediately'],
    ['Which entry should a newer trader learn first?', 'Confirmed: wait for rejection closes', 'Direct: enter on the touch', 'Counter macro', 'Market order on displacement'],
    ['Where does the DTR stop go?', 'Beyond the completed candle extreme', 'A fixed 10 points', 'At the 0.50 level', 'No stop with a macro bias'],
  ] },
  m15: { name: 'M15 Pro Trend', q: [
    ['Which timeframe sets the bias?', 'M15, with the pro trend', 'M1', 'Daily only', 'Whatever is moving'],
    ['What makes a valid area of interest?', 'A strong POI or a session liquidity sweep', 'Any round number', 'An RSI extreme', 'The middle of a range'],
    ['What confirms the entry?', 'M1 CHoCH or BOS aligned with M15, plus an M1 to M5 OB or FVG', 'A red candle', 'A news headline', 'A moving average touch alone'],
    ['Minimum reward to risk?', '1:3', '1:1', '1:2', '1:5'],
    ['When does the stop go to breakeven?', 'After the swing you entered from is broken', 'Immediately', 'At 1R', 'At the end of the day'],
    ['What happens at 50% of the way to target?', 'Close 50% of the position', 'Add a contract', 'Remove the stop', 'Close everything'],
    ['Which sessions do you skip?', 'CPI, NFP and FOMC', 'Every Monday', 'All London sessions', 'Days with gaps'],
    ['A strong POI is an order block or zone with', 'a BOS and an impulse candle', 'no break of structure', 'many small candles only', 'a single long wick'],
    ['Trend confirmation means', 'a CHoCH plus one additional BOS', 'one big candle', 'two green candles', 'a sweep'],
  ] },
  orb: { name: 'ORB', q: [
    ['What defines the opening range here?', 'The high and low of 09:30 to 09:45 ET', 'The previous day range', 'The Asian session', 'The first one-minute wick'],
    ['What confirms a breakout?', 'A candle close outside the range', 'A wick outside the range', 'Price nearing the edge', 'Volume alone'],
    ['Where is the stop?', 'The other side of the range', 'Middle of the breakout candle', 'No stop', 'Previous day low'],
    ['What target does this app use?', '2R', '0.5R', '10R', 'No target'],
    ['Do you trade inside the forming range?', 'No', 'Yes, both sides', 'Only longs', 'Only with double size'],
    ['How many trades at most per day?', '3', '1 per candle', 'Unlimited', '10'],
  ] },
  mslsd: { name: 'MS-LSD', q: [
    ['What is step 1 of MS-LSD?', 'Higher timeframe directional bias', 'Entry trigger', 'Set the target', 'Pick size'],
    ['What is step 4?', 'Lower timeframe CHoCH confirmation', 'Higher timeframe bias', 'Mark liquidity', 'Move to breakeven'],
    ['Daily bias pairs with which structure and entry timeframes?', '1H and 5m', '15m and 1m', '4H and 15m', '30m and 3m'],
    ['4H bias pairs with which structure and entry timeframes?', '15m and 1m', '1H and 5m', 'Daily and 1H', '5m and 1m'],
    ['How is a demand zone drawn?', 'Lowest wick to at least the top of the body', 'Body only', 'Highest wick to the close', 'Open to close of the impulse'],
    ['Which is NOT required for a valid order block?', 'A round number nearby', 'A meaningful BOS', 'An imbalance', 'An unmitigated zone'],
    ['Minimum reward to risk?', '1:3', '1:1', '1:2', 'Any'],
    ['In the confirmation model the stop goes', 'just beyond the 1m zone', 'beyond the daily low', 'at the 50% level', 'at entry'],
  ] },
  risk: { name: 'Risk and psychology', q: [
    ['What is the standard maximum risk per trade in the T58 material?', '1% of the account', '5%', '10%', 'Whatever feels right'],
    ['Position size is', 'risk in dollars divided by risk per contract', 'account divided by price', 'always one mini', 'larger after a loss'],
    ['After a loss, the guidance is to', 'take a 30 minute break', 'double the size', 'switch markets', 'remove the stop'],
    ['A prop account with a trailing drawdown fails when', 'balance or open equity reaches the floor', 'one trade loses', 'the day is red', 'you hold overnight once'],
    ['Price is about to hit your stop. You', 'leave the stop where it is', 'move it further away', 'add to the loser', 'delete it and watch'],
    ['No setup appears all session. You', 'take no trade', 'take the closest thing', 'trade double tomorrow', 'trade the other market at random'],
  ] },
};

const L = (id, track, title, mins, drill, example, body, quiz) => ({ id, track, title, mins, drill, example, body, quiz });
export const LESSONS = [
L('candles', 'Foundations', 'Candles, ticks and contracts', 4, 'rmath', null, `
<p>Each candle records four prices for its period: <b>open, high, low, close</b>. The body is open to close. The wicks are the extremes.</p>
<p>A candle is not finished until its period ends. Every rule in this app uses <b>closed candles</b>.</p>
<table><tr><th>Contract</th><th>Per point</th><th>Tick</th></tr><tr><td>NQ / MNQ</td><td>$20 / $2</td><td>0.25</td></tr><tr><td>ES / MES</td><td>$50 / $5</td><td>0.25</td></tr><tr><td>GC / MGC</td><td>$100 / $10</td><td>0.10</td></tr></table>
<p>Micros are one tenth of the mini. Learn size on micros.</p>`,
  [['The body of a candle spans', 'open to close', 'high to low', 'close to low'], ['MNQ is worth per point', '$2', '$20', '$5']]),
L('swings', 'Market structure', 'Swing highs and swing lows', 4, 'highs', { kind: 'swings', tf: 15 }, `
<p>A <b>swing high</b> is a candle whose high is strictly higher than the candle before and after it. A <b>swing low</b> mirrors it.</p>
<ul><li>Equal prices do not make a swing.</li><li>A swing is only known after the next candle closes.</li><li>Two swing highs in a row: keep the higher one. Two lows: keep the lower one.</li></ul>
<p>Everything else, structure, liquidity and zones, is built on these points. Drill them until you see them instantly.</p>`,
  [['A swing high needs', 'a strictly higher high than both neighbours', 'a green candle', 'a long lower wick'], ['When is a swing confirmed?', 'After the next candle closes', 'While the candle forms', 'At the daily close']]),
L('trend', 'Market structure', 'Trend: HH, HL, LH, LL', 4, 'trend', { kind: 'trend', tf: 15 }, `
<p><b>Bullish:</b> higher highs and higher lows. <b>Bearish:</b> lower highs and lower lows. <b>Ranging:</b> structure keeps failing to break.</p>
<p>Start on the higher timeframe, mark clear swings, name the trend, then wait for a break on your trading timeframe.</p>`,
  [['Higher highs and higher lows is', 'bullish', 'bearish', 'ranging'], ['Which do you read first?', 'The higher timeframe', 'The 1 minute', 'The news feed']]),
L('bos', 'Market structure', 'BOS, CHoCH and sweeps', 6, 'bos', { kind: 'structure', tf: 15 }, `
<p><b>Break of structure (BOS):</b> a candle <i>closes</i> beyond a swing in the direction of the trend.</p>
<p><b>Change of character (CHoCH):</b> a candle closes beyond a swing against the trend, below the last higher low or above the last lower high.</p>
<p><b>Sweep:</b> a wick trades beyond the level and the candle closes back inside. It is never a BOS or a CHoCH.</p>
<p>Check in that order: sweep, then CHoCH, then BOS. Only the first close through a level counts.</p>
<p class="note">Measured on your data (2019 to 2026): the next candle <i>trades</i> beyond the prior daily extreme about 67 to 75 percent of the time, but <i>closes</i> beyond it only about 33 to 42 percent. Do not treat a wick as a close.</p>`,
  [['A wick through a swing that closes back inside is', 'a sweep', 'a BOS', 'a CHoCH'], ['A close below the last higher low in an uptrend is', 'a CHoCH', 'a BOS', 'a sweep']]),
L('liquidity', 'Liquidity', 'Where the orders rest', 5, 'liquidity', { kind: 'liquidity', tf: 15 }, `
<p>Liquidity is where stops and pending orders cluster. Price is often drawn there before continuing or reversing.</p>
<ul><li><b>Equal highs or lows</b></li><li><b>Trendline liquidity</b></li><li><b>Range liquidity</b></li><li><b>Previous day and week highs and lows</b></li><li><b>Session highs and lows:</b> Asia 20:00 to 00:00, London 02:00 to 05:00, New York 07:00 to 10:00 ET</li></ul>
<p><b>BSL</b> (buy-side liquidity) conventionally sits above highs, <b>SSL</b> (sell-side) below lows. You can flip the labels in Settings if your notes use the opposite.</p>
<p>A pool is <i>untapped</i>, <i>approaching</i>, <i>swept</i> (wicked and rejected) or <i>broken</i> (closed through).</p>`,
  [['Conventional buy-side liquidity sits', 'above highs', 'below lows', 'mid range'], ['A level wicked and rejected is', 'swept', 'broken', 'untapped']]),
L('fvg', 'Supply and demand', 'Fair value gaps', 4, 'fvg', { kind: 'fvg', tf: 5 }, `
<p>A three-candle imbalance.</p><ul><li><b>Bullish:</b> high of candle 1 is below the low of candle 3.</li><li><b>Bearish:</b> low of candle 1 is above the high of candle 3.</li></ul>
<p>The gap is the space between those two wicks. It shows price moved too fast to trade both sides, and it often acts as a reaction area.</p>`,
  [['A bullish FVG exists when', 'C1 high is below C3 low', 'C1 low is above C3 high', 'C2 is green'], ['An FVG uses how many candles?', 'Three', 'Two', 'Five']]),
L('ob', 'Supply and demand', 'Order blocks', 6, 'ob', { kind: 'ob', tf: 15 }, `
<p>The order block is the last compression candle or cluster before the displacement. Mark it wick to wick.</p>
<p>To be valid it needs:</p><ul><li>an impulse that creates a meaningful BOS (at least 1.5 ATR in this app)</li><li>an imbalance (FVG) left by that impulse</li><li>an unmitigated zone: the first return is the one that matters</li></ul>
<p>Confluence: the zone sits in discount or premium of the higher-timeframe swing, lines up with a fib, and price sweeps internal liquidity on the way in.</p>
<p>A close beyond the far side breaks the block. It can then act as a <b>breaker</b> in the other direction.</p>`,
  [['Where is the order block?', 'Just before the displacement', 'At the end of the move', 'Any big candle'], ['What breaks an order block?', 'A close beyond its far side', 'Any wick into it', 'Time']]),
L('sd', 'Supply and demand', 'Zone patterns and quality', 5, 'sd', { kind: 'sd', tf: 15 }, `
<p>Four patterns: <b>RBR</b> and <b>DBR</b> create demand. <b>DBD</b> and <b>RBD</b> create supply. The base is the pause; the exit move gives the zone its direction.</p>
<p>Higher quality: strong fast departure, small tight base, break of structure, fresh zone, with the higher-timeframe trend. Lower quality: slow departure, wide base, already tested.</p>
<p><b>Premium and discount:</b> split the swing at 50%. Look to buy below it and sell above it.</p>`,
  [['Drop, base, rally creates', 'demand', 'supply', 'nothing'], ['The higher quality zone is', 'fresh with a fast departure', 'tested three times', 'wide and slow']]),
L('dtr1', 'DTR', 'Macro, H4 and the M30 midpoint', 6, 'dtrmid', { kind: 'dtrmid', tf: 30 }, `
<p>DTR is one workflow: <b>Macro, H4, M30, M3, execute, manage</b>.</p>
<ol><li><b>Macro</b> chooses direction. It is your discretionary read, with daily catalysts.</li><li><b>H4</b> tells you the phase: active delivery, retracement, or possible resumption.</li><li><b>M30</b> gives location. Pick significant candles aligned with macro: large bodies, small wicks. Mark each body midpoint, (open + close) / 2.</li></ol>
<p>Do not enter just because price arrives at a midpoint. It tells you where to watch. Targets are opposing liquidity.</p>
<p>A lower timeframe moving against your macro is often just a retracement, not a reason to flip.</p>`,
  [['Macro decides', 'direction', 'the stop', 'the contract size'], ['The M30 midpoint uses', 'open and close', 'high and low', 'wicks only']]),
L('dtr2', 'DTR', 'M3 execution and management', 6, 'dtr50', { kind: 'dtr50', tf: 3 }, `
<p>At your M30 area, wait for <b>M3 displacement</b> in the macro direction. Draw the fib body extreme to body extreme and mark <b>0.50</b>.</p>
<ul><li><b>Confirmed entry</b> (learn this first): the retracement touches 0.50, rejection candles close, then enter.</li><li><b>Direct entry</b> (advanced): enter after the completed touch candle while H4 is actively delivering.</li></ul>
<p>Stop beyond the completed candle extreme. Plan the target. When price reaches <b>halfway</b> to target, move the stop to entry.</p>
<p>An overshoot that closes back is a reclaim. A close beyond the displacement origin invalidates the setup. If it never retraces, do not chase.</p>
<p>DTR has no required indicator, risk percentage or minimum reward to risk. Your own risk limit still applies.</p>`,
  [['The fib runs between', 'body extremes', 'wick extremes', 'session highs'], ['Halfway to target you', 'move the stop to entry', 'close everything', 'add size']]),
L('m15a', 'M15 Pro Trend', 'Bias, areas of interest, setups', 6, 'trend', { kind: 'ob', tf: 15 }, `
<p><b>Bias:</b> M15, pro trend only. Trend phases: CHoCH, then confirmation (CHoCH plus one BOS), then trending.</p>
<p><b>Areas of interest:</b> <i>Strong</i> is an order block or zone with a BOS and impulse. <i>Weak</i> is one without a BOS. <i>Broad</i> is a candle cluster. Or a session liquidity sweep.</p>
<p><b>New York setups:</b> continuation from a London POI, NY sweep of London, NY sweep of Asia, lull sweep of London into continuation or reversal.</p>
<p><b>London setups:</b> London sweep of Asia, Frankfurt sweep then London continuation, Frankfurt sweeps Asia then London continuation.</p>
<p><b>Structure flow:</b> pro trend only, pro trend internal, or counter internal. <b>Execution windows:</b> hourly blocks from 02:00 to 10:00.</p>`,
  [['The bias timeframe is', 'M15', 'M1', 'H4'], ['A POI without a BOS is graded', 'weak', 'strong', 'broad']]),
L('m15b', 'M15 Pro Trend', 'Entry, targets and management', 5, 'rules-m15', { kind: 'structure', tf: 1 }, `
<p><b>Entry:</b> M1 CHoCH or BOS aligned with the M15 trend, from an M1 to M5 order block or FVG.</p>
<p><b>Confluences:</b> discount or premium beyond 50%, fib 0.5, 0.618 or 0.786, a 20 or 50 EMA bounce aligned with the 200.</p>
<p><b>Management:</b> target at least 1:3. Breakeven after the swing you entered from breaks. Close half at 50% of target.</p>
<p><b>Stand down:</b> CPI, NFP and FOMC sessions. Do not enter just ahead of retail sales or core PCE.</p>`,
  [['Minimum target', '1:3', '1:1', '1:2'], ['On FOMC day you', 'do not trade the session', 'trade double', 'trade only M1']]),
L('orb', 'ORB', 'Opening range breakout', 6, 'orb', { kind: 'orb', tf: 5 }, `
<p>Mark the high and low of the first 15 minutes of New York, 09:30 to 09:45 ET. Trade a candle <b>close</b> outside it. Stop on the other side, target 2R, three trades a day at most.</p>
<p>The ORB EA in your Drive applies the same idea to forex with a 5 minute range, 20 pip stop, 40 pip target and breakeven at 10 pips. The futures version here is an adaptation.</p>
<h3>What your data says</h3>
<p>Plain version, first trade only, 1 tick slippage and $4 costs, 2019 to 2026:</p>
<table><tr><th>Range</th><th>NQ avg R</th><th>ES avg R</th><th>GC avg R</th></tr><tr><td>5 min</td><td>+0.02</td><td>-0.01</td><td>-0.07</td></tr><tr><td>15 min</td><td>+0.06</td><td>+0.03</td><td>-0.02</td></tr><tr><td>30 min</td><td>+0.06</td><td>+0.02</td><td>-0.01</td></tr></table>
<p class="note">That is thin to flat. Use ORB to train execution, and do not assume the breakout alone is an edge.</p>`,
  [['A breakout needs', 'a close outside the range', 'a wick outside', 'a gap'], ['Plain ORB in this data is', 'thin to flat', 'a large edge', 'never profitable on any market']]),
L('mslsd1', 'MS-LSD', 'The four steps', 5, 'rules-mslsd', { kind: 'structure', tf: 15 }, `
<ol><li>Higher-timeframe directional bias</li><li>Key liquidity</li><li>Area of interest: a supply or demand zone beyond that liquidity</li><li>Lower-timeframe CHoCH confirmation</li></ol>
<p><b>Timeframes:</b> Daily, 1H, 5m. Or 4H, 15m, 1m.</p>
<p>Demand zones run from the lowest wick to at least the top of the body. Supply zones from the highest wick to at least the bottom of the body.</p>`,
  [['The first step is', 'HTF bias', 'CHoCH', 'targets'], ['4H bias uses', '15m then 1m', '1H then 5m', '30m then 3m']]),
L('mslsd2', 'MS-LSD', 'Reaction and confirmation entries', 5, 'ob', { kind: 'ob', tf: 15 }, `
<p><b>Reaction model:</b> 4H trend, 15m order block, pullback after an internal sweep, enter. Stop below the 15m zone, target the prior 15m swing, at least 1:3.</p>
<p><b>Confirmation model:</b> same, then wait for a 1m CHoCH and a tap of the new 1m zone. Stop below the 1m zone.</p>
<p><b>Management:</b> trail on 5m swings. The entry model notes move to breakeven after the second 5m higher low, with optional partials at 1R or 2R. Skip Asian session setups and unclear 4H bias.</p>`,
  [['The confirmation model adds', 'a 1m CHoCH and zone tap', 'a bigger stop', 'no stop'], ['Minimum reward to risk', '1:3', '1:1', '1:2']]),
L('risk', 'Risk and psychology', 'Risk, size and the rules that save accounts', 6, 'size', null, `
<p><b>Size formula:</b> contracts = dollar risk / (stop points x dollars per point). Round down.</p>
<p>Keep risk at 1% or less. Place the stop before anything else and never widen it. After a loss, step away for 30 minutes.</p>
<h3>Before the session</h3><ul><li>Check the news calendar</li><li>Mark higher-timeframe bias and levels</li><li>Set your maximum loss and number of trades</li><li>Only trade a setup you can name</li></ul>
<h3>Review every trade</h3><p>Grade the decision, not the result. A rule-following loss is a good trade. A rule-breaking win is a bad one.</p>`,
  [['Stop $100 per contract, max risk $500', '5 contracts', '50 contracts', '1 contract'], ['A rule-breaking winner is', 'a bad trade', 'a good trade', 'proof of skill']]),
];
export const VIDEOS = { Foundations: 'lMpPVd1N11I', 'Market structure': '6VaSD6_a4kw', Liquidity: 'IvW0nmaHLrc', 'Supply and demand': 'KkPUeRWPLXM', 'MS-LSD': 'bs44RB2ZBeo', 'Risk and psychology': '4bv5c2hwNjA' };
