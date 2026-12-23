/* ============================================================================
   Huize Simba — Pure logica voor ronde 06 (browser én Node tests)
   - B4/B5: Opstart pop-upwachtrij (verjaardag eerst, daarna eenmalig nieuwe
            activiteiten/eetpolls, nooit eigen)
   - C4:    Rechten voor verwijderen bak-tijd (eigenaar, admin, of invoerder <60s)
   - C6:    Laatst ingezette anytimers (max 3, incl. oude 'afgerond' zonder undo)
   - D5/D7: Ruil-aanpassingen (wijzigen/terugdraaien) voor ruilers of admin
   - F6:    iPad tijdelijke identiteit (vervalt bij sluiten venster of na 60s)
   - F7:    iPad inactiviteit (5 min -> Turven + venster dicht; beheer 10 min)
   - F8:    iPad automatisch donker 20:00–08:00 (Europe/Amsterdam)
   - H2:    Uitgestelde verwijder-wachtrij (6s undo, flush bij sluiten, rollback)
   ============================================================================ */

(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    var r01 = require('./activiteit-kosten');
    var r04 = require('./r04-logica');
    module.exports = factory(r01, r04);
  } else {
    root.SD = root.SD || {};
    root.SD.r06Logica = factory(root.SD.r01Logic || null, root.SD.r04Logica || null);
  }
})(typeof self !== 'undefined' ? self : this, function (r01Logic, r04Logica) {
  'use strict';

  var SEEN_POPUPS_KEY = 'sd_r06_seen_popups_v1';

  // --- B4 / B5: Opstart pop-upwachtrij ---

  function getAmsterdamDateParts(dateObj) {
    var d = dateObj instanceof Date ? dateObj : new Date(dateObj || Date.now());
    try {
      var fmt = new Intl.DateTimeFormat('en-GB', {
        timeZone: 'Europe/Amsterdam',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        hour12: false
      });
      var parts = fmt.formatToParts(d);
      var map = {};
      for (var i = 0; i < parts.length; i++) map[parts[i].type] = parts[i].value;
      var hour = parseInt(map.hour, 10);
      if (hour === 24) hour = 0;
      var minute = parseInt(map.minute, 10);
      var second = parseInt(map.second, 10);
      return {
        year: parseInt(map.year, 10),
        month: parseInt(map.month, 10),
        day: parseInt(map.day, 10),
        hour: hour,
        minute: minute,
        second: second,
        dateStr: map.year + '-' + map.month + '-' + map.day
      };
    } catch (e) {
      var y = d.getFullYear();
      var m = String(d.getMonth() + 1).padStart(2, '0');
      var day = String(d.getDate()).padStart(2, '0');
      return {
        year: y,
        month: d.getMonth() + 1,
        day: d.getDate(),
        hour: d.getHours(),
        minute: d.getMinutes(),
        second: d.getSeconds(),
        dateStr: y + '-' + m + '-' + day
      };
    }
  }

  function popupKey(type, id) {
    return String(type) + ':' + String(id);
  }

  function readSeenPopupIds(myId, storage) {
    var st = storage;
    if (!st && typeof localStorage !== 'undefined') st = localStorage;
    if (!st || !myId) return {};
    try {
      var raw = st.getItem(SEEN_POPUPS_KEY);
      if (!raw) return {};
      var all = JSON.parse(raw);
      var userMap = all && typeof all === 'object' ? all[myId] : null;
      return userMap && typeof userMap === 'object' ? Object.assign({}, userMap) : {};
    } catch (e) {
      return {};
    }
  }

  function markPopupSeen(myId, type, id, storage) {
    var st = storage;
    if (!st && typeof localStorage !== 'undefined') st = localStorage;
    if (!st || !myId || !id) return {};
    try {
      var raw = st.getItem(SEEN_POPUPS_KEY);
      var all = raw ? JSON.parse(raw) : {};
      if (!all || typeof all !== 'object') all = {};
      if (!all[myId] || typeof all[myId] !== 'object') all[myId] = {};
      all[myId][popupKey(type, id)] = Date.now();
      st.setItem(SEEN_POPUPS_KEY, JSON.stringify(all));
      return all[myId];
    } catch (e) {
      return {};
    }
  }

  function getStartupPopupQueue(opts) {
    var o = opts || {};
    if (o.mode !== 'mobiel' || !o.myId) return [];

    var myId = o.myId;
    var nowDate = o.nowDate instanceof Date ? o.nowDate : new Date(o.nowDate || Date.now());
    var todayStr = o.todayStr || getAmsterdamDateParts(nowDate).dateStr;
    var seen = o.seenIds || {};
    var queue = [];

    // B5: Wie nog geen verjaardag heeft ingevuld, krijgt die vraag eerst
    var huisgenoten = Array.isArray(o.huisgenoten) ? o.huisgenoten : [];
    var me = null;
    for (var i = 0; i < huisgenoten.length; i++) {
      if (huisgenoten[i] && huisgenoten[i].id === myId) {
        me = huisgenoten[i];
        break;
      }
    }
    if (me && (me.verjaardag_dag == null || me.verjaardag_maand == null)) {
      queue.push({ type: 'verjaardag', id: myId, key: popupKey('verjaardag', myId), huisgenoot: me });
    }

    // B4: Open eetpolls (niet door mijzelf gemaakt, nog niet eerder als pop-up getoond)
    var openPolls = (r04Logica && r04Logica.getOpenEetpollsForUser)
      ? r04Logica.getOpenEetpollsForUser(o.eetpolls || [], myId, todayStr)
      : [];
    openPolls.forEach(function (poll) {
      if (!poll || !poll.id) return;
      if (poll.maker_id && poll.maker_id === myId) return;
      var k = popupKey('eetpoll', poll.id);
      if (seen[k]) return;
      queue.push({ type: 'eetpoll', id: poll.id, key: k, datum: poll.datum || '', item: poll });
    });

    // B4: Nieuwe onbeantwoorde activiteiten (uitgenodigd, niet zelf gemaakt, nog niet begonnen, nog niet gezien)
    var openActs = (r01Logic && r01Logic.getOpenAttendanceActivities)
      ? r01Logic.getOpenAttendanceActivities(o.activiteiten || [], myId, nowDate)
      : [];
    openActs.forEach(function (act) {
      if (!act || !act.id) return;
      if (act.gemaakt_door_id && act.gemaakt_door_id === myId) return;
      var k = popupKey('activiteit', act.id);
      if (seen[k]) return;
      queue.push({ type: 'activiteit', id: act.id, key: k, datum: act.datum || '', item: act });
    });

    // Verjaardag altijd eerst; activiteiten & eetpolls gesorteerd op datum
    var bdayItems = queue.filter(function (q) { return q.type === 'verjaardag'; });
    var restItems = queue.filter(function (q) { return q.type !== 'verjaardag'; });
    restItems.sort(function (a, b) {
      if (a.datum !== b.datum) return a.datum < b.datum ? -1 : 1;
      return String(a.id).localeCompare(String(b.id));
    });

    return bdayItems.concat(restItems);
  }

  // --- C4: Bak-tijd verwijderen ---

  function canDeleteBakTijdR06(tijdRow, ctx, nowMs) {
    if (!tijdRow || tijdRow.verwijderd_op || !ctx) return false;
    if (ctx.isAdmin) return true;
    var myId = ctx.huisgenootId || null;
    if (!myId) return false;
    if (tijdRow.huisgenoot_id === myId) return true;
    // Wie een tijd voor een ander invoerde mag alleen direct daarna ongedaan maken (60s)
    if (tijdRow.ingevoerd_door && tijdRow.ingevoerd_door === myId && tijdRow.aangemaakt_op) {
      var createdMs = new Date(tijdRow.aangemaakt_op).getTime();
      var refMs = typeof nowMs === 'number' ? nowMs : Date.now();
      if (!isNaN(createdMs) && refMs - createdMs <= 60000 && refMs >= createdMs - 5000) {
        return true;
      }
    }
    return false;
  }

  // --- C6: Anytimers Laatst ingezet (max 3, oude 'afgerond' tellen mee maar kunnen niet terug) ---

  function canUndoIngezetAnytimer(row) {
    return !!(row && row.status === 'ingezet');
  }

  function getLaatstIngezetAnytimers(anytimers, houderId, huisgenotenMap, limit) {
    var maxItems = typeof limit === 'number' && limit > 0 ? limit : 3;
    var hgMap = huisgenotenMap || {};
    var list = Array.isArray(anytimers) ? anytimers : [];
    var out = [];

    for (var i = 0; i < list.length; i++) {
      var a = list[i];
      if (!a) continue;
      if (houderId && a.houder_id !== houderId) continue;
      if (a.status !== 'ingezet' && a.status !== 'afgerond') continue;
      var houder = hgMap[a.houder_id] || null;
      var op = hgMap[a.op_id] || null;
      var ts = a.ingezet_op || a.afgerond_op || a.aangemaakt_op || '';
      out.push({
        id: a.id,
        houder_id: a.houder_id,
        houder_naam: houder ? houder.naam : 'Onbekend',
        houder_kleur: houder ? houder.kleur : null,
        op_id: a.op_id,
        op_naam: op ? op.naam : 'Onbekend',
        op_kleur: op ? op.kleur : null,
        status: a.status,
        reden: a.reden || null,
        ingezet_op: ts,
        kanOngedaan: canUndoIngezetAnytimer(a)
      });
    }

    out.sort(function (a, b) {
      var ta = String(a.ingezet_op || '');
      var tb = String(b.ingezet_op || '');
      if (ta !== tb) return tb < ta ? -1 : 1;
      return String(b.id || '').localeCompare(String(a.id || ''));
    });

    return out.slice(0, maxItems);
  }

  // --- D5 / D7: Ruil-aanpassingen (wijzigen / terugdraaien) ---

  function getRuilWeeks(ruil) {
    if (!ruil) return [];
    if (Array.isArray(ruil.items) && ruil.items.length > 0) {
      return ruil.items.map(function (it) { return it.week_maandag; }).filter(Boolean);
    }
    return ruil.week_maandag ? [ruil.week_maandag] : [];
  }

  function canRequestRuilAanpassing(ruil, ctx, opts) {
    if (!ruil) return { ok: false, reason: 'Ruil niet gevonden.' };
    if (!ctx || (!ctx.isAdmin && !ctx.huisgenootId)) {
      return { ok: false, reason: 'Log eerst in om een ruil aan te passen of terug te draaien.' };
    }

    var isAdmin = !!ctx.isAdmin;
    var myId = ctx.huisgenootId || null;
    var partyA = ruil.aanvrager_id || ruil.huisgenoot_a_id;
    var partyB = ruil.ontvanger_id || ruil.huisgenoot_b_id;

    if (!isAdmin && myId !== partyA && myId !== partyB) {
      return { ok: false, reason: 'Alleen de twee ruilers of de admin kunnen deze ruil terugdraaien of wijzigen.' };
    }

    if (ruil.ongedaan_op) {
      return { ok: false, reason: 'Deze ruil is al teruggedraaid.' };
    }

    var o = opts || {};
    var currentMonday = o.currentMonday || null;
    var weeks = getRuilWeeks(ruil);

    if (currentMonday) {
      for (var i = 0; i < weeks.length; i++) {
        if (weeks[i] < currentMonday) {
          return { ok: false, reason: 'Deze week is al voorbij. Die ruil kan niet meer terug.' };
        }
      }
    }

    // Controleer of een betrokken taak in deze ruil al als gedaan is gemarkeerd
    var statussen = Array.isArray(o.statussen) ? o.statussen : [];
    if (statussen.length > 0) {
      var affected = [];
      if (Array.isArray(ruil.items) && ruil.items.length > 0) {
        ruil.items.forEach(function (it) {
          affected.push({ week_maandag: it.week_maandag, huisgenoot_id: it.naar_huisgenoot_id });
          affected.push({ week_maandag: it.week_maandag, huisgenoot_id: it.van_huisgenoot_id });
        });
      } else if (ruil.week_maandag) {
        affected.push({ week_maandag: ruil.week_maandag, huisgenoot_id: partyA });
        affected.push({ week_maandag: ruil.week_maandag, huisgenoot_id: partyB });
      }
      for (var s = 0; s < statussen.length; s++) {
        var st = statussen[s];
        if (!st || (st.status !== 'gedaan' && st.status !== 'gedaan_door_ander')) continue;
        var hit = affected.some(function (a) {
          return a.week_maandag === st.week_maandag && a.huisgenoot_id === st.huisgenoot_id;
        });
        if (hit) {
          return { ok: false, reason: 'Een van de taken in deze ruil is al gedaan. Die ruil kan niet meer terug.' };
        }
      }
    }

    return {
      ok: true,
      direct: isAdmin && o.actie === 'terugdraaien',
      otherId: myId === partyA ? partyB : partyA
    };
  }

  function validateRuilAanpassingItems(items, partyA, partyB, currentMonday, maxMonday) {
    if (!Array.isArray(items) || items.length === 0) {
      return { ok: false, error: 'Kies minstens één taak om te ruilen.' };
    }
    if (items.length > 24) {
      return { ok: false, error: 'Maximaal 24 taken per ruil.' };
    }
    for (var i = 0; i < items.length; i++) {
      var it = items[i];
      if (!it || !it.week_maandag || !it.taak_id) {
        return { ok: false, error: 'Elke taak in de ruil moet een week en taak hebben.' };
      }
      if (currentMonday && it.week_maandag < currentMonday) {
        return { ok: false, error: 'Je kunt geen week in het verleden kiezen.' };
      }
      if (maxMonday && it.week_maandag > maxMonday) {
        return { ok: false, error: 'Je kunt alleen ruilen voor de komende 12 weken.' };
      }
      var validDir = (it.van_huisgenoot_id === partyA && it.naar_huisgenoot_id === partyB) ||
        (it.van_huisgenoot_id === partyB && it.naar_huisgenoot_id === partyA);
      if (!validDir) {
        return { ok: false, error: 'Ongeldige ruilrichting tussen huisgenoten.' };
      }
    }
    return { ok: true };
  }

  // --- F6: iPad tijdelijke identiteit (max 60s of tot venster sluit) ---

  function createIpadIdentityManager(opts) {
    var o = opts || {};
    var timeoutMs = typeof o.timeoutMs === 'number' ? o.timeoutMs : 60000;
    var nowFn = typeof o.now === 'function' ? o.now : Date.now;
    var selected = null;
    var expiresAt = 0;
    var timer = null;

    function clear(reason) {
      if (timer) {
        clearTimeout(timer);
        timer = null;
      }
      var had = !!selected;
      selected = null;
      expiresAt = 0;
      if (had && typeof o.onExpire === 'function') o.onExpire(reason || 'cleared');
    }

    function select(person) {
      if (timer) clearTimeout(timer);
      selected = person || null;
      if (!selected) {
        expiresAt = 0;
        return null;
      }
      expiresAt = nowFn() + timeoutMs;
      timer = setTimeout(function () { clear('timeout'); }, timeoutMs);
      if (timer && typeof timer.unref === 'function') timer.unref();
      return selected;
    }

    function get() {
      if (!selected) return null;
      if (nowFn() >= expiresAt) {
        clear('timeout');
        return null;
      }
      return selected;
    }

    function touch() {
      if (!selected) return null;
      if (nowFn() >= expiresAt) {
        clear('timeout');
        return null;
      }
      return select(selected);
    }

    return {
      select: select,
      get: get,
      touch: touch,
      clear: function () { clear('closed'); },
      onWindowClose: function () { clear('window_close'); }
    };
  }

  // --- F7: iPad inactiviteit (5 min -> Turven + sluit venster; 10 min -> Beheer dicht) ---

  function createIpadInactivityManager(opts) {
    var o = opts || {};
    var homeMs = typeof o.homeMs === 'number' ? o.homeMs : 300000;
    var adminMs = typeof o.adminMs === 'number' ? o.adminMs : 600000;
    var homeTimer = null;
    var adminTimer = null;
    var active = false;
    var adminOpen = false;

    function stopHome() {
      if (homeTimer) {
        clearTimeout(homeTimer);
        homeTimer = null;
      }
    }

    function stopAdmin() {
      if (adminTimer) {
        clearTimeout(adminTimer);
        adminTimer = null;
      }
    }

    function schedule() {
      stopHome();
      stopAdmin();
      if (!active) return;
      homeTimer = setTimeout(function () {
        if (typeof o.onHomeReset === 'function') o.onHomeReset();
      }, homeMs);
      if (homeTimer && typeof homeTimer.unref === 'function') homeTimer.unref();

      if (adminOpen) {
        adminTimer = setTimeout(function () {
          adminOpen = false;
          if (typeof o.onAdminExpire === 'function') o.onAdminExpire();
        }, adminMs);
        if (adminTimer && typeof adminTimer.unref === 'function') adminTimer.unref();
      }
    }

    return {
      // Elke hertekening roept start() aan: alleen de eerste keer telt, anders loopt de 5 minuten nooit af
      start: function () { if (active) return; active = true; schedule(); },
      stop: function () { active = false; stopHome(); stopAdmin(); },
      setAdminOpen: function (isOpen) { adminOpen = !!isOpen; schedule(); },
      touch: function () { if (active) schedule(); },
      triggerHomeNow: function () { stopHome(); if (typeof o.onHomeReset === 'function') o.onHomeReset(); },
      triggerAdminNow: function () { stopAdmin(); adminOpen = false; if (typeof o.onAdminExpire === 'function') o.onAdminExpire(); }
    };
  }

  // --- F8: iPad automatisch donker 20:00–08:00 (Europe/Amsterdam) ---

  function shouldIpadBeDark(dateObj) {
    var parts = getAmsterdamDateParts(dateObj);
    return parts.hour >= 20 || parts.hour < 8;
  }

  function msUntilNextIpadThemeBoundary(dateObj) {
    var d = dateObj instanceof Date ? dateObj : new Date(dateObj || Date.now());
    var parts = getAmsterdamDateParts(d);
    var currentSec = parts.hour * 3600 + parts.minute * 60 + parts.second;
    var sec20 = 20 * 3600;
    var sec08 = 8 * 3600;
    var deltaSec;
    if (currentSec < sec08) {
      deltaSec = sec08 - currentSec;
    } else if (currentSec < sec20) {
      deltaSec = sec20 - currentSec;
    } else {
      deltaSec = (24 * 3600 - currentSec) + sec08;
    }
    var ms = deltaSec * 1000 - d.getMilliseconds();
    return Math.max(1000, ms + 250);
  }

  // --- H2: Uitgestelde verwijder-/actiewachtrij (6s undo, flush bij sluiten, rollback bij fout) ---

  function createDeferredActionQueue(opts) {
    var o = opts || {};
    var defaultDelayMs = typeof o.delayMs === 'number' ? o.delayMs : 6000;
    var pending = {};
    var counter = 0;

    function execute(id) {
      var entry = pending[id];
      if (!entry || entry.started) return Promise.resolve();
      entry.started = true;
      if (entry.timer) {
        clearTimeout(entry.timer);
        entry.timer = null;
      }
      delete pending[id];
      if (typeof o.onStart === 'function') o.onStart(entry);
      return Promise.resolve()
        .then(function () { return entry.commit(); })
        .catch(function (err) {
          if (typeof entry.rollback === 'function') entry.rollback(err);
          if (typeof o.onError === 'function') o.onError(err, entry);
        });
    }

    function schedule(entry) {
      var id = entry.id || ('def-' + (++counter));
      var delayMs = typeof entry.delayMs === 'number' ? entry.delayMs : defaultDelayMs;
      var rec = {
        id: id,
        commit: entry.commit,
        undo: entry.undo,
        rollback: entry.rollback,
        started: false,
        timer: null
      };
      rec.timer = setTimeout(function () { execute(id); }, delayMs);
      if (rec.timer && typeof rec.timer.unref === 'function') rec.timer.unref();
      pending[id] = rec;
      return id;
    }

    function cancel(id) {
      var entry = pending[id];
      if (!entry || entry.started) return false;
      if (entry.timer) {
        clearTimeout(entry.timer);
        entry.timer = null;
      }
      delete pending[id];
      if (typeof entry.undo === 'function') entry.undo();
      return true;
    }

    function flushAll() {
      var ids = Object.keys(pending);
      return Promise.all(ids.map(function (id) { return execute(id); }));
    }

    function pendingCount() {
      return Object.keys(pending).length;
    }

    return {
      schedule: schedule,
      cancel: cancel,
      flushAll: flushAll,
      pendingCount: pendingCount
    };
  }

  return {
    SEEN_POPUPS_KEY: SEEN_POPUPS_KEY,
    getAmsterdamDateParts: getAmsterdamDateParts,
    popupKey: popupKey,
    readSeenPopupIds: readSeenPopupIds,
    markPopupSeen: markPopupSeen,
    getStartupPopupQueue: getStartupPopupQueue,
    canDeleteBakTijdR06: canDeleteBakTijdR06,
    canUndoIngezetAnytimer: canUndoIngezetAnytimer,
    getLaatstIngezetAnytimers: getLaatstIngezetAnytimers,
    canRequestRuilAanpassing: canRequestRuilAanpassing,
    validateRuilAanpassingItems: validateRuilAanpassingItems,
    createIpadIdentityManager: createIpadIdentityManager,
    createIpadInactivityManager: createIpadInactivityManager,
    shouldIpadBeDark: shouldIpadBeDark,
    msUntilNextIpadThemeBoundary: msUntilNextIpadThemeBoundary,
    createDeferredActionQueue: createDeferredActionQueue
  };
});
