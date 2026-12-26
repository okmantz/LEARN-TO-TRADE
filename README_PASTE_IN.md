# v6: paste-in update

Unzip and upload everything over your repo, keeping the folders. Nothing needs deleting.
After it deploys, close and reopen the app once (or refresh twice) so the new version loads.

## What changed
- DTR rules tightened to the handbook: H4 delivery, unbroken M30 body midpoint, displacement launched from that area,
  0.50 retrace with a closed rejection candle, stop beyond the completed candle, target at opposing M30 liquidity, halfway-to-BE.
- Drill bank rebuilt (data/scenarios.json): every valid moment reached its target under the drill's own management
  (MS-LSD may also exit on its trail at 1R or better). No wait moment's tempting trade does.
- On-screen checklist in strategy drills and guided mode. New look (css/theme.css). Learn > Guided > Drill > Replay rail.
- Handbook pages in docs/figures, full-trade animations, Charts tab on each strategy guide.

## App judgment calls (the courses give no number)
- DTR: significant M30 body 0.8 x ATR; area +/- 0.25 ATR; displacement candle 1.3 x ATR in a leg of 2 ATR or more;
  entry within 30% of the leg from 0.50; target at least 1R away.
- DTR drill macro follows where H4 travelled over the last day (the app cannot read news).

Practice moments are filtered to winners. Live trading is not: a correct setup can lose.

Check: `node tools/test.mjs 60`. Rebuild bank: `node tools/build.mjs`.
