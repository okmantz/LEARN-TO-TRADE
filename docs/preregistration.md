# Pre-registered tests

Written on 2026-12-27, before any of these variants was run. Nothing below is changed after seeing results.

## Common to tests 1 and 2
- Data: NQ, ES, GC 1-minute bars in `data/`.
- Design slice: trading days 2019 to 2023. Check slice: 2024 to 2026. The verdict uses the check slice only.
- Costs: 2x, meaning 2 ticks of slippage on market, stop and time fills and twice the commission.
- Pass: average R per trade on the check slice, at 2x costs, is 0 or higher. Otherwise the mechanical version is dropped.
- Verdict market: NQ (best market of the published run). ES and GC are reported and do not change the verdict.
- One run per arm. No second tweak to rescue a failed arm on this data.
- These years have been looked at before, so a pass is a candidate for paper trading, not proof.

## Test 1: M15 Pro Trend breakeven rule
- Entries: unchanged.
- Arm A: the stop moves to entry only after a 1-minute candle CLOSES beyond the structural swing the trade entered from:
  the last confirmed 1-minute swing high above a long entry (swing low below a short entry) at the decision candle.
  If there is none, the stop is not moved.
- Arm B: the stop never moves to entry.
- Both keep the 50% partial at halfway to target.
- M15 is dropped as a mechanical strategy only if BOTH arms fail.

## Test 2: MS-LSD playbook exits
- Target: the nearest untaken 15-minute swing ahead. If it is closer than 3R, there is no trade. No upper cap.
  (The playbook says "previous 15 minute swing". "Nearest untaken" is the reading under test.)
- 5-minute swings: real 5-minute candles on clock boundaries, confirmed by the SMC engine.
- Management: the first confirmed 5-minute swing that forms after entry on the profit side of entry moves the stop to entry.
  Each later, better one moves the stop to that swing.

## Test 3: graded forward log (DTR first)
- Every setup is logged before the outcome is known, taken or skipped, with macro direction, strength and grade.
- Read at 50 or more resolved setups, with at least 10 in each grade group.
- If A-grade (A+ and A) average R is not higher than B-grade average R, grade is not information.

## Test 4: ORB forward
- Rules unchanged. One fixed dollar risk, chosen before the first trade and locked. No filters added mid-test.
- Contracts = risk divided by the stop distance in dollars, rounded down. Zero contracts means no trade.
- Stop early at any point if drawdown exceeds 12R.
- Decide at 40 trades: average R of +0.05 or more continues to 100 trades. Anything lower ends ORB.

## Test 5: DTR, the textbook rules against the shipped v5 rules
Written on 2026-12-29, before any of these arms was run.
- Data, slices, costs (1x and 2x) and markets as in tests 1 and 2. Verdict market NQ, check slice 2024 to 2026, at 2x costs.
- Pass: average R per trade is 0 or higher. An arm replaces v5 as the default only if it passes AND is above v5
  in the design slice on NQ too. Otherwise v5 stays and the arm is reported.
- v5: limit at the 0.50, stop past the start of the leg, 2R (the shipped rules).
- macro: v5, keeping only trades where the daily 20-day proxy agrees (textbook: entries align with macro).
  The proxy is not the textbook's news-based macro.
- h4: v5, keeping only trades with H4 delivering or resuming when the order was placed.
- liquidity: v5 entries, target one tick in front of the nearest untaken M30 swing, at least 1R and at most 3R
  (2R when there is none). Under 1R of room, no trade.
- confirmed: no resting limit. After the retrace to the 0.50 a completed M3 candle must close back with the
  trade; enter next, stop past that candle, 2R. A close beyond the body the leg started from cancels. A close
  more than 0.3 of the leg past the 0.50 is chasing: no trade.
- textbook: confirmed, macro and liquidity together.

## Version 6 (30 December 2026): a teaching change, not a test result

The default DTR execution is now a completed M3 candle holding the 0.50 (not a resting limit), with the
target at the nearest untaken M30 swing (0.8R to 5R, else 2R) and the stop still past the leg start.
Test 5 did not justify this: its confirmed-entry arm lost more than v5 at twice costs. The change was made
by the owner so the app trains discretionary execution, which a mechanical rule can only approximate.

## Test 6: variants of v6

Same pass mark as test 5 (NQ 2024 onward, twice costs, average R at least 0). Arms: v6; macro proxy agrees;
H4 delivering or resuming; stop past the trigger candle; fixed 2R target; old v5 resting limit.

## Test 7: does the owner's selection add anything?

Written before any label exists. Candidates from calendar 2022 and the last six months of data are never
shown. After at least 600 take or skip labels, tools/train.mjs reports the average R of taken against
skipped candidates, out of sample by time. Selection counts as useful only if taken beats skipped by at
least 0.2R and the taken average is at least 0 at twice costs.

## v7 rule change (2027-01-01): DTR Full Course

Stop moved to two ticks past the confirmation candle's body (wick for a skinny long-wick rejection). The
2R fallback and 5R cap are gone: no M30 swing at 0.8R or better means no trade. A wick longer than the body
disqualifies the zone candle. Noise floor lowered from 0.8 to 0.5 M3 ATR. Made to match the course, not
because a test supported it. It tested worse than v6 on all three markets (see the Backtests screen).
