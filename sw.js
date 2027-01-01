// オフライン対応。アプリのファイルを変更したら、必ず VERSION を上げること。js/version.js も同じ数字にする
const VERSION = 8;
const PREFIX = 'kintore-app-';
const CACHE = `${PREFIX}${VERSION}`;
const FILES = [
  './', 'index.html', 'style.css', 'manifest.webmanifest', 'icons/icon-192.png', 'icons/icon-512.png',
  'js/app.js', 'js/chart.js', 'js/db.js', 'js/logic.js', 'js/seed.js', 'js/store.js', 'js/timer.js', 'js/ui.js',
  'js/update.js', 'js/version.js', 'js/platform.js',
  'js/views/train.js', 'js/views/history.js', 'js/views/growth.js', 'js/views/settings.js',
];
self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE)
    .then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: 'reload' }))))
    .then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys()
    .then((ks) => Promise.all(ks.filter((k) => k.startsWith(PREFIX) && k !== CACHE).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(caches.open(CACHE)
    .then((c) => c.match(e.request, { ignoreSearch: true }))
    .then((r) => r || fetch(e.request)));
});
