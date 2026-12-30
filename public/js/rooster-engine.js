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

  // Ronde 08: dagregels per beurt ('enkel' | 'maandag' | 'vrijdag') in Amsterdamse tijd
  function canToggleBeurtOnDate(dateInput, weekMondayStr, beurt, opts) {
    var o = opts || {};
    if (o.isAdmin) return { ok: true, reason: '', tooEarly: false, tooLate: false };
    var dateStr = typeof dateInput === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(dateInput)
      ? dateInput
      : getAmsterdamDateParts(dateInput).dateStr;
    var b = beurt || 'enkel';
    var allowEarly = !!o.allowEarly;

    if (b === 'maandag') {
      if (!allowEarly && dateStr < addDays(weekMondayStr, -1)) {
        return { ok: false, reason: 'Kan vanaf zondag', tooEarly: true, tooLate: false };
      }
      if (dateStr > addDays(weekMondayStr, 4)) {
        return { ok: false, reason: 'Kan t/m vrijdag', tooEarly: false, tooLate: true };
      }
      return { ok: true, reason: '', tooEarly: false, tooLate: false };
    }
    if (b === 'vrijdag') {
      if (!allowEarly && dateStr < addDays(weekMondayStr, 3)) {
        return { ok: false, reason: 'Kan vanaf donderdag', tooEarly: true, tooLate: false };
      }
      if (dateStr > addDays(weekMondayStr, 6)) {
        return { ok: false, reason: 'Kan t/m zondag', tooEarly: false, tooLate: true };
      }
      return { ok: true, reason: '', tooEarly: false, tooLate: false };
    }
    // enkel: vanaf zondag zonder einddatum
    if (!allowEarly && dateStr < addDays(weekMondayStr, -1)) {
      return { ok: false, reason: 'Afvinken kan vanaf zondag', tooEarly: true, tooLate: false };
    }
    return { ok: true, reason: '', tooEarly: false, tooLate: false };
  }

  // Ronde 08 (B5): vrijdagbeurt van vorige week tonen op zaterdag en zondag, mits >= startweek
  function isPreviousWeekFridayVisible(dateInput, currentMondayStr, r08Startweek) {
    if (!currentMondayStr || !r08Startweek) return false;
    var dateStr = typeof dateInput === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(dateInput)
      ? dateInput
      : getAmsterdamDateParts(dateInput).dateStr;
    var wd = getWeekdayUTC(dateStr);
    if (wd !== 6 && wd !== 0) return false;
    var prevMonday = addDays(currentMondayStr, -7);
    return prevMonday >= r08Startweek;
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
    var overdrachten = params.overdrachten || [];
    var weekMonday = params.weekMonday;

    var n = Math.min(orderIds.length, taken.length);
    if (n === 0) {
      return {
        weekMonday: weekMonday,
        weekIndex: 0,
        assignments: [],
        byPerson: {},
        byPersonTasks: {},
        checkerId: null,
        vuilnisId: null,
        activeWeekSwaps: [],
        activeOverdrachten: []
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

    // 4. Goedgekeurde overdrachten (ronde 2: 12-weken ruilen / éénrichtingsoverdracht)
    var matchingOverdrachten = overdrachten
      .filter(function (ov) {
        return ov && !ov.ongedaan_op && ov.week_maandag === weekMonday;
      })
      .sort(function (a, b) {
        return String(a.created_at || '').localeCompare(String(b.created_at || ''));
      });

    var activeOverdrachten = [];
    var transferredRowFlags = {};
    for (var o = 0; o < matchingOverdrachten.length; o++) {
      var ov = matchingOverdrachten[o];
      for (var rowIdx = 0; rowIdx < n; rowIdx++) {
        var tk = taken[rowIdx];
        var sameTask = (ov.taak_id && tk.id && tk.id === ov.taak_id) ||
          (ov.taak_slug && tk.slug && tk.slug === ov.taak_slug);
        if (sameTask && assignedIds[rowIdx] === ov.van_huisgenoot_id) {
          assignedIds[rowIdx] = ov.naar_huisgenoot_id;
          transferredRowFlags[rowIdx] = true;
          activeOverdrachten.push(ov);
          break;
        }
      }
    }

    // 5. Resultaat opbouwen (ondersteunt 0, 1 of 2+ taken per persoon in dezelfde week)
    var assignments = [];
    var byPerson = {};
    var byPersonTasks = {};
    var checkerId = null;
    var vuilnisId = null;

    for (var pIdx = 0; pIdx < orderIds.length; pIdx++) {
      byPersonTasks[orderIds[pIdx]] = [];
    }

    for (var i = 0; i < n; i++) {
      var taak = taken[i];
      var personId = assignedIds[i];
      var item = {
        rowIndex: i,
        taak: taak,
        huisgenoot_id: personId,
        basis_huisgenoot_id: baseIds[i],
        is_geruild: personId !== baseIds[i] || !!transferredRowFlags[i],
        is_overdracht: !!transferredRowFlags[i]
      };
      assignments.push(item);

      if (!byPersonTasks[personId]) byPersonTasks[personId] = [];
      if (!taak.is_vrij) {
        byPersonTasks[personId].push(item);
      }

      // Compatibiliteit: byPerson geeft de eerste echte taak, of anders de VRIJ-rij
      if (!byPerson[personId] || (byPerson[personId].taak.is_vrij && !taak.is_vrij)) {
        byPerson[personId] = item;
      }

      if (taak.is_checker) checkerId = personId;
      if (taak.is_vuilnis) vuilnisId = personId;
    }

    // Als iemand door overdracht geen enkele echte taak meer heeft maar ook geen VRIJ-rij kreeg:
    var fallbackVrijTaak = null;
    for (var f = 0; f < taken.length; f++) {
      if (taken[f].is_vrij) { fallbackVrijTaak = taken[f]; break; }
    }
    for (var pidIdx = 0; pidIdx < orderIds.length; pidIdx++) {
      var pid = orderIds[pidIdx];
      if (!byPerson[pid] && fallbackVrijTaak) {
        byPerson[pid] = {
          rowIndex: -1,
          taak: fallbackVrijTaak,
          huisgenoot_id: pid,
          basis_huisgenoot_id: pid,
          is_geruild: true,
          is_overdracht: true
        };
      }
    }

    return {
      weekMonday: weekMonday,
      weekIndex: w,
      isoWeek: getISOWeekNumber(weekMonday),
      assignments: assignments,
      byPerson: byPerson,
      byPersonTasks: byPersonTasks,
      checkerId: checkerId,
      vuilnisId: vuilnisId,
      appliedVasteRuilen: appliedVaste,
      activeWeekSwaps: activeWeekSwaps,
      activeOverdrachten: activeOverdrachten
    };
  }

  // Berekent de uitvoerdatums voor een taak in een taakweek (1=ma ... 5=vr, 6=za, 7=zo)
  function getTaskDatesForWeek(weekMondayStr, uitvoerdagen) {
    var days = Array.isArray(uitvoerdagen) && uitvoerdagen.length ? uitvoerdagen : [1];
    var result = [];
    for (var i = 0; i < days.length; i++) {
      var d = parseInt(days[i], 10);
      if (isNaN(d) || d < 1 || d > 7) continue;
      // Taakweek is za(-2), zo(-1), ma(0), di(+1), wo(+2), do(+3), vr(+4)
      var offset = d <= 5 ? (d - 1) : (d === 6 ? -2 : -1);
      result.push({
        weekday: d,
        dateStr: addDays(weekMondayStr, offset)
      });
    }
    return result;
  }

  // Controleert of een voorgestelde ruil iemand 2 of meer taken in dezelfde week geeft (waarschuwing, geen blokkade)
  function findDoubleTaskWarnings(params, proposedItems) {
    var simulatedOverdrachten = (params.overdrachten || []).slice();
    var affectedWeeks = {};
    var involvedPeople = {};
    for (var i = 0; i < (proposedItems || []).length; i++) {
      var it = proposedItems[i];
      affectedWeeks[it.week_maandag] = true;
      involvedPeople[it.van_huisgenoot_id] = true;
      involvedPeople[it.naar_huisgenoot_id] = true;
      simulatedOverdrachten.push({
        week_maandag: it.week_maandag,
        taak_id: it.taak_id,
        taak_slug: it.taak_slug,
        van_huisgenoot_id: it.van_huisgenoot_id,
        naar_huisgenoot_id: it.naar_huisgenoot_id,
        created_at: '9999-12-31T23:59:59Z'
      });
    }

    var warnings = [];
    var weeks = Object.keys(affectedWeeks).sort();
    var people = Object.keys(involvedPeople);
    for (var w = 0; w < weeks.length; w++) {
      var wm = weeks[w];
      var res = computeWeekAssignments({
        startMonday: params.startMonday,
        orderIds: params.orderIds,
        taken: params.taken,
        vasteRuilen: params.vasteRuilen,
        weekRuilen: params.weekRuilen,
        overdrachten: simulatedOverdrachten,
        weekMonday: wm
      });
      for (var p = 0; p < people.length; p++) {
        var pid = people[p];
        var tasks = (res.byPersonTasks && res.byPersonTasks[pid]) || [];
        if (tasks.length >= 2) {
          warnings.push({
            week_maandag: wm,
            huisgenoot_id: pid,
            count: tasks.length,
            taken: tasks.map(function (t) { return t.taak.naam; })
          });
        }
      }
    }
    return warnings;
  }

  return {
    parseDateUTC: parseDateUTC,
    formatDateUTC: formatDateUTC,
    addDays: addDays,
    getWeekdayUTC: getWeekdayUTC,
    getAmsterdamDateParts: getAmsterdamDateParts,
    getTaskWeekMonday: getTaskWeekMonday,
    canCheckOffOnDate: canCheckOffOnDate,
    canToggleBeurtOnDate: canToggleBeurtOnDate,
    isPreviousWeekFridayVisible: isPreviousWeekFridayVisible,
    getWeekIndex: getWeekIndex,
    getISOWeekNumber: getISOWeekNumber,
    formatShortDutchDate: formatShortDutchDate,
    formatWeekRange: formatWeekRange,
    computeWeekAssignments: computeWeekAssignments,
    getTaskDatesForWeek: getTaskDatesForWeek,
    findDoubleTaskWarnings: findDoubleTaskWarnings
  };
});
