# LEARN-TO-TRADE v19 paste-in

Paste every file in this zip over the repository root, keeping the folder structure, then commit and push. Nothing to run: DTR backtests, zone lists, drill bank and offline manifest are already rebuilt.

## Background
New near-black background: one soft light from the top, fine grain, a few hairline curves. Dark theme surfaces are darker too.

## DTR rules, fitted to your 14 marked trades
| Rule | v18 | v19 |
|---|---|---|
| Zone candle body | 1.4x ATR, 2.4x usual | 0.9x ATR, 1.6x usual |
| Zone life | about 5 weeks | about 3 to 4 trading days |
| Return to midpoint | within 0.1 body, after 0.75 body away | within 0.2 body, after 0.5 body away |
| M3 leg | 2.5x ATR | 1.5x ATR |
| Limit order | after a candle fails to extend the leg | as soon as the leg qualifies, moves if it extends |
| Stop | beyond the wick, at least 1.5 M3 ATR | beyond the wick, capped at 0.3 leg past the body start, at least 1 M3 ATR |
| Target | 2R to 6R | 1.3R to 6R |

The app now finds 8 of your 14 trades (v18 found 1).

## What the test says
NQ, ES, GC, 2019 to November 2026, after slippage and commission: 20,184 trades, average -0.04R.
These rules lose a little. v18 was close to break even with about a fifth as many trades. Grades do not predict results (A+ did worst).
Filters chosen on 2019 to 2023 did not hold on 2024 to 2026, so none was added.
Do not treat this as a proven edge. Test it with "Hide the future" on before risking money.
