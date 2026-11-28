/* ============================================================================
   Huize Simba — Gedeelde rooster-rekenregel (client + server + tests)
   - Taakweek loopt van zaterdag t/m vrijdag; de taakdag is maandag.
   - Alle datumberekeningen op pure YYYY-MM-DD (UTC-middernacht) zodat zomer-/
     wintertijd, jaarwisselingen en ISO-week 53 nooit verschuiven.
   ============================================================================ */

(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.SD = root.SD || {};
    root.SD.roosterEngine = factory();
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var MS_PER_DAY = 86400000;
  var TIMEZONE = 'Europe/Amsterdam';

  var DUTCH_MONTHS_SHORT = [
    'jan', 'feb', 'mrt', 'apr', 'mei', 'jun',
    'jul', 'aug', 'sep', 'okt', 'nov', 'dec'
  ];

  function pad2(n) {
    return (n < 10 ? '0' : '') + n;
  }

  function parseDateUTC(dateStr) {
    var parts = String(dateStr).split('-');
    var y = parseInt(parts[0], 10);
    var m = parseInt(parts[1], 10);
    var d = parseInt(parts[2], 10);
    return Date.UTC(y, m - 1, d);
  }

  function formatDateUTC(utcMs) {
    var d = new Date(utcMs);
    return d.getUTCFullYear() + '-' + pad2(d.getUTCMonth() + 1) + '-' + pad2(d.getUTCDate());
  }

  function addDays(dateStr, days) {
    return formatDateUTC(parseDateUTC(dateStr) + days * MS_PER_DAY);
  }

  function getWeekdayUTC(dateStr) {
    // 0 = zondag, 1 = maandag, ..., 6 = zaterdag
    return new Date(parseDateUTC(dateStr)).getUTCDay();
  }

  function getAmsterdamDateParts(dateObj) {
    var d = dateObj instanceof Date ? dateObj : (dateObj ? new Date(dateObj) : new Date());
    var fmt = new Intl.DateTimeFormat('en-GB', {
      timeZone: TIMEZONE,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false
    });
    var parts = fmt.formatToParts(d);
    var map = {};
    for (var i = 0; i < parts.length; i++) {
      map[parts[i].type] = parts[i].value;
    }
    var dateStr = map.year + '-' + map.month + '-' + map.day;
    var hour = parseInt(map.hour === '24' ? '0' : map.hour, 10);
    var minute = parseInt(map.minute, 10);
    return {
      dateStr: dateStr,
      year: parseInt(map.year, 10),
      month: parseInt(map.month, 10),
      day: parseInt(map.day, 10),
      weekday: getWeekdayUTC(dateStr),
      hour: hour,
      minute: minute
    };
  }

  // Berekent de maandag (YYYY-MM-DD) van de taakweek (zaterdag t/m vrijdag)
  function getTaskWeekMonday(dateInput) {
    var dateStr;
    if (typeof dateInput === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(dateInput)) {
      dateStr = dateInput;
    } else {
      dateStr = getAmsterdamDateParts(dateInput).dateStr;
    }
    var wd = getWeekdayUTC(dateStr);
    // za(6) -> +2, zo(0) -> +1, ma(1) -> 0, di(2) -> -1, wo(3) -> -2, do(4) -> -3, vr(5) -> -4
    var offsetMap = { 6: 2, 0: 1, 1: 0, 2: -1, 3: -2, 4: -3, 5: -4 };
    return addDays(dateStr, offsetMap[wd]);
  }

  // Afvinken mag vanaf zondag (1 dag voor de taak-maandag)
  function canCheckOffOnDate(dateInput, weekMondayStr) {
    var dateStr = typeof dateInput === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(dateInput)
      ? dateInput
      : getAmsterdamDateParts(dateInput).dateStr;
    var sundayStr = addDays(weekMondayStr, -1);
    return dateStr >= sundayStr;
  }

  function getWeekIndex(startMondayStr, targetMondayStr) {
    var diffDays = Math.round((parseDateUTC(targetMondayStr) - parseDateUTC(startMondayStr)) / MS_PER_DAY);
    return Math.round(diffDays / 7);
  }

  function formatShortDutchDate(dateStr) {
    var parts = String(dateStr).split('-');
    var d = parseInt(parts[2], 10);
    var m = parseInt(parts[1], 10);
    return d + ' ' + (DUTCH_MONTHS_SHORT[m - 1] || '');
  }

  function formatWeekRange(weekMondayStr) {
    var sat = addDays(weekMondayStr, -2);
    var fri = addDays(weekMondayStr, 4);
    return formatShortDutchDate(sat) + ' t/m ' + formatShortDutchDate(fri);
  }

  // ISO-weeknummer voor weergave
  function getISOWeekNumber(dateStr) {
    var ms = parseDateUTC(dateStr);
    var d = new Date(ms);
    var dayNum = d.getUTCDay() || 7;
    d.setUTCDate(d.getUTCDate() + 4 - dayNum);
    var yearStart = Date.UTC(d.getUTCFullYear(), 0, 1);
    return Math.ceil((((d.getTime() - yearStart) / MS_PER_DAY) + 1) / 7);
  }

  function mod(n, m) {
    return ((n % m) + m) % m;
  }

  function swapInArray(arr, idA, idB) {
    var idxA = arr.indexOf(idA);
    var idxB = arr.indexOf(idB);
    if (idxA === -1 || idxB === -1 || idxA === idxB) return false;
    var tmp = arr[idxA];
    arr[idxA] = arr[idxB];
    arr[idxB] = tmp;
    return true;
  }

  /**
   * Berekent alle toewijzingen voor één specifieke taakweek (`weekMonday`).
   * @param {Object} params
   * @param {string} params.startMonday - YYYY-MM-DD (bijv. '2026-11-16')
   * @param {string[]} params.orderIds - huisgenoot-ID's (of namen) in startvolgorde (lengte N)
   * @param {Object[]} params.taken - lijst van N rijen gesorteerd op volgorde
   * @param {Object[]} [params.vasteRuilen] - [{ huisgenoot_a_id, huisgenoot_b_id, vanaf_week, actief }]
   * @param {Object[]} [params.weekRuilen] - [{ id, week_maandag, huisgenoot_a_id, huisgenoot_b_id, ongedaan_op, created_at }]
   * @param {string} params.weekMonday - YYYY-MM-DD
   */
  function computeWeekAssignments(params) {
    var startMonday = params.startMonday;
    var orderIds = params.orderIds || [];
    var taken = (params.taken || []).slice().sort(function (a, b) {
      return (a.volgorde || 0) - (b.volgorde || 0);
    });
    var vasteRuilen = params.vasteRuilen || [];
    var weekRuilen = params.weekRuilen || [];
    var weekMonday = params.weekMonday;

    var n = Math.min(orderIds.length, taken.length);
    if (n === 0) {
      return {
        weekMonday: weekMonday,
        weekIndex: 0,
        assignments: [],
        byPerson: {},
        checkerId: null,
        vuilnisId: null,
        activeWeekSwaps: []
      };
    }

    var w = getWeekIndex(startMonday, weekMonday);

    // 1. Zuivere diagonaal: rij r krijgt huisgenoot op index ((r - w) mod N)
    var assignedIds = [];
    var baseIds = [];
    for (var r = 0; r < n; r++) {
      var personIdx = mod(r - w, n);
      assignedIds.push(orderIds[personIdx]);
      baseIds.push(orderIds[personIdx]);
    }

    // 2. Vaste ruilen toepassen (indien actief en weekMonday >= vanaf_week)
    var appliedVaste = [];
    for (var v = 0; v < vasteRuilen.length; v++) {
      var vr = vasteRuilen[v];
      if (!vr || vr.actief === false) continue;
      if (vr.vanaf_week && weekMonday < vr.vanaf_week) continue;
      if (swapInArray(assignedIds, vr.huisgenoot_a_id, vr.huisgenoot_b_id)) {
        appliedVaste.push(vr);
      }
    }

    // 3. Losse ruilen voor deze ene week toepassen (chronologisch op created_at)
    var matchingSwaps = weekRuilen
      .filter(function (wr) {
        return wr && !wr.ongedaan_op && wr.week_maandag === weekMonday;
      })
      .sort(function (a, b) {
        return String(a.created_at || '').localeCompare(String(b.created_at || ''));
      });

    var activeWeekSwaps = [];
    for (var s = 0; s < matchingSwaps.length; s++) {
      var wr = matchingSwaps[s];
      if (swapInArray(assignedIds, wr.huisgenoot_a_id, wr.huisgenoot_b_id)) {
        activeWeekSwaps.push(wr);
      }
    }

    // 4. Resultaat opbouwen
    var assignments = [];
    var byPerson = {};
    var checkerId = null;
    var vuilnisId = null;

    for (var i = 0; i < n; i++) {
      var taak = taken[i];
      var personId = assignedIds[i];
      var item = {
        rowIndex: i,
        taak: taak,
        huisgenoot_id: personId,
        basis_huisgenoot_id: baseIds[i],
        is_geruild: personId !== baseIds[i]
      };
      assignments.push(item);
      byPerson[personId] = item;
      if (taak.is_checker) checkerId = personId;
      if (taak.is_vuilnis) vuilnisId = personId;
    }

    return {
      weekMonday: weekMonday,
      weekIndex: w,
      isoWeek: getISOWeekNumber(weekMonday),
      assignments: assignments,
      byPerson: byPerson,
      checkerId: checkerId,
      vuilnisId: vuilnisId,
      appliedVasteRuilen: appliedVaste,
      activeWeekSwaps: activeWeekSwaps
    };
  }

  return {
    parseDateUTC: parseDateUTC,
    formatDateUTC: formatDateUTC,
    addDays: addDays,
    getWeekdayUTC: getWeekdayUTC,
    getAmsterdamDateParts: getAmsterdamDateParts,
    getTaskWeekMonday: getTaskWeekMonday,
    canCheckOffOnDate: canCheckOffOnDate,
    getWeekIndex: getWeekIndex,
    getISOWeekNumber: getISOWeekNumber,
    formatShortDutchDate: formatShortDutchDate,
    formatWeekRange: formatWeekRange,
    computeWeekAssignments: computeWeekAssignments
  };
});
