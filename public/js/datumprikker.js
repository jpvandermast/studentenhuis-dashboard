/* ============================================================================
   Huize Simba — Datumprikker (zoals datumprikker.nl, in Warm Huisbord + Apple Design)
   - Overzicht van open en afgesloten datumprikkers binnen tabblad Agenda (E1)
   - Maken/bewerken met kalender-datumkiezer (>=2 opties), voor wie, deadline (E2, E6)
   - Beschikbaarheid Ja / Misschien / Nee + optionele opmerking (E4)
   - Overzichtstabel huisgenoten x datumopties, beste datum gemarkeerd, nog niet gereageerd (E5)
   - Definitieve datum kiezen + "Zet in de agenda als huisactiviteit" (E8, E9)
   ============================================================================ */

(function (global) {
  'use strict';

  var SD = global.SD || {};
  var selectedPrikkerId = null;

  function pad2(n) {
    return (n < 10 ? '0' : '') + n;
  }

  function formatOptieDate(dateStr) {
    if (!dateStr) return '';
    var parts = String(dateStr).split('-');
    var m = parseInt(parts[1], 10);
    var d = parseInt(parts[2], 10);
    var wd = SD.roosterEngine ? SD.roosterEngine.getWeekdayUTC(dateStr) : 0;
    var wdShort = ['zo', 'ma', 'di', 'wo', 'do', 'vr', 'za'];
    var mShort = ['jan', 'feb', 'mrt', 'apr', 'mei', 'jun', 'jul', 'aug', 'sep', 'okt', 'nov', 'dec'];
    return wdShort[wd] + ' ' + d + ' ' + (mShort[m - 1] || '');
  }

  function formatOptieTime(opt) {
    if (!opt || opt.hele_dag || !opt.start_tijd) return 'Hele dag';
    return opt.start_tijd + (opt.eind_tijd ? '–' + opt.eind_tijd : '');
  }

  function render(container, ctx) {
    if (!container) return;
    var mode = (ctx && ctx.mode) || 'mobiel';
    var state = (ctx && ctx.state) || (SD.huistaken && SD.huistaken.getState ? SD.huistaken.getState() : null);
    var onRefresh = (ctx && ctx.onRefresh) || function () {};
    var prikkers = (state && state.prikkers) || [];
    var huisgenoten = (state && state.huisgenoten) || [];
    var myId = mode === 'mobiel' && SD.huistaken && SD.huistaken.getSelectedHuisgenootId
      ? SD.huistaken.getSelectedHuisgenootId()
      : null;
    var auth = SD.settings ? SD.settings.getAuthState() : {};
    var isAdmin = !!auth.isAdmin;

    var hgMap = {};
    huisgenoten.forEach(function (h) { hgMap[h.id] = h.naam; });

    if (selectedPrikkerId) {
      var found = prikkers.find(function (p) { return p.id === selectedPrikkerId; });
      if (found) {
        renderDetail(container, found, { mode: mode, state: state, myId: myId, isAdmin: isAdmin, hgMap: hgMap, huisgenoten: huisgenoten, onRefresh: onRefresh });
        return;
      }
      selectedPrikkerId = null;
    }

    var openList = prikkers.filter(function (p) { return p.status === 'open'; });
    var closedList = prikkers.filter(function (p) { return p.status !== 'open'; });

    function renderCard(p) {
      var opties = Array.isArray(p.opties) ? p.opties : [];
      var antwoorden = Array.isArray(p.antwoorden) ? p.antwoorden : [];
      var respondedSet = {};
      antwoorden.forEach(function (a) { respondedSet[a.huisgenoot_id] = true; });
      var respondedCount = Object.keys(respondedSet).length;
      var totalInvited = (Array.isArray(p.genodigden) && p.genodigden.length > 0) ? p.genodigden.length : huisgenoten.length;
      var makerNaam = hgMap[p.maker_id] || 'Huisgenoot';
      var iResponded = myId && !!respondedSet[myId];
      var chosenOpt = p.gekozen_optie_id ? opties.find(function (o) { return o.id === p.gekozen_optie_id; }) : null;

      return (
        '<button type="button" class="r01-prikker-card" data-open-prikker="' + SD.utils.escapeHtml(p.id) + '">' +
          '<div class="r01-prikker-card-head">' +
            '<strong class="r01-prikker-card-title">' + SD.utils.escapeHtml(p.titel) + '</strong>' +
            (p.status === 'open'
              ? (myId && !iResponded
                ? '<span class="tag tag-orange">Jouw reactie nodig</span>'
                : '<span class="tag tag-green">Open</span>')
              : '<span class="tag tag-muted">Afgesloten</span>') +
          '</div>' +
          '<div class="r01-prikker-card-meta">' +
            'Door ' + SD.utils.escapeHtml(makerNaam) + ' · ' + opties.length + ' opties · ' + respondedCount + '/' + totalInvited + ' gereageerd' +
            (p.deadline ? ' · Deadline ' + SD.utils.escapeHtml(formatOptieDate(p.deadline)) : '') +
          '</div>' +
          (chosenOpt
            ? '<div class="r01-prikker-chosen-line">Gekozen datum: <strong>' + SD.utils.escapeHtml(formatOptieDate(chosenOpt.datum) + ' · ' + formatOptieTime(chosenOpt)) + '</strong>' +
                (p.activiteit_id ? ' <span class="tag tag-green">In agenda</span>' : '') +
              '</div>'
            : '') +
        '</button>'
      );
    }

    var createBtnHtml = (mode === 'mobiel' && myId)
      ? '<button type="button" class="btn btn-primary btn-full" id="btn-new-prikker" style="margin-bottom:14px;">+ Nieuwe datumprikker</button>'
      : (mode === 'ipad'
        ? '<p class="form-help" style="margin:0 0 12px 0;">Alleen-lezen overzicht op de huis-iPad. Reageren en nieuwe prikkers maken doe je op je eigen telefoon.</p>'
        : '');

    container.innerHTML =
      createBtnHtml +
      '<section class="section-card" style="margin-bottom:12px;">' +
        '<h2 class="section-card-title">Open datumprikkers (' + openList.length + ')</h2>' +
        (openList.length
          ? '<div class="r01-prikker-list">' + openList.map(renderCard).join('') + '</div>'
          : '<p style="color:var(--text-secondary);margin:0;font-size:14px;">Geen open datumprikkers op dit moment.</p>') +
      '</section>' +
      (closedList.length
        ? '<section class="section-card">' +
            '<h2 class="section-card-title">Afgesloten (' + closedList.length + ')</h2>' +
            '<div class="r01-prikker-list">' + closedList.map(renderCard).join('') + '</div>' +
          '</section>'
        : '');

    var newBtn = container.querySelector('#btn-new-prikker');
    if (newBtn) {
      newBtn.addEventListener('click', function () {
        openEditorModal(null, { state: state, myId: myId, huisgenoten: huisgenoten, onSaved: onRefresh });
      });
    }

    container.querySelectorAll('[data-open-prikker]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        selectedPrikkerId = btn.getAttribute('data-open-prikker');
        render(container, ctx);
      });
    });
  }

  function renderDetail(container, prikker, ctx) {
    var mode = ctx.mode;
    var myId = ctx.myId;
    var isAdmin = ctx.isAdmin;
    var hgMap = ctx.hgMap;
    var huisgenoten = ctx.huisgenoten;
    var onRefresh = ctx.onRefresh;

    var opties = Array.isArray(prikker.opties) ? prikker.opties : [];
    var antwoorden = Array.isArray(prikker.antwoorden) ? prikker.antwoorden : [];
    var genIds = (Array.isArray(prikker.genodigden) && prikker.genodigden.length > 0)
      ? prikker.genodigden
      : huisgenoten.map(function (h) { return h.id; });

    var todayStr = SD.roosterEngine ? SD.roosterEngine.getAmsterdamDateParts().dateStr : '';
    var isMaker = !!(myId && prikker.maker_id === myId);
    var isClosed = prikker.status !== 'open';
    var isPastDeadline = !!(prikker.deadline && todayStr > prikker.deadline);
    var canVote = mode === 'mobiel' && !!myId && !isClosed && !isPastDeadline && (prikker.voor_iedereen || isMaker || genIds.indexOf(myId) !== -1);

    // Beste datumoptie bepalen (E5)
    var bestObj = SD.r01Logic ? SD.r01Logic.pickBestPrikkerOption(opties, antwoorden) : null;
    var bestOptId = bestObj && bestObj.optie ? bestObj.optie.id : null;

    // Antwoorden mappen: ansByHg[hgId][optieId] = status; commentByHg[hgId] = opmerking
    var ansByHg = {};
    var commentByHg = {};
    var optCounts = {};
    opties.forEach(function (o) { optCounts[o.id] = { ja: 0, misschien: 0, nee: 0 }; });

    antwoorden.forEach(function (a) {
      if (!ansByHg[a.huisgenoot_id]) ansByHg[a.huisgenoot_id] = {};
      ansByHg[a.huisgenoot_id][a.optie_id] = a.status;
      if (a.opmerking) commentByHg[a.huisgenoot_id] = a.opmerking;
      if (optCounts[a.optie_id] && optCounts[a.optie_id][a.status] !== undefined) {
        optCounts[a.optie_id][a.status]++;
      }
    });

    var respondedIds = [];
    var notRespondedNames = [];
    genIds.forEach(function (gid) {
      if (ansByHg[gid]) respondedIds.push(gid);
      else notRespondedNames.push(hgMap[gid] || '?');
    });

    // Overzichtstabel (E5) — horizontaal scrollbaar binnen container zodat 390px pagina nooit scrollt
    var thHtml = opties.map(function (o) {
      var c = optCounts[o.id] || { ja: 0, misschien: 0, nee: 0 };
      var isBest = o.id === bestOptId;
      var isChosen = o.id === prikker.gekozen_optie_id;
      return (
        '<th class="' + (isChosen ? 'is-chosen-col' : (isBest ? 'is-best-col' : '')) + '">' +
          '<div class="r01-pt-date">' + SD.utils.escapeHtml(formatOptieDate(o.datum)) + '</div>' +
          '<div class="r01-pt-time">' + SD.utils.escapeHtml(formatOptieTime(o)) + '</div>' +
          '<div class="r01-pt-counts tabular">' +
            '<span class="is-ja">✓ ' + c.ja + '</span> · <span class="is-ms">? ' + c.misschien + '</span>' +
          '</div>' +
          (isChosen
            ? '<div class="r01-pt-badge is-chosen">Gekozen</div>'
            : (isBest ? '<div class="r01-pt-badge">Beste</div>' : '')) +
        '</th>'
      );
    }).join('');

    var rowsHtml = respondedIds.map(function (gid) {
      var cells = opties.map(function (o) {
        var st = ansByHg[gid] && ansByHg[gid][o.id];
        var icon = st === 'ja' ? '✓' : (st === 'misschien' ? '?' : (st === 'nee' ? '✕' : '–'));
        var cls = st === 'ja' ? 'cell-ja' : (st === 'misschien' ? 'cell-ms' : (st === 'nee' ? 'cell-nee' : ''));
        return '<td class="r01-pt-cell ' + cls + '" aria-label="' + SD.utils.escapeHtml(st || 'geen') + '">' + icon + '</td>';
      }).join('');
      var comm = commentByHg[gid] ? '<div class="r01-pt-note">' + SD.utils.escapeHtml(commentByHg[gid]) + '</div>' : '';
      return '<tr><td class="r01-pt-name"><strong>' + SD.utils.escapeHtml(hgMap[gid] || '?') + '</strong>' + comm + '</td>' + cells + '</tr>';
    }).join('');

    // Eigen beschikbaarheid formulier (E4)
    var myVoteHtml = '';
    if (canVote) {
      var myExisting = ansByHg[myId] || {};
      var myComment = commentByHg[myId] || '';
      var optVoteRows = opties.map(function (o) {
        var cur = myExisting[o.id] || '';
        return (
          '<div class="r01-vote-row" data-vote-opt="' + SD.utils.escapeHtml(o.id) + '">' +
            '<div class="r01-vote-label">' +
              '<strong>' + SD.utils.escapeHtml(formatOptieDate(o.datum)) + '</strong>' +
              '<span>' + SD.utils.escapeHtml(formatOptieTime(o)) + '</span>' +
            '</div>' +
            '<div class="r01-vote-btns">' +
              '<button type="button" class="r01-vbtn is-ja' + (cur === 'ja' ? ' is-selected' : '') + '" data-vchoice="ja">Ja</button>' +
              '<button type="button" class="r01-vbtn is-ms' + (cur === 'misschien' ? ' is-selected' : '') + '" data-vchoice="misschien">Misschien</button>' +
              '<button type="button" class="r01-vbtn is-nee' + (cur === 'nee' ? ' is-selected' : '') + '" data-vchoice="nee">Nee</button>' +
            '</div>' +
          '</div>'
        );
      }).join('');

      myVoteHtml =
        '<section class="section-card" style="margin-bottom:12px;">' +
          '<h3 class="section-card-title">Jouw beschikbaarheid</h3>' +
          '<div id="prikker-vote-list">' + optVoteRows + '</div>' +
          '<div class="form-field" style="margin-top:10px;">' +
            '<label class="form-label" for="prikker-my-note">Opmerking (optioneel)</label>' +
            '<input class="form-input" id="prikker-my-note" type="text" maxlength="200" value="' + SD.utils.escapeHtml(myComment) + '" placeholder="Bijv. kan pas vanaf 20:30">' +
          '</div>' +
          '<button type="button" class="btn btn-primary btn-full" id="btn-save-prikker-vote">Beschikbaarheid opslaan</button>' +
        '</section>';
    } else if (!isClosed && isPastDeadline && mode === 'mobiel') {
      myVoteHtml = '<div class="admin-card" style="font-size:13px;color:var(--text-secondary);">De deadline (' + SD.utils.escapeHtml(formatOptieDate(prikker.deadline)) + ') is verstreken. Alleen de maker kan nu nog een definitieve datum kiezen.</div>';
    }

    // Maker / Admin acties (E6, E8, E9)
    var chosenOpt = prikker.gekozen_optie_id ? opties.find(function (o) { return o.id === prikker.gekozen_optie_id; }) : null;
    var makerHtml = '';
    if (isMaker || isAdmin) {
      var chooseOptionsHtml = opties.map(function (o) {
        return '<option value="' + SD.utils.escapeHtml(o.id) + '"' + (o.id === (prikker.gekozen_optie_id || bestOptId) ? ' selected' : '') + '>' +
          SD.utils.escapeHtml(formatOptieDate(o.datum) + ' · ' + formatOptieTime(o)) +
          (o.id === bestOptId ? ' (beste)' : '') +
        '</option>';
      }).join('');

      makerHtml =
        '<section class="section-card" style="margin-top:12px;">' +
          '<h3 class="section-card-title">' + (isMaker ? 'Beheer (maker)' : 'Beheer (admin)') + '</h3>' +
          (isMaker && !isClosed
            ? '<div class="form-field">' +
                '<label class="form-label" for="prikker-final-opt">Definitieve datum kiezen</label>' +
                '<select class="form-select" id="prikker-final-opt">' + chooseOptionsHtml + '</select>' +
              '</div>' +
              '<div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:10px;">' +
                '<button type="button" class="btn btn-primary" id="btn-choose-final-date">Definitieve datum kiezen</button>' +
                '<button type="button" class="btn" id="btn-edit-prikker">Bewerken</button>' +
                '<button type="button" class="btn" id="btn-close-prikker-no-date">Sluiten zonder datum</button>' +
              '</div>'
            : '') +
          (chosenOpt && !prikker.activiteit_id && (isMaker || isAdmin)
            ? '<div style="margin-bottom:10px;">' +
                '<button type="button" class="btn btn-primary btn-full" id="btn-prikker-to-agenda">Zet in de agenda als huisactiviteit</button>' +
                '<p class="form-help" style="margin:6px 0 0 0;">Maakt een huisactiviteit op ' + SD.utils.escapeHtml(formatOptieDate(chosenOpt.datum)) + ' met dezelfde genodigden. Iedereen krijgt opnieuw de aanwezigheidsvraag (Ja/Nee).</p>' +
              '</div>'
            : '') +
          (prikker.activiteit_id
            ? '<div class="form-success" style="margin-bottom:10px;">Staat in de agenda als huisactiviteit.</div>'
            : '') +
          '<div id="prikker-del-wrap">' +
            '<button type="button" class="btn btn-sm btn-danger" id="btn-ask-del-prikker">Datumprikker verwijderen</button>' +
          '</div>' +
        '</section>';
    }

    container.innerHTML =
      '<div style="margin-bottom:10px;">' +
        '<button type="button" class="btn btn-sm" id="btn-prikker-back">&larr; Alle datumprikkers</button>' +
      '</div>' +
      '<section class="section-card" style="margin-bottom:12px;">' +
        '<div style="display:flex;align-items:flex-start;justify-content:space-between;gap:8px;">' +
          '<h2 style="margin:0;font-family:var(--font-display);font-size:21px;">' + SD.utils.escapeHtml(prikker.titel) + '</h2>' +
          '<span class="tag ' + (isClosed ? 'tag-muted' : 'tag-green') + '">' + (isClosed ? 'Afgesloten' : 'Open') + '</span>' +
        '</div>' +
        '<div style="font-size:13px;color:var(--text-secondary);margin-top:4px;">' +
          'Gemaakt door ' + SD.utils.escapeHtml(hgMap[prikker.maker_id] || 'Huisgenoot') +
          (prikker.locatie ? ' · Locatie: ' + SD.utils.escapeHtml(prikker.locatie) : '') +
          (prikker.deadline ? ' · Deadline: ' + SD.utils.escapeHtml(formatOptieDate(prikker.deadline)) : '') +
        '</div>' +
        (prikker.omschrijving ? '<p style="margin:8px 0 0 0;font-size:14px;color:var(--text-secondary);">' + SD.utils.escapeHtml(prikker.omschrijving) + '</p>' : '') +
        (chosenOpt
          ? '<div class="form-success" style="margin-top:10px;margin-bottom:0;">Definitieve datum: <strong>' + SD.utils.escapeHtml(formatOptieDate(chosenOpt.datum) + ' · ' + formatOptieTime(chosenOpt)) + '</strong></div>'
          : '') +
      '</section>' +
      myVoteHtml +
      '<section class="section-card">' +
        '<h3 class="section-card-title">Overzicht beschikbaarheid (' + respondedIds.length + '/' + genIds.length + ')</h3>' +
        '<div class="r01-prikker-table-scroll">' +
          '<table class="r01-prikker-table">' +
            '<thead><tr><th>Huisgenoot</th>' + thHtml + '</tr></thead>' +
            '<tbody>' + (rowsHtml || '<tr><td colspan="' + (opties.length + 1) + '" style="color:var(--text-secondary);padding:12px;">Nog niemand heeft gereageerd.</td></tr>') + '</tbody>' +
          '</table>' +
        '</div>' +
        '<div style="margin-top:10px;font-size:13px;color:var(--text-secondary);">' +
          '<strong>Nog niet gereageerd:</strong> ' +
          SD.utils.escapeHtml(notRespondedNames.length ? notRespondedNames.join(', ') : 'iedereen heeft gereageerd!') +
        '</div>' +
      '</section>' +
      makerHtml;

    container.querySelector('#btn-prikker-back').addEventListener('click', function () {
      selectedPrikkerId = null;
      render(container, { mode: mode, state: ctx.state, onRefresh: onRefresh });
    });

    // Stem-knoppen
    var voteList = container.querySelector('#prikker-vote-list');
    if (voteList) {
      voteList.addEventListener('click', function (e) {
        var btn = e.target.closest('[data-vchoice]');
        if (!btn) return;
        var row = btn.closest('[data-vote-opt]');
        row.querySelectorAll('[data-vchoice]').forEach(function (b) {
          b.classList.toggle('is-selected', b === btn);
        });
      });
    }

    var saveVoteBtn = container.querySelector('#btn-save-prikker-vote');
    if (saveVoteBtn) {
      saveVoteBtn.addEventListener('click', function () {
        var rows = container.querySelectorAll('[data-vote-opt]');
        var answers = [];
        rows.forEach(function (r) {
          var sel = r.querySelector('[data-vchoice].is-selected');
          if (sel) {
            answers.push({
              optie_id: r.getAttribute('data-vote-opt'),
              status: sel.getAttribute('data-vchoice')
            });
          }
        });
        if (!answers.length) {
          SD.utils.showToast('Kies minstens voor één datum Ja, Misschien of Nee.', 'error');
          return;
        }
        var note = (container.querySelector('#prikker-my-note') || {}).value || '';
        saveVoteBtn.disabled = true;
        saveVoteBtn.textContent = 'Opslaan…';
        SD.api
          .respondDatumprikker(prikker.id, answers, note)
          .then(function () {
            SD.utils.showToast('Beschikbaarheid opgeslagen!', 'success');
            onRefresh();
          })
          .catch(function (err) {
            saveVoteBtn.disabled = false;
            saveVoteBtn.textContent = 'Beschikbaarheid opslaan';
            SD.utils.showToast(err.message || 'Opslaan mislukt.', 'error');
          });
      });
    }

    // Definitieve datum kiezen (E8)
    var chooseBtn = container.querySelector('#btn-choose-final-date');
    if (chooseBtn) {
      chooseBtn.addEventListener('click', function () {
        var optId = container.querySelector('#prikker-final-opt').value;
        chooseBtn.disabled = true;
        SD.api
          .closeDatumprikker(prikker.id, optId)
          .then(function (res) {
            var opt = (res && res.gekozen_optie) || opties.find(function (o) { return o.id === optId; });
            SD.api.triggerNotificationEvent({
              event: 'prikker_datum_gekozen',
              prikker_id: prikker.id,
              titel: prikker.titel,
              datum: opt ? opt.datum : '',
              genodigden: genIds
            });
            SD.utils.showToast('Definitieve datum gekozen! Iedereen krijgt bericht.', 'success');
            onRefresh();
          })
          .catch(function (err) {
            chooseBtn.disabled = false;
            SD.utils.showToast(err.message || 'Sluiten mislukt.', 'error');
          });
      });
    }

    var closeNoDateBtn = container.querySelector('#btn-close-prikker-no-date');
    if (closeNoDateBtn) {
      closeNoDateBtn.addEventListener('click', function () {
        closeNoDateBtn.disabled = true;
        SD.api
          .closeDatumprikker(prikker.id, null)
          .then(function () {
            SD.utils.showToast('Datumprikker gesloten.', 'info');
            onRefresh();
          })
          .catch(function (err) {
            closeNoDateBtn.disabled = false;
            SD.utils.showToast(err.message || 'Sluiten mislukt.', 'error');
          });
      });
    }

    var editBtn = container.querySelector('#btn-edit-prikker');
    if (editBtn) {
      editBtn.addEventListener('click', function () {
        openEditorModal(prikker, { state: ctx.state, myId: myId, huisgenoten: huisgenoten, onSaved: onRefresh });
      });
    }

    // Eis E9: Zet in de agenda als huisactiviteit
    var toAgendaBtn = container.querySelector('#btn-prikker-to-agenda');
    if (toAgendaBtn) {
      toAgendaBtn.addEventListener('click', function () {
        toAgendaBtn.disabled = true;
        toAgendaBtn.textContent = 'In agenda zetten…';
        SD.api
          .prikkerToActiviteit(prikker.id)
          .then(function (res) {
            var act = res && res.activiteit;
            if (act && act.id) {
              SD.api.triggerNotificationEvent({
                event: 'activiteit_nieuw',
                activiteit_id: act.id,
                titel: act.titel,
                datum: act.datum,
                genodigden: (res && res.genodigden) || genIds
              });
            }
            SD.utils.showToast('Toegevoegd aan de agenda als huisactiviteit!', 'success');
            onRefresh();
          })
          .catch(function (err) {
            toAgendaBtn.disabled = false;
            toAgendaBtn.textContent = 'Zet in de agenda als huisactiviteit';
            SD.utils.showToast(err.message || 'Kon niet in de agenda zetten.', 'error');
          });
      });
    }

    // Verwijderen met inline bevestiging
    var delWrap = container.querySelector('#prikker-del-wrap');
    if (delWrap) {
      delWrap.addEventListener('click', function (e) {
        if (e.target.id === 'btn-ask-del-prikker') {
          delWrap.innerHTML =
            '<div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">' +
              '<span style="font-size:13px;color:var(--text-secondary);">Zeker weten verwijderen?</span>' +
              '<button type="button" class="btn btn-sm btn-danger" id="btn-confirm-del-prikker">Ja, verwijder</button>' +
              '<button type="button" class="btn btn-sm" id="btn-cancel-del-prikker">Annuleren</button>' +
            '</div>';
        } else if (e.target.id === 'btn-cancel-del-prikker') {
          delWrap.innerHTML = '<button type="button" class="btn btn-sm btn-danger" id="btn-ask-del-prikker">Datumprikker verwijderen</button>';
        } else if (e.target.id === 'btn-confirm-del-prikker') {
          e.target.disabled = true;
          SD.api
            .deleteDatumprikker(prikker.id)
            .then(function () {
              selectedPrikkerId = null;
              SD.utils.showToast('Datumprikker verwijderd.', 'info');
              onRefresh();
            })
            .catch(function (err) {
              SD.utils.showToast(err.message || 'Verwijderen mislukt.', 'error');
            });
        }
      });
    }
  }

  // --- Maken / bewerken modal met mini-kalender (E2, E6) ---

  function openEditorModal(existing, ctx) {
    var huisgenoten = ctx.huisgenoten || [];
    var today = SD.roosterEngine ? SD.roosterEngine.getAmsterdamDateParts() : { year: 2026, month: 12, dateStr: '2026-12-01' };
    var calYear = today.year;
    var calMonth = today.month;

    var optionsList = existing && Array.isArray(existing.opties)
      ? existing.opties.map(function (o) {
          return { id: o.id, datum: o.datum, start_tijd: o.start_tijd || '', eind_tijd: o.eind_tijd || '' };
        })
      : [];

    var voorIedereen = !existing || existing.voor_iedereen !== false;
    var genSet = {};
    if (existing && Array.isArray(existing.genodigden) && existing.genodigden.length) {
      existing.genodigden.forEach(function (g) { genSet[g] = true; });
    } else {
      huisgenoten.forEach(function (h) { genSet[h.id] = true; });
    }

    function renderMiniCalHtml() {
      var firstOfMonth = calYear + '-' + pad2(calMonth) + '-01';
      var firstWd = SD.roosterEngine.getWeekdayUTC(firstOfMonth);
      var leading = firstWd === 0 ? 6 : (firstWd - 1);
      var start = SD.roosterEngine.addDays(firstOfMonth, -leading);
      var mName = SD.utils.DUTCH_MONTHS[calMonth - 1] || '';

      var selectedDates = {};
      optionsList.forEach(function (o) { selectedDates[o.datum] = true; });

      var cells = '';
      for (var c = 0; c < 42; c++) {
        var ds = SD.roosterEngine.addDays(start, c);
        var p = ds.split('-');
        var isOther = parseInt(p[1], 10) !== calMonth;
        var isSel = !!selectedDates[ds];
        cells +=
          '<button type="button" class="r01-minical-day' + (isOther ? ' is-other' : '') + (isSel ? ' is-picked' : '') + '" data-pick-date="' + ds + '">' +
            parseInt(p[2], 10) +
          '</button>';
      }
      return (
        '<div class="r01-minical">' +
          '<div class="r01-minical-head">' +
            '<button type="button" class="btn btn-sm" id="dp-cal-prev">&lsaquo;</button>' +
            '<strong>' + SD.utils.escapeHtml(SD.utils.capitalize(mName) + ' ' + calYear) + '</strong>' +
            '<button type="button" class="btn btn-sm" id="dp-cal-next">&rsaquo;</button>' +
          '</div>' +
          '<div class="r01-minical-wk"><span>Ma</span><span>Di</span><span>Wo</span><span>Do</span><span>Vr</span><span>Za</span><span>Zo</span></div>' +
          '<div class="r01-minical-grid">' + cells + '</div>' +
        '</div>'
      );
    }

    function renderSelectedOptionsHtml() {
      if (!optionsList.length) {
        return '<p class="form-help" style="margin:6px 0 0 0;">Tik op minstens 2 datums in de kalender hierboven.</p>';
      }
      return optionsList.map(function (o, idx) {
        return (
          '<div class="r01-opt-editor-row" data-opt-idx="' + idx + '">' +
            '<div style="font-weight:700;font-size:14px;min-width:92px;">' + SD.utils.escapeHtml(formatOptieDate(o.datum)) + '</div>' +
            '<input type="time" class="form-input r01-opt-time" data-opt-start="' + idx + '" value="' + SD.utils.escapeHtml(o.start_tijd || '') + '" aria-label="Begintijd">' +
            '<input type="time" class="form-input r01-opt-time" data-opt-end="' + idx + '" value="' + SD.utils.escapeHtml(o.eind_tijd || '') + '" aria-label="Eindtijd">' +
            '<button type="button" class="btn btn-sm btn-danger" data-opt-rm="' + idx + '" aria-label="Verwijder optie">✕</button>' +
          '</div>'
        );
      }).join('');
    }

    var genHtml = huisgenoten.map(function (h) {
      return (
        '<label class="r01-check-chip">' +
          '<input type="checkbox" class="dp-gen-cb" value="' + SD.utils.escapeHtml(h.id) + '"' + (voorIedereen || genSet[h.id] ? ' checked' : '') + '>' +
          '<span>' + SD.utils.escapeHtml(h.naam) + '</span>' +
        '</label>'
      );
    }).join('');

    var html =
      '<div class="modal-header">' +
        '<h2 class="modal-title">' + (existing ? 'Datumprikker bewerken' : 'Nieuwe datumprikker') + '</h2>' +
        '<button type="button" class="modal-close" id="dp-modal-close">Sluiten</button>' +
      '</div>' +
      '<div class="modal-body">' +
        '<form id="dp-editor-form">' +
          '<div class="form-field">' +
            '<label class="form-label" for="dp-titel">Titel *</label>' +
            '<input class="form-input" id="dp-titel" type="text" required maxlength="120" value="' + SD.utils.escapeHtml(existing ? existing.titel : '') + '" placeholder="Bijv. Huisweekend of Kerstdiner">' +
          '</div>' +
          '<div class="form-grid">' +
            '<div class="form-field">' +
              '<label class="form-label" for="dp-locatie">Locatie (optioneel)</label>' +
              '<input class="form-input" id="dp-locatie" type="text" value="' + SD.utils.escapeHtml(existing && existing.locatie ? existing.locatie : '') + '" placeholder="Bijv. Huize Simba">' +
            '</div>' +
            '<div class="form-field">' +
              '<label class="form-label" for="dp-deadline">Deadline (optioneel)</label>' +
              '<input class="form-input" id="dp-deadline" type="date" value="' + SD.utils.escapeHtml(existing && existing.deadline ? existing.deadline : '') + '">' +
            '</div>' +
          '</div>' +
          '<div class="form-field">' +
            '<label class="form-label" for="dp-omschrijving">Omschrijving (optioneel)</label>' +
            '<textarea class="form-textarea" id="dp-omschrijving" rows="2">' + SD.utils.escapeHtml(existing && existing.omschrijving ? existing.omschrijving : '') + '</textarea>' +
          '</div>' +
          '<div class="form-field">' +
            '<span class="form-label">Datumopties (minstens 2) — tik op datums in de kalender</span>' +
            '<div id="dp-minical-wrap">' + renderMiniCalHtml() + '</div>' +
            '<div id="dp-selected-opts" style="margin-top:8px;">' + renderSelectedOptionsHtml() + '</div>' +
          '</div>' +
          '<div class="form-field">' +
            '<span class="form-label">Voor wie</span>' +
            '<label class="r01-check-chip is-all" style="margin-bottom:8px;">' +
              '<input type="checkbox" id="dp-voor-iedereen"' + (voorIedereen ? ' checked' : '') + '>' +
              '<span><strong>Iedereen</strong></span>' +
            '</label>' +
            '<div class="r01-check-grid" id="dp-gen-grid">' + genHtml + '</div>' +
          '</div>' +
          '<div id="dp-editor-err"></div>' +
          '<button type="submit" class="btn btn-primary btn-lg btn-full" id="dp-submit-btn">' + (existing ? 'Wijzigingen opslaan' : 'Datumprikker aanmaken') + '</button>' +
        '</form>' +
      '</div>';

    SD.app.openModal(html, 'modal-wide');
    document.getElementById('dp-modal-close').addEventListener('click', SD.app.closeModal);

    function syncCalAndOpts() {
      var cw = document.getElementById('dp-minical-wrap');
      var ow = document.getElementById('dp-selected-opts');
      if (cw) cw.innerHTML = renderMiniCalHtml();
      if (ow) ow.innerHTML = renderSelectedOptionsHtml();
    }

    document.getElementById('dp-minical-wrap').addEventListener('click', function (e) {
      if (e.target.id === 'dp-cal-prev') {
        calMonth--;
        if (calMonth < 1) { calMonth = 12; calYear--; }
        syncCalAndOpts();
        return;
      }
      if (e.target.id === 'dp-cal-next') {
        calMonth++;
        if (calMonth > 12) { calMonth = 1; calYear++; }
        syncCalAndOpts();
        return;
      }
      var dayBtn = e.target.closest('[data-pick-date]');
      if (dayBtn) {
        var ds = dayBtn.getAttribute('data-pick-date');
        optionsList.push({ id: null, datum: ds, start_tijd: '', eind_tijd: '' });
        optionsList.sort(function (a, b) { return a.datum.localeCompare(b.datum); });
        syncCalAndOpts();
      }
    });

    var optsWrap = document.getElementById('dp-selected-opts');
    optsWrap.addEventListener('input', function (e) {
      var sIdx = e.target.getAttribute('data-opt-start');
      var eIdx = e.target.getAttribute('data-opt-end');
      if (sIdx !== null) optionsList[parseInt(sIdx, 10)].start_tijd = e.target.value;
      if (eIdx !== null) optionsList[parseInt(eIdx, 10)].eind_tijd = e.target.value;
    });
    optsWrap.addEventListener('click', function (e) {
      var rm = e.target.closest('[data-opt-rm]');
      if (rm) {
        optionsList.splice(parseInt(rm.getAttribute('data-opt-rm'), 10), 1);
        syncCalAndOpts();
      }
    });

    var allCb = document.getElementById('dp-voor-iedereen');
    var genGrid = document.getElementById('dp-gen-grid');
    allCb.addEventListener('change', function () {
      genGrid.querySelectorAll('.dp-gen-cb').forEach(function (cb) { cb.checked = allCb.checked; });
    });
    genGrid.addEventListener('change', function () {
      var cbs = genGrid.querySelectorAll('.dp-gen-cb');
      var all = true;
      for (var i = 0; i < cbs.length; i++) { if (!cbs[i].checked) { all = false; break; } }
      allCb.checked = all;
    });

    document.getElementById('dp-editor-form').addEventListener('submit', function (e) {
      e.preventDefault();
      var errBox = document.getElementById('dp-editor-err');
      errBox.innerHTML = '';
      if (optionsList.length < 2) {
        errBox.innerHTML = '<div class="form-error">Kies minstens 2 datumopties.</div>';
        return;
      }
      var selGen = [];
      genGrid.querySelectorAll('.dp-gen-cb:checked').forEach(function (cb) { selGen.push(cb.value); });
      if (!allCb.checked && !selGen.length) {
        errBox.innerHTML = '<div class="form-error">Kies minstens één genodigde of vink Iedereen aan.</div>';
        return;
      }

      var submitBtn = document.getElementById('dp-submit-btn');
      submitBtn.disabled = true;
      submitBtn.textContent = 'Opslaan…';

      var payload = {
        id: existing ? existing.id : null,
        titel: document.getElementById('dp-titel').value.trim(),
        omschrijving: document.getElementById('dp-omschrijving').value.trim() || null,
        locatie: document.getElementById('dp-locatie').value.trim() || null,
        deadline: document.getElementById('dp-deadline').value || null,
        voor_iedereen: allCb.checked,
        genodigden: allCb.checked ? null : selGen,
        opties: optionsList.map(function (o) {
          return {
            id: o.id || null,
            datum: o.datum,
            hele_dag: !o.start_tijd,
            start_tijd: o.start_tijd || null,
            eind_tijd: o.eind_tijd || null
          };
        })
      };

      var req = existing ? SD.api.updateDatumprikker(payload) : SD.api.createDatumprikker(payload);
      req
        .then(function (res) {
          if (!existing && res && res.prikker) {
            selectedPrikkerId = res.prikker.id;
            SD.api.triggerNotificationEvent({
              event: 'prikker_nieuw',
              prikker_id: res.prikker.id,
              titel: res.prikker.titel,
              maker_id: ctx.myId,
              genodigden: res.genodigden || []
            });
          }
          SD.app.closeModal();
          SD.utils.showToast(existing ? 'Datumprikker bijgewerkt.' : 'Datumprikker aangemaakt! Genodigden krijgen bericht.', 'success');
          if (ctx.onSaved) ctx.onSaved();
        })
        .catch(function (err) {
          submitBtn.disabled = false;
          submitBtn.textContent = existing ? 'Wijzigingen opslaan' : 'Datumprikker aanmaken';
          errBox.innerHTML = '<div class="form-error">' + SD.utils.escapeHtml(err.message || 'Opslaan mislukt.') + '</div>';
        });
    });
  }

  SD.datumprikker = {
    render: render
  };

  global.SD = SD;
})(window);
