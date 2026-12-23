/* ============================================================================
   Huize Simba — Datumprikkers (Telefoon E1/E2 & Huis-iPad F5)
   - Lijst van open en afgesloten datumprikkers
   - Invulpaneel met 3-delige Ja/Misschien/Nee schakelaar & "Past het best"
   - Maker kan datum kiezen ("Deze dag wordt het") of verwijderen (6s undo)
   - Nieuw formulier gebruikt eigen meervoudige kalender (A3)
   ============================================================================ */

(function (global) {
  'use strict';

  var SD = global.SD || {};

  function esc(str) { return SD.utils.escapeHtml(str); }
  function ic(name) { return SD.dsIcons.icon(name); }
  function tile(name, cat, extra) { return SD.dsIcons.tile(name, cat, extra); }
  function person(naam, kleur, extra) { return SD.dsIcons.person(naam, kleur, extra); }
  function shortDate(iso) { return SD.dsUi.formatShortDate(iso); }
  function todayIso() {
    var ht = SD.huistaken && SD.huistaken.getState ? SD.huistaken.getState() : null;
    return (ht && ht.amsterdam_date) || (SD.r06Logica ? SD.r06Logica.getAmsterdamDateParts().dateStr : '2026-12-22');
  }

  function buildHgMap(htState) {
    var map = {};
    ((htState && htState.huisgenoten) || []).forEach(function (h) { map[h.id] = h; });
    return map;
  }

  function openPrikkerDetail(prikker, htState, opts) {
    if (!prikker) return;
    var o = opts || {};
    var isIpad = o.mode === 'ipad';
    var auth = SD.settings ? SD.settings.getAuthState() : {};
    var myId = isIpad ? null : auth.huisgenootId;
    var isOwnerOrAdmin = !isIpad && (auth.isAdmin || (myId && prikker.maker_id === myId));
    var hgMap = buildHgMap(htState);
    var maker = hgMap[prikker.maker_id];
    var opties = Array.isArray(prikker.opties) ? prikker.opties : [];
    var antwoorden = Array.isArray(prikker.antwoorden) ? prikker.antwoorden : [];

    var bestOpt = opties.slice().sort(function (a, b) {
      var sc = function (opt) {
        return antwoorden.filter(function (x) { return x.optie_id === opt.id; }).reduce(function (s, x) {
          return s + (x.status === 'ja' ? 2 : (x.status === 'misschien' ? 1 : 0));
        }, 0);
      };
      return sc(b) - sc(a);
    })[0] || null;

    function buildHtml() {
      var rows = opties.map(function (opt) {
        var forOpt = antwoorden.filter(function (x) { return x.optie_id === opt.id; });
        var yes = forOpt.filter(function (x) { return x.status === 'ja'; }).map(function (x) { return hgMap[x.huisgenoot_id]; }).filter(Boolean);
        var maybe = forOpt.filter(function (x) { return x.status === 'misschien'; }).map(function (x) { return hgMap[x.huisgenoot_id]; }).filter(Boolean);
        var no = forOpt.filter(function (x) { return x.status === 'nee'; }).map(function (x) { return hgMap[x.huisgenoot_id]; }).filter(Boolean);
        var myAns = myId ? (forOpt.find(function (x) { return x.huisgenoot_id === myId; }) || {}).status || '' : '';
        var val = myAns === 'ja' ? 'yes' : (myAns === 'misschien' ? 'maybe' : (myAns === 'nee' ? 'no' : ''));

        return (
          '<div class="vraag">' +
            '<div class="kop">' +
              '<div class="grow">' +
                '<div class="ds-item">' + esc(shortDate(opt.datum)) + (bestOpt && bestOpt.id === opt.id ? ' <span class="klaar">Past het best</span>' : '') + '</div>' +
                '<div class="ds-sub">' + esc((!opt.hele_dag && opt.start_tijd) || 'De hele dag') + '</div>' +
              '</div>' +
              (yes.length ? '<span class="avs">' + yes.slice(0, 5).map(function (h) { return person(h.naam, h.kleur); }).join('') + '</span>' : '') +
            '</div>' +
            (isIpad
              ? ''
              : '<div class="ds-choice drie" data-v="' + val + '" data-pr-opt="' + esc(opt.id) + '" role="group" aria-label="' + esc(shortDate(opt.datum)) + '">' +
                  '<i></i>' +
                  [['yes', 'Ja'], ['maybe', 'Misschien'], ['no', 'Nee']].map(function (p) {
                    return '<button type="button" data-pr-val="' + p[0] + '" aria-pressed="' + (val === p[0] ? 'true' : 'false') + '">' + p[1] + '</button>';
                  }).join('') +
                '</div>') +
            ((maybe.length || no.length)
              ? '<p class="ds-small" style="margin-top:8px">' + esc([
                  maybe.length ? ('Misschien: ' + maybe.map(function (h) { return h.naam; }).join(', ')) : '',
                  no.length ? ('Kan niet: ' + no.map(function (h) { return h.naam; }).join(', ')) : ''
                ].filter(Boolean).join('. ')) + '</p>'
              : '') +
            (isOwnerOrAdmin && prikker.status === 'open'
              ? '<button type="button" class="ds-btn soft wide mt" data-pr-close="' + esc(opt.id) + '">Deze dag wordt het</button>'
              : '') +
          '</div>'
        );
      }).join('');

      return (
        '<p class="ds-sub">' + (maker ? (maker.id === myId ? 'Door jou' : ('Door ' + esc(maker.naam))) : '') +
          (prikker.deadline ? (', invullen kan tot ' + esc(shortDate(prikker.deadline))) : '') +
        '</p>' +
        rows +
        (isIpad ? '<p class="ds-sub mt">Antwoorden doe je op je telefoon.</p>' : '') +
        (isOwnerOrAdmin ? '<button type="button" class="ds-btn danger wide mt" id="pr-del-btn">Verwijderen</button>' : '')
      );
    }

    function bind(body) {
      body.querySelectorAll('[data-pr-val]').forEach(function (btn) {
        btn.addEventListener('click', function () {
          if (!SD.app || !SD.app.isOnline()) {
            SD.dsUi.showToast('Dit kan weer zodra je internet hebt.');
            return;
          }
          var group = btn.parentNode;
          var optId = group.getAttribute('data-pr-opt');
          var v = btn.getAttribute('data-pr-val');
          var status = v === 'yes' ? 'ja' : (v === 'maybe' ? 'misschien' : 'nee');
          group.setAttribute('data-v', v);
          group.querySelectorAll('button').forEach(function (b) { b.setAttribute('aria-pressed', b === btn ? 'true' : 'false'); });

          // Optimistisch bijwerken
          var existing = antwoorden.find(function (x) { return x.optie_id === optId && x.huisgenoot_id === myId; });
          if (existing) existing.status = status;
          else antwoorden.push({ optie_id: optId, huisgenoot_id: myId, status: status });

          var payload = opties.map(function (opt) {
            var found = antwoorden.find(function (x) { return x.optie_id === opt.id && x.huisgenoot_id === myId; });
            return { optie_id: opt.id, status: found ? found.status : 'nee' };
          });
          SD.api.respondDatumprikker(prikker.id, payload, null)
            .then(function () { return SD.huistaken && SD.huistaken.loadState ? SD.huistaken.loadState(null) : null; })
            .then(function () { if (typeof o.onChanged === 'function') o.onChanged(); })
            .catch(function (err) { SD.dsUi.showToast((err && err.message) || 'Opslaan mislukt.', { isError: true }); });
        });
      });

      body.querySelectorAll('[data-pr-close]').forEach(function (btn) {
        btn.addEventListener('click', function () {
          var optId = btn.getAttribute('data-pr-close');
          btn.disabled = true;
          SD.api.closeDatumprikker(prikker.id, optId)
            .then(function () {
              if (SD.api.triggerNotificationEvent) {
                SD.api.triggerNotificationEvent({ event: 'prikker_datum_gekozen', prikker_id: prikker.id }).catch(function () {});
              }
              return SD.huistaken && SD.huistaken.loadState ? SD.huistaken.loadState(null) : null;
            })
            .then(function () {
              SD.dsUi.closePanel();
              if (typeof o.onChanged === 'function') o.onChanged();
              SD.dsUi.showToast('Datum vastgelegd');
            })
            .catch(function (err) {
              btn.disabled = false;
              SD.dsUi.showToast((err && err.message) || 'Sluiten mislukt.', { isError: true });
            });
        });
      });

      var delBtn = body.querySelector('#pr-del-btn');
      if (delBtn) {
        delBtn.addEventListener('click', function () {
          var list = (htState && htState.prikkers) || [];
          var idx = list.findIndex(function (p) { return p.id === prikker.id; });
          if (idx === -1) return;
          var removed = list.splice(idx, 1)[0];
          SD.dsUi.closePanel();
          if (typeof o.onChanged === 'function') o.onChanged();
          SD.dsUi.showToast('Datumprikker verwijderd', {
            onUndo: function () {
              list.splice(idx, 0, removed);
              if (typeof o.onChanged === 'function') o.onChanged();
            },
            onCommit: function () { return SD.api.deleteDatumprikker(removed.id); },
            onRollback: function () {
              list.splice(idx, 0, removed);
              if (typeof o.onChanged === 'function') o.onChanged();
            }
          });
        });
      }
    }

    SD.dsUi.openPanel({ title: prikker.titel, html: buildHtml(), onRender: bind });
  }

  function openPrikkerForm(opts) {
    var o = opts || {};
    var htState = (SD.huistaken && SD.huistaken.getState) ? SD.huistaken.getState() : null;
    var hgs = ((htState && htState.huisgenoten) || []).filter(function (h) { return h.actief !== false; });
    var state = {
      titel: '',
      dates: [],
      deadline: '',
      openDead: false,
      genodigden: hgs.map(function (h) { return h.id; }),
      err: ''
    };

    function buildHtml() {
      var allSel = state.genodigden.length === hgs.length;
      return (
        '<div class="ds-field"><label for="pf-titel">Waarvoor</label><input id="pf-titel" maxlength="80" value="' + esc(state.titel) + '" placeholder="Huisweekend" autocomplete="off"></div>' +
        '<div class="ds-field"><label>Welke dagen <span>' + (state.dates.length ? (state.dates.length + ' gekozen') : 'minstens 2') + '</span></label><div class="ds-drop" id="pf-cal-multi" style="margin-top:0"></div></div>' +
        '<div class="ds-field"><label>Invullen kan tot</label>' +
          '<button type="button" class="ds-pick" id="pf-dead-btn" aria-expanded="' + (state.openDead ? 'true' : 'false') + '">' + ic('calendar-r') + '<span>' + (state.deadline ? esc(shortDate(state.deadline)) : 'Kies een dag') + '</span></button>' +
          (state.openDead ? '<div class="ds-drop" id="pf-cal-dead"></div>' : '') +
        '</div>' +
        '<div class="ds-field"><label>Voor wie</label>' +
          '<div class="ds-chips many" role="group">' +
            '<button type="button" id="pf-all" aria-pressed="' + (allSel ? 'true' : 'false') + '">Iedereen</button>' +
            hgs.map(function (h) {
              var on = state.genodigden.indexOf(h.id) !== -1;
              return '<button type="button" data-pf-hg="' + esc(h.id) + '" aria-pressed="' + (on ? 'true' : 'false') + '">' + esc(h.naam) + '</button>';
            }).join('') +
          '</div>' +
        '</div>' +
        (state.err ? '<p class="ds-error" role="alert">' + esc(state.err) + '</p>' : '') +
        '<button type="button" class="ds-btn main wide knop" id="pf-save">Datumprikker maken</button>'
      );
    }

    function bind(body) {
      var tEl = body.querySelector('#pf-titel');
      SD.dsUi.mountCalendar(body.querySelector('#pf-cal-multi'), {
        multiple: true,
        selected: state.dates,
        minIso: todayIso(),
        todayIso: todayIso(),
        onChange: function (list) {
          if (tEl) state.titel = tEl.value;
          state.dates = list;
        }
      });

      body.querySelector('#pf-dead-btn').addEventListener('click', function () {
        if (tEl) state.titel = tEl.value;
        state.openDead = !state.openDead;
        SD.dsUi.updatePanelContent(buildHtml(), bind);
      });

      if (state.openDead) {
        SD.dsUi.mountCalendar(body.querySelector('#pf-cal-dead'), {
          selected: state.deadline || todayIso(),
          minIso: todayIso(),
          todayIso: todayIso(),
          onChange: function (iso) {
            state.deadline = iso;
            state.openDead = false;
            SD.dsUi.updatePanelContent(buildHtml(), bind);
          }
        });
      }

      body.querySelector('#pf-all').addEventListener('click', function () {
        if (tEl) state.titel = tEl.value;
        state.genodigden = state.genodigden.length === hgs.length ? [hgs[0] && hgs[0].id].filter(Boolean) : hgs.map(function (h) { return h.id; });
        SD.dsUi.updatePanelContent(buildHtml(), bind);
      });

      body.querySelectorAll('[data-pf-hg]').forEach(function (btn) {
        btn.addEventListener('click', function () {
          if (tEl) state.titel = tEl.value;
          var id = btn.getAttribute('data-pf-hg');
          var idx = state.genodigden.indexOf(id);
          if (idx === -1) state.genodigden.push(id);
          else if (state.genodigden.length > 1) state.genodigden.splice(idx, 1);
          SD.dsUi.updatePanelContent(buildHtml(), bind);
        });
      });

      body.querySelector('#pf-save').addEventListener('click', function () {
        state.titel = tEl ? tEl.value.trim() : '';
        if (!state.titel) { state.err = 'Geef het een naam'; SD.dsUi.updatePanelContent(buildHtml(), bind); return; }
        if (state.dates.length < 2) { state.err = 'Kies minstens twee dagen'; SD.dsUi.updatePanelContent(buildHtml(), bind); return; }
        var btn = body.querySelector('#pf-save');
        btn.disabled = true;
        SD.api.createDatumprikker({
          titel: state.titel,
          deadline: state.deadline || null,
          voor_iedereen: state.genodigden.length === hgs.length,
          genodigden: state.genodigden,
          opties: state.dates.map(function (d) { return { datum: d, tijd: null }; })
        }).then(function (row) {
          if (row && row.id && SD.api.triggerNotificationEvent) {
            SD.api.triggerNotificationEvent({ event: 'prikker_nieuw', prikker_id: row.id }).catch(function () {});
          }
          return SD.huistaken && SD.huistaken.loadState ? SD.huistaken.loadState(null) : null;
        }).then(function () {
          SD.dsUi.closePanel();
          if (typeof o.onSaved === 'function') o.onSaved();
          SD.dsUi.showToast('Datumprikker gemaakt');
        }).catch(function (err) {
          btn.disabled = false;
          state.err = (err && err.message) || 'Opslaan mislukt.';
          SD.dsUi.updatePanelContent(buildHtml(), bind);
        });
      });
    }

    SD.dsUi.openPanel({ title: 'Datumprikker', html: buildHtml(), onRender: bind });
  }

  function render(container, htState, opts) {
    if (!container) return;
    var o = opts || {};
    var prikkers = (htState && htState.prikkers) || [];
    var auth = SD.settings ? SD.settings.getAuthState() : {};
    var myId = o.mode === 'ipad' ? null : auth.huisgenootId;
    var totalHgs = ((htState && htState.huisgenoten) || []).length || 11;

    if (!prikkers.length) {
      container.innerHTML = SD.dsUi.renderEmptyState('calendar-dots', 'Geen datumprikkers', 'Zoek je samen een dag? Maak er een met het plusje.');
      return;
    }

    var open = prikkers.filter(function (p) { return p.status === 'open'; });
    var closed = prikkers.filter(function (p) { return p.status !== 'open'; });

    function rowHtml(p) {
      var ans = Array.isArray(p.antwoorden) ? p.antwoorden : [];
      var uniqueResponders = {};
      ans.forEach(function (a) { if (a && a.huisgenoot_id) uniqueResponders[a.huisgenoot_id] = true; });
      var count = Object.keys(uniqueResponders).length;
      var iAnswered = myId && !!uniqueResponders[myId];
      var sub = p.status === 'open'
        ? (count + ' van ' + totalHgs + ' ingevuld' + (p.deadline ? ', kan tot ' + shortDate(p.deadline) : ''))
        : 'Afgesloten';
      return '<button type="button" class="ds-row" data-pr-open="' + esc(p.id) + '">' +
        tile('calendar-dots', p.status === 'open' ? 'b' : '') +
        '<span class="grow"><span class="ds-item lijn">' + esc(p.titel) + '</span><span class="ds-sub">' + esc(sub) + '</span></span>' +
        (p.status === 'open' && !iAnswered && o.mode !== 'ipad' ? '<span class="open">Vul in</span>' : '') +
        ic('caret-right') +
      '</button>';
    }

    container.innerHTML =
      (open.length ? '<h2 class="ds-section" style="margin-top:4px">Open</h2><div class="ds-list">' + open.map(rowHtml).join('') + '</div>' : '') +
      (closed.length ? '<h2 class="ds-section">Afgesloten</h2><div class="ds-list">' + closed.map(rowHtml).join('') + '</div>' : '');

    container.querySelectorAll('[data-pr-open]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var id = btn.getAttribute('data-pr-open');
        var found = prikkers.find(function (p) { return p.id === id; });
        if (found) openPrikkerDetail(found, htState, { mode: o.mode, onChanged: function () { if (SD.app && SD.app.renderAll) SD.app.renderAll(); } });
      });
    });
  }

  SD.datumprikker = {
    render: render,
    openPrikkerDetail: openPrikkerDetail,
    openPrikkerForm: openPrikkerForm
  };

  global.SD = SD;
})(window);
