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
