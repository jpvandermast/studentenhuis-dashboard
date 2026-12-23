/* ============================================================================
   Huize Simba — Agenda (Telefoon E1–E2 & Huis-iPad F5)
   - Telefoon: schakelaar Lijst / Maand / Prikkers + plusje
   - Lijst loopt 1 maand vooruit vanaf vandaag, met "Nog een maand"
   - Huis-iPad: grote maandkalender met titels in de dag + rechts vandaag & prikkers
   - Eigen kalender en scroll-snap tijdwiel (A3, behoudt bijv. 20:03!)
   - Verwijderen met 6s uitgesteld "Ongedaan maken" (H1, H2)
   ============================================================================ */

(function (global) {
  'use strict';

  var SD = global.SD || {};
  var activeSubtab = 'lijst'; // 'lijst' | 'maand' | 'prikker'
  var monthsAhead = 1;
  var calState = { year: 2026, month0: 11 };
  var selectedDay = '';

  function esc(str) { return SD.utils.escapeHtml(str); }
  function ic(name) { return SD.dsIcons.icon(name); }
  function tile(name, cat, extra) { return SD.dsIcons.tile(name, cat, extra); }
  function person(naam, kleur, extra) { return SD.dsIcons.person(naam, kleur, extra); }
  function shortDate(iso) { return SD.dsUi.formatShortDate(iso); }
  function relDate(iso, today) { return SD.dsUi.formatRelativeDate(iso, today); }

  function getToday() {
    var ht = SD.huistaken && SD.huistaken.getState ? SD.huistaken.getState() : null;
    return (ht && ht.amsterdam_date) || (SD.r06Logica ? SD.r06Logica.getAmsterdamDateParts().dateStr : '2026-12-22');
  }

  function addMonthsIso(iso, add) {
    var p = iso.split('-').map(Number);
    var d = new Date(p[0], p[1] - 1 + add, p[2], 12);
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  }

  function getHgMap() {
    var map = {};
    var ht = SD.huistaken && SD.huistaken.getState ? SD.huistaken.getState() : null;
    var r04 = SD.r04 && SD.r04.getState ? SD.r04.getState() : null;
    ((ht && ht.huisgenoten) || []).forEach(function (h) { map[h.id] = h; });
    ((r04 && r04.huisgenoten) || []).forEach(function (h) { map[h.id] = h; });
    return map;
  }

  function collectAllEvents(htState, r04State, isIpad, endIso) {
    var events = [];
    var today = getToday();
    var rangeEnd = endIso || addMonthsIso(today, 3);

    // Huisactiviteiten
    ((htState && htState.activiteiten) || []).forEach(function (a) {
      if (!a || !a.datum) return;
      events.push({
        kind: 'act',
        cat: 'b',
        icon: 'confetti',
        id: a.id,
        datum: a.datum,
        van: a.hele_dag ? '' : (a.start_tijd || ''),
        tot: a.hele_dag ? '' : (a.eind_tijd || ''),
        titel: a.titel,
        locatie: a.locatie || '',
        omschrijving: a.omschrijving || '',
        maker_id: a.gemaakt_door_id,
        raw: a
      });
    });

    // Samen eten polls
    ((r04State && r04State.eetpolls) || []).forEach(function (p) {
      if (!p || !p.datum) return;
      events.push({
        kind: 'eten',
        cat: 'b',
        icon: 'cooking-pot',
        id: p.id,
        datum: p.datum,
        van: '',
        tot: '',
        titel: p.wat || 'Samen eten',
        maker_id: p.maker_id,
        raw: p
      });
    });

    // Woonkamer reserveringen
    ((r04State && r04State.woonkamer_reserveringen) || []).forEach(function (w) {
      if (!w || !w.datum) return;
      events.push({
        kind: 'kamer',
        cat: 'b',
        icon: 'couch',
        id: w.id,
        datum: w.datum,
        van: w.start_tijd || '',
        tot: w.eind_tijd || '',
        titel: 'Woonkamer bezet',
        omschrijving: w.omschrijving || '',
        maker_id: w.maker_id,
        raw: w
      });
    });

    // Verjaardagen (B5: geen grap!)
    if (SD.r04Logica && r04State && Array.isArray(r04State.huisgenoten)) {
      var startBday = addMonthsIso(today, -1);
      SD.r04Logica.getBirthdaysInRange(r04State.huisgenoten, startBday, rangeEnd).forEach(function (b) {
        events.push({
          kind: 'jarig',
          cat: 'c',
          icon: 'cake',
          id: 'bday-' + b.huisgenoot.id + '-' + b.datum,
          datum: b.datum,
          van: '',
          tot: '',
          titel: b.huisgenoot.naam + ' is jarig',
          raw: b
        });
      });
    }

    // Persoonlijke taken op telefoon
    if (!isIpad && htState && htState.config && SD.huistaken && SD.huistaken.computeWeek) {
      var auth = SD.settings ? SD.settings.getAuthState() : {};
      var myId = auth.huisgenootId;
      if (myId) {
        var curMon = htState.huidige_week_maandag;
        for (var w = 0; w < 13; w++) {
          var mon = SD.roosterEngine.addDays(curMon, w * 7);
          var wd = SD.huistaken.computeWeek(htState, mon);
          var myTasks = (wd && wd.byPersonTasks && wd.byPersonTasks[myId]) || [];
          myTasks.forEach(function (mt) {
            events.push({
              kind: 'taak',
              cat: 'a',
              icon: SD.dsIcons.taskIcon(mt.taak.slug || mt.taak.naam, false),
              id: 'taak-' + mon + '-' + mt.taak.slug,
              datum: mon,
              van: '',
              tot: '',
              titel: SD.utils.capitalize(mt.taak.naam),
              raw: { taak: mt.taak, weekMonday: mon }
            });
          });
        }
      }
    }

    events.sort(function (a, b) {
      if (a.datum !== b.datum) return a.datum < b.datum ? -1 : 1;
      return String(a.van || '').localeCompare(String(b.van || ''));
    });
    return events;
  }

  function formatTimeRange(e) {
    if (!e.van) return '';
    return e.tot ? (e.van + ' tot ' + e.tot) : e.van;
  }

  function renderEventRow(e, withDate, isIpad, hgMap, today) {
    var parts = [];
    if (withDate) parts.push(relDate(e.datum, today));
    var tr = formatTimeRange(e);
    if (tr) parts.push(tr);
    if (e.kind === 'kamer' && e.maker_id && hgMap[e.maker_id]) parts.push(hgMap[e.maker_id].naam);
    else if (e.locatie) parts.push(e.locatie);
    if (e.kind === 'eten') parts.push('samen eten');
    if (e.kind === 'taak') parts.push('jouw taak');

    var right = '';
    if (!isIpad && (e.kind === 'act' || e.kind === 'eten')) {
      var auth = SD.settings ? SD.settings.getAuthState() : {};
      var myId = auth.huisgenootId;
      var list = e.kind === 'act' ? (e.raw.aanwezigheid || []) : (e.raw.antwoorden || []);
      var myRow = list.find(function (x) { return x.huisgenoot_id === myId; });
      if (myRow && myRow.status) {
        var lbl = myRow.status === 'ja' ? (e.kind === 'eten' ? 'Ja' : 'Erbij') : (myRow.status === 'misschien' ? 'Misschien' : 'Nee');
        right = '<span class="ds-sub">' + lbl + '</span>';
      } else {
        right = '<span class="open">Reageer</span>';
      }
    }

    if (e.kind === 'jarig') {
      return '<div class="ds-row">' + tile(e.icon, e.cat) +
        '<span class="grow"><span class="ds-item lijn">' + esc(e.titel) + '</span><span class="ds-sub">' + esc(parts.join(', ') || 'De hele dag') + '</span></span>' +
      '</div>';
    }
    return '<button type="button" class="ds-row" data-ag-ev="' + esc(e.kind + ':' + e.id) + '">' +
      tile(e.icon, e.cat) +
      '<span class="grow"><span class="ds-item lijn">' + esc(e.titel) + '</span><span class="ds-sub">' + esc(parts.join(', ') || 'De hele dag') + '</span></span>' +
      right + ic('caret-right') +
    '</button>';
  }

  function openActivityForm(opts) {
    var o = opts || {};
    var isIpad = o.mode === 'ipad';
    var existing = o.existing || null;
    var actor = o.actor || null;
    if (isIpad && !actor) {
      SD.r04.openWieBenJeModal(function (p) {
        openActivityForm(Object.assign({}, o, { actor: p }));
      });
      return;
    }

    var ht = SD.huistaken && SD.huistaken.getState ? SD.huistaken.getState() : null;
    var hgs = ((ht && ht.huisgenoten) || []).filter(function (h) { return h.actief !== false; });
    var state = {
      titel: existing ? existing.titel : '',
      datum: existing ? existing.datum : (o.initialDate || getToday()),
      van: existing && existing.start_tijd ? existing.start_tijd : '',
      tot: existing && existing.eind_tijd ? existing.eind_tijd : '',
      loc: existing ? (existing.locatie || '') : '',
      om: existing ? (existing.omschrijving || '') : '',
      genodigden: existing && Array.isArray(existing.genodigden) && existing.genodigden.length
        ? existing.genodigden.slice()
        : hgs.map(function (h) { return h.id; }),
      open: '',
      err: ''
    };

    function buildHtml() {
      var allSel = state.genodigden.length === hgs.length;
      return (
        (isIpad && actor ? '<p class="ds-sub">Als ' + esc(actor.naam) + '</p>' : '') +
        '<div class="ds-field"><label for="af-t">Wat</label><input id="af-t" maxlength="120" value="' + esc(state.titel) + '" placeholder="Huisavond" autocomplete="off"></div>' +
        '<div class="ds-field"><label>Datum</label>' +
          '<button type="button" class="ds-pick" data-af-open="datum" aria-expanded="' + (state.open === 'datum' ? 'true' : 'false') + '">' + ic('calendar-r') + '<span>' + esc(shortDate(state.datum)) + '</span></button>' +
          (state.open === 'datum' ? '<div class="ds-drop" id="af-cal-drop"></div>' : '') +
        '</div>' +
        '<div class="twee">' +
          '<div class="ds-field"><label>Van <span>hoeft niet</span></label><button type="button" class="ds-pick" data-af-open="van" aria-expanded="' + (state.open === 'van' ? 'true' : 'false') + '"><span class="num" id="af-lab-van">' + esc(state.van || 'Kies') + '</span></button></div>' +
          '<div class="ds-field"><label>Tot <span>hoeft niet</span></label><button type="button" class="ds-pick" data-af-open="tot" aria-expanded="' + (state.open === 'tot' ? 'true' : 'false') + '"><span class="num" id="af-lab-tot">' + esc(state.tot || 'Kies') + '</span></button></div>' +
        '</div>' +
        ((state.open === 'van' || state.open === 'tot') ? '<div class="ds-drop" id="af-wheel-drop"></div>' : '') +
        '<div class="ds-field"><label for="af-loc">Waar <span>hoeft niet</span></label><input id="af-loc" maxlength="80" value="' + esc(state.loc) + '" placeholder="Woonkamer" autocomplete="off"></div>' +
        '<div class="ds-field"><label>Voor wie</label>' +
          '<div class="ds-chips many" role="group">' +
            '<button type="button" id="af-all" aria-pressed="' + (allSel ? 'true' : 'false') + '">Iedereen</button>' +
            hgs.map(function (h) {
              var on = state.genodigden.indexOf(h.id) !== -1;
              return '<button type="button" data-af-hg="' + esc(h.id) + '" aria-pressed="' + (on ? 'true' : 'false') + '">' + esc(h.naam) + '</button>';
            }).join('') +
          '</div>' +
        '</div>' +
        '<div class="ds-field"><label for="af-om">Uitleg <span>hoeft niet</span></label><input id="af-om" maxlength="200" value="' + esc(state.om) + '" placeholder="Neem iets lekkers mee" autocomplete="off"></div>' +
        (state.err ? '<p class="ds-error" role="alert">' + esc(state.err) + '</p>' : '') +
        '<button type="button" class="ds-btn main wide knop" id="af-save">' + (existing ? 'Opslaan' : 'In de agenda zetten') + '</button>'
      );
    }

    function bind(body) {
      if (isIpad && SD.r04 && SD.r04.touchIpadIdentity) {
        body.addEventListener('pointerdown', SD.r04.touchIpadIdentity, { passive: true });
        body.addEventListener('input', SD.r04.touchIpadIdentity);
      }
      function sync() {
        var t = body.querySelector('#af-t');
        var l = body.querySelector('#af-loc');
        var m = body.querySelector('#af-om');
        if (t) state.titel = t.value;
        if (l) state.loc = l.value;
        if (m) state.om = m.value;
      }

      body.querySelectorAll('[data-af-open]').forEach(function (btn) {
        btn.addEventListener('click', function () {
          sync();
          var k = btn.getAttribute('data-af-open');
          state.open = state.open === k ? '' : k;
          if (state.open === 'van' && !state.van) state.van = '20:00';
          if (state.open === 'tot' && !state.tot) state.tot = '23:00';
          SD.dsUi.updatePanelContent(buildHtml(), bind);
        });
      });

      if (state.open === 'datum') {
        SD.dsUi.mountCalendar(body.querySelector('#af-cal-drop'), {
          selected: state.datum,
          minIso: getToday(),
          todayIso: getToday(),
          onChange: function (iso) {
            state.datum = iso;
            state.open = '';
            SD.dsUi.updatePanelContent(buildHtml(), bind);
          }
        });
      }

      if (state.open === 'van' || state.open === 'tot') {
        var key = state.open;
        SD.dsUi.mountTimeWheel(body.querySelector('#af-wheel-drop'), state[key] || '20:00', function (val) {
          state[key] = val;
          var lab = body.querySelector('#af-lab-' + key);
          if (lab) lab.textContent = val;
        });
      }

      body.querySelector('#af-all').addEventListener('click', function () {
        sync();
        state.genodigden = state.genodigden.length === hgs.length ? [hgs[0] && hgs[0].id].filter(Boolean) : hgs.map(function (h) { return h.id; });
        SD.dsUi.updatePanelContent(buildHtml(), bind);
      });

      body.querySelectorAll('[data-af-hg]').forEach(function (btn) {
        btn.addEventListener('click', function () {
          sync();
          var id = btn.getAttribute('data-af-hg');
          var idx = state.genodigden.indexOf(id);
          if (idx === -1) state.genodigden.push(id);
          else if (state.genodigden.length > 1) state.genodigden.splice(idx, 1);
          SD.dsUi.updatePanelContent(buildHtml(), bind);
        });
      });

      body.querySelector('#af-save').addEventListener('click', function () {
        var curActor = isIpad && SD.r04 && SD.r04.getIpadPickedPerson ? SD.r04.getIpadPickedPerson() : null;
        if (isIpad && !curActor) {
          SD.dsUi.closePanel();
          SD.dsUi.showToast('Kies opnieuw wie je bent');
          return;
        }
        sync();
        if (!state.titel.trim()) {
          state.err = 'Geef het een naam';
          SD.dsUi.updatePanelContent(buildHtml(), bind);
          return;
        }
        var payload = {
          id: existing ? existing.id : null,
          titel: state.titel.trim(),
          datum: state.datum,
          hele_dag: !state.van,
          start_tijd: state.van || null,
          eind_tijd: state.tot || null,
          locatie: state.loc.trim() || null,
          omschrijving: state.om.trim() || null,
          voor_iedereen: state.genodigden.length === hgs.length,
          genodigden: state.genodigden
        };
        var btn = body.querySelector('#af-save');
        btn.disabled = true;
        var req = isIpad
          ? SD.api.ipadCreateActiviteit(curActor.id, payload)
          : SD.api.saveActiviteit(payload);
        req.then(function (row) {
          if (!existing && row && row.id && SD.api.triggerNotificationEvent) {
            SD.api.triggerNotificationEvent({ event: 'activiteit_nieuw', activiteit_id: row.id }).catch(function () {});
          }
          return SD.huistaken && SD.huistaken.loadState ? SD.huistaken.loadState(null) : null;
        }).then(function () {
          SD.dsUi.closePanel();
          if (typeof o.onSaved === 'function') o.onSaved();
          SD.dsUi.showToast(existing ? 'Opgeslagen' : (payload.titel + ' staat op ' + shortDate(payload.datum)));
        }).catch(function (err) {
          btn.disabled = false;
          state.err = (err && err.message) || 'Opslaan mislukt.';
          SD.dsUi.updatePanelContent(buildHtml(), bind);
        });
      });
    }

    var pOpts = {
      title: existing ? 'Activiteit wijzigen' : 'Activiteit',
      html: buildHtml(),
      onRender: bind,
      onClose: function () { if (isIpad && SD.r04.clearIpadState) SD.r04.clearIpadState(); }
    };
    if (existing) SD.dsUi.pushPanel(pOpts);
    else SD.dsUi.openPanel(pOpts);
  }

  function openAddMenu(mode, onSaved) {
    var isIpad = mode === 'ipad';
    function showChoices(actor) {
      var optsPanel = {
        title: 'Toevoegen',
        html:
          (isIpad && actor ? '<p class="ds-sub">Als ' + esc(actor.naam) + '</p>' : '') +
          '<div>' +
            [['act', 'confetti', 'Activiteit', 'Iedereen kan zeggen of hij erbij is'],
             ['eten', 'cooking-pot', 'Samen eten', 'Vraag wie er mee-eet'],
             ['kamer', 'couch', 'Woonkamer', 'Reserveer de woonkamer'],
             ['prik', 'calendar-dots', 'Datumprikker', 'Zoek samen een dag']]
              .filter(function (item) { return !(isIpad && item[0] === 'prik'); })
              .map(function (item) {
              return '<button type="button" class="ds-row" data-ag-nw="' + item[0] + '">' +
                tile(item[1], 'b') +
                '<span class="grow"><span class="ds-item lijn">' + item[2] + '</span><span class="ds-sub">' + item[3] + '</span></span>' +
                ic('caret-right') +
              '</button>';
            }).join('') +
          '</div>',
        onRender: function (body) {
          body.querySelectorAll('[data-ag-nw]').forEach(function (btn) {
            btn.addEventListener('click', function () {
              var k = btn.getAttribute('data-ag-nw');
              if (k === 'act') openActivityForm({ mode: mode, actor: actor, onSaved: onSaved });
              else if (k === 'eten') SD.r04.openEetpollFormFlow({ mode: mode, actor: actor, onSaved: onSaved });
              else if (k === 'kamer') SD.r04.openWoonkamerFormFlow({ mode: mode, actor: actor, onSaved: onSaved });
              else if (k === 'prik') SD.datumprikker.openPrikkerForm({ mode: mode, onSaved: onSaved });
            });
          });
        },
        onClose: function () { if (isIpad && SD.r04.clearIpadState) SD.r04.clearIpadState(); }
      };
      SD.dsUi.openPanel(optsPanel);
    }

    if (isIpad) {
      SD.r04.openWieBenJeModal(showChoices);
    } else {
      showChoices(null);
    }
  }

  // --- Ronde 07: wie was erbij, wie drinkt mee en wat kost het ---

  function findActivity(actId) {
    var ht = SD.huistaken && SD.huistaken.getState ? SD.huistaken.getState() : null;
    return ((ht && ht.activiteiten) || []).find(function (a) { return a.id === actId; }) || null;
  }

  // Zolang migration_r07.sql niet is uitgevoerd, ontbreken deze velden.
  function kentDrinkers(act) { return !!(act && Array.isArray(act.drinkers) && Array.isArray(act.niet_drinkers)); }

  function actieveIds() {
    var ht = SD.huistaken && SD.huistaken.getState ? SD.huistaken.getState() : null;
    return ((ht && ht.huisgenoten) || []).map(function (h) { return h.id; });
  }

  function namenLijst(ids, hgMap) {
    var namen = ids.map(function (id) { return hgMap[id] && hgMap[id].naam; }).filter(Boolean);
    return namen.length > 1 ? namen.slice(0, -1).join(', ') + ' en ' + namen[namen.length - 1] : (namen[0] || '');
  }

  function renderDeelnemers(act, myId) {
    var hgMap = getHgMap();
    var groep = SD.r01Logic.getActivityDrinkers(act, actieveIds());
    var zonder = groep.groep.filter(function (id) { return groep.drinkers.indexOf(id) === -1; });
    var erbij = groep.niemandErbij ? [] : groep.groep.filter(function (id) { return hgMap[id]; });
    var bier = act.turf_aantal || 0;
    return '<h3 class="ds-item mt">Erbij<span class="ds-count num">' + erbij.length + '</span></h3>' +
      (groep.niemandErbij
        ? '<p class="ds-sub">Nog niemand. Bier wordt gedeeld door iedereen die is uitgenodigd' +
          (zonder.length ? ', behalve ' + esc(namenLijst(zonder, hgMap)) : '') + '.</p>'
        : '<div class="wieb">' + erbij.map(function (id) {
            var p = hgMap[id];
            return '<span>' + person(p.naam, p.kleur, 'kl') + esc(id === myId ? 'Jij' : p.naam) +
              (zonder.indexOf(id) !== -1 ? ' <span class="ds-sub">drinkt niet</span>' : '') + '</span>';
          }).join('') + '</div>') +
      (bier
        ? '<div class="ds-row smal">' + tile('beer-stein', 'a') +
            '<span class="grow"><span class="ds-item lijn">' + bier + ' bier geturfd</span>' +
            '<span class="ds-sub">Gedeeld door ' + act.drinkers.length + '</span></span>' +
            '<span class="ds-item num">' + esc(SD.utils.formatEuro(act.turf_centen || 0)) + '</span></div>' +
          (myId && typeof act.mijn_deel_centen === 'number'
            ? '<div class="ds-row smal"><span class="grow ds-item">' + (act.afgesloten_maand ? 'Jouw deel' : 'Jouw deel tot nu toe') + '</span>' +
              '<span class="ds-item num">' + esc(SD.utils.formatEuro(act.mijn_deel_centen)) + '</span></div>'
            : '')
        : '<p class="ds-sub">Nog geen bier geturfd.</p>');
  }

  // Knop voor de beheerder, of de uitleg waarom het niet meer kan.
  function renderDeelnemersKnop(act) {
    if (act.afgesloten_maand) {
      return '<p class="ds-sub mt">De maand ' + esc(act.afgesloten_maand) + ' is afgesloten. Wie erbij was en wie meedronk staat nu vast.</p>';
    }
    return '<button type="button" class="ds-btn soft wide knop" data-dn-open="' + esc(act.id) + '">Erbij en drinkers aanpassen</button>';
  }

  function openDeelnemersPanel(actId, onBack) {
    var bezig = false;

    function buildHtml() {
      var act = findActivity(actId);
      if (!act) return '<p class="ds-sub">Deze activiteit bestaat niet meer.</p>';
      if (act.afgesloten_maand) return renderDeelnemers(act, null) + renderDeelnemersKnop(act);
      var hgMap = getHgMap();
      var ids = actieveIds();
      var info = SD.r01Logic.getActivityDrinkers(act, ids);
      var erbij = info.niemandErbij ? [] : info.groep;
      var kiesbaar = ids.concat(erbij.filter(function (id) { return ids.indexOf(id) === -1 && hgMap[id]; }));
      return '<p class="ds-sub">' + esc(act.titel + ', ' + shortDate(act.datum)) + '</p>' +
        '<h3 class="ds-item mt">Erbij<span class="ds-count num">' + erbij.length + '</span></h3>' +
        '<div class="ds-chips many mt" role="group" aria-label="Wie was erbij">' + kiesbaar.map(function (id) {
          return '<button type="button" data-dn-erbij="' + esc(id) + '" aria-pressed="' + (erbij.indexOf(id) !== -1 ? 'true' : 'false') + '">' + esc(hgMap[id].naam) + '</button>';
        }).join('') + '</div>' +
        '<h3 class="ds-item mt">Drinkt mee<span class="ds-count num">' + info.drinkers.length + '</span></h3>' +
        (info.niemandErbij ? '<p class="ds-sub">Niemand staat op erbij. Dan telt iedereen mee die is uitgenodigd.</p>' : '') +
        '<div>' + info.groep.filter(function (id) { return hgMap[id]; }).map(function (id) {
          var p = hgMap[id];
          var drinkt = info.drinkers.indexOf(id) !== -1;
          return '<div class="ds-row smal">' + person(p.naam, p.kleur, 'kl') + '<span class="grow lijn">' + esc(p.naam) + '</span>' +
            '<div class="ds-choice klein" data-v="' + (drinkt ? 'yes' : 'no') + '" role="group" aria-label="' + esc(p.naam) + ' drinkt mee"><i></i>' +
              '<button type="button" data-dn-drinkt="' + esc(id) + '" data-dn-val="1" aria-pressed="' + drinkt + '">Ja</button>' +
              '<button type="button" data-dn-drinkt="' + esc(id) + '" data-dn-val="" aria-pressed="' + !drinkt + '">Nee</button>' +
            '</div></div>';
        }).join('') + '</div>';
    }

    function zet(hgId, erbij, drinkt) {
      if (bezig) return;
      var geenNet = 'Geen internet. Aanpassen kan weer zodra je verbinding hebt.';
      if (navigator.onLine === false || (SD.app && SD.app.isOnline && !SD.app.isOnline())) {
        SD.dsUi.showToast(geenNet, { isError: true });
        return;
      }
      bezig = true;
      var ht = SD.huistaken.getState();
      var klaar = function (fout) {
        bezig = false;
        // Is het paneel intussen gesloten of verlaten, teken dan niets over iets anders heen.
        if (document.querySelector('[data-dn-paneel="' + actId + '"]')) SD.dsUi.updatePanelContent(paneelHtml(), bind);
        if (fout) SD.dsUi.showToast(fout, { isError: true });
      };
      SD.api.r07ZetDeelnemer(actId, hgId, erbij, drinkt).then(function () {
        // Met een week erbij haalt loadState altijd opnieuw op, ook als er al een verzoek loopt.
        return SD.huistaken.loadState(ht.huidige_week_maandag).then(function () { klaar(); }, function () {
          klaar('Opgeslagen, maar verversen lukte niet.');
        });
      }).catch(function (err) {
        klaar(SD.utils.isNetworkError(err) ? geenNet : ((err && err.message) || 'Opslaan mislukt.'));
      });
    }

    function paneelHtml() { return '<div data-dn-paneel="' + esc(actId) + '">' + buildHtml() + '</div>'; }

    function bind(body) {
      body.querySelectorAll('[data-dn-erbij]').forEach(function (btn) {
        btn.addEventListener('click', function () {
          zet(btn.getAttribute('data-dn-erbij'), btn.getAttribute('aria-pressed') !== 'true', null);
        });
      });
      body.querySelectorAll('[data-dn-drinkt]').forEach(function (btn) {
        btn.addEventListener('click', function () {
          if (btn.getAttribute('aria-pressed') === 'true') return;
          zet(btn.getAttribute('data-dn-drinkt'), null, !!btn.getAttribute('data-dn-val'));
        });
      });
    }

    SD.dsUi.pushPanel({
      title: 'Deelnemers',
      html: paneelHtml(),
      onRender: bind,
      onClose: function (hoe) { if (hoe === 'back' && typeof onBack === 'function') onBack(); }
    });
  }

  function openEventDetail(e, isIpad, onChanged) {
    if (!e || e.kind === 'jarig') return;
    if (e.kind === 'taak') {
      if (SD.huistaken && SD.huistaken.openTaskDescriptionModal) {
        SD.huistaken.openTaskDescriptionModal(e.raw.taak, e.raw.weekMonday);
      }
      return;
    }

    var hgMap = getHgMap();
    var auth = SD.settings ? SD.settings.getAuthState() : {};
    var myId = isIpad ? null : auth.huisgenootId;
    var isAdmin = !!auth.isAdmin;
    var canManage = isAdmin || (!isIpad && myId && e.maker_id === myId);
    var maker = hgMap[e.maker_id];
    var today = getToday();

    var isQuestion = e.kind === 'act' || e.kind === 'eten';

    // Een activiteit laat na elke wijziging de nieuwste lijst en bedragen zien.
    function verversActiviteit() {
      var vers = findActivity(e.id);
      if (!vers) return;
      e.raw = vers;
      SD.dsUi.updatePanelContent(buildHtml(), bind);
    }

    function buildHtml() {
      var choices = e.kind === 'eten'
        ? [['yes', 'Ja'], ['maybe', 'Misschien'], ['no', 'Nee']]
        : [['yes', 'Erbij'], ['no', 'Niet erbij']];
      var ansList = e.kind === 'act' ? (e.raw.aanwezigheid || []) : (e.kind === 'eten' ? (e.raw.antwoorden || []) : []);
      var myRow = myId ? ansList.find(function (x) { return x.huisgenoot_id === myId; }) : null;
      var myVal = myRow ? (myRow.status === 'ja' ? 'yes' : (myRow.status === 'misschien' ? 'maybe' : 'no')) : '';
      var yesPeople = ansList.filter(function (x) { return x.status === 'ja'; }).map(function (x) { return hgMap[x.huisgenoot_id]; }).filter(Boolean);

      return (
        '<div class="feit">' + ic('calendar-r') + '<span>' + esc(relDate(e.datum, today) + (formatTimeRange(e) ? ', ' + formatTimeRange(e) : '')) + '</span></div>' +
        (e.locatie ? '<div class="feit">' + ic('pin') + '<span>' + esc(e.locatie) + '</span></div>' : '') +
        (maker ? '<div class="feit">' + person(maker.naam, maker.kleur, 'kl') + '<span>' + (maker.id === myId ? 'Door jou' : ('Door ' + esc(maker.naam))) + '</span></div>' : '') +
        (e.omschrijving ? '<p class="omsch">' + esc(e.omschrijving) + '</p>' : '') +
        (isQuestion && !isIpad && !e.raw.afgesloten_maand
          ? '<div class="ds-choice' + (e.kind === 'eten' ? ' drie' : '') + '" style="margin:16px 0" data-v="' + myVal + '" id="evd-choice" role="group">' +
              '<i></i>' +
              choices.map(function (c) {
                return '<button type="button" data-evd-val="' + c[0] + '" aria-pressed="' + (myVal === c[0] ? 'true' : 'false') + '">' + c[1] + '</button>';
              }).join('') +
            '</div>'
          : '') +
        (e.kind === 'act' && kentDrinkers(e.raw)
          ? renderDeelnemers(e.raw, myId) + (e.raw.afgesloten_maand || (isAdmin && !isIpad)
              ? renderDeelnemersKnop(e.raw)
              : (isIpad ? '<p class="ds-sub mt">Antwoorden doe je op je telefoon.</p>' : ''))
          : isQuestion
          ? '<h3 class="ds-item mt">' + (e.kind === 'eten' ? 'Eten mee' : 'Erbij') + '<span class="ds-count num">' + yesPeople.length + '</span></h3>' +
            '<div class="wieb">' + yesPeople.map(function (p) { return '<span>' + person(p.naam, p.kleur, 'kl') + esc(p.id === myId ? 'Jij' : p.naam) + '</span>'; }).join('') + '</div>' +
            (isIpad ? '<p class="ds-sub">Antwoorden doe je op je telefoon.</p>' : '')
          : '') +
        (canManage
          ? '<div class="half knop"><button type="button" class="ds-btn calm" id="evd-edit">Wijzigen</button><button type="button" class="ds-btn danger" style="min-height:46px" id="evd-del">Verwijderen</button></div>'
          : '')
      );
    }

    SD.dsUi.openPanel({
      title: e.titel,
      html: buildHtml(),
      onRender: bind
    });

    function bind(body) {
      body.querySelectorAll('[data-evd-val]').forEach(function (btn) {
        btn.addEventListener('click', function () {
          var v = btn.getAttribute('data-evd-val');
          var grp = body.querySelector('#evd-choice');
          grp.setAttribute('data-v', v);
          var req = e.kind === 'eten'
            ? SD.api.respondEetpoll(e.id, v === 'yes' ? 'ja' : (v === 'maybe' ? 'misschien' : 'nee')).then(function () { return SD.r04.loadState(true); })
            : SD.api.setActiviteitAanwezigheid(e.id, v === 'yes' ? 'ja' : 'nee').then(function () { return SD.huistaken.loadState(null); });
          req.then(function () {
            if (typeof onChanged === 'function') onChanged();
            if (e.kind === 'act' && grp.isConnected) verversActiviteit();
          })
            .catch(function (err) {
              // Niet gelukt: zet de keuze terug op wat er echt is opgeslagen.
              if (e.kind === 'act' && grp.isConnected) verversActiviteit();
              SD.dsUi.showToast((err && err.message) || 'Opslaan mislukt.', { isError: true });
            });
        });
      });

      var wieBtn = body.querySelector('[data-dn-open]');
      if (wieBtn) wieBtn.addEventListener('click', function () { openDeelnemersPanel(e.id, verversActiviteit); });

      var editBtn = body.querySelector('#evd-edit');
      if (editBtn) {
        editBtn.addEventListener('click', function () {
          if (e.kind === 'act') openActivityForm({ mode: isIpad ? 'ipad' : 'mobiel', existing: e.raw, onSaved: onChanged });
          else if (e.kind === 'eten') SD.r04.openEetpollFormFlow({ mode: isIpad ? 'ipad' : 'mobiel', existing: e.raw, onSaved: onChanged });
          else if (e.kind === 'kamer') SD.r04.openWoonkamerFormFlow({ mode: isIpad ? 'ipad' : 'mobiel', existing: e.raw, onSaved: onChanged });
        });
      }

      var delBtn = body.querySelector('#evd-del');
      if (delBtn) {
        delBtn.addEventListener('click', function () {
          var ht = SD.huistaken.getState();
          var r04 = SD.r04.getState();
          var arr = e.kind === 'act' ? (ht.activiteiten || []) : (e.kind === 'eten' ? (r04.eetpolls || []) : (r04.woonkamer_reserveringen || []));
          var idx = arr.findIndex(function (x) { return x.id === e.id; });
          if (idx === -1) return;
          var removed = arr.splice(idx, 1)[0];
          SD.dsUi.closePanel();
          if (typeof onChanged === 'function') onChanged();
          SD.dsUi.showToast('Uit de agenda gehaald', {
            onUndo: function () {
              arr.splice(idx, 0, removed);
              if (typeof onChanged === 'function') onChanged();
            },
            onCommit: function () {
              if (e.kind === 'act') return SD.api.deleteActiviteit(e.id);
              if (e.kind === 'eten') return SD.api.deleteEetpoll(e.id);
              return SD.api.deleteWoonkamerReservering(e.id);
            },
            onRollback: function () {
              arr.splice(idx, 0, removed);
              if (typeof onChanged === 'function') onChanged();
            }
          });
        });
      }
    }
  }

  function openActivityDetailById(actId) {
    var ht = SD.huistaken && SD.huistaken.getState ? SD.huistaken.getState() : null;
    var act = ((ht && ht.activiteiten) || []).find(function (a) { return a.id === actId; });
    if (!act) return;
    openEventDetail({
      kind: 'act', cat: 'b', icon: 'confetti', id: act.id, datum: act.datum,
      van: act.hele_dag ? '' : (act.start_tijd || ''), tot: act.hele_dag ? '' : (act.eind_tijd || ''),
      titel: act.titel, locatie: act.locatie || '', omschrijving: act.omschrijving || '',
      maker_id: act.gemaakt_door_id, raw: act
    }, false, function () { if (SD.app && SD.app.renderAll) SD.app.renderAll(); });
  }

  function renderAgendaPage(container, opts) {
    if (!container) return;
    var o = opts || {};
    var isIpad = o.mode === 'ipad';
    if (o.subtab && (o.subtab === 'lijst' || o.subtab === 'maand' || o.subtab === 'prikker')) {
      activeSubtab = o.subtab;
    }

    var ht = SD.huistaken && SD.huistaken.getState ? SD.huistaken.getState() : null;
    var r04 = SD.r04 && SD.r04.getState ? SD.r04.getState() : null;
    if (!r04 && SD.r04 && SD.r04.loadState && navigator.onLine !== false) {
      SD.r04.loadState(false).catch(function () {});
    }
    if (!ht) {
      SD.huistaken.showLoadingOrError(container, 'Agenda');
      return;
    }

    var today = getToday();
    if (!selectedDay) selectedDay = today;
    if (!calState.year) {
      calState.year = parseInt(today.slice(0, 4), 10);
      calState.month0 = parseInt(today.slice(5, 7), 10) - 1;
    }
    var hgMap = getHgMap();
    var offline = SD.app && SD.app.isOnline && !SD.app.isOnline();
    var endIso = addMonthsIso(today, monthsAhead);
    var allEvents = collectAllEvents(ht, r04, isIpad, addMonthsIso(today, 4));

    if (isIpad) {
      var dayEvents = allEvents.filter(function (e) { return e.datum === selectedDay; });
      var openPrikkers = ((ht && ht.prikkers) || []).filter(function (p) { return p.status === 'open'; });
      container.innerHTML =
        '<header class="ds-top"><h1 class="ds-title">Agenda</h1><span class="sp"></span><button type="button" class="ds-btn main" id="ag-ipad-add">Toevoegen</button></header>' +
        (offline ? SD.dsUi.renderOfflineBanner() : '') +
        '<div class="kol">' +
          '<div class="ds-card" id="ag-ipad-cal"></div>' +
          '<aside>' +
            '<h2 class="ds-section" style="margin-top:0">' + esc(relDate(selectedDay, today)) + '</h2>' +
            (dayEvents.length
              ? '<div class="ds-list">' + dayEvents.map(function (e) { return renderEventRow(e, false, true, hgMap, today); }).join('') + '</div>'
              : '<p class="ds-sub">Niets gepland.</p>') +
            (openPrikkers.length
              ? '<h2 class="ds-section">Datumprikkers</h2><div class="ds-list">' +
                openPrikkers.map(function (p) {
                  var cnt = {};
                  (p.antwoorden || []).forEach(function (a) { cnt[a.huisgenoot_id] = true; });
                  return '<button type="button" class="ds-row" data-ag-pr="' + esc(p.id) + '">' +
                    tile('calendar-dots', 'b') +
                    '<span class="grow"><span class="ds-item lijn">' + esc(p.titel) + '</span><span class="ds-sub">' + Object.keys(cnt).length + ' van ' + ((ht.huisgenoten || []).length || 11) + ' ingevuld</span></span>' +
                  '</button>';
                }).join('') + '</div>'
              : '') +
          '</aside>' +
        '</div>';

      SD.dsUi.mountCalendar(container.querySelector('#ag-ipad-cal'), {
        selected: selectedDay,
        todayIso: today,
        calClass: 'groot',
        dayExtra: function (iso) {
          var evs = allEvents.filter(function (e) { return e.datum === iso; });
          var chips = evs.slice(0, 2).map(function (e) {
            return '<em class="' + e.cat + '">' + esc(e.titel.replace('Woonkamer bezet', 'Woonkamer')) + '</em>';
          }).join('');
          return chips + (evs.length > 2 ? '<em>en ' + (evs.length - 2) + ' meer</em>' : '');
        },
        onChange: function (iso) {
          selectedDay = iso;
          renderAgendaPage(container, { mode: 'ipad' });
        }
      });

      container.querySelector('#ag-ipad-add').addEventListener('click', function () {
        openAddMenu('ipad', function () { if (SD.app && SD.app.renderAll) SD.app.renderAll(); });
      });
      container.querySelectorAll('[data-ag-ev]').forEach(function (btn) {
        btn.addEventListener('click', function () {
          var key = btn.getAttribute('data-ag-ev');
          var found = allEvents.find(function (e) { return (e.kind + ':' + e.id) === key; });
          if (found) openEventDetail(found, true, function () { if (SD.app && SD.app.renderAll) SD.app.renderAll(); });
        });
      });
      container.querySelectorAll('[data-ag-pr]').forEach(function (btn) {
        btn.addEventListener('click', function () {
          var id = btn.getAttribute('data-ag-pr');
          var pr = (ht.prikkers || []).find(function (p) { return p.id === id; });
          if (pr) SD.datumprikker.openPrikkerDetail(pr, ht, { mode: 'ipad' });
        });
      });
      return;
    }

    // Telefoon
    var segHtml = SD.ui.renderSegmentedBar({
      items: [
        { id: 'lijst', label: 'Lijst' },
        { id: 'maand', label: 'Maand' },
        { id: 'prikker', label: 'Prikkers' }
      ],
      activeId: activeSubtab,
      attrName: 'data-ag-seg',
      ariaLabel: 'Agendaweergave'
    });

    var contentHtml = '';
    if (activeSubtab === 'lijst') {
      var listEvs = allEvents.filter(function (e) { return e.datum >= today && e.datum <= endIso; });
      if (!listEvs.length) {
        contentHtml = SD.dsUi.renderEmptyState('calendar-blank', 'Nog niets gepland', 'Zet iets in de agenda met het plusje.');
      } else {
        var curMon = ht.huidige_week_maandag || today;
        var groups = {};
        listEvs.forEach(function (e) {
          var w = Math.floor((new Date(e.datum + 'T12:00') - new Date(curMon + 'T12:00')) / 604800000 + 0.01);
          if (!groups[w]) groups[w] = [];
          groups[w].push(e);
        });
        contentHtml = Object.keys(groups).sort(function (a, b) { return (+a) - (+b); }).map(function (w, i) {
          var wNum = +w;
          var lbl = wNum === 0 ? 'Deze week' : (wNum === 1 ? 'Volgende week' : ('Week van ' + shortDate(SD.roosterEngine.addDays(curMon, wNum * 7)).slice(3)));
          return '<h2 class="ds-section"' + (i ? '' : ' style="margin-top:4px"') + '>' + esc(lbl) + '</h2>' +
            '<div class="ds-list">' + groups[w].map(function (e) { return renderEventRow(e, true, false, hgMap, today); }).join('') + '</div>';
        }).join('') +
        (monthsAhead < 4 ? '<button type="button" class="ds-btn calm wide" style="margin-top:20px" id="ag-more-month">Nog een maand</button>' : '');
      }
    } else if (activeSubtab === 'maand') {
      var selEvs = allEvents.filter(function (e) { return e.datum === selectedDay; });
      contentHtml =
        '<div class="ds-card" id="ag-phone-cal"></div>' +
        '<h2 class="ds-section">' + esc(relDate(selectedDay, today)) + '</h2>' +
        (selEvs.length
          ? '<div class="ds-list">' + selEvs.map(function (e) { return renderEventRow(e, false, false, hgMap, today); }).join('') + '</div>'
          : '<p class="ds-sub">Niets gepland.</p>');
    } else {
      contentHtml = '<div id="ag-prikkers-root"></div>';
    }

    container.innerHTML =
      '<header class="ds-top"><h1 class="ds-title">Agenda</h1><span class="sp"></span>' +
        '<button type="button" class="ds-plus" id="ag-add-btn" aria-label="Toevoegen">' + ic('plus') + '</button>' +
      '</header>' +
      (offline ? SD.dsUi.renderOfflineBanner() : '') +
      segHtml +
      contentHtml;

    SD.ui.bindSegmentedBar(container, 'data-ag-seg', function (next) {
      activeSubtab = next;
      renderAgendaPage(container, { mode: 'mobiel' });
    });

    container.querySelector('#ag-add-btn').addEventListener('click', function () {
      openAddMenu('mobiel', function () { if (SD.app && SD.app.renderAll) SD.app.renderAll(); });
    });

    var moreBtn = container.querySelector('#ag-more-month');
    if (moreBtn) {
      moreBtn.addEventListener('click', function () {
        monthsAhead++;
        renderAgendaPage(container, { mode: 'mobiel' });
      });
    }

    if (activeSubtab === 'maand') {
      SD.dsUi.mountCalendar(container.querySelector('#ag-phone-cal'), {
        selected: selectedDay,
        todayIso: today,
        calClass: 'vol',
        dayExtra: function (iso) {
          var cats = [];
          allEvents.forEach(function (e) {
            if (e.datum === iso && cats.indexOf(e.cat) === -1) cats.push(e.cat);
          });
          return '<em>' + cats.map(function (c) { return '<i class="' + c + '"></i>'; }).join('') + '</em>';
        },
        onChange: function (iso) {
          selectedDay = iso;
          renderAgendaPage(container, { mode: 'mobiel' });
        }
      });
    }

    if (activeSubtab === 'prikker') {
      SD.datumprikker.render(container.querySelector('#ag-prikkers-root'), ht, { mode: 'mobiel' });
    }

    container.querySelectorAll('[data-ag-ev]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var key = btn.getAttribute('data-ag-ev');
        var found = allEvents.find(function (e) { return (e.kind + ':' + e.id) === key; });
        if (found) openEventDetail(found, false, function () { if (SD.app && SD.app.renderAll) SD.app.renderAll(); });
      });
    });
  }

  SD.agenda = {
    renderAgendaPage: renderAgendaPage,
    setSubtab: function (t) { activeSubtab = t; },
    openAddMenu: openAddMenu,
    openActivityForm: openActivityForm,
    openActivityDetailById: openActivityDetailById,
    collectAllEvents: collectAllEvents,
    renderEventRow: renderEventRow,
    getHgMap: getHgMap,
    openEventDetail: openEventDetail,
    findActivity: findActivity,
    kentDrinkers: kentDrinkers,
    renderDeelnemers: renderDeelnemers,
    renderDeelnemersKnop: renderDeelnemersKnop,
    openDeelnemersPanel: openDeelnemersPanel
  };

  global.SD = SD;
})(window);
