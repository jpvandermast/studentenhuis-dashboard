/* ============================================================================
   Huize Simba — Anytimers UI (Telefoon & Huis-iPad)
   ============================================================================ */

(function (global) {
  'use strict';

  var SD = global.SD || {};

  var cachedState = null;
  var loadingPromise = null;
  var expandedOpId = null;
  var pendingDeleteId = null;
  var ipadSelectedHouderId = null;
  var ipadInactivityTimer = null;
  var IPAD_IDLE_MS = 60 * 1000;

  function loadState(force) {
    if (loadingPromise && !force) return loadingPromise;
    if (!SD.api || !SD.api.fetchAnytimersState) return Promise.resolve(cachedState);
    loadingPromise = SD.api
      .fetchAnytimersState()
      .then(function (data) {
        cachedState = data;
        loadingPromise = null;
        return data;
      })
      .catch(function (err) {
        loadingPromise = null;
        throw err;
      });
    return loadingPromise;
  }

  function getState() {
    return cachedState;
  }

  function buildHgMap(huisgenoten) {
    var map = {};
    (huisgenoten || []).forEach(function (h) {
      map[h.id] = h;
    });
    return map;
  }

  function clearIpadIdleTimer() {
    if (ipadInactivityTimer) {
      clearTimeout(ipadInactivityTimer);
      ipadInactivityTimer = null;
    }
  }

  function resetIpadIdleTimer(onExpire) {
    clearIpadIdleTimer();
    if (!ipadSelectedHouderId) return;
    ipadInactivityTimer = setTimeout(function () {
      ipadInactivityTimer = null;
      ipadSelectedHouderId = null;
      expandedOpId = null;
      pendingDeleteId = null;
      if (typeof onExpire === 'function') onExpire();
    }, IPAD_IDLE_MS);
  }

  function renderMijnAnytimersHtml(state, houderId, options) {
    var opts = options || {};
    var huisgenoten = (state && state.huisgenoten) || [];
    var actieveHgs = huisgenoten.filter(function (h) { return h.actief !== false; });
    var hgMap = buildHgMap(huisgenoten);
    var anytimers = (state && state.anytimers) || [];

    var mijn = SD.anytimerLogica
      ? SD.anytimerLogica.berekenMijnAnytimers(anytimers, houderId, hgMap)
      : { beschikbaarPerPersoon: [], ingezetLijst: [] };

    var andereActieve = actieveHgs.filter(function (h) { return h.id !== houderId; });

    // 0. "Op mij": wie heeft een anytimer op mij (F4), alleen lezen
    var opMij = SD.anytimerLogica ? SD.anytimerLogica.berekenOpMij(anytimers, houderId, hgMap) : [];
    var opMijTotaal = opMij.reduce(function (t, g) { return t + g.aantal; }, 0);
    var opMijHtml = !opMij.length
      ? '<p style="margin:0;color:var(--text-secondary);">Niemand heeft een anytimer op jou.</p>'
      : opMij.map(function (g) {
          var kl = SD.utils.safeTileColor(g.houder_kleur);
          return (
            '<div class="r02-any-row"><div class="r02-any-row-main"><div class="r02-any-person">' +
              '<span class="r02-color-dot" style="background-color:' + SD.utils.escapeHtml(kl) + ';"></span>' +
              '<span class="r02-any-name">' + SD.utils.escapeHtml(g.houder_naam) + ' &middot; <strong class="tabular">' + g.aantal + '</strong></span>' +
            '</div></div></div>'
          );
        }).join('');
    var opMijCardHtml =
      '<section class="section-card" id="any-op-mij">' +
        '<h2 class="section-card-title" style="margin-bottom:4px;">Op mij (' + opMijTotaal + ')</h2>' +
        '<p class="form-help" style="margin:0 0 10px 0;">Wie heeft een anytimer op ' + (opts.showIpadHeader ? SD.utils.escapeHtml(opts.houderNaam || 'deze persoon') : 'jou') + '.</p>' +
        opMijHtml +
      '</section>';

    // 1. Overzicht "Mijn anytimers" (I1, I3, I4)
    var lijstHtml = '';
    if (!mijn.beschikbaarPerPersoon.length) {
      lijstHtml =
        '<div class="r02-empty-state">' +
          '<p style="margin:0 0 10px 0;color:var(--text-secondary);">Je hebt nog geen anytimers.</p>' +
          '<button type="button" class="btn btn-primary btn-sm" id="any-jump-add">Anytimer erbij</button>' +
        '</div>';
    } else {
      lijstHtml = mijn.beschikbaarPerPersoon.map(function (grp) {
        var isExp = expandedOpId === grp.op_id;
        var col = SD.utils.safeTileColor(grp.op_kleur);
        var itemsHtml = '';
        if (isExp) {
          itemsHtml =
            '<div class="r02-any-sublist">' +
              grp.items.map(function (it) {
                var isDel = pendingDeleteId === it.id;
                return (
                  '<div class="r02-any-subitem">' +
                    '<div style="min-width:0;flex:1;">' +
                      '<div style="font-size:13px;font-weight:600;color:var(--text-primary);">' +
                        SD.utils.escapeHtml(it.reden ? it.reden : 'Anytimer') +
                      '</div>' +
                      '<div style="font-size:11px;color:var(--text-muted);">' +
                        SD.utils.escapeHtml(SD.utils.formatDutchDateTime(it.aangemaakt_op)) +
                      '</div>' +
                    '</div>' +
                    (!isDel
                      ? '<button type="button" class="btn btn-sm btn-danger" data-any-ask-del="' + SD.utils.escapeHtml(it.id) + '">Verwijderen</button>'
                      : '<div style="display:flex;gap:6px;">' +
                          '<button type="button" class="btn btn-sm btn-danger" data-any-confirm-del="' + SD.utils.escapeHtml(it.id) + '">Ja</button>' +
                          '<button type="button" class="btn btn-sm" data-any-cancel-del="' + SD.utils.escapeHtml(it.id) + '">Nee</button>' +
                        '</div>') +
                  '</div>'
                );
              }).join('') +
            '</div>';
        }

        return (
          '<div class="r02-any-row">' +
            '<div class="r02-any-row-main">' +
              '<div class="r02-any-person">' +
                '<span class="r02-color-dot" style="background-color:' + SD.utils.escapeHtml(col) + ';"></span>' +
                '<span class="r02-any-name">' + SD.utils.escapeHtml(grp.op_naam) + ' &middot; <strong class="tabular">' + grp.aantal + '</strong></span>' +
              '</div>' +
              '<div class="r02-any-actions">' +
                '<button type="button" class="btn btn-sm" data-any-toggle-exp="' + SD.utils.escapeHtml(grp.op_id) + '">' + (isExp ? 'Sluit' : 'Details') + '</button>' +
                '<button type="button" class="btn btn-sm btn-primary" data-any-inzetten="' + SD.utils.escapeHtml(grp.op_id) + '">Inzetten</button>' +
              '</div>' +
            '</div>' +
            itemsHtml +
          '</div>'
        );
      }).join('');
    }

    // 2. "Ingezet, nog af te ronden" (I4, I5)
    var ingezetHtml = '';
    if (mijn.ingezetLijst.length > 0) {
      ingezetHtml =
        '<section class="section-card">' +
          '<h2 class="section-card-title" style="margin-bottom:10px;">Ingezet, nog af te ronden (' + mijn.ingezetLijst.length + ')</h2>' +
          mijn.ingezetLijst.map(function (it) {
            return (
              '<div class="r02-any-row">' +
                '<div class="r02-any-row-main">' +
                  '<div style="min-width:0;flex:1;">' +
                    '<div style="font-size:15px;font-weight:700;color:var(--text-primary);">' + SD.utils.escapeHtml(it.op_naam) + '</div>' +
                    '<div style="font-size:12px;color:var(--text-secondary);">' +
                      'Ingezet op ' + SD.utils.escapeHtml(SD.utils.formatDutchDateTime(it.ingezet_op)) +
                      (it.reden ? ' · ' + SD.utils.escapeHtml(it.reden) : '') +
                    '</div>' +
                  '</div>' +
                  '<div class="r02-any-actions">' +
                    '<button type="button" class="btn btn-sm btn-primary" data-any-afronden="' + SD.utils.escapeHtml(it.id) + '">Afgerond</button>' +
                    '<button type="button" class="btn btn-sm" data-any-annuleren="' + SD.utils.escapeHtml(it.id) + '">Annuleren</button>' +
                  '</div>' +
                '</div>' +
              '</div>'
            );
          }).join('') +
        '</section>';
    }

    // 3. Formulier "Anytimer erbij" (I2)
    var opOptions = andereActieve.map(function (h) {
      return '<option value="' + SD.utils.escapeHtml(h.id) + '">' + SD.utils.escapeHtml(h.naam) + '</option>';
    }).join('');

    var addCardHtml =
      '<section class="section-card" id="any-add-card">' +
        '<h2 class="section-card-title" style="margin-bottom:10px;">Anytimer erbij</h2>' +
        (andereActieve.length === 0
          ? '<p class="form-help" style="margin:0;">Geen andere actieve huisgenoten gevonden.</p>'
          : '<form id="any-add-form">' +
              '<div class="form-field">' +
                '<label class="form-label" for="any-op-select">Op wie heb je een anytimer?</label>' +
                '<select class="form-select" id="any-op-select" required>' + opOptions + '</select>' +
              '</div>' +
              '<div class="form-field">' +
                '<label class="form-label" for="any-reden-input">Reden (optioneel, max 60 tekens)</label>' +
                '<input class="form-input" id="any-reden-input" type="text" maxlength="60" placeholder="Bijv. gewonnen met pokeren">' +
              '</div>' +
              '<button type="submit" class="btn btn-primary btn-full" id="any-add-submit">Anytimer erbij</button>' +
            '</form>') +
      '</section>';

    var headerRow = opts.showIpadHeader
      ? '<div class="r02-ipad-panel-head">' +
          '<div>' +
            '<div style="font-size:12px;text-transform:uppercase;letter-spacing:0.06em;color:var(--text-muted);font-weight:700;">Mijn anytimers</div>' +
            '<h2 style="margin:2px 0 0 0;font-family:var(--font-display);font-size:22px;">' + SD.utils.escapeHtml(opts.houderNaam || '') + '</h2>' +
          '</div>' +
          '<button type="button" class="btn btn-sm" id="any-ipad-done">Klaar</button>' +
        '</div>'
      : '';

    return (
      headerRow +
      '<div id="any-error-box"></div>' +
      opMijCardHtml +
      '<section class="section-card" id="any-van-mij">' +
        '<h2 class="section-card-title" style="margin-bottom:4px;">Van mij</h2>' +
        '<p class="form-help" style="margin:0 0 10px 0;">Op wie ' + (opts.showIpadHeader ? SD.utils.escapeHtml(opts.houderNaam || 'deze persoon') + ' een anytimer heeft' : 'heb jij een anytimer') + '.</p>' +
        lijstHtml +
      '</section>' +
      ingezetHtml +
      addCardHtml
    );
  }

  function bindMijnAnytimersEvents(container, houderId, isIpad, rerenderFn) {
    function showErr(msg) {
      var box = container.querySelector('#any-error-box');
      if (box) {
        box.innerHTML = '<div class="form-error">' + SD.utils.escapeHtml(msg) + '</div>';
      }
      SD.utils.showToast(msg, 'error');
    }

    function ensureWifi() {
      if (SD.app && SD.app.isOnline && !SD.app.isOnline()) {
        showErr('Geen wifi — controleer je verbinding en probeer het opnieuw.');
        return false;
      }
      return true;
    }

    function touchIdle() {
      if (isIpad) resetIpadIdleTimer(rerenderFn);
    }

    var doneBtn = container.querySelector('#any-ipad-done');
    if (doneBtn) {
      doneBtn.addEventListener('click', function () {
        clearIpadIdleTimer();
        ipadSelectedHouderId = null;
        expandedOpId = null;
        pendingDeleteId = null;
        rerenderFn();
      });
    }

    var jumpBtn = container.querySelector('#any-jump-add');
    if (jumpBtn) {
      jumpBtn.addEventListener('click', function () {
        touchIdle();
        var el = container.querySelector('#any-op-select');
        if (el) el.focus();
      });
    }

    var addForm = container.querySelector('#any-add-form');
    if (addForm) {
      addForm.addEventListener('submit', function (e) {
        e.preventDefault();
        touchIdle();
        if (!ensureWifi()) return;

        var opId = container.querySelector('#any-op-select').value;
        var reden = container.querySelector('#any-reden-input').value.trim();
        if (reden.length > 60) {
          showErr('Reden mag maximaal 60 tekens zijn.');
          return;
        }
        var btn = container.querySelector('#any-add-submit');
        btn.disabled = true;

        var req = isIpad
          ? SD.api.ipadAnytimerAdd(houderId, opId, reden || null)
          : SD.api.anytimerAdd(opId, reden || null);

        req
          .then(function () {
            SD.utils.showToast('Anytimer toegevoegd.', 'success');
            return loadState(true);
          })
          .then(function () {
            rerenderFn();
          })
          .catch(function (err) {
            btn.disabled = false;
            showErr(SD.utils.isNetworkError(err) ? 'Geen wifi — anytimer niet opgeslagen.' : (err.message || 'Toevoegen mislukt.'));
          });
      });
    }

    container.querySelectorAll('[data-any-toggle-exp]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        touchIdle();
        var opId = btn.getAttribute('data-any-toggle-exp');
        expandedOpId = expandedOpId === opId ? null : opId;
        pendingDeleteId = null;
        rerenderFn();
      });
    });

    container.querySelectorAll('[data-any-ask-del]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        touchIdle();
        pendingDeleteId = btn.getAttribute('data-any-ask-del');
        rerenderFn();
      });
    });

    container.querySelectorAll('[data-any-cancel-del]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        touchIdle();
        pendingDeleteId = null;
        rerenderFn();
      });
    });

    container.querySelectorAll('[data-any-confirm-del]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        touchIdle();
        if (!ensureWifi()) return;
        var id = btn.getAttribute('data-any-confirm-del');
        btn.disabled = true;
        var req = isIpad
          ? SD.api.ipadAnytimerDelete(houderId, id)
          : SD.api.anytimerDelete(id);
        req
          .then(function () {
            pendingDeleteId = null;
            SD.utils.showToast('Anytimer verwijderd.', 'info');
            return loadState(true);
          })
          .then(function () { rerenderFn(); })
          .catch(function (err) {
            btn.disabled = false;
            showErr(SD.utils.isNetworkError(err) ? 'Geen wifi — kon niet verwijderen.' : (err.message || 'Verwijderen mislukt.'));
          });
      });
    });

    container.querySelectorAll('[data-any-inzetten]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        touchIdle();
        if (!ensureWifi()) return;
        var opId = btn.getAttribute('data-any-inzetten');
        btn.disabled = true;
        var req = isIpad
          ? SD.api.ipadAnytimerInzettenOp(houderId, opId)
          : SD.api.anytimerInzettenOp(opId);
        req
          .then(function () {
            SD.utils.showToast('Anytimer ingezet!', 'success');
            return loadState(true);
          })
          .then(function () { rerenderFn(); })
          .catch(function (err) {
            btn.disabled = false;
            showErr(SD.utils.isNetworkError(err) ? 'Geen wifi — anytimer blijft beschikbaar.' : (err.message || 'Inzetten mislukt.'));
          });
      });
    });

    container.querySelectorAll('[data-any-afronden]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        touchIdle();
        if (!ensureWifi()) return;
        var id = btn.getAttribute('data-any-afronden');
        btn.disabled = true;
        var req = isIpad
          ? SD.api.ipadAnytimerSetStatus(houderId, id, 'afronden')
          : SD.api.anytimerSetStatus(id, 'afronden');
        req
          .then(function () {
            SD.utils.showToast('Anytimer afgerond.', 'success');
            return loadState(true);
          })
          .then(function () { rerenderFn(); })
          .catch(function (err) {
            btn.disabled = false;
            showErr(SD.utils.isNetworkError(err) ? 'Geen wifi — actie niet uitgevoerd.' : (err.message || 'Afronden mislukt.'));
          });
      });
    });

    container.querySelectorAll('[data-any-annuleren]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        touchIdle();
        if (!ensureWifi()) return;
        var id = btn.getAttribute('data-any-annuleren');
        btn.disabled = true;
        var req = isIpad
          ? SD.api.ipadAnytimerSetStatus(houderId, id, 'annuleren')
          : SD.api.anytimerSetStatus(id, 'annuleren');
        req
          .then(function () {
            SD.utils.showToast('Inzetten geannuleerd — weer beschikbaar.', 'info');
            return loadState(true);
          })
          .then(function () { rerenderFn(); })
          .catch(function (err) {
            btn.disabled = false;
            showErr(SD.utils.isNetworkError(err) ? 'Geen wifi — actie niet uitgevoerd.' : (err.message || 'Annuleren mislukt.'));
          });
      });
    });
  }

  function renderMobileView(container) {
    if (!container) return;
    if (!cachedState) {
      container.innerHTML = '<div class="loading-box">Anytimers ophalen…</div>';
      loadState(false)
        .then(function () { renderMobileView(container); })
        .catch(function (err) {
          container.innerHTML = '<div class="form-error">' + SD.utils.escapeHtml(err.message || 'Kon anytimers niet laden.') + '</div>';
        });
      return;
    }

    var auth = SD.settings ? SD.settings.getAuthState() : {};
    var houderId = auth.huisgenootId || null;
    if (!houderId) {
      container.innerHTML = '<div class="section-card">Log eerst in als huisgenoot om je anytimers te bekijken.</div>';
      return;
    }

    container.innerHTML =
      '<div class="r02-mobile-stack">' +
        renderMijnAnytimersHtml(cachedState, houderId, { showIpadHeader: false }) +
      '</div>';

    bindMijnAnytimersEvents(container, houderId, false, function () {
      renderMobileView(container);
    });
  }

  function renderWhiteboardHtml(state) {
    var huisgenoten = (state && state.huisgenoten) || [];
    var actieve = huisgenoten.filter(function (h) { return h.actief !== false; });
    var anytimers = (state && state.anytimers) || [];
    var matrix = SD.anytimerLogica
      ? SD.anytimerLogica.berekenHuisMatrix(anytimers, actieve)
      : { huisgenoten: actieve, rows: [] };

    if (!matrix.huisgenoten.length) {
      return '<div class="loading-box">Geen huisgenoten gevonden.</div>';
    }

    var hgNameMap = {};
    matrix.huisgenoten.forEach(function (h) { hgNameMap[h.id] = h.naam; });

    var headersHtml = matrix.huisgenoten.map(function (h) {
      return '<th scope="col" class="r03-wb-col-th" title="' + SD.utils.escapeHtml(h.naam) + '"><span class="r03-wb-col-label">' + SD.utils.escapeHtml(h.naam) + '</span></th>';
    }).join('');

    var rowsHtml = matrix.rows.map(function (r) {
      var cells = r.cells.map(function (c) {
        if (c.isSelf) return '<td class="r02-wb-self"></td>';
        var hNaam = hgNameMap[c.houder_id] || '';
        var info = hNaam + ' heeft ' + c.aantal + ' op ' + r.op.naam;
        return '<td class="tabular' + (c.aantal > 0 ? ' has-val' : '') + '" title="' + SD.utils.escapeHtml(info) + '" aria-label="' + SD.utils.escapeHtml(info) + '">' + (c.aantal > 0 ? c.aantal : '·') + '</td>';
      }).join('');
      return '<tr><th scope="row" title="' + SD.utils.escapeHtml(r.op.naam) + '">' + SD.utils.escapeHtml(r.op.naam) + '</th>' + cells + '</tr>';
    }).join('');

    return (
      '<section class="section-card r02-wb-card">' +
        '<div style="display:flex;align-items:baseline;justify-content:space-between;gap:8px;margin-bottom:8px;flex-wrap:wrap;">' +
          '<h2 class="section-card-title" style="margin:0;">Huisoverzicht (whiteboard)</h2>' +
          '<span style="font-size:12px;color:var(--text-muted);">Kolom = wie heeft &middot; Rij = op wie</span>' +
        '</div>' +
        '<div class="r02-wb-wrap">' +
          '<table class="r02-wb-table">' +
            '<thead><tr><th class="r03-wb-corner" scope="col"><span class="r03-corner-col">Van &rarr;</span><span class="r03-corner-row">Op &darr;</span></th>' + headersHtml + '</tr></thead>' +
            '<tbody>' + rowsHtml + '</tbody>' +
          '</table>' +
        '</div>' +
      '</section>'
    );
  }

  function renderIpadView(container) {
    if (!container) return;
    if (!cachedState) {
      container.innerHTML = '<div class="loading-box">Anytimers ophalen…</div>';
      loadState(false)
        .then(function () { renderIpadView(container); })
        .catch(function (err) {
          container.innerHTML = '<div class="form-error">' + SD.utils.escapeHtml(err.message || 'Kon anytimers niet laden.') + '</div>';
        });
      return;
    }

    var actieve = ((cachedState && cachedState.huisgenoten) || []).filter(function (h) { return h.actief !== false; });
    var selectedHg = ipadSelectedHouderId
      ? actieve.find(function (h) { return h.id === ipadSelectedHouderId; })
      : null;
    if (ipadSelectedHouderId && !selectedHg) {
      ipadSelectedHouderId = null;
      clearIpadIdleTimer();
    }

    var rightHtml = '';
    if (!selectedHg) {
      var tilesHtml = actieve.map(function (h) {
        var col = SD.utils.safeTileColor(h.kleur);
        return (
          '<button type="button" class="r02-who-tile" data-ipad-any-who="' + SD.utils.escapeHtml(h.id) + '">' +
            '<span class="turf-tile-stripe" style="background-color:' + SD.utils.escapeHtml(col) + ';"></span>' +
            '<span class="r02-who-tile-name">' + SD.utils.escapeHtml(h.naam) + '</span>' +
          '</button>'
        );
      }).join('');

      rightHtml =
        '<section class="section-card">' +
          '<h2 class="section-card-title" style="margin-bottom:4px;">Wie ben je?</h2>' +
          '<p class="form-help" style="margin:0 0 12px 0;">Tik op je naam om je anytimers te beheren of in te zetten.</p>' +
          '<div class="r02-who-grid">' + tilesHtml + '</div>' +
        '</section>';
    } else {
      rightHtml = renderMijnAnytimersHtml(cachedState, selectedHg.id, {
        showIpadHeader: true,
        houderNaam: selectedHg.naam
      });
    }

    container.innerHTML =
      '<div class="r02-ipad-any-layout">' +
        '<div class="r02-ipad-any-left">' + renderWhiteboardHtml(cachedState) + '</div>' +
        '<div class="r02-ipad-any-right" id="r02-ipad-any-right">' + rightHtml + '</div>' +
      '</div>';

    if (!selectedHg) {
      container.querySelectorAll('[data-ipad-any-who]').forEach(function (btn) {
        btn.addEventListener('click', function () {
          ipadSelectedHouderId = btn.getAttribute('data-ipad-any-who');
          expandedOpId = null;
          pendingDeleteId = null;
          resetIpadIdleTimer(function () { renderIpadView(container); });
          renderIpadView(container);
        });
      });
    } else {
      resetIpadIdleTimer(function () { renderIpadView(container); });
      var rightPane = container.querySelector('#r02-ipad-any-right');
      bindMijnAnytimersEvents(rightPane, selectedHg.id, true, function () {
        renderIpadView(container);
      });
    }
  }

  SD.anytimers = {
    loadState: loadState,
    getState: getState,
    renderMobileView: renderMobileView,
    renderIpadView: renderIpadView,
    clearIpadSelection: function () {
      clearIpadIdleTimer();
      ipadSelectedHouderId = null;
    }
  };

  global.SD = SD;
})(window);
