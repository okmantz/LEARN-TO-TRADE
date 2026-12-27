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
