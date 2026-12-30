/* ============================================================================
   Huize Simba — Ronde 05/06 UI-module (Meldingenpaneel + Belletje-teller)
   - Belletje in de kop van Vandaag (nooit op iPad of MacBook)
   - Laatste 30 meldingen in het unified bottom sheet (ds-ui.js)
   - Tik markeert gelezen en opent het bijbehorende scherm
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

  function esc(str) {
    return (SD.utils && SD.utils.escapeHtml) ? SD.utils.escapeHtml(str) : String(str || '');
  }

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

  function iconForSoort(soort) {
    var s = String(soort || '');
    if (s === 'eetpoll_nieuw') return ['cooking-pot', 'b'];
    if (s === 'verjaardag') return ['cake', 'c'];
    if (s === 'maandag' || s === 'dinsdag_herinnering' || s === 'vrijdag_vuilnis' || s === 'zaterdag_vuilnis' || s === 'afgevinkt_checker') {
      return ['broom', 'a'];
    }
    if (s.indexOf('ruil') !== -1) return ['arrows-left-right', 'a'];
    if (s.indexOf('prikker') !== -1) return ['calendar-dots', 'b'];
    if (s.indexOf('activiteit') !== -1) return ['confetti', 'b'];
    return ['bell-f', ''];
  }

  function updateBellBadge() {
    var btn = document.getElementById('phone-bell-btn');
    var badge = document.getElementById('phone-bell-badge');
    if (!btn) return;

    var eligible = isEligibleForMeldingen();
    var isInactive = meldingenState.loaded && meldingenState.actief === false;

    if (!eligible || isInactive) {
      btn.classList.add('hidden');
      if (badge) { badge.classList.add('hidden'); badge.textContent = ''; }
      return;
    }

    btn.classList.remove('hidden');
    var unread = meldingenState.ongelezen_aantal || 0;
    if (badge) {
      if (unread > 0) {
        badge.textContent = unread > 99 ? '99+' : String(unread);
        badge.classList.remove('hidden');
      } else {
        badge.textContent = '';
        badge.classList.add('hidden');
      }
    }
    btn.setAttribute('aria-label', unread > 0 ? ('Meldingen, ' + unread + ' nieuw') : 'Meldingen');
  }

  function applyLoadedData(data) {
    if (!data || data.actief === false) {
      meldingenState = { loaded: true, actief: false, items: [], ongelezen_aantal: 0 };
    } else {
      var sorted = SD.r05Logica
        ? SD.r05Logica.sortAndLimitNotifications(data.items || [], 30)
        : (data.items || []).slice(0, 30);
      var unread = SD.r05Logica
        ? SD.r05Logica.countUnreadNotifications(sorted)
        : sorted.filter(function (it) { return it && !it.gelezen_op; }).length;
      meldingenState = { loaded: true, actief: true, items: sorted, ongelezen_aantal: unread };
    }
    updateBellBadge();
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

  function buildPanelHtml() {
    var items = meldingenState.items || [];
    var unread = meldingenState.ongelezen_aantal || 0;
    if (!meldingenState.loaded) {
      return '<div class="ds-skel" style="height:68px;margin-top:8px"></div><div class="ds-skel" style="height:68px;margin-top:10px"></div>';
    }
    if (!items.length) {
      return SD.dsUi.renderEmptyState('bell-f', 'Nog geen meldingen', 'Hier zie je alles terug wat je gemist hebt.');
    }
    var rows = items.map(function (it) {
      var isUnread = !it.gelezen_op;
      var pair = iconForSoort(it.soort);
      var timeLabel = SD.r05Logica ? SD.r05Logica.formatRelativeOrDutchTime(it.created_at) : '';
      return (
        '<button type="button" class="ds-row" data-notif-id="' + esc(it.id) + '" data-notif-bron="' + esc(it.bron || 'taak') + '">' +
          SD.dsIcons.tile(pair[0], pair[1]) +
          '<span class="grow">' +
            '<span class="ds-item lijn">' + esc(it.titel || 'Melding') + '</span>' +
            '<span class="ds-sub">' + esc(timeLabel) + '</span>' +
          '</span>' +
          (isUnread ? '<span class="stip" role="img" aria-label="Nieuw"></span>' : '') +
          SD.dsIcons.icon('caret-right') +
        '</button>'
      );
    }).join('');
    return (
      (unread > 0
        ? '<button type="button" class="ds-btn calm wide" id="r05-notif-mark-all" style="margin:6px 0 8px">Alles gelezen</button>'
        : '') +
      '<div>' + rows + '</div>'
    );
  }

  function bindPanelEvents(body) {
    if (!body) return;
    var markAllBtn = body.querySelector('#r05-notif-mark-all');
    if (markAllBtn) {
      markAllBtn.addEventListener('click', function () {
        var nowIso = new Date().toISOString();
        meldingenState.items.forEach(function (it) {
          if (it && !it.gelezen_op) it.gelezen_op = nowIso;
        });
        meldingenState.ongelezen_aantal = 0;
        updateBellBadge();
        SD.dsUi.updatePanelContent(buildPanelHtml(), bindPanelEvents);
        if (SD.app && SD.app.isOnline && SD.app.isOnline() && SD.api && SD.api.markAlleMeldingenGelezen) {
          SD.api.markAlleMeldingenGelezen().catch(function () {});
        }
      });
    }

    body.querySelectorAll('[data-notif-id]').forEach(function (rowBtn) {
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
        SD.dsUi.closePanel();
        if (SD.app && SD.app.setPhoneView) {
          SD.app.setPhoneView(target.view, target.subtab ? { subtab: target.subtab } : {});
        }
      });
    });
  }

  function openMeldingenPanel() {
    if (!isEligibleForMeldingen()) return;
    if (meldingenState.loaded && meldingenState.actief === false) return;
    SD.dsUi.openPanel({
      title: 'Meldingen',
      html: buildPanelHtml(),
      onRender: bindPanelEvents
    });
    if (!meldingenState.loaded) {
      loadMeldingen(true).then(function () {
        if (SD.dsUi.isPanelOpen()) {
          SD.dsUi.updatePanelContent(buildPanelHtml(), bindPanelEvents);
        }
      });
    }
  }

  function renderMobileMeldingenView() {
    openMeldingenPanel();
  }

  function getUnreadCount() {
    if (!isEligibleForMeldingen()) return 0;
    if (meldingenState.loaded && meldingenState.actief === false) return 0;
    return meldingenState.ongelezen_aantal || 0;
  }

  SD.r05 = {
    getState: function () { return meldingenState; },
    getUnreadCount: getUnreadCount,
    loadMeldingen: loadMeldingen,
    updateBellBadge: updateBellBadge,
    openMeldingenPanel: openMeldingenPanel,
    renderMobileMeldingenView: renderMobileMeldingenView,
    resetState: resetState
  };

  global.SD = SD;
})(window);
