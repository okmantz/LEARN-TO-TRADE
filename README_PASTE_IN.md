# LEARN-TO-TRADE changed files — paste-in

Base: okmantz/LEARN-TO-TRADE HEAD a26efba0a524208f840c4ff1cd1a9ea2fa5c6a49
15 changed/new files. Nothing else in the repo was touched.

## Install
1. Unzip this file over the root of your LEARN-TO-TRADE repo, replacing files, keeping folders.
2. Commit/push as usual (GitHub Pages). Service worker cache is bumped to ltt-v4 and offline.json is rebuilt, so phones pick up the new files.
3. Optional verify: `node tools/test.mjs` (expect 951 of 951 checks passed). Bank already rebuilt — do not need `node tools/build.mjs` unless you change rules again.

## Files
- `css/app.css`
- `data/scenarios.json`
- `js/brushup.js`
- `js/chart.js`
- `js/guides.js`
- `js/outcome.js`
- `js/replay.js`
- `js/setups.js`
- `js/strategies.js`
- `js/tools.js`
- `js/tradedrill.js`
- `offline.json`
- `sw.js`
- `tools/build.mjs`
- `tools/test.mjs`

## What changed (short)
- Strategy grading now matches textbooks: DTR counter-macro fails, overshoot-reclaim, anti-chase, nearest liquidity, fib 0/.50/1; MS-LSD true sweep + sequence; M15 Strong POI only (fresh OB/S&D or session sweep); ORB no flip-flop; replay uses same engine as drills, no future-scanning finder; management simulated per strategy (DTR halfway BE, M15 partial+BE, MS-LSD trail, ORB leave alone).
- Phone chart: pan direction fixed (candles follow finger), pinch-to-one-finger keeps panning, order lines drag by right grip only, double-tap fit/latest, pan/zoom/fit buttons 44px, 2D pan, price-scale hysteresis, timeframe switch keeps moment centred, keyboard arrows/+/-/F/0.
- Learning: 60-second brush-up per strategy in hub + Rules sheet, session/payout checklist, confidence calibration, mistake self-tags + review queue.
- data/scenarios.json rebuilt under stricter rules: 60/60/60 all 7 setups. offline.json rebuilt (597 files, 54.6 MB).

Full audit: LEARN_TO_TRADE_audit_report.md / .pdf delivered alongside this zip.
Unproven: real-device gesture feel (environment Chromium would not start for screenshots). Test on your phone: drag right = older candles follow thumb; pinch, lift one finger, keep panning; double-tap fit/latest.
