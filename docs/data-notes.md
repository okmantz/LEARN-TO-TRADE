# Data notes

What the price data is, how time is handled, and how it should be refreshed.

## What is included
- 1 minute bars for NQ (Nasdaq 100), ES (S&P 500) and GC (gold) futures.
- Range: August 2019 to 13 November 2026.
- Stored as one packed file per market per month (data/<market>/<year-month>.bin.gz), plus data/<market>/daily.json.

## Source
**Not recorded.** The repository does not say which vendor or feed these bars came from. Until that is written
down here, treat prices as practice data and do not quote them as official settlements.

- Vendor or export: _fill in_
- Licence or redistribution terms: _fill in (check before publishing or selling the app)_
- Date of last export: _fill in_

## Time and sessions
- Bar times are UTC epochs for the start of each minute. The app shows New York time (or Chicago).
- US daylight saving is applied from the second Sunday of March to the first Sunday of November.
- A futures day starts at 18:00 New York time and is named for the date it ends on.
- Higher timeframes are built from 1 minute bars, counted from 18:00.
- Session windows used in lessons: Asia 20:00 to 00:00, London 02:00 to 05:00, New York 07:00 to 10:00.

## Adjustment policy
- Prices are **unadjusted**. Contract rolls show as gaps.
- Days flagged as roll days are left out of drills and backtests. Days with little regular-hours trading
  (holidays, early closes) are left out too.

## Quarterly refresh
Suggested after each quarterly roll (March, June, September, December):
1. Export the new months in the same format and add them under data/<market>/.
2. Update each daily.json.
3. `node tools/build.mjs` (drill bank), then `node tools/tag.mjs` (day tags).
4. `node tools/backtest.mjs` (about 45 minutes or more).
5. `node tools/test.mjs`, then `node tools/build.mjs offline`.
6. Raise the version in js/version.js and sw.js.

## Fills
Simulated orders assume 1 tick of slippage on market and stop fills, and the stop first when one candle
touches both stop and target. Real fills can be worse, especially around news.
