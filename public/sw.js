const CACHE_NAME = 'fitpulse-pwa-v15';

const STATIC_ASSETS = [
  './',
  './index.html',
  './manifest.webmanifest',
  './icon.svg',
  './icon-192.png',
  './icon-512.png',
  './apple-touch-icon.png'
];

// Install: cache base assets and activate immediately
self.addEventListener('install', (event) => {
  self.skipWaiting();
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => {
      return cache.addAll(STATIC_ASSETS).catch((err) => {
        console.warn('Pre-cache partial warning:', err);
      });
    })
  );
});

// Activate: purge ALL old caches and take control immediately
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) => {
      return Promise.all(
        keys.map((key) => {
          if (key !== CACHE_NAME) {
            console.log('Purging old cache:', key);
            return caches.delete(key);
          }
        })
      );
    }).then(() => self.clients.claim())
  );
});

// Fetch Strategy:
// 1. Navigation / HTML -> Network-First (always fresh, offline fallback)
// 2. Static Hashed Assets -> Cache-First
self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;

  const url = new URL(event.request.url);
  // Solo i file dell'app: le ricerche dei codici a barre vanno dritte in rete
  if (url.origin !== self.location.origin) return;
  const isHTML = event.request.mode === 'navigate' || 
                url.pathname.endsWith('.html') || 
                url.pathname.endsWith('/') || 
                !url.pathname.includes('.');

  if (isHTML) {
    // Network-First for HTML: ensures the user ALWAYS gets the latest build when online!
    // no-cache: niente pagina vecchia dalla cache del browser (dura 10 minuti
    // su GitHub Pages) che punta a file già cancellati dall'aggiornamento
    event.respondWith(
      fetch(event.request, { cache: 'no-cache' })
        .then((networkResponse) => {
          if (networkResponse && networkResponse.status === 200) {
            const copy = networkResponse.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(event.request, copy));
          }
          return networkResponse;
        })
        .catch(() => {
          // Offline fallback
          return caches.match(event.request)
            .then((res) => res || caches.match('./index.html') || caches.match('./'));
        })
    );
    return;
  }

  // Cache-First with Network fallback for static assets (CSS, JS, images, fonts)
  event.respondWith(
    caches.match(event.request).then((cachedResponse) => {
      if (cachedResponse) {
        return cachedResponse;
      }
      return fetch(event.request).then((networkResponse) => {
        if (!networkResponse || networkResponse.status !== 200) {
          return networkResponse;
        }
        const copy = networkResponse.clone();
        caches.open(CACHE_NAME).then((cache) => cache.put(event.request, copy));
        return networkResponse;
      });
    })
  );
});

// Fine recupero: la notifica arriva dal server all'ora giusta, anche a schermo bloccato.
// Va sempre mostrata: l'iPhone toglie il permesso a chi riceve avvisi senza mostrarli.
self.addEventListener('push', (event) => {
  event.waitUntil(
    self.registration.showNotification('Recupero finito', {
      body: 'Tocca alla prossima serie.',
      icon: './icon-192.png',
      tag: 'fitpulse-rest',
      renotify: true,
      vibrate: [200, 100, 200]
    })
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((list) =>
      list.length > 0 ? list[0].focus() : self.clients.openWindow('./')
    )
  );
});
