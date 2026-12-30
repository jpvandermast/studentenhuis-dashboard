/* ============================================================================
   Huize Simba — Pure logica voor ronde 05 (browser én Node tests)
   - Meldingenlijst: sorteren/limiteren (max 30), ongelezen teller, routering
   - Agenda-koppeling: voorkeuren normaliseren (Huis & Persoonlijk)
   - Pushmeldingen: bewaartijd (TTL) en urgentie per meldingssoort (H4)
   ============================================================================ */

(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.SD = root.SD || {};
    root.SD.r05Logica = factory();
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var DEFAULT_AGENDA_PREFS = {
    huisactiviteiten: true,
    samen_eten_woonkamer: false,
    verjaardagen: false,
    huistaak: true
  };

  var PUSH_TTL_BY_SOORT = {
    eetpoll_nieuw: { TTL: 43200, urgency: 'normal' },              // 12 uur
    verjaardag: { TTL: 43200, urgency: 'normal' },                 // 12 uur
    vrijdag_vuilnis: { TTL: 43200, urgency: 'normal' },            // 12 uur
    zaterdag_vuilnis: { TTL: 86400, urgency: 'high' },             // 24 uur
    maandag: { TTL: 86400, urgency: 'normal' },                    // 24 uur
    dinsdag_herinnering: { TTL: 172800, urgency: 'high' },         // 48 uur
    afgevinkt_checker: { TTL: 172800, urgency: 'normal' },         // 48 uur
    ruilverzoek: { TTL: 259200, urgency: 'high' },                 // 72 uur
    ruil: { TTL: 259200, urgency: 'normal' },                      // 72 uur
    ruil_ongedaan: { TTL: 259200, urgency: 'normal' },             // 72 uur
    ruil_goedgekeurd: { TTL: 259200, urgency: 'normal' },          // 72 uur
    ruil_afgewezen: { TTL: 259200, urgency: 'normal' },            // 72 uur
    ruil_admin: { TTL: 259200, urgency: 'normal' },                // 72 uur
    prikker_herinnering_deadline: { TTL: 86400, urgency: 'high' }, // 24 uur
    prikker_nieuw: { TTL: 259200, urgency: 'normal' },             // 72 uur
    prikker_datum_gekozen: { TTL: 259200, urgency: 'normal' },     // 72 uur
    activiteit_nieuw: { TTL: 259200, urgency: 'normal' },          // 72 uur
    activiteit_genodigde_toegevoegd: { TTL: 259200, urgency: 'normal' }, // 72 uur
    activiteit_datum_gewijzigd: { TTL: 259200, urgency: 'normal' }, // 72 uur
    activiteit_herinnering_7d: { TTL: 259200, urgency: 'normal' }, // 72 uur
    test: { TTL: 300, urgency: 'high' }                            // 5 minuten
  };

  var DEFAULT_PUSH_OPTIONS = { TTL: 86400, urgency: 'normal' }; // 24 uur

  function pickBool(val, fallback) {
    return typeof val === 'boolean' ? val : fallback;
  }

  function normalizeAgendaPrefs(raw) {
    var src = raw && typeof raw === 'object' ? raw : {};
    return {
      huisactiviteiten: pickBool(
        typeof src.huisactiviteiten === 'boolean' ? src.huisactiviteiten : src.toon_huisactiviteiten,
        DEFAULT_AGENDA_PREFS.huisactiviteiten
      ),
      samen_eten_woonkamer: pickBool(
        typeof src.samen_eten_woonkamer === 'boolean' ? src.samen_eten_woonkamer : src.toon_samen_eten_woonkamer,
        DEFAULT_AGENDA_PREFS.samen_eten_woonkamer
      ),
      verjaardagen: pickBool(
        typeof src.verjaardagen === 'boolean' ? src.verjaardagen : src.toon_verjaardagen,
        DEFAULT_AGENDA_PREFS.verjaardagen
      ),
      huistaak: pickBool(
        typeof src.huistaak === 'boolean' ? src.huistaak : src.toon_huistaak,
        DEFAULT_AGENDA_PREFS.huistaak
      )
    };
  }

  function getNotificationTarget(item) {
    var soort = item && item.soort ? String(item.soort) : '';
    if (
      soort === 'maandag' ||
      soort === 'dinsdag_herinnering' ||
      soort === 'vrijdag_vuilnis' ||
      soort === 'zaterdag_vuilnis' ||
      soort === 'afgevinkt_checker'
    ) {
      return { view: 'taken', subtab: 'mijn', label: 'Mijn taak' };
    }
    if (
      soort === 'ruil' ||
      soort === 'ruil_ongedaan' ||
      soort === 'ruilverzoek' ||
      soort === 'ruil_goedgekeurd' ||
      soort === 'ruil_afgewezen' ||
      soort === 'ruil_admin'
    ) {
      return { view: 'taken', subtab: 'ruilen', label: 'Ruilen' };
    }
    if (
      soort === 'activiteit_nieuw' ||
      soort === 'activiteit_datum_gewijzigd' ||
      soort === 'activiteit_herinnering_7d' ||
      soort === 'activiteit_genodigde_toegevoegd'
    ) {
      return { view: 'agenda', subtab: 'lijst', label: 'Agenda' };
    }
    if (
      soort === 'prikker_nieuw' ||
      soort === 'prikker_herinnering_deadline' ||
      soort === 'prikker_datum_gekozen'
    ) {
      return { view: 'agenda', subtab: 'prikker', label: 'Datumprikker' };
    }
    if (soort === 'verjaardag') {
      return { view: 'agenda', subtab: 'lijst', label: 'Verjaardag' };
    }
    if (soort === 'eetpoll_nieuw') {
      return { view: 'agenda', subtab: 'lijst', label: 'Samen eten' };
    }
    if (soort === 'test') {
      return { view: 'meer', subtab: null, label: 'Meer' };
    }
    return { view: 'vandaag', subtab: null, label: 'Vandaag' };
  }

  function getNotificationCategoryLabel(soort) {
    var s = String(soort || '');
    if (
      s === 'maandag' ||
      s === 'dinsdag_herinnering' ||
      s === 'vrijdag_vuilnis' ||
      s === 'zaterdag_vuilnis' ||
      s === 'afgevinkt_checker'
    ) {
      return 'Huistaak';
    }
    if (
      s === 'ruil' ||
      s === 'ruil_ongedaan' ||
      s === 'ruilverzoek' ||
      s === 'ruil_goedgekeurd' ||
      s === 'ruil_afgewezen' ||
      s === 'ruil_admin'
    ) {
      return 'Ruilen';
    }
    if (
      s === 'activiteit_nieuw' ||
      s === 'activiteit_datum_gewijzigd' ||
      s === 'activiteit_herinnering_7d' ||
      s === 'activiteit_genodigde_toegevoegd'
    ) {
      return 'Activiteit';
    }
    if (
      s === 'prikker_nieuw' ||
      s === 'prikker_herinnering_deadline' ||
      s === 'prikker_datum_gekozen'
    ) {
      return 'Datumprikker';
    }
    if (s === 'verjaardag') return 'Verjaardag';
    if (s === 'eetpoll_nieuw') return 'Samen eten';
    if (s === 'test') return 'Test';
    return 'Melding';
  }

  function sortAndLimitNotifications(items, limit) {
    var maxItems = typeof limit === 'number' && limit > 0 ? Math.min(limit, 30) : 30;
    if (!Array.isArray(items)) return [];
    return items
      .filter(function (it) { return it && it.id; })
      .slice()
      .sort(function (a, b) {
        var ta = a.created_at ? new Date(a.created_at).getTime() : 0;
        var tb = b.created_at ? new Date(b.created_at).getTime() : 0;
        if (isNaN(ta)) ta = 0;
        if (isNaN(tb)) tb = 0;
        if (tb !== ta) return tb - ta;
        return String(b.id).localeCompare(String(a.id));
      })
      .slice(0, maxItems);
  }

  function countUnreadNotifications(items) {
    if (!Array.isArray(items)) return 0;
    var count = 0;
    for (var i = 0; i < items.length; i++) {
      if (items[i] && !items[i].gelezen_op) count++;
    }
    return count;
  }

  function formatRelativeOrDutchTime(isoStr, nowDate) {
    if (!isoStr) return '';
    var dt = new Date(isoStr);
    if (isNaN(dt.getTime())) return String(isoStr);
    var nowMs = (nowDate instanceof Date ? nowDate : new Date(nowDate || Date.now())).getTime();
    var diffSec = Math.floor((nowMs - dt.getTime()) / 1000);
    if (diffSec >= 0 && diffSec < 60) return 'Zojuist';
    if (diffSec >= 60 && diffSec < 3600) {
      return Math.floor(diffSec / 60) + ' min geleden';
    }
    if (diffSec >= 3600 && diffSec < 24 * 3600) {
      return Math.floor(diffSec / 3600) + ' uur geleden';
    }
    try {
      return new Intl.DateTimeFormat('nl-NL', {
        timeZone: 'Europe/Amsterdam',
        day: 'numeric',
        month: 'short',
        hour: '2-digit',
        minute: '2-digit'
      }).format(dt);
    } catch (e) {
      return dt.toISOString().slice(0, 16).replace('T', ' ');
    }
  }

  function getPushOptionsForSoort(soort) {
    var key = String(soort || '');
    var entry = PUSH_TTL_BY_SOORT[key] || DEFAULT_PUSH_OPTIONS;
    return {
      TTL: entry.TTL,
      urgency: entry.urgency
    };
  }

  return {
    DEFAULT_AGENDA_PREFS: DEFAULT_AGENDA_PREFS,
    PUSH_TTL_BY_SOORT: PUSH_TTL_BY_SOORT,
    normalizeAgendaPrefs: normalizeAgendaPrefs,
    getNotificationTarget: getNotificationTarget,
    getNotificationCategoryLabel: getNotificationCategoryLabel,
    sortAndLimitNotifications: sortAndLimitNotifications,
    countUnreadNotifications: countUnreadNotifications,
    formatRelativeOrDutchTime: formatRelativeOrDutchTime,
    getPushOptionsForSoort: getPushOptionsForSoort
  };
});
