/* ============================================================================
   Huize Simba — Pure logica voor Anytimers (browser én Node tests)
   ============================================================================ */

(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.SD = root.SD || {};
    root.SD.anytimerLogica = factory();
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  // Eis I1 & I4: gegroepeerd overzicht van beschikbare anytimers per persoon (> 0) +
  // aparte lijst "Ingezet, nog af te ronden"
  function berekenMijnAnytimers(anytimers, houderId, huisgenotenMap) {
    if (!houderId) return { beschikbaarPerPersoon: [], ingezetLijst: [] };
    var hgMap = huisgenotenMap || {};
    var groups = {};
    var ingezet = [];

    var list = Array.isArray(anytimers) ? anytimers : [];
    for (var i = 0; i < list.length; i++) {
      var a = list[i];
      if (!a || a.houder_id !== houderId) continue;
      if (a.status === 'afgerond') continue;

      var opHg = hgMap[a.op_id] || null;
      var opNaam = opHg ? opHg.naam : 'Onbekend';
      var opVolgorde = opHg && typeof opHg.volgorde === 'number' ? opHg.volgorde : 999;

      if (a.status === 'beschikbaar') {
        if (!groups[a.op_id]) {
          groups[a.op_id] = {
            op_id: a.op_id,
            op_naam: opNaam,
            op_kleur: opHg ? opHg.kleur : '#D96B27',
            op_volgorde: opVolgorde,
            aantal: 0,
            items: []
          };
        }
        groups[a.op_id].aantal += 1;
        groups[a.op_id].items.push(a);
      } else if (a.status === 'ingezet') {
        ingezet.push({
          id: a.id,
          houder_id: a.houder_id,
          op_id: a.op_id,
          op_naam: opNaam,
          reden: a.reden || null,
          ingezet_op: a.ingezet_op || a.aangemaakt_op,
          aangemaakt_op: a.aangemaakt_op
        });
      }
    }

    var beschikbaarPerPersoon = Object.keys(groups)
      .map(function (k) { return groups[k]; })
      .filter(function (g) { return g.aantal > 0; })
      .sort(function (a, b) {
        if (a.op_volgorde !== b.op_volgorde) return a.op_volgorde - b.op_volgorde;
        return String(a.op_naam).localeCompare(String(b.op_naam), 'nl');
      });

    ingezet.sort(function (a, b) {
      var ta = String(a.ingezet_op || '');
      var tb = String(b.ingezet_op || '');
      if (ta !== tb) return tb < ta ? -1 : 1; // nieuwst ingezette bovenaan
      return 0;
    });

    return {
      beschikbaarPerPersoon: beschikbaarPerPersoon,
      ingezetLijst: ingezet
    };
  }

  // Fixronde 1 (F4): wie heeft een beschikbare anytimer OP mij? Per houder een aantal.
  function berekenOpMij(anytimers, opId, huisgenotenMap) {
    if (!opId) return [];
    var hgMap = huisgenotenMap || {};
    var groups = {};
    var list = Array.isArray(anytimers) ? anytimers : [];
    for (var i = 0; i < list.length; i++) {
      var a = list[i];
      if (!a || a.op_id !== opId || a.status !== 'beschikbaar') continue;
      var hg = hgMap[a.houder_id] || null;
      if (!groups[a.houder_id]) {
        groups[a.houder_id] = {
          houder_id: a.houder_id,
          houder_naam: hg ? hg.naam : 'Onbekend',
          houder_kleur: hg ? hg.kleur : '#D96B27',
          houder_volgorde: hg && typeof hg.volgorde === 'number' ? hg.volgorde : 999,
          aantal: 0
        };
      }
      groups[a.houder_id].aantal += 1;
    }
    return Object.keys(groups).map(function (k) { return groups[k]; }).sort(function (a, b) {
      if (a.houder_volgorde !== b.houder_volgorde) return a.houder_volgorde - b.houder_volgorde;
      return String(a.houder_naam).localeCompare(String(b.houder_naam), 'nl');
    });
  }

  // Eis A1 (r03): matrix voor iPad-whiteboard & MacBook-admin
  // Kolommen = houder (wie de anytimer heeft), rijen = op wie die gebruikt mag worden
  function berekenHuisMatrix(anytimers, huisgenoten) {
    var list = (Array.isArray(huisgenoten) ? huisgenoten : []).slice().sort(function (a, b) {
      if ((a.volgorde || 0) !== (b.volgorde || 0)) return (a.volgorde || 0) - (b.volgorde || 0);
      return String(a.naam || '').localeCompare(String(b.naam || ''), 'nl');
    });

    var counts = {};
    (Array.isArray(anytimers) ? anytimers : []).forEach(function (a) {
      if (!a || a.status !== 'beschikbaar') return;
      var key = a.houder_id + '|' + a.op_id;
      counts[key] = (counts[key] || 0) + 1;
    });

    var rows = list.map(function (op) {
      var cells = list.map(function (houder) {
        if (op.id === houder.id) {
          return { houder_id: houder.id, op_id: op.id, isSelf: true, aantal: null };
        }
        return {
          houder_id: houder.id,
          op_id: op.id,
          isSelf: false,
          aantal: counts[houder.id + '|' + op.id] || 0
        };
      });
      return {
        op: op,
        cells: cells
      };
    });

    return {
      huisgenoten: list,
      rows: rows
    };
  }

  // Eis A4 & A5: eenmalige zelf-beschermde omwisseling (bron === 'admin' + correctielog)
  function simuleerEenmaligeOmwisseling(state) {
    var src = state || {};
    var inst = Object.assign({}, src.instellingen || {});
    var anytimers = (Array.isArray(src.anytimers) ? src.anytimers : []).map(function (a) {
      return Object.assign({}, a);
    });
    var correcties = (Array.isArray(src.correcties) ? src.correcties : []).map(function (c) {
      return Object.assign({}, c);
    });

    if (inst.r03_anytimers_richting_omgewisseld) {
      return {
        state: {
          instellingen: inst,
          anytimers: anytimers,
          correcties: correcties
        },
        resultaat: {
          uitgevoerd: false,
          reden: 'already_swapped',
          anytimers_omgewisseld: 0,
          correcties_omgewisseld: 0
        }
      };
    }

    var anyCount = 0;
    for (var i = 0; i < anytimers.length; i++) {
      if (anytimers[i].bron === 'admin') {
        var oldHouder = anytimers[i].houder_id;
        anytimers[i].houder_id = anytimers[i].op_id;
        anytimers[i].op_id = oldHouder;
        anyCount++;
      }
    }

    var corrCount = 0;
    for (var j = 0; j < correcties.length; j++) {
      var oldCorrHouder = correcties[j].houder_id;
      correcties[j].houder_id = correcties[j].op_id;
      correcties[j].op_id = oldCorrHouder;
      corrCount++;
    }

    inst.r03_anytimers_richting_omgewisseld = {
      uitgevoerd: true,
      anytimers_omgewisseld: anyCount,
      correcties_omgewisseld: corrCount
    };

    return {
      state: {
        instellingen: inst,
        anytimers: anytimers,
        correcties: correcties
      },
      resultaat: {
        uitgevoerd: true,
        anytimers_omgewisseld: anyCount,
        correcties_omgewisseld: corrCount
      }
    };
  }

  // Eis I2–I6: pure rechtencontrole voor anytimer-acties
  function valideerAnytimerActie(actie, ctx) {
    if (!ctx) return { ok: false, error: 'Geen gebruikersgegevens.' };
    var isAdmin = !!ctx.isAdmin;
    var actorId = ctx.actorId || null;

    if (actie === 'toevoegen') {
      if (!ctx.houderId || !ctx.opId) return { ok: false, error: 'Kies een huisgenoot.' };
      if (!isAdmin && (!actorId || actorId !== ctx.houderId)) {
        return { ok: false, error: 'Je kunt alleen een anytimer voor jezelf toevoegen.' };
      }
      if (ctx.houderId === ctx.opId) {
        return { ok: false, error: 'Je kunt geen anytimer op jezelf hebben.' };
      }
      if (ctx.opActief === false) {
        return { ok: false, error: 'Kies een actieve huisgenoot.' };
      }
      if (ctx.reden && String(ctx.reden).trim().length > 60) {
        return { ok: false, error: 'Reden mag maximaal 60 tekens zijn.' };
      }
      return { ok: true };
    }

    var item = ctx.anytimer;
    if (!item) return { ok: false, error: 'Anytimer niet gevonden.' };

    if (!isAdmin && (!actorId || item.houder_id !== actorId)) {
      return { ok: false, error: 'Alleen de houder of de admin mag dit.' };
    }

    if (actie === 'verwijderen') {
      if (item.status !== 'beschikbaar') {
        return { ok: false, error: 'Alleen een beschikbare anytimer kan worden verwijderd.' };
      }
      return { ok: true };
    }

    if (actie === 'inzetten') {
      if (item.status !== 'beschikbaar') {
        return { ok: false, error: 'Alleen een beschikbare anytimer kan worden ingezet.' };
      }
      return { ok: true };
    }

    if (actie === 'afronden' || actie === 'annuleren') {
      if (item.status !== 'ingezet') {
        return { ok: false, error: 'Alleen een ingezette anytimer kan worden afgerond of geannuleerd.' };
      }
      return { ok: true };
    }

    return { ok: false, error: 'Onbekende actie.' };
  }

  return {
    berekenMijnAnytimers: berekenMijnAnytimers,
    berekenOpMij: berekenOpMij,
    berekenHuisMatrix: berekenHuisMatrix,
    simuleerEenmaligeOmwisseling: simuleerEenmaligeOmwisseling,
    valideerAnytimerActie: valideerAnytimerActie
  };
});
