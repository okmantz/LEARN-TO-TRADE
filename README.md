# Learn to Trade (T58)

Static web app: lessons, graded drills and futures market replay. No build step, no server, no accounts.

## Publish on GitHub Pages
1. Put the contents of this folder in the root of the repository (keep the folder structure and `.nojekyll`).
2. Repository Settings, Pages, Deploy from a branch, `main`, `/ (root)`.

Run locally with `python3 -m http.server` (opening `index.html` directly will not work).

## Layout
- `js/engine.js` rule definitions (swings, BOS/CHoCH/sweep, FVG, order blocks, patterns)
- `js/strategies.js` DTR, M15 Pro Trend, ORB and MS-LSD checklists
- `js/sim.js` order fills and prop evaluation
- `js/drills.js`, `js/replay.js`, `js/views.js`, `js/content.js`
- `data/` 1-minute NQ, ES, GC packed by month (Aug 2019 to 13 Nov 2026, unadjusted)
- `docs/` course material

## Notes
- A public repository publishes `data/` and `docs/` to anyone. Check that you have the right to share both.
- Progress lives in the browser. Use Settings, Download backup.
- Offline use covers screens, documents and market months you have already opened. Bump `V` in `sw.js` after changing files.
- Education only, not financial advice.
