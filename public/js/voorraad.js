(function (global) {
  'use strict';

  var SD = global.SD || {};
  var selectedVoorraadProductId = null;

  function renderWidget(state) {
    var widget = document.getElementById('voorraad-widget');
    if (!widget) return;

    var voorraadActief = SD.productKeuze ? SD.productKeuze.isVoorraadActief(state) : !!(state && state.voorraad_bijhouden === true);
    var producten = (state && state.producten) || [];
    if (!voorraadActief || !producten.length) {
      widget.classList.add('hidden');
      widget.innerHTML = '';
      return;
    }

    widget.classList.remove('hidden');

    var rowsHtml = '';
    var hasLow = false;
    var hasEmpty = false;

    for (var i = 0; i < producten.length; i++) {
      var p = producten[i];
      var isEmpty = p.voorraad <= 0;
      var isLow = !isEmpty && p.voorraad <= p.lage_voorraad_drempel;
      if (isEmpty) hasEmpty = true;
      if (isLow) hasLow = true;

      var rowCls = 'voorraad-row' + (isEmpty ? ' is-empty' : (isLow ? ' is-low' : ''));
      var badgeHtml = '';
      if (isEmpty) {
        badgeHtml = '<span class="voorraad-badge">Op</span>';
      } else if (isLow) {
        badgeHtml = '<span class="voorraad-badge">Bijna op</span>';
      }

      rowsHtml +=
        '<div class="' + rowCls + '">' +
          '<div class="voorraad-left">' +
            '<span class="voorraad-name">' + SD.utils.escapeHtml(p.naam) + '</span>' +
            badgeHtml +
          '</div>' +
          '<span class="voorraad-count tabular">' + p.voorraad + '</span>' +
        '</div>';
    }

    var alertNote = '';
    if (hasEmpty || hasLow) {
      alertNote =
        '<div style="font-size:12px;font-weight:700;color:' + (hasEmpty ? '#FCA5A5' : '#FDE68A') + ';margin-bottom:8px;">' +
          (hasEmpty ? 'Let op: een product is op!' : 'Let op: voorraad is bijna op.') +
        '</div>';
    }

    widget.innerHTML =
      '<h2 class="widget-label">Totale voorraad</h2>' +
      alertNote +
      '<div class="voorraad-list">' + rowsHtml + '</div>' +
      '<button type="button" class="btn-sidebar-action btn-sidebar-primary" id="btn-open-voorraad">' +
        'Voorraad aanvullen' +
      '</button>';

    var openBtn = document.getElementById('btn-open-voorraad');
    if (openBtn) {
      openBtn.addEventListener('click', function () {
        openModal();
      });
    }
  }

  function getQuickAmounts(product) {
    var pack = (product && product.standaard_verpakking) || 24;
    if (pack === 24) {
      return [
        { amount: 24, label: '1 krat' },
        { amount: 48, label: '2 kratten' },
        { amount: 12, label: 'half krat' },
        { amount: 6, label: 'sixpack' }
      ];
    }
    if (pack === 12) {
      return [
        { amount: 12, label: '1 verpakking' },
        { amount: 24, label: '2 verpakkingen' },
        { amount: 6, label: 'sixpack' },
        { amount: 1, label: 'los' }
      ];
    }
    var list = [
      { amount: pack, label: '1x standaard' },
      { amount: pack * 2, label: '2x standaard' },
      { amount: 6, label: '6 stuks' },
      { amount: 1, label: 'los' }
    ];
    // Voorkom dubbele aantallen
    var seen = {};
    var unique = [];
    for (var i = 0; i < list.length; i++) {
      if (!seen[list[i].amount] && list[i].amount <= 500) {
        seen[list[i].amount] = true;
        unique.push(list[i]);
      }
    }
    return unique;
  }

  function submitAddVoorraad(product, amount) {
    if (!product || !amount || amount < 1 || amount > 500) {
      SD.utils.showToast('Kies een aantal tussen 1 en 500.', 'error');
      return;
    }

    var item = {
      type: 'voorraad',
      client_id: SD.utils.generateUuid(),
      product_id: product.id,
      product_naam: product.naam,
      aantal: amount,
      notitie: 'Aangevuld op tablet',
      created_at: new Date().toISOString()
    };

    if (!SD.app.isOnline()) {
      SD.offline.enqueuePending(item);
      SD.app.renderAll();
      SD.utils.showToast('+' + amount + ' ' + product.naam + ' bewaard (wordt verstuurd zodra er wifi is)', 'info');
      renderModalContent();
      return;
    }

    SD.offline.addInFlight(item);
    SD.app.renderAll();
    renderModalContent();

    SD.api
      .addVoorraad(product.id, amount, 'Aangevuld op tablet')
      .then(function (res) {
        SD.offline.removeInFlight(item.client_id);
        SD.utils.showToast(
          '+' + amount + ' ' + product.naam + ' toegevoegd (nu ' + res.nieuwe_voorraad + ' op voorraad)',
          'success'
        );
        return SD.app.refreshState(true).then(function () {
          if (!document.getElementById('modal-root').classList.contains('hidden')) {
            renderModalContent();
          }
        });
      })
      .catch(function (err) {
        SD.offline.removeInFlight(item.client_id);
        if (SD.utils.isNetworkError(err)) {
          SD.app.setOnline(false);
          SD.offline.enqueuePending(item);
          SD.app.renderAll();
          SD.utils.showToast('Offline bewaard: +' + amount + ' ' + product.naam, 'info');
        } else {
          SD.app.renderAll();
          SD.utils.showToast(err.message || 'Voorraad toevoegen mislukt.', 'error');
        }
      });
  }

  function renderModalContent() {
    var state = SD.offline.getEffectiveState();
    var producten = (state && state.producten) || [];
    if (!producten.length) {
      SD.app.closeModal();
      return;
    }

    var selected = null;
    for (var i = 0; i < producten.length; i++) {
      if (producten[i].id === selectedVoorraadProductId) {
        selected = producten[i];
        break;
      }
    }
    if (!selected) {
      // Kies standaard het eerste product met lage voorraad, anders het eerste product
      selected = producten[0];
      for (var k = 0; k < producten.length; k++) {
        if (producten[k].voorraad <= producten[k].lage_voorraad_drempel) {
          selected = producten[k];
          break;
        }
      }
      selectedVoorraadProductId = selected.id;
    }

    var prodPillsHtml = '';
    for (var pIdx = 0; pIdx < producten.length; pIdx++) {
      var p = producten[pIdx];
      var isAct = p.id === selected.id;
      prodPillsHtml +=
        '<button type="button" class="month-pill' + (isAct ? ' is-active' : '') + '"' +
        ' data-voorraad-prod="' + SD.utils.escapeHtml(p.id) + '">' +
          SD.utils.escapeHtml(p.naam) + ' (' + p.voorraad + ')' +
        '</button>';
    }

    var quickAmounts = getQuickAmounts(selected);
    var quickHtml = '';
    for (var q = 0; q < quickAmounts.length; q++) {
      quickHtml +=
        '<button type="button" class="voorraad-quick-btn tabular" data-quick-add="' + quickAmounts[q].amount + '">' +
          '+' + quickAmounts[q].amount +
          '<span>' + SD.utils.escapeHtml(quickAmounts[q].label) + '</span>' +
        '</button>';
    }

    var statusMsg = '';
    if (selected.voorraad <= 0) {
      statusMsg = '<span class="tag tag-red">Op</span>';
    } else if (selected.voorraad <= selected.lage_voorraad_drempel) {
      statusMsg = '<span class="tag tag-amber">Bijna op</span>';
    } else {
      statusMsg = '<span class="tag tag-green">Op voorraad</span>';
    }

    var html =
      '<div class="modal-header">' +
        '<h2 class="modal-title">Voorraad aanvullen</h2>' +
        '<button type="button" class="modal-close" id="voorraad-close-btn">Sluiten</button>' +
      '</div>' +
      '<div class="modal-body">' +
        '<p class="form-help" style="margin:0 0 12px 0;">Nieuwe krat of tray gehaald? Kies het product en tik op het aantal. Dit telt op bij de totale voorraad (geen login nodig).</p>' +
        '<div class="month-pill-bar" id="voorraad-prod-pills">' + prodPillsHtml + '</div>' +
        '<div class="admin-card" style="display:flex;align-items:center;justify-content:space-between;">' +
          '<div>' +
            '<div style="font-size:13px;color:var(--text-secondary);">Huidige totale voorraad</div>' +
            '<div style="font-size:20px;font-weight:700;">' + SD.utils.escapeHtml(selected.naam) + ' ' + statusMsg + '</div>' +
          '</div>' +
          '<div class="tabular" style="font-family:var(--font-display);font-size:38px;font-weight:700;color:var(--accent-hover);">' + selected.voorraad + '</div>' +
        '</div>' +
        '<div class="voorraad-quick-grid" id="voorraad-quick-grid">' + quickHtml + '</div>' +
        '<form id="voorraad-custom-form" class="admin-card">' +
          '<label class="form-label" for="voorraad-custom-input">Of voeg een eigen aantal toe</label>' +
          '<div style="display:flex;align-items:center;">' +
            '<input class="form-input tabular" id="voorraad-custom-input" type="number" min="1" max="500" placeholder="Aantal" style="margin-right:10px;">' +
            '<button type="submit" class="btn btn-primary" style="white-space:nowrap;">Aantal toevoegen</button>' +
          '</div>' +
        '</form>' +
      '</div>';

    SD.app.openModal(html, '');

    document.getElementById('voorraad-close-btn').addEventListener('click', SD.app.closeModal);

    document.getElementById('voorraad-prod-pills').addEventListener('click', function (e) {
      var pill = e.target.closest('[data-voorraad-prod]');
      if (!pill) return;
      selectedVoorraadProductId = pill.getAttribute('data-voorraad-prod');
      renderModalContent();
    });

    document.getElementById('voorraad-quick-grid').addEventListener('click', function (e) {
      var btn = e.target.closest('[data-quick-add]');
      if (!btn) return;
      var amount = parseInt(btn.getAttribute('data-quick-add'), 10);
      submitAddVoorraad(selected, amount);
    });

    document.getElementById('voorraad-custom-form').addEventListener('submit', function (e) {
      e.preventDefault();
      var input = document.getElementById('voorraad-custom-input');
      var amount = parseInt(input.value, 10);
      if (isNaN(amount) || amount < 1 || amount > 500) {
        SD.utils.showToast('Vul een aantal in tussen 1 en 500.', 'error');
        return;
      }
      input.value = '';
      submitAddVoorraad(selected, amount);
    });
  }

  function openModal() {
    var state = SD.offline && SD.offline.getEffectiveState ? SD.offline.getEffectiveState() : null;
    var voorraadActief = SD.productKeuze ? SD.productKeuze.isVoorraadActief(state) : !!(state && state.voorraad_bijhouden === true);
    if (!voorraadActief) return;
    selectedVoorraadProductId = null;
    renderModalContent();
  }

  SD.voorraad = {
    renderWidget: renderWidget,
    openModal: openModal
  };

  global.SD = SD;
})(window);
