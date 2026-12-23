/* ============================================================================
   Huize Simba — Navigatiecomponenten (Telefoon onderbalk & .ds-seg schakelaar)
   Phosphor iconen uit ds-icons.js (filled actief, regular -r inactief).
   ============================================================================ */

(function (global) {
  'use strict';

  var SD = global.SD || {};

  var PHONE_TABS = [
    { id: 'vandaag', label: 'Vandaag', icon: 'house-simple' },
    { id: 'turven', label: 'Turven', icon: 'beer-stein' },
    { id: 'taken', label: 'Taken', icon: 'broom' },
    { id: 'agenda', label: 'Agenda', icon: 'calendar-blank' },
    { id: 'meer', label: 'Meer', icon: 'squares-four' }
  ];

  function ic(name) {
    return (SD.dsIcons && SD.dsIcons.icon) ? SD.dsIcons.icon(name) : '';
  }

  function esc(str) {
    return (SD.utils && SD.utils.escapeHtml) ? SD.utils.escapeHtml(str) : String(str || '');
  }

  function renderSegmentedBar(opts) {
    var cfg = opts || {};
    var items = Array.isArray(cfg.items) ? cfg.items.slice(0, 3) : [];
    var activeId = cfg.activeId || (items[0] ? items[0].id : '');
    var attrName = cfg.attrName || 'data-seg-tab';
    var extraClass = cfg.extraClass ? (' ' + cfg.extraClass) : '';
    var ariaLabel = cfg.ariaLabel || 'Weergave kiezen';

    var btns = items.map(function (item) {
      var isAct = item.id === activeId;
      var countHtml = (typeof item.count === 'number' && item.count > 0)
        ? '<span class="ds-count num">' + item.count + '</span>'
        : '';
      return (
        '<button type="button" ' + attrName + '="' + esc(item.id) + '"' +
        ' aria-pressed="' + (isAct ? 'true' : 'false') + '">' +
        esc(item.label) + countHtml +
        '</button>'
      );
    }).join('');

    return (
      '<div class="ds-seg sub1' + extraClass + '" role="group" aria-label="' + esc(ariaLabel) + '">' +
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
      var iconName = isAct ? tab.icon : (tab.icon + '-r');
      return (
        '<button type="button" data-phone-nav="' + esc(tab.id) + '"' +
        (isAct ? ' aria-current="page"' : '') + '>' +
          ic(iconName) +
          '<span>' + esc(tab.label) + '</span>' +
        '</button>'
      );
    }).join('');
  }

  function updatePhoneBottomNav(container, activeView) {
    renderPhoneBottomNav(container, activeView);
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
