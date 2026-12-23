/* ============================================================================
   Huize Simba — Telefoon startscherm: Vandaag (B1–B5)
   - Turven altijd bovenaan op vaste plek (met 10 min "Ongedaan maken")
   - Wacht op jou (eerste 2 direct, rest achter "Nog N tonen")
   - Deze week (jouw taak, verjaardagen zonder grap, overige events)
   - Boodschappen (samenvatting + snel toevoegen)
   - Rechtsboven belletje met ongelezen teller
   - Opstart pop-upwachtrij: verjaardag eerst, dan eenmalig activiteiten/eetpolls
   ============================================================================ */

(function (global) {
  'use strict';

  var SD = global.SD || {};
  var showAllOpen = false;
  var popupCheckedForUser = null;
  var activePopupQueue = [];
  var activePopupIndex = 0;

  function esc(str) {
    return (SD.utils && SD.utils.escapeHtml) ? SD.utils.escapeHtml(str) : String(str || '');
  }

  function ic(name) {
    return SD.dsIcons ? SD.dsIcons.icon(name) : '';
  }

  function tile(name, cat, extra) {
    return SD.dsIcons ? SD.dsIcons.tile(name, cat, extra) : '';
  }

  function person(naam, kleur, extra) {
    return SD.dsIcons ? SD.dsIcons.person(naam, kleur, extra) : '';
  }

  function shortDate(dateStr) {
    return SD.dsUi ? SD.dsUi.formatShortDate(dateStr) : String(dateStr || '');
  }

  function relDate(dateStr, todayStr) {
    return SD.dsUi ? SD.dsUi.formatRelativeDate(dateStr, todayStr) : shortDate(dateStr);
  }

  function buildHgMap(htState, r04State) {
    var map = {};
    ((htState && htState.huisgenoten) || []).forEach(function (h) { if (h && h.id) map[h.id] = h; });
    ((r04State && r04State.huisgenoten) || []).forEach(function (h) { if (h && h.id) map[h.id] = h; });
    return map;
  }

  function collectRuilAanpassingen(myId) {
    var list = (SD.huistaken && SD.huistaken.getRuilAanpassingen) ? SD.huistaken.getRuilAanpassingen() : [];
    return (list || []).filter(function (ra) {
      return ra && ra.status === 'open' && ra.ontvanger_id === myId;
    });
  }

  function buildOpenItems(htState, r04State, myId) {
    var items = [];
    if (!myId) return items;
    var hgMap = buildHgMap(htState, r04State);
    var todayStr = (htState && htState.amsterdam_date) ||
      (SD.r06Logica ? SD.r06Logica.getAmsterdamDateParts().dateStr : '');

    var actions = (SD.vandaagLogica && htState)
      ? SD.vandaagLogica.collectOpenActions({
          activiteiten: htState.activiteiten || [],
          ruilverzoeken: htState.ruilverzoeken || [],
          prikkers: htState.prikkers || [],
          eetpolls: (r04State && r04State.eetpolls) || [],
          myId: myId,
          currentMonday: htState.huidige_week_maandag
        })
      : { rsvp: [], ruilInkomend: [], prikkers: [], eetpolls: [] };

    // 1. Open eetpolls (3-delig: Ja / Misschien / Nee)
    (actions.eetpolls || []).forEach(function (poll) {
      var maker = hgMap[poll.maker_id];
      var yesPeople = [];
      (poll.antwoorden || []).forEach(function (a) {
        if (a && a.status === 'ja' && hgMap[a.huisgenoot_id]) yesPeople.push(hgMap[a.huisgenoot_id]);
      });
      items.push({
        kind: 'eetpoll',
        id: poll.id,
        icon: 'cooking-pot',
        cat: 'b',
        title: poll.wat || 'Samen eten',
        sub: 'Samen eten, ' + relDate(poll.datum, todayStr).toLowerCase() + (maker ? ' · ' + maker.naam : ''),
        people: yesPeople,
        choices: [['yes', 'Ja'], ['maybe', 'Misschien'], ['no', 'Nee']],
        val: ''
      });
    });

    // 2. Open activiteiten (Erbij / Niet erbij)
    (actions.rsvp || []).forEach(function (act) {
      var yesPeople = [];
      (act.aanwezigheid || []).forEach(function (a) {
        if (a && a.status === 'ja' && hgMap[a.huisgenoot_id]) yesPeople.push(hgMap[a.huisgenoot_id]);
      });
      var tijd = (!act.hele_dag && act.start_tijd) ? ', ' + act.start_tijd : '';
      items.push({
        kind: 'rsvp',
        id: act.id,
        icon: 'confetti',
        cat: 'b',
        title: act.titel,
        sub: shortDate(act.datum) + tijd,
        people: yesPeople,
        choices: [['yes', 'Erbij'], ['no', 'Niet erbij']],
        val: ''
      });
    });

    // 3. Inkomende ruilverzoeken
    (actions.ruilInkomend || []).forEach(function (rv) {
      var from = hgMap[rv.aanvrager_id];
      var sum = (rv.items || []).map(function (it) {
        return (it.taak_naam || 'taak') + ' ' + shortDate(it.week_maandag);
      }).join(', ');
      items.push({
        kind: 'ruil',
        id: rv.id,
        aId: rv.aanvrager_id,
        bId: rv.ontvanger_id,
        icon: 'arrows-left-right',
        cat: 'a',
        title: (from ? from.naam : 'Huisgenoot') + ' wil ruilen',
        sub: sum || 'Open ruilverzoek',
        people: [],
        choices: [['yes', 'Ruilen'], ['no', 'Niet ruilen']],
        val: ''
      });
    });

    // 4. Inkomende ruil-aanpassingen (D6)
    collectRuilAanpassingen(myId).forEach(function (ra) {
      var from = hgMap[ra.aanvrager_id];
      var what = ra.actie === 'wijzigen' ? 'wil ruil wijzigen' : 'wil ruil terugdraaien';
      items.push({
        kind: 'ruil_aanpassing',
        id: ra.id,
        aId: ra.aanvrager_id,
        bId: ra.ontvanger_id,
        actie: ra.actie,
        icon: 'arrows-left-right',
        cat: 'a',
        title: (from ? from.naam : 'Huisgenoot') + ' ' + what,
        sub: SD.huistaken && SD.huistaken.summarizeAanpassing ? SD.huistaken.summarizeAanpassing(ra, myId) : 'Akkoord nodig om aan te passen',
        people: [],
        choices: [['yes', 'Akkoord'], ['no', 'Nee']],
        val: ''
      });
    });

    // 5. Open datumprikkers
    (actions.prikkers || []).forEach(function (pr) {
      items.push({
        kind: 'prikker',
        id: pr.id,
        icon: 'calendar-dots',
        cat: 'b',
        title: pr.titel,
        sub: 'Invullen kan tot ' + shortDate(pr.deadline),
        people: [],
        choices: null
      });
    });

    return items;
  }

  function renderOpenItemHtml(it) {
    var avsHtml = '';
    if (it.people && it.people.length) {
      avsHtml = '<span class="avs" aria-label="' + esc(it.people.map(function (p) { return p.naam; }).join(', ')) + '">' +
        it.people.slice(0, 4).map(function (p) { return person(p.naam, p.kleur); }).join('') +
      '</span>';
    }
    var rightBtn = !it.choices
      ? '<button type="button" class="ds-btn soft" data-v-open-prikker="' + esc(it.id) + '">Invullen</button>'
      : '';

    var choiceHtml = '';
    if (it.choices) {
      var isThree = it.choices.length > 2;
      choiceHtml =
        '<div class="ds-choice' + (isThree ? ' drie' : '') + '" data-v="' + esc(it.val || '') + '" role="group" aria-label="' + esc(it.title) + '">' +
          '<i></i>' +
          it.choices.map(function (pair) {
            return '<button type="button" data-v-act="' + esc(it.kind) + '" data-v-id="' + esc(it.id) + '" data-v-val="' + esc(pair[0]) + '"' +
              (it.aId ? ' data-v-a="' + esc(it.aId) + '"' : '') +
              (it.bId ? ' data-v-b="' + esc(it.bId) + '"' : '') +
              ' aria-pressed="' + (it.val === pair[0] ? 'true' : 'false') + '">' + esc(pair[1]) + '</button>';
          }).join('') +
        '</div>';
    }

    return (
      '<div class="vraag">' +
        '<div class="kop">' +
          tile(it.icon, it.cat) +
          '<div class="grow">' +
            '<div class="ds-item lijn">' + esc(it.title) + '</div>' +
            '<div class="ds-sub">' + esc(it.sub) + '</div>' +
          '</div>' +
          avsHtml + rightBtn +
        '</div>' +
        choiceHtml +
      '</div>'
    );
  }

  function renderTurfCard(dashState, myId) {
    var summary = SD.vandaagLogica
      ? SD.vandaagLogica.getMyDefaultTurfSummary(dashState, myId)
      : { defaultProduct: null, me: null, totaalAantal: 0, totaalCenten: 0, perProduct: [], laatsteTurf: null };

    var defProd = summary.defaultProduct;
    var prodName = defProd ? defProd.naam : 'Bier';
    var prodIcon = SD.dsIcons ? SD.dsIcons.drinkIcon(prodName) : 'beer-stein';
    var defCount = 0;
    var otherParts = [];
    (summary.perProduct || []).forEach(function (pp) {
      if (defProd && pp.product_id === defProd.id) defCount = pp.aantal || 0;
      else if (pp.aantal > 0) otherParts.push(pp.aantal + ' ' + String(pp.product_naam || '').toLowerCase());
    });
    var monthName = (dashState && dashState.huidige_maand && dashState.huidige_maand.maand_naam) ||
      (SD.utils ? SD.utils.getAmsterdamParts().monthName : '');
    var subText = (otherParts.length ? ('en ' + otherParts.join(', ') + ' ') : '') + 'in ' + monthName;
    var hasUndo = summary.laatsteTurf && summary.laatsteTurf.seconden_over > 0;
    var offline = SD.app && SD.app.isOnline && !SD.app.isOnline();

    return (
      '<section class="ds-card big" aria-label="Voor jezelf turven">' +
        '<div class="turf-top">' +
          tile(prodIcon, 'a', 'big') +
          '<div class="grow">' +
            '<strong class="num" id="vandaag-tel">' + defCount + '</strong> ' +
            '<span class="ds-item">' + esc(prodName.toLowerCase()) + '</span>' +
            '<div class="ds-sub">' + esc(subText) + '</div>' +
          '</div>' +
          '<span class="ds-item num">' + esc(SD.utils.formatEuro(summary.totaalCenten)) + '</span>' +
        '</div>' +
        '<button type="button" class="ds-btn main wide" id="vandaag-quick-turf" data-turf-hg="' + esc(myId || '') + '">' +
          esc(prodName) + ' turven' +
        '</button>' +
        '<div class="half">' +
          '<button type="button" class="ds-btn calm" id="vandaag-goto-turven">Iets anders</button>' +
          (hasUndo && !offline
            ? '<button type="button" class="ds-btn calm" id="vandaag-undo-btn">Ongedaan maken</button>'
            : (hasUndo
              ? '<button type="button" class="ds-btn calm" id="vandaag-undo-btn">Ongedaan (' + esc(SD.utils.formatCountdown(summary.laatsteTurf.seconden_over)) + ')</button>'
              : '')) +
        '</div>' +
      '</section>'
    );
  }

  function renderThisWeekSection(htState, r04State, myId, todayStr) {
    var rows = [];
    if (htState && htState.config && myId && SD.huistaken && SD.huistaken.computeWeek) {
      var curMon = htState.huidige_week_maandag;
      var weekData = SD.huistaken.computeWeek(htState, curMon);
      var myTasks = (weekData && weekData.byPersonTasks && weekData.byPersonTasks[myId]) || [];
      var stRow = (htState.statussen || []).find(function (s) { return s.huisgenoot_id === myId; });
      var isDone = stRow && (stRow.status === 'gedaan' || stRow.status === 'gedaan_door_ander');
      if (myTasks.length) {
        var names = myTasks.map(function (mt) { return SD.utils.capitalize(mt.taak.naam); }).join(' + ');
        var firstIcon = SD.dsIcons.taskIcon(myTasks[0].taak.slug || myTasks[0].taak.naam, false);
        rows.push(
          '<button type="button" class="ds-row" id="vandaag-goto-taken">' +
            tile(firstIcon, 'a') +
            '<span class="grow"><span class="ds-item lijn">' + esc(names) + '</span><span class="ds-sub">Jouw taak, ' + esc(shortDate(curMon)) + '</span></span>' +
            (isDone ? '<span class="klaar">Gedaan</span>' : '<span class="open">Nog open</span>') +
            ic('caret-right') +
          '</button>'
        );
      } else {
        rows.push(
          '<button type="button" class="ds-row" id="vandaag-goto-taken">' +
            tile('umbrella', '') +
            '<span class="grow"><span class="ds-item lijn">Vrij</span><span class="ds-sub">Jouw week, ' + esc(shortDate(curMon)) + '</span></span>' +
            ic('caret-right') +
          '</button>'
        );
      }
    }

    // Verjaardagen deze week (B5: geen grap!)
    var endWeek = SD.roosterEngine ? SD.roosterEngine.addDays(todayStr, 6) : todayStr;
    if (SD.r04Logica && r04State && Array.isArray(r04State.huisgenoten)) {
      var bdays = SD.r04Logica.getBirthdaysInRange(r04State.huisgenoten, todayStr, endWeek);
      bdays.forEach(function (b) {
        rows.push(
          '<div class="ds-row">' +
            tile('cake', 'c') +
            '<span class="grow"><span class="ds-item lijn">' + esc(b.huisgenoot.naam) + ' is jarig</span><span class="ds-sub">' + esc(relDate(b.datum, todayStr)) + '</span></span>' +
          '</div>'
        );
      });
    }

    // Overige activiteiten / woonkamer deze week die al beantwoord zijn
    if (htState && Array.isArray(htState.activiteiten)) {
      htState.activiteiten
        .filter(function (a) { return a && a.datum >= todayStr && a.datum <= endWeek; })
        .slice(0, 3)
        .forEach(function (a) {
          var tijd = (!a.hele_dag && a.start_tijd) ? ', ' + a.start_tijd : '';
          rows.push(
            '<button type="button" class="ds-row" data-v-open-act="' + esc(a.id) + '">' +
              tile('confetti', 'b') +
              '<span class="grow"><span class="ds-item lijn">' + esc(a.titel) + '</span><span class="ds-sub">' + esc(relDate(a.datum, todayStr) + tijd) + '</span></span>' +
              ic('caret-right') +
            '</button>'
          );
        });
    }

    if (!rows.length) return '';
    return '<h2 class="ds-section">Deze week</h2><div class="ds-list">' + rows.join('') + '</div>';
  }

  function renderBoodschappenSection(r04State) {
    var items = (r04State && r04State.boodschappen) || [];
    var openItems = items.filter(function (b) { return b && !b.gekocht_op; });
    var count = openItems.length;
    var sub = count
      ? openItems.slice(-3).map(function (b) { return b.product; }).join(', ')
      : 'Zet erop wat er mist';

    return (
      '<h2 class="ds-section">Boodschappen</h2>' +
      '<div class="ds-list">' +
        '<button type="button" class="ds-row noline" id="vandaag-goto-boodschappen">' +
          tile('basket', 'a') +
          '<span class="grow">' +
            '<span class="ds-item lijn">' + (count ? (count + ' op de lijst') : 'Alles in huis') + '</span>' +
            '<span class="ds-sub">' + esc(sub) + '</span>' +
          '</span>' +
          ic('caret-right') +
        '</button>' +
        '<form class="shop" id="vandaag-shop-form">' +
          '<input id="vandaag-shop-input" maxlength="60" placeholder="Wat is er op?" aria-label="Boodschap toevoegen" autocomplete="off" enterkeyhint="done">' +
          '<button type="submit" id="vandaag-shop-submit" aria-label="Zet op de lijst">' + ic('plus') + '</button>' +
        '</form>' +
      '</div>'
    );
  }

  function render(container, opts) {
    if (!container) return;
    var o = opts || {};
    var prevShopInput = container.querySelector('#vandaag-shop-input');
    var savedShopDraft = prevShopInput ? {
      value: prevShopInput.value,
      focused: document.activeElement === prevShopInput,
      selStart: prevShopInput.selectionStart,
      selEnd: prevShopInput.selectionEnd
    } : null;
    var dashState = SD.offline ? SD.offline.getEffectiveState() : null;
    var htState = SD.huistaken && SD.huistaken.getState ? SD.huistaken.getState() : null;
    var r04State = SD.r04 && SD.r04.getState ? SD.r04.getState() : null;
    var auth = SD.settings ? SD.settings.getAuthState() : {};
    var myId = auth.huisgenootId || (htState && htState.mijn_huisgenoot_id) || null;
    var todayStr = (htState && htState.amsterdam_date) ||
      (SD.r06Logica ? SD.r06Logica.getAmsterdamDateParts().dateStr : '');
    var offline = SD.app && SD.app.isOnline && !SD.app.isOnline();

    if (!dashState) {
      if (SD.app && SD.app.hasLoadError && SD.app.hasLoadError()) {
        container.innerHTML = SD.dsUi.renderErrorState('Vandaag', 'Er is niets kwijt. Probeer het zo nog eens.', 'vandaag-retry');
        var retry = container.querySelector('#vandaag-retry');
        if (retry) retry.addEventListener('click', function () { SD.app.refreshState(true); });
      } else {
        container.innerHTML = SD.dsUi.renderSkeleton('Vandaag', 'vandaag');
      }
      return;
    }

    if (!htState && SD.huistaken && SD.huistaken.loadState && navigator.onLine !== false) {
      SD.huistaken.loadState(null).catch(function () {});
    }
    if (!r04State && SD.r04 && SD.r04.loadState && navigator.onLine !== false) {
      SD.r04.loadState(false).catch(function () {});
    }

    var unread = (SD.r05 && SD.r05.getUnreadCount) ? SD.r05.getUnreadCount() : 0;
    var showBell = SD.r05 && SD.r05.getState && SD.settings && SD.settings.getDeviceMode() === 'mobiel' && !!myId;

    var openItems = buildOpenItems(htState, r04State, myId);
    var visibleOpen = showAllOpen ? openItems : openItems.slice(0, 2);
    var hiddenCount = Math.max(0, openItems.length - visibleOpen.length);

    var openSectionHtml = openItems.length
      ? '<h2 class="ds-section">Wacht op jou<span class="ds-count num" style="margin:0">' + openItems.length + '</span></h2>' +
        '<div class="ds-list">' +
          visibleOpen.map(renderOpenItemHtml).join('') +
          (hiddenCount > 0
            ? '<button type="button" class="meer" id="vandaag-show-all-open" style="margin:0;min-height:52px">Nog ' + hiddenCount + ' tonen</button>'
            : '') +
        '</div>'
      : '';

    container.innerHTML =
      '<header class="ds-top">' +
        '<div>' +
          '<h1 class="ds-title">Vandaag</h1>' +
          '<p class="top-date">' + esc(shortDate(todayStr)) + '</p>' +
        '</div>' +
        '<span class="sp"></span>' +
        (showBell
          ? '<button type="button" class="ds-icon-btn bell" id="phone-bell-btn" aria-label="Meldingen' + (unread ? ', ' + unread + ' nieuw' : '') + '">' +
              ic('bell') +
              '<b id="phone-bell-badge" class="' + (unread > 0 ? '' : 'hidden') + '">' + (unread > 99 ? '99+' : unread) + '</b>' +
            '</button>'
          : '') +
      '</header>' +
      (offline ? SD.dsUi.renderOfflineBanner() : '') +
      renderTurfCard(dashState, myId) +
      openSectionHtml +
      renderThisWeekSection(htState, r04State, myId, todayStr) +
      renderBoodschappenSection(r04State);

    if (SD.r05 && SD.r05.updateBellBadge) SD.r05.updateBellBadge();
    if (savedShopDraft && savedShopDraft.value !== '') {
      var restoredShopInput = container.querySelector('#vandaag-shop-input');
      if (restoredShopInput) {
        restoredShopInput.value = savedShopDraft.value;
        if (savedShopDraft.focused) {
          try {
            restoredShopInput.focus({ preventScroll: true });
            if (typeof savedShopDraft.selStart === 'number' && typeof savedShopDraft.selEnd === 'number') {
              restoredShopInput.setSelectionRange(savedShopDraft.selStart, savedShopDraft.selEnd);
            }
          } catch (e) {}
        }
      }
    }
    if (o.animateTik) {
      var telEl = container.querySelector('#vandaag-tel');
      if (telEl) telEl.classList.add('tik');
    }

    var bellBtn = container.querySelector('#phone-bell-btn');
    if (bellBtn) {
      bellBtn.addEventListener('click', function () {
        if (SD.r05 && SD.r05.openMeldingenPanel) SD.r05.openMeldingenPanel();
      });
    }

    var quickBtn = container.querySelector('#vandaag-quick-turf');
    if (quickBtn) {
      quickBtn.addEventListener('click', function () {
        if (SD.app && SD.app.handleQuickDefaultTurf) {
          SD.app.handleQuickDefaultTurf(quickBtn.getAttribute('data-turf-hg'));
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

    var showAllBtn = container.querySelector('#vandaag-show-all-open');
    if (showAllBtn) {
      showAllBtn.addEventListener('click', function () {
        showAllOpen = true;
        render(container);
      });
    }

    var gotoTaken = container.querySelector('#vandaag-goto-taken');
    if (gotoTaken) {
      gotoTaken.addEventListener('click', function () {
        if (SD.app && SD.app.setPhoneView) SD.app.setPhoneView('taken', { subtab: 'mijn' });
      });
    }

    container.querySelectorAll('[data-v-open-act]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var actId = btn.getAttribute('data-v-open-act');
        if (SD.agenda && SD.agenda.openActivityDetailById) {
          SD.agenda.openActivityDetailById(actId);
        } else if (SD.app && SD.app.setPhoneView) {
          SD.app.setPhoneView('agenda', { subtab: 'lijst' });
        }
      });
    });

    container.querySelectorAll('[data-v-open-prikker]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        if (SD.app && SD.app.setPhoneView) SD.app.setPhoneView('agenda', { subtab: 'prikker' });
      });
    });

    container.querySelectorAll('[data-v-act]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        if (!SD.app || !SD.app.isOnline()) {
          SD.dsUi.showToast('Dit kan weer zodra je internet hebt.');
          return;
        }
        var kind = btn.getAttribute('data-v-act');
        var id = btn.getAttribute('data-v-id');
        var val = btn.getAttribute('data-v-val');
        var group = btn.parentNode;
        group.setAttribute('data-v', val);
        group.querySelectorAll('button').forEach(function (b) {
          b.setAttribute('aria-pressed', b === btn ? 'true' : 'false');
          b.disabled = true;
        });

        var p;
        if (kind === 'eetpoll') {
          var status = val === 'yes' ? 'ja' : (val === 'maybe' ? 'misschien' : 'nee');
          p = SD.api.respondEetpoll(id, status).then(function () {
            return SD.r04 && SD.r04.loadState ? SD.r04.loadState(true) : null;
          });
        } else if (kind === 'rsvp') {
          var rsvpStatus = val === 'yes' ? 'ja' : 'nee';
          p = SD.api.setActiviteitAanwezigheid(id, rsvpStatus).then(function () {
            return SD.huistaken && SD.huistaken.loadState ? SD.huistaken.loadState(null) : null;
          });
        } else if (kind === 'ruil') {
          var rvActie = val === 'yes' ? 'goedkeuren' : 'afwijzen';
          var aId = btn.getAttribute('data-v-a');
          var bId = btn.getAttribute('data-v-b');
          p = SD.api.respondRuilverzoek(id, rvActie).then(function () {
            if (SD.api.triggerNotificationEvent) {
              SD.api.triggerNotificationEvent({
                event: rvActie === 'goedkeuren' ? 'ruil_goedgekeurd' : 'ruil_afgewezen',
                aanvrager_id: aId,
                ontvanger_id: bId
              }).catch(function () {});
            }
            return SD.huistaken && SD.huistaken.loadState ? SD.huistaken.loadState(null) : null;
          });
        } else if (kind === 'ruil_aanpassing') {
          var raActie = val === 'yes' ? 'goedkeuren' : 'afwijzen';
          p = SD.api.r06RespondRuilAanpassing(id, raActie).then(function (res) {
            if (res && res.status === 'vervallen') {
              SD.dsUi.showToast('Dit verzoek is vervallen (een week is voorbij of het rooster is gewijzigd). De oude ruil blijft staan.', { isError: true });
            } else {
              SD.dsUi.showToast(raActie === 'goedkeuren' ? 'Ruil aangepast' : 'Afgewezen, de ruil blijft staan');
            }
            return SD.huistaken && SD.huistaken.loadState ? SD.huistaken.loadState(null) : null;
          });
        }

        Promise.resolve(p)
          .then(function () { if (SD.app && SD.app.renderAll) SD.app.renderAll(); })
          .catch(function (err) {
            group.querySelectorAll('button').forEach(function (b) { b.disabled = false; });
            SD.dsUi.showToast((err && err.message) || 'Opslaan mislukt.', { isError: true });
          });
      });
    });

    var gotoShop = container.querySelector('#vandaag-goto-boodschappen');
    if (gotoShop) {
      gotoShop.addEventListener('click', function () {
        if (SD.r04 && SD.r04.openBoodschappenPanel) {
          SD.r04.openBoodschappenPanel();
        } else if (SD.app && SD.app.openPhoneBoodschappen) {
          SD.app.openPhoneBoodschappen('vandaag');
        }
      });
    }

    var shopForm = container.querySelector('#vandaag-shop-form');
    if (shopForm) {
      shopForm.addEventListener('submit', function (e) {
        e.preventDefault();
        if (!SD.app || !SD.app.isOnline()) {
          SD.dsUi.showToast('Dit kan weer zodra je internet hebt.');
          return;
        }
        var inp = container.querySelector('#vandaag-shop-input');
        var val = (inp.value || '').trim();
        if (!val) {
          inp.focus({ preventScroll: true });
          SD.dsUi.showToast('Typ eerst wat er op de lijst moet');
          return;
        }
        var check = SD.r04Logica ? SD.r04Logica.validateBoodschap(val, null) : { ok: true, product: val };
        if (!check.ok) {
          SD.dsUi.showToast(check.error || 'Ongeldig product.', { isError: true });
          return;
        }
        inp.value = '';
        SD.api.addBoodschap(check.product, null)
          .then(function () {
            SD.dsUi.showToast(check.product + ' staat op de lijst');
            return SD.r04 && SD.r04.loadState ? SD.r04.loadState(true) : null;
          })
          .then(function () { if (SD.app && SD.app.renderAll) SD.app.renderAll(); })
          .catch(function (err) {
            SD.dsUi.showToast((err && err.message) || 'Toevoegen mislukt.', { isError: true });
          });
      });
    }

    maybeShowStartupPopups(htState, r04State, myId, todayStr);
  }

  // --- B4 & B5: Pop-upwachtrij bij openen (eenmalig per vraag op dit toestel) ---

  function maybeShowStartupPopups(htState, r04State, myId, todayStr, forceCheck) {
    if (!SD.r06Logica || !SD.settings || SD.settings.getDeviceMode() !== 'mobiel') return;
    if (!myId || !htState || !r04State) return;
    if (!forceCheck && popupCheckedForUser === myId) return;
    if (SD.dsUi && SD.dsUi.isPanelOpen()) return;

    var seen = SD.r06Logica.readSeenPopupIds(myId);
    var queue = SD.r06Logica.getStartupPopupQueue({
      mode: 'mobiel',
      myId: myId,
      huisgenoten: r04State.huisgenoten || htState.huisgenoten || [],
      activiteiten: htState.activiteiten || [],
      eetpolls: r04State.eetpolls || [],
      todayStr: todayStr,
      seenIds: seen
    });

    popupCheckedForUser = myId;
    if (!queue.length) return;
    activePopupQueue = queue;
    activePopupIndex = 0;
    showNextPopup(htState, r04State, myId, todayStr);
  }

  function checkNewPopups() {
    var htState = SD.huistaken && SD.huistaken.getState ? SD.huistaken.getState() : null;
    var r04State = SD.r04 && SD.r04.getState ? SD.r04.getState() : null;
    var auth = SD.settings ? SD.settings.getAuthState() : {};
    var myId = auth.huisgenootId || (htState && htState.mijn_huisgenoot_id) || null;
    var todayStr = (htState && htState.amsterdam_date) ||
      (SD.r06Logica ? SD.r06Logica.getAmsterdamDateParts().dateStr : '');
    maybeShowStartupPopups(htState, r04State, myId, todayStr, true);
  }

  function showNextPopup(htState, r04State, myId, todayStr) {
    if (activePopupIndex >= activePopupQueue.length) {
      SD.dsUi.closePanel();
      return;
    }
    var entry = activePopupQueue[activePopupIndex];
    var hgMap = buildHgMap(htState, r04State);

    if (entry.type === 'verjaardag') {
      // B5: geen grap bij verjaardagen!
      var selected = { dag: 14, maand: 5 };
      SD.dsUi.openPanel({
        title: 'Wanneer ben je jarig?',
        html:
          '<p class="ds-sub">Vul je verjaardag in zodat het huis weet wanneer je jarig bent.</p>' +
          '<div id="bday-popup-wheel"></div>' +
          '<button type="button" class="ds-btn main wide knop" id="bday-popup-save">Opslaan</button>',
        onRender: function (body) {
          var wheel = SD.dsUi.mountBirthdayWheel(body.querySelector('#bday-popup-wheel'), 14, 5, function (d, m) {
            selected = { dag: d, maand: m };
          });
          body.querySelector('#bday-popup-save').addEventListener('click', function () {
            var val = wheel ? wheel.getValue() : selected;
            var check = SD.r04Logica ? SD.r04Logica.isValidBirthday(val.dag, val.maand) : { ok: true };
            if (!check.ok) {
              SD.dsUi.showToast('Die dag bestaat niet', { isError: true });
              return;
            }
            SD.api.setMijnVerjaardag(val.dag, val.maand)
              .then(function () {
                SD.dsUi.showToast('Verjaardag opgeslagen');
                return SD.r04 && SD.r04.loadState ? SD.r04.loadState(true) : null;
              })
              .then(function () {
                activePopupIndex++;
                showNextPopup(htState, r04State, myId, todayStr);
              })
              .catch(function (err) {
                SD.dsUi.showToast((err && err.message) || 'Opslaan mislukt.', { isError: true });
              });
          });
        }
      });
      return;
    }

    // B4: markeer direct als gezien op dit toestel zodat heropenen hem niet opnieuw toont
    SD.r06Logica.markPopupSeen(myId, entry.type, entry.id);

    var item = entry.item || {};
    var isEet = entry.type === 'eetpoll';
    var maker = hgMap[isEet ? item.maker_id : item.gemaakt_door_id];
    var totalFollow = activePopupQueue.filter(function (q) { return q.type !== 'verjaardag'; }).length;
    var followIdx = activePopupQueue.slice(0, activePopupIndex + 1).filter(function (q) { return q.type !== 'verjaardag'; }).length;
    var choices = isEet
      ? [['yes', 'Ja'], ['maybe', 'Misschien'], ['no', 'Nee']]
      : [['yes', 'Erbij'], ['no', 'Niet erbij']];
    var tijd = (!isEet && !item.hele_dag && item.start_tijd) ? ', ' + item.start_tijd : '';

    SD.dsUi.openPanel({
      title: isEet ? (item.wat || 'Samen eten') : (item.titel || 'Nieuwe activiteit'),
      html:
        '<p class="ds-sub">' + (isEet ? 'Samen eten' : 'Nieuwe activiteit') + (totalFollow > 1 ? (', ' + followIdx + ' van ' + totalFollow) : '') + '</p>' +
        '<div class="feit" style="margin-top:8px">' + ic('calendar-r') + '<span>' + esc(relDate(item.datum, todayStr) + tijd) + '</span></div>' +
        (!isEet && item.locatie ? '<div class="feit">' + ic('pin') + '<span>' + esc(item.locatie) + '</span></div>' : '') +
        (maker ? '<div class="feit">' + person(maker.naam, maker.kleur, 'kl') + '<span>Door ' + esc(maker.naam) + '</span></div>' : '') +
        (!isEet && item.omschrijving ? '<p class="omsch">' + esc(item.omschrijving) + '</p>' : '') +
        '<div class="ds-choice' + (isEet ? ' drie' : '') + '" style="margin-top:18px;height:54px" data-v="" role="group">' +
          '<i></i>' +
          choices.map(function (c) {
            return '<button type="button" data-pop-val="' + c[0] + '">' + c[1] + '</button>';
          }).join('') +
        '</div>' +
        '<button type="button" class="ds-btn wide mt" style="color:var(--sub)" id="popup-later-btn">Later</button>',
      onRender: function (body) {
        body.querySelector('#popup-later-btn').addEventListener('click', function () {
          activePopupQueue = [];
          SD.dsUi.closePanel();
        });
        body.querySelectorAll('[data-pop-val]').forEach(function (btn) {
          btn.addEventListener('click', function () {
            var v = btn.getAttribute('data-pop-val');
            var group = btn.parentNode;
            var btns = group.querySelectorAll('button');
            group.setAttribute('data-v', v);
            btns.forEach(function (b) { b.disabled = true; });
            var req = isEet
              ? SD.api.respondEetpoll(item.id, v === 'yes' ? 'ja' : (v === 'maybe' ? 'misschien' : 'nee')).then(function () { return SD.r04.loadState(true); })
              : SD.api.setActiviteitAanwezigheid(item.id, v === 'yes' ? 'ja' : 'nee').then(function () { return SD.huistaken.loadState(null); });
            req.then(function () {
              setTimeout(function () {
                activePopupIndex++;
                showNextPopup(htState, r04State, myId, todayStr);
              }, 350);
            }).catch(function (err) {
              group.setAttribute('data-v', '');
              btns.forEach(function (b) { b.disabled = false; });
              SD.dsUi.showToast((err && err.message) || 'Opslaan mislukt.', { isError: true });
            });
          });
        });
      }
    });
  }

  SD.vandaag = {
    render: render,
    checkNewPopups: checkNewPopups,
    resetPopupCheck: function () { popupCheckedForUser = null; }
  };

  global.SD = SD;
})(window);
