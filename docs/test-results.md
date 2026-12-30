# Results of the pre-registered tests

> Note: the results written below were measured before the rewrite of M15 Pro Trend, MS-LSD and DTR detection (major structure, named session setups, M30 candle levels). They describe the old rules. The app's Backtests screen shows the current numbers.

Rules and pass lines: `docs/preregistration.md`. Run on 2026-12-27. Average R per trade at twice the costs.

| Test, NQ (decides) | 2019 to 2023 | 2024 to 2026 | 95% range, 2024 to 2026 | Trades |
|---|---|---|---|---|
| M15, current breakeven rule | -0.078 | -0.098 | ±0.063 | 810 |
| M15 arm A, close through swing | -0.105 | -0.120 | ±0.075 | 727 |
| M15 arm B, no breakeven | -0.099 | -0.143 | ±0.102 | 626 |
| MS-LSD, playbook exits | -0.464 | -0.229 | ±0.350 | 140 |

Both fail: the mechanical versions are dropped. ES and GC were also below zero in every arm.
The MS-LSD check slice is small: its range includes zero, so "not shown to work" is the accurate reading for 2024 to 2026.
"Nearest untaken 15m swing" is one reading of the playbook's "previous 15 minute swing".

Not changed by this work: the sweep timestamp, GC roll flags, DTR target fidelity, news and CPI/FOMC filters.

## Test 5: DTR, textbook rules against v5 (run 2026-12-29)

Average R per trade at twice the costs. NQ decides.

| Arm | NQ 2019-23 | NQ 2024-26 | 95% range, 2024-26 | NQ trades 2024-26 | ES 2024-26 | GC 2024-26 |
|---|---|---|---|---|---|---|
| v5 (shipped) | -0.062 | -0.063 | ±0.040 | 3836 | -0.140 | -0.070 |
| Daily macro proxy agrees | -0.044 | -0.061 | ±0.053 | 2285 | -0.144 | -0.062 |
| H4 delivering or resuming | -0.051 | -0.035 | ±0.058 | 1767 | -0.167 | -0.048 |
| Target at the next M30 swing | -0.107 | -0.075 | ±0.048 | 3570 | -0.156 | -0.069 |
| Textbook confirmed entry | -0.147 | -0.087 | ±0.060 | 1741 | -0.388 | -0.241 |
| Confirmed + macro + swing target | -0.171 | -0.046 | ±0.097 | 920 | -0.430 | -0.248 |

No arm passes, so v5 stays the default. The H4 filter is the closest on NQ, but its range includes v5 and it is worse on ES,
so it is not evidence of an edge. The confirmed entry costs more per trade because its stop is tighter.
These are mechanical readings of the textbook: news-based macro and discretionary selection are not tested.
The h4Phase 'delivering' reading was tightened before this run (a small candle inside a counter candle no longer counts).
