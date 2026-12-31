# LEARN-TO-TRADE v27 paste-in

Copy everything in this zip over the repository root, keeping the folder structure, then commit and push. Nothing to run and nothing to delete.

New: js/setupview.js, js/spot.js, data/setups/*.json, tools/aplus.mjs.

## Spot the setup, then act
- One real chart from start to finish. Step the candles, then Buy, Sell or No trade, for DTR, M15, MS-LSD and ORB, both directions.
- After you answer, the setup is drawn on that same chart, with a higher timeframe chart and the rule list.
- It is now a step on the roadmap for all four strategies. Steps you already passed stay passed.

## Take or skip
- The full setup is drawn after your call (DTR: M30 candle, midpoint, leg, fib, liquidity. M15: swings, sweep, order block or gap, structure). Tap a rule to see it alone.

## Log to My trades
- On take or skip and the spot drills. The app does not learn from these by itself: use "Export for Claude" in My trades and send me the file.

## Backtests
- DTR, M15 and MS-LSD now open on filtered "A+" or "Textbook" setups, with "Every setup" still one tap away.

## What the numbers say (average per trade after costs)
| Set | 2019-23 | 2024-26 |
|---|---|---|
| DTR A+ | +0.29R (285 trades) | +0.06R (208) |
| M15 A+ | +0.12R (162) | -0.02R (71) |
| ORB, every setup | +0.04R | +0.06R |
| MS-LSD Textbook | +0.75R (43) | -0.43R (34) |

The filters were searched on 2019-23, but the final choice also looked at 2024-26, so even the recent column is not a clean test. Do not treat any of these as a proven edge.

Practice deals winning A+ setups by default so you learn the shape. Turn that setting off to see the losers too.

To rebuild the setup libraries: node tools/aplus.mjs
