/* Service Worker voor Huize Simba — laadt de app ook zonder wifi */

var CACHE_NAME = 'huize-simba-v2';
var APP_SHELL = [
  '/',
  '/index.html',
  '/manifest.json',
  '/css/style.css',
  '/vendor/supabase.min.js',
  '/js/config.js',
  '/js/utils.js',
  '/js/offline.js',
  '/js/api.js',
  '/js/voorraad.js',
  '/js/jaaroverzicht.js',
  '/js/admin.js',
  '/js/clock-wakelock.js',
  '/js/app.js',
  '/icons/icon.svg',
  '/icons/icon-192.png',
  '/icons/icon-512.png'
];

self.addEventListener('install', function (event) {
  event.waitUntil(
    caches.open(CACHE_NAME).then(function (cache) {
      return cache.addAll(APP_SHELL);
    }).then(function () {
      return self.skipWaiting();
    })
  );
});

self.addEventListener('activate', function (event) {
  event.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(
        keys.map(function (key) {
          if (key !== CACHE_NAME) {
            return caches.delete(key);
          }
          return null;
        })
      );
    }).then(function () {
      return self.clients.claim();
    })
  );
});

self.addEventListener('fetch', function (event) {
  var req = event.request;
  if (req.method !== 'GET') return;

  var url = new URL(req.url);

  // Laat Supabase API, Realtime en onze eigen /api-routes nooit via de cache lopen
  if (url.origin !== self.location.origin || url.pathname.indexOf('/api/') === 0) {
    return;
  }

  // Network-first met directe cache-fallback zodat updates binnenkomen én offline altijd werkt
  event.respondWith(
    fetch(req)
      .then(function (networkResponse) {
        if (networkResponse && networkResponse.status === 200) {
          var copy = networkResponse.clone();
          caches.open(CACHE_NAME).then(function (cache) {
            cache.put(req, copy);
          });
        }
        return networkResponse;
      })
      .catch(function () {
        return caches.match(req).then(function (cached) {
          if (cached) return cached;
          if (req.mode === 'navigate') {
            return caches.match('/index.html');
          }
          return new Response('Offline', { status: 503, statusText: 'Offline' });
        });
      })
  );
});
