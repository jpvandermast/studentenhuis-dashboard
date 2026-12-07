/* ============================================================================
   Huize Simba — Bak-tijden, Podium & Records UI (Telefoon & Huis-iPad)
   ============================================================================ */

(function (global) {
  'use strict';

  var SD = global.SD || {};

  var cachedState = null;
  var loadingPromise = null;
  var selectedSoortId = null;
  var pendingDeleteTijdId = null;

  // Huis-iPad state
  var ipadMode = 'overzicht'; // 'overzicht' | 'invoeren'
  var ipadFormSoortId = null;
  var ipadFormPersonId = null;
  var ipadPadMin = '';
  var ipadPadSec = '';
  var ipadPadFocus = 'sec'; // 'min' | 'sec'
  var ipadLastSaved = null; // { id, naam, soortNaam, formatted, expiresAtMs }
  var ipadUndoTimer = null;

  function loadState(force) {
    if (loadingPromise && !force) return loadingPromise;
    if (!SD.api || !SD.api.fetchBakState) return Promise.resolve(cachedState);
    loadingPromise = SD.api
      .fetchBakState()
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

  function renderPodiumCardHtml(soort, tijden, actieveIds, hgMap, opts) {
    var podium = SD.bakLogica
      ? SD.bakLogica.berekenPodium(tijden, soort.id, actieveIds)
      : [];
    var isIpad = !!(opts && opts.isIpad);

    var bodyHtml = '';
    if (!podium.length) {
      bodyHtml = '<div class="r02-podium-empty">Nog geen tijden</div>';
    } else {
      // Eis K1: #1 in het midden en het hoogst, #2 links, #3 rechts; bij <3 alleen gevulde plekken
      var slots = [];
      if (podium[1]) slots.push({ rank: 2, item: podium[1], cls: 'is-silver' });
      slots.push({ rank: 1, item: podium[0], cls: 'is-gold' });
      if (podium[2]) slots.push({ rank: 3, item: podium[2], cls: 'is-bronze' });

      bodyHtml =
        '<div class="r02-podium-stage' + (isIpad ? ' is-ipad' : '') + '">' +
          slots.map(function (s) {
            var hg = hgMap[s.item.huisgenoot_id];
            var naam = hg ? hg.naam : 'Onbekend';
            var tijdStr = SD.bakLogica.formatTienden(s.item.tienden, soort.invoertype);
            return (
              '<div class="r02-podium-col ' + s.cls + '">' +
                '<div class="r02-podium-name">' + SD.utils.escapeHtml(naam) + '</div>' +
                '<div class="r02-podium-time tabular">' + SD.utils.escapeHtml(tijdStr) + '</div>' +
                '<div class="r02-podium-block">' + s.rank + '</div>' +
              '</div>'
            );
          }).join('') +
        '</div>';
    }

    return (
      '<section class="section-card r02-podium-card">' +
        '<div class="r02-podium-head">' +
          '<h3 class="section-card-title" style="margin:0;">' + SD.utils.escapeHtml(soort.naam) + '</h3>' +
        '</div>' +
        bodyHtml +
      '</section>'
    );
  }

  function renderRecordFeedHtml(state) {
    var soorten = (state && state.soorten) || [];
    var tijden = (state && state.tijden) || [];
    var hgMap = buildHgMap((state && state.huisgenoten) || []);
    var feed = SD.bakLogica
      ? SD.bakLogica.berekenRecordFeed(tijden, soorten, hgMap, 20)
      : [];

    if (!feed.length) {
      return (
        '<section class="section-card">' +
          '<h2 class="section-card-title" style="margin-bottom:8px;">Recent gebroken records</h2>' +
          '<p style="margin:0;color:var(--text-secondary);font-size:14px;">Nog geen records gezet.</p>' +
        '</section>'
      );
    }

    var rowsHtml = feed.map(function (ev) {
      var newStr = SD.bakLogica.formatTienden(ev.nieuwe_tienden, ev.invoertype);
      var prevStr = ev.is_eerste_record
        ? 'Eerste record'
        : ('was ' + SD.bakLogica.formatTienden(ev.vorige_tienden, ev.invoertype) + ' (' + ev.vorige_houder_naam + ')');
      return (
        '<div class="r02-record-row">' +
          '<div style="min-width:0;flex:1;">' +
            '<div style="font-size:14px;color:var(--text-primary);">' +
              '<strong>' + SD.utils.escapeHtml(ev.huisgenoot_naam) + '</strong> &middot; ' +
              SD.utils.escapeHtml(ev.soort_naam) + ': ' +
              '<strong class="tabular" style="color:var(--accent);">' + SD.utils.escapeHtml(newStr) + '</strong>' +
            '</div>' +
            '<div style="font-size:12px;color:var(--text-secondary);">' +
              SD.utils.escapeHtml(prevStr) + ' &middot; ' +
              SD.utils.escapeHtml(SD.utils.formatDutchDateTime(ev.aangemaakt_op)) +
            '</div>' +
          '</div>' +
        '</div>'
      );
    }).join('');

    return (
      '<section class="section-card">' +
        '<h2 class="section-card-title" style="margin-bottom:8px;">Recent gebroken records</h2>' +
        rowsHtml +
      '</section>'
    );
  }

  // --- Mobiele weergave (J1–J9, K1–K5) ---

  function renderMobileView(container) {
    if (!container) return;
    if (!cachedState) {
      container.innerHTML = '<div class="loading-box">Bak-tijden ophalen…</div>';
      loadState(false)
        .then(function () { renderMobileView(container); })
        .catch(function (err) {
          container.innerHTML = '<div class="form-error">' + SD.utils.escapeHtml(err.message || 'Kon bak-tijden niet laden.') + '</div>';
        });
      return;
    }

    var soorten = ((cachedState && cachedState.soorten) || []).filter(function (s) { return s.actief !== false; });
    var tijden = (cachedState && cachedState.tijden) || [];
    var allHgs = (cachedState && cachedState.huisgenoten) || [];
    var actieveHgs = allHgs.filter(function (h) { return h.actief !== false; });
    var actieveIds = actieveHgs.map(function (h) { return h.id; });
    var hgMap = buildHgMap(allHgs);
    var soortMap = {};
    soorten.forEach(function (s) { soortMap[s.id] = s; });

    var auth = SD.settings ? SD.settings.getAuthState() : {};
    var myId = auth.huisgenootId || null;
    var isAdmin = !!auth.isAdmin;

    var curSoort = soorten.find(function (s) { return s.id === selectedSoortId; }) || soorten[0] || null;
    if (curSoort) selectedSoortId = curSoort.id;

    // 1. Invoerformulier (J2, J3, J8, J9)
    var soortOpts = soorten.map(function (s) {
      return '<option value="' + SD.utils.escapeHtml(s.id) + '"' + (curSoort && s.id === curSoort.id ? ' selected' : '') + '>' + SD.utils.escapeHtml(s.naam) + '</option>';
    }).join('');

    var wieOpts = actieveHgs.map(function (h) {
      return '<option value="' + SD.utils.escapeHtml(h.id) + '"' + (myId && h.id === myId ? ' selected' : '') + '>' + SD.utils.escapeHtml(h.naam) + '</option>';
    }).join('');

    var isMinSec = curSoort && curSoort.invoertype === 'minuten_seconden';
    var tijdInputsHtml = isMinSec
      ? '<div class="form-grid">' +
          '<div class="form-field">' +
            '<label class="form-label" for="bak-min-input">Minuten (0 toegestaan)</label>' +
            '<input class="form-input tabular" id="bak-min-input" type="text" inputmode="numeric" placeholder="0" value="0">' +
          '</div>' +
          '<div class="form-field">' +
            '<label class="form-label" for="bak-sec-input">Seconden (1 decimaal)</label>' +
            '<input class="form-input tabular" id="bak-sec-input" type="text" inputmode="decimal" required placeholder="Bijv. 48,2">' +
          '</div>' +
        '</div>'
      : '<div class="form-field">' +
          '<label class="form-label" for="bak-sec-input">Tijd in seconden (1 decimaal)</label>' +
          '<input class="form-input tabular" id="bak-sec-input" type="text" inputmode="decimal" required placeholder="Bijv. 3,4">' +
        '</div>';

    var formHtml =
      '<section class="section-card">' +
        '<h2 class="section-card-title" style="margin-bottom:10px;">Tijd invoeren</h2>' +
        '<div id="bak-form-error"></div>' +
        (!soorten.length
          ? '<p class="form-help" style="margin:0;">Er zijn geen actieve soorten ingesteld.</p>'
          : '<form id="bak-add-form">' +
              '<div class="form-grid">' +
                '<div class="form-field">' +
                  '<label class="form-label" for="bak-soort-select">Soort</label>' +
                  '<select class="form-select" id="bak-soort-select">' + soortOpts + '</select>' +
                '</div>' +
                '<div class="form-field">' +
                  '<label class="form-label" for="bak-wie-select">Wie heeft de tijd gezet?</label>' +
                  '<select class="form-select" id="bak-wie-select">' + wieOpts + '</select>' +
                '</div>' +
              '</div>' +
              tijdInputsHtml +
              '<button type="submit" class="btn btn-primary btn-full" id="bak-submit-btn">Tijd opslaan</button>' +
            '</form>') +
      '</section>';

    // 2. Podia per actieve soort (K1, K2)
    var podiaHtml = soorten.map(function (s) {
      return renderPodiumCardHtml(s, tijden, actieveIds, hgMap, { isIpad: false });
    }).join('');

    // 3. Record-feed (K3, K4, K5)
    var feedHtml = renderRecordFeedHtml(cachedState);

    // 4. Mijn tijden (J6, J7)
    var mijnHtml = '';
    if (myId && SD.bakLogica) {
      var mijnOv = SD.bakLogica.getMijnTijdenOverzicht(tijden, soorten, myId, 10);
      var besteHtml = mijnOv.bestePerSoort.map(function (b) {
        var val = b.beste ? SD.bakLogica.formatTienden(b.beste.tienden, b.soort.invoertype) : '—';
        return (
          '<div class="r02-best-chip">' +
            '<span>' + SD.utils.escapeHtml(b.soort.naam) + '</span>' +
            '<strong class="tabular">' + SD.utils.escapeHtml(val) + '</strong>' +
          '</div>'
        );
      }).join('');

      var recentRows = mijnOv.laatsteTijden.map(function (t) {
        var s = soortMap[t.soort_id];
        if (!s) return '';
        var tijdStr = SD.bakLogica.formatTienden(t.tienden, s.invoertype);
        var canDel = SD.bakLogica.canDeleteBakTijd(t, { huisgenootId: myId, isAdmin: isAdmin });
        var isDel = pendingDeleteTijdId === t.id;
        return (
          '<div class="r02-record-row">' +
            '<div style="min-width:0;flex:1;">' +
              '<div style="font-size:14px;"><strong>' + SD.utils.escapeHtml(s.naam) + '</strong> &middot; <span class="tabular">' + SD.utils.escapeHtml(tijdStr) + '</span></div>' +
              '<div style="font-size:12px;color:var(--text-muted);">' + SD.utils.escapeHtml(SD.utils.formatDutchDateTime(t.aangemaakt_op)) + '</div>' +
            '</div>' +
            (canDel
              ? (!isDel
                  ? '<button type="button" class="btn btn-sm btn-danger" data-bak-ask-del="' + SD.utils.escapeHtml(t.id) + '">Verwijderen</button>'
                  : '<div style="display:flex;gap:6px;">' +
                      '<button type="button" class="btn btn-sm btn-danger" data-bak-confirm-del="' + SD.utils.escapeHtml(t.id) + '">Ja</button>' +
                      '<button type="button" class="btn btn-sm" data-bak-cancel-del="' + SD.utils.escapeHtml(t.id) + '">Nee</button>' +
                    '</div>')
              : '') +
          '</div>'
        );
      }).join('');

      // Tijden die ik voor een ander heb ingevoerd (zodat J6 ook voor anderen bereikbaar is)
      var ingevoerdVoorAnder = tijden.filter(function (t) {
        return !t.verwijderd_op && t.ingevoerd_door === myId && t.huisgenoot_id !== myId && soortMap[t.soort_id];
      }).slice(-5).reverse();

      var anderHtml = ingevoerdVoorAnder.length
        ? '<div style="margin-top:12px;padding-top:10px;border-top:1px solid var(--border-subtle);">' +
            '<div style="font-size:12px;font-weight:700;color:var(--text-muted);margin-bottom:6px;">Door jou ingevoerd voor anderen</div>' +
            ingevoerdVoorAnder.map(function (t) {
              var s = soortMap[t.soort_id];
              var hg = hgMap[t.huisgenoot_id];
              var isDel = pendingDeleteTijdId === t.id;
              return (
                '<div class="r02-record-row">' +
                  '<div style="min-width:0;flex:1;">' +
                    '<div style="font-size:13px;"><strong>' + SD.utils.escapeHtml(hg ? hg.naam : '?') + '</strong> &middot; ' + SD.utils.escapeHtml(s.naam) + ' &middot; <span class="tabular">' + SD.utils.escapeHtml(SD.bakLogica.formatTienden(t.tienden, s.invoertype)) + '</span></div>' +
                  '</div>' +
                  (!isDel
                    ? '<button type="button" class="btn btn-sm btn-danger" data-bak-ask-del="' + SD.utils.escapeHtml(t.id) + '">Verwijderen</button>'
                    : '<div style="display:flex;gap:6px;">' +
                        '<button type="button" class="btn btn-sm btn-danger" data-bak-confirm-del="' + SD.utils.escapeHtml(t.id) + '">Ja</button>' +
                        '<button type="button" class="btn btn-sm" data-bak-cancel-del="' + SD.utils.escapeHtml(t.id) + '">Nee</button>' +
                      '</div>') +
                '</div>'
              );
            }).join('') +
          '</div>'
        : '';

      mijnHtml =
        '<section class="section-card">' +
          '<h2 class="section-card-title" style="margin-bottom:10px;">Mijn tijden</h2>' +
          '<div class="r02-best-grid">' + besteHtml + '</div>' +
          '<div style="margin-top:10px;">' +
            (recentRows || '<p style="margin:0;color:var(--text-secondary);font-size:14px;">Nog geen eigen tijden ingevoerd.</p>') +
          '</div>' +
          anderHtml +
        '</section>';
    }

    container.innerHTML =
      '<div class="r02-mobile-stack">' +
        formHtml +
        podiaHtml +
        feedHtml +
        mijnHtml +
      '</div>';

    // Events mobiel
    var soortSel = container.querySelector('#bak-soort-select');
    if (soortSel) {
      soortSel.addEventListener('change', function () {
        selectedSoortId = soortSel.value;
        renderMobileView(container);
      });
    }

    var addForm = container.querySelector('#bak-add-form');
    if (addForm) {
      addForm.addEventListener('submit', function (e) {
        e.preventDefault();
        var errBox = container.querySelector('#bak-form-error');
        errBox.innerHTML = '';

        if (SD.app && SD.app.isOnline && !SD.app.isOnline()) {
          errBox.innerHTML = '<div class="form-error">Geen wifi — tijd niet opgeslagen. Probeer het later opnieuw.</div>';
          return;
        }

        var soort = soorten.find(function (s) { return s.id === selectedSoortId; }) || curSoort;
        var wieId = container.querySelector('#bak-wie-select').value;
        var minEl = container.querySelector('#bak-min-input');
        var secEl = container.querySelector('#bak-sec-input');
        var parsed = SD.bakLogica.parseTijdNaarTienden(
          soort ? soort.invoertype : 'seconden',
          soort && soort.invoertype === 'minuten_seconden'
            ? { minuten: minEl ? minEl.value : '0', seconden: secEl ? secEl.value : '' }
            : (secEl ? secEl.value : '')
        );

        if (!parsed.ok) {
          errBox.innerHTML = '<div class="form-error">' + SD.utils.escapeHtml(parsed.error) + '</div>';
          return;
        }

        var btn = container.querySelector('#bak-submit-btn');
        btn.disabled = true;
        btn.textContent = 'Opslaan…';

        SD.api
          .bakAddTijd(soort.id, wieId, parsed.tienden)
          .then(function () {
            SD.utils.showToast('Tijd opgeslagen.', 'success');
            return loadState(true);
          })
          .then(function () {
            renderMobileView(container);
          })
          .catch(function (err) {
            btn.disabled = false;
            btn.textContent = 'Tijd opslaan';
            var msg = SD.utils.isNetworkError(err) ? 'Geen wifi — tijd niet opgeslagen.' : (err.message || 'Opslaan mislukt.');
            errBox.innerHTML = '<div class="form-error">' + SD.utils.escapeHtml(msg) + '</div>';
          });
      });
    }

    bindDeleteEvents(container, function () { renderMobileView(container); });
  }

  function bindDeleteEvents(container, rerenderFn) {
    container.querySelectorAll('[data-bak-ask-del]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        pendingDeleteTijdId = btn.getAttribute('data-bak-ask-del');
        rerenderFn();
      });
    });
    container.querySelectorAll('[data-bak-cancel-del]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        pendingDeleteTijdId = null;
        rerenderFn();
      });
    });
    container.querySelectorAll('[data-bak-confirm-del]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        if (SD.app && SD.app.isOnline && !SD.app.isOnline()) {
          SD.utils.showToast('Geen wifi — tijd niet verwijderd.', 'error');
          return;
        }
        var id = btn.getAttribute('data-bak-confirm-del');
        btn.disabled = true;
        SD.api
          .bakDeleteTijd(id)
          .then(function () {
            pendingDeleteTijdId = null;
            SD.utils.showToast('Tijd verwijderd.', 'info');
            return loadState(true);
          })
          .then(function () { rerenderFn(); })
          .catch(function (err) {
            btn.disabled = false;
            SD.utils.showToast(err.message || 'Verwijderen mislukt.', 'error');
          });
      });
    });
  }

  // --- Huis-iPad weergave (wordt uitgebreid gebruikt in Onderdeel 6) ---

  function clearIpadUndoTimer() {
    if (ipadUndoTimer) {
      clearInterval(ipadUndoTimer);
      ipadUndoTimer = null;
    }
  }

  function renderIpadView(container) {
    if (!container) return;
    if (!cachedState) {
      container.innerHTML = '<div class="loading-box">Bak-tijden ophalen…</div>';
      loadState(false)
        .then(function () { renderIpadView(container); })
        .catch(function (err) {
          container.innerHTML = '<div class="form-error">' + SD.utils.escapeHtml(err.message || 'Kon bak-tijden niet laden.') + '</div>';
        });
      return;
    }

    var soorten = ((cachedState && cachedState.soorten) || []).filter(function (s) { return s.actief !== false; });
    var tijden = (cachedState && cachedState.tijden) || [];
    var allHgs = (cachedState && cachedState.huisgenoten) || [];
    var actieveHgs = allHgs.filter(function (h) { return h.actief !== false; });
    var actieveIds = actieveHgs.map(function (h) { return h.id; });
    var hgMap = buildHgMap(allHgs);
    var auth = SD.settings ? SD.settings.getAuthState() : {};
    var isAdmin = !!auth.isAdmin;

    if (ipadMode === 'invoeren') {
      renderIpadInputScreen(container, soorten, actieveHgs);
      return;
    }

    // 60s ongedaan-maken balk (L5)
    var undoBarHtml = '';
    if (ipadLastSaved && ipadLastSaved.expiresAtMs > Date.now()) {
      var secLeft = Math.max(1, Math.ceil((ipadLastSaved.expiresAtMs - Date.now()) / 1000));
      undoBarHtml =
        '<div class="undo-bar has-undo" id="ipad-bak-undo-bar">' +
          '<div class="undo-info">Laatste tijd: <strong>' + SD.utils.escapeHtml(ipadLastSaved.naam) + '</strong> &middot; ' +
            SD.utils.escapeHtml(ipadLastSaved.soortNaam) + ' (' + SD.utils.escapeHtml(ipadLastSaved.formatted) + ') ' +
            '<span class="undo-timer tabular">&middot; nog ' + secLeft + 's</span>' +
          '</div>' +
          '<button type="button" class="btn-undo" id="ipad-bak-undo-btn">Ongedaan maken</button>' +
        '</div>';
    } else if (ipadLastSaved) {
      ipadLastSaved = null;
      clearIpadUndoTimer();
    }

    var podiaGridHtml = soorten.map(function (s) {
      return renderPodiumCardHtml(s, tijden, actieveIds, hgMap, { isIpad: true });
    }).join('');

    // Als admin ingelogd is op iPad (M6): laatste tijden met verwijderknop
    var adminDelHtml = '';
    if (isAdmin) {
      var soortMap = {};
      soorten.forEach(function (s) { soortMap[s.id] = s; });
      var recentAdmin = tijden.filter(function (t) { return !t.verwijderd_op && soortMap[t.soort_id]; }).slice(-12).reverse();
      adminDelHtml =
        '<section class="section-card" style="margin-top:12px;">' +
          '<h3 class="section-card-title" style="margin-bottom:8px;">Admin: tijden verwijderen</h3>' +
          (recentAdmin.length
            ? recentAdmin.map(function (t) {
                var s = soortMap[t.soort_id];
                var hg = hgMap[t.huisgenoot_id];
                var isDel = pendingDeleteTijdId === t.id;
                return (
                  '<div class="r02-record-row">' +
                    '<div><strong>' + SD.utils.escapeHtml(hg ? hg.naam : '?') + '</strong> &middot; ' + SD.utils.escapeHtml(s.naam) + ' &middot; <span class="tabular">' + SD.utils.escapeHtml(SD.bakLogica.formatTienden(t.tienden, s.invoertype)) + '</span></div>' +
                    (!isDel
                      ? '<button type="button" class="btn btn-sm btn-danger" data-bak-ask-del="' + SD.utils.escapeHtml(t.id) + '">Verwijderen</button>'
                      : '<div style="display:flex;gap:6px;"><button type="button" class="btn btn-sm btn-danger" data-bak-confirm-del="' + SD.utils.escapeHtml(t.id) + '">Ja</button><button type="button" class="btn btn-sm" data-bak-cancel-del="' + SD.utils.escapeHtml(t.id) + '">Nee</button></div>') +
                  '</div>'
                );
              }).join('')
            : '<p class="form-help" style="margin:0;">Geen tijden.</p>') +
        '</section>';
    }

    container.innerHTML =
      '<div class="r02-ipad-bak-wrap">' +
        '<div class="r02-ipad-bak-top">' +
          '<button type="button" class="btn btn-primary r02-ipad-big-cta" id="ipad-bak-open-input">Tijd invoeren</button>' +
          undoBarHtml +
        '</div>' +
        '<div class="r02-ipad-bak-main">' +
          '<div class="r02-ipad-podia-grid">' + podiaGridHtml + '</div>' +
          '<div class="r02-ipad-feed-col">' + renderRecordFeedHtml(cachedState) + adminDelHtml + '</div>' +
        '</div>' +
      '</div>';

    var openBtn = container.querySelector('#ipad-bak-open-input');
    if (openBtn) {
      openBtn.addEventListener('click', function () {
        ipadMode = 'invoeren';
        ipadFormSoortId = soorten[0] ? soorten[0].id : null;
        ipadFormPersonId = null;
        ipadPadMin = '';
        ipadPadSec = '';
        ipadPadFocus = 'sec';
        renderIpadView(container);
      });
    }

    var undoBtn = container.querySelector('#ipad-bak-undo-btn');
    if (undoBtn && ipadLastSaved) {
      undoBtn.addEventListener('click', function () {
        if (SD.app && SD.app.isOnline && !SD.app.isOnline()) {
          SD.utils.showToast('Geen wifi — kon niet ongedaan maken.', 'error');
          return;
        }
        undoBtn.disabled = true;
        SD.api
          .ipadBakUndoTijd(ipadLastSaved.id)
          .then(function () {
            ipadLastSaved = null;
            clearIpadUndoTimer();
            SD.utils.showToast('Laatste tijd ongedaan gemaakt.', 'info');
            return loadState(true);
          })
          .then(function () { renderIpadView(container); })
          .catch(function (err) {
            undoBtn.disabled = false;
            SD.utils.showToast(err.message || 'Ongedaan maken mislukt.', 'error');
          });
      });
    }

    bindDeleteEvents(container, function () { renderIpadView(container); });
  }

  function renderIpadInputScreen(container, soorten, actieveHgs) {
    var curSoort = soorten.find(function (s) { return s.id === ipadFormSoortId; }) || soorten[0] || null;
    if (curSoort) ipadFormSoortId = curSoort.id;
    var isMinSec = !!(curSoort && curSoort.invoertype === 'minuten_seconden');
    if (!isMinSec) ipadPadFocus = 'sec';

    var soortTiles = soorten.map(function (s) {
      var isAct = curSoort && s.id === curSoort.id;
      return '<button type="button" class="r02-ipad-soort-tile' + (isAct ? ' is-active' : '') + '" data-ipad-bak-soort="' + SD.utils.escapeHtml(s.id) + '">' + SD.utils.escapeHtml(s.naam) + '</button>';
    }).join('');

    var personTiles = actieveHgs.map(function (h) {
      var isAct = ipadFormPersonId === h.id;
      var col = SD.utils.safeTileColor(h.kleur);
      return (
        '<button type="button" class="r02-who-tile' + (isAct ? ' is-active' : '') + '" data-ipad-bak-person="' + SD.utils.escapeHtml(h.id) + '">' +
          '<span class="turf-tile-stripe" style="background-color:' + SD.utils.escapeHtml(col) + ';"></span>' +
          '<span class="r02-who-tile-name">' + SD.utils.escapeHtml(h.naam) + '</span>' +
        '</button>'
      );
    }).join('');

    var displayHtml = isMinSec
      ? '<div class="r02-pad-display-pair">' +
          '<button type="button" class="r02-pad-display-box' + (ipadPadFocus === 'min' ? ' is-focused' : '') + '" data-pad-focus="min">' +
            '<span class="r02-pad-display-label">Minuten</span>' +
            '<strong class="tabular">' + SD.utils.escapeHtml(ipadPadMin || '0') + '</strong>' +
          '</button>' +
          '<button type="button" class="r02-pad-display-box' + (ipadPadFocus === 'sec' ? ' is-focused' : '') + '" data-pad-focus="sec">' +
            '<span class="r02-pad-display-label">Seconden</span>' +
            '<strong class="tabular">' + SD.utils.escapeHtml(ipadPadSec || '0,0') + '</strong>' +
          '</button>' +
        '</div>'
      : '<div class="r02-pad-display-box is-focused">' +
          '<span class="r02-pad-display-label">Seconden</span>' +
          '<strong class="tabular">' + SD.utils.escapeHtml(ipadPadSec || '0,0') + ' s</strong>' +
        '</div>';

    var keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9', ',', '0', 'back'];
    var padHtml =
      '<div class="r02-numpad-grid">' +
        keys.map(function (k) {
          var label = k === 'back' ? 'Wis' : k;
          return '<button type="button" class="r02-numpad-btn" data-pad-key="' + k + '">' + label + '</button>';
        }).join('') +
      '</div>';

    container.innerHTML =
      '<div class="r02-ipad-input-shell">' +
        '<div class="r02-ipad-input-head">' +
          '<h2 style="margin:0;font-family:var(--font-display);font-size:24px;">Tijd invoeren</h2>' +
          '<button type="button" class="btn" id="ipad-bak-cancel-input">Terug naar podium</button>' +
        '</div>' +
        '<div id="ipad-bak-error"></div>' +
        '<div class="r02-ipad-input-grid">' +
          '<div class="r02-ipad-input-left">' +
            '<div class="section-card">' +
              '<div class="form-label">1. Kies soort</div>' +
              '<div class="r02-ipad-soort-grid">' + soortTiles + '</div>' +
            '</div>' +
            '<div class="section-card">' +
              '<div class="form-label">2. Wie dronk?</div>' +
              '<div class="r02-who-grid">' + personTiles + '</div>' +
            '</div>' +
          '</div>' +
          '<div class="r02-ipad-input-right section-card">' +
            '<div class="form-label">3. Vul tijd in (' + SD.utils.escapeHtml(curSoort ? curSoort.naam : '') + ')</div>' +
            displayHtml +
            padHtml +
            '<button type="button" class="btn btn-primary r02-ipad-big-cta btn-full" id="ipad-bak-save-btn" style="margin-top:12px;">Tijd opslaan</button>' +
          '</div>' +
        '</div>' +
      '</div>';

    container.querySelector('#ipad-bak-cancel-input').addEventListener('click', function () {
      ipadMode = 'overzicht';
      renderIpadView(container);
    });

    container.querySelectorAll('[data-ipad-bak-soort]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        ipadFormSoortId = btn.getAttribute('data-ipad-bak-soort');
        ipadPadMin = '';
        ipadPadSec = '';
        ipadPadFocus = 'sec';
        renderIpadView(container);
      });
    });

    container.querySelectorAll('[data-ipad-bak-person]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        ipadFormPersonId = btn.getAttribute('data-ipad-bak-person');
        renderIpadView(container);
      });
    });

    container.querySelectorAll('[data-pad-focus]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        ipadPadFocus = btn.getAttribute('data-pad-focus');
        renderIpadView(container);
      });
    });

    container.querySelectorAll('[data-pad-key]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var k = btn.getAttribute('data-pad-key');
        if (ipadPadFocus === 'min' && isMinSec) {
          if (k === 'back') ipadPadMin = ipadPadMin.slice(0, -1);
          else if (/^\d$/.test(k) && ipadPadMin.length < 2) ipadPadMin += k;
        } else {
          if (k === 'back') {
            ipadPadSec = ipadPadSec.slice(0, -1);
          } else if (k === ',') {
            if (ipadPadSec.indexOf(',') === -1) {
              ipadPadSec = (ipadPadSec || '0') + ',';
            }
          } else if (/^\d$/.test(k)) {
            var commaIdx = ipadPadSec.indexOf(',');
            if (commaIdx !== -1 && ipadPadSec.length - commaIdx > 1) return; // max 1 decimaal
            if (commaIdx === -1 && ipadPadSec.length >= 4) return;
            ipadPadSec += k;
          }
        }
        renderIpadView(container);
      });
    });

    container.querySelector('#ipad-bak-save-btn').addEventListener('click', function () {
      var errBox = container.querySelector('#ipad-bak-error');
      errBox.innerHTML = '';

      if (SD.app && SD.app.isOnline && !SD.app.isOnline()) {
        errBox.innerHTML = '<div class="form-error">Geen wifi — tijd niet opgeslagen.</div>';
        return;
      }
      if (!curSoort) {
        errBox.innerHTML = '<div class="form-error">Kies een soort.</div>';
        return;
      }
      if (!ipadFormPersonId) {
        errBox.innerHTML = '<div class="form-error">Tik eerst op wie de tijd heeft gezet.</div>';
        return;
      }

      var parsed = SD.bakLogica.parseTijdNaarTienden(
        curSoort.invoertype,
        curSoort.invoertype === 'minuten_seconden'
          ? { minuten: ipadPadMin || '0', seconden: ipadPadSec }
          : ipadPadSec
      );
      if (!parsed.ok) {
        errBox.innerHTML = '<div class="form-error">' + SD.utils.escapeHtml(parsed.error) + '</div>';
        return;
      }

      var saveBtn = container.querySelector('#ipad-bak-save-btn');
      saveBtn.disabled = true;
      saveBtn.textContent = 'Opslaan…';

      SD.api
        .ipadBakAddTijd(curSoort.id, ipadFormPersonId, parsed.tienden)
        .then(function (saved) {
          var hg = actieveHgs.find(function (h) { return h.id === ipadFormPersonId; });
          ipadLastSaved = {
            id: saved && saved.id,
            naam: hg ? hg.naam : 'Huisgenoot',
            soortNaam: curSoort.naam,
            formatted: SD.bakLogica.formatTienden(parsed.tienden, curSoort.invoertype),
            expiresAtMs: Date.now() + 60000
          };
          clearIpadUndoTimer();
          ipadUndoTimer = setInterval(function () {
            if (!ipadLastSaved || ipadLastSaved.expiresAtMs <= Date.now()) {
              ipadLastSaved = null;
              clearIpadUndoTimer();
            }
            if (SD.app && SD.app.getIpadPage && SD.app.getIpadPage() === 'turven' && ipadMode === 'overzicht') {
              var sub = document.getElementById('ipad-turf-subview');
              if (sub && !sub.classList.contains('hidden')) {
                renderIpadView(sub);
              }
            }
          }, 1000);
          ipadMode = 'overzicht';
          return loadState(true);
        })
        .then(function () {
          renderIpadView(container);
        })
        .catch(function (err) {
          saveBtn.disabled = false;
          saveBtn.textContent = 'Tijd opslaan';
          errBox.innerHTML = '<div class="form-error">' + SD.utils.escapeHtml(SD.utils.isNetworkError(err) ? 'Geen wifi — tijd niet opgeslagen.' : (err.message || 'Opslaan mislukt.')) + '</div>';
        });
    });
  }

  SD.bakTijden = {
    loadState: loadState,
    getState: getState,
    renderMobileView: renderMobileView,
    renderIpadView: renderIpadView,
    setIpadMode: function (m) { ipadMode = m; }
  };

  global.SD = SD;
})(window);
