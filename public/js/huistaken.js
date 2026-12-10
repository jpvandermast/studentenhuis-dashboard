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
    var view = SD.app && SD.app.getPhoneView ? SD.app.getPhoneView() : 'vandaag';
    var root = document.getElementById('phone-huistaken-root');
    if (view === 'vandaag' && SD.vandaag && SD.vandaag.render) {
      SD.vandaag.render(root);
    } else if (view === 'taken') {
      var sub = SD.app && SD.app.getPhoneTakenSubtab ? SD.app.getPhoneTakenSubtab() : 'mijn';
      renderTakenPage(root, sub, function (nextSub) {
        if (SD.app && SD.app.setPhoneTakenSubtab) SD.app.setPhoneTakenSubtab(nextSub);
      });
    } else if (view === 'huistaken' || view === 'rooster') {
      renderPhoneView(view);
    } else if (view === 'agenda' && SD.agenda && SD.agenda.renderAgendaPage) {
      SD.agenda.renderAgendaPage(root, { mode: 'mobiel' });
    }
  }

  function renderTakenPage(root, subtab, onSubtabChange) {
    if (!root) return;
    var activeSub = (subtab === 'rooster' || subtab === 'ruilen') ? subtab : 'mijn';

    if (!huistakenState) {
      root.innerHTML = '<div class="loading-box">Huistaken ophalen…</div>';
      return;
    }

    var myId = getSelectedHuisgenootId();
    var currentMonday = huistakenState.huidige_week_maandag;
    var verzoeken = (huistakenState && huistakenState.ruilverzoeken) || [];
    var incomingCount = myId
      ? verzoeken.filter(function (rv) {
          if (!rv || rv.status !== 'open' || rv.ontvanger_id !== myId) return false;
          var items = Array.isArray(rv.items) ? rv.items : [];
          return !items.some(function (it) { return it && it.week_maandag < currentMonday; });
        }).length
      : 0;

    var segHtml = (SD.ui && SD.ui.renderSegmentedBar)
      ? SD.ui.renderSegmentedBar({
          ariaLabel: 'Onderdeel Taken',
          attrName: 'data-taken-sub',
          activeId: activeSub,
          items: [
            { id: 'mijn', label: 'Mijn taak' },
            { id: 'rooster', label: 'Rooster' },
            { id: 'ruilen', label: 'Ruilen', count: incomingCount }
          ]
        })
      : '';

    root.innerHTML = segHtml + '<div id="taken-subcontent"></div>';
    if (SD.ui && SD.ui.bindSegmentedBar) {
      SD.ui.bindSegmentedBar(root, 'data-taken-sub', function (next) {
        if (next === activeSub) return;
        if (typeof onSubtabChange === 'function') onSubtabChange(next);
        renderTakenPage(root, next, onSubtabChange);
      });
    }

    var subRoot = root.querySelector('#taken-subcontent');
    if (activeSub === 'rooster') {
      renderRoosterView(subRoot);
    } else if (activeSub === 'ruilen') {
      renderRuilenView(subRoot);
    } else {
      renderMijnTaakView(subRoot);
    }
  }

  function renderPhoneView(view) {
    var root = document.getElementById('phone-huistaken-root');
    if (!root) return;

    if (!huistakenState) {
      root.innerHTML = '<div class="loading-box">Huistaken ophalen…</div>';
      return;
    }

    if (view === 'instellingen' || view === 'meer') {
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
      renderTakenPage(root, 'rooster');
      return;
    }

    renderTakenPage(root, 'mijn');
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

  // --- Eis D1–D3: Rustige niet-blokkerende aanwezigheidskaart bovenaan Mijn taak (alleen mobiel, ingelogde huisgenoot) ---

  function renderAttendancePromptHtml(myId) {
    var mode = SD.settings ? SD.settings.getDeviceMode() : 'mobiel';
    if (mode !== 'mobiel' || !myId || !huistakenState || !SD.r01Logic) return '';

    var openActs = SD.r01Logic.getOpenAttendanceActivities(huistakenState.activiteiten || [], myId);
    if (!openActs.length) return '';

    var act = openActs[0];
    var tijd = act.hele_dag || !act.start_tijd
      ? 'Hele dag'
      : (act.start_tijd + (act.eind_tijd ? ' – ' + act.eind_tijd : ''));
    var dateLabel = SD.roosterEngine ? SD.roosterEngine.formatShortDutchDate(act.datum) : act.datum;
    var countBadge = openActs.length > 1
      ? '<span class="tag tag-orange tabular">1 van ' + openActs.length + '</span>'
      : '<span class="tag tag-green">Uitnodiging</span>';

    return (
      '<section class="section-card r01-attendance-prompt" id="r01-attendance-prompt" data-prompt-act-id="' + SD.utils.escapeHtml(act.id) + '" aria-label="Aanwezigheid huisactiviteit">' +
        '<div class="r01-prompt-head">' +
          '<span class="r01-prompt-kicker">Ben je erbij?</span>' +
          countBadge +
        '</div>' +
        '<h2 class="r01-prompt-title">' + SD.utils.escapeHtml(act.titel) + '</h2>' +
        '<div class="r01-prompt-meta">' +
          SD.utils.escapeHtml(dateLabel) + ' · ' + SD.utils.escapeHtml(tijd) +
          (act.locatie ? ' · ' + SD.utils.escapeHtml(act.locatie) : '') +
        '</div>' +
        '<div id="r01-prompt-err"></div>' +
        '<div class="r01-prompt-actions">' +
          '<button type="button" class="btn btn-primary r01-prompt-btn" data-prompt-rsvp="ja">Ja, ik ben erbij</button>' +
          '<button type="button" class="btn r01-prompt-btn" data-prompt-rsvp="nee">Nee</button>' +
        '</div>' +
      '</section>'
    );
  }

  function bindAttendancePromptActions(root, myId) {
    var promptEl = root.querySelector('#r01-attendance-prompt');
    if (!promptEl) return;
    var actId = promptEl.getAttribute('data-prompt-act-id');
    var errBox = promptEl.querySelector('#r01-prompt-err');
    var btns = promptEl.querySelectorAll('[data-prompt-rsvp]');

    btns.forEach(function (btn) {
      btn.addEventListener('click', function () {
        var status = btn.getAttribute('data-prompt-rsvp');
        if (errBox) errBox.innerHTML = '';

        if (!SD.app.isOnline()) {
          if (errBox) {
            errBox.innerHTML = '<div class="form-error" style="margin:8px 0 0 0;">Geen internetverbinding. Je antwoord kon niet worden opgeslagen; probeer het opnieuw zodra je weer bereik hebt.</div>';
          }
          return;
        }

        btns.forEach(function (b) { b.disabled = true; });
        SD.api
          .setActiviteitAanwezigheid(actId, status)
          .then(function () {
            // Werk lokale state direct bij zodat de kaart meteen verdwijnt
            var acts = (huistakenState && huistakenState.activiteiten) || [];
            for (var i = 0; i < acts.length; i++) {
              if (acts[i].id === actId) {
                if (!Array.isArray(acts[i].aanwezigheid)) acts[i].aanwezigheid = [];
                acts[i].aanwezigheid = acts[i].aanwezigheid.filter(function (a) { return a.huisgenoot_id !== myId; });
                acts[i].aanwezigheid.push({ huisgenoot_id: myId, status: status, geantwoord_op: new Date().toISOString() });
                break;
              }
            }
            SD.utils.showToast(status === 'ja' ? 'Opgeslagen: je bent erbij!' : 'Opgeslagen: je bent er niet bij.', 'success');
            renderMijnTaakView(root);
            loadState(null);
          })
          .catch(function (err) {
            btns.forEach(function (b) { b.disabled = false; });
            if (errBox) {
              errBox.innerHTML = '<div class="form-error" style="margin:8px 0 0 0;">' + SD.utils.escapeHtml(err.message || 'Antwoord opslaan mislukt. Probeer het opnieuw.') + '</div>';
            }
          });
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
      root.innerHTML =
        noticeHtml +
        '<section class="section-card">' +
          '<p class="task-kicker">Huize Simba</p>' +
          '<h1 class="task-title-lg" style="font-size:24px;">Niet ingelogd als huisgenoot</h1>' +
          '<p class="form-help" style="margin:0;">Log in via het inlogscherm of kies in Instellingen het juiste apparaattype.</p>' +
        '</section>';
      return;
    }

    // Openstaande inkomende ruilverzoeken samenvatten met directe link naar Ruilen
    var verzoeken = (huistakenState && huistakenState.ruilverzoeken) || [];
    var incomingReqs = verzoeken.filter(function (rv) {
      if (!rv || rv.status !== 'open' || rv.ontvanger_id !== me.id) return false;
      var items = Array.isArray(rv.items) ? rv.items : [];
      return !items.some(function (it) { return it && it.week_maandag < currentMonday; });
    });
    var requestsHintHtml = incomingReqs.length > 0
      ? '<section class="swap-request-card" style="display:flex;align-items:center;justify-content:space-between;gap:10px;">' +
          '<div style="font-size:14px;"><strong>' + incomingReqs.length + ' openstaand ' + (incomingReqs.length === 1 ? 'ruilverzoek' : 'ruilverzoeken') + '</strong> om op te reageren</div>' +
          '<button type="button" class="btn btn-sm btn-primary" id="btn-goto-ruilen-from-mijn">Bekijken</button>' +
        '</section>'
      : '';

    var myTasks = (weekData && weekData.byPersonTasks && weekData.byPersonTasks[me.id]) || [];
    var myAssign = myTasks.length > 0 ? myTasks[0] : (weekData && weekData.byPerson ? weekData.byPerson[me.id] : null);
    var taak = myAssign ? myAssign.taak : null;
    var statusRow = statusMap[me.id] || null;
    var isDone = statusRow && (statusRow.status === 'gedaan' || statusRow.status === 'gedaan_door_ander');
    var isVrijgesteld = statusRow && statusRow.status === 'vrijgesteld';
    var isVrij = myTasks.length === 0;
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

    // Bouw checklist(s) voor 1 of meerdere taken deze week (bijv. na 12-weken ruil)
    var checklistHtml = '';
    var hasVuilnis = false;
    for (var mt = 0; mt < myTasks.length; mt++) {
      var tObj = myTasks[mt].taak;
      if (tObj.is_vuilnis) hasVuilnis = true;
      var lines = Array.isArray(tObj.beschrijving) ? tObj.beschrijving : [];
      if (myTasks.length > 1) {
        checklistHtml += '<div style="font-family:var(--font-display);font-size:16px;font-weight:700;text-transform:capitalize;margin:10px 0 6px 0;color:var(--accent);">' + SD.utils.escapeHtml(tObj.naam) + '</div>';
      }
      if (lines.length) {
        checklistHtml += '<ul class="task-checklist">';
        for (var c = 0; c < lines.length; c++) {
          checklistHtml += '<li>' + SD.utils.escapeHtml(lines[c]) + '</li>';
        }
        checklistHtml += '</ul>';
      }
    }

    var vuilnisNote = hasVuilnis
      ? '<div class="admin-card" style="border-color:rgba(217,107,39,0.45);margin-bottom:14px;font-size:13px;color:var(--text-primary);background-color:var(--accent-soft);"><strong>Let op vrijdag:</strong> breng vrijdag de vuilniszakken nog een extra keer weg.</div>'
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
      '<button type="button" class="btn btn-full" id="btn-open-swap">Huistaken ruilen (komende 12 weken)</button>';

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
    var nextTasks = (nextWeekData && nextWeekData.byPersonTasks && nextWeekData.byPersonTasks[me.id]) || [];
    var nextTaskName = nextTasks.length > 0
      ? nextTasks.map(function (nt) { return nt.taak.naam; }).join(' + ')
      : 'Vrij';

    var heroTitle = isVrij
      ? 'Deze week vrij'
      : myTasks.map(function (mt2) { return mt2.taak.naam; }).join(' + ');

    root.innerHTML =
      noticeHtml +
      requestsHintHtml +
      '<section class="task-hero-card' + (isDone ? ' is-done' : '') + (isVrij ? ' is-vrij' : '') + '">' +
        '<p class="task-kicker">Taak voor ' + SD.utils.escapeHtml(me.naam) + ' · ma ' + SD.utils.escapeHtml(SD.roosterEngine.formatShortDutchDate(currentMonday)) + '</p>' +
        '<h1 class="task-title-lg">' + SD.utils.escapeHtml(heroTitle) + '</h1>' +
        '<div class="task-meta-row">' +
          '<span>' + SD.utils.escapeHtml(SD.roosterEngine.formatWeekRange(currentMonday)) + '</span>' +
          formatStatusBadge(statusRow, isVrij) +
        '</div>' +
        vuilnisNote +
        (isVrij
          ? '<p style="color:var(--text-secondary);margin:0 0 16px 0;">Je hebt deze week geen huistaak en krijgt geen herinneringen. Wil je een toekomstige taak ruilen, gebruik dan de knop hieronder.</p>'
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

    var gotoRuilen = root.querySelector('#btn-goto-ruilen-from-mijn');
    if (gotoRuilen) {
      gotoRuilen.addEventListener('click', function () {
        if (SD.app && SD.app.setPhoneView) SD.app.setPhoneView('taken', { subtab: 'ruilen' });
      });
    }

    var toggleBtn = root.querySelector('#btn-toggle-my-task');
    if (toggleBtn) {
      toggleBtn.addEventListener('click', function () {
        handleToggleTask(currentMonday, me.id, !isDone, 'telefoon', taak ? taak.naam : '', weekData ? weekData.checkerId : null);
      });
    }

    var swapBtn = root.querySelector('#btn-open-swap');
    if (swapBtn) {
      swapBtn.addEventListener('click', function () {
        openSwapWizard({ isAdmin: false, aanvragerId: me.id });
      });
    }

    var undoSwapBtn = root.querySelector('#btn-undo-my-swap');
    if (undoSwapBtn) {
      undoSwapBtn.addEventListener('click', function () {
        handleUndoSwap(undoSwapBtn.getAttribute('data-ruil-id'), currentMonday);
      });
    }

    var checkerBtn = root.querySelector('#btn-open-checker');
    if (checkerBtn) {
      checkerBtn.addEventListener('click', function () {
        openCheckerModal(currentMonday);
      });
    }

    var gotoRooster = root.querySelector('#btn-goto-rooster');
    if (gotoRooster) {
      gotoRooster.addEventListener('click', function () {
        if (SD.app && SD.app.setPhoneView) {
          SD.app.setPhoneView('taken', { subtab: 'rooster' });
        }
      });
    }
  }

  // --- TAB 2: ROOSTER (zonder geneste subtabs; beschrijvingen via knop of tik op taak) ---

  function renderRoosterView(root) {
    var currentMonday = huistakenState.huidige_week_maandag;
    if (!browseWeekMonday) browseWeekMonday = currentMonday;
    var myId = getSelectedHuisgenootId();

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
      '<div class="week-nav-bar">' +
        '<button type="button" class="btn btn-sm" id="btn-prev-week" aria-label="Vorige week">' + SD.utils.ICONS.chevronLeft + '</button>' +
        '<div class="week-nav-title">' +
          '<strong>Ma ' + SD.utils.escapeHtml(SD.roosterEngine.formatShortDutchDate(browseWeekMonday)) + (isCurrent ? ' (nu)' : '') + '</strong>' +
          '<span>Week ' + (weekData ? weekData.isoWeek : '') + ' · ' + SD.utils.escapeHtml(SD.roosterEngine.formatWeekRange(browseWeekMonday)) + '</span>' +
        '</div>' +
        '<button type="button" class="btn btn-sm" id="btn-next-week" aria-label="Volgende week">' + SD.utils.ICONS.chevronRight + '</button>' +
      '</div>' +
      (!isCurrent ? '<button type="button" class="btn btn-sm btn-full" id="btn-today-week" style="margin-bottom:10px;">Terug naar deze week</button>' : '') +
      '<div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:10px;flex-wrap:wrap;">' +
        '<p class="form-help" style="margin:0;">Tik op een huistaak voor de uitleg.</p>' +
        '<button type="button" class="btn btn-sm" id="btn-open-all-desc">Alle taakbeschrijvingen</button>' +
      '</div>' +
      rowsHtml +
      swapsHtml;

    root.querySelector('#btn-prev-week').addEventListener('click', function () {
      browseWeekMonday = SD.roosterEngine.addDays(browseWeekMonday, -7);
      renderRoosterView(root);
    });
    root.querySelector('#btn-next-week').addEventListener('click', function () {
      browseWeekMonday = SD.roosterEngine.addDays(browseWeekMonday, 7);
      renderRoosterView(root);
    });
    var todayBtn = root.querySelector('#btn-today-week');
    if (todayBtn) {
      todayBtn.addEventListener('click', function () {
        browseWeekMonday = currentMonday;
        renderRoosterView(root);
      });
    }
    var allDescBtn = root.querySelector('#btn-open-all-desc');
    if (allDescBtn) {
      allDescBtn.addEventListener('click', openAllDescriptionsModal);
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

  // --- TAB 3: RUILEN ---

  function renderRuilenView(root) {
    var myId = getSelectedHuisgenootId();
    var me = getHuisgenootById(myId);
    var currentMonday = huistakenState.huidige_week_maandag;

    if (!me) {
      root.innerHTML = '<section class="section-card">Log eerst in als huisgenoot om taken te ruilen.</section>';
      return;
    }

    var openHtml = renderMySwapRequestsHtml(me.id, currentMonday);
    var allReqs = (huistakenState && huistakenState.ruilverzoeken) || [];
    var recentReqs = allReqs.filter(function (rv) {
      if (!rv || rv.status === 'open') return false;
      return rv.aanvrager_id === me.id || rv.ontvanger_id === me.id;
    }).slice(0, 10);

    var recentHtml = recentReqs.map(function (rv) {
      var a = getHuisgenootById(rv.aanvrager_id);
      var b = getHuisgenootById(rv.ontvanger_id);
      var items = Array.isArray(rv.items) ? rv.items : [];
      var summary = items.map(function (it) {
        return 'ma ' + SD.roosterEngine.formatShortDutchDate(it.week_maandag) + ' (' + (it.taak_naam || 'taak') + ')';
      }).join(' · ');
      return (
        '<div class="admin-list-item">' +
          '<div class="admin-item-main">' +
            '<div>' +
              '<div class="admin-item-title">' +
                SD.utils.escapeHtml((a ? a.naam : '?') + ' \u2194 ' + (b ? b.naam : '?')) +
                ' <span class="tag tag-muted">' + SD.utils.escapeHtml(rv.status) + '</span>' +
              '</div>' +
              '<div class="admin-item-meta">' + SD.utils.escapeHtml(summary || '—') + '</div>' +
            '</div>' +
          '</div>' +
        '</div>'
      );
    }).join('');

    root.innerHTML =
      '<section class="section-card">' +
        '<h2 class="section-card-title" style="margin-bottom:6px;">Huistaken ruilen</h2>' +
        '<p class="form-help" style="margin:0 0 12px 0;">Ruil één of meerdere huistaken uit de komende 12 weken met een huisgenoot. De ander keurt je verzoek eerst goed.</p>' +
        '<button type="button" class="btn btn-primary btn-full" id="ruilen-start-wizard">Nieuwe ruil starten</button>' +
      '</section>' +
      '<section class="section-card">' +
        '<h2 class="section-card-title" style="margin-bottom:10px;">Openstaande ruilverzoeken</h2>' +
        (openHtml || '<p style="margin:0;color:var(--text-secondary);font-size:14px;">Geen openstaande ruilverzoeken.</p>') +
      '</section>' +
      (recentHtml
        ? '<section class="section-card">' +
            '<h2 class="section-card-title" style="margin-bottom:10px;">Recente ruilen</h2>' +
            recentHtml +
          '</section>'
        : '');

    bindSwapRequestActions(root);
    var startBtn = root.querySelector('#ruilen-start-wizard');
    if (startBtn) {
      startBtn.addEventListener('click', function () {
        openSwapWizard({ isAdmin: false, aanvragerId: me.id });
      });
    }
  }

  function openAllDescriptionsModal() {
    var taken = (huistakenState && huistakenState.taken) || [];
    var cardsHtml = '';
    for (var t = 0; t < taken.length; t++) {
      var tk = taken[t];
      if (!tk || tk.is_vrij) continue;
      var itemsHtml = '';
      var desc = Array.isArray(tk.beschrijving) ? tk.beschrijving : [];
      for (var d = 0; d < desc.length; d++) {
        itemsHtml += '<li>' + SD.utils.escapeHtml(desc[d]) + '</li>';
      }
      cardsHtml +=
        '<section class="section-card">' +
          '<h3 class="section-card-title" style="text-transform:capitalize;">' + SD.utils.escapeHtml(tk.naam) + '</h3>' +
          '<ul class="task-checklist" style="margin-bottom:0;">' + itemsHtml + '</ul>' +
        '</section>';
    }

    var html =
      '<div class="modal-header">' +
        '<h2 class="modal-title">Alle taakbeschrijvingen</h2>' +
        '<button type="button" class="modal-close" id="all-desc-close-btn">Sluiten</button>' +
      '</div>' +
      '<div class="modal-body">' +
        (cardsHtml || '<p style="color:var(--text-secondary);margin:0;">Geen taakbeschrijvingen gevonden.</p>') +
      '</div>';

    SD.app.openModal(html, 'modal-wide');
    document.getElementById('all-desc-close-btn').addEventListener('click', SD.app.closeModal);
  }

  function respondToActivityRsvp(actId, status, myId) {
    return SD.api.setActiviteitAanwezigheid(actId, status).then(function () {
      var acts = (huistakenState && huistakenState.activiteiten) || [];
      for (var i = 0; i < acts.length; i++) {
        if (acts[i].id === actId) {
          if (!Array.isArray(acts[i].aanwezigheid)) acts[i].aanwezigheid = [];
          acts[i].aanwezigheid = acts[i].aanwezigheid.filter(function (a) { return a.huisgenoot_id !== myId; });
          acts[i].aanwezigheid.push({ huisgenoot_id: myId, status: status, geantwoord_op: new Date().toISOString() });
          break;
        }
      }
      SD.utils.showToast(status === 'ja' ? 'Opgeslagen: je bent erbij!' : 'Opgeslagen: je bent er niet bij.', 'success');
      return loadState(null);
    });
  }

  function respondToSwapRequest(verzoekId, actie, aId, bId) {
    return SD.api.respondRuilverzoek(verzoekId, actie).then(function (row) {
      if (row && row.status === 'vervallen') {
        SD.utils.showToast('Dit ruilverzoek is vervallen omdat de week voorbij is of het rooster veranderde.', 'info');
      } else if (actie === 'goedkeuren') {
        SD.utils.showToast('Ruil goedgekeurd! Het rooster is aangepast.', 'success');
        SD.api.triggerNotificationEvent({ event: 'ruil_goedgekeurd', aanvrager_id: aId, ontvanger_id: bId });
      } else if (actie === 'afwijzen') {
        SD.utils.showToast('Ruilverzoek afgewezen.', 'info');
        SD.api.triggerNotificationEvent({ event: 'ruil_afgewezen', aanvrager_id: aId, ontvanger_id: bId });
      } else {
        SD.utils.showToast('Ruilverzoek ingetrokken.', 'info');
      }
      return loadState(null);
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

  // --- RONDE 2: 12-WEKEN RUIL-WIZARD (4 STAPPEN + GOEDKEUREN/AFWIJZEN/INTREKKEN + ADMIN-RUIL) ---

  function getUpcoming12WeeksTasks(personId) {
    var currentMonday = huistakenState.huidige_week_maandag;
    var out = [];
    for (var w = 0; w < 12; w++) {
      var wm = SD.roosterEngine.addDays(currentMonday, w * 7);
      var wd = computeWeek(huistakenState, wm);
      var tasks = (wd && wd.byPersonTasks && wd.byPersonTasks[personId]) || [];
      for (var t = 0; t < tasks.length; t++) {
        var tk = tasks[t].taak;
        if (!tk || tk.is_vrij) continue;
        out.push({
          key: wm + '|' + (tk.id || tk.slug),
          week_maandag: wm,
          taak_id: tk.id || null,
          taak_slug: tk.slug,
          taak_naam: tk.naam,
          isoWeek: wd.isoWeek
        });
      }
    }
    return out;
  }

  function renderMySwapRequestsHtml(myId, currentMonday) {
    var list = (huistakenState && huistakenState.ruilverzoeken) || [];
    var openReqs = list.filter(function (rv) {
      return rv && rv.status === 'open' && (rv.aanvrager_id === myId || rv.ontvanger_id === myId);
    });
    if (!openReqs.length) return '';

    var html = '';
    for (var i = 0; i < openReqs.length; i++) {
      var rv = openReqs[i];
      var isIncoming = rv.ontvanger_id === myId;
      var otherId = isIncoming ? rv.aanvrager_id : rv.ontvanger_id;
      var other = getHuisgenootById(otherId);
      var items = Array.isArray(rv.items) ? rv.items : [];

      var expired = items.some(function (it) { return it.week_maandag < currentMonday; });
      var giveLines = [];
      var takeLines = [];
      for (var k = 0; k < items.length; k++) {
        var it = items[k];
        var label = 'ma ' + SD.roosterEngine.formatShortDutchDate(it.week_maandag) + ': ' + (it.taak_naam || 'huistaak');
        if (it.van_huisgenoot_id === myId) giveLines.push(label);
        else takeLines.push(label);
      }

      html +=
        '<section class="swap-request-card">' +
          '<div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:8px;">' +
            '<div style="font-family:var(--font-display);font-size:17px;font-weight:700;">' +
              (isIncoming ? 'Ruilverzoek van ' : 'Verzonden ruilverzoek aan ') + SD.utils.escapeHtml(other ? other.naam : 'huisgenoot') +
            '</div>' +
            '<span class="tag ' + (expired ? 'tag-muted' : 'tag-orange') + '">' + (expired ? 'Verlopen' : (isIncoming ? 'Wacht op jou' : 'Wacht op reactie')) + '</span>' +
          '</div>' +
          '<div style="font-size:13px;color:var(--text-secondary);margin-bottom:10px;">' +
            '<div><strong style="color:var(--text-primary);">Jij geeft weg:</strong> ' + (giveLines.length ? SD.utils.escapeHtml(giveLines.join(', ')) : 'niets') + '</div>' +
            '<div style="margin-top:4px;"><strong style="color:var(--text-primary);">Jij neemt over:</strong> ' + (takeLines.length ? SD.utils.escapeHtml(takeLines.join(', ')) : 'niets') + '</div>' +
          '</div>' +
          '<div style="display:flex;gap:8px;flex-wrap:wrap;">' +
            (isIncoming && !expired
              ? '<button type="button" class="btn btn-sm btn-primary" data-rv-action="goedkeuren" data-rv-id="' + SD.utils.escapeHtml(rv.id) + '" data-rv-a="' + SD.utils.escapeHtml(rv.aanvrager_id) + '" data-rv-b="' + SD.utils.escapeHtml(rv.ontvanger_id) + '">Goedkeuren</button>' +
                '<button type="button" class="btn btn-sm btn-danger" data-rv-action="afwijzen" data-rv-id="' + SD.utils.escapeHtml(rv.id) + '" data-rv-a="' + SD.utils.escapeHtml(rv.aanvrager_id) + '" data-rv-b="' + SD.utils.escapeHtml(rv.ontvanger_id) + '">Afwijzen</button>'
              : '') +
            (!isIncoming
              ? '<button type="button" class="btn btn-sm" data-rv-action="intrekken" data-rv-id="' + SD.utils.escapeHtml(rv.id) + '">Verzoek intrekken</button>'
              : '') +
          '</div>' +
        '</section>';
    }
    return html;
  }

  function bindSwapRequestActions(root) {
    root.querySelectorAll('[data-rv-action]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var id = btn.getAttribute('data-rv-id');
        var actie = btn.getAttribute('data-rv-action');
        var aId = btn.getAttribute('data-rv-a');
        var bId = btn.getAttribute('data-rv-b');
        btn.disabled = true;

        SD.api
          .respondRuilverzoek(id, actie)
          .then(function (row) {
            if (row && row.status === 'vervallen') {
              SD.utils.showToast('Dit ruilverzoek is vervallen omdat de week voorbij is of het rooster veranderde.', 'info');
            } else if (actie === 'goedkeuren') {
              SD.utils.showToast('Ruil goedgekeurd! Het rooster is aangepast.', 'success');
              SD.api.triggerNotificationEvent({ event: 'ruil_goedgekeurd', aanvrager_id: aId, ontvanger_id: bId });
            } else if (actie === 'afwijzen') {
              SD.utils.showToast('Ruilverzoek afgewezen.', 'info');
              SD.api.triggerNotificationEvent({ event: 'ruil_afgewezen', aanvrager_id: aId, ontvanger_id: bId });
            } else {
              SD.utils.showToast('Ruilverzoek ingetrokken.', 'info');
            }
            return loadState(null);
          })
          .catch(function (err) {
            btn.disabled = false;
            SD.utils.showToast(err.message || 'Actie mislukt.', 'error');
          });
      });
    });
  }

  function openSwapWizard(opts) {
    if (!SD.app.isOnline()) {
      SD.utils.showToast('Ruilen werkt alleen met internetverbinding.', 'error');
      return;
    }
    if (!huistakenState) return;

    var isAdmin = !!(opts && opts.isAdmin);
    var allHg = huistakenState.huisgenoten || [];
    var wiz = {
      isAdmin: isAdmin,
      step: isAdmin ? 0 : 1, // 0 = admin kiest huisgenoot A; 1 = wat geef je weg; 2 = met wie; 3 = wat neem je over; 4 = overzicht
      aanvragerId: (opts && opts.aanvragerId) || (allHg[0] ? allHg[0].id : null),
      ontvangerId: null,
      giveKeys: {},
      giveNothing: false,
      takeKeys: {},
      takeNothing: false
    };

    function renderStep() {
      var personA = getHuisgenootById(wiz.aanvragerId);
      var personB = getHuisgenootById(wiz.ontvangerId);
      var stepPills =
        '<div class="swap-step-indicator">' +
          '<div class="swap-step-pill' + (wiz.step === 1 ? ' is-active' : '') + '">1. Weggeven</div>' +
          '<div class="swap-step-pill' + (wiz.step === 2 ? ' is-active' : '') + '">2. Met wie</div>' +
          '<div class="swap-step-pill' + (wiz.step === 3 ? ' is-active' : '') + '">3. Overnemen</div>' +
          '<div class="swap-step-pill' + (wiz.step === 4 ? ' is-active' : '') + '">4. ' + (isAdmin ? 'Vastleggen' : 'Versturen') + '</div>' +
        '</div>';

      var bodyHtml = '';

      if (wiz.step === 0) {
        var aBtns = allHg.map(function (h) {
          return '<button type="button" class="tablet-person-btn" data-wiz-pick-a="' + SD.utils.escapeHtml(h.id) + '">' +
            '<span class="tablet-person-dot" style="background-color:' + SD.utils.escapeHtml(SD.utils.safeTileColor(h.kleur)) + ';"></span>' +
            '<span>' + SD.utils.escapeHtml(h.naam) + '</span>' +
          '</button>';
        }).join('');
        bodyHtml =
          '<p class="form-help" style="margin:0 0 12px 0;"><strong>Admin-ruil:</strong> kies eerst de eerste huisgenoot. Admin-ruilen staan direct vast zonder goedkeuring.</p>' +
          '<div class="tablet-person-grid">' + aBtns + '</div>';
      } else if (wiz.step === 1) {
        var tasksA = getUpcoming12WeeksTasks(wiz.aanvragerId);
        var listA = tasksA.map(function (t) {
          var sel = !wiz.giveNothing && !!wiz.giveKeys[t.key];
          return '<label class="swap-week-option' + (sel ? ' is-selected' : '') + '">' +
            '<div><strong>ma ' + SD.utils.escapeHtml(SD.roosterEngine.formatShortDutchDate(t.week_maandag)) + '</strong> · <span style="text-transform:capitalize;">' + SD.utils.escapeHtml(t.taak_naam) + '</span> <span style="font-size:12px;color:var(--text-muted);">(week ' + t.isoWeek + ')</span></div>' +
            '<input type="checkbox" class="theme-checkbox" data-wiz-give="' + SD.utils.escapeHtml(t.key) + '"' + (sel ? ' checked' : '') + '>' +
          '</label>';
        }).join('');

        bodyHtml =
          stepPills +
          '<p class="form-help" style="margin:0 0 10px 0;">Welke taken van <strong>' + SD.utils.escapeHtml(personA ? personA.naam : 'jou') + '</strong> in de komende 12 weken wil je weggeven?</p>' +
          '<div class="swap-week-list">' + (listA || '<div class="admin-card">Geen taken in de komende 12 weken.</div>') + '</div>' +
          '<label class="swap-week-option' + (wiz.giveNothing ? ' is-selected' : '') + '" style="margin-bottom:14px;">' +
            '<strong>Niets weggeven</strong>' +
            '<input type="checkbox" class="theme-checkbox" id="wiz-give-nothing"' + (wiz.giveNothing ? ' checked' : '') + '>' +
          '</label>' +
          '<div style="display:flex;gap:8px;justify-content:flex-end;">' +
            (isAdmin ? '<button type="button" class="btn" id="wiz-back">Terug</button>' : '') +
            '<button type="button" class="btn btn-primary" id="wiz-next-1">Volgende stap</button>' +
          '</div>';
      } else if (wiz.step === 2) {
        var bBtns = allHg.filter(function (h) { return h.id !== wiz.aanvragerId; }).map(function (h) {
          return '<button type="button" class="tablet-person-btn" data-wiz-pick-b="' + SD.utils.escapeHtml(h.id) + '">' +
            '<span class="tablet-person-dot" style="background-color:' + SD.utils.escapeHtml(SD.utils.safeTileColor(h.kleur)) + ';"></span>' +
            '<span>' + SD.utils.escapeHtml(h.naam) + '</span>' +
          '</button>';
        }).join('');
        bodyHtml =
          stepPills +
          '<p class="form-help" style="margin:0 0 12px 0;">Met welke huisgenoot wil ' + (isAdmin ? SD.utils.escapeHtml(personA ? personA.naam : '') : 'je') + ' ruilen?</p>' +
          '<div class="tablet-person-grid" style="margin-bottom:14px;">' + bBtns + '</div>' +
          '<button type="button" class="btn" id="wiz-back">Terug</button>';
      } else if (wiz.step === 3) {
        var tasksB = getUpcoming12WeeksTasks(wiz.ontvangerId);
        var listB = tasksB.map(function (t) {
          var sel = !wiz.takeNothing && !!wiz.takeKeys[t.key];
          return '<label class="swap-week-option' + (sel ? ' is-selected' : '') + '">' +
            '<div><strong>ma ' + SD.utils.escapeHtml(SD.roosterEngine.formatShortDutchDate(t.week_maandag)) + '</strong> · <span style="text-transform:capitalize;">' + SD.utils.escapeHtml(t.taak_naam) + '</span> <span style="font-size:12px;color:var(--text-muted);">(week ' + t.isoWeek + ')</span></div>' +
            '<input type="checkbox" class="theme-checkbox" data-wiz-take="' + SD.utils.escapeHtml(t.key) + '"' + (sel ? ' checked' : '') + '>' +
          '</label>';
        }).join('');

        bodyHtml =
          stepPills +
          '<p class="form-help" style="margin:0 0 10px 0;">Welke taken van <strong>' + SD.utils.escapeHtml(personB ? personB.naam : '') + '</strong> in de komende 12 weken neem je over?</p>' +
          '<div class="swap-week-list">' + (listB || '<div class="admin-card">Geen taken in de komende 12 weken.</div>') + '</div>' +
          '<label class="swap-week-option' + (wiz.takeNothing ? ' is-selected' : '') + '" style="margin-bottom:14px;">' +
            '<strong>Ruilen zonder overname van huistaak</strong>' +
            '<input type="checkbox" class="theme-checkbox" id="wiz-take-nothing"' + (wiz.takeNothing ? ' checked' : '') + '>' +
          '</label>' +
          '<div style="display:flex;gap:8px;justify-content:space-between;">' +
            '<button type="button" class="btn" id="wiz-back">Terug</button>' +
            '<button type="button" class="btn btn-primary" id="wiz-next-3">Overzicht bekijken</button>' +
          '</div>';
      } else if (wiz.step === 4) {
        var proposedItems = buildProposedItems();
        var warnings = SD.roosterEngine.findDoubleTaskWarnings({
          startMonday: huistakenState.config.start_maandag,
          orderIds: huistakenState.config.huisgenoot_volgorde || [],
          taken: huistakenState.taken || [],
          vasteRuilen: huistakenState.vaste_ruilen || [],
          weekRuilen: huistakenState.week_ruilen || [],
          overdrachten: huistakenState.overdrachten || []
        }, proposedItems);

        var warnHtml = '';
        if (warnings.length > 0) {
          var wLines = warnings.map(function (w) {
            var p = getHuisgenootById(w.huisgenoot_id);
            return (p ? p.naam : 'Iemand') + ' krijgt in week ma ' + SD.roosterEngine.formatShortDutchDate(w.week_maandag) + ' ' + w.count + ' taken (' + w.taken.join(' + ') + ')';
          });
          warnHtml = '<div class="admin-card" style="border-color:var(--amber);background-color:var(--amber-soft);margin-bottom:12px;font-size:13px;"><strong>Let op (dubbele taak):</strong><br>' + wLines.map(SD.utils.escapeHtml).join('<br>') + '</div>';
        }

        var giveSummary = proposedItems.filter(function (it) { return it.van_huisgenoot_id === wiz.aanvragerId; });
        var takeSummary = proposedItems.filter(function (it) { return it.van_huisgenoot_id === wiz.ontvangerId; });

        bodyHtml =
          stepPills +
          warnHtml +
          '<div class="admin-card">' +
            '<div style="font-size:13px;color:var(--text-secondary);margin-bottom:6px;"><strong>' + SD.utils.escapeHtml(personA ? personA.naam : '') + '</strong> geeft weg aan <strong>' + SD.utils.escapeHtml(personB ? personB.naam : '') + '</strong>:</div>' +
            (giveSummary.length
              ? '<ul class="task-checklist" style="margin-bottom:10px;">' + giveSummary.map(function (it) { return '<li>ma ' + SD.utils.escapeHtml(SD.roosterEngine.formatShortDutchDate(it.week_maandag)) + ' — ' + SD.utils.escapeHtml(it.taak_naam) + '</li>'; }).join('') + '</ul>'
              : '<div style="font-size:13px;color:var(--text-muted);margin-bottom:10px;">Niets</div>') +
            '<div style="font-size:13px;color:var(--text-secondary);margin-bottom:6px;"><strong>' + SD.utils.escapeHtml(personB ? personB.naam : '') + '</strong> geeft weg aan <strong>' + SD.utils.escapeHtml(personA ? personA.naam : '') + '</strong>:</div>' +
            (takeSummary.length
              ? '<ul class="task-checklist" style="margin-bottom:0;">' + takeSummary.map(function (it) { return '<li>ma ' + SD.utils.escapeHtml(SD.roosterEngine.formatShortDutchDate(it.week_maandag)) + ' — ' + SD.utils.escapeHtml(it.taak_naam) + '</li>'; }).join('') + '</ul>'
              : '<div style="font-size:13px;color:var(--text-muted);">Niets (ruilen zonder overname)</div>') +
          '</div>' +
          '<p class="form-help" style="margin:0 0 12px 0;">' +
            (isAdmin
              ? 'Als admin staat deze ruil meteen vast. Beide huisgenoten krijgen een pushmelding.'
              : SD.utils.escapeHtml(personB ? personB.naam : 'De ander') + ' krijgt een pushmelding en moet de ruil eerst goedkeuren voordat het rooster verandert.') +
          '</p>' +
          '<div style="display:flex;gap:8px;justify-content:space-between;">' +
            '<button type="button" class="btn" id="wiz-back">Terug</button>' +
            '<button type="button" class="btn btn-primary" id="wiz-submit">' + (isAdmin ? 'Direct vastleggen' : 'Ruilverzoek versturen') + '</button>' +
          '</div>';
      }

      var modalHtml =
        '<div class="modal-header">' +
          '<h2 class="modal-title">' + (isAdmin ? 'Admin-ruil (12 weken)' : 'Huistaken ruilen (12 weken)') + '</h2>' +
          '<button type="button" class="modal-close" id="swap-close-btn">Sluiten</button>' +
        '</div>' +
        '<div class="modal-body" id="swap-wiz-body">' + bodyHtml + '</div>';

      SD.app.openModal(modalHtml, '');
      document.getElementById('swap-close-btn').addEventListener('click', SD.app.closeModal);

      var body = document.getElementById('swap-wiz-body');
      body.querySelectorAll('[data-wiz-pick-a]').forEach(function (b) {
        b.addEventListener('click', function () {
          wiz.aanvragerId = b.getAttribute('data-wiz-pick-a');
          wiz.giveKeys = {};
          wiz.giveNothing = false;
          wiz.step = 1;
          renderStep();
        });
      });
      body.querySelectorAll('[data-wiz-give]').forEach(function (cb) {
        cb.addEventListener('change', function () {
          var k = cb.getAttribute('data-wiz-give');
          if (cb.checked) { wiz.giveKeys[k] = true; wiz.giveNothing = false; }
          else delete wiz.giveKeys[k];
          renderStep();
        });
      });
      var gn = body.querySelector('#wiz-give-nothing');
      if (gn) {
        gn.addEventListener('change', function () {
          wiz.giveNothing = gn.checked;
          if (wiz.giveNothing) wiz.giveKeys = {};
          renderStep();
        });
      }
      var n1 = body.querySelector('#wiz-next-1');
      if (n1) {
        n1.addEventListener('click', function () {
          if (!wiz.giveNothing && Object.keys(wiz.giveKeys).length === 0) {
            SD.utils.showToast('Kies minstens één taak of vink "Niets weggeven" aan.', 'error');
            return;
          }
          wiz.step = 2;
          renderStep();
        });
      }
      body.querySelectorAll('[data-wiz-pick-b]').forEach(function (b) {
        b.addEventListener('click', function () {
          wiz.ontvangerId = b.getAttribute('data-wiz-pick-b');
          wiz.takeKeys = {};
          wiz.takeNothing = false;
          wiz.step = 3;
          renderStep();
        });
      });
      body.querySelectorAll('[data-wiz-take]').forEach(function (cb) {
        cb.addEventListener('change', function () {
          var k = cb.getAttribute('data-wiz-take');
          if (cb.checked) { wiz.takeKeys[k] = true; wiz.takeNothing = false; }
          else delete wiz.takeKeys[k];
          renderStep();
        });
      });
      var tn = body.querySelector('#wiz-take-nothing');
      if (tn) {
        tn.addEventListener('change', function () {
          wiz.takeNothing = tn.checked;
          if (wiz.takeNothing) wiz.takeKeys = {};
          renderStep();
        });
      }
      var n3 = body.querySelector('#wiz-next-3');
      if (n3) {
        n3.addEventListener('click', function () {
          var giveCount = wiz.giveNothing ? 0 : Object.keys(wiz.giveKeys).length;
          var takeCount = wiz.takeNothing ? 0 : Object.keys(wiz.takeKeys).length;
          if (!wiz.takeNothing && takeCount === 0) {
            SD.utils.showToast('Kies minstens één taak of vink "Ruilen zonder overname" aan.', 'error');
            return;
          }
          if (giveCount === 0 && takeCount === 0) {
            SD.utils.showToast('Beide kanten leeg mag niet. Kies minstens één taak om weg te geven of over te nemen.', 'error');
            return;
          }
          wiz.step = 4;
          renderStep();
        });
      }
      var back = body.querySelector('#wiz-back');
      if (back) {
        back.addEventListener('click', function () {
          wiz.step = Math.max(isAdmin ? 0 : 1, wiz.step - 1);
          renderStep();
        });
      }
      var sub = body.querySelector('#wiz-submit');
      if (sub) {
        sub.addEventListener('click', function () {
          if (usingFallbackPreview) {
            SD.utils.showToast('Voer eerst migration_ronde_2.sql uit in Supabase.', 'error');
            return;
          }
          var items = buildProposedItems();
          sub.disabled = true;
          sub.textContent = 'Opslaan…';
          SD.api
            .createRuilverzoek(wiz.ontvangerId, items, null, wiz.aanvragerId, isAdmin)
            .then(function () {
              SD.app.closeModal();
              SD.utils.showToast(isAdmin ? 'Admin-ruil direct vastgelegd!' : 'Ruilverzoek verstuurd!', 'success');
              SD.api.triggerNotificationEvent({
                event: isAdmin ? 'ruil_admin' : 'ruilverzoek',
                aanvrager_id: wiz.aanvragerId,
                ontvanger_id: wiz.ontvangerId,
                samenvatting: items.length + (items.length === 1 ? ' taak' : ' taken')
              });
              return loadState(null);
            })
            .catch(function (err) {
              sub.disabled = false;
              sub.textContent = isAdmin ? 'Direct vastleggen' : 'Ruilverzoek versturen';
              SD.utils.showToast(err.message || 'Ruilverzoek mislukt.', 'error');
            });
        });
      }
    }

    function buildProposedItems() {
      var items = [];
      if (!wiz.giveNothing) {
        var tasksA = getUpcoming12WeeksTasks(wiz.aanvragerId);
        tasksA.forEach(function (t) {
          if (wiz.giveKeys[t.key]) {
            items.push({
              week_maandag: t.week_maandag,
              taak_id: t.taak_id,
              taak_slug: t.taak_slug,
              taak_naam: t.taak_naam,
              van_huisgenoot_id: wiz.aanvragerId,
              naar_huisgenoot_id: wiz.ontvangerId
            });
          }
        });
      }
      if (!wiz.takeNothing) {
        var tasksB = getUpcoming12WeeksTasks(wiz.ontvangerId);
        tasksB.forEach(function (t) {
          if (wiz.takeKeys[t.key]) {
            items.push({
              week_maandag: t.week_maandag,
              taak_id: t.taak_id,
              taak_slug: t.taak_slug,
              taak_naam: t.taak_naam,
              van_huisgenoot_id: wiz.ontvangerId,
              naar_huisgenoot_id: wiz.aanvragerId
            });
          }
        });
      }
      return items;
    }

    renderStep();
  }

  function openSwapModal(weekMonday, myId) {
    openSwapWizard({ isAdmin: false, aanvragerId: myId });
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
    renderTakenPage: renderTakenPage,
    renderIpadHuistakenPage: renderIpadHuistakenPage,
    openTabletModal: openTabletModal,
    openCheckerModal: openCheckerModal,
    openIdentityModal: openIdentityModal,
    openSwapWizard: openSwapWizard,
    openTaskDescriptionModal: openTaskDescriptionModal,
    openAllDescriptionsModal: openAllDescriptionsModal,
    respondToActivityRsvp: respondToActivityRsvp,
    respondToSwapRequest: respondToSwapRequest,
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
