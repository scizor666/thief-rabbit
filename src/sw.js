// Stores the whole game on first visit. A new version downloads in the background and is used at the next start.
// The github.io address is shared with other games, so only caches with our own prefix may be touched.
const PREFIX = 'thief-rabbit-', CACHE = PREFIX + '__VERSION__', FILES = [/*FILES*/];
self.addEventListener('install', e => e.waitUntil(
  caches.open(CACHE).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(
  caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith(PREFIX) && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(caches.open(CACHE).then(async c =>
    (await c.match(e.request, { ignoreSearch: true, ignoreVary: true })) ?? (e.request.mode === 'navigate' ? await c.match('./', { ignoreVary: true }) : undefined) ?? fetch(e.request)));
});
