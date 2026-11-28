/* ============================================================================
   Huize Simba — Meldingen (Webpush) & Huisgenoot-account UI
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

  function getCurrentSubscription() {
    if (!('serviceWorker' in navigator) || !('PushManager' in window)) {
      return Promise.resolve(null);
    }
    return navigator.serviceWorker.ready
      .then(function (reg) { return reg.pushManager.getSubscription(); })
      .catch(function () { return null; });
  }

  function renderSettingsView(root, state, selectedHgId) {
    var huisgenoten = (state && state.huisgenoten) || [];
    var selectedHg = null;
    for (var i = 0; i < huisgenoten.length; i++) {
      if (huisgenoten[i].id === selectedHgId) {
        selectedHg = huisgenoten[i];
        break;
      }
    }

    var isLoggedInHg = !!(state && state.mijn_huisgenoot_id);
    var iosNotInstalled = isIosDevice() && !isStandaloneMode();
    var pushSupported = ('serviceWorker' in navigator) && ('PushManager' in window) && ('Notification' in window);

    root.innerHTML =
      '<section class="section-card">' +
        '<h1 class="section-card-title">Meldingen op dit toestel</h1>' +
        '<p class="form-help" style="margin:0 0 12px 0;">Ontvang op maandag jouw huistaak, dinsdag om 12:00 een herinnering als je nog niet klaar bent, vrijdag de vuilnis-melding, en direct bericht bij een ruil of als checker.</p>' +
        '<div id="push-status-box" style="color:var(--text-secondary);font-size:14px;">Status controleren…</div>' +
      '</section>' +

      '<section class="section-card">' +
        '<h2 class="section-card-title">Huisgenoot-account</h2>' +
        (isLoggedInHg
          ? '<div class="form-success" style="margin-bottom:10px;">Ingelogd en gekoppeld als <strong>' + SD.utils.escapeHtml(selectedHg ? selectedHg.naam : 'huisgenoot') + '</strong>.</div>' +
            '<button type="button" class="btn btn-full" id="btn-hg-logout">Uitloggen</button>'
          : '<p class="form-help" style="margin:0 0 12px 0;">Zodra Josse je e-mailadres in de admin heeft gezet en je account is aangemaakt, kun je hier inloggen (wachtwoord: <code>huizesimba</code>). Tot die tijd gebruik je gewoon <strong>Wie ben ik?</strong> bovenaan.</p>' +
            '<form id="hg-login-form">' +
              '<div class="form-field">' +
                '<label class="form-label" for="hg-login-email">E-mailadres</label>' +
                '<input class="form-input" id="hg-login-email" type="email" autocomplete="username" required placeholder="jouw@email.nl">' +
              '</div>' +
              '<div class="form-field">' +
                '<label class="form-label" for="hg-login-password">Wachtwoord</label>' +
                '<input class="form-input" id="hg-login-password" type="password" autocomplete="current-password" required placeholder="huizesimba">' +
              '</div>' +
              '<button type="submit" class="btn btn-primary btn-full" id="hg-login-submit">Inloggen als huisgenoot</button>' +
            '</form>') +
      '</section>' +

      '<section class="section-card">' +
        '<h2 class="section-card-title">App op je beginscherm zetten</h2>' +
        '<p class="form-help" style="margin:0 0 10px 0;">Op een iPhone werken meldingen alleen als Huize Simba op je beginscherm staat (vanaf iOS 16.4). Op Android werkt het ook het fijnst vanaf het startscherm.</p>' +
        '<div class="admin-card" style="margin-bottom:10px;">' +
          '<div class="admin-item-title">iPhone (Safari, vanaf iOS 16.4)</div>' +
          '<ol class="step-list">' +
            '<li>Open Huize Simba in <strong>Safari</strong> (niet in Chrome of WhatsApp).</li>' +
            '<li>Tik onderaan op het <strong>Deel-icoon</strong> (vierkantje met pijl omhoog).</li>' +
            '<li>Kies <strong>Zet op beginscherm</strong> en tik op <strong>Voeg toe</strong>.</li>' +
            '<li>Sluit Safari en open <strong>Huize Simba</strong> vanaf je beginscherm.</li>' +
            '<li>Ga naar dit tabblad en tik op <strong>Meldingen aanzetten</strong>.</li>' +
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
      '</section>';

    // Account-login of uitloggen koppelen
    var logoutBtn = document.getElementById('btn-hg-logout');
    if (logoutBtn) {
      logoutBtn.addEventListener('click', function () {
        SD.api.signOutAdmin().then(function () {
          SD.utils.showToast('Uitgelogd.', 'info');
          SD.huistaken.loadState(null);
        });
      });
    }

    var loginForm = document.getElementById('hg-login-form');
    if (loginForm) {
      loginForm.addEventListener('submit', function (e) {
        e.preventDefault();
        var email = document.getElementById('hg-login-email').value.trim();
        var pw = document.getElementById('hg-login-password').value;
        var btn = document.getElementById('hg-login-submit');
        btn.disabled = true;
        btn.textContent = 'Bezig met inloggen…';
        SD.api
          .signInHuisgenoot(email, pw)
          .then(function (res) {
            if (res && res.link && res.link.huisgenoot_id) {
              SD.huistaken.setSelectedHuisgenootId(res.link.huisgenoot_id);
            }
            SD.utils.showToast('Ingelogd als ' + (res.link ? res.link.huisgenoot_naam : 'huisgenoot') + '.', 'success');
            SD.huistaken.loadState(null);
          })
          .catch(function (err) {
            btn.disabled = false;
            btn.textContent = 'Inloggen als huisgenoot';
            SD.utils.showToast(err.message || 'Inloggen mislukt.', 'error');
          });
      });
    }

    // Push-status vullen
    var statusBox = document.getElementById('push-status-box');
    if (iosNotInstalled) {
      statusBox.innerHTML =
        '<div class="form-error" style="margin:0;">Op een iPhone werken meldingen alleen nadat je de app via Safari op je beginscherm hebt gezet. Volg de 5 stappen hieronder.</div>';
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
          '<div class="admin-card" style="margin:0;color:var(--text-secondary);">Meldingen zijn op de server nog niet geactiveerd (VAPID-sleutels ontbreken in Vercel). Zodra Josse die invult kun je ze hier met één tik aanzetten.</div>';
        return;
      }

      if (!selectedHg) {
        statusBox.innerHTML =
          '<div class="admin-card" style="margin:0;">Kies eerst wie je bent om meldingen aan te zetten.' +
          '<button type="button" class="btn btn-primary btn-full" id="btn-push-pick-name" style="margin-top:10px;">Kies mijn naam</button></div>';
        document.getElementById('btn-push-pick-name').addEventListener('click', SD.huistaken.openIdentityModal);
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

        document.getElementById('btn-push-test').addEventListener('click', function () {
          var btn = document.getElementById('btn-push-test');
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

        document.getElementById('btn-push-disable').addEventListener('click', function () {
          var endpoint = sub.endpoint;
          sub.unsubscribe().then(function () {
            return SD.api.deletePushSubscription(endpoint);
          }).then(function () {
            SD.utils.showToast('Meldingen uitgezet op dit toestel.', 'info');
            renderSettingsView(root, state, selectedHgId);
          }).catch(function (err) {
            SD.utils.showToast(err.message || 'Uitzetten mislukt.', 'error');
          });
        });
      } else {
        statusBox.innerHTML =
          '<p style="margin:0 0 12px 0;">Meldingen staan nog uit voor <strong>' + SD.utils.escapeHtml(selectedHg.naam) + '</strong> op dit toestel.</p>' +
          '<button type="button" class="btn btn-primary btn-lg btn-full" id="btn-push-enable">Meldingen aanzetten</button>';

        document.getElementById('btn-push-enable').addEventListener('click', function () {
          var btn = document.getElementById('btn-push-enable');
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
              renderSettingsView(root, state, selectedHgId);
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
    renderSettingsView: renderSettingsView
  };

  global.SD = SD;
})(window);
