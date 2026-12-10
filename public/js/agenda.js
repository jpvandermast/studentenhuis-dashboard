/* ============================================================================
   Huize Simba — Agenda (Apple Agenda-stijl) + Aanwezigheid + Datumprikker
   - Maandoverzicht met puntjes per dag + tik op dag -> daglijst
   - Lijstweergave: ALLE komende huisactiviteiten (zonder 60-dagengrens, eis C1)
     + eigen huistaken (mobiel, komende 60 dagen)
   - Per huisactiviteit: genodigden ("Voor: ..."), wie komt (Ja), wie niet (Nee),
     wie nog niet reageerde, en eigen Ja/Nee-knoppen op mobiel (eis C2, C6)
   - Datumprikker tabblad binnen Agenda (eis E1)
   ============================================================================ */

(function (global) {
  'use strict';

  var SD = global.SD || {};

  var viewStyle = 'maand'; // 'maand' | 'lijst' | 'prikker'
  var viewYear = null;
  var viewMonth = null; // 1..12
  var selectedDateStr = null;

  var WEEKDAY_LABELS = ['Ma', 'Di', 'Wo', 'Do', 'Vr', 'Za', 'Zo'];

  function pad2(n) {
    return (n < 10 ? '0' : '') + n;
  }

  function ensureInitDate() {
    var today = SD.roosterEngine.getAmsterdamDateParts();
    if (!viewYear || !viewMonth) {
      viewYear = today.year;
      viewMonth = today.month;
    }
    if (!selectedDateStr) {
      selectedDateStr = today.dateStr;
    }
    return today.dateStr;
  }

  function formatFullDutchDate(dateStr) {
    var parts = String(dateStr).split('-');
    var y = parseInt(parts[0], 10);
    var m = parseInt(parts[1], 10);
    var d = parseInt(parts[2], 10);
    var wd = SD.roosterEngine.getWeekdayUTC(dateStr);
    var wdNames = ['zondag', 'maandag', 'dinsdag', 'woensdag', 'donderdag', 'vrijdag', 'zaterdag'];
    var mName = SD.utils.DUTCH_MONTHS[m - 1] || '';
    return SD.utils.capitalize(wdNames[wd]) + ' ' + d + ' ' + mName + ' ' + y;
  }

  function buildEventsMap(state, mode, startDateStr, endDateStr, noActivityUpperLimit) {
    var byDate = {};

    function addEvent(dateStr, ev, skipUpper) {
      if (dateStr < startDateStr) return;
      if (!skipUpper && endDateStr && dateStr > endDateStr) return;
      if (!byDate[dateStr]) byDate[dateStr] = [];
      byDate[dateStr].push(ev);
    }

    // 1. Huisactiviteiten (zichtbaar op mobiel én iPad; in lijstweergave zonder bovengrens)
    var activiteiten = (state && state.activiteiten) || [];
    for (var i = 0; i < activiteiten.length; i++) {
      var act = activiteiten[i];
      if (!act || !act.datum) continue;
      var timeLabel = act.hele_dag || !act.start_tijd
        ? 'Hele dag'
        : (act.start_tijd + (act.eind_tijd ? ' – ' + act.eind_tijd : ''));
      addEvent(act.datum, {
        kind: 'activity',
        id: act.id,
        raw: act,
        datum: act.datum,
        titel: act.titel,
        tijd: timeLabel,
        locatie: act.locatie || '',
        omschrijving: act.omschrijving || ''
      }, !!noActivityUpperLimit);
    }

    // 1b. Ronde 04: Verjaardagen (C3), Samen eten polls (D6) en Woonkamer reserveringen (E4)
    var r04State = SD.r04 && SD.r04.getState ? SD.r04.getState() : null;
    if (SD.r04Logica) {
      var hgs = (r04State && r04State.huisgenoten && r04State.huisgenoten.length)
        ? r04State.huisgenoten
        : ((state && state.huisgenoten) || []);
      var bdayEnd = noActivityUpperLimit ? SD.roosterEngine.addDays(startDateStr, 365) : endDateStr;
      var birthdays = SD.r04Logica.getBirthdaysInRange(hgs, startDateStr, bdayEnd);
      for (var b = 0; b < birthdays.length; b++) {
        addEvent(birthdays[b].datum, {
          kind: 'birthday',
          datum: birthdays[b].datum,
          huisgenoot: birthdays[b].huisgenoot
        }, !!noActivityUpperLimit);
      }
    }
    if (r04State) {
      var polls = r04State.eetpolls || [];
      for (var p = 0; p < polls.length; p++) {
        if (!polls[p] || !polls[p].datum) continue;
        addEvent(polls[p].datum, {
          kind: 'eetpoll',
          id: polls[p].id,
          raw: polls[p],
          datum: polls[p].datum
        }, !!noActivityUpperLimit);
      }

      var wks = r04State.woonkamer_reserveringen || [];
      for (var w = 0; w < wks.length; w++) {
        if (!wks[w] || !wks[w].datum) continue;
        addEvent(wks[w].datum, {
          kind: 'woonkamer',
          id: wks[w].id,
          raw: wks[w],
          datum: wks[w].datum
        }, !!noActivityUpperLimit);
      }
    }

    // 2. Eigen huistaken (ALLEEN op mobiel, nooit op iPad!)
    if (mode === 'mobiel' && state && state.config) {
      var myId = SD.huistaken && SD.huistaken.getSelectedHuisgenootId
        ? SD.huistaken.getSelectedHuisgenootId()
        : (state.mijn_huisgenoot_id || null);

      if (myId) {
        var taskEnd = endDateStr || SD.roosterEngine.addDays(startDateStr, 60);
        var curMonday = SD.roosterEngine.getTaskWeekMonday(startDateStr);
        var lastMonday = SD.roosterEngine.addDays(SD.roosterEngine.getTaskWeekMonday(taskEnd), 7);
        var guard = 0;
        while (curMonday <= lastMonday && guard < 40) {
          guard++;
          var weekData = SD.roosterEngine.computeWeekAssignments({
            startMonday: state.config.start_maandag,
            orderIds: state.config.huisgenoot_volgorde || [],
            taken: state.taken || [],
            vasteRuilen: state.vaste_ruilen || [],
            weekRuilen: state.week_ruilen || [],
            overdrachten: state.overdrachten || [],
            weekMonday: curMonday
          });

          var myTasks = (weekData.byPersonTasks && weekData.byPersonTasks[myId]) || [];
          for (var t = 0; t < myTasks.length; t++) {
            var taak = myTasks[t].taak;
            if (!taak || taak.is_vrij) continue;
            var uitvoerdagen = Array.isArray(taak.uitvoerdagen) && taak.uitvoerdagen.length
              ? taak.uitvoerdagen
              : (taak.is_vuilnis ? [1, 5] : [1]);
            var dates = SD.roosterEngine.getTaskDatesForWeek(curMonday, uitvoerdagen);
            for (var d = 0; d < dates.length; d++) {
              var isFridayVuilnis = taak.is_vuilnis && dates[d].weekday === 5;
              addEvent(dates[d].dateStr, {
                kind: 'task',
                slug: taak.slug,
                datum: dates[d].dateStr,
                titel: isFridayVuilnis ? 'Vuilnis wegbrengen' : ('Huistaak: ' + taak.naam),
                tijd: isFridayVuilnis ? 'Vrijdag · extra ronde' : 'Huistaak',
                locatie: 'Huize Simba',
                omschrijving: Array.isArray(taak.beschrijving) && taak.beschrijving.length
                  ? taak.beschrijving.slice(0, 2).join(' · ')
                  : ''
              }, false);
            }
          }
          curMonday = SD.roosterEngine.addDays(curMonday, 7);
        }
      }
    }

    return byDate;
  }

  function renderActivityDetails(act, state, mode) {
    var huisgenoten = (state && state.huisgenoten) || [];
    var hgMap = {};
    var activeIds = [];
    for (var i = 0; i < huisgenoten.length; i++) {
      hgMap[huisgenoten[i].id] = huisgenoten[i].naam;
      activeIds.push(huisgenoten[i].id);
    }

    var genIds = (Array.isArray(act.genodigden) && act.genodigden.length > 0)
      ? act.genodigden
      : activeIds;

    var isAll = act.voor_iedereen !== false && genIds.length >= activeIds.length;
    var voorText = isAll
      ? 'Iedereen'
      : genIds.map(function (id) { return hgMap[id] || '?'; }).join(', ');

    var antwoorden = Array.isArray(act.aanwezigheid) ? act.aanwezigheid : [];
    var ansMap = {};
    for (var j = 0; j < antwoorden.length; j++) {
      ansMap[antwoorden[j].huisgenoot_id] = antwoorden[j].status;
    }

    var jaNamen = [];
    var neeNamen = [];
    var openNamen = [];
    for (var g = 0; g < genIds.length; g++) {
      var gid = genIds[g];
      var naam = hgMap[gid] || '?';
      if (ansMap[gid] === 'ja') jaNamen.push(naam);
      else if (ansMap[gid] === 'nee') neeNamen.push(naam);
      else openNamen.push(naam);
    }

    var myId = mode === 'mobiel' && SD.huistaken && SD.huistaken.getSelectedHuisgenootId
      ? SD.huistaken.getSelectedHuisgenootId()
      : null;
    var isInvited = myId && SD.r01Logic && SD.r01Logic.isInvitedToActivity(act, myId);
    var started = SD.r01Logic ? SD.r01Logic.isActivityStarted(act) : false;
    var myStatus = myId ? (ansMap[myId] || null) : null;

    var myControlsHtml = '';
    if (mode === 'mobiel' && isInvited && !started) {
      myControlsHtml =
        '<div class="r01-rsvp-row">' +
          '<button type="button" class="r01-rsvp-btn is-ja' + (myStatus === 'ja' ? ' is-selected' : '') + '" data-agenda-rsvp="' + SD.utils.escapeHtml(act.id) + '" data-rsvp-status="ja">Ja, ik ben erbij</button>' +
          '<button type="button" class="r01-rsvp-btn is-nee' + (myStatus === 'nee' ? ' is-selected' : '') + '" data-agenda-rsvp="' + SD.utils.escapeHtml(act.id) + '" data-rsvp-status="nee">Nee</button>' +
        '</div>';
    } else if (mode === 'mobiel' && isInvited && myStatus) {
      myControlsHtml =
        '<div style="margin-top:6px;font-size:12px;color:var(--text-secondary);">Jouw antwoord: <strong>' + (myStatus === 'ja' ? 'Ja' : 'Nee') + '</strong></div>';
    }

    var auth = SD.settings ? SD.settings.getAuthState() : {};
    var isAdmin = !!auth.isAdmin;
    var myAuthId = auth.huisgenootId || (SD.huistaken && SD.huistaken.getSelectedHuisgenootId ? SD.huistaken.getSelectedHuisgenootId() : null);
    var canManage = SD.r01Logic && SD.r01Logic.canEditOrDeleteActivity
      ? SD.r01Logic.canEditOrDeleteActivity(act, { huisgenootId: myAuthId, isAdmin: isAdmin, mode: mode })
      : false;
    var makerNaam = act.gemaakt_door_id ? (hgMap[act.gemaakt_door_id] || null) : null;

    var manageHtml = '';
    if (canManage) {
      manageHtml =
        '<div class="r02-act-manage-row">' +
          '<button type="button" class="btn btn-sm" data-agenda-edit-act="' + SD.utils.escapeHtml(act.id) + '">Bewerken</button>' +
          '<button type="button" class="btn btn-sm btn-danger" data-agenda-ask-del="' + SD.utils.escapeHtml(act.id) + '">Verwijderen</button>' +
        '</div>' +
        '<div class="r02-inline-confirm hidden" data-agenda-del-confirm="' + SD.utils.escapeHtml(act.id) + '">' +
          '<span>Activiteit verwijderen?</span>' +
          '<div style="display:flex;gap:6px;">' +
            '<button type="button" class="btn btn-sm btn-danger" data-agenda-confirm-del="' + SD.utils.escapeHtml(act.id) + '">Ja, verwijderen</button>' +
            '<button type="button" class="btn btn-sm" data-agenda-cancel-del="' + SD.utils.escapeHtml(act.id) + '">Annuleren</button>' +
          '</div>' +
        '</div>';
    }

    var detailsHtml =
      '<div class="r01-act-meta">' +
        '<span class="r01-act-voor">Voor: ' + SD.utils.escapeHtml(voorText) + (makerNaam ? ' · Door ' + SD.utils.escapeHtml(makerNaam) : '') + '</span>' +
        '<div class="r01-act-counts">' +
          '<span class="r01-pill-ja">Ja (' + jaNamen.length + ')</span>' +
          '<span class="r01-pill-nee">Nee (' + neeNamen.length + ')</span>' +
          '<span class="r01-pill-open">Nog niet (' + openNamen.length + ')</span>' +
        '</div>' +
      '</div>' +
      '<details class="r01-act-who-details">' +
        '<summary>Wie komt er? (' + jaNamen.length + ' ja · ' + neeNamen.length + ' nee)</summary>' +
        '<div class="r01-act-who-list">' +
          '<div><strong>Ja:</strong> ' + SD.utils.escapeHtml(jaNamen.length ? jaNamen.join(', ') : 'nog niemand') + '</div>' +
          '<div><strong>Nee:</strong> ' + SD.utils.escapeHtml(neeNamen.length ? neeNamen.join(', ') : 'niemand') + '</div>' +
          '<div><strong>Nog niet gereageerd:</strong> ' + SD.utils.escapeHtml(openNamen.length ? openNamen.join(', ') : 'iedereen heeft gereageerd') + '</div>' +
        '</div>' +
      '</details>' +
      myControlsHtml +
      manageHtml;

    return detailsHtml;
  }

  function renderEventItem(ev, state, mode) {
    if (ev.kind === 'birthday' && SD.r04 && SD.r04.renderBirthdayAgendaItem) {
      return SD.r04.renderBirthdayAgendaItem(ev);
    }
    if (ev.kind === 'eetpoll' && SD.r04 && SD.r04.renderEetpollAgendaItem) {
      return SD.r04.renderEetpollAgendaItem(ev, mode);
    }
    if (ev.kind === 'woonkamer' && SD.r04 && SD.r04.renderWoonkamerAgendaItem) {
      return SD.r04.renderWoonkamerAgendaItem(ev, mode);
    }
    var isTask = ev.kind === 'task';
    return (
      '<div class="agenda-event-item"' + (isTask && ev.slug ? ' data-agenda-task="' + SD.utils.escapeHtml(ev.slug) + '" style="cursor:pointer;"' : '') + '>' +
        '<span class="agenda-event-bar ' + (isTask ? 'is-task' : 'is-activity') + '"></span>' +
        '<div style="flex:1;min-width:0;">' +
          '<div style="display:flex;align-items:baseline;justify-content:space-between;gap:8px;">' +
            '<strong style="font-size:15px;color:var(--text-primary);">' + SD.utils.escapeHtml(ev.titel) + '</strong>' +
            '<span style="font-size:12px;color:var(--text-secondary);white-space:nowrap;">' + SD.utils.escapeHtml(ev.tijd) + '</span>' +
          '</div>' +
          (ev.locatie && !isTask ? '<div style="font-size:12px;color:var(--text-secondary);margin-top:2px;">Locatie: ' + SD.utils.escapeHtml(ev.locatie) + '</div>' : '') +
          (ev.omschrijving ? '<div style="font-size:13px;color:var(--text-secondary);margin-top:3px;">' + SD.utils.escapeHtml(ev.omschrijving) + '</div>' : '') +
          (!isTask && ev.raw ? renderActivityDetails(ev.raw, state, mode) : '') +
        '</div>' +
      '</div>'
    );
  }

  function renderAgendaPage(container, options) {
    if (!container) return;
    var mode = (options && options.mode) || 'mobiel';
    var state = SD.huistaken && SD.huistaken.getState ? SD.huistaken.getState() : null;
    if (!state) {
      container.innerHTML = '<div class="loading-box">Agenda ophalen…</div>';
      if (SD.huistaken && SD.huistaken.loadState) {
        SD.huistaken.loadState(null).then(function () {
          renderAgendaPage(container, options);
        });
      }
      return;
    }

    var todayStr = ensureInitDate();
    var openPrikkersCount = ((state && state.prikkers) || []).filter(function (p) { return p.status === 'open'; }).length;

    var segHtml = (SD.ui && SD.ui.renderSegmentedBar)
      ? SD.ui.renderSegmentedBar({
          ariaLabel: 'Agendaweergave',
          attrName: 'data-agenda-view',
          activeId: viewStyle,
          items: [
            { id: 'maand', label: 'Maand' },
            { id: 'lijst', label: 'Lijst' },
            { id: 'prikker', label: 'Datumprikker', count: openPrikkersCount }
          ]
        })
      : '';

    if (viewStyle === 'prikker') {
      container.innerHTML =
        '<div class="agenda-shell">' +
          segHtml +
          '<div id="datumprikker-slot"></div>' +
        '</div>';
      bindAgendaEvents(container, options);
      if (SD.datumprikker && SD.datumprikker.render) {
        SD.datumprikker.render(container.querySelector('#datumprikker-slot'), {
          mode: mode,
          state: state,
          onRefresh: function () {
            if (SD.huistaken && SD.huistaken.loadState) {
              SD.huistaken.loadState(null).then(function () {
                renderAgendaPage(container, options);
              });
            }
          }
        });
      }
      return;
    }

    var auth = SD.settings ? SD.settings.getAuthState() : {};
    var canAddActivity = (mode === 'ipad') || !!(auth.huisgenootId || auth.isAdmin);
    var addBarHtml = canAddActivity
      ? '<div class="r02-agenda-action-bar">' +
          '<button type="button" class="btn btn-primary btn-sm" id="btn-agenda-add-menu">+ Toevoegen</button>' +
        '</div>'
      : '';

    var subInfo = mode === 'ipad'
      ? '<p class="form-help" style="margin:0 0 10px 0;">Activiteiten, woonkamerreserveringen, samen eten en verjaardagen (huistaken staan onder <strong>Huistaken</strong>).</p>' + addBarHtml
      : '<p class="form-help" style="margin:0 0 10px 0;">Eigen huistaken, huisactiviteiten, woonkamer, samen eten en verjaardagen.</p>' + addBarHtml;

    if (viewStyle === 'lijst') {
      // Eis C1: geen bovengrens voor huisactiviteiten; huistaken komende 60 dagen
      var taskEnd = SD.roosterEngine.addDays(todayStr, 60);
      var listMap = buildEventsMap(state, mode, todayStr, taskEnd, true);
      var dates = Object.keys(listMap).sort();

      var listHtml = '';
      if (!dates.length) {
        listHtml = '<div class="section-card" style="color:var(--text-secondary);">Geen komende ' + (mode === 'ipad' ? 'huisactiviteiten' : 'huisactiviteiten of huistaken') + '.</div>';
      } else {
        for (var dIdx = 0; dIdx < dates.length; dIdx++) {
          var ds = dates[dIdx];
          var items = listMap[ds] || [];
          listHtml +=
            '<div style="margin-bottom:14px;">' +
              '<div style="font-size:12px;font-weight:700;text-transform:uppercase;letter-spacing:0.05em;color:' + (ds === todayStr ? 'var(--accent)' : 'var(--text-muted)') + ';margin-bottom:6px;">' +
                SD.utils.escapeHtml(formatFullDutchDate(ds)) + (ds === todayStr ? ' · Vandaag' : '') +
              '</div>' +
              items.map(function (ev) { return renderEventItem(ev, state, mode); }).join('') +
            '</div>';
        }
      }

      container.innerHTML =
        '<div class="agenda-shell">' +
          segHtml +
          subInfo +
          listHtml +
        '</div>';

      bindAgendaEvents(container, options);
      return;
    }

    // Maandweergave (Apple Agenda-stijl)
    var firstOfMonth = viewYear + '-' + pad2(viewMonth) + '-01';
    var firstWd = SD.roosterEngine.getWeekdayUTC(firstOfMonth);
    var leadingDays = firstWd === 0 ? 6 : (firstWd - 1);
    var gridStart = SD.roosterEngine.addDays(firstOfMonth, -leadingDays);
    var gridEnd = SD.roosterEngine.addDays(gridStart, 41);

    var eventsMap = buildEventsMap(state, mode, gridStart, gridEnd, false);
    var monthName = SD.utils.DUTCH_MONTHS[viewMonth - 1] || '';

    var cellsHtml = '';
    for (var c = 0; c < 42; c++) {
      var cellDate = SD.roosterEngine.addDays(gridStart, c);
      var cellParts = cellDate.split('-');
      var cellMonth = parseInt(cellParts[1], 10);
      var cellDay = parseInt(cellParts[2], 10);
      var isOtherMonth = cellMonth !== viewMonth;
      var isToday = cellDate === todayStr;
      var isSelected = cellDate === selectedDateStr;
      var dayEvents = eventsMap[cellDate] || [];

      var hasTask = false;
      var hasActivity = false;
      var hasBirthday = false;
      var hasEetpoll = false;
      var hasWoonkamer = false;
      for (var e = 0; e < dayEvents.length; e++) {
        var k = dayEvents[e].kind;
        if (k === 'task') hasTask = true;
        else if (k === 'birthday') hasBirthday = true;
        else if (k === 'eetpoll') hasEetpoll = true;
        else if (k === 'woonkamer') hasWoonkamer = true;
        else hasActivity = true;
      }

      cellsHtml +=
        '<button type="button" class="agenda-day-cell' +
          (isOtherMonth ? ' is-other-month' : '') +
          (isToday ? ' is-today' : '') +
          (isSelected ? ' is-selected' : '') +
          '" data-agenda-date="' + cellDate + '">' +
          '<span class="agenda-day-num tabular">' + cellDay + '</span>' +
          '<span class="agenda-dots">' +
            (hasTask ? '<span class="agenda-dot dot-task"></span>' : '') +
            (hasActivity ? '<span class="agenda-dot dot-activity"></span>' : '') +
            (hasWoonkamer ? '<span class="agenda-dot dot-woonkamer"></span>' : '') +
            (hasEetpoll ? '<span class="agenda-dot dot-eetpoll"></span>' : '') +
            (hasBirthday ? '<span class="agenda-dot dot-birthday"></span>' : '') +
          '</span>' +
        '</button>';
    }

    var selectedEvents = eventsMap[selectedDateStr] || [];
    var dayListHtml = selectedEvents.length
      ? selectedEvents.map(function (ev) { return renderEventItem(ev, state, mode); }).join('')
      : '<div class="admin-card" style="color:var(--text-secondary);margin-bottom:0;">Geen ' + (mode === 'ipad' ? 'huisactiviteiten' : 'items') + ' op deze dag.</div>';

    container.innerHTML =
      '<div class="agenda-shell">' +
        segHtml +
        subInfo +
        '<div class="agenda-header">' +
          '<h1 class="agenda-month-title">' + SD.utils.escapeHtml(monthName + ' ' + viewYear) + '</h1>' +
          '<div style="display:flex;gap:6px;align-items:center;">' +
            '<button type="button" class="btn btn-sm" id="agenda-prev-month" aria-label="Vorige maand">' + SD.utils.ICONS.chevronLeft + '</button>' +
            '<button type="button" class="btn btn-sm" id="agenda-today-btn">Vandaag</button>' +
            '<button type="button" class="btn btn-sm" id="agenda-next-month" aria-label="Volgende maand">' + SD.utils.ICONS.chevronRight + '</button>' +
          '</div>' +
        '</div>' +
        '<div class="agenda-cal-card">' +
          '<div class="agenda-weekdays">' +
            WEEKDAY_LABELS.map(function (l) { return '<span>' + l + '</span>'; }).join('') +
          '</div>' +
          '<div class="agenda-days-grid">' + cellsHtml + '</div>' +
        '</div>' +
        '<section class="section-card">' +
          '<h2 class="section-card-title" style="margin-bottom:10px;">' + SD.utils.escapeHtml(formatFullDutchDate(selectedDateStr)) + '</h2>' +
          dayListHtml +
        '</section>' +
      '</div>';

    bindAgendaEvents(container, options);
  }

  function bindAgendaEvents(container, options) {
    if (SD.ui && SD.ui.bindSegmentedBar) {
      SD.ui.bindSegmentedBar(container, 'data-agenda-view', function (next) {
        viewStyle = next;
        renderAgendaPage(container, options);
      });
    }

    var prevBtn = container.querySelector('#agenda-prev-month');
    if (prevBtn) {
      prevBtn.addEventListener('click', function () {
        viewMonth--;
        if (viewMonth < 1) { viewMonth = 12; viewYear--; }
        renderAgendaPage(container, options);
      });
    }

    var nextBtn = container.querySelector('#agenda-next-month');
    if (nextBtn) {
      nextBtn.addEventListener('click', function () {
        viewMonth++;
        if (viewMonth > 12) { viewMonth = 1; viewYear++; }
        renderAgendaPage(container, options);
      });
    }

    var todayBtn = container.querySelector('#agenda-today-btn');
    if (todayBtn) {
      todayBtn.addEventListener('click', function () {
        var today = SD.roosterEngine.getAmsterdamDateParts();
        viewYear = today.year;
        viewMonth = today.month;
        selectedDateStr = today.dateStr;
        renderAgendaPage(container, options);
      });
    }

    container.querySelectorAll('[data-agenda-date]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        selectedDateStr = btn.getAttribute('data-agenda-date');
        var p = selectedDateStr.split('-');
        viewYear = parseInt(p[0], 10);
        viewMonth = parseInt(p[1], 10);
        renderAgendaPage(container, options);
      });
    });

    container.querySelectorAll('[data-agenda-task]').forEach(function (el) {
      el.addEventListener('click', function () {
        var slug = el.getAttribute('data-agenda-task');
        if (SD.huistaken && SD.huistaken.openTaskDescriptionModal) {
          SD.huistaken.openTaskDescriptionModal(slug);
        }
      });
    });

    container.querySelectorAll('[data-agenda-rsvp]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var actId = btn.getAttribute('data-agenda-rsvp');
        var status = btn.getAttribute('data-rsvp-status');
        if (!SD.app.isOnline()) {
          SD.utils.showToast('Geen internetverbinding. Probeer het later opnieuw.', 'error');
          return;
        }
        btn.disabled = true;
        SD.api
          .setActiviteitAanwezigheid(actId, status)
          .then(function () {
            SD.utils.showToast(status === 'ja' ? 'Opgeslagen: je bent erbij!' : 'Opgeslagen: je bent er niet bij.', 'success');
            if (SD.huistaken && SD.huistaken.loadState) {
              return SD.huistaken.loadState(null);
            }
          })
          .then(function () {
            renderAgendaPage(container, options);
          })
          .catch(function (err) {
            btn.disabled = false;
            SD.utils.showToast(err.message || 'Aanwezigheid opslaan mislukt.', 'error');
          });
      });
    });

    var addMenuBtn = container.querySelector('#btn-agenda-add-menu');
    if (addMenuBtn) {
      addMenuBtn.addEventListener('click', function () {
        var mode = (options && options.mode) || 'mobiel';
        var onRefresh = function () {
          if (SD.huistaken && SD.huistaken.loadState) {
            SD.huistaken.loadState(null).then(function () {
              renderAgendaPage(container, options);
            });
          } else {
            renderAgendaPage(container, options);
          }
        };
        openAgendaAddChoiceModal(mode, onRefresh);
      });
    }

    if (SD.r04 && SD.r04.bindAgendaR04Events) {
      SD.r04.bindAgendaR04Events(container, (options && options.mode) || 'mobiel', function () {
        renderAgendaPage(container, options);
      });
    }

    container.querySelectorAll('[data-agenda-edit-act]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var actId = btn.getAttribute('data-agenda-edit-act');
        var state = SD.huistaken && SD.huistaken.getState ? SD.huistaken.getState() : null;
        var act = ((state && state.activiteiten) || []).find(function (a) { return a.id === actId; });
        if (!act) return;
        openAddOrEditActivityFlow(state, (options && options.mode) || 'mobiel', act, function () {
          if (SD.huistaken && SD.huistaken.loadState) {
            SD.huistaken.loadState(null).then(function () {
              renderAgendaPage(container, options);
            });
          } else {
            renderAgendaPage(container, options);
          }
        });
      });
    });

    container.querySelectorAll('[data-agenda-ask-del]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var id = btn.getAttribute('data-agenda-ask-del');
        var box = container.querySelector('[data-agenda-del-confirm="' + id + '"]');
        if (box) box.classList.remove('hidden');
      });
    });

    container.querySelectorAll('[data-agenda-cancel-del]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var id = btn.getAttribute('data-agenda-cancel-del');
        var box = container.querySelector('[data-agenda-del-confirm="' + id + '"]');
        if (box) box.classList.add('hidden');
      });
    });

    container.querySelectorAll('[data-agenda-confirm-del]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var id = btn.getAttribute('data-agenda-confirm-del');
        if (!SD.app.isOnline()) {
          SD.utils.showToast('Geen wifi — activiteit kon niet worden verwijderd.', 'error');
          return;
        }
        btn.disabled = true;
        SD.api
          .deleteActiviteit(id)
          .then(function () {
            SD.utils.showToast('Huisactiviteit verwijderd.', 'info');
            if (SD.huistaken && SD.huistaken.loadState) {
              return SD.huistaken.loadState(null);
            }
          })
          .then(function () {
            renderAgendaPage(container, options);
          })
          .catch(function (err) {
            btn.disabled = false;
            SD.utils.showToast(err.message || 'Verwijderen mislukt.', 'error');
          });
      });
    });
  }

  function renderPersonTilesPicker(huisgenoten, title, subtitle, onPick) {
    var tiles = (huisgenoten || []).filter(function (h) { return h.actief !== false; }).map(function (h) {
      var col = SD.utils.safeTileColor(h.kleur);
      return (
        '<button type="button" class="r02-who-tile" data-pick-who="' + SD.utils.escapeHtml(h.id) + '">' +
          '<span class="turf-tile-stripe" style="background-color:' + SD.utils.escapeHtml(col) + ';"></span>' +
          '<span class="r02-who-tile-name">' + SD.utils.escapeHtml(h.naam) + '</span>' +
        '</button>'
      );
    }).join('');

    var html =
      '<div class="modal-header">' +
        '<h2 class="modal-title">' + SD.utils.escapeHtml(title) + '</h2>' +
        '<button type="button" class="modal-close" id="who-picker-close">Sluiten</button>' +
      '</div>' +
      '<div class="modal-body">' +
        (subtitle ? '<p class="form-help" style="margin:0 0 12px 0;">' + SD.utils.escapeHtml(subtitle) + '</p>' : '') +
        '<div class="r02-who-grid">' + tiles + '</div>' +
      '</div>';

    SD.app.openModal(html, '');
    document.getElementById('who-picker-close').addEventListener('click', SD.app.closeModal);
    document.querySelectorAll('[data-pick-who]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var id = btn.getAttribute('data-pick-who');
        var hg = (huisgenoten || []).find(function (h) { return h.id === id; });
        if (hg && onPick) onPick(hg);
      });
    });
  }

  function openAgendaAddChoiceModal(mode, onRefresh) {
    var html =
      '<div class="modal-header">' +
        '<h2 class="modal-title">Toevoegen aan agenda</h2>' +
        '<button type="button" class="modal-close" id="r04-add-choice-close">Sluiten</button>' +
      '</div>' +
      '<div class="modal-body">' +
        '<div class="r04-add-choice-list">' +
          '<button type="button" class="r04-add-choice-btn" id="r04-choice-activiteit">' +
            '<strong>Activiteit</strong>' +
            '<span>Huisavond, feestje of uitje met aanwezigheidslijst</span>' +
          '</button>' +
          '<button type="button" class="r04-add-choice-btn" id="r04-choice-woonkamer">' +
            '<strong>Woonkamer reserveren</strong>' +
            '<span>Reserveer de woonkamer voor een bepaalde tijd</span>' +
          '</button>' +
          '<button type="button" class="r04-add-choice-btn" id="r04-choice-eten">' +
            '<strong>Samen eten</strong>' +
            '<span>Stuur een eetpoll (Ja / Misschien / Nee)</span>' +
          '</button>' +
        '</div>' +
      '</div>';

    SD.app.openModal(html, 'modal-narrow');
    document.getElementById('r04-add-choice-close').addEventListener('click', SD.app.closeModal);

    document.getElementById('r04-choice-activiteit').addEventListener('click', function () {
      var state = SD.huistaken && SD.huistaken.getState ? SD.huistaken.getState() : null;
      openAddOrEditActivityFlow(state, mode, null, onRefresh);
    });
    document.getElementById('r04-choice-woonkamer').addEventListener('click', function () {
      if (SD.r04 && SD.r04.openWoonkamerFormFlow) {
        SD.r04.openWoonkamerFormFlow(mode, null, selectedDateStr, onRefresh);
      }
    });
    document.getElementById('r04-choice-eten').addEventListener('click', function () {
      if (SD.r04 && SD.r04.openEetpollFormFlow) {
        SD.r04.openEetpollFormFlow(mode, null, selectedDateStr, onRefresh);
      }
    });
  }

  function openAddOrEditActivityFlow(state, mode, editingAct, onDone) {
    var huisgenoten = ((state && state.huisgenoten) || []).filter(function (h) { return h.actief !== false; });
    if (mode === 'ipad' && !editingAct) {
      renderPersonTilesPicker(
        huisgenoten,
        'Wie ben je?',
        'Tik op je naam om een activiteit aan de agenda toe te voegen.',
        function (maker) {
          openActivityFormModal(state, mode, null, maker, onDone);
        }
      );
      return;
    }
    openActivityFormModal(state, mode, editingAct, null, onDone);
  }

  function openActivityFormModal(state, mode, editing, ipadMaker, onDone) {
    var actieveHgs = ((state && state.huisgenoten) || []).filter(function (h) { return h.actief !== false; });
    var todayStr = SD.roosterEngine ? SD.roosterEngine.getAmsterdamDateParts().dateStr : '';
    var defaultDate = editing ? editing.datum : (selectedDateStr || todayStr);

    var editingVoorIedereen = !editing || editing.voor_iedereen !== false;
    var editingGenSet = {};
    if (editing && Array.isArray(editing.genodigden) && editing.genodigden.length > 0) {
      editing.genodigden.forEach(function (gid) { editingGenSet[gid] = true; });
    } else {
      actieveHgs.forEach(function (h) { editingGenSet[h.id] = true; });
    }

    var genChipsHtml = actieveHgs.map(function (h) {
      var checked = editingVoorIedereen || !!editingGenSet[h.id];
      return (
        '<label class="r01-check-chip">' +
          '<input type="checkbox" class="mob-act-gen-cb" value="' + SD.utils.escapeHtml(h.id) + '"' + (checked ? ' checked' : '') + '>' +
          '<span>' + SD.utils.escapeHtml(h.naam) + '</span>' +
        '</label>'
      );
    }).join('');

    var html =
      '<div class="modal-header">' +
        '<h2 class="modal-title">' + (editing ? 'Activiteit bewerken' : 'Activiteit toevoegen') + '</h2>' +
        '<button type="button" class="modal-close" id="mob-act-close">Sluiten</button>' +
      '</div>' +
      '<div class="modal-body">' +
        (ipadMaker ? '<p class="form-help" style="margin:0 0 10px 0;">Maker: <strong>' + SD.utils.escapeHtml(ipadMaker.naam) + '</strong></p>' : '') +
        '<div id="mob-act-error"></div>' +
        '<form id="mob-act-form">' +
          '<div class="form-grid">' +
            '<div class="form-field">' +
              '<label class="form-label" for="mob-act-titel">Titel (max 80 tekens)</label>' +
              '<input class="form-input" id="mob-act-titel" type="text" required maxlength="80" value="' + SD.utils.escapeHtml(editing ? editing.titel : '') + '" placeholder="Bijv. Huisavond of Huisetentje">' +
            '</div>' +
            '<div class="form-field">' +
              '<label class="form-label" for="mob-act-datum">Datum</label>' +
              '<input class="form-input" id="mob-act-datum" type="date" required value="' + SD.utils.escapeHtml(defaultDate) + '">' +
            '</div>' +
            '<div class="form-field">' +
              '<label class="form-label" for="mob-act-start">Begintijd (optioneel)</label>' +
              '<input class="form-input" id="mob-act-start" type="time" value="' + SD.utils.escapeHtml(editing && editing.start_tijd ? editing.start_tijd : '') + '">' +
            '</div>' +
            '<div class="form-field">' +
              '<label class="form-label" for="mob-act-eind">Eindtijd (optioneel)</label>' +
              '<input class="form-input" id="mob-act-eind" type="time" value="' + SD.utils.escapeHtml(editing && editing.eind_tijd ? editing.eind_tijd : '') + '">' +
            '</div>' +
            '<div class="form-field">' +
              '<label class="form-label" for="mob-act-locatie">Locatie (optioneel)</label>' +
              '<input class="form-input" id="mob-act-locatie" type="text" maxlength="100" value="' + SD.utils.escapeHtml(editing && editing.locatie ? editing.locatie : '') + '" placeholder="Bijv. Woonkamer">' +
            '</div>' +
            '<div class="form-field" style="justify-content:flex-end;">' +
              '<label style="display:flex;align-items:center;font-size:14px;color:var(--text-secondary);">' +
                '<input type="checkbox" id="mob-act-hele-dag" style="margin-right:8px;width:18px;height:18px;"' + (!editing || editing.hele_dag ? ' checked' : '') + '>' +
                'Hele dag' +
              '</label>' +
            '</div>' +
            '<div class="form-field form-field-full">' +
              '<span class="form-label">Voor wie</span>' +
              '<label class="r01-check-chip is-all" style="margin-bottom:8px;">' +
                '<input type="checkbox" id="mob-act-voor-iedereen"' + (editingVoorIedereen ? ' checked' : '') + '>' +
                '<span><strong>Iedereen</strong> (alle actieve huisgenoten)</span>' +
              '</label>' +
              '<div class="r01-check-grid" id="mob-act-gen-grid">' + genChipsHtml + '</div>' +
            '</div>' +
            '<div class="form-field form-field-full">' +
              '<label class="form-label" for="mob-act-omschrijving">Omschrijving (optioneel)</label>' +
              '<textarea class="form-textarea" id="mob-act-omschrijving" rows="2">' + SD.utils.escapeHtml(editing && editing.omschrijving ? editing.omschrijving : '') + '</textarea>' +
            '</div>' +
          '</div>' +
          '<button type="submit" class="btn btn-primary btn-lg btn-full" id="mob-act-submit" style="margin-top:12px;">' +
            (editing ? 'Wijzigingen opslaan' : 'Activiteit opslaan') +
          '</button>' +
        '</form>' +
      '</div>';

    SD.app.openModal(html, '');
    document.getElementById('mob-act-close').addEventListener('click', SD.app.closeModal);

    var allCb = document.getElementById('mob-act-voor-iedereen');
    var genGrid = document.getElementById('mob-act-gen-grid');
    allCb.addEventListener('change', function () {
      genGrid.querySelectorAll('.mob-act-gen-cb').forEach(function (cb) {
        cb.checked = allCb.checked;
      });
    });
    genGrid.addEventListener('change', function () {
      var cbs = genGrid.querySelectorAll('.mob-act-gen-cb');
      var allChecked = true;
      for (var i = 0; i < cbs.length; i++) {
        if (!cbs[i].checked) { allChecked = false; break; }
      }
      allCb.checked = allChecked;
    });

    document.getElementById('mob-act-form').addEventListener('submit', function (e) {
      e.preventDefault();
      var errBox = document.getElementById('mob-act-error');
      errBox.innerHTML = '';

      if (!SD.app.isOnline()) {
        errBox.innerHTML = '<div class="form-error">Geen wifi — controleer je verbinding en probeer het opnieuw. Niets opgeslagen.</div>';
        return;
      }

      var titel = document.getElementById('mob-act-titel').value.trim();
      var datum = document.getElementById('mob-act-datum').value;
      var startVal = document.getElementById('mob-act-start').value || null;
      var eindVal = document.getElementById('mob-act-eind').value || null;
      var heleDag = document.getElementById('mob-act-hele-dag').checked && !startVal;
      var voorIedereen = allCb.checked;
      var selectedGen = [];
      genGrid.querySelectorAll('.mob-act-gen-cb:checked').forEach(function (cb) {
        selectedGen.push(cb.value);
      });

      if (!titel) {
        errBox.innerHTML = '<div class="form-error">Titel is verplicht.</div>';
        return;
      }
      if (titel.length > 80) {
        errBox.innerHTML = '<div class="form-error">Titel mag maximaal 80 tekens zijn.</div>';
        return;
      }
      if (!datum) {
        errBox.innerHTML = '<div class="form-error">Datum is verplicht.</div>';
        return;
      }
      if (!voorIedereen && selectedGen.length === 0) {
        errBox.innerHTML = '<div class="form-error">Kies minstens één huisgenoot of vink Iedereen aan.</div>';
        return;
      }

      var submitBtn = document.getElementById('mob-act-submit');
      submitBtn.disabled = true;
      submitBtn.textContent = 'Opslaan…';

      var payload = {
        id: editing ? editing.id : null,
        titel: titel,
        datum: datum,
        hele_dag: heleDag,
        start_tijd: heleDag ? null : startVal,
        eind_tijd: heleDag ? null : eindVal,
        locatie: document.getElementById('mob-act-locatie').value.trim() || null,
        omschrijving: document.getElementById('mob-act-omschrijving').value.trim() || null,
        voor_iedereen: voorIedereen,
        genodigden: voorIedereen ? null : selectedGen
      };

      var savePromise = (mode === 'ipad' && ipadMaker && !editing)
        ? SD.api.ipadCreateActiviteit(ipadMaker.id, payload)
        : SD.api.saveActiviteit(payload);

      savePromise
        .then(function (res) {
          var saved = (res && res.activiteit) || res;
          var notifyIds = (res && Array.isArray(res.te_melden_genodigden))
            ? res.te_melden_genodigden
            : (res && res.alle_genodigden) || [];

          if (res && res.is_nieuw && saved && saved.id && notifyIds.length > 0) {
            SD.api.triggerNotificationEvent({
              event: 'activiteit_nieuw',
              activiteit_id: saved.id,
              genodigden: notifyIds
            });
          } else if (res && res.datum_gewijzigd && saved && saved.id && notifyIds.length > 0) {
            SD.api.triggerNotificationEvent({
              event: 'activiteit_datum_gewijzigd',
              activiteit_id: saved.id,
              genodigden: notifyIds
            });
          } else if (res && Array.isArray(res.nieuwe_genodigden) && res.nieuwe_genodigden.length > 0 && saved && saved.id) {
            var newNotify = res.nieuwe_genodigden.filter(function (id) {
              return !saved.gemaakt_door_id || id !== saved.gemaakt_door_id;
            });
            if (newNotify.length > 0) {
              SD.api.triggerNotificationEvent({
                event: 'activiteit_genodigde_toegevoegd',
                activiteit_id: saved.id,
                genodigden: newNotify
              });
            }
          }

          SD.app.closeModal();
          SD.utils.showToast(editing ? 'Activiteit bijgewerkt.' : 'Activiteit toegevoegd aan de agenda!', 'success');
          if (onDone) onDone();
        })
        .catch(function (err) {
          submitBtn.disabled = false;
          submitBtn.textContent = editing ? 'Wijzigingen opslaan' : 'Activiteit opslaan';
          errBox.innerHTML = '<div class="form-error">' + SD.utils.escapeHtml(err.message || 'Opslaan mislukt.') + '</div>';
        });
    });
  }

  SD.agenda = {
    renderAgendaPage: renderAgendaPage,
    setViewStyle: function (style) { viewStyle = style; },
    renderPersonTilesPicker: renderPersonTilesPicker
  };

  global.SD = SD;
})(window);
