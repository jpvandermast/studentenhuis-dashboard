/* ============================================================================
   Huize Simba — Anytimers (Telefoon C5–C6, Huis-iPad F3 & MacBook whiteboard)
   - Telefoon: Van jou (direct Inzetten, geen "Afgerond"-knop), Op jou,
     Laatst ingezet (max 3 nieuwste incl. oude afgerond zonder undo)
   - Huis-iPad: 11x11 whiteboard (kolom = van, rij = op) + Laatst ingezet
   - MacBook: hergebruikt exact hetzelfde whiteboard met +/- aantal aanpassen
   ============================================================================ */

(function (global) {
  'use strict';

  var SD = global.SD || {};
  var cachedState = null;
  var loadingPromise = null;
  var loadError = false;
  var showInfo = false;
  var lastRenderOpts = null;

  function esc(str) { return SD.utils.escapeHtml(str); }
  function ic(name) { return SD.dsIcons.icon(name); }
  function tile(name, cat, extra) { return SD.dsIcons.tile(name, cat, extra); }
  function person(naam, kleur, extra) { return SD.dsIcons.person(naam, kleur, extra); }

  function shortDate(iso) {
    if (!iso) return '';
    return SD.dsUi.formatShortDate(String(iso).slice(0, 10));
  }

  function buildHgMap(st) {
    var map = {};
    ((st && st.huisgenoten) || []).forEach(function (h) { map[h.id] = h; });
    return map;
  }

  function loadState(force) {
    if (loadingPromise && !force) return loadingPromise;
    loadError = false;
    loadingPromise = SD.api.fetchAnytimersState()
      .then(function (data) {
        loadingPromise = null;
        cachedState = data;
        loadError = false;
        if (SD.app && SD.app.renderAll) SD.app.renderAll();
        return data;
      })
      .catch(function (err) {
        loadingPromise = null;
        loadError = true;
        if (SD.app && SD.app.renderAll) SD.app.renderAll();
        throw err;
      });
    return loadingPromise;
  }

  function buildWhiteboardHtml(state) {
    var hgs = ((state && state.huisgenoten) || []).filter(function (h) { return h.actief !== false; });
    var matrix = SD.anytimerLogica
      ? SD.anytimerLogica.berekenHuisMatrix((state && state.anytimers) || [], hgs)
      : { huisgenoten: hgs, rows: [] };

    return (
      '<div class="ds-card bord">' +
        '<table>' +
          '<thead><tr>' +
            '<th><span class="ds-sub">van</span></th>' +
            matrix.huisgenoten.map(function (h) {
              return '<th scope="col">' + person(h.naam, h.kleur, 'kl') + '<span>' + esc(h.naam) + '</span></th>';
            }).join('') +
          '</tr></thead>' +
          '<tbody>' +
            matrix.rows.map(function (row) {
              return '<tr>' +
                '<th scope="row">op ' + esc(row.op.naam) + '</th>' +
                row.cells.map(function (c) {
                  if (c.isSelf) return '<td class="zelf"></td>';
                  var houder = matrix.huisgenoten.find(function (x) { return x.id === c.houder_id; });
                  var lbl = (houder ? houder.naam : '?') + ' heeft er ' + c.aantal + ' op ' + row.op.naam;
                  return '<td><button type="button" data-any-cel="' + esc(c.houder_id) + ':' + esc(c.op_id) + '" class="num' + (!c.aantal ? ' nul' : '') + '" aria-label="' + esc(lbl) + '">' + (c.aantal || '') + '</button></td>';
                }).join('') +
              '</tr>';
            }).join('') +
          '</tbody>' +
        '</table>' +
      '</div>'
    );
  }

  // Ronde 08 (E1–E5): alleen-lezen bord voor op de telefoon, met eigen naam gemarkeerd
  function buildReadOnlyHouseMatrixHtml(state, myId) {
    var hgs = ((state && state.huisgenoten) || []).filter(function (h) { return h.actief !== false; });
    var matrix = SD.anytimerLogica
      ? SD.anytimerLogica.berekenHuisMatrix((state && state.anytimers) || [], hgs)
      : { huisgenoten: hgs, rows: [] };

    return (
      '<table class="wiewie">' +
        '<thead><tr>' +
          '<th>van →<br>op ↓</th>' +
          matrix.huisgenoten.map(function (h) {
            return '<th scope="col"><span class="' + (h.id === myId ? 'ik' : '') + '">' + esc(h.naam) + '</span></th>';
          }).join('') +
        '</tr></thead>' +
        '<tbody>' +
          matrix.rows.map(function (row) {
            return '<tr>' +
              '<th scope="row" class="' + (row.op.id === myId ? 'ik' : '') + '">' + esc(row.op.naam) + '</th>' +
              row.cells.map(function (c) {
                if (c.isSelf) return '<td class="zelf"></td>';
                var houder = matrix.huisgenoten.find(function (x) { return x.id === c.houder_id; });
                var lbl = c.aantal ? ((houder ? houder.naam : '?') + ' heeft er ' + c.aantal + ' op ' + row.op.naam) : '';
                return '<td class="num' + (c.aantal ? ' vol' : '') + '"' + (lbl ? ' aria-label="' + esc(lbl) + '"' : '') + '>' + (c.aantal || '') + '</td>';
              }).join('') +
            '</tr>';
          }).join('') +
        '</tbody>' +
      '</table>'
    );
  }

  function openHouseMatrixPanel(myId) {
    if (!cachedState) return;
    SD.dsUi.openPanel({
      title: 'Anytimers in huis',
      html: buildReadOnlyHouseMatrixHtml(cachedState, myId)
    });
  }

  function openCellModal(houderId, opId, isIpad, onChanged) {
    if (!cachedState) return;
    var hgMap = buildHgMap(cachedState);
    var houder = hgMap[houderId];
    var op = hgMap[opId];
    if (!houder || !op) return;

    var count = (cachedState.anytimers || []).filter(function (a) {
      return a && a.houder_id === houderId && a.op_id === opId && a.status === 'beschikbaar';
    }).length;

    SD.dsUi.openPanel({
      title: houder.naam + ' op ' + op.naam,
      html:
        '<p class="ds-sub">' + (count ? (esc(houder.naam) + ' heeft er ' + count) : (esc(houder.naam) + ' heeft er nog geen')) + '</p>' +
        (count ? '<button type="button" class="ds-btn main wide knop" id="any-cel-inzet">Inzetten</button>' : '') +
        '<button type="button" class="ds-btn ' + (count ? 'calm mt' : 'main knop') + ' wide" id="any-cel-plus">Er een bij</button>',
      onRender: function (body) {
        var inzetBtn = body.querySelector('#any-cel-inzet');
        if (inzetBtn) {
          inzetBtn.addEventListener('click', function () {
            inzetBtn.disabled = true;
            var req = isIpad ? SD.api.ipadAnytimerInzettenOp(houderId, opId) : SD.api.anytimerInzettenOp(opId);
            req.then(function (row) {
              SD.dsUi.closePanel();
              return loadState(true).then(function () {
                if (typeof onChanged === 'function') onChanged();
                SD.dsUi.showToast(op.naam + ' moet drinken van ' + houder.naam, {
                  onUndo: row && row.id ? function () {
                    var undoReq = isIpad ? SD.api.ipadAnytimerSetStatus(houderId, row.id, 'annuleren') : SD.api.anytimerSetStatus(row.id, 'annuleren');
                    undoReq.then(function () { return loadState(true); }).then(function () { if (typeof onChanged === 'function') onChanged(); });
                  } : null
                });
              });
            }).catch(function (err) {
              inzetBtn.disabled = false;
              SD.dsUi.showToast((err && err.message) || 'Inzetten mislukt.', { isError: true });
            });
          });
        }

        body.querySelector('#any-cel-plus').addEventListener('click', function () {
          var plusBtn = body.querySelector('#any-cel-plus');
          plusBtn.disabled = true;
          var req = isIpad ? SD.api.ipadAnytimerAdd(houderId, opId, null) : SD.api.anytimerAdd(opId, null);
          req.then(function (row) {
            SD.dsUi.closePanel();
            return loadState(true).then(function () {
              if (typeof onChanged === 'function') onChanged();
              SD.dsUi.showToast(houder.naam + ' heeft een anytimer op ' + op.naam, {
                onUndo: row && row.id ? function () {
                  var undoReq = isIpad ? SD.api.ipadAnytimerDelete(houderId, row.id) : SD.api.anytimerDelete(row.id);
                  undoReq.then(function () { return loadState(true); }).then(function () { if (typeof onChanged === 'function') onChanged(); });
                } : null
              });
            });
          }).catch(function (err) {
            plusBtn.disabled = false;
            SD.dsUi.showToast((err && err.message) || 'Toevoegen mislukt.', { isError: true });
          });
        });
      }
    });
  }

  function openIngezetPanel(item, isIpad, onChanged) {
    if (!item) return;
    var whenLabel = shortDate(item.ingezet_op);
    SD.dsUi.openPanel({
      title: isIpad ? (item.houder_naam + ' op ' + item.op_naam) : item.op_naam,
      html:
        '<p class="ds-sub">Ingezet ' + esc(whenLabel) + '</p>' +
        (item.reden ? '<p class="omsch">' + esc(item.reden) + '</p>' : '') +
        (item.kanOngedaan
          ? '<button type="button" class="ds-btn calm wide knop" id="any-undo-inzet">Inzetten ongedaan maken</button>' +
            '<p class="ds-small" style="text-align:center;margin-top:10px">' + (isIpad ? (esc(item.houder_naam) + ' heeft hem dan weer om in te zetten.') : 'Je hebt hem dan weer om in te zetten.') + '</p>'
          : '<p class="ds-sub mt">Deze anytimer is al eerder afgerond en kan niet meer terug.</p>'),
      onRender: function (body) {
        var btn = body.querySelector('#any-undo-inzet');
        if (!btn) return;
        btn.addEventListener('click', function () {
          btn.disabled = true;
          var req = isIpad
            ? SD.api.ipadAnytimerSetStatus(item.houder_id, item.id, 'annuleren')
            : SD.api.anytimerSetStatus(item.id, 'annuleren');
          req.then(function () {
            SD.dsUi.closePanel();
            return loadState(true).then(function () {
              if (typeof onChanged === 'function') onChanged();
              SD.dsUi.showToast(isIpad ? (item.houder_naam + ' heeft hem weer') : ('Je anytimer op ' + item.op_naam + ' is terug'));
            });
          }).catch(function (err) {
            btn.disabled = false;
            SD.dsUi.showToast((err && err.message) || 'Terugzetten mislukt.', { isError: true });
          });
        });
      }
    });
  }

  function openAddModal() {
    if (!cachedState) return;
    if (!SD.app || !SD.app.isOnline()) {
      SD.dsUi.showToast('Dit kan weer zodra je internet hebt.');
      return;
    }
    var auth = SD.settings ? SD.settings.getAuthState() : {};
    var others = (cachedState.huisgenoten || []).filter(function (h) { return h.actief !== false && h.id !== auth.huisgenootId; });
    var state = { opId: '', reden: '', err: '' };

    function buildHtml() {
      return (
        '<div class="ds-field"><label>Op wie</label>' +
          '<div class="ds-chips one" role="group">' +
            others.map(function (h) {
              return '<button type="button" data-any-op="' + esc(h.id) + '" aria-pressed="' + (h.id === state.opId ? 'true' : 'false') + '">' + esc(h.naam) + '</button>';
            }).join('') +
          '</div>' +
          (state.err ? '<p class="ds-error" role="alert">' + esc(state.err) + '</p>' : '') +
        '</div>' +
        '<div class="ds-field"><label for="any-reden">Waarom <span>hoeft niet</span></label>' +
          '<input id="any-reden" maxlength="60" value="' + esc(state.reden) + '" placeholder="Gewonnen met pokeren" autocomplete="off">' +
        '</div>' +
        '<button type="button" class="ds-btn main wide knop" id="any-add-save">Anytimer toevoegen</button>'
      );
    }

    function bind(body) {
      body.querySelectorAll('[data-any-op]').forEach(function (btn) {
        btn.addEventListener('click', function () {
          var rEl = body.querySelector('#any-reden');
          if (rEl) state.reden = rEl.value;
          state.opId = btn.getAttribute('data-any-op');
          state.err = '';
          SD.dsUi.updatePanelContent(buildHtml(), bind);
        });
      });
      body.querySelector('#any-add-save').addEventListener('click', function () {
        var rEl = body.querySelector('#any-reden');
        state.reden = rEl ? rEl.value.trim() : '';
        if (!state.opId) {
          state.err = 'Kies op wie je een anytimer hebt';
          SD.dsUi.updatePanelContent(buildHtml(), bind);
          return;
        }
        var btn = body.querySelector('#any-add-save');
        btn.disabled = true;
        SD.api.anytimerAdd(state.opId, state.reden || null)
          .then(function (row) {
            var hg = others.find(function (h) { return h.id === state.opId; });
            SD.dsUi.closePanel();
            return loadState(true).then(function () {
              SD.dsUi.showToast('Je hebt een anytimer op ' + (hg ? hg.naam : '?'), {
                onUndo: row && row.id ? function () {
                  SD.api.anytimerDelete(row.id).then(function () { loadState(true); });
                } : null
              });
            });
          })
          .catch(function (err) {
            btn.disabled = false;
            state.err = (err && err.message) || 'Toevoegen mislukt.';
            SD.dsUi.updatePanelContent(buildHtml(), bind);
          });
      });
    }

    SD.dsUi.openPanel({
      title: 'Anytimer toevoegen',
      html: buildHtml(),
      onRender: bind
    });
  }

  function openPersonAnytimersPanel(opId) {
    if (!cachedState) return;
    var auth = SD.settings ? SD.settings.getAuthState() : {};
    var hgMap = buildHgMap(cachedState);
    var op = hgMap[opId];

    function buildHtml() {
      var list = (cachedState.anytimers || []).filter(function (a) {
        return a && a.houder_id === auth.huisgenootId && a.op_id === opId && a.status === 'beschikbaar';
      });
      if (!list.length) return '<p class="ds-sub">Geen beschikbare anytimers meer.</p>';
      return '<div>' + list.map(function (a) {
        return '<div class="ds-row">' +
          tile('beer-stein', 'a') +
          '<span class="grow"><span class="ds-item lijn">' + esc(a.reden || 'Geen reden') + '</span><span class="ds-sub">' + esc(shortDate(a.aangemaakt_op)) + '</span></span>' +
          '<button type="button" class="ds-icon-btn" data-any-del="' + esc(a.id) + '" aria-label="Verwijderen">' + ic('trash') + '</button>' +
        '</div>';
      }).join('') + '</div>';
    }

    function bind(body) {
      body.querySelectorAll('[data-any-del]').forEach(function (btn) {
        btn.addEventListener('click', function () {
          var id = btn.getAttribute('data-any-del');
          var idx = (cachedState.anytimers || []).findIndex(function (a) { return a.id === id; });
          if (idx === -1) return;
          var removed = cachedState.anytimers.splice(idx, 1)[0];
          var stillHas = cachedState.anytimers.some(function (a) { return a.houder_id === auth.huisgenootId && a.op_id === opId && a.status === 'beschikbaar'; });
          if (stillHas) SD.dsUi.updatePanelContent(buildHtml(), bind);
          else SD.dsUi.closePanel();
          if (SD.app && SD.app.renderAll) SD.app.renderAll();

          SD.dsUi.showToast('Anytimer verwijderd', {
            onUndo: function () {
              cachedState.anytimers.splice(idx, 0, removed);
              if (SD.app && SD.app.renderAll) SD.app.renderAll();
            },
            onCommit: function () { return SD.api.anytimerDelete(id); },
            onRollback: function () {
              cachedState.anytimers.splice(idx, 0, removed);
              if (SD.app && SD.app.renderAll) SD.app.renderAll();
            }
          });
        });
      });
    }

    SD.dsUi.openPanel({
      title: 'Anytimers op ' + (op ? op.naam : ''),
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
        container.innerHTML = SD.dsUi.renderErrorState(isIpad ? 'Anytimers' : '', 'Er is niets kwijt. Probeer het zo nog eens.', 'any-retry');
        var retry = container.querySelector('#any-retry');
        if (retry) retry.addEventListener('click', function () { loadState(true); });
      } else {
        container.innerHTML = isIpad
          ? SD.dsUi.renderSkeleton('Anytimers', 'list')
          : '<div class="ds-skel" style="height:220px"></div>';
        loadState(false);
      }
      return;
    }

    var hgMap = buildHgMap(cachedState);
    var auth = SD.settings ? SD.settings.getAuthState() : {};
    var myId = isIpad ? null : auth.huisgenootId;

    var recent = (SD.r06Logica && SD.r06Logica.getLaatstIngezetAnytimers)
      ? SD.r06Logica.getLaatstIngezetAnytimers(cachedState.anytimers || [], isIpad ? null : myId, hgMap, 3)
      : [];

    if (isIpad) {
      var recentHtml = recent.length
        ? recent.map(function (a, i) {
            return '<button type="button" class="ds-row" data-any-recent="' + i + '">' +
              person(a.houder_naam, a.houder_kleur) +
              '<span class="grow"><span class="ds-item lijn">' + esc(a.houder_naam) + '</span><span class="ds-sub">op ' + esc(a.op_naam) + ', ' + esc(shortDate(a.ingezet_op)) + '</span></span>' +
              ic('caret-right') +
            '</button>';
          }).join('')
        : '<p class="ds-sub" style="padding:18px 0">Nog niets</p>';

      container.innerHTML =
        '<header class="ds-top"><h1 class="ds-title">Anytimers</h1></header>' +
        '<div class="kol">' +
          buildWhiteboardHtml(cachedState) +
          '<aside>' +
            '<h2 class="ds-section" style="margin-top:0">Laatst ingezet</h2>' +
            '<div class="ds-list">' + recentHtml + '</div>' +
            '<p class="ds-sub" style="margin-top:18px">Tik op een vakje om er een in te zetten of toe te voegen.</p>' +
          '</aside>' +
        '</div>';

      container.querySelectorAll('[data-any-cel]').forEach(function (btn) {
        btn.addEventListener('click', function () {
          var parts = btn.getAttribute('data-any-cel').split(':');
          openCellModal(parts[0], parts[1], true);
        });
      });
      container.querySelectorAll('[data-any-recent]').forEach(function (btn) {
        btn.addEventListener('click', function () {
          openIngezetPanel(recent[+btn.getAttribute('data-any-recent')], true);
        });
      });
      return;
    }

    // Telefoon (C5, C6, r08 E1–E5)
    var mine = SD.anytimerLogica ? SD.anytimerLogica.berekenMijnAnytimers(cachedState.anytimers || [], myId, hgMap) : { beschikbaarPerPersoon: [] };
    var opMij = SD.anytimerLogica ? SD.anytimerLogica.berekenOpMij(cachedState.anytimers || [], myId, hgMap) : [];
    var huisBtnHtml = '<button type="button" class="ds-btn soft wide mt" id="any-huis-btn">Anytimers in huis</button>';

    if (!mine.beschikbaarPerPersoon.length && !opMij.length && !recent.length) {
      container.innerHTML =
        SD.dsUi.renderEmptyState('beer-stein', 'Nog geen anytimers', 'Heb je er een gewonnen? Zet hem erbij met het plusje.') +
        huisBtnHtml;
      var emptyHuisBtn = container.querySelector('#any-huis-btn');
      if (emptyHuisBtn) emptyHuisBtn.addEventListener('click', function () { openHouseMatrixPanel(myId); });
      return;
    }

    container.innerHTML =
      '<h2 class="ds-section" style="margin-top:4px">Van jou' +
        '<button type="button" class="i-btn" id="any-info-btn" aria-expanded="' + (showInfo ? 'true' : 'false') + '" aria-label="Uitleg">' + ic('info') + '</button>' +
      '</h2>' +
      (showInfo ? '<p class="uitleg">Heb je een anytimer op iemand, dan mag je hem of haar op elk moment een bier laten drinken. Anytimers verlopen nooit.</p>' : '') +
      (mine.beschikbaarPerPersoon.length
        ? '<div class="ds-list">' +
            mine.beschikbaarPerPersoon.map(function (g) {
              return '<div class="ds-row">' +
                '<button type="button" class="vk" data-any-view="' + esc(g.op_id) + '" aria-label="' + esc(g.op_naam + ', ' + g.aantal + ', bekijken') + '">' +
                  person(g.op_naam, g.op_kleur) +
                  '<span class="ds-item lijn">' + esc(g.op_naam) + '<span class="ds-count num">' + g.aantal + '</span></span>' +
                '</button>' +
                '<button type="button" class="ds-btn soft" data-any-inzet="' + esc(g.op_id) + '">Inzetten</button>' +
              '</div>';
            }).join('') +
          '</div>'
        : SD.dsUi.renderEmptyState('beer-stein', 'Je hebt geen anytimers', 'Win er een, of wacht tot iemand iets vergeet.')) +
      '<h2 class="ds-section">Op jou</h2>' +
      '<div class="ds-list">' +
        (opMij.length
          ? opMij.map(function (g) {
              return '<div class="ds-row">' + person(g.houder_naam, g.houder_kleur) + '<span class="grow ds-item lijn">' + esc(g.houder_naam) + '</span><span class="tal num">' + g.aantal + '</span></div>';
            }).join('')
          : '<p class="ds-sub" style="padding:18px 0">Niemand heeft er een op jou.</p>') +
      '</div>' +
      huisBtnHtml +
      (recent.length
        ? '<h2 class="ds-section">Laatst ingezet</h2>' +
          '<div class="ds-list">' +
            recent.map(function (a, i) {
              var sub = [shortDate(a.ingezet_op), a.reden || ''].filter(Boolean).join(', ');
              return '<button type="button" class="ds-row" data-any-recent="' + i + '">' +
                person(a.op_naam, a.op_kleur) +
                '<span class="grow"><span class="ds-item lijn">' + esc(a.op_naam) + '</span><span class="ds-sub">' + esc(sub) + '</span></span>' +
                (!a.kanOngedaan ? '<span class="ds-small">Afgerond</span>' : '') +
                ic('caret-right') +
              '</button>';
            }).join('') +
          '</div>'
        : '');

    var infoBtn = container.querySelector('#any-info-btn');
    if (infoBtn) infoBtn.addEventListener('click', function () { showInfo = !showInfo; render(container, o); });

    var huisBtn = container.querySelector('#any-huis-btn');
    if (huisBtn) huisBtn.addEventListener('click', function () { openHouseMatrixPanel(myId); });

    container.querySelectorAll('[data-any-view]').forEach(function (btn) {
      btn.addEventListener('click', function () { openPersonAnytimersPanel(btn.getAttribute('data-any-view')); });
    });

    container.querySelectorAll('[data-any-inzet]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        if (!SD.app || !SD.app.isOnline()) {
          SD.dsUi.showToast('Dit kan weer zodra je internet hebt.');
          return;
        }
        var opId = btn.getAttribute('data-any-inzet');
        btn.disabled = true;
        SD.api.anytimerInzettenOp(opId)
          .then(function (row) {
            var hg = hgMap[opId];
            return loadState(true).then(function () {
              SD.dsUi.showToast((hg ? hg.naam : '?') + ' moet drinken', {
                onUndo: row && row.id ? function () {
                  SD.api.anytimerSetStatus(row.id, 'annuleren').then(function () { loadState(true); });
                } : null
              });
            });
          })
          .catch(function (err) {
            btn.disabled = false;
            SD.dsUi.showToast((err && err.message) || 'Inzetten mislukt.', { isError: true });
          });
      });
    });

    container.querySelectorAll('[data-any-recent]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        openIngezetPanel(recent[+btn.getAttribute('data-any-recent')], false);
      });
    });
  }

  SD.anytimers = {
    getState: function () { return cachedState; },
    loadState: loadState,
    render: render,
    buildWhiteboardHtml: buildWhiteboardHtml,
    buildReadOnlyHouseMatrixHtml: buildReadOnlyHouseMatrixHtml,
    openHouseMatrixPanel: openHouseMatrixPanel,
    openAddModal: openAddModal,
    openCellModal: openCellModal
  };

  global.SD = SD;
})(window);
