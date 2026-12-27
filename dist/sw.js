const CACHE_NAME = 'botc-grimoire-v1.2.0';

self.addEventListener('install', (event) => {
  self.skipWaiting();
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) =>
      cache
        .addAll([
          './',
          './index.html',
          './manifest.webmanifest',
          './app-icon.png',
          './icon-192.png',
          './icon-512.png',
        ])
        .catch(() => {})
    )
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      const hadOldCache = keys.some((k) => k !== CACHE_NAME);
      await Promise.all(
        keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k))
      );
      await self.clients.claim();

      // Si le navigateur (ex: Firefox mobile) tournait encore sur l'ancien bundle v1/v2 en cache,
      // recharger automatiquement l'onglet pour charger le nouveau code réseau v3.
      if (hadOldCache) {
        const windowClients = await self.clients.matchAll({ type: 'window' });
        for (const client of windowClients) {
          if ('navigate' in client) {
            client.navigate(client.url).catch(() => {});
          }
        }
      }
    })()
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  // Ne jamais intercepter les WebSockets externes / signalisation WebRTC / relais WSS
  if (url.origin !== self.location.origin) return;

  const isIconAsset = url.pathname.includes('/icons/');

  if (isIconAsset) {
    event.respondWith(
      caches.match(req).then((cached) => {
        if (cached) return cached;
        return fetch(req).then((res) => {
          if (res && res.status === 200) {
            const copy = res.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(req, copy));
          }
          return res;
        });
      })
    );
    return;
  }

  // Network-First pour HTML / JS / CSS afin de toujours charger la dernière version déployée
  event.respondWith(
    fetch(req, { cache: 'no-cache' })
      .then((res) => {
        if (res && res.status === 200) {
          const copy = res.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(req, copy));
        }
        return res;
      })
      .catch(() => caches.match(req))
  );
});
