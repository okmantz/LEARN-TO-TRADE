# LEARN-TO-TRADE v17 paste-in

Paste every file in this zip over the repository root, keeping the folder structure, then commit and push. Nothing to run: DTR backtests, drill bank, tags and offline manifest are already rebuilt. The service worker is now ltt-v17 (reload twice on a phone).

## What changed
- DTR engine rebuilt: macro read, H4 phase, completed-candle entry (rejection, reclaim, direct), no chasing, no 16-hour expiry, no sweep/CHoCH/OB/FVG gates.
- Adaptive target: nearest realistic objective, capped by H4 phase (1.75R to 3R) and 2 x M30 ATR.
- Trade viewer: every M30 zone in purple, body fib for each DTR trade on 1m/3m/5m.
- Changing timeframe keeps you where you scrolled.
- New look, install button bottom left, profile menu top right.

## DTR backtest after costs
NQ 610 trades, -43.3R. ES 511 trades, -75.6R. GC 668 trades, -59.7R. These rules show no edge.
Candle-size, leg-size and target-cap numbers are the app's own, not the handbook's. The app has no news feed; "macro" in the backtest is the daily close against its 20-day average.

Tests: 2257 of 2257 passed.
