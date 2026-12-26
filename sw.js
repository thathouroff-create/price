/**
 * Service Worker: Price & Percent Calculator
 * Versioned cache, network-first navigation, cache-first static assets,
 * destination-aware offline fallbacks, and non-disruptive update lifecycle.
 */

const APP_VERSION = '2.4.0';
const CACHE_PREFIX = 'price-v';
const CACHE_NAME = CACHE_PREFIX + APP_VERSION;

const STATIC_ASSETS = [
  './',
  './index.html',
  './css/app.css',
  './js/calc-core.js',
  './js/storage.js',
  './js/ui-price.js',
  './js/ui-percent.js',
  './js/app.js',
  './manifest.json',
  './icons/icon.svg',
  './icons/icon-maskable.svg',
  './icons/icon-192.png',
  './icons/icon-512.png'
];

self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(CACHE_NAME).then(cache => {
      return cache.addAll(STATIC_ASSETS);
    })
  );
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys().then(keys => {
      return Promise.all(
        keys.map(key => {
          if (key.startsWith(CACHE_PREFIX) && key !== CACHE_NAME) {
            return caches.delete(key);
          }
        })
      );
    }).then(() => self.clients.claim())
  );
});

function isCacheableSameOrigin(res, reqUrl) {
  return res && res.status === 200 && res.type === 'basic' && reqUrl.origin === self.location.origin;
}

self.addEventListener('fetch', event => {
  const req = event.request;
  if (req.method !== 'GET') return;

  let reqUrl;
  try {
    reqUrl = new URL(req.url);
  } catch (e) {
    return;
  }
  if (reqUrl.protocol !== 'https:' && reqUrl.protocol !== 'http:') {
    return;
  }

  // 1. Navigation requests (HTML document): Network-First with canonical Cache fallback
  if (req.mode === 'navigate' || req.destination === 'document') {
    event.respondWith(
      fetch(req)
        .then(res => {
          if (isCacheableSameOrigin(res, reqUrl)) {
            const resClone = res.clone();
            caches.open(CACHE_NAME).then(cache => cache.put('./index.html', resClone));
          }
          return res;
        })
        .catch(() => {
          return caches.match('./index.html');
        })
    );
    return;
  }

  // 2. Images: Cache-first with error fallback (never return HTML for an image!)
  if (req.destination === 'image') {
    event.respondWith(
      caches.match(req).then(cached => {
        return cached || fetch(req).then(res => {
          if (isCacheableSameOrigin(res, reqUrl)) {
            const resClone = res.clone();
            caches.open(CACHE_NAME).then(cache => cache.put(req, resClone));
          }
          return res;
        }).catch(() => {
          return Response.error();
        });
      })
    );
    return;
  }

  // 3. Static scripts & styles: Cache-first
  event.respondWith(
    caches.match(req).then(cached => {
      return cached || fetch(req).then(res => {
        if (isCacheableSameOrigin(res, reqUrl)) {
          const resClone = res.clone();
          caches.open(CACHE_NAME).then(cache => cache.put(req, resClone));
        }
        return res;
      }).catch(() => {
        return Response.error();
      });
    })
  );
});

self.addEventListener('message', event => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});