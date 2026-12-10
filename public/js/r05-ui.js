/* ============================================================================
   Huize Simba — Ronde 05 UI-module (Meldingenlijst + Belletje)
   - Belletje in mobiele bovenbalk met ongelezen teller (nooit op iPad/MacBook)
   - Alleen zichtbaar voor ingelogde actieve huisgenoot op mobiel
   - Meldingenlijst met laatste 30 meldingen + directe navigatie bij tik
   ============================================================================ */

(function (global) {
  'use strict';

  var SD = global.SD || {};

  var meldingenState = {
    loaded: false,
    actief: false,
    items: [],
    ongelezen_aantal: 0
  };
  var loadingPromise = null;
  var activeListContext = null; // { container, onBack }

  function isEligibleForMeldingen() {
    var mode = SD.settings && SD.settings.getDeviceMode ? SD.settings.getDeviceMode() : 'mobiel';
    var auth = SD.settings && SD.settings.getAuthState ? SD.settings.getAuthState() : {};
    return mode === 'mobiel' && !!auth.huisgenootId;
  }

  function resetState() {
    meldingenState = {
      loaded: true,
      actief: false,
      items: [],
      ongelezen_aantal: 0
    };
    updateBellBadge();
  }

  function updateBellBadge() {
    var btn = document.getElementById('phone-bell-btn');
    var badge = document.getElementById('phone-bell-badge');
    if (!btn || !badge) return;

    var eligible = isEligibleForMeldingen();
    var isInactive = meldingenState.loaded && meldingenState.actief === false;

    if (!eligible || isInactive) {
      btn.classList.add('hidden');
      badge.classList.add('hidden');
      badge.textContent = '';
      btn.setAttribute('aria-label', 'Meldingen');
      return;
    }

    btn.classList.remove('hidden');
    var unread = meldingenState.ongelezen_aantal || 0;
    if (unread > 0) {
      badge.textContent = unread > 99 ? '99+' : String(unread);
      badge.classList.remove('hidden');
      btn.setAttribute('aria-label', 'Meldingen (' + unread + ' ongelezen)');
    } else {
      badge.textContent = '';
      badge.classList.add('hidden');
      btn.setAttribute('aria-label', 'Meldingen');
    }

    if (SD.app && SD.app.isPhoneMeldingenOpen) {
      btn.classList.toggle('is-active', !!SD.app.isPhoneMeldingenOpen());
    }
  }

  function applyLoadedData(data) {
    if (!data || data.actief === false) {
      meldingenState = {
        loaded: true,
        actief: false,
        items: [],
        ongelezen_aantal: 0
      };
    } else {
      var sorted = SD.r05Logica
        ? SD.r05Logica.sortAndLimitNotifications(data.items || [], 30)
        : (data.items || []).slice(0, 30);
      var unread = SD.r05Logica
        ? SD.r05Logica.countUnreadNotifications(sorted)
        : sorted.filter(function (it) { return it && !it.gelezen_op; }).length;
      meldingenState = {
        loaded: true,
        actief: true,
        items: sorted,
        ongelezen_aantal: unread
      };
    }
    updateBellBadge();

    if (
      activeListContext &&
      activeListContext.container &&
      SD.app &&
      SD.app.isPhoneMeldingenOpen &&
      SD.app.isPhoneMeldingenOpen()
    ) {
      renderMobileMeldingenView(activeListContext.container, activeListContext.onBack);
    }
  }

  function loadMeldingen(force) {
    if (!isEligibleForMeldingen()) {
      resetState();
      return Promise.resolve(meldingenState);
    }
    if (loadingPromise && !force) return loadingPromise;
    if (!SD.api || !SD.api.fetchMijnMeldingen) {
      return Promise.resolve(meldingenState);
    }

    loadingPromise = SD.api
      .fetchMijnMeldingen(30)
      .then(function (data) {
        loadingPromise = null;
        applyLoadedData(data);
        return meldingenState;
      })
      .catch(function () {
        loadingPromise = null;
        updateBellBadge();
        return meldingenState;
      });

    return loadingPromise;
  }

  function markLocalItemRead(bron, id) {
    var nowIso = new Date().toISOString();
    var changed = false;
    for (var i = 0; i < meldingenState.items.length; i++) {
      var it = meldingenState.items[i];
      if (it && it.id === id && it.bron === bron && !it.gelezen_op) {
        it.gelezen_op = nowIso;
        changed = true;
      }
    }
    if (changed) {
      meldingenState.ongelezen_aantal = SD.r05Logica
        ? SD.r05Logica.countUnreadNotifications(meldingenState.items)
        : meldingenState.items.filter(function (x) { return x && !x.gelezen_op; }).length;
      updateBellBadge();
    }
  }

  function renderMobileMeldingenView(container, onBack) {
    if (!container) return;
    activeListContext = { container: container, onBack: onBack };

    if (!isEligibleForMeldingen() || (meldingenState.loaded && meldingenState.actief === false)) {
      if (typeof onBack === 'function') onBack();
      return;
    }

    if (!meldingenState.loaded) {
      container.innerHTML =
        '<div class="r05-notif-shell">' +
          '<div class="r04-subview-header">' +
            '<button type="button" class="btn btn-sm" id="r05-notif-back">&larr; Terug</button>' +
            '<h1 class="r04-subview-title">Meldingen</h1>' +
          '</div>' +
          '<div class="loading-box">Meldingen ophalen…</div>' +
        '</div>';
      var backEarly = container.querySelector('#r05-notif-back');
      if (backEarly && typeof onBack === 'function') {
        backEarly.addEventListener('click', onBack);
      }
      loadMeldingen(false);
      return;
    }

    var esc = SD.utils.escapeHtml;
    var items = meldingenState.items || [];
    var unread = meldingenState.ongelezen_aantal || 0;

    var listHtml = items.length
      ? items.map(function (it) {
          var isUnread = !it.gelezen_op;
          var catLabel = SD.r05Logica ? SD.r05Logica.getNotificationCategoryLabel(it.soort) : 'Melding';
          var timeLabel = SD.r05Logica ? SD.r05Logica.formatRelativeOrDutchTime(it.created_at) : '';
          var target = SD.r05Logica ? SD.r05Logica.getNotificationTarget(it) : { label: 'Openen' };
          return (
            '<button type="button" class="r05-notif-item' + (isUnread ? ' is-unread' : '') + '"' +
              ' data-notif-id="' + esc(it.id) + '" data-notif-bron="' + esc(it.bron || 'taak') + '">' +
              '<div class="r05-notif-body">' +
                '<div class="r05-notif-meta-row">' +
                  (isUnread ? '<span class="r05-notif-dot" aria-label="Ongelezen"></span>' : '') +
                  '<span class="tag ' + (isUnread ? 'tag-orange' : 'tag-muted') + '">' + esc(catLabel) + '</span>' +
                  '<span class="r05-notif-time">' + esc(timeLabel) + '</span>' +
                '</div>' +
                '<div class="r05-notif-title">' + esc(it.titel || 'Melding') + '</div>' +
                (it.bericht ? '<div class="r05-notif-text">' + esc(it.bericht) + '</div>' : '') +
                '<div class="r05-notif-target">Open ' + esc(target.label) + '</div>' +
              '</div>' +
              '<span class="r05-notif-chevron" aria-hidden="true">' + SD.utils.ICONS.chevronRight + '</span>' +
            '</button>'
          );
        }).join('')
      : '<div class="section-card"><p class="form-help" style="margin:0;">Nog geen meldingen voor jou. Nieuwe meldingen voor huistaken, verjaardagen, samen eten en agenda verschijnen hier vanzelf.</p></div>';

    container.innerHTML =
      '<div class="r05-notif-shell">' +
        '<div class="r04-subview-header">' +
          '<button type="button" class="btn btn-sm" id="r05-notif-back">&larr; Terug</button>' +
          '<h1 class="r04-subview-title">Meldingen</h1>' +
          (unread > 0
            ? '<button type="button" class="btn btn-sm" id="r05-notif-mark-all">Alles gelezen</button>'
            : '') +
        '</div>' +
        '<p class="form-help" style="margin:0 0 10px 0;">De laatste 30 meldingen die voor jou bedoeld waren, ook als je telefoon even uit stond of geen bereik had.</p>' +
        '<div class="r05-notif-list">' + listHtml + '</div>' +
      '</div>';

    var backBtn = container.querySelector('#r05-notif-back');
    if (backBtn && typeof onBack === 'function') {
      backBtn.addEventListener('click', onBack);
    }

    var markAllBtn = container.querySelector('#r05-notif-mark-all');
    if (markAllBtn) {
      markAllBtn.addEventListener('click', function () {
        var nowIso = new Date().toISOString();
        meldingenState.items.forEach(function (it) {
          if (it && !it.gelezen_op) it.gelezen_op = nowIso;
        });
        meldingenState.ongelezen_aantal = 0;
        updateBellBadge();
        renderMobileMeldingenView(container, onBack);

        if (SD.app && SD.app.isOnline && SD.app.isOnline() && SD.api && SD.api.markAlleMeldingenGelezen) {
          SD.api.markAlleMeldingenGelezen()
            .then(function () {
              SD.utils.showToast('Alle meldingen gemarkeerd als gelezen.', 'success');
            })
            .catch(function () {});
        } else {
          SD.utils.showToast('Alle meldingen gemarkeerd als gelezen.', 'success');
        }
      });
    }

    container.querySelectorAll('.r05-notif-item').forEach(function (rowBtn) {
      rowBtn.addEventListener('click', function () {
        var id = rowBtn.getAttribute('data-notif-id');
        var bron = rowBtn.getAttribute('data-notif-bron') || 'taak';
        var found = meldingenState.items.find(function (it) {
          return it && it.id === id && it.bron === bron;
        });
        if (!found) return;

        if (!found.gelezen_op) {
          markLocalItemRead(bron, id);
          if (SD.app && SD.app.isOnline && SD.app.isOnline() && SD.api && SD.api.markMeldingGelezen) {
            SD.api.markMeldingGelezen(bron, id).catch(function () {});
          }
        }

        var target = SD.r05Logica
          ? SD.r05Logica.getNotificationTarget(found)
          : { view: 'vandaag', subtab: null };
        if (SD.app && SD.app.setPhoneView) {
          SD.app.setPhoneView(target.view, target.subtab ? { subtab: target.subtab } : {});
        }
      });
    });
  }

  SD.r05 = {
    getState: function () { return meldingenState; },
    loadMeldingen: loadMeldingen,
    updateBellBadge: updateBellBadge,
    renderMobileMeldingenView: renderMobileMeldingenView,
    resetState: resetState
  };

  global.SD = SD;
})(window);
