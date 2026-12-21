const CACHE = 'dentsu-cek-V20.2.3';
const ASSETS = [
  './',
  './index.html',
  './style.css',
  './app.js',
  './ui-i18n.js',
  './ui.js',
  './manifest.webmanifest',
  './img/hero.jpg',
  './img/whatsapp.svg',
  './icons/icon-192-v19.png',
  './icons/icon-512-v19.png',
];

self.addEventListener('install', (e) => {
  e.waitUntil(
    caches.open(CACHE).then((c) => c.addAll(ASSETS)).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

// Réseau d'abord (pour recevoir les mises à jour automatiquement), cache en secours hors ligne.
// Le service de vérification (/api/...) n'est jamais mis en cache.
self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== location.origin) return;
  if (url.pathname.startsWith('/api/')) return;
  e.respondWith(
    fetch(req).then((res) => {
      const copy = res.clone();
      caches.open(CACHE).then((c) => c.put(req, copy)).catch(() => {});
      return res;
    }).catch(() => caches.match(req).then((hit) => hit || caches.match('./index.html')))
  );
});
