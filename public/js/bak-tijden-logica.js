/* ============================================================================
   Huize Simba — Pure logica voor Bak-tijden, Podium & Records (browser én Node)
   ============================================================================ */

(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.SD = root.SD || {};
    root.SD.bakLogica = factory();
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var MAX_TIENDEN = 36000; // strikt onder 60 minuten (< 36000)

  function parseSingleDecimalNumber(raw) {
    if (raw === null || raw === undefined) return { ok: false, error: 'Vul een getal in.' };
    var str = String(raw).trim().replace(',', '.');
    if (!str) return { ok: false, error: 'Vul een tijd in.' };
    if (!/^\d+(\.\d)?$/.test(str)) {
      return { ok: false, error: 'Gebruik maximaal één decimaal (bijv. 3,4).' };
    }
    var val = Number(str);
    if (!isFinite(val)) return { ok: false, error: 'Ongeldige tijd.' };
    return { ok: true, tienden: Math.round(val * 10) };
  }

  function parseTijdNaarTienden(invoertype, input) {
    if (invoertype === 'minuten_seconden') {
      var minRaw = input && input.minuten !== undefined ? String(input.minuten).trim() : '0';
      var secRaw = input && input.seconden !== undefined ? String(input.seconden).trim() : '';
      if (minRaw === '') minRaw = '0';
      if (!/^\d+$/.test(minRaw)) {
        return { ok: false, error: 'Minuten moeten een geheel getal zijn (0 of hoger).' };
      }
      var minuten = parseInt(minRaw, 10);
      if (minuten < 0 || minuten >= 60) {
        return { ok: false, error: 'Minuten moeten tussen 0 en 59 liggen.' };
      }
      var parsedSec = parseSingleDecimalNumber(secRaw);
      if (!parsedSec.ok) {
        return { ok: false, error: parsedSec.error === 'Vul een tijd in.' ? 'Vul de seconden in.' : parsedSec.error };
      }
      if (parsedSec.tienden < 0 || parsedSec.tienden > 599) {
        return { ok: false, error: 'Seconden moeten tussen 0 en 59,9 liggen.' };
      }
      var totalTienden = minuten * 600 + parsedSec.tienden;
      if (totalTienden <= 0 || totalTienden >= MAX_TIENDEN) {
        return { ok: false, error: 'De tijd moet groter dan 0 zijn en onder de 60 minuten blijven.' };
      }
      return { ok: true, tienden: totalTienden };
    }

    // Standaard: seconden (mag ook > 60 seconden, zolang < 60 minuten)
    var secOnly = (input && typeof input === 'object') ? input.seconden : input;
    var parsed = parseSingleDecimalNumber(secOnly);
    if (!parsed.ok) return parsed;
    if (parsed.tienden <= 0 || parsed.tienden >= MAX_TIENDEN) {
      return { ok: false, error: 'De tijd moet groter dan 0 zijn en onder de 60 minuten blijven.' };
    }
    return { ok: true, tienden: parsed.tienden };
  }

  function formatTienden(tienden, invoertype) {
    var t = Math.round(Number(tienden) || 0);
    if (t < 0) t = 0;
    if (invoertype === 'minuten_seconden') {
      var mins = Math.floor(t / 600);
      var restTienden = t % 600;
      var secs = Math.floor(restTienden / 10);
      var dec = restTienden % 10;
      return mins + ':' + (secs < 10 ? '0' : '') + secs + ',' + dec;
    }
    var wholeSecs = Math.floor(t / 10);
    var decSec = t % 10;
    return wholeSecs + ',' + decSec + ' s';
  }

  function sortTijdenChronologisch(tijden) {
    return (Array.isArray(tijden) ? tijden : []).slice().sort(function (a, b) {
      var ta = String(a.aangemaakt_op || '');
      var tb = String(b.aangemaakt_op || '');
      if (ta !== tb) return ta < tb ? -1 : 1;
      return String(a.id || '').localeCompare(String(b.id || ''));
    });
  }

  // Eis K1 & K2: top 3 snelste tijden aller tijden; max 1 plek per persoon;
  // bij gelijke tijd staat wie het eerst zette hoger; alleen actieve huisgenoten tellen mee.
  function berekenPodium(tijden, soortId, actieveHuisgenootIds) {
    var activeSet = {};
    var hasFilter = Array.isArray(actieveHuisgenootIds);
    if (hasFilter) {
      for (var i = 0; i < actieveHuisgenootIds.length; i++) {
        activeSet[actieveHuisgenootIds[i]] = true;
      }
    }

    var sorted = sortTijdenChronologisch(tijden);
    var bestByPerson = {};

    for (var j = 0; j < sorted.length; j++) {
      var row = sorted[j];
      if (!row || row.verwijderd_op) continue;
      if (row.soort_id !== soortId) continue;
      if (hasFilter && !activeSet[row.huisgenoot_id]) continue;

      var existing = bestByPerson[row.huisgenoot_id];
      // Strikt sneller vervangt; gelijke tijd bewaart degene die als eerste was gezet
      if (!existing || row.tienden < existing.tienden) {
        bestByPerson[row.huisgenoot_id] = row;
      }
    }

    var candidates = Object.keys(bestByPerson).map(function (k) { return bestByPerson[k]; });
    candidates.sort(function (a, b) {
      if (a.tienden !== b.tienden) return a.tienden - b.tienden;
      var ta = String(a.aangemaakt_op || '');
      var tb = String(b.aangemaakt_op || '');
      if (ta !== tb) return ta < tb ? -1 : 1;
      return String(a.id || '').localeCompare(String(b.id || ''));
    });

    return candidates.slice(0, 3);
  }

  // Eis K3 & K4: elke nieuwe tijd die strikt sneller is dan het toenmalige record
  // geeft een regel; eerste tijd in een soort = "Eerste record"; verborgen soorten &
  // verwijderde tijden doen niet mee (na verwijderen opnieuw bepaald).
  function berekenRecordFeed(tijden, soorten, huisgenotenMap, limit) {
    var maxItems = typeof limit === 'number' && limit > 0 ? limit : 20;
    var activeSoortMap = {};
    (Array.isArray(soorten) ? soorten : []).forEach(function (s) {
      if (s && s.actief !== false) activeSoortMap[s.id] = s;
    });
    var hgMap = huisgenotenMap || {};

    var sorted = sortTijdenChronologisch(tijden);
    var recordPerSoort = {};
    var events = [];

    for (var i = 0; i < sorted.length; i++) {
      var row = sorted[i];
      if (!row || row.verwijderd_op) continue;
      var soort = activeSoortMap[row.soort_id];
      if (!soort) continue;
      var hg = hgMap[row.huisgenoot_id];
      if (hg && hg.actief === false) continue;

      var prev = recordPerSoort[row.soort_id] || null;
      if (!prev) {
        recordPerSoort[row.soort_id] = row;
        events.push({
          tijd_id: row.id,
          soort_id: row.soort_id,
          soort_naam: soort.naam,
          invoertype: soort.invoertype,
          huisgenoot_id: row.huisgenoot_id,
          huisgenoot_naam: hg ? hg.naam : 'Onbekend',
          nieuwe_tienden: row.tienden,
          vorige_tienden: null,
          vorige_houder_id: null,
          vorige_houder_naam: null,
          is_eerste_record: true,
          aangemaakt_op: row.aangemaakt_op
        });
      } else if (row.tienden < prev.tienden) {
        var prevHg = hgMap[prev.huisgenoot_id];
        events.push({
          tijd_id: row.id,
          soort_id: row.soort_id,
          soort_naam: soort.naam,
          invoertype: soort.invoertype,
          huisgenoot_id: row.huisgenoot_id,
          huisgenoot_naam: hg ? hg.naam : 'Onbekend',
          nieuwe_tienden: row.tienden,
          vorige_tienden: prev.tienden,
          vorige_houder_id: prev.huisgenoot_id,
          vorige_houder_naam: prevHg ? prevHg.naam : 'Onbekend',
          is_eerste_record: false,
          aangemaakt_op: row.aangemaakt_op
        });
        recordPerSoort[row.soort_id] = row;
      }
    }

    events.reverse(); // nieuwste bovenaan
    return events.slice(0, maxItems);
  }

  // Eis J7: per soort mijn beste tijd en mijn laatste tijden (laatste 10), nieuwste bovenaan
  function getMijnTijdenOverzicht(tijden, soorten, huisgenootId, limit) {
    var maxItems = typeof limit === 'number' && limit > 0 ? limit : 10;
    var activeSoortMap = {};
    var activeSoorten = [];
    (Array.isArray(soorten) ? soorten : []).forEach(function (s) {
      if (s && s.actief !== false) {
        activeSoortMap[s.id] = s;
        activeSoorten.push(s);
      }
    });

    var mijnTijden = (Array.isArray(tijden) ? tijden : []).filter(function (t) {
      return t && !t.verwijderd_op && t.huisgenoot_id === huisgenootId && activeSoortMap[t.soort_id];
    });

    var bestePerSoort = activeSoorten.map(function (s) {
      var best = null;
      for (var i = 0; i < mijnTijden.length; i++) {
        if (mijnTijden[i].soort_id !== s.id) continue;
        if (!best || mijnTijden[i].tienden < best.tienden) best = mijnTijden[i];
      }
      return {
        soort: s,
        beste: best
      };
    });

    var laatste = sortTijdenChronologisch(mijnTijden).reverse().slice(0, maxItems);

    return {
      bestePerSoort: bestePerSoort,
      laatsteTijden: laatste
    };
  }

  function canDeleteBakTijd(tijdRow, ctx) {
    if (!tijdRow || tijdRow.verwijderd_op || !ctx) return false;
    if (ctx.isAdmin) return true;
    var myId = ctx.huisgenootId || null;
    if (!myId || !tijdRow.ingevoerd_door) return false;
    return tijdRow.ingevoerd_door === myId;
  }

  return {
    MAX_TIENDEN: MAX_TIENDEN,
    parseTijdNaarTienden: parseTijdNaarTienden,
    formatTienden: formatTienden,
    berekenPodium: berekenPodium,
    berekenRecordFeed: berekenRecordFeed,
    getMijnTijdenOverzicht: getMijnTijdenOverzicht,
    canDeleteBakTijd: canDeleteBakTijd
  };
});
