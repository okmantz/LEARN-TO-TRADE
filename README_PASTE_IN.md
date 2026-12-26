# Learn to Trade: changed files

Unzip over your repo (same folders, overwrite), commit and push. Hard-refresh once, or close and reopen the app, so the new version (ltt-v5) loads.

## Strategy grading fixes
- DTR: a candle closing through the whole displacement now kills the setup for good (it could come back before). Stop sits beyond the completed touch/rejection candle. A real M30 target is required. No minimum reward to risk.
- M15 Pro Trend: now needs the pullback into the 1m order block or gap after the break, and a real level at 1:3 or more. Before, it entered on the break itself. First-Friday (NFP) sessions are left out.
- MS-LSD: now the confirmation entry model (sweep, 1m CHoCH, return to the 1m zone, reaction), stop beyond the 1m zone.
- ORB: removed the 11:30 rule, which was not from any written ORB rule.
- The practice chart bank (data/scenarios.json) was rebuilt with these rules.

## New
- Strategy picker, optional placement check, and a step-by-step path per strategy that reorders itself from your results.
- Guided charts (#/guided/dtr, m15, orb, mslsd) and a "Guide me" hint in skill drills.
- "Next on your path" bar on browsing screens.

## App judgment calls (your documents give no number)
Candle size, zone width, how recent a sweep or break must be, ORB "too far" (half the range), path pass marks (80% over 10 reps).

## Open: ORB
The app teaches the 15 minute 09:30 ET breakout. That is not in your two Drive folders.
