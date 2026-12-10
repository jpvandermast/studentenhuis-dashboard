/* ============================================================================
   Huize Simba — Ronde 04 UI-module
   - Verjaardag pop-up ("Wanneer ben je jarig?") & Mijn verjaardag (C1, C2)
   - Samen eten polls: pop-up, aanmaken/bewerken, live antwoorden (D1–D6)
   - Woonkamer reserveren: formulier met middernacht & overlap-waarschuwing (E1–E5)
   - Boodschappenlijst: mobiel subscherm & iPad-modal via "Wie ben je?" (F1–F4, B7, B15)
   - Agenda-weergave helpers voor verjaardagen, polls & woonkamer (B11, C3, D6, E4)
   ============================================================================ */

(function (global) {
  'use strict';

  var SD = global.SD || {};

  var r04State = null;
  var loadingPromise = null;
  var dismissedPollIds = {};
  var ipadPickedPerson = null;
  var ipadIdleTimer = null;
  var IPAD_IDLE_MS = 60 * 1000;
  var ipadBoodschappenOpen = false;
  var phoneBoodschappenContext = null; // { container, onBack }
  var editingBoodschapId = null;

  function loadState(force) {
    if (loadingPromise && !force) return loadingPromise;
    if (!SD.api || !SD.api.fetchR04State) return Promise.resolve(r04State);
    loadingPromise = SD.api
      .fetchR04State()
      .then(function (data) {
        r04State = data;
        loadingPromise = null;
        notifyViews();
        return data;
      })
      .catch(function (err) {
        loadingPromise = null;
        if (!r04State) return null;
        throw err;
      });
    return loadingPromise;
  }

  function getState() {
    return r04State;
  }

  function getHuisgenoten() {
    if (r04State && Array.isArray(r04State.huisgenoten) && r04State.huisgenoten.length) {
      return r04State.huisgenoten;
    }
    var ht = SD.huistaken && SD.huistaken.getState ? SD.huistaken.getState() : null;
    if (ht && Array.isArray(ht.huisgenoten)) return ht.huisgenoten;
    var eff = SD.offline && SD.offline.getEffectiveState ? SD.offline.getEffectiveState() : null;
    return (eff && eff.huisgenoten) || [];
  }

  function buildHgMap() {
    var map = {};
    getHuisgenoten().forEach(function (h) {
      if (h && h.id) map[h.id] = h;
    });
    return map;
  }

  function getTodayStr() {
    if (r04State && r04State.amsterdam_date) return r04State.amsterdam_date;
    if (SD.roosterEngine && SD.roosterEngine.getAmsterdamDateParts) {
      return SD.roosterEngine.getAmsterdamDateParts().dateStr;
    }
    var d = new Date();
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  }

  function formatShortDate(dateStr) {
    if (!dateStr) return '';
    if (SD.roosterEngine && SD.roosterEngine.formatShortDutchDate) {
      return SD.roosterEngine.formatShortDutchDate(dateStr);
    }
    return String(dateStr);
  }

  function getMyBirthday() {
    var auth = SD.settings ? SD.settings.getAuthState() : {};
    var myId = auth.huisgenootId || (r04State && r04State.mijn_huisgenoot_id);
    if (!myId) return null;
    var hg = buildHgMap()[myId];
    if (!hg || hg.verjaardag_dag == null || hg.verjaardag_maand == null) return null;
    return { dag: hg.verjaardag_dag, maand: hg.verjaardag_maand };
  }

  function notifyViews() {
    var mode = SD.settings ? SD.settings.getDeviceMode() : 'mobiel';
    if (mode === 'mobiel') {
      var phoneRoot = document.getElementById('phone-huistaken-root');
      if (phoneBoodschappenContext && phoneRoot && SD.app && SD.app.isPhoneBoodschappenOpen && SD.app.isPhoneBoodschappenOpen()) {
        renderMobileBoodschappenView(phoneRoot, phoneBoodschappenContext.onBack);
      } else if (phoneRoot && SD.app && SD.app.getPhoneView) {
        var pv = SD.app.getPhoneView();
        if (pv === 'vandaag' && SD.vandaag && SD.vandaag.render) {
          SD.vandaag.render(phoneRoot);
        } else if (pv === 'agenda' && SD.agenda && SD.agenda.renderAgendaPage) {
          SD.agenda.renderAgendaPage(phoneRoot, { mode: 'mobiel' });
        } else if (pv === 'meer' && SD.settings && SD.settings.renderSettingsPage) {
          SD.settings.renderSettingsPage(phoneRoot, SD.huistaken ? SD.huistaken.getState() : null);
        }
      }
    } else if (mode === 'ipad') {
      if (ipadBoodschappenOpen) {
        var modalRoot = document.getElementById('modal-root');
        if (modalRoot && !modalRoot.classList.contains('hidden')) {
          renderIpadBoodschappenModalBody();
        } else {
          ipadBoodschappenOpen = false;
        }
      }
      if (SD.app && SD.app.getIpadPage && SD.app.getIpadPage() === 'agenda' && SD.agenda && SD.agenda.renderAgendaPage) {
        var ipadRoot = document.getElementById('ipad-page-root');
        if (ipadRoot) SD.agenda.renderAgendaPage(ipadRoot, { mode: 'ipad' });
      }
    }
  }

  // --- iPad "Wie ben je?" + 60s auto-reset (B14–B16) ---

  function clearIpadIdleTimer() {
    if (ipadIdleTimer) {
      clearTimeout(ipadIdleTimer);
      ipadIdleTimer = null;
    }
  }

  function touchIpadIdleTimer(onExpire) {
    clearIpadIdleTimer();
    if (!ipadPickedPerson) return;
    ipadIdleTimer = setTimeout(function () {
      ipadIdleTimer = null;
      ipadPickedPerson = null;
      if (typeof onExpire === 'function') {
        onExpire();
      } else if (ipadBoodschappenOpen) {
        renderIpadBoodschappenModalBody();
      }
    }, IPAD_IDLE_MS);
  }

  function renderIpadWhoTilesHtml(huisgenoten) {
    return (huisgenoten || [])
      .filter(function (h) { return h && h.actief !== false; })
      .map(function (h) {
        var col = SD.utils.safeTileColor(h.kleur);
        return (
          '<button type="button" class="r02-who-tile" data-r04-who="' + SD.utils.escapeHtml(h.id) + '">' +
            '<span class="turf-tile-stripe" style="background-color:' + SD.utils.escapeHtml(col) + ';"></span>' +
            '<span class="r02-who-tile-name">' + SD.utils.escapeHtml(h.naam) + '</span>' +
          '</button>'
        );
      })
      .join('');
  }

  function openIpadWhoPicker(title, subtitle, onPick) {
    var hgs = getHuisgenoten().filter(function (h) { return h && h.actief !== false; });
    var html =
      '<div class="modal-header">' +
        '<h2 class="modal-title">' + SD.utils.escapeHtml(title || 'Wie ben je?') + '</h2>' +
        '<button type="button" class="modal-close" id="r04-who-close">Sluiten</button>' +
      '</div>' +
      '<div class="modal-body">' +
        (subtitle ? '<p class="form-help" style="margin:0 0 12px 0;">' + SD.utils.escapeHtml(subtitle) + '</p>' : '') +
        '<div class="r02-who-grid">' + renderIpadWhoTilesHtml(hgs) + '</div>' +
      '</div>';

    SD.app.openModal(html, '');
    document.getElementById('r04-who-close').addEventListener('click', SD.app.closeModal);
    document.querySelectorAll('[data-r04-who]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var id = btn.getAttribute('data-r04-who');
        var found = hgs.find(function (h) { return h.id === id; });
        if (!found) return;
        ipadPickedPerson = found;
        touchIpadIdleTimer(function () {
          var modalRoot = document.getElementById('modal-root');
          if (modalRoot && !modalRoot.classList.contains('hidden')) {
            SD.app.closeModal();
            SD.utils.showToast('Keuze gereset na 60 seconden.', 'info');
          }
        });
        if (typeof onPick === 'function') onPick(found);
      });
    });
  }

  // --- C1 & C2: Verjaardag pop-up & Mijn verjaardag ---

  function buildBirthdayFormFields(dagVal, maandVal, idPrefix) {
    var esc = SD.utils.escapeHtml;
    var dagOptions = '<option value="">Dag</option>';
    for (var d = 1; d <= 31; d++) {
      dagOptions += '<option value="' + d + '"' + (Number(dagVal) === d ? ' selected' : '') + '>' + d + '</option>';
    }
    var maandOptions = '<option value="">Maand</option>';
    var months = SD.r04Logica ? SD.r04Logica.DUTCH_MONTHS : [];
    for (var m = 1; m <= months.length; m++) {
      maandOptions += '<option value="' + m + '"' + (Number(maandVal) === m ? ' selected' : '') + '>' + esc(months[m - 1]) + '</option>';
    }
    return (
      '<div class="form-grid">' +
        '<div class="form-field">' +
          '<label class="form-label" for="' + idPrefix + '-dag">Dag</label>' +
          '<select class="form-select" id="' + idPrefix + '-dag" required>' + dagOptions + '</select>' +
        '</div>' +
        '<div class="form-field">' +
          '<label class="form-label" for="' + idPrefix + '-maand">Maand</label>' +
          '<select class="form-select" id="' + idPrefix + '-maand" required>' + maandOptions + '</select>' +
        '</div>' +
      '</div>'
    );
  }

  function openBirthdayModal(options) {
    var opts = options || {};
    var isMandatoryPopup = !!opts.mandatory;
    var cur = getMyBirthday() || {};
    var html =
      '<div class="modal-header">' +
        '<h2 class="modal-title">' + (isMandatoryPopup ? 'Wanneer ben je jarig?' : 'Mijn verjaardag') + '</h2>' +
        (isMandatoryPopup
          ? ''
          : '<button type="button" class="modal-close" id="r04-bday-close">Sluiten</button>') +
      '</div>' +
      '<div class="modal-body">' +
        '<p class="form-help" style="margin:0 0 12px 0;">' +
          (isMandatoryPopup
            ? 'Vul je dag en maand in (geen geboortejaar nodig). Dan zetten we je verjaardag in de huisagenda.'
            : 'Pas je verjaardag aan voor de huisagenda en verjaardagsmeldingen.') +
        '</p>' +
        '<div id="r04-bday-err"></div>' +
        '<form id="r04-bday-form">' +
          buildBirthdayFormFields(cur.dag, cur.maand, 'r04-bday') +
          '<button type="submit" class="btn btn-primary btn-lg btn-full" id="r04-bday-submit" style="margin-top:8px;">Opslaan</button>' +
        '</form>' +
      '</div>';

    SD.app.openModal(html, 'modal-narrow');
    var closeBtn = document.getElementById('r04-bday-close');
    if (closeBtn) closeBtn.addEventListener('click', SD.app.closeModal);

    document.getElementById('r04-bday-form').addEventListener('submit', function (e) {
      e.preventDefault();
      var errBox = document.getElementById('r04-bday-err');
      errBox.innerHTML = '';

      if (!SD.app.isOnline()) {
        errBox.innerHTML = '<div class="form-error">Geen internetverbinding. Probeer het later opnieuw.</div>';
        return;
      }

      var dag = document.getElementById('r04-bday-dag').value;
      var maand = document.getElementById('r04-bday-maand').value;
      var check = SD.r04Logica.isValidBirthday(dag, maand);
      if (!check.ok) {
        errBox.innerHTML = '<div class="form-error">' + SD.utils.escapeHtml(check.error) + '</div>';
        return;
      }

      var submitBtn = document.getElementById('r04-bday-submit');
      submitBtn.disabled = true;
      submitBtn.textContent = 'Opslaan…';

      SD.api
        .setMijnVerjaardag(check.dag, check.maand)
        .then(function () {
          SD.app.closeModal();
          SD.utils.showToast('Verjaardag opgeslagen (' + SD.r04Logica.formatBirthdayDutch(check.dag, check.maand) + ')!', 'success');
          return loadState(true);
        })
        .then(function () {
          if (isMandatoryPopup) {
            checkStartupPopups();
          }
        })
        .catch(function (err) {
          submitBtn.disabled = false;
          submitBtn.textContent = 'Opslaan';
          errBox.innerHTML = '<div class="form-error">' + SD.utils.escapeHtml(err.message || 'Opslaan mislukt.') + '</div>';
        });
    });
  }

  function openMijnVerjaardagModal() {
    openBirthdayModal({ mandatory: false });
  }

  // --- D4: Startup pop-ups (verjaardag eerst, daarna open eetpolls één voor één) ---

  function openEetpollPopupModal(poll, remainingCount) {
    if (!poll) return;
    var hgMap = buildHgMap();
    var makerNaam = hgMap[poll.maker_id] ? hgMap[poll.maker_id].naam : 'Een huisgenoot';
    var summary = SD.r04Logica.summarizeEetpoll(poll, getHuisgenoten(), null);
    var countBadge = remainingCount > 1
      ? '<span class="tag tag-orange tabular">1 van ' + remainingCount + '</span>'
      : '<span class="tag tag-green">Samen eten</span>';

    var html =
      '<div class="modal-header">' +
        '<div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">' +
          '<h2 class="modal-title">Eet je mee?</h2>' +
          countBadge +
        '</div>' +
        '<button type="button" class="modal-close" id="r04-poll-popup-later">Later</button>' +
      '</div>' +
      '<div class="modal-body">' +
        '<div class="r04-popup-poll-box">' +
          '<div class="r04-popup-poll-date">' + SD.utils.escapeHtml(formatShortDate(poll.datum)) + '</div>' +
          '<div class="r04-popup-poll-title">' + SD.utils.escapeHtml(poll.wat || 'Samen eten') + '</div>' +
          '<div class="form-help" style="margin:4px 0 0 0;">Gevraagd door ' + SD.utils.escapeHtml(makerNaam) + ' · ' + summary.eatingCount + ' ' + (summary.eatingCount === 1 ? 'persoon eet' : 'personen eten') + ' mee</div>' +
        '</div>' +
        '<div id="r04-poll-popup-err"></div>' +
        '<div class="r04-poll-btn-row" style="margin-top:14px;">' +
          '<button type="button" class="btn btn-primary r04-poll-vote-btn" data-popup-poll-vote="ja">Ja</button>' +
          '<button type="button" class="btn r04-poll-vote-btn" data-popup-poll-vote="misschien">Misschien</button>' +
          '<button type="button" class="btn r04-poll-vote-btn" data-popup-poll-vote="nee">Nee</button>' +
        '</div>' +
      '</div>';

    SD.app.openModal(html, 'modal-narrow');
    document.getElementById('r04-poll-popup-later').addEventListener('click', function () {
      dismissedPollIds[poll.id] = true;
      SD.app.closeModal();
      checkStartupPopups();
    });

    document.querySelectorAll('[data-popup-poll-vote]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var status = btn.getAttribute('data-popup-poll-vote');
        var errBox = document.getElementById('r04-poll-popup-err');
        if (!SD.app.isOnline()) {
          errBox.innerHTML = '<div class="form-error">Geen internetverbinding. Probeer het later opnieuw.</div>';
          return;
        }
        document.querySelectorAll('[data-popup-poll-vote]').forEach(function (b) { b.disabled = true; });
        SD.api
          .respondEetpoll(poll.id, status)
          .then(function () {
            SD.app.closeModal();
            SD.utils.showToast('Antwoord opgeslagen: ' + status + '.', 'success');
            return loadState(true);
          })
          .then(function () {
            checkStartupPopups();
          })
          .catch(function (err) {
            document.querySelectorAll('[data-popup-poll-vote]').forEach(function (b) { b.disabled = false; });
            errBox.innerHTML = '<div class="form-error">' + SD.utils.escapeHtml(err.message || 'Antwoord opslaan mislukt.') + '</div>';
          });
      });
    });
  }

  function checkStartupPopups() {
    if (!SD.r04Logica || !r04State) return;
    var mode = SD.settings ? SD.settings.getDeviceMode() : 'mobiel';
    if (mode !== 'mobiel') return;
    var gate = document.getElementById('login-gate');
    if (gate && !gate.classList.contains('hidden')) return;
    var modalRoot = document.getElementById('modal-root');
    if (modalRoot && !modalRoot.classList.contains('hidden')) return;

    var auth = SD.settings ? SD.settings.getAuthState() : {};
    var myId = auth.huisgenootId || r04State.mijn_huisgenoot_id || null;
    if (!myId) return;

    var next = SD.r04Logica.getNextStartupPopup({
      mode: mode,
      myId: myId,
      todayStr: getTodayStr(),
      huisgenoten: getHuisgenoten(),
      eetpolls: r04State.eetpolls || [],
      dismissedPollIds: dismissedPollIds
    });

    if (!next) return;
    if (next.type === 'verjaardag') {
      openBirthdayModal({ mandatory: true });
    } else if (next.type === 'eetpoll') {
      openEetpollPopupModal(next.poll, next.remainingCount);
    }
  }

  // --- D1–D6: Samen eten formulier ---

  function openEetpollFormFlow(mode, editingPoll, defaultDate, onDone) {
    if (mode === 'ipad' && !editingPoll) {
      openIpadWhoPicker(
        'Wie ben je?',
        'Tik op je naam om een samen-eten-poll aan te maken.',
        function (maker) {
          openEetpollFormModal(mode, null, defaultDate, maker, onDone);
        }
      );
      return;
    }
    openEetpollFormModal(mode, editingPoll, defaultDate, null, onDone);
  }

  function openEetpollFormModal(mode, editing, defaultDate, ipadMaker, onDone) {
    var todayStr = getTodayStr();
    var initialDate = editing ? editing.datum : (defaultDate && defaultDate >= todayStr ? defaultDate : todayStr);
    var html =
      '<div class="modal-header">' +
        '<h2 class="modal-title">' + (editing ? 'Samen eten bewerken' : 'Samen eten') + '</h2>' +
        '<button type="button" class="modal-close" id="r04-poll-close">Sluiten</button>' +
      '</div>' +
      '<div class="modal-body">' +
        (ipadMaker ? '<p class="form-help" style="margin:0 0 10px 0;">Maker: <strong>' + SD.utils.escapeHtml(ipadMaker.naam) + '</strong></p>' : '') +
        '<p class="form-help" style="margin:0 0 12px 0;">Vraag het huis wie er mee-eet. Iedereen krijgt een melding en jij staat standaard op Ja.</p>' +
        '<div id="r04-poll-err"></div>' +
        '<form id="r04-poll-form">' +
          '<div class="form-field">' +
            '<label class="form-label" for="r04-poll-datum">Datum</label>' +
            '<input class="form-input" id="r04-poll-datum" type="date" required min="' + SD.utils.escapeHtml(todayStr) + '" value="' + SD.utils.escapeHtml(initialDate) + '">' +
          '</div>' +
          '<div class="form-field">' +
            '<label class="form-label" for="r04-poll-wat">Wat eten we? (optioneel, max 80 tekens)</label>' +
            '<input class="form-input" id="r04-poll-wat" type="text" maxlength="80" value="' + SD.utils.escapeHtml(editing && editing.wat ? editing.wat : '') + '" placeholder="Bijv. Stamppot of Pizza">' +
          '</div>' +
          '<button type="submit" class="btn btn-primary btn-lg btn-full" id="r04-poll-submit">' +
            (editing ? 'Wijzigingen opslaan' : 'Poll aanmaken') +
          '</button>' +
        '</form>' +
      '</div>';

    SD.app.openModal(html, 'modal-narrow');
    document.getElementById('r04-poll-close').addEventListener('click', SD.app.closeModal);
    if (mode === 'ipad' && ipadMaker) {
      document.getElementById('r04-poll-form').addEventListener('input', function () {
        touchIpadIdleTimer();
      });
    }

    document.getElementById('r04-poll-form').addEventListener('submit', function (e) {
      e.preventDefault();
      var errBox = document.getElementById('r04-poll-err');
      errBox.innerHTML = '';

      if (!SD.app.isOnline()) {
        errBox.innerHTML = '<div class="form-error">Geen internetverbinding. Niets opgeslagen.</div>';
        return;
      }

      var datum = document.getElementById('r04-poll-datum').value;
      var wat = document.getElementById('r04-poll-wat').value;
      var check = SD.r04Logica.validateEetpoll(datum, wat, getTodayStr());
      if (!check.ok) {
        errBox.innerHTML = '<div class="form-error">' + SD.utils.escapeHtml(check.error) + '</div>';
        return;
      }

      var btn = document.getElementById('r04-poll-submit');
      btn.disabled = true;
      btn.textContent = 'Opslaan…';

      var promise = (mode === 'ipad' && ipadMaker && !editing)
        ? SD.api.ipadCreateEetpoll(ipadMaker.id, check.datum, check.wat)
        : SD.api.saveEetpoll({ id: editing ? editing.id : null, datum: check.datum, wat: check.wat });

      promise
        .then(function (res) {
          var saved = (res && res.poll) || res;
          if (res && res.is_nieuw && saved && saved.id) {
            SD.api.triggerNotificationEvent({ event: 'eetpoll_nieuw', eetpoll_id: saved.id });
          }
          clearIpadIdleTimer();
          ipadPickedPerson = null;
          SD.app.closeModal();
          SD.utils.showToast(editing ? 'Eetpoll bijgewerkt!' : 'Eetpoll aangemaakt!', 'success');
          return loadState(true);
        })
        .then(function () {
          if (typeof onDone === 'function') onDone();
        })
        .catch(function (err) {
          btn.disabled = false;
          btn.textContent = editing ? 'Wijzigingen opslaan' : 'Poll aanmaken';
          errBox.innerHTML = '<div class="form-error">' + SD.utils.escapeHtml(err.message || 'Opslaan mislukt.') + '</div>';
        });
    });
  }

  // --- E1–E5: Woonkamer reserveren formulier (incl. overlap-waarschuwing) ---

  function openWoonkamerFormFlow(mode, editingRes, defaultDate, onDone) {
    if (mode === 'ipad' && !editingRes) {
      openIpadWhoPicker(
        'Wie ben je?',
        'Tik op je naam om de woonkamer te reserveren.',
        function (maker) {
          openWoonkamerFormModal(mode, null, defaultDate, maker, onDone);
        }
      );
      return;
    }
    openWoonkamerFormModal(mode, editingRes, defaultDate, null, onDone);
  }

  function openWoonkamerFormModal(mode, editing, defaultDate, ipadMaker, onDone) {
    var todayStr = getTodayStr();
    var initialDate = editing ? editing.datum : (defaultDate && defaultDate >= todayStr ? defaultDate : todayStr);
    var initialNextDay = editing ? !!editing.eind_volgende_dag : false;

    var html =
      '<div class="modal-header">' +
        '<h2 class="modal-title">' + (editing ? 'Reservering bewerken' : 'Woonkamer reserveren') + '</h2>' +
        '<button type="button" class="modal-close" id="r04-wk-close">Sluiten</button>' +
      '</div>' +
      '<div class="modal-body">' +
        (ipadMaker ? '<p class="form-help" style="margin:0 0 10px 0;">Maker: <strong>' + SD.utils.escapeHtml(ipadMaker.naam) + '</strong></p>' : '') +
        '<div id="r04-wk-err"></div>' +
        '<div id="r04-wk-overlap-box" class="hidden"></div>' +
        '<form id="r04-wk-form">' +
          '<div class="form-grid">' +
            '<div class="form-field form-field-full">' +
              '<label class="form-label" for="r04-wk-datum">Datum</label>' +
              '<input class="form-input" id="r04-wk-datum" type="date" required min="' + SD.utils.escapeHtml(todayStr) + '" value="' + SD.utils.escapeHtml(initialDate) + '">' +
            '</div>' +
            '<div class="form-field">' +
              '<label class="form-label" for="r04-wk-start">Van</label>' +
              '<input class="form-input" id="r04-wk-start" type="time" required value="' + SD.utils.escapeHtml(editing ? editing.start_tijd : '20:00') + '">' +
            '</div>' +
            '<div class="form-field">' +
              '<label class="form-label" for="r04-wk-eind">Tot</label>' +
              '<input class="form-input" id="r04-wk-eind" type="time" required value="' + SD.utils.escapeHtml(editing ? editing.eind_tijd : '23:00') + '">' +
            '</div>' +
            '<div class="form-field form-field-full">' +
              '<label style="display:flex;align-items:center;font-size:14px;color:var(--text-secondary);">' +
                '<input type="checkbox" id="r04-wk-nextday" style="margin-right:8px;width:18px;height:18px;"' + (initialNextDay ? ' checked' : '') + '>' +
                'Loopt door na middernacht (eindtijd is de volgende dag)' +
              '</label>' +
            '</div>' +
            '<div class="form-field form-field-full">' +
              '<label class="form-label" for="r04-wk-omschrijving">Omschrijving (max 200 tekens)</label>' +
              '<textarea class="form-textarea" id="r04-wk-omschrijving" rows="3" required maxlength="200" placeholder="Hoeveel mensen komen er en wat is er verder belangrijk?">' +
                SD.utils.escapeHtml(editing ? editing.omschrijving : '') +
              '</textarea>' +
            '</div>' +
          '</div>' +
          '<button type="submit" class="btn btn-primary btn-lg btn-full" id="r04-wk-submit" style="margin-top:8px;">' +
            (editing ? 'Wijzigingen opslaan' : 'Woonkamer reserveren') +
          '</button>' +
        '</form>' +
      '</div>';

    SD.app.openModal(html, '');
    document.getElementById('r04-wk-close').addEventListener('click', SD.app.closeModal);

    var startEl = document.getElementById('r04-wk-start');
    var eindEl = document.getElementById('r04-wk-eind');
    var nextDayEl = document.getElementById('r04-wk-nextday');
    var overlapBox = document.getElementById('r04-wk-overlap-box');

    function syncAutoNextDay() {
      var sMin = SD.r04Logica.parseTimeToMinutes(startEl.value);
      var eMin = SD.r04Logica.parseTimeToMinutes(eindEl.value);
      if (sMin !== null && eMin !== null && eMin < sMin && eMin <= 360) {
        nextDayEl.checked = true;
      }
      if (mode === 'ipad' && ipadMaker) touchIpadIdleTimer();
    }
    startEl.addEventListener('change', syncAutoNextDay);
    startEl.addEventListener('input', syncAutoNextDay);
    eindEl.addEventListener('change', syncAutoNextDay);
    eindEl.addEventListener('input', syncAutoNextDay);

    function persistReservation(validPayload) {
      var btn = document.getElementById('r04-wk-submit');
      if (btn) {
        btn.disabled = true;
        btn.textContent = 'Opslaan…';
      }
      var req = (mode === 'ipad' && ipadMaker && !editing)
        ? SD.api.ipadCreateWoonkamerReservering(ipadMaker.id, validPayload)
        : SD.api.saveWoonkamerReservering(Object.assign({ id: editing ? editing.id : null }, validPayload));

      req
        .then(function () {
          clearIpadIdleTimer();
          ipadPickedPerson = null;
          SD.app.closeModal();
          SD.utils.showToast(editing ? 'Reservering bijgewerkt!' : 'Woonkamer gereserveerd!', 'success');
          return loadState(true);
        })
        .then(function () {
          if (typeof onDone === 'function') onDone();
        })
        .catch(function (err) {
          if (btn) {
            btn.disabled = false;
            btn.textContent = editing ? 'Wijzigingen opslaan' : 'Woonkamer reserveren';
          }
          document.getElementById('r04-wk-err').innerHTML =
            '<div class="form-error">' + SD.utils.escapeHtml(err.message || 'Opslaan mislukt.') + '</div>';
        });
    }

    document.getElementById('r04-wk-form').addEventListener('submit', function (e) {
      e.preventDefault();
      var errBox = document.getElementById('r04-wk-err');
      errBox.innerHTML = '';
      overlapBox.className = 'hidden';
      overlapBox.innerHTML = '';

      if (!SD.app.isOnline()) {
        errBox.innerHTML = '<div class="form-error">Geen internetverbinding. Niets opgeslagen.</div>';
        return;
      }

      var raw = {
        datum: document.getElementById('r04-wk-datum').value,
        start_tijd: startEl.value,
        eind_tijd: eindEl.value,
        eind_volgende_dag: nextDayEl.checked,
        omschrijving: document.getElementById('r04-wk-omschrijving').value
      };

      var check = SD.r04Logica.validateWoonkamerReservering(raw, new Date());
      if (!check.ok) {
        errBox.innerHTML = '<div class="form-error">' + SD.utils.escapeHtml(check.error) + '</div>';
        return;
      }

      var existing = (r04State && r04State.woonkamer_reserveringen) || [];
      var overlaps = SD.r04Logica.findOverlappingReserveringen(existing, check, editing ? editing.id : null);

      if (overlaps.length > 0) {
        var hgMap = buildHgMap();
        var lines = overlaps.map(function (ov) {
          var naam = (hgMap[ov.maker_id] && hgMap[ov.maker_id].naam) || 'een huisgenoot';
          return 'Al gereserveerd door ' + naam + ' van ' + ov.start_tijd + ' tot ' + ov.eind_tijd + (ov.eind_volgende_dag ? ' (+1 dag)' : '');
        });
        overlapBox.className = 'r04-overlap-warning';
        overlapBox.innerHTML =
          '<div style="font-weight:700;margin-bottom:6px;">Let op: overlap in de woonkamer</div>' +
          '<div style="font-size:13px;margin-bottom:10px;">' + lines.map(SD.utils.escapeHtml).join('<br>') + '</div>' +
          '<div style="display:flex;gap:8px;flex-wrap:wrap;">' +
            '<button type="button" class="btn btn-primary btn-sm" id="r04-wk-force-save">Toch reserveren</button>' +
            '<button type="button" class="btn btn-sm" id="r04-wk-back-edit">Terug</button>' +
          '</div>';

        document.getElementById('r04-wk-back-edit').addEventListener('click', function () {
          overlapBox.className = 'hidden';
          overlapBox.innerHTML = '';
        });
        document.getElementById('r04-wk-force-save').addEventListener('click', function () {
          persistReservation(check);
        });
        return;
      }

      persistReservation(check);
    });
  }

  // --- Agenda-item renderers & bindings (C3, D2, D5, D6, E4, E5, B11) ---

  function renderBirthdayAgendaItem(ev) {
    var h = ev.huisgenoot || {};
    return (
      '<div class="agenda-event-item">' +
        '<span class="agenda-event-bar is-birthday"></span>' +
        '<div style="flex:1;min-width:0;">' +
          '<div style="display:flex;align-items:baseline;justify-content:space-between;gap:8px;flex-wrap:wrap;">' +
            '<strong style="font-size:15px;color:var(--text-primary);">' + SD.utils.escapeHtml(h.naam || 'Huisgenoot') + ' is jarig</strong>' +
            '<span class="tag tag-birthday">Verjaardag</span>' +
          '</div>' +
          '<div style="font-size:13px;color:var(--text-secondary);margin-top:2px;">Feliciteer ' + SD.utils.escapeHtml(h.naam || '') + '!</div>' +
        '</div>' +
      '</div>'
    );
  }

  function renderEetpollAgendaItem(ev, mode) {
    var poll = ev.raw;
    if (!poll) return '';
    var hgMap = buildHgMap();
    var makerNaam = hgMap[poll.maker_id] ? hgMap[poll.maker_id].naam : 'Huisgenoot';
    var auth = SD.settings ? SD.settings.getAuthState() : {};
    var myId = mode === 'mobiel' ? (auth.huisgenootId || (r04State && r04State.mijn_huisgenoot_id) || null) : null;
    var summary = SD.r04Logica.summarizeEetpoll(poll, getHuisgenoten(), myId);
    var active = SD.r04Logica.isEetpollActive(poll, getTodayStr());
    var canManage = SD.r04Logica.canManageEetpoll(poll, auth, mode);

    var voteButtonsHtml = '';
    if (mode === 'mobiel' && myId && active) {
      voteButtonsHtml =
        '<div class="r04-poll-btn-row" style="margin-top:8px;">' +
          '<button type="button" class="btn btn-sm ' + (summary.myStatus === 'ja' ? 'btn-primary' : '') + '" data-r04-poll-vote="' + SD.utils.escapeHtml(poll.id) + '" data-poll-status="ja">Ja</button>' +
          '<button type="button" class="btn btn-sm ' + (summary.myStatus === 'misschien' ? 'btn-primary' : '') + '" data-r04-poll-vote="' + SD.utils.escapeHtml(poll.id) + '" data-poll-status="misschien">Misschien</button>' +
          '<button type="button" class="btn btn-sm ' + (summary.myStatus === 'nee' ? 'btn-primary' : '') + '" data-r04-poll-vote="' + SD.utils.escapeHtml(poll.id) + '" data-poll-status="nee">Nee</button>' +
        '</div>';
    }

    var manageHtml = '';
    if (canManage) {
      manageHtml =
        '<div class="r02-act-manage-row">' +
          '<button type="button" class="btn btn-sm" data-r04-edit-poll="' + SD.utils.escapeHtml(poll.id) + '">Bewerken</button>' +
          '<button type="button" class="btn btn-sm btn-danger" data-r04-ask-del-poll="' + SD.utils.escapeHtml(poll.id) + '">Verwijderen</button>' +
        '</div>' +
        '<div class="r02-inline-confirm hidden" data-r04-del-poll-confirm="' + SD.utils.escapeHtml(poll.id) + '">' +
          '<span>Eetpoll verwijderen?</span>' +
          '<div style="display:flex;gap:6px;">' +
            '<button type="button" class="btn btn-sm btn-danger" data-r04-confirm-del-poll="' + SD.utils.escapeHtml(poll.id) + '">Ja, verwijderen</button>' +
            '<button type="button" class="btn btn-sm" data-r04-cancel-del-poll="' + SD.utils.escapeHtml(poll.id) + '">Annuleren</button>' +
          '</div>' +
        '</div>';
    }

    var jaNames = summary.ja.map(function (h) { return h.naam; });
    var misNames = summary.misschien.map(function (h) { return h.naam; });
    var neeNames = summary.nee.map(function (h) { return h.naam; });
    var openNames = summary.open.map(function (h) { return h.naam; });

    return (
      '<div class="agenda-event-item">' +
        '<span class="agenda-event-bar is-eetpoll"></span>' +
        '<div style="flex:1;min-width:0;">' +
          '<div style="display:flex;align-items:baseline;justify-content:space-between;gap:8px;flex-wrap:wrap;">' +
            '<strong style="font-size:15px;color:var(--text-primary);">Samen eten' + (poll.wat ? ': ' + SD.utils.escapeHtml(poll.wat) : '') + '</strong>' +
            '<span class="tag tag-green tabular">' + summary.eatingCount + ' eten mee</span>' +
          '</div>' +
          '<div class="r01-act-meta" style="margin-top:4px;">' +
            '<span class="r01-act-voor">Poll · Door ' + SD.utils.escapeHtml(makerNaam) + '</span>' +
            '<div class="r01-act-counts">' +
              '<span class="r01-pill-ja">Ja (' + jaNames.length + ')</span>' +
              '<span class="r01-pill-amber">Misschien (' + misNames.length + ')</span>' +
              '<span class="r01-pill-nee">Nee (' + neeNames.length + ')</span>' +
              '<span class="r01-pill-open">Nog niet (' + openNames.length + ')</span>' +
            '</div>' +
          '</div>' +
          '<details class="r01-act-who-details">' +
            '<summary>Wie eet er mee? (' + jaNames.length + ' ja · ' + misNames.length + ' misschien)</summary>' +
            '<div class="r01-act-who-list">' +
              '<div><strong>Ja:</strong> ' + SD.utils.escapeHtml(jaNames.length ? jaNames.join(', ') : 'nog niemand') + '</div>' +
              '<div><strong>Misschien:</strong> ' + SD.utils.escapeHtml(misNames.length ? misNames.join(', ') : 'niemand') + '</div>' +
              '<div><strong>Nee:</strong> ' + SD.utils.escapeHtml(neeNames.length ? neeNames.join(', ') : 'niemand') + '</div>' +
              '<div><strong>Nog niets ingevuld:</strong> ' + SD.utils.escapeHtml(openNames.length ? openNames.join(', ') : 'iedereen heeft gereageerd') + '</div>' +
            '</div>' +
          '</details>' +
          voteButtonsHtml +
          manageHtml +
        '</div>' +
      '</div>'
    );
  }

  function renderWoonkamerAgendaItem(ev, mode) {
    var res = ev.raw;
    if (!res) return '';
    var hgMap = buildHgMap();
    var makerNaam = hgMap[res.maker_id] ? hgMap[res.maker_id].naam : 'Huisgenoot';
    var auth = SD.settings ? SD.settings.getAuthState() : {};
    var canManage = SD.r04Logica.canManageReservering(res, auth, mode);
    var tijdRange = SD.r04Logica.formatReserveringTimeRange(res);

    var manageHtml = '';
    if (canManage) {
      manageHtml =
        '<div class="r02-act-manage-row">' +
          '<button type="button" class="btn btn-sm" data-r04-edit-wk="' + SD.utils.escapeHtml(res.id) + '">Bewerken</button>' +
          '<button type="button" class="btn btn-sm btn-danger" data-r04-ask-del-wk="' + SD.utils.escapeHtml(res.id) + '">Verwijderen</button>' +
        '</div>' +
        '<div class="r02-inline-confirm hidden" data-r04-del-wk-confirm="' + SD.utils.escapeHtml(res.id) + '">' +
          '<span>Reservering verwijderen?</span>' +
          '<div style="display:flex;gap:6px;">' +
            '<button type="button" class="btn btn-sm btn-danger" data-r04-confirm-del-wk="' + SD.utils.escapeHtml(res.id) + '">Ja, verwijderen</button>' +
            '<button type="button" class="btn btn-sm" data-r04-cancel-del-wk="' + SD.utils.escapeHtml(res.id) + '">Annuleren</button>' +
          '</div>' +
        '</div>';
    }

    return (
      '<div class="agenda-event-item is-woonkamer-card">' +
        '<span class="agenda-event-bar is-woonkamer"></span>' +
        '<div style="flex:1;min-width:0;">' +
          '<div style="display:flex;align-items:baseline;justify-content:space-between;gap:8px;flex-wrap:wrap;">' +
            '<strong style="font-size:15px;color:var(--text-primary);">Woonkamer: ' + SD.utils.escapeHtml(makerNaam) + '</strong>' +
            '<span class="tag tag-woonkamer tabular">' + SD.utils.escapeHtml(tijdRange) + '</span>' +
          '</div>' +
          '<div style="font-size:13px;color:var(--text-secondary);margin-top:4px;">' + SD.utils.escapeHtml(res.omschrijving) + '</div>' +
          manageHtml +
        '</div>' +
      '</div>'
    );
  }

  function bindAgendaR04Events(container, mode, onRefresh) {
    if (!container) return;

    container.querySelectorAll('[data-r04-poll-vote]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var pollId = btn.getAttribute('data-r04-poll-vote');
        var status = btn.getAttribute('data-poll-status');
        if (!SD.app.isOnline()) {
          SD.utils.showToast('Geen internetverbinding. Probeer het later opnieuw.', 'error');
          return;
        }
        btn.disabled = true;
        SD.api
          .respondEetpoll(pollId, status)
          .then(function () {
            SD.utils.showToast('Antwoord opgeslagen: ' + status + '.', 'success');
            return loadState(true);
          })
          .then(function () {
            if (typeof onRefresh === 'function') onRefresh();
          })
          .catch(function (err) {
            btn.disabled = false;
            SD.utils.showToast(err.message || 'Antwoord opslaan mislukt.', 'error');
          });
      });
    });

    container.querySelectorAll('[data-r04-edit-poll]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var id = btn.getAttribute('data-r04-edit-poll');
        var polls = (r04State && r04State.eetpolls) || [];
        var poll = polls.find(function (p) { return p.id === id; });
        if (poll) openEetpollFormFlow(mode, poll, poll.datum, onRefresh);
      });
    });

    container.querySelectorAll('[data-r04-ask-del-poll]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var id = btn.getAttribute('data-r04-ask-del-poll');
        var box = container.querySelector('[data-r04-del-poll-confirm="' + id + '"]');
        if (box) box.classList.remove('hidden');
      });
    });
    container.querySelectorAll('[data-r04-cancel-del-poll]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var id = btn.getAttribute('data-r04-cancel-del-poll');
        var box = container.querySelector('[data-r04-del-poll-confirm="' + id + '"]');
        if (box) box.classList.add('hidden');
      });
    });
    container.querySelectorAll('[data-r04-confirm-del-poll]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var id = btn.getAttribute('data-r04-confirm-del-poll');
        if (!SD.app.isOnline()) {
          SD.utils.showToast('Geen internetverbinding.', 'error');
          return;
        }
        btn.disabled = true;
        SD.api
          .deleteEetpoll(id)
          .then(function () {
            SD.utils.showToast('Eetpoll verwijderd.', 'info');
            return loadState(true);
          })
          .then(function () {
            if (typeof onRefresh === 'function') onRefresh();
          })
          .catch(function (err) {
            btn.disabled = false;
            SD.utils.showToast(err.message || 'Verwijderen mislukt.', 'error');
          });
      });
    });

    container.querySelectorAll('[data-r04-edit-wk]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var id = btn.getAttribute('data-r04-edit-wk');
        var list = (r04State && r04State.woonkamer_reserveringen) || [];
        var res = list.find(function (w) { return w.id === id; });
        if (res) openWoonkamerFormFlow(mode, res, res.datum, onRefresh);
      });
    });

    container.querySelectorAll('[data-r04-ask-del-wk]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var id = btn.getAttribute('data-r04-ask-del-wk');
        var box = container.querySelector('[data-r04-del-wk-confirm="' + id + '"]');
        if (box) box.classList.remove('hidden');
      });
    });
    container.querySelectorAll('[data-r04-cancel-del-wk]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var id = btn.getAttribute('data-r04-cancel-del-wk');
        var box = container.querySelector('[data-r04-del-wk-confirm="' + id + '"]');
        if (box) box.classList.add('hidden');
      });
    });
    container.querySelectorAll('[data-r04-confirm-del-wk]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var id = btn.getAttribute('data-r04-confirm-del-wk');
        if (!SD.app.isOnline()) {
          SD.utils.showToast('Geen internetverbinding.', 'error');
          return;
        }
        btn.disabled = true;
        SD.api
          .deleteWoonkamerReservering(id)
          .then(function () {
            SD.utils.showToast('Reservering verwijderd.', 'info');
            return loadState(true);
          })
          .then(function () {
            if (typeof onRefresh === 'function') onRefresh();
          })
          .catch(function (err) {
            btn.disabled = false;
            SD.utils.showToast(err.message || 'Verwijderen mislukt.', 'error');
          });
      });
    });
  }

  // --- F1–F4, B7: Boodschappenlijst (Mobiel subscherm) ---

  function renderMobileBoodschappenView(container, onBack) {
    if (!container) return;
    phoneBoodschappenContext = { container: container, onBack: onBack };

    if (!r04State) {
      container.innerHTML = '<div class="loading-box">Boodschappenlijst ophalen…</div>';
      loadState(false);
      return;
    }

    var hgMap = buildHgMap();
    var auth = SD.settings ? SD.settings.getAuthState() : {};
    var items = SD.r04Logica.getVisibleBoodschappen(r04State.boodschappen || [], new Date());
    var openItems = items.filter(function (it) { return !it.gekocht_op; });
    var boughtItems = items.filter(function (it) { return !!it.gekocht_op; });

    var openHtml = openItems.length
      ? openItems.map(function (it) {
          var maker = hgMap[it.toegevoegd_door_id] ? hgMap[it.toegevoegd_door_id].naam : 'Huisgenoot';
          var canEdit = SD.r04Logica.canEditBoodschap(it, auth, 'mobiel');
          var isEditing = editingBoodschapId === it.id;

          if (isEditing) {
            return (
              '<div class="r04-shop-row is-editing">' +
                '<form class="r04-shop-edit-form" data-shop-edit-form="' + SD.utils.escapeHtml(it.id) + '">' +
                  '<input type="text" class="form-input" data-shop-edit-name value="' + SD.utils.escapeHtml(it.product) + '" maxlength="60" required>' +
                  '<input type="number" class="form-input tabular" data-shop-edit-qty min="1" max="99" placeholder="Aantal" value="' + (it.aantal != null ? it.aantal : '') + '">' +
                  '<div style="display:flex;gap:6px;">' +
                    '<button type="submit" class="btn btn-sm btn-primary">Opslaan</button>' +
                    '<button type="button" class="btn btn-sm" data-shop-edit-cancel="1">Annuleren</button>' +
                  '</div>' +
                '</form>' +
              '</div>'
            );
          }

          return (
            '<div class="r04-shop-row">' +
              '<button type="button" class="btn btn-sm r04-shop-check-btn" data-shop-buy="' + SD.utils.escapeHtml(it.id) + '" aria-label="Afvinken als gekocht">Gekocht</button>' +
              '<div class="r04-shop-main">' +
                '<div class="r04-shop-title">' +
                  (it.aantal != null ? '<span class="r04-shop-qty tabular">' + it.aantal + '×</span> ' : '') +
                  SD.utils.escapeHtml(it.product) +
                '</div>' +
                '<div class="r04-shop-meta">Door ' + SD.utils.escapeHtml(maker) + '</div>' +
              '</div>' +
              (canEdit
                ? '<div class="r04-shop-actions">' +
                    '<button type="button" class="btn btn-sm" data-shop-edit="' + SD.utils.escapeHtml(it.id) + '">Wijzig</button>' +
                    '<button type="button" class="btn btn-sm btn-danger" data-shop-ask-del="' + SD.utils.escapeHtml(it.id) + '">Wis</button>' +
                  '</div>'
                : '') +
            '</div>' +
            (canEdit
              ? '<div class="r02-inline-confirm hidden" data-shop-del-confirm="' + SD.utils.escapeHtml(it.id) + '">' +
                  '<span>Product verwijderen?</span>' +
                  '<div style="display:flex;gap:6px;">' +
                    '<button type="button" class="btn btn-sm btn-danger" data-shop-confirm-del="' + SD.utils.escapeHtml(it.id) + '">Ja</button>' +
                    '<button type="button" class="btn btn-sm" data-shop-cancel-del="' + SD.utils.escapeHtml(it.id) + '">Nee</button>' +
                  '</div>' +
                '</div>'
              : '')
          );
        }).join('')
      : '<div style="color:var(--text-secondary);font-size:14px;">Nog niets op de boodschappenlijst.</div>';

    var boughtHtml = '';
    if (boughtItems.length > 0) {
      boughtHtml =
        '<section class="section-card">' +
          '<h2 class="section-card-title" style="margin-bottom:8px;">Afgevinkt (laatste 24 uur)</h2>' +
          '<div class="r04-shop-list">' +
            boughtItems.map(function (it) {
              var maker = hgMap[it.toegevoegd_door_id] ? hgMap[it.toegevoegd_door_id].naam : 'Huisgenoot';
              var buyer = it.gekocht_door_id && hgMap[it.gekocht_door_id] ? hgMap[it.gekocht_door_id].naam : 'huisgenoot';
              return (
                '<div class="r04-shop-row is-bought">' +
                  '<div class="r04-shop-main">' +
                    '<div class="r04-shop-title is-strikethrough">' +
                      (it.aantal != null ? '<span class="tabular">' + it.aantal + '×</span> ' : '') +
                      SD.utils.escapeHtml(it.product) +
                    '</div>' +
                    '<div class="r04-shop-meta">Door ' + SD.utils.escapeHtml(maker) + ' · Gekocht door ' + SD.utils.escapeHtml(buyer) + '</div>' +
                  '</div>' +
                  '<button type="button" class="btn btn-sm" data-shop-unbuy="' + SD.utils.escapeHtml(it.id) + '">Ongedaan</button>' +
                '</div>'
              );
            }).join('') +
          '</div>' +
        '</section>';
    }

    container.innerHTML =
      '<div class="r04-shop-shell">' +
        '<div class="r04-subview-header">' +
          '<button type="button" class="btn btn-sm" id="r04-shop-back">&larr; Terug</button>' +
          '<h1 class="r04-subview-title">Boodschappen</h1>' +
          '<span class="tag ' + (openItems.length > 0 ? 'tag-orange' : 'tag-green') + ' tabular">' + openItems.length + ' open</span>' +
        '</div>' +
        '<section class="section-card">' +
          '<form id="r04-shop-add-form" class="r04-shop-add-form">' +
            '<div class="r04-shop-add-fields">' +
              '<input type="text" class="form-input" id="r04-shop-product" maxlength="60" placeholder="Product (bijv. Afwasmiddel)" aria-label="Product">' +
              '<input type="number" class="form-input tabular r04-shop-qty-input" id="r04-shop-aantal" min="1" max="99" placeholder="Aantal" aria-label="Aantal stuks">' +
            '</div>' +
            '<div id="r04-shop-add-err"></div>' +
            '<button type="submit" class="btn btn-primary btn-full" id="r04-shop-add-btn">Toevoegen</button>' +
          '</form>' +
        '</section>' +
        '<section class="section-card">' +
          '<h2 class="section-card-title" style="margin-bottom:8px;">Nog nodig (' + openItems.length + ')</h2>' +
          '<div class="r04-shop-list">' + openHtml + '</div>' +
        '</section>' +
        boughtHtml +
      '</div>';

    var backBtn = container.querySelector('#r04-shop-back');
    if (backBtn) {
      backBtn.addEventListener('click', function () {
        editingBoodschapId = null;
        if (typeof onBack === 'function') onBack();
      });
    }

    var addForm = container.querySelector('#r04-shop-add-form');
    if (addForm) {
      addForm.addEventListener('submit', function (e) {
        e.preventDefault();
        var errBox = container.querySelector('#r04-shop-add-err');
        errBox.innerHTML = '';

        if (!SD.app.isOnline()) {
          errBox.innerHTML = '<div class="form-error">Geen internetverbinding. Boodschap niet opgeslagen.</div>';
          return;
        }
        var prodEl = container.querySelector('#r04-shop-product');
        var qtyEl = container.querySelector('#r04-shop-aantal');
        var check = SD.r04Logica.validateBoodschap(prodEl.value, qtyEl.value);
        if (!check.ok) {
          errBox.innerHTML = '<div class="form-error">' + SD.utils.escapeHtml(check.error) + '</div>';
          return;
        }

        var btn = container.querySelector('#r04-shop-add-btn');
        btn.disabled = true;
        SD.api
          .addBoodschap(check.product, check.aantal)
          .then(function () {
            SD.utils.showToast(check.product + ' toegevoegd!', 'success');
            return loadState(true);
          })
          .catch(function (err) {
            btn.disabled = false;
            errBox.innerHTML = '<div class="form-error">' + SD.utils.escapeHtml(err.message || 'Toevoegen mislukt.') + '</div>';
          });
      });
    }

    container.querySelectorAll('[data-shop-buy]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        if (!SD.app.isOnline()) {
          SD.utils.showToast('Geen internetverbinding.', 'error');
          return;
        }
        btn.disabled = true;
        SD.api
          .toggleBoodschapGekocht(btn.getAttribute('data-shop-buy'), true)
          .then(function () {
            SD.utils.showToast('Afgevinkt als gekocht.', 'success');
            return loadState(true);
          })
          .catch(function (err) {
            btn.disabled = false;
            SD.utils.showToast(err.message || 'Afvinken mislukt.', 'error');
          });
      });
    });

    container.querySelectorAll('[data-shop-unbuy]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        if (!SD.app.isOnline()) {
          SD.utils.showToast('Geen internetverbinding.', 'error');
          return;
        }
        btn.disabled = true;
        SD.api
          .toggleBoodschapGekocht(btn.getAttribute('data-shop-unbuy'), false)
          .then(function () {
            SD.utils.showToast('Teruggezet op de boodschappenlijst.', 'info');
            return loadState(true);
          })
          .catch(function (err) {
            btn.disabled = false;
            SD.utils.showToast(err.message || 'Ongedaan maken mislukt.', 'error');
          });
      });
    });

    container.querySelectorAll('[data-shop-edit]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        editingBoodschapId = btn.getAttribute('data-shop-edit');
        renderMobileBoodschappenView(container, onBack);
      });
    });
    container.querySelectorAll('[data-shop-edit-cancel]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        editingBoodschapId = null;
        renderMobileBoodschappenView(container, onBack);
      });
    });
    container.querySelectorAll('[data-shop-edit-form]').forEach(function (form) {
      form.addEventListener('submit', function (e) {
        e.preventDefault();
        if (!SD.app.isOnline()) {
          SD.utils.showToast('Geen internetverbinding.', 'error');
          return;
        }
        var id = form.getAttribute('data-shop-edit-form');
        var nameVal = form.querySelector('[data-shop-edit-name]').value;
        var qtyVal = form.querySelector('[data-shop-edit-qty]').value;
        var check = SD.r04Logica.validateBoodschap(nameVal, qtyVal);
        if (!check.ok) {
          SD.utils.showToast(check.error, 'error');
          return;
        }
        SD.api
          .updateBoodschap(id, check.product, check.aantal)
          .then(function () {
            editingBoodschapId = null;
            SD.utils.showToast('Product bijgewerkt.', 'success');
            return loadState(true);
          })
          .catch(function (err) {
            SD.utils.showToast(err.message || 'Bijwerken mislukt.', 'error');
          });
      });
    });

    container.querySelectorAll('[data-shop-ask-del]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var id = btn.getAttribute('data-shop-ask-del');
        var box = container.querySelector('[data-shop-del-confirm="' + id + '"]');
        if (box) box.classList.remove('hidden');
      });
    });
    container.querySelectorAll('[data-shop-cancel-del]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var id = btn.getAttribute('data-shop-cancel-del');
        var box = container.querySelector('[data-shop-del-confirm="' + id + '"]');
        if (box) box.classList.add('hidden');
      });
    });
    container.querySelectorAll('[data-shop-confirm-del]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        if (!SD.app.isOnline()) {
          SD.utils.showToast('Geen internetverbinding.', 'error');
          return;
        }
        btn.disabled = true;
        SD.api
          .deleteBoodschap(btn.getAttribute('data-shop-confirm-del'))
          .then(function () {
            SD.utils.showToast('Product verwijderd.', 'info');
            return loadState(true);
          })
          .catch(function (err) {
            btn.disabled = false;
            SD.utils.showToast(err.message || 'Verwijderen mislukt.', 'error');
          });
      });
    });
  }

  // --- B15: iPad Boodschappen modal (alleen lezen + toevoegen via "Wie ben je?") ---

  function openIpadBoodschappenModal() {
    ipadBoodschappenOpen = true;
    renderIpadBoodschappenModalBody();
    if (!r04State) {
      loadState(false);
    }
  }

  function renderIpadBoodschappenModalBody() {
    var hgMap = buildHgMap();
    var hgs = getHuisgenoten().filter(function (h) { return h && h.actief !== false; });
    var items = r04State ? SD.r04Logica.getVisibleBoodschappen(r04State.boodschappen || [], new Date()) : [];
    var openItems = items.filter(function (it) { return !it.gekocht_op; });
    var boughtItems = items.filter(function (it) { return !!it.gekocht_op; });

    var addSectionHtml = '';
    if (!ipadPickedPerson) {
      addSectionHtml =
        '<div class="admin-card" style="margin-bottom:14px;">' +
          '<h3 class="admin-section-title" style="margin-bottom:6px;">Wie ben je?</h3>' +
          '<p class="form-help" style="margin:0 0 10px 0;">Tik op je naam om een boodschap toe te voegen. Afvinken kan op je telefoon.</p>' +
          '<div class="r02-who-grid">' + renderIpadWhoTilesHtml(hgs) + '</div>' +
        '</div>';
    } else {
      addSectionHtml =
        '<div class="admin-card" style="margin-bottom:14px;">' +
          '<div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:10px;">' +
            '<div><strong>Toevoegen als ' + SD.utils.escapeHtml(ipadPickedPerson.naam) + '</strong></div>' +
            '<button type="button" class="btn btn-sm" id="r04-ipad-shop-switch">Ander kiezen</button>' +
          '</div>' +
          '<div id="r04-ipad-shop-err"></div>' +
          '<form id="r04-ipad-shop-form" class="r04-shop-add-form">' +
            '<div class="r04-shop-add-fields">' +
              '<input type="text" class="form-input" id="r04-ipad-shop-product" maxlength="60" placeholder="Product (bijv. Vuilniszakken)" aria-label="Product">' +
              '<input type="number" class="form-input tabular r04-shop-qty-input" id="r04-ipad-shop-aantal" min="1" max="99" placeholder="Aantal" aria-label="Aantal stuks">' +
            '</div>' +
            '<button type="submit" class="btn btn-primary btn-lg btn-full" id="r04-ipad-shop-submit">Boodschap toevoegen</button>' +
          '</form>' +
        '</div>';
    }

    var listHtml = !r04State
      ? '<div class="loading-box">Boodschappenlijst ophalen…</div>'
      : (!items.length
          ? '<p style="color:var(--text-secondary);margin:0;">De boodschappenlijst is leeg.</p>'
          : '<div class="r04-shop-list">' +
              openItems.map(function (it) {
                var maker = hgMap[it.toegevoegd_door_id] ? hgMap[it.toegevoegd_door_id].naam : 'Huisgenoot';
                return (
                  '<div class="r04-shop-row">' +
                    '<div class="r04-shop-main">' +
                      '<div class="r04-shop-title">' +
                        (it.aantal != null ? '<span class="r04-shop-qty tabular">' + it.aantal + '×</span> ' : '') +
                        SD.utils.escapeHtml(it.product) +
                      '</div>' +
                      '<div class="r04-shop-meta">Door ' + SD.utils.escapeHtml(maker) + '</div>' +
                    '</div>' +
                  '</div>'
                );
              }).join('') +
              boughtItems.map(function (it) {
                var maker = hgMap[it.toegevoegd_door_id] ? hgMap[it.toegevoegd_door_id].naam : 'Huisgenoot';
                var buyer = it.gekocht_door_id && hgMap[it.gekocht_door_id] ? hgMap[it.gekocht_door_id].naam : 'huisgenoot';
                return (
                  '<div class="r04-shop-row is-bought">' +
                    '<div class="r04-shop-main">' +
                      '<div class="r04-shop-title is-strikethrough">' +
                        (it.aantal != null ? '<span class="tabular">' + it.aantal + '×</span> ' : '') +
                        SD.utils.escapeHtml(it.product) +
                      '</div>' +
                      '<div class="r04-shop-meta">Door ' + SD.utils.escapeHtml(maker) + ' · Gekocht door ' + SD.utils.escapeHtml(buyer) + '</div>' +
                    '</div>' +
                  '</div>'
                );
              }).join('') +
            '</div>');

    var html =
      '<div class="modal-header">' +
        '<h2 class="modal-title">Boodschappen (' + openItems.length + ' open)</h2>' +
        '<button type="button" class="modal-close" id="r04-ipad-shop-close">Sluiten</button>' +
      '</div>' +
      '<div class="modal-body">' +
        addSectionHtml +
        '<h3 class="admin-section-title">Huidige lijst</h3>' +
        listHtml +
      '</div>';

    SD.app.openModal(html, '');
    document.getElementById('r04-ipad-shop-close').addEventListener('click', function () {
      ipadBoodschappenOpen = false;
      clearIpadIdleTimer();
      ipadPickedPerson = null;
      SD.app.closeModal();
    });

    document.querySelectorAll('[data-r04-who]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var id = btn.getAttribute('data-r04-who');
        var found = hgs.find(function (h) { return h.id === id; });
        if (!found) return;
        ipadPickedPerson = found;
        touchIpadIdleTimer(function () {
          if (ipadBoodschappenOpen) renderIpadBoodschappenModalBody();
        });
        renderIpadBoodschappenModalBody();
      });
    });

    var switchBtn = document.getElementById('r04-ipad-shop-switch');
    if (switchBtn) {
      switchBtn.addEventListener('click', function () {
        clearIpadIdleTimer();
        ipadPickedPerson = null;
        renderIpadBoodschappenModalBody();
      });
    }

    var form = document.getElementById('r04-ipad-shop-form');
    if (form) {
      form.addEventListener('input', function () {
        touchIpadIdleTimer(function () {
          if (ipadBoodschappenOpen) renderIpadBoodschappenModalBody();
        });
      });
      form.addEventListener('submit', function (e) {
        e.preventDefault();
        var errBox = document.getElementById('r04-ipad-shop-err');
        errBox.innerHTML = '';

        if (!ipadPickedPerson) {
          renderIpadBoodschappenModalBody();
          return;
        }
        if (!SD.app.isOnline()) {
          errBox.innerHTML = '<div class="form-error">Geen internetverbinding. Boodschap niet opgeslagen.</div>';
          return;
        }

        var prodVal = document.getElementById('r04-ipad-shop-product').value;
        var qtyVal = document.getElementById('r04-ipad-shop-aantal').value;
        var check = SD.r04Logica.validateBoodschap(prodVal, qtyVal);
        if (!check.ok) {
          errBox.innerHTML = '<div class="form-error">' + SD.utils.escapeHtml(check.error) + '</div>';
          return;
        }

        var submitBtn = document.getElementById('r04-ipad-shop-submit');
        submitBtn.disabled = true;
        SD.api
          .ipadAddBoodschap(ipadPickedPerson.id, check.product, check.aantal)
          .then(function () {
            SD.utils.showToast(check.product + ' toegevoegd namens ' + ipadPickedPerson.naam + '!', 'success');
            touchIpadIdleTimer(function () {
              if (ipadBoodschappenOpen) renderIpadBoodschappenModalBody();
            });
            return loadState(true);
          })
          .catch(function (err) {
            submitBtn.disabled = false;
            errBox.innerHTML = '<div class="form-error">' + SD.utils.escapeHtml(err.message || 'Toevoegen mislukt.') + '</div>';
          });
      });
    }
  }

  SD.r04 = {
    loadState: loadState,
    getState: getState,
    getMyBirthday: getMyBirthday,
    checkStartupPopups: checkStartupPopups,
    openMijnVerjaardagModal: openMijnVerjaardagModal,
    openEetpollFormFlow: openEetpollFormFlow,
    openWoonkamerFormFlow: openWoonkamerFormFlow,
    renderBirthdayAgendaItem: renderBirthdayAgendaItem,
    renderEetpollAgendaItem: renderEetpollAgendaItem,
    renderWoonkamerAgendaItem: renderWoonkamerAgendaItem,
    bindAgendaR04Events: bindAgendaR04Events,
    renderMobileBoodschappenView: renderMobileBoodschappenView,
    openIpadBoodschappenModal: openIpadBoodschappenModal,
    clearIpadState: function () {
      ipadBoodschappenOpen = false;
      clearIpadIdleTimer();
      ipadPickedPerson = null;
    }
  };

  global.SD = SD;
})(window);
