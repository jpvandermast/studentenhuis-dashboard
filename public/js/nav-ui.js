/* ============================================================================
   Huize Simba — Herbruikbare navigatiecomponenten (Onderbalk & Segmentbalk)
   Eén plek voor opbouw, ARIA-attributen en actieve markering (B1, B4, B9).
   ============================================================================ */

(function (global) {
  'use strict';

  var SD = global.SD || {};

  var PHONE_TABS = [
    {
      id: 'vandaag',
      label: 'Vandaag',
      icon: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 10.5L12 3l9 7.5"/><path d="M5 9.5V20a1 1 0 0 0 1 1h4v-6h4v6h4a1 1 0 0 0 1-1V9.5"/></svg>'
    },
    {
      id: 'turven',
      label: 'Turven',
      // Exact zelfde biertje-icoon als in r02 (eis B4)
      icon: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M17 11h1a3 3 0 0 1 0 6h-1"/><path d="M5 10v9a2 2 0 0 0 2 2h8a2 2 0 0 0 2-2v-9"/><path d="M5 10a3 3 0 0 1 2.2-2.9A3.5 3.5 0 0 1 11 4a3.5 3.5 0 0 1 3.4 2.6A2.8 2.8 0 0 1 17 10Z"/><line x1="9" y1="14" x2="9" y2="17"/><line x1="13" y1="14" x2="13" y2="17"/></svg>'
    },
    {
      id: 'taken',
      label: 'Taken',
      icon: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 11l3 3L22 4"/><path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11"/></svg>'
    },
    {
      id: 'agenda',
      label: 'Agenda',
      // Exact zelfde agenda-icoon als in r02 (eis B4)
      icon: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="4" width="18" height="18" rx="2" ry="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></svg>'
    },
    {
      id: 'meer',
      label: 'Meer',
      icon: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/></svg>'
    }
  ];

  function renderSegmentedBar(opts) {
    var cfg = opts || {};
    var items = Array.isArray(cfg.items) ? cfg.items.slice(0, 3) : [];
    var activeId = cfg.activeId || (items[0] ? items[0].id : '');
    var attrName = cfg.attrName || 'data-seg-tab';
    var colsClass = items.length === 3 ? ' segmented-cols-3' : ' segmented-cols-2';
    var extraClass = cfg.extraClass ? (' ' + cfg.extraClass) : '';
    var ariaLabel = cfg.ariaLabel || 'Subnavigatie';

    var btns = items.map(function (item) {
      var isAct = item.id === activeId;
      var countHtml = (typeof item.count === 'number' && item.count > 0)
        ? ' <span class="r01-nav-count tabular">' + item.count + '</span>'
        : '';
      return (
        '<button type="button" class="segmented-btn' + (isAct ? ' is-active' : '') + '"' +
        ' ' + attrName + '="' + SD.utils.escapeHtml(item.id) + '"' +
        ' role="tab" aria-selected="' + (isAct ? 'true' : 'false') + '">' +
        SD.utils.escapeHtml(item.label) + countHtml +
        '</button>'
      );
    }).join('');

    return (
      '<div class="segmented-bar' + colsClass + extraClass + '" role="tablist" aria-label="' + SD.utils.escapeHtml(ariaLabel) + '">' +
        btns +
      '</div>'
    );
  }

  function bindSegmentedBar(container, attrName, onSelect) {
    if (!container || typeof onSelect !== 'function') return;
    var attr = attrName || 'data-seg-tab';
    container.querySelectorAll('[' + attr + ']').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var nextId = btn.getAttribute(attr);
        if (nextId) onSelect(nextId);
      });
    });
  }

  function renderPhoneBottomNav(container, activeView) {
    if (!container) return;
    container.innerHTML = PHONE_TABS.map(function (tab) {
      var isAct = tab.id === activeView;
      return (
        '<button type="button" class="phone-nav-btn' + (isAct ? ' is-active' : '') + '"' +
        ' data-phone-nav="' + SD.utils.escapeHtml(tab.id) + '"' +
        (isAct ? ' aria-current="page"' : '') + '>' +
          tab.icon +
          '<span>' + SD.utils.escapeHtml(tab.label) + '</span>' +
        '</button>'
      );
    }).join('');
  }

  function updatePhoneBottomNav(container, activeView) {
    if (!container) return;
    var navBtns = container.querySelectorAll('.phone-nav-btn');
    for (var i = 0; i < navBtns.length; i++) {
      var btn = navBtns[i];
      var isAct = btn.getAttribute('data-phone-nav') === activeView;
      btn.classList.toggle('is-active', isAct);
      if (isAct) {
        btn.setAttribute('aria-current', 'page');
      } else {
        btn.removeAttribute('aria-current');
      }
    }
  }

  SD.ui = {
    PHONE_TABS: PHONE_TABS,
    renderSegmentedBar: renderSegmentedBar,
    bindSegmentedBar: bindSegmentedBar,
    renderPhoneBottomNav: renderPhoneBottomNav,
    updatePhoneBottomNav: updatePhoneBottomNav
  };

  global.SD = SD;
})(window);
