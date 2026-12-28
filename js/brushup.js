// 60-second brush-up cards: recap, checklist, traps, worked example, source.
// Textbook governs; desk/Owen account rules are labeled as such, never as textbook.
export const BRUSHUP = {
  dtr: {
    recap: 'Box a big M30 candle and mark its body midpoint. Price leaves, then comes back. An M3 leg of 2.5 ATR or more pushes away from the midpoint: rest a limit at its 0.50. Stop just past the leg origin, target M30 liquidity paying at least 1R, stop to entry halfway. H4 structure grades it A or B.',
    checklist: ['M30 body is 1.4 ATR+, 2.4 times usual, 47%+ of range', 'Price left by three quarters of a body and came back to the midpoint', 'M3 leg of 2.5 ATR or more, measured body to body', 'Limit at 0.50; stop 2 ticks past the leg origin', 'Target pays at least 1R; halfway price noted', 'H4 grade noted'],
    traps: ['Entering because price arrived at the midpoint', 'Chasing a leg that never retraced to 0.50', 'Fib from wicks, or using 0.618/0.786', 'A third try on the same box'],
    example: 'M30 bullish body 100 to 110, midpoint 105. Price runs to 130, then returns to 105 and wicks 104. An M3 leg runs body 105 to 113: 0.50 is 109. Limit 109, stop 103.5, target the 122 swing (2.4R), stop to entry at 115.5.',
    source: 'DTR Handbook and textbook for the structure of the method; numeric thresholds and the resting limit are measured from marked charts. See the DTR rulebook.',
  },
  m15: {
    recap: 'M15 trend is the bias: a close through the protected swing is a change of character and flips it. Area of interest = one of the named session setups: a session liquidity sweep, or New York back at a London Strong POI. Weak POI (OB without BOS), broad cluster and No POI do not qualify; an FVG alone is an entry zone, not the POI. Trigger: M1 CHoCH or BOS aligned with M15, then a pullback into the M1 OB/FVG it left. Target the nearest untaken liquidity: 1:3 is the aim, 1:1 the floor. BE after the entry swing breaks; close 50% at 50% of target.',
    checklist: ['M15 trend clear, trade with it', '02:00–10:00 ET window; no CPI/NFP/FOMC session; not before retail sales/core PCE', 'Named session setup: sweep + reclaim, or NY return to a London POI', 'M1 CHoCH/BOS aligned', 'Pullback into the M1 OB/FVG, with a reaction candle', 'Stop beyond entry swing; at least 1:1 to real liquidity'],
    traps: ['Calling a filled FVG or a tapped OB a POI', 'Trigger in the middle of nowhere', 'Counter-internal entries while learning', 'Inventing a farther target to make the ratio look good'],
    example: 'M15 HH/HL. New York sweeps the London low and reclaims it, or first-taps a fresh demand OB that London left with BOS+impulse. M1 CHoCH up prints, price dips into the gap it left and closes up: enter, stop below the 1m swing, target the next untaken swing, half off halfway, BE once the entry swing high breaks.',
    source: 'M15 Playbook p.1 (AOI, trigger, BE, partial, news; the 1:1 floor replaces its 1:3 minimum at your request), p.3 POI grades, p.4 phases. Stop location is silent in the playbook; app uses the entry swing.',
  },
  mslsd: {
    recap: '4H structure is bias: HH/HL longs only, LH/LL shorts only, unclear = no trade. A 15m close through its protected swing against that bias (change of character) stands the trade down. Zone: fresh unmitigated 15m OB/S&D (meaningful BOS + FVG imbalance + single-use), wick-to-wick. Internal liquidity must be SWEPT (wick through + close back) before/as price reaches the zone — a close through is a break, not a sweep. Then 1m CHoCH confirmation. Stop beyond the zone, target the nearest untaken 15m swing, 1:1 floor. No Asian-session setups.',
    checklist: ['Written 4H bias, trade agrees', 'Fresh 15m zone, never visited', 'Internal 5m sweep + reclaim, before the turn', '1m CHoCH in bias direction, after the sweep', 'Price back in the new 1m zone and reacting', 'Room to the previous 15m swing is at least 1:1'],
    traps: ['Entering on approach, before the sweep (the liquidity trap)', 'Counting any BOS/CHoCH as a sweep', 'Reusing a mitigated zone', 'CHoCH in the middle of nowhere'],
    example: '4H uptrend. Fresh 15m demand below. Pullback runs a minor 5m swing low and closes back above it into the zone. 1m CHoCH up, then a dip into the new 1m zone that closes back up: enter, stop beyond that zone, target the prior 15m swing high if it pays at least 1R.',
    source: 'MS-LSD Playbook pp.2, 7, 9–11; Entry Models (sweep non-negotiable, Asian ban). BE timing: playbook 1st 5m swing vs Entry Models 2nd — app uses the 2nd, then trails.',
  },
  orb: {
    recap: 'Before 9:30: yesterday\u2019s close above its 20-day average means longs only, below means shorts only. At 9:45: mark the 9:30\u20139:45 range; the candle must be green to buy, red to sell. The first 5m close outside, by 11:00, is the entry. Stop 1 tick beyond the other side, target 0.5R, flat at 4:00, one trade a day.',
    checklist: ['Trend filter gives my side', 'Range candle color matches', 'First 5m close outside is on my side, by 11:00', 'No more than half a range past the edge', 'Size fits: otherwise Skip'],
    traps: ['A wick outside the range', 'The second breakout after a wrong-side first one', 'Entering late', 'Moving the stop or closing early'],
    example: 'NQ, 27 Oct 2025: range 25,796.25 to 25,859.25, green. First close above is the 10:00 candle at 25,867.25. Buy, stop 25,796.00, target 25,903.00.',
    source: 'Classic ORB Playbook.',
  },
  sweep: {
    recap: 'An obvious untouched level (PDH/PDL, session high/low, swing) is run by a wick and the candle closes back on the original side, rejecting. A close beyond the level is a break, not a sweep. Do not fight a clear 1H trend. Stop beyond the sweep wick, target 2R.',
    checklist: ['Level was untouched and obvious', 'Wick through, close back', 'Rejecting close in the outer part of the candle', 'Not against a clear 1H trend'],
    traps: ['Calling a breakout candle a sweep', 'Level already taken earlier today'],
    example: 'PDL 100. 5m candle dips to 98.5, closes at 101.5: long, stop below 98.5, target 2R.',
    source: 'SMC ruleset sweep definition (wick through + close back); 2R is an app default.',
  },
  fvg: {
    recap: '15m trend first. First return to a fresh fair value gap in the trend direction, zone holds, reaction candle closes your way. A filled gap is done. Stop beyond the far side, target 2R.',
    checklist: ['15m trend agrees', 'First return, gap unfilled', 'Reaction close, not still falling into it'],
    traps: ['Second/third visit to the same gap', 'Entering while price is still slicing through'],
    example: 'Uptrend, bullish FVG 100–102, first dip to 101 closes up at 102.5: long, stop below 100.',
    source: 'Engine FVG definition; 2R app default.',
  },
  ob: {
    recap: '15m trend first. First return to a fresh order block (displacement + FVG + BOS, unmitigated), zone holds, reaction candle closes your way. Tapped/broken blocks are done. Stop beyond the far side, target 2R.',
    checklist: ['15m trend agrees', 'Block fresh, first visit', 'Reaction close confirms it held'],
    traps: ['Reusing a mitigated block', 'Block with no displacement/BOS behind it'],
    example: 'Uptrend, demand OB 100–102, first return holds and closes up: long, stop below 100.',
    source: 'MS-LSD zone validity (BOS + imbalance + unmitigated); 2R app default.',
  },
};
export const brushupHtml = (h, key) => {
  const b = BRUSHUP[key]; if (!b) return '';
  return h('div', { class: 'brushup' },
    h('h3', {}, '60-second brush-up'), h('p', {}, b.recap),
    h('h4', {}, 'Checklist'), h('ul', { class: 'plain' }, b.checklist.map(x => h('li', {}, x))),
    h('h4', {}, 'Traps'), h('ul', { class: 'plain' }, b.traps.map(x => h('li', {}, x))),
    h('h4', {}, 'Worked example'), h('p', {}, b.example),
    h('p', { class: 'note' }, b.source));
};
