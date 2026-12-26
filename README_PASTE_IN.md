# v8: paste-in update

Unzip over the repo (same folder structure), commit and push. Nothing needs deleting.
The service worker is now `ltt-v8`; if the old look lingers, close the app fully and reopen it.

- **Chess avatars:** six pieces under You > Choose your piece. Uploading your own photo still works.
- **Look:** glowing art cards for concepts, videos, drills, library, home and lesson pages (`css/glow.css`, `js/art.js`).
- **More drills:** 13 new ones in `js/drills2.js`, ready-made mixed sets, more rule flashcards,
  and options for set length, market, timeframe, timer and auto-advance. Retry just the ones you missed.
- **Grading fixes:** unconfirmed or already-taken levels are no longer marked wrong, borderline
  zone, premium/discount, displacement, sweep and CHoCH cases are no longer asked.

Check with `node tools/test.mjs`. After editing files, run `node tools/build.mjs offline`.
