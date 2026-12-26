// "Is it or isn't it?" cases: small hand-built charts, including the near-misses that fool people.
// `check` says which engine test proves the answer; tools/test.mjs runs every one of them.
const k = s => s.split(' ').map(x => x.split(',').map(Number));
const seg = (from, price, label, color = 'ink', to) => ({ kind: 'seg', from, to, price, label, color, dash: true });
const box = (from, bot, top, label, color = 'accent', to) => ({ kind: 'box', from, to, bot, top, label, color });
const focus = i => ({ kind: 'focus', i });
const YN = ['Yes', 'No'];
const EVENT = ['Break of structure', 'Change of character', 'Liquidity sweep', 'Nothing yet'];
const c = (q, candles, answer, why, check, ov = [], options = YN) => ({ q, candles: k(candles), answer, why, check, ov, options });

const OB = '106,110,105,109 109,112,108,111 111,116,110,113 113,114,108,109 109,110,104,105 105,107,103,104 104,106,102.5,105 105,106,102.5,103 103,105,101,104';

export const CASES = {
  swings: [
    c('Is the second candle a confirmed swing high?', '100,103,99,102 102,108,101,106 106,107,103,104 104,105,101,102 102,104,100,101', 'Yes', 'Three candles in a row failed to go above 108. That pullback confirms it.', ['swing', 1, 'H'], [focus(1)]),
    c('Is the second candle a confirmed swing high?', '100,103,99,102 102,108,101,106 106,107,103,104 104,105,101,102', 'No', 'Only two candles have failed to go above it. It is still a candidate.', ['swing', 1, 'H'], [focus(1)]),
    c('Is the second candle a swing high?', '100,103,99,102 102,108,101,106 106,107,103,104 104,105,101,102 102,109,101,108', 'No', 'The pullback was only two candles. The next candle traded to 109, so the high moved there.', ['swing', 1, 'H'], [seg(1, 108, 'Exceeded')]),
    c('Is the fifth candle a confirmed swing low?', '103,105,102,104 104,110,103,109 109,109.5,105,106 106,107,101,102 102,103,96,98 98,101,97,100 100,103,99,102 102,105,100,104', 'Yes', 'It is the lowest wick after the swing high, and three candles since have failed to go under 96.', ['swing', 4, 'L'], [focus(4)]),
  ],
  fvg: [
    c('Is there a fair value gap?', '100,103,99,102 102,110,101,109 109,113,105,112', 'Yes', 'Bullish. Candle 1 stops at 103 and candle 3 starts at 105. Nothing overlaps between them.', ['fvg', 1], [box(0, 103, 105, 'FVG', 'up')]),
    c('Is there a fair value gap?', '100,106,99,102 102,110,101,109 109,113,105,112', 'No', 'Candle 1 reaches 106, above candle 3\'s low of 105. The wicks overlap, however big the middle candle looks.', ['fvg', 1], [seg(0, 106, 'Candle 1 high'), seg(2, 105, 'Candle 3 low', 'accent')]),
    c('Is there a fair value gap?', '110,111,106,107 107,108,98,99 99,103,96,97', 'Yes', 'Bearish. Candle 1 bottoms at 106 and candle 3 tops at 103.', ['fvg', 1], [box(0, 103, 106, 'FVG', 'down')]),
    c('Is there a fair value gap?', '100,104,99,101 101,112,100,111 111,114,104,113', 'No', 'The two wicks meet at exactly 104. Touching is not a gap.', ['fvg', 1], [seg(0, 104, 'Wicks touch')]),
  ],
  bos: [
    c('Structure is bullish. What did the last candle do at the swing high?', '100,102,99,101 101,106,100,105 105,110,104,108 108,108.5,105,106 106,106.5,103,104 104,105,101,102 102,107,101.5,106 106,112,105,111 111,115,110,114 114,118,113,116 116,117,112,113 113,114,110,111 111,112,108,109 109,119,108.5,118.8', 'Break of structure', 'It closed at 118.8, above the confirmed swing high at 118, in the direction of the trend.', ['event', 'BOS'], [seg(9, 118, 'Swing high')], EVENT),
    c('Structure is bullish. What did the last candle do at the swing high?', '100,102,99,101 101,106,100,105 105,110,104,108 108,108.5,105,106 106,106.5,103,104 104,105,101,102 102,107,101.5,106 106,112,105,111 111,115,110,114 114,118,113,116 116,117,112,113 113,114,110,111 111,112,108,109 109,119.5,108.5,116', 'Liquidity sweep', 'It traded to 119.5 but closed at 116, back under the level. A wick is never a break.', ['event', 'sweep'], [seg(9, 118, 'Swing high')], EVENT),
    c('Structure is bullish. What did the last candle do at the swing high?', '100,102,99,101 101,106,100,105 105,110,104,108 108,108.5,105,106 106,106.5,103,104 104,105,101,102 102,107,101.5,106 106,112,105,111 111,115,110,114 114,118,113,116 116,117,112,113 113,114,110,111 111,112,108,109 109,117,108.5,116', 'Nothing yet', 'It never reached 118. Getting close is not a break or a sweep.', ['event', null], [seg(9, 118, 'Swing high')], EVENT),
  ],
  choch: [
    c('The trend was up. What did the last candle do?', '100,102,99,101 101,106,100,105 105,110,104,108 108,108.5,105,106 106,106.5,103,104 104,105,101,102 102,107,101.5,106 106,112,105,111 111,115,110,114 114,118,113,116 116,117,112,113 113,114,110,111 111,112,108,109 109,115,108.5,114 114,121,113,119 119,124,118,123 123,124,117,118 118,119,112,113 113,114,107,107.5', 'Change of character', 'It closed below the last higher low (108): the first close against the uptrend.', ['event', 'CHoCH'], [seg(12, 108, 'Last higher low')], EVENT),
    c('The trend was up. What did the last candle do?', '100,102,99,101 101,106,100,105 105,110,104,108 108,108.5,105,106 106,106.5,103,104 104,105,101,102 102,107,101.5,106 106,112,105,111 111,115,110,114 114,118,113,116 116,117,112,113 113,114,110,111 111,112,108,109 109,115,108.5,114 114,121,113,119 119,124,118,123 123,124,117,118 118,119,112,113 113,114,107,111', 'Liquidity sweep', 'It dipped under 108 and closed back above it. The uptrend has not changed character.', ['event', 'sweep'], [seg(12, 108, 'Last higher low')], EVENT),
  ],
  sweep: [
    c('Did the last candle sweep the swing low?', '110,112,108,109 109,110,104,105 105,106,100,102 102,106,101,105 105,108,104,107 107,109,106,108 108,109,105,106 106,108,97,102', 'Yes', 'Price ran to 97, under the confirmed low at 100, and closed back above at 102.', ['isSweep'], [seg(2, 100, 'Swing low')]),
    c('Did the last candle sweep the swing low?', '110,112,108,109 109,110,104,105 105,106,100,102 102,106,101,105 105,108,104,107 107,109,106,108 108,109,105,106 106,108,97,98', 'No', 'It closed at 98, below the level. Price accepted the lower prices: that is a break.', ['isSweep'], [seg(2, 100, 'Swing low')]),
  ],
  liquidity: [
    c('Is there untouched liquidity resting at equal highs?', '100,104,99,103 103,110,102,106 106,107,101,102 102,106,101,105 105,110,104,107 107,108,103,104', 'Yes', 'Two swing highs at 110 and nothing has traded above since. Stops are likely just over them.', ['eq'], [seg(1, 110, 'Equal highs', 'accent')]),
    c('Is there untouched liquidity resting at equal highs?', '100,104,99,103 103,110,102,106 106,107,101,102 102,106,101,105 105,110,104,107 107,108,103,104 104,114,103,113', 'No', 'The last candle ran straight through 110. Those stops have been triggered, so it is no longer a target.', ['eq'], [seg(1, 110, 'Already taken', 'down')]),
    c('Is there untouched liquidity resting at equal highs?', '100,104,99,103 103,110,102,106 106,107,101,102 102,106,101,105 105,116,104,107 107,108,103,104', 'No', '110 and 116 are not equal. Two different highs are two different levels.', ['eq'], [seg(1, 110, '110'), seg(4, 116, '116')]),
  ],
  ob: [
    c('Do the candles before the big green move make a valid bullish order block?', `${OB} 104,119,103,118 118,123,114,122`, 'Yes', 'Displacement closed above the swing high at 116 and left a gap. The cluster before it is the order block.', ['ob'], [box(6, 101, 106, 'Order block', 'up'), seg(2, 116, 'Broken swing high')]),
    c('Do the candles before the big green move make a valid bullish order block?', `${OB} 104,119,103,118 118,123,104,122`, 'No', 'The candle after the move dips back to 104, under the 105 high before it. No fair value gap was left.', ['ob'], [seg(8, 105, 'Candle 1 high'), seg(10, 104, 'Candle 3 low', 'accent')]),
    c('Do the candles before the big green move make a valid bullish order block?', `${OB} 104,115,103,114 114,115.5,108,115`, 'No', 'There is a gap, but price never closed above the swing high at 116. Nothing was broken.', ['ob'], [seg(2, 116, 'Not broken')]),
    c('Do the candles before the big candle make a valid bullish order block?', `${OB} 104,124,103,109 109,123,108,122`, 'No', 'The big candle is mostly wick: it closed at 109 after reaching 124. That is rejection, not displacement.', ['ob'], [focus(9)]),
  ],
  breaker: [
    c('Has this demand zone failed?', `${OB} 104,119,103,118 118,123,114,122 122,123,111,112 112,113,98,99`, 'Yes', 'A candle closed at 99, below the bottom of the zone (101). It may now act as resistance.', ['broken'], [box(6, 101, 106, 'Demand', 'up')]),
    c('Has this demand zone failed?', `${OB} 104,119,103,118 118,123,114,122 122,123,111,112 112,113,99,104`, 'No', 'The wick went under 101 but the close at 104 is back inside. That is a tap, not a break.', ['broken'], [box(6, 101, 106, 'Demand', 'up')]),
  ],
  premium: [
    c('The swing runs from 100 to 120. Is the last price in discount?', '101,108,100,107 107,115,106,114 114,120,112,116 116,117,108,109 109,110,105,106', 'Yes', 'Halfway is 110. A close of 106 is below it, so it is cheap relative to this swing.', ['discount', 100, 120], [seg(0, 120, 'Swing high'), seg(0, 100, 'Swing low'), seg(0, 110, '50%', 'accent')]),
    c('The swing runs from 100 to 120. Is the last price in discount?', '101,108,100,107 107,115,106,114 114,120,112,116 116,117,112,114', 'No', 'A close of 114 is above the 110 halfway line: premium. A buy here pays up.', ['discount', 100, 120], [seg(0, 120, 'Swing high'), seg(0, 100, 'Swing low'), seg(0, 110, '50%', 'accent')]),
  ],
  orb: [
    c('The box is the opening range. Has a breakout confirmed?', '100,104,99,103 103,106,101,102 102,105,100,104 104,109,103,108', 'Yes', 'The last candle closed at 108, above the range high of 106.', ['orb'], [box(0, 99, 106, 'Opening range', 'accent', 2)]),
    c('The box is the opening range. Has a breakout confirmed?', '100,104,99,103 103,106,101,102 102,105,100,104 104,109,103,105', 'No', 'It poked to 109 but closed at 105, inside the range. Wicks do not count.', ['orb'], [box(0, 99, 106, 'Opening range', 'accent', 2)]),
  ],
};
