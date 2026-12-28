# LEARN-TO-TRADE v18 paste-in

Paste every file in this zip over the repository root, keeping the folder structure, then commit and push. Nothing to run: DTR backtests, zone lists, drill bank and offline manifest are already rebuilt. The service worker is now ltt-v18 (reload twice on a phone).

## Why your 10 November setup was skipped
The engine placed the order, then the backtest threw it away because a stand-in for "macro" (daily close against its 20-day average) pointed down. It also capped the target and entered on the candle close instead of the 50%. All three are fixed. The app now takes it: long 27,590.75, stop 27,515.50, target 27,852.50, +3.48R.

## What changed
- DTR: limit at the 0.50 of the M3 body leg, stop beyond the leg start, target at untaken swing liquidity (2R to 6R). No macro filter.
- Grades A+, A, B+, B on every DTR trade, with filters. Rules and results: Library, DTR Rulebook.
- Every M30 zone per market: data/backtest/dtr-zones-*.csv (link on the DTR backtest screen).
- "Mark a trade" screen (#/mark/dtr) with Hide the future, plus Log trade on the backtest charts.
- "My trades" (#/mytrades): stats, JSON export with candles, CSV export.
- New Zone, Long and Short drawing tools; drawing toolbar on backtest charts.
- Timeframe changes keep the same dates and times on screen.
- Fixed background.

## DTR results after slippage, 2019 to 2026
4,017 trades. A+ (55): 14.5% hit target, 34.5% closed in profit, +0.31R average. All trades: 17.7% hit target, +0.01R average.
There is no 100% win rate. "Winners only" is picked after the result. Candle-size and leg-size numbers are the app's own, and the grade traits were chosen after looking at this data.

Not changed: the DTR Sniper drill still teaches entry after a candle closes.

Tests: 2261 of 2261 passed.
