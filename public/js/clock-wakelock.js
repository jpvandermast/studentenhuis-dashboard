(function (global) {
  'use strict';

  var SD = global.SD || {};
  var wakeLockSentinel = null;
  var SW_RELOAD_FLAG = 'sd_sw_reloaded_v10';

  // --- Screen Wake Lock API (scherm altijd aan op huis-iPad, F9) ---

  function updateWakeHint(active) {
    var el = document.getElementById('sync-hint');
    if (!el) return;
    el.textContent = active ? 'Scherm blijft aan' : '';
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

    document.addEventListener('click', function () {
      if (!wakeLockSentinel || wakeLockSentinel.released) {
        requestWakeLock();
      }
    }, { passive: true });
  }

  // --- Klok & datum weergave (Europe/Amsterdam) ---

  function renderClock() {
    var parts = SD.utils.getAmsterdamParts();
    var hhmm = parts.hour + ':' + parts.minute;
    var dateStr = parts.weekdayName + ' ' + parts.day + ' ' + parts.monthName;

    var timeEl = document.getElementById('clock-time');
    var dateEl = document.getElementById('clock-date');
    var monthEl = document.getElementById('clock-month');

    if (timeEl) {
      timeEl.textContent = hhmm;
    }
    if (dateEl) {
      dateEl.textContent = dateStr;
    }
    if (monthEl) {
      monthEl.textContent = SD.utils.capitalize(parts.monthName) + ' ' + parts.year;
    }

    // Eventuele extra klok-elementen op iPad-Turven
    document.querySelectorAll('.js-live-clock').forEach(function (el) {
      el.textContent = hhmm;
    });
    document.querySelectorAll('.js-live-date').forEach(function (el) {
      el.textContent = dateStr;
    });
  }

  // --- PWA Service Worker registreren + veilige update-reload (A5) ---

  function registerServiceWorker() {
    if (!('serviceWorker' in navigator)) return;
    var hadController = !!navigator.serviceWorker.controller;

    navigator.serviceWorker.addEventListener('controllerchange', function () {
      if (!hadController) return;
      try {
        if (sessionStorage.getItem(SW_RELOAD_FLAG) === '1') return;
        sessionStorage.setItem(SW_RELOAD_FLAG, '1');
      } catch (e) {}
      if (SD.dsUi && SD.dsUi.flushDeferredActions) {
        SD.dsUi.flushDeferredActions().finally(function () {
          window.location.reload();
        });
      } else {
        window.location.reload();
      }
    });

    window.addEventListener('load', function () {
      navigator.serviceWorker.register('/sw.js').then(function (reg) {
        if (reg && typeof reg.update === 'function') {
          reg.update().catch(function () {});
        }
      }).catch(function () {
        // Service Worker fout blokkeert de app niet
      });
    });
  }

  function init() {
    renderClock();
    setInterval(renderClock, 10000);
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
