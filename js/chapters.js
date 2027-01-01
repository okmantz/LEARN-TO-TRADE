// The zero to hero plan for each strategy. Every chapter adds ONE thing and keeps everything before
// it: on the practice chart you redo the earlier chapters, then work the new one. Pure data.
//
// phase    the last phase of the guided walk (walk.js) this chapter runs up to
// scene    [lesson scene, first step, last step] from scenes.js: the animation that teaches it
// see      what to look for, as short cards: [big word, one line]
// rules    step ids in course.js that hold the long-form rules for this chapter
const c = (id, phase, title, goal, scene, see, rules) => ({ id, phase, title, goal, scene, see, rules, kind: 'chapter' });

const full = key => ({ id: 'full', phase: null, kind: 'full', title: 'The whole trade, coached', goal: 'Every step in order on a fresh chart, then you make the call.', rules: ['guided', 'rules'] });
const solo = key => ({ id: 'solo', phase: null, kind: 'solo', title: 'Solo: spot it yourself', goal: 'Step the candles and act. A checklist is there if you need it.', rules: ['solo', 'replay'] });

export const CHAPTERS = {
  dtr: [
    c('h4', 'H4', 'Pick your side and read H4', 'Macro says buy or sell. H4 says how price is behaving right now.', ['premium', 0, 2],
      [['Side', 'Your macro view picks buys or sells. Never both.'], ['H4', 'Look at the two newest closed H4 candles.'], ['4 words', 'Delivering, retracing, resuming or unclear.']], ['trend', 'macro', 'h4']),
    c('location', 'Location', 'Find the M30 level', 'One big candle, and the middle of its body. That is the only place you look.', ['midpoint', 0, 2],
      [['Big body', 'A candle much bigger than its neighbors, in your color.'], ['Middle', '(open + close) ÷ 2. Ignore the wicks.'], ['Return', 'Price must leave it and then come back.']], ['mid']),
    c('leg', 'Leg', 'See the push and measure it', 'Price has to leave your level with force. Then you measure that push.', ['dtrbuy', 0, 1],
      [['Force', 'Large M3 bodies with little overlap.'], ['Fib', 'Body to body, start of the push to the end.'], ['0.50', 'Half way back down the push. This is your price.']], ['disp', 'fib']),
    c('entry', 'Entry', 'Wait for the close', 'Price comes back to 0.50. A finished candle closing your way is the trigger.', ['dtrbuy', 2, 3],
      [['Touch', 'A touch of 0.50 is not an entry.'], ['Close', 'Wait for the candle to finish and close your way.'], ['Cancel', 'A close past the start of the leg kills the idea.']], ['half']),
    c('plan', 'Plan', 'Stop, target, halfway', 'Know where you are wrong and where you get paid before you click.', ['dtrbuy', 4, 6],
      [['Stop', 'Just past the body of the confirmation candle.'], ['Target', 'The nearest M30 swing nobody has taken yet. None: no trade.'], ['Halfway', 'At half way to target, move the stop to your entry.']], ['risk']),
    full('dtr'), solo('dtr')],
  m15: [
    c('trend', 'Trend', 'Read the M15 trend', 'The trend gives you your only side.', ['trend', 0, 2],
      [['Up', 'Higher highs and higher lows: only buys.'], ['Down', 'Lower highs and lower lows: only sells.'], ['Flip', 'Only a close past the protected swing changes it.']], ['swings', 'trend']),
    c('time', 'Time', 'Check the clock', 'This strategy only trades 02:00 to 10:00 New York.', ['sessions', 0, 3],
      [['02:00', 'The window opens with Frankfurt and London.'], ['10:00', 'After this, no new trades.'], ['Levels', 'Each session leaves a high and a low behind.']], ['liquidity']),
    c('location', 'Location', 'Find the reason to act', 'A session low or high gets swept, or price returns to a London zone.', ['sweep', 0, 2],
      [['Sweep', 'A wick runs the level, the candle closes back.'], ['Zone', 'In New York, a return to the London order block.'], ['Nothing', 'No sweep and no zone means no trade.']], ['liquidity', 'ob', 'fvg']),
    c('trigger', 'Trigger', 'Wait for the 1m to turn', 'A 1m candle must close through structure your way.', ['choch', 0, 2],
      [['1m', 'Drop down only after you have a location.'], ['Close', 'The body must close past the last swing.'], ['Wick', 'A wick alone is not a turn.']], ['breaks']),
    c('entry', 'Entry', 'Enter on the pullback', 'Price comes back to the zone or gap the turn left, and reacts.', ['m15', 3, 4],
      [['Box', 'Last opposite candle before the push.'], ['Gap', 'Three candles, outer wicks do not touch.'], ['React', 'Price taps it and closes back your way.']], ['ob', 'fvg']),
    c('plan', 'Plan', 'Stop, target, manage', 'Risk small, and only if there is room to get paid.', ['m15', 5, 6],
      [['Stop', 'Just past the swing that made the 1m turn.'], ['Room', 'Nearest untaken level must pay at least 1 to 1.'], ['Manage', 'Half off at halfway, then protect the rest.']], ['risk']),
    full('m15'), solo('m15')],
  orb: [
    c('side', 'Side', 'Pick your side before the open', 'One line on the daily chart decides buys or sells.', ['orb', 0, 0],
      [['Above', 'Yesterday closed above its 20-day average: buys only.'], ['Below', 'Closed below it: sells only.'], ['Locked', 'Decide before 9:30 and do not change it.']], ['range']),
    c('range', 'Range', 'Draw the opening range', 'The first 15 minutes make a box. Everything is measured from it.', ['orb', 0, 1],
      [['9:30', 'Three 5m candles: 9:30, 9:35, 9:40.'], ['Box', 'Highest wick to lowest wick.'], ['Color', 'Buys need a green 15 minutes. Sells need red.']], ['range']),
    c('break', 'Break', 'Catch the real breakout', 'The first 5m candle that closes outside the box, on your side.', ['orb', 2, 3],
      [['Close', 'A wick outside does not count.'], ['By 11', 'It has to happen by 11:00.'], ['No chase', 'More than half a box past the edge is late.']], ['break']),
    c('plan', 'Plan', 'Stop and target', 'Stop past the far side of the box. Small target. Hands off.', ['orb', 4, 4],
      [['Stop', 'One tick beyond the other side of the box.'], ['Target', 'Half the stop distance (0.5R).'], ['One', 'One trade a day. Leave both orders alone.']], ['risk']),
    full('orb'), solo('orb')],
  mslsd: [
    c('bias', 'Bias', 'Set the 4H bias', 'The 4H says which side. The 15m has to agree.', ['trend', 0, 2],
      [['4H', 'Higher highs and lows: buys. Lower: sells.'], ['15m', 'Its protected swing must be holding.'], ['Unclear', 'No clear trend, no trade.']], ['swings', 'trend', 'breaks']),
    c('zone', 'Zone', 'Mark the 15m zone', 'The last opposite candle before a move that broke structure.', ['ob', 0, 3],
      [['Push', 'A big candle that breaks a swing and leaves a gap.'], ['Block', 'The small candles just before it.'], ['Fresh', 'Only the first visit counts.']], ['ob']),
    c('sweep', 'Sweep', 'Wait for the stop hunt', 'Price pokes past a small swing near the zone and closes back.', ['mslsd', 1, 2],
      [['Stops', 'They rest just past small lows and highs.'], ['Wick', 'The wick takes them.'], ['Close', 'The candle closes back: that is the sweep.']], ['liquidity']),
    c('turn', 'Turn', 'See the 1m change character', 'After the sweep, a 1m candle closes through the last swing.', ['mslsd', 3, 3],
      [['After', 'It only counts after the sweep.'], ['Close', 'A body close through the swing.'], ['Name', 'This is the change of character (CHoCH).']], ['breaks']),
    c('entry', 'Entry', 'Enter on the return', 'Price comes back to the new 1m zone and reacts. Not in Asia.', ['mslsd', 4, 4],
      [['Wait', 'Do not chase the turn.'], ['Tap', 'Price returns to the 1m zone and closes your way.'], ['Session', 'No entries from 18:00 to midnight New York.']], ['ob']),
    c('plan', 'Plan', 'Stop and room', 'Stop past the zone. The next 15m swing is the target.', ['mslsd', 5, 6],
      [['Stop', 'Just past the swing that made the turn.'], ['Target', 'The previous 15m swing.'], ['Room', 'Aim for 3R. Under 1R, skip it.']], ['risk']),
    full('mslsd'), solo('mslsd')],
};
