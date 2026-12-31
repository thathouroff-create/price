/**
 * Service Worker: Price & Percent Calculator (Calc+)
 * Atomic App Shell Cache-First per versioned CACHE_NAME,
 * destination-aware offline fallbacks, canonical cache keys, and SKIP_WAITING update lifecycle.
 */

const APP_VERSION = '2.6.2';
const CACHE_PREFIX = 'price-v';
const CACHE_NAME = CACHE_PREFIX + APP_VERSION;

const CORE_ASSETS = [
  './index.html',
  './css/app.css',
  './js/theme-init.js',
  './js/utils.js',
  './js/calc-core.js',
  './js/storage.js',
  './js/ui-price.js',
  './js/ui-percent.js',
  './js/app.js',
  './manifest.json',
  './icons/icon.svg',
  './icons/icon-maskable.svg'
];

const OPTIONAL_ICON_ASSETS = [
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/icon-maskable-512.png',
  './icons/apple-touch-icon-180.png'
];

self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(CACHE_NAME).then(cache => {
      return cache.addAll(CORE_ASSETS).then(() => {
        return Promise.allSettled(
          OPTIONAL_ICON_ASSETS.map(url => cache.add(url))
        );
      });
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

function getCanonicalCacheKey(req, reqUrl) {
  if (reqUrl.origin !== self.location.origin || !reqUrl.search) return req;
  const cleanUrl = new URL(reqUrl.href);
  cleanUrl.search = '';
  return new Request(cleanUrl.toString(), { method: 'GET' });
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
  if (reqUrl.origin === self.location.origin && reqUrl.pathname.indexOf('/tests/') !== -1) {
    return;
  }

  const cacheKey = getCanonicalCacheKey(req, reqUrl);

  // 1. Navigation requests (HTML document): Atomic App Shell Cache-First inside current CACHE_NAME
  if (req.mode === 'navigate' || req.destination === 'document') {
    event.respondWith(
      caches.open(CACHE_NAME).then(cache => {
        return cache.match('./index.html').then(cached => {
          if (cached) return cached;
          return fetch(req).then(res => {
            if (isCacheableSameOrigin(res, reqUrl)) {
              cache.put('./index.html', res.clone());
            }
            return res;
          });
        });
      }).catch(() => Response.error())
    );
    return;
  }

  // 2. Images: Cache-first inside current CACHE_NAME with Response.error() fallback
  if (req.destination === 'image') {
    event.respondWith(
      caches.open(CACHE_NAME).then(cache => {
        return cache.match(cacheKey).then(cached => {
          if (cached) return cached;
          return fetch(req).then(res => {
            if (isCacheableSameOrigin(res, reqUrl)) {
              cache.put(cacheKey, res.clone());
            }
            return res;
          }).catch(() => Response.error());
        });
      })
    );
    return;
  }

  // 3. Static scripts, styles & manifest: Atomic Cache-first inside current CACHE_NAME
  event.respondWith(
    caches.open(CACHE_NAME).then(cache => {
      return cache.match(cacheKey).then(cached => {
        if (cached) return cached;
        return fetch(req).then(res => {
          if (isCacheableSameOrigin(res, reqUrl)) {
            cache.put(cacheKey, res.clone());
          }
          return res;
        }).catch(() => Response.error());
      });
    })
  );
});

self.addEventListener('message', event => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});
