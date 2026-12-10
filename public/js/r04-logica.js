/* ============================================================================
   Huize Simba — Pure logica voor ronde 04 (browser én Node tests)
   - Verjaardagen (C1–C5, incl. 29 februari)
   - Samen eten polls (D1–D6)
   - Woonkamer reserveringen (E1–E5, incl. na middernacht & overlap)
   - Boodschappenlijst (F1–F5, incl. 24-uursregel)
   - Startup pop-up volgorde (telefoon)
   ============================================================================ */

(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    var r01 = require('./activiteit-kosten');
    module.exports = factory(r01);
  } else {
    root.SD = root.SD || {};
    root.SD.r04Logica = factory(root.SD.r01Logic || null);
  }
})(typeof self !== 'undefined' ? self : this, function (r01Logic) {
  'use strict';

  var DUTCH_MONTHS = [
    'januari', 'februari', 'maart', 'april', 'mei', 'juni',
    'juli', 'augustus', 'september', 'oktober', 'november', 'december'
  ];

  var DAYS_IN_MONTH = [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

  function pad2(n) {
    return (n < 10 ? '0' : '') + n;
  }

  function getAmsterdamParts(dateObj) {
    if (r01Logic && r01Logic.getAmsterdamParts) {
      return r01Logic.getAmsterdamParts(dateObj);
    }
    var d = dateObj instanceof Date ? dateObj : new Date(dateObj || Date.now());
    var y = d.getFullYear();
    var m = d.getMonth() + 1;
    var day = d.getDate();
    return {
      year: y,
      month: m,
      day: day,
      hour: d.getHours(),
      minute: d.getMinutes(),
      dateStr: y + '-' + pad2(m) + '-' + pad2(day)
    };
  }

  function addDaysStr(dateStr, days) {
    if (r01Logic && r01Logic.addDaysStr) {
      return r01Logic.addDaysStr(dateStr, days);
    }
    var p = String(dateStr).split('-');
    var dt = new Date(Date.UTC(parseInt(p[0], 10), parseInt(p[1], 10) - 1, parseInt(p[2], 10) + days));
    return dt.getUTCFullYear() + '-' + pad2(dt.getUTCMonth() + 1) + '-' + pad2(dt.getUTCDate());
  }

  // --- C. Verjaardagen ---

  function isLeapYear(year) {
    var y = parseInt(year, 10);
    if (isNaN(y)) return false;
    return (y % 4 === 0 && y % 100 !== 0) || (y % 400 === 0);
  }

  function isValidBirthday(dag, maand) {
    if (dag === null || dag === undefined || dag === '' || maand === null || maand === undefined || maand === '') {
      return { ok: false, error: 'Vul zowel een dag als een maand in.' };
    }
    var d = Number(dag);
    var m = Number(maand);
    if (!Number.isInteger(m) || m < 1 || m > 12) {
      return { ok: false, error: 'Kies een geldige maand (1 tot en met 12).' };
    }
    var maxDag = DAYS_IN_MONTH[m - 1];
    if (!Number.isInteger(d) || d < 1 || d > maxDag) {
      return {
        ok: false,
        error: 'Ongeldige datum: ' + d + ' ' + DUTCH_MONTHS[m - 1] + ' bestaat niet (maximaal ' + maxDag + ' dagen).'
      };
    }
    return { ok: true, dag: d, maand: m };
  }

  // C3: 29 februari verschijnt in een jaar zonder schrikkeldag op 28 februari
  function getBirthdayDateInYear(dag, maand, year) {
    var check = isValidBirthday(dag, maand);
    if (!check.ok) return null;
    var y = parseInt(year, 10);
    if (isNaN(y)) return null;
    var effectiveDay = check.dag;
    if (check.maand === 2 && check.dag === 29 && !isLeapYear(y)) {
      effectiveDay = 28;
    }
    return y + '-' + pad2(check.maand) + '-' + pad2(effectiveDay);
  }

  function formatBirthdayDutch(dag, maand) {
    var check = isValidBirthday(dag, maand);
    if (!check.ok) return '';
    return check.dag + ' ' + DUTCH_MONTHS[check.maand - 1];
  }

  function getBirthdaysOnDate(huisgenoten, dateStr) {
    if (!Array.isArray(huisgenoten) || !dateStr) return [];
    var year = parseInt(String(dateStr).slice(0, 4), 10);
    if (isNaN(year)) return [];
    return huisgenoten.filter(function (h) {
      if (!h || h.actief === false) return false;
      if (h.verjaardag_dag == null || h.verjaardag_maand == null) return false;
      return getBirthdayDateInYear(h.verjaardag_dag, h.verjaardag_maand, year) === dateStr;
    });
  }

  function getBirthdaysInRange(huisgenoten, startDateStr, endDateStr) {
    if (!Array.isArray(huisgenoten) || !startDateStr || !endDateStr) return [];
    var startYear = parseInt(String(startDateStr).slice(0, 4), 10);
    var endYear = parseInt(String(endDateStr).slice(0, 4), 10);
    if (isNaN(startYear) || isNaN(endYear) || endYear < startYear) return [];

    var out = [];
    for (var y = startYear; y <= endYear; y++) {
      for (var i = 0; i < huisgenoten.length; i++) {
        var h = huisgenoten[i];
        if (!h || h.actief === false) continue;
        if (h.verjaardag_dag == null || h.verjaardag_maand == null) continue;
        var datum = getBirthdayDateInYear(h.verjaardag_dag, h.verjaardag_maand, y);
        if (datum && datum >= startDateStr && datum <= endDateStr) {
          out.push({ datum: datum, huisgenoot: h });
        }
      }
    }
    out.sort(function (a, b) {
      if (a.datum !== b.datum) return a.datum < b.datum ? -1 : 1;
      return String(a.huisgenoot.naam || '').localeCompare(String(b.huisgenoot.naam || ''), 'nl');
    });
    return out;
  }

  // --- D. Samen eten (poll) ---

  function validateEetpoll(datum, wat, todayStr) {
    var d = String(datum || '').trim();
    var refToday = todayStr || getAmsterdamParts().dateStr;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) {
      return { ok: false, error: 'Kies een geldige datum.' };
    }
    if (d < refToday) {
      return { ok: false, error: 'Datum mag niet in het verleden liggen.' };
    }
    var cleanWat = String(wat || '').trim();
    if (cleanWat.length > 80) {
      return { ok: false, error: 'Wat er gegeten wordt mag maximaal 80 tekens zijn.' };
    }
    return {
      ok: true,
      datum: d,
      wat: cleanWat.length > 0 ? cleanWat : null
    };
  }

  function isEetpollActive(poll, todayStr) {
    if (!poll || !poll.datum) return false;
    var refToday = todayStr || getAmsterdamParts().dateStr;
    return poll.datum >= refToday;
  }

  function getOpenEetpollsForUser(polls, myId, todayStr) {
    if (!Array.isArray(polls) || !myId) return [];
    var refToday = todayStr || getAmsterdamParts().dateStr;
    return polls
      .filter(function (p) {
        if (!isEetpollActive(p, refToday)) return false;
        var antw = Array.isArray(p.antwoorden) ? p.antwoorden : [];
        return !antw.some(function (a) { return a && a.huisgenoot_id === myId; });
      })
      .sort(function (a, b) {
        if (a.datum !== b.datum) return a.datum < b.datum ? -1 : 1;
        return String(a.created_at || '').localeCompare(String(b.created_at || ''));
      });
  }

  function summarizeEetpoll(poll, huisgenoten, myId) {
    var active = (Array.isArray(huisgenoten) ? huisgenoten : []).filter(function (h) {
      return h && h.actief !== false;
    });
    var ansMap = {};
    var antw = (poll && Array.isArray(poll.antwoorden)) ? poll.antwoorden : [];
    for (var i = 0; i < antw.length; i++) {
      if (antw[i] && antw[i].huisgenoot_id) {
        ansMap[antw[i].huisgenoot_id] = antw[i].status;
      }
    }

    var ja = [];
    var misschien = [];
    var nee = [];
    var open = [];
    for (var j = 0; j < active.length; j++) {
      var h = active[j];
      var st = ansMap[h.id];
      if (st === 'ja') ja.push(h);
      else if (st === 'misschien') misschien.push(h);
      else if (st === 'nee') nee.push(h);
      else open.push(h);
    }

    return {
      ja: ja,
      misschien: misschien,
      nee: nee,
      open: open,
      eatingCount: ja.length,
      myStatus: myId ? (ansMap[myId] || null) : null
    };
  }

  function canManageEetpoll(poll, auth, mode) {
    if (!poll || mode === 'ipad') return false;
    if (auth && auth.isAdmin) return true;
    return !!(auth && auth.huisgenootId && poll.maker_id === auth.huisgenootId);
  }

  // --- E. Woonkamer reserveren ---

  function parseTimeToMinutes(hhmm) {
    var m = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(String(hhmm || '').trim());
    if (!m) return null;
    return parseInt(m[1], 10) * 60 + parseInt(m[2], 10);
  }

  function resolveNextDay(startTijd, eindTijd, explicitNextDay) {
    if (typeof explicitNextDay === 'boolean') return explicitNextDay;
    var s = parseTimeToMinutes(startTijd);
    var e = parseTimeToMinutes(eindTijd);
    if (s === null || e === null) return false;
    return e < s && e <= 360;
  }

  function validateWoonkamerReservering(input, nowDate) {
    var data = input || {};
    var datum = String(data.datum || '').trim();
    var startTijd = String(data.start_tijd || '').trim();
    var eindTijd = String(data.eind_tijd || '').trim();
    var omschrijving = String(data.omschrijving || '').trim();

    if (!/^\d{4}-\d{2}-\d{2}$/.test(datum)) {
      return { ok: false, error: 'Vul een geldige datum in.' };
    }
    var startMin = parseTimeToMinutes(startTijd);
    if (startMin === null) {
      return { ok: false, error: 'Vul een geldige begintijd in (UU:MM).' };
    }
    var eindMin = parseTimeToMinutes(eindTijd);
    if (eindMin === null) {
      return { ok: false, error: 'Vul een geldige eindtijd in (UU:MM).' };
    }
    if (!omschrijving) {
      return { ok: false, error: 'Vul een omschrijving in.' };
    }
    if (omschrijving.length > 200) {
      return { ok: false, error: 'Omschrijving mag maximaal 200 tekens zijn.' };
    }

    var nextDay = resolveNextDay(startTijd, eindTijd, data.eind_volgende_dag);

    if (startMin === eindMin) {
      return { ok: false, error: 'Eindtijd moet na de begintijd liggen.' };
    }
    if (eindMin < startMin && !nextDay) {
      return {
        ok: false,
        error: 'Eindtijd ligt voor de begintijd op dezelfde dag. Vink "Na middernacht" aan als het doorloopt naar de volgende dag.'
      };
    }

    var duurMin = nextDay ? (1440 - startMin + eindMin) : (eindMin - startMin);
    if (duurMin <= 0 || duurMin > 1440) {
      return { ok: false, error: 'Een reservering duurt maximaal 24 uur.' };
    }

    var now = getAmsterdamParts(nowDate);
    var nowMin = now.hour * 60 + now.minute;
    if (datum < now.dateStr || (datum === now.dateStr && startMin < nowMin)) {
      return { ok: false, error: 'Een reservering in het verleden is niet mogelijk.' };
    }

    return {
      ok: true,
      datum: datum,
      start_tijd: startTijd,
      eind_tijd: eindTijd,
      eind_volgende_dag: nextDay,
      omschrijving: omschrijving,
      duur_minuten: duurMin
    };
  }

  function dateToEpochMinutes(dateStr, minutesOfDay) {
    var p = String(dateStr).split('-');
    var ms = Date.UTC(parseInt(p[0], 10), parseInt(p[1], 10) - 1, parseInt(p[2], 10));
    return Math.floor(ms / 60000) + minutesOfDay;
  }

  function getReserveringWindow(res) {
    if (!res || !res.datum) return null;
    var sMin = parseTimeToMinutes(res.start_tijd);
    var eMin = parseTimeToMinutes(res.eind_tijd);
    if (sMin === null || eMin === null) return null;
    var nextDay = resolveNextDay(res.start_tijd, res.eind_tijd, res.eind_volgende_dag);
    var startAbs = dateToEpochMinutes(res.datum, sMin);
    var endAbs = dateToEpochMinutes(res.datum, eMin) + (nextDay ? 1440 : 0);
    return {
      startAbs: startAbs,
      endAbs: endAbs,
      eind_volgende_dag: nextDay
    };
  }

  function findOverlappingReserveringen(existingList, candidate, excludeId) {
    var candWin = getReserveringWindow(candidate);
    if (!candWin || !Array.isArray(existingList)) return [];
    return existingList.filter(function (item) {
      if (!item) return false;
      if (excludeId && item.id === excludeId) return false;
      var w = getReserveringWindow(item);
      if (!w) return false;
      return candWin.startAbs < w.endAbs && w.startAbs < candWin.endAbs;
    });
  }

  function formatReserveringTimeRange(res) {
    if (!res) return '';
    var nextDay = resolveNextDay(res.start_tijd, res.eind_tijd, res.eind_volgende_dag);
    return String(res.start_tijd || '') + ' – ' + String(res.eind_tijd || '') + (nextDay ? ' (+1 dag)' : '');
  }

  function canManageReservering(res, auth, mode) {
    if (!res || mode === 'ipad') return false;
    if (auth && auth.isAdmin) return true;
    return !!(auth && auth.huisgenootId && res.maker_id === auth.huisgenootId);
  }

  // --- F. Boodschappenlijst ---

  function validateBoodschap(product, aantal) {
    var clean = String(product || '').trim();
    if (!clean) {
      return { ok: false, error: 'Vul een product in.' };
    }
    if (clean.length > 60) {
      return { ok: false, error: 'Productnaam mag maximaal 60 tekens zijn.' };
    }
    var parsedAantal = null;
    if (aantal !== null && aantal !== undefined && String(aantal).trim() !== '') {
      var n = Number(aantal);
      if (!Number.isInteger(n) || n < 1 || n > 99) {
        return { ok: false, error: 'Aantal stuks moet tussen 1 en 99 liggen.' };
      }
      parsedAantal = n;
    }
    return {
      ok: true,
      product: clean,
      aantal: parsedAantal
    };
  }

  function isWithin24Hours(gekochtOp, nowDate) {
    if (!gekochtOp) return false;
    var t = new Date(gekochtOp).getTime();
    if (isNaN(t)) return false;
    var nowMs = (nowDate instanceof Date ? nowDate : new Date(nowDate || Date.now())).getTime();
    var diff = nowMs - t;
    return diff <= 24 * 60 * 60 * 1000;
  }

  function getVisibleBoodschappen(items, nowDate) {
    if (!Array.isArray(items)) return [];
    var nowObj = nowDate instanceof Date ? nowDate : new Date(nowDate || Date.now());
    return items
      .filter(function (it) {
        if (!it) return false;
        if (!it.gekocht_op) return true;
        return isWithin24Hours(it.gekocht_op, nowObj);
      })
      .sort(function (a, b) {
        var aBought = !!a.gekocht_op;
        var bBought = !!b.gekocht_op;
        if (aBought !== bBought) return aBought ? 1 : -1;
        if (aBought) {
          return String(b.gekocht_op || '').localeCompare(String(a.gekocht_op || ''));
        }
        return String(b.created_at || '').localeCompare(String(a.created_at || ''));
      });
  }

  function countOpenBoodschappen(items) {
    if (!Array.isArray(items)) return 0;
    var c = 0;
    for (var i = 0; i < items.length; i++) {
      if (items[i] && !items[i].gekocht_op) c++;
    }
    return c;
  }

  function canEditBoodschap(item, auth, mode) {
    if (!item || mode === 'ipad') return false;
    if (auth && auth.isAdmin) return true;
    return !!(auth && auth.huisgenootId && item.toegevoegd_door_id === auth.huisgenootId);
  }

  function canDeleteBoodschap(item, auth, mode) {
    return canEditBoodschap(item, auth, mode);
  }

  // --- Startup pop-up wachtrij (mobiel) ---

  function getNextStartupPopup(opts) {
    var o = opts || {};
    if (o.mode !== 'mobiel' || !o.myId) return null;

    var huisgenoten = Array.isArray(o.huisgenoten) ? o.huisgenoten : [];
    var me = null;
    for (var i = 0; i < huisgenoten.length; i++) {
      if (huisgenoten[i] && huisgenoten[i].id === o.myId) {
        me = huisgenoten[i];
        break;
      }
    }

    if (me && (me.verjaardag_dag == null || me.verjaardag_maand == null)) {
      return { type: 'verjaardag', huisgenoot: me };
    }

    var dismissed = o.dismissedPollIds || {};
    var openPolls = getOpenEetpollsForUser(o.eetpolls || [], o.myId, o.todayStr).filter(function (p) {
      return !dismissed[p.id];
    });
    if (openPolls.length > 0) {
      return { type: 'eetpoll', poll: openPolls[0], remainingCount: openPolls.length };
    }

    return null;
  }

  return {
    DUTCH_MONTHS: DUTCH_MONTHS,
    DAYS_IN_MONTH: DAYS_IN_MONTH,
    isLeapYear: isLeapYear,
    isValidBirthday: isValidBirthday,
    getBirthdayDateInYear: getBirthdayDateInYear,
    formatBirthdayDutch: formatBirthdayDutch,
    getBirthdaysOnDate: getBirthdaysOnDate,
    getBirthdaysInRange: getBirthdaysInRange,
    validateEetpoll: validateEetpoll,
    isEetpollActive: isEetpollActive,
    getOpenEetpollsForUser: getOpenEetpollsForUser,
    summarizeEetpoll: summarizeEetpoll,
    canManageEetpoll: canManageEetpoll,
    parseTimeToMinutes: parseTimeToMinutes,
    resolveNextDay: resolveNextDay,
    validateWoonkamerReservering: validateWoonkamerReservering,
    getReserveringWindow: getReserveringWindow,
    findOverlappingReserveringen: findOverlappingReserveringen,
    formatReserveringTimeRange: formatReserveringTimeRange,
    canManageReservering: canManageReservering,
    validateBoodschap: validateBoodschap,
    isWithin24Hours: isWithin24Hours,
    getVisibleBoodschappen: getVisibleBoodschappen,
    countOpenBoodschappen: countOpenBoodschappen,
    canEditBoodschap: canEditBoodschap,
    canDeleteBoodschap: canDeleteBoodschap,
    getNextStartupPopup: getNextStartupPopup
  };
});
