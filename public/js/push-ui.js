/* ============================================================================
   Huize Simba — Meldingen (Webpush) sectie binnen Instellingen
   Ondersteunt iPhone (Safari PWA op beginscherm, iOS 16.4+) en Android Chrome.
   ============================================================================ */

(function (global) {
  'use strict';

  var SD = global.SD || {};

  function urlBase64ToUint8Array(base64String) {
    var padding = '='.repeat((4 - (base64String.length % 4)) % 4);
    var base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
    var rawData = window.atob(base64);
    var outputArray = new Uint8Array(rawData.length);
    for (var i = 0; i < rawData.length; ++i) {
      outputArray[i] = rawData.charCodeAt(i);
    }
    return outputArray;
  }

  function isIosDevice() {
    var ua = navigator.userAgent || '';
    return /iPhone|iPad|iPod/i.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  }

  function isStandaloneMode() {
    return (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) ||
      window.navigator.standalone === true;
  }

  var cachedStatus = {
    supported: false,
    iosNotInstalled: false,
    permission: 'default',
    configured: false,
    publicKey: '',
    subscribed: false,
    endpoint: null,
    reason: ''
  };

  function getCurrentSubscription() {
    if (!('serviceWorker' in navigator) || !('PushManager' in window)) {
      return Promise.resolve(null);
    }
    return navigator.serviceWorker.ready
      .then(function (reg) { return reg.pushManager.getSubscription(); })
      .catch(function () { return null; });
  }

  function getStatus() {
    var iosNotInstalled = isIosDevice() && !isStandaloneMode();
    var supported = ('serviceWorker' in navigator) && ('PushManager' in window) && ('Notification' in window);
    var permission = ('Notification' in window) ? Notification.permission : 'unsupported';

    if (iosNotInstalled) {
      cachedStatus = {
        supported: supported,
        iosNotInstalled: true,
        permission: permission,
        configured: false,
        publicKey: '',
        subscribed: false,
        endpoint: null,
        reason: 'Op een iPhone werken meldingen alleen als de app via Safari op je beginscherm staat.'
      };
      return Promise.resolve(Object.assign({}, cachedStatus));
    }

    if (!supported) {
      cachedStatus = {
        supported: false,
        iosNotInstalled: false,
        permission: permission,
        configured: false,
        publicKey: '',
        subscribed: false,
        endpoint: null,
        reason: 'Deze browser ondersteunt geen webpush-meldingen. Open Huize Simba in Safari (iPhone, iOS 16.4+) of Chrome (Android).'
      };
      return Promise.resolve(Object.assign({}, cachedStatus));
    }

    return Promise.all([
      SD.api.fetchPushConfig().catch(function () { return { configured: false, publicKey: '' }; }),
      getCurrentSubscription()
    ]).then(function (res) {
      var cfg = res[0] || { configured: false, publicKey: '' };
      var sub = res[1] || null;
      var reason = '';
      if (!cfg.configured || !cfg.publicKey) {
        reason = 'Meldingen zijn op de server nog niet geactiveerd.';
      } else if (permission === 'denied') {
        reason = 'Meldingen zijn geblokkeerd voor deze site. Zet ze weer aan in de instellingen van je telefoon of browser.';
      }
      cachedStatus = {
        supported: true,
        iosNotInstalled: false,
        permission: permission,
        configured: !!(cfg.configured && cfg.publicKey),
        publicKey: cfg.publicKey || '',
        subscribed: !!sub,
        endpoint: sub ? sub.endpoint : null,
        reason: reason
      };
      return Object.assign({}, cachedStatus);
    });
  }

  function isSubscribed() {
    return !!cachedStatus.subscribed;
  }

  // Let op: Notification.requestPermission() moet direct synchroon uit de klik-handler komen (iOS Safari!)
  function subscribe(huisgenootId, cachedPublicKey) {
    if (isIosDevice() && !isStandaloneMode()) {
      return Promise.reject(new Error('Zet de app eerst via Safari op je beginscherm.'));
    }
    if (!('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window)) {
      return Promise.reject(new Error('Deze browser ondersteunt geen meldingen.'));
    }
    if (!huisgenootId) {
      return Promise.reject(new Error('Log eerst in als huisgenoot.'));
    }

    var permPromise = Notification.requestPermission();
    return Promise.resolve(permPromise)
      .then(function (perm) {
        cachedStatus.permission = perm;
        if (perm !== 'granted') {
          throw new Error('Geen toestemming gegeven voor meldingen.');
        }
        if (cachedPublicKey) return cachedPublicKey;
        return SD.api.fetchPushConfig().then(function (cfg) {
          if (!cfg || !cfg.configured || !cfg.publicKey) {
            throw new Error('Meldingen zijn op de server nog niet geactiveerd.');
          }
          cachedStatus.configured = true;
          cachedStatus.publicKey = cfg.publicKey;
          return cfg.publicKey;
        });
      })
      .then(function (publicKey) {
        return navigator.serviceWorker.ready.then(function (reg) {
          return reg.pushManager.subscribe({
            userVisibleOnly: true,
            applicationServerKey: urlBase64ToUint8Array(publicKey)
          });
        });
      })
      .then(function (newSub) {
        return SD.api.savePushSubscription(huisgenootId, newSub.toJSON()).then(function () {
          cachedStatus.subscribed = true;
          cachedStatus.endpoint = newSub.endpoint;
          cachedStatus.reason = '';
          return newSub;
        });
      });
  }

  function unsubscribe() {
    return getCurrentSubscription()
      .then(function (sub) {
        if (!sub) {
          cachedStatus.subscribed = false;
          cachedStatus.endpoint = null;
          return null;
        }
        var endpoint = sub.endpoint;
        return sub.unsubscribe().then(function () {
          return SD.api.deletePushSubscription(endpoint);
        }).then(function () {
          cachedStatus.subscribed = false;
          cachedStatus.endpoint = null;
          return true;
        });
      });
  }

  function sendTest(huisgenootId) {
    return getCurrentSubscription().then(function (sub) {
      var endpoint = (sub && sub.endpoint) || cachedStatus.endpoint || null;
      return SD.api.sendTestNotification(huisgenootId, endpoint);
    });
  }

  function renderPushSection(container, state, selectedHgId) {
    if (!container) return;
    var huisgenoten = (state && state.huisgenoten) || [];
    var selectedHg = null;
    for (var i = 0; i < huisgenoten.length; i++) {
      if (huisgenoten[i].id === selectedHgId) {
        selectedHg = huisgenoten[i];
        break;
      }
    }

    var iosNotInstalled = isIosDevice() && !isStandaloneMode();
    var pushSupported = ('serviceWorker' in navigator) && ('PushManager' in window) && ('Notification' in window);

    container.innerHTML =
      '<section class="section-card">' +
        '<h2 class="section-card-title">Meldingen op dit toestel</h2>' +
        '<p class="form-help" style="margin:0 0 12px 0;">Ontvang op maandag jouw huistaak, dinsdag om 12:00 een herinnering als je nog niet klaar bent, vrijdag de vuilnis-melding, en direct bericht bij een ruil of als checker.</p>' +
        '<div id="push-status-box" style="color:var(--text-secondary);font-size:14px;">Status controleren…</div>' +
      '</section>' +
      '<details class="section-card settings-details">' +
        '<summary class="settings-summary">App op je beginscherm zetten (iPhone &amp; Android)</summary>' +
        '<p class="form-help" style="margin:10px 0;">Op een iPhone werken meldingen alleen als Huize Simba op je beginscherm staat (vanaf iOS 16.4). Op Android werkt het ook het fijnst vanaf het startscherm.</p>' +
        '<div class="admin-card" style="margin-bottom:10px;">' +
          '<div class="admin-item-title">iPhone (Safari, vanaf iOS 16.4)</div>' +
          '<ol class="step-list">' +
            '<li>Open Huize Simba in <strong>Safari</strong> (niet in Chrome of WhatsApp).</li>' +
            '<li>Tik onderaan op het <strong>Deel-icoon</strong> (vierkantje met pijl omhoog).</li>' +
            '<li>Kies <strong>Zet op beginscherm</strong> en tik op <strong>Voeg toe</strong>.</li>' +
            '<li>Sluit Safari en open <strong>Huize Simba</strong> vanaf je beginscherm.</li>' +
            '<li>Ga naar <strong>Meer</strong> en tik onder <strong>Pushmeldingen</strong> op <strong>Meldingen aanzetten</strong>.</li>' +
          '</ol>' +
        '</div>' +
        '<div class="admin-card" style="margin-bottom:0;">' +
          '<div class="admin-item-title">Android (Chrome)</div>' +
          '<ol class="step-list">' +
            '<li>Open Huize Simba in <strong>Chrome</strong>.</li>' +
            '<li>Tik rechtsboven op het <strong>menu</strong> (drie puntjes).</li>' +
            '<li>Kies <strong>App installeren</strong> of <strong>Toevoegen aan startscherm</strong>.</li>' +
            '<li>Open de app en tik hierboven op <strong>Meldingen aanzetten</strong>.</li>' +
          '</ol>' +
        '</div>' +
      '</details>';

    var statusBox = container.querySelector('#push-status-box');
    if (!statusBox) return;

    if (iosNotInstalled) {
      statusBox.innerHTML =
        '<div class="form-error" style="margin:0;">Op een iPhone werken meldingen alleen nadat je de app via Safari op je beginscherm hebt gezet. Klap de uitleg hieronder open voor de 5 stappen.</div>';
      return;
    }

    if (!pushSupported) {
      statusBox.innerHTML =
        '<div class="form-error" style="margin:0;">Deze browser ondersteunt geen webpush-meldingen. Open Huize Simba in Safari (iPhone, iOS 16.4+) of Chrome (Android).</div>';
      return;
    }

    Promise.all([SD.api.fetchPushConfig(), getCurrentSubscription()]).then(function (res) {
      var cfg = res[0] || { configured: false, publicKey: '' };
      var sub = res[1];

      if (!cfg.configured || !cfg.publicKey) {
        statusBox.innerHTML =
          '<div class="admin-card" style="margin:0;color:var(--text-secondary);">Meldingen zijn op de server nog niet geactiveerd (VAPID-sleutels ontbreken in Vercel).</div>';
        return;
      }

      if (!selectedHg) {
        statusBox.innerHTML =
          '<div class="admin-card" style="margin:0;color:var(--text-secondary);">Log in als huisgenoot om meldingen op dit toestel aan te zetten.</div>';
        return;
      }

      if (Notification.permission === 'denied') {
        statusBox.innerHTML =
          '<div class="form-error" style="margin:0;">Meldingen zijn geblokkeerd voor deze site. Zet ze weer aan in de instellingen van je telefoon of browser.</div>';
        return;
      }

      if (sub) {
        statusBox.innerHTML =
          '<div class="form-success" style="margin-bottom:10px;">Meldingen staan aan voor <strong>' + SD.utils.escapeHtml(selectedHg.naam) + '</strong> op dit toestel.</div>' +
          '<div class="task-actions-stack">' +
            '<button type="button" class="btn btn-primary btn-full" id="btn-push-test">Testmelding versturen</button>' +
            '<button type="button" class="btn btn-full" id="btn-push-disable">Meldingen uitzetten</button>' +
          '</div>';

        statusBox.querySelector('#btn-push-test').addEventListener('click', function () {
          var btn = statusBox.querySelector('#btn-push-test');
          btn.disabled = true;
          btn.textContent = 'Testmelding versturen…';
          SD.api
            .sendTestNotification(selectedHg.id, sub.endpoint)
            .then(function () {
              btn.disabled = false;
              btn.textContent = 'Testmelding versturen';
              SD.utils.showToast('Testmelding verstuurd.', 'success');
            })
            .catch(function (err) {
              btn.disabled = false;
              btn.textContent = 'Testmelding versturen';
              SD.utils.showToast(err.message || 'Testmelding mislukt.', 'error');
            });
        });

        statusBox.querySelector('#btn-push-disable').addEventListener('click', function () {
          var endpoint = sub.endpoint;
          sub.unsubscribe().then(function () {
            return SD.api.deletePushSubscription(endpoint);
          }).then(function () {
            SD.utils.showToast('Meldingen uitgezet op dit toestel.', 'info');
            renderPushSection(container, state, selectedHgId);
          }).catch(function (err) {
            SD.utils.showToast(err.message || 'Uitzetten mislukt.', 'error');
          });
        });
      } else {
        statusBox.innerHTML =
          '<p style="margin:0 0 12px 0;">Meldingen staan nog uit voor <strong>' + SD.utils.escapeHtml(selectedHg.naam) + '</strong> op dit toestel.</p>' +
          '<button type="button" class="btn btn-primary btn-lg btn-full" id="btn-push-enable">Meldingen aanzetten</button>';

        statusBox.querySelector('#btn-push-enable').addEventListener('click', function () {
          var btn = statusBox.querySelector('#btn-push-enable');
          btn.disabled = true;
          btn.textContent = 'Toestemming vragen…';

          Notification.requestPermission()
            .then(function (perm) {
              if (perm !== 'granted') {
                throw new Error('Geen toestemming gegeven voor meldingen.');
              }
              return navigator.serviceWorker.ready;
            })
            .then(function (reg) {
              return reg.pushManager.subscribe({
                userVisibleOnly: true,
                applicationServerKey: urlBase64ToUint8Array(cfg.publicKey)
              });
            })
            .then(function (newSub) {
              return SD.api.savePushSubscription(selectedHg.id, newSub.toJSON());
            })
            .then(function () {
              SD.utils.showToast('Meldingen staan aan!', 'success');
              renderPushSection(container, state, selectedHgId);
            })
            .catch(function (err) {
              btn.disabled = false;
              btn.textContent = 'Meldingen aanzetten';
              SD.utils.showToast(err.message || 'Meldingen aanzetten mislukt.', 'error');
            });
        });
      }
    });
  }

  SD.pushUi = {
    getStatus: getStatus,
    isSubscribed: isSubscribed,
    subscribe: subscribe,
    unsubscribe: unsubscribe,
    sendTest: sendTest,
    renderPushSection: renderPushSection,
    renderSettingsView: renderPushSection
  };

  global.SD = SD;
})(window);
