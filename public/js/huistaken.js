/* ============================================================================
   Huize Simba — Taken, Rooster, Ruilen & Checker (Telefoon D1–D8 & iPad F4)
   - Telefoon: schakelaar Mijn taak / Rooster / Ruilen
   - Elke taak is aantikbaar voor de uitleg (ook in Komende 3 maanden)
   - Knop "Komende 3 maanden" (13 weken) met Van mij / Iedereen
   - Ruilen is één paneel; dubbele/geen taak als rustige zin (D3, D4)
   - Goedgekeurde ruilen onder Geruild met Wijzigen & Terugdraaien (D5–D7)
   - Checker als eigen regel onder Mijn taak (D8)
   - Huis-iPad: 8 grote taakkaarten + "Ik ben <naam>, taak afvinken" (F4)
   ============================================================================ */

(function (global) {
  'use strict';

  var SD = global.SD || {};
  var huistakenState = null;
  var ruilAanpassingen = [];
  var r06RpcAvailable = true;
  var loadingPromise = null;
  var loadError = false;
  var weekOffset = 0; // 0..12
  var activeSubtab = 'mijn'; // 'mijn' | 'rooster' | 'ruilen'
  var lastRenderCtx = null;

  var MAX_WEEKS = 13;

  function esc(str) { return SD.utils.escapeHtml(str); }
  function ic(name) { return SD.dsIcons.icon(name); }
  function tile(name, cat, extra) { return SD.dsIcons.tile(name, cat, extra); }
  function person(naam, kleur, extra) { return SD.dsIcons.person(naam, kleur, extra); }
  function shortDate(iso) { return SD.dsUi.formatShortDate(iso); }
  function cap(s) { return s ? s.charAt(0).toUpperCase() + s.slice(1) : ''; }

  function buildHgMap(st) {
    var map = {};
    ((st && st.huisgenoten) || []).forEach(function (h) { map[h.id] = h; });
    return map;
  }

  function buildTaakMap(st) {
    var map = {};
    ((st && st.taken) || []).forEach(function (t) {
      map[t.id || t.slug] = t;
      map[t.slug] = t;
    });
    return map;
  }

  function getMondayByOffset(st, offset) {
    var base = (st && st.huidige_week_maandag) || '2026-12-21';
    return SD.roosterEngine ? SD.roosterEngine.addDays(base, offset * 7) : base;
  }

  function computeWeek(st, weekMonday) {
    if (!st || !st.config || !SD.roosterEngine) {
      return { assignments: [], byPersonTasks: {}, checkerId: null, freeIds: [] };
    }
    var cfg = st.config;
    var taken = st.taken || [];
    var order = Array.isArray(cfg.huisgenoot_volgorde) ? cfg.huisgenoot_volgorde : [];
    var activeHgs = (st.huisgenoten || []).filter(function (h) { return h.actief !== false; });
    var hgMap = {};
    activeHgs.forEach(function (h) { hgMap[h.id] = h; });

    var res = SD.roosterEngine.computeWeekAssignments({
      startMonday: cfg.start_maandag,
      weekMonday: weekMonday,
      orderIds: order,
      taken: taken,
      vasteRuilen: st.vaste_ruilen || [],
      weekRuilen: (st.week_ruilen || []).filter(function (r) { return !r.ongedaan_op; }),
      overdrachten: (st.overdrachten || []).filter(function (o) { return !o.ongedaan_op; })
    });

    var assignments = Array.isArray(res) ? res : (res.assignments || []);
    var byPersonTasks = {};
    var checkerId = null;
    var hasRealTask = {};

    assignments.forEach(function (a) {
      var taak = a.taak || taken.find(function (t) { return t.id === a.taak_id || t.slug === a.taak_slug; });
      if (!taak) return;
      var pid = a.huisgenoot_id;
      if (!taak.is_vrij) {
        if (!byPersonTasks[pid]) byPersonTasks[pid] = [];
        byPersonTasks[pid].push({
          taak: taak,
          isSwapped: !!(a.is_geruild || a.is_overdracht || a.is_ruil || a.geruild)
        });
        hasRealTask[pid] = true;
      }
      if (taak.is_checker) checkerId = pid;
    });

    var freeIds = activeHgs.map(function (h) { return h.id; }).filter(function (id) { return !hasRealTask[id]; });
    return { assignments: assignments, byPersonTasks: byPersonTasks, checkerId: checkerId, freeIds: freeIds };
  }

  function loadRuilAanpassingen() {
    if (!SD.api || !SD.api.r06GetRuilAanpassingen) return Promise.resolve([]);
    // Zonder login (inlogscherm, huis-iPad) weigert de server dit met een 401
    var auth = SD.settings ? SD.settings.getAuthState() : {};
    if (!auth.huisgenootId && !auth.isAdmin) {
      ruilAanpassingen = [];
      return Promise.resolve([]);
    }
    return SD.api.r06GetRuilAanpassingen()
      .then(function (rows) {
        r06RpcAvailable = true;
        ruilAanpassingen = Array.isArray(rows) ? rows : [];
        return ruilAanpassingen;
      })
      .catch(function (err) {
        if (SD.api.isMissingRpcError && SD.api.isMissingRpcError(err)) {
          r06RpcAvailable = false;
        }
        return ruilAanpassingen;
      });
  }

  function loadState(weekMonday) {
    if (loadingPromise && !weekMonday) return loadingPromise;
    loadingPromise = SD.api.fetchHuistakenState(weekMonday || null)
      .then(function (data) {
        loadingPromise = null;
        loadError = false;
        huistakenState = data;
        return loadRuilAanpassingen().then(function () {
          if (SD.app && SD.app.renderAll) SD.app.renderAll();
          return data;
        });
      })
      .catch(function (err) {
        loadingPromise = null;
        loadError = true;
        throw err;
      });
    return loadingPromise;
  }

  // Laadvlak of 'Laden lukt niet' voor Taken en Agenda. Tekent via renderAll, zodat een
  // laat mislukt verzoek nooit over een ander scherm heen valt (Z1).
  function showLoadingOrError(container, title) {
    var redraw = function () { if (SD.app && SD.app.renderAll) SD.app.renderAll(); };
    if (loadError) {
      container.innerHTML = SD.dsUi.renderErrorState(title, 'Er is niets kwijt.', 'ht-retry');
      container.querySelector('#ht-retry').addEventListener('click', function () {
        loadError = false;
        redraw();
      });
      return;
    }
    container.innerHTML = SD.dsUi.renderSkeleton(title, 'list');
    loadState(null).catch(redraw);
  }

  function getStatusRow(st, weekMonday, hgId) {
    if (!st || !Array.isArray(st.statussen)) return null;
    return st.statussen.find(function (s) {
      return s.huisgenoot_id === hgId && (!s.week_maandag || s.week_maandag === weekMonday);
    }) || null;
  }

  function isDoneStatus(row) {
    return !!(row && (row.status === 'gedaan' || row.status === 'gedaan_door_ander'));
  }

  function getApprovedUpcomingSwaps(st, myId) {
    if (!st) return [];
    var curMon = st.huidige_week_maandag || '2026-12-21';
    var hgMap = buildHgMap(st);
    var taakMap = buildTaakMap(st);
    var activeOvByRv = {};
    (st.overdrachten || []).forEach(function (o) {
      if (o && !o.ongedaan_op && o.ruilverzoek_id) {
        if (!activeOvByRv[o.ruilverzoek_id]) activeOvByRv[o.ruilverzoek_id] = [];
        activeOvByRv[o.ruilverzoek_id].push(o);
      }
    });

    var swaps = [];
    // 1. Goedgekeurde ruilverzoeken die nog actieve overdrachten hebben in huidige of toekomstige week
    (st.ruilverzoeken || []).forEach(function (rv) {
      if (!rv || rv.status !== 'goedgekeurd') return;
      var ovs = activeOvByRv[rv.id] || [];
      if (!ovs.length) return;
      var isUpcoming = ovs.some(function (o) { return o.week_maandag >= curMon; });
      if (!isUpcoming) return;
      if (myId && rv.aanvrager_id !== myId && rv.ontvanger_id !== myId) return;
      var otherId = myId ? (rv.aanvrager_id === myId ? rv.ontvanger_id : rv.aanvrager_id) : rv.ontvanger_id;
      var openAdj = ruilAanpassingen.find(function (ra) { return ra.bron_type === 'ruilverzoek' && ra.bron_id === rv.id && ra.status === 'open'; }) || null;
      swaps.push({
        bron_type: 'ruilverzoek',
        bron_id: rv.id,
        party_a: rv.aanvrager_id,
        party_b: rv.ontvanger_id,
        other_id: otherId,
        other_naam: hgMap[otherId] ? hgMap[otherId].naam : '?',
        other_kleur: hgMap[otherId] ? hgMap[otherId].kleur : '#888',
        items: (rv.items || []).map(function (it) {
          var t = taakMap[it.taak_id] || null;
          return Object.assign({}, it, { taak_naam: it.taak_naam || (t ? t.naam : 'taak') });
        }),
        open_aanpassing: openAdj,
        raw: rv
      });
    });

    // 2. Oudere een-week ruilen uit sd_taak_ruilen
    (st.week_ruilen || []).forEach(function (tr) {
      if (!tr || tr.ongedaan_op || tr.week_maandag < curMon) return;
      if (myId && tr.huisgenoot_a_id !== myId && tr.huisgenoot_b_id !== myId) return;
      var otherId = myId ? (tr.huisgenoot_a_id === myId ? tr.huisgenoot_b_id : tr.huisgenoot_a_id) : tr.huisgenoot_b_id;
      var openAdj = ruilAanpassingen.find(function (ra) { return ra.bron_type === 'taak_ruil' && ra.bron_id === tr.id && ra.status === 'open'; }) || null;
      swaps.push({
        bron_type: 'taak_ruil',
        bron_id: tr.id,
        party_a: tr.huisgenoot_a_id,
        party_b: tr.huisgenoot_b_id,
        other_id: otherId,
        other_naam: hgMap[otherId] ? hgMap[otherId].naam : '?',
        other_kleur: hgMap[otherId] ? hgMap[otherId].kleur : '#888',
        items: [],
        week_maandag: tr.week_maandag,
        open_aanpassing: openAdj,
        raw: tr
      });
    });

    return swaps;
  }

  function summarizeSwapForUser(swap, myId) {
    if (swap.bron_type === 'taak_ruil') {
      return 'Ruil in week van ' + shortDate(swap.week_maandag);
    }
    var give = [];
    var get = [];
    (swap.items || []).forEach(function (it) {
      var lbl = (it.taak_naam || 'taak') + ' ' + shortDate(it.week_maandag);
      if (it.van_huisgenoot_id === myId) give.push(lbl);
      else if (it.naar_huisgenoot_id === myId) get.push(lbl);
    });
    var parts = [];
    if (give.length) parts.push('jij geeft ' + give.join(' en '));
    if (get.length) parts.push('jij krijgt ' + get.join(' en '));
    return cap(parts.join(', ') || 'Ruil');
  }

  // Wat er verandert als de ander akkoord geeft (D6): zonder dit geeft iemand blind akkoord
  function lcFirst(s) { return s.charAt(0).toLowerCase() + s.slice(1); }

  function summarizeAanpassing(ra, myId) {
    var st = huistakenState || {};
    if (ra.actie === 'wijzigen') {
      var items = (ra.nieuwe_items || []).map(function (it) {
        var t = (st.taken || []).find(function (x) { return x.id === it.taak_id; });
        return Object.assign({}, it, { taak_naam: it.taak_naam || (t ? t.naam : 'taak') });
      });
      return 'Nieuwe ruil: ' + lcFirst(summarizeSwapForUser({ items: items }, myId));
    }
    var swap = getApprovedUpcomingSwaps(st, myId).find(function (s) {
      return s.bron_type === ra.bron_type && s.bron_id === ra.bron_id;
    });
    return swap ? 'Vervalt: ' + lcFirst(summarizeSwapForUser(swap, myId)) : 'Akkoord nodig';
  }

  function openTaskDescriptionModal(taak, weekMonday, opts) {
    if (!taak) return;
    var o = opts || {};
    var isIpad = o.mode === 'ipad';
    var st = huistakenState;
    var hgMap = buildHgMap(st);
    var auth = SD.settings ? SD.settings.getAuthState() : {};
    var myId = isIpad ? null : auth.huisgenootId;
    var wd = st ? computeWeek(st, weekMonday) : { assignments: [] };
    var ownerId = o.ownerId || null;
    if (!ownerId && wd.assignments) {
      var found = wd.assignments.find(function (a) { return (a.taak && (a.taak.id === taak.id || a.taak.slug === taak.slug)) || a.taak_id === taak.id; });
      if (found) ownerId = found.huisgenoot_id;
    }
    var owner = hgMap[ownerId];
    var isCurWeek = st && weekMonday === st.huidige_week_maandag;
    var stRow = (isCurWeek && ownerId) ? getStatusRow(st, weekMonday, ownerId) : null;
    var done = isDoneStatus(stRow);
    var points = Array.isArray(taak.beschrijving) ? taak.beschrijving : [];
    var canToggle = isCurWeek && ownerId && (isIpad || ownerId === myId);
    var swapForTask = (!isIpad && myId && st)
      ? getApprovedUpcomingSwaps(st, myId).find(function (sw) {
          return sw.bron_type === 'taak_ruil'
            ? sw.week_maandag === weekMonday
            : (sw.items || []).some(function (it) { return it.week_maandag === weekMonday && it.taak_id === taak.id; });
        })
      : null;

    var btnLabel = done
      ? 'Toch niet gedaan'
      : (isIpad && owner ? ('Ik ben ' + owner.naam + ', taak afvinken') : 'Taak afvinken');

    var html =
      '<div class="feit">' + (owner ? person(owner.naam, owner.kleur, 'kl') : '') +
        '<span>' + esc(owner ? (owner.id === myId ? 'Jij' : owner.naam) : 'Onbekend') + ', ' + esc(shortDate(weekMonday)) + '</span>' +
      '</div>' +
      '<ul class="punt">' +
        (points.length ? points.map(function (p) { return '<li>' + esc(p) + '</li>'; }).join('') : '<li>Bekijk de taakafspraken.</li>') +
      '</ul>' +
      (canToggle ? '<button type="button" class="ds-btn ' + (done ? 'calm' : 'main') + ' wide" id="td-toggle">' + esc(btnLabel) + '</button>' : '') +
      (swapForTask ? '<button type="button" class="ds-btn calm wide mt" id="td-open-swap">Ruil met ' + esc(swapForTask.other_naam) + ' bekijken</button>' : '');

    var openFn = o.push ? SD.dsUi.pushPanel : SD.dsUi.openPanel;
    openFn({
      title: cap(taak.naam),
      html: html,
      onRender: function (body) {
        var tog = body.querySelector('#td-toggle');
        if (tog) {
          tog.addEventListener('click', function () {
            if (!SD.app || !SD.app.isOnline()) { SD.dsUi.showToast('Dit kan weer zodra je internet hebt.'); return; }
            tog.disabled = true;
            var nextDone = !done;
            SD.api.toggleTaakStatus(weekMonday, ownerId, nextDone, isIpad ? 'tablet' : 'telefoon')
              .then(function () {
                if (nextDone && wd.checkerId && wd.checkerId !== ownerId && SD.api.triggerNotificationEvent) {
                  SD.api.triggerNotificationEvent({
                    event: 'afgevinkt',
                    week_maandag: weekMonday,
                    huisgenoot_id: ownerId,
                    huisgenoot_naam: owner ? owner.naam : '',
                    taak_naam: taak.naam,
                    checker_id: wd.checkerId
                  }).catch(function () {});
                }
                return loadState(weekMonday);
              })
              .then(function () {
                SD.dsUi.closePanel();
                SD.dsUi.showToast(nextDone ? (cap(taak.naam) + ' is gedaan') : (cap(taak.naam) + ' is weer open'));
              })
              .catch(function (err) {
                tog.disabled = false;
                SD.dsUi.showToast((err && err.message) || 'Bijwerken mislukt.', { isError: true });
              });
          });
        }
        var swBtn = body.querySelector('#td-open-swap');
        if (swBtn && swapForTask) {
          swBtn.addEventListener('click', function () {
            openApprovedSwapPanel(swapForTask, { push: true });
          });
        }
      }
    });
  }

  function openThreeMonthsPanel(initialMode, isIpad) {
    var st = huistakenState;
    if (!st) return;
    var mode = isIpad ? 'huis' : (initialMode || 'mij');
    var hgMap = buildHgMap(st);
    var auth = SD.settings ? SD.settings.getAuthState() : {};
    var myId = isIpad ? null : auth.huisgenootId;

    function buildHtml() {
      var seg = isIpad
        ? ''
        : '<div class="ds-seg" role="group">' +
            [['mij', 'Van mij'], ['huis', 'Iedereen']].map(function (p) {
              return '<button type="button" data-drie-m="' + p[0] + '" aria-pressed="' + (mode === p[0] ? 'true' : 'false') + '">' + p[1] + '</button>';
            }).join('') +
          '</div>';

      var rows = '';
      for (var w = 0; w < MAX_WEEKS; w++) {
        var mon = getMondayByOffset(st, w);
        var wd = computeWeek(st, mon);
        if (mode === 'huis') {
          var taskRows = (st.taken || []).filter(function (t) { return !t.is_vrij; }).map(function (t) {
            var ass = wd.assignments.find(function (a) { return (a.taak && a.taak.id === t.id) || a.taak_id === t.id; });
            var owner = ass ? hgMap[ass.huisgenoot_id] : null;
            var isMe = !isIpad && owner && owner.id === myId;
            return '<button type="button" class="ds-row smal' + (isMe ? ' jij' : '') + '" data-drie-t="' + esc(w + '|' + (t.id || t.slug)) + '">' +
              tile(SD.dsIcons.taskIcon(t.slug || t.naam, false), 'a') +
              '<span class="grow"><span class="ds-item lijn">' + esc(cap(t.naam)) + '</span></span>' +
              '<span class="wie">' + esc(owner ? (isMe ? 'Jij' : owner.naam) : '?') + (owner ? person(owner.naam, owner.kleur) : '') + '</span>' +
            '</button>';
          }).join('');
          var freeNames = wd.freeIds.map(function (id) { return id === myId && !isIpad ? 'jij' : (hgMap[id] ? hgMap[id].naam : ''); }).filter(Boolean);
          rows += '<h3 class="wkop">' + esc(shortDate(mon)) + '</h3>' + taskRows +
            '<p class="ds-sub" style="padding:8px 0 4px">Vrij: ' + esc(freeNames.join(', ')) + '</p>';
        } else {
          var myTasks = (wd.byPersonTasks && myId && wd.byPersonTasks[myId]) || [];
          if (!myTasks.length) {
            rows += '<div class="ds-row">' + tile('umbrella', '') + '<span class="grow ds-sub">Vrij</span><span class="ds-sub">' + esc(shortDate(mon)) + '</span></div>';
          } else {
            rows += myTasks.map(function (mt) {
              return '<button type="button" class="ds-row" data-drie-t="' + esc(w + '|' + (mt.taak.id || mt.taak.slug)) + '">' +
                tile(SD.dsIcons.taskIcon(mt.taak.slug || mt.taak.naam, false), 'a') +
                '<span class="grow"><span class="ds-item lijn">' + esc(cap(mt.taak.naam)) + '</span>' + (mt.isSwapped ? '<span class="ds-sub">Geruild</span>' : '') + '</span>' +
                '<span class="ds-sub">' + esc(shortDate(mon)) + '</span>' +
              '</button>';
            }).join('');
          }
        }
      }
      return seg + rows;
    }

    function bind(body) {
      body.querySelectorAll('[data-drie-m]').forEach(function (btn) {
        btn.addEventListener('click', function () {
          mode = btn.getAttribute('data-drie-m');
          SD.dsUi.updatePanelContent(buildHtml(), bind);
        });
      });
      body.querySelectorAll('[data-drie-t]').forEach(function (btn) {
        btn.addEventListener('click', function () {
          var parts = btn.getAttribute('data-drie-t').split('|');
          var mon = getMondayByOffset(st, +parts[0]);
          var taak = (st.taken || []).find(function (t) { return (t.id || t.slug) === parts[1]; });
          if (taak) openTaskDescriptionModal(taak, mon, { mode: isIpad ? 'ipad' : 'mobiel', push: true });
        });
      });
    }

    SD.dsUi.openPanel({ title: 'Komende 3 maanden', html: buildHtml(), onRender: bind });
  }

  function openApprovedSwapPanel(swap, opts) {
    if (!swap || !huistakenState) return;
    var o = opts || {};
    var auth = SD.settings ? SD.settings.getAuthState() : {};
    var myId = auth.huisgenootId;
    var isAdmin = !!auth.isAdmin;
    var summary = summarizeSwapForUser(swap, myId);
    var adj = swap.open_aanpassing;
    var isAdjRequester = !!(adj && adj.aanvrager_id === myId);
    var isAdjReceiver = !!(adj && adj.ontvanger_id === myId);
    var adjBannerText = '';
    if (adj) {
      if (isAdjRequester) {
        adjBannerText = (adj.actie === 'wijzigen' ? 'Er staat een wijziging open.' : 'Je wilt deze ruil terugdraaien.') + ' ' + swap.other_naam + ' moet nog akkoord geven.';
      } else if (isAdjReceiver) {
        adjBannerText = swap.other_naam + (adj.actie === 'wijzigen' ? ' wil deze ruil wijzigen.' : ' wil deze ruil terugdraaien.');
      } else {
        adjBannerText = (adj.actie === 'wijzigen' ? 'Er staat een wijziging open.' : 'Er staat een verzoek om terug te draaien open.');
      }
    }

    var html =
      '<div class="ds-row">' + tile('arrows-left-right', 'a') +
        '<span class="grow"><span class="ds-item lijn">Met ' + esc(swap.other_naam) + '</span><span class="ds-sub">' + esc(summary) + '</span></span>' +
      '</div>' +
      (adj
        ? '<p class="ds-banner let">' + esc(adjBannerText) + '</p>' +
          (isAdjReceiver || (isAdmin && !isAdjRequester)
            ? '<div class="half knop">' +
                '<button type="button" class="ds-btn main" id="sw-adj-ok">Akkoord</button>' +
                '<button type="button" class="ds-btn calm" id="sw-adj-no">Nee</button>' +
              '</div>'
            : '') +
          (isAdjRequester || isAdmin
            ? '<button type="button" class="ds-btn calm wide ' + (isAdjReceiver ? 'mt' : 'knop') + '" id="sw-adj-cancel">Verzoek intrekken</button>'
            : '')
        : (r06RpcAvailable
            ? '<div class="half knop">' +
                '<button type="button" class="ds-btn calm" id="sw-edit">Wijzigen</button>' +
                '<button type="button" class="ds-btn danger" style="min-height:46px" id="sw-undo">Terugdraaien</button>' +
              '</div>' +
              '<p class="ds-small" style="text-align:center;margin-top:10px">' + esc(swap.other_naam) + ' moet eerst akkoord geven. Tot dan blijft de ruil staan.</p>'
            : '<p class="ds-sub mt">Wijzigen en terugdraaien komt beschikbaar zodra de database-update is uitgevoerd.</p>'));

    var openFn = o.push ? SD.dsUi.pushPanel : SD.dsUi.openPanel;
    openFn({
      title: 'Geruild met ' + swap.other_naam,
      html: html,
      onRender: function (body) {
        function handleAdjResponse(actie, btnEl) {
          btnEl.disabled = true;
          SD.api.r06RespondRuilAanpassing(adj.id, actie)
            .then(function (res) {
              return loadState(null).then(function () { return res; });
            })
            .then(function (res) {
              SD.dsUi.closePanel();
              if (res && res.status === 'vervallen') {
                SD.dsUi.showToast('Dit verzoek is vervallen (een week is voorbij of het rooster is gewijzigd). De oude ruil blijft staan.', { isError: true });
              } else if (actie === 'goedkeuren') {
                SD.dsUi.showToast(adj.actie === 'terugdraaien' ? 'Ruil teruggedraaid' : 'Ruil aangepast');
              } else if (actie === 'afwijzen') {
                SD.dsUi.showToast('Afgewezen, de ruil blijft staan');
              } else {
                SD.dsUi.showToast('Verzoek ingetrokken');
              }
            })
            .catch(function (err) {
              btnEl.disabled = false;
              SD.dsUi.showToast((err && err.message) || 'Actie mislukt.', { isError: true });
            });
        }

        var okBtn = body.querySelector('#sw-adj-ok');
        if (okBtn && adj) okBtn.addEventListener('click', function () { handleAdjResponse('goedkeuren', okBtn); });
        var noBtn = body.querySelector('#sw-adj-no');
        if (noBtn && adj) noBtn.addEventListener('click', function () { handleAdjResponse('afwijzen', noBtn); });
        var cancelBtn = body.querySelector('#sw-adj-cancel');
        if (cancelBtn && adj) cancelBtn.addEventListener('click', function () { handleAdjResponse('intrekken', cancelBtn); });

        var editBtn = body.querySelector('#sw-edit');
        if (editBtn) {
          editBtn.addEventListener('click', function () {
            openSwapWizard({ existingSwap: swap, push: true });
          });
        }

        var undoBtn = body.querySelector('#sw-undo');
        if (undoBtn) {
          undoBtn.addEventListener('click', function () {
            undoBtn.disabled = true;
            SD.api.r06RequestRuilAanpassing(swap.bron_type, swap.bron_id, 'terugdraaien', null)
              .then(function () {
                if (!isAdmin && SD.api.triggerNotificationEvent) {
                  SD.api.triggerNotificationEvent({
                    event: 'ruilverzoek',
                    actie: 'terugdraaien',
                    aanvrager_id: myId,
                    ontvanger_id: swap.other_id,
                    samenvatting: summary
                  }).catch(function () {});
                }
                return loadState(null);
              })
              .then(function () {
                SD.dsUi.closePanel();
                SD.dsUi.showToast(isAdmin ? 'Ruil teruggedraaid' : ('Vraag aan ' + swap.other_naam + ' gestuurd'));
              })
              .catch(function (err) {
                undoBtn.disabled = false;
                SD.dsUi.showToast((err && err.message) || 'Terugdraaien mislukt.', { isError: true });
              });
          });
        }
      }
    });
  }

  // --- D3 & D4: Eén-paneel ruilformulier (nieuw, wijzigen of admin direct ruilen) ---

  function openSwapWizard(opts) {
    var o = opts || {};
    var st = huistakenState;
    if (!st) return;
    var isAdminMode = !!o.isAdmin;
    var existingSwap = o.existingSwap || null;
    var auth = SD.settings ? SD.settings.getAuthState() : {};
    var hgs = (st.huisgenoten || []).filter(function (h) { return h.actief !== false; });
    var myId = isAdminMode ? (hgs[0] ? hgs[0].id : null) : auth.huisgenootId;

    var state = {
      aId: existingSwap ? myId : myId,
      bId: existingSwap ? existingSwap.other_id : '',
      geef: [],
      krijg: [],
      moreGeef: !!existingSwap,
      moreKrijg: !!existingSwap,
      err: ''
    };

    if (existingSwap && Array.isArray(existingSwap.items)) {
      existingSwap.items.forEach(function (it) {
        var key = it.week_maandag + '|' + it.taak_id;
        if (it.van_huisgenoot_id === myId) state.geef.push(key);
        else if (it.naar_huisgenoot_id === myId) state.krijg.push(key);
      });
    }

    function listUpcomingTasksFor(personId) {
      var out = [];
      var seenKeys = {};
      for (var w = 0; w < 12; w++) {
        var mon = getMondayByOffset(st, w);
        var wd = computeWeek(st, mon);
        var tasks = (wd.byPersonTasks && wd.byPersonTasks[personId]) || [];
        tasks.forEach(function (mt) {
          var key = mon + '|' + mt.taak.id;
          if (!seenKeys[key]) {
            seenKeys[key] = true;
            out.push({ week: mon, taak: mt.taak, key: key });
          }
        });
      }
      // Bij het wijzigen van een bestaande ruil: voeg ook de taken toe die door die ruil al verschoven waren,
      // zodat ze zichtbaar, aangevinkt en uit te vinken zijn.
      if (existingSwap && Array.isArray(existingSwap.items)) {
        existingSwap.items.forEach(function (it) {
          if (it.van_huisgenoot_id !== personId) return;
          var key = it.week_maandag + '|' + it.taak_id;
          if (!seenKeys[key]) {
            var taak = (st.taken || []).find(function (t) { return t.id === it.taak_id; }) || { id: it.taak_id, naam: it.taak_naam || 'taak' };
            seenKeys[key] = true;
            out.push({ week: it.week_maandag, taak: taak, key: key });
          }
        });
        out.sort(function (x, y) {
          if (x.week !== y.week) return x.week < y.week ? -1 : 1;
          return String(x.taak.naam || '').localeCompare(String(y.taak.naam || ''));
        });
      }
      return out;
    }

    function renderChecklist(personId, selectedKeys, keyName, expanded) {
      var all = listUpcomingTasksFor(personId);
      var visible = expanded ? all : all.slice(0, 3);
      return (
        '<div class="vakjes">' +
          visible.map(function (it) {
            var checked = selectedKeys.indexOf(it.key) !== -1;
            return '<button type="button" class="ds-row" role="checkbox" aria-checked="' + (checked ? 'true' : 'false') + '" data-sw-k="' + keyName + '" data-sw-v="' + esc(it.key) + '">' +
              '<span class="vink">' + ic('check') + '</span>' +
              '<span class="grow"><span class="ds-item lijn">' + esc(cap(it.taak.naam)) + '</span></span>' +
              '<span class="ds-sub">' + esc(shortDate(it.week)) + '</span>' +
            '</button>';
          }).join('') +
        '</div>' +
        (visible.length < all.length
          ? '<button type="button" class="meer" data-sw-more="' + keyName + '" style="margin:0">Verder vooruit</button>'
          : '')
      );
    }

    function buildHtml() {
      var others = hgs.filter(function (h) { return h.id !== state.aId; });
      var aObj = hgs.find(function (h) { return h.id === state.aId; });
      var bObj = hgs.find(function (h) { return h.id === state.bId; });

      // D3: rustige zin bij 2 taken of geen taak in dezelfde week
      var noteParts = [];
      if (state.aId) {
        var who = isAdminMode ? (aObj ? aObj.naam + ' heeft' : 'Diegene heeft') : 'Je hebt';
        if (state.krijg.length) {
          var wkK = state.krijg[0].split('|')[0];
          var givesSameWeek = state.geef.some(function (g) { return g.split('|')[0] === wkK; });
          var wdCheckK = computeWeek(st, wkK);
          var hasNowK = ((wdCheckK.byPersonTasks && wdCheckK.byPersonTasks[state.aId]) || []).length > 0;
          if (!givesSameWeek && hasNowK) {
            noteParts.push(who + ' dan twee taken op ' + shortDate(wkK) + '.');
          }
        }
        if (state.geef.length) {
          var wkG = state.geef[0].split('|')[0];
          var getsSameWeek = state.krijg.some(function (k) { return k.split('|')[0] === wkG; });
          var wdCheckG = computeWeek(st, wkG);
          var countNowG = ((wdCheckG.byPersonTasks && wdCheckG.byPersonTasks[state.aId]) || []).length;
          var giveCountWk = state.geef.filter(function (g) { return g.split('|')[0] === wkG; }).length;
          if (!getsSameWeek && countNowG > 0 && countNowG - giveCountWk <= 0) {
            noteParts.push(who + ' dan geen taak op ' + shortDate(wkG) + '.');
          }
        }
      }
      var noteHtml = noteParts.length
        ? noteParts.map(function (msg) { return '<p class="ds-sub let">' + esc(msg) + '</p>'; }).join('')
        : '';

      return (
        (isAdminMode ? '<p class="ds-sub">Staat meteen vast. Allebei krijgen ze een melding.</p>' : '') +
        (isAdminMode
          ? '<div class="ds-field"><label>Wie</label><div class="ds-chips one">' +
              hgs.map(function (h) {
                return '<button type="button" data-sw-a="' + esc(h.id) + '" aria-pressed="' + (h.id === state.aId ? 'true' : 'false') + '">' + esc(h.naam) + '</button>';
              }).join('') +
            '</div></div>'
          : '') +
        (!existingSwap
          ? '<div class="ds-field"><label>Met wie</label><div class="ds-chips one">' +
              others.map(function (h) {
                return '<button type="button" data-sw-b="' + esc(h.id) + '" aria-pressed="' + (h.id === state.bId ? 'true' : 'false') + '">' + esc(h.naam) + '</button>';
              }).join('') +
            '</div></div>'
          : '') +
        (state.aId && state.bId
          ? '<div class="ds-field"><label>' + esc(isAdminMode ? (aObj ? aObj.naam + ' geeft' : 'Geeft') : 'Jij geeft') + '</label>' + renderChecklist(state.aId, state.geef, 'geef', state.moreGeef) + '</div>' +
            '<div class="ds-field"><label>' + esc(isAdminMode ? (bObj ? bObj.naam + ' geeft' : 'Geeft') : 'Jij krijgt') + '</label>' + renderChecklist(state.bId, state.krijg, 'krijg', state.moreKrijg) + '</div>' +
            noteHtml
          : '') +
        (state.err ? '<p class="ds-error" role="alert">' + esc(state.err) + '</p>' : '') +
        '<button type="button" class="ds-btn main wide knop" id="sw-submit">' + (isAdminMode ? 'Ruil vastleggen' : (existingSwap ? 'Wijziging sturen' : 'Verzoek sturen')) + '</button>'
      );
    }

    function bind(body) {
      body.querySelectorAll('[data-sw-a]').forEach(function (btn) {
        btn.addEventListener('click', function () {
          state.aId = btn.getAttribute('data-sw-a');
          if (state.bId === state.aId) state.bId = '';
          state.geef = [];
          SD.dsUi.updatePanelContent(buildHtml(), bind);
        });
      });
      body.querySelectorAll('[data-sw-b]').forEach(function (btn) {
        btn.addEventListener('click', function () {
          state.bId = btn.getAttribute('data-sw-b');
          state.krijg = [];
          state.err = '';
          SD.dsUi.updatePanelContent(buildHtml(), bind);
        });
      });
      body.querySelectorAll('[data-sw-k]').forEach(function (btn) {
        btn.addEventListener('click', function () {
          var k = btn.getAttribute('data-sw-k');
          var v = btn.getAttribute('data-sw-v');
          var arr = state[k];
          var idx = arr.indexOf(v);
          if (idx === -1) arr.push(v); else arr.splice(idx, 1);
          state.err = '';
          SD.dsUi.updatePanelContent(buildHtml(), bind);
        });
      });
      body.querySelectorAll('[data-sw-more]').forEach(function (btn) {
        btn.addEventListener('click', function () {
          if (btn.getAttribute('data-sw-more') === 'geef') state.moreGeef = true;
          else state.moreKrijg = true;
          SD.dsUi.updatePanelContent(buildHtml(), bind);
        });
      });

      body.querySelector('#sw-submit').addEventListener('click', function () {
        if (!state.bId) { state.err = 'Kies eerst met wie je ruilt'; SD.dsUi.updatePanelContent(buildHtml(), bind); return; }
        if (!state.geef.length && !state.krijg.length) { state.err = 'Kies minstens één taak'; SD.dsUi.updatePanelContent(buildHtml(), bind); return; }

        var items = [];
        state.geef.forEach(function (k) {
          var p = k.split('|');
          var t = (st.taken || []).find(function (x) { return x.id === p[1]; });
          items.push({ week_maandag: p[0], taak_id: p[1], taak_naam: t ? t.naam : 'taak', van_huisgenoot_id: state.aId, naar_huisgenoot_id: state.bId });
        });
        state.krijg.forEach(function (k) {
          var p = k.split('|');
          var t = (st.taken || []).find(function (x) { return x.id === p[1]; });
          items.push({ week_maandag: p[0], taak_id: p[1], taak_naam: t ? t.naam : 'taak', van_huisgenoot_id: state.bId, naar_huisgenoot_id: state.aId });
        });

        var btn = body.querySelector('#sw-submit');
        btn.disabled = true;
        var bObj = hgs.find(function (h) { return h.id === state.bId; });
        var req = existingSwap
          ? SD.api.r06RequestRuilAanpassing(existingSwap.bron_type, existingSwap.bron_id, 'wijzigen', items)
          : SD.api.createRuilverzoek(state.bId, items, null, isAdminMode ? state.aId : null, isAdminMode);

        req.then(function () {
          if (SD.api.triggerNotificationEvent) {
            SD.api.triggerNotificationEvent({
              event: isAdminMode ? 'ruil_admin' : 'ruilverzoek',
              actie: existingSwap ? 'wijzigen' : undefined,
              aanvrager_id: state.aId,
              ontvanger_id: state.bId
            }).catch(function () {});
          }
          return loadState(null);
        }).then(function () {
          SD.dsUi.closePanel();
          SD.dsUi.showToast(isAdminMode
            ? 'Ruil staat vast'
            : (existingSwap ? ('Wijziging aan ' + (bObj ? bObj.naam : '') + ' gestuurd') : ('Verzoek aan ' + (bObj ? bObj.naam : '') + ' verstuurd')));
        }).catch(function (err) {
          btn.disabled = false;
          state.err = (err && err.message) || 'Versturen mislukt.';
          SD.dsUi.updatePanelContent(buildHtml(), bind);
        });
      });
    }

    var openFn = o.push ? SD.dsUi.pushPanel : SD.dsUi.openPanel;
    openFn({
      title: isAdminMode ? 'Direct ruilen' : (existingSwap ? ('Ruil met ' + existingSwap.other_naam + ' wijzigen') : 'Taak ruilen'),
      html: buildHtml(),
      onRender: bind
    });
  }

  // --- D8: Checker paneel ---

  function openCheckerModal() {
    var st = huistakenState;
    if (!st) return;
    var mon = st.huidige_week_maandag;
    var wd = computeWeek(st, mon);
    var hgMap = buildHgMap(st);
    var expandedId = null;
    var showPickOther = false;

    function buildHtml() {
      var rows = (st.taken || []).filter(function (t) { return !t.is_vrij && !t.is_checker; }).map(function (t) {
        var ass = wd.assignments.find(function (a) { return (a.taak && a.taak.id === t.id) || a.taak_id === t.id; });
        if (!ass) return '';
        var hg = hgMap[ass.huisgenoot_id];
        if (!hg) return '';
        var sRow = getStatusRow(st, mon, hg.id);
        var stLbl = sRow && sRow.status === 'gedaan'
          ? 'Gedaan'
          : (sRow && sRow.status === 'vrijgesteld'
            ? 'Vrij'
            : (sRow && sRow.status === 'gedaan_door_ander' ? 'Door ander' : ''));
        var isExp = expandedId === hg.id;
        return (
          '<button type="button" class="ds-row' + (isExp ? ' noline' : '') + '" data-chk-p="' + esc(hg.id) + '" aria-expanded="' + (isExp ? 'true' : 'false') + '">' +
            person(hg.naam, hg.kleur) +
            '<span class="grow"><span class="ds-item lijn">' + esc(hg.naam) + '</span><span class="ds-sub">' + esc(cap(t.naam)) + '</span></span>' +
            '<span class="' + (stLbl ? 'klaar' : 'open') + '">' + (stLbl || 'Nog open') + '</span>' +
          '</button>' +
          (isExp
            ? '<div style="padding-bottom:14px;border-bottom:1px solid var(--line)">' +
                '<div class="ds-chips one">' +
                  [['gedaan', 'Gedaan'], ['open', 'Nog open'], ['vrijgesteld', 'Vrij'], ['ander', 'Door een ander']].map(function (p) {
                    return '<button type="button" data-chk-s="' + p[0] + '">' + p[1] + '</button>';
                  }).join('') +
                '</div>' +
                (showPickOther
                  ? '<p class="ds-sub mt" style="margin-bottom:8px">Wie deed het?</p><div class="ds-chips one">' +
                      (st.huisgenoten || []).filter(function (x) { return x.id !== hg.id; }).map(function (x) {
                        return '<button type="button" data-chk-other="' + esc(x.id) + '">' + esc(x.naam) + '</button>';
                      }).join('') +
                    '</div>'
                  : '') +
              '</div>'
            : '')
        );
      }).join('');
      return '<div>' + rows + '</div>';
    }

    function bind(body) {
      body.querySelectorAll('[data-chk-p]').forEach(function (btn) {
        btn.addEventListener('click', function () {
          var id = btn.getAttribute('data-chk-p');
          expandedId = expandedId === id ? null : id;
          showPickOther = false;
          SD.dsUi.updatePanelContent(buildHtml(), bind);
        });
      });
      body.querySelectorAll('[data-chk-s]').forEach(function (btn) {
        btn.addEventListener('click', function () {
          var val = btn.getAttribute('data-chk-s');
          if (val === 'ander') { showPickOther = true; SD.dsUi.updatePanelContent(buildHtml(), bind); return; }
          SD.api.checkerUpdateStatus(mon, expandedId, val, null)
            .then(function () { return loadState(mon); })
            .then(function () {
              expandedId = null;
              showPickOther = false;
              SD.dsUi.updatePanelContent(buildHtml(), bind);
            })
            .catch(function (err) { SD.dsUi.showToast((err && err.message) || 'Bijwerken mislukt.', { isError: true }); });
        });
      });
      body.querySelectorAll('[data-chk-other]').forEach(function (btn) {
        btn.addEventListener('click', function () {
          var otherId = btn.getAttribute('data-chk-other');
          SD.api.checkerUpdateStatus(mon, expandedId, 'gedaan_door_ander', otherId)
            .then(function () { return loadState(mon); })
            .then(function () {
              expandedId = null;
              showPickOther = false;
              SD.dsUi.updatePanelContent(buildHtml(), bind);
            })
            .catch(function (err) { SD.dsUi.showToast((err && err.message) || 'Bijwerken mislukt.', { isError: true }); });
        });
      });
    }

    SD.dsUi.openPanel({ title: 'Checken', html: buildHtml(), onRender: bind });
  }

  function renderIpadHuistakenPage(container) {
    if (!container) return;
    lastRenderCtx = { container: container, mode: 'ipad' };
    var st = huistakenState;
    if (!st || !st.config) {
      showLoadingOrError(container, 'Taken');
      return;
    }
    var mon = getMondayByOffset(st, weekOffset);
    var wd = computeWeek(st, mon);
    var hgMap = buildHgMap(st);
    var label = weekOffset === 0 ? 'Deze week' : (weekOffset === 1 ? 'Volgende week' : ('Over ' + weekOffset + ' weken'));
    var realTasks = (st.taken || []).filter(function (t) { return !t.is_vrij; });
    var freeNames = wd.freeIds.map(function (id) { return hgMap[id] ? hgMap[id].naam : ''; }).filter(Boolean);

    container.innerHTML =
      '<header class="ds-top">' +
        '<div class="week" style="margin:0">' +
          '<button type="button" class="ds-icon-btn" id="ht-wk-prev" aria-label="Vorige week"' + (weekOffset ? '' : ' disabled') + '>' + ic('caret-left') + '</button>' +
          '<h1 class="ds-title">' + esc(label) + '</h1>' +
          '<button type="button" class="ds-icon-btn" id="ht-wk-next" aria-label="Volgende week"' + (weekOffset >= MAX_WEEKS - 1 ? ' disabled' : '') + '>' + ic('caret-right') + '</button>' +
        '</div>' +
        '<span class="ds-sub">' + esc(shortDate(mon)) + '</span>' +
        '<span class="sp"></span>' +
        '<button type="button" class="ds-btn soft" id="ht-drie-btn">Komende 3 maanden</button>' +
      '</header>' +
      '<div class="tk">' +
        realTasks.map(function (t) {
          var ass = wd.assignments.find(function (a) { return (a.taak && a.taak.id === t.id) || a.taak_id === t.id; });
          var hg = ass ? hgMap[ass.huisgenoot_id] : null;
          var done = weekOffset === 0 && hg && isDoneStatus(getStatusRow(st, mon, hg.id));
          return '<button type="button" class="ds-card" data-ipad-taak="' + esc(t.id || t.slug) + '">' +
            tile(SD.dsIcons.taskIcon(t.slug || t.naam, false), 'a', 'big') +
            '<span class="grow"><b>' + esc(cap(t.naam)) + '</b></span>' +
            (done ? '<span class="klaar">Gedaan</span>' : (weekOffset === 0 ? '<span class="open">Nog open</span>' : '')) +
            (hg ? '<span class="wie2">' + person(hg.naam, hg.kleur) + '<span>' + esc(hg.naam) + '</span></span>' : '') +
          '</button>';
        }).join('') +
      '</div>' +
      '<p class="ds-sub" style="margin-top:16px">Vrij: ' + esc(freeNames.join(', ')) + '</p>';

    container.querySelector('#ht-wk-prev').addEventListener('click', function () { weekOffset = Math.max(0, weekOffset - 1); renderIpadHuistakenPage(container); });
    container.querySelector('#ht-wk-next').addEventListener('click', function () { weekOffset = Math.min(MAX_WEEKS - 1, weekOffset + 1); renderIpadHuistakenPage(container); });
    container.querySelector('#ht-drie-btn').addEventListener('click', function () { openThreeMonthsPanel('huis', true); });
    container.querySelectorAll('[data-ipad-taak]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var id = btn.getAttribute('data-ipad-taak');
        var taak = realTasks.find(function (t) { return (t.id || t.slug) === id; });
        if (taak) openTaskDescriptionModal(taak, mon, { mode: 'ipad' });
      });
    });
  }

  function renderTakenPage(container, opts) {
    if (!container) return;
    var o = opts || {};
    if (o.subtab && (o.subtab === 'mijn' || o.subtab === 'rooster' || o.subtab === 'ruilen')) {
      activeSubtab = o.subtab;
    }
    lastRenderCtx = { container: container, mode: 'mobiel', opts: o };

    var st = huistakenState;
    if (!st || !st.config) {
      showLoadingOrError(container, 'Taken');
      return;
    }

    var auth = SD.settings ? SD.settings.getAuthState() : {};
    var myId = auth.huisgenootId || st.mijn_huisgenoot_id;
    var hgMap = buildHgMap(st);
    var curMon = st.huidige_week_maandag;
    var offline = SD.app && SD.app.isOnline && !SD.app.isOnline();

    var incomingRv = (st.ruilverzoeken || []).filter(function (rv) { return rv.status === 'open' && rv.ontvanger_id === myId; });
    var incomingAdj = ruilAanpassingen.filter(function (ra) { return ra.status === 'open' && ra.ontvanger_id === myId; });
    var incomingCount = incomingRv.length + incomingAdj.length;

    var segHtml = SD.ui.renderSegmentedBar({
      items: [
        { id: 'mijn', label: 'Mijn taak' },
        { id: 'rooster', label: 'Rooster' },
        { id: 'ruilen', label: 'Ruilen', count: incomingCount }
      ],
      activeId: activeSubtab,
      attrName: 'data-ht-seg',
      ariaLabel: 'Takenweergave'
    });

    var contentHtml = '';
    if (activeSubtab === 'mijn') {
      var wd0 = computeWeek(st, curMon);
      var myNow = (wd0.byPersonTasks && wd0.byPersonTasks[myId]) || [];
      var stRow = getStatusRow(st, curMon, myId);
      var isDone = isDoneStatus(stRow);

      var cardHtml = myNow.length
        ? myNow.map(function (mt) {
            var pts = Array.isArray(mt.taak.beschrijving) ? mt.taak.beschrijving : [];
            return '<section class="ds-card big taak-groot">' +
              '<div class="kopje">' + tile(SD.dsIcons.taskIcon(mt.taak.slug || mt.taak.naam, false), 'a', 'big') +
                (isDone ? '<span class="klaar">Gedaan</span>' : '<span class="open">Nog open</span>') +
              '</div>' +
              '<h2 class="ds-title">' + esc(cap(mt.taak.naam)) + '</h2>' +
              '<p class="ds-sub">Week van ' + esc(shortDate(curMon)) + '</p>' +
              '<ul class="punt">' + pts.map(function (p) { return '<li>' + esc(p) + '</li>'; }).join('') + '</ul>' +
              '<button type="button" class="ds-btn ' + (isDone ? 'calm' : 'main') + ' wide" data-ht-my-toggle="1">' + (isDone ? 'Toch niet gedaan' : 'Taak afvinken') + '</button>' +
            '</section>';
          }).join('')
        : '<section class="ds-card big taak-groot">' +
            '<div class="kopje">' + tile('umbrella', '', 'big') + '</div>' +
            '<h2 class="ds-title">Vrij</h2>' +
            '<p class="ds-sub">Geen taak deze week (' + esc(shortDate(curMon)) + ').</p>' +
          '</section>';

      var nextRows = [1, 2, 3].map(function (w) {
        var mon = getMondayByOffset(st, w);
        var wd = computeWeek(st, mon);
        var list = (wd.byPersonTasks && wd.byPersonTasks[myId]) || [];
        if (!list.length) {
          return '<div class="ds-row">' + tile('umbrella', '') + '<span class="grow"><span class="ds-item lijn">Vrij</span><span class="ds-sub">' + esc(shortDate(mon)) + '</span></span></div>';
        }
        return list.map(function (mt) {
          return '<button type="button" class="ds-row" data-ht-open="' + esc(mon + '|' + (mt.taak.id || mt.taak.slug)) + '">' +
            tile(SD.dsIcons.taskIcon(mt.taak.slug || mt.taak.naam, false), 'a') +
            '<span class="grow"><span class="ds-item lijn">' + esc(cap(mt.taak.naam)) + '</span><span class="ds-sub">' + esc(shortDate(mon) + (mt.isSwapped ? ', geruild' : '')) + '</span></span>' +
            ic('caret-right') +
          '</button>';
        }).join('');
      }).join('');

      var checkerHtml = '';
      if (wd0.checkerId === myId || auth.isAdmin) {
        var realTasksForChecker = (st.taken || []).filter(function (t) { return !t.is_vrij && !t.is_checker; });
        var totalTasks = realTasksForChecker.length;
        var doneCount = realTasksForChecker.filter(function (t) {
          var ass = wd0.assignments.find(function (a) { return (a.taak && a.taak.id === t.id) || a.taak_id === t.id; });
          return ass && isDoneStatus(getStatusRow(st, curMon, ass.huisgenoot_id));
        }).length;
        checkerHtml =
          '<h2 class="ds-section">Als jij checker bent</h2>' +
          '<div class="ds-list">' +
            '<button type="button" class="ds-row" id="ht-checker-btn">' +
              tile('clipboard-text', 'a') +
              '<span class="grow"><span class="ds-item lijn">' + doneCount + ' van ' + totalTasks + ' klaar</span><span class="ds-sub">Taken controleren en afvinken</span></span>' +
              ic('caret-right') +
            '</button>' +
          '</div>';
      }

      contentHtml = cardHtml +
        '<h2 class="ds-section">Daarna</h2><div class="ds-list">' + nextRows + '</div>' +
        '<button type="button" class="ds-btn soft wide mt" id="ht-drie-btn">Komende 3 maanden</button>' +
        checkerHtml;
    } else if (activeSubtab === 'rooster') {
      var monR = getMondayByOffset(st, weekOffset);
      var wdR = computeWeek(st, monR);
      var wLabel = weekOffset === 0 ? 'Deze week' : (weekOffset === 1 ? 'Volgende week' : ('Over ' + weekOffset + ' weken'));
      var rRows = (st.taken || []).filter(function (t) { return !t.is_vrij; }).map(function (t) {
        var ass = wdR.assignments.find(function (a) { return (a.taak && a.taak.id === t.id) || a.taak_id === t.id; });
        var owner = ass ? hgMap[ass.huisgenoot_id] : null;
        var isMe = owner && owner.id === myId;
        var done = weekOffset === 0 && owner && isDoneStatus(getStatusRow(st, monR, owner.id));
        return '<button type="button" class="ds-row' + (isMe ? ' jij' : '') + '" data-ht-open="' + esc(monR + '|' + (t.id || t.slug)) + '">' +
          tile(SD.dsIcons.taskIcon(t.slug || t.naam, false), 'a') +
          '<span class="grow"><span class="ds-item lijn">' + esc(cap(t.naam)) + '</span>' + (ass && (ass.is_geruild || ass.is_ruil) ? '<span class="ds-sub">Geruild</span>' : '') + '</span>' +
          (done ? '<span class="gd" aria-label="Gedaan">' + ic('check') + '</span>' : '') +
          (owner ? '<span class="wie">' + esc(isMe ? 'Jij' : owner.naam) + person(owner.naam, owner.kleur) + '</span>' : '') +
        '</button>';
      }).join('');
      var vrijNamen = wdR.freeIds.map(function (id) { return id === myId ? 'jij' : (hgMap[id] ? hgMap[id].naam : ''); }).filter(Boolean);
      contentHtml =
        '<div class="week">' +
          '<button type="button" class="ds-icon-btn" id="ht-wk-prev" aria-label="Vorige week"' + (weekOffset ? '' : ' disabled') + '>' + ic('caret-left') + '</button>' +
          '<div><div class="ds-item">' + esc(wLabel) + '</div><div class="ds-sub">' + esc(shortDate(monR)) + '</div></div>' +
          '<button type="button" class="ds-icon-btn" id="ht-wk-next" aria-label="Volgende week"' + (weekOffset >= MAX_WEEKS - 1 ? ' disabled' : '') + '>' + ic('caret-right') + '</button>' +
        '</div>' +
        '<div class="ds-list">' + rRows + '</div>' +
        '<p class="ds-sub" style="margin:14px 4px 0">Vrij: ' + esc(vrijNamen.join(', ')) + '</p>' +
        '<button type="button" class="ds-btn soft wide mt" id="ht-drie-btn">Komende 3 maanden</button>';
    } else {
      // Ruilen (D4–D7)
      var outgoingRv = (st.ruilverzoeken || []).filter(function (rv) { return rv.status === 'open' && rv.aanvrager_id === myId; });
      var approvedSwaps = getApprovedUpcomingSwaps(st, myId);
      var earlier = (st.ruilverzoeken || []).filter(function (rv) {
        return rv.status !== 'open' && (rv.aanvrager_id === myId || rv.ontvanger_id === myId) &&
          !approvedSwaps.some(function (s) { return s.bron_type === 'ruilverzoek' && s.bron_id === rv.id; });
      }).slice(0, 6);

      if (!incomingCount && !outgoingRv.length && !approvedSwaps.length && !earlier.length) {
        contentHtml = SD.dsUi.renderEmptyState('arrows-left-right', 'Nog niets geruild', 'Kun je een keer niet? Vraag met het plusje iemand om te ruilen.');
      } else {
        if (incomingCount) {
          contentHtml += '<h2 class="ds-section" style="margin-top:4px">Wacht op jou</h2><div class="ds-list">' +
            incomingRv.map(function (rv) {
              var from = hgMap[rv.aanvrager_id];
              var sum = (rv.items || []).map(function (it) { return (it.taak_naam || 'taak') + ' ' + shortDate(it.week_maandag); }).join(', ');
              return '<div class="vraag">' +
                '<div class="kop">' + tile('arrows-left-right', 'a') +
                  '<div class="grow"><div class="ds-item lijn">' + esc((from ? from.naam : 'Huisgenoot') + ' wil ruilen') + '</div><div class="ds-sub">' + esc(sum) + '</div></div>' +
                '</div>' +
                '<div class="ds-choice" data-v="" role="group">' +
                  '<i></i>' +
                  '<button type="button" data-rv-act="goedkeuren" data-rv-id="' + esc(rv.id) + '" data-rv-a="' + esc(rv.aanvrager_id) + '" data-rv-b="' + esc(rv.ontvanger_id) + '">Ruilen</button>' +
                  '<button type="button" data-rv-act="afwijzen" data-rv-id="' + esc(rv.id) + '" data-rv-a="' + esc(rv.aanvrager_id) + '" data-rv-b="' + esc(rv.ontvanger_id) + '">Niet ruilen</button>' +
                '</div>' +
              '</div>';
            }).join('') +
            incomingAdj.map(function (ra) {
              var from = hgMap[ra.aanvrager_id];
              var lbl = ra.actie === 'wijzigen' ? 'wil ruil wijzigen' : 'wil ruil terugdraaien';
              return '<div class="vraag">' +
                '<div class="kop">' + tile('arrows-left-right', 'a') +
                  '<div class="grow"><div class="ds-item lijn">' + esc((from ? from.naam : 'Huisgenoot') + ' ' + lbl) + '</div><div class="ds-sub">' + esc(summarizeAanpassing(ra, myId)) + '</div></div>' +
                '</div>' +
                '<div class="ds-choice" data-v="" role="group">' +
                  '<i></i>' +
                  '<button type="button" data-ra-act="goedkeuren" data-ra-id="' + esc(ra.id) + '">Akkoord</button>' +
                  '<button type="button" data-ra-act="afwijzen" data-ra-id="' + esc(ra.id) + '">Nee</button>' +
                '</div>' +
              '</div>';
            }).join('') +
          '</div>';
        }
        if (outgoingRv.length) {
          contentHtml += '<h2 class="ds-section">Verstuurd</h2><div class="ds-list">' +
            outgoingRv.map(function (rv) {
              var to = hgMap[rv.ontvanger_id];
              return '<div class="ds-row">' + (to ? person(to.naam, to.kleur) : '') +
                '<span class="grow"><span class="ds-item lijn">' + esc(to ? to.naam : '?') + '</span><span class="ds-sub">Wacht op antwoord</span></span>' +
                '<button type="button" class="ds-btn calm" data-rv-trek="' + esc(rv.id) + '">Intrekken</button>' +
              '</div>';
            }).join('') +
          '</div>';
        }
        if (approvedSwaps.length) {
          contentHtml += '<h2 class="ds-section">Geruild</h2><div class="ds-list">' +
            approvedSwaps.map(function (sw, i) {
              return '<button type="button" class="ds-row" data-sw-open="' + i + '">' +
                person(sw.other_naam, sw.other_kleur) +
                '<span class="grow"><span class="ds-item lijn">' + esc(sw.other_naam) + '</span><span class="ds-sub">' + esc(summarizeSwapForUser(sw, myId)) + '</span></span>' +
                (sw.open_aanpassing ? '<span class="open">Wacht</span>' : '') +
                ic('caret-right') +
              '</button>';
            }).join('') +
          '</div>';
        }
        if (earlier.length) {
          contentHtml += '<h2 class="ds-section">Eerder</h2><div class="ds-list">' +
            earlier.map(function (rv) {
              var other = hgMap[rv.aanvrager_id === myId ? rv.ontvanger_id : rv.aanvrager_id];
              var badge = rv.status === 'goedgekeurd' ? '<span class="klaar">Geruild</span>' : '<span class="ds-sub">' + esc(cap(rv.status)) + '</span>';
              return '<div class="ds-row">' + (other ? person(other.naam, other.kleur) : '') +
                '<span class="grow"><span class="ds-item lijn">' + esc(other ? other.naam : '?') + '</span></span>' + badge +
              '</div>';
            }).join('') +
          '</div>';
        }
      }
    }

    container.innerHTML =
      '<header class="ds-top"><h1 class="ds-title">Taken</h1><span class="sp"></span>' +
        (activeSubtab === 'ruilen'
          ? '<button type="button" class="ds-plus" id="ht-ruil-add" aria-label="Taak ruilen">' + ic('plus') + '</button>'
          : '') +
      '</header>' +
      (offline ? SD.dsUi.renderOfflineBanner() : '') +
      segHtml +
      contentHtml;

    SD.ui.bindSegmentedBar(container, 'data-ht-seg', function (next) {
      activeSubtab = next;
      renderTakenPage(container, { mode: 'mobiel' });
    });

    var ruilAdd = container.querySelector('#ht-ruil-add');
    if (ruilAdd) ruilAdd.addEventListener('click', function () { openSwapWizard({}); });

    var drieBtn = container.querySelector('#ht-drie-btn');
    if (drieBtn) drieBtn.addEventListener('click', function () { openThreeMonthsPanel(activeSubtab === 'rooster' ? 'huis' : 'mij', false); });

    var chkBtn = container.querySelector('#ht-checker-btn');
    if (chkBtn) chkBtn.addEventListener('click', openCheckerModal);

    container.querySelectorAll('[data-ht-my-toggle]').forEach(function (myTog) {
      myTog.addEventListener('click', function () {
        if (!SD.app || !SD.app.isOnline()) { SD.dsUi.showToast('Dit kan weer zodra je internet hebt.'); return; }
        var stRow = getStatusRow(st, curMon, myId);
        var nextDone = !isDoneStatus(stRow);
        container.querySelectorAll('[data-ht-my-toggle]').forEach(function (b) { b.disabled = true; });
        SD.api.toggleTaakStatus(curMon, myId, nextDone, 'telefoon')
          .then(function () { return loadState(curMon); })
          .then(function () {
            if (SD.app && SD.app.renderAll) SD.app.renderAll();
            SD.dsUi.showToast(nextDone ? 'Taak is gedaan' : 'Taak is weer open');
          })
          .catch(function (err) {
            container.querySelectorAll('[data-ht-my-toggle]').forEach(function (b) { b.disabled = false; });
            SD.dsUi.showToast((err && err.message) || 'Bijwerken mislukt.', { isError: true });
          });
      });
    });

    var wkPrev = container.querySelector('#ht-wk-prev');
    if (wkPrev) wkPrev.addEventListener('click', function () { weekOffset = Math.max(0, weekOffset - 1); renderTakenPage(container, o); });
    var wkNext = container.querySelector('#ht-wk-next');
    if (wkNext) wkNext.addEventListener('click', function () { weekOffset = Math.min(MAX_WEEKS - 1, weekOffset + 1); renderTakenPage(container, o); });

    container.querySelectorAll('[data-ht-open]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var parts = btn.getAttribute('data-ht-open').split('|');
        var taak = (st.taken || []).find(function (t) { return (t.id || t.slug) === parts[1]; });
        if (taak) openTaskDescriptionModal(taak, parts[0], { mode: 'mobiel' });
      });
    });

    container.querySelectorAll('[data-rv-act]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var id = btn.getAttribute('data-rv-id');
        var act = btn.getAttribute('data-rv-act');
        var aId = btn.getAttribute('data-rv-a');
        var bId = btn.getAttribute('data-rv-b');
        btn.parentNode.setAttribute('data-v', act === 'goedkeuren' ? 'yes' : 'no');
        SD.api.respondRuilverzoek(id, act)
          .then(function () {
            if (SD.api.triggerNotificationEvent) {
              SD.api.triggerNotificationEvent({
                event: act === 'goedkeuren' ? 'ruil_goedgekeurd' : 'ruil_afgewezen',
                aanvrager_id: aId,
                ontvanger_id: bId
              }).catch(function () {});
            }
            return loadState(null);
          })
          .then(function () { SD.dsUi.showToast(act === 'goedkeuren' ? 'Ruil goedgekeurd' : 'Ruilverzoek afgewezen'); })
          .catch(function (err) { SD.dsUi.showToast((err && err.message) || 'Actie mislukt.', { isError: true }); });
      });
    });

    container.querySelectorAll('[data-ra-act]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var id = btn.getAttribute('data-ra-id');
        var act = btn.getAttribute('data-ra-act');
        btn.parentNode.setAttribute('data-v', act === 'goedkeuren' ? 'yes' : 'no');
        SD.api.r06RespondRuilAanpassing(id, act)
          .then(function (res) {
            return loadState(null).then(function () { return res; });
          })
          .then(function (res) {
            if (res && res.status === 'vervallen') {
              SD.dsUi.showToast('Dit verzoek is vervallen (een week is voorbij of het rooster is gewijzigd). De oude ruil blijft staan.', { isError: true });
            } else {
              SD.dsUi.showToast(act === 'goedkeuren' ? 'Ruil aangepast' : 'Afgewezen, de ruil blijft staan');
            }
          })
          .catch(function (err) { SD.dsUi.showToast((err && err.message) || 'Actie mislukt.', { isError: true }); });
      });
    });

    container.querySelectorAll('[data-rv-trek]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var id = btn.getAttribute('data-rv-trek');
        SD.api.respondRuilverzoek(id, 'intrekken')
          .then(function () { return loadState(null); })
          .then(function () { SD.dsUi.showToast('Verzoek ingetrokken'); })
          .catch(function (err) { SD.dsUi.showToast((err && err.message) || 'Intrekken mislukt.', { isError: true }); });
      });
    });

    var swapsList = getApprovedUpcomingSwaps(st, myId);
    container.querySelectorAll('[data-sw-open]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var sw = swapsList[+btn.getAttribute('data-sw-open')];
        if (sw) openApprovedSwapPanel(sw);
      });
    });
  }

  SD.huistaken = {
    loadState: loadState,
    loadRuilAanpassingen: loadRuilAanpassingen,
    getState: function () { return huistakenState; },
    getRuilAanpassingen: function () { return ruilAanpassingen; },
    isR06RpcAvailable: function () { return r06RpcAvailable; },
    computeWeek: computeWeek,
    getApprovedUpcomingSwaps: getApprovedUpcomingSwaps,
    summarizeSwapForUser: summarizeSwapForUser,
    summarizeAanpassing: summarizeAanpassing,
    showLoadingOrError: showLoadingOrError,
    renderTakenPage: renderTakenPage,
    renderIpadHuistakenPage: renderIpadHuistakenPage,
    openTaskDescriptionModal: openTaskDescriptionModal,
    openSwapWizard: openSwapWizard,
    openApprovedSwapPanel: openApprovedSwapPanel,
    openCheckerModal: openCheckerModal,
    openThreeMonthsPanel: openThreeMonthsPanel,
    respondToActivityRsvp: function (actId, status) { return SD.api.setActiviteitAanwezigheid(actId, status).then(function () { return loadState(null); }); },
    respondToSwapRequest: function (rvId, actie) { return SD.api.respondRuilverzoek(rvId, actie).then(function () { return loadState(null); }); }
  };

  global.SD = SD;
})(window);
