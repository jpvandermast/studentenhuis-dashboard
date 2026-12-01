(function (global) {
  'use strict';

  var SD = global.SD || {};
  var cachedData = null;
  var selectedMonthKey = null;

  function open() {
    if (!SD.app.isOnline()) {
      SD.utils.showToast('Jaaroverzicht heeft een internetverbinding nodig.', 'error');
      return;
    }

    var loadingHtml =
      '<div class="modal-header">' +
        '<h2 class="modal-title">Jaaroverzicht — Huize Simba</h2>' +
        '<button type="button" class="modal-close" id="jaar-close-btn">Sluiten</button>' +
      '</div>' +
      '<div class="modal-body" style="padding:36px;text-align:center;color:var(--text-secondary);">' +
        'Overzicht ophalen…' +
      '</div>';

    SD.app.openModal(loadingHtml, 'modal-wide');
    document.getElementById('jaar-close-btn').addEventListener('click', SD.app.closeModal);

    SD.api
      .fetchJaaroverzicht()
      .then(function (data) {
        cachedData = data;
        var allMonths = buildMonthList(data);
        selectedMonthKey = allMonths.length ? allMonths[0].maand_sleutel : null;
        renderModal();
      })
      .catch(function (err) {
        var errHtml =
          '<div class="modal-header">' +
            '<h2 class="modal-title">Jaaroverzicht — Huize Simba</h2>' +
            '<button type="button" class="modal-close" id="jaar-close-btn">Sluiten</button>' +
          '</div>' +
          '<div class="modal-body"><div class="form-error">Kon jaaroverzicht niet ophalen: ' +
            SD.utils.escapeHtml(err.message || '') +
          '</div></div>';
        SD.app.openModal(errHtml, 'modal-wide');
        document.getElementById('jaar-close-btn').addEventListener('click', SD.app.closeModal);
      });
  }

  function buildMonthList(data) {
    if (!data) return [];
    var list = [];
    var afgesloten = data.afgesloten_maanden || [];
    var lopend = data.lopende_maand || null;

    // Zet lopende maand vooraan tenzij die al bij afgesloten zit
    var lopendAlAfgesloten = false;
    if (lopend) {
      for (var i = 0; i < afgesloten.length; i++) {
        if (afgesloten[i].maand_sleutel === lopend.maand_sleutel) {
          lopendAlAfgesloten = true;
          break;
        }
      }
      if (!lopendAlAfgesloten) {
        list.push(lopend);
      }
    }

    for (var j = 0; j < afgesloten.length; j++) {
      list.push(afgesloten[j]);
    }
    return list;
  }

  function renderModal() {
    var months = buildMonthList(cachedData);
    var active = null;
    for (var i = 0; i < months.length; i++) {
      if (months[i].maand_sleutel === selectedMonthKey) {
        active = months[i];
        break;
      }
    }
    if (!active && months.length) {
      active = months[0];
      selectedMonthKey = active.maand_sleutel;
    }

    // Jaartotaal berekenen over afgesloten maanden (laatste 12 maanden)
    var jaarStuks = 0;
    var jaarCenten = 0;
    var afgesloten = (cachedData && cachedData.afgesloten_maanden) || [];
    for (var a = 0; a < afgesloten.length; a++) {
      jaarStuks += afgesloten[a].totaal_aantal || 0;
      jaarCenten += afgesloten[a].totaal_centen || 0;
    }

    var pillsHtml = '';
    for (var m = 0; m < months.length; m++) {
      var mo = months[m];
      var label = SD.utils.capitalize(mo.maand_naam || '') + ' ' + mo.jaar + (mo.is_lopend ? ' (nu)' : '');
      pillsHtml +=
        '<button type="button" class="month-pill' + (active && mo.maand_sleutel === active.maand_sleutel ? ' is-active' : '') + '"' +
        ' data-jaar-month="' + SD.utils.escapeHtml(mo.maand_sleutel) + '">' +
          SD.utils.escapeHtml(label) +
        '</button>';
    }

    var tableHtml = '';
    if (active) {
      var regels = active.regels || [];
      var rowsHtml = '';
      for (var r = 0; r < regels.length; r++) {
        var reg = regels[r];
        var prodParts = [];
        var pp = reg.per_product || [];
        for (var p = 0; p < pp.length; p++) {
          prodParts.push(pp[p].aantal + '× ' + pp[p].product_naam);
        }
        var actDet = reg.activiteiten_detail || [];
        for (var ad = 0; ad < actDet.length; ad++) {
          prodParts.push(actDet[ad].titel + ' (' + SD.utils.formatEuro(actDet[ad].mijn_centen || 0) + ')');
        }
        var prodDesc = prodParts.length ? prodParts.join(', ') : '—';
        rowsHtml +=
          '<tr>' +
            '<td><strong>' + SD.utils.escapeHtml(reg.huisgenoot_naam) + '</strong></td>' +
            '<td style="color:var(--text-secondary);">' + SD.utils.escapeHtml(prodDesc) + '</td>' +
            '<td class="num tabular">' + (reg.totaal_aantal || 0) + '</td>' +
            '<td class="num tabular"><strong>' + SD.utils.escapeHtml(SD.utils.formatEuro(reg.totaal_centen || 0)) + '</strong></td>' +
          '</tr>';
      }

      // Eis F5: eigen regel "Huisactiviteiten" in het jaaroverzicht
      var haTot = active.huisactiviteiten_totaal || null;
      if (haTot && (haTot.totaal_aantal > 0 || haTot.totaal_centen > 0)) {
        rowsHtml +=
          '<tr class="r01-jaar-act-row">' +
            '<td><strong>Huisactiviteiten</strong></td>' +
            '<td style="color:var(--text-secondary);">' + (active.is_lopend ? 'Wordt bij maandafsluiting verdeeld over deelnemers' : 'Gedeeld over deelnemers (inbegrepen in bedragen hierboven)') + '</td>' +
            '<td class="num tabular">' + (haTot.totaal_aantal || 0) + '</td>' +
            '<td class="num tabular"><strong>' + SD.utils.escapeHtml(SD.utils.formatEuro(haTot.totaal_centen || 0)) + '</strong></td>' +
          '</tr>';
      }

      var badge = active.is_lopend
        ? '<span class="tag tag-orange">Lopende maand (live)</span>'
        : '<span class="tag tag-green">Afgesloten</span>';

      tableHtml =
        '<div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;margin-bottom:10px;">' +
          '<h3 class="admin-section-title" style="margin:0;">' +
            SD.utils.escapeHtml(SD.utils.capitalize(active.maand_naam || '') + ' ' + active.jaar) + ' ' + badge +
          '</h3>' +
          '<div style="font-size:14px;color:var(--text-secondary);">' +
            'Totaal: <strong style="color:var(--orange-bright);">' + SD.utils.escapeHtml(SD.utils.formatEuro(active.totaal_centen || 0)) + '</strong>' +
            ' (' + (active.totaal_aantal || 0) + ' producten)' +
          '</div>' +
        '</div>' +
        '<table class="summary-table">' +
          '<thead>' +
            '<tr>' +
              '<th>Huisgenoot</th>' +
              '<th>Producten</th>' +
              '<th class="num">Aantal</th>' +
              '<th class="num">Bedrag</th>' +
            '</tr>' +
          '</thead>' +
          '<tbody>' + rowsHtml + '</tbody>' +
          '<tfoot>' +
            '<tr>' +
              '<td colspan="2">Totaal ' + SD.utils.escapeHtml(active.maand_naam || '') + '</td>' +
              '<td class="num tabular">' + (active.totaal_aantal || 0) + '</td>' +
              '<td class="num tabular">' + SD.utils.escapeHtml(SD.utils.formatEuro(active.totaal_centen || 0)) + '</td>' +
            '</tr>' +
          '</tfoot>' +
        '</table>';
    }

    var summaryStrip = afgesloten.length > 0
      ? '<div class="admin-card" style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;margin-bottom:14px;">' +
          '<div style="font-size:14px;color:var(--text-secondary);">Laatste ' + afgesloten.length + ' afgesloten ' + (afgesloten.length === 1 ? 'maand' : 'maanden') + '</div>' +
          '<div class="tabular" style="font-size:16px;font-weight:800;color:var(--orange-bright);">' +
            SD.utils.escapeHtml(SD.utils.formatEuro(jaarCenten)) + ' · ' + jaarStuks + ' producten' +
          '</div>' +
        '</div>'
      : '<p class="form-help" style="margin:0 0 12px 0;">Er zijn nog geen afgesloten maanden. Na elke automatische maandafsluiting op de 1e verschijnt die maand hier (tot 12 maanden terug).</p>';

    var html =
      '<div class="modal-header">' +
        '<h2 class="modal-title">Jaaroverzicht — Huize Simba</h2>' +
        '<button type="button" class="modal-close" id="jaar-close-btn">Sluiten</button>' +
      '</div>' +
      '<div class="modal-body">' +
        summaryStrip +
        '<div class="month-pill-bar" id="jaar-month-pills">' + pillsHtml + '</div>' +
        tableHtml +
      '</div>';

    SD.app.openModal(html, 'modal-wide');
    document.getElementById('jaar-close-btn').addEventListener('click', SD.app.closeModal);

    var pillBar = document.getElementById('jaar-month-pills');
    if (pillBar) {
      pillBar.addEventListener('click', function (e) {
        var btn = e.target.closest('[data-jaar-month]');
        if (!btn) return;
        selectedMonthKey = btn.getAttribute('data-jaar-month');
        renderModal();
      });
    }
  }

  function initJaaroverzicht() {
    var btn = document.getElementById('btn-open-jaaroverzicht');
    if (btn) {
      btn.classList.remove('hidden');
      btn.addEventListener('click', open);
    }
  }

  SD.jaaroverzicht = {
    open: open
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initJaaroverzicht);
  } else {
    initJaaroverzicht();
  }

  global.SD = SD;
})(window);
