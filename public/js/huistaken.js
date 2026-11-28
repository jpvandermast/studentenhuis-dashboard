/* ============================================================================
   Huize Simba — Huistaken, Rooster, Ruilen, Checker & Tablet-afvinken
   Werkt direct zonder accounts ("Wie ben ik?") en koppelt automatisch zodra
   een huisgenoot inlogt met een door de admin ingevuld e-mailadres.
   ============================================================================ */

(function (global) {
  'use strict';

  var SD = global.SD || {};
  var SELECTED_HG_KEY = 'sd_selected_huisgenoot_v1';

  var huistakenState = null;
  var usingFallbackPreview = false;
  var activeRoosterSubtab = 'rooster'; // 'rooster' | 'beschrijvingen'
  var browseWeekMonday = null;
  var tabletInactivityTimer = null;

  // Lokale fallback-seed (exact uit rooster.jpg & huistaken.jpg) voor preview
  // als de SQL-migratie nog niet in Supabase is gedraaid.
  var FALLBACK_TAKEN = [
    { slug: 'keuken-1', naam: 'keuken 1', is_vrij: false, is_checker: false, is_vuilnis: false, volgorde: 0, beschrijving: ['aanrecht', 'fornuis', 'buitenkant keukenkastjes', 'tegels boven aanrecht & fornuis', 'bovenkant afzuigkap', 'filter & buitenkant vaatwasser', 'huiswas: alle handdoeken (keuken, wc\'s, badkamer) vervangen met grote handdoeken', 'wasmachine schoonmaken: buitenkant, rubberen rand, wasmiddelbakje & filter'] },
    { slug: 'keuken-2', naam: 'keuken 2', is_vrij: false, is_checker: false, is_vuilnis: false, volgorde: 1, beschrijving: ['alle oppervlakken: koelkasten, tafels, stoelen en vensterbank', 'verdwaalde afwas', 'magnetron', 'ovens + airfryer', 'tosti-ijzer'] },
    { slug: 'vrij-1', naam: 'VRIJ', is_vrij: true, is_checker: false, is_vuilnis: false, volgorde: 2, beschrijving: [] },
    { slug: 'woonkamer', naam: 'woonkamer', is_vrij: false, is_checker: false, is_vuilnis: false, volgorde: 3, beschrijving: ['woonkamervloer leegmaken', 'woonkamervloer stofzuigen', 'woonkamervloer dweilen', 'stofzuigerbak legen', 'banken stofzuigen/fatsoeneren'] },
    { slug: 'wc', naam: 'WC', is_vrij: false, is_checker: false, is_vuilnis: false, volgorde: 4, beschrijving: ['wc potten schrobben', 'wc-reiniger er in', 'muren/deurklinken afnemen', 'wc-borstelbakjes legen & wc-reiniger er in', 'prullenzakjes vervangen', 'nieuw wc papier', 'alle wastafels', 'alle spiegels met glassex'] },
    { slug: 'vrij-2', naam: 'VRIJ', is_vrij: true, is_checker: false, is_vuilnis: false, volgorde: 5, beschrijving: [] },
    { slug: 'badkamer', naam: 'badkamer', is_vrij: false, is_checker: false, is_vuilnis: false, volgorde: 6, beschrijving: ['douchemuren, vloeren, cabine', 'voegen met voegenborstel', 'Haar uit doucheputje', 'verdwaalde flessen in restbakje', 'evt prullenbak legen'] },
    { slug: 'gangen', naam: 'gangen', is_vrij: false, is_checker: false, is_vuilnis: false, volgorde: 7, beschrijving: ['gangen stofzuigen', 'gangen dweilen', 'vloer badkamer + wc stofzuigen', 'vloer badkamer + wc dweilen', 'verdwaalde zooi opruimen'] },
    { slug: 'vrij-3', naam: 'VRIJ', is_vrij: true, is_checker: false, is_vuilnis: false, volgorde: 8, beschrijving: [] },
    { slug: 'vuilnis', naam: 'vuilnis', is_vrij: false, is_checker: false, is_vuilnis: true, volgorde: 9, beschrijving: ['vuilniszakken op vrijdag', 'alle vuilnis op maandag', 'vuilnistafel schoonmaken'] },
    { slug: 'checker', naam: 'checker', is_vrij: false, is_checker: true, is_vuilnis: false, volgorde: 10, beschrijving: ['bijhouden of iedereen z\'n taak heeft gedaan', 'controleren of de taak goed en volledig is gedaan, niet gedaan = €10 boete in WBW', 'vuilnis vrijdag niet gedaan = €5 boete WBW'] }
  ];

  var BOARD_START_ORDER_NAMES = [
    'Eline', 'Annabel', 'Aimee', 'Josse', 'Laurens', 'Lars',
    'Melchior', 'Jesse', 'Bastiaan', 'Sophie', 'Dagmar'
  ];

  function buildFallbackState(targetWeek) {
    var eff = SD.offline && SD.offline.getEffectiveState ? SD.offline.getEffectiveState() : null;
    var huisgenoten = (eff && eff.huisgenoten && eff.huisgenoten.length)
      ? eff.huisgenoten
      : BOARD_START_ORDER_NAMES.map(function (naam, idx) {
          return { id: 'preview-' + idx, naam: naam, kleur: '#D96B27', volgorde: idx + 1, actief: true };
        });

    var byName = {};
    for (var i = 0; i < huisgenoten.length; i++) {
      byName[huisgenoten[i].naam] = huisgenoten[i].id;
    }

    var orderIds = [];
    for (var j = 0; j < BOARD_START_ORDER_NAMES.length; j++) {
      if (byName[BOARD_START_ORDER_NAMES[j]]) {
        orderIds.push(byName[BOARD_START_ORDER_NAMES[j]]);
      }
    }
    if (orderIds.length !== huisgenoten.length) {
      orderIds = huisgenoten.map(function (h) { return h.id; });
    }

    var nowParts = SD.roosterEngine.getAmsterdamDateParts();
    var currentMonday = SD.roosterEngine.getTaskWeekMonday(nowParts.dateStr);
    var vasteRuilen = [];
    if (byName['Aimee'] && byName['Sophie']) {
      vasteRuilen.push({
        id: 'preview-vaste-1',
        huisgenoot_a_id: byName['Aimee'],
        huisgenoot_b_id: byName['Sophie'],
        vanaf_week: '2026-11-23',
        actief: true
      });
    }

    var weekRuilen = [];
    if (byName['Sophie'] && byName['Lars']) {
      weekRuilen.push({ id: 'p-r1', week_maandag: '2026-11-30', huisgenoot_a_id: byName['Sophie'], huisgenoot_b_id: byName['Lars'], created_at: '2026-11-28T01:00:00Z' });
    }
    if (byName['Aimee'] && byName['Sophie'] && byName['Lars'] && byName['Jesse']) {
      weekRuilen.push({ id: 'p-r2', week_maandag: '2026-12-14', huisgenoot_a_id: byName['Aimee'], huisgenoot_b_id: byName['Sophie'], created_at: '2026-11-28T01:01:00Z' });
      weekRuilen.push({ id: 'p-r3', week_maandag: '2026-12-14', huisgenoot_a_id: byName['Lars'], huisgenoot_b_id: byName['Jesse'], created_at: '2026-11-28T01:02:00Z' });
    }
    if (byName['Annabel'] && byName['Lars']) {
      weekRuilen.push({ id: 'p-r4', week_maandag: '2026-12-21', huisgenoot_a_id: byName['Annabel'], huisgenoot_b_id: byName['Lars'], created_at: '2026-11-28T01:03:00Z' });
      weekRuilen.push({ id: 'p-r5', week_maandag: '2027-01-18', huisgenoot_a_id: byName['Annabel'], huisgenoot_b_id: byName['Lars'], created_at: '2026-11-28T01:04:00Z' });
    }

    return {
      amsterdam_date: nowParts.dateStr,
      huidige_week_maandag: currentMonday,
      week_maandag: targetWeek || currentMonday,
      mijn_huisgenoot_id: null,
      is_admin: false,
      config: {
        start_maandag: '2026-11-16',
        huisgenoot_volgorde: orderIds,
        maandag_uur: '09:00',
        dinsdag_uur: '12:00',
        vrijdag_uur: '09:00',
        meldingen_gepauzeerd: false
      },
      taken: FALLBACK_TAKEN,
      huisgenoten: huisgenoten,
      vaste_ruilen: vasteRuilen,
      week_ruilen: weekRuilen,
      statussen: []
    };
  }

  function getSelectedHuisgenootId() {
    if (SD.settings && SD.settings.getAuthState) {
      var auth = SD.settings.getAuthState();
      if (auth && auth.huisgenootId) return auth.huisgenootId;
    }
    if (huistakenState && huistakenState.mijn_huisgenoot_id) {
      return huistakenState.mijn_huisgenoot_id;
    }
    return null;
  }

  function setSelectedHuisgenootId() {
    updateHeaderLabels();
  }

  function getHuisgenootById(id) {
    var list = (huistakenState && huistakenState.huisgenoten) || [];
    for (var i = 0; i < list.length; i++) {
      if (list[i].id === id) return list[i];
    }
    return null;
  }

  function getStatusMap(state) {
    var map = {};
    var list = (state && state.statussen) || [];
    for (var i = 0; i < list.length; i++) {
      map[list[i].huisgenoot_id] = list[i];
    }
    return map;
  }

  function computeWeek(state, weekMonday) {
    if (!state || !state.config) return null;
    return SD.roosterEngine.computeWeekAssignments({
      startMonday: state.config.start_maandag,
      orderIds: state.config.huisgenoot_volgorde || [],
      taken: state.taken || [],
      vasteRuilen: state.vaste_ruilen || [],
      weekRuilen: state.week_ruilen || [],
      overdrachten: state.overdrachten || [],
      weekMonday: weekMonday || state.week_maandag
    });
  }

  function formatStatusBadge(statusRow, isVrij) {
    if (isVrij) {
      return '<span class="tag tag-muted">Vrij</span>';
    }
    if (!statusRow || statusRow.status === 'open') {
      return '<span class="tag tag-amber">Nog open</span>';
    }
    if (statusRow.status === 'gedaan') {
      return '<span class="tag tag-green">Gedaan</span>';
    }
    if (statusRow.status === 'vrijgesteld') {
      return '<span class="tag tag-muted">Vrijgesteld</span>';
    }
    if (statusRow.status === 'gedaan_door_ander') {
      var door = getHuisgenootById(statusRow.gedaan_door_huisgenoot_id);
      return '<span class="tag tag-green">Gedaan door ' + SD.utils.escapeHtml(door ? door.naam : 'ander') + '</span>';
    }
    return '';
  }

  function updateHeaderLabels() {
    var weekEl = document.getElementById('phone-week-label');
    var idLabel = document.getElementById('phone-identity-label');
    if (weekEl && huistakenState) {
      var wm = huistakenState.huidige_week_maandag;
      weekEl.textContent = 'Taakweek ma ' + SD.roosterEngine.formatShortDutchDate(wm);
    }
    if (idLabel) {
      var me = getHuisgenootById(getSelectedHuisgenootId());
      idLabel.textContent = me ? me.naam : 'Wie ben ik?';
    }
  }

  function loadState(weekMonday) {
    if (!SD.app.isOnline()) {
      if (!huistakenState) {
        huistakenState = buildFallbackState(weekMonday);
      }
      renderCurrentPhoneView();
      return Promise.resolve(huistakenState);
    }

    return SD.api
      .fetchHuistakenState(weekMonday || null)
      .then(function (data) {
        huistakenState = data;
        usingFallbackPreview = false;
        if (!browseWeekMonday) {
          browseWeekMonday = data.huidige_week_maandag;
        }
        updateHeaderLabels();
        renderCurrentPhoneView();
        return data;
      })
      .catch(function (err) {
        // Als migratie nog niet gedraaid is, toon werkende voorbeeldweergave met echte foto-data
        if (!huistakenState || usingFallbackPreview) {
          huistakenState = buildFallbackState(weekMonday);
          usingFallbackPreview = true;
          if (!browseWeekMonday) {
            browseWeekMonday = huistakenState.huidige_week_maandag;
          }
          updateHeaderLabels();
          renderCurrentPhoneView();
        } else if (err && !SD.utils.isNetworkError(err)) {
          SD.utils.showToast(err.message || 'Kon huistaken niet ophalen.', 'error');
        }
        return huistakenState;
      });
  }

  function renderCurrentPhoneView() {
    var mode = SD.settings ? SD.settings.getDeviceMode() : 'mobiel';
    if (mode === 'ipad') {
      if (SD.app && SD.app.getIpadPage && SD.app.getIpadPage() === 'huistaken') {
        var ipadRoot = document.getElementById('ipad-page-root');
        if (ipadRoot) renderIpadHuistakenPage(ipadRoot);
      }
      return;
    }
    if (mode === 'macbook') return;
    var view = SD.app && SD.app.getPhoneView ? SD.app.getPhoneView() : 'huistaken';
    if (view === 'huistaken' || view === 'rooster') {
      renderPhoneView(view);
    } else if (view === 'agenda' && SD.agenda && SD.agenda.renderAgendaPage) {
      SD.agenda.renderAgendaPage(document.getElementById('phone-huistaken-root'), { mode: 'mobiel' });
    }
  }

  function renderPhoneView(view) {
    var root = document.getElementById('phone-huistaken-root');
    if (!root) return;

    if (!huistakenState) {
      root.innerHTML = '<div class="loading-box">Huistaken ophalen…</div>';
      return;
    }

    if (view === 'instellingen') {
      if (SD.settings && SD.settings.renderSettingsPage) {
        SD.settings.renderSettingsPage(root, huistakenState);
      }
      return;
    }

    if (view === 'agenda') {
      if (SD.agenda && SD.agenda.renderAgendaPage) {
        SD.agenda.renderAgendaPage(root, { mode: 'mobiel' });
      }
      return;
    }

    if (view === 'rooster') {
      renderRoosterView(root);
      return;
    }

    renderMijnTaakView(root);
  }

  // --- iPad PAGINA 2: HUISTAKEN OVERZICHT + 2-STAPS AFVINKEN MET VOLLEDIGE BESCHRIJVING ---

  function renderIpadHuistakenPage(root) {
    if (!root) return;
    if (!huistakenState) {
      root.innerHTML = '<div class="loading-box">Huistaken ophalen…</div>';
      loadState(null);
      return;
    }

    var currentMonday = huistakenState.huidige_week_maandag;
    var weekData = computeWeek(huistakenState, currentMonday);
    var statusMap = getStatusMap(huistakenState);
    var list = huistakenState.huisgenoten || [];

    var cardsHtml = '';
    for (var i = 0; i < list.length; i++) {
      var h = list[i];
      var tasks = (weekData && weekData.byPersonTasks && weekData.byPersonTasks[h.id]) || [];
      var isVrij = tasks.length === 0;
      var taskLabel = isVrij
        ? 'Vrij deze week'
        : tasks.map(function (t) { return t.taak.naam; }).join(' + ');
      var st = statusMap[h.id] || null;

      cardsHtml +=
        '<button type="button" class="ipad-task-card' + (isVrij ? ' is-vrij' : '') + '" data-ipad-person="' + SD.utils.escapeHtml(h.id) + '">' +
          '<div style="display:flex;align-items:center;justify-content:space-between;width:100%;gap:8px;">' +
            '<div style="display:flex;align-items:center;">' +
              '<span class="tablet-person-dot" style="background-color:' + SD.utils.escapeHtml(SD.utils.safeTileColor(h.kleur)) + ';"></span>' +
              '<span style="font-family:var(--font-display);font-size:20px;font-weight:700;">' + SD.utils.escapeHtml(h.naam) + '</span>' +
            '</div>' +
            formatStatusBadge(st, isVrij) +
          '</div>' +
          '<div style="font-size:16px;font-weight:700;text-transform:capitalize;color:' + (isVrij ? 'var(--text-muted)' : 'var(--accent)') + ';">' +
            SD.utils.escapeHtml(taskLabel) +
          '</div>' +
          '<div style="font-size:12px;color:var(--text-secondary);">' +
            (isVrij ? 'Geen huistaak deze week' : 'Tik om beschrijving te lezen &amp; af te vinken') +
          '</div>' +
        '</button>';
    }

    root.innerHTML =
      '<div style="max-width:1120px;margin:0 auto;">' +
        '<div style="display:flex;align-items:baseline;justify-content:space-between;flex-wrap:wrap;gap:8px;">' +
          '<div>' +
            '<h1 class="task-title-lg" style="font-size:28px;margin-bottom:4px;">Huistaken deze week</h1>' +
            '<p class="form-help" style="margin:0;">Taakweek ma ' + SD.utils.escapeHtml(SD.roosterEngine.formatShortDutchDate(currentMonday)) +
              ' (' + SD.utils.escapeHtml(SD.roosterEngine.formatWeekRange(currentMonday)) + ') · Tik op je eigen naam om je taak met volledige beschrijving te zien en af te vinken.</p>' +
          '</div>' +
        '</div>' +
        '<div class="ipad-huistaken-grid">' + cardsHtml + '</div>' +
      '</div>';

    root.querySelectorAll('[data-ipad-person]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        renderTabletStep2(btn.getAttribute('data-ipad-person'));
      });
    });
  }

  // --- TAB 1: MIJN TAAK ---

  function renderMijnTaakView(root) {
    var myId = getSelectedHuisgenootId();
    var me = getHuisgenootById(myId);
    var currentMonday = huistakenState.huidige_week_maandag;
    var weekData = computeWeek(huistakenState, currentMonday);
    var statusMap = getStatusMap(huistakenState);

    var noticeHtml = '';
    if (!SD.app.isOnline()) {
      noticeHtml = '<div class="form-error">Je bent offline. Huistaken bekijken kan, maar afvinken en ruilen werken pas weer met internet.</div>';
    } else if (usingFallbackPreview) {
      noticeHtml = '<div class="admin-card" style="border-color:rgba(217,155,38,0.45);font-size:13px;color:var(--text-secondary);">Voorbeeldweergave op basis van het roosterbord. Zodra de database-migratie in Supabase is uitgevoerd worden afvinken en ruilen direct opgeslagen.</div>';
    }

    if (!me) {
      var gridBtns = '';
      var list = huistakenState.huisgenoten || [];
      for (var i = 0; i < list.length; i++) {
        var h = list[i];
        gridBtns +=
          '<button type="button" class="tablet-person-btn" data-pick-me="' + SD.utils.escapeHtml(h.id) + '">' +
            '<span class="tablet-person-dot" style="background-color:' + SD.utils.escapeHtml(SD.utils.safeTileColor(h.kleur)) + ';"></span>' +
            '<span>' + SD.utils.escapeHtml(h.naam) + '</span>' +
          '</button>';
      }
      root.innerHTML =
        noticeHtml +
        '<section class="section-card">' +
          '<p class="task-kicker">Welkom bij Huize Simba</p>' +
          '<h1 class="task-title-lg" style="font-size:26px;">Wie ben jij?</h1>' +
          '<p class="form-help" style="margin:0 0 14px 0;">Kies je naam om direct jouw huistaak van deze week te zien. Later kun je ook inloggen voor pushmeldingen.</p>' +
          '<div class="tablet-person-grid">' + gridBtns + '</div>' +
        '</section>';

      root.querySelectorAll('[data-pick-me]').forEach(function (btn) {
        btn.addEventListener('click', function () {
          setSelectedHuisgenootId(btn.getAttribute('data-pick-me'));
          renderMijnTaakView(root);
        });
      });
      return;
    }

    var myAssign = weekData && weekData.byPerson ? weekData.byPerson[me.id] : null;
    var taak = myAssign ? myAssign.taak : null;
    var statusRow = statusMap[me.id] || null;
    var isDone = statusRow && (statusRow.status === 'gedaan' || statusRow.status === 'gedaan_door_ander');
    var isVrijgesteld = statusRow && statusRow.status === 'vrijgesteld';
    var isVrij = taak ? !!taak.is_vrij : false;
    var canCheckOff = SD.roosterEngine.canCheckOffOnDate(huistakenState.amsterdam_date, currentMonday);
    var isChecker = weekData && weekData.checkerId === me.id;

    // Zoek actieve losse ruil waar ik bij betrokken ben deze week
    var mySwap = null;
    var swaps = (weekData && weekData.activeWeekSwaps) || [];
    for (var s = swaps.length - 1; s >= 0; s--) {
      if (swaps[s].huisgenoot_a_id === me.id || swaps[s].huisgenoot_b_id === me.id) {
        mySwap = swaps[s];
        break;
      }
    }

    var swapInfoHtml = '';
    if (mySwap) {
      var otherId = mySwap.huisgenoot_a_id === me.id ? mySwap.huisgenoot_b_id : mySwap.huisgenoot_a_id;
      var other = getHuisgenootById(otherId);
      swapInfoHtml =
        '<div class="admin-card" style="margin-bottom:14px;display:flex;align-items:center;justify-content:space-between;gap:10px;">' +
          '<div style="font-size:13px;color:var(--text-secondary);">Geruild voor deze week met <strong style="color:var(--text-primary);">' + SD.utils.escapeHtml(other ? other.naam : 'huisgenoot') + '</strong></div>' +
          '<button type="button" class="btn btn-sm" id="btn-undo-my-swap" data-ruil-id="' + SD.utils.escapeHtml(mySwap.id) + '">Ruil terugdraaien</button>' +
        '</div>';
    }

    var checklistHtml = '';
    var lines = (taak && Array.isArray(taak.beschrijving)) ? taak.beschrijving : [];
    if (lines.length) {
      checklistHtml = '<ul class="task-checklist">';
      for (var c = 0; c < lines.length; c++) {
        checklistHtml += '<li>' + SD.utils.escapeHtml(lines[c]) + '</li>';
      }
      checklistHtml += '</ul>';
    }

    var vuilnisNote = (taak && taak.is_vuilnis)
      ? '<div class="admin-card" style="border-color:rgba(217,107,39,0.45);margin-bottom:14px;font-size:13px;color:#F6C39F;"><strong>Let op vrijdag:</strong> breng vrijdag de vuilniszakken nog een extra keer weg.</div>'
      : '';

    var actionButtonsHtml = '';
    if (!isVrij) {
      if (isVrijgesteld) {
        actionButtonsHtml += '<div class="form-success" style="margin-bottom:10px;">Je bent deze week vrijgesteld door de checker.</div>';
      } else if (!canCheckOff && !isDone) {
        actionButtonsHtml +=
          '<button type="button" class="btn btn-lg btn-full" disabled>Afvinken kan vanaf zondag</button>' +
          '<p class="form-help" style="margin:0 0 6px 0;">Je mag je taak vandaag al doen; vanaf zondag kun je hem hier afvinken.</p>';
      } else {
        actionButtonsHtml +=
          '<button type="button" class="btn btn-lg btn-full ' + (isDone ? '' : 'btn-primary') + '" id="btn-toggle-my-task">' +
            (isDone ? 'Afvinken ongedaan maken' : 'Taak afvinken') +
          '</button>';
      }
    }
    actionButtonsHtml +=
      '<button type="button" class="btn btn-full" id="btn-open-swap">Taak ruilen voor deze week</button>';

    // Checker-kaart voor checker of admin
    var checkerCardHtml = '';
    if (isChecker || huistakenState.is_admin) {
      var totalTasks = 0;
      var doneTasks = 0;
      var assigns = (weekData && weekData.assignments) || [];
      for (var a = 0; a < assigns.length; a++) {
        if (assigns[a].taak.is_vrij) continue;
        totalTasks++;
        var st = statusMap[assigns[a].huisgenoot_id];
        if (st && (st.status === 'gedaan' || st.status === 'vrijgesteld' || st.status === 'gedaan_door_ander')) {
          doneTasks++;
        }
      }
      checkerCardHtml =
        '<section class="section-card" style="border-color:rgba(217,107,39,0.45);">' +
          '<div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:8px;">' +
            '<h2 class="section-card-title" style="margin:0;">Checker-overzicht</h2>' +
            '<span class="tag tag-orange tabular">' + doneTasks + ' / ' + totalTasks + ' klaar</span>' +
          '</div>' +
          '<p class="form-help" style="margin:0 0 12px 0;">Bekijk wie zijn taak al heeft gedaan, stel iemand vrij of geef aan dat iemand anders de taak deed.</p>' +
          '<button type="button" class="btn btn-primary btn-full" id="btn-open-checker">Checker-overzicht openen</button>' +
        '</section>';
    }

    // Volgende week vooruitblik
    var nextMonday = SD.roosterEngine.addDays(currentMonday, 7);
    var nextWeekData = computeWeek(huistakenState, nextMonday);
    var nextAssign = nextWeekData && nextWeekData.byPerson ? nextWeekData.byPerson[me.id] : null;
    var nextTaskName = nextAssign && nextAssign.taak ? (nextAssign.taak.is_vrij ? 'Vrij' : nextAssign.taak.naam) : '—';

    root.innerHTML =
      noticeHtml +
      '<section class="task-hero-card' + (isDone ? ' is-done' : '') + (isVrij ? ' is-vrij' : '') + '">' +
        '<p class="task-kicker">Taak voor ' + SD.utils.escapeHtml(me.naam) + ' · ma ' + SD.utils.escapeHtml(SD.roosterEngine.formatShortDutchDate(currentMonday)) + '</p>' +
        '<h1 class="task-title-lg">' + SD.utils.escapeHtml(isVrij ? 'Deze week vrij' : (taak ? taak.naam : 'Geen taak')) + '</h1>' +
        '<div class="task-meta-row">' +
          '<span>' + SD.utils.escapeHtml(SD.roosterEngine.formatWeekRange(currentMonday)) + '</span>' +
          formatStatusBadge(statusRow, isVrij) +
        '</div>' +
        vuilnisNote +
        (isVrij
          ? '<p style="color:var(--text-secondary);margin:0 0 16px 0;">Je hebt deze week geen huistaak en krijgt geen herinneringen. Wil je toch ruilen met iemand, dan kan dat hieronder.</p>'
          : checklistHtml) +
        swapInfoHtml +
        '<div class="task-actions-stack">' + actionButtonsHtml + '</div>' +
      '</section>' +
      checkerCardHtml +
      '<section class="section-card" style="display:flex;align-items:center;justify-content:space-between;">' +
        '<div>' +
          '<div style="font-size:12px;color:var(--text-muted);text-transform:uppercase;letter-spacing:0.06em;font-weight:700;">Volgende week · ma ' + SD.utils.escapeHtml(SD.roosterEngine.formatShortDutchDate(nextMonday)) + '</div>' +
          '<div style="font-family:var(--font-display);font-size:18px;font-weight:700;text-transform:capitalize;margin-top:2px;">' + SD.utils.escapeHtml(nextTaskName) + '</div>' +
        '</div>' +
        '<button type="button" class="btn btn-sm" id="btn-goto-rooster">Rooster bekijken</button>' +
      '</section>';

    var toggleBtn = document.getElementById('btn-toggle-my-task');
    if (toggleBtn) {
      toggleBtn.addEventListener('click', function () {
        handleToggleTask(currentMonday, me.id, !isDone, 'telefoon', taak ? taak.naam : '', weekData ? weekData.checkerId : null);
      });
    }

    var swapBtn = document.getElementById('btn-open-swap');
    if (swapBtn) {
      swapBtn.addEventListener('click', function () {
        openSwapModal(currentMonday, me.id);
      });
    }

    var undoSwapBtn = document.getElementById('btn-undo-my-swap');
    if (undoSwapBtn) {
      undoSwapBtn.addEventListener('click', function () {
        handleUndoSwap(undoSwapBtn.getAttribute('data-ruil-id'), currentMonday);
      });
    }

    var checkerBtn = document.getElementById('btn-open-checker');
    if (checkerBtn) {
      checkerBtn.addEventListener('click', function () {
        openCheckerModal(currentMonday);
      });
    }

    var gotoRooster = document.getElementById('btn-goto-rooster');
    if (gotoRooster) {
      gotoRooster.addEventListener('click', function () {
        SD.app.setPhoneView('rooster');
      });
    }
  }

  // --- TAB 2: ROOSTER & ALLE BESCHRIJVINGEN ---

  function renderRoosterView(root) {
    var currentMonday = huistakenState.huidige_week_maandag;
    if (!browseWeekMonday) browseWeekMonday = currentMonday;
    var myId = getSelectedHuisgenootId();

    var segHtml =
      '<div class="segmented-bar">' +
        '<button type="button" class="segmented-btn' + (activeRoosterSubtab === 'rooster' ? ' is-active' : '') + '" data-rooster-sub="rooster">Weekrooster</button>' +
        '<button type="button" class="segmented-btn' + (activeRoosterSubtab === 'beschrijvingen' ? ' is-active' : '') + '" data-rooster-sub="beschrijvingen">Alle beschrijvingen</button>' +
      '</div>';

    if (activeRoosterSubtab === 'beschrijvingen') {
      var cardsHtml = '';
      var taken = huistakenState.taken || [];
      for (var t = 0; t < taken.length; t++) {
        var tk = taken[t];
        if (tk.is_vrij) continue;
        var itemsHtml = '';
        var desc = Array.isArray(tk.beschrijving) ? tk.beschrijving : [];
        for (var d = 0; d < desc.length; d++) {
          itemsHtml += '<li>' + SD.utils.escapeHtml(desc[d]) + '</li>';
        }
        cardsHtml +=
          '<section class="section-card">' +
            '<h2 class="section-card-title" style="text-transform:capitalize;">' + SD.utils.escapeHtml(tk.naam) + '</h2>' +
            '<ul class="task-checklist" style="margin-bottom:0;">' + itemsHtml + '</ul>' +
          '</section>';
      }
      root.innerHTML = segHtml + cardsHtml;
      bindRoosterSubtabs(root);
      return;
    }

    var weekData = computeWeek(huistakenState, browseWeekMonday);
    var isCurrent = browseWeekMonday === currentMonday;
    var statusMap = isCurrent ? getStatusMap(huistakenState) : {};

    var rowsHtml = '';
    var assigns = (weekData && weekData.assignments) || [];
    for (var i = 0; i < assigns.length; i++) {
      var a = assigns[i];
      var person = getHuisgenootById(a.huisgenoot_id);
      var isMe = myId && a.huisgenoot_id === myId;
      var st = isCurrent ? statusMap[a.huisgenoot_id] : null;
      rowsHtml +=
        '<div class="rooster-row' + (isMe ? ' is-me' : '') + (a.taak.is_vrij ? ' is-vrij' : '') + '"' +
        (!a.taak.is_vrij ? ' data-open-desc="' + SD.utils.escapeHtml(a.taak.slug) + '" style="cursor:pointer;"' : '') + '>' +
          '<div>' +
            '<div class="rooster-task-name">' + SD.utils.escapeHtml(a.taak.naam) + '</div>' +
            (a.is_geruild ? '<div class="rooster-sub">Geruild</div>' : '') +
          '</div>' +
          '<div style="text-align:right;">' +
            '<div class="rooster-person-name">' + SD.utils.escapeHtml(person ? person.naam : 'Onbekend') + (isMe ? ' (jij)' : '') + '</div>' +
            (isCurrent && !a.taak.is_vrij ? '<div style="margin-top:3px;">' + formatStatusBadge(st, false) + '</div>' : '') +
          '</div>' +
        '</div>';
    }

    var swapsHtml = '';
    var weekSwaps = (weekData && weekData.activeWeekSwaps) || [];
    if (weekSwaps.length > 0) {
      swapsHtml = '<section class="section-card"><h3 class="admin-section-title">Ruilen in deze week</h3>';
      for (var w = 0; w < weekSwaps.length; w++) {
        var sw = weekSwaps[w];
        var pA = getHuisgenootById(sw.huisgenoot_a_id);
        var pB = getHuisgenootById(sw.huisgenoot_b_id);
        swapsHtml +=
          '<div class="admin-list-item">' +
            '<div class="admin-item-title">' + SD.utils.escapeHtml((pA ? pA.naam : '?') + ' \u2194 ' + (pB ? pB.naam : '?')) + '</div>' +
            '<button type="button" class="btn btn-sm" data-undo-swap="' + SD.utils.escapeHtml(sw.id) + '">Ongedaan maken</button>' +
          '</div>';
      }
      swapsHtml += '</section>';
    }

    root.innerHTML =
      segHtml +
      '<div class="week-nav-bar">' +
        '<button type="button" class="btn btn-sm" id="btn-prev-week" aria-label="Vorige week">' + SD.utils.ICONS.chevronLeft + '</button>' +
        '<div class="week-nav-title">' +
          '<strong>Ma ' + SD.utils.escapeHtml(SD.roosterEngine.formatShortDutchDate(browseWeekMonday)) + (isCurrent ? ' (nu)' : '') + '</strong>' +
          '<span>Week ' + (weekData ? weekData.isoWeek : '') + ' · ' + SD.utils.escapeHtml(SD.roosterEngine.formatWeekRange(browseWeekMonday)) + '</span>' +
        '</div>' +
        '<button type="button" class="btn btn-sm" id="btn-next-week" aria-label="Volgende week">' + SD.utils.ICONS.chevronRight + '</button>' +
      '</div>' +
      (!isCurrent ? '<button type="button" class="btn btn-sm btn-full" id="btn-today-week" style="margin-bottom:12px;">Terug naar deze week</button>' : '') +
      '<p class="form-help" style="margin:0 0 10px 0;">Tik op een huistaak om de beschrijving te lezen.</p>' +
      rowsHtml +
      swapsHtml;

    bindRoosterSubtabs(root);

    document.getElementById('btn-prev-week').addEventListener('click', function () {
      browseWeekMonday = SD.roosterEngine.addDays(browseWeekMonday, -7);
      renderRoosterView(root);
    });
    document.getElementById('btn-next-week').addEventListener('click', function () {
      browseWeekMonday = SD.roosterEngine.addDays(browseWeekMonday, 7);
      renderRoosterView(root);
    });
    var todayBtn = document.getElementById('btn-today-week');
    if (todayBtn) {
      todayBtn.addEventListener('click', function () {
        browseWeekMonday = currentMonday;
        renderRoosterView(root);
      });
    }

    root.querySelectorAll('[data-open-desc]').forEach(function (row) {
      row.addEventListener('click', function () {
        openTaskDescriptionModal(row.getAttribute('data-open-desc'));
      });
    });

    root.querySelectorAll('[data-undo-swap]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        handleUndoSwap(btn.getAttribute('data-undo-swap'), browseWeekMonday);
      });
    });
  }

  function bindRoosterSubtabs(root) {
    root.querySelectorAll('[data-rooster-sub]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        activeRoosterSubtab = btn.getAttribute('data-rooster-sub');
        renderRoosterView(root);
      });
    });
  }

  // --- ACTIES: AFVINKEN, RUILEN, BESCHRIJVING ---

  function handleToggleTask(weekMonday, huisgenootId, gedaan, bron, taakNaam, checkerId) {
    if (!SD.app.isOnline()) {
      SD.utils.showToast('Afvinken werkt alleen met internetverbinding.', 'error');
      return Promise.resolve(false);
    }
    if (usingFallbackPreview) {
      SD.utils.showToast('Voer eerst de database-migratie uit in Supabase om af te vinken.', 'error');
      return Promise.resolve(false);
    }

    return SD.api
      .toggleTaakStatus(weekMonday, huisgenootId, gedaan, bron)
      .then(function () {
        SD.utils.showToast(gedaan ? 'Huistaak afgevinkt.' : 'Afvinken ongedaan gemaakt.', 'success');
        if (gedaan) {
          var hg = getHuisgenootById(huisgenootId);
          SD.api.triggerNotificationEvent({
            event: 'afgevinkt',
            week_maandag: weekMonday,
            huisgenoot_id: huisgenootId,
            huisgenoot_naam: hg ? hg.naam : '',
            taak_naam: taakNaam || '',
            checker_id: checkerId || null
          });
        }
        return loadState(huistakenState.huidige_week_maandag).then(function () { return true; });
      })
      .catch(function (err) {
        SD.utils.showToast(err.message || 'Afvinken mislukt.', 'error');
        return false;
      });
  }

  function openTaskDescriptionModal(slug) {
    var taken = (huistakenState && huistakenState.taken) || [];
    var taak = null;
    for (var i = 0; i < taken.length; i++) {
      if (taken[i].slug === slug) { taak = taken[i]; break; }
    }
    if (!taak) return;

    var itemsHtml = '';
    var desc = Array.isArray(taak.beschrijving) ? taak.beschrijving : [];
    for (var j = 0; j < desc.length; j++) {
      itemsHtml += '<li>' + SD.utils.escapeHtml(desc[j]) + '</li>';
    }

    var html =
      '<div class="modal-header">' +
        '<h2 class="modal-title" style="text-transform:capitalize;">' + SD.utils.escapeHtml(taak.naam) + '</h2>' +
        '<button type="button" class="modal-close" id="desc-close-btn">Sluiten</button>' +
      '</div>' +
      '<div class="modal-body">' +
        '<ul class="task-checklist" style="margin-bottom:0;">' + itemsHtml + '</ul>' +
      '</div>';

    SD.app.openModal(html, 'modal-narrow');
    document.getElementById('desc-close-btn').addEventListener('click', SD.app.closeModal);
  }

  function openSwapModal(weekMonday, myId) {
    if (!SD.app.isOnline()) {
      SD.utils.showToast('Ruilen werkt alleen met internetverbinding.', 'error');
      return;
    }
    var weekData = computeWeek(huistakenState, weekMonday);
    var me = getHuisgenootById(myId);
    var myAssign = weekData && weekData.byPerson ? weekData.byPerson[myId] : null;
    var myTaskLabel = myAssign && myAssign.taak ? myAssign.taak.naam : '—';

    var optionsHtml = '';
    var assigns = (weekData && weekData.assignments) || [];
    for (var i = 0; i < assigns.length; i++) {
      var a = assigns[i];
      if (a.huisgenoot_id === myId) continue;
      var other = getHuisgenootById(a.huisgenoot_id);
      if (!other) continue;
      optionsHtml +=
        '<option value="' + SD.utils.escapeHtml(other.id) + '">' +
          SD.utils.escapeHtml(other.naam + ' (' + a.taak.naam + ')') +
        '</option>';
    }

    var html =
      '<div class="modal-header">' +
        '<h2 class="modal-title">Taak ruilen</h2>' +
        '<button type="button" class="modal-close" id="swap-close-btn">Sluiten</button>' +
      '</div>' +
      '<div class="modal-body">' +
        '<p class="form-help" style="margin:0 0 14px 0;">Deze ruil geldt alleen voor taakweek <strong>ma ' + SD.utils.escapeHtml(SD.roosterEngine.formatShortDutchDate(weekMonday)) + '</strong>. Het rooster van volgende weken verandert niet. Beide huisgenoten krijgen een melding.</p>' +
        '<div class="admin-card">' +
          '<div style="font-size:13px;color:var(--text-secondary);">Jouw taak nu (' + SD.utils.escapeHtml(me ? me.naam : '') + ')</div>' +
          '<div style="font-family:var(--font-display);font-size:20px;font-weight:700;text-transform:capitalize;margin-top:2px;">' + SD.utils.escapeHtml(myTaskLabel) + '</div>' +
        '</div>' +
        '<form id="swap-form">' +
          '<div class="form-field">' +
            '<label class="form-label" for="swap-other-select">Met wie wil je ruilen?</label>' +
            '<select class="form-select" id="swap-other-select">' + optionsHtml + '</select>' +
          '</div>' +
          '<button type="submit" class="btn btn-primary btn-full" id="swap-submit-btn">Ruil bevestigen</button>' +
        '</form>' +
      '</div>';

    SD.app.openModal(html, 'modal-narrow');
    document.getElementById('swap-close-btn').addEventListener('click', SD.app.closeModal);

    document.getElementById('swap-form').addEventListener('submit', function (e) {
      e.preventDefault();
      if (usingFallbackPreview) {
        SD.utils.showToast('Voer eerst de database-migratie uit in Supabase om te ruilen.', 'error');
        return;
      }
      var otherId = document.getElementById('swap-other-select').value;
      var other = getHuisgenootById(otherId);
      var btn = document.getElementById('swap-submit-btn');
      btn.disabled = true;
      btn.textContent = 'Ruil opslaan…';

      SD.api
        .createRuil(weekMonday, myId, otherId, myId)
        .then(function () {
          SD.app.closeModal();
          SD.utils.showToast('Taken geruild met ' + (other ? other.naam : 'huisgenoot') + '.', 'success');
          SD.api.triggerNotificationEvent({
            event: 'ruil',
            week_maandag: weekMonday,
            huisgenoot_a_id: myId,
            huisgenoot_b_id: otherId
          });
          return loadState(huistakenState.huidige_week_maandag);
        })
        .catch(function (err) {
          btn.disabled = false;
          btn.textContent = 'Ruil bevestigen';
          SD.utils.showToast(err.message || 'Ruilen mislukt.', 'error');
        });
    });
  }

  function handleUndoSwap(ruilId, weekMonday) {
    if (usingFallbackPreview) return;
    SD.api
      .undoRuil(ruilId)
      .then(function (row) {
        SD.utils.showToast('Ruil ongedaan gemaakt.', 'info');
        if (row) {
          SD.api.triggerNotificationEvent({
            event: 'ruil_ongedaan',
            week_maandag: weekMonday,
            huisgenoot_a_id: row.huisgenoot_a_id,
            huisgenoot_b_id: row.huisgenoot_b_id
          });
        }
        return loadState(huistakenState.huidige_week_maandag);
      })
      .catch(function (err) {
        SD.utils.showToast(err.message || 'Kon ruil niet ongedaan maken.', 'error');
      });
  }

  // --- CHECKER-OVERZICHT ---

  function openCheckerModal(weekMonday) {
    var weekData = computeWeek(huistakenState, weekMonday);
    var statusMap = getStatusMap(huistakenState);
    var assigns = (weekData && weekData.assignments) || [];
    var allHg = huistakenState.huisgenoten || [];

    var rowsHtml = '';
    for (var i = 0; i < assigns.length; i++) {
      var a = assigns[i];
      var person = getHuisgenootById(a.huisgenoot_id);
      if (!person) continue;
      var st = statusMap[person.id] || null;
      var curStatus = st ? st.status : 'open';

      var otherOptions = '';
      for (var j = 0; j < allHg.length; j++) {
        if (allHg[j].id === person.id) continue;
        var sel = st && st.gedaan_door_huisgenoot_id === allHg[j].id ? ' selected' : '';
        otherOptions += '<option value="' + SD.utils.escapeHtml(allHg[j].id) + '"' + sel + '>' + SD.utils.escapeHtml(allHg[j].naam) + '</option>';
      }

      rowsHtml +=
        '<div class="checker-row" data-checker-hg="' + SD.utils.escapeHtml(person.id) + '">' +
          '<div class="checker-row-top">' +
            '<div>' +
              '<div class="admin-item-title">' + SD.utils.escapeHtml(person.naam) + ' · <span style="text-transform:capitalize;color:var(--text-secondary);">' + SD.utils.escapeHtml(a.taak.naam) + '</span></div>' +
            '</div>' +
            '<div>' + formatStatusBadge(st, a.taak.is_vrij) + '</div>' +
          '</div>' +
          (!a.taak.is_vrij
            ? '<div class="checker-actions">' +
                '<button type="button" class="btn btn-sm ' + (curStatus === 'gedaan' ? 'btn-success' : '') + '" data-checker-set="gedaan">Gedaan</button>' +
                '<button type="button" class="btn btn-sm" data-checker-set="open">Open</button>' +
                '<button type="button" class="btn btn-sm" data-checker-set="vrijgesteld">Vrijstellen</button>' +
                '<button type="button" class="btn btn-sm" data-checker-toggle-other="1">Gedaan door ander</button>' +
              '</div>' +
              '<div class="checker-other-box hidden" style="margin-top:10px;display:flex;gap:8px;align-items:center;">' +
                '<select class="form-select" data-checker-other-select="1">' + otherOptions + '</select>' +
                '<button type="button" class="btn btn-sm btn-primary" data-checker-save-other="1" style="white-space:nowrap;">Opslaan</button>' +
              '</div>'
            : '') +
        '</div>';
    }

    var html =
      '<div class="modal-header">' +
        '<div>' +
          '<h2 class="modal-title">Checker-overzicht</h2>' +
          '<div style="font-size:12px;color:var(--text-secondary);margin-top:2px;">Taakweek ma ' + SD.utils.escapeHtml(SD.roosterEngine.formatShortDutchDate(weekMonday)) + '</div>' +
        '</div>' +
        '<button type="button" class="modal-close" id="checker-close-btn">Sluiten</button>' +
      '</div>' +
      '<div class="modal-body" id="checker-modal-body">' +
        '<p class="form-help" style="margin:0 0 12px 0;">Wie vrijgesteld is krijgt dinsdag geen herinnering. Boeteregels: niet gedaan = €10 in WBW, vuilnis vrijdag niet gedaan = €5 in WBW.</p>' +
        rowsHtml +
      '</div>';

    SD.app.openModal(html, 'modal-wide');
    document.getElementById('checker-close-btn').addEventListener('click', SD.app.closeModal);

    var body = document.getElementById('checker-modal-body');
    body.addEventListener('click', function (e) {
      var row = e.target.closest('[data-checker-hg]');
      if (!row) return;
      var hgId = row.getAttribute('data-checker-hg');

      var toggleOther = e.target.closest('[data-checker-toggle-other]');
      if (toggleOther) {
        var box = row.querySelector('.checker-other-box');
        if (box) box.classList.toggle('hidden');
        return;
      }

      var saveOther = e.target.closest('[data-checker-save-other]');
      if (saveOther) {
        if (usingFallbackPreview) {
          SD.utils.showToast('Voer eerst de database-migratie uit in Supabase.', 'error');
          return;
        }
        var select = row.querySelector('[data-checker-other-select]');
        var doorId = select ? select.value : null;
        SD.api
          .checkerUpdateStatus(weekMonday, hgId, 'gedaan_door_ander', doorId, null, huistakenState.is_admin ? 'admin' : 'checker')
          .then(function () {
            SD.utils.showToast('Status bijgewerkt.', 'success');
            return loadState(weekMonday).then(function () { openCheckerModal(weekMonday); });
          })
          .catch(function (err) {
            SD.utils.showToast(err.message || 'Opslaan mislukt.', 'error');
          });
        return;
      }

      var setBtn = e.target.closest('[data-checker-set]');
      if (setBtn) {
        if (usingFallbackPreview) {
          SD.utils.showToast('Voer eerst de database-migratie uit in Supabase.', 'error');
          return;
        }
        var newStatus = setBtn.getAttribute('data-checker-set');
        SD.api
          .checkerUpdateStatus(weekMonday, hgId, newStatus, null, null, huistakenState.is_admin ? 'admin' : 'checker')
          .then(function () {
            SD.utils.showToast('Status bijgewerkt.', 'success');
            return loadState(weekMonday).then(function () { openCheckerModal(weekMonday); });
          })
          .catch(function (err) {
            SD.utils.showToast(err.message || 'Opslaan mislukt.', 'error');
          });
      }
    });
  }

  // --- IDENTITEIT KIEZEN (TELEFOON) ---

  function openIdentityModal() {
    var list = (huistakenState && huistakenState.huisgenoten) || [];
    var currentId = getSelectedHuisgenootId();
    var btnsHtml = '';
    for (var i = 0; i < list.length; i++) {
      var h = list[i];
      var isSel = h.id === currentId;
      btnsHtml +=
        '<button type="button" class="tablet-person-btn" data-select-identity="' + SD.utils.escapeHtml(h.id) + '"' +
        (isSel ? ' style="border-color:var(--accent);background-color:#241B14;"' : '') + '>' +
          '<span class="tablet-person-dot" style="background-color:' + SD.utils.escapeHtml(SD.utils.safeTileColor(h.kleur)) + ';"></span>' +
          '<span>' + SD.utils.escapeHtml(h.naam) + '</span>' +
        '</button>';
    }

    var html =
      '<div class="modal-header">' +
        '<h2 class="modal-title">Wie ben jij?</h2>' +
        '<button type="button" class="modal-close" id="id-close-btn">Sluiten</button>' +
      '</div>' +
      '<div class="modal-body">' +
        '<p class="form-help" style="margin:0 0 12px 0;">Kies je eigen naam op deze telefoon. Je kunt dit altijd weer wisselen.</p>' +
        '<div class="tablet-person-grid">' + btnsHtml + '</div>' +
      '</div>';

    SD.app.openModal(html, '');
    document.getElementById('id-close-btn').addEventListener('click', SD.app.closeModal);
    document.querySelectorAll('[data-select-identity]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        setSelectedHuisgenootId(btn.getAttribute('data-select-identity'));
        SD.app.closeModal();
        renderCurrentPhoneView();
      });
    });
  }

  // --- TABLET-AFVINKEN (2-STAPS MET AUTO-TERUGKEER NA 45 SEC) ---

  function resetTabletTimer() {
    if (tabletInactivityTimer) {
      clearTimeout(tabletInactivityTimer);
      tabletInactivityTimer = null;
    }
    tabletInactivityTimer = setTimeout(function () {
      tabletInactivityTimer = null;
      SD.app.closeModal();
    }, 45000);
  }

  function clearTabletTimer() {
    if (tabletInactivityTimer) {
      clearTimeout(tabletInactivityTimer);
      tabletInactivityTimer = null;
    }
  }

  function openTabletModal() {
    if (!SD.app.isOnline()) {
      SD.utils.showToast('Huistaak afvinken op de tablet werkt alleen met wifi.', 'error');
      return;
    }
    loadState(null).then(function () {
      renderTabletStep1();
    });
  }

  function renderTabletStep1() {
    resetTabletTimer();
    var list = (huistakenState && huistakenState.huisgenoten) || [];
    var currentMonday = huistakenState.huidige_week_maandag;
    var statusMap = getStatusMap(huistakenState);
    var weekData = computeWeek(huistakenState, currentMonday);

    var btnsHtml = '';
    for (var i = 0; i < list.length; i++) {
      var h = list[i];
      var assign = weekData && weekData.byPerson ? weekData.byPerson[h.id] : null;
      var st = statusMap[h.id];
      var isDone = st && (st.status === 'gedaan' || st.status === 'gedaan_door_ander' || st.status === 'vrijgesteld');
      var subLabel = assign && assign.taak ? (assign.taak.is_vrij ? 'Vrij' : assign.taak.naam) : '';
      btnsHtml +=
        '<button type="button" class="tablet-person-btn" data-tablet-person="' + SD.utils.escapeHtml(h.id) + '" style="flex-direction:column;align-items:flex-start;justify-content:center;">' +
          '<div style="display:flex;align-items:center;width:100%;">' +
            '<span class="tablet-person-dot" style="background-color:' + SD.utils.escapeHtml(SD.utils.safeTileColor(h.kleur)) + ';"></span>' +
            '<span>' + SD.utils.escapeHtml(h.naam) + '</span>' +
          '</div>' +
          '<span style="font-family:var(--font-body);font-size:12px;font-weight:600;color:' + (isDone ? '#A7E3BC' : 'var(--text-secondary)') + ';margin-top:4px;text-transform:capitalize;">' +
            SD.utils.escapeHtml(subLabel) + (isDone ? ' · klaar' : '') +
          '</span>' +
        '</button>';
    }

    var html =
      '<div class="modal-header">' +
        '<div>' +
          '<h2 class="modal-title">Huistaak afvinken</h2>' +
          '<div style="font-size:12px;color:var(--text-secondary);margin-top:2px;">Kies eerst wie je bent · sluit vanzelf na 45 sec</div>' +
        '</div>' +
        '<button type="button" class="modal-close" id="tablet-ht-close">Terug naar turflijst</button>' +
      '</div>' +
      '<div class="modal-body">' +
        '<div class="tablet-person-grid">' + btnsHtml + '</div>' +
      '</div>';

    SD.app.openModal(html, 'modal-wide');
    document.getElementById('tablet-ht-close').addEventListener('click', function () {
      clearTabletTimer();
      SD.app.closeModal();
    });
    document.querySelectorAll('[data-tablet-person]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        renderTabletStep2(btn.getAttribute('data-tablet-person'));
      });
    });
  }

  function renderTabletStep2(huisgenootId) {
    resetTabletTimer();
    var person = getHuisgenootById(huisgenootId);
    if (!person) return;

    var currentMonday = huistakenState.huidige_week_maandag;
    var weekData = computeWeek(huistakenState, currentMonday);
    var assign = weekData && weekData.byPerson ? weekData.byPerson[huisgenootId] : null;
    var taak = assign ? assign.taak : null;
    var statusMap = getStatusMap(huistakenState);
    var st = statusMap[huisgenootId];
    var isDone = st && (st.status === 'gedaan' || st.status === 'gedaan_door_ander');
    var isVrij = taak ? !!taak.is_vrij : false;
    var canCheckOff = SD.roosterEngine.canCheckOffOnDate(huistakenState.amsterdam_date, currentMonday);

    var descHtml = '';
    var lines = (taak && Array.isArray(taak.beschrijving)) ? taak.beschrijving : [];
    if (lines.length) {
      descHtml = '<ul class="task-checklist">';
      for (var i = 0; i < lines.length; i++) {
        descHtml += '<li>' + SD.utils.escapeHtml(lines[i]) + '</li>';
      }
      descHtml += '</ul>';
    }

    var actionHtml = '';
    if (isVrij) {
      actionHtml = '<div class="admin-card" style="color:var(--text-secondary);">Je bent deze week vrij en hoeft niets af te vinken.</div>';
    } else if (!canCheckOff && !isDone) {
      actionHtml = '<div class="admin-card" style="color:var(--text-secondary);">Afvinken kan vanaf zondag van deze taakweek.</div>';
    } else {
      actionHtml =
        '<button type="button" class="btn btn-lg btn-full ' + (isDone ? '' : 'btn-primary') + '" id="btn-tablet-confirm">' +
          (isDone
            ? 'Ik ben ' + SD.utils.escapeHtml(person.naam) + ' — afvinken ongedaan maken'
            : 'Ik ben ' + SD.utils.escapeHtml(person.naam) + ' — taak afvinken') +
        '</button>';
    }

    var html =
      '<div class="modal-header">' +
        '<h2 class="modal-title">' + SD.utils.escapeHtml(person.naam) + ' — huistaak</h2>' +
        '<button type="button" class="modal-close" id="tablet-ht-back">Ander kiezen</button>' +
      '</div>' +
      '<div class="modal-body">' +
        '<div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:10px;">' +
          '<h3 class="task-title-lg" style="margin:0;font-size:28px;">' + SD.utils.escapeHtml(isVrij ? 'Deze week vrij' : (taak ? taak.naam : '')) + '</h3>' +
          formatStatusBadge(st, isVrij) +
        '</div>' +
        descHtml +
        actionHtml +
      '</div>';

    SD.app.openModal(html, '');
    document.getElementById('tablet-ht-back').addEventListener('click', function () {
      clearTabletTimer();
      SD.app.closeModal();
    });

    var confirmBtn = document.getElementById('btn-tablet-confirm');
    if (confirmBtn) {
      confirmBtn.addEventListener('click', function () {
        confirmBtn.disabled = true;
        handleToggleTask(currentMonday, person.id, !isDone, 'tablet', taak ? taak.naam : '', weekData ? weekData.checkerId : null)
          .then(function (ok) {
            clearTabletTimer();
            if (ok) {
              SD.app.closeModal();
            } else {
              confirmBtn.disabled = false;
            }
          });
      });
    }
  }

  function init() {
    var idBtn = document.getElementById('btn-phone-identity');
    if (idBtn) {
      idBtn.addEventListener('click', openIdentityModal);
    }
    loadState(null);
  }

  SD.huistaken = {
    loadState: loadState,
    renderPhoneView: renderPhoneView,
    renderIpadHuistakenPage: renderIpadHuistakenPage,
    openTabletModal: openTabletModal,
    openCheckerModal: openCheckerModal,
    openIdentityModal: openIdentityModal,
    computeWeek: computeWeek,
    getState: function () { return huistakenState; },
    getSelectedHuisgenootId: getSelectedHuisgenootId,
    setSelectedHuisgenootId: setSelectedHuisgenootId
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }

  global.SD = SD;
})(window);
