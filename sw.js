/* sw.js — keeps a copy of the app on the phone so it opens offline.
   Change VERSION on every update: that's how installed apps know to refresh. */
const VERSION = 'recipes-1.0.0';
const FILES = ['./', 'index.html', 'styles.css', 'foods.js', 'units.js', 'store.js', 'ui.js',
  'views-list.js', 'views-recipe.js', 'views-edit.js', 'views-cook.js', 'views-shop.js', 'views-backup.js', 'app.js',
  'manifest.webmanifest', 'icon-192.png', 'icon-512.png', 'icon-maskable-512.png', 'apple-touch-icon.png',
  'inter-400.woff2', 'inter-500.woff2', 'inter-600.woff2', 'inter-700.woff2', 'fraunces-600.woff2', 'fraunces-700.woff2'];

self.addEventListener('install', (e) => {
  // cache: 'reload' skips the browser's own cache so a new version never mixes old and new files
  e.waitUntil(caches.open(VERSION).then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(caches.open(VERSION).then((c) => c.match(e.request, { ignoreSearch: true }).then((hit) => hit ||
    fetch(e.request).catch(() => (e.request.mode === 'navigate' ? c.match('index.html') : Response.error())))));
});
