/* ============================================================================
   Huize Simba — Gedeelde pure logica voor ronde 01 (browser én Node tests)
   - 05:00-venster voor huisactiviteit-turven (Europe/Amsterdam)
   - Pop-up-filter voor openstaande aanwezigheidsvragen
   - Beste datumoptie voor datumprikker
   - Eerlijke kostenverdeling in centen (som klopt altijd op de cent)
   ============================================================================ */

(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.SD = root.SD || {};
    root.SD.r01Logic = factory();
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  function getAmsterdamParts(dateObj) {
    var d = dateObj instanceof Date ? dateObj : new Date(dateObj || Date.now());
    var fmt = new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Europe/Amsterdam',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false
    });
    var parts = fmt.formatToParts(d);
    function get(type) {
      var found = parts.find(function (p) { return p.type === type; });
      return found ? found.value : '00';
    }
    var year = parseInt(get('year'), 10);
    var month = parseInt(get('month'), 10);
    var day = parseInt(get('day'), 10);
    var hour = parseInt(get('hour'), 10);
    if (hour === 24) hour = 0;
    var minute = parseInt(get('minute'), 10);
    var dateStr = String(year) + '-' + String(month).padStart(2, '0') + '-' + String(day).padStart(2, '0');
    return { year: year, month: month, day: day, hour: hour, minute: minute, dateStr: dateStr };
  }

  function addDaysStr(dateStr, days) {
    var p = String(dateStr).split('-');
    var dt = new Date(Date.UTC(parseInt(p[0], 10), parseInt(p[1], 10) - 1, parseInt(p[2], 10) + days));
    return dt.getUTCFullYear() + '-' +
      String(dt.getUTCMonth() + 1).padStart(2, '0') + '-' +
      String(dt.getUTCDate()).padStart(2, '0');
  }

  // Eis F2: kiesbaar als datum == vandaag, of datum == gisteren zolang het vóór 05:00 Amsterdam is
  function isActivityEligibleForTurf(activiteit, nowDate) {
    if (!activiteit || !activiteit.datum) return false;
    var now = getAmsterdamParts(nowDate);
    if (activiteit.datum === now.dateStr) return true;
    var yesterdayStr = addDaysStr(now.dateStr, -1);
    if (activiteit.datum === yesterdayStr && now.hour < 5) return true;
    return false;
  }

  function getEligibleActivitiesForTurf(activiteiten, nowDate) {
    if (!Array.isArray(activiteiten)) return [];
    return activiteiten
      .filter(function (a) { return isActivityEligibleForTurf(a, nowDate); })
      .sort(function (a, b) {
        if (a.datum !== b.datum) return a.datum < b.datum ? -1 : 1;
        return String(a.start_tijd || '').localeCompare(String(b.start_tijd || ''));
      });
  }

  // Controleer of een activiteit al begonnen/voorbij is (Europe/Amsterdam)
  function isActivityStarted(activiteit, nowDate) {
    if (!activiteit || !activiteit.datum) return true;
    var now = getAmsterdamParts(nowDate);
    if (activiteit.datum < now.dateStr) return true;
    if (activiteit.datum > now.dateStr) return false;
    if (!activiteit.hele_dag && activiteit.start_tijd) {
      var parts = String(activiteit.start_tijd).split(':');
      var sh = parseInt(parts[0], 10);
      var sm = parseInt(parts[1] || '0', 10);
      if (!isNaN(sh) && (now.hour > sh || (now.hour === sh && now.minute >= sm))) {
        return true;
      }
    }
    return false;
  }

  function isInvitedToActivity(activiteit, huisgenootId) {
    if (!activiteit || !huisgenootId) return false;
    var genodigden = Array.isArray(activiteit.genodigden) ? activiteit.genodigden : [];
    if (activiteit.voor_iedereen !== false && genodigden.length === 0) return true;
    if (genodigden.length === 0) return true;
    return genodigden.indexOf(huisgenootId) !== -1;
  }

  // Eis D1–D3: openstaande activiteiten voor mobiele pop-up (eerstvolgende bovenaan)
  function getOpenAttendanceActivities(activiteiten, myHuisgenootId, nowDate) {
    if (!myHuisgenootId || !Array.isArray(activiteiten)) return [];
    return activiteiten
      .filter(function (act) {
        if (!act || !act.id) return false;
        if (isActivityStarted(act, nowDate)) return false;
        if (!isInvitedToActivity(act, myHuisgenootId)) return false;
        var antwoorden = Array.isArray(act.aanwezigheid) ? act.aanwezigheid : [];
        var answered = antwoorden.some(function (a) { return a.huisgenoot_id === myHuisgenootId; });
        return !answered;
      })
      .sort(function (a, b) {
        if (a.datum !== b.datum) return a.datum < b.datum ? -1 : 1;
        return String(a.start_tijd || '').localeCompare(String(b.start_tijd || ''));
      });
  }

  // Eis E5: beste datumoptie in datumprikker (meeste Ja, bij gelijkstand meeste Misschien)
  function pickBestPrikkerOption(opties, antwoorden) {
    if (!Array.isArray(opties) || opties.length === 0) return null;
    var list = Array.isArray(antwoorden) ? antwoorden : [];
    var best = null;
    var bestJa = -1;
    var bestMisschien = -1;

    for (var i = 0; i < opties.length; i++) {
      var opt = opties[i];
      var ja = 0;
      var misschien = 0;
      var nee = 0;
      for (var j = 0; j < list.length; j++) {
        if (list[j].optie_id !== opt.id) continue;
        if (list[j].status === 'ja') ja++;
        else if (list[j].status === 'misschien') misschien++;
        else if (list[j].status === 'nee') nee++;
      }
      if (ja > bestJa || (ja === bestJa && misschien > bestMisschien)) {
        bestJa = ja;
        bestMisschien = misschien;
        best = { optie: opt, ja: ja, misschien: misschien, nee: nee };
      }
    }
    if (best && best.ja === 0 && best.misschien === 0) return null;
    return best;
  }

  // Eis F4: eerlijke kostenverdeling in centen.
  // participants: array van { id, naam, volgorde } (of strings/ids).
  // Als jaIds leeg is -> verdeel over alle genodigdenIds (fallback: alle actieve huisgenoten).
  function splitActivityCostCents(totalCents, participantIds) {
    var cents = Math.round(Number(totalCents) || 0);
    var ids = Array.isArray(participantIds) ? participantIds.filter(Boolean) : [];
    if (cents <= 0 || ids.length === 0) return [];
    var n = ids.length;
    var base = Math.floor(cents / n);
    var rest = cents % n;
    var result = [];
    for (var i = 0; i < n; i++) {
      result.push({
        huisgenoot_id: ids[i],
        centen: base + (i < rest ? 1 : 0)
      });
    }
    return result;
  }

  function resolveActivityParticipants(jaIds, genodigdenIds, allActiveIds) {
    var ja = Array.isArray(jaIds) ? jaIds.filter(Boolean) : [];
    if (ja.length > 0) return ja;
    var gen = Array.isArray(genodigdenIds) ? genodigdenIds.filter(Boolean) : [];
    if (gen.length > 0) return gen;
    return Array.isArray(allActiveIds) ? allActiveIds.filter(Boolean) : [];
  }

  // Ronde 07: de groep waarover het bier wordt verdeeld, met en zonder wie niet meedrinkt.
  // Zelfde regel als sd_r07_drinkers in de database.
  function getActivityDrinkers(act, allActiveIds) {
    var a = act || {};
    var erbij = (Array.isArray(a.aanwezigheid) ? a.aanwezigheid : [])
      .filter(function (x) { return x && x.status === 'ja'; })
      .map(function (x) { return x.huisgenoot_id; });
    var niet = Array.isArray(a.niet_drinkers) ? a.niet_drinkers : [];
    var volgorde = Array.isArray(allActiveIds) ? allActiveIds : [];
    var plek = function (id) { var i = volgorde.indexOf(id); return i === -1 ? volgorde.length : i; };
    var groep = resolveActivityParticipants(erbij, a.genodigden, volgorde).slice()
      .sort(function (x, y) { return plek(x) - plek(y); });
    return {
      niemandErbij: erbij.length === 0,
      groep: groep,
      drinkers: groep.filter(function (id) { return niet.indexOf(id) === -1; })
    };
  }

  function canEditOrDeleteActivity(act, ctx) {
    if (!act || !ctx) return false;
    var mode = ctx.mode || 'mobiel';
    var isAdmin = !!ctx.isAdmin;
    if (isAdmin) return true;
    if (mode === 'ipad') return false;
    var myId = ctx.huisgenootId || null;
    if (!myId || !act.gemaakt_door_id) return false;
    return act.gemaakt_door_id === myId;
  }

  function isValidEmailAddress(email) {
    var clean = String(email || '').trim();
    if (!clean) return true; // optioneel veld mag leeg blijven
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(clean);
  }

  return {
    getAmsterdamParts: getAmsterdamParts,
    addDaysStr: addDaysStr,
    isActivityEligibleForTurf: isActivityEligibleForTurf,
    getEligibleActivitiesForTurf: getEligibleActivitiesForTurf,
    isActivityStarted: isActivityStarted,
    isInvitedToActivity: isInvitedToActivity,
    getOpenAttendanceActivities: getOpenAttendanceActivities,
    pickBestPrikkerOption: pickBestPrikkerOption,
    splitActivityCostCents: splitActivityCostCents,
    resolveActivityParticipants: resolveActivityParticipants,
    getActivityDrinkers: getActivityDrinkers,
    canEditOrDeleteActivity: canEditOrDeleteActivity,
    isValidEmailAddress: isValidEmailAddress
  };
});
