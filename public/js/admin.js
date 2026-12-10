(function (global) {
  'use strict';

  var SD = global.SD || {};

  var COLOR_PALETTE = [
    '#D96B27', '#C98A3A', '#D9534F', '#C85A7C',
    '#4CAF72', '#2F9E8F', '#3F83A8', '#5D9B59',
    '#D99B26', '#B5633F', '#6B8E7A', '#A67C52'
  ];

  var currentSession = null;
  var isAdminVerified = false;
  var activeTab = 'producten';
  var adminCache = {
    producten: [],
    huisgenoten: [],
    turven: [],
    mutaties: [],
    maandoverzichten: [],
    logs: [],
    accounts: [],
    huistakenState: null,
    meldingLogs: [],
    persoonlijkeMailLogs: [],
    voorraadBijhouden: false,
    anytimersState: null,
    bakState: null,
    r04State: null
  };
  var editingProductId = null;
  var editingHuisgenootId = null;
  var editingActiviteitId = null;
  var selectedHuisgenootColor = COLOR_PALETTE[0];
  var expandedOverzichtId = null;
  var inlineHostContainer = null;
  var voorraadReEnabledNotice = false;
  var pendingHideSoortId = null;
  var pendingDeleteBakTijdId = null;
  var adminBakFilterSoortId = '';

  function updateAdminCornerButton() {
    var btn = document.getElementById('btn-open-admin');
    if (!btn) return;
    if (isAdminVerified) {
      btn.classList.add('is-logged-in');
      btn.textContent = 'Admin (ingelogd)';
    } else {
      btn.classList.remove('is-logged-in');
      btn.textContent = 'Admin';
    }
  }

  function verifyExistingSession() {
    return SD.api
      .getSession()
      .then(function (session) {
        if (!session) {
          currentSession = null;
          isAdminVerified = false;
          updateAdminCornerButton();
          return false;
        }
        return SD.api.checkIsAdmin().then(function (ok) {
          if (ok) {
            currentSession = session;
            isAdminVerified = true;
          } else {
            currentSession = null;
            isAdminVerified = false;
          }
          updateAdminCornerButton();
          return isAdminVerified;
        });
      })
      .catch(function () {
        currentSession = null;
        isAdminVerified = false;
        updateAdminCornerButton();
        return false;
      });
  }

  function openAdmin() {
    if (!SD.app.isOnline()) {
      SD.utils.showToast('Admin werkt alleen als er internetverbinding is.', 'error');
      return;
    }
    verifyExistingSession().then(function (ok) {
      if (ok) {
        loadAndRenderAdminPanel();
      } else {
        renderLoginModal('');
      }
    });
  }

  function renderLoginModal(errorMsg) {
    var html =
      '<div class="modal-header">' +
        '<h2 class="modal-title">Admin inloggen</h2>' +
        '<button type="button" class="modal-close" id="admin-close-btn">Sluiten</button>' +
      '</div>' +
      '<div class="modal-body">' +
        (errorMsg ? '<div class="form-error">' + SD.utils.escapeHtml(errorMsg) + '</div>' : '') +
        '<form id="admin-login-form">' +
          '<div class="form-field">' +
            '<label class="form-label" for="admin-email">E-mailadres</label>' +
            '<input class="form-input" id="admin-email" type="email" autocomplete="username" required placeholder="admin@huizesimba.nl">' +
          '</div>' +
          '<div class="form-field">' +
            '<label class="form-label" for="admin-password">Wachtwoord</label>' +
            '<input class="form-input" id="admin-password" type="password" autocomplete="current-password" required>' +
          '</div>' +
          '<button type="submit" class="btn btn-primary" id="admin-login-submit" style="width:100%;margin-top:6px;">Inloggen</button>' +
        '</form>' +
        '<p class="form-help" style="margin-top:12px;">Alleen het admin-account van Huize Simba kan producten, prijzen, huisgenoten en maandafsluitingen beheren.</p>' +
      '</div>';

    SD.app.openModal(html, 'modal-narrow');

    document.getElementById('admin-close-btn').addEventListener('click', SD.app.closeModal);
    var emailInput = document.getElementById('admin-email');
    if (emailInput) emailInput.focus();

    document.getElementById('admin-login-form').addEventListener('submit', function (e) {
      e.preventDefault();
      var email = document.getElementById('admin-email').value.trim();
      var password = document.getElementById('admin-password').value;
      var submitBtn = document.getElementById('admin-login-submit');
      submitBtn.disabled = true;
      submitBtn.textContent = 'Bezig met inloggen...';

      SD.api
        .signInAdmin(email, password)
        .then(function (session) {
          currentSession = session;
          isAdminVerified = true;
          updateAdminCornerButton();
          loadAndRenderAdminPanel();
        })
        .catch(function (err) {
          renderLoginModal(err.message || 'Inloggen mislukt. Controleer je e-mailadres en wachtwoord.');
        });
    });
  }

  function loadAdminCache() {
    return Promise.all([
      SD.api.adminFetchAllProducten(),
      SD.api.adminFetchAllHuisgenoten(),
      SD.api.adminFetchRecentTurven(25),
      SD.api.adminFetchRecentVoorraadMutaties(15),
      SD.api.adminFetchMaandoverzichten(),
      SD.api.adminFetchMaandafsluitingLogs(25),
      SD.api.adminFetchAccountsStatus().catch(function () { return []; }),
      SD.api.fetchHuistakenState(null).catch(function () { return null; }),
      SD.api.adminFetchMeldingLogs(35).catch(function () { return []; }),
      SD.api.adminFetchPersoonlijkeMailLogs(40).catch(function () { return []; }),
      SD.api.fetchVoorraadBijhouden().catch(function () {
        var eff = SD.offline ? SD.offline.getServerState() : null;
        return !!(eff && eff.voorraad_bijhouden === true);
      }),
      SD.api.fetchAnytimersState().catch(function () { return null; }),
      SD.api.fetchBakState().catch(function () { return null; }),
      SD.api.fetchR04State().catch(function () { return null; })
    ]).then(function (results) {
      adminCache.producten = results[0] || [];
      adminCache.huisgenoten = results[1] || [];
      adminCache.turven = results[2] || [];
      adminCache.mutaties = results[3] || [];
      adminCache.maandoverzichten = results[4] || [];
      adminCache.logs = results[5] || [];
      adminCache.accounts = results[6] || [];
      adminCache.huistakenState = results[7] || null;
      adminCache.meldingLogs = results[8] || [];
      adminCache.persoonlijkeMailLogs = results[9] || [];
      adminCache.voorraadBijhouden = results[10] === true;
      adminCache.anytimersState = results[11] || null;
      adminCache.bakState = results[12] || null;
      adminCache.r04State = results[13] || null;
      return adminCache;
    });
  }

  function loadAndRenderAdminPanel() {
    renderAdminShell('<div style="padding:30px;text-align:center;color:var(--text-secondary);">Admin-gegevens laden...</div>');

    loadAdminCache()
      .then(function () {
        renderCurrentTab();
      })
      .catch(function (err) {
        renderAdminShell('<div class="form-error">Kon admin-gegevens niet laden: ' + SD.utils.escapeHtml(err.message || '') + '</div>');
      });
  }

  function renderAdminShell(bodyHtml) {
    if (inlineHostContainer) {
      inlineHostContainer.innerHTML = '<div id="admin-tab-body">' + bodyHtml + '</div>';
      return;
    }

    var userEmail = (currentSession && currentSession.user && currentSession.user.email) || '';
    var tabs = [
      { id: 'producten', label: 'Producten' },
      { id: 'huisgenoten', label: 'Huisgenoten' },
      { id: 'boodschappen', label: 'Boodschappen' },
      { id: 'huistaken', label: 'Huistaken' },
      { id: 'activiteiten', label: 'Agenda' },
      { id: 'anytimers', label: 'Anytimers' },
      { id: 'baktijden', label: 'Bak-tijden' },
      { id: 'meldingen', label: 'Meldingen' },
      { id: 'correcties', label: 'Correcties' },
      { id: 'maandafsluiting', label: 'Maandafsluiting' }
    ];

    var tabsHtml = '';
    for (var i = 0; i < tabs.length; i++) {
      var t = tabs[i];
      tabsHtml +=
        '<button type="button" class="admin-tab' + (activeTab === t.id ? ' is-active' : '') + '"' +
        ' data-admin-tab="' + t.id + '">' + t.label + '</button>';
    }

    var html =
      '<div class="modal-header">' +
        '<div>' +
          '<h2 class="modal-title">Admin — Huize Simba</h2>' +
          (userEmail ? '<div style="font-size:12px;color:var(--text-muted);margin-top:2px;">Ingelogd als ' + SD.utils.escapeHtml(userEmail) + '</div>' : '') +
        '</div>' +
        '<div style="display:flex;align-items:center;">' +
          '<button type="button" class="btn btn-sm" id="admin-logout-btn" style="margin-right:8px;">Uitloggen</button>' +
          '<button type="button" class="modal-close" id="admin-close-btn">Sluiten</button>' +
        '</div>' +
      '</div>' +
      '<div class="admin-tabs" id="admin-tabs">' + tabsHtml + '</div>' +
      '<div class="modal-body" id="admin-tab-body">' + bodyHtml + '</div>';

    SD.app.openModal(html, 'modal-wide');

    document.getElementById('admin-close-btn').addEventListener('click', SD.app.closeModal);
    document.getElementById('admin-logout-btn').addEventListener('click', function () {
      SD.api.signOutAdmin().then(function () {
        currentSession = null;
        isAdminVerified = false;
        updateAdminCornerButton();
        SD.app.closeModal();
        SD.utils.showToast('Uitgelogd als admin.', 'info');
      });
    });

    document.getElementById('admin-tabs').addEventListener('click', function (e) {
      var btn = e.target.closest('.admin-tab');
      if (!btn) return;
      activeTab = btn.getAttribute('data-admin-tab');
      editingProductId = null;
      editingHuisgenootId = null;
      renderCurrentTab();
    });
  }

  function renderCurrentTab() {
    if (activeTab === 'producten') {
      renderProductenTab();
    } else if (activeTab === 'huisgenoten') {
      renderHuisgenotenTab();
    } else if (activeTab === 'boodschappen') {
      renderBoodschappenTab();
    } else if (activeTab === 'huistaken') {
      renderHuistakenTab();
    } else if (activeTab === 'activiteiten') {
      renderActiviteitenTab();
    } else if (activeTab === 'anytimers') {
      renderAnytimersTab();
    } else if (activeTab === 'baktijden') {
      renderBakTijdenTab();
    } else if (activeTab === 'meldingen') {
      renderMeldingenTab();
    } else if (activeTab === 'correcties') {
      renderCorrectiesTab();
    } else if (activeTab === 'maandafsluiting') {
      renderMaandafsluitingTab();
    }
  }

  // --- TAB 1: PRODUCTEN & PRIJZEN ---

  function renderProductenTab() {
    var voorraadActief = adminCache.voorraadBijhouden === true;
    var editing = null;
    if (editingProductId) {
      for (var k = 0; k < adminCache.producten.length; k++) {
        if (adminCache.producten[k].id === editingProductId) {
          editing = adminCache.producten[k];
          break;
        }
      }
    }

    var listHtml = '';
    for (var i = 0; i < adminCache.producten.length; i++) {
      var p = adminCache.producten[i];
      listHtml +=
        '<div class="admin-list-item' + (p.actief ? '' : ' is-inactive') + '">' +
          '<div class="admin-item-main">' +
            '<div>' +
              '<div class="admin-item-title">' +
                SD.utils.escapeHtml(p.naam) +
                (p.is_standaard ? '<span class="tag tag-orange">Standaard</span>' : '') +
                (!p.actief ? '<span class="tag tag-muted">Inactief</span>' : '') +
              '</div>' +
              '<div class="admin-item-meta tabular">' +
                'Prijs: <strong>' + SD.utils.escapeHtml(SD.utils.formatEuro(p.prijs_centen)) + '</strong>' +
                (voorraadActief
                  ? ' · Voorraad: <strong>' + p.voorraad + '</strong>' +
                    ' · Waarschuwing &le; ' + p.lage_voorraad_drempel +
                    ' · Krat/verpakking: +' + p.standaard_verpakking
                  : '') +
              '</div>' +
            '</div>' +
          '</div>' +
          '<div class="admin-item-actions">' +
            '<button type="button" class="btn btn-sm" data-edit-product="' + SD.utils.escapeHtml(p.id) + '">Bewerken</button>' +
            (!p.is_standaard && p.actief
              ? '<button type="button" class="btn btn-sm" data-default-product="' + SD.utils.escapeHtml(p.id) + '">Maak standaard</button>'
              : '') +
          '</div>' +
        '</div>';
    }

    var nextOrder = adminCache.producten.length + 1;
    var formTitle = editing ? 'Product bewerken: ' + editing.naam : 'Nieuw product toevoegen';

    var toggleCardHtml =
      '<div class="admin-card">' +
        '<div style="display:flex;align-items:center;justify-content:space-between;gap:14px;flex-wrap:wrap;">' +
          '<div style="flex:1;min-width:220px;">' +
            '<h3 class="admin-section-title" style="margin:0 0 4px 0;">Voorraad bijhouden</h3>' +
            '<p class="form-help" style="margin:0;">Als dit uit staat, is nergens in de app voorraad zichtbaar en verandert de voorraad niet bij turven. De bestaande voorraadgegevens blijven bewaard.</p>' +
          '</div>' +
          '<label class="theme-toggle-row" style="gap:10px;padding:8px 12px;border-radius:var(--radius-sm);border:1px solid var(--border-strong);background:var(--bg-elevated);">' +
            '<span style="font-size:14px;font-weight:700;">' + (voorraadActief ? 'Aan' : 'Uit') + '</span>' +
            '<input type="checkbox" class="theme-checkbox" id="admin-toggle-voorraad"' + (voorraadActief ? ' checked' : '') + '>' +
          '</label>' +
        '</div>' +
        (voorraadReEnabledNotice && voorraadActief
          ? '<div class="form-error" style="margin-top:12px;margin-bottom:0;background:var(--amber-soft);border-color:var(--amber);color:var(--text-primary);">' +
              '<strong>Let op:</strong> voorraad bijhouden staat weer aan. De voorraad is sinds het uitzetten niet bijgehouden — tel zo nodig de echte voorraad en stel deze bij onder <em>Correcties &amp; turven</em>.' +
            '</div>'
          : '') +
      '</div>';

    var bodyHtml =
      toggleCardHtml +
      '<div class="admin-card">' +
        '<h3 class="admin-section-title">' + SD.utils.escapeHtml(formTitle) + '</h3>' +
        '<p class="form-help" style="margin:0 0 12px 0;">Een nieuwe prijs geldt alleen voor nieuwe turven. Eerdere turven bewaren altijd de prijs van dat moment.</p>' +
        '<form id="admin-product-form">' +
          '<div class="form-grid">' +
            '<div class="form-field">' +
              '<label class="form-label" for="prod-naam">Naam</label>' +
              '<input class="form-input" id="prod-naam" type="text" required maxlength="60" value="' + SD.utils.escapeHtml(editing ? editing.naam : '') + '" placeholder="Bijv. Radler">' +
            '</div>' +
            '<div class="form-field">' +
              '<label class="form-label" for="prod-prijs">Prijs in euro</label>' +
              '<input class="form-input tabular" id="prod-prijs" type="text" inputmode="decimal" required value="' + SD.utils.escapeHtml(editing ? SD.utils.formatCentenInput(editing.prijs_centen) : '') + '" placeholder="Bijv. 0,52">' +
            '</div>' +
            (voorraadActief
              ? '<div class="form-field">' +
                  '<label class="form-label" for="prod-drempel">Waarschuwing bij voorraad &le;</label>' +
                  '<input class="form-input tabular" id="prod-drempel" type="number" min="0" max="500" required value="' + (editing ? editing.lage_voorraad_drempel : 12) + '">' +
                '</div>' +
                '<div class="form-field">' +
                  '<label class="form-label" for="prod-verpakking">Standaard verpakking (snelle knop)</label>' +
                  '<input class="form-input tabular" id="prod-verpakking" type="number" min="1" max="500" required value="' + (editing ? editing.standaard_verpakking : 24) + '">' +
                '</div>' +
                (!editing
                  ? '<div class="form-field">' +
                      '<label class="form-label" for="prod-voorraad">Beginvoorraad</label>' +
                      '<input class="form-input tabular" id="prod-voorraad" type="number" min="0" max="10000" value="0">' +
                    '</div>'
                  : '')
              : '') +
            '<div class="form-field">' +
              '<label class="form-label" for="prod-volgorde">Volgorde</label>' +
              '<input class="form-input tabular" id="prod-volgorde" type="number" min="1" max="99" required value="' + (editing ? editing.volgorde : nextOrder) + '">' +
            '</div>' +
            '<div class="form-field">' +
              '<label class="form-label" for="prod-actief">Status</label>' +
              '<select class="form-select" id="prod-actief">' +
                '<option value="true"' + (!editing || editing.actief ? ' selected' : '') + '>Actief (zichtbaar op tablet)</option>' +
                '<option value="false"' + (editing && !editing.actief ? ' selected' : '') + '>Inactief (verborgen)</option>' +
              '</select>' +
            '</div>' +
          '</div>' +
          '<div style="display:flex;align-items:center;margin-top:14px;">' +
            '<button type="submit" class="btn btn-primary" style="margin-right:8px;">' + (editing ? 'Wijzigingen opslaan' : 'Product toevoegen') + '</button>' +
            (editing ? '<button type="button" class="btn" id="prod-cancel-edit">Annuleren</button>' : '') +
          '</div>' +
        '</form>' +
      '</div>' +
      '<h3 class="admin-section-title">Bestaande producten</h3>' +
      (listHtml || '<p style="color:var(--text-muted);">Nog geen producten.</p>');

    renderAdminShell(bodyHtml);

    var toggleEl = document.getElementById('admin-toggle-voorraad');
    if (toggleEl) {
      toggleEl.addEventListener('change', function () {
        var nextVal = !!toggleEl.checked;
        var wasOff = !voorraadActief;
        toggleEl.disabled = true;
        SD.api
          .adminSetVoorraadBijhouden(nextVal)
          .then(function () {
            adminCache.voorraadBijhouden = nextVal;
            voorraadReEnabledNotice = nextVal && wasOff;
            if (voorraadReEnabledNotice) {
              SD.utils.showToast('Voorraad bijhouden staat weer aan. De voorraad is sinds het uitzetten niet bijgehouden en moet mogelijk gecorrigeerd worden.', 'info');
            } else {
              SD.utils.showToast(nextVal ? 'Voorraad bijhouden aangezet.' : 'Voorraad bijhouden uitgezet.', 'success');
            }
            var rerender = function () {
              if (SD.macbook && SD.macbook.render && SD.settings && SD.settings.getDeviceMode() === 'macbook') {
                SD.macbook.render();
              } else {
                renderProductenTab();
              }
            };
            // Pas opnieuw tekenen als de nieuwe stand binnen is, anders blijft de zijbalk de oude tekst tonen.
            Promise.resolve(SD.app.refreshState(true)).then(rerender, rerender);
          })
          .catch(function (err) {
            toggleEl.disabled = false;
            toggleEl.checked = voorraadActief;
            SD.utils.showToast(err.message || 'Kon instelling niet opslaan.', 'error');
          });
      });
    }

    var cancelBtn = document.getElementById('prod-cancel-edit');
    if (cancelBtn) {
      cancelBtn.addEventListener('click', function () {
        editingProductId = null;
        renderProductenTab();
      });
    }

    document.getElementById('admin-product-form').addEventListener('submit', function (e) {
      e.preventDefault();
      var naam = document.getElementById('prod-naam').value.trim();
      var prijsCenten = SD.utils.parseEuroToCenten(document.getElementById('prod-prijs').value);
      var drempelEl = document.getElementById('prod-drempel');
      var verpakkingEl = document.getElementById('prod-verpakking');
      var drempel = drempelEl ? parseInt(drempelEl.value, 10) : (editing ? editing.lage_voorraad_drempel : 12);
      var verpakking = verpakkingEl ? parseInt(verpakkingEl.value, 10) : (editing ? editing.standaard_verpakking : 24);
      var volgorde = parseInt(document.getElementById('prod-volgorde').value, 10);
      var actief = document.getElementById('prod-actief').value === 'true';
      var voorraadEl = document.getElementById('prod-voorraad');
      var voorraad = voorraadEl ? parseInt(voorraadEl.value, 10) : (editing ? editing.voorraad : 0);

      if (!naam) {
        SD.utils.showToast('Vul een productnaam in.', 'error');
        return;
      }
      if (prijsCenten === null || prijsCenten < 0) {
        SD.utils.showToast('Vul een geldige prijs in (bijv. 0,52).', 'error');
        return;
      }

      SD.api
        .adminSaveProduct({
          id: editing ? editing.id : null,
          naam: naam,
          prijs_centen: prijsCenten,
          lage_voorraad_drempel: isNaN(drempel) ? 12 : drempel,
          standaard_verpakking: isNaN(verpakking) ? 24 : verpakking,
          volgorde: isNaN(volgorde) ? nextOrder : volgorde,
          actief: actief,
          voorraad: isNaN(voorraad) ? 0 : voorraad
        })
        .then(function () {
          editingProductId = null;
          SD.utils.showToast('Product opgeslagen.', 'success');
          SD.app.refreshState(true);
          loadAndRenderAdminPanel();
        })
        .catch(function (err) {
          SD.utils.showToast(err.message || 'Opslaan mislukt.', 'error');
        });
    });

    var bodyEl = document.getElementById('admin-tab-body');
    bodyEl.addEventListener('click', function (e) {
      var editBtn = e.target.closest('[data-edit-product]');
      if (editBtn) {
        editingProductId = editBtn.getAttribute('data-edit-product');
        renderProductenTab();
        return;
      }
      var defBtn = e.target.closest('[data-default-product]');
      if (defBtn) {
        var pid = defBtn.getAttribute('data-default-product');
        SD.api
          .adminSetDefaultProduct(pid)
          .then(function () {
            SD.utils.showToast('Standaardproduct aangepast.', 'success');
            SD.app.refreshState(true);
            loadAndRenderAdminPanel();
          })
          .catch(function (err) {
            SD.utils.showToast(err.message || 'Kon standaardproduct niet wijzigen.', 'error');
          });
      }
    });
  }

  // --- TAB 2: HUISGENOTEN ---

  function renderHuisgenotenTab() {
    var editing = null;
    if (editingHuisgenootId) {
      for (var k = 0; k < adminCache.huisgenoten.length; k++) {
        if (adminCache.huisgenoten[k].id === editingHuisgenootId) {
          editing = adminCache.huisgenoten[k];
          break;
        }
      }
    }
    selectedHuisgenootColor = editing ? editing.kleur : selectedHuisgenootColor;

    var chipsHtml = '';
    for (var c = 0; c < COLOR_PALETTE.length; c++) {
      var col = COLOR_PALETTE[c];
      chipsHtml +=
        '<button type="button" class="color-chip' + (selectedHuisgenootColor.toUpperCase() === col.toUpperCase() ? ' is-selected' : '') + '"' +
        ' data-pick-color="' + col + '" style="background-color:' + col + ';" aria-label="Kleur ' + col + '"></button>';
    }

    var accMap = {};
    for (var a = 0; a < adminCache.accounts.length; a++) {
      accMap[adminCache.accounts[a].huisgenoot_id] = adminCache.accounts[a];
    }

    var listHtml = '';
    for (var i = 0; i < adminCache.huisgenoten.length; i++) {
      var h = adminCache.huisgenoten[i];
      var acc = accMap[h.id] || null;
      var accTag = '<span class="tag tag-muted">Geen e-mail</span>';
      if (acc && acc.user_id) {
        accTag = '<span class="tag tag-green">Account gekoppeld</span>';
      } else if (acc && acc.email && acc.has_auth_user) {
        accTag = '<span class="tag tag-orange">Wacht op eerste login</span>';
      } else if (acc && acc.email) {
        accTag = '<span class="tag tag-amber">Account aanmaken in Supabase</span>';
      }

      var bdayText = (h.verjaardag_dag != null && h.verjaardag_maand != null && SD.r04Logica)
        ? SD.r04Logica.formatBirthdayDutch(h.verjaardag_dag, h.verjaardag_maand)
        : 'niet ingevuld';

      listHtml +=
        '<div class="admin-list-item' + (h.actief ? '' : ' is-inactive') + '">' +
          '<div class="admin-item-main" style="flex:1 1 260px;">' +
            '<span class="color-swatch" style="background-color:' + SD.utils.escapeHtml(SD.utils.safeTileColor(h.kleur)) + ';"></span>' +
            '<div style="min-width:0;flex:1;">' +
              '<div class="admin-item-title">' +
                SD.utils.escapeHtml(h.naam) +
                (!h.actief ? '<span class="tag tag-muted">Inactief</span>' : '') +
                accTag +
              '</div>' +
              '<div class="admin-item-meta">Plek #' + h.volgorde + ' · Verjaardag: ' + SD.utils.escapeHtml(bdayText) + (acc && acc.push_count ? ' · ' + acc.push_count + ' toestel(len) voor meldingen' : '') + '</div>' +
              '<div style="display:flex;gap:6px;margin-top:8px;max-width:520px;flex-wrap:wrap;">' +
                '<input type="email" class="form-input" style="padding:7px 10px;font-size:13px;flex:1 1 200px;" data-hg-email-input="' + SD.utils.escapeHtml(h.id) + '" value="' + SD.utils.escapeHtml(acc && acc.email ? acc.email : '') + '" placeholder="E-mailadres huisgenoot">' +
                '<button type="button" class="btn btn-sm" data-save-hg-email="' + SD.utils.escapeHtml(h.id) + '">Opslaan</button>' +
                (!(acc && acc.user_id)
                  ? '<button type="button" class="btn btn-sm btn-primary" data-create-hg-account="' + SD.utils.escapeHtml(h.id) + '">Account aanmaken</button>'
                  : '<button type="button" class="btn btn-sm" data-ask-reset-pw="' + SD.utils.escapeHtml(h.id) + '" data-hg-naam="' + SD.utils.escapeHtml(h.naam) + '">Wachtwoord terugzetten</button>') +
              '</div>' +
              '<div class="hidden" data-reset-pw-confirm="' + SD.utils.escapeHtml(h.id) + '" style="margin-top:8px;padding:10px 12px;border-radius:10px;border:1px solid var(--border-subtle);background:var(--bg-elevated);display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;max-width:520px;">' +
                '<span style="font-size:13px;color:var(--text-secondary);">Wachtwoord van <strong>' + SD.utils.escapeHtml(h.naam) + '</strong> terugzetten naar <code>huizesimba</code>?</span>' +
                '<div style="display:flex;gap:6px;">' +
                  '<button type="button" class="btn btn-sm btn-primary" data-confirm-reset-pw="' + SD.utils.escapeHtml(h.id) + '">Ja, terugzetten</button>' +
                  '<button type="button" class="btn btn-sm" data-cancel-reset-pw="' + SD.utils.escapeHtml(h.id) + '">Annuleren</button>' +
                '</div>' +
              '</div>' +
            '</div>' +
          '</div>' +
          '<div class="admin-item-actions">' +
            '<button type="button" class="btn btn-sm" data-edit-hg="' + SD.utils.escapeHtml(h.id) + '">Bewerken</button>' +
          '</div>' +
        '</div>';
    }

    var nextOrder = adminCache.huisgenoten.length + 1;
    var formTitle = editing ? 'Huisgenoot bewerken: ' + editing.naam : 'Nieuwe huisgenoot toevoegen';
    var bdayMonths = (SD.r04Logica && SD.r04Logica.DUTCH_MONTHS) || [];
    var bdayDagOptions = '<option value="">Geen dag</option>';
    for (var bd = 1; bd <= 31; bd++) {
      bdayDagOptions += '<option value="' + bd + '"' + (editing && Number(editing.verjaardag_dag) === bd ? ' selected' : '') + '>' + bd + '</option>';
    }
    var bdayMaandOptions = '<option value="">Geen maand</option>';
    for (var bm = 1; bm <= bdayMonths.length; bm++) {
      bdayMaandOptions += '<option value="' + bm + '"' + (editing && Number(editing.verjaardag_maand) === bm ? ' selected' : '') + '>' + SD.utils.escapeHtml(bdayMonths[bm - 1]) + '</option>';
    }

    var bodyHtml =
      '<div class="admin-card">' +
        '<h3 class="admin-section-title">' + SD.utils.escapeHtml(formTitle) + '</h3>' +
        '<form id="admin-hg-form">' +
          '<div class="form-grid">' +
            '<div class="form-field">' +
              '<label class="form-label" for="hg-naam">Naam</label>' +
              '<input class="form-input" id="hg-naam" type="text" required maxlength="60" value="' + SD.utils.escapeHtml(editing ? editing.naam : '') + '" placeholder="Voornaam">' +
            '</div>' +
            '<div class="form-field">' +
              '<label class="form-label" for="hg-volgorde">Volgorde op scherm</label>' +
              '<input class="form-input tabular" id="hg-volgorde" type="number" min="1" max="99" required value="' + (editing ? editing.volgorde : nextOrder) + '">' +
            '</div>' +
            '<div class="form-field">' +
              '<label class="form-label" for="hg-actief">Status</label>' +
              '<select class="form-select" id="hg-actief">' +
                '<option value="true"' + (!editing || editing.actief ? ' selected' : '') + '>Actief (tegel zichtbaar)</option>' +
                '<option value="false"' + (editing && !editing.actief ? ' selected' : '') + '>Inactief (verhuisd / verborgen)</option>' +
              '</select>' +
            '</div>' +
            '<div class="form-field">' +
              '<label class="form-label" for="hg-kleur-hex">Tegelkleur</label>' +
              '<input class="form-input" id="hg-kleur-hex" type="text" pattern="^#[0-9A-Fa-f]{6}$" required value="' + SD.utils.escapeHtml(selectedHuisgenootColor) + '">' +
            '</div>' +
            '<div class="form-field">' +
              '<label class="form-label" for="hg-bday-dag">Verjaardag — dag (optioneel)</label>' +
              '<select class="form-select" id="hg-bday-dag">' + bdayDagOptions + '</select>' +
            '</div>' +
            '<div class="form-field">' +
              '<label class="form-label" for="hg-bday-maand">Verjaardag — maand (optioneel)</label>' +
              '<select class="form-select" id="hg-bday-maand">' + bdayMaandOptions + '</select>' +
            '</div>' +
            (!editing
              ? '<div class="form-field form-field-full">' +
                  '<label class="form-label" for="hg-email">E-mailadres (optioneel)</label>' +
                  '<input class="form-input" id="hg-email" type="email" maxlength="120" placeholder="naam@voorbeeld.nl">' +
                  '<div class="form-help" style="margin:4px 0 0 0;">Wordt opgeslagen voor maandoverzichten en inloggen. Een account aanmaken doe je daarna met de knop "Account aanmaken".</div>' +
                '</div>'
              : '') +
            '<div class="form-field form-field-full">' +
              '<span class="form-label">Kies een kleur</span>' +
              '<div class="color-picker-row" id="hg-color-chips">' + chipsHtml + '</div>' +
            '</div>' +
          '</div>' +
          '<div style="display:flex;align-items:center;margin-top:10px;">' +
            '<button type="submit" class="btn btn-primary" style="margin-right:8px;">' + (editing ? 'Wijzigingen opslaan' : 'Huisgenoot toevoegen') + '</button>' +
            (editing ? '<button type="button" class="btn" id="hg-cancel-edit">Annuleren</button>' : '') +
          '</div>' +
        '</form>' +
      '</div>' +
      '<h3 class="admin-section-title">Alle huisgenoten (' + adminCache.huisgenoten.length + ')</h3>' +
      listHtml;

    renderAdminShell(bodyHtml);

    var cancelBtn = document.getElementById('hg-cancel-edit');
    if (cancelBtn) {
      cancelBtn.addEventListener('click', function () {
        editingHuisgenootId = null;
        renderHuisgenotenTab();
      });
    }

    document.getElementById('hg-color-chips').addEventListener('click', function (e) {
      var chip = e.target.closest('[data-pick-color]');
      if (!chip) return;
      selectedHuisgenootColor = chip.getAttribute('data-pick-color');
      document.getElementById('hg-kleur-hex').value = selectedHuisgenootColor;
      var allChips = document.querySelectorAll('#hg-color-chips .color-chip');
      for (var j = 0; j < allChips.length; j++) {
        allChips[j].classList.toggle('is-selected', allChips[j] === chip);
      }
    });

    document.getElementById('admin-hg-form').addEventListener('submit', function (e) {
      e.preventDefault();
      var naam = document.getElementById('hg-naam').value.trim();
      var volgorde = parseInt(document.getElementById('hg-volgorde').value, 10);
      var actief = document.getElementById('hg-actief').value === 'true';
      var kleur = document.getElementById('hg-kleur-hex').value.trim();
      var emailEl = document.getElementById('hg-email');
      var emailVal = emailEl ? emailEl.value.trim() : '';

      if (!naam) {
        SD.utils.showToast('Vul een naam in.', 'error');
        return;
      }
      if (!/^#[0-9A-Fa-f]{6}$/.test(kleur)) {
        SD.utils.showToast('Gebruik een geldige kleurcode zoals #F97316.', 'error');
        return;
      }
      if (!editing && emailVal && SD.r01Logic && !SD.r01Logic.isValidEmailAddress(emailVal)) {
        SD.utils.showToast('Vul een geldig e-mailadres in of laat het veld leeg.', 'error');
        return;
      }

      var bdayDagRaw = document.getElementById('hg-bday-dag').value;
      var bdayMaandRaw = document.getElementById('hg-bday-maand').value;
      var bdayHasOne = (!!bdayDagRaw) !== (!!bdayMaandRaw);
      if (bdayHasOne) {
        SD.utils.showToast('Vul zowel dag als maand in voor de verjaardag, of laat beide leeg.', 'error');
        return;
      }
      var bdayCheck = null;
      if (bdayDagRaw && bdayMaandRaw && SD.r04Logica) {
        bdayCheck = SD.r04Logica.isValidBirthday(bdayDagRaw, bdayMaandRaw);
        if (!bdayCheck.ok) {
          SD.utils.showToast(bdayCheck.error, 'error');
          return;
        }
      }

      SD.api
        .adminSaveHuisgenoot({
          id: editing ? editing.id : null,
          naam: naam,
          kleur: kleur,
          volgorde: isNaN(volgorde) ? nextOrder : volgorde,
          actief: actief
        })
        .then(function (savedHg) {
          var tasks = [];
          if (!editing && emailVal && savedHg && savedHg.id) {
            tasks.push(SD.api.adminSetHuisgenootEmail(savedHg.id, emailVal));
          }
          if (savedHg && savedHg.id) {
            tasks.push(SD.api.adminSetVerjaardag(
              savedHg.id,
              bdayCheck ? bdayCheck.dag : null,
              bdayCheck ? bdayCheck.maand : null
            ));
          }
          return Promise.all(tasks);
        })
        .then(function () {
          editingHuisgenootId = null;
          SD.utils.showToast('Huisgenoot opgeslagen.', 'success');
          SD.app.refreshState(true);
          if (SD.r04 && SD.r04.loadState) SD.r04.loadState(true);
          loadAndRenderAdminPanel();
        })
        .catch(function (err) {
          SD.utils.showToast(err.message || 'Opslaan mislukt.', 'error');
        });
    });

    document.getElementById('admin-tab-body').addEventListener('click', function (e) {
      var editBtn = e.target.closest('[data-edit-hg]');
      if (editBtn) {
        editingHuisgenootId = editBtn.getAttribute('data-edit-hg');
        renderHuisgenotenTab();
        return;
      }
      var saveEmailBtn = e.target.closest('[data-save-hg-email]');
      if (saveEmailBtn) {
        var hgId = saveEmailBtn.getAttribute('data-save-hg-email');
        var input = document.querySelector('[data-hg-email-input="' + hgId + '"]');
        var emailVal = input ? input.value.trim() : '';
        saveEmailBtn.disabled = true;
        SD.api
          .adminSetHuisgenootEmail(hgId, emailVal)
          .then(function (res) {
            SD.utils.showToast(res && res.linked ? 'E-mail opgeslagen en direct gekoppeld aan account.' : 'E-mailadres opgeslagen. Klik op "Account aanmaken" om het account aan te maken.', 'success');
            loadAndRenderAdminPanel();
          })
          .catch(function (err) {
            saveEmailBtn.disabled = false;
            SD.utils.showToast(err.message || 'Kon e-mail niet opslaan.', 'error');
          });
        return;
      }
      var createAccBtn = e.target.closest('[data-create-hg-account]');
      if (createAccBtn) {
        var cHgId = createAccBtn.getAttribute('data-create-hg-account');
        var cInput = document.querySelector('[data-hg-email-input="' + cHgId + '"]');
        var cEmail = cInput ? cInput.value.trim() : '';
        if (!cEmail || cEmail.indexOf('@') === -1) {
          SD.utils.showToast('Vul eerst een geldig e-mailadres in.', 'error');
          return;
        }
        createAccBtn.disabled = true;
        createAccBtn.textContent = 'Aanmaken…';
        SD.api
          .adminCreateAccount(cHgId, cEmail, 'huizesimba')
          .then(function (res) {
            SD.utils.showToast((res && res.message) || 'Account aangemaakt met wachtwoord huizesimba.', 'success');
            loadAndRenderAdminPanel();
          })
          .catch(function (err) {
            createAccBtn.disabled = false;
            createAccBtn.textContent = 'Account aanmaken';
            SD.utils.showToast(err.message || 'Account aanmaken mislukt.', 'error');
          });
        return;
      }
      var askResetBtn = e.target.closest('[data-ask-reset-pw]');
      if (askResetBtn) {
        var rHgId = askResetBtn.getAttribute('data-ask-reset-pw');
        var box = document.querySelector('[data-reset-pw-confirm="' + rHgId + '"]');
        if (box) box.classList.remove('hidden');
        return;
      }
      var cancelResetBtn = e.target.closest('[data-cancel-reset-pw]');
      if (cancelResetBtn) {
        var crHgId = cancelResetBtn.getAttribute('data-cancel-reset-pw');
        var cBox = document.querySelector('[data-reset-pw-confirm="' + crHgId + '"]');
        if (cBox) cBox.classList.add('hidden');
        return;
      }
      var confirmResetBtn = e.target.closest('[data-confirm-reset-pw]');
      if (confirmResetBtn) {
        var okHgId = confirmResetBtn.getAttribute('data-confirm-reset-pw');
        confirmResetBtn.disabled = true;
        confirmResetBtn.textContent = 'Terugzetten…';
        SD.api
          .adminResetPassword(okHgId, 'huizesimba')
          .then(function (res) {
            SD.utils.showToast((res && res.message) || 'Wachtwoord teruggezet naar huizesimba.', 'success');
            loadAndRenderAdminPanel();
          })
          .catch(function (err) {
            confirmResetBtn.disabled = false;
            confirmResetBtn.textContent = 'Ja, terugzetten';
            SD.utils.showToast(err.message || 'Wachtwoord terugzetten mislukt.', 'error');
          });
      }
    });
  }

  // --- TAB 3: CORRECTIES & VOORRAAD ---

  function renderCorrectiesTab() {
    var voorraadActief = adminCache.voorraadBijhouden === true;
    var hgOptions = '';
    for (var i = 0; i < adminCache.huisgenoten.length; i++) {
      var h = adminCache.huisgenoten[i];
      hgOptions += '<option value="' + SD.utils.escapeHtml(h.id) + '">' + SD.utils.escapeHtml(h.naam) + (h.actief ? '' : ' (inactief)') + '</option>';
    }

    var prodOptions = '';
    for (var j = 0; j < adminCache.producten.length; j++) {
      var p = adminCache.producten[j];
      prodOptions += '<option value="' + SD.utils.escapeHtml(p.id) + '">' + SD.utils.escapeHtml(p.naam) + ' (' + (voorraadActief ? 'nu ' + p.voorraad + ' op voorraad · ' : '') + SD.utils.escapeHtml(SD.utils.formatEuro(p.prijs_centen)) + ')</option>';
    }

    var turvenHtml = '';
    for (var t = 0; t < adminCache.turven.length; t++) {
      var tr = adminCache.turven[t];
      var hNaam = tr.sd_huisgenoten ? tr.sd_huisgenoten.naam : 'Onbekend';
      var pNaam = tr.sd_producten ? tr.sd_producten.naam : 'Onbekend';
      var undone = !!tr.ongedaan_op;
      var sign = tr.aantal > 0 ? '+' : '';
      turvenHtml +=
        '<div class="admin-list-item' + (undone ? ' is-inactive' : '') + '">' +
          '<div class="admin-item-main">' +
            '<div>' +
              '<div class="admin-item-title">' +
                SD.utils.escapeHtml(hNaam) + ' · ' + sign + tr.aantal + '× ' + SD.utils.escapeHtml(pNaam) +
                ' (' + SD.utils.escapeHtml(SD.utils.formatEuro(tr.aantal * tr.prijs_centen)) + ')' +
                (undone ? '<span class="tag tag-muted">Ongedaan</span>' : '') +
                (tr.bron === 'admin_correctie' ? '<span class="tag tag-amber">Correctie</span>' : '') +
                (tr.bron === 'offline' ? '<span class="tag tag-orange">Offline sync</span>' : '') +
              '</div>' +
              '<div class="admin-item-meta">' +
                SD.utils.escapeHtml(SD.utils.formatDutchDateTime(tr.created_at)) +
                (tr.notitie ? ' · ' + SD.utils.escapeHtml(tr.notitie) : '') +
              '</div>' +
            '</div>' +
          '</div>' +
          (!undone
            ? '<div class="admin-item-actions"><button type="button" class="btn btn-sm btn-danger" data-admin-undo="' + SD.utils.escapeHtml(tr.id) + '">Ongedaan maken</button></div>'
            : '') +
        '</div>';
    }

    var mutatiesHtml = '';
    for (var m = 0; m < adminCache.mutaties.length; m++) {
      var mu = adminCache.mutaties[m];
      var mpNaam = mu.sd_producten ? mu.sd_producten.naam : 'Product';
      var mSign = mu.aantal_delta > 0 ? '+' : '';
      mutatiesHtml +=
        '<div class="admin-list-item">' +
          '<div class="admin-item-main">' +
            '<div>' +
              '<div class="admin-item-title tabular">' +
                SD.utils.escapeHtml(mpNaam) + ': ' + mSign + mu.aantal_delta + ' (nieuw: ' + mu.nieuwe_voorraad + ')' +
                '<span class="tag ' + (mu.bron === 'admin' ? 'tag-amber' : 'tag-green') + '">' + SD.utils.escapeHtml(mu.bron) + '</span>' +
              '</div>' +
              '<div class="admin-item-meta">' +
                SD.utils.escapeHtml(SD.utils.formatDutchDateTime(mu.created_at)) +
                (mu.notitie ? ' · ' + SD.utils.escapeHtml(mu.notitie) : '') +
              '</div>' +
            '</div>' +
          '</div>' +
        '</div>';
    }

    var bodyHtml =
      '<div class="admin-card">' +
        '<h3 class="admin-section-title">Turf-correctie uitvoeren</h3>' +
        '<p class="form-help" style="margin:0 0 12px 0;">Gebruik een negatief getal (bijv. -2) om teveel geturfde drankjes af te trekken, of een positief getal om bij te boeken.</p>' +
        '<form id="admin-correctie-form">' +
          '<div class="form-grid">' +
            '<div class="form-field">' +
              '<label class="form-label" for="corr-hg">Huisgenoot</label>' +
              '<select class="form-select" id="corr-hg">' + hgOptions + '</select>' +
            '</div>' +
            '<div class="form-field">' +
              '<label class="form-label" for="corr-prod">Product</label>' +
              '<select class="form-select" id="corr-prod">' + prodOptions + '</select>' +
            '</div>' +
            '<div class="form-field">' +
              '<label class="form-label" for="corr-aantal">Aantal (+ of -)</label>' +
              '<input class="form-input tabular" id="corr-aantal" type="number" required value="-1" min="-200" max="200">' +
            '</div>' +
            '<div class="form-field">' +
              '<label class="form-label" for="corr-notitie">Reden (optioneel)</label>' +
              '<input class="form-input" id="corr-notitie" type="text" placeholder="Bijv. per ongeluk te vaak getikt">' +
            '</div>' +
          '</div>' +
          (voorraadActief
            ? '<label style="display:flex;align-items:center;margin-top:12px;font-size:14px;color:var(--text-secondary);">' +
                '<input type="checkbox" id="corr-voorraad" style="margin-right:8px;width:18px;height:18px;">' +
                'Voorraad ook mee aanpassen' +
              '</label>'
            : '') +
          '<button type="submit" class="btn btn-primary" style="margin-top:12px;">Correctie toepassen</button>' +
        '</form>' +
      '</div>' +

      (voorraadActief
        ? '<div class="admin-card">' +
            '<h3 class="admin-section-title">Exacte voorraad instellen (na tellen)</h3>' +
            '<form id="admin-set-voorraad-form">' +
              '<div class="form-grid">' +
                '<div class="form-field">' +
                  '<label class="form-label" for="sv-prod">Product</label>' +
                  '<select class="form-select" id="sv-prod">' + prodOptions + '</select>' +
                '</div>' +
                '<div class="form-field">' +
                  '<label class="form-label" for="sv-aantal">Getelde totale voorraad</label>' +
                  '<input class="form-input tabular" id="sv-aantal" type="number" min="0" max="10000" required placeholder="Bijv. 36">' +
                '</div>' +
                '<div class="form-field form-field-full">' +
                  '<label class="form-label" for="sv-notitie">Notitie (optioneel)</label>' +
                  '<input class="form-input" id="sv-notitie" type="text" placeholder="Bijv. Kratjes geteld in de gang">' +
                '</div>' +
              '</div>' +
              '<button type="submit" class="btn btn-primary" style="margin-top:12px;">Voorraad opslaan</button>' +
            '</form>' +
          '</div>'
        : '') +

      '<h3 class="admin-section-title">Laatste 25 turven (ook na 10 min ongedaan te maken)</h3>' +
      (turvenHtml || '<p style="color:var(--text-muted);">Nog geen turven.</p>') +

      (voorraadActief
        ? '<h3 class="admin-section-title" style="margin-top:18px;">Laatste voorraadwijzigingen</h3>' +
          (mutatiesHtml || '<p style="color:var(--text-muted);">Nog geen voorraadwijzigingen.</p>')
        : '');

    renderAdminShell(bodyHtml);

    document.getElementById('admin-correctie-form').addEventListener('submit', function (e) {
      e.preventDefault();
      var hgId = document.getElementById('corr-hg').value;
      var prodId = document.getElementById('corr-prod').value;
      var aantal = parseInt(document.getElementById('corr-aantal').value, 10);
      var notitie = document.getElementById('corr-notitie').value.trim();
      var pasVoorraadEl = document.getElementById('corr-voorraad');
      var pasVoorraad = voorraadActief && pasVoorraadEl ? pasVoorraadEl.checked : false;

      if (isNaN(aantal) || aantal === 0) {
        SD.utils.showToast('Vul een getal ongelijk aan 0 in.', 'error');
        return;
      }

      SD.api
        .adminCorrectieTurf(hgId, prodId, aantal, notitie, pasVoorraad)
        .then(function () {
          SD.utils.showToast('Correctie opgeslagen.', 'success');
          SD.app.refreshState(true);
          loadAndRenderAdminPanel();
        })
        .catch(function (err) {
          SD.utils.showToast(err.message || 'Correctie mislukt.', 'error');
        });
    });

    var setVoorraadForm = document.getElementById('admin-set-voorraad-form');
    if (setVoorraadForm) {
      setVoorraadForm.addEventListener('submit', function (e) {
        e.preventDefault();
        var prodId = document.getElementById('sv-prod').value;
        var aantal = parseInt(document.getElementById('sv-aantal').value, 10);
        var notitie = document.getElementById('sv-notitie').value.trim();

        if (isNaN(aantal) || aantal < 0) {
          SD.utils.showToast('Vul een geldig aantal (0 of hoger) in.', 'error');
          return;
        }

        SD.api
          .adminSetVoorraad(prodId, aantal, notitie)
          .then(function () {
            SD.utils.showToast('Voorraad bijgewerkt naar ' + aantal + '.', 'success');
            SD.app.refreshState(true);
            loadAndRenderAdminPanel();
          })
          .catch(function (err) {
            SD.utils.showToast(err.message || 'Kon voorraad niet opslaan.', 'error');
          });
      });
    }

    document.getElementById('admin-tab-body').addEventListener('click', function (e) {
      var undoBtn = e.target.closest('[data-admin-undo]');
      if (!undoBtn) return;
      var tid = undoBtn.getAttribute('data-admin-undo');
      undoBtn.disabled = true;
      SD.api
        .adminUndoTurf(tid)
        .then(function () {
          SD.utils.showToast('Turf ongedaan gemaakt.', 'success');
          SD.app.refreshState(true);
          loadAndRenderAdminPanel();
        })
        .catch(function (err) {
          undoBtn.disabled = false;
          SD.utils.showToast(err.message || 'Ongedaan maken mislukt.', 'error');
        });
    });
  }

  // --- TAB 4: MAANDAFSLUITING ---

  function statusTag(status, labelPrefix) {
    var cls = 'tag-muted';
    var txt = status || 'onbekend';
    if (status === 'sent' || status === 'synced' || status === 'success') {
      cls = 'tag-green';
      txt = status === 'sent' ? 'verstuurd' : (status === 'synced' ? 'bijgewerkt' : 'gelukt');
    } else if (status === 'failed') {
      cls = 'tag-red';
      txt = 'mislukt';
    } else if (status === 'partial' || status === 'pending' || status === 'skipped') {
      cls = 'tag-amber';
      txt = status === 'skipped' ? 'niet ingesteld' : (status === 'pending' ? 'wachtend' : 'gedeeltelijk');
    } else if (status === 'already_closed') {
      cls = 'tag-muted';
      txt = 'al afgesloten';
    }
    return '<span class="tag ' + cls + '">' + SD.utils.escapeHtml((labelPrefix ? labelPrefix + ': ' : '') + txt) + '</span>';
  }

  function renderMaandafsluitingTab() {
    var nowParts = SD.utils.getAmsterdamParts();
    var prevYear = nowParts.month === 1 ? nowParts.year - 1 : nowParts.year;
    var prevMonth = nowParts.month === 1 ? 12 : nowParts.month - 1;

    var monthOptions = '';
    for (var offset = 0; offset < 6; offset++) {
      var m = nowParts.month - offset;
      var y = nowParts.year;
      while (m <= 0) {
        m += 12;
        y -= 1;
      }
      var isPrev = (y === prevYear && m === prevMonth);
      var label = SD.utils.capitalize(SD.utils.DUTCH_MONTHS[m - 1]) + ' ' + y + (offset === 0 ? ' (lopende maand)' : (isPrev ? ' (vorige maand)' : ''));
      monthOptions += '<option value="' + y + '-' + m + '"' + (isPrev ? ' selected' : '') + '>' + SD.utils.escapeHtml(label) + '</option>';
    }

    var overzichtenHtml = '';
    for (var i = 0; i < adminCache.maandoverzichten.length; i++) {
      var ov = adminCache.maandoverzichten[i];
      var mNaam = SD.utils.capitalize(SD.utils.DUTCH_MONTHS[ov.maand - 1] || '') + ' ' + ov.jaar;
      var isExp = expandedOverzichtId === ov.id;
      overzichtenHtml +=
        '<div class="admin-card">' +
          '<div style="display:flex;align-items:flex-start;justify-content:space-between;flex-wrap:wrap;">' +
            '<div style="margin-bottom:8px;">' +
              '<div class="admin-item-title">' +
                SD.utils.escapeHtml(mNaam) + ' · ' + SD.utils.escapeHtml(SD.utils.formatEuro(ov.totaal_centen)) +
                ' (' + ov.totaal_aantal + ' stuks)' +
              '</div>' +
              '<div class="admin-item-meta" style="margin-top:4px;">' +
                'Afgesloten op ' + SD.utils.escapeHtml(SD.utils.formatDutchDateTime(ov.afgesloten_op)) +
                ' ' + statusTag(ov.mail_status, 'Mail') +
                ' ' + statusTag(ov.sheet_status, 'Sheet') +
              '</div>' +
              (ov.mail_fout ? '<div style="font-size:12px;color:#FCA5A5;margin-top:4px;">Mail-fout: ' + SD.utils.escapeHtml(ov.mail_fout) + '</div>' : '') +
              (ov.sheet_fout ? '<div style="font-size:12px;color:#FCA5A5;margin-top:4px;">Sheet-fout: ' + SD.utils.escapeHtml(ov.sheet_fout) + '</div>' : '') +
            '</div>' +
            '<div class="admin-item-actions">' +
              '<button type="button" class="btn btn-sm" data-resend-mail="' + ov.jaar + '-' + ov.maand + '">Fiscus-mail opnieuw</button>' +
              '<button type="button" class="btn btn-sm" data-resend-personal="' + ov.jaar + '-' + ov.maand + '">Persoonlijke mails opnieuw</button>' +
              '<button type="button" class="btn btn-sm" data-resync-sheet="' + ov.jaar + '-' + ov.maand + '">Sheet opnieuw</button>' +
              '<button type="button" class="btn btn-sm" data-toggle-preview="' + SD.utils.escapeHtml(ov.id) + '">' + (isExp ? 'Verberg tekst' : 'Bekijk tekst') + '</button>' +
            '</div>' +
          '</div>' +
          (isExp
            ? '<div style="margin-top:10px;">' +
                '<div class="form-label">Wie Betaalt Wat-overzicht</div>' +
                '<pre class="pre-box">' + SD.utils.escapeHtml(ov.wbw_tekst || '') + '</pre>' +
                '<div class="form-label" style="margin-top:12px;display:flex;justify-content:space-between;align-items:center;">' +
                  '<span>Groepsapp-bericht</span>' +
                  '<button type="button" class="btn btn-sm" data-copy-wa="' + SD.utils.escapeHtml(ov.id) + '">Kopieer bericht</button>' +
                '</div>' +
                '<pre class="pre-box">' + SD.utils.escapeHtml(ov.groepsapp_tekst || '') + '</pre>' +
              '</div>'
            : '') +
        '</div>';
    }

    var logsHtml = '';
    for (var l = 0; l < adminCache.logs.length; l++) {
      var lg = adminCache.logs[l];
      logsHtml +=
        '<div class="admin-list-item">' +
          '<div class="admin-item-main">' +
            '<div>' +
              '<div class="admin-item-title">' +
                SD.utils.escapeHtml(lg.maand_sleutel) + ' · ' + SD.utils.escapeHtml(lg.actie) +
                statusTag(lg.status, '') +
              '</div>' +
              '<div class="admin-item-meta">' +
                SD.utils.escapeHtml(SD.utils.formatDutchDateTime(lg.created_at)) +
                (lg.details ? ' — ' + SD.utils.escapeHtml(lg.details) : '') +
              '</div>' +
            '</div>' +
          '</div>' +
        '</div>';
    }

    var pMailHtml = '';
    for (var pm = 0; pm < adminCache.persoonlijkeMailLogs.length; pm++) {
      var pl = adminCache.persoonlijkeMailLogs[pm];
      var pmParts = String(pl.maand_sleutel || '').split('-');
      pMailHtml +=
        '<div class="admin-list-item">' +
          '<div class="admin-item-main">' +
            '<div>' +
              '<div class="admin-item-title">' +
                SD.utils.escapeHtml(pl.maand_sleutel) + ' · ' + SD.utils.escapeHtml(pl.huisgenoot_naam) +
                statusTag(pl.status, '') +
              '</div>' +
              '<div class="admin-item-meta">' +
                SD.utils.escapeHtml(SD.utils.formatDutchDateTime(pl.created_at)) +
                (pl.email ? ' · ' + SD.utils.escapeHtml(pl.email) : '') +
                (pl.fout ? ' — ' + SD.utils.escapeHtml(pl.fout) : '') +
              '</div>' +
            '</div>' +
          '</div>' +
          (pl.huisgenoot_id && pmParts.length === 2
            ? '<div class="admin-item-actions"><button type="button" class="btn btn-sm" data-resend-personal-one="' + pmParts[0] + '-' + parseInt(pmParts[1], 10) + '" data-hg-id="' + SD.utils.escapeHtml(pl.huisgenoot_id) + '">Opnieuw sturen</button></div>'
            : '') +
        '</div>';
    }

    var bodyHtml =
      '<div class="admin-card">' +
        '<h3 class="admin-section-title">Handmatige maandafsluiting starten</h3>' +
        '<p class="form-help" style="margin:0 0 12px 0;">Op de 1e van elke maand draait dit automatisch via Vercel Cron. Alle mails vertrekken vanaf <code>huizesimba2@gmail.com</code>: de fiscus-mail naar de fiscus (Lars) én het persoonlijke maandoverzicht (incl. jaartotaal) naar elke huisgenoot met een e-mailadres.</p>' +
        '<div id="mc-status-box"></div>' +
        '<form id="admin-close-month-form">' +
          '<div class="form-grid">' +
            '<div class="form-field">' +
              '<label class="form-label" for="mc-month-select">Kies maand</label>' +
              '<select class="form-select" id="mc-month-select">' + monthOptions + '</select>' +
            '</div>' +
            '<div class="form-field" style="justify-content:flex-end;">' +
              '<button type="submit" class="btn btn-primary" id="mc-submit-btn">Maand afsluiten &amp; versturen</button>' +
            '</div>' +
          '</div>' +
        '</form>' +
      '</div>' +

      '<h3 class="admin-section-title">Afgesloten maanden</h3>' +
      (overzichtenHtml || '<p style="color:var(--text-muted);">Nog geen maanden afgesloten.</p>') +

      '<h3 class="admin-section-title" style="margin-top:18px;">Persoonlijke maandoverzichten (logboek)</h3>' +
      (pMailHtml || '<p style="color:var(--text-muted);">Nog geen persoonlijke mails verstuurd.</p>') +

      '<h3 class="admin-section-title" style="margin-top:18px;">Logboek maandafsluiting</h3>' +
      (logsHtml || '<p style="color:var(--text-muted);">Nog geen logregels.</p>');

    renderAdminShell(bodyHtml);

    function runMonthlyAction(action, year, month, btnEl, huisgenootId) {
      var origText = btnEl ? btnEl.textContent : '';
      if (btnEl) {
        btnEl.disabled = true;
        btnEl.textContent = 'Bezig...';
      }
      var statusBox = document.getElementById('mc-status-box');
      if (statusBox) statusBox.innerHTML = '';

      SD.api
        .adminTriggerMonthlyClose(action, year, month, huisgenootId || null)
        .then(function (res) {
          SD.utils.showToast(res.message || 'Actie uitgevoerd.', res.status === 'failed' ? 'error' : 'success');
          loadAndRenderAdminPanel();
        })
        .catch(function (err) {
          if (btnEl) {
            btnEl.disabled = false;
            btnEl.textContent = origText;
          }
          if (statusBox) {
            statusBox.innerHTML = '<div class="form-error">' + SD.utils.escapeHtml(err.message || 'Mislukt.') + '</div>';
          }
          SD.utils.showToast(err.message || 'Actie mislukt.', 'error');
        });
    }

    document.getElementById('admin-close-month-form').addEventListener('submit', function (e) {
      e.preventDefault();
      var val = document.getElementById('mc-month-select').value.split('-');
      var y = parseInt(val[0], 10);
      var m = parseInt(val[1], 10);
      runMonthlyAction('manual_close', y, m, document.getElementById('mc-submit-btn'));
    });

    document.getElementById('admin-tab-body').addEventListener('click', function (e) {
      var mailBtn = e.target.closest('[data-resend-mail]');
      if (mailBtn) {
        var mp = mailBtn.getAttribute('data-resend-mail').split('-');
        runMonthlyAction('resend_mail', parseInt(mp[0], 10), parseInt(mp[1], 10), mailBtn);
        return;
      }
      var persBtn = e.target.closest('[data-resend-personal]');
      if (persBtn) {
        var pp = persBtn.getAttribute('data-resend-personal').split('-');
        runMonthlyAction('resend_personal_mails', parseInt(pp[0], 10), parseInt(pp[1], 10), persBtn);
        return;
      }
      var persOneBtn = e.target.closest('[data-resend-personal-one]');
      if (persOneBtn) {
        var po = persOneBtn.getAttribute('data-resend-personal-one').split('-');
        runMonthlyAction('resend_personal_mails', parseInt(po[0], 10), parseInt(po[1], 10), persOneBtn, persOneBtn.getAttribute('data-hg-id'));
        return;
      }
      var sheetBtn = e.target.closest('[data-resync-sheet]');
      if (sheetBtn) {
        var sp = sheetBtn.getAttribute('data-resync-sheet').split('-');
        runMonthlyAction('resync_sheet', parseInt(sp[0], 10), parseInt(sp[1], 10), sheetBtn);
        return;
      }
      var prevBtn = e.target.closest('[data-toggle-preview]');
      if (prevBtn) {
        var oid = prevBtn.getAttribute('data-toggle-preview');
        expandedOverzichtId = expandedOverzichtId === oid ? null : oid;
        renderMaandafsluitingTab();
        return;
      }
      var copyBtn = e.target.closest('[data-copy-wa]');
      if (copyBtn) {
        var cid = copyBtn.getAttribute('data-copy-wa');
        for (var q = 0; q < adminCache.maandoverzichten.length; q++) {
          if (adminCache.maandoverzichten[q].id === cid) {
            var txt = adminCache.maandoverzichten[q].groepsapp_tekst || '';
            if (navigator.clipboard && navigator.clipboard.writeText) {
              navigator.clipboard.writeText(txt).then(function () {
                SD.utils.showToast('Groepsapp-bericht gekopieerd!', 'success');
              });
            }
            break;
          }
        }
      }
    });
  }

  // --- TAB 5: HUISTAKEN & ROOSTER ---

  function renderHuistakenTab() {
    var st = adminCache.huistakenState;
    if (!st || !st.config) {
      renderAdminShell('<div class="form-error">De huistaken-tabellen staan nog niet in Supabase. Voer eerst <code>app/supabase/migration_huistaken.sql</code> uit in de Supabase SQL Editor.</div>');
      return;
    }

    var cfg = st.config;
    var hgMap = {};
    (adminCache.huisgenoten || []).forEach(function (h) { hgMap[h.id] = h; });

    // Volgorde-lijst
    var orderIds = (cfg.huisgenoot_volgorde || []).slice();
    var orderHtml = '';
    for (var i = 0; i < orderIds.length; i++) {
      var h = hgMap[orderIds[i]];
      orderHtml +=
        '<div class="admin-list-item">' +
          '<div class="admin-item-title">' + (i + 1) + '. ' + SD.utils.escapeHtml(h ? h.naam : orderIds[i]) + '</div>' +
          '<div class="admin-item-actions">' +
            '<button type="button" class="btn btn-sm" data-move-order="' + i + '" data-dir="-1"' + (i === 0 ? ' disabled' : '') + '>Omhoog</button>' +
            '<button type="button" class="btn btn-sm" data-move-order="' + i + '" data-dir="1"' + (i === orderIds.length - 1 ? ' disabled' : '') + '>Omlaag</button>' +
          '</div>' +
        '</div>';
    }

    // Vaste ruilen
    var vasteHtml = '';
    var vasteList = st.vaste_ruilen || [];
    for (var v = 0; v < vasteList.length; v++) {
      var vr = vasteList[v];
      var pA = hgMap[vr.huisgenoot_a_id];
      var pB = hgMap[vr.huisgenoot_b_id];
      vasteHtml +=
        '<div class="admin-list-item">' +
          '<div>' +
            '<div class="admin-item-title">' + SD.utils.escapeHtml((pA ? pA.naam : '?') + ' \u2194 ' + (pB ? pB.naam : '?')) +
              (vr.actief ? '<span class="tag tag-green">Aan</span>' : '<span class="tag tag-muted">Uit</span>') +
            '</div>' +
            '<div class="admin-item-meta">Vanaf ma ' + SD.utils.escapeHtml(vr.vanaf_week) + (vr.notitie ? ' · ' + SD.utils.escapeHtml(vr.notitie) : '') + '</div>' +
          '</div>' +
          '<div class="admin-item-actions">' +
            '<button type="button" class="btn btn-sm" data-toggle-vaste="' + SD.utils.escapeHtml(vr.id) + '" data-next-state="' + (vr.actief ? 'false' : 'true') + '">' +
              (vr.actief ? 'Uitzetten' : 'Aanzetten') +
            '</button>' +
          '</div>' +
        '</div>';
    }

    // Taken, uitvoerdagen en beschrijvingen bewerken
    var DAY_CHOICES = [
      { v: 1, l: 'Ma' }, { v: 2, l: 'Di' }, { v: 3, l: 'Wo' },
      { v: 4, l: 'Do' }, { v: 5, l: 'Vr' }, { v: 6, l: 'Za' }, { v: 7, l: 'Zo' }
    ];
    var takenHtml = '';
    var taken = st.taken || [];
    for (var t = 0; t < taken.length; t++) {
      var tk = taken[t];
      if (tk.is_vrij) continue;
      var linesStr = Array.isArray(tk.beschrijving) ? tk.beschrijving.join('\n') : '';
      var curDays = Array.isArray(tk.uitvoerdagen) && tk.uitvoerdagen.length ? tk.uitvoerdagen : (tk.is_vuilnis ? [1, 5] : [1]);
      var dayChecksHtml = DAY_CHOICES.map(function (dc) {
        var chk = curDays.indexOf(dc.v) !== -1 ? ' checked' : '';
        return '<label style="display:inline-flex;align-items:center;gap:4px;margin-right:10px;font-size:13px;">' +
          '<input type="checkbox" name="uitvoerdag" value="' + dc.v + '"' + chk + '> ' + dc.l +
        '</label>';
      }).join('');
      takenHtml +=
        '<form class="admin-card" data-save-taak-form="' + SD.utils.escapeHtml(tk.id) + '">' +
          '<div class="form-field">' +
            '<label class="form-label">Taaknaam</label>' +
            '<input class="form-input" name="naam" value="' + SD.utils.escapeHtml(tk.naam) + '" required>' +
          '</div>' +
          '<div class="form-field">' +
            '<label class="form-label">Uitvoerdag(en) voor de agenda</label>' +
            '<div>' + dayChecksHtml + '</div>' +
          '</div>' +
          '<div class="form-field">' +
            '<label class="form-label">Beschrijving (één punt per regel)</label>' +
            '<textarea class="form-textarea" name="beschrijving">' + SD.utils.escapeHtml(linesStr) + '</textarea>' +
          '</div>' +
          '<button type="submit" class="btn btn-sm btn-primary">Taak opslaan</button>' +
        '</form>';
    }

    var bodyHtml =
      '<div class="admin-card">' +
        '<h3 class="admin-section-title">Huidige week corrigeren &amp; Admin-ruil (12 weken)</h3>' +
        '<p class="form-help" style="margin:0 0 10px 0;">Open het checker-overzicht om statussen te corrigeren, of voer een directe admin-ruil uit (staat direct vast zonder goedkeuring).</p>' +
        '<div style="display:flex;gap:8px;flex-wrap:wrap;">' +
          '<button type="button" class="btn btn-primary" id="admin-open-checker">Checker-overzicht openen</button>' +
          '<button type="button" class="btn" id="admin-open-swap">Admin-ruil uitvoeren (12 weken)</button>' +
        '</div>' +
      '</div>' +

      '<div class="admin-card">' +
        '<h3 class="admin-section-title">Startweek van het rooster</h3>' +
        '<form id="admin-startweek-form" style="display:flex;gap:10px;align-items:flex-end;flex-wrap:wrap;">' +
          '<div class="form-field" style="margin-bottom:0;flex:1 1 200px;">' +
            '<label class="form-label" for="rooster-start-date">Startmaandag (week 0)</label>' +
            '<input class="form-input" id="rooster-start-date" type="date" value="' + SD.utils.escapeHtml(cfg.start_maandag) + '" required>' +
          '</div>' +
          '<button type="submit" class="btn btn-primary">Startweek opslaan</button>' +
        '</form>' +
      '</div>' +

      '<div class="admin-card">' +
        '<h3 class="admin-section-title">Vaste ruilen (bijv. Aimee \u2194 Sophie)</h3>' +
        '<p class="form-help" style="margin:0 0 10px 0;">Een vaste ruil wisselt twee huisgenoten elke week vanaf de ingestelde datum.</p>' +
        (vasteHtml || '<p style="color:var(--text-muted);">Geen vaste ruilen ingesteld.</p>') +
      '</div>' +

      '<div class="admin-card">' +
        '<h3 class="admin-section-title">Startvolgorde huisgenoten</h3>' +
        '<p class="form-help" style="margin:0 0 10px 0;">Bepaalt wie op week 0 bij keuken 1 t/m checker staat.</p>' +
        orderHtml +
      '</div>' +

      '<h3 class="admin-section-title">Beschrijvingen per huistaak</h3>' +
      takenHtml;

    renderAdminShell(bodyHtml);

    document.getElementById('admin-open-checker').addEventListener('click', function () {
      if (SD.huistaken && SD.huistaken.openCheckerModal) {
        SD.huistaken.openCheckerModal(st.huidige_week_maandag);
      }
    });

    var adminSwapBtn = document.getElementById('admin-open-swap');
    if (adminSwapBtn) {
      adminSwapBtn.addEventListener('click', function () {
        if (SD.huistaken && SD.huistaken.openSwapWizard) {
          SD.huistaken.openSwapWizard({ isAdmin: true });
        }
      });
    }

    document.getElementById('admin-startweek-form').addEventListener('submit', function (e) {
      e.preventDefault();
      var startVal = document.getElementById('rooster-start-date').value;
      SD.api
        .adminSaveRoosterConfig({ start_maandag: startVal })
        .then(function () {
          SD.utils.showToast('Startweek opgeslagen.', 'success');
          if (SD.huistaken) SD.huistaken.loadState(null);
          loadAndRenderAdminPanel();
        })
        .catch(function (err) { SD.utils.showToast(err.message || 'Opslaan mislukt.', 'error'); });
    });

    var bodyEl = document.getElementById('admin-tab-body');
    bodyEl.addEventListener('click', function (e) {
      var moveBtn = e.target.closest('[data-move-order]');
      if (moveBtn) {
        var idx = parseInt(moveBtn.getAttribute('data-move-order'), 10);
        var dir = parseInt(moveBtn.getAttribute('data-dir'), 10);
        var nextIdx = idx + dir;
        if (nextIdx < 0 || nextIdx >= orderIds.length) return;
        var copy = orderIds.slice();
        var tmp = copy[idx];
        copy[idx] = copy[nextIdx];
        copy[nextIdx] = tmp;
        SD.api
          .adminSaveRoosterConfig({ huisgenoot_volgorde: copy })
          .then(function () {
            SD.utils.showToast('Volgorde bijgewerkt.', 'success');
            if (SD.huistaken) SD.huistaken.loadState(null);
            loadAndRenderAdminPanel();
          })
          .catch(function (err) { SD.utils.showToast(err.message || 'Volgorde opslaan mislukt.', 'error'); });
        return;
      }

      var vasteBtn = e.target.closest('[data-toggle-vaste]');
      if (vasteBtn) {
        var vid = vasteBtn.getAttribute('data-toggle-vaste');
        var nextState = vasteBtn.getAttribute('data-next-state') === 'true';
        SD.api
          .adminToggleVasteRuil(vid, nextState)
          .then(function () {
            SD.utils.showToast(nextState ? 'Vaste ruil aangezet.' : 'Vaste ruil uitgezet.', 'success');
            if (SD.huistaken) SD.huistaken.loadState(null);
            loadAndRenderAdminPanel();
          })
          .catch(function (err) { SD.utils.showToast(err.message || 'Wijzigen mislukt.', 'error'); });
      }
    });

    bodyEl.querySelectorAll('[data-save-taak-form]').forEach(function (form) {
      form.addEventListener('submit', function (e) {
        e.preventDefault();
        var tid = form.getAttribute('data-save-taak-form');
        var naam = form.querySelector('[name="naam"]').value.trim();
        var rawLines = form.querySelector('[name="beschrijving"]').value.split('\n');
        var cleanLines = [];
        for (var k = 0; k < rawLines.length; k++) {
          var line = rawLines[k].trim();
          if (line) cleanLines.push(line);
        }
        var checkedDays = [];
        form.querySelectorAll('input[name="uitvoerdag"]:checked').forEach(function (cb) {
          checkedDays.push(parseInt(cb.value, 10));
        });
        if (!checkedDays.length) checkedDays = [1];

        SD.api
          .adminSaveHuistaak(tid, { naam: naam, beschrijving: cleanLines, uitvoerdagen: checkedDays })
          .then(function () {
            SD.utils.showToast('Taak en uitvoerdagen opgeslagen.', 'success');
            if (SD.huistaken) SD.huistaken.loadState(null);
            loadAndRenderAdminPanel();
          })
          .catch(function (err) { SD.utils.showToast(err.message || 'Opslaan mislukt.', 'error'); });
      });
    });
  }

  // --- TAB 6: MELDINGEN ---

  function renderMeldingenTab() {
    var st = adminCache.huistakenState;
    if (!st || !st.config) {
      renderAdminShell('<div class="form-error">Voer eerst <code>app/supabase/migration_huistaken.sql</code> uit in Supabase om meldingen te beheren.</div>');
      return;
    }

    var cfg = st.config;
    var testOptions = '';
    (adminCache.accounts || []).forEach(function (a) {
      testOptions += '<option value="' + SD.utils.escapeHtml(a.huisgenoot_id) + '">' +
        SD.utils.escapeHtml(a.naam) + ' (' + (a.push_count || 0) + ' toestel' + (a.push_count === 1 ? '' : 'len') + ')</option>';
    });

    var logsHtml = '';
    for (var i = 0; i < adminCache.meldingLogs.length; i++) {
      var lg = adminCache.meldingLogs[i];
      var hgNaam = lg.sd_huisgenoten ? lg.sd_huisgenoten.naam : '—';
      logsHtml +=
        '<div class="admin-list-item">' +
          '<div class="admin-item-main">' +
            '<div>' +
              '<div class="admin-item-title">' +
                SD.utils.escapeHtml(lg.titel) + ' · ' + SD.utils.escapeHtml(hgNaam) +
                statusTag(lg.status === 'no_subscription' ? 'skipped' : lg.status, '') +
              '</div>' +
              '<div class="admin-item-meta">' +
                SD.utils.escapeHtml(SD.utils.formatDutchDateTime(lg.created_at)) + ' · ' + SD.utils.escapeHtml(lg.bericht) +
                (lg.fout ? ' (' + SD.utils.escapeHtml(lg.fout) + ')' : '') +
              '</div>' +
            '</div>' +
          '</div>' +
        '</div>';
    }

    var bodyHtml =
      '<div class="admin-card">' +
        '<h3 class="admin-section-title">Tijdstippen &amp; vakantiepauze (Europe/Amsterdam)</h3>' +
        '<form id="admin-melding-config-form">' +
          '<div class="form-grid">' +
            '<div class="form-field">' +
              '<label class="form-label" for="m-ma-uur">Maandag (huistaak)</label>' +
              '<input class="form-input" id="m-ma-uur" type="time" value="' + SD.utils.escapeHtml(cfg.maandag_uur || '09:00') + '" required>' +
            '</div>' +
            '<div class="form-field">' +
              '<label class="form-label" for="m-di-uur">Dinsdag (herinnering)</label>' +
              '<input class="form-input" id="m-di-uur" type="time" value="' + SD.utils.escapeHtml(cfg.dinsdag_uur || '12:00') + '" required>' +
            '</div>' +
            '<div class="form-field">' +
              '<label class="form-label" for="m-vr-uur">Vrijdag (vuilnis)</label>' +
              '<input class="form-input" id="m-vr-uur" type="time" value="' + SD.utils.escapeHtml(cfg.vrijdag_uur || '09:00') + '" required>' +
            '</div>' +
            '<div class="form-field">' +
              '<label class="form-label" for="m-pauze-tot">Gepauzeerd tot (optioneel)</label>' +
              '<input class="form-input" id="m-pauze-tot" type="date" value="' + SD.utils.escapeHtml(cfg.pauze_tot || '') + '">' +
            '</div>' +
          '</div>' +
          '<label style="display:flex;align-items:center;margin-top:12px;font-size:14px;color:var(--text-secondary);">' +
            '<input type="checkbox" id="m-gepauzeerd" style="margin-right:8px;width:18px;height:18px;"' + (cfg.meldingen_gepauzeerd ? ' checked' : '') + '>' +
            'Alle automatische meldingen pauzeren (bijv. tijdens vakantie)' +
          '</label>' +
          '<button type="submit" class="btn btn-primary" style="margin-top:12px;">Instellingen opslaan</button>' +
        '</form>' +
      '</div>' +

      '<div class="admin-card">' +
        '<h3 class="admin-section-title">Testmelding versturen</h3>' +
        '<form id="admin-test-push-form" style="display:flex;gap:10px;align-items:flex-end;flex-wrap:wrap;">' +
          '<div class="form-field" style="margin-bottom:0;flex:1 1 220px;">' +
            '<label class="form-label" for="m-test-hg">Kies huisgenoot</label>' +
            '<select class="form-select" id="m-test-hg">' + testOptions + '</select>' +
          '</div>' +
          '<button type="submit" class="btn btn-primary">Testmelding sturen</button>' +
        '</form>' +
      '</div>' +

      '<h3 class="admin-section-title">Verstuurde meldingen (logboek)</h3>' +
      (logsHtml || '<p style="color:var(--text-muted);">Nog geen meldingen verstuurd.</p>');

    renderAdminShell(bodyHtml);

    document.getElementById('admin-melding-config-form').addEventListener('submit', function (e) {
      e.preventDefault();
      SD.api
        .adminSaveRoosterConfig({
          maandag_uur: document.getElementById('m-ma-uur').value,
          dinsdag_uur: document.getElementById('m-di-uur').value,
          vrijdag_uur: document.getElementById('m-vr-uur').value,
          meldingen_gepauzeerd: document.getElementById('m-gepauzeerd').checked,
          pauze_tot: document.getElementById('m-pauze-tot').value || null
        })
        .then(function () {
          SD.utils.showToast('Meldingsinstellingen opgeslagen.', 'success');
          loadAndRenderAdminPanel();
        })
        .catch(function (err) { SD.utils.showToast(err.message || 'Opslaan mislukt.', 'error'); });
    });

    document.getElementById('admin-test-push-form').addEventListener('submit', function (e) {
      e.preventDefault();
      var hgId = document.getElementById('m-test-hg').value;
      SD.api
        .sendTestNotification(hgId, null)
        .then(function () {
          SD.utils.showToast('Testmelding verstuurd.', 'success');
          loadAndRenderAdminPanel();
        })
        .catch(function (err) { SD.utils.showToast(err.message || 'Testmelding mislukt.', 'error'); });
    });
  }

  // --- TAB 7: AGENDA / HUISACTIVITEITEN & DATUMPRIKKERS ---

  function renderActiviteitenTab() {
    var st = adminCache.huistakenState;
    var activiteiten = (st && st.activiteiten) || [];
    var prikkers = (st && st.prikkers) || [];
    var actieveHgs = (adminCache.huisgenoten || []).filter(function (h) { return h.actief; });
    var hgNameMap = {};
    (adminCache.huisgenoten || []).forEach(function (h) { hgNameMap[h.id] = h.naam; });

    var editing = null;
    if (editingActiviteitId) {
      for (var k = 0; k < activiteiten.length; k++) {
        if (activiteiten[k].id === editingActiviteitId) { editing = activiteiten[k]; break; }
      }
    }

    var todayStr = SD.roosterEngine ? SD.roosterEngine.getAmsterdamDateParts().dateStr : '';

    var editingVoorIedereen = !editing || editing.voor_iedereen !== false;
    var editingGenSet = {};
    if (editing && Array.isArray(editing.genodigden) && editing.genodigden.length > 0) {
      editing.genodigden.forEach(function (gid) { editingGenSet[gid] = true; });
    } else {
      actieveHgs.forEach(function (h) { editingGenSet[h.id] = true; });
    }

    var genCheckboxesHtml = actieveHgs.map(function (h) {
      var checked = editingVoorIedereen || !!editingGenSet[h.id];
      return (
        '<label class="r01-check-chip">' +
          '<input type="checkbox" class="act-gen-cb" value="' + SD.utils.escapeHtml(h.id) + '"' + (checked ? ' checked' : '') + '>' +
          '<span>' + SD.utils.escapeHtml(h.naam) + '</span>' +
        '</label>'
      );
    }).join('');

    var listHtml = activiteiten.map(function (a) {
      var tijd = a.hele_dag || !a.start_tijd ? 'Hele dag' : (a.start_tijd + (a.eind_tijd ? ' – ' + a.eind_tijd : ''));
      var genIds = Array.isArray(a.genodigden) ? a.genodigden : [];
      var voorLabel = (a.voor_iedereen !== false || genIds.length === 0 || genIds.length >= actieveHgs.length)
        ? 'Iedereen'
        : genIds.map(function (id) { return hgNameMap[id] || '?'; }).join(', ');
      var antw = Array.isArray(a.aanwezigheid) ? a.aanwezigheid : [];
      var jaCount = antw.filter(function (x) { return x.status === 'ja'; }).length;
      var neeCount = antw.filter(function (x) { return x.status === 'nee'; }).length;
      var turfAantal = Number(a.turf_aantal) || 0;

      return (
        '<div class="admin-list-item">' +
          '<div class="admin-item-main">' +
            '<div>' +
              '<div class="admin-item-title">' +
                SD.utils.escapeHtml(a.titel) +
                (turfAantal > 0 ? '<span class="tag tag-orange">' + turfAantal + ' biertjes geturfd</span>' : '') +
              '</div>' +
              '<div class="admin-item-meta">' +
                SD.utils.escapeHtml(a.datum) + ' · ' + SD.utils.escapeHtml(tijd) +
                (a.locatie ? ' · ' + SD.utils.escapeHtml(a.locatie) : '') +
              '</div>' +
              '<div class="admin-item-meta">Voor: ' + SD.utils.escapeHtml(voorLabel) + ' · Ja: ' + jaCount + ' · Nee: ' + neeCount + '</div>' +
              (a.omschrijving ? '<div class="admin-item-meta">' + SD.utils.escapeHtml(a.omschrijving) + '</div>' : '') +
            '</div>' +
          '</div>' +
          '<div class="admin-item-actions">' +
            '<button type="button" class="btn btn-sm" data-edit-act="' + SD.utils.escapeHtml(a.id) + '">Bewerken</button>' +
            '<button type="button" class="btn btn-sm btn-danger" data-del-act="' + SD.utils.escapeHtml(a.id) + '"' + (turfAantal > 0 ? ' title="Kan niet worden verwijderd omdat er al voor is geturfd"' : '') + '>Verwijderen</button>' +
          '</div>' +
        '</div>'
      );
    }).join('');

    var prikkersHtml = prikkers.map(function (p) {
      var maker = hgNameMap[p.maker_id] || 'Huisgenoot';
      var optCount = Array.isArray(p.opties) ? p.opties.length : 0;
      return (
        '<div class="admin-list-item">' +
          '<div class="admin-item-main">' +
            '<div>' +
              '<div class="admin-item-title">' +
                SD.utils.escapeHtml(p.titel) +
                '<span class="tag ' + (p.status === 'open' ? 'tag-green' : 'tag-muted') + '">' + (p.status === 'open' ? 'Open' : 'Afgesloten') + '</span>' +
              '</div>' +
              '<div class="admin-item-meta">Door ' + SD.utils.escapeHtml(maker) + ' · ' + optCount + ' datumopties' + (p.deadline ? ' · Deadline ' + SD.utils.escapeHtml(p.deadline) : '') + '</div>' +
            '</div>' +
          '</div>' +
          '<div class="admin-item-actions">' +
            '<button type="button" class="btn btn-sm btn-danger" data-admin-del-prikker="' + SD.utils.escapeHtml(p.id) + '">Verwijderen</button>' +
          '</div>' +
        '</div>'
      );
    }).join('');

    var r04St = adminCache.r04State || { eetpolls: [], woonkamer_reserveringen: [] };
    var eetpollsHtml = (r04St.eetpolls || []).map(function (ep) {
      var maker = hgNameMap[ep.maker_id] || 'Huisgenoot';
      var antw = Array.isArray(ep.antwoorden) ? ep.antwoorden : [];
      var jaCount = antw.filter(function (a) { return a.status === 'ja'; }).length;
      return (
        '<div class="admin-list-item">' +
          '<div class="admin-item-main">' +
            '<div>' +
              '<div class="admin-item-title">' +
                SD.utils.escapeHtml(ep.datum) + (ep.wat ? ' · ' + SD.utils.escapeHtml(ep.wat) : ' · Samen eten') +
                '<span class="tag tag-green tabular">' + jaCount + ' ja</span>' +
              '</div>' +
              '<div class="admin-item-meta">Door ' + SD.utils.escapeHtml(maker) + '</div>' +
            '</div>' +
          '</div>' +
          '<div class="admin-item-actions">' +
            '<button type="button" class="btn btn-sm btn-danger" data-admin-del-eetpoll="' + SD.utils.escapeHtml(ep.id) + '">Verwijderen</button>' +
          '</div>' +
        '</div>'
      );
    }).join('');

    var woonkamerHtml = (r04St.woonkamer_reserveringen || []).map(function (wk) {
      var maker = hgNameMap[wk.maker_id] || 'Huisgenoot';
      var tijd = SD.r04Logica ? SD.r04Logica.formatReserveringTimeRange(wk) : (wk.start_tijd + ' – ' + wk.eind_tijd);
      return (
        '<div class="admin-list-item">' +
          '<div class="admin-item-main">' +
            '<div>' +
              '<div class="admin-item-title">' +
                SD.utils.escapeHtml(wk.datum) + ' · ' + SD.utils.escapeHtml(tijd) +
                '<span class="tag tag-woonkamer">Woonkamer</span>' +
              '</div>' +
              '<div class="admin-item-meta">Door ' + SD.utils.escapeHtml(maker) + ' · ' + SD.utils.escapeHtml(wk.omschrijving) + '</div>' +
            '</div>' +
          '</div>' +
          '<div class="admin-item-actions">' +
            '<button type="button" class="btn btn-sm btn-danger" data-admin-del-wk="' + SD.utils.escapeHtml(wk.id) + '">Verwijderen</button>' +
          '</div>' +
        '</div>'
      );
    }).join('');

    var bodyHtml =
      '<div class="admin-card">' +
        '<h3 class="admin-section-title">' + (editing ? 'Huisactiviteit bewerken' : 'Nieuwe huisactiviteit toevoegen') + '</h3>' +
        '<p class="form-help" style="margin:0 0 12px 0;">Huisactiviteiten verschijnen op mobiel, op de huis-iPad en in de eigen agenda van wie is uitgenodigd. Bij het wijzigen van de datum vervallen eerdere aanwezigheidsantwoorden en krijgen genodigden opnieuw een melding.</p>' +
        '<form id="admin-act-form">' +
          '<div class="form-grid">' +
            '<div class="form-field">' +
              '<label class="form-label" for="act-titel">Titel</label>' +
              '<input class="form-input" id="act-titel" type="text" required maxlength="120" value="' + SD.utils.escapeHtml(editing ? editing.titel : '') + '" placeholder="Bijv. Huisavond of Huisetentje">' +
            '</div>' +
            '<div class="form-field">' +
              '<label class="form-label" for="act-datum">Datum</label>' +
              '<input class="form-input" id="act-datum" type="date" required value="' + SD.utils.escapeHtml(editing ? editing.datum : todayStr) + '">' +
            '</div>' +
            '<div class="form-field">' +
              '<label class="form-label" for="act-start">Begintijd (optioneel)</label>' +
              '<input class="form-input" id="act-start" type="time" value="' + SD.utils.escapeHtml(editing && editing.start_tijd ? editing.start_tijd : '') + '">' +
            '</div>' +
            '<div class="form-field">' +
              '<label class="form-label" for="act-eind">Eindtijd (optioneel)</label>' +
              '<input class="form-input" id="act-eind" type="time" value="' + SD.utils.escapeHtml(editing && editing.eind_tijd ? editing.eind_tijd : '') + '">' +
            '</div>' +
            '<div class="form-field">' +
              '<label class="form-label" for="act-locatie">Locatie (optioneel)</label>' +
              '<input class="form-input" id="act-locatie" type="text" value="' + SD.utils.escapeHtml(editing && editing.locatie ? editing.locatie : '') + '" placeholder="Bijv. Woonkamer">' +
            '</div>' +
            '<div class="form-field" style="justify-content:flex-end;">' +
              '<label style="display:flex;align-items:center;font-size:14px;color:var(--text-secondary);">' +
                '<input type="checkbox" id="act-hele-dag" style="margin-right:8px;width:18px;height:18px;"' + (!editing || editing.hele_dag ? ' checked' : '') + '>' +
                'Hele dag' +
              '</label>' +
            '</div>' +
            '<div class="form-field form-field-full">' +
              '<span class="form-label">Voor wie</span>' +
              '<label class="r01-check-chip is-all" style="margin-bottom:8px;">' +
                '<input type="checkbox" id="act-voor-iedereen"' + (editingVoorIedereen ? ' checked' : '') + '>' +
                '<span><strong>Iedereen</strong> (alle actieve huisgenoten)</span>' +
              '</label>' +
              '<div class="r01-check-grid" id="act-genodigden-grid">' + genCheckboxesHtml + '</div>' +
            '</div>' +
            '<div class="form-field form-field-full">' +
              '<label class="form-label" for="act-omschrijving">Omschrijving (optioneel)</label>' +
              '<textarea class="form-textarea" id="act-omschrijving" rows="2">' + SD.utils.escapeHtml(editing && editing.omschrijving ? editing.omschrijving : '') + '</textarea>' +
            '</div>' +
          '</div>' +
          '<div style="display:flex;gap:8px;margin-top:12px;">' +
            '<button type="submit" class="btn btn-primary">' + (editing ? 'Wijzigingen opslaan' : 'Activiteit toevoegen') + '</button>' +
            (editing ? '<button type="button" class="btn" id="act-cancel-edit">Annuleren</button>' : '') +
          '</div>' +
        '</form>' +
      '</div>' +
      '<h3 class="admin-section-title">Geplande huisactiviteiten (' + activiteiten.length + ')</h3>' +
      (listHtml || '<p style="color:var(--text-muted);">Nog geen huisactiviteiten toegevoegd.</p>') +
      '<h3 class="admin-section-title" style="margin-top:20px;">Datumprikkers (' + prikkers.length + ')</h3>' +
      (prikkersHtml || '<p style="color:var(--text-muted);">Geen datumprikkers.</p>') +
      '<h3 class="admin-section-title" style="margin-top:20px;">Samen eten (polls) (' + (r04St.eetpolls || []).length + ')</h3>' +
      (eetpollsHtml || '<p style="color:var(--text-muted);">Geen eetpolls.</p>') +
      '<h3 class="admin-section-title" style="margin-top:20px;">Woonkamerreserveringen (' + (r04St.woonkamer_reserveringen || []).length + ')</h3>' +
      (woonkamerHtml || '<p style="color:var(--text-muted);">Geen woonkamerreserveringen.</p>');

    renderAdminShell(bodyHtml);

    var allCb = document.getElementById('act-voor-iedereen');
    var genGrid = document.getElementById('act-genodigden-grid');
    if (allCb && genGrid) {
      allCb.addEventListener('change', function () {
        var cbs = genGrid.querySelectorAll('.act-gen-cb');
        for (var i = 0; i < cbs.length; i++) {
          cbs[i].checked = allCb.checked;
        }
      });
      genGrid.addEventListener('change', function () {
        var cbs = genGrid.querySelectorAll('.act-gen-cb');
        var allChecked = true;
        for (var i = 0; i < cbs.length; i++) {
          if (!cbs[i].checked) { allChecked = false; break; }
        }
        allCb.checked = allChecked;
      });
    }

    var cancelBtn = document.getElementById('act-cancel-edit');
    if (cancelBtn) {
      cancelBtn.addEventListener('click', function () {
        editingActiviteitId = null;
        renderActiviteitenTab();
      });
    }

    document.getElementById('admin-act-form').addEventListener('submit', function (e) {
      e.preventDefault();
      var startVal = document.getElementById('act-start').value || null;
      var eindVal = document.getElementById('act-eind').value || null;
      var heleDag = document.getElementById('act-hele-dag').checked && !startVal;
      var voorIedereen = document.getElementById('act-voor-iedereen').checked;
      var selectedGen = [];
      document.querySelectorAll('#act-genodigden-grid .act-gen-cb:checked').forEach(function (cb) {
        selectedGen.push(cb.value);
      });
      if (!voorIedereen && selectedGen.length === 0) {
        SD.utils.showToast('Kies minstens één huisgenoot of vink Iedereen aan.', 'error');
        return;
      }

      SD.api
        .adminSaveActiviteit({
          id: editing ? editing.id : null,
          titel: document.getElementById('act-titel').value.trim(),
          datum: document.getElementById('act-datum').value,
          hele_dag: heleDag,
          start_tijd: heleDag ? null : startVal,
          eind_tijd: heleDag ? null : eindVal,
          locatie: document.getElementById('act-locatie').value.trim() || null,
          omschrijving: document.getElementById('act-omschrijving').value.trim() || null,
          voor_iedereen: voorIedereen,
          genodigden: voorIedereen ? null : selectedGen
        })
        .then(function (res) {
          var saved = (res && res.activiteit) || res;
          if (res && res.is_nieuw && saved && saved.id) {
            SD.api.triggerNotificationEvent({
              event: 'activiteit_nieuw',
              activiteit_id: saved.id,
              titel: saved.titel,
              datum: saved.datum,
              genodigden: res.alle_genodigden || []
            });
          } else if (res && res.datum_gewijzigd && saved && saved.id) {
            SD.api.triggerNotificationEvent({
              event: 'activiteit_datum_gewijzigd',
              activiteit_id: saved.id,
              titel: saved.titel,
              datum: saved.datum,
              datum_gewijzigd_op: saved.datum_gewijzigd_op,
              genodigden: res.alle_genodigden || []
            });
          } else if (res && Array.isArray(res.nieuwe_genodigden) && res.nieuwe_genodigden.length > 0 && saved && saved.id) {
            SD.api.triggerNotificationEvent({
              event: 'activiteit_genodigde_toegevoegd',
              activiteit_id: saved.id,
              titel: saved.titel,
              datum: saved.datum,
              genodigden: res.nieuwe_genodigden
            });
          }

          editingActiviteitId = null;
          SD.utils.showToast(
            res && res.datum_gewijzigd
              ? 'Datum gewijzigd. Aanwezigheidsantwoorden zijn gereset en genodigden krijgen bericht.'
              : 'Huisactiviteit opgeslagen.',
            'success'
          );
          if (SD.huistaken) SD.huistaken.loadState(null);
          loadAndRenderAdminPanel();
        })
        .catch(function (err) { SD.utils.showToast(err.message || 'Opslaan mislukt.', 'error'); });
    });

    document.getElementById('admin-tab-body').addEventListener('click', function (e) {
      var editBtn = e.target.closest('[data-edit-act]');
      if (editBtn) {
        editingActiviteitId = editBtn.getAttribute('data-edit-act');
        renderActiviteitenTab();
        return;
      }
      var delBtn = e.target.closest('[data-del-act]');
      if (delBtn) {
        var id = delBtn.getAttribute('data-del-act');
        delBtn.disabled = true;
        SD.api
          .adminDeleteActiviteit(id)
          .then(function () {
            SD.utils.showToast('Huisactiviteit verwijderd.', 'info');
            if (SD.huistaken) SD.huistaken.loadState(null);
            loadAndRenderAdminPanel();
          })
          .catch(function (err) {
            delBtn.disabled = false;
            SD.utils.showToast(err.message || 'Verwijderen mislukt.', 'error');
          });
        return;
      }
      var delPrikkerBtn = e.target.closest('[data-admin-del-prikker]');
      if (delPrikkerBtn) {
        var pid = delPrikkerBtn.getAttribute('data-admin-del-prikker');
        delPrikkerBtn.disabled = true;
        SD.api
          .deleteDatumprikker(pid)
          .then(function () {
            SD.utils.showToast('Datumprikker verwijderd.', 'info');
            if (SD.huistaken) SD.huistaken.loadState(null);
            loadAndRenderAdminPanel();
          })
          .catch(function (err) {
            delPrikkerBtn.disabled = false;
            SD.utils.showToast(err.message || 'Verwijderen mislukt.', 'error');
          });
        return;
      }
      var delPollBtn = e.target.closest('[data-admin-del-eetpoll]');
      if (delPollBtn) {
        var epid = delPollBtn.getAttribute('data-admin-del-eetpoll');
        delPollBtn.disabled = true;
        SD.api
          .deleteEetpoll(epid)
          .then(function () {
            SD.utils.showToast('Eetpoll verwijderd.', 'info');
            if (SD.r04 && SD.r04.loadState) SD.r04.loadState(true);
            loadAndRenderAdminPanel();
          })
          .catch(function (err) {
            delPollBtn.disabled = false;
            SD.utils.showToast(err.message || 'Verwijderen mislukt.', 'error');
          });
        return;
      }
      var delWkBtn = e.target.closest('[data-admin-del-wk]');
      if (delWkBtn) {
        var wkid = delWkBtn.getAttribute('data-admin-del-wk');
        delWkBtn.disabled = true;
        SD.api
          .deleteWoonkamerReservering(wkid)
          .then(function () {
            SD.utils.showToast('Woonkamerreservering verwijderd.', 'info');
            if (SD.r04 && SD.r04.loadState) SD.r04.loadState(true);
            loadAndRenderAdminPanel();
          })
          .catch(function (err) {
            delWkBtn.disabled = false;
            SD.utils.showToast(err.message || 'Verwijderen mislukt.', 'error');
          });
      }
    });
  }

  function renderBoodschappenTab() {
    var r04St = adminCache.r04State || { boodschappen: [] };
    var hgMap = {};
    (adminCache.huisgenoten || []).forEach(function (h) { hgMap[h.id] = h.naam; });
    var items = SD.r04Logica
      ? SD.r04Logica.getVisibleBoodschappen(r04St.boodschappen || [], new Date())
      : (r04St.boodschappen || []);

    var listHtml = items.map(function (it) {
      var maker = hgMap[it.toegevoegd_door_id] || 'Huisgenoot';
      var buyer = it.gekocht_door_id ? (hgMap[it.gekocht_door_id] || 'huisgenoot') : null;
      return (
        '<div class="admin-list-item">' +
          '<div class="admin-item-main">' +
            '<div>' +
              '<div class="admin-item-title">' +
                (it.aantal != null ? it.aantal + '× ' : '') +
                SD.utils.escapeHtml(it.product) +
                (it.gekocht_op ? '<span class="tag tag-muted">Afgevinkt</span>' : '<span class="tag tag-orange">Open</span>') +
              '</div>' +
              '<div class="admin-item-meta">Toegevoegd door ' + SD.utils.escapeHtml(maker) + (it.gekocht_op ? ' · Gekocht door ' + SD.utils.escapeHtml(buyer || 'huisgenoot') : '') + '</div>' +
            '</div>' +
          '</div>' +
          '<div class="admin-item-actions">' +
            '<button type="button" class="btn btn-sm btn-danger" data-admin-del-boodschap="' + SD.utils.escapeHtml(it.id) + '">Verwijderen</button>' +
          '</div>' +
        '</div>'
      );
    }).join('');

    var bodyHtml =
      '<div class="admin-card">' +
        '<h3 class="admin-section-title">Boodschappenlijst beheren</h3>' +
        '<p class="form-help" style="margin:0;">Overzicht van alle open producten en afgevinkte producten van de laatste 24 uur. Als admin kun je elk product verwijderen.</p>' +
      '</div>' +
      '<h3 class="admin-section-title">Producten (' + items.length + ')</h3>' +
      (listHtml || '<p style="color:var(--text-muted);">De boodschappenlijst is leeg.</p>');

    renderAdminShell(bodyHtml);

    document.getElementById('admin-tab-body').addEventListener('click', function (e) {
      var delBtn = e.target.closest('[data-admin-del-boodschap]');
      if (!delBtn) return;
      var bid = delBtn.getAttribute('data-admin-del-boodschap');
      delBtn.disabled = true;
      SD.api
        .deleteBoodschap(bid)
        .then(function () {
          SD.utils.showToast('Product verwijderd.', 'info');
          if (SD.r04 && SD.r04.loadState) SD.r04.loadState(true);
          loadAndRenderAdminPanel();
        })
        .catch(function (err) {
          delBtn.disabled = false;
          SD.utils.showToast(err.message || 'Verwijderen mislukt.', 'error');
        });
    });
  }

  // --- TAB 8: ANYTIMERS (M1, M2) ---

  function renderAnytimersTab() {
    var st = adminCache.anytimersState || { huisgenoten: adminCache.huisgenoten, anytimers: [], correcties: [] };
    var allHgs = (st.huisgenoten && st.huisgenoten.length ? st.huisgenoten : adminCache.huisgenoten) || [];
    var hgMap = {};
    allHgs.forEach(function (h) { hgMap[h.id] = h; });

    var matrix = SD.anytimerLogica
      ? SD.anytimerLogica.berekenHuisMatrix(st.anytimers || [], allHgs)
      : { huisgenoten: allHgs, rows: [] };

    var headerCols = matrix.huisgenoten.map(function (h) {
      return '<th scope="col" title="' + SD.utils.escapeHtml(h.naam) + '"><span class="r03-admin-col-label">' + SD.utils.escapeHtml(h.naam) + '</span></th>';
    }).join('');

    var rowsHtml = matrix.rows.map(function (r) {
      var cellsHtml = r.cells.map(function (c) {
        if (c.isSelf) {
          return '<td class="r02-admin-any-self"></td>';
        }
        var houderNaam = hgMap[c.houder_id] ? hgMap[c.houder_id].naam : '?';
        var opNaam = r.op ? r.op.naam : '?';
        var pairLabel = houderNaam + ' op ' + opNaam;
        return (
          '<td class="r02-admin-any-cell">' +
            '<div class="r02-admin-any-ctrl">' +
              '<input type="number" class="r02-mini-num tabular" min="0" max="200" value="' + c.aantal + '" data-any-input="1" data-houder="' + SD.utils.escapeHtml(c.houder_id) + '" data-op="' + SD.utils.escapeHtml(r.op.id) + '" data-cur="' + c.aantal + '" aria-label="' + SD.utils.escapeHtml(pairLabel) + '">' +
              '<div class="r03-admin-step-pair">' +
                '<button type="button" class="r02-mini-step" data-any-step="-1" data-houder="' + SD.utils.escapeHtml(c.houder_id) + '" data-op="' + SD.utils.escapeHtml(r.op.id) + '" data-cur="' + c.aantal + '" aria-label="Minder (' + SD.utils.escapeHtml(pairLabel) + ')">−</button>' +
                '<button type="button" class="r02-mini-step" data-any-step="1" data-houder="' + SD.utils.escapeHtml(c.houder_id) + '" data-op="' + SD.utils.escapeHtml(r.op.id) + '" data-cur="' + c.aantal + '" aria-label="Meer (' + SD.utils.escapeHtml(pairLabel) + ')">+</button>' +
              '</div>' +
            '</div>' +
          '</td>'
        );
      }).join('');
      return '<tr><th scope="row">' + SD.utils.escapeHtml(r.op.naam) + '</th>' + cellsHtml + '</tr>';
    }).join('');

    var correcties = (st.correcties || []);
    var corrHtml = correcties.map(function (c) {
      var hNaam = hgMap[c.houder_id] ? hgMap[c.houder_id].naam : '?';
      var oNaam = hgMap[c.op_id] ? hgMap[c.op_id].naam : '?';
      return (
        '<div class="admin-list-item">' +
          '<div class="admin-item-main">' +
            '<div>' +
              '<div class="admin-item-title">' +
                SD.utils.escapeHtml(hNaam) + ' heeft nu <strong class="tabular">' + c.nieuw_aantal + '</strong> ' +
                (c.nieuw_aantal === 1 ? 'anytimer' : 'anytimers') + ' op ' + SD.utils.escapeHtml(oNaam) +
              '</div>' +
              '<div class="admin-item-meta">' +
                'was ' + c.oud_aantal + ' · ' +
                SD.utils.escapeHtml(SD.utils.formatDutchDateTime(c.aangepast_op)) +
                ' · door ' + SD.utils.escapeHtml(c.aangepast_door_email || 'admin') +
                (c.notitie ? ' · ' + SD.utils.escapeHtml(c.notitie) : '') +
              '</div>' +
            '</div>' +
          '</div>' +
        '</div>'
      );
    }).join('');

    var bodyHtml =
      '<div class="admin-card">' +
        '<h3 class="admin-section-title">Whiteboard-stand &amp; aantallen aanpassen</h3>' +
        '<p class="form-help" style="margin:0 0 12px 0;">Kolom = houder (wie heeft de anytimer), rij = op wie. Pas met + / − of een getal het aantal beschikbare anytimers aan. Elke aanpassing wordt direct zichtbaar bij &ldquo;Van mij&rdquo; van de houder en &ldquo;Op mij&rdquo; van degene op wie hij staat.</p>' +
        '<div class="form-field" style="max-width:380px;margin-bottom:12px;">' +
          '<label class="form-label" for="admin-any-note">Reden / notitie bij aanpassing (optioneel)</label>' +
          '<input class="form-input" id="admin-any-note" type="text" maxlength="60" placeholder="Bijv. Whiteboard overgenomen">' +
        '</div>' +
        '<div class="r02-admin-matrix-scroll">' +
          '<table class="r02-admin-any-table">' +
            '<thead><tr><th class="r03-admin-corner" scope="col">Op &darr; \\ Van &rarr;</th>' + headerCols + '</tr></thead>' +
            '<tbody>' + rowsHtml + '</tbody>' +
          '</table>' +
        '</div>' +
      '</div>' +
      '<h3 class="admin-section-title">Recente aanpassingen (' + correcties.length + ')</h3>' +
      (corrHtml || '<p style="color:var(--text-muted);">Nog geen admin-aanpassingen vastgelegd.</p>');

    renderAdminShell(bodyHtml);

    function applyAantalChange(houderId, opId, newVal) {
      var val = Math.max(0, Math.min(200, parseInt(newVal, 10)));
      if (isNaN(val)) return;
      var noteEl = document.getElementById('admin-any-note');
      var note = noteEl ? noteEl.value.trim() : '';
      SD.api
        .adminSetAnytimerAantal(houderId, opId, val, note || null)
        .then(function () {
          SD.utils.showToast('Aantal opgeslagen (' + val + ').', 'success');
          if (SD.anytimers && SD.anytimers.loadState) SD.anytimers.loadState(true);
          loadAndRenderAdminPanel();
        })
        .catch(function (err) {
          SD.utils.showToast(err.message || 'Kon aantal niet opslaan.', 'error');
        });
    }

    var bodyEl = document.getElementById('admin-tab-body');
    bodyEl.addEventListener('click', function (e) {
      var stepBtn = e.target.closest('[data-any-step]');
      if (!stepBtn) return;
      var delta = parseInt(stepBtn.getAttribute('data-any-step'), 10);
      var cur = parseInt(stepBtn.getAttribute('data-cur'), 10) || 0;
      var nextVal = Math.max(0, Math.min(200, cur + delta));
      if (nextVal === cur) return;
      stepBtn.disabled = true;
      applyAantalChange(stepBtn.getAttribute('data-houder'), stepBtn.getAttribute('data-op'), nextVal);
    });

    bodyEl.querySelectorAll('[data-any-input]').forEach(function (inp) {
      inp.addEventListener('change', function () {
        var cur = parseInt(inp.getAttribute('data-cur'), 10) || 0;
        var nextVal = parseInt(inp.value, 10);
        if (isNaN(nextVal) || nextVal < 0 || nextVal > 200) {
          inp.value = cur;
          SD.utils.showToast('Vul een getal tussen 0 en 200 in.', 'error');
          return;
        }
        if (nextVal !== cur) {
          applyAantalChange(inp.getAttribute('data-houder'), inp.getAttribute('data-op'), nextVal);
        }
      });
    });
  }

  // --- TAB 9: BAK-TIJDEN BEHEER (M3–M6) ---

  function renderBakTijdenTab() {
    var st = adminCache.bakState || { soorten: [], tijden: [], huisgenoten: adminCache.huisgenoten };
    var soorten = (st.soorten || []).slice().sort(function (a, b) {
      if ((a.volgorde || 0) !== (b.volgorde || 0)) return (a.volgorde || 0) - (b.volgorde || 0);
      return String(a.naam || '').localeCompare(String(b.naam || ''), 'nl');
    });
    var actieveSoorten = soorten.filter(function (s) { return s.actief !== false; });
    var verborgenSoorten = soorten.filter(function (s) { return s.actief === false; });

    var allHgs = (st.huisgenoten && st.huisgenoten.length ? st.huisgenoten : adminCache.huisgenoten) || [];
    var hgMap = {};
    allHgs.forEach(function (h) { hgMap[h.id] = h; });
    var soortMap = {};
    soorten.forEach(function (s) { soortMap[s.id] = s; });

    var activeListHtml = actieveSoorten.map(function (s, idx) {
      var isHideAsk = pendingHideSoortId === s.id;
      var typeLabel = s.invoertype === 'minuten_seconden' ? 'Minuten + seconden' : 'Seconden';
      return (
        '<div class="admin-list-item">' +
          '<div class="admin-item-main">' +
            '<div>' +
              '<div class="admin-item-title">' + (idx + 1) + '. ' + SD.utils.escapeHtml(s.naam) + '</div>' +
              '<div class="admin-item-meta">Invoertype: ' + typeLabel + '</div>' +
            '</div>' +
          '</div>' +
          '<div class="admin-item-actions">' +
            '<button type="button" class="btn btn-sm" data-bak-move="' + SD.utils.escapeHtml(s.id) + '" data-dir="-1"' + (idx === 0 ? ' disabled' : '') + '>Omhoog</button>' +
            '<button type="button" class="btn btn-sm" data-bak-move="' + SD.utils.escapeHtml(s.id) + '" data-dir="1"' + (idx === actieveSoorten.length - 1 ? ' disabled' : '') + '>Omlaag</button>' +
            '<button type="button" class="btn btn-sm btn-danger" data-bak-ask-hide="' + SD.utils.escapeHtml(s.id) + '">Weghalen</button>' +
          '</div>' +
        '</div>' +
        (isHideAsk
          ? '<div class="r02-inline-confirm" style="margin-bottom:10px;">' +
              '<span>Weet je het zeker? De soort <strong>' + SD.utils.escapeHtml(s.naam) + '</strong> en het podium verdwijnen voor iedereen. De tijden blijven bewaard en je kunt de soort later herstellen.</span>' +
              '<div style="display:flex;gap:6px;">' +
                '<button type="button" class="btn btn-sm btn-danger" data-bak-confirm-hide="' + SD.utils.escapeHtml(s.id) + '">Ja, verbergen</button>' +
                '<button type="button" class="btn btn-sm" data-bak-cancel-hide="1">Annuleren</button>' +
              '</div>' +
            '</div>'
          : '')
      );
    }).join('');

    var hiddenListHtml = verborgenSoorten.map(function (s) {
      return (
        '<div class="admin-list-item is-inactive">' +
          '<div class="admin-item-main">' +
            '<div>' +
              '<div class="admin-item-title">' + SD.utils.escapeHtml(s.naam) + '<span class="tag tag-muted">Verborgen</span></div>' +
              '<div class="admin-item-meta">Invoertype: ' + (s.invoertype === 'minuten_seconden' ? 'Minuten + seconden' : 'Seconden') + '</div>' +
            '</div>' +
          '</div>' +
          '<div class="admin-item-actions">' +
            '<button type="button" class="btn btn-sm btn-primary" data-bak-restore="' + SD.utils.escapeHtml(s.id) + '">Herstellen</button>' +
          '</div>' +
        '</div>'
      );
    }).join('');

    var tijden = (st.tijden || []).filter(function (t) {
      if (t.verwijderd_op) return false;
      if (adminBakFilterSoortId && t.soort_id !== adminBakFilterSoortId) return false;
      return true;
    }).slice().reverse().slice(0, 60);

    var filterOpts = '<option value="">Alle soorten</option>' + soorten.map(function (s) {
      return '<option value="' + SD.utils.escapeHtml(s.id) + '"' + (adminBakFilterSoortId === s.id ? ' selected' : '') + '>' + SD.utils.escapeHtml(s.naam) + '</option>';
    }).join('');

    var tijdenHtml = tijden.map(function (t) {
      var s = soortMap[t.soort_id];
      var hg = hgMap[t.huisgenoot_id];
      var tijdStr = SD.bakLogica && s ? SD.bakLogica.formatTienden(t.tienden, s.invoertype) : (t.tienden / 10 + ' s');
      var isDel = pendingDeleteBakTijdId === t.id;
      return (
        '<div class="admin-list-item">' +
          '<div class="admin-item-main">' +
            '<div>' +
              '<div class="admin-item-title">' +
                SD.utils.escapeHtml(hg ? hg.naam : '?') + ' · ' + SD.utils.escapeHtml(s ? s.naam : '?') +
                ' · <strong class="tabular">' + SD.utils.escapeHtml(tijdStr) + '</strong>' +
                (t.bron === 'ipad' ? '<span class="tag tag-muted">iPad</span>' : '') +
              '</div>' +
              '<div class="admin-item-meta">' + SD.utils.escapeHtml(SD.utils.formatDutchDateTime(t.aangemaakt_op)) + '</div>' +
            '</div>' +
          '</div>' +
          '<div class="admin-item-actions">' +
            (!isDel
              ? '<button type="button" class="btn btn-sm btn-danger" data-admin-bak-ask-del="' + SD.utils.escapeHtml(t.id) + '">Verwijderen</button>'
              : '<button type="button" class="btn btn-sm btn-danger" data-admin-bak-confirm-del="' + SD.utils.escapeHtml(t.id) + '">Ja, verwijderen</button>' +
                '<button type="button" class="btn btn-sm" data-admin-bak-cancel-del="1">Annuleren</button>') +
          '</div>' +
        '</div>'
      );
    }).join('');

    var bodyHtml =
      '<div class="admin-card">' +
        '<h3 class="admin-section-title">Nieuwe bak-soort toevoegen</h3>' +
        '<form id="admin-bak-soort-form">' +
          '<div class="form-grid">' +
            '<div class="form-field">' +
              '<label class="form-label" for="bak-soort-naam">Naam (max 30 tekens)</label>' +
              '<input class="form-input" id="bak-soort-naam" type="text" required maxlength="30" placeholder="Bijv. Adtje">' +
            '</div>' +
            '<div class="form-field">' +
              '<label class="form-label" for="bak-soort-type">Invoertype</label>' +
              '<select class="form-select" id="bak-soort-type">' +
                '<option value="seconden">Seconden (bijv. 3,4 s)</option>' +
                '<option value="minuten_seconden">Minuten + seconden (bijv. 0:48,2)</option>' +
              '</select>' +
            '</div>' +
          '</div>' +
          '<button type="submit" class="btn btn-primary" style="margin-top:10px;">Soort toevoegen</button>' +
        '</form>' +
      '</div>' +
      '<h3 class="admin-section-title">Actieve soorten (' + actieveSoorten.length + ')</h3>' +
      (activeListHtml || '<p style="color:var(--text-muted);">Geen actieve soorten.</p>') +
      '<h3 class="admin-section-title" style="margin-top:18px;">Verborgen soorten (' + verborgenSoorten.length + ')</h3>' +
      (hiddenListHtml || '<p style="color:var(--text-muted);">Geen verborgen soorten.</p>') +
      '<div class="admin-card" style="margin-top:18px;">' +
        '<div style="display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;margin-bottom:10px;">' +
          '<h3 class="admin-section-title" style="margin:0;">Alle bak-tijden (' + tijden.length + ')</h3>' +
          '<select class="form-select" id="admin-bak-filter-soort" style="width:auto;min-width:160px;">' + filterOpts + '</select>' +
        '</div>' +
        (tijdenHtml || '<p style="color:var(--text-muted);margin:0;">Geen tijden gevonden.</p>') +
      '</div>';

    renderAdminShell(bodyHtml);

    document.getElementById('admin-bak-soort-form').addEventListener('submit', function (e) {
      e.preventDefault();
      var naam = document.getElementById('bak-soort-naam').value.trim();
      var type = document.getElementById('bak-soort-type').value;
      if (!naam) {
        SD.utils.showToast('Vul een naam in.', 'error');
        return;
      }
      if (naam.length > 30) {
        SD.utils.showToast('Naam mag maximaal 30 tekens zijn.', 'error');
        return;
      }
      var dup = soorten.some(function (s) { return String(s.naam || '').trim().toLowerCase() === naam.toLowerCase(); });
      if (dup) {
        SD.utils.showToast('Er bestaat al een soort met deze naam.', 'error');
        return;
      }
      SD.api
        .adminAddBakSoort(naam, type)
        .then(function () {
          SD.utils.showToast('Soort "' + naam + '" toegevoegd.', 'success');
          if (SD.bakTijden && SD.bakTijden.loadState) SD.bakTijden.loadState(true);
          loadAndRenderAdminPanel();
        })
        .catch(function (err) {
          SD.utils.showToast(err.message || 'Kon soort niet toevoegen.', 'error');
        });
    });

    var filterEl = document.getElementById('admin-bak-filter-soort');
    if (filterEl) {
      filterEl.addEventListener('change', function () {
        adminBakFilterSoortId = filterEl.value;
        renderBakTijdenTab();
      });
    }

    var bodyEl = document.getElementById('admin-tab-body');
    bodyEl.addEventListener('click', function (e) {
      var moveBtn = e.target.closest('[data-bak-move]');
      if (moveBtn) {
        var sid = moveBtn.getAttribute('data-bak-move');
        var dir = parseInt(moveBtn.getAttribute('data-dir'), 10);
        var idx = actieveSoorten.findIndex(function (s) { return s.id === sid; });
        var nextIdx = idx + dir;
        if (idx === -1 || nextIdx < 0 || nextIdx >= actieveSoorten.length) return;
        var reordered = actieveSoorten.slice();
        var tmp = reordered[idx];
        reordered[idx] = reordered[nextIdx];
        reordered[nextIdx] = tmp;
        var allIds = reordered.concat(verborgenSoorten).map(function (s) { return s.id; });
        SD.api
          .adminReorderBakSoorten(allIds)
          .then(function () {
            SD.utils.showToast('Volgorde bijgewerkt.', 'success');
            if (SD.bakTijden && SD.bakTijden.loadState) SD.bakTijden.loadState(true);
            loadAndRenderAdminPanel();
          })
          .catch(function (err) { SD.utils.showToast(err.message || 'Volgorde opslaan mislukt.', 'error'); });
        return;
      }

      var askHide = e.target.closest('[data-bak-ask-hide]');
      if (askHide) {
        pendingHideSoortId = askHide.getAttribute('data-bak-ask-hide');
        renderBakTijdenTab();
        return;
      }
      if (e.target.closest('[data-bak-cancel-hide]')) {
        pendingHideSoortId = null;
        renderBakTijdenTab();
        return;
      }
      var confirmHide = e.target.closest('[data-bak-confirm-hide]');
      if (confirmHide) {
        var hid = confirmHide.getAttribute('data-bak-confirm-hide');
        SD.api
          .adminSetBakSoortActief(hid, false)
          .then(function () {
            pendingHideSoortId = null;
            SD.utils.showToast('Soort verborgen (tijden zijn bewaard).', 'info');
            if (SD.bakTijden && SD.bakTijden.loadState) SD.bakTijden.loadState(true);
            loadAndRenderAdminPanel();
          })
          .catch(function (err) { SD.utils.showToast(err.message || 'Verbergen mislukt.', 'error'); });
        return;
      }
      var restoreBtn = e.target.closest('[data-bak-restore]');
      if (restoreBtn) {
        var rid = restoreBtn.getAttribute('data-bak-restore');
        SD.api
          .adminSetBakSoortActief(rid, true)
          .then(function () {
            SD.utils.showToast('Soort hersteld!', 'success');
            if (SD.bakTijden && SD.bakTijden.loadState) SD.bakTijden.loadState(true);
            loadAndRenderAdminPanel();
          })
          .catch(function (err) { SD.utils.showToast(err.message || 'Herstellen mislukt.', 'error'); });
        return;
      }

      var askDelTijd = e.target.closest('[data-admin-bak-ask-del]');
      if (askDelTijd) {
        pendingDeleteBakTijdId = askDelTijd.getAttribute('data-admin-bak-ask-del');
        renderBakTijdenTab();
        return;
      }
      if (e.target.closest('[data-admin-bak-cancel-del]')) {
        pendingDeleteBakTijdId = null;
        renderBakTijdenTab();
        return;
      }
      var confirmDelTijd = e.target.closest('[data-admin-bak-confirm-del]');
      if (confirmDelTijd) {
        var tid = confirmDelTijd.getAttribute('data-admin-bak-confirm-del');
        SD.api
          .bakDeleteTijd(tid)
          .then(function () {
            pendingDeleteBakTijdId = null;
            SD.utils.showToast('Bak-tijd verwijderd.', 'info');
            if (SD.bakTijden && SD.bakTijden.loadState) SD.bakTijden.loadState(true);
            loadAndRenderAdminPanel();
          })
          .catch(function (err) { SD.utils.showToast(err.message || 'Verwijderen mislukt.', 'error'); });
      }
    });
  }

  function renderTabInto(container, tabId) {
    inlineHostContainer = container;
    activeTab = tabId;
    loadAndRenderAdminPanel();
  }

  function clearInlineHost() {
    inlineHostContainer = null;
  }

  function initAdmin() {
    verifyExistingSession();
  }

  SD.admin = {
    open: function () { clearInlineHost(); openAdmin(); },
    verifyExistingSession: verifyExistingSession,
    renderTabInto: renderTabInto,
    clearInlineHost: clearInlineHost,
    loadAdminCache: loadAdminCache,
    getCache: function () { return adminCache; }
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initAdmin);
  } else {
    initAdmin();
  }

  global.SD = SD;
})(window);
