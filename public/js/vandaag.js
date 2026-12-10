/* ============================================================================
   Huize Simba — Mobiel startscherm: Vandaag (Eis B2)
   Compact, actiegericht startscherm met:
   1. Openstaande acties (alleen zichtbaar als er iets openstaat)
   2. Snel turven (maandstand + 1-tik +1 standaardproduct + link naar Turven)
   3. Jouw taak deze week (met link naar Taken)
   4. Eerstvolgende in de agenda (met jouw RSVP-status + link naar Agenda)
   ============================================================================ */

(function (global) {
  'use strict';

  var SD = global.SD || {};

  function formatShortDate(dateStr) {
    if (!dateStr) return '';
    if (SD.roosterEngine && SD.roosterEngine.formatShortDutchDate) {
      return SD.roosterEngine.formatShortDutchDate(dateStr);
    }
    return String(dateStr);
  }

  function renderOpenActionsCard(actions, htState, myId) {
    if (!actions || actions.totalCount <= 0) return '';

    var hgMap = {};
    ((htState && htState.huisgenoten) || []).forEach(function (h) {
      hgMap[h.id] = h.naam;
    });

    var itemsHtml = [];

    // 1. Open RSVP-vragen (max 2)
    actions.rsvp.slice(0, 2).forEach(function (act) {
      var tijd = act.hele_dag || !act.start_tijd
        ? 'Hele dag'
        : (act.start_tijd + (act.eind_tijd ? '–' + act.eind_tijd : ''));
      itemsHtml.push(
        '<div class="vandaag-action-row" data-vandaag-rsvp-row="' + SD.utils.escapeHtml(act.id) + '">' +
          '<div class="vandaag-action-info">' +
            '<div class="vandaag-action-kicker">Ben je erbij?</div>' +
            '<div class="vandaag-action-title">' + SD.utils.escapeHtml(act.titel) + '</div>' +
            '<div class="vandaag-action-meta">' + SD.utils.escapeHtml(formatShortDate(act.datum) + ' · ' + tijd) + '</div>' +
          '</div>' +
          '<div class="vandaag-action-btns">' +
            '<button type="button" class="btn btn-sm btn-primary" data-vandaag-rsvp="' + SD.utils.escapeHtml(act.id) + '" data-rsvp-status="ja">Ja</button>' +
            '<button type="button" class="btn btn-sm" data-vandaag-rsvp="' + SD.utils.escapeHtml(act.id) + '" data-rsvp-status="nee">Nee</button>' +
          '</div>' +
        '</div>'
      );
    });

    // 1b. Open eetpolls (B2, D4)
    if (itemsHtml.length < 3 && Array.isArray(actions.eetpolls)) {
      actions.eetpolls.slice(0, 3 - itemsHtml.length).forEach(function (poll) {
        var makerNaam = hgMap[poll.maker_id] || 'Huisgenoot';
        itemsHtml.push(
          '<div class="vandaag-action-row is-stacked" data-vandaag-poll-row="' + SD.utils.escapeHtml(poll.id) + '">' +
            '<div class="vandaag-action-info">' +
              '<div class="vandaag-action-kicker">Samen eten · ' + SD.utils.escapeHtml(formatShortDate(poll.datum)) + '</div>' +
              '<div class="vandaag-action-title">' + SD.utils.escapeHtml(poll.wat || 'Eet je mee?') + '</div>' +
              '<div class="vandaag-action-meta">Door ' + SD.utils.escapeHtml(makerNaam) + '</div>' +
            '</div>' +
            '<div class="vandaag-action-btns is-three">' +
              '<button type="button" class="btn btn-sm btn-primary" data-vandaag-poll="' + SD.utils.escapeHtml(poll.id) + '" data-poll-status="ja">Ja</button>' +
              '<button type="button" class="btn btn-sm" data-vandaag-poll="' + SD.utils.escapeHtml(poll.id) + '" data-poll-status="misschien">Misschien</button>' +
              '<button type="button" class="btn btn-sm" data-vandaag-poll="' + SD.utils.escapeHtml(poll.id) + '" data-poll-status="nee">Nee</button>' +
            '</div>' +
          '</div>'
        );
      });
    }

    // 2. Inkomende ruilverzoeken
    if (itemsHtml.length < 3) {
      actions.ruilInkomend.slice(0, 3 - itemsHtml.length).forEach(function (rv) {
        var otherNaam = hgMap[rv.aanvrager_id] || 'Huisgenoot';
        var itemCount = Array.isArray(rv.items) ? rv.items.length : 0;
        itemsHtml.push(
          '<div class="vandaag-action-row">' +
            '<div class="vandaag-action-info">' +
              '<div class="vandaag-action-kicker">Ruilverzoek</div>' +
              '<div class="vandaag-action-title">Van ' + SD.utils.escapeHtml(otherNaam) + ' (' + itemCount + ' ' + (itemCount === 1 ? 'taak' : 'taken') + ')</div>' +
            '</div>' +
            '<div class="vandaag-action-btns">' +
              '<button type="button" class="btn btn-sm btn-primary" data-vandaag-rv="goedkeuren" data-rv-id="' + SD.utils.escapeHtml(rv.id) + '" data-rv-a="' + SD.utils.escapeHtml(rv.aanvrager_id) + '" data-rv-b="' + SD.utils.escapeHtml(rv.ontvanger_id) + '">Akkoord</button>' +
              '<button type="button" class="btn btn-sm btn-danger" data-vandaag-rv="afwijzen" data-rv-id="' + SD.utils.escapeHtml(rv.id) + '" data-rv-a="' + SD.utils.escapeHtml(rv.aanvrager_id) + '" data-rv-b="' + SD.utils.escapeHtml(rv.ontvanger_id) + '">Afwijzen</button>' +
            '</div>' +
          '</div>'
        );
      });
    }

    // 3. Bijna-sluitende datumprikkers
    if (itemsHtml.length < 3) {
      actions.prikkers.slice(0, 3 - itemsHtml.length).forEach(function (pr) {
        itemsHtml.push(
          '<div class="vandaag-action-row">' +
            '<div class="vandaag-action-info">' +
              '<div class="vandaag-action-kicker">Datumprikker sluit bijna</div>' +
              '<div class="vandaag-action-title">' + SD.utils.escapeHtml(pr.titel) + '</div>' +
              '<div class="vandaag-action-meta">Deadline ' + SD.utils.escapeHtml(formatShortDate(pr.deadline)) + '</div>' +
            '</div>' +
            '<div class="vandaag-action-btns">' +
              '<button type="button" class="btn btn-sm btn-primary" data-vandaag-open-prikker="' + SD.utils.escapeHtml(pr.id) + '">Invullen</button>' +
            '</div>' +
          '</div>'
        );
      });
    }

    var rest = Math.max(0, actions.totalCount - itemsHtml.length);
    var extraHtml = rest > 0
      ? '<div class="vandaag-action-extra">En nog ' + rest + ' openstaande ' + (rest === 1 ? 'actie' : 'acties') + ' in Taken &amp; Agenda.</div>'
      : '';

    return (
      '<section class="section-card vandaag-card vandaag-actions-card" aria-label="Openstaande acties">' +
        '<div class="vandaag-card-head">' +
          '<h2 class="section-card-title" style="margin:0;">Openstaande acties</h2>' +
          '<span class="tag tag-orange tabular">' + actions.totalCount + '</span>' +
        '</div>' +
        '<div class="vandaag-actions-list">' + itemsHtml.join('') + '</div>' +
        extraHtml +
      '</section>'
    );
  }

  function renderSnelTurvenCard(dashState, myId) {
    var summary = SD.vandaagLogica
      ? SD.vandaagLogica.getMyDefaultTurfSummary(dashState, myId)
      : { defaultProduct: null, me: null, totaalAantal: 0, totaalCenten: 0, laatsteTurf: null };

    if (!dashState || !myId || !summary.me) {
      return (
        '<section class="section-card vandaag-card">' +
          '<div class="vandaag-card-head"><h2 class="section-card-title" style="margin:0;">Snel turven</h2></div>' +
          '<p class="form-help" style="margin:0 0 10px 0;">Turfgegevens worden geladen…</p>' +
          '<button type="button" class="btn btn-sm" id="vandaag-goto-turven">Naar Turven &rarr;</button>' +
        '</section>'
      );
    }

    var defProd = summary.defaultProduct;
    var prodLabel = defProd ? defProd.naam : 'drankje';

    var undoHtml = '';
    if (summary.laatsteTurf && summary.laatsteTurf.seconden_over > 0) {
      var latest = summary.laatsteTurf;
      var qtyPrefix = latest.aantal && latest.aantal > 1 ? (latest.aantal + '× ') : '';
      undoHtml =
        '<div class="vandaag-undo-row">' +
          '<span>Laatste: <strong>' + SD.utils.escapeHtml(latest.huisgenoot_naam) + '</strong> · ' +
            qtyPrefix + SD.utils.escapeHtml(latest.product_naam) + ' ' +
            '<span class="tabular" id="vandaag-undo-countdown">(' + SD.utils.formatCountdown(latest.seconden_over) + ')</span>' +
          '</span>' +
          '<button type="button" class="btn btn-sm" id="vandaag-undo-btn">Ongedaan</button>' +
        '</div>';
    }

    return (
      '<section class="section-card vandaag-card vandaag-turf-card" aria-label="Snel turven">' +
        '<div class="vandaag-card-head">' +
          '<div>' +
            '<h2 class="section-card-title" style="margin:0;">Snel turven</h2>' +
            '<div class="vandaag-sub">Deze maand · ' + SD.utils.escapeHtml(summary.me.naam) + '</div>' +
          '</div>' +
          '<div class="vandaag-turf-stand">' +
            '<strong class="tabular">' + summary.totaalAantal + '</strong>' +
            '<span class="tabular">' + SD.utils.escapeHtml(SD.utils.formatEuro(summary.totaalCenten)) + '</span>' +
          '</div>' +
        '</div>' +
        '<button type="button" class="btn btn-primary btn-full vandaag-turf-btn" id="vandaag-quick-turf" data-turf-hg="' + SD.utils.escapeHtml(myId) + '">' +
          '+1 ' + SD.utils.escapeHtml(prodLabel) + ' turven' +
        '</button>' +
        undoHtml +
        '<button type="button" class="vandaag-link-btn" id="vandaag-goto-turven">Ander drankje of huisactiviteit &rarr;</button>' +
      '</section>'
    );
  }

  function renderMijnTaakCard(htState, myId) {
    if (!htState || !htState.config || !myId) {
      return (
        '<section class="section-card vandaag-card">' +
          '<div class="vandaag-card-head">' +
            '<h2 class="section-card-title" style="margin:0;">Jouw taak deze week</h2>' +
          '</div>' +
          '<p class="form-help" style="margin:0 0 8px 0;">Rooster ophalen…</p>' +
          '<button type="button" class="vandaag-link-btn" id="vandaag-goto-taken">Naar Taken &rarr;</button>' +
        '</section>'
      );
    }

    var currentMonday = htState.huidige_week_maandag;
    var weekData = SD.huistaken && SD.huistaken.computeWeek
      ? SD.huistaken.computeWeek(htState, currentMonday)
      : null;
    var myTasks = (weekData && weekData.byPersonTasks && weekData.byPersonTasks[myId]) || [];
    var isVrij = myTasks.length === 0;
    var statusRow = null;
    var statusList = htState.statussen || [];
    for (var i = 0; i < statusList.length; i++) {
      if (statusList[i].huisgenoot_id === myId) { statusRow = statusList[i]; break; }
    }

    var badgeHtml = '<span class="tag tag-amber">Nog open</span>';
    if (isVrij) {
      badgeHtml = '<span class="tag tag-muted">Vrij</span>';
    } else if (statusRow && statusRow.status === 'gedaan') {
      badgeHtml = '<span class="tag tag-green">Gedaan</span>';
    } else if (statusRow && statusRow.status === 'vrijgesteld') {
      badgeHtml = '<span class="tag tag-muted">Vrijgesteld</span>';
    } else if (statusRow && statusRow.status === 'gedaan_door_ander') {
      badgeHtml = '<span class="tag tag-green">Gedaan door ander</span>';
    }

    var taskTitle = isVrij
      ? 'Deze week vrij'
      : myTasks.map(function (mt) { return mt.taak.naam; }).join(' + ');
    var hasVuilnis = myTasks.some(function (mt) { return mt.taak && mt.taak.is_vuilnis; });
    var isChecker = weekData && weekData.checkerId === myId;

    return (
      '<section class="section-card vandaag-card" aria-label="Jouw taak deze week">' +
        '<div class="vandaag-card-head">' +
          '<div>' +
            '<div class="vandaag-kicker">Taakweek ma ' + SD.utils.escapeHtml(formatShortDate(currentMonday)) + '</div>' +
            '<h2 class="vandaag-title-cap">' + SD.utils.escapeHtml(taskTitle) + '</h2>' +
          '</div>' +
          badgeHtml +
        '</div>' +
        (hasVuilnis ? '<div class="vandaag-note">Let op vrijdag: vuilniszakken extra wegbrengen.</div>' : '') +
        (isChecker ? '<div class="vandaag-note">Jij bent deze week <strong>checker</strong>.</div>' : '') +
        '<button type="button" class="vandaag-link-btn" id="vandaag-goto-taken">Bekijken / afvinken &rarr;</button>' +
      '</section>'
    );
  }

  function renderNextAgendaCard(htState, myId) {
    var next = SD.vandaagLogica
      ? SD.vandaagLogica.getNextUpcomingActivity((htState && htState.activiteiten) || [], myId)
      : null;

    var bodyHtml = '';
    var badgeHtml = '';

    if (!htState) {
      bodyHtml = '<p class="form-help" style="margin:0 0 8px 0;">Agenda ophalen…</p>';
    } else if (!next) {
      bodyHtml = '<p class="form-help" style="margin:0 0 8px 0;">Geen komende huisactiviteiten gepland.</p>';
    } else {
      var act = next.activiteit;
      var tijd = act.hele_dag || !act.start_tijd
        ? 'Hele dag'
        : (act.start_tijd + (act.eind_tijd ? '–' + act.eind_tijd : ''));
      if (next.myStatus === 'ja') badgeHtml = '<span class="tag tag-green">Je gaat</span>';
      else if (next.myStatus === 'nee') badgeHtml = '<span class="tag tag-muted">Je gaat niet</span>';
      else badgeHtml = '<span class="tag tag-orange">Nog niet gereageerd</span>';

      bodyHtml =
        '<div class="vandaag-agenda-title">' + SD.utils.escapeHtml(act.titel) + '</div>' +
        '<div class="vandaag-sub" style="margin-bottom:8px;">' +
          SD.utils.escapeHtml(formatShortDate(act.datum) + ' · ' + tijd) +
          (act.locatie ? ' · ' + SD.utils.escapeHtml(act.locatie) : '') +
        '</div>';
    }

    return (
      '<section class="section-card vandaag-card" aria-label="Eerstvolgende in de agenda">' +
        '<div class="vandaag-card-head">' +
          '<h2 class="section-card-title" style="margin:0;">Eerstvolgende in agenda</h2>' +
          badgeHtml +
        '</div>' +
        bodyHtml +
        '<button type="button" class="vandaag-link-btn" id="vandaag-goto-agenda">Agenda openen &rarr;</button>' +
      '</section>'
    );
  }

  function renderBoodschappenCard(r04State) {
    var items = (r04State && r04State.boodschappen) || [];
    var openCount = SD.r04Logica ? SD.r04Logica.countOpenBoodschappen(items) : 0;
    var badgeHtml = openCount > 0
      ? '<span class="tag tag-orange tabular">' + openCount + ' open</span>'
      : '<span class="tag tag-green">Alles in huis</span>';

    return (
      '<section class="section-card vandaag-card vandaag-shop-card" aria-label="Boodschappen">' +
        '<div class="vandaag-card-head">' +
          '<h2 class="section-card-title" style="margin:0;">Boodschappen</h2>' +
          badgeHtml +
        '</div>' +
        '<form id="vandaag-shop-form" class="vandaag-shop-form">' +
          '<input type="text" class="form-input" id="vandaag-shop-input" maxlength="60" placeholder="Snel product toevoegen…" aria-label="Product toevoegen">' +
          '<button type="submit" class="btn btn-primary" id="vandaag-shop-submit">Toevoegen</button>' +
        '</form>' +
        '<button type="button" class="vandaag-link-btn" id="vandaag-goto-boodschappen">Alles bekijken &rarr;</button>' +
      '</section>'
    );
  }

  function render(container) {
    if (!container) return;
    var dashState = SD.offline ? SD.offline.getEffectiveState() : null;
    var htState = SD.huistaken && SD.huistaken.getState ? SD.huistaken.getState() : null;
    var r04State = SD.r04 && SD.r04.getState ? SD.r04.getState() : null;
    var auth = SD.settings ? SD.settings.getAuthState() : {};
    var myId = auth.huisgenootId || (htState && htState.mijn_huisgenoot_id) || null;

    if (!htState && SD.huistaken && SD.huistaken.loadState && navigator.onLine !== false) {
      SD.huistaken.loadState(null);
    }
    if (!r04State && SD.r04 && SD.r04.loadState && navigator.onLine !== false) {
      SD.r04.loadState(false);
    }

    var actions = SD.vandaagLogica && htState
      ? SD.vandaagLogica.collectOpenActions({
          activiteiten: htState.activiteiten || [],
          ruilverzoeken: htState.ruilverzoeken || [],
          prikkers: htState.prikkers || [],
          eetpolls: (r04State && r04State.eetpolls) || [],
          myId: myId,
          currentMonday: htState.huidige_week_maandag
        })
      : { rsvp: [], ruilInkomend: [], ruilUitgaand: [], prikkers: [], eetpolls: [], totalCount: 0 };

    container.innerHTML =
      '<div class="vandaag-stack">' +
        renderOpenActionsCard(actions, htState, myId) +
        renderSnelTurvenCard(dashState, myId) +
        renderBoodschappenCard(r04State) +
        renderMijnTaakCard(htState, myId) +
        renderNextAgendaCard(htState, myId) +
      '</div>';

    var quickBtn = container.querySelector('#vandaag-quick-turf');
    if (quickBtn) {
      quickBtn.addEventListener('click', function () {
        var hgId = quickBtn.getAttribute('data-turf-hg');
        if (SD.app && SD.app.handleQuickDefaultTurf) {
          SD.app.handleQuickDefaultTurf(hgId);
        }
      });
    }

    var undoBtn = container.querySelector('#vandaag-undo-btn');
    if (undoBtn) {
      undoBtn.addEventListener('click', function () {
        if (SD.app && SD.app.handleUndo) SD.app.handleUndo();
      });
    }

    var gotoTurven = container.querySelector('#vandaag-goto-turven');
    if (gotoTurven) {
      gotoTurven.addEventListener('click', function () {
        if (SD.app && SD.app.setPhoneView) SD.app.setPhoneView('turven', { subtab: 'turven' });
      });
    }

    var gotoTaken = container.querySelector('#vandaag-goto-taken');
    if (gotoTaken) {
      gotoTaken.addEventListener('click', function () {
        if (SD.app && SD.app.setPhoneView) SD.app.setPhoneView('taken', { subtab: 'mijn' });
      });
    }

    var gotoAgenda = container.querySelector('#vandaag-goto-agenda');
    if (gotoAgenda) {
      gotoAgenda.addEventListener('click', function () {
        if (SD.app && SD.app.setPhoneView) SD.app.setPhoneView('agenda', { subtab: 'maand' });
      });
    }

    var gotoShop = container.querySelector('#vandaag-goto-boodschappen');
    if (gotoShop) {
      gotoShop.addEventListener('click', function () {
        if (SD.app && SD.app.openPhoneBoodschappen) SD.app.openPhoneBoodschappen('vandaag');
      });
    }

    var shopForm = container.querySelector('#vandaag-shop-form');
    if (shopForm) {
      shopForm.addEventListener('submit', function (e) {
        e.preventDefault();
        if (!SD.app || !SD.app.isOnline()) {
          SD.utils.showToast('Geen internetverbinding. Boodschap niet opgeslagen.', 'error');
          return;
        }
        var inp = container.querySelector('#vandaag-shop-input');
        var btn = container.querySelector('#vandaag-shop-submit');
        var check = SD.r04Logica ? SD.r04Logica.validateBoodschap(inp.value, null) : { ok: !!inp.value.trim(), product: inp.value.trim(), aantal: null };
        if (!check.ok) {
          SD.utils.showToast(check.error || 'Vul een product in.', 'error');
          return;
        }
        btn.disabled = true;
        SD.api
          .addBoodschap(check.product, null)
          .then(function () {
            SD.utils.showToast(check.product + ' toegevoegd aan boodschappenlijst!', 'success');
            if (SD.r04 && SD.r04.loadState) return SD.r04.loadState(true);
          })
          .then(function () { render(container); })
          .catch(function (err) {
            btn.disabled = false;
            SD.utils.showToast((err && err.message) || 'Toevoegen mislukt.', 'error');
          });
      });
    }

    container.querySelectorAll('[data-vandaag-poll]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var pollId = btn.getAttribute('data-vandaag-poll');
        var status = btn.getAttribute('data-poll-status');
        if (!SD.app || !SD.app.isOnline()) {
          SD.utils.showToast('Geen internetverbinding. Probeer het later opnieuw.', 'error');
          return;
        }
        var row = container.querySelector('[data-vandaag-poll-row="' + pollId + '"]');
        if (row) row.querySelectorAll('button').forEach(function (b) { b.disabled = true; });
        SD.api
          .respondEetpoll(pollId, status)
          .then(function () {
            SD.utils.showToast('Antwoord opgeslagen: ' + status + '.', 'success');
            if (SD.r04 && SD.r04.loadState) return SD.r04.loadState(true);
          })
          .then(function () { render(container); })
          .catch(function (err) {
            if (row) row.querySelectorAll('button').forEach(function (b) { b.disabled = false; });
            SD.utils.showToast((err && err.message) || 'Opslaan mislukt.', 'error');
          });
      });
    });

    container.querySelectorAll('[data-vandaag-open-prikker]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        if (SD.app && SD.app.setPhoneView) SD.app.setPhoneView('agenda', { subtab: 'prikker' });
      });
    });

    container.querySelectorAll('[data-vandaag-rsvp]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var actId = btn.getAttribute('data-vandaag-rsvp');
        var status = btn.getAttribute('data-rsvp-status');
        if (!SD.app || !SD.app.isOnline()) {
          SD.utils.showToast('Geen internetverbinding. Probeer het later opnieuw.', 'error');
          return;
        }
        var row = container.querySelector('[data-vandaag-rsvp-row="' + actId + '"]');
        if (row) row.querySelectorAll('button').forEach(function (b) { b.disabled = true; });

        var req = (SD.huistaken && SD.huistaken.respondToActivityRsvp)
          ? SD.huistaken.respondToActivityRsvp(actId, status, myId)
          : SD.api.setActiviteitAanwezigheid(actId, status).then(function () {
              SD.utils.showToast(status === 'ja' ? 'Opgeslagen: je bent erbij!' : 'Opgeslagen: je bent er niet bij.', 'success');
              return SD.huistaken && SD.huistaken.loadState ? SD.huistaken.loadState(null) : null;
            });

        Promise.resolve(req)
          .then(function () { render(container); })
          .catch(function (err) {
            if (row) row.querySelectorAll('button').forEach(function (b) { b.disabled = false; });
            SD.utils.showToast((err && err.message) || 'Antwoord opslaan mislukt.', 'error');
          });
      });
    });

    container.querySelectorAll('[data-vandaag-rv]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var rvId = btn.getAttribute('data-rv-id');
        var actie = btn.getAttribute('data-vandaag-rv');
        var aId = btn.getAttribute('data-rv-a');
        var bId = btn.getAttribute('data-rv-b');
        if (!SD.app || !SD.app.isOnline()) {
          SD.utils.showToast('Geen internetverbinding.', 'error');
          return;
        }
        btn.disabled = true;

        var req = (SD.huistaken && SD.huistaken.respondToSwapRequest)
          ? SD.huistaken.respondToSwapRequest(rvId, actie, aId, bId)
          : SD.api.respondRuilverzoek(rvId, actie).then(function (row) {
              if (row && row.status === 'vervallen') {
                SD.utils.showToast('Dit ruilverzoek is vervallen.', 'info');
              } else if (actie === 'goedkeuren') {
                SD.utils.showToast('Ruil goedgekeurd! Het rooster is aangepast.', 'success');
                SD.api.triggerNotificationEvent({ event: 'ruil_goedgekeurd', aanvrager_id: aId, ontvanger_id: bId });
              } else {
                SD.utils.showToast('Ruilverzoek afgewezen.', 'info');
                SD.api.triggerNotificationEvent({ event: 'ruil_afgewezen', aanvrager_id: aId, ontvanger_id: bId });
              }
              return SD.huistaken && SD.huistaken.loadState ? SD.huistaken.loadState(null) : null;
            });

        Promise.resolve(req)
          .then(function () { render(container); })
          .catch(function (err) {
            btn.disabled = false;
            SD.utils.showToast((err && err.message) || 'Actie mislukt.', 'error');
          });
      });
    });
  }

  SD.vandaag = {
    render: render
  };

  global.SD = SD;
})(window);
