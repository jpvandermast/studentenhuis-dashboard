(function (global) {
  'use strict';

  var SD = global.SD || {};

  var selectedProductId = null;
  var productResetTimer = null;
  var productResetStartMs = 0;
  var lastTapByPerson = {};
  var isOnline = navigator.onLine !== false;
  var realtimeDebounceTimer = null;
  var undoInProgress = false;
  var lastRenderedMonthKey = null;

  function getDefaultProduct(producten) {
    if (!producten || !producten.length) return null;
    for (var i = 0; i < producten.length; i++) {
      if (producten[i].is_standaard) return producten[i];
    }
    return producten[0];
  }

  function getProductById(producten, id) {
    if (!producten) return null;
    for (var i = 0; i < producten.length; i++) {
      if (producten[i].id === id) return producten[i];
    }
    return null;
  }

  function ensureSelectedProduct(state) {
    var producten = (state && state.producten) || [];
    if (!producten.length) {
      selectedProductId = null;
      return null;
    }
    var current = getProductById(producten, selectedProductId);
    if (!current) {
      var def = getDefaultProduct(producten);
      selectedProductId = def ? def.id : producten[0].id;
      return getProductById(producten, selectedProductId);
    }
    return current;
  }

  function clearProductResetTimer() {
    if (productResetTimer) {
      clearTimeout(productResetTimer);
      productResetTimer = null;
    }
    productResetStartMs = 0;
  }

  function scheduleProductResetIfNonDefault(state) {
    clearProductResetTimer();
    var producten = (state && state.producten) || [];
    var def = getDefaultProduct(producten);
    if (!def || !selectedProductId || selectedProductId === def.id) {
      return;
    }
    productResetStartMs = Date.now();
    productResetTimer = setTimeout(function () {
      var eff = SD.offline.getEffectiveState();
      var d = getDefaultProduct(eff ? eff.producten : []);
      if (d) {
        selectedProductId = d.id;
        clearProductResetTimer();
        renderAll();
      }
    }, SD.CONFIG.PRODUCT_RESET_MS);
  }

  function selectProduct(productId) {
    var state = SD.offline.getEffectiveState();
    if (!state) return;
    selectedProductId = productId;
    scheduleProductResetIfNonDefault(state);
    renderProductBar(state);
    renderUndoBar(state);
  }

  // --- Rendering ---

  function renderConnectionStatus() {
    var banner = document.getElementById('offline-banner');
    var bannerText = document.getElementById('offline-banner-text');
    var pill = document.getElementById('connection-pill');
    var pillText = document.getElementById('connection-pill-text');

    var pendingTurven = SD.offline.getPendingTurfCount();
    var pendingTotal = SD.offline.getPendingTotalCount();
    var syncing = SD.offline.isCurrentlySyncing();

    if (!isOnline) {
      pill.className = 'status-badge is-offline';
      pillText.textContent = 'Offline';
      banner.className = 'offline-banner';
      if (pendingTurven > 0) {
        bannerText.textContent = 'Offline — geen wifi · ' + pendingTurven + ' ' +
          (pendingTurven === 1 ? 'turf wacht' : 'turven wachten') + ' op verzending';
      } else if (pendingTotal > 0) {
        bannerText.textContent = 'Offline — geen wifi · ' + pendingTotal + ' wachtende ' +
          (pendingTotal === 1 ? 'actie' : 'acties');
      } else {
        bannerText.textContent = 'Offline — geen wifi · turven worden lokaal bewaard en later verstuurd';
      }
    } else if (syncing && pendingTotal > 0) {
      pill.className = 'status-badge';
      pillText.textContent = 'Versturen…';
      banner.className = 'offline-banner is-syncing';
      bannerText.textContent = 'Verbinding hersteld — ' + pendingTotal + ' wachtende ' +
        (pendingTotal === 1 ? 'actie wordt' : 'acties worden') + ' verstuurd…';
    } else if (pendingTotal > 0) {
      pill.className = 'status-badge';
      pillText.textContent = pendingTotal + ' wachtend';
      banner.className = 'offline-banner is-syncing';
      bannerText.textContent = pendingTotal + ' ' +
        (pendingTotal === 1 ? 'actie wacht' : 'acties wachten') + ' op verzending…';
    } else {
      pill.className = 'status-badge hidden';
      pillText.textContent = '';
      banner.className = 'offline-banner hidden';
    }
  }

  function renderProductBar(state) {
    var bar = document.getElementById('product-bar');
    if (!bar) return;
    var producten = (state && state.producten) || [];
    if (!producten.length) {
      bar.innerHTML = '<div style="color:var(--text-muted);font-size:15px;">Geen actieve producten.</div>';
      return;
    }

    var active = ensureSelectedProduct(state);
    var def = getDefaultProduct(producten);
    var html = '';

    for (var i = 0; i < producten.length; i++) {
      var p = producten[i];
      var isAct = active && p.id === active.id;
      var showReset = isAct && def && p.id !== def.id && productResetStartMs > 0;
      var elapsed = showReset ? Math.max(0, Date.now() - productResetStartMs) : 0;
      var remMs = Math.max(0, SD.CONFIG.PRODUCT_RESET_MS - elapsed);

      html +=
        '<button type="button" class="product-pill' + (isAct ? ' is-active' : '') + '"' +
        ' data-product-id="' + SD.utils.escapeHtml(p.id) + '"' +
        ' role="radio" aria-checked="' + (isAct ? 'true' : 'false') + '">' +
        '<span>' + SD.utils.escapeHtml(p.naam) + '</span>' +
        '<span class="product-pill-price tabular">' + SD.utils.escapeHtml(SD.utils.formatEuro(p.prijs_centen)) + '</span>' +
        (showReset
          ? '<span class="product-reset-bar" style="animation: sd-shrink ' + remMs + 'ms linear forwards;"></span>'
          : '') +
        '</button>';
    }

    bar.innerHTML = html;
  }

  function renderUndoBar(state) {
    var bar = document.getElementById('undo-bar');
    var info = document.getElementById('undo-info');
    var btn = document.getElementById('btn-undo');
    if (!bar || !info || !btn) return;

    var latest = state ? state.laatste_turf : null;
    if (latest && latest.seconden_over > 0) {
      bar.className = 'undo-bar has-undo';
      info.innerHTML =
        'Laatste turf: <strong>' + SD.utils.escapeHtml(latest.huisgenoot_naam) + '</strong> · ' +
        SD.utils.escapeHtml(latest.product_naam) + ' (' + SD.utils.escapeHtml(SD.utils.formatEuro(latest.prijs_centen)) + ') ' +
        '<span class="undo-timer tabular" id="undo-countdown">· nog ' + SD.utils.formatCountdown(latest.seconden_over) + '</span>';
      btn.className = 'btn-undo';
      btn.disabled = undoInProgress;
    } else {
      bar.className = 'undo-bar';
      var activeProd = ensureSelectedProduct(state);
      var prodName = activeProd ? activeProd.naam : 'een drankje';
      info.innerHTML = 'Tik op een naam om direct <strong>+1 ' + SD.utils.escapeHtml(prodName) + '</strong> te turven';
      btn.className = 'btn-undo hidden';
    }
  }

  function renderTurfGrid(state) {
    var grid = document.getElementById('turf-grid');
    if (!grid) return;

    var huisgenoten = (state && state.huisgenoten) || [];
    if (!huisgenoten.length) {
      grid.innerHTML = '<div class="loading-box">Geen huisgenoten gevonden. Voeg huisgenoten toe via Admin.</div>';
      return;
    }

    var tellingenMap = {};
    var tellingen = (state && state.tellingen) || [];
    for (var t = 0; t < tellingen.length; t++) {
      tellingenMap[tellingen[t].huisgenoot_id] = tellingen[t];
    }

    var html = '';
    for (var i = 0; i < huisgenoten.length; i++) {
      var h = huisgenoten[i];
      var stats = tellingenMap[h.id] || { totaal_aantal: 0, totaal_centen: 0, per_product: [] };
      var displayColor = SD.utils.safeTileColor(h.kleur);
      var breakdown = '';
      if (stats.per_product && stats.per_product.length > 0) {
        var parts = [];
        for (var j = 0; j < stats.per_product.length; j++) {
          parts.push(stats.per_product[j].aantal + '× ' + stats.per_product[j].product_naam);
        }
        breakdown = parts.join(' · ');
      } else {
        breakdown = 'Nog niets deze maand';
      }

      html +=
        '<button type="button" class="turf-tile" data-huisgenoot-id="' + SD.utils.escapeHtml(h.id) + '">' +
          '<span class="turf-tile-stripe" style="background-color:' + SD.utils.escapeHtml(displayColor) + ';"></span>' +
          '<div class="turf-tile-top">' +
            '<span class="turf-tile-name">' + SD.utils.escapeHtml(h.naam) + '</span>' +
            '<span class="turf-tile-plus">+1</span>' +
          '</div>' +
          '<div class="turf-tile-stats">' +
            '<span class="turf-tile-count tabular">' + stats.totaal_aantal + '</span>' +
            '<span class="turf-tile-euro tabular">' + SD.utils.escapeHtml(SD.utils.formatEuro(stats.totaal_centen)) + '</span>' +
          '</div>' +
          '<div class="turf-tile-breakdown">' + SD.utils.escapeHtml(breakdown) + '</div>' +
        '</button>';
    }

    // 12e tegel: Maandtotaal van het hele huis
    var maand = (state && state.huidige_maand) || {};
    var maandNaam = SD.utils.capitalize(maand.maand_naam || SD.utils.getAmsterdamParts().monthName);
    var totaal = (state && state.maandtotaal) || { totaal_aantal: 0, totaal_centen: 0 };

    html +=
      '<button type="button" class="total-tile" id="btn-total-tile">' +
        '<div>' +
          '<div class="total-tile-label">Maandtotaal</div>' +
          '<div class="total-tile-month">' + SD.utils.escapeHtml(maandNaam + ' ' + (maand.jaar || '')) + '</div>' +
        '</div>' +
        '<div class="total-tile-euro tabular">' + SD.utils.escapeHtml(SD.utils.formatEuro(totaal.totaal_centen)) + '</div>' +
        '<div class="total-tile-sub">' +
          '<span class="tabular">' + totaal.totaal_aantal + ' ' + (totaal.totaal_aantal === 1 ? 'drankje' : 'drankjes') + '</span>' +
          '<span class="total-tile-link">Jaaroverzicht &rarr;</span>' +
        '</div>' +
      '</button>';

    grid.innerHTML = html;
  }

  function renderAll() {
    renderConnectionStatus();
    var state = SD.offline.getEffectiveState();
    if (!state) return;

    ensureSelectedProduct(state);
    renderProductBar(state);
    renderUndoBar(state);
    renderTurfGrid(state);

    if (SD.voorraad && SD.voorraad.renderWidget) {
      SD.voorraad.renderWidget(state);
    }
  }

  // --- Tik-animatie zonder geluid ---

  function triggerTileAnimation(huisgenootId, productNaam, isNonDefault) {
    var tile = document.querySelector('.turf-tile[data-huisgenoot-id="' + huisgenootId + '"]');
    if (!tile) return;

    tile.classList.remove('is-flashing');
    // Forceer reflow zodat herhaald snel tikken elke keer opnieuw animeert
    void tile.offsetWidth;
    tile.classList.add('is-flashing');

    var badge = document.createElement('span');
    badge.className = 'float-plus-one';
    badge.textContent = isNonDefault ? '+1 ' + productNaam : '+1';
    tile.appendChild(badge);

    setTimeout(function () {
      if (badge.parentNode) badge.parentNode.removeChild(badge);
    }, 680);

    setTimeout(function () {
      tile.classList.remove('is-flashing');
    }, 360);
  }

  // --- Turven & Ongedaan maken ---

  function handleTurfTap(huisgenootId) {
    var now = Date.now();
    if (lastTapByPerson[huisgenootId] && (now - lastTapByPerson[huisgenootId]) < SD.CONFIG.TAP_DEBOUNCE_MS) {
      return;
    }
    lastTapByPerson[huisgenootId] = now;

    var state = SD.offline.getEffectiveState();
    if (!state) return;

    var product = ensureSelectedProduct(state);
    if (!product) {
      SD.utils.showToast('Kies eerst een product.', 'error');
      return;
    }

    var huisgenoot = null;
    for (var i = 0; i < state.huisgenoten.length; i++) {
      if (state.huisgenoten[i].id === huisgenootId) {
        huisgenoot = state.huisgenoten[i];
        break;
      }
    }
    if (!huisgenoot) return;

    var def = getDefaultProduct(state.producten);
    var isNonDefault = !!(def && product.id !== def.id);
    if (isNonDefault) {
      // Verleng de 12-seconden-timer zodat je rustig meerdere drankjes kunt turven
      scheduleProductResetIfNonDefault(state);
    }

    var item = {
      type: 'turf',
      client_id: SD.utils.generateUuid(),
      huisgenoot_id: huisgenoot.id,
      huisgenoot_naam: huisgenoot.naam,
      product_id: product.id,
      product_naam: product.naam,
      prijs_centen: product.prijs_centen,
      created_at: new Date().toISOString()
    };

    if (!isOnline) {
      SD.offline.enqueuePending(item);
      renderAll();
      triggerTileAnimation(huisgenoot.id, product.naam, isNonDefault);
      return;
    }

    // Optimistisch direct tonen + animeren
    SD.offline.addInFlight(item);
    renderAll();
    triggerTileAnimation(huisgenoot.id, product.naam, isNonDefault);

    SD.api
      .addTurf(item.huisgenoot_id, item.product_id, item.client_id, item.created_at, 'tablet')
      .then(function () {
        SD.offline.removeInFlight(item.client_id);
        return refreshState(true);
      })
      .catch(function (err) {
        SD.offline.removeInFlight(item.client_id);
        if (SD.utils.isNetworkError(err)) {
          isOnline = false;
          SD.offline.enqueuePending(item);
          renderAll();
        } else {
          renderAll();
          SD.utils.showToast(err.message || 'Turven mislukt.', 'error');
        }
      });
  }

  function handleUndo() {
    if (undoInProgress) return;
    var state = SD.offline.getEffectiveState();
    var latest = state ? state.laatste_turf : null;
    if (!latest) return;

    // Lokaal in wachtrij? Dan direct uit wachtrij halen (werkt ook offline!)
    if (latest.is_local && latest.client_id) {
      var removed = SD.offline.removePendingByClientId(latest.client_id);
      if (removed) {
        renderAll();
        SD.utils.showToast('Ongedaan gemaakt: ' + latest.huisgenoot_naam + ' (' + latest.product_naam + ')', 'info');
        return;
      }
    }

    if (!isOnline) {
      SD.utils.showToast('Ongedaan maken van eerdere online turven werkt weer zodra er wifi is.', 'error');
      return;
    }

    undoInProgress = true;
    renderUndoBar(state);

    SD.api
      .undoLastTurf(latest.id)
      .then(function (res) {
        undoInProgress = false;
        SD.utils.showToast(
          'Ongedaan gemaakt: ' + res.huisgenoot_naam + ' (' + res.product_naam + ')',
          'info'
        );
        return refreshState(true);
      })
      .catch(function (err) {
        undoInProgress = false;
        if (SD.utils.isNetworkError(err)) {
          isOnline = false;
          renderConnectionStatus();
          SD.utils.showToast('Geen verbinding om ongedaan te maken.', 'error');
        } else {
          SD.utils.showToast(err.message || 'Ongedaan maken mislukt.', 'error');
          refreshState(true);
        }
      });
  }

  // --- Synchronisatie & verversing ---

  function flushOfflineQueue() {
    if (!isOnline || SD.offline.isCurrentlySyncing()) {
      return Promise.resolve();
    }
    var queue = SD.offline.getPendingQueue();
    if (!queue.length) {
      return Promise.resolve();
    }

    SD.offline.setSyncing(true);
    renderConnectionStatus();

    var sentCount = 0;

    function next(index) {
      if (index >= queue.length) {
        SD.offline.setSyncing(false);
        renderConnectionStatus();
        if (sentCount > 0) {
          SD.utils.showToast(
            sentCount + ' offline ' + (sentCount === 1 ? 'actie verstuurd' : 'acties verstuurd'),
            'success'
          );
        }
        return refreshState(true);
      }

      var item = queue[index];
      var promise;
      if (item.type === 'turf') {
        promise = SD.api.addTurf(
          item.huisgenoot_id,
          item.product_id,
          item.client_id,
          item.created_at,
          'offline'
        );
      } else if (item.type === 'voorraad') {
        promise = SD.api.addVoorraad(item.product_id, item.aantal, item.notitie);
      } else {
        SD.offline.removePendingByClientId(item.client_id);
        return next(index + 1);
      }

      return promise
        .then(function () {
          SD.offline.removePendingByClientId(item.client_id);
          sentCount++;
          renderConnectionStatus();
          return next(index + 1);
        })
        .catch(function (err) {
          if (SD.utils.isNetworkError(err)) {
            isOnline = false;
            SD.offline.setSyncing(false);
            renderConnectionStatus();
            return;
          }
          // Ongeldig item (bijv. product intussen gedeactiveerd) overslaan zodat wachtrij niet blokkeert
          SD.offline.removePendingByClientId(item.client_id);
          return next(index + 1);
        });
    }

    return next(0);
  }

  function refreshState(silent) {
    return SD.api
      .fetchDashboardState()
      .then(function (data) {
        isOnline = true;
        SD.offline.setServerState(data);
        if (data && data.huidige_maand) {
          lastRenderedMonthKey = data.huidige_maand.maand_sleutel;
        }
        renderAll();
        if (SD.offline.getPendingTotalCount() > 0 && !SD.offline.isCurrentlySyncing()) {
          flushOfflineQueue();
        }
      })
      .catch(function (err) {
        if (SD.utils.isNetworkError(err)) {
          isOnline = false;
          renderAll();
        } else if (!silent) {
          var grid = document.getElementById('turf-grid');
          if (grid && !SD.offline.getEffectiveState()) {
            grid.innerHTML =
              '<div class="loading-box">Kan geen verbinding maken met de database.<br><small>' +
              SD.utils.escapeHtml(err.message || '') + '</small></div>';
          }
        }
      });
  }

  function scheduleRealtimeRefresh() {
    if (realtimeDebounceTimer) clearTimeout(realtimeDebounceTimer);
    realtimeDebounceTimer = setTimeout(function () {
      refreshState(true);
    }, 350);
  }

  // --- Modal helper gedeeld door voorraad, jaaroverzicht en admin ---

  function openModal(html, sizeClass) {
    var root = document.getElementById('modal-root');
    if (!root) return;
    root.innerHTML = '<div class="modal-dialog ' + (sizeClass || '') + '">' + html + '</div>';
    root.classList.remove('hidden');
  }

  function closeModal() {
    var root = document.getElementById('modal-root');
    if (!root) return;
    root.classList.add('hidden');
    root.innerHTML = '';
  }

  // --- Basis klok-update (wordt in stap 5 uitgebreid met Wake Lock & PWA) ---

  function updateClockTick() {
    var parts = SD.utils.getAmsterdamParts();
    if (SD.clockWakeLock && SD.clockWakeLock.renderClock) {
      SD.clockWakeLock.renderClock();
    } else {
      var timeEl = document.getElementById('clock-time');
      var dateEl = document.getElementById('clock-date');
      var monthEl = document.getElementById('clock-month');
      if (timeEl) timeEl.textContent = parts.hour + ':' + parts.minute;
      if (dateEl) dateEl.textContent = SD.utils.capitalize(parts.weekdayName) + ' ' + parts.day + ' ' + parts.monthName;
      if (monthEl) monthEl.textContent = SD.utils.capitalize(parts.monthName) + ' ' + parts.year;
    }

    // Automatische maandwissel om 00:00 Nederlandse tijd
    if (lastRenderedMonthKey && parts.monthKey !== lastRenderedMonthKey) {
      lastRenderedMonthKey = parts.monthKey;
      refreshState(true);
    }

    // Countdown in de ongedaan-maken-balk elke seconde bijwerken
    var state = SD.offline.getEffectiveState();
    if (state) {
      renderUndoBar(state);
    }
  }

  // Injecteer keyframe voor product-reset voortgangsbalk
  function injectDynamicKeyframes() {
    var style = document.createElement('style');
    style.textContent = '@keyframes sd-shrink { from { transform: scaleX(1); } to { transform: scaleX(0); } }';
    document.head.appendChild(style);
  }

  // --- Initialisatie ---

  function init() {
    injectDynamicKeyframes();

    // Event delegation voor productkiezer
    var productBar = document.getElementById('product-bar');
    if (productBar) {
      productBar.addEventListener('click', function (e) {
        var btn = e.target.closest('.product-pill');
        if (!btn) return;
        var pid = btn.getAttribute('data-product-id');
        if (pid) selectProduct(pid);
      });
    }

    // Event delegation voor tegelraster
    var turfGrid = document.getElementById('turf-grid');
    if (turfGrid) {
      turfGrid.addEventListener('click', function (e) {
        var totalBtn = e.target.closest('#btn-total-tile');
        if (totalBtn && SD.jaaroverzicht && SD.jaaroverzicht.open) {
          SD.jaaroverzicht.open();
          return;
        }
        var tile = e.target.closest('.turf-tile');
        if (!tile) return;
        var hid = tile.getAttribute('data-huisgenoot-id');
        if (hid) handleTurfTap(hid);
      });
    }

    // Ongedaan maken knop
    var undoBtn = document.getElementById('btn-undo');
    if (undoBtn) {
      undoBtn.addEventListener('click', handleUndo);
    }

    // Mobiele onderbalk en knoppen
    var phoneNav = document.getElementById('phone-bottom-nav');
    if (phoneNav) {
      phoneNav.addEventListener('click', function (e) {
        var btn = e.target.closest('[data-phone-nav]');
        if (!btn) return;
        setPhoneView(btn.getAttribute('data-phone-nav'));
      });
    }

    var phoneAdminBtn = document.getElementById('btn-phone-admin');
    if (phoneAdminBtn) {
      phoneAdminBtn.addEventListener('click', function () {
        if (SD.admin && SD.admin.open) SD.admin.open();
      });
    }

    var tabletHuistaakBtn = document.getElementById('btn-tablet-huistaak');
    if (tabletHuistaakBtn) {
      tabletHuistaakBtn.addEventListener('click', function () {
        if (SD.huistaken && SD.huistaken.openTabletModal) {
          SD.huistaken.openTabletModal();
        }
      });
    }

    // Modal sluiten via backdrop of Escape
    var modalRoot = document.getElementById('modal-root');
    if (modalRoot) {
      modalRoot.addEventListener('click', function (e) {
        if (e.target === modalRoot) {
          closeModal();
        }
      });
    }
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') {
        closeModal();
      }
    });

    // Online/offline browser-events
    window.addEventListener('online', function () {
      isOnline = true;
      renderConnectionStatus();
      flushOfflineQueue();
    });
    window.addEventListener('offline', function () {
      isOnline = false;
      renderConnectionStatus();
    });

    // Direct gecachete stand tonen (ook als wifi uit staat bij opstarten!)
    if (SD.offline.getEffectiveState()) {
      renderAll();
    }

    updateClockTick();
    setInterval(updateClockTick, 1000);

    // Eerste server-ophaling + Realtime
    refreshState(false);
    SD.api.subscribeRealtime(scheduleRealtimeRefresh);

    // Periodieke sync + verversing als vangnet
    setInterval(function () {
      if (navigator.onLine !== false) {
        if (SD.offline.getPendingTotalCount() > 0) {
          isOnline = true;
          flushOfflineQueue();
        } else {
          refreshState(true);
        }
      }
    }, SD.CONFIG.SYNC_INTERVAL_MS);

    setInterval(function () {
      if (navigator.onLine !== false) {
        refreshState(true);
      }
    }, SD.CONFIG.REFRESH_INTERVAL_MS);

    document.addEventListener('visibilitychange', function () {
      if (document.visibilityState === 'visible' && navigator.onLine !== false) {
        refreshState(true);
      }
    });
  }

  var currentPhoneView = 'huistaken';

  function setPhoneView(view) {
    var allowed = ['huistaken', 'rooster', 'turven', 'meldingen'];
    if (allowed.indexOf(view) === -1) view = 'huistaken';
    currentPhoneView = view;
    document.body.className = 'phone-view-' + view;

    var navBtns = document.querySelectorAll('.phone-nav-btn');
    for (var i = 0; i < navBtns.length; i++) {
      navBtns[i].classList.toggle('is-active', navBtns[i].getAttribute('data-phone-nav') === view);
    }

    if (view !== 'turven' && SD.huistaken && SD.huistaken.renderPhoneView) {
      SD.huistaken.renderPhoneView(view);
    }
  }

  function getPhoneView() {
    return currentPhoneView;
  }

  SD.app = {
    refreshState: refreshState,
    renderAll: renderAll,
    openModal: openModal,
    closeModal: closeModal,
    setPhoneView: setPhoneView,
    getPhoneView: getPhoneView,
    isOnline: function () { return isOnline; },
    setOnline: function (val) { isOnline = !!val; renderConnectionStatus(); },
    flushOfflineQueue: flushOfflineQueue
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }

  global.SD = SD;
})(window);
