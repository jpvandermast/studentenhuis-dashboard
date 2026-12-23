/* ============================================================================
   Huize Simba — Bak tijden (Telefoon C2–C4 & Huis-iPad met cijferblok)
   - Podium 1–2–3 + ranglijst 4+ (alleen wie een tijd heeft; jij in .jij)
   - Tik op een naam toont al zijn tijden voor de gekozen drank
   - Laatste records (alle dranken) & Jouw tijden (gekozen drank)
   - Verwijderen alleen eigenaar of admin (C4), via sd_r06_bak_delete_tijd
     met 6s uitgesteld ongedaan maken (H1, H2)
   - Huis-iPad: breed venster met eigen cijferblok (.pad9)
   ============================================================================ */

(function (global) {
  'use strict';

  var SD = global.SD || {};
  var cachedState = null;
  var selectedSoortId = null;
  var loadingPromise = null;
  var loadError = false;
  var lastRenderOpts = null;

  function esc(str) { return SD.utils.escapeHtml(str); }
  function ic(name) { return SD.dsIcons.icon(name); }
  function tile(name, cat, extra) { return SD.dsIcons.tile(name, cat, extra); }
  function person(naam, kleur, extra) { return SD.dsIcons.person(naam, kleur, extra); }

  function shortDate(iso) {
    if (!iso) return '';
    return SD.dsUi.formatShortDate(String(iso).slice(0, 10));
  }

  function formatTime(tienden, invoertype) {
    if (SD.bakLogica && SD.bakLogica.formatTienden) {
      return SD.bakLogica.formatTienden(tienden, invoertype);
    }
    var s = Math.floor(tienden / 10);
    var d = tienden % 10;
    return s + ',' + d + ' s';
  }

  function buildHgMap(st) {
    var map = {};
    ((st && st.huisgenoten) || []).forEach(function (h) { map[h.id] = h; });
    return map;
  }

  function activeSoorten(st) {
    return ((st && st.soorten) || []).filter(function (s) { return s && s.actief !== false; });
  }

  function getSelectedSoort(st) {
    var list = activeSoorten(st);
    if (!list.length) return null;
    var found = list.find(function (s) { return s.id === selectedSoortId; });
    if (found) return found;
    selectedSoortId = list[0].id;
    return list[0];
  }

  function computeFullRanking(tijden, soortId, activeHgIds) {
    var activeSet = {};
    activeHgIds.forEach(function (id) { activeSet[id] = true; });
    var best = {};
    (tijden || []).forEach(function (row) {
      if (!row || row.verwijderd_op || row.soort_id !== soortId) return;
      if (!activeSet[row.huisgenoot_id]) return;
      var ex = best[row.huisgenoot_id];
      if (!ex || row.tienden < ex.tienden || (row.tienden === ex.tienden && String(row.aangemaakt_op) < String(ex.aangemaakt_op))) {
        best[row.huisgenoot_id] = row;
      }
    });
    return Object.keys(best).map(function (k) { return best[k]; }).sort(function (a, b) {
      if (a.tienden !== b.tienden) return a.tienden - b.tienden;
      return String(a.aangemaakt_op || '').localeCompare(String(b.aangemaakt_op || ''));
    });
  }

  function loadState(force) {
    if (loadingPromise && !force) return loadingPromise;
    loadError = false;
    loadingPromise = SD.api.fetchBakState()
      .then(function (data) {
        loadingPromise = null;
        cachedState = data;
        loadError = false;
        if (lastRenderOpts && lastRenderOpts.container && lastRenderOpts.container.isConnected) {
          render(lastRenderOpts.container, lastRenderOpts);
        }
        return data;
      })
      .catch(function (err) {
        loadingPromise = null;
        loadError = true;
        if (lastRenderOpts && lastRenderOpts.container && lastRenderOpts.container.isConnected) {
          render(lastRenderOpts.container, lastRenderOpts);
        }
        throw err;
      });
    return loadingPromise;
  }

  function canDeleteRow(row, isIpad) {
    if (isIpad) return false;
    var auth = SD.settings ? SD.settings.getAuthState() : {};
    if (SD.r06Logica && SD.r06Logica.canDeleteBakTijdR06) {
      return SD.r06Logica.canDeleteBakTijdR06(row, auth, Date.now());
    }
    return !!auth.isAdmin || (!!auth.huisgenootId && row.huisgenoot_id === auth.huisgenootId);
  }

  function deleteTimeWithUndo(row, onDone) {
    if (!row || !cachedState) return;
    if (!SD.app || !SD.app.isOnline()) {
      SD.dsUi.showToast('Dit kan weer zodra je internet hebt.');
      return;
    }
    // Optimistisch soft-deleten in lokale cache
    var prev = row.verwijderd_op || null;
    row.verwijderd_op = new Date().toISOString();
    if (typeof onDone === 'function') onDone();

    var useR06 = !!SD.api.r06BakDeleteTijd;
    SD.dsUi.showToast('Tijd verwijderd', {
      onUndo: function () {
        row.verwijderd_op = prev;
        if (typeof onDone === 'function') onDone();
      },
      onCommit: function () {
        var req = useR06 ? SD.api.r06BakDeleteTijd(row.id) : SD.api.bakDeleteTijd(row.id);
        return req.catch(function (err) {
          if (SD.api.isMissingRpcError && SD.api.isMissingRpcError(err)) {
            return SD.api.bakDeleteTijd(row.id);
          }
          throw err;
        });
      },
      onRollback: function () {
        row.verwijderd_op = prev;
        if (typeof onDone === 'function') onDone();
      }
    });
  }

  function openPersonTimesPanel(hgId, soort, isIpad) {
    if (!cachedState || !soort) return;
    var hgMap = buildHgMap(cachedState);
    var hg = hgMap[hgId];
    var auth = SD.settings ? SD.settings.getAuthState() : {};
    var isMe = !isIpad && auth.huisgenootId && auth.huisgenootId === hgId;

    function buildHtml() {
      var list = (cachedState.tijden || [])
        .filter(function (t) { return !t.verwijderd_op && t.soort_id === soort.id && t.huisgenoot_id === hgId; })
        .sort(function (a, b) { return a.tienden - b.tienden; });
      if (!list.length) return '<p class="ds-sub">Geen tijden meer voor deze drank.</p>';
      return (
        '<p class="ds-sub">' + esc(soort.naam) + '</p>' +
        '<div>' +
          list.map(function (t, idx) {
            var showDel = canDeleteRow(t, isIpad);
            return (
              '<div class="ds-row">' +
                tile('timer', idx === 0 ? 'a' : '') +
                '<span class="grow">' +
                  '<span class="ds-item lijn num">' + esc(formatTime(t.tienden, soort.invoertype)) + '</span>' +
                  '<span class="ds-sub">' + esc(shortDate(t.aangemaakt_op)) + (idx === 0 ? ', beste' : '') + '</span>' +
                '</span>' +
                (showDel
                  ? '<button type="button" class="ds-icon-btn" style="margin-right:-10px" data-bt-del="' + esc(t.id) + '" aria-label="Tijd verwijderen">' + ic('trash') + '</button>'
                  : '') +
              '</div>'
            );
          }).join('') +
        '</div>'
      );
    }

    function bind(body) {
      body.querySelectorAll('[data-bt-del]').forEach(function (btn) {
        btn.addEventListener('click', function () {
          var id = btn.getAttribute('data-bt-del');
          var row = (cachedState.tijden || []).find(function (t) { return t.id === id; });
          if (!row) return;
          deleteTimeWithUndo(row, function () {
            if (lastRenderOpts && lastRenderOpts.container) render(lastRenderOpts.container, lastRenderOpts);
            var stillHas = (cachedState.tijden || []).some(function (t) { return !t.verwijderd_op && t.soort_id === soort.id && t.huisgenoot_id === hgId; });
            if (stillHas && SD.dsUi.isPanelOpen()) {
              SD.dsUi.updatePanelContent(buildHtml(), bind);
            } else if (!stillHas && SD.dsUi.isPanelOpen()) {
              SD.dsUi.closePanel();
            }
          });
        });
      });
    }

    SD.dsUi.openPanel({
      title: isMe ? 'Jouw tijden' : (hg ? hg.naam : 'Tijden'),
      html: buildHtml(),
      onRender: bind
    });
  }

  function openAddTimeModal(isIpad) {
    if (!cachedState) return;
    if (!SD.app || !SD.app.isOnline()) {
      SD.dsUi.showToast('Dit kan weer zodra je internet hebt.');
      return;
    }
    var soorten = activeSoorten(cachedState);
    if (!soorten.length) return;
    var auth = SD.settings ? SD.settings.getAuthState() : {};
    var hgs = (cachedState.huisgenoten || []).filter(function (h) { return h.actief !== false; });
    var curSoort = getSelectedSoort(cachedState);
    var state = {
      soortId: curSoort ? curSoort.id : soorten[0].id,
      hgId: isIpad ? (hgs[0] ? hgs[0].id : null) : (auth.huisgenootId || (hgs[0] ? hgs[0].id : null)),
      digits: '',
      min: '',
      sec: '',
      err: ''
    };

    function formatDigits() {
      var s = soorten.find(function (x) { return x.id === state.soortId; }) || soorten[0];
      var d = state.digits || '';
      if (s.invoertype === 'minuten_seconden') {
        var q = d.padStart(4, '0');
        return (+q.slice(0, -3)) + ':' + q.slice(-3, -1) + ',' + q.slice(-1);
      }
      var z = d.padStart(2, '0');
      return (+z.slice(0, -1)) + ',' + z.slice(-1) + ' s';
    }

    function digitsToTienden() {
      var s = soorten.find(function (x) { return x.id === state.soortId; }) || soorten[0];
      var d = state.digits || '0';
      if (s.invoertype === 'minuten_seconden') {
        return ((+d.slice(0, -3)) || 0) * 600 + ((+d.slice(-3)) || 0);
      }
      return +d;
    }

    function buildHtml() {
      var s = soorten.find(function (x) { return x.id === state.soortId; }) || soorten[0];
      var drinkHtml = '<div class="dr" role="group" aria-label="Kies een drank">' +
        soorten.map(function (x) {
          return '<button type="button" data-bt-fdr="' + esc(x.id) + '" aria-pressed="' + (x.id === state.soortId ? 'true' : 'false') + '">' +
            ic(SD.dsIcons.drinkIcon(x.naam)) + esc(x.naam) +
          '</button>';
        }).join('') +
      '</div>';

      var whoHtml = '<div class="ds-chips one" role="group" aria-label="Wie">' +
        hgs.map(function (h) {
          return '<button type="button" data-bt-fw="' + esc(h.id) + '" aria-pressed="' + (h.id === state.hgId ? 'true' : 'false') + '">' + esc(h.naam) + '</button>';
        }).join('') +
      '</div>';

      if (isIpad) {
        return (
          '<div class="links-rechts">' +
            '<div>' +
              '<div class="ds-field"><label>Drank</label>' + drinkHtml + '</div>' +
              '<div class="ds-field"><label>Wie</label>' + whoHtml + '</div>' +
            '</div>' +
            '<div>' +
              '<output class="tijdG num">' + esc(formatDigits()) + '</output>' +
              (state.err ? '<p class="ds-error" role="alert">' + esc(state.err) + '</p>' : '') +
              '<div class="pad9">' +
                [1, 2, 3, 4, 5, 6, 7, 8, 9, '', 0, 'x'].map(function (k) {
                  if (k === '') return '<span></span>';
                  return '<button type="button" data-bt-cf="' + k + '" class="num"' + (k === 'x' ? ' aria-label="Wis"' : '') + '>' +
                    (k === 'x' ? ic('wis') : k) +
                  '</button>';
                }).join('') +
              '</div>' +
            '</div>' +
          '</div>' +
          '<button type="button" class="ds-btn main wide knop" id="bt-save-btn">Tijd opslaan</button>'
        );
      }

      var inputs = s.invoertype === 'minuten_seconden'
        ? '<div class="twee">' +
            '<div class="ds-field"><label for="bt-min">Minuten</label><input id="bt-min" inputmode="numeric" value="' + esc(state.min) + '" placeholder="0"></div>' +
            '<div class="ds-field"><label for="bt-sec">Seconden</label><input id="bt-sec" inputmode="decimal" value="' + esc(state.sec) + '" placeholder="48,2"></div>' +
          '</div>'
        : '<div class="ds-field"><label for="bt-sec">Seconden</label><input id="bt-sec" inputmode="decimal" value="' + esc(state.sec) + '" placeholder="3,4"></div>';

      return (
        '<div class="ds-field"><label>Drank</label>' + drinkHtml + '</div>' +
        '<div class="ds-field"><label>Wie</label>' + whoHtml + '</div>' +
        inputs +
        (state.err ? '<p class="ds-error" role="alert">' + esc(state.err) + '</p>' : '') +
        '<button type="button" class="ds-btn main wide knop" id="bt-save-btn">Tijd opslaan</button>'
      );
    }

    function bind(body) {
      function syncInputs() {
        var minEl = body.querySelector('#bt-min');
        var secEl = body.querySelector('#bt-sec');
        if (minEl) state.min = minEl.value;
        if (secEl) state.sec = secEl.value;
      }

      body.querySelectorAll('[data-bt-fdr]').forEach(function (btn) {
        btn.addEventListener('click', function () {
          syncInputs();
          state.soortId = btn.getAttribute('data-bt-fdr');
          state.err = '';
          SD.dsUi.updatePanelContent(buildHtml(), bind);
        });
      });

      body.querySelectorAll('[data-bt-fw]').forEach(function (btn) {
        btn.addEventListener('click', function () {
          syncInputs();
          state.hgId = btn.getAttribute('data-bt-fw');
          state.err = '';
          SD.dsUi.updatePanelContent(buildHtml(), bind);
        });
      });

      body.querySelectorAll('[data-bt-cf]').forEach(function (btn) {
        btn.addEventListener('click', function () {
          var k = btn.getAttribute('data-bt-cf');
          state.err = '';
          state.digits = k === 'x' ? state.digits.slice(0, -1) : (state.digits + k).replace(/^0+/, '').slice(0, 5);
          SD.dsUi.updatePanelContent(buildHtml(), bind);
        });
      });

      body.querySelector('#bt-save-btn').addEventListener('click', function () {
        syncInputs();
        var s = soorten.find(function (x) { return x.id === state.soortId; }) || soorten[0];
        if (!state.hgId) {
          state.err = 'Kies eerst wie';
          SD.dsUi.updatePanelContent(buildHtml(), bind);
          return;
        }
        var tienden;
        if (isIpad) {
          tienden = digitsToTienden();
          if (!(tienden > 0 && tienden < 36000)) {
            state.err = 'Tik de tijd in';
            SD.dsUi.updatePanelContent(buildHtml(), bind);
            return;
          }
        } else {
          var parsed = SD.bakLogica
            ? SD.bakLogica.parseTijdNaarTienden(s.invoertype, { minuten: state.min, seconden: state.sec })
            : { ok: false, error: 'Ongeldige tijd' };
          if (!parsed.ok) {
            state.err = parsed.error || 'Vul een tijd in, zoals 3,4';
            SD.dsUi.updatePanelContent(buildHtml(), bind);
            return;
          }
          tienden = parsed.tienden;
        }

        var btn = body.querySelector('#bt-save-btn');
        btn.disabled = true;
        var req = isIpad
          ? SD.api.ipadBakAddTijd(s.id, state.hgId, tienden)
          : SD.api.bakAddTijd(s.id, state.hgId, tienden);

        req.then(function (created) {
          selectedSoortId = s.id;
          var hg = hgs.find(function (h) { return h.id === state.hgId; });
          var label = formatTime(tienden, s.invoertype) + ' van ' + (!isIpad && state.hgId === auth.huisgenootId ? 'jou' : (hg ? hg.naam : '?')) + ' staat erbij';
          SD.dsUi.closePanel();
          return loadState(true).then(function () {
            // Directe undo werkt ook als je voor een ander invoerde (C4)!
            SD.dsUi.showToast(label, {
              onUndo: created && created.id ? function () {
                var undoReq = isIpad
                  ? SD.api.ipadBakUndoTijd(created.id)
                  : (SD.api.r06BakDeleteTijd ? SD.api.r06BakDeleteTijd(created.id) : SD.api.bakDeleteTijd(created.id));
                undoReq.then(function () { loadState(true); })
                  .catch(function (err) {
                    SD.dsUi.showToast((err && err.message) || 'Ongedaan maken mislukt.', { isError: true });
                  });
              } : null
            });
          });
        }).catch(function (err) {
          btn.disabled = false;
          state.err = (err && err.message) || 'Opslaan mislukt.';
          SD.dsUi.updatePanelContent(buildHtml(), bind);
        });
      });
    }

    SD.dsUi.openPanel({
      title: 'Tijd toevoegen',
      wide: isIpad,
      html: buildHtml(),
      onRender: bind
    });
  }

  function render(container, opts) {
    if (!container) return;
    var o = opts || {};
    var isIpad = o.mode === 'ipad';
    lastRenderOpts = Object.assign({ container: container }, o);

    if (!cachedState) {
      if (loadError) {
        container.innerHTML = SD.dsUi.renderErrorState(isIpad ? 'Bak tijden' : '', 'Er is niets kwijt. Probeer het zo nog eens.', 'bt-retry');
        var retry = container.querySelector('#bt-retry');
        if (retry) retry.addEventListener('click', function () { loadState(true); });
      } else {
        container.innerHTML = isIpad
          ? SD.dsUi.renderSkeleton('Bak tijden', 'list')
          : '<div class="ds-skel" style="height:72px;border-radius:18px"></div><div class="ds-skel" style="height:220px;margin-top:16px"></div>';
        loadState(false);
      }
      return;
    }

    var soorten = activeSoorten(cachedState);
    var curSoort = getSelectedSoort(cachedState);
    var hgMap = buildHgMap(cachedState);
    var activeHgs = (cachedState.huisgenoten || []).filter(function (h) { return h.actief !== false; });
    var activeHgIds = activeHgs.map(function (h) { return h.id; });
    var auth = SD.settings ? SD.settings.getAuthState() : {};
    var myId = isIpad ? null : auth.huisgenootId;

    var ranking = curSoort ? computeFullRanking(cachedState.tijden || [], curSoort.id, activeHgIds) : [];
    var podiumItem = function (idx) {
      var r = ranking[idx];
      if (!r) return '<div></div>';
      var hg = hgMap[r.huisgenoot_id] || { naam: '?', kleur: '#888' };
      return '<button type="button" class="p' + (idx + 1) + '" data-bt-person="' + esc(r.huisgenoot_id) + '" aria-label="' + (idx + 1) + '. ' + esc(hg.naam) + ', ' + esc(formatTime(r.tienden, curSoort.invoertype)) + '">' +
        person(hg.naam, hg.kleur) +
        '<b>' + esc(hg.naam) + '</b>' +
        '<span class="num">' + esc(formatTime(r.tienden, curSoort.invoertype)) + '</span>' +
        '<i>' + (idx + 1) + '</i>' +
      '</button>';
    };

    var drinkHtml = '<div class="dr" role="group" aria-label="Kies een drank">' +
      soorten.map(function (s) {
        return '<button type="button" data-bt-soort="' + esc(s.id) + '" aria-pressed="' + (curSoort && s.id === curSoort.id ? 'true' : 'false') + '">' +
          ic(SD.dsIcons.drinkIcon(s.naam)) + esc(s.naam) +
        '</button>';
      }).join('') +
    '</div>';

    var restRows = ranking.slice(3).map(function (r, idx) {
      var hg = hgMap[r.huisgenoot_id] || { naam: '?', kleur: '#888' };
      var isMe = !isIpad && myId && r.huisgenoot_id === myId;
      return '<button type="button" class="ds-row ' + (isIpad ? 'smal' : '') + (isMe ? ' jij' : '') + '" data-bt-person="' + esc(r.huisgenoot_id) + '">' +
        '<span class="plek num">' + (idx + 4) + '</span>' +
        person(hg.naam, hg.kleur) +
        '<span class="grow ds-item lijn">' + esc(hg.naam) + '</span>' +
        '<span class="ds-item num">' + esc(formatTime(r.tienden, curSoort.invoertype)) + '</span>' +
      '</button>';
    }).join('');

    var records = (SD.bakLogica && SD.bakLogica.berekenRecordFeed)
      ? SD.bakLogica.berekenRecordFeed(cachedState.tijden || [], cachedState.soorten || [], hgMap, 4)
      : [];
    var recordsHtml = records.length
      ? '<h2 class="ds-section">Laatste records</h2>' +
        '<div class="ds-list">' +
          records.map(function (ev) {
            var hg = hgMap[ev.huisgenoot_id] || { naam: ev.huisgenoot_naam, kleur: '#888' };
            var sub = shortDate(ev.aangemaakt_op) + (ev.is_eerste_record ? ', eerste record' : (', was ' + formatTime(ev.vorige_tienden, ev.invoertype) + ' van ' + ev.vorige_houder_naam));
            return '<div class="ds-row">' +
              person(hg.naam, hg.kleur) +
              '<span class="grow"><span class="ds-item lijn">' + esc(hg.naam) + ', ' + esc(ev.soort_naam.toLowerCase()) + '</span><span class="ds-sub">' + esc(sub) + '</span></span>' +
              '<span class="ds-item num">' + esc(formatTime(ev.nieuwe_tienden, ev.invoertype)) + '</span>' +
            '</div>';
          }).join('') +
        '</div>'
      : '';

    var mijnTijdenHtml = '';
    if (!isIpad && myId && curSoort) {
      var mine = (cachedState.tijden || [])
        .filter(function (t) { return !t.verwijderd_op && t.soort_id === curSoort.id && t.huisgenoot_id === myId; })
        .sort(function (a, b) { return a.tienden - b.tienden; });
      if (mine.length) {
        mijnTijdenHtml =
          '<h2 class="ds-section">Jouw tijden, ' + esc(curSoort.naam.toLowerCase()) + '</h2>' +
          '<div class="ds-list">' +
            mine.map(function (t, idx) {
              return '<div class="ds-row">' +
                tile('timer', idx === 0 ? 'a' : '') +
                '<span class="grow"><span class="ds-item lijn num">' + esc(formatTime(t.tienden, curSoort.invoertype)) + '</span><span class="ds-sub">' + esc(shortDate(t.aangemaakt_op)) + (idx === 0 ? ', beste' : '') + '</span></span>' +
                (canDeleteRow(t, false)
                  ? '<button type="button" class="ds-icon-btn" style="margin-right:-10px" data-bt-del-own="' + esc(t.id) + '" aria-label="Tijd verwijderen">' + ic('trash') + '</button>'
                  : '') +
              '</div>';
            }).join('') +
          '</div>';
      }
    }

    if (isIpad) {
      container.innerHTML =
        '<header class="ds-top">' +
          '<h1 class="ds-title">Bak tijden</h1>' +
          '<span class="sp"></span>' +
          '<button type="button" class="ds-btn main" id="bt-ipad-add">Tijd toevoegen</button>' +
        '</header>' +
        drinkHtml +
        (ranking.length
          ? '<div class="kol gelijk">' +
              '<div>' +
                '<div class="pod">' + podiumItem(1) + podiumItem(0) + podiumItem(2) + '</div>' +
                recordsHtml +
              '</div>' +
              '<div>' +
                (restRows ? '<div class="ds-list">' + restRows + '</div>' : '<p class="ds-sub">Nog niet meer dan drie tijden.</p>') +
              '</div>' +
            '</div>'
          : SD.dsUi.renderEmptyState('wine', 'Nog geen tijden', 'Wie zet de eerste?'));
    } else {
      container.innerHTML =
        drinkHtml +
        (ranking.length
          ? '<div class="pod">' + podiumItem(1) + podiumItem(0) + podiumItem(2) + '</div>' +
            (restRows ? '<div class="ds-list mt">' + restRows + '</div>' : '')
          : SD.dsUi.renderEmptyState('wine', 'Nog geen tijden', 'Zet de eerste met het plusje.')) +
        recordsHtml +
        mijnTijdenHtml;
    }

    container.querySelectorAll('[data-bt-soort]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        selectedSoortId = btn.getAttribute('data-bt-soort');
        render(container, o);
      });
    });

    container.querySelectorAll('[data-bt-person]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        if (curSoort) openPersonTimesPanel(btn.getAttribute('data-bt-person'), curSoort, isIpad);
      });
    });

    container.querySelectorAll('[data-bt-del-own]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var id = btn.getAttribute('data-bt-del-own');
        var row = (cachedState.tijden || []).find(function (t) { return t.id === id; });
        if (row) deleteTimeWithUndo(row, function () { render(container, o); });
      });
    });

    var ipadAdd = container.querySelector('#bt-ipad-add');
    if (ipadAdd) ipadAdd.addEventListener('click', function () { openAddTimeModal(true); });
  }

  SD.bakTijden = {
    getState: function () { return cachedState; },
    loadState: loadState,
    render: render,
    openAddTimeModal: openAddTimeModal
  };

  global.SD = SD;
})(window);
