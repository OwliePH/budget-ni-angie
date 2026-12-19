// Uses the newest version when online and the saved copy when offline.
const CACHE = 'budget-v1';
const FILES = ['./', 'manifest.webmanifest', 'cat.webp', 'icon-192.png', 'icon-512.png',
  'nunito-latin.woff2', 'nunito-latin-ext.woff2', 'grandstander-latin.woff2', 'grandstander-latin-ext.woff2'];
self.addEventListener('install', e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES)).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || !e.request.url.startsWith(self.registration.scope)) return;
  e.respondWith(fetch(e.request).then(res => {
    if (res.ok) { const copy = res.clone(); e.waitUntil(caches.open(CACHE).then(c => c.put(e.request, copy))); }
    return res;
  }).catch(() => caches.match(e.request, { ignoreSearch: true }).then(r => r || (e.request.mode === 'navigate' ? caches.match('./') : Response.error()))));
});
