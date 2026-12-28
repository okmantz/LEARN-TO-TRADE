# LEARN-TO-TRADE v15 paste-in

Paste every file in this zip over the repository root, keeping folder structure, then commit/push as usual. Nothing else to run: backtest trade lists, summary, drill bank, tags and offline manifest are already rebuilt in the zip. Service worker is bumped to ltt-v15 so phones refresh.

What changed: DTR zones now come only from big M30 displacement candles, the midpoint touch test is two-sided (price must actually be at the band), climax candles are no longer disabled, zones persist/re-arm over days-weeks, target is nearest untaken M30 swing; MS-LSD/M15 share one structure model with an opposite-CHoCH veto (never long into a bearish CHoCH), same 15m window, MS-LSD sweep must close back before the 1m CHoCH and be on the approach into the zone, M15 targets nearest untaken liquidity (pass if under 1:3) and breakeven is on a close through the entry swing; drill bank keeps valid moments win or lose; trade pages flag rebuilt-mark mismatches. Full detail: LEARN_TO_TRADE_Fix_Report.pdf/.md delivered alongside this zip.

Verified before packaging: 2,252/2,252 tests pass; backtests rebuilt all 12 strategy x market combos. Honest numbers are in the report — accuracy fixes did not make fixed-rule DTR/M15 profitable.
