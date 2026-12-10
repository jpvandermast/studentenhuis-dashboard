/* Service Worker voor Huize Simba — offline turven én webpush-meldingen */

var CACHE_NAME = 'huize-simba-v9';
var APP_SHELL = [
  '/',
  '/index.html',
  '/manifest.json',
  '/css/style.css',
  '/fonts/bricolage-grotesque-500.woff2',
  '/fonts/bricolage-grotesque-700.woff2',
  '/fonts/manrope-400.woff2',
  '/fonts/manrope-500.woff2',
  '/fonts/manrope-600.woff2',
  '/fonts/manrope-700.woff2',
  '/vendor/supabase.min.js',
  '/js/config.js',
  '/js/utils.js',
  '/js/rooster-engine.js',
  '/js/activiteit-kosten.js',
  '/js/product-keuze.js',
  '/js/bak-tijden-logica.js',
  '/js/anytimers-logica.js',
  '/js/r04-logica.js',
  '/js/r05-logica.js',
  '/js/offline.js',
  '/js/api.js',
  '/js/voorraad.js',
  '/js/jaaroverzicht.js',
  '/js/push-ui.js',
  '/js/settings.js',
  '/js/r04-ui.js',
  '/js/r05-ui.js',
  '/js/datumprikker.js',
  '/js/agenda.js',
  '/js/huistaken.js',
  '/js/anytimers.js',
  '/js/bak-tijden.js',
  '/js/admin.js',
  '/js/macbook.js',
  '/js/nav-ui.js',
  '/js/vandaag-logica.js',
  '/js/vandaag.js',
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

// Webpush-melding ontvangen
self.addEventListener('push', function (event) {
  var data = {};
  if (event.data) {
    try {
      data = event.data.json();
    } catch (e) {
      data = { title: 'Huize Simba', body: event.data.text() };
    }
  }

  var title = data.title || 'Huize Simba';
  var options = {
    body: data.body || 'Bekijk je huistaak in de app.',
    icon: '/icons/icon-192.png',
    badge: '/icons/icon-192.png',
    tag: data.tag || 'huize-simba-huistaak',
    renotify: true,
    data: {
      url: data.url || '/'
    }
  };

  event.waitUntil(self.registration.showNotification(title, options));
});

// Tik op melding opent of focust de app
self.addEventListener('notificationclick', function (event) {
  event.notification.close();
  var targetUrl = (event.notification.data && event.notification.data.url) || '/';

  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(function (clientList) {
      for (var i = 0; i < clientList.length; i++) {
        var client = clientList[i];
        if (client.url.indexOf(self.location.origin) === 0 && 'focus' in client) {
          return client.focus();
        }
      }
      if (self.clients.openWindow) {
        return self.clients.openWindow(targetUrl);
      }
      return null;
    })
  );
});
