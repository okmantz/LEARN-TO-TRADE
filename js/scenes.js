// Animated lessons: hand-built candles [open, high, low, close] with narrated steps. They are drawn
// by the app, so they play with no connection. tools/test.mjs checks each pattern with the engine.
const k = s => s.split(' ').map(x => x.split(',').map(Number));
const mark = (i, pos, label, color = 'ink') => ({ kind: 'mark', i, pos, label, color });
const seg = (from, price, label, color = 'ink', to, dash = true) => ({ kind: 'seg', from, to, price, label, color, dash });
const box = (from, bot, top, label, color = 'accent', to) => ({ kind: 'box', from, to, bot, top, label, color });
const focus = (i, label) => ({ kind: 'focus', i, label });
const band = (from, to, label) => ({ kind: 'band', from, to, label, color: 'accent' });
const S = (n, say, ov = []) => ({ n, say, ov });

const swingsC = k('100,102,99,101 101,104,100,103 103,108,102,106 106,107,103,104 104,105,101,102 102,103,97,99 99,102,98,101 101,105,100,104 104,111,103,109 109,110,105,106 106,107,102,103 103,104,100,101 101,106,101,105');
const trendC = k('100,102,99,101 101,106,100,105 105,110,104,108 108,108.5,105,106 106,106.5,103,104 104,105,101,102 102,107,101.5,106 106,112,105,111 111,115,110,114 114,118,113,116 116,117,112,113 113,114,110,111 111,112,108,109 109,115,108.5,114 114,121,113,119 119,124,118,123 123,127,122,125 125,126,121,122 122,123,119,120 120,121,117,118 118,122,117.5,121 121,129,120,128 128,131,127,130');
const bosC = k('100,102,99,101 101,106,100,105 105,110,104,108 108,108.5,105,106 106,106.5,103,104 104,105,101,102 102,107,101.5,106 106,112,105,111 111,115,110,114 114,118,113,116 116,117,112,113 113,114,110,111 111,112,108,109 109,119.5,108.5,116 116,122,115,121 121,124,120,123');
const chochC = k('100,102,99,101 101,106,100,105 105,110,104,108 108,108.5,105,106 106,106.5,103,104 104,105,101,102 102,107,101.5,106 106,112,105,111 111,115,110,114 114,118,113,116 116,117,112,113 113,114,110,111 111,112,108,109 109,115,108.5,114 114,121,113,119 119,124,118,123 123,124,117,118 118,119,112,113 113,114,107,107.5 107.5,110,105,106');
const sweepC = k('110,111,106,107 107,108,100,104 104,109,103,108 108,112,107,110 110,111,105,106 106,107,102,103 103,104,97,102 102,110,101,109 109,115,108,114');
const liqC = k('100,104,99,103 103,110,102,106 106,107,101,102 102,106,101,105 105,109.9,104,107 107,108,103,104 104,108,103,107 107,113,106,108 108,109,100,101 101,102,95,96');
const fvgC = k('100,103,99,102 102,104,101,103 103,116,102,115 115,119,110,118 118,120,115,116 116,117,108,110 110,113,107,112 112,122,111,121');
// cluster (6-8), displacement (9) through the swing high at candle 2, return (13)
const obC = k('106,110,105,109 109,112,108,111 111,116,110,113 113,114,108,109 109,110,104,105 105,107,103,104 104,106,102.5,105 105,106,102.5,103 103,105,101,104 104,119,103,118 118,123,114,122 122,125,119,120 120,121,113,114 114,115,105,108 108,117,107,116 116,127,115,126');
const breakerC = k('106,110,105,109 109,112,108,111 111,116,110,113 113,114,108,109 109,110,104,105 105,107,103,104 104,106,102.5,105 105,106,102.5,103 103,105,101,104 104,119,103,118 118,123,114,122 122,123,111,112 112,113,98,99 99,101,95,97 97,105,96,104 104,106,92,93');
const sdC = k('120,121,116,117 117,118,108,109 109,110,101,102 102,103.5,100,102.5 102.5,103,100.5,101.5 101.5,110,101,109 109,118,108,117 117,121,116,120 120,121,114,115 115,116,103,106 106,114,105,113');
const dispC = k('100,102,99,101 101,103,100,100.5 100.5,102,99.5,101.5 101.5,102.5,100,101 101,109,100.8,108.5 108.5,116,108,115.5 115.5,122,115,121 121,122,118,119 119,120,115,116 116,117,110,112 112,119,111,118');
const premC = k('101,103,100,102 102,108,101,107 107,114,106,113 113,121,112,120 120,126,119,124 124,125,118,119 119,120,113,114 114,115,109,111 111,118,110,117 117,124,116,123');
const sessC = k('100,102,99,101 101,103,100,102 102,104,101,101 101,102,99,100 100,101,98,99 99,101,97,100 100,105,99,104 104,108,103,106 106,107,101,102 102,103,95,97 97,101,96,100 100,109,99,108 108,112,107,111');
const orbC = k('100,103,99,102 102,106,101,104 104,105,100,101 101,104,100.5,103 103,105.5,102,104 104,107,103,105 105,108,104,107.5 107.5,112,107,111 111,114,109,113 113,121,112,120');
// The handbook's two worked trades (textbook pp.89-90), candle for candle on the M3.
const dtrSellC = k('120,120.5,111,112 112,112.5,105.5,106 106,106.5,99.5,100 100,106.5,99.5,106 106,111,105.5,110 110,111.5,107.5,108 108,108.5,102.5,103 103,104,99.5,100 100,101,93.5,94');
const dtrBuyC = k('100,109,99.5,108 108,114.5,107.5,114 114,120.5,113.5,120 120,120.5,113.5,114 114,114.5,109,110 110,112.5,108.5,112 112,117.5,111.5,117 117,120.5,116,120 120,126.5,119,126');
const dtrSteps = long => {
  const s = long ? { o: 100, c: 120, tp: 126, sl: 109.5, en: 112, be: 119, way: 'bullish', act: 'Buy', ext: 'low', side: 'above', opp: 'up' } : { o: 120, c: 100, tp: 94, sl: 110.5, en: 108, be: 101, way: 'bearish', act: 'Sell', ext: 'high', side: 'below', opp: 'down' };
  const mid = seg(0, 110, 'M30 midpoint 110', long ? 'up' : 'down'), leg = [seg(0, s.o, '1.00 (leg start)'), seg(0, s.c, '0.00 (leg end)'), seg(0, 110, '0.50 = 110', 'accent')];
  return [
    S(3, `Macro is ${s.way} and price reached your M30 area. The M3 displaces with large bodies from ${s.o} to ${s.c}.`, [box(0, 100, 120, 'Displacement', 'accent', 2)]),
    S(3, 'Fib the leg body to body. Only 0, 0.50 and 1. The 0.50 is 110. Do not rest an order. Watch.', leg),
    S(5, `Price retraces to 110. Touching it is not the entry. This is the pullback you were waiting for.`, [...leg, focus(4, 'touch')]),
    S(6, `A ${s.way} candle CLOSES back ${s.side} 0.50 at ${s.en}. That is the rejection. ${s.act} the next candle.`, [...leg, focus(5, 'rejection')]),
    S(6, `Stop just ${long ? 'below' : 'above'} the body of the confirmation candle, at ${s.sl}. Target the opposing liquidity at ${s.tp}.`, [seg(5, s.en, `Entry ${s.en}`, 'accent'), seg(5, s.sl, `Stop ${s.sl}`, 'down'), seg(5, s.tp, `Target ${s.tp}`, 'up')]),
    S(8, `Halfway = (entry + target) / 2 = ${s.be}. When price gets there, move the stop to entry ${s.en}.`, [seg(5, s.en, 'Stop now at entry', 'down'), seg(5, s.be, `Halfway ${s.be}`, 'ink'), seg(5, s.tp, `Target ${s.tp}`, 'up')]),
    S(9, `Target hit. Risk 2.5, reward 14: about +5.6R before costs. Sequence: macro, M30 level, M3 displacement, 0.50, close, manage.`, [seg(5, s.tp, 'Target hit', 'up')]),
  ];
};
// MS-LSD confirmation entry (playbook p.11) on one illustrative chart.
const mslsdC = k('100,104,99,103 103,104,101,102 102,103,100,101 101,110,100.5,109 109,116,108,115 115,117,112,113 113,114,109,110 110,111,106,107 107,108,104,105 105,106,100.8,104 104,109,103.5,108.5 108.5,109,105,106 106,112,105.5,111.5 111.5,119,111,118 118,126,117,125');
const m15C = k('100,104,99,103 103,108,102,107 107,108,104,105 105,113,104.5,112 112,113,108,109 109,110,103,104 104,105,97,102.5 102.5,106,102,105 105,111,104.5,110 110,110.5,106,107 107,109,105.5,108.5 108.5,115,108,114 114,121,113,120 120,127,119,126');
const midC = k('100,102,98,99 99,101,97,100 100,121,99.5,120 120,122,116,117 117,118,112,113 113,114,109,111 111,116,108.5,115 115,123,114,122 122,127,121,126');

export const SCENES = {
  candles: { title: 'Reading a candle', tf: '15m', candles: k('100,110,97,108 108,112,99,101 101,104,95,103 103,120,102,119'), steps: [
    S(1, 'This candle opened at 100 and closed at 108. It closed above its open, so it is bullish.', [seg(0, 100, 'Open', 'ink', 0), seg(0, 108, 'Close', 'ink', 0)]),
    S(1, 'The wicks show the extremes: a high of 110 and a low of 97.', [mark(0, 'above', 'High'), mark(0, 'below', 'Low')]),
    S(2, 'The next one opened at 108 and closed at 101. Close below open: bearish.', [focus(1)]),
    S(3, 'A long lower wick: sellers pushed to 95, but the candle closed back up at 103.', [focus(2)]),
    S(4, 'A large body with small wicks shows one side in control. Always wait for the close before judging.', [focus(3)])] },
  risk: { title: 'Sizing a trade', tf: '5m', candles: k('100,103,99,102 102,104,96,98 98,101,97,100 100,109,99,108 108,113,107,112 112,119,111,118'), steps: [
    S(4, 'Candle 4 confirms a long. Entry is its close, 108.', [focus(3), seg(3, 108, 'Entry 108', 'accent')]),
    S(4, 'The trade is wrong below the swing low at 96. The stop goes just under it, at 95: 13 points of risk.', [seg(1, 95, 'Stop 95', 'down')]),
    S(4, 'On MNQ, 13 points x $2 = $26 per contract. With $260 of risk, trade 10 contracts.', [seg(1, 95, 'Stop 95', 'down')]),
    S(4, 'A 1:2 target is 26 points above entry: 134. That is +2R. A stop is -1R.', [seg(3, 134, 'Target +2R', 'up'), seg(1, 95, 'Stop -1R', 'down'), seg(3, 108, 'Entry', 'accent')])] },
  swings: { title: 'Finding swing points', tf: '15m', candles: swingsC, steps: [
    S(3, 'Price is rising. Is the third candle a swing high? We cannot know yet.', [focus(2, '?')]),
    S(6, 'Three candles in a row failed to go above it. That pullback confirms the swing high.', [mark(2, 'above', 'H', 'down')]),
    S(9, 'From there the lowest wick is tracked. Three candles that fail to go below it confirm the swing low.', [mark(2, 'above', 'H', 'down'), mark(5, 'below', 'L', 'up')]),
    S(13, 'Highs and lows always alternate, and each new one is compared with the last of its kind: HH, LH, HL or LL.', [mark(2, 'above', 'H', 'down'), mark(5, 'below', 'L', 'up'), mark(8, 'above', 'HH', 'up')])] },
  trend: { title: 'Higher highs, higher lows', tf: '15m', candles: trendC, steps: [
    S(9, 'A swing high, a three candle pullback, a swing low. Then a close above the high turns structure bullish.', [mark(2, 'above', 'H'), mark(5, 'below', 'L'), seg(2, 110, 'CHoCH', 'up', 7)]),
    S(16, 'The next high is higher (HH), the low holds higher (HL), and price closes through again: BOS.', [mark(2, 'above', 'H'), mark(5, 'below', 'L'), mark(9, 'above', 'HH', 'up'), mark(12, 'below', 'HL', 'up'), seg(9, 118, 'BOS', 'up', 14)]),
    S(23, 'It repeats. While closes keep breaking highs, look for longs from the higher lows.', [mark(9, 'above', 'HH', 'up'), mark(12, 'below', 'HL', 'up'), mark(16, 'above', 'HH', 'up'), mark(19, 'below', 'HL', 'up'), seg(16, 127, 'BOS', 'up', 21)])] },
  bos: { title: 'Break of structure', tf: '15m', candles: bosC, steps: [
    S(13, 'Structure is bullish and a swing high at 118 is confirmed. It is the level to beat.', [seg(9, 118, 'Swing high')]),
    S(14, 'This candle wicks to 119.5 but closes at 116. That is a sweep, not a break.', [seg(9, 118, 'Swing high'), focus(13, 'wick only')]),
    S(16, 'Now a candle closes at 121, above the level. Break of structure: the trend continues.', [seg(9, 118, 'Broken on the close', 'up', 14), focus(14, 'BOS')])] },
  choch: { title: 'Change of character', tf: '15m', candles: chochC, steps: [
    S(16, 'An uptrend: higher highs and higher lows. The last confirmed higher low is 108.', [seg(12, 108, 'Last higher low'), mark(9, 'above', 'HH', 'up'), mark(12, 'below', 'HL', 'up')]),
    S(18, 'Price pulls back toward it. Nothing has changed yet.', [seg(12, 108, 'Last higher low')]),
    S(20, 'This candle closes at 107.5, below the higher low. Change of character: the first warning of a turn.', [seg(12, 108, 'Closed through', 'down', 18), focus(18, 'CHoCH')])] },
  sweep: { title: 'A liquidity sweep', tf: '5m', candles: sweepC, steps: [
    S(5, 'A clear swing low at 100. Sell stops are likely resting under it.', [seg(1, 100, 'Liquidity', 'accent')]),
    S(7, 'Price drops to 97, triggering those stops, then closes back at 102. A sweep, not a break.', [seg(1, 100, 'Swept', 'accent'), focus(6, 'sweep')]),
    S(9, 'The rejection is followed by strong buying. A stop for this long belongs under the 97 wick.', [seg(1, 100, 'Swept', 'accent', 6), seg(6, 97, 'Stop below wick', 'down')])] },
  liquidity: { title: 'Equal highs', tf: '15m', candles: liqC, steps: [
    S(3, 'A swing high at 110.', [mark(1, 'above', 'High')]),
    S(7, 'A second high stops at almost the same price. These are equal highs, with buy stops resting above.', [mark(1, 'above'), mark(4, 'above'), seg(1, 110, 'Equal highs', 'accent')]),
    S(8, 'Price runs to 113 to take them, and closes back at 108.', [seg(1, 110, 'Swept', 'accent'), focus(7, 'sweep')]),
    S(10, 'With the liquidity taken, price falls away. A sweep does not guarantee this; it is the thing to watch for.', [seg(1, 110, 'Swept', 'accent', 7)])] },
  displacement: { title: 'Displacement', tf: '5m', candles: dispC, steps: [
    S(4, 'Quiet candles: small bodies, lots of overlap. No one is in control.', []),
    S(7, 'Three large bodies with tiny wicks and almost no overlap. This is displacement.', [box(4, 101, 121, 'Displacement', 'accent', 6)]),
    S(11, 'Do not chase it. The better location is the pullback, here to about half of the leg.', [seg(4, 111, '50% of the leg', 'accent'), focus(9, 'entry area')])] },
  fvg: { title: 'How a fair value gap forms', tf: '5m', candles: fvgC, steps: [
    S(2, 'Candle 1: its high is 104.', [seg(1, 104, 'Candle 1 high', 'ink', 3)]),
    S(3, 'Candle 2 is a large move up.', [focus(2, '2')]),
    S(4, 'Candle 3: its low is 110. Between 104 and 110 the wicks never overlap. That space is the gap.', [box(2, 104, 110, 'Bullish FVG', 'up'), mark(1, 'below', '1'), mark(3, 'above', '3')]),
    S(7, 'Price comes back into the gap and holds.', [box(2, 104, 110, 'FVG', 'up'), focus(6, 'retest')]),
    S(8, 'Buyers resume. The stop for this entry sits below the far edge of the gap.', [box(2, 104, 110, 'FVG', 'up'), seg(6, 103, 'Stop', 'down')])] },
  ob: { title: 'Building an order block', tf: '15m', candles: obC, steps: [
    S(8, 'Price has a swing high at 116, then drifts into a tight cluster of small candles.', [seg(2, 116, 'Swing high')]),
    S(10, 'A large candle breaks away and closes at 118, above the swing high.', [seg(2, 116, 'Broken', 'up', 9), focus(9, 'displacement')]),
    S(11, 'The candle after it starts at 114, leaving a gap above the cluster. Break plus gap: the cluster is an order block.', [box(5, 101, 107, 'Demand order block', 'up'), box(9, 106, 114, 'FVG', 'accent', 10)]),
    S(14, 'First return to the zone. This is the moment the setup is watched.', [box(5, 101, 107, 'Demand order block', 'up'), focus(13, 'first tap')]),
    S(16, 'The zone holds and price continues. The stop belonged below 101.', [box(5, 101, 107, 'Demand order block', 'up'), seg(13, 100, 'Stop', 'down')])] },
  breaker: { title: 'When a zone fails', tf: '15m', candles: breakerC, steps: [
    S(11, 'A valid demand order block between 101 and 107.', [box(5, 101, 107, 'Demand', 'up')]),
    S(13, 'Price closes at 99, straight through the zone. The demand has failed.', [box(5, 101, 107, 'Broken', 'down'), focus(12, 'close below')]),
    S(16, 'The return from below is rejected. The old demand now acts as resistance: a breaker.', [box(5, 101, 107, 'Bearish breaker', 'down'), focus(14, 'retest')])] },
  sd: { title: 'Drop, base, rally', tf: '15m', candles: sdC, steps: [
    S(3, 'A strong drop.', [mark(1, 'above', 'Drop', 'down')]),
    S(5, 'Then small candles pause: the base.', [box(3, 100, 103.5, 'Base', 'accent', 4)]),
    S(7, 'A strong rally leaves. Drop, base, rally creates demand: lowest wick to the top of the bodies.', [box(3, 100, 102.5, 'Demand zone', 'up')]),
    S(11, 'The first return reacts from the zone.', [box(3, 100, 102.5, 'Demand zone', 'up'), focus(9, 'retest')])] },
  premium: { title: 'Premium and discount', tf: '1H', candles: premC, steps: [
    S(5, 'A swing from 100 up to 126.', [seg(0, 126, 'Swing high'), seg(0, 100, 'Swing low')]),
    S(5, 'Halfway is 113. Above it is premium, below it discount.', [seg(0, 126, 'High'), seg(0, 100, 'Low'), seg(0, 113, '50%', 'accent'), box(0, 100, 113, 'Discount', 'up'), box(0, 113, 126, 'Premium', 'down')]),
    S(10, 'Price retraced below 50% before turning up. Longs from discount have more room to the old high.', [seg(0, 113, '50%', 'accent'), seg(0, 126, 'Target'), focus(7, 'discount')])] },
  sessions: { title: 'Session highs and lows', tf: '30m', candles: sessC, steps: [
    S(5, 'Asia builds a range.', [band(0, 4, 'Asia'), seg(0, 104, 'Asia high'), seg(0, 98, 'Asia low')]),
    S(9, 'London breaks above the Asia high.', [band(0, 4, 'Asia'), band(5, 8, 'London'), seg(0, 104, 'Asia high'), seg(0, 98, 'Asia low')]),
    S(11, 'Then London reverses and sweeps the Asia low before New York.', [band(5, 8, 'London'), seg(0, 98, 'Asia low'), focus(9, 'sweep')]),
    S(13, 'New York drives the other way. Knowing which levels are already taken tells you what is left.', [band(10, 12, 'New York'), seg(0, 98, 'Taken'), seg(5, 108, 'London high')])] },
  orb: { title: 'Opening range breakout', tf: '5m', candles: orbC, steps: [
    S(3, 'The first three 5m candles, 09:30 to 09:45, form the opening range. Together they closed green, so only a long is possible.', [box(0, 99, 106, 'Opening range', 'accent', 2)]),
    S(5, 'Price moves inside the range. No trade.', [box(0, 99, 106, 'Opening range', 'accent')]),
    S(6, 'This candle wicks to 107 but closes at 105, inside. Still no trade.', [box(0, 99, 106, 'Range', 'accent'), focus(5, 'wick only')]),
    S(7, 'The first close outside is at 107.5, above 106. With yesterday above its 20-day average, this is the entry: stop below 99.', [box(0, 99, 106, 'Range', 'accent'), focus(6, 'close'), seg(6, 98.75, 'Stop', 'down')]),
    S(10, 'Risk is 8.75 points, so the 0.5R target is 111.9. Set both together, then hands off.', [box(0, 99, 106, 'Range', 'accent'), seg(6, 107.5, 'Entry', 'accent'), seg(6, 98.75, 'Stop', 'down'), seg(6, 111.9, 'Target 0.5R', 'up')])] },
  midpoint: { title: 'DTR: midpoint and 0.50', tf: '30m and 3m', candles: midC, steps: [
    S(3, 'A large bullish M30 candle, open 100, close 120. It agrees with a bullish macro.', [focus(2, 'M30')]),
    S(3, 'Body midpoint: (100 + 120) / 2 = 110. This is the area to watch.', [seg(2, 110, 'Midpoint 110', 'up')]),
    S(7, 'Price returns to the area. Arriving is not enough: wait for displacement and a completed rejection.', [seg(2, 110, 'Area', 'up'), focus(6, 'rejection')]),
    S(9, 'Buyers deliver. Halfway to target, the stop moves to entry.', [seg(2, 110, 'Area', 'up'), seg(6, 115, 'Entry', 'accent'), seg(6, 108, 'Stop', 'down'), seg(6, 131, 'Target', 'up'), seg(6, 123, 'Halfway: stop to entry', 'ink')])] },
  dtrbuy: { title: 'DTR buy: full trade', tf: '3m', candles: dtrBuyC, steps: dtrSteps(true) },
  dtrsell: { title: 'DTR sell: full trade', tf: '3m', candles: dtrSellC, steps: dtrSteps(false) },
  mslsd: { title: 'MS-LSD buy: confirmation entry', tf: '15m into 1m', candles: mslsdC, steps: [
    S(5, 'The 4H is bullish. A strong leg broke structure and left a 15m demand zone at its origin.', [box(2, 100, 103, '15m demand', 'up')]),
    S(8, 'Price pulls back. A small swing low forms at 104 above the zone. Stops rest under it.', [box(2, 100, 103, '15m demand', 'up'), seg(8, 104, 'Internal liquidity', 'accent')]),
    S(10, 'The next candle runs 104 into the zone and closes back up: the liquidity is swept.', [box(2, 100, 103, '15m demand', 'up'), seg(8, 104, 'Swept', 'accent'), focus(9, 'sweep')]),
    S(11, 'The 1m closes above the last lower high: change of character. The pullback has ended.', [seg(8, 108, 'CHoCH', 'up'), focus(10, 'CHoCH')]),
    S(12, 'Do not chase. Price returns to the new 1m demand and reacts. Enter here.', [box(9, 101, 105.5, '1m demand', 'up'), focus(11, 'tap')]),
    S(12, 'Stop just beyond the 1m zone. Target the previous 15m high. Aim for 3R; 1R is the floor.', [seg(11, 106, 'Entry', 'accent'), seg(11, 100.5, 'Stop', 'down'), seg(11, 123, 'Target 3R+', 'up')]),
    S(15, 'Target hit. Breakeven after a new 5m swing, then trail behind each one.', [seg(11, 123, 'Target hit', 'up')])] },
  m15: { title: 'M15 Pro Trend: London sweep', tf: '15m into 1m', candles: m15C, steps: [
    S(5, 'M15 is making higher highs and higher lows: the bias is long. Only buys.', [mark(3, 'above', 'HH')]),
    S(6, 'Price sells into the session low. Sellers look in control, but this is where stops rest.', [seg(0, 99, 'London low', 'accent')]),
    S(7, 'A wick takes the low and the candle closes back above it: session liquidity swept.', [seg(0, 99, 'London low', 'accent'), focus(6, 'sweep')]),
    S(9, 'On the 1m, price closes through the last high: change of character with the M15.', [seg(5, 106, '1m CHoCH', 'up'), focus(8, 'CHoCH')]),
    S(11, 'Price pulls back into the 1m order block or gap it left, then reacts. Enter.', [box(7, 105, 107, '1m OB', 'up'), focus(10, 'reaction')]),
    S(11, 'Stop beyond the entry swing. Aim for 1:3; under 1:1 there is no trade.', [seg(10, 108.5, 'Entry', 'accent'), seg(10, 103, 'Stop', 'down'), seg(10, 125, 'Target 3R', 'up')]),
    S(14, 'Half off at halfway, stop to breakeven after the swing breaks, the rest to target.', [seg(10, 117, 'Take 50%', 'ink'), seg(10, 125, 'Target hit', 'up')])] },
};
