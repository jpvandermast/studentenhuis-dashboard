/* ============================================================================
   Huize Simba — Hoofdcontroller (Telefoon, Huis-iPad F1–F9 & MacBook)
   Behoudt offline wachtrij, 12s product-reset, 10-min turf undo & realtime sync.
   ============================================================================ */

(function (global) {
  'use strict';

  var SD = global.SD || {};

  var productSelector = SD.productKeuze.createProductSelector({
    resetMs: (SD.CONFIG && SD.CONFIG.PRODUCT_RESET_MS) || 12000,
    onReset: function () { renderAll(); }
  });

  var isOnline = navigator.onLine !== false;
  var loadError = false;
  var realtimeDebounce = null;
  var pendingRefreshTimer = null;
  var currentPhoneView = 'vandaag';
  var phoneTurfSubtab = 'turven';
  var phoneTakenSubtab = 'mijn';
  var phoneAgendaSubtab = 'lijst';
  var currentIpadPage = 'turven';
  var flashHgId = null;

  var ipadInactivity = (SD.r06Logica && SD.r06Logica.createIpadInactivityManager)
    ? SD.r06Logica.createIpadInactivityManager({
        homeMs: 300000,
        adminMs: 600000,
        onHomeReset: function () {
          if (SD.settings && SD.settings.getDeviceMode() !== 'ipad') return;
          if (SD.dsUi && SD.dsUi.isPanelOpen()) SD.dsUi.closePanel();
          if (currentIpadPage !== 'turven') {
            currentIpadPage = 'turven';
            renderAll();
          }
        }
      })
    : null;

  function esc(str) { return SD.utils.escapeHtml(str); }
  function ic(name) { return SD.dsIcons.icon(name); }
  function tile(name, cat, extra) { return SD.dsIcons.tile(name, cat, extra); }
  function person(naam, kleur, extra) { return SD.dsIcons.person(naam, kleur, extra); }

  function ensureSelectedProduct(state) {
    return productSelector.ensureSelected((state && state.producten) || []);
  }

  function selectProduct(productId) {
    var state = SD.offline.getEffectiveState();
    if (!state) return;
    productSelector.select(state.producten || [], productId, function () {
      var eff = SD.offline.getEffectiveState();
      return (eff && eff.producten) || [];
    });
    renderAll();
  }

  // --- Turven (optimistisch + offline wachtrij + 10 min undo) ---

  function isFullDashboardState(data) {
    return !!(data && Array.isArray(data.huisgenoten) && Array.isArray(data.producten));
  }

  function handleTurf(huisgenootId, productOverride) {
    var state = SD.offline.getEffectiveState();
    if (!state) return;
    var prod = productOverride || ensureSelectedProduct(state);
    if (!prod) return;
    var hg = (state.huisgenoten || []).find(function (h) { return h.id === huisgenootId; });
    if (!hg) return;

    var effMode = SD.settings ? SD.settings.getDeviceMode() : 'mobiel';
    var bron = effMode === 'ipad' ? 'tablet' : 'telefoon';

    var item = {
      type: 'turf',
      client_id: SD.utils.generateUuid(),
      huisgenoot_id: hg.id,
      huisgenoot_naam: hg.naam,
      product_id: prod.id,
      product_naam: prod.naam,
      prijs_centen: prod.prijs_centen,
      aantal: 1,
      bron: bron,
      created_at: new Date().toISOString()
    };

    if (effMode === 'ipad') {
      flashHgId = hg.id;
      setTimeout(function () { flashHgId = null; }, 750);
    }

    var auth = SD.settings ? SD.settings.getAuthState() : {};
    var isMe = effMode === 'mobiel' && auth.huisgenootId === hg.id;

    if (!isOnline) {
      SD.offline.enqueuePending(item);
      renderAll({ animateTik: isMe });
      if (!isMe && effMode !== 'ipad') SD.dsUi.showToast(prod.naam + ' voor ' + hg.naam + ' (offline bewaard)');
      return;
    }

    SD.offline.addInFlight(item);
    renderAll({ animateTik: isMe });

    SD.api.addTurf(hg.id, prod.id, item.client_id, item.created_at, bron)
      .then(function (res) {
        if (isFullDashboardState(res)) {
          SD.offline.removeInFlight(item.client_id);
          SD.offline.setServerState(res);
          renderAll();
        } else {
          return SD.api.fetchDashboardState()
            .then(function (fresh) {
              SD.offline.removeInFlight(item.client_id);
              if (isFullDashboardState(fresh)) {
                isOnline = true;
                loadError = false;
                SD.offline.setServerState(fresh);
              }
              renderAll();
            })
            .catch(function (refreshErr) {
              SD.offline.removeInFlight(item.client_id);
              if (SD.utils.isNetworkError(refreshErr)) isOnline = false;
              renderAll();
            });
        }
      })
      .then(function () {
        if (!isMe && effMode !== 'ipad') {
          SD.dsUi.showToast(prod.naam + ' voor ' + hg.naam, {
            onUndo: function () { handleUndo(); }
          });
        }
      })
      .catch(function (err) {
        SD.offline.removeInFlight(item.client_id);
        if (SD.utils.isNetworkError(err)) {
          isOnline = false;
          SD.offline.enqueuePending(item);
          renderAll();
          SD.dsUi.showToast('Geen internet — turf lokaal bewaard');
        } else {
          renderAll();
          SD.dsUi.showToast((err && err.message) || 'Turven mislukt.', { isError: true });
        }
      });
  }

  function handleQuickDefaultTurf(huisgenootId) {
    var state = SD.offline.getEffectiveState();
    if (!state) return;
    var def = SD.productKeuze.getDefaultProduct(state.producten || []);
    if (def) handleTurf(huisgenootId, def);
  }

  function handleUndo() {
    var state = SD.offline.getEffectiveState();
    var latest = state && state.laatste_turf;
    if (!latest) return;
    if (!isOnline) {
      SD.dsUi.showToast('Ongedaan maken kan weer zodra je internet hebt.');
      return;
    }
    SD.api.undoLastTurf(latest.id)
      .then(function (res) {
        if (isFullDashboardState(res)) {
          SD.offline.setServerState(res);
          renderAll();
        } else {
          return refreshState(false);
        }
      })
      .then(function () {
        SD.dsUi.showToast((latest.product_naam || 'Turf') + ' weggehaald');
      })
      .catch(function (err) {
        SD.dsUi.showToast((err && err.message) || 'Ongedaan maken mislukt.', { isError: true });
      });
  }

  function openActivityTurfPanel() {
    var ht = SD.huistaken && SD.huistaken.getState ? SD.huistaken.getState() : null;
    var today = (ht && ht.amsterdam_date) || (SD.r06Logica ? SD.r06Logica.getAmsterdamDateParts().dateStr : '');
    var acts = ((ht && ht.activiteiten) || []).filter(function (a) { return a && a.datum >= today; });
    if (!acts.length) {
      SD.dsUi.showToast('Er is vandaag geen huisactiviteit gepland.');
      return;
    }
    var state = SD.offline.getEffectiveState();
    var defProd = SD.productKeuze.getDefaultProduct((state && state.producten) || []) || { naam: 'Bier', prijs_centen: 75, id: null };
    var selActId = acts[0].id;
    var aantal = 1;

    function buildHtml() {
      var act = acts.find(function (a) { return a.id === selActId; }) || acts[0];
      return (
        '<div class="ds-row">' + tile('confetti', 'b') +
          '<span class="grow"><span class="ds-item lijn">' + esc(act.titel) + '</span><span class="ds-sub">' + esc(SD.dsUi.formatShortDate(act.datum)) + '</span></span>' +
        '</div>' +
        '<div class="ds-field"><label>Aantal ' + esc(defProd.naam.toLowerCase()) + '</label>' +
          '<div class="stap">' +
            '<button type="button" id="at-min" aria-label="Eén minder">' + ic('minus') + '</button>' +
            '<output class="num" id="at-out">' + aantal + '</output>' +
            '<button type="button" id="at-plus" aria-label="Eén meer">' + ic('plus') + '</button>' +
          '</div>' +
        '</div>' +
        '<div class="ds-chips one mt">' +
          [1, 2, 4, 6, 12].map(function (n) {
            return '<button type="button" data-at-n="' + n + '" aria-pressed="' + (aantal === n ? 'true' : 'false') + '" class="num">' + n + '</button>';
          }).join('') +
        '</div>' +
        '<p class="ds-sub mt">' + esc(SD.utils.formatEuro(aantal * defProd.prijs_centen)) + ', gedeeld door wie meedrinkt.</p>' +
        '<button type="button" class="ds-btn main wide knop" id="at-save">' + aantal + ' ' + esc(defProd.naam.toLowerCase()) + ' turven</button>'
      );
    }

    function bind(body) {
      body.querySelector('#at-min').addEventListener('click', function () { aantal = Math.max(1, aantal - 1); SD.dsUi.updatePanelContent(buildHtml(), bind); });
      body.querySelector('#at-plus').addEventListener('click', function () { aantal = Math.min(99, aantal + 1); SD.dsUi.updatePanelContent(buildHtml(), bind); });
      body.querySelectorAll('[data-at-n]').forEach(function (b) {
        b.addEventListener('click', function () { aantal = +b.getAttribute('data-at-n'); SD.dsUi.updatePanelContent(buildHtml(), bind); });
      });
      body.querySelector('#at-save').addEventListener('click', function () {
        var btn = body.querySelector('#at-save');
        btn.disabled = true;
        var auth = SD.settings ? SD.settings.getAuthState() : {};
        var effMode = SD.settings ? SD.settings.getDeviceMode() : 'mobiel';
        var bron = effMode === 'ipad' ? 'tablet' : 'telefoon';
        SD.api.addActiviteitTurf(selActId, aantal, SD.utils.generateUuid(), new Date().toISOString(), bron, auth.huisgenootId || null)
          .then(function () { return refreshState(true); })
          .then(function () {
            SD.dsUi.closePanel();
            SD.dsUi.showToast(aantal + ' ' + defProd.naam.toLowerCase() + ' geboekt op activiteit');
          })
          .catch(function (err) {
            btn.disabled = false;
            SD.dsUi.showToast((err && err.message) || 'Boeken mislukt.', { isError: true });
          });
      });
    }

    SD.dsUi.openPanel({ title: 'Voor een activiteit', html: buildHtml(), onRender: bind });
  }

  // --- Telefoon: Turven tab (C1: Turven / Bak tijden / Anytimers) ---

  function renderPhoneTurvenPage(container) {
    var segHtml = SD.ui.renderSegmentedBar({
      items: [
        { id: 'turven', label: 'Turven' },
        { id: 'baktijden', label: 'Bak tijden' },
        { id: 'anytimers', label: 'Anytimers' }
      ],
      activeId: phoneTurfSubtab,
      attrName: 'data-pturf-seg',
      ariaLabel: 'Turven onderdeel'
    });

    var plusBtn = '';
    if (phoneTurfSubtab === 'baktijden') {
      plusBtn = '<button type="button" class="ds-plus" id="pturf-add" aria-label="Tijd toevoegen">' + ic('plus') + '</button>';
    } else if (phoneTurfSubtab === 'anytimers') {
      plusBtn = '<button type="button" class="ds-plus" id="pturf-add" aria-label="Anytimer toevoegen">' + ic('plus') + '</button>';
    }

    container.innerHTML =
      '<header class="ds-top"><h1 class="ds-title">Turven</h1><span class="sp"></span>' + plusBtn + '</header>' +
      (!isOnline ? SD.dsUi.renderOfflineBanner() : '') +
      segHtml +
      '<div id="pturf-body"></div>';

    SD.ui.bindSegmentedBar(container, 'data-pturf-seg', function (next) {
      phoneTurfSubtab = next;
      renderPhoneTurvenPage(container);
    });

    var addBtn = container.querySelector('#pturf-add');
    if (addBtn) {
      addBtn.addEventListener('click', function () {
        if (phoneTurfSubtab === 'baktijden') SD.bakTijden.openAddTimeModal(false);
        else if (phoneTurfSubtab === 'anytimers') SD.anytimers.openAddModal();
      });
    }

    var body = container.querySelector('#pturf-body');
    if (phoneTurfSubtab === 'baktijden') {
      SD.bakTijden.render(body, { mode: 'mobiel' });
      return;
    }
    if (phoneTurfSubtab === 'anytimers') {
      SD.anytimers.render(body, { mode: 'mobiel' });
      return;
    }

    var state = SD.offline.getEffectiveState();
    if (!state) {
      body.innerHTML = loadError
        ? SD.dsUi.renderErrorState('', 'Er is niets kwijt.', 'pt-retry')
        : '<div class="ds-skel" style="height:186px;border-radius:26px"></div>';
      var r = body.querySelector('#pt-retry');
      if (r) r.addEventListener('click', function () { refreshState(true); });
      return;
    }

    var activeProd = ensureSelectedProduct(state);
    var producten = state.producten || [];
    var auth = SD.settings ? SD.settings.getAuthState() : {};
    var myId = auth.huisgenootId;
    var tellingMap = {};
    (state.tellingen || []).forEach(function (t) { tellingMap[t.huisgenoot_id] = t; });
    var myStats = tellingMap[myId] || { totaal_aantal: 0, totaal_centen: 0, per_product: [] };
    var myProdCount = 0;
    var otherParts = [];
    (myStats.per_product || []).forEach(function (pp) {
      if (activeProd && pp.product_id === activeProd.id) myProdCount = pp.aantal || 0;
      else if (pp.aantal > 0) otherParts.push(pp.aantal + ' ' + String(pp.product_naam || '').toLowerCase());
    });
    var monthName = (state.huidige_maand && state.huidige_maand.maand_naam) || '';
    var hasUndo = state.laatste_turf && state.laatste_turf.seconden_over > 0;
    var voorraadActief = SD.productKeuze.isVoorraadActief(state);
    var others = (state.huisgenoten || []).filter(function (h) { return h.id !== myId; });
    var maandTot = state.maandtotaal || { totaal_aantal: 0, totaal_centen: 0 };

    body.innerHTML =
      '<div class="ds-chips one prod" role="group" aria-label="Kies wat je turft">' +
        producten.map(function (p) {
          var isAct = activeProd && p.id === activeProd.id;
          return '<button type="button" data-prod-id="' + esc(p.id) + '" aria-pressed="' + (isAct ? 'true' : 'false') + '">' +
            esc(p.naam) + '<span class="num">' + esc(SD.utils.formatEuro(p.prijs_centen)) + '</span>' +
          '</button>';
        }).join('') +
      '</div>' +
      (myId
        ? '<section class="ds-card big" aria-label="Voor jezelf turven">' +
            '<div class="turf-top">' +
              tile(SD.dsIcons.drinkIcon(activeProd ? activeProd.naam : 'Bier'), 'a', 'big') +
              '<div class="grow">' +
                '<strong class="num">' + myProdCount + '</strong> <span class="ds-item">' + esc((activeProd ? activeProd.naam : 'bier').toLowerCase()) + '</span>' +
                '<div class="ds-sub">' + esc((otherParts.length ? ('en ' + otherParts.join(', ') + ' ') : '') + 'in ' + monthName) + '</div>' +
              '</div>' +
              '<span class="ds-item num">' + esc(SD.utils.formatEuro(myStats.totaal_centen)) + '</span>' +
            '</div>' +
            '<button type="button" class="ds-btn main wide" id="pt-self-turf">' + esc(activeProd ? activeProd.naam : 'Bier') + ' turven</button>' +
            (hasUndo ? '<div class="half"><button type="button" class="ds-btn calm" id="pt-undo">Ongedaan maken</button></div>' : '') +
          '</section>'
        : '') +
      '<h2 class="ds-section">Voor een ander</h2>' +
      '<div class="ds-list">' +
        others.map(function (h) {
          var cnt = tellingMap[h.id] ? tellingMap[h.id].totaal_aantal : 0;
          return '<div class="ds-row">' +
            person(h.naam, h.kleur) +
            '<span class="grow ds-item lijn">' + esc(h.naam) + '</span>' +
            '<span class="tal num">' + cnt + '</span>' +
            '<button type="button" class="ds-btn soft plus1" data-turf-other="' + esc(h.id) + '" aria-label="Turven voor ' + esc(h.naam) + '">+1</button>' +
          '</div>';
        }).join('') +
      '</div>' +
      '<h2 class="ds-section">Van het huis</h2>' +
      '<div class="ds-list">' +
        '<button type="button" class="ds-row" id="pt-act-btn">' + tile('confetti', 'b') + '<span class="grow"><span class="ds-item lijn">Voor een activiteit</span><span class="ds-sub">Samen delen</span></span>' + ic('caret-right') + '</button>' +
        '<button type="button" class="ds-row" id="pt-jaar-btn">' + tile('chart-bar', 'a') + '<span class="grow"><span class="ds-item lijn num">' + esc(SD.utils.formatEuro(maandTot.totaal_centen)) + '</span><span class="ds-sub">' + maandTot.totaal_aantal + ' drankjes in ' + esc(monthName) + '</span></span>' + ic('caret-right') + '</button>' +
        (voorraadActief
          ? '<button type="button" class="ds-row" id="pt-voorraad-btn">' + tile('basket', 'a') + '<span class="grow"><span class="ds-item lijn">Voorraad</span><span class="ds-sub">Aanvullen of bekijken</span></span>' + ic('caret-right') + '</button>'
          : '') +
      '</div>';

    body.querySelectorAll('[data-prod-id]').forEach(function (b) {
      b.addEventListener('click', function () { selectProduct(b.getAttribute('data-prod-id')); });
    });
    var selfBtn = body.querySelector('#pt-self-turf');
    if (selfBtn) selfBtn.addEventListener('click', function () { handleTurf(myId, activeProd); });
    var undoBtn = body.querySelector('#pt-undo');
    if (undoBtn) undoBtn.addEventListener('click', handleUndo);
    body.querySelectorAll('[data-turf-other]').forEach(function (b) {
      b.addEventListener('click', function () { handleTurf(b.getAttribute('data-turf-other'), activeProd); });
    });
    body.querySelector('#pt-act-btn').addEventListener('click', openActivityTurfPanel);
    body.querySelector('#pt-jaar-btn').addEventListener('click', function () { SD.jaaroverzicht.open(); });
    var vrBtn = body.querySelector('#pt-voorraad-btn');
    if (vrBtn) vrBtn.addEventListener('click', function () { SD.voorraad.openModal(); });
  }

  // --- Huis-iPad (F1–F9) ---

  var IPAD_RAIL_ITEMS = [
    ['turven', 'Turven', 'beer-stein'],
    ['baktijden', 'Bak tijden', 'timer'],
    ['anytimers', 'Anytimers', 'lightning'],
    ['taken', 'Taken', 'broom'],
    ['agenda', 'Agenda', 'calendar-blank'],
    ['meer', 'Meer', 'squares-four']
  ];

  function renderIpadRail() {
    var rail = document.getElementById('ipad-rail');
    if (!rail) return;
    rail.innerHTML = IPAD_RAIL_ITEMS.map(function (it) {
      var isAct = currentIpadPage === it[0];
      return '<button type="button" data-ipad-tab="' + it[0] + '"' + (isAct ? ' aria-current="page"' : '') + '>' +
        ic(isAct ? it[2] : (it[2] + '-r')) +
        '<span>' + esc(it[1]) + '</span>' +
      '</button>';
    }).join('');
    rail.querySelectorAll('[data-ipad-tab]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        currentIpadPage = btn.getAttribute('data-ipad-tab');
        if (ipadInactivity) ipadInactivity.touch();
        renderIpad();
      });
    });
  }

  function renderIpadTurven(root) {
    var state = SD.offline.getEffectiveState();
    if (!state) {
      root.innerHTML = loadError
        ? SD.dsUi.renderErrorState('Turven', 'Er is niets kwijt.', 'ip-retry')
        : SD.dsUi.renderSkeleton('Turven', 'vandaag');
      var r = root.querySelector('#ip-retry');
      if (r) r.addEventListener('click', function () { refreshState(true); });
      return;
    }

    var activeProd = ensureSelectedProduct(state);
    var producten = state.producten || [];
    var tellingMap = {};
    (state.tellingen || []).forEach(function (t) { tellingMap[t.huisgenoot_id] = t; });
    var hgs = state.huisgenoten || [];
    var latest = state.laatste_turf && state.laatste_turf.seconden_over > 0 ? state.laatste_turf : null;
    var maandTot = state.maandtotaal || { totaal_aantal: 0, totaal_centen: 0 };
    var parts = SD.utils.getAmsterdamParts();
    var hhmm = parts.hour + ':' + parts.minute;
    var dateStr = parts.weekdayName + ' ' + parts.day + ' ' + parts.monthName;

    var r04 = SD.r04 && SD.r04.getState ? SD.r04.getState() : null;
    var shopCount = r04 ? (r04.boodschappen || []).filter(function (b) { return !b.gekocht_op; }).length : 0;

    var ht = SD.huistaken && SD.huistaken.getState ? SD.huistaken.getState() : null;
    var todayIso = (ht && ht.amsterdam_date) || (SD.r06Logica ? SD.r06Logica.getAmsterdamDateParts().dateStr : '');
    var todayEvents = (SD.agenda && SD.agenda.collectAllEvents)
      ? SD.agenda.collectAllEvents(ht, r04, true, todayIso).filter(function (e) { return e.datum === todayIso; })
      : [];

    root.innerHTML =
      '<div class="kol">' +
        '<div>' +
          '<header class="ds-top">' +
            '<div class="ds-chips one prod">' +
              producten.map(function (p) {
                var isAct = activeProd && p.id === activeProd.id;
                return '<button type="button" data-ip-prod="' + esc(p.id) + '" aria-pressed="' + (isAct ? 'true' : 'false') + '">' +
                  esc(p.naam) + '<span class="num">' + esc(SD.utils.formatEuro(p.prijs_centen)) + '</span>' +
                '</button>';
              }).join('') +
            '</div>' +
          '</header>' +
          (!isOnline ? SD.dsUi.renderOfflineBanner() : '') +
          '<div class="tegels">' +
            hgs.map(function (h) {
              var st = tellingMap[h.id] || { totaal_aantal: 0, totaal_centen: 0 };
              return '<button type="button" class="ds-card' + (flashHgId === h.id ? ' flits' : '') + '" data-ip-turf="' + esc(h.id) + '" aria-label="' + esc((activeProd ? activeProd.naam : 'Bier') + ' turven voor ' + h.naam + ', staat op ' + st.totaal_aantal) + '">' +
                '<b class="tn">' + esc(h.naam) + '</b>' +
                '<strong class="num">' + st.totaal_aantal + '</strong>' +
                '<span class="tv"><span class="ds-sub num">' + esc(SD.utils.formatEuro(st.totaal_centen)) + '</span>' + person(h.naam, h.kleur) + '</span>' +
              '</button>';
            }).join('') +
            '<button type="button" class="ds-card act" id="ip-act-btn">' +
              ic('confetti') +
              '<b>Voor een activiteit</b>' +
              '<span>' + esc(todayEvents.find(function (e) { return e.kind === 'act'; }) ? todayEvents.find(function (e) { return e.kind === 'act'; }).titel : 'Samen delen') + '</span>' +
            '</button>' +
          '</div>' +
        '</div>' +
        '<aside>' +
          '<div class="klok num js-live-clock">' + esc(hhmm) + '</div>' +
          '<p class="ds-item js-live-date" style="margin-bottom:14px">' + esc(dateStr) + '</p>' +
          (latest
            ? '<div class="ds-card undo-card">' +
                '<span class="grow"><span class="ds-sub">Net geturfd</span><span class="ds-item lijn">' + esc(latest.product_naam + ' voor ' + latest.huisgenoot_naam) + '</span></span>' +
                '<button type="button" class="ds-btn calm" id="ip-undo-btn">Ongedaan maken</button>' +
              '</div>'
            : '') +
          '<h2 class="ds-section">Vandaag</h2>' +
          '<div class="ds-list">' +
            (todayEvents.length
              ? todayEvents.slice(0, 3).map(function (e) {
                  return '<div class="ds-row">' + tile(e.icon, e.cat) + '<span class="grow"><span class="ds-item lijn">' + esc(e.titel) + '</span>' + (e.van ? '<span class="ds-sub">' + esc(e.van) + '</span>' : '') + '</span></div>';
                }).join('')
              : '<p class="ds-sub" style="padding:16px 0">Niets gepland</p>') +
          '</div>' +
          '<h2 class="ds-section">Het huis</h2>' +
          '<div class="ds-list">' +
            '<button type="button" class="ds-row" id="ip-shop-btn">' + tile('basket', 'a') + '<span class="grow"><span class="ds-item lijn">Boodschappen</span><span class="ds-sub">' + (shopCount ? (shopCount + ' op de lijst') : 'Alles in huis') + '</span></span>' + ic('caret-right') + '</button>' +
            '<button type="button" class="ds-row" id="ip-jaar-btn">' + tile('chart-bar', 'a') + '<span class="grow"><span class="ds-item lijn num">' + esc(SD.utils.formatEuro(maandTot.totaal_centen)) + '</span><span class="ds-sub">in ' + esc(parts.monthName) + '</span></span>' + ic('caret-right') + '</button>' +
          '</div>' +
        '</aside>' +
      '</div>';

    root.querySelectorAll('[data-ip-prod]').forEach(function (b) {
      b.addEventListener('click', function () { selectProduct(b.getAttribute('data-ip-prod')); });
    });
    root.querySelectorAll('[data-ip-turf]').forEach(function (b) {
      b.addEventListener('click', function () { handleTurf(b.getAttribute('data-ip-turf'), activeProd); });
    });
    var actBtn = root.querySelector('#ip-act-btn');
    if (actBtn) actBtn.addEventListener('click', openActivityTurfPanel);
    var undoBtn = root.querySelector('#ip-undo-btn');
    if (undoBtn) undoBtn.addEventListener('click', handleUndo);
    root.querySelector('#ip-shop-btn').addEventListener('click', function () { SD.r04.openIpadBoodschappenModal(); });
    root.querySelector('#ip-jaar-btn').addEventListener('click', function () { SD.jaaroverzicht.open(); });
  }

  function renderIpad() {
    renderIpadRail();
    var root = document.getElementById('ipad-root');
    if (!root) return;
    if (currentIpadPage === 'turven') renderIpadTurven(root);
    else if (currentIpadPage === 'baktijden') SD.bakTijden.render(root, { mode: 'ipad' });
    else if (currentIpadPage === 'anytimers') SD.anytimers.render(root, { mode: 'ipad' });
    else if (currentIpadPage === 'taken') SD.huistaken.renderIpadHuistakenPage(root);
    else if (currentIpadPage === 'agenda') SD.agenda.renderAgendaPage(root, { mode: 'ipad' });
    else if (currentIpadPage === 'meer') SD.settings.renderSettingsPage(root);
  }

  // --- Hoofd-render ---

  function renderPhone() {
    var nav = document.getElementById('phone-bottom-nav');
    if (nav && SD.ui) SD.ui.renderPhoneBottomNav(nav, currentPhoneView);
    var root = document.getElementById('phone-huistaken-root');
    if (!root) return;

    if (currentPhoneView === 'vandaag') SD.vandaag.render(root);
    else if (currentPhoneView === 'turven') renderPhoneTurvenPage(root);
    else if (currentPhoneView === 'taken') {
      var ts = phoneTakenSubtab;
      phoneTakenSubtab = null;
      SD.huistaken.renderTakenPage(root, ts ? { subtab: ts } : {});
    } else if (currentPhoneView === 'agenda') {
      var ags = phoneAgendaSubtab;
      phoneAgendaSubtab = null;
      SD.agenda.renderAgendaPage(root, ags ? { mode: 'mobiel', subtab: ags } : { mode: 'mobiel' });
    }
    else if (currentPhoneView === 'meer') SD.settings.renderSettingsPage(root);
  }

  function renderAll(opts) {
    var mode = SD.settings ? SD.settings.getDeviceMode() : 'mobiel';
    if (mode === 'macbook') {
      if (ipadInactivity) ipadInactivity.stop();
      if (SD.macbook && SD.macbook.render) SD.macbook.render();
    } else if (mode === 'ipad') {
      if (ipadInactivity) ipadInactivity.start();
      renderIpad();
    } else {
      if (ipadInactivity) ipadInactivity.stop();
      renderPhone();
    }
    if (opts && opts.animateTik) {
      var el = document.getElementById('vandaag-tel');
      if (el) el.classList.add('tik');
    }
  }

  function setPhoneView(view, opts) {
    var o = opts || {};
    currentPhoneView = view;
    if (view === 'turven' && o.subtab) phoneTurfSubtab = o.subtab;
    if (view === 'taken' && o.subtab) phoneTakenSubtab = o.subtab;
    if (view === 'agenda' && o.subtab) phoneAgendaSubtab = o.subtab;
    renderPhone();
    var phoneRoot = document.getElementById('phone-huistaken-root');
    if (phoneRoot) phoneRoot.scrollTop = 0;
    window.scrollTo({ top: 0, behavior: 'auto' });
  }

  // --- Offline wachtrij, data laden & Realtime ---

  function flushOfflineQueue() {
    if (!isOnline || !SD.offline || SD.offline.isCurrentlySyncing()) {
      return Promise.resolve();
    }
    var queue = SD.offline.getPendingQueue();
    if (!queue.length) {
      return Promise.resolve();
    }

    SD.offline.setSyncing(true);
    renderAll();

    var sentCount = 0;

    function next(index) {
      if (index >= queue.length) {
        SD.offline.setSyncing(false);
        renderAll();
        if (sentCount > 0) {
          SD.dsUi.showToast(
            sentCount + ' offline ' + (sentCount === 1 ? 'actie verstuurd' : 'acties verstuurd')
          );
        }
        return refreshState(false);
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
          renderAll();
          return next(index + 1);
        })
        .catch(function (err) {
          if (SD.utils.isNetworkError(err)) {
            isOnline = false;
            SD.offline.setSyncing(false);
            renderAll();
            return;
          }
          // Ongeldig item (bijv. product intussen gedeactiveerd) overslaan zodat wachtrij niet blokkeert
          SD.offline.removePendingByClientId(item.client_id);
          return next(index + 1);
        });
    }

    return next(0);
  }

  function refreshState(force) {
    loadError = false;
    return SD.api.fetchDashboardState()
      .then(function (data) {
        isOnline = true;
        if (isFullDashboardState(data)) {
          SD.offline.setServerState(data);
        }
        renderAll();
        return data;
      })
      .catch(function (err) {
        if (SD.utils.isNetworkError(err)) {
          isOnline = false;
        }
        loadError = !(SD.offline && SD.offline.getEffectiveState());
        renderAll();
        if (force) SD.dsUi.showToast((err && err.message) || 'Kon gegevens niet laden.', { isError: true });
      });
  }

  function refreshAllModules() {
    var quiet = function () {};
    var jobs = [refreshState(false)];
    // Zolang "Ongedaan maken" nog kan, staat een verwijderd item nog op de server: wacht met ophalen,
    // anders springt het even terug in beeld
    if (SD.dsUi && SD.dsUi.hasPendingActions && SD.dsUi.hasPendingActions()) {
      clearTimeout(pendingRefreshTimer);
      pendingRefreshTimer = setTimeout(refreshAllModules, 1500);
      return Promise.all(jobs);
    }
    if (SD.huistaken && SD.huistaken.loadState) jobs.push(SD.huistaken.loadState(null).catch(quiet));
    if (SD.r04 && SD.r04.loadState) jobs.push(SD.r04.loadState(false).catch(quiet));
    if (SD.anytimers && SD.anytimers.getState && SD.anytimers.getState()) jobs.push(SD.anytimers.loadState(true).catch(quiet));
    if (SD.bakTijden && SD.bakTijden.getState && SD.bakTijden.getState()) jobs.push(SD.bakTijden.loadState(true).catch(quiet));
    if (SD.r05 && SD.r05.loadMeldingen) jobs.push(SD.r05.loadMeldingen(false).catch(quiet));
    return Promise.all(jobs);
  }

  function bindGlobalEvents() {
    var phoneNav = document.getElementById('phone-bottom-nav');
    if (phoneNav) {
      phoneNav.addEventListener('click', function (e) {
        var btn = e.target.closest('[data-phone-nav]');
        if (!btn) return;
        setPhoneView(btn.getAttribute('data-phone-nav'));
      });
    }

    ['pointerdown', 'keydown'].forEach(function (ev) {
      document.addEventListener(ev, function () {
        if (ipadInactivity && SD.settings && SD.settings.getDeviceMode() === 'ipad') {
          ipadInactivity.touch();
        }
      }, { passive: true });
    });

    window.addEventListener('online', function () {
      isOnline = true;
      flushOfflineQueue().finally(refreshAllModules);
    });
    window.addEventListener('offline', function () {
      isOnline = false;
      renderAll();
    });

    document.addEventListener('visibilitychange', function () {
      if (document.visibilityState === 'visible' && navigator.onLine !== false) {
        var ready = Promise.resolve();
        if (SD.offline && SD.offline.getPendingTotalCount() > 0) {
          isOnline = true;
          ready = flushOfflineQueue();
        }
        // Pas na het ophalen kijken of er nieuwe vragen zijn
        ready.then(refreshAllModules, refreshAllModules).then(function () {
          if (SD.vandaag && typeof SD.vandaag.checkNewPopups === 'function') SD.vandaag.checkNewPopups();
        });
      }
    });

    if (SD.api && SD.api.subscribeRealtime) {
      try {
        SD.api.subscribeRealtime(function () {
          clearTimeout(realtimeDebounce);
          realtimeDebounce = setTimeout(function () { refreshAllModules(); }, 600);
        });
      } catch (e) {}
    }

    var syncMs = (SD.CONFIG && SD.CONFIG.SYNC_INTERVAL_MS) || 30000;
    var refreshMs = (SD.CONFIG && SD.CONFIG.REFRESH_INTERVAL_MS) || 60000;
    setInterval(function () {
      if (navigator.onLine !== false) {
        if (SD.offline && SD.offline.getPendingTotalCount() > 0) {
          isOnline = true;
          flushOfflineQueue();
        } else {
          refreshState(false);
        }
      }
    }, syncMs);

    setInterval(function () {
      if (navigator.onLine !== false) {
        refreshAllModules();
      }
    }, refreshMs);
  }

  function init() {
    bindGlobalEvents();
    var cached = SD.offline ? SD.offline.getEffectiveState() : null;
    if (cached) renderAll();

    var authProm = (SD.settings && SD.settings.refreshAuthState)
      ? SD.settings.refreshAuthState()
      : Promise.resolve();

    authProm.then(function () {
      if (SD.settings && SD.settings.showOrHideLoginGate) SD.settings.showOrHideLoginGate();
      renderAll();
      if (navigator.onLine !== false && SD.offline && SD.offline.getPendingTotalCount() > 0) {
        isOnline = true;
        flushOfflineQueue().finally(refreshAllModules);
      } else {
        refreshAllModules();
      }
    });
  }

  SD.app = {
    isOnline: function () { return isOnline; },
    setOnline: function (val) { isOnline = !!val; renderAll(); },
    hasLoadError: function () { return loadError; },
    renderAll: renderAll,
    refreshState: refreshState,
    flushOfflineQueue: flushOfflineQueue,
    setPhoneView: setPhoneView,
    handleQuickDefaultTurf: handleQuickDefaultTurf,
    handleUndo: handleUndo,
    openPhoneBoodschappen: function () { if (SD.r04) SD.r04.openBoodschappenPanel(); },
    openPhoneMeldingen: function () { if (SD.r05) SD.r05.openMeldingenPanel(); },
    onAuthChanged: function () {
      if (SD.r05 && SD.r05.resetState) SD.r05.resetState();
      renderAll();
      refreshAllModules();
    },
    onDeviceModeChanged: function () {
      renderAll();
      refreshAllModules();
    },
    // Backwards-compatible stubs voor eventuele legacy aanroepen
    openModal: function (html) {
      SD.dsUi.openPanel({ title: 'Huize Simba', html: html });
    },
    closeModal: function () {
      SD.dsUi.closePanel();
    }
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }

  global.SD = SD;
})(window);
