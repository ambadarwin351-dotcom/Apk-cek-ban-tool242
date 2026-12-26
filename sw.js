const CACHE = 'dentsu-cek-V20.8.6-preview3';
const ASSETS = [
  './',
  './index.html',
  './style.css',
  './app.js',
  './ui-i18n.js',
  './ui.js',
  './manifest.webmanifest',
  './img/whatsapp.svg',
  './icons/icon-192-v19.png',
  './icons/icon-512-v19.png',
];

/*
 * V20.8.6 — démarrage instantané façon vraie application installée :
 *  - la page et les fichiers de l'app sont servis D'ABORD depuis le cache
 *    (ouverture immédiate, zéro attente réseau), puis rafraîchis en arrière-plan ;
 *  - les images lourdes (poster d'intro) ne sont plus dans le cache de démarrage :
 *    elles arrivent en arrière-plan sans bloquer la première ouverture ;
 *  - /api/... : jamais mis en cache, toujours en direct (données privées).
 * Quand le réseau répond avec une nouvelle version, le rafraîchissement dit
 * « nouvelle version » au prochain lancement — comme une mise à jour d'appli.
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
 * Stratégie V20.8.6 — « instantané comme une appli » :
 *  - navigation : cache d'abord (l'app s'ouvre tout de suite, même en 3G lente
 *    ou hors ligne), puis mise à jour silencieuse en arrière-plan ;
 *  - fichiers de l'app (css/js/img) : cache d'abord, rafraîchi en arrière-plan ;
 *  - /api/... : jamais intercepté, toujours en direct.
 */
self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== location.origin) return;
  if (url.pathname.startsWith('/api/')) return;

  e.respondWith(
    (async () => {
      const cache = await caches.open(CACHE);
      const hit = await cache.match(req, { ignoreSearch: true });

      if (hit) {
        // Rafraîchit en arrière-plan pour que la PROCHAINE ouverture ait la dernière version.
        fetch(req)
          .then((res) => {
            if (res && res.ok) return cache.put(req, res.clone());
            return undefined;
          })
          .catch(() => {});
        return hit;
      }

      try {
        const res = await fetch(req);
        if (res && res.ok) {
          const copy = res.clone();
          cache.put(req, copy).catch(() => {});
        }
        return res;
      } catch (err) {
        // Hors ligne et pas en cache : on retombe sur la coquille de l'app.
        const shell = await cache.match('./index.html').then((h) => h || cache.match('./'));
        if (shell) return shell;
        throw err;
      }
    })()
  );
});
