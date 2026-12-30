/* ============================================================================
   Huize Simba — MacBook Beheerweergave (G1, G2, G2b, G3, G4, H1–H3)
   - Zijbalk links (236px): Overzicht, Huis, Turven, Planning, App (12 items)
   - Gegevens in .ds-table; klik/Enter op regel opent 400px zijpaneel rechts
   - Volledige G4-functiepariteit met het oude adminpaneel
   - Verwijderen met 6s uitgesteld "Ongedaan maken" (H1, H2)
   - Bevestiging vooraf alleen bij onomkeerbaar (maand afsluiten, wachtwoord
     terugzetten, account maken) (H3)
   ============================================================================ */

(function (global) {
  'use strict';

  var SD = global.SD || {};
  var activeSection = 'over';
  var weekOffset = 0;
  var cache = {
    producten: [],
    huisgenoten: [],
    accounts: [],
    recentTurven: [],
    voorraadMutaties: [],
    maanden: [],
    closeLogs: [],
    personalMailLogs: [],
    meldingLogs: [],
    deletedBakTijden: [],
    deletedBakAvailable: true
  };
  var cacheLoaded = false;

  var NAV_GROUPS = [
    { title: '', items: [['over', 'Overzicht', 'house-simple']] },
    { title: 'Huis', items: [['hg', 'Huisgenoten', 'users'], ['mshop', 'Boodschappen', 'basket']] },
    { title: 'Turven', items: [['mturf', 'Turven', 'beer-stein'], ['prod', 'Drankjes', 'pint-glass'], ['maandA', 'Maand afsluiten', 'envelope'], ['many', 'Anytimers', 'lightning'], ['mbak', 'Bak tijden', 'timer']] },
    { title: 'Planning', items: [['mtaken', 'Taken', 'broom'], ['mag', 'Agenda', 'calendar-blank']] },
    { title: 'App', items: [['mmeld', 'Meldingen', 'bell-f'], ['minst', 'Instellingen', 'gear']] }
  ];

  var PALETTE = ['#D96B27', '#C85A7C', '#4CAF72', '#3F83A8', '#D99B26', '#2F9E8F', '#5D9B59', '#C98A3A', '#B5633F', '#6B8E7A', '#A67C52'];

  function esc(str) { return SD.utils.escapeHtml(str); }
  function ic(name) { return SD.dsIcons.icon(name); }
  function tile(name, cat, extra) { return SD.dsIcons.tile(name, cat, extra); }
  function person(naam, kleur, extra) { return SD.dsIcons.person(naam, kleur, extra); }
  function mp(naam, kleur) { return '<span class="mp">' + person(naam, kleur, 'kl') + esc(naam) + '</span>'; }
  function eur(c) { return SD.utils.formatEuro(c || 0); }
  function shortDate(iso) { return SD.dsUi.formatShortDate(String(iso || '').slice(0, 10)); }
  function cap(s) { return s ? s.charAt(0).toUpperCase() + s.slice(1) : ''; }

  // Namen staan in de gekoppelde tabel (sd_producten.naam), niet in de rij zelf.
  function naamUit(gekoppeld, anders) { return (gekoppeld && gekoppeld.naam) || anders; }

  function turfWieHtml(t, hMap) {
    if (!t.huisgenoot_id && t.activiteit_id) {
      var titel = t.sd_activiteiten && t.sd_activiteiten.titel;
      return '<span class="mp">' + tile('confetti', 'b') + esc(titel || 'Huisactiviteit') + '</span>';
    }
    var hg = hMap[t.huisgenoot_id];
    return mp(naamUit(t.sd_huisgenoten, hg ? hg.naam : '?'), hg ? hg.kleur : '#888');
  }

  function turfWatHtml(t) {
    var wat = esc(naamUit(t.sd_producten, 'Drankje')) + (t.aantal !== 1 ? ' × ' + t.aantal : '');
    // De database bewaart elke gewone turf als 'tablet', dus alleen de uitzonderingen zeggen iets.
    var label = { admin_correctie: 'Correctie', offline: 'Offline' }[t.bron];
    return (t.ongedaan_op ? '<s class="ds-sub">' + wat + '</s> <span class="ds-small">Ongedaan</span>' : wat) +
      (label ? ' <span class="open">' + label + '</span>' : '');
  }

  function maandTitel(m) {
    var naam = SD.dsUi.DUTCH_MONTHS_LONG[m.maand - 1];
    return naam ? cap(naam) + ' ' + m.jaar : m.maand_sleutel;
  }

  function maandRegels(m) {
    var hMap = hgMap();
    var plek = function (r) { return hMap[r.huisgenoot_id] ? hMap[r.huisgenoot_id].volgorde : 999; };
    return (m.sd_maandoverzicht_regels || []).slice().sort(function (a, b) {
      return plek(a) - plek(b) || a.huisgenoot_naam.localeCompare(b.huisgenoot_naam);
    });
  }

  function header(title, buttonsHtml, sub) {
    return '<header class="ds-top"><div><h1 class="ds-title">' + esc(title) + '</h1>' + (sub ? '<p class="ds-sub">' + esc(sub) + '</p>' : '') + '</div><span class="sp"></span>' + (buttonsHtml || '') + '</header>';
  }

  function tableHtml(cols, rowsHtml, emptyText) {
    return '<div class="ds-card tabel"><table class="ds-table"><thead><tr>' +
      cols.map(function (c) { return '<th scope="col">' + esc(c) + '</th>'; }).join('') +
      '</tr></thead><tbody>' +
      (rowsHtml || ('<tr><td colspan="' + cols.length + '" class="ds-sub">' + esc(emptyText || 'Nog niets') + '</td></tr>')) +
      '</tbody></table></div>';
  }

  function loadAdminCache() {
    var safe = function (p, fallback) { return p ? p.catch(function () { return fallback; }) : Promise.resolve(fallback); };
    return Promise.all([
      safe(SD.api.adminFetchAllProducten(), []),
      safe(SD.api.adminFetchAllHuisgenoten(), []),
      safe(SD.api.adminFetchAccountsStatus(), []),
      safe(SD.api.adminFetchRecentTurven(25), []),
      safe(SD.api.adminFetchRecentVoorraadMutaties(20), []),
      safe(SD.api.adminFetchMaandoverzichten(), []),
      safe(SD.api.adminFetchMaandafsluitingLogs(), []),
      safe(SD.api.adminFetchPersoonlijkeMailLogs(), []),
      safe(SD.api.adminFetchMeldingLogs(40), []),
      SD.api.r06AdminGetDeletedBakTijden
        ? SD.api.r06AdminGetDeletedBakTijden().then(function (r) { cache.deletedBakAvailable = true; return r || []; }).catch(function (err) {
            if (SD.api.isMissingRpcError && SD.api.isMissingRpcError(err)) cache.deletedBakAvailable = false;
            return [];
          })
        : Promise.resolve([])
    ]).then(function (res) {
      cache.producten = res[0] || [];
      cache.huisgenoten = res[1] || [];
      cache.accounts = res[2] || [];
      cache.recentTurven = res[3] || [];
      cache.voorraadMutaties = res[4] || [];
      cache.maanden = res[5] || [];
      cache.closeLogs = res[6] || [];
      cache.personalMailLogs = res[7] || [];
      cache.meldingLogs = res[8] || [];
      cache.deletedBakTijden = res[9] || [];
      cacheLoaded = true;
      return cache;
    });
  }

  function renderRail() {
    var rail = document.getElementById('macbook-rail');
    if (!rail) return;
    rail.innerHTML =
      '<div class="merk">Huize Simba<span>Beheer</span></div>' +
      NAV_GROUPS.map(function (g) {
        return (g.title ? '<h3>' + esc(g.title) + '</h3>' : '') +
          g.items.map(function (it) {
            var isAct = activeSection === it[0];
            return '<button type="button" data-mb-nav="' + it[0] + '"' + (isAct ? ' aria-current="page"' : '') + '>' +
              ic(it[2]) + '<span>' + esc(it[1]) + '</span>' +
            '</button>';
          }).join('');
      }).join('');

    rail.querySelectorAll('[data-mb-nav]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        SD.dsUi.closePanel();
        activeSection = btn.getAttribute('data-mb-nav');
        render();
      });
    });
  }

  function getAccFor(hgId) {
    return (cache.accounts || []).find(function (a) { return a.huisgenoot_id === hgId; }) || null;
  }

  function hgMap() {
    var m = {};
    (cache.huisgenoten || []).forEach(function (h) { m[h.id] = h; });
    var ht = SD.huistaken && SD.huistaken.getState ? SD.huistaken.getState() : null;
    ((ht && ht.huisgenoten) || []).forEach(function (h) { if (!m[h.id]) m[h.id] = h; });
    return m;
  }

  function refreshAll() {
    return Promise.all([
      loadAdminCache(),
      SD.app && SD.app.refreshState ? SD.app.refreshState(false) : Promise.resolve(),
      SD.huistaken && SD.huistaken.loadState ? SD.huistaken.loadState(null).catch(function () {}) : Promise.resolve(),
      SD.r04 && SD.r04.loadState ? SD.r04.loadState(true).catch(function () {}) : Promise.resolve(),
      SD.bakTijden && SD.bakTijden.loadState ? SD.bakTijden.loadState(true).catch(function () {}) : Promise.resolve(),
      SD.anytimers && SD.anytimers.loadState ? SD.anytimers.loadState(true).catch(function () {}) : Promise.resolve()
    ]).then(function () { render(); });
  }

  // --- 1. Overzicht (G2, G2b) ---
  function renderOverzicht(main) {
    var dash = SD.offline ? SD.offline.getEffectiveState() : null;
    var ht = SD.huistaken ? SD.huistaken.getState() : null;
    var r04 = SD.r04 ? SD.r04.getState() : null;
    var activeHgs = (cache.huisgenoten || []).filter(function (h) { return h.actief !== false; });
    var noAcc = activeHgs.filter(function (h) { var a = getAccFor(h.id); return !a || !a.has_auth_user; });
    var noBday = activeHgs.filter(function (h) { return h.verjaardag_dag == null || h.verjaardag_maand == null; });
    var maandTot = (dash && dash.maandtotaal) || { totaal_aantal: 0, totaal_centen: 0 };
    var maandNaam = (dash && dash.huidige_maand && dash.huidige_maand.maand_naam) || 'deze maand';

    var curMon = ht ? ht.huidige_week_maandag : null;
    var doneCount = 0;
    var openNames = [];
    var hMap = hgMap();
    var totalTasks = 0;
    if (ht && curMon && SD.huistaken && SD.huistaken.getWeekTaskStatuses) {
      var wsOv = SD.huistaken.getWeekTaskStatuses(ht, curMon, true);
      totalTasks = wsOv.checkableTotal;
      doneCount = wsOv.checkableDone;
      wsOv.rows.forEach(function (r) {
        if (r.taak.is_checker || r.isKlaar) return;
        if (hMap[r.ownerId] && openNames.indexOf(hMap[r.ownerId].naam) === -1) {
          openNames.push(hMap[r.ownerId].naam);
        }
      });
    }

    var todayIso = (ht && ht.amsterdam_date) || (SD.r06Logica ? SD.r06Logica.getAmsterdamDateParts().dateStr : '');
    var upcoming = (SD.agenda && SD.agenda.collectAllEvents)
      ? SD.agenda.collectAllEvents(ht, r04, true).filter(function (e) { return e.datum >= todayIso; }).slice(0, 6)
      : [];

    main.innerHTML =
      header('Overzicht', '', shortDate(todayIso)) +
      '<div class="m3">' +
        '<section class="ds-card"><h2>Te doen</h2><div>' +
          (noAcc.length ? '<button type="button" class="ds-row" id="ov-noacc">' + tile('users', 'a') + '<span class="grow"><span class="ds-item lijn">' + noAcc.length + ' zonder account</span><span class="ds-sub">' + esc(noAcc.map(function (h) { return h.naam; }).join(', ')) + '</span></span>' + ic('caret-right') + '</button>' : '') +
          // G2b: /api/monthly-close staat in vercel.json op main (0 1 1 * *)
          '<button type="button" class="ds-row" id="ov-close">' + tile('envelope', 'c') + '<span class="grow"><span class="ds-item lijn">' + esc(cap(maandNaam)) + ' afsluiten</span><span class="ds-sub">Gaat vanzelf op de 1e</span></span>' + ic('caret-right') + '</button>' +
          (noBday.length ? '<button type="button" class="ds-row" id="ov-bday">' + tile('cake', 'c') + '<span class="grow"><span class="ds-item lijn">' + noBday.length + ' verjaardag' + (noBday.length > 1 ? 'en missen' : ' mist') + '</span><span class="ds-sub">' + esc(noBday.map(function (h) { return h.naam; }).join(', ')) + '</span></span>' + ic('caret-right') + '</button>' : '') +
        '</div></section>' +
        '<section class="ds-card"><h2>Taken deze week</h2><p class="groot num">' + doneCount + '<span> van ' + (totalTasks || 0) + ' klaar</span></p>' +
          '<div class="balk"><i style="width:' + (totalTasks ? Math.round(doneCount / totalTasks * 100) : 0) + '%"></i></div>' +
          '<p class="ds-sub">Nog open: ' + esc(openNames.join(', ') || 'niemand') + '</p></section>' +
        '<section class="ds-card"><h2>' + esc(cap(maandNaam)) + '</h2><p class="groot num">' + esc(eur(maandTot.totaal_centen)) + '</p>' +
          '<p class="ds-sub">' + maandTot.totaal_aantal + ' drankjes</p>' +
          '<button type="button" class="ds-btn soft" id="ov-jaar" style="margin-top:14px">Jaaroverzicht</button></section>' +
      '</div>' +
      '<div class="m2">' +
        '<section><h2 class="ds-section">Laatst geturfd</h2>' +
          tableHtml(['Wie', 'Wat', 'Wanneer'], (cache.recentTurven || []).slice(0, 6).map(function (t) {
            return '<tr><td>' + turfWieHtml(t, hMap) + '</td><td>' + turfWatHtml(t) + '</td><td>' + esc(SD.utils.formatDutchDateTime(t.created_at)) + '</td></tr>';
          }).join(''), 'Nog geen turven') +
        '</section>' +
        '<section><h2 class="ds-section">Komt eraan</h2><div class="ds-list">' +
          (upcoming.length
            ? upcoming.map(function (e) {
                return '<div class="ds-row">' + tile(e.icon, e.cat) + '<span class="grow"><span class="ds-item lijn">' + esc(e.titel) + '</span><span class="ds-sub">' + esc(shortDate(e.datum)) + '</span></span></div>';
              }).join('')
            : '<p class="ds-sub" style="padding:16px 0">Niets gepland</p>') +
        '</div></section>' +
      '</div>';

    var na = main.querySelector('#ov-noacc'); if (na) na.addEventListener('click', function () { activeSection = 'hg'; render(); });
    var cl = main.querySelector('#ov-close'); if (cl) cl.addEventListener('click', function () { activeSection = 'maandA'; render(); });
    var bd = main.querySelector('#ov-bday'); if (bd) bd.addEventListener('click', function () { activeSection = 'hg'; render(); });
    main.querySelector('#ov-jaar').addEventListener('click', function () { SD.jaaroverzicht.open(); });
  }

  // --- 2. Huisgenoten (G4 volledig) ---
  function renderHuisgenoten(main) {
    var list = cache.huisgenoten || [];
    var activeCount = list.filter(function (h) { return h.actief !== false; }).length;
    var rows = list.map(function (h) {
      var acc = getAccFor(h.id);
      var bday = (h.verjaardag_dag != null && h.verjaardag_maand != null && SD.r04Logica)
        ? SD.r04Logica.formatBirthdayDutch(h.verjaardag_dag, h.verjaardag_maand)
        : '<span class="ds-missing">Ontbreekt</span>';
      return '<tr>' +
        '<td><button type="button" class="ds-open" data-hg-open="' + esc(h.id) + '">' + mp(h.naam, h.kleur) + '</button></td>' +
        '<td class="wrap-anywhere">' + (acc && acc.email ? esc(acc.email) : '<span class="ds-missing">Ontbreekt</span>') + '</td>' +
        '<td>' + (acc && acc.has_auth_user ? '<span class="klaar">Actief</span>' : '<span class="open">Nog geen</span>') + '</td>' +
        '<td>' + bday + (h.actief === false ? ' <span class="ds-small">(uit huis)</span>' : '') + '</td>' +
      '</tr>';
    }).join('');

    main.innerHTML = header('Huisgenoten', '<button type="button" class="ds-btn main" id="hg-add-btn">Huisgenoot toevoegen</button>', activeCount + ' actief') +
      tableHtml(['Naam', 'E-mail', 'Account', 'Jarig'], rows, 'Geen huisgenoten');

    main.querySelector('#hg-add-btn').addEventListener('click', function () { openHgPanel(null); });
    main.querySelectorAll('[data-hg-open]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var h = list.find(function (x) { return x.id === btn.getAttribute('data-hg-open'); });
        if (h) openHgPanel(h);
      });
    });
  }

  function openHgPanel(hg) {
    var isNew = !hg;
    var acc = hg ? getAccFor(hg.id) : null;
    var state = {
      naam: hg ? hg.naam : '',
      email: acc ? (acc.email || '') : '',
      dag: hg && hg.verjaardag_dag != null ? String(hg.verjaardag_dag) : '',
      maand: hg && hg.verjaardag_maand != null ? String(hg.verjaardag_maand) : '',
      kleur: hg ? (hg.kleur || PALETTE[0]) : PALETTE[0],
      volgorde: hg ? (hg.volgorde || 1) : ((cache.huisgenoten.length || 0) + 1),
      actief: hg ? (hg.actief !== false) : true
    };

    function buildHtml() {
      return (
        '<div class="ds-field"><label for="mhg-naam">Naam</label><input id="mhg-naam" value="' + esc(state.naam) + '"></div>' +
        '<div class="ds-field"><label for="mhg-email">E-mail</label><input id="mhg-email" type="email" value="' + esc(state.email) + '" placeholder="naam@voorbeeld.nl"></div>' +
        (!isNew
          ? '<div class="twee">' +
              '<div class="ds-field"><label for="mhg-dag">Verjaardag dag</label><input id="mhg-dag" inputmode="numeric" value="' + esc(state.dag) + '" placeholder="14"></div>' +
              '<div class="ds-field"><label for="mhg-mnd">Maand (1–12)</label><input id="mhg-mnd" inputmode="numeric" value="' + esc(state.maand) + '" placeholder="5"></div>' +
            '</div>' +
            '<div class="ds-field"><label for="mhg-volg">Volgorde</label><input id="mhg-volg" inputmode="numeric" value="' + esc(state.volgorde) + '"></div>'
          : '') +
        '<div class="ds-field"><label>Kleur</label><div class="kleuren">' +
          PALETTE.map(function (k) {
            return '<button type="button" data-mhg-k="' + k + '" style="--k:' + k + '" aria-pressed="' + (state.kleur === k ? 'true' : 'false') + '" aria-label="Kleur ' + k + '"></button>';
          }).join('') +
        '</div></div>' +
        (!isNew
          ? '<button type="button" class="ds-row mt" role="switch" aria-checked="' + (state.actief ? 'true' : 'false') + '" id="mhg-actief">' +
              '<span class="grow"><span class="ds-item lijn">Woont hier</span><span class="ds-sub">Oude turven blijven bewaard</span></span><span class="ds-toggle"></span>' +
            '</button>'
          : '') +
        '<button type="button" class="ds-btn main wide knop" id="mhg-save">' + (isNew ? 'Toevoegen' : 'Opslaan') + '</button>' +
        (!isNew
          ? '<div class="half">' +
              (acc && acc.has_auth_user
                ? '<button type="button" class="ds-btn calm" id="mhg-reset">Wachtwoord terugzetten</button>'
                : '<button type="button" class="ds-btn calm" id="mhg-mkacc">Account maken</button>') +
            '</div>'
          : '')
      );
    }

    function bind(body) {
      function sync() {
        var n = body.querySelector('#mhg-naam'); if (n) state.naam = n.value.trim();
        var e = body.querySelector('#mhg-email'); if (e) state.email = e.value.trim();
        var d = body.querySelector('#mhg-dag'); if (d) state.dag = d.value.trim();
        var m = body.querySelector('#mhg-mnd'); if (m) state.maand = m.value.trim();
        var v = body.querySelector('#mhg-volg'); if (v) state.volgorde = parseInt(v.value, 10) || state.volgorde;
      }
      body.querySelectorAll('[data-mhg-k]').forEach(function (b) {
        b.addEventListener('click', function () { sync(); state.kleur = b.getAttribute('data-mhg-k'); SD.dsUi.updatePanelContent(buildHtml(), bind); });
      });
      var actBtn = body.querySelector('#mhg-actief');
      if (actBtn) actBtn.addEventListener('click', function () { sync(); state.actief = !state.actief; SD.dsUi.updatePanelContent(buildHtml(), bind); });

      body.querySelector('#mhg-save').addEventListener('click', function () {
        sync();
        if (!state.naam) { SD.dsUi.showToast('Vul een naam in.', { isError: true }); return; }
        var payload = {
          id: hg ? hg.id : null,
          naam: state.naam,
          kleur: state.kleur,
          volgorde: Number(state.volgorde) || 1,
          actief: state.actief
        };
        var btnSave = body.querySelector('#mhg-save');
        btnSave.disabled = true;
        SD.api.adminSaveHuisgenoot(payload)
          .then(function (saved) {
            var id = (saved && saved.id) || (hg && hg.id);
            var errs = [];
            var jobs = [];
            if (id && state.email !== (acc ? acc.email || '' : '')) {
              jobs.push(SD.api.adminSetHuisgenootEmail(id, state.email || null).catch(function (err) {
                errs.push('e-mail (' + ((err && err.message) || 'mislukt') + ')');
              }));
            }
            if (id && !isNew && state.dag && state.maand) {
              jobs.push(SD.api.adminSetVerjaardag(id, Number(state.dag), Number(state.maand)).catch(function (err) {
                errs.push('verjaardag (' + ((err && err.message) || 'mislukt') + ')');
              }));
            }
            return Promise.all(jobs).then(function () { return errs; });
          })
          .then(function (errs) {
            btnSave.disabled = false;
            if (errs && errs.length) {
              SD.dsUi.showToast('Deels opgeslagen, mislukt: ' + errs.join(', '), { isError: true });
              return refreshAll();
            }
            SD.dsUi.closePanel();
            SD.dsUi.showToast('Huisgenoot opgeslagen');
            return refreshAll();
          })
          .catch(function (err) {
            btnSave.disabled = false;
            SD.dsUi.showToast((err && err.message) || 'Opslaan mislukt.', { isError: true });
          });
      });

      var mkBtn = body.querySelector('#mhg-mkacc');
      if (mkBtn) mkBtn.addEventListener('click', function () {
        sync();
        if (!state.email || state.email.indexOf('@') === -1) {
          SD.dsUi.showToast('Vul eerst een geldig e-mailadres in.', { isError: true });
          return;
        }
        SD.dsUi.confirmIrreversible({
          title: 'Account maken?',
          body: 'Er wordt een account gemaakt voor ' + state.email + ' met startwachtwoord huizesimba.',
          confirmLabel: 'Account maken',
          onConfirm: function () {
            var saveEmail = state.email !== (acc ? acc.email || '' : '')
              ? SD.api.adminSetHuisgenootEmail(hg.id, state.email)
              : Promise.resolve();
            return saveEmail
              .then(function () { return SD.api.adminCreateAccount(hg.id, state.email); })
              .then(function () {
                SD.dsUi.showToast('Account gemaakt voor ' + hg.naam);
                return refreshAll();
              });
          }
        });
      });

      var rsBtn = body.querySelector('#mhg-reset');
      if (rsBtn) rsBtn.addEventListener('click', function () {
        SD.dsUi.confirmIrreversible({
          title: 'Wachtwoord terugzetten?',
          body: 'Het wachtwoord van ' + hg.naam + ' wordt teruggezet naar huizesimba.',
          confirmLabel: 'Wachtwoord terugzetten',
          danger: true,
          onConfirm: function () {
            return SD.api.adminResetPassword(hg.id).then(function () {
              SD.dsUi.showToast('Wachtwoord teruggezet naar huizesimba');
            });
          }
        });
      });
    }

    SD.dsUi.openPanel({ title: isNew ? 'Huisgenoot toevoegen' : hg.naam, html: buildHtml(), onRender: bind });
  }

  // --- 3. Boodschappen (G4) ---
  function renderBoodschappen(main) {
    var r04 = SD.r04 && SD.r04.getState ? SD.r04.getState() : null;
    var items = (r04 && r04.boodschappen) || [];
    var hMap = hgMap();
    var openCnt = items.filter(function (b) { return !b.gekocht_op; }).length;
    var rows = items.map(function (b) {
      var owner = hMap[b.toegevoegd_door_id] || { naam: '?', kleur: '#888' };
      return '<tr>' +
        '<td><b>' + esc(b.product) + '</b></td>' +
        '<td class="num">' + (b.aantal || 1) + '</td>' +
        '<td>' + mp(owner.naam, owner.kleur) + '</td>' +
        '<td>' + (b.gekocht_op ? '<span class="klaar">Gekocht</span>' : '<span class="open">Nog nodig</span>') + '</td>' +
        '<td style="text-align:right"><button type="button" class="ds-icon-btn" data-mb-shop-del="' + esc(b.id) + '" aria-label="Verwijderen">' + ic('trash') + '</button></td>' +
      '</tr>';
    }).join('');
    main.innerHTML = header('Boodschappen', '<button type="button" class="ds-btn main" id="mb-shop-add">Toevoegen</button>', openCnt + ' op de lijst') +
      tableHtml(['Wat', 'Aantal', 'Van', 'Status', ''], rows, 'Alles in huis');

    main.querySelector('#mb-shop-add').addEventListener('click', function () {
      SD.dsUi.openPanel({
        title: 'Boodschap toevoegen',
        html: '<div class="ds-field"><label for="msa-p">Product</label><input id="msa-p" maxlength="60"></div>' +
          '<div class="ds-field"><label for="msa-a">Aantal</label><input id="msa-a" inputmode="numeric" value="1"></div>' +
          '<button type="button" class="ds-btn main wide knop" id="msa-ok">Toevoegen</button>',
        onRender: function (body) {
          body.querySelector('#msa-ok').addEventListener('click', function () {
            var prod = body.querySelector('#msa-p').value.trim();
            var cnt = parseInt(body.querySelector('#msa-a').value, 10) || 1;
            if (!prod) return;
            SD.api.addBoodschap(prod, cnt)
              .then(function () { SD.dsUi.closePanel(); SD.dsUi.showToast(prod + ' staat op de lijst'); return refreshAll(); })
              .catch(function (err) { SD.dsUi.showToast((err && err.message) || 'Toevoegen mislukt.', { isError: true }); });
          });
        }
      });
    });

    main.querySelectorAll('[data-mb-shop-del]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var id = btn.getAttribute('data-mb-shop-del');
        var idx = items.findIndex(function (x) { return x.id === id; });
        if (idx === -1) return;
        var removed = items.splice(idx, 1)[0];
        renderBoodschappen(main);
        SD.dsUi.showToast(removed.product + ' is van de lijst', {
          onUndo: function () { items.splice(idx, 0, removed); renderBoodschappen(main); },
          onCommit: function () { return SD.api.deleteBoodschap(id); },
          onRollback: function () { items.splice(idx, 0, removed); renderBoodschappen(main); }
        });
      });
    });
  }

  // --- 4. Turven & Voorraad (G4) ---
  function renderTurven(main) {
    var dash = SD.offline ? SD.offline.getEffectiveState() : null;
    var voorraadActief = SD.productKeuze.isVoorraadActief(dash);
    var hMap = hgMap();
    var rows = (cache.recentTurven || []).map(function (t) {
      return '<tr>' +
        '<td>' + turfWieHtml(t, hMap) + '</td>' +
        '<td>' + turfWatHtml(t) + '</td>' +
        '<td>' + esc(SD.utils.formatDutchDateTime(t.created_at)) + '</td>' +
        '<td style="text-align:right">' + (t.ongedaan_op ? '' : '<button type="button" class="ds-icon-btn" data-mb-turf-del="' + esc(t.id) + '" aria-label="Turf weghalen">' + ic('trash') + '</button>') + '</td>' +
      '</tr>';
    }).join('');

    var voorraadHtml = '';
    if (voorraadActief) {
      voorraadHtml = '<h2 class="ds-section">Voorraad tellen</h2>' +
        tableHtml(['Product', 'Voorraad', ''], (cache.producten || []).map(function (p) {
          return '<tr><td><button type="button" class="ds-open" data-mb-vr="' + esc(p.id) + '">' + esc(p.naam) + '</button></td><td class="num">' + (p.voorraad || 0) + '</td><td></td></tr>';
        }).join('')) +
        '<h2 class="ds-section">Laatste voorraadwijzigingen</h2>' +
        tableHtml(['Product', 'Aantal', 'Wanneer', 'Notitie'], (cache.voorraadMutaties || []).slice(0, 10).map(function (m) {
          return '<tr><td>' + esc(naamUit(m.sd_producten, 'Drankje')) + '</td><td class="num">' + (m.aantal_delta > 0 ? '+' : '') + m.aantal_delta + '</td><td>' + esc(SD.utils.formatDutchDateTime(m.created_at)) + '</td><td>' + esc(m.notitie || '') + '</td></tr>';
        }).join(''), 'Geen wijzigingen');
    }

    main.innerHTML = header('Turven', '<button type="button" class="ds-btn main" id="mb-corr-btn">Correctie maken</button>', 'Laatste ' + (cache.recentTurven || []).length + ' turven') +
      tableHtml(['Wie', 'Wat', 'Wanneer', ''], rows, 'Nog geen turven') +
      voorraadHtml;

    main.querySelector('#mb-corr-btn').addEventListener('click', openCorrectiePanel);
    main.querySelectorAll('[data-mb-turf-del]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var id = btn.getAttribute('data-mb-turf-del');
        var turf = cache.recentTurven.find(function (t) { return t.id === id; });
        if (!turf) return;
        turf.ongedaan_op = new Date().toISOString();
        renderTurven(main);
        SD.dsUi.showToast('Turf weggehaald', {
          onUndo: function () { turf.ongedaan_op = null; renderTurven(main); },
          onCommit: function () { return SD.api.adminUndoTurf(id); },
          onRollback: function () { turf.ongedaan_op = null; renderTurven(main); }
        });
      });
    });
    main.querySelectorAll('[data-mb-vr]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var p = cache.producten.find(function (x) { return x.id === btn.getAttribute('data-mb-vr'); });
        if (!p) return;
        SD.dsUi.openPanel({
          title: 'Voorraad: ' + p.naam,
          html: '<div class="ds-field"><label for="vr-exact">Exact geteld aantal</label><input id="vr-exact" inputmode="numeric" value="' + (p.voorraad || 0) + '"></div>' +
            '<div class="ds-field"><label for="vr-note">Notitie</label><input id="vr-note" placeholder="Geteld"></div>' +
            '<button type="button" class="ds-btn main wide knop" id="vr-save">Voorraad opslaan</button>',
          onRender: function (body) {
            body.querySelector('#vr-save').addEventListener('click', function () {
              var n = parseInt(body.querySelector('#vr-exact').value, 10);
              var note = body.querySelector('#vr-note').value.trim() || 'Geteld';
              if (isNaN(n) || n < 0) return;
              SD.api.adminSetVoorraad(p.id, n, note)
                .then(function () { SD.dsUi.closePanel(); SD.dsUi.showToast('Voorraad opgeslagen'); return refreshAll(); })
                .catch(function (err) { SD.dsUi.showToast((err && err.message) || 'Opslaan mislukt.', { isError: true }); });
            });
          }
        });
      });
    });
  }

  function openCorrectiePanel() {
    var activeHgs = (cache.huisgenoten || []).filter(function (h) { return h.actief !== false; });
    var activeProds = (cache.producten || []).filter(function (p) { return p.actief !== false; });
    var st = { hgId: activeHgs[0] ? activeHgs[0].id : '', prodId: activeProds[0] ? activeProds[0].id : '', n: 1, reden: '' };
    function build() {
      return '<div class="ds-field"><label>Wie</label><div class="ds-chips one">' +
          activeHgs.map(function (h) { return '<button type="button" data-cr-h="' + esc(h.id) + '" aria-pressed="' + (st.hgId === h.id ? 'true' : 'false') + '">' + esc(h.naam) + '</button>'; }).join('') +
        '</div></div>' +
        '<div class="ds-field"><label>Wat</label><div class="ds-chips one">' +
          activeProds.map(function (p) { return '<button type="button" data-cr-p="' + esc(p.id) + '" aria-pressed="' + (st.prodId === p.id ? 'true' : 'false') + '">' + esc(p.naam) + '</button>'; }).join('') +
        '</div></div>' +
        '<div class="ds-field"><label>Aantal erbij of eraf</label><div class="stap">' +
          '<button type="button" id="cr-min">' + ic('minus') + '</button><output class="num">' + (st.n > 0 ? '+' : '') + st.n + '</output><button type="button" id="cr-plus">' + ic('plus') + '</button>' +
        '</div></div>' +
        '<div class="ds-field"><label for="cr-r">Waarom <span>hoeft niet</span></label><input id="cr-r" value="' + esc(st.reden) + '" placeholder="Dubbel geturfd"></div>' +
        '<button type="button" class="ds-btn main wide knop" id="cr-save">Correctie opslaan</button>';
    }
    function bind(body) {
      var rEl = body.querySelector('#cr-r');
      body.querySelectorAll('[data-cr-h]').forEach(function (b) { b.addEventListener('click', function () { st.reden = rEl.value; st.hgId = b.getAttribute('data-cr-h'); SD.dsUi.updatePanelContent(build(), bind); }); });
      body.querySelectorAll('[data-cr-p]').forEach(function (b) { b.addEventListener('click', function () { st.reden = rEl.value; st.prodId = b.getAttribute('data-cr-p'); SD.dsUi.updatePanelContent(build(), bind); }); });
      body.querySelector('#cr-min').addEventListener('click', function () { st.reden = rEl.value; st.n = Math.max(-99, st.n - 1); SD.dsUi.updatePanelContent(build(), bind); });
      body.querySelector('#cr-plus').addEventListener('click', function () { st.reden = rEl.value; st.n = Math.min(99, st.n + 1); SD.dsUi.updatePanelContent(build(), bind); });
      body.querySelector('#cr-save').addEventListener('click', function () {
        if (!st.n || !st.hgId || !st.prodId) return;
        SD.api.adminCorrectieTurf(st.hgId, st.prodId, st.n, rEl.value.trim() || 'Correctie').then(function () {
          SD.dsUi.closePanel();
          SD.dsUi.showToast('Correctie opgeslagen');
          return refreshAll();
        }).catch(function (err) { SD.dsUi.showToast((err && err.message) || 'Mislukt.', { isError: true }); });
      });
    }
    SD.dsUi.openPanel({ title: 'Correctie maken', html: build(), onRender: bind });
  }

  // --- 5. Drankjes & Voorraad aan/uit (G4) ---
  function renderDrankjes(main) {
    var dash = SD.offline ? SD.offline.getEffectiveState() : null;
    var voorraadActief = SD.productKeuze.isVoorraadActief(dash);
    var rows = (cache.producten || []).map(function (p) {
      return '<tr>' +
        '<td><button type="button" class="ds-open" data-pr-open="' + esc(p.id) + '">' +
          '<span class="mp">' + tile(SD.dsIcons.drinkIcon(p.naam), 'a') + esc(p.naam) + '</span>' +
        '</button></td>' +
        '<td class="num">' + esc(eur(p.prijs_centen)) + '</td>' +
        '<td>' + (p.is_standaard ? '<span class="klaar">Standaard</span>' : (p.actief === false ? '<span class="ds-sub">Uit gebruik</span>' : 'In gebruik')) + '</td>' +
      '</tr>';
    }).join('');
    main.innerHTML = header('Drankjes', '<button type="button" class="ds-btn main" id="pr-add">Drankje toevoegen</button>') +
      tableHtml(['Naam', 'Prijs', 'Status'], rows, 'Geen drankjes') +
      '<h2 class="ds-section">Voorraad</h2><div class="ds-list">' +
        '<button type="button" class="ds-row" role="switch" aria-checked="' + (voorraadActief ? 'true' : 'false') + '" id="pr-vr-tog">' +
          '<span class="grow"><span class="ds-item lijn">Voorraad bijhouden</span><span class="ds-sub">Staat dit uit, dan zie je nergens voorraad. De aantallen blijven bewaard.</span></span>' +
          '<span class="ds-toggle"></span>' +
        '</button>' +
      '</div>';

    main.querySelector('#pr-add').addEventListener('click', function () { openProductPanel(null); });
    main.querySelectorAll('[data-pr-open]').forEach(function (b) {
      b.addEventListener('click', function () {
        var p = cache.producten.find(function (x) { return x.id === b.getAttribute('data-pr-open'); });
        if (p) openProductPanel(p);
      });
    });
    main.querySelector('#pr-vr-tog').addEventListener('click', function () {
      SD.api.adminSetVoorraadBijhouden(!voorraadActief)
        .then(function () { return refreshAll(); })
        .catch(function (err) { SD.dsUi.showToast((err && err.message) || 'Opslaan mislukt.', { isError: true }); });
    });
  }

  function openProductPanel(prod) {
    var isNew = !prod;
    var todayIso = SD.r06Logica ? SD.r06Logica.getAmsterdamDateParts().dateStr : '';
    var selectedIso = todayIso;
    var dateTouched = false;
    var calOpen = false;
    var minIso = null;
    var maxIso = todayIso;
    var priceRpcAvailable = !isNew && !!(SD.api && SD.api.r08PreviewPrijswijziging);
    var previewSeq = 0;

    function formatVanafLabel(iso, vandaag) {
      if (!iso || iso === vandaag) return 'Vandaag (' + shortDate(iso || vandaag) + ')';
      return shortDate(iso);
    }

    function renderPreviewBox(el, data, currentCenten) {
      if (!el) return;
      if (!data) { el.innerHTML = ''; return; }
      var samePrice = data.nieuwe_prijs_centen === currentCenten;
      var isToday = data.geldt_vanaf === data.vandaag;
      if (samePrice && isToday && !dateTouched) {
        el.innerHTML = '';
        return;
      }
      var n = data.aantal_drankjes || 0;
      var rijen = data.aantal_rijen || 0;
      var v = data.verschil_centen || 0;
      var kop = rijen === 0
        ? (samePrice ? 'Alles vanaf die dag heeft deze prijs al' : 'Alleen nieuwe turven krijgen deze prijs')
        : (n + ' ' + (n === 1 ? 'drankje krijgt' : 'drankjes krijgen') + ' de nieuwe prijs');
      var sub = rijen === 0
        ? 'Er verandert niets aan eerdere turven. Afgesloten maanden veranderen niet.'
        : ((v !== 0 ? ('Het huis betaalt samen ' + eur(Math.abs(v)) + ' ' + (v > 0 ? 'meer' : 'minder') + '. ') : '') + 'Afgesloten maanden veranderen niet.');
      el.innerHTML = '<div class="prijsgevolg"><b>' + esc(kop) + '</b><span class="ds-sub">' + esc(sub) + '</span></div>';
    }

    SD.dsUi.openPanel({
      title: isNew ? 'Drankje toevoegen' : prod.naam,
      html:
        '<div class="ds-field"><label for="mp-naam">Naam</label><input id="mp-naam" value="' + esc(prod ? prod.naam : '') + '"></div>' +
        '<div class="ds-field"><label for="mp-prijs">Prijs (€)</label><input id="mp-prijs" inputmode="decimal" value="' + esc(prod ? SD.utils.formatCentenInput(prod.prijs_centen) : '1,00') + '"></div>' +
        (!isNew
          ? '<div class="ds-field" id="mp-vanaf-wrap">' +
              '<label>Geldt vanaf</label>' +
              '<button type="button" class="ds-pick" id="mp-vanaf-pick" aria-expanded="false">' +
                ic('calendar-blank') +
                '<span id="mp-vanaf-lbl">' + esc(formatVanafLabel(selectedIso, todayIso)) + '</span>' +
              '</button>' +
              '<div class="ds-drop hidden" id="mp-vanaf-cal"></div>' +
            '</div>' +
            '<div id="mp-prijsgevolg"></div>'
          : '') +
        '<div class="twee">' +
          '<div class="ds-field"><label for="mp-verp">Verpakking</label><input id="mp-verp" inputmode="numeric" value="' + (prod ? prod.standaard_verpakking || 24 : 24) + '"></div>' +
          '<div class="ds-field"><label for="mp-drem">Drempel</label><input id="mp-drem" inputmode="numeric" value="' + (prod ? prod.lage_voorraad_drempel || 12 : 12) + '"></div>' +
        '</div>' +
        '<div class="ds-field"><label for="mp-volg">Volgorde</label><input id="mp-volg" inputmode="numeric" value="' + (prod ? prod.volgorde || 1 : (cache.producten.length + 1)) + '"></div>' +
        '<button type="button" class="ds-btn main wide knop" id="mp-save">' + (isNew ? 'Toevoegen' : 'Opslaan') + '</button>' +
        (!isNew
          ? '<div class="half">' +
              (!prod.is_standaard && prod.actief !== false ? '<button type="button" class="ds-btn calm" id="mp-def">Maak standaard</button>' : '') +
              '<button type="button" class="ds-btn calm" id="mp-tog">' + (prod.actief === false ? 'Herstellen' : 'Uit gebruik') + '</button>' +
            '</div>'
          : ''),
      onRender: function (body) {
        var prijsInput = body.querySelector('#mp-prijs');
        var vanafWrap = body.querySelector('#mp-vanaf-wrap');
        var vanafPick = body.querySelector('#mp-vanaf-pick');
        var vanafLbl = body.querySelector('#mp-vanaf-lbl');
        var vanafCal = body.querySelector('#mp-vanaf-cal');
        var previewEl = body.querySelector('#mp-prijsgevolg');

        function mountVanafCal() {
          if (!vanafCal) return;
          SD.dsUi.mountCalendar(vanafCal, {
            selected: selectedIso || maxIso,
            todayIso: maxIso,
            minIso: minIso,
            maxIso: maxIso,
            onChange: function (iso) {
              selectedIso = iso;
              dateTouched = true;
              calOpen = false;
              vanafCal.classList.add('hidden');
              if (vanafPick) vanafPick.setAttribute('aria-expanded', 'false');
              if (vanafLbl) vanafLbl.textContent = formatVanafLabel(selectedIso, maxIso);
              requestPreview();
            }
          });
        }

        function requestPreview() {
          if (isNew || !priceRpcAvailable) return;
          var centen = SD.utils.parseEuroToCenten(prijsInput.value);
          if (centen === null || centen < 0) {
            if (previewEl) previewEl.innerHTML = '';
            return;
          }
          var mySeq = ++previewSeq;
          SD.api.r08PreviewPrijswijziging(prod.id, centen, dateTouched ? selectedIso : null)
            .then(function (data) {
              if (mySeq !== previewSeq) return;
              if (data.vroegste_dag) minIso = data.vroegste_dag;
              if (data.vandaag) {
                maxIso = data.vandaag;
                if (!dateTouched) {
                  selectedIso = data.vandaag;
                  if (vanafLbl) vanafLbl.textContent = formatVanafLabel(selectedIso, maxIso);
                }
              }
              if (calOpen) mountVanafCal();
              renderPreviewBox(previewEl, data, prod.prijs_centen);
            })
            .catch(function (err) {
              if (mySeq !== previewSeq) return;
              if (SD.api.isMissingRpcError && SD.api.isMissingRpcError(err)) {
                priceRpcAvailable = false;
                if (vanafWrap) vanafWrap.classList.add('hidden');
                if (previewEl) previewEl.innerHTML = '';
                return;
              }
              if (previewEl) {
                previewEl.innerHTML = '<div class="prijsgevolg"><b>' + esc((err && err.message) || 'Voorbeeld laden mislukt.') + '</b></div>';
              }
            });
        }

        if (!isNew && priceRpcAvailable) {
          requestPreview();
          prijsInput.addEventListener('input', requestPreview);
          if (vanafPick) {
            vanafPick.addEventListener('click', function () {
              calOpen = !calOpen;
              vanafPick.setAttribute('aria-expanded', calOpen ? 'true' : 'false');
              vanafCal.classList.toggle('hidden', !calOpen);
              if (calOpen) mountVanafCal();
            });
          }
        }

        body.querySelector('#mp-save').addEventListener('click', function () {
          if (!SD.app || !SD.app.isOnline()) { SD.dsUi.showToast('Dit kan weer zodra je internet hebt.'); return; }
          var naam = body.querySelector('#mp-naam').value.trim();
          var centen = SD.utils.parseEuroToCenten(prijsInput.value);
          if (!naam || centen === null) return;
          var saveBtn = body.querySelector('#mp-save');
          saveBtn.disabled = true;

          var otherFields = {
            id: prod ? prod.id : null,
            naam: naam,
            standaard_verpakking: parseInt(body.querySelector('#mp-verp').value, 10) || 24,
            lage_voorraad_drempel: parseInt(body.querySelector('#mp-drem').value, 10) || 12,
            volgorde: parseInt(body.querySelector('#mp-volg').value, 10) || 1,
            actief: prod ? prod.actief !== false : true
          };

          if (isNew || !priceRpcAvailable) {
            otherFields.prijs_centen = centen;
            SD.api.adminSaveProduct(otherFields)
              .then(function () { SD.dsUi.closePanel(); SD.dsUi.showToast('Drankje opgeslagen'); return refreshAll(); })
              .catch(function (err) { saveBtn.disabled = false; SD.dsUi.showToast((err && err.message) || 'Opslaan mislukt.', { isError: true }); });
            return;
          }

          // D7: prijs gelijk én datum niet veranderd -> geen prijs-RPC aanroepen
          var shouldCallPriceRpc = (centen !== prod.prijs_centen) || dateTouched;
          var priceStep = shouldCallPriceRpc
            ? SD.api.r08WijzigPrijs(prod.id, centen, dateTouched ? selectedIso : null)
            : Promise.resolve({ gewijzigd: false });

          priceStep
            .then(function (priceRes) {
              return SD.api.adminSaveProduct(otherFields).then(function () { return priceRes; });
            })
            .then(function (priceRes) {
              SD.dsUi.closePanel();
              return refreshAll().then(function () {
                if (priceRes && priceRes.gewijzigd && priceRes.wijziging_id) {
                  SD.dsUi.showToast('Prijs opgeslagen', {
                    durationMs: 6000,
                    onUndo: function () {
                      SD.api.r08UndoPrijswijziging(priceRes.wijziging_id)
                        .then(function () { SD.dsUi.showToast('Oude prijs en turven hersteld'); return refreshAll(); })
                        .catch(function (err) { SD.dsUi.showToast((err && err.message) || 'Ongedaan maken mislukt.', { isError: true }); });
                    }
                  });
                } else {
                  SD.dsUi.showToast('Drankje opgeslagen');
                }
              });
            })
            .catch(function (err) {
              saveBtn.disabled = false;
              SD.dsUi.showToast((err && err.message) || 'Opslaan mislukt.', { isError: true });
            });
        });

        var defBtn = body.querySelector('#mp-def');
        if (defBtn) defBtn.addEventListener('click', function () {
          SD.api.adminSetDefaultProduct(prod.id)
            .then(function () { SD.dsUi.closePanel(); SD.dsUi.showToast('Standaard drankje gewijzigd'); return refreshAll(); })
            .catch(function (err) { SD.dsUi.showToast((err && err.message) || 'Mislukt.', { isError: true }); });
        });
        var togBtn = body.querySelector('#mp-tog');
        if (togBtn) togBtn.addEventListener('click', function () {
          var upd = {
            id: prod.id,
            naam: prod.naam,
            lage_voorraad_drempel: prod.lage_voorraad_drempel,
            standaard_verpakking: prod.standaard_verpakking,
            volgorde: prod.volgorde,
            actief: prod.actief === false
          };
          SD.api.adminSaveProduct(upd)
            .then(function () { SD.dsUi.closePanel(); SD.dsUi.showToast('Drankje bijgewerkt'); return refreshAll(); })
            .catch(function (err) { SD.dsUi.showToast((err && err.message) || 'Mislukt.', { isError: true }); });
        });
      }
    });
  }

  // --- 6. Maand afsluiten (G2b, G4, H3) ---
  function renderMaandAfsluiten(main) {
    var rows = (cache.maanden || []).map(function (m) {
      return '<tr>' +
        '<td><button type="button" class="ds-open" data-mnd-open="' + esc(m.maand_sleutel) + '">' + esc(maandTitel(m)) + '</button></td>' +
        '<td class="num">' + esc(eur(m.totaal_centen)) + '</td>' +
        '<td>' + (m.mail_status === 'sent' ? '<span class="klaar">Verstuurd</span>' : '<span class="open">Open</span>') + '</td>' +
        '<td>' + (m.sheet_status === 'synced' || m.sheet_status === 'sent' ? '<span class="klaar">Klaar</span>' : '<span class="open">Open</span>') + '</td>' +
      '</tr>';
    }).join('');

    var logRows = (cache.closeLogs || []).slice(0, 10).map(function (l) {
      return '<tr><td>' + esc(l.maand_sleutel || '') + '</td><td>' + esc(l.actie || '') + '</td><td>' + esc(l.status || '') + '</td><td>' + esc(SD.utils.formatDutchDateTime(l.created_at)) + '</td></tr>';
    }).join('');

    var pLogRows = (cache.personalMailLogs || []).slice(0, 10).map(function (l) {
      return '<tr><td>' + esc(l.maand_sleutel || '') + '</td><td>' + esc(l.huisgenoot_naam || '') + '</td><td>' + esc(l.status || '') + '</td><td>' + esc(SD.utils.formatDutchDateTime(l.created_at)) + '</td></tr>';
    }).join('');

    // G2b: /api/monthly-close staat in vercel.json op main
    main.innerHTML = header('Maand afsluiten', '<button type="button" class="ds-btn main" id="ma-close-btn">Nu afsluiten</button>', 'Gaat vanzelf op de 1e van elke maand') +
      tableHtml(['Maand', 'Totaal', 'Mail naar Lars', 'Sheet'], rows, 'Nog geen afgesloten maanden') +
      '<h2 class="ds-section">Logboek persoonlijke mails</h2>' +
      tableHtml(['Maand', 'Wie', 'Status', 'Wanneer'], pLogRows, 'Nog geen persoonlijke mails') +
      '<h2 class="ds-section">Logboek maandafsluiting</h2>' +
      tableHtml(['Maand', 'Actie', 'Status', 'Wanneer'], logRows, 'Nog geen logs');

    main.querySelector('#ma-close-btn').addEventListener('click', function () {
      SD.dsUi.confirmIrreversible({
        title: 'Maand nu afsluiten?',
        body: 'Lars krijgt het overzicht en alle huisgenoten met een account krijgen hun eigen mail. Een verstuurde mail kun je niet terughalen.',
        confirmLabel: 'Afsluiten en versturen',
        onConfirm: function () {
          return SD.api.adminTriggerMonthlyClose('manual_close').then(function () {
            SD.dsUi.showToast('Maandafsluiting gestart');
            return refreshAll();
          });
        }
      });
    });

    main.querySelectorAll('[data-mnd-open]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var m = cache.maanden.find(function (x) { return x.maand_sleutel === btn.getAttribute('data-mnd-open'); });
        if (!m) return;
        var regels = maandRegels(m);
        var parts = String(m.maand_sleutel || '').split('-');
        var yr = m.jaar || parseInt(parts[0], 10);
        var mo = m.maand || parseInt(parts[1], 10);
        var wbwText = maandTitel(m) + '\n' +
          regels.map(function (r) { return r.huisgenoot_naam + ': ' + eur(r.totaal_centen); }).join('\n') +
          '\nTotaal: ' + eur(m.totaal_centen);
        SD.dsUi.openPanel({
          title: maandTitel(m),
          html: '<p class="ds-sub">Voor Wie Betaalt Wat</p>' +
            '<div>' + regels.map(function (r) {
              var matchedHg = !r.huisgenoot_id && r.huisgenoot_naam
                ? (cache.huisgenoten || []).find(function (h) { return h.naam === r.huisgenoot_naam; })
                : null;
              var hgId = r.huisgenoot_id || (matchedHg ? matchedHg.id : '');
              var deel = SD.utils.activiteitenDeelCenten(r);
              return '<div class="ds-row smal"><span class="grow"><span class="lijn">' + esc(r.huisgenoot_naam) + '</span>' + (deel ? '<span class="ds-sub">' + esc(eur(deel)) + ' huisactiviteiten</span>' : '') + '</span><b class="num">' + esc(eur(r.totaal_centen)) + '</b>' +
                (hgId ? '<button type="button" class="ds-btn calm" data-ma-rs-one="' + esc(hgId) + '" data-ma-rs-naam="' + esc(r.huisgenoot_naam || '') + '">Mail opnieuw</button>' : '') +
              '</div>';
            }).join('') + '</div>' +
            '<button type="button" class="ds-btn soft wide knop" id="ma-copy">Kopieer voor Wie Betaalt Wat</button>' +
            '<h3 class="ds-item mt">Opnieuw sturen</h3>' +
            '<div class="ds-chips mt">' +
              '<button type="button" data-ma-rs="resend_mail">Naar Lars</button>' +
              '<button type="button" data-ma-rs="resend_personal_mails">Persoonlijke mails</button>' +
              '<button type="button" data-ma-rs="resync_sheet">Sheet</button>' +
            '</div>',
          onRender: function (body) {
            body.querySelector('#ma-copy').addEventListener('click', function () {
              if (navigator.clipboard && navigator.clipboard.writeText) {
                navigator.clipboard.writeText(wbwText)
                  .then(function () { SD.dsUi.showToast('Gekopieerd'); })
                  .catch(function () { SD.dsUi.showToast('Kopiëren lukte niet', { isError: true }); });
              } else {
                SD.dsUi.showToast('Kopiëren lukte niet', { isError: true });
              }
            });
            body.querySelectorAll('[data-ma-rs-one]').forEach(function (b) {
              b.addEventListener('click', function () {
                var hgId = b.getAttribute('data-ma-rs-one');
                var hgNaam = b.getAttribute('data-ma-rs-naam') || '';
                b.disabled = true;
                SD.api.adminTriggerMonthlyClose('resend_personal_mails', yr, mo, hgId)
                  .then(function () {
                    b.disabled = false;
                    SD.dsUi.showToast('Persoonlijke mail opnieuw verstuurd naar ' + hgNaam);
                    return refreshAll();
                  })
                  .catch(function (err) {
                    b.disabled = false;
                    SD.dsUi.showToast((err && err.message) || 'Opnieuw sturen mislukt.', { isError: true });
                  });
              });
            });
            body.querySelectorAll('[data-ma-rs]').forEach(function (b) {
              b.addEventListener('click', function () {
                SD.api.adminTriggerMonthlyClose(b.getAttribute('data-ma-rs'), yr, mo)
                  .then(function () { SD.dsUi.showToast('Opnieuw verstuurd'); return refreshAll(); })
                  .catch(function (err) { SD.dsUi.showToast((err && err.message) || 'Mislukt.', { isError: true }); });
              });
            });
          }
        });
      });
    });
  }

  // --- 7. Anytimers (G4 whiteboard) ---
  function renderAnytimers(main) {
    var st = SD.anytimers && SD.anytimers.getState ? SD.anytimers.getState() : null;
    if (!st) {
      main.innerHTML = header('Anytimers') + '<div class="ds-skel" style="height:260px"></div>';
      SD.anytimers.loadState(true).then(function () { render(); });
      return;
    }
    var hMap = hgMap();
    var corrRows = (st.correcties || []).slice(0, 15).map(function (c) {
      var h = hMap[c.houder_id] ? hMap[c.houder_id].naam : '?';
      var o = hMap[c.op_id] ? hMap[c.op_id].naam : '?';
      var oud = c.oud_aantal != null ? c.oud_aantal : (c.oude_aantal || 0);
      var nieuw = c.nieuw_aantal != null ? c.nieuw_aantal : (c.nieuwe_aantal || 0);
      var tekst = c.notitie != null ? c.notitie : (c.reden || '');
      return '<tr><td>' + esc(h + ' op ' + o) + '</td><td class="num">' + oud + ' → ' + nieuw + '</td><td>' + esc(tekst) + '</td></tr>';
    }).join('');
    main.innerHTML = header('Anytimers', '', 'Klik op een vakje om het aantal aan te passen') +
      SD.anytimers.buildWhiteboardHtml(st) +
      '<h2 class="ds-section">Recente aanpassingen</h2>' +
      tableHtml(['Wie', 'Aantal', 'Waarom'], corrRows, 'Nog geen aanpassingen');

    main.querySelectorAll('[data-any-cel]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var parts = btn.getAttribute('data-any-cel').split(':');
        var hId = parts[0], opId = parts[1];
        var cur = (st.anytimers || []).filter(function (a) { return a.houder_id === hId && a.op_id === opId && a.status === 'beschikbaar'; }).length;
        var n = cur;
        var hNaam = hMap[hId] ? hMap[hId].naam : '?';
        var opNaam = hMap[opId] ? hMap[opId].naam : '?';
        SD.dsUi.openPanel({
          title: hNaam + ' op ' + opNaam,
          html: '<div class="ds-field"><label>Aantal</label><div class="stap">' +
              '<button type="button" id="ac-min">' + ic('minus') + '</button><output class="num" id="ac-out">' + n + '</output><button type="button" id="ac-plus">' + ic('plus') + '</button>' +
            '</div></div>' +
            '<div class="ds-field"><label for="ac-r">Waarom <span>hoeft niet</span></label><input id="ac-r" placeholder="Klopte niet met het bord"></div>' +
            '<button type="button" class="ds-btn main wide knop" id="ac-save">Opslaan</button>',
          onRender: function (body) {
            body.querySelector('#ac-min').addEventListener('click', function () { n = Math.max(0, n - 1); body.querySelector('#ac-out').textContent = n; });
            body.querySelector('#ac-plus').addEventListener('click', function () { n = Math.min(99, n + 1); body.querySelector('#ac-out').textContent = n; });
            body.querySelector('#ac-save').addEventListener('click', function () {
              SD.api.adminSetAnytimerAantal(hId, opId, n, body.querySelector('#ac-r').value.trim() || null)
                .then(function () { SD.dsUi.closePanel(); SD.dsUi.showToast('Aantal opgeslagen'); return refreshAll(); })
                .catch(function (err) { SD.dsUi.showToast((err && err.message) || 'Opslaan mislukt.', { isError: true }); });
            });
          }
        });
      });
    });
  }

  // --- 8. Bak tijden (G4 + herstel verwijderde tijden via sd_r06_*) ---
  function renderBakTijden(main) {
    var st = SD.bakTijden && SD.bakTijden.getState ? SD.bakTijden.getState() : null;
    if (!st) {
      main.innerHTML = header('Bak tijden') + '<div class="ds-skel" style="height:260px"></div>';
      SD.bakTijden.loadState(true).then(function () { render(); });
      return;
    }
    var hMap = hgMap();
    var sMap = {};
    (st.soorten || []).forEach(function (s) { sMap[s.id] = s; });
    var tijden = (st.tijden || []).filter(function (t) { return !t.verwijderd_op; });
    var rows = tijden.map(function (t) {
      var hg = hMap[t.huisgenoot_id] || { naam: '?', kleur: '#888' };
      var s = sMap[t.soort_id] || { naam: '?', invoertype: 'seconden' };
      return '<tr><td>' + mp(hg.naam, hg.kleur) + '</td><td>' + esc(s.naam) + '</td><td class="num"><b>' + esc(SD.bakLogica.formatTienden(t.tienden, s.invoertype)) + '</b></td><td>' + esc(shortDate(t.aangemaakt_op)) + '</td>' +
        '<td style="text-align:right"><button type="button" class="ds-icon-btn" data-mb-bt-del="' + esc(t.id) + '" aria-label="Verwijderen">' + ic('trash') + '</button></td></tr>';
    }).join('');

    var deletedHtml = (cache.deletedBakAvailable && cache.deletedBakTijden.length)
      ? '<h2 class="ds-section">Verwijderde tijden herstellen</h2>' +
        tableHtml(['Wie', 'Drank', 'Tijd', ''], cache.deletedBakTijden.map(function (t) {
          var hg = hMap[t.huisgenoot_id] || { naam: '?', kleur: '#888' };
          var s = sMap[t.soort_id] || { naam: '?', invoertype: 'seconden' };
          return '<tr><td>' + mp(hg.naam, hg.kleur) + '</td><td>' + esc(s.naam) + '</td><td class="num">' + esc(SD.bakLogica.formatTienden(t.tienden, s.invoertype)) + '</td>' +
            '<td style="text-align:right"><button type="button" class="ds-btn soft" data-mb-bt-res="' + esc(t.id) + '">Herstellen</button></td></tr>';
        }).join(''))
      : '';

    main.innerHTML = header('Bak tijden',
      '<button type="button" class="ds-btn calm" id="mb-bt-soorten">Dranken beheren</button>' +
      '<button type="button" class="ds-btn main" id="mb-bt-add">Tijd toevoegen</button>',
      tijden.length + ' tijden') +
      tableHtml(['Wie', 'Drank', 'Tijd', 'Datum', ''], rows, 'Nog geen tijden') +
      deletedHtml;

    main.querySelector('#mb-bt-add').addEventListener('click', function () { SD.bakTijden.openAddTimeModal(false); });
    main.querySelector('#mb-bt-soorten').addEventListener('click', function () { openBakSoortenPanel(st.soorten || []); });
    main.querySelectorAll('[data-mb-bt-del]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var id = btn.getAttribute('data-mb-bt-del');
        var row = tijden.find(function (t) { return t.id === id; });
        if (!row) return;
        row.verwijderd_op = new Date().toISOString();
        renderBakTijden(main);
        SD.dsUi.showToast('Tijd verwijderd', {
          onUndo: function () { row.verwijderd_op = null; renderBakTijden(main); },
          onCommit: function () { return (SD.api.r06BakDeleteTijd ? SD.api.r06BakDeleteTijd(id) : SD.api.bakDeleteTijd(id)).then(refreshAll); },
          onRollback: function () { row.verwijderd_op = null; renderBakTijden(main); }
        });
      });
    });
    main.querySelectorAll('[data-mb-bt-res]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        SD.api.r06AdminRestoreBakTijd(btn.getAttribute('data-mb-bt-res'))
          .then(function () { SD.dsUi.showToast('Tijd hersteld'); return refreshAll(); })
          .catch(function (err) { SD.dsUi.showToast((err && err.message) || 'Herstellen mislukt.', { isError: true }); });
      });
    });
  }

  function openBakSoortenPanel(soorten) {
    var list = (soorten || []).slice().sort(function (a, b) { return (a.volgorde || 0) - (b.volgorde || 0); });
    var type = 'seconden';
    function draw() {
      return '<div>' + list.map(function (s, i) {
        return '<div class="ds-row">' + tile(SD.dsIcons.drinkIcon(s.naam), s.actief === false ? '' : 'a') +
          '<span class="grow"><span class="ds-item lijn">' + esc(s.naam) + '</span><span class="ds-sub">' + (s.invoertype === 'minuten_seconden' ? 'Minuten en seconden' : 'Seconden') + '</span></span>' +
          '<button type="button" class="ds-icon-btn" data-bs-up="' + i + '"' + (i === 0 ? ' disabled' : '') + ' aria-label="Omhoog">' + ic('caret-up') + '</button>' +
          '<button type="button" class="ds-icon-btn" data-bs-dn="' + i + '"' + (i === list.length - 1 ? ' disabled' : '') + ' aria-label="Omlaag">' + ic('caret-down') + '</button>' +
          '<button type="button" class="ds-btn calm" data-bs-tog="' + esc(s.id) + '" data-bs-act="' + (s.actief === false ? '1' : '0') + '">' + (s.actief === false ? 'Herstellen' : 'Verbergen') + '</button>' +
        '</div>';
      }).join('') + '</div>' +
        '<div class="ds-field"><label for="bs-naam">Nieuwe drank</label><input id="bs-naam" maxlength="30" placeholder="Halve liter"></div>' +
        '<div class="ds-field"><label>Invoer</label><div class="ds-chips one"><button type="button" data-bs-t="seconden" aria-pressed="' + (type === 'seconden' ? 'true' : 'false') + '">Seconden</button><button type="button" data-bs-t="minuten_seconden" aria-pressed="' + (type === 'minuten_seconden' ? 'true' : 'false') + '">Min + sec</button></div></div>' +
        '<button type="button" class="ds-btn main wide knop" id="bs-add">Toevoegen</button>';
    }
    function bind(body) {
      body.querySelectorAll('[data-bs-t]').forEach(function (b) {
        b.addEventListener('click', function () {
          type = b.getAttribute('data-bs-t');
          body.querySelectorAll('[data-bs-t]').forEach(function (x) { x.setAttribute('aria-pressed', x === b ? 'true' : 'false'); });
        });
      });
      body.querySelectorAll('[data-bs-up]').forEach(function (b) {
        b.addEventListener('click', function () {
          var i = +b.getAttribute('data-bs-up');
          var t = list[i - 1]; list[i - 1] = list[i]; list[i] = t;
          SD.dsUi.updatePanelContent(draw(), bind);
          SD.api.adminReorderBakSoorten(list.map(function (x) { return x.id; }))
            .then(refreshAll)
            .catch(function (err) { SD.dsUi.showToast((err && err.message) || 'Volgorde opslaan mislukt.', { isError: true }); return refreshAll(); });
        });
      });
      body.querySelectorAll('[data-bs-dn]').forEach(function (b) {
        b.addEventListener('click', function () {
          var i = +b.getAttribute('data-bs-dn');
          var t = list[i + 1]; list[i + 1] = list[i]; list[i] = t;
          SD.dsUi.updatePanelContent(draw(), bind);
          SD.api.adminReorderBakSoorten(list.map(function (x) { return x.id; }))
            .then(refreshAll)
            .catch(function (err) { SD.dsUi.showToast((err && err.message) || 'Volgorde opslaan mislukt.', { isError: true }); return refreshAll(); });
        });
      });
      body.querySelectorAll('[data-bs-tog]').forEach(function (b) {
        b.addEventListener('click', function () {
          SD.api.adminSetBakSoortActief(b.getAttribute('data-bs-tog'), b.getAttribute('data-bs-act') === '1')
            .then(function () { SD.dsUi.closePanel(); SD.dsUi.showToast('Drank bijgewerkt'); return refreshAll(); })
            .catch(function (err) { SD.dsUi.showToast((err && err.message) || 'Opslaan mislukt.', { isError: true }); });
        });
      });
      body.querySelector('#bs-add').addEventListener('click', function () {
        var n = body.querySelector('#bs-naam').value.trim();
        if (!n) return;
        SD.api.adminAddBakSoort(n, type)
          .then(function () { SD.dsUi.closePanel(); SD.dsUi.showToast('Drank toegevoegd'); return refreshAll(); })
          .catch(function (err) { SD.dsUi.showToast((err && err.message) || 'Toevoegen mislukt.', { isError: true }); });
      });
    }
    SD.dsUi.openPanel({ title: 'Dranken beheren', html: draw(), onRender: bind });
  }

  // --- 9. Taken (G4 volledig) ---
  function renderTaken(main) {
    var ht = SD.huistaken && SD.huistaken.getState ? SD.huistaken.getState() : null;
    if (!ht) {
      main.innerHTML = header('Taken') + '<div class="ds-skel" style="height:260px"></div>';
      SD.huistaken.loadState(null).then(function () { render(); });
      return;
    }
    var hMap = hgMap();
    var mon = SD.roosterEngine.addDays(ht.huidige_week_maandag, weekOffset * 7);
    var ws = SD.huistaken.getWeekTaskStatuses(ht, mon, true);
    var realTasks = (ht.taken || []).filter(function (t) { return !t.is_vrij; });
    var swaps = SD.huistaken.getApprovedUpcomingSwaps(ht, null);

    var tRows = realTasks.map(function (t) {
      var ti = ws.byTaakId[t.id || t.slug];
      var hg = ti ? hMap[ti.ownerId] : null;
      var badge = (weekOffset === 0 && ti)
        ? '<span class="' + esc(ti.badge.cls) + '">' + esc(ti.badge.label) + '</span>'
        : '';
      return '<tr><td><button type="button" class="ds-open" data-mt-open="' + esc(t.id) + '"><span class="mp">' + tile(SD.dsIcons.taskIcon(t.slug || t.naam, false), 'a') + esc(cap(t.naam)) + '</span></button></td>' +
        '<td>' + (hg ? mp(hg.naam, hg.kleur) : '—') + '</td><td>' + badge + '</td></tr>';
    }).join('');

    main.innerHTML = header('Taken', '<button type="button" class="ds-btn main" id="mt-druil">Direct ruilen</button>') +
      '<div class="m2 r">' +
        '<section>' +
          '<div class="week" style="margin:0 0 10px"><button type="button" class="ds-icon-btn" id="mt-prev"' + (weekOffset ? '' : ' disabled') + '>' + ic('caret-left') + '</button><div class="ds-item">' + (weekOffset === 0 ? 'Deze week' : esc(shortDate(mon))) + '</div><button type="button" class="ds-icon-btn" id="mt-next">' + ic('caret-right') + '</button></div>' +
          tableHtml(['Taak', 'Wie', 'Status'], tRows) +
        '</section>' +
        '<section>' +
          '<h2 class="ds-section" style="margin-top:8px">Rooster</h2><div class="ds-list">' +
            '<button type="button" class="ds-row" id="mt-edit-tasks"><span class="grow"><span class="ds-item lijn">Taken aanpassen</span><span class="ds-sub">Namen en uitleg</span></span>' + ic('caret-right') + '</button>' +
            '<button type="button" class="ds-row" id="mt-start-order"><span class="grow"><span class="ds-item lijn">Startvolgorde</span><span class="ds-sub">Wie waar begint</span></span>' + ic('caret-right') + '</button>' +
            '<button type="button" class="ds-row" id="mt-start-week"><span class="grow"><span class="ds-item lijn">Startweek</span><span class="ds-sub">' + esc(shortDate(ht.config && ht.config.start_maandag)) + '</span></span>' + ic('caret-right') + '</button>' +
          '</div>' +
          '<h2 class="ds-section">Vaste ruilen</h2><div class="ds-list">' +
            ((ht.vaste_ruilen || []).map(function (vr) {
              var a = hMap[vr.huisgenoot_a_id] ? hMap[vr.huisgenoot_a_id].naam : '?';
              var b = hMap[vr.huisgenoot_b_id] ? hMap[vr.huisgenoot_b_id].naam : '?';
              return '<button type="button" class="ds-row" data-mt-vr="' + esc(vr.id) + '"><span class="grow"><span class="ds-item lijn">' + esc(a + ' en ' + b) + '</span><span class="ds-sub">' + (vr.actief ? 'Actief' : 'Gestopt') + '</span></span>' + ic('caret-right') + '</button>';
            }).join('') || '<p class="ds-sub" style="padding:14px 0">Geen</p>') +
          '</div><button type="button" class="ds-btn soft mt" id="mt-vr-add">Vaste ruil toevoegen</button>' +
          '<h2 class="ds-section">Geruild</h2><div class="ds-list">' +
            (swaps.map(function (sw, i) {
              var a = hMap[sw.party_a] ? hMap[sw.party_a].naam : '?';
              var b = hMap[sw.party_b] ? hMap[sw.party_b].naam : '?';
              return '<button type="button" class="ds-row" data-mt-sw="' + i + '"><span class="grow"><span class="ds-item lijn">' + esc(a + ' en ' + b) + '</span><span class="ds-sub">Al goedgekeurd</span></span>' + ic('caret-right') + '</button>';
            }).join('') || '<p class="ds-sub" style="padding:14px 0">Niets</p>') +
          '</div>' +
        '</section>' +
      '</div>';

    main.querySelector('#mt-druil').addEventListener('click', function () { SD.huistaken.openSwapWizard({ isAdmin: true }); });
    main.querySelector('#mt-prev').addEventListener('click', function () { weekOffset = Math.max(0, weekOffset - 1); renderTaken(main); });
    main.querySelector('#mt-next').addEventListener('click', function () { weekOffset = Math.min(12, weekOffset + 1); renderTaken(main); });

    main.querySelectorAll('[data-mt-open]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var t = realTasks.find(function (x) { return x.id === btn.getAttribute('data-mt-open'); });
        var ti = t ? ws.byTaakId[t.id || t.slug] : null;
        var hg = ti ? hMap[ti.ownerId] : null;
        if (!t || !hg || !ti) return;
        var others = (cache.huisgenoten || []).filter(function (h) { return h.actief !== false && h.id !== hg.id; });
        var pickedOther = others[0] ? others[0].id : null;
        var showOtherBeurt = null;
        function drawBeurtSection(b) {
          var isOth = showOtherBeurt === b.beurt;
          return (ti.isVuilnisBeurten ? '<h3 class="ds-section" style="margin-top:16px">' + esc(b.label) + ' <span class="' + esc(b.badge.cls) + '" style="margin-left:auto">' + esc(b.badge.label) + '</span></h3>' : '') +
            '<div class="ds-chips one mt">' +
              [['gedaan', 'Gedaan'], ['open', 'Nog open'], ['vrijgesteld', 'Vrij'], ['gedaan_door_ander', 'Door een ander']].map(function (p) {
                var pressed = isOth ? (p[0] === 'gedaan_door_ander') : (b.status === p[0]);
                return '<button type="button" data-mts="' + p[0] + '" data-mtb="' + esc(b.beurt) + '" aria-pressed="' + (pressed ? 'true' : 'false') + '">' + p[1] + '</button>';
              }).join('') +
            '</div>' +
            (isOth
              ? '<div class="ds-field mt"><label>Wie heeft het gedaan?</label><div class="ds-chips one">' +
                  others.map(function (o) { return '<button type="button" data-mt-oth="' + esc(o.id) + '" aria-pressed="' + (pickedOther === o.id ? 'true' : 'false') + '">' + esc(o.naam) + '</button>'; }).join('') +
                '</div></div><button type="button" class="ds-btn main wide knop" data-mt-oth-save="' + esc(b.beurt) + '">Opslaan</button>'
              : '');
        }
        function drawStatus() {
          return '<div class="feit">' + person(hg.naam, hg.kleur, 'kl') + '<span>' + esc(hg.naam + ', ' + shortDate(mon)) + '</span></div>' +
            ti.beurten.map(drawBeurtSection).join('');
        }
        function saveBeurtStatus(beurt, status, otherId) {
          var call = SD.api.r08CheckerUpdateBeurt
            ? SD.api.r08CheckerUpdateBeurt(mon, t.id, beurt, status, otherId, null, 'admin', hg.id)
            : SD.api.checkerUpdateStatus(mon, hg.id, status, otherId, null, 'admin');
          call
            .then(function () { SD.dsUi.closePanel(); SD.dsUi.showToast('Status opgeslagen'); return refreshAll(); })
            .catch(function (err) { SD.dsUi.showToast((err && err.message) || 'Opslaan mislukt.', { isError: true }); });
        }
        function bindStatus(body) {
          body.querySelectorAll('[data-mts]').forEach(function (b) {
            b.addEventListener('click', function () {
              var status = b.getAttribute('data-mts');
              var beurt = b.getAttribute('data-mtb');
              if (status === 'gedaan_door_ander') {
                showOtherBeurt = beurt;
                SD.dsUi.updatePanelContent(drawStatus(), bindStatus);
                return;
              }
              saveBeurtStatus(beurt, status, null);
            });
          });
          body.querySelectorAll('[data-mt-oth]').forEach(function (b) {
            b.addEventListener('click', function () {
              pickedOther = b.getAttribute('data-mt-oth');
              body.querySelectorAll('[data-mt-oth]').forEach(function (x) { x.setAttribute('aria-pressed', x === b ? 'true' : 'false'); });
            });
          });
          body.querySelectorAll('[data-mt-oth-save]').forEach(function (othSave) {
            othSave.addEventListener('click', function () {
              if (!pickedOther) return;
              saveBeurtStatus(othSave.getAttribute('data-mt-oth-save'), 'gedaan_door_ander', pickedOther);
            });
          });
        }
        SD.dsUi.openPanel({ title: cap(t.naam), html: drawStatus(), onRender: bindStatus });
      });
    });

    var vrAddBtn = main.querySelector('#mt-vr-add');
    if (vrAddBtn) vrAddBtn.addEventListener('click', function () {
      var activeHgs = (cache.huisgenoten || []).filter(function (h) { return h.actief !== false; });
      var aId = activeHgs[0] ? activeHgs[0].id : '';
      var bId = activeHgs[1] ? activeHgs[1].id : '';
      var vanaf = ht.huidige_week_maandag;
      var note = '';
      function drawVr() {
        return '<div class="ds-field"><label>Huisgenoot A</label><div class="ds-chips one">' +
            activeHgs.map(function (h) { return '<button type="button" data-vra="' + esc(h.id) + '" aria-pressed="' + (aId === h.id ? 'true' : 'false') + '">' + esc(h.naam) + '</button>'; }).join('') +
          '</div></div>' +
          '<div class="ds-field"><label>Huisgenoot B</label><div class="ds-chips one">' +
            activeHgs.map(function (h) { return '<button type="button" data-vrb="' + esc(h.id) + '" aria-pressed="' + (bId === h.id ? 'true' : 'false') + '">' + esc(h.naam) + '</button>'; }).join('') +
          '</div></div>' +
          '<div class="ds-field"><label>Vanaf week</label><div class="ds-drop" id="vr-cal"></div></div>' +
          '<div class="ds-field"><label for="vr-n">Notitie <span>hoeft niet</span></label><input id="vr-n" value="' + esc(note) + '" placeholder="Stage"></div>' +
          '<button type="button" class="ds-btn main wide knop" id="vr-save">Vaste ruil opslaan</button>';
      }
      function bindVr(body) {
        var nEl = body.querySelector('#vr-n');
        body.querySelectorAll('[data-vra]').forEach(function (b) { b.addEventListener('click', function () { note = nEl.value; aId = b.getAttribute('data-vra'); SD.dsUi.updatePanelContent(drawVr(), bindVr); }); });
        body.querySelectorAll('[data-vrb]').forEach(function (b) { b.addEventListener('click', function () { note = nEl.value; bId = b.getAttribute('data-vrb'); SD.dsUi.updatePanelContent(drawVr(), bindVr); }); });
        SD.dsUi.mountCalendar(body.querySelector('#vr-cal'), { selected: vanaf, onChange: function (iso) { vanaf = iso; } });
        body.querySelector('#vr-save').addEventListener('click', function () {
          if (!aId || !bId || aId === bId) { SD.dsUi.showToast('Kies twee verschillende huisgenoten.', { isError: true }); return; }
          SD.api.adminCreateVasteRuil(aId, bId, vanaf, nEl.value.trim() || null)
            .then(function () { SD.dsUi.closePanel(); SD.dsUi.showToast('Vaste ruil toegevoegd'); return refreshAll(); })
            .catch(function (err) { SD.dsUi.showToast((err && err.message) || 'Mislukt.', { isError: true }); });
        });
      }
      SD.dsUi.openPanel({ title: 'Vaste ruil toevoegen', html: drawVr(), onRender: bindVr });
    });

    main.querySelectorAll('[data-mt-sw]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var sw = swaps[+btn.getAttribute('data-mt-sw')];
        if (!sw) return;
        SD.dsUi.openPanel({
          title: 'Ruil terugdraaien',
          html: '<p class="ds-sub">Als admin draai je deze ruil direct terug.</p>' +
            '<button type="button" class="ds-btn danger wide knop" id="mt-sw-undo">Ruil terugdraaien</button>',
          onRender: function (body) {
            body.querySelector('#mt-sw-undo').addEventListener('click', function () {
              SD.api.r06AdminUndoRuil(sw.bron_type, sw.bron_id).then(function () {
                SD.dsUi.closePanel();
                SD.dsUi.showToast('Ruil teruggedraaid');
                return refreshAll();
              }).catch(function (err) { SD.dsUi.showToast((err && err.message) || 'Mislukt.', { isError: true }); });
            });
          }
        });
      });
    });

    main.querySelector('#mt-edit-tasks').addEventListener('click', function () {
      SD.dsUi.openPanel({
        title: 'Taken aanpassen',
        html: '<div>' + realTasks.map(function (t) {
          return '<button type="button" class="ds-row" data-ed-t="' + esc(t.id) + '">' + tile(SD.dsIcons.taskIcon(t.slug || t.naam, false), 'a') +
            '<span class="grow"><span class="ds-item lijn">' + esc(cap(t.naam)) + '</span><span class="ds-sub">' + ((t.beschrijving || []).length) + ' punten</span></span>' + ic('caret-right') + '</button>';
        }).join('') + '</div>',
        onRender: function (body) {
          body.querySelectorAll('[data-ed-t]').forEach(function (b) {
            b.addEventListener('click', function () {
              var t = realTasks.find(function (x) { return x.id === b.getAttribute('data-ed-t'); });
              if (!t) return;
              SD.dsUi.pushPanel({
                title: cap(t.naam),
                html: '<div class="ds-field"><label for="et-n">Naam</label><input id="et-n" value="' + esc(t.naam) + '"></div>' +
                  '<div class="ds-field"><label for="et-u">Uitleg <span>één punt per regel</span></label><textarea id="et-u" rows="5">' + esc((t.beschrijving || []).join('\n')) + '</textarea></div>' +
                  '<button type="button" class="ds-btn main wide knop" id="et-save">Opslaan</button>',
                onRender: function (pb) {
                  pb.querySelector('#et-save').addEventListener('click', function () {
                    SD.api.adminSaveHuistaak(t.id, {
                      naam: pb.querySelector('#et-n').value.trim() || t.naam,
                      beschrijving: pb.querySelector('#et-u').value.split('\n').map(function (x) { return x.trim(); }).filter(Boolean)
                    }).then(function () { SD.dsUi.closePanel(); SD.dsUi.showToast('Taak opgeslagen'); return refreshAll(); })
                      .catch(function (err) { SD.dsUi.showToast((err && err.message) || 'Opslaan mislukt.', { isError: true }); });
                  });
                }
              });
            });
          });
        }
      });
    });

    main.querySelector('#mt-start-week').addEventListener('click', function () {
      var chosen = (ht.config && ht.config.start_maandag) || '2026-10-05';
      SD.dsUi.openPanel({
        title: 'Startweek',
        html: '<p class="ds-sub">Verander je dit, dan schuift het hele rooster.</p><div class="ds-drop" id="sw-cal"></div><button type="button" class="ds-btn main wide knop" id="sw-save">Opslaan</button>',
        onRender: function (body) {
          SD.dsUi.mountCalendar(body.querySelector('#sw-cal'), { selected: chosen, onChange: function (iso) { chosen = iso; } });
          body.querySelector('#sw-save').addEventListener('click', function () {
            SD.api.adminSaveRoosterConfig({ start_maandag: chosen })
              .then(function () { SD.dsUi.closePanel(); SD.dsUi.showToast('Startweek opgeslagen'); return refreshAll(); })
              .catch(function (err) { SD.dsUi.showToast((err && err.message) || 'Opslaan mislukt.', { isError: true }); });
          });
        }
      });
    });

    main.querySelector('#mt-start-order').addEventListener('click', function () {
      var order = ((ht.config && ht.config.huisgenoot_volgorde) || []).slice();
      function draw() {
        return '<p class="ds-sub">Van keuken 1 tot en met checker, in de startweek.</p><div>' + order.map(function (id, i) {
          var h = hMap[id] || { naam: '?', kleur: '#888' };
          return '<div class="ds-row smal"><span class="plek num">' + (i + 1) + '</span>' + person(h.naam, h.kleur, 'kl') + '<span class="grow">' + esc(h.naam) + '</span>' +
            '<button type="button" class="ds-icon-btn" data-ord-u="' + i + '"' + (i === 0 ? ' disabled' : '') + '>' + ic('caret-up') + '</button>' +
            '<button type="button" class="ds-icon-btn" data-ord-d="' + i + '"' + (i === order.length - 1 ? ' disabled' : '') + '>' + ic('caret-down') + '</button></div>';
        }).join('') + '</div><button type="button" class="ds-btn main wide knop" id="ord-save">Opslaan</button>';
      }
      function bind(body) {
        body.querySelectorAll('[data-ord-u]').forEach(function (b) {
          b.addEventListener('click', function () { var i = +b.getAttribute('data-ord-u'); var t = order[i - 1]; order[i - 1] = order[i]; order[i] = t; SD.dsUi.updatePanelContent(draw(), bind); });
        });
        body.querySelectorAll('[data-ord-d]').forEach(function (b) {
          b.addEventListener('click', function () { var i = +b.getAttribute('data-ord-d'); var t = order[i + 1]; order[i + 1] = order[i]; order[i] = t; SD.dsUi.updatePanelContent(draw(), bind); });
        });
        body.querySelector('#ord-save').addEventListener('click', function () {
          SD.api.adminSaveRoosterConfig({ huisgenoot_volgorde: order })
            .then(function () { SD.dsUi.closePanel(); SD.dsUi.showToast('Volgorde opgeslagen'); return refreshAll(); })
            .catch(function (err) { SD.dsUi.showToast((err && err.message) || 'Opslaan mislukt.', { isError: true }); });
        });
      }
      SD.dsUi.openPanel({ title: 'Startvolgorde', html: draw(), onRender: bind });
    });

    main.querySelectorAll('[data-mt-vr]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var vr = (ht.vaste_ruilen || []).find(function (x) { return x.id === btn.getAttribute('data-mt-vr'); });
        if (!vr) return;
        SD.api.adminToggleVasteRuil(vr.id, !vr.actief)
          .then(function () { return refreshAll(); })
          .catch(function (err) { SD.dsUi.showToast((err && err.message) || 'Opslaan mislukt.', { isError: true }); });
      });
    });
  }

  // --- 10. Agenda (G4) ---
  function renderAgenda(main) {
    var ht = SD.huistaken && SD.huistaken.getState ? SD.huistaken.getState() : null;
    var r04 = SD.r04 && SD.r04.getState ? SD.r04.getState() : null;
    var hMap = hgMap();
    var all = (SD.agenda && SD.agenda.collectAllEvents)
      ? SD.agenda.collectAllEvents(ht, r04, true).filter(function (e) { return e.kind !== 'jarig'; })
      : [];
    var prikkers = (ht && ht.prikkers) || [];

    var evRows = all.map(function (e) {
      var maker = hMap[e.maker_id] || { naam: '?', kleur: '#888' };
      return '<tr><td><button type="button" class="ds-open" data-mag-open="' + esc(e.kind + ':' + e.id) + '"><span class="mp">' + tile(e.icon, e.cat) + esc(e.titel) + '</span></button></td>' +
        '<td>' + esc(shortDate(e.datum) + (e.van ? ', ' + e.van : '')) + '</td>' +
        '<td>' + esc(e.kind === 'act' ? 'Activiteit' : (e.kind === 'eten' ? 'Samen eten' : 'Woonkamer')) + '</td>' +
        '<td>' + mp(maker.naam, maker.kleur) + '</td>' +
        '<td style="text-align:right"><button type="button" class="ds-icon-btn" data-mag-del="' + esc(e.kind + ':' + e.id) + '" aria-label="Verwijderen">' + ic('trash') + '</button></td></tr>';
    }).join('');

    var prRows = prikkers.map(function (p) {
      var maker = hMap[p.maker_id] || { naam: '?', kleur: '#888' };
      return '<tr><td><b>' + esc(p.titel) + '</b></td><td>' + mp(maker.naam, maker.kleur) + '</td><td>' + (p.status === 'open' ? '<span class="open">Open</span>' : 'Afgesloten') + '</td>' +
        '<td style="text-align:right"><button type="button" class="ds-icon-btn" data-mag-pr-del="' + esc(p.id) + '" aria-label="Verwijderen">' + ic('trash') + '</button></td></tr>';
    }).join('');

    main.innerHTML = header('Agenda', '<button type="button" class="ds-btn main" id="mag-add">Toevoegen</button>') +
      tableHtml(['Wat', 'Wanneer', 'Soort', 'Van', ''], evRows, 'Niets gepland') +
      '<h2 class="ds-section">Datumprikkers</h2>' +
      tableHtml(['Waarvoor', 'Van', 'Status', ''], prRows, 'Geen datumprikkers');

    function removeAgendaItemWithUndo(kind, id) {
      var arr = null;
      var msg = 'Uit de agenda gehaald';
      if (kind === 'act' && ht && Array.isArray(ht.activiteiten)) arr = ht.activiteiten;
      else if (kind === 'eten' && r04 && Array.isArray(r04.eetpolls)) arr = r04.eetpolls;
      else if (kind === 'kamer' && r04 && Array.isArray(r04.woonkamer_reserveringen)) arr = r04.woonkamer_reserveringen;
      else if (kind === 'prikker' && ht && Array.isArray(ht.prikkers)) { arr = ht.prikkers; msg = 'Datumprikker verwijderd'; }
      if (!arr) return;
      var idx = arr.findIndex(function (x) { return String(x.id) === String(id); });
      if (idx === -1) return;
      var removed = arr.splice(idx, 1)[0];
      renderAgenda(main);
      SD.dsUi.showToast(msg, {
        onUndo: function () {
          arr.splice(idx, 0, removed);
          render();
        },
        onCommit: function () {
          var p;
          if (kind === 'act') p = SD.api.adminDeleteActiviteit(id);
          else if (kind === 'eten') p = SD.api.deleteEetpoll(id);
          else if (kind === 'kamer') p = SD.api.deleteWoonkamerReservering(id);
          else p = SD.api.deleteDatumprikker(id);
          return p.then(refreshAll);
        },
        onRollback: function () {
          arr.splice(idx, 0, removed);
          render();
        }
      });
    }

    main.querySelector('#mag-add').addEventListener('click', function () { SD.agenda.openAddMenu('macbook', function () { refreshAll(); }); });
    main.querySelectorAll('[data-mag-open]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var key = btn.getAttribute('data-mag-open');
        var parts = key.split(':');
        var kind = parts[0], id = parts[1];
        var ev = all.find(function (x) { return x.kind === kind && String(x.id) === String(id); });
        if (!ev) return;
        if (kind === 'act') {
          var raw = (ev.raw || {});
          var datum = raw.datum || ev.datum;
          var startT = (raw.start_tijd || ev.van || '20:00').slice(0, 5);
          var eindT = (raw.eind_tijd || '').slice(0, 5);
          var heleDag = !!raw.hele_dag;
          var titelNu = raw.titel || ev.titel;
          var omschrijvingNu = raw.omschrijving || '';
          var buildAct = function () {
            var act = SD.agenda.findActivity && SD.agenda.findActivity(id);
            return (act && SD.agenda.kentDrinkers(act)
                ? '<section class="ds-field">' + SD.agenda.renderDeelnemers(act, null) + SD.agenda.renderDeelnemersKnop(act) + '</section>'
                : '') +
              '<div class="ds-field"><label for="mae-t">Titel</label><input id="mae-t" value="' + esc(titelNu) + '"></div>' +
              '<div class="ds-field"><label>Datum</label><div class="ds-drop" id="mae-cal"></div></div>' +
              '<div class="ds-field"><label>Begintijd</label><div id="mae-st"></div></div>' +
              '<div class="ds-field"><label for="mae-o">Omschrijving <span>hoeft niet</span></label><textarea id="mae-o" rows="3">' + esc(omschrijvingNu) + '</textarea></div>' +
              '<button type="button" class="ds-btn main wide knop" id="mae-save">Opslaan</button>' +
              '<button type="button" class="ds-btn danger wide knop" id="mae-del">Verwijderen</button>';
          };
          var bindAct = function (body) {
              SD.dsUi.mountCalendar(body.querySelector('#mae-cal'), { selected: datum, onChange: function (iso) { datum = iso; } });
              var wheel = SD.dsUi.mountTimeWheel(body.querySelector('#mae-st'), startT);
              var wieBtn = body.querySelector('[data-dn-open]');
              if (wieBtn) {
                wieBtn.addEventListener('click', function () {
                  titelNu = body.querySelector('#mae-t').value;
                  omschrijvingNu = body.querySelector('#mae-o').value;
                  startT = wheel.getValue();
                  SD.agenda.openDeelnemersPanel(id, function () { SD.dsUi.updatePanelContent(buildAct(), bindAct); });
                });
              }
              body.querySelector('#mae-save').addEventListener('click', function () {
                var titel = body.querySelector('#mae-t').value.trim();
                if (!titel) return;
                SD.api.adminSaveActiviteit(Object.assign({}, raw, {
                  id: raw.id || id,
                  titel: titel,
                  datum: datum,
                  hele_dag: heleDag,
                  start_tijd: heleDag ? null : wheel.getValue(),
                  eind_tijd: heleDag ? null : (eindT || null),
                  omschrijving: body.querySelector('#mae-o').value.trim() || null
                })).then(function () { SD.dsUi.closePanel(); SD.dsUi.showToast('Activiteit opgeslagen'); return refreshAll(); })
                  .catch(function (err) { SD.dsUi.showToast((err && err.message) || 'Mislukt.', { isError: true }); });
              });
              body.querySelector('#mae-del').addEventListener('click', function () {
                SD.dsUi.closePanel();
                removeAgendaItemWithUndo('act', id);
              });
          };
          SD.dsUi.openPanel({ title: ev.titel, html: buildAct(), onRender: bindAct });
        } else {
          var maker = hMap[ev.maker_id] || { naam: '?', kleur: '#888' };
          SD.dsUi.openPanel({
            title: ev.titel,
            html: '<div class="feit">' + person(maker.naam, maker.kleur, 'kl') + '<span>' + esc(maker.naam + ', ' + shortDate(ev.datum) + (ev.van ? ' om ' + ev.van : '')) + '</span></div>' +
              '<div class="half knop">' +
                '<button type="button" class="ds-btn calm" id="mae-edit">Wijzigen</button>' +
                '<button type="button" class="ds-btn danger" style="min-height:46px" id="mae-del">Verwijderen</button>' +
              '</div>',
            onRender: function (body) {
              body.querySelector('#mae-edit').addEventListener('click', function () {
                if (kind === 'eten') SD.r04.openEetpollFormFlow({ mode: 'macbook', existing: ev.raw, onSaved: refreshAll });
                else SD.r04.openWoonkamerFormFlow({ mode: 'macbook', existing: ev.raw, onSaved: refreshAll });
              });
              body.querySelector('#mae-del').addEventListener('click', function () {
                SD.dsUi.closePanel();
                removeAgendaItemWithUndo(kind, id);
              });
            }
          });
        }
      });
    });
    main.querySelectorAll('[data-mag-del]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var parts = btn.getAttribute('data-mag-del').split(':');
        removeAgendaItemWithUndo(parts[0], parts[1]);
      });
    });
    main.querySelectorAll('[data-mag-pr-del]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        removeAgendaItemWithUndo('prikker', btn.getAttribute('data-mag-pr-del'));
      });
    });
  }

  // --- 11. Meldingen (G4 met eigen tijdwiel!) ---
  function renderMeldingen(main) {
    var ht = SD.huistaken && SD.huistaken.getState ? SD.huistaken.getState() : null;
    var cfg = (ht && ht.config) || { maandag_uur: '17:00', dinsdag_uur: '17:00', vrijdag_uur: '17:00', meldingen_gepauzeerd: false };
    var logs = (cache.meldingLogs || []).slice(0, 20);
    var rows = logs.map(function (l) {
      var wie = naamUit(l.sd_huisgenoten, '');
      return '<tr><td>' + esc(l.titel || l.soort || '') + '</td><td>' + esc(wie) + '</td><td>' + esc(SD.utils.formatDutchDateTime(l.created_at)) + '</td>' +
        '<td>' + (l.status === 'sent' ? '<span class="klaar">Verstuurd</span>' : '<span class="open">' + esc(l.status || '') + '</span>') + '</td></tr>';
    }).join('');

    main.innerHTML = header('Meldingen', '<button type="button" class="ds-btn calm" id="mm-test">Testmelding</button>') +
      '<div class="m2 r">' +
        '<section><h2 class="ds-section" style="margin-top:8px">Verstuurd</h2>' +
          tableHtml(['Wat', 'Naar', 'Wanneer', 'Status'], rows, 'Nog niets verstuurd') +
        '</section>' +
        '<section>' +
          '<h2 class="ds-section" style="margin-top:8px">Hoe laat</h2><div class="ds-list">' +
            [['maandag_uur', 'Maandag', 'Je huistaak'], ['dinsdag_uur', 'Dinsdag', 'Herinnering'], ['vrijdag_uur', 'Vrijdag', 'Vuilnis']].map(function (d) {
              return '<button type="button" class="ds-row" data-mm-uur="' + d[0] + '"><span class="grow"><span class="ds-item lijn">' + d[1] + '</span><span class="ds-sub">' + d[2] + '</span></span><span class="ds-item num">' + esc(cfg[d[0]] || '17:00') + '</span>' + ic('caret-right') + '</button>';
            }).join('') +
          '</div>' +
          '<h2 class="ds-section">Vakantie</h2><div class="ds-list">' +
            '<button type="button" class="ds-row" role="switch" aria-checked="' + (cfg.meldingen_gepauzeerd ? 'true' : 'false') + '" id="mm-pauze">' +
              '<span class="grow"><span class="ds-item lijn">Meldingen pauzeren</span><span class="ds-sub">Niemand krijgt nog een melding</span></span><span class="ds-toggle"></span>' +
            '</button>' +
            '<button type="button" class="ds-row" id="mm-pauze-tot">' +
              '<span class="grow"><span class="ds-item lijn">Pauze tot</span><span class="ds-sub">Optionele einddatum</span></span><span class="ds-item">' + esc(cfg.pauze_tot ? shortDate(cfg.pauze_tot) : 'Geen einddatum') + '</span>' + ic('caret-right') +
            '</button>' +
          '</div>' +
        '</section>' +
      '</div>';

    main.querySelector('#mm-test').addEventListener('click', function () {
      var activeHgs = (cache.huisgenoten || []).filter(function (h) { return h.actief !== false; });
      var chosen = activeHgs[0] ? activeHgs[0].id : '';
      SD.dsUi.openPanel({
        title: 'Testmelding',
        html: '<div class="ds-field"><label>Naar wie</label><div class="ds-chips one">' +
          activeHgs.map(function (h) { return '<button type="button" data-tm-h="' + esc(h.id) + '" aria-pressed="' + (h.id === chosen ? 'true' : 'false') + '">' + esc(h.naam) + '</button>'; }).join('') +
          '</div></div><button type="button" class="ds-btn main wide knop" id="tm-send">Versturen</button>',
        onRender: function (body) {
          body.querySelectorAll('[data-tm-h]').forEach(function (b) {
            b.addEventListener('click', function () {
              chosen = b.getAttribute('data-tm-h');
              body.querySelectorAll('[data-tm-h]').forEach(function (x) { x.setAttribute('aria-pressed', x === b ? 'true' : 'false'); });
            });
          });
          body.querySelector('#tm-send').addEventListener('click', function () {
            SD.api.sendTestNotification(chosen)
              .then(function () { SD.dsUi.closePanel(); SD.dsUi.showToast('Testmelding verstuurd'); })
              .catch(function (err) { SD.dsUi.showToast((err && err.message) || 'Testmelding mislukt.', { isError: true }); });
          });
        }
      });
    });

    main.querySelectorAll('[data-mm-uur]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var key = btn.getAttribute('data-mm-uur');
        var cur = cfg[key] || '17:00';
        var label = key === 'maandag_uur' ? 'Maandag' : (key === 'dinsdag_uur' ? 'Dinsdag' : 'Vrijdag');
        SD.dsUi.openPanel({
          title: label,
          html: '<div id="mm-wheel"></div><button type="button" class="ds-btn main wide knop" id="mm-save">Opslaan</button>',
          onRender: function (body) {
            var wheel = SD.dsUi.mountTimeWheel(body.querySelector('#mm-wheel'), cur);
            body.querySelector('#mm-save').addEventListener('click', function () {
              var payload = {};
              payload[key] = wheel.getValue();
              SD.api.adminSaveRoosterConfig(payload)
                .then(function () { SD.dsUi.closePanel(); SD.dsUi.showToast('Tijd opgeslagen'); return refreshAll(); })
                .catch(function (err) { SD.dsUi.showToast((err && err.message) || 'Opslaan mislukt.', { isError: true }); });
            });
          }
        });
      });
    });

    main.querySelector('#mm-pauze').addEventListener('click', function () {
      SD.api.adminSaveRoosterConfig({ meldingen_gepauzeerd: !cfg.meldingen_gepauzeerd })
        .then(function () { return refreshAll(); })
        .catch(function (err) { SD.dsUi.showToast((err && err.message) || 'Opslaan mislukt.', { isError: true }); });
    });

    main.querySelector('#mm-pauze-tot').addEventListener('click', function () {
      var chosen = cfg.pauze_tot || (SD.r06Logica ? SD.r06Logica.getAmsterdamDateParts().dateStr : '');
      SD.dsUi.openPanel({
        title: 'Pauze tot',
        html: '<div class="ds-drop" id="pt-cal"></div>' +
          '<button type="button" class="ds-btn main wide knop" id="pt-save">Opslaan</button>' +
          '<button type="button" class="ds-btn calm wide knop" id="pt-clear">Geen einddatum</button>',
        onRender: function (body) {
          SD.dsUi.mountCalendar(body.querySelector('#pt-cal'), { selected: chosen, onChange: function (iso) { chosen = iso; } });
          body.querySelector('#pt-save').addEventListener('click', function () {
            SD.api.adminSaveRoosterConfig({ pauze_tot: chosen || null })
              .then(function () { SD.dsUi.closePanel(); SD.dsUi.showToast('Pauzedatum opgeslagen'); return refreshAll(); })
              .catch(function (err) { SD.dsUi.showToast((err && err.message) || 'Opslaan mislukt.', { isError: true }); });
          });
          body.querySelector('#pt-clear').addEventListener('click', function () {
            SD.api.adminSaveRoosterConfig({ pauze_tot: null })
              .then(function () { SD.dsUi.closePanel(); SD.dsUi.showToast('Einddatum weggehaald'); return refreshAll(); })
              .catch(function (err) { SD.dsUi.showToast((err && err.message) || 'Opslaan mislukt.', { isError: true }); });
          });
        }
      });
    });
  }

  function render() {
    var auth = SD.settings ? SD.settings.getAuthState() : {};
    if (!auth.isAdmin) return;
    renderRail();
    var main = document.getElementById('macbook-main-area');
    if (!main) return;

    if (!cacheLoaded) {
      main.innerHTML = SD.dsUi.renderSkeleton('Overzicht', 'list');
      loadAdminCache().then(function () { render(); });
      return;
    }

    if (activeSection === 'over') renderOverzicht(main);
    else if (activeSection === 'hg') renderHuisgenoten(main);
    else if (activeSection === 'mshop') renderBoodschappen(main);
    else if (activeSection === 'mturf') renderTurven(main);
    else if (activeSection === 'prod') renderDrankjes(main);
    else if (activeSection === 'maandA') renderMaandAfsluiten(main);
    else if (activeSection === 'many') renderAnytimers(main);
    else if (activeSection === 'mbak') renderBakTijden(main);
    else if (activeSection === 'mtaken') renderTaken(main);
    else if (activeSection === 'mag') renderAgenda(main);
    else if (activeSection === 'mmeld') renderMeldingen(main);
    else if (activeSection === 'minst') SD.settings.renderSettingsPage(main);
  }

  SD.macbook = {
    NAV_GROUPS: NAV_GROUPS,
    render: render,
    refreshAll: refreshAll,
    setSection: function (s) { activeSection = s; render(); }
  };

  global.SD = SD;
})(window);
