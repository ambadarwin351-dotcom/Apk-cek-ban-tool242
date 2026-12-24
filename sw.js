const CACHE = 'dentsu-cek-V20.7.5';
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

/*
 * Mode hors ligne : tout ce dont l'app a besoin pour s'afficher (coquille HTML,
 * styles, scripts, traductions, logo, icônes, manifest) est mis en cache dès
 * l'installation. L'app s'ouvre ensuite sans Internet : Home, Rewards, Setting,
 * langues et thème restent consultables. Seules la vérification d'un numéro
 * (/api/check) et la lecture de la vidéo bonus ont besoin de la connexion.
 */
self.addEventListener('install', (e) => {
  e.waitUntil(
    caches.open(CACHE)
      .then((c) => c.addAll(ASSETS.map((u) => new Request(u, { cache: 'reload' }))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

/*
 * Clic sur une notification système (ex. broadcast de dentsu_cek) :
 * on ramène l'app au premier plan (ou on l'ouvre) puis on ferme la notification.
 */
self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  e.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((list) => {
      for (const c of list) {
        if ('focus' in c) return c.focus();
      }
      if (self.clients.openWindow) return self.clients.openWindow('./');
      return undefined;
    })
  );
});

/*
 * Stratégie :
 *  - ouverture de l'app (navigation) : réseau d'abord, sinon index.html en cache ;
 *  - fichiers de l'app : cache d'abord (démarrage instantané, même hors ligne)
 *    puis mise à jour en arrière-plan quand le réseau répond ;
 *  - /api/... : jamais mis en cache, toujours en direct.
 */
self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== location.origin) return;
  if (url.pathname.startsWith('/api/')) return;

  const isNav = req.mode === 'navigate' || (req.headers.get('accept') || '').includes('text/html');
  if (isNav) {
    e.respondWith(
      fetch(req)
        .then((res) => {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put('./index.html', copy)).catch(() => {});
          return res;
        })
        .catch(() => caches.match('./index.html').then((hit) => hit || caches.match('./')))
    );
    return;
  }

  e.respondWith(
    caches.match(req).then((hit) => {
      const fromNet = fetch(req)
        .then((res) => {
          if (res && res.ok) {
            const copy = res.clone();
            caches.open(CACHE).then((c) => c.put(req, copy)).catch(() => {});
          }
          return res;
        })
        .catch(() => hit || caches.match('./index.html'));
      return hit || fromNet;
    })
  );
});
