(function (global) {
  'use strict';

  var SD = global.SD || {};
  var cachedData = null;
  var selectedMonthKey = null;

  function esc(str) {
    return SD.utils.escapeHtml(str);
  }

  function buildMonthList(data) {
    if (!data) return [];
    var list = [];
    var afgesloten = data.afgesloten_maanden || [];
    var lopend = data.lopende_maand || null;
    var lopendAlAfgesloten = false;
    if (lopend) {
      for (var i = 0; i < afgesloten.length; i++) {
        if (afgesloten[i].maand_sleutel === lopend.maand_sleutel) {
          lopendAlAfgesloten = true;
          break;
        }
      }
      if (!lopendAlAfgesloten) list.push(lopend);
    }
    for (var j = 0; j < afgesloten.length; j++) list.push(afgesloten[j]);
    return list;
  }

  function renderHtml() {
    var months = buildMonthList(cachedData);
    var active = months.find(function (m) { return m.maand_sleutel === selectedMonthKey; }) || months[0] || null;
    if (active) selectedMonthKey = active.maand_sleutel;

    var pills = months.map(function (mo) {
      var shortLbl = String(mo.maand_naam || '').slice(0, 3);
      return '<button type="button" data-jaar-month="' + esc(mo.maand_sleutel) + '" aria-pressed="' + (active && mo.maand_sleutel === active.maand_sleutel ? 'true' : 'false') + '">' +
        esc(shortLbl) +
      '</button>';
    }).join('');

    if (!active) {
      return SD.dsUi.renderEmptyState('chart-bar', 'Nog geen overzichten', 'Zodra er geturfd is, zie je dat hier.');
    }

    var hgColorMap = {};
    var dash = SD.offline ? SD.offline.getEffectiveState() : null;
    ((dash && dash.huisgenoten) || []).forEach(function (h) { hgColorMap[h.naam] = h.kleur; });

    var rows = (active.regels || []).map(function (reg) {
      var deel = SD.utils.activiteitenDeelCenten(reg);
      var col = hgColorMap[reg.huisgenoot_naam] || '#888';
      return (
        '<div class="ds-row">' +
          SD.dsIcons.person(reg.huisgenoot_naam, col) +
          '<span class="grow">' +
            '<span class="ds-item lijn">' + esc(reg.huisgenoot_naam) + '</span>' +
            '<span class="ds-sub">' + (reg.totaal_aantal || 0) + ' drankjes' + (deel ? ', ' + esc(SD.utils.formatEuro(deel)) + ' huisactiviteiten' : '') + '</span>' +
          '</span>' +
          '<span class="ds-item num">' + esc(SD.utils.formatEuro(reg.totaal_centen || 0)) + '</span>' +
        '</div>'
      );
    }).join('');

    // Zonder migration_r07.sql verdeelt de lopende maand nog niets.
    var alVerdeeld = (active.regels || []).some(function (r) { return SD.utils.activiteitenDeelCenten(r) > 0; });
    var haTot = active.huisactiviteiten_totaal || null;
    if (haTot && (haTot.totaal_aantal > 0 || haTot.totaal_centen > 0)) {
      rows +=
        '<div class="ds-row">' +
          SD.dsIcons.tile('confetti', 'b') +
          '<span class="grow">' +
            '<span class="ds-item lijn">Huisactiviteiten</span>' +
            '<span class="ds-sub">' + (!active.is_lopend ? 'Gedeeld over deelnemers' : (alVerdeeld ? 'Gedeeld door wie meedrinkt' : 'Wordt gedeeld aan het eind van de maand')) + '</span>' +
          '</span>' +
          '<span class="ds-item num">' + esc(SD.utils.formatEuro(haTot.totaal_centen || 0)) + '</span>' +
        '</div>';
    }

    return (
      '<div class="ds-chips one" role="group" aria-label="Kies maand">' + pills + '</div>' +
      '<p class="ds-sub mt">' + (active.is_lopend ? 'Loopt nog' : 'Afgesloten') + ' · Totaal ' + esc(SD.utils.formatEuro(active.totaal_centen || 0)) + '</p>' +
      '<div class="mt">' + rows + '</div>'
    );
  }

  function bindEvents(body) {
    if (!body) return;
    body.querySelectorAll('[data-jaar-month]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        selectedMonthKey = btn.getAttribute('data-jaar-month');
        SD.dsUi.updatePanelContent(renderHtml(), bindEvents);
      });
    });
  }

  function open() {
    if (!SD.app || !SD.app.isOnline()) {
      SD.dsUi.showToast('Jaaroverzicht heeft een internetverbinding nodig.');
      return;
    }

    SD.dsUi.openPanel({
      title: 'Dit jaar',
      html: '<div class="ds-skel" style="height:44px;border-radius:22px"></div><div class="ds-skel" style="height:260px;margin-top:14px"></div>'
    });

    SD.api.fetchJaaroverzicht()
      .then(function (data) {
        cachedData = data;
        var months = buildMonthList(data);
        selectedMonthKey = months.length ? months[0].maand_sleutel : null;
        SD.dsUi.updatePanelContent(renderHtml(), bindEvents);
      })
      .catch(function (err) {
        SD.dsUi.updatePanelContent(
          SD.dsUi.renderEmptyState('wifi', 'Laden lukt niet', (err && err.message) || 'Probeer het zo nog eens.')
        );
      });
  }

  SD.jaaroverzicht = { open: open };
  global.SD = SD;
})(window);
