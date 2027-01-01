// The app shell is cached on install. Documents and chart data are saved by js/offline.js into a second
// cache that survives app updates. Online, the newest file wins; offline, or on a stalled network, the copy does.
const V = 'ltt-v29', CONTENT = 'ltt-content';
const SHELL = ['./', 'index.html', 'manifest.webmanifest', 'css/app.css', 'img/bg-tall.webp', 'img/bg-wide.webp', 'js/art.js', 'js/drills2.js', 'img/pieces/pawn.webp', 'img/pieces/knight.webp', 'img/pieces/bishop.webp', 'img/pieces/rook.webp', 'img/pieces/queen.webp', 'img/pieces/king.webp', 'icon.svg', 'icon-180.png', 'icon-192.png', 'fonts/inter.woff2', 'fonts/mono.woff2', 'fonts/fraunces.woff2', 'docs/manifest.json', 'data/scenarios.json', 'data/backtest/summary.json', 'data/backtest/summary-tests.json', 'data/setups/dtr.json', 'data/setups/m15.json', 'data/setups/mslsd.json', 'data/setups/orb.json', 'data/tags.json', 'data/label/pool.json', 'offline.json',
  ...['app', 'ui', 'data', 'engine', 'chart', 'sim', 'strategies', 'drills', 'replay', 'content', 'views', 'tools', 'setups', 'dtr', 'outcome', 'tradedrill', 'learn', 'concepts', 'scenes', 'anim', 'guides', 'journal', 'profile', 'offline', 'cases', 'practice', 'search', 'glossary', 'brushup', 'path', 'course', 'journey', 'coach', 'checklist', 'figures', 'flow', 'cards', 'dtrscene', 'sniper', 'backtest', 'btstats', 'tradepage', 'trademarkup', 'forward', 'fwdstats', 'metrics', 'remedy', 'fresh', 'review', 'moment', 'modes', 'manage', 'routine', 'onramp', 'define', 'prop', 'propview', 'selfcheck', 'shell', 'label', 'labelq', 'scorer', 'rubric', 'desk', 'deskmath', 'version', 'grade', 'marked', 'markbar', 'markview', 'guided', 'walk', 'broker', 'takeskip', 'drillmenu', 'hands', 'spot', 'setupview', 'chapters', 'coachview', 'draw', 'basics', 'video', 'coursestore', 'dtrcourse', 'dtrtools', 'dtrmath', 'helpview'].map(n => `js/${n}.js`)];
self.addEventListener('install', e => e.waitUntil(caches.open(V).then(c => c.addAll(SHELL.map(u => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x.startsWith('ltt-') && x !== V && x !== CONTENT).map(x => caches.delete(x)))).then(() => self.clients.claim())));
const cached = async req => (await (await caches.open(V)).match(req, { ignoreSearch: true })) || (await (await caches.open(CONTENT)).match(req, { ignoreSearch: true }));
self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  if (e.request.cache === 'reload' || e.request.cache === 'no-store') return; // the downloader wants the real file
  const content = /\/(docs|data)\/.+\.(webp|pdf|gz|html)$/.test(url.pathname) || /\/text\.json$/.test(url.pathname);
  e.respondWith((async () => {
    const copy = await cached(e.request);
    if (content && copy) return copy;
    const net = fetch(e.request).then(async r => { if (r.ok && r.status === 200) await (await caches.open(content ? CONTENT : V)).put(e.request, r.clone()); return r; });
    if (!copy) return net.catch(() => (e.request.mode === 'navigate' ? caches.match('index.html') : Response.error()));
    return Promise.race([net.then(r => (r.ok ? r : copy)), new Promise(res => setTimeout(() => res(copy), 2500))]).catch(() => copy);
  })());
});
