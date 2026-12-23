/* ============================================================================
   Huize Simba — Pure logica voor het Vandaag-startscherm (browser én Node tests)
   ============================================================================ */

(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    var r01 = require('./activiteit-kosten');
    var r04 = require('./r04-logica');
    module.exports = factory(r01, r04);
  } else {
    root.SD = root.SD || {};
    root.SD.vandaagLogica = factory(root.SD.r01Logic || null, root.SD.r04Logica || null);
  }
})(typeof self !== 'undefined' ? self : this, function (r01Logic, r04Logica) {
  'use strict';

  function getAmsterdamParts(dateObj) {
    if (r01Logic && r01Logic.getAmsterdamParts) {
      return r01Logic.getAmsterdamParts(dateObj);
    }
    var d = dateObj instanceof Date ? dateObj : new Date(dateObj || Date.now());
    var y = d.getFullYear();
    var m = String(d.getMonth() + 1).padStart(2, '0');
    var day = String(d.getDate()).padStart(2, '0');
    return {
      year: y,
      month: d.getMonth() + 1,
      day: d.getDate(),
      hour: d.getHours(),
      minute: d.getMinutes(),
      dateStr: y + '-' + m + '-' + day
    };
  }

  function addDaysStr(dateStr, days) {
    if (r01Logic && r01Logic.addDaysStr) {
      return r01Logic.addDaysStr(dateStr, days);
    }
    var p = String(dateStr).split('-');
    var dt = new Date(Date.UTC(parseInt(p[0], 10), parseInt(p[1], 10) - 1, parseInt(p[2], 10) + days));
    return dt.getUTCFullYear() + '-' +
      String(dt.getUTCMonth() + 1).padStart(2, '0') + '-' +
      String(dt.getUTCDate()).padStart(2, '0');
  }

  function isInvitedToPrikker(prikker, myId) {
    if (!prikker || !myId) return false;
    var genodigden = Array.isArray(prikker.genodigden) ? prikker.genodigden : [];
    if (genodigden.length > 0) return genodigden.indexOf(myId) !== -1;
    if (prikker.voor_iedereen === false) return false;
    return true;
  }

  // Een open datumprikker sluit "bijna" als de deadline vandaag t/m over 3 dagen valt
  // en de huisgenoot is uitgenodigd en nog niet heeft gereageerd.
  function isPrikkerClosingSoon(prikker, myId, nowDate) {
    if (!prikker || prikker.status !== 'open' || !prikker.deadline || !myId) return false;
    if (!isInvitedToPrikker(prikker, myId)) return false;
    var antwoorden = Array.isArray(prikker.antwoorden) ? prikker.antwoorden : [];
    var hasAnswered = antwoorden.some(function (a) { return a && a.huisgenoot_id === myId; });
    if (hasAnswered) return false;

    var todayStr = getAmsterdamParts(nowDate).dateStr;
    var maxStr = addDaysStr(todayStr, 3);
    return prikker.deadline >= todayStr && prikker.deadline <= maxStr;
  }

  function isSwapExpired(rv, currentMonday) {
    if (!rv || !currentMonday) return false;
    var items = Array.isArray(rv.items) ? rv.items : [];
    return items.some(function (it) { return it && it.week_maandag && it.week_maandag < currentMonday; });
  }

  function collectOpenActions(opts) {
    var o = opts || {};
    var myId = o.myId || null;
    if (!myId) {
      return { rsvp: [], ruilInkomend: [], ruilUitgaand: [], prikkers: [], eetpolls: [], totalCount: 0 };
    }

    var rsvp = r01Logic && r01Logic.getOpenAttendanceActivities
      ? r01Logic.getOpenAttendanceActivities(o.activiteiten || [], myId, o.nowDate)
      : [];

    var verzoeken = Array.isArray(o.ruilverzoeken) ? o.ruilverzoeken : [];
    var ruilInkomend = verzoeken.filter(function (rv) {
      return rv && rv.status === 'open' && rv.ontvanger_id === myId && !isSwapExpired(rv, o.currentMonday);
    });
    var ruilUitgaand = verzoeken.filter(function (rv) {
      return rv && rv.status === 'open' && rv.aanvrager_id === myId && !isSwapExpired(rv, o.currentMonday);
    });

    var prikkers = (Array.isArray(o.prikkers) ? o.prikkers : [])
      .filter(function (p) { return isPrikkerClosingSoon(p, myId, o.nowDate); })
      .sort(function (a, b) {
        if (a.deadline !== b.deadline) return a.deadline < b.deadline ? -1 : 1;
        return String(a.titel || '').localeCompare(String(b.titel || ''), 'nl');
      });

    var todayStr = getAmsterdamParts(o.nowDate).dateStr;
    var eetpolls = (r04Logica && r04Logica.getOpenEetpollsForUser && Array.isArray(o.eetpolls))
      ? r04Logica.getOpenEetpollsForUser(o.eetpolls, myId, todayStr)
      : [];

    var totalCount = rsvp.length + ruilInkomend.length + prikkers.length + eetpolls.length;

    return {
      rsvp: rsvp,
      ruilInkomend: ruilInkomend,
      ruilUitgaand: ruilUitgaand,
      prikkers: prikkers,
      eetpolls: eetpolls,
      totalCount: totalCount
    };
  }

  function getNextUpcomingActivity(activiteiten, myId, nowDate) {
    if (!Array.isArray(activiteiten) || !activiteiten.length) return null;
    var upcoming = activiteiten
      .filter(function (act) {
        if (!act || !act.datum) return false;
        if (r01Logic && r01Logic.isActivityStarted && r01Logic.isActivityStarted(act, nowDate)) return false;
        if (myId && r01Logic && r01Logic.isInvitedToActivity && !r01Logic.isInvitedToActivity(act, myId)) return false;
        return true;
      })
      .sort(function (a, b) {
        if (a.datum !== b.datum) return a.datum < b.datum ? -1 : 1;
        return String(a.start_tijd || '').localeCompare(String(b.start_tijd || ''));
      });

    if (!upcoming.length) return null;
    var nextAct = upcoming[0];
    var myStatus = null;
    if (myId && Array.isArray(nextAct.aanwezigheid)) {
      for (var i = 0; i < nextAct.aanwezigheid.length; i++) {
        if (nextAct.aanwezigheid[i].huisgenoot_id === myId) {
          myStatus = nextAct.aanwezigheid[i].status || null;
          break;
        }
      }
    }
    return {
      activiteit: nextAct,
      myStatus: myStatus
    };
  }

  // Ronde 07 (E1): alles van vandaag tot en met eindIso op datum en tijd, behalve je eigen taak
  // (die staat al bovenaan) en vragen die nog onder "Wacht op jou" staan.
  function getThisWeekEvents(events, todayIso, eindIso, openActions) {
    var open = {};
    ((openActions && openActions.rsvp) || []).forEach(function (a) { open['act:' + a.id] = true; });
    ((openActions && openActions.eetpolls) || []).forEach(function (p) { open['eten:' + p.id] = true; });
    return (Array.isArray(events) ? events : [])
      .filter(function (e) {
        return e && e.kind !== 'taak' && e.datum >= todayIso && e.datum <= eindIso && !open[e.kind + ':' + e.id];
      })
      .sort(function (a, b) {
        if (a.datum !== b.datum) return a.datum < b.datum ? -1 : 1;
        return String(a.van || '').localeCompare(String(b.van || ''));
      });
  }

  function getMyDefaultTurfSummary(dashState, myId) {
    var state = dashState || {};
    var producten = Array.isArray(state.producten) ? state.producten : [];
    var defaultProduct = null;
    for (var i = 0; i < producten.length; i++) {
      if (producten[i] && producten[i].is_standaard) {
        defaultProduct = producten[i];
        break;
      }
    }
    if (!defaultProduct && producten.length > 0) {
      defaultProduct = producten[0];
    }

    var huisgenoten = Array.isArray(state.huisgenoten) ? state.huisgenoten : [];
    var me = null;
    for (var h = 0; h < huisgenoten.length; h++) {
      if (huisgenoten[h] && huisgenoten[h].id === myId) {
        me = huisgenoten[h];
        break;
      }
    }

    var telling = null;
    var tellingen = Array.isArray(state.tellingen) ? state.tellingen : [];
    for (var t = 0; t < tellingen.length; t++) {
      if (tellingen[t] && tellingen[t].huisgenoot_id === myId) {
        telling = tellingen[t];
        break;
      }
    }

    return {
      defaultProduct: defaultProduct,
      me: me,
      totaalAantal: telling ? (telling.totaal_aantal || 0) : 0,
      totaalCenten: telling ? (telling.totaal_centen || 0) : 0,
      perProduct: telling && Array.isArray(telling.per_product) ? telling.per_product : [],
      laatsteTurf: state.laatste_turf && state.laatste_turf.seconden_over > 0 ? state.laatste_turf : null
    };
  }

  return {
    isPrikkerClosingSoon: isPrikkerClosingSoon,
    collectOpenActions: collectOpenActions,
    getNextUpcomingActivity: getNextUpcomingActivity,
    getThisWeekEvents: getThisWeekEvents,
    getMyDefaultTurfSummary: getMyDefaultTurfSummary
  };
});
