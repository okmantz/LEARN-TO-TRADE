// Network first for app files so updates arrive, cache first for data and documents (immutable enough).
const V = 'ltt-v1';
const SHELL = ['./', 'index.html', 'css/app.css', 'js/app.js', 'js/ui.js', 'js/data.js', 'js/engine.js', 'js/chart.js', 'js/sim.js', 'js/strategies.js', 'js/drills.js', 'js/replay.js', 'js/content.js', 'js/views.js', 'docs/manifest.json', 'fonts/inter.woff2', 'fonts/mono.woff2', 'icon.svg', 'manifest.webmanifest'];
self.addEventListener('install', e => e.waitUntil(caches.open(V).then(c => c.addAll(SHELL)).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x !== V && x !== V + '-data').map(x => caches.delete(x)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  const heavy = /\/(data|docs)\//.test(url.pathname) && !url.pathname.endsWith('manifest.json') && !url.pathname.endsWith('daily.json');
  e.respondWith(heavy
    ? caches.open(V + '-data').then(async c => (await c.match(e.request)) || fetch(e.request).then(r => { if (r.ok) c.put(e.request, r.clone()); return r; }))
    : fetch(e.request).then(r => { if (r.ok) { const copy = r.clone(); caches.open(V).then(c => c.put(e.request, copy)); } return r; }).catch(() => caches.match(e.request, { ignoreSearch: true })));
});
