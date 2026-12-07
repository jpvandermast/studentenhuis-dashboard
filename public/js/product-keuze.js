/* ============================================================================
   Huize Simba — Gedeelde pure logica voor productkeuze & voorraadstatus
   (werkt in browser via SD.productKeuze en in Node via module.exports)
   ============================================================================ */

(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.SD = root.SD || {};
    root.SD.productKeuze = factory();
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var DEFAULT_RESET_MS = 12000;

  function getDefaultProduct(producten) {
    if (!Array.isArray(producten) || !producten.length) return null;
    for (var i = 0; i < producten.length; i++) {
      if (producten[i] && producten[i].is_standaard) return producten[i];
    }
    return producten[0];
  }

  function getProductById(producten, id) {
    if (!Array.isArray(producten) || !id) return null;
    for (var i = 0; i < producten.length; i++) {
      if (producten[i] && producten[i].id === id) return producten[i];
    }
    return null;
  }

  function resolveSelectedProduct(producten, selectedId) {
    if (!Array.isArray(producten) || !producten.length) return null;
    var found = getProductById(producten, selectedId);
    if (found) return found;
    return getDefaultProduct(producten);
  }

  function createProductSelector(options) {
    var opts = options || {};
    var resetMs = typeof opts.resetMs === 'number' && opts.resetMs > 0 ? opts.resetMs : DEFAULT_RESET_MS;
    var scheduleFn = opts.scheduleFn || setTimeout;
    var clearFn = opts.clearFn || clearTimeout;
    var nowFn = opts.nowFn || function () { return Date.now(); };
    var onReset = typeof opts.onReset === 'function' ? opts.onReset : null;

    var selectedId = null;
    var resetTimer = null;
    var resetStartMs = 0;

    function clearTimer() {
      if (resetTimer !== null) {
        clearFn(resetTimer);
        resetTimer = null;
      }
      resetStartMs = 0;
    }

    function ensureSelected(producten) {
      var prod = resolveSelectedProduct(producten, selectedId);
      selectedId = prod ? prod.id : null;
      return prod;
    }

    function scheduleResetIfNonDefault(producten, getLatestProductenFn) {
      clearTimer();
      var def = getDefaultProduct(producten);
      if (!def || !selectedId || selectedId === def.id) {
        return false;
      }
      resetStartMs = nowFn();
      resetTimer = scheduleFn(function () {
        var list = typeof getLatestProductenFn === 'function' ? getLatestProductenFn() : producten;
        var d = getDefaultProduct(list);
        clearTimer();
        selectedId = d ? d.id : null;
        if (onReset) onReset(d);
      }, resetMs);
      return true;
    }

    function select(producten, productId, getLatestProductenFn) {
      var target = getProductById(producten, productId);
      if (!target) {
        return ensureSelected(producten);
      }
      selectedId = target.id;
      scheduleResetIfNonDefault(producten, getLatestProductenFn);
      return target;
    }

    function extendResetIfNonDefault(producten, getLatestProductenFn) {
      var active = ensureSelected(producten);
      var def = getDefaultProduct(producten);
      if (!active || !def || active.id === def.id) {
        clearTimer();
        return false;
      }
      return scheduleResetIfNonDefault(producten, getLatestProductenFn);
    }

    function getResetInfo(producten) {
      var active = ensureSelected(producten);
      var def = getDefaultProduct(producten);
      var showReset = !!(active && def && active.id !== def.id && resetStartMs > 0);
      var elapsed = showReset ? Math.max(0, nowFn() - resetStartMs) : 0;
      var remainingMs = showReset ? Math.max(0, resetMs - elapsed) : 0;
      return {
        showReset: showReset,
        resetStartMs: resetStartMs,
        remainingMs: remainingMs
      };
    }

    return {
      getSelectedId: function () { return selectedId; },
      ensureSelected: ensureSelected,
      select: select,
      extendResetIfNonDefault: extendResetIfNonDefault,
      getResetInfo: getResetInfo,
      clearTimer: clearTimer
    };
  }

  // Voorraad aan/uit helpers (Onderdeel 2)
  function isVoorraadActief(state) {
    return !!(state && state.voorraad_bijhouden === true);
  }

  function computeTurfVoorraad(currentVoorraad, aantal, voorraadActief) {
    var cur = Number(currentVoorraad) || 0;
    var qty = Math.max(1, Number(aantal) || 1);
    if (!voorraadActief) {
      return { nieuweVoorraad: cur, afgetrokken: false };
    }
    if (cur > 0) {
      return { nieuweVoorraad: Math.max(0, cur - qty), afgetrokken: true };
    }
    return { nieuweVoorraad: 0, afgetrokken: false };
  }

  function computeUndoVoorraad(currentVoorraad, aantal, wasAfgetrokken, voorraadActief) {
    var cur = Number(currentVoorraad) || 0;
    var qty = Math.max(0, Number(aantal) || 0);
    if (!voorraadActief || !wasAfgetrokken || qty <= 0) {
      return cur;
    }
    return cur + qty;
  }

  return {
    DEFAULT_RESET_MS: DEFAULT_RESET_MS,
    getDefaultProduct: getDefaultProduct,
    getProductById: getProductById,
    resolveSelectedProduct: resolveSelectedProduct,
    createProductSelector: createProductSelector,
    isVoorraadActief: isVoorraadActief,
    computeTurfVoorraad: computeTurfVoorraad,
    computeUndoVoorraad: computeUndoVoorraad
  };
});
