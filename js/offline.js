// Downloads every document, chart month and screen into the browser cache so the app works with no connection.
import { traffic } from './data.js';

const CACHE = 'ltt-content', listeners = new Set();
export const status = { total: 0, done: 0, bytes: 0, doneBytes: 0, state: 'idle', error: '' };
const emit = () => listeners.forEach(f => f(status));
export const watch = fn => { listeners.add(fn); fn(status); return () => listeners.delete(fn); };
const INDEX = 'offline-index'; // synthetic entry recording which version of each file is stored
let running = null;

// The files that make the app usable first: everything that is not month-by-month price data or a
// document page, plus the months behind one strategy's drill charts. The rest follows.
export function firstWave(files, bank, key) {
  const months = new Set();
  for (const list of Object.values(bank?.[key] || {})) for (const [sym, day] of list) {
    const [y, m] = day.split('-').map(Number), prev = m === 1 ? `${y - 1}-12` : `${y}-${String(m - 1).padStart(2, '0')}`;
    months.add(`data/${sym}/${day.slice(0, 7)}.bin.gz`); months.add(`data/${sym}/${prev}.bin.gz`);
  }
  const heavy = p => /\.mp4$/.test(p) || /\.bin\.gz$/.test(p) || /^docs\/.+\.(webp|pdf|html)$/.test(p) || /^data\/backtest\/(?!summary)/.test(p);
  return new Set(files.map(f => f[0]).filter(p => !heavy(p) || months.has(p)));
}
export const firstStrategy = () => { try { const s = JSON.parse(localStorage.getItem('ltt.v1')); return s?.path?.key || 'orb'; } catch { return 'orb'; } };
export function download() { return (running ||= run().finally(() => (running = null))); }
async function run() {
  if (!('caches' in window)) { status.state = 'unsupported'; return emit(); }
  try {
    status.state = 'checking'; status.error = ''; emit();
    const cache = await caches.open(CACHE);
    let manifest;
    try { const r = await fetch('offline.json', { cache: 'no-store' }); if (!r.ok) throw new Error(); manifest = await r.clone().json(); await cache.put('offline.json', r); }
    catch { const r = await cache.match('offline.json'); if (!r) throw new Error('Connect to the internet once so the app can download itself.'); manifest = await r.json(); }
    const stored = await cache.match(INDEX).then(r => (r ? r.json() : {}));
    const present = new Set((await cache.keys()).map(r => r.url));
    const url = p => new URL(p, document.baseURI).href;
    const todo = manifest.files.filter(([p, , hash]) => stored[p] !== hash || !present.has(url(p)));
    status.total = manifest.files.length; status.done = status.total - todo.length;
    status.bytes = manifest.files.reduce((a, f) => a + f[1], 0); status.doneBytes = status.bytes - todo.reduce((a, f) => a + f[1], 0);
    if (!todo.length) { status.state = 'ready'; return emit(); }
    let bank = null; try { bank = await fetch('data/scenarios.json').then(r => r.json()); } catch { /* order stays as listed */ }
    const key = firstStrategy(), first = firstWave(manifest.files, bank, key);
    todo.sort((a, b) => first.has(b[0]) - first.has(a[0]));
    status.core = todo.filter(f => first.has(f[0])).length; status.coreDone = 0; status.coreName = key;
    status.state = 'downloading'; emit();
    navigator.storage?.persist?.().catch(() => {});
    let next = 0, failed = 0, full = false, since = 0;
    const flush = () => cache.put(INDEX, new Response(JSON.stringify(stored)));
    const worker = async () => {
      while (next < todo.length && !full) {
        while (traffic.busy) await new Promise(res => setTimeout(res, 150)); // a chart being opened goes first
        const [p, size, hash] = todo[next++];
        if (!p) break;
        try {
          const r = await fetch(p, { cache: 'reload' }); if (!r.ok) throw new Error(r.status);
          await cache.put(url(p), r); stored[p] = hash; status.done++; status.doneBytes += size; if (first.has(p)) status.coreDone++;
          if (++since >= 25) { since = 0; await flush(); }
        } catch (e) { failed++; if (e.name === 'QuotaExceededError') full = true; }
        emit();
      }
    };
    await Promise.all(Array.from({ length: 3 }, worker));
    await flush();
    if (full) throw new Error('This device does not have enough free storage for the offline copy.');
    status.state = failed ? 'partial' : 'ready';
    if (failed) status.error = `${failed} files did not download. It resumes next time you are online.`;
    emit();
  } catch (e) { status.state = 'error'; status.error = e.message; emit(); }
}
const NAMES = { dtr: 'DTR', m15: 'M15 Pro Trend', orb: 'ORB', mslsd: 'MS-LSD' };
export const label = s => ({ idle: 'Not checked yet', checking: 'Checking your offline copy', downloading: `${s.core && s.coreDone >= s.core ? `${NAMES[s.coreName]} is ready offline. Saving the rest` : `Saving ${NAMES[s.coreName] || 'the app'} first`}: ${Math.round(s.doneBytes / (s.bytes || 1) * 100)}% of ${Math.round(s.bytes / 1e6)} MB`, ready: 'Ready to use with no connection', partial: s.error, error: s.error, unsupported: 'This browser cannot store the app for offline use' })[s.state];
