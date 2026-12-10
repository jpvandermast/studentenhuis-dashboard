/* ============================================================================
   Huize Simba — MacBook Beheerweergave (alleen toegankelijk na admin login)
   Brede 2-koloms indeling: zijbalk met alle beheeronderdelen + ruim werkgebied.
   ============================================================================ */

(function (global) {
  'use strict';

  var SD = global.SD || {};
  var activeSection = 'overzicht';

  function getNavGroups() {
    var dash = SD.offline ? SD.offline.getEffectiveState() : null;
    var voorraadActief = SD.productKeuze ? SD.productKeuze.isVoorraadActief(dash) : !!(dash && dash.voorraad_bijhouden === true);
    return [
      {
        title: 'Algemeen',
        items: [
          { id: 'overzicht', label: 'Overzicht' },
          { id: 'huisgenoten', label: 'Huisgenoten & accounts' },
          { id: 'boodschappen', label: 'Boodschappenlijst' }
        ]
      },
      {
        title: 'Turven & huis',
        items: [
          { id: 'producten', label: voorraadActief ? 'Producten & voorraad' : 'Producten' },
          { id: 'correcties', label: 'Correcties & turven' },
          { id: 'maandafsluiting', label: 'Maandafsluiting & e-mail' },
          { id: 'anytimers', label: 'Anytimers' },
          { id: 'baktijden', label: 'Bak-tijden' }
        ]
      },
      {
        title: 'Rooster & agenda',
        items: [
          { id: 'huistaken', label: 'Rooster & taken' },
          { id: 'ruilen', label: 'Ruilen (admin)' },
          { id: 'activiteiten', label: 'Huisactiviteiten' }
        ]
      },
      {
        title: 'Systeem',
        items: [
          { id: 'meldingen', label: 'Meldingen' },
          { id: 'instellingen', label: 'Instellingen' }
        ]
      }
    ];
  }

  function getFlatNavItems() {
    var out = [];
    getNavGroups().forEach(function (g) {
      g.items.forEach(function (it) { out.push(it); });
    });
    return out;
  }

  function render() {
    var shell = document.getElementById('macbook-shell');
    if (!shell) return;

    var auth = SD.settings ? SD.settings.getAuthState() : {};
    if (!auth.isAdmin) {
      shell.innerHTML = '';
      return;
    }

    var navHtml = getNavGroups().map(function (group) {
      var itemsHtml = group.items.map(function (item) {
        var isAct = activeSection === item.id;
        return '<button type="button" class="macbook-nav-btn' + (isAct ? ' is-active' : '') + '" data-mb-nav="' + item.id + '"' +
          (isAct ? ' aria-current="page"' : '') + '>' +
          SD.utils.escapeHtml(item.label) +
        '</button>';
      }).join('');
      return (
        '<div class="macbook-nav-group">' +
          '<div class="macbook-nav-group-title">' + SD.utils.escapeHtml(group.title) + '</div>' +
          itemsHtml +
        '</div>'
      );
    }).join('');

    shell.innerHTML =
      '<aside class="macbook-sidebar">' +
        '<div class="macbook-brand">' +
          '<h1>Huize Simba</h1>' +
          '<span>MacBook Beheer · ' + SD.utils.escapeHtml(auth.email || 'Admin') + '</span>' +
        '</div>' +
        navHtml +
      '</aside>' +
      '<main class="macbook-main" id="macbook-main-area"></main>';

    shell.querySelectorAll('[data-mb-nav]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        activeSection = btn.getAttribute('data-mb-nav');
        render();
      });
    });

    var main = document.getElementById('macbook-main-area');
    renderActiveSection(main);
  }

  function renderActiveSection(main) {
    if (!main) return;
    if (SD.admin && SD.admin.clearInlineHost) SD.admin.clearInlineHost();

    if (activeSection === 'instellingen') {
      main.innerHTML = '<h2 class="task-title-lg" style="font-size:26px;margin-bottom:16px;">Instellingen</h2><div id="mb-settings-root"></div>';
      if (SD.settings && SD.settings.renderSettingsPage) {
        SD.settings.renderSettingsPage(document.getElementById('mb-settings-root'), SD.huistaken ? SD.huistaken.getState() : null);
      }
      return;
    }

    if (activeSection === 'overzicht') {
      renderOverzicht(main);
      return;
    }

    if (activeSection === 'ruilen') {
      renderRuilenSection(main);
      return;
    }

    // Alle overige secties hergebruiken direct de uitgebreide admin-tabbladen
    var titleItem = getFlatNavItems().find(function (n) { return n.id === activeSection; });
    main.innerHTML =
      '<h2 class="task-title-lg" style="font-size:26px;margin-bottom:16px;">' + SD.utils.escapeHtml(titleItem ? titleItem.label : 'Beheer') + '</h2>' +
      '<div id="mb-admin-inline"></div>';
    if (SD.admin && SD.admin.renderTabInto) {
      SD.admin.renderTabInto(document.getElementById('mb-admin-inline'), activeSection);
    }
  }

  function renderOverzicht(main) {
    var dash = SD.offline ? SD.offline.getEffectiveState() : null;
    var ht = SD.huistaken ? SD.huistaken.getState() : null;

    var maandTotaal = (dash && dash.maandtotaal) || { totaal_aantal: 0, totaal_centen: 0 };
    var voorraadActief = SD.productKeuze ? SD.productKeuze.isVoorraadActief(dash) : !!(dash && dash.voorraad_bijhouden === true);
    var producten = (dash && dash.producten) || [];
    var lowCount = producten.filter(function (p) { return p.voorraad <= p.lage_voorraad_drempel; }).length;
    var openReqs = ((ht && ht.ruilverzoeken) || []).filter(function (r) { return r.status === 'open'; }).length;
    var actCount = ((ht && ht.activiteiten) || []).length;

    main.innerHTML =
      '<h2 class="task-title-lg" style="font-size:26px;margin-bottom:16px;">Beheeroverzicht</h2>' +
      '<div class="macbook-stat-grid">' +
        '<div class="macbook-stat-card">' +
          '<div class="macbook-stat-label">Maandtotaal turven</div>' +
          '<div class="macbook-stat-value tabular">' + SD.utils.escapeHtml(SD.utils.formatEuro(maandTotaal.totaal_centen)) + '</div>' +
          '<div class="admin-item-meta">' + maandTotaal.totaal_aantal + ' drankjes deze maand</div>' +
        '</div>' +
        (voorraadActief
          ? '<div class="macbook-stat-card">' +
              '<div class="macbook-stat-label">Voorraad waarschuwingen</div>' +
              '<div class="macbook-stat-value tabular" style="color:' + (lowCount > 0 ? 'var(--amber)' : 'var(--green)') + ';">' + lowCount + '</div>' +
              '<div class="admin-item-meta">' + (lowCount > 0 ? 'Product(en) bijna op of op' : 'Alles op voorraad') + '</div>' +
            '</div>'
          : '') +
        '<div class="macbook-stat-card">' +
          '<div class="macbook-stat-label">Open ruilverzoeken</div>' +
          '<div class="macbook-stat-value tabular">' + openReqs + '</div>' +
          '<div class="admin-item-meta">Wachten op goedkeuring</div>' +
        '</div>' +
        '<div class="macbook-stat-card">' +
          '<div class="macbook-stat-label">Huisactiviteiten</div>' +
          '<div class="macbook-stat-value tabular">' + actCount + '</div>' +
          '<div class="admin-item-meta">In de gedeelde agenda</div>' +
        '</div>' +
      '</div>' +
      '<div class="admin-card">' +
        '<h3 class="admin-section-title">Snelle acties</h3>' +
        '<div style="display:flex;gap:10px;flex-wrap:wrap;">' +
          '<button type="button" class="btn btn-primary" id="mb-quick-swap">Admin-ruil uitvoeren (12 weken)</button>' +
          '<button type="button" class="btn" id="mb-quick-act">Huisactiviteit toevoegen</button>' +
          '<button type="button" class="btn" id="mb-quick-jaar">Jaaroverzicht bekijken</button>' +
          '<button type="button" class="btn" id="mb-quick-close">Naar Maandafsluiting</button>' +
        '</div>' +
      '</div>';

    main.querySelector('#mb-quick-swap').addEventListener('click', function () {
      if (SD.huistaken && SD.huistaken.openSwapWizard) SD.huistaken.openSwapWizard({ isAdmin: true });
    });
    main.querySelector('#mb-quick-act').addEventListener('click', function () {
      activeSection = 'activiteiten';
      render();
    });
    main.querySelector('#mb-quick-jaar').addEventListener('click', function () {
      if (SD.jaaroverzicht && SD.jaaroverzicht.open) SD.jaaroverzicht.open();
    });
    main.querySelector('#mb-quick-close').addEventListener('click', function () {
      activeSection = 'maandafsluiting';
      render();
    });
  }

  function renderRuilenSection(main) {
    var ht = SD.huistaken ? SD.huistaken.getState() : null;
    var hgMap = {};
    ((ht && ht.huisgenoten) || []).forEach(function (h) { hgMap[h.id] = h.naam; });
    var verzoeken = (ht && ht.ruilverzoeken) || [];

    var listHtml = verzoeken.map(function (rv) {
      var a = hgMap[rv.aanvrager_id] || '?';
      var b = hgMap[rv.ontvanger_id] || '?';
      var items = Array.isArray(rv.items) ? rv.items : [];
      var summary = items.map(function (it) {
        return (hgMap[it.van_huisgenoot_id] || '?') + ' → ' + (hgMap[it.naar_huisgenoot_id] || '?') +
          ' (ma ' + SD.roosterEngine.formatShortDutchDate(it.week_maandag) + ': ' + (it.taak_naam || 'taak') + ')';
      }).join(' · ');
      return (
        '<div class="admin-list-item">' +
          '<div class="admin-item-main">' +
            '<div>' +
              '<div class="admin-item-title">' +
                SD.utils.escapeHtml(a + ' ↔ ' + b) +
                (rv.is_admin_ruil ? '<span class="tag tag-orange">Admin-ruil</span>' : '') +
                '<span class="tag tag-muted">' + SD.utils.escapeHtml(rv.status) + '</span>' +
              '</div>' +
              '<div class="admin-item-meta">' + SD.utils.escapeHtml(summary || '—') + '</div>' +
            '</div>' +
          '</div>' +
        '</div>'
      );
    }).join('');

    main.innerHTML =
      '<h2 class="task-title-lg" style="font-size:26px;margin-bottom:16px;">Ruilen als admin</h2>' +
      '<div class="admin-card">' +
        '<p class="form-help" style="margin:0 0 12px 0;">Als admin kies je beide huisgenoten en taken uit de komende 12 weken. Er is geen goedkeuring nodig: de ruil staat meteen vast en beide huisgenoten krijgen een melding.</p>' +
        '<button type="button" class="btn btn-primary" id="mb-start-admin-swap">Nieuwe admin-ruil starten</button>' +
      '</div>' +
      '<h3 class="admin-section-title">Recente ruilverzoeken &amp; admin-ruilen (' + verzoeken.length + ')</h3>' +
      (listHtml || '<p style="color:var(--text-muted);">Nog geen ruilverzoeken.</p>');

    main.querySelector('#mb-start-admin-swap').addEventListener('click', function () {
      if (SD.huistaken && SD.huistaken.openSwapWizard) SD.huistaken.openSwapWizard({ isAdmin: true });
    });
  }

  SD.macbook = {
    render: render
  };

  global.SD = SD;
})(window);
