/* ============================================================================
   Huize Simba — Gedeelde UI-bouwstenen volgens Designsysteem v1.0 (A2, A3, H1–H3, Z1)
   - Unified paneel (sheet mobiel, gecentreerd venster iPad, 400px zijpaneel MacBook)
   - Eigen kalender (enkel en meervoudig) & scroll-snap tijdwiel (behoudt 20:03!)
   - Eigen verjaardagswiel (dag + maand)
   - Toast met 6s uitgesteld "Ongedaan maken" + flush bij sluiten (H1, H2)
   - Bevestigingspaneel alleen voor onomkeerbare acties (H3)
   - Laad-, leeg-, fout- en offline-toestanden (Z1)
   ============================================================================ */

(function (global) {
  'use strict';

  var SD = global.SD || {};

  var DUTCH_MONTHS_LONG = [
    'januari', 'februari', 'maart', 'april', 'mei', 'juni',
    'juli', 'augustus', 'september', 'oktober', 'november', 'december'
  ];
  var DUTCH_MONTHS_SHORT = ['jan', 'feb', 'mrt', 'apr', 'mei', 'jun', 'jul', 'aug', 'sep', 'okt', 'nov', 'dec'];
  var DUTCH_DAYS_SHORT = ['zo', 'ma', 'di', 'wo', 'do', 'vr', 'za'];
  var HOURS = Array.from({ length: 24 }, function (_, i) { return String(i).padStart(2, '0'); });
  var MINUTES_5 = Array.from({ length: 12 }, function (_, i) { return String(i * 5).padStart(2, '0'); });

  var panelStack = [];
  var lastFocusedEl = null;
  var activeToastTimer = null;
  var activeToastUndoId = null;
  var activeToastSimpleUndo = null;
  var activeOnClose = null;

  function hideToastUndoIfActive(id) {
    if (id && activeToastUndoId && activeToastUndoId !== id) return;
    var els = ensureShellElements();
    if (activeToastTimer) {
      clearTimeout(activeToastTimer);
      activeToastTimer = null;
    }
    activeToastUndoId = null;
    activeToastSimpleUndo = null;
    if (els.toast) els.toast.classList.remove('aan');
  }

  var deferredQueue = (SD.r06Logica && SD.r06Logica.createDeferredActionQueue)
    ? SD.r06Logica.createDeferredActionQueue({
      delayMs: 6000,
      onStart: function (entry) {
        hideToastUndoIfActive(entry && entry.id);
      },
      onError: function (err) {
        var msg = (err && err.message) ? err.message : 'Verwijderen mislukt. Item is teruggezet.';
        showToast(msg, { isError: true });
      }
    })
    : null;

  function esc(str) {
    return (SD.utils && SD.utils.escapeHtml) ? SD.utils.escapeHtml(str) : String(str || '');
  }

  function ic(name) {
    return (SD.dsIcons && SD.dsIcons.icon) ? SD.dsIcons.icon(name) : '';
  }

  function tile(iconName, cat, extra) {
    return (SD.dsIcons && SD.dsIcons.tile) ? SD.dsIcons.tile(iconName, cat, extra) : '';
  }

  function pad2(n) {
    return (n < 10 ? '0' : '') + n;
  }

  function toIsoDate(year, month1, day) {
    return year + '-' + pad2(month1) + '-' + pad2(day);
  }

  function formatShortDate(isoStr) {
    if (!isoStr || !/^\d{4}-\d{2}-\d{2}$/.test(String(isoStr))) return String(isoStr || '');
    var parts = String(isoStr).split('-');
    var d = new Date(parseInt(parts[0], 10), parseInt(parts[1], 10) - 1, parseInt(parts[2], 10), 12);
    return DUTCH_DAYS_SHORT[d.getDay()] + ' ' + d.getDate() + ' ' + DUTCH_MONTHS_SHORT[d.getMonth()];
  }

  function formatRelativeDate(isoStr, todayIso) {
    if (!isoStr) return '';
    if (todayIso && isoStr === todayIso) return 'Vandaag';
    if (todayIso) {
      var p = String(todayIso).split('-');
      var dt = new Date(parseInt(p[0], 10), parseInt(p[1], 10) - 1, parseInt(p[2], 10) + 1, 12);
      var tomorrow = toIsoDate(dt.getFullYear(), dt.getMonth() + 1, dt.getDate());
      if (isoStr === tomorrow) return 'Morgen';
    }
    return formatShortDate(isoStr);
  }

  function ensureShellElements() {
    var dim = document.getElementById('ds-dim');
    var sheet = document.getElementById('ds-sheet');
    var toast = document.getElementById('ds-toast');
    return { dim: dim, sheet: sheet, toast: toast };
  }

  function renderPanelTop(entry) {
    var els = ensureShellElements();
    if (!els.sheet) return;

    var hasBack = panelStack.length > 1;
    els.sheet.innerHTML =
      '<div class="ds-sheet-head">' +
        (hasBack
          ? '<button type="button" class="ds-icon-btn" data-ds-back="1" aria-label="Terug" style="margin-left:-12px">' + ic('caret-left') + '</button>'
          : '') +
        '<h2 class="ds-head">' + esc(entry.title || '') + '</h2>' +
        '<button type="button" class="ds-icon-btn" data-ds-close="1" aria-label="Sluiten">' + ic('x') + '</button>' +
      '</div>' +
      '<div class="ds-sheet-body">' + (entry.html || '') + '</div>';

    els.sheet.setAttribute('aria-label', entry.title || 'Paneel');
    els.sheet.removeAttribute('aria-hidden');
    els.sheet.classList.toggle('is-wide', !!entry.wide);
    els.sheet.scrollTop = entry.scrollTop || 0;

    var backBtn = els.sheet.querySelector('[data-ds-back]');
    if (backBtn) {
      backBtn.addEventListener('click', function () { popPanel(); });
    }
    var closeBtn = els.sheet.querySelector('[data-ds-close]');
    if (closeBtn) {
      closeBtn.addEventListener('click', function () { closePanel(); });
    }

    document.body.classList.add('is-panel-open');
    if (els.toast) els.toast.classList.remove('aan');
    activeOnClose = entry.onClose || null;

    if (typeof entry.onRender === 'function') {
      entry.onRender(els.sheet.querySelector('.ds-sheet-body'), els.sheet);
    }
    bindScrollWheels(els.sheet);
  }

  function openPanel(opts) {
    var els = ensureShellElements();
    if (!els.sheet) return;
    if (!document.body.classList.contains('is-panel-open')) {
      lastFocusedEl = document.activeElement;
    }
    panelStack = [opts || {}];
    renderPanelTop(panelStack[0]);
    try { els.sheet.focus({ preventScroll: true }); } catch (e) {}
  }

  function pushPanel(opts) {
    var els = ensureShellElements();
    if (!els.sheet) return;
    if (panelStack.length > 0) {
      panelStack[panelStack.length - 1].scrollTop = els.sheet.scrollTop;
    } else {
      lastFocusedEl = document.activeElement;
    }
    panelStack.push(opts || {});
    renderPanelTop(panelStack[panelStack.length - 1]);
  }

  function popPanel() {
    if (panelStack.length <= 1) {
      closePanel();
      return;
    }
    var popped = panelStack.pop();
    if (popped && typeof popped.onClose === 'function') {
      popped.onClose('back');
    }
    renderPanelTop(panelStack[panelStack.length - 1]);
  }

  function updatePanelContent(html, onRender, newTitle) {
    if (!panelStack.length) return;
    var els = ensureShellElements();
    if (!els.sheet) return;
    var top = panelStack[panelStack.length - 1];
    top.scrollTop = els.sheet.scrollTop;
    top.html = html;
    if (newTitle !== undefined) top.title = newTitle;
    if (onRender !== undefined) top.onRender = onRender;
    renderPanelTop(top);
  }

  function closePanel() {
    var wasOpen = document.body.classList.contains('is-panel-open');
    document.body.classList.remove('is-panel-open');
    var els = ensureShellElements();
    if (els.sheet) els.sheet.setAttribute('aria-hidden', 'true');
    var callbacks = panelStack.slice().reverse();
    panelStack = [];
    activeOnClose = null;
    if (wasOpen) {
      callbacks.forEach(function (entry) {
        if (entry && typeof entry.onClose === 'function') {
          entry.onClose('close');
        }
      });
    }
    // F6: meld paneelsluiting voor iPad-identiteit
    if (SD.r04 && typeof SD.r04.clearIpadState === 'function') {
      SD.r04.clearIpadState();
    }
    if (lastFocusedEl && lastFocusedEl.isConnected && typeof lastFocusedEl.focus === 'function') {
      try { lastFocusedEl.focus({ preventScroll: true }); } catch (e) {}
    }
    lastFocusedEl = null;
  }

  function isPanelOpen() {
    return document.body.classList.contains('is-panel-open');
  }

  // --- Toast & 6s uitgesteld Ongedaan maken (H1, H2) ---

  function showToast(message, opts) {
    var o = opts || {};
    var els = ensureShellElements();
    if (!els.toast) return null;

    if (activeToastTimer) {
      clearTimeout(activeToastTimer);
      activeToastTimer = null;
    }
    activeToastUndoId = null;
    activeToastSimpleUndo = null;

    var deferredId = null;
    var hasUndo = typeof o.onUndo === 'function' || typeof o.onCommit === 'function';

    if (typeof o.onCommit === 'function' && deferredQueue) {
      deferredId = deferredQueue.schedule({
        delayMs: typeof o.durationMs === 'number' ? o.durationMs : 6000,
        commit: o.onCommit,
        undo: o.onUndo,
        rollback: o.onRollback
      });
      activeToastUndoId = deferredId;
    } else if (typeof o.onUndo === 'function') {
      activeToastSimpleUndo = o.onUndo;
    }

    var duration = hasUndo ? (typeof o.durationMs === 'number' ? o.durationMs : 6000) : (o.durationMs || 3200);
    var undoLabel = o.undoLabel || 'Ongedaan maken';

    els.toast.classList.toggle('is-error', !!o.isError);
    els.toast.innerHTML =
      '<span>' + esc(message) + '</span>' +
      (hasUndo ? '<button type="button" data-ds-toast-undo="1">' + esc(undoLabel) + '</button>' : '');

    var undoBtn = els.toast.querySelector('[data-ds-toast-undo]');
    if (undoBtn) {
      undoBtn.addEventListener('click', function () {
        if (activeToastTimer) clearTimeout(activeToastTimer);
        els.toast.classList.remove('aan');
        if (activeToastUndoId && deferredQueue) {
          var id = activeToastUndoId;
          activeToastUndoId = null;
          deferredQueue.cancel(id);
        } else if (activeToastSimpleUndo) {
          var fn = activeToastSimpleUndo;
          activeToastSimpleUndo = null;
          fn();
        }
      });
    }

    els.toast.classList.add('aan');
    activeToastTimer = setTimeout(function () {
      els.toast.classList.remove('aan');
      activeToastTimer = null;
      activeToastSimpleUndo = null;
    }, duration);

    return deferredId;
  }

  function hasPendingActions() {
    return !!(deferredQueue && deferredQueue.pendingCount() > 0);
  }

  function flushDeferredActions() {
    if (deferredQueue && deferredQueue.pendingCount() > 0) {
      hideToastUndoIfActive(null);
      if (SD.api && SD.api.setKeepalive) SD.api.setKeepalive(true);
      return deferredQueue.flushAll().finally(function () {
        if (SD.api && SD.api.setKeepalive) SD.api.setKeepalive(false);
      });
    }
    return Promise.resolve();
  }

  // --- Bevestigingspaneel voor onomkeerbare acties (H3) ---

  function confirmIrreversible(opts) {
    var o = opts || {};
    var btnClass = o.danger ? 'ds-btn danger wide knop' : 'ds-btn main wide knop';
    openPanel({
      title: o.title || 'Weet je het zeker?',
      html:
        '<p class="ds-sub">' + esc(o.body || '') + '</p>' +
        '<button type="button" class="' + btnClass + '" data-ds-confirm-ok="1">' + esc(o.confirmLabel || 'Doorgaan') + '</button>' +
        '<button type="button" class="ds-btn calm wide mt" data-ds-confirm-cancel="1">' + esc(o.cancelLabel || 'Annuleren') + '</button>',
      onRender: function (body) {
        body.querySelector('[data-ds-confirm-cancel]').addEventListener('click', function () {
          closePanel();
        });
        body.querySelector('[data-ds-confirm-ok]').addEventListener('click', function () {
          var btn = body.querySelector('[data-ds-confirm-ok]');
          btn.disabled = true;
          Promise.resolve(typeof o.onConfirm === 'function' ? o.onConfirm() : null)
            .then(function () {
              closePanel();
            })
            .catch(function (err) {
              btn.disabled = false;
              showToast((err && err.message) || 'Actie mislukt.', { isError: true });
            });
        });
      }
    });
  }

  // --- Eigen kalender (A3) ---

  function renderCalendarGridHtml(opts) {
    var o = opts || {};
    var year = o.year;
    var month0 = o.month0; // 0..11
    var first = new Date(year, month0, 1, 12);
    var startOffset = (first.getDay() + 6) % 7;
    var daysInMonth = new Date(year, month0 + 1, 0).getDate();
    var todayIso = o.todayIso || '';
    var minIso = o.minIso || null;
    var maxIso = o.maxIso || null;
    var selectedList = Array.isArray(o.selected) ? o.selected : (o.selected ? [o.selected] : []);
    var calClass = o.calClass || '';
    var dayExtraFn = typeof o.dayExtra === 'function' ? o.dayExtra : function () { return ''; };

    var html =
      '<div class="ds-cal-head">' +
        '<span>' + esc(DUTCH_MONTHS_LONG[month0].charAt(0).toUpperCase() + DUTCH_MONTHS_LONG[month0].slice(1) + ' ' + year) + '</span>' +
        '<div>' +
          '<button type="button" class="ds-icon-btn" data-ds-cal-prev="1" aria-label="Vorige maand">' + ic('caret-left') + '</button>' +
          '<button type="button" class="ds-icon-btn" data-ds-cal-next="1" aria-label="Volgende maand">' + ic('caret-right') + '</button>' +
        '</div>' +
      '</div>' +
      '<div class="ds-cal' + (calClass ? ' ' + esc(calClass) : '') + '">' +
        ['ma', 'di', 'wo', 'do', 'vr', 'za', 'zo'].map(function (d) { return '<span>' + d + '</span>'; }).join('') +
        '<i></i>'.repeat(startOffset);

    for (var day = 1; day <= daysInMonth; day++) {
      var iso = toIsoDate(year, month0 + 1, day);
      var isPressed = selectedList.indexOf(iso) !== -1;
      var isToday = iso === todayIso;
      var isDisabled = !!((minIso && iso < minIso) || (maxIso && iso > maxIso));
      html +=
        '<button type="button" data-ds-cal-day="' + iso + '" class="num' + (isToday ? ' today' : '') + '"' +
        ' aria-pressed="' + (isPressed ? 'true' : 'false') + '" aria-label="' + esc(formatShortDate(iso)) + '"' +
        (isDisabled ? ' disabled' : '') + '>' +
          day + dayExtraFn(iso) +
        '</button>';
    }
    html += '</div>';
    return html;
  }

  function mountCalendar(container, opts) {
    if (!container) return null;
    var o = opts || {};
    var todayIso = o.todayIso || (SD.r06Logica ? SD.r06Logica.getAmsterdamDateParts().dateStr : '');
    var initIso = (Array.isArray(o.selected) ? o.selected[0] : o.selected) || todayIso || '2026-12-22';
    var state = {
      year: parseInt(String(initIso).slice(0, 4), 10) || 2026,
      month0: (parseInt(String(initIso).slice(5, 7), 10) || 1) - 1,
      selected: Array.isArray(o.selected) ? o.selected.slice() : (o.selected ? [o.selected] : [])
    };

    function draw() {
      container.innerHTML = renderCalendarGridHtml({
        year: state.year,
        month0: state.month0,
        todayIso: todayIso,
        minIso: o.minIso || null,
        maxIso: o.maxIso || null,
        selected: state.selected,
        calClass: o.calClass || '',
        dayExtra: o.dayExtra
      });
      container.querySelector('[data-ds-cal-prev]').addEventListener('click', function () {
        state.month0 -= 1;
        if (state.month0 < 0) { state.month0 = 11; state.year -= 1; }
        if (typeof o.onMonthChange === 'function') o.onMonthChange(state.year, state.month0);
        draw();
      });
      container.querySelector('[data-ds-cal-next]').addEventListener('click', function () {
        state.month0 += 1;
        if (state.month0 > 11) { state.month0 = 0; state.year += 1; }
        if (typeof o.onMonthChange === 'function') o.onMonthChange(state.year, state.month0);
        draw();
      });
      container.querySelectorAll('[data-ds-cal-day]').forEach(function (btn) {
        btn.addEventListener('click', function () {
          var iso = btn.getAttribute('data-ds-cal-day');
          if (o.multiple) {
            var idx = state.selected.indexOf(iso);
            if (idx === -1) state.selected.push(iso);
            else state.selected.splice(idx, 1);
            draw();
            if (typeof o.onChange === 'function') o.onChange(state.selected.slice().sort());
          } else {
            state.selected = [iso];
            draw();
            if (typeof o.onChange === 'function') o.onChange(iso);
          }
        });
      });
    }
    draw();
    return {
      getSelected: function () { return o.multiple ? state.selected.slice() : (state.selected[0] || ''); },
      setSelected: function (val) {
        state.selected = Array.isArray(val) ? val.slice() : (val ? [val] : []);
        if (state.selected[0]) {
          state.year = parseInt(state.selected[0].slice(0, 4), 10) || state.year;
          state.month0 = (parseInt(state.selected[0].slice(5, 7), 10) || (state.month0 + 1)) - 1;
        }
        draw();
      }
    };
  }

  // --- Scroll-snap Tijdwiel (A3: bewaart bestaande niet-5-minuten waarde zoals 20:03!) ---

  function renderWheelColumnHtml(id, options, selectedVal, extraClass) {
    return (
      '<div data-ds-wheel="' + esc(id) + '" role="listbox" tabindex="0"' + (extraClass ? ' class="' + esc(extraClass) + '"' : '') + '>' +
        options.map(function (val) {
          var isOn = String(val) === String(selectedVal);
          return '<button type="button" data-ds-wv="' + esc(val) + '" class="' + (isOn ? 'on' : '') + '" aria-selected="' + (isOn ? 'true' : 'false') + '">' + esc(val) + '</button>';
        }).join('') +
      '</div>'
    );
  }

  function bindScrollWheels(scope) {
    var root = scope || document;
    root.querySelectorAll('[data-ds-wheel]').forEach(function (wheel) {
      if (wheel.dataset.dsWheelBound === '1') return;
      wheel.dataset.dsWheelBound = '1';

      var activeBtn = wheel.querySelector('.on') || wheel.firstElementChild;
      if (activeBtn) {
        wheel.scrollTop = Math.max(0, activeBtn.offsetTop - 88);
      }

      wheel.querySelectorAll('[data-ds-wv]').forEach(function (btn) {
        btn.addEventListener('click', function () {
          wheel.querySelectorAll('.on').forEach(function (x) {
            x.classList.remove('on');
            x.setAttribute('aria-selected', 'false');
          });
          btn.classList.add('on');
          btn.setAttribute('aria-selected', 'true');
          wheel.scrollTo({ top: Math.max(0, btn.offsetTop - 88), behavior: 'smooth' });
          wheel.dispatchEvent(new CustomEvent('ds-wheel-change', {
            detail: { id: wheel.getAttribute('data-ds-wheel'), value: btn.getAttribute('data-ds-wv') },
            bubbles: true
          }));
        });
      });

      var scrollTimer = null;
      var ignoreInitial = true;
      setTimeout(function () { ignoreInitial = false; }, 120);

      wheel.addEventListener('scroll', function () {
        if (ignoreInitial) return;
        clearTimeout(scrollTimer);
        scrollTimer = setTimeout(function () {
          var idx = Math.max(0, Math.min(wheel.children.length - 1, Math.round(wheel.scrollTop / 44)));
          var btn = wheel.children[idx];
          if (!btn || btn.classList.contains('on')) return;
          wheel.querySelectorAll('.on').forEach(function (x) {
            x.classList.remove('on');
            x.setAttribute('aria-selected', 'false');
          });
          btn.classList.add('on');
          btn.setAttribute('aria-selected', 'true');
          wheel.dispatchEvent(new CustomEvent('ds-wheel-change', {
            detail: { id: wheel.getAttribute('data-ds-wheel'), value: btn.getAttribute('data-ds-wv') },
            bubbles: true
          }));
        }, 90);
      }, { passive: true });
    });
  }

  function buildTimeWheelHtml(value) {
    var safe = /^\d{2}:\d{2}$/.test(String(value || '')) ? String(value) : '20:00';
    var h = safe.slice(0, 2);
    var mRaw = safe.slice(3, 5);
    var minOpts = MINUTES_5.slice();
    // Eis A3: als de bestaande tijd bijv. 20:03 is, zet 03 als exacte keuze ertussen zodat hij blijft staan!
    if (minOpts.indexOf(mRaw) === -1) {
      minOpts.push(mRaw);
      minOpts.sort();
    }
    return (
      '<div class="ds-wheel">' +
        renderWheelColumnHtml('h', HOURS, h) +
        '<b>:</b>' +
        renderWheelColumnHtml('m', minOpts, mRaw) +
      '</div>'
    );
  }

  function mountTimeWheel(container, initialValue, onChange) {
    if (!container) return null;
    var current = /^\d{2}:\d{2}$/.test(String(initialValue || '')) ? String(initialValue) : '20:00';
    var touched = false;
    container.innerHTML = buildTimeWheelHtml(current);
    bindScrollWheels(container);
    container.addEventListener('ds-wheel-change', function (e) {
      touched = true;
      var parts = current.split(':');
      if (e.detail.id === 'h') parts[0] = e.detail.value;
      if (e.detail.id === 'm') parts[1] = e.detail.value;
      current = parts.join(':');
      if (typeof onChange === 'function') onChange(current);
    });
    return {
      getValue: function () { return current; },
      wasTouched: function () { return touched; }
    };
  }

  function mountBirthdayWheel(container, initDay, initMonth1, onChange) {
    if (!container) return null;
    var days = Array.from({ length: 31 }, function (_, i) { return String(i + 1); });
    var curDay = initDay ? Number(initDay) : 14;
    var curMonth = initMonth1 ? Number(initMonth1) : 5;
    var curMonthName = DUTCH_MONTHS_LONG[Math.max(0, Math.min(11, curMonth - 1))];
    container.innerHTML =
      '<div class="ds-wheel mt">' +
        renderWheelColumnHtml('dg', days, String(curDay)) +
        renderWheelColumnHtml('mn', DUTCH_MONTHS_LONG, curMonthName, 'wheel-wide') +
      '</div>';
    bindScrollWheels(container);
    container.addEventListener('ds-wheel-change', function (e) {
      if (e.detail.id === 'dg') curDay = parseInt(e.detail.value, 10);
      if (e.detail.id === 'mn') {
        var idx = DUTCH_MONTHS_LONG.indexOf(e.detail.value);
        if (idx !== -1) curMonth = idx + 1;
      }
      if (typeof onChange === 'function') onChange(curDay, curMonth);
    });
    return {
      getValue: function () { return { dag: curDay, maand: curMonth }; }
    };
  }

  // --- Toestanden (Z1) ---

  function renderSkeleton(title, kind) {
    var topHeight = kind === 'vandaag' ? 186 : 56;
    var topRadius = kind === 'vandaag' ? 26 : 14;
    return (
      '<header class="ds-top"><div><h1 class="ds-title">' + esc(title) + '</h1></div></header>' +
      '<div role="status" aria-label="Laden">' +
        '<div class="ds-skel" style="height:' + topHeight + 'px;border-radius:' + topRadius + 'px"></div>' +
        '<div class="ds-skel" style="height:22px;width:42%;margin:24px 0 12px;border-radius:8px"></div>' +
        '<div class="ds-skel" style="height:220px"></div>' +
      '</div>'
    );
  }

  function renderErrorState(title, message, retryId) {
    return (
      (title ? '<header class="ds-top"><div><h1 class="ds-title">' + esc(title) + '</h1></div></header>' : '') +
      '<div class="ds-empty">' +
        tile('wifi', '') +
        '<h2 class="ds-head">Laden lukt niet</h2>' +
        '<p class="ds-sub">' + esc(message || 'Er is niets kwijt. Probeer het zo nog eens.') + '</p>' +
        '<button type="button" class="ds-btn soft" id="' + esc(retryId || 'ds-retry-btn') + '">Probeer opnieuw</button>' +
      '</div>'
    );
  }

  function renderEmptyState(iconName, title, sub, btnHtml) {
    return (
      '<div class="ds-empty">' +
        tile(iconName || 'squares-four', 'a') +
        '<h2 class="ds-head">' + esc(title) + '</h2>' +
        '<p class="ds-sub">' + esc(sub || '') + '</p>' +
        (btnHtml || '') +
      '</div>'
    );
  }

  function renderOfflineBanner(text) {
    return (
      '<div class="ds-banner" style="margin-bottom:16px" role="status">' +
        ic('wifi') +
        '<span>' + esc(text || 'Geen internet. Turven kan gewoon, dat sturen we later op.') + '</span>' +
      '</div>'
    );
  }

  // Globale listeners voor panel sluiten (Escape + dim) en H2 pagehide flush
  function initGlobalListeners() {
    var els = ensureShellElements();
    if (els.dim) {
      els.dim.addEventListener('click', function () { closePanel(); });
    }
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && isPanelOpen()) {
        closePanel();
      }
    });
    // H2: sluit iemand de app binnen 6s, voer uitgestelde verwijder-acties direct uit
    window.addEventListener('pagehide', function () { flushDeferredActions(); });
    document.addEventListener('visibilitychange', function () {
      if (document.visibilityState === 'hidden') flushDeferredActions();
    });
  }

  SD.dsUi = {
    DUTCH_MONTHS_LONG: DUTCH_MONTHS_LONG,
    DUTCH_MONTHS_SHORT: DUTCH_MONTHS_SHORT,
    formatShortDate: formatShortDate,
    formatRelativeDate: formatRelativeDate,
    openPanel: openPanel,
    pushPanel: pushPanel,
    popPanel: popPanel,
    updatePanelContent: updatePanelContent,
    closePanel: closePanel,
    isPanelOpen: isPanelOpen,
    showToast: showToast,
    flushDeferredActions: flushDeferredActions,
    hasPendingActions: hasPendingActions,
    confirmIrreversible: confirmIrreversible,
    renderCalendarGridHtml: renderCalendarGridHtml,
    mountCalendar: mountCalendar,
    buildTimeWheelHtml: buildTimeWheelHtml,
    mountTimeWheel: mountTimeWheel,
    mountBirthdayWheel: mountBirthdayWheel,
    bindScrollWheels: bindScrollWheels,
    renderSkeleton: renderSkeleton,
    renderErrorState: renderErrorState,
    renderEmptyState: renderEmptyState,
    renderOfflineBanner: renderOfflineBanner,
    initGlobalListeners: initGlobalListeners
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initGlobalListeners);
  } else {
    initGlobalListeners();
  }

  global.SD = SD;
})(window);
