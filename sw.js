/* =====================================================================
   sw.js — the service worker.
   1. Keeps a copy of the app so it opens offline. It always tries the
      internet first, so new versions show up as soon as she's online.
   2. Shows bill reminders when Chrome wakes it in the background
      (installed app on Android only). The page writes the list of
      reminders in js/reminders.js.
   ===================================================================== */

const APP_CACHE = 'budget-v2';            // Change this name when you add or rename files.
const REMINDER_CACHE = 'bna-reminders';

const APP_FILES = [
  './', 'index.html', 'manifest.webmanifest', 'css/style.css',
  'js/helpers.js', 'js/storage.js', 'js/budget.js', 'js/reminders.js',
  'js/screens.js', 'js/forms.js', 'js/sample.js', 'js/app.js',
  'images/cat.webp', 'icons/icon-192.png', 'icons/icon-512.png',
  'fonts/nunito-latin.woff2', 'fonts/nunito-latin-ext.woff2',
  'fonts/grandstander-latin.woff2', 'fonts/grandstander-latin-ext.woff2',
];

self.addEventListener('install', event => {
  event.waitUntil(caches.open(APP_CACHE).then(cache => cache.addAll(APP_FILES)).then(() => self.skipWaiting()));
});

// Removes copies of older versions (like V1's "budget-v1").
self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys()
      .then(names => Promise.all(names.filter(n => n !== APP_CACHE && n !== REMINDER_CACHE).map(n => caches.delete(n))))
      .then(() => self.clients.claim()),
  );
});

// Internet first, saved copy when offline.
self.addEventListener('fetch', event => {
  if (event.request.method !== 'GET' || !event.request.url.startsWith(self.registration.scope)) return;
  event.respondWith(
    fetch(event.request)
      .then(response => {
        if (response.ok) {
          const copy = response.clone();
          event.waitUntil(caches.open(APP_CACHE).then(cache => cache.put(event.request, copy)));
        }
        return response;
      })
      .catch(() => caches.match(event.request, { ignoreSearch: true })
        .then(saved => saved || (event.request.mode === 'navigate' ? caches.match('./') : Response.error()))),
  );
});

/* ---- Background bill reminders ---- */

function localToday() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

async function showDueReminders() {
  const cache = await caches.open(REMINDER_CACHE);
  const reminders = await (await cache.match('./reminders.json'))?.json() || [];
  const shown = await (await cache.match('./reminder-shown.json'))?.json() || [];
  const today = localToday();

  for (const reminder of reminders) {
    if (reminder.notifyOn <= today && reminder.date >= today && !shown.includes(reminder.key)) {
      await self.registration.showNotification(reminder.title, { body: reminder.body, tag: reminder.key, icon: 'icons/icon-192.png' });
      shown.push(reminder.key);
    }
  }
  await cache.put('./reminder-shown.json', new Response(JSON.stringify(shown.slice(-200)), { headers: { 'Content-Type': 'application/json' } }));
}

self.addEventListener('periodicsync', event => {
  if (event.tag === 'bill-reminders') event.waitUntil(showDueReminders());
});

// Tapping a notification opens the app.
self.addEventListener('notificationclick', event => {
  event.notification.close();
  event.waitUntil(
    self.clients.matchAll({ type: 'window' })
      .then(windows => (windows[0] ? windows[0].focus() : self.clients.openWindow('./'))),
  );
});
