# v7: paste-in update

Unzip and upload everything over your repo, keeping the folders. Nothing needs deleting.
After it deploys, close and reopen the app once (or refresh twice) so the new version loads.

## What changed
- Classic ORB playbook: trend filter (20-day average), range-candle colour, first 5m close outside by 11:00,
  no more than half a range past the edge, stop 1 tick beyond the far side, 0.5R, one trade a day.
  PDF and pages are in the course library.
- Market structure ported from the SMC Engine indicator: swings need a three candle pullback, direction comes from
  closes through confirmed swings, CHoCH then BOS. Used by M15, MS-LSD, DTR targets, lessons, drills and replay.
- New Structure button on drill charts (HH/HL/LH/LL, BOS, CHoCH).
- M15: the 1m trigger must come after price reaches the area; a session sweep must be the first run of that level.
- New strategy cards and theme.
- Drill bank rebuilt.

## App judgment calls (the courses give no number)
- DTR: significant M30 body 0.8 x ATR; area +/- 0.25 ATR; displacement candle 1.3 x ATR in a leg of 2 ATR or more;
  entry within 30% of the leg from 0.50; target at least 1R away. The drill macro follows H4 (the app cannot read news).
- MS-LSD: breakeven on the 2nd 5m swing (Entry Models). The playbook says the 1st.
- Order blocks keep the playbook definition (compression cluster), not the indicator's box.

Practice moments are filtered to winners. Live trading is not: a correct setup can lose.

Check: `node tools/test.mjs 60`. Rebuild bank: `node tools/build.mjs`.
