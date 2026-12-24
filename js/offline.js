// Downloads every document, chart month and screen into the browser cache so the app works with no connection.
const CACHE = 'ltt-content', listeners = new Set();
export const status = { total: 0, done: 0, bytes: 0, doneBytes: 0, state: 'idle', error: '' };
const emit = () => listeners.forEach(f => f(status));
export const watch = fn => { listeners.add(fn); fn(status); return () => listeners.delete(fn); };
const INDEX = 'offline-index'; // synthetic entry recording which version of each file is stored
let running = null;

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
    status.state = 'downloading'; emit();
    navigator.storage?.persist?.().catch(() => {});
    let next = 0, failed = 0, full = false, since = 0;
    const flush = () => cache.put(INDEX, new Response(JSON.stringify(stored)));
    const worker = async () => {
      while (next < todo.length && !full) {
        const [p, size, hash] = todo[next++];
        try {
          const r = await fetch(p, { cache: 'reload' }); if (!r.ok) throw new Error(r.status);
          await cache.put(url(p), r); stored[p] = hash; status.done++; status.doneBytes += size;
          if (++since >= 25) { since = 0; await flush(); }
        } catch (e) { failed++; if (e.name === 'QuotaExceededError') full = true; }
        emit();
      }
    };
    await Promise.all(Array.from({ length: 6 }, worker));
    await flush();
    if (full) throw new Error('This device does not have enough free storage for the offline copy.');
    status.state = failed ? 'partial' : 'ready';
    if (failed) status.error = `${failed} files did not download. It resumes next time you are online.`;
    emit();
  } catch (e) { status.state = 'error'; status.error = e.message; emit(); }
}
export const label = s => ({ idle: 'Not checked yet', checking: 'Checking your offline copy', downloading: `Downloading for offline use, ${Math.round(s.doneBytes / (s.bytes || 1) * 100)}% of ${Math.round(s.bytes / 1e6)} MB`, ready: 'Ready to use with no connection', partial: s.error, error: s.error, unsupported: 'This browser cannot store the app for offline use' })[s.state];
