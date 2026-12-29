/* Offline support: cache the app shell, refresh it in the background. Bump CACHE when you ship changes. */
const CACHE = 'embercavern-v32';
const SHELL = ['./', 'index.html', 'community.html', 'css/style.css', 'js/game.js', 'js/community.js', 'js/vendor/three.min.js',
               'fonts/PressStart2P.ttf', 'manifest.webmanifest', 'icon.svg',
               'icon-180.png', 'icon-192.png', 'icon-512.png', 'icon-maskable-512.png'];

/* Only keep real, same-site, non-redirected answers (not a Wi-Fi login page or a redirect). */
const good = r => r && r.ok && !r.redirected && r.type === 'basic';

self.addEventListener('install', e => {
  /* cache:'reload' skips the browser's HTTP cache, so a new version never mixes in old files */
  e.waitUntil(caches.open(CACHE)
    .then(c => c.addAll(SHELL.map(u => new Request(u, { cache: 'reload' }))))
    .then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== location.origin) return;
  if (url.pathname.startsWith(new URL(self.registration.scope).pathname + 'api/') || url.pathname.startsWith('/api/')) return;   /* sign-in and saves: network only, never cached */
  const scope = new URL(self.registration.scope);
  let key;
  if (req.mode === 'navigate') {
    /* The game page, with or without index.html or a ?query, is always the one cached './' entry. */
    if (url.pathname !== scope.pathname && url.pathname !== scope.pathname + 'index.html') return;
    key = scope.href;
  } else {
    key = url.origin + url.pathname;   /* ignore ?query so the cache does not grow */
  }
  const cacheP = caches.open(CACHE);
  const hitP = cacheP.then(c => c.match(key));
  const netP = fetch(key, { cache: 'no-cache' })
    .then(async r => { if (good(r)) { const c = await cacheP; await c.put(key, r.clone()); } return r; })
    .catch(() => null);
  e.waitUntil(netP);
  e.respondWith(hitP.then(hit => hit || netP.then(r => r || Response.error())));
});
