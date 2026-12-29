# LEARN-TO-TRADE v20 paste-in

Paste every file in this zip over the repository root, keeping the folder structure, then commit and push. Nothing to run: DTR backtests, zone lists, drill bank and offline manifest are already rebuilt. You can also delete `img/bg.svg`, which is no longer used.

## Background
New scene in deep navy: a rising candle chart, fine grid and volume bars, light lines and a glowing horizon. One version for phones, one for wide screens. Panels in the Dark theme are now smoked glass.

## DTR version 5 (checked against your 15 marked trades)
| Rule | v19 | v20 |
|---|---|---|
| Zone candle | 0.9x ATR, 1.6x usual body, 45% of range | 1.6x usual body, 45% of range |
| Zone life | 160 M30 candles | 240 M30 candles |
| Return | must travel half a body away first | reaches within 0.1 body of the midpoint, or through it |
| M3 leg | 1.5x ATR, 55% net | 1.5x ATR, 60% net, finished after 3 candles with no new extreme |
| Stop | capped inside the wick, at least 1 ATR | 2 ticks past the wick; skip if under 0.8 ATR |
| Target | swing, 1.3R to 6R | 2R |

Run over the same 1-minute data it places the same trade 10 of 15 times and trades the same zone on another leg 4 more times. The full comparison is in the in-app DTR rulebook.

## What the test says
NQ, ES, GC, 2019 to November 2026, after slippage and commission: 29,241 trades, average -0.05R. v19 was 20,184 trades at -0.04R.
The new rules look much more like your trades. They do not test better. No filter tried made them profitable across both periods and all three markets.
Do not treat this as a proven edge. Mark with "Hide the future" on, log the setups you skip too, and compare after 50.

Test suite: 3,406 of 3,406 checks passed.
