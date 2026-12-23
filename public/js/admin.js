/* ============================================================================
   Huize Simba — Dunne brug naar MacBook Beheer (r06)
   Alle admin-schermen wonen nu in public/js/macbook.js (G1, G4).
   ============================================================================ */

(function (global) {
  'use strict';

  var SD = global.SD || {};

  function open() {
    if (SD.settings && SD.settings.openBeheerFromIpad) {
      SD.settings.openBeheerFromIpad();
      return;
    }
    if (SD.settings && SD.settings.setDeviceMode) {
      SD.settings.setDeviceMode('macbook');
    }
  }

  function close() {
    if (SD.settings && SD.settings.closeBeheerToIpad) {
      SD.settings.closeBeheerToIpad();
      return;
    }
    if (SD.dsUi && SD.dsUi.closePanel) SD.dsUi.closePanel();
  }

  function isAdminVerified() {
    return !!(SD.settings && SD.settings.getAuthState && SD.settings.getAuthState().isAdmin);
  }

  SD.admin = {
    open: open,
    close: close,
    isAdminVerified: isAdminVerified
  };

  global.SD = SD;
})(window);
