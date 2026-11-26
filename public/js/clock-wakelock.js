(function (global) {
  'use strict';

  var SD = global.SD || {};
  var wakeLockSentinel = null;

  // --- Screen Wake Lock API (scherm altijd aan) ---

  function updateWakeHint(active) {
    var el = document.getElementById('sync-hint');
    if (!el) return;
    if (active) {
      el.textContent = 'Scherm blijft aan';
    } else if ('wakeLock' in navigator) {
      el.textContent = '';
    }
  }

  function requestWakeLock() {
    if (!('wakeLock' in navigator) || !navigator.wakeLock || !navigator.wakeLock.request) {
      return;
    }
    if (document.visibilityState !== 'visible') {
      return;
    }
    if (wakeLockSentinel && !wakeLockSentinel.released) {
      return;
    }

    navigator.wakeLock
      .request('screen')
      .then(function (sentinel) {
        wakeLockSentinel = sentinel;
        updateWakeHint(true);
        sentinel.addEventListener('release', function () {
          wakeLockSentinel = null;
          updateWakeHint(false);
          if (document.visibilityState === 'visible') {
            setTimeout(requestWakeLock, 1500);
          }
        });
      })
      .catch(function () {
        updateWakeHint(false);
      });
  }

  function initWakeLock() {
    requestWakeLock();

    document.addEventListener('visibilitychange', function () {
      if (document.visibilityState === 'visible') {
        requestWakeLock();
      }
    });

    // Op sommige tablets (o.a. iPadOS Safari) mag Wake Lock pas na de eerste tik
    document.addEventListener('click', function () {
      if (!wakeLockSentinel || wakeLockSentinel.released) {
        requestWakeLock();
      }
    }, { passive: true });
  }

  // --- Klok & datum weergave (Europe/Amsterdam) ---

  function renderClock() {
    var parts = SD.utils.getAmsterdamParts();
    var timeEl = document.getElementById('clock-time');
    var dateEl = document.getElementById('clock-date');
    var monthEl = document.getElementById('clock-month');

    if (timeEl) {
      timeEl.innerHTML =
        SD.utils.escapeHtml(parts.hour + ':' + parts.minute) +
        '<span class="clock-seconds">:' + SD.utils.escapeHtml(parts.second) + '</span>';
    }
    if (dateEl) {
      dateEl.textContent = SD.utils.capitalize(parts.weekdayName) + ' ' + parts.day + ' ' + parts.monthName;
    }
    if (monthEl) {
      monthEl.textContent = SD.utils.capitalize(parts.monthName) + ' ' + parts.year;
    }
  }

  // --- PWA Service Worker registreren ---

  function registerServiceWorker() {
    if ('serviceWorker' in navigator) {
      window.addEventListener('load', function () {
        navigator.serviceWorker.register('/sw.js').catch(function () {
          // Service Worker fout blokkeert de app niet
        });
      });
    }
  }

  function init() {
    renderClock();
    initWakeLock();
    registerServiceWorker();
  }

  SD.clockWakeLock = {
    renderClock: renderClock,
    requestWakeLock: requestWakeLock
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }

  global.SD = SD;
})(window);
