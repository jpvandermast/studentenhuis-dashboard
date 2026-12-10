(function (global) {
  'use strict';

  var SD = global.SD || {};

  var productSelector = SD.productKeuze.createProductSelector({
    resetMs: (SD.CONFIG && SD.CONFIG.PRODUCT_RESET_MS) || 12000,
    onReset: function () {
      renderAll();
    }
  });
  var lastTapByPerson = {};
  var isOnline = navigator.onLine !== false;
  var realtimeDebounceTimer = null;
  var undoInProgress = false;
  var lastRenderedMonthKey = null;
  var TURF_SUBTAB_KEY = 'sd_turf_subtab_v1';
  var phoneTurfSubtab = 'turven';
  var phoneTakenSubtab = 'mijn';

  function loadPhoneTurfSubtab() {
    try {
      var v = localStorage.getItem(TURF_SUBTAB_KEY);
      if (v === 'turven' || v === 'baktijden' || v === 'anytimers') return v;
    } catch (e) {}
    return 'turven';
  }

  function savePhoneTurfSubtab(tab) {
    phoneTurfSubtab = (tab === 'baktijden' || tab === 'anytimers') ? tab : 'turven';
    try {
      localStorage.setItem(TURF_SUBTAB_KEY, phoneTurfSubtab);
    } catch (e) {}
  }

  phoneTurfSubtab = loadPhoneTurfSubtab();

  function getDefaultProduct(producten) {
    return SD.productKeuze.getDefaultProduct(producten);
  }

  function ensureSelectedProduct(state) {
    var producten = (state && state.producten) || [];
    return productSelector.ensureSelected(producten);
  }

  function scheduleProductResetIfNonDefault(state) {
    var producten = (state && state.producten) || [];
    productSelector.extendResetIfNonDefault(producten, function () {
      var eff = SD.offline.getEffectiveState();
      return (eff && eff.producten) || [];
    });
  }

  function selectProduct(productId) {
    var state = SD.offline.getEffectiveState();
    if (!state) return;
    productSelector.select(state.producten || [], productId, function () {
      var eff = SD.offline.getEffectiveState();
      return (eff && eff.producten) || [];
    });
    renderProductBar(state);
    renderUndoBar(state);
    if (SD.settings && SD.settings.getDeviceMode() === 'mobiel' && currentPhoneView === 'turven') {
      updateMobileSelectedProductUI(state);
    }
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
    var resetInfo = productSelector.getResetInfo(producten);
    var html = '';

    for (var i = 0; i < producten.length; i++) {
      var p = producten[i];
      var isAct = active && p.id === active.id;
      var showReset = isAct && resetInfo.showReset;
      var remMs = resetInfo.remainingMs;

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
      var qtyPrefix = latest.aantal && latest.aantal > 1 ? (latest.aantal + '× ') : '';
      var totalCents = (latest.aantal || 1) * (latest.prijs_centen || 0);
      info.innerHTML =
        'Laatste turf: <strong>' + SD.utils.escapeHtml(latest.huisgenoot_naam) + '</strong> · ' +
        qtyPrefix + SD.utils.escapeHtml(latest.product_naam) + ' (' + SD.utils.escapeHtml(SD.utils.formatEuro(totalCents)) + ') ' +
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

    // Mobiele Vandaag- of makkelijke turfpagina bijwerken als die actief is
    if (SD.settings && SD.settings.getDeviceMode() === 'mobiel') {
      var phoneRoot = document.getElementById('phone-huistaken-root');
      if (phoneRoot && currentPhoneView === 'vandaag' && SD.vandaag && SD.vandaag.render) {
        SD.vandaag.render(phoneRoot);
      } else if (phoneRoot && currentPhoneView === 'turven') {
        renderMobileTurfView(phoneRoot, state);
      }
    }
  }

  // --- Mobiele makkelijke turfpagina (turven voor jezelf bovenaan, voorraad & jaaroverzicht onderaan, alert-banner alleen bij laag/op) ---

  function renderPhoneTurfSubbarHtml(activeTab) {
    if (SD.ui && SD.ui.renderSegmentedBar) {
      return SD.ui.renderSegmentedBar({
        ariaLabel: 'Onderdeel Turven',
        extraClass: 'r02-turf-subbar',
        attrName: 'data-phone-turf-tab',
        activeId: activeTab,
        items: [
          { id: 'turven', label: 'Turven' },
          { id: 'baktijden', label: 'Bak-tijden' },
          { id: 'anytimers', label: 'Anytimers' }
        ]
      });
    }
    return '';
  }

  function renderMobileTurfView(container, state) {
    if (!container) return;

    var subbarHtml = renderPhoneTurfSubbarHtml(phoneTurfSubtab);

    if (phoneTurfSubtab === 'anytimers') {
      container.innerHTML = '<div class="mobile-turf-wrap">' + subbarHtml + '<div id="mobile-turf-subcontent"></div></div>';
      bindPhoneTurfSubbar(container);
      if (SD.anytimers && SD.anytimers.renderMobileView) {
        SD.anytimers.renderMobileView(container.querySelector('#mobile-turf-subcontent'));
      }
      return;
    }

    if (phoneTurfSubtab === 'baktijden') {
      container.innerHTML = '<div class="mobile-turf-wrap">' + subbarHtml + '<div id="mobile-turf-subcontent"></div></div>';
      bindPhoneTurfSubbar(container);
      if (SD.bakTijden && SD.bakTijden.renderMobileView) {
        SD.bakTijden.renderMobileView(container.querySelector('#mobile-turf-subcontent'));
      }
      return;
    }

    if (!state) {
      container.innerHTML = '<div class="mobile-turf-wrap">' + subbarHtml + '<div class="loading-box">Turflijst ophalen…</div></div>';
      bindPhoneTurfSubbar(container);
      return;
    }

    var producten = state.producten || [];
    var huisgenoten = state.huisgenoten || [];
    var activeProd = ensureSelectedProduct(state);
    var voorraadActief = SD.productKeuze ? SD.productKeuze.isVoorraadActief(state) : !!(state.voorraad_bijhouden === true);

    // 1. Waarschuwingsbanner ALLEEN als voorraad aan staat én bijna op of op is
    var emptyProds = [];
    var lowProds = [];
    if (voorraadActief) {
      for (var p = 0; p < producten.length; p++) {
        if (producten[p].voorraad <= 0) emptyProds.push(producten[p].naam);
        else if (producten[p].voorraad <= producten[p].lage_voorraad_drempel) lowProds.push(producten[p].naam + ' (' + producten[p].voorraad + ')');
      }
    }

    var alertBannerHtml = '';
    if (emptyProds.length > 0 || lowProds.length > 0) {
      var isEmpty = emptyProds.length > 0;
      var alertMsg = isEmpty
        ? 'Op: ' + emptyProds.join(', ') + (lowProds.length ? ' · Bijna op: ' + lowProds.join(', ') : '')
        : 'Bijna op: ' + lowProds.join(', ');
      alertBannerHtml =
        '<div class="voorraad-alert-banner' + (isEmpty ? ' is-empty' : '') + '" role="alert">' +
          '<div>' +
            '<div style="font-weight:700;font-size:14px;">' + (isEmpty ? 'Voorraad is op' : 'Voorraad bijna op') + '</div>' +
            '<div style="font-size:13px;color:var(--text-secondary);">' + SD.utils.escapeHtml(alertMsg) + '</div>' +
          '</div>' +
          '<button type="button" class="btn btn-sm btn-primary" data-mobile-open-voorraad="1" style="white-space:nowrap;">Aanvullen</button>' +
        '</div>';
    }

    // 2. Productkiezer
    var resetInfo = productSelector.getResetInfo(producten);
    var prodPillsHtml = '';
    for (var i = 0; i < producten.length; i++) {
      var prod = producten[i];
      var isAct = activeProd && prod.id === activeProd.id;
      var showReset = isAct && resetInfo.showReset;
      prodPillsHtml +=
        '<button type="button" class="product-pill' + (isAct ? ' is-active' : '') + '" data-mobile-prod="' + SD.utils.escapeHtml(prod.id) + '" role="radio" aria-checked="' + (isAct ? 'true' : 'false') + '">' +
          '<span>' + SD.utils.escapeHtml(prod.naam) + '</span>' +
          '<span class="product-pill-price tabular">' + SD.utils.escapeHtml(SD.utils.formatEuro(prod.prijs_centen)) + '</span>' +
          (showReset
            ? '<span class="product-reset-bar" style="animation: sd-shrink ' + resetInfo.remainingMs + 'ms linear forwards;"></span>'
            : '') +
        '</button>';
    }

    // 3. Jouw eigen kaart bovenaan
    var auth = SD.settings ? SD.settings.getAuthState() : {};
    var myId = auth.huisgenootId || (SD.huistaken && SD.huistaken.getSelectedHuisgenootId ? SD.huistaken.getSelectedHuisgenootId() : null);
    var tellingenMap = {};
    (state.tellingen || []).forEach(function (t) { tellingenMap[t.huisgenoot_id] = t; });

    var me = null;
    for (var hIdx = 0; hIdx < huisgenoten.length; hIdx++) {
      if (huisgenoten[hIdx].id === myId) { me = huisgenoten[hIdx]; break; }
    }

    var myCardHtml = '';
    if (me) {
      var myStats = tellingenMap[me.id] || { totaal_aantal: 0, totaal_centen: 0, per_product: [] };
      var myBreakdown = (myStats.per_product && myStats.per_product.length)
        ? myStats.per_product.map(function (pp) { return pp.aantal + '× ' + pp.product_naam; }).join(' · ')
        : 'Nog niets geturfd deze maand';
      myCardHtml =
        '<section class="mobile-my-turf-card">' +
          '<div style="display:flex;align-items:baseline;justify-content:space-between;gap:8px;margin-bottom:6px;">' +
            '<div>' +
              '<div style="font-size:12px;text-transform:uppercase;letter-spacing:0.06em;color:var(--text-muted);font-weight:700;">Turven voor jezelf</div>' +
              '<h2 style="margin:2px 0 0 0;font-family:var(--font-display);font-size:24px;color:var(--text-primary);">' + SD.utils.escapeHtml(me.naam) + '</h2>' +
            '</div>' +
            '<div style="text-align:right;">' +
              '<div class="tabular" style="font-family:var(--font-display);font-size:28px;font-weight:700;line-height:1;">' + myStats.totaal_aantal + '</div>' +
              '<div class="tabular" style="font-size:14px;font-weight:700;color:var(--accent);">' + SD.utils.escapeHtml(SD.utils.formatEuro(myStats.totaal_centen)) + '</div>' +
            '</div>' +
          '</div>' +
          '<div style="font-size:13px;color:var(--text-secondary);margin-bottom:14px;">' + SD.utils.escapeHtml(myBreakdown) + '</div>' +
          '<button type="button" class="btn btn-primary btn-lg btn-full" data-mobile-turf="' + SD.utils.escapeHtml(me.id) + '" data-mobile-my-turf-btn="1">' +
            '+1 ' + SD.utils.escapeHtml(activeProd ? activeProd.naam : 'drankje') + ' turven' +
          '</button>' +
          '<div class="mobile-turf-hint" id="mobile-turf-hint" style="margin-top:8px;">Tik op een naam om +1 <strong>' + SD.utils.escapeHtml(activeProd ? activeProd.naam : 'drankje') + '</strong> te turven</div>' +
        '</section>';
    }

    // Ongedaan maken binnen 10 min
    var undoHtml = '';
    var latest = state.laatste_turf;
    if (latest && latest.seconden_over > 0) {
      var mQtyPrefix = latest.aantal && latest.aantal > 1 ? (latest.aantal + '× ') : '';
      undoHtml =
        '<div class="undo-bar has-undo" style="margin-bottom:0;">' +
          '<div class="undo-info" style="white-space:normal;">Laatste turf: <strong>' + SD.utils.escapeHtml(latest.huisgenoot_naam) + '</strong> · ' +
            mQtyPrefix + SD.utils.escapeHtml(latest.product_naam) + ' <span class="undo-timer tabular" id="mobile-undo-countdown">· nog ' + SD.utils.formatCountdown(latest.seconden_over) + '</span></div>' +
          '<button type="button" class="btn-undo" data-mobile-undo="1"' + (undoInProgress ? ' disabled' : '') + '>Ongedaan maken</button>' +
        '</div>';
    }

    // Eis F1: Turven voor huisactiviteit kaart
    var actTurfCardHtml =
      '<section class="section-card r01-act-turf-banner">' +
        '<div style="flex:1;min-width:0;">' +
          '<div style="font-weight:700;font-size:15px;">Turven voor huisactiviteit</div>' +
          '<div style="font-size:13px;color:var(--text-secondary);">Biertjes gedeeld over de deelnemers van vandaag</div>' +
        '</div>' +
        '<button type="button" class="btn btn-sm btn-primary" data-mobile-open-act-turf="1" style="white-space:nowrap;">Turven</button>' +
      '</section>';

    // 4. Compact uitklapbaar overzicht voor andere huisgenoten
    var otherBtns = '';
    for (var o = 0; o < huisgenoten.length; o++) {
      var hg = huisgenoten[o];
      if (me && hg.id === me.id) continue;
      var st = tellingenMap[hg.id] || { totaal_aantal: 0, totaal_centen: 0 };
      otherBtns +=
        '<button type="button" class="tablet-person-btn" data-mobile-turf="' + SD.utils.escapeHtml(hg.id) + '" style="flex-direction:column;align-items:flex-start;min-height:54px;padding:10px 12px;">' +
          '<div style="display:flex;align-items:center;justify-content:space-between;width:100%;font-size:15px;">' +
            '<span>' + SD.utils.escapeHtml(hg.naam) + '</span>' +
            '<span class="tabular" style="font-size:13px;color:var(--accent);">+1</span>' +
          '</div>' +
          '<span class="tabular" style="font-family:var(--font-body);font-size:12px;color:var(--text-secondary);">' + st.totaal_aantal + ' · ' + SD.utils.escapeHtml(SD.utils.formatEuro(st.totaal_centen)) + '</span>' +
        '</button>';
    }

    var othersHtml =
      '<details class="section-card settings-details">' +
        '<summary class="settings-summary">Voor iemand anders turven (' + (me ? huisgenoten.length - 1 : huisgenoten.length) + ' huisgenoten)</summary>' +
        '<div class="mobile-turf-other-grid">' + otherBtns + '</div>' +
      '</details>';

    // 5. Voorraad onderaan (alleen als voorraad aan staat)
    var voorraadCardHtml = '';
    if (voorraadActief) {
      var voorraadRows = '';
      for (var v = 0; v < producten.length; v++) {
        var vp = producten[v];
        var vEmpty = vp.voorraad <= 0;
        var vLow = !vEmpty && vp.voorraad <= vp.lage_voorraad_drempel;
        voorraadRows +=
          '<div class="voorraad-row' + (vEmpty ? ' is-empty' : (vLow ? ' is-low' : '')) + '">' +
            '<div class="voorraad-left">' +
              '<span class="voorraad-name">' + SD.utils.escapeHtml(vp.naam) + '</span>' +
              (vEmpty ? '<span class="voorraad-badge">Op</span>' : (vLow ? '<span class="voorraad-badge">Bijna op</span>' : '')) +
            '</div>' +
            '<span class="voorraad-count tabular">' + vp.voorraad + '</span>' +
          '</div>';
      }

      voorraadCardHtml =
        '<section class="section-card">' +
          '<div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:10px;">' +
            '<h2 class="section-card-title" style="margin:0;">Voorraad</h2>' +
            '<button type="button" class="btn btn-sm" data-mobile-open-voorraad="1">Voorraad aanvullen</button>' +
          '</div>' +
          '<div class="voorraad-list" style="margin-bottom:0;">' + voorraadRows + '</div>' +
        '</section>';
    }

    // 6. Jaaroverzicht onderaan
    var maand = state.huidige_maand || {};
    var totaal = state.maandtotaal || { totaal_aantal: 0, totaal_centen: 0 };
    var jaarCardHtml =
      '<section class="section-card" style="display:flex;align-items:center;justify-content:space-between;gap:12px;">' +
        '<div>' +
          '<div style="font-size:12px;text-transform:uppercase;letter-spacing:0.06em;color:var(--text-muted);font-weight:700;">Maandtotaal huis · ' + SD.utils.escapeHtml(SD.utils.capitalize(maand.maand_naam || '')) + '</div>' +
          '<div class="tabular" style="font-family:var(--font-display);font-size:20px;font-weight:700;margin-top:2px;">' +
            SD.utils.escapeHtml(SD.utils.formatEuro(totaal.totaal_centen)) + ' <span style="font-size:13px;font-weight:600;color:var(--text-secondary);">(' + totaal.totaal_aantal + ' stuks)</span>' +
          '</div>' +
        '</div>' +
        '<button type="button" class="btn btn-sm" data-mobile-open-jaar="1">Jaaroverzicht</button>' +
      '</section>';

    container.innerHTML =
      '<div class="mobile-turf-wrap">' +
        subbarHtml +
        alertBannerHtml +
        '<div class="product-bar" id="mobile-product-bar" role="radiogroup" aria-label="Kies product" style="margin-bottom:0;">' + prodPillsHtml + '</div>' +
        (!me ? '<div class="mobile-turf-hint" id="mobile-turf-hint">Tik op een naam om +1 <strong>' + SD.utils.escapeHtml(activeProd ? activeProd.naam : 'drankje') + '</strong> te turven</div>' : '') +
        myCardHtml +
        undoHtml +
        actTurfCardHtml +
        othersHtml +
        voorraadCardHtml +
        jaarCardHtml +
      '</div>';

    bindPhoneTurfSubbar(container);

    container.querySelectorAll('[data-mobile-prod]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        selectProduct(btn.getAttribute('data-mobile-prod'));
      });
    });
    container.querySelectorAll('[data-mobile-turf]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        handleTurfTap(btn.getAttribute('data-mobile-turf'));
      });
    });
    var undoBtn = container.querySelector('[data-mobile-undo]');
    if (undoBtn) {
      undoBtn.addEventListener('click', handleUndo);
    }
    var actTurfBtn = container.querySelector('[data-mobile-open-act-turf]');
    if (actTurfBtn) {
      actTurfBtn.addEventListener('click', openActiviteitTurfModal);
    }
    container.querySelectorAll('[data-mobile-open-voorraad]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        if (SD.voorraad && SD.voorraad.openModal) SD.voorraad.openModal();
      });
    });
    var jaarBtn = container.querySelector('[data-mobile-open-jaar]');
    if (jaarBtn) {
      jaarBtn.addEventListener('click', function () {
        if (SD.jaaroverzicht && SD.jaaroverzicht.open) SD.jaaroverzicht.open();
      });
    }
  }

  function bindPhoneTurfSubbar(container) {
    if (SD.ui && SD.ui.bindSegmentedBar) {
      SD.ui.bindSegmentedBar(container, 'data-phone-turf-tab', function (next) {
        if (next === phoneTurfSubtab) return;
        savePhoneTurfSubtab(next);
        renderMobileTurfView(container, SD.offline.getEffectiveState());
      });
    }
  }

  function updateMobileSelectedProductUI(state) {
    var container = document.getElementById('phone-huistaken-root');
    if (!container || !state) return;
    var producten = state.producten || [];
    var activeProd = ensureSelectedProduct(state);
    var resetInfo = productSelector.getResetInfo(producten);

    container.querySelectorAll('[data-mobile-prod]').forEach(function (btn) {
      var pid = btn.getAttribute('data-mobile-prod');
      var isAct = !!(activeProd && pid === activeProd.id);
      btn.classList.toggle('is-active', isAct);
      btn.setAttribute('aria-checked', isAct ? 'true' : 'false');
      var oldBar = btn.querySelector('.product-reset-bar');
      if (oldBar && oldBar.parentNode) oldBar.parentNode.removeChild(oldBar);
      if (isAct && resetInfo.showReset) {
        var bar = document.createElement('span');
        bar.className = 'product-reset-bar';
        bar.style.animation = 'sd-shrink ' + resetInfo.remainingMs + 'ms linear forwards';
        btn.appendChild(bar);
      }
    });

    var prodName = activeProd ? activeProd.naam : 'drankje';
    var myBtn = container.querySelector('[data-mobile-my-turf-btn]');
    if (myBtn) {
      myBtn.textContent = '+1 ' + prodName + ' turven';
    }
    var hintEl = container.querySelector('#mobile-turf-hint');
    if (hintEl) {
      hintEl.innerHTML = 'Tik op een naam om +1 <strong>' + SD.utils.escapeHtml(prodName) + '</strong> te turven';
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

  // --- Eis F1–F3: Turven voor huisactiviteit (Bier, 05:00-venster, laatst geturfde suggestie) ---

  function getLastActTurfStorageKey() {
    var mode = SD.settings ? SD.settings.getDeviceMode() : 'mobiel';
    if (mode === 'ipad') return 'sd_last_act_turf_ipad_v1';
    var auth = SD.settings ? SD.settings.getAuthState() : {};
    var myId = auth.huisgenootId || (SD.huistaken && SD.huistaken.getSelectedHuisgenootId ? SD.huistaken.getSelectedHuisgenootId() : 'anon');
    return 'sd_last_act_turf_hg_' + myId;
  }

  function loadLastTurfedActivityId() {
    try {
      return localStorage.getItem(getLastActTurfStorageKey()) || null;
    } catch (e) {
      return null;
    }
  }

  function saveLastTurfedActivityId(actId) {
    try {
      if (actId) localStorage.setItem(getLastActTurfStorageKey(), actId);
    } catch (e) {}
  }

  function getBeerProduct(state) {
    var prods = (state && state.producten) || [];
    for (var i = 0; i < prods.length; i++) {
      if (String(prods[i].naam || '').trim().toLowerCase() === 'bier') return prods[i];
    }
    return getDefaultProduct(prods);
  }

  function openActiviteitTurfModal() {
    var dashState = SD.offline.getEffectiveState();
    var beer = getBeerProduct(dashState);
    if (!beer) {
      SD.utils.showToast('Product Bier niet gevonden.', 'error');
      return;
    }

    var htState = SD.huistaken && SD.huistaken.getState ? SD.huistaken.getState() : null;
    var loadPromise = (!htState && SD.huistaken && SD.huistaken.loadState)
      ? SD.huistaken.loadState(null)
      : Promise.resolve(htState);

    loadPromise.then(function (st) {
      var allActs = (st && st.activiteiten) || [];
      var eligible = SD.r01Logic ? SD.r01Logic.getEligibleActivitiesForTurf(allActs) : [];

      if (!eligible.length) {
        var emptyHtml =
          '<div class="modal-header">' +
            '<h2 class="modal-title">Turven voor huisactiviteit</h2>' +
            '<button type="button" class="modal-close" id="act-turf-close">Sluiten</button>' +
          '</div>' +
          '<div class="modal-body">' +
            '<p style="margin:0 0 10px 0;color:var(--text-secondary);">Er is vandaag (en gisteren tot 05:00) geen geplande huisactiviteit om op te turven.</p>' +
            '<p class="form-help" style="margin:0;">Alleen huisactiviteiten van vandaag, of van gisteren zolang het vóór 05:00 is, zijn kiesbaar.</p>' +
          '</div>';
        openModal(emptyHtml, '');
        document.getElementById('act-turf-close').addEventListener('click', closeModal);
        return;
      }

      // Eis F3: laatst geturfde activiteit als suggestie bovenaan als nog binnen 05:00-venster
      var lastId = loadLastTurfedActivityId();
      var suggested = lastId ? eligible.find(function (a) { return a.id === lastId; }) : null;
      var ordered = suggested
        ? [suggested].concat(eligible.filter(function (a) { return a.id !== suggested.id; }))
        : eligible;

      var selectedActId = ordered[0].id;
      var qty = 1;

      function renderActTurfBody() {
        var actCards = ordered.map(function (a) {
          var isSel = a.id === selectedActId;
          var isSug = suggested && a.id === suggested.id;
          var jaCount = (Array.isArray(a.aanwezigheid) ? a.aanwezigheid : []).filter(function (x) { return x.status === 'ja'; }).length;
          return (
            '<button type="button" class="r01-act-pick-card' + (isSel ? ' is-selected' : '') + '" data-pick-act="' + SD.utils.escapeHtml(a.id) + '">' +
              '<div style="display:flex;align-items:center;justify-content:space-between;gap:8px;width:100%;">' +
                '<strong>' + SD.utils.escapeHtml(a.titel) + '</strong>' +
                (isSug ? '<span class="tag tag-orange">Suggestie · laatst geturfd</span>' : '') +
              '</div>' +
              '<div style="font-size:12px;color:var(--text-secondary);margin-top:2px;">' +
                SD.utils.escapeHtml(SD.roosterEngine ? SD.roosterEngine.formatShortDutchDate(a.datum) : a.datum) +
                (a.start_tijd ? ' · ' + SD.utils.escapeHtml(a.start_tijd) : '') +
                (jaCount > 0 ? ' · ' + jaCount + ' deelnemers (Ja)' : ' · gedeeld over alle genodigden') +
              '</div>' +
            '</button>'
          );
        }).join('');

        var html =
          '<div class="modal-header">' +
            '<h2 class="modal-title">Turven voor huisactiviteit</h2>' +
            '<button type="button" class="modal-close" id="act-turf-close">Sluiten</button>' +
          '</div>' +
          '<div class="modal-body">' +
            '<div class="form-field">' +
              '<span class="form-label">Kies huisactiviteit</span>' +
              '<div class="r01-act-pick-list" id="act-pick-list">' + actCards + '</div>' +
            '</div>' +
            '<div class="form-field">' +
              '<span class="form-label">Aantal biertjes (' + SD.utils.escapeHtml(beer.naam) + ' · ' + SD.utils.escapeHtml(SD.utils.formatEuro(beer.prijs_centen)) + '/stuk)</span>' +
              '<div class="r01-qty-stepper">' +
                '<button type="button" class="btn r01-qty-btn" id="act-qty-minus" aria-label="Minder">−</button>' +
                '<input type="number" class="form-input tabular r01-qty-input" id="act-qty-input" min="1" max="200" value="' + qty + '">' +
                '<button type="button" class="btn r01-qty-btn" id="act-qty-plus" aria-label="Meer">+</button>' +
              '</div>' +
              '<div class="r01-qty-chips">' +
                [1, 2, 4, 6, 12].map(function (n) {
                  return '<button type="button" class="btn btn-sm' + (qty === n ? ' btn-primary' : '') + '" data-qty-set="' + n + '">' + n + '×</button>';
                }).join('') +
              '</div>' +
            '</div>' +
            '<div class="admin-card" style="margin-bottom:14px;font-size:13px;color:var(--text-secondary);">' +
              'Totaal: <strong class="tabular" style="color:var(--text-primary);">' + qty + '× ' + SD.utils.escapeHtml(beer.naam) + ' (' + SD.utils.escapeHtml(SD.utils.formatEuro(qty * beer.prijs_centen)) + ')</strong>. Dit komt niet op je eigen rekening, maar wordt bij de maandafsluiting eerlijk verdeeld over de deelnemers.' +
            '</div>' +
            '<button type="button" class="btn btn-primary btn-lg btn-full" id="act-turf-confirm">Bevestig ' + qty + '× ' + SD.utils.escapeHtml(beer.naam) + '</button>' +
          '</div>';

        openModal(html, '');
        document.getElementById('act-turf-close').addEventListener('click', closeModal);

        document.getElementById('act-pick-list').addEventListener('click', function (e) {
          var btn = e.target.closest('[data-pick-act]');
          if (!btn) return;
          selectedActId = btn.getAttribute('data-pick-act');
          renderActTurfBody();
        });

        document.getElementById('act-qty-minus').addEventListener('click', function () {
          if (qty > 1) { qty--; renderActTurfBody(); }
        });
        document.getElementById('act-qty-plus').addEventListener('click', function () {
          if (qty < 200) { qty++; renderActTurfBody(); }
        });
        document.getElementById('act-qty-input').addEventListener('change', function (e) {
          var v = parseInt(e.target.value, 10);
          qty = isNaN(v) ? 1 : Math.max(1, Math.min(200, v));
          renderActTurfBody();
        });
        document.querySelectorAll('[data-qty-set]').forEach(function (b) {
          b.addEventListener('click', function () {
            qty = parseInt(b.getAttribute('data-qty-set'), 10) || 1;
            renderActTurfBody();
          });
        });

        document.getElementById('act-turf-confirm').addEventListener('click', function () {
          var act = ordered.find(function (a) { return a.id === selectedActId; });
          if (!act) return;
          submitActiviteitTurf(act, beer, qty);
          closeModal();
        });
      }

      renderActTurfBody();
    });
  }

  function submitActiviteitTurf(act, beer, aantal) {
    var auth = SD.settings ? SD.settings.getAuthState() : {};
    var doorId = auth.huisgenootId || null;

    var item = {
      type: 'activiteit_turf',
      client_id: SD.utils.generateUuid(),
      activiteit_id: act.id,
      activiteit_titel: act.titel,
      geturfd_door_id: doorId,
      product_id: beer.id,
      product_naam: beer.naam,
      aantal: aantal,
      prijs_centen: beer.prijs_centen,
      created_at: new Date().toISOString()
    };

    saveLastTurfedActivityId(act.id);

    if (!isOnline) {
      SD.offline.enqueuePending(item);
      renderAll();
      SD.utils.showToast(aantal + '× ' + beer.naam + ' voor ' + act.titel + ' opgeslagen in offline wachtrij.', 'info');
      return;
    }

    SD.offline.addInFlight(item);
    renderAll();

    SD.api
      .addActiviteitTurf(item.activiteit_id, item.aantal, item.client_id, item.created_at, 'tablet', item.geturfd_door_id)
      .then(function () {
        SD.offline.removeInFlight(item.client_id);
        SD.utils.showToast(aantal + '× ' + beer.naam + ' geturfd voor ' + act.titel + '!', 'success');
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
          SD.utils.showToast(err.message || 'Turven voor activiteit mislukt.', 'error');
        }
      });
  }

  // --- Turven & Ongedaan maken ---

  function performTurfTap(huisgenootId, productOverride) {
    var now = Date.now();
    if (lastTapByPerson[huisgenootId] && (now - lastTapByPerson[huisgenootId]) < SD.CONFIG.TAP_DEBOUNCE_MS) {
      return;
    }
    lastTapByPerson[huisgenootId] = now;

    var state = SD.offline.getEffectiveState();
    if (!state) return;

    var product = productOverride || ensureSelectedProduct(state);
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
      SD.utils.showToast('+1 ' + product.naam + ' opgeslagen (offline wachtrij).', 'info');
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

  function handleTurfTap(huisgenootId) {
    performTurfTap(huisgenootId, null);
  }

  function handleQuickDefaultTurf(huisgenootId) {
    var state = SD.offline.getEffectiveState();
    if (!state) return;
    var def = getDefaultProduct(state.producten || []);
    if (!def) {
      SD.utils.showToast('Geen standaardproduct gevonden.', 'error');
      return;
    }
    performTurfTap(huisgenootId, def);
    SD.utils.showToast('+1 ' + def.naam + ' geturfd!', 'success');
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
      } else if (item.type === 'activiteit_turf') {
        promise = SD.api.addActiviteitTurf(
          item.activiteit_id,
          item.aantal,
          item.client_id,
          item.created_at,
          'offline',
          item.geturfd_door_id || null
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
      if (SD.anytimers && SD.anytimers.loadState && (SD.anytimers.getState() || phoneTurfSubtab === 'anytimers' || ipadTurfSubtab === 'anytimers')) {
        SD.anytimers.loadState(true).then(function () {
          var mode = SD.settings ? SD.settings.getDeviceMode() : 'mobiel';
          if (mode === 'mobiel' && currentPhoneView === 'turven' && phoneTurfSubtab === 'anytimers') {
            var sub = document.getElementById('mobile-turf-subcontent');
            if (sub) SD.anytimers.renderMobileView(sub);
          } else if (mode === 'ipad' && currentIpadPage === 'turven' && ipadTurfSubtab === 'anytimers') {
            var iSub = document.getElementById('ipad-turf-subview');
            if (iSub) SD.anytimers.renderIpadView(iSub);
          }
        }).catch(function () {});
      }
      if (SD.bakTijden && SD.bakTijden.loadState && (SD.bakTijden.getState() || phoneTurfSubtab === 'baktijden' || ipadTurfSubtab === 'baktijden')) {
        SD.bakTijden.loadState(true).then(function () {
          var mode = SD.settings ? SD.settings.getDeviceMode() : 'mobiel';
          if (mode === 'mobiel' && currentPhoneView === 'turven' && phoneTurfSubtab === 'baktijden') {
            var sub = document.getElementById('mobile-turf-subcontent');
            if (sub) SD.bakTijden.renderMobileView(sub);
          } else if (mode === 'ipad' && currentIpadPage === 'turven' && ipadTurfSubtab === 'baktijden') {
            var iSub = document.getElementById('ipad-turf-subview');
            if (iSub) SD.bakTijden.renderIpadView(iSub);
          }
        }).catch(function () {});
      }
      if (SD.r04 && SD.r04.loadState) {
        SD.r04.loadState(true).catch(function () {});
      }
    }, 350);
  }

  // --- Modal helper gedeeld door voorraad, jaaroverzicht en admin ---

  function openModal(html, sizeClass) {
    var root = document.getElementById('modal-root');
    if (!root) return;
    root.innerHTML = '<div class="modal-dialog ' + (sizeClass || '') + '">' + html + '</div>';
    root.classList.remove('hidden');
    document.body.classList.add('sd-modal-open');
  }

  function closeModal() {
    var root = document.getElementById('modal-root');
    if (!root) return;
    document.body.classList.remove('sd-modal-open');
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
      var latest = state.laatste_turf;
      if (latest && latest.seconden_over > 0) {
        var cdStr = SD.utils.formatCountdown(latest.seconden_over);
        var vCd = document.getElementById('vandaag-undo-countdown');
        if (vCd) vCd.textContent = '(' + cdStr + ')';
        var mCd = document.getElementById('mobile-undo-countdown');
        if (mCd) mCd.textContent = '· nog ' + cdStr;
      }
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

    // iPad zijbalk: Turven voor huisactiviteit & Boodschappen
    var actTurfSidebarBtn = document.getElementById('btn-open-act-turf');
    if (actTurfSidebarBtn) {
      actTurfSidebarBtn.addEventListener('click', openActiviteitTurfModal);
    }
    var ipadShopBtn = document.getElementById('btn-open-ipad-boodschappen');
    if (ipadShopBtn) {
      ipadShopBtn.addEventListener('click', function () {
        if (SD.r04 && SD.r04.openIpadBoodschappenModal) {
          SD.r04.openIpadBoodschappenModal();
        }
      });
    }

    // Mobiele bovenbalk: meldingenbelletje
    var phoneBellBtn = document.getElementById('phone-bell-btn');
    if (phoneBellBtn) {
      phoneBellBtn.addEventListener('click', function () {
        if (phoneMeldingenOpen) {
          phoneMeldingenOpen = false;
          setPhoneView(currentPhoneView);
        } else {
          openPhoneMeldingen(currentPhoneView);
        }
      });
    }

    // Mobiele onderbalk (5 tabs)
    var phoneNav = document.getElementById('phone-bottom-nav');
    if (phoneNav) {
      phoneNav.addEventListener('click', function (e) {
        var btn = e.target.closest('[data-phone-nav]');
        if (!btn) return;
        setPhoneView(btn.getAttribute('data-phone-nav'));
      });
    }

    // iPad bovenbalk (4 pagina's)
    var ipadNav = document.getElementById('ipad-nav');
    if (ipadNav) {
      ipadNav.addEventListener('click', function (e) {
        var btn = e.target.closest('[data-ipad-page]');
        if (!btn) return;
        setIpadPage(btn.getAttribute('data-ipad-page'));
      });
    }

    // iPad Turven 3-keuzebalk (Turven | Bak-tijden | Anytimers)
    var ipadSubbar = document.getElementById('ipad-turf-subbar');
    if (ipadSubbar) {
      ipadSubbar.addEventListener('click', function (e) {
        var btn = e.target.closest('[data-ipad-turf-tab]');
        if (!btn) return;
        setIpadTurfSubtab(btn.getAttribute('data-ipad-turf-tab'));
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

    // Eerste auth-check & inlogscherm + server-ophaling + Realtime
    if (SD.settings && SD.settings.refreshAuthState) {
      SD.settings.refreshAuthState().then(function () {
        SD.settings.showOrHideLoginGate();
        syncActiveDeviceView();
        if (SD.r04 && SD.r04.loadState) {
          SD.r04.loadState(false).then(function () {
            if (SD.r04.checkStartupPopups) SD.r04.checkStartupPopups();
          }).catch(function () {});
        }
        if (SD.r05 && SD.r05.loadMeldingen) {
          SD.r05.loadMeldingen(true);
        }
      });
    }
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
        if (SD.r04 && SD.r04.loadState) {
          SD.r04.loadState(true).then(function () {
            if (SD.r04.checkStartupPopups) SD.r04.checkStartupPopups();
          }).catch(function () {});
        }
        if (SD.r05 && SD.r05.loadMeldingen) {
          SD.r05.loadMeldingen(true);
        }
      }
    });
  }

  var currentPhoneView = 'vandaag';
  var phoneBoodschappenOpen = false;
  var phoneMeldingenOpen = false;
  var currentIpadPage = 'turven';
  var ipadTurfSubtab = 'turven';
  var ipadReturnTimer = null;
  var IPAD_RETURN_IDLE_MS = 5 * 60 * 1000;

  function resetIpadReturnTimer() {
    if (ipadReturnTimer) {
      clearTimeout(ipadReturnTimer);
      ipadReturnTimer = null;
    }
    if (!SD.settings || SD.settings.getDeviceMode() !== 'ipad') return;
    ipadReturnTimer = setTimeout(function () {
      ipadReturnTimer = null;
      if (!SD.settings || SD.settings.getDeviceMode() !== 'ipad') return;
      var modalRoot = document.getElementById('modal-root');
      var hasOpenModal = modalRoot && !modalRoot.classList.contains('hidden');
      if (hasOpenModal) closeModal();
      if (currentIpadPage !== 'turven' || ipadTurfSubtab !== 'turven') {
        ipadTurfSubtab = 'turven';
        setIpadPage('turven');
      }
    }, IPAD_RETURN_IDLE_MS);
  }

  ['pointerdown', 'keydown'].forEach(function (evName) {
    document.addEventListener(evName, function () {
      resetIpadReturnTimer();
    }, { passive: true });
  });

  function setIpadTurfSubtab(tab) {
    var allowed = ['turven', 'baktijden', 'anytimers'];
    if (allowed.indexOf(tab) === -1) tab = 'turven';
    ipadTurfSubtab = tab;

    document.body.classList.remove('ipad-subtab-turven', 'ipad-subtab-baktijden', 'ipad-subtab-anytimers');
    document.body.classList.add('ipad-subtab-' + tab);

    document.querySelectorAll('[data-ipad-turf-tab]').forEach(function (btn) {
      var isAct = btn.getAttribute('data-ipad-turf-tab') === tab;
      btn.classList.toggle('is-active', isAct);
      btn.setAttribute('aria-selected', isAct ? 'true' : 'false');
    });

    var subRoot = document.getElementById('ipad-turf-subview');
    if (!subRoot) return;
    if (tab === 'turven') {
      subRoot.classList.add('hidden');
      if (SD.anytimers && SD.anytimers.clearIpadSelection) SD.anytimers.clearIpadSelection();
      renderAll();
    } else if (tab === 'baktijden') {
      subRoot.classList.remove('hidden');
      if (SD.anytimers && SD.anytimers.clearIpadSelection) SD.anytimers.clearIpadSelection();
      if (SD.bakTijden && SD.bakTijden.renderIpadView) {
        SD.bakTijden.renderIpadView(subRoot);
      }
    } else if (tab === 'anytimers') {
      subRoot.classList.remove('hidden');
      if (SD.anytimers && SD.anytimers.renderIpadView) {
        SD.anytimers.renderIpadView(subRoot);
      }
    }
  }

  function setPhoneView(view, options) {
    var opts = options || {};
    if (view === 'huistaken') {
      view = 'taken';
      if (!opts.subtab) opts.subtab = 'mijn';
    } else if (view === 'rooster') {
      view = 'taken';
      if (!opts.subtab) opts.subtab = 'rooster';
    } else if (view === 'instellingen') {
      view = 'meer';
    }

    if (SD.r04 && SD.r04.clearIpadState) SD.r04.clearIpadState();
    phoneBoodschappenOpen = false;
    phoneMeldingenOpen = false;
    if (SD.r05 && SD.r05.updateBellBadge) SD.r05.updateBellBadge();
    var allowed = ['vandaag', 'turven', 'taken', 'agenda', 'meer'];
    if (allowed.indexOf(view) === -1) view = 'vandaag';

    if (view === 'turven' && opts.subtab) {
      savePhoneTurfSubtab(opts.subtab);
    }
    if (view === 'taken' && opts.subtab) {
      if (opts.subtab === 'mijn' || opts.subtab === 'rooster' || opts.subtab === 'ruilen') {
        phoneTakenSubtab = opts.subtab;
      }
    }
    if (view === 'agenda' && opts.subtab && SD.agenda && SD.agenda.setViewStyle) {
      SD.agenda.setViewStyle(opts.subtab);
    }

    currentPhoneView = view;
    document.body.classList.remove(
      'phone-view-vandaag', 'phone-view-turven', 'phone-view-taken',
      'phone-view-agenda', 'phone-view-meer',
      'phone-view-huistaken', 'phone-view-rooster', 'phone-view-instellingen'
    );
    document.body.classList.add('phone-view-' + view);

    var phoneNav = document.getElementById('phone-bottom-nav');
    if (SD.ui && SD.ui.updatePhoneBottomNav) {
      SD.ui.updatePhoneBottomNav(phoneNav, view);
    } else if (phoneNav) {
      var navBtns = phoneNav.querySelectorAll('.phone-nav-btn');
      for (var i = 0; i < navBtns.length; i++) {
        navBtns[i].classList.toggle('is-active', navBtns[i].getAttribute('data-phone-nav') === view);
      }
    }

    try { window.scrollTo(0, 0); } catch (e) {}

    var phoneRoot = document.getElementById('phone-huistaken-root');
    if (view === 'vandaag') {
      if (SD.vandaag && SD.vandaag.render) {
        SD.vandaag.render(phoneRoot);
      }
    } else if (view === 'turven') {
      renderMobileTurfView(phoneRoot, SD.offline.getEffectiveState());
    } else if (view === 'taken') {
      if (SD.huistaken && SD.huistaken.renderTakenPage) {
        SD.huistaken.renderTakenPage(phoneRoot, phoneTakenSubtab, function (nextSub) {
          phoneTakenSubtab = nextSub;
        });
      } else if (SD.huistaken && SD.huistaken.renderPhoneView) {
        SD.huistaken.renderPhoneView(phoneTakenSubtab === 'rooster' ? 'rooster' : 'huistaken');
      }
    } else if (view === 'agenda') {
      if (SD.agenda && SD.agenda.renderAgendaPage) {
        SD.agenda.renderAgendaPage(phoneRoot, { mode: 'mobiel' });
      }
    } else if (view === 'meer') {
      if (SD.settings && SD.settings.renderSettingsPage) {
        SD.settings.renderSettingsPage(phoneRoot, SD.huistaken ? SD.huistaken.getState() : null);
      }
    }
  }

  function openPhoneBoodschappen(returnView) {
    var targetReturn = (returnView === 'meer' || returnView === 'vandaag') ? returnView : 'vandaag';
    phoneBoodschappenOpen = true;
    phoneMeldingenOpen = false;
    if (SD.r05 && SD.r05.updateBellBadge) SD.r05.updateBellBadge();
    try { window.scrollTo(0, 0); } catch (e) {}
    var phoneRoot = document.getElementById('phone-huistaken-root');
    if (phoneRoot && SD.r04 && SD.r04.renderMobileBoodschappenView) {
      SD.r04.renderMobileBoodschappenView(phoneRoot, function () {
        phoneBoodschappenOpen = false;
        setPhoneView(targetReturn);
      });
    }
  }

  function isPhoneBoodschappenOpen() {
    return !!phoneBoodschappenOpen;
  }

  function openPhoneMeldingen(returnView) {
    var allowed = ['vandaag', 'turven', 'taken', 'agenda', 'meer'];
    var targetReturn = allowed.indexOf(returnView) !== -1 ? returnView : currentPhoneView;
    phoneMeldingenOpen = true;
    phoneBoodschappenOpen = false;
    if (SD.r05 && SD.r05.updateBellBadge) SD.r05.updateBellBadge();
    try { window.scrollTo(0, 0); } catch (e) {}
    var phoneRoot = document.getElementById('phone-huistaken-root');
    if (phoneRoot && SD.r05 && SD.r05.renderMobileMeldingenView) {
      SD.r05.renderMobileMeldingenView(phoneRoot, function () {
        phoneMeldingenOpen = false;
        if (SD.r05 && SD.r05.updateBellBadge) SD.r05.updateBellBadge();
        setPhoneView(targetReturn);
      });
    }
  }

  function isPhoneMeldingenOpen() {
    return !!phoneMeldingenOpen;
  }

  function setIpadPage(page) {
    var allowed = ['turven', 'huistaken', 'agenda', 'instellingen'];
    if (allowed.indexOf(page) === -1) page = 'turven';
    currentIpadPage = page;
    document.body.classList.remove(
      'ipad-page-turven', 'ipad-page-huistaken', 'ipad-page-agenda', 'ipad-page-instellingen'
    );
    document.body.classList.add('ipad-page-' + page);

    var navBtns = document.querySelectorAll('.ipad-nav-btn');
    for (var i = 0; i < navBtns.length; i++) {
      var isAct = navBtns[i].getAttribute('data-ipad-page') === page;
      navBtns[i].classList.toggle('is-active', isAct);
      if (isAct) navBtns[i].setAttribute('aria-current', 'page');
      else navBtns[i].removeAttribute('aria-current');
    }
    resetIpadReturnTimer();

    var ipadRoot = document.getElementById('ipad-page-root');
    if (page === 'turven') {
      setIpadTurfSubtab(ipadTurfSubtab);
    } else if (page === 'huistaken') {
      if (SD.huistaken && SD.huistaken.renderIpadHuistakenPage) {
        SD.huistaken.renderIpadHuistakenPage(ipadRoot);
      }
    } else if (page === 'agenda') {
      if (SD.agenda && SD.agenda.renderAgendaPage) {
        SD.agenda.renderAgendaPage(ipadRoot, { mode: 'ipad' });
      }
    } else if (page === 'instellingen') {
      if (SD.settings && SD.settings.renderSettingsPage) {
        SD.settings.renderSettingsPage(ipadRoot, SD.huistaken ? SD.huistaken.getState() : null);
      }
    }
  }

  function syncActiveDeviceView() {
    var mode = SD.settings ? SD.settings.getDeviceMode() : 'mobiel';
    var auth = SD.settings ? SD.settings.getAuthState() : {};
    var userPill = document.getElementById('phone-user-pill');
    if (userPill) {
      if (auth.huisgenootNaam) {
        userPill.textContent = auth.huisgenootNaam;
        userPill.classList.remove('hidden');
      } else if (auth.isAdmin) {
        userPill.textContent = 'Admin';
        userPill.classList.remove('hidden');
      } else {
        userPill.classList.add('hidden');
      }
    }

    if (mode === 'macbook') {
      if (SD.macbook && SD.macbook.render) {
        SD.macbook.render();
      }
    } else if (mode === 'ipad') {
      setIpadPage(currentIpadPage);
    } else {
      setPhoneView(currentPhoneView);
    }
    if (SD.r05 && SD.r05.updateBellBadge) SD.r05.updateBellBadge();
  }

  function onDeviceModeChanged(mode) {
    if (SD.settings) SD.settings.showOrHideLoginGate();
    if (mode === 'ipad') currentIpadPage = 'turven';
    if (SD.r05 && SD.r05.loadMeldingen) SD.r05.loadMeldingen(true);
    syncActiveDeviceView();
  }

  function onAuthChanged() {
    if (SD.huistaken && SD.huistaken.loadState) {
      SD.huistaken.loadState(null).then(function () {
        syncActiveDeviceView();
      });
    } else {
      syncActiveDeviceView();
    }
    if (SD.r04 && SD.r04.loadState) {
      SD.r04.loadState(true).then(function () {
        if (SD.r04.checkStartupPopups) SD.r04.checkStartupPopups();
      }).catch(function () {});
    }
    if (SD.r05 && SD.r05.loadMeldingen) {
      SD.r05.loadMeldingen(true);
    }
    if (SD.admin && SD.admin.verifyExistingSession) {
      SD.admin.verifyExistingSession();
    }
  }

  function getPhoneView() {
    return currentPhoneView;
  }

  function getIpadPage() {
    return currentIpadPage;
  }

  function getPhoneTakenSubtab() {
    return phoneTakenSubtab;
  }

  function setPhoneTakenSubtab(subtab) {
    if (subtab === 'mijn' || subtab === 'rooster' || subtab === 'ruilen') {
      phoneTakenSubtab = subtab;
    }
  }

  SD.app = {
    refreshState: refreshState,
    renderAll: renderAll,
    openModal: openModal,
    closeModal: closeModal,
    setPhoneView: setPhoneView,
    getPhoneView: getPhoneView,
    openPhoneBoodschappen: openPhoneBoodschappen,
    isPhoneBoodschappenOpen: isPhoneBoodschappenOpen,
    openPhoneMeldingen: openPhoneMeldingen,
    isPhoneMeldingenOpen: isPhoneMeldingenOpen,
    getPhoneTakenSubtab: getPhoneTakenSubtab,
    setPhoneTakenSubtab: setPhoneTakenSubtab,
    setIpadPage: setIpadPage,
    getIpadPage: getIpadPage,
    syncActiveDeviceView: syncActiveDeviceView,
    onDeviceModeChanged: onDeviceModeChanged,
    onAuthChanged: onAuthChanged,
    handleQuickDefaultTurf: handleQuickDefaultTurf,
    handleUndo: handleUndo,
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
