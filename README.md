# Learn to Trade (T58)

Static web app: strategy and concept lessons, chart trade drills, skill drills, market replay and a journal. No build step, no server, no accounts.

## Publish on GitHub Pages
1. Put the contents of this folder in the root of the repository (keep the folder structure and `.nojekyll`).
2. Repository Settings, Pages, Deploy from a branch, `main`, `/ (root)`.

Run locally with `python3 -m http.server` (opening `index.html` directly will not work).

## Layout
- `js/engine.js` rule definitions (swings, BOS/CHoCH/sweep, FVG, order blocks, patterns)
- `js/setups.js` the rules trade drills are graded on, `js/outcome.js` how a drill trade is filled
- `js/backtest.js` backtest screens, `js/btstats.js` totals, `data/backtest/` every valid setup 2019 to 2026 (made by `node tools/backtest.mjs`)
- `js/tradepage.js` the trade viewer: any backtest trade on any timeframe with a position tool (`js/trademarkup.js` rebuilds what each rule saw)
- `js/forward.js` graded setup log and ORB forward test (`js/fwdstats.js` holds the verdict rules)
- `docs/preregistration.md` the rule tests and their pass lines, written before they were run
- `js/tradedrill.js` trade drills, `js/drills.js` skill drills, `js/replay.js` market replay
- `js/walk.js` the step-by-step questions for each strategy (checked against the rule engine), `js/guided.js` the Guided and Watch one screens
- `js/concepts.js`, `js/guides.js`, `js/scenes.js` lessons, strategy guides and animations
- `js/journal.js`, `js/profile.js`, `js/offline.js`
- `data/` 1-minute NQ, ES, GC packed by month (Aug 2019 to 13 Nov 2026, unadjusted), `data/scenarios.json` drill moments
- `docs/` course material

## After changing files
- Run `node tools/build.mjs offline` so phones download the changed files. Without Node, the app still updates when online.
- After changing data or drill rules, run `node tools/build.mjs` (rebuilds the drill moments, takes a while), `node tools/backtest.mjs` (re-runs the backtests and the rule tests, about 15 to 30 minutes) and `node tools/test.mjs`.

## Notes
- A public repository publishes `data/` and `docs/` to anyone. Check that you have the right to share both.
- Progress and journal live in the browser. Use You, Download backup.
- The app downloads itself (about 80 MB) on first visit and then works offline. YouTube and Google Drive links need a connection.
- Education only, not financial advice.

## Personal path

`js/path.js` holds each strategy's ordered steps and works out the next one from saved results:
a step passes at 80% over 10 reps (5 for guided charts and rule-only steps, 70% for solo trading),
and three misses of the same kind in the last 12 chart reads send you back to the step that teaches it.
`js/journey.js` draws the screens, `js/coach.js` holds the guided hints.

## v24
- Take or skip for every strategy (`js/takeskip.js`, live fills in `js/broker.js`): mark up, move or flip the order, take or skip, then manage the trade while it plays.
- Every strategy in Learn and Practice offers its drills (`js/drillmenu.js`).
- Home is reordered: drill now, your path, today, explore.
- The earlier DTR labeling loop is kept as Blind labeling.

## v23
- Take or skip: an endless labeling loop (`js/label.js`, queue in `js/labelq.js`, pool in `data/label/pool.json` made by `node tools/candidates.mjs`). Export your labels from its menu and run `node tools/train.mjs <file>`.
- Trading desk (`js/desk.js`, math in `js/deskmath.js`): pre-market card, your zones, position size and payout, 20-second log.
- Chart drills are 80% execution and 20% wait, scored on process only (`js/rubric.js`).

## v13
- Backtests have three tabs: Chart, Results, All trades.
- Every trade is drawn as a long or short position with its strategy marks, on 1m up to H4 or daily. Step through them, filter winners and losers, or jump to a date.

## v12
- Every backtest trade has its own page: setup chart, entry chart, rule checklist and timeline.
- Major structure (`engine.major`) splits the SMC Engine swings into the protected swing that sets direction and the internal swings inside it. MS-LSD needs 4H and 15m major structure on the trade's side; M15 Pro Trend follows 15m alone and takes only its named session setups.
- DTR levels are the body midpoints of big M30 candles (body at least 1.6 times the usual M30 body and 45% of its range). A level stays live until it ages out or an M30 candle closes beyond the candle open. Entry is a completed M3 candle that holds the 0.50 of the leg (your discretion, not a resting limit). The stop is just past the start of the M3 leg and the target is the nearest untaken M30 swing (at least 0.8R); with none there is no trade. The macro is taken as the candle's direction, because fundamentals cannot be read offline. Taken mechanically, these rules have lost on average after costs.
- MS-LSD targets the nearest untaken 15m swing (3R or more) and trails real 5m swings. A stop moved to entry is filled on the same candle if that candle closes back through it.
- M15 breakeven and MS-LSD exit tests: both failed on NQ 2024 to 2026 at twice the costs. See the Backtests screen.
- Forward tests under Practice.

## v11
- First run starts with a one-minute placement. Home shows what is due for review, the pre-session routine and progress.
- One stylesheet (`css/app.css`); themes: Dark, Light, Black tie.
- After changing the drill bank: `node tools/build.mjs`, `node tools/tag.mjs`, `node tools/test.mjs`, `node tools/build.mjs offline`.
- See `docs/data-notes.md` for the price data. The source still needs to be filled in.

## v30
- Animated lessons are no longer cut off (the course video player had reused their class name).
- Worked examples pick from `data/winners.json`, moments already checked to be valid and winning. Run `node tools/winners.mjs` after rebuilding the drill bank.
- Saved files are served at once; app files refresh in the background.
- Your own videos: put `videos/<YouTube id>.mp4` in the repository, then run `node tools/build.mjs offline` so they are saved for offline use. Without that step they still play online. GitHub limits: 25 MB per file in the web uploader, 100 MB with git, about 1 GB for the whole site. Do not use Git LFS: GitHub Pages does not serve it.
- Private course on your own computer: put `DTR-course-pack.json` in `course/` and the videos in `course/videos/`, then run `python3 -m http.server`. `course/` is git-ignored; never upload it.
