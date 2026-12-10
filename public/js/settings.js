/* ============================================================================
   Huize Simba — Apparaattype, Thema (Donker/Licht), Inlogscherm & Instellingen
   - Standaard apparaat: Mobiel (opgeslagen per toestel in localStorage)
   - MacBook-weergave alleen zichtbaar en te kiezen na admin login
   - Standaard thema: Donker; lichte modus via vinkje in Instellingen
   - Eerste keer openen (niet-iPad) -> inlogscherm op naam (zonder e-mail typen)
   - "Dit is de huis-iPad" onderaan inlogscherm -> 1x admin login -> iPad-modus + uitloggen
   - Op iPad vervalt admin-sessie automatisch na 10 minuten inactiviteit
   ============================================================================ */

(function (global) {
  'use strict';

  var SD = global.SD || {};

  var DEVICE_KEY = 'sd_device_mode_v2';
  var THEME_KEY = 'sd_theme_v2';
  var LEGACY_HG_KEY = 'sd_selected_huisgenoot_v1';
  var IPAD_ADMIN_TIMEOUT_MS = 10 * 60 * 1000; // 10 minuten

  var deviceMode = 'mobiel';
  var themeMode = 'dark';
  var authState = {
    checked: false,
    session: null,
    isAdmin: false,
    huisgenootId: null,
    huisgenootNaam: null,
    email: null
  };
  var ipadAdminTimer = null;
  var loginRosterCache = null;
  var isPasswordRecoveryMode = false;

  function urlIndicatesRecovery() {
    try {
      var hash = String(window.location.hash || '');
      var search = String(window.location.search || '');
      return hash.indexOf('type=recovery') !== -1 || search.indexOf('type=recovery') !== -1;
    } catch (e) {
      return false;
    }
  }

  function clearRecoveryUrlParams() {
    try {
      if (window.history && window.history.replaceState) {
        window.history.replaceState(null, document.title, window.location.pathname);
      }
    } catch (e) {}
  }

  function bindRecoveryListener() {
    if (urlIndicatesRecovery()) {
      isPasswordRecoveryMode = true;
    }
    if (SD.api && SD.api.onAuthStateChange) {
      SD.api.onAuthStateChange(function (event) {
        if (event === 'PASSWORD_RECOVERY') {
          isPasswordRecoveryMode = true;
          showOrHideLoginGate();
        }
      });
    }
  }

  function loadStoredPreferences() {
    try {
      var d = localStorage.getItem(DEVICE_KEY);
      if (d === 'mobiel' || d === 'ipad' || d === 'macbook') {
        deviceMode = d;
      } else {
        deviceMode = 'mobiel';
      }
      var t = localStorage.getItem(THEME_KEY);
      themeMode = t === 'light' ? 'light' : 'dark';
    } catch (e) {
      deviceMode = 'mobiel';
      themeMode = 'dark';
    }
    applyTheme(themeMode, false);
    applyDeviceClass();
  }

  function applyTheme(theme, persist) {
    themeMode = theme === 'light' ? 'light' : 'dark';
    document.documentElement.setAttribute('data-theme', themeMode);
    var meta = document.querySelector('meta[name="theme-color"]');
    if (meta) {
      meta.setAttribute('content', themeMode === 'light' ? '#EFEAE2' : '#181512');
    }
    if (persist !== false) {
      try { localStorage.setItem(THEME_KEY, themeMode); } catch (e) {}
    }
  }

  function getTheme() {
    return themeMode;
  }

  function getEffectiveDeviceMode() {
    if (deviceMode === 'macbook' && !authState.isAdmin) {
      return 'mobiel';
    }
    return deviceMode;
  }

  function applyDeviceClass() {
    var eff = getEffectiveDeviceMode();
    document.body.classList.remove('device-mobiel', 'device-ipad', 'device-macbook');
    document.body.classList.add('device-' + eff);
  }

  function setDeviceMode(mode) {
    if (mode !== 'mobiel' && mode !== 'ipad' && mode !== 'macbook') return;
    if (mode === 'macbook' && !authState.isAdmin) {
      SD.utils.showToast('De MacBook-versie is alleen beschikbaar na admin login.', 'error');
      return;
    }
    deviceMode = mode;
    try { localStorage.setItem(DEVICE_KEY, mode); } catch (e) {}
    applyDeviceClass();

    if (SD.app && SD.app.onDeviceModeChanged) {
      SD.app.onDeviceModeChanged(getEffectiveDeviceMode());
    }
  }

  // --- iPad Admin 10-minuten auto-uitloggen ---

  function clearIpadAdminTimer() {
    if (ipadAdminTimer) {
      clearTimeout(ipadAdminTimer);
      ipadAdminTimer = null;
    }
  }

  function resetIpadAdminTimer() {
    clearIpadAdminTimer();
    if (getEffectiveDeviceMode() !== 'ipad' || !authState.isAdmin) return;
    ipadAdminTimer = setTimeout(function () {
      ipadAdminTimer = null;
      if (getEffectiveDeviceMode() === 'ipad' && authState.isAdmin) {
        SD.api.signOutAdmin().then(function () {
          authState.session = null;
          authState.isAdmin = false;
          SD.utils.showToast('Admin op de huis-iPad automatisch uitgelogd na 10 minuten.', 'info');
          if (SD.app && SD.app.onAuthChanged) SD.app.onAuthChanged();
        }).catch(function () {});
      }
    }, IPAD_ADMIN_TIMEOUT_MS);
  }

  function bindIpadActivityListeners() {
    ['pointerdown', 'keydown'].forEach(function (ev) {
      document.addEventListener(ev, function () {
        if (getEffectiveDeviceMode() === 'ipad' && authState.isAdmin) {
          resetIpadAdminTimer();
        }
      }, { passive: true });
    });
  }

  // --- Sessie-controle & Inlogscherm ---

  function refreshAuthState() {
    return SD.api
      .getSession()
      .then(function (session) {
        if (!session) {
          // Ruim legacy "Wie ben ik?" zonder login op voor mobiele toestellen
          try { localStorage.removeItem(LEGACY_HG_KEY); } catch (e) {}
          authState = {
            checked: true,
            session: null,
            isAdmin: false,
            huisgenootId: null,
            huisgenootNaam: null,
            email: null
          };
          applyDeviceClass();
          return authState;
        }

        return Promise.all([
          SD.api.checkIsAdmin().catch(function () { return false; }),
          SD.api.linkMyAccount().catch(function () { return null; })
        ]).then(function (res) {
          var isAdmin = !!res[0];
          var link = res[1] || null;
          authState = {
            checked: true,
            session: session,
            isAdmin: isAdmin,
            huisgenootId: (link && link.linked) ? link.huisgenoot_id : null,
            huisgenootNaam: (link && link.linked) ? link.huisgenoot_naam : null,
            email: (link && link.email) || (session.user && session.user.email) || null
          };
          applyDeviceClass();
          if (getEffectiveDeviceMode() === 'ipad' && isAdmin) {
            resetIpadAdminTimer();
          } else {
            clearIpadAdminTimer();
          }
          return authState;
        });
      })
      .catch(function () {
        authState.checked = true;
        applyDeviceClass();
        return authState;
      });
  }

  function needsLoginGate() {
    if (getEffectiveDeviceMode() === 'ipad') return false;
    if (authState.huisgenootId) return false;
    if (authState.isAdmin) return false;
    return true;
  }

  function showOrHideLoginGate() {
    var gate = document.getElementById('login-gate');
    if (!gate) return;

    if (isPasswordRecoveryMode) {
      document.body.classList.add('is-login-gate');
      gate.classList.remove('hidden');
      renderPasswordRecoveryScreen(gate);
      return;
    }

    if (!needsLoginGate()) {
      gate.classList.add('hidden');
      gate.innerHTML = '';
      document.body.classList.remove('is-login-gate');
      return;
    }

    document.body.classList.add('is-login-gate');
    gate.classList.remove('hidden');
    renderLoginGateStep1(gate);
  }

  function renderPasswordRecoveryScreen(gate) {
    gate.innerHTML =
      '<div class="login-card">' +
        '<div class="login-brand-row">' +
          '<h1 class="login-title">Nieuw wachtwoord instellen</h1>' +
          '<span class="tag tag-orange">Herstel</span>' +
        '</div>' +
        '<p class="form-help" style="margin:0 0 16px 0;">Kies een nieuw wachtwoord (minimaal 6 tekens). Daarna kun je direct met dit wachtwoord inloggen.</p>' +
        '<div id="recovery-pw-msg"></div>' +
        '<form id="recovery-pw-form">' +
          '<div class="form-field">' +
            '<label class="form-label" for="recovery-pw-1">Nieuw wachtwoord</label>' +
            '<input class="form-input" id="recovery-pw-1" type="password" minlength="6" autocomplete="new-password" required placeholder="Minimaal 6 tekens">' +
          '</div>' +
          '<div class="form-field">' +
            '<label class="form-label" for="recovery-pw-2">Herhaal nieuw wachtwoord</label>' +
            '<input class="form-input" id="recovery-pw-2" type="password" minlength="6" autocomplete="new-password" required placeholder="Nog een keer invullen">' +
          '</div>' +
          '<button type="submit" class="btn btn-primary btn-lg btn-full" id="recovery-pw-submit">Wachtwoord opslaan</button>' +
        '</form>' +
        '<div class="login-footer-actions" style="margin-top:14px;">' +
          '<button type="button" class="btn btn-sm" id="recovery-pw-cancel">Terug naar inloggen</button>' +
        '</div>' +
      '</div>';

    var pw1 = gate.querySelector('#recovery-pw-1');
    if (pw1) pw1.focus();

    gate.querySelector('#recovery-pw-cancel').addEventListener('click', function () {
      isPasswordRecoveryMode = false;
      clearRecoveryUrlParams();
      refreshAuthState().then(function () {
        showOrHideLoginGate();
        if (SD.app && SD.app.onAuthChanged) SD.app.onAuthChanged();
      });
    });

    gate.querySelector('#recovery-pw-form').addEventListener('submit', function (e) {
      e.preventDefault();
      var v1 = gate.querySelector('#recovery-pw-1').value;
      var v2 = gate.querySelector('#recovery-pw-2').value;
      var msgBox = gate.querySelector('#recovery-pw-msg');
      var btn = gate.querySelector('#recovery-pw-submit');
      msgBox.innerHTML = '';

      if (v1.length < 6) {
        msgBox.innerHTML = '<div class="form-error">Gebruik minimaal 6 tekens.</div>';
        return;
      }
      if (v1 !== v2) {
        msgBox.innerHTML = '<div class="form-error">De twee wachtwoorden zijn niet gelijk.</div>';
        return;
      }

      btn.disabled = true;
      btn.textContent = 'Opslaan…';

      SD.api
        .updateMyPassword(v1)
        .then(function () {
          isPasswordRecoveryMode = false;
          clearRecoveryUrlParams();
          return refreshAuthState();
        })
        .then(function () {
          showOrHideLoginGate();
          SD.utils.showToast('Nieuw wachtwoord opgeslagen!', 'success');
          if (SD.app && SD.app.onAuthChanged) SD.app.onAuthChanged();
        })
        .catch(function (err) {
          btn.disabled = false;
          btn.textContent = 'Wachtwoord opslaan';
          msgBox.innerHTML = '<div class="form-error">' + SD.utils.escapeHtml(err.message || 'Kon nieuw wachtwoord niet opslaan. Vraag eventueel een nieuwe herstellink aan.') + '</div>';
        });
    });
  }

  function loadLoginRoster() {
    return SD.api
      .fetchLoginRoster()
      .then(function (rows) {
        if (Array.isArray(rows) && rows.length > 0) {
          loginRosterCache = rows;
          return rows;
        }
        throw new Error('empty');
      })
      .catch(function () {
        // Fallback als migratie nog niet gedraaid is
        var eff = SD.offline && SD.offline.getEffectiveState ? SD.offline.getEffectiveState() : null;
        var hgs = (eff && eff.huisgenoten) || [];
        return hgs.map(function (h) {
          return { id: h.id, naam: h.naam, kleur: h.kleur, volgorde: h.volgorde, has_account: false };
        });
      });
  }

  function renderLoginGateStep1(gate) {
    gate.innerHTML =
      '<div class="login-card">' +
        '<div class="login-brand-row">' +
          '<h1 class="login-title">Huize Simba</h1>' +
          '<span class="tag tag-orange">Inloggen</span>' +
        '</div>' +
        '<p class="form-help" style="margin:0 0 16px 0;">Kies welke huisgenoot je bent om in te loggen. Huisgenoten zonder account staan grijs.</p>' +
        '<div id="login-roster-grid" class="login-roster-grid"><div class="loading-box" style="grid-column:1/-1;">Huisgenoten laden…</div></div>' +
        '<div class="login-footer-actions">' +
          '<button type="button" class="btn btn-sm" id="btn-gate-admin">Admin login (MacBook)</button>' +
          '<button type="button" class="btn btn-sm" id="btn-gate-ipad">Dit is de huis-iPad</button>' +
        '</div>' +
      '</div>';

    gate.querySelector('#btn-gate-ipad').addEventListener('click', function () {
      renderLoginGateAdminForm(gate, 'ipad');
    });
    gate.querySelector('#btn-gate-admin').addEventListener('click', function () {
      renderLoginGateAdminForm(gate, 'macbook');
    });

    loadLoginRoster().then(function (roster) {
      var grid = gate.querySelector('#login-roster-grid');
      if (!grid) return;
      if (!roster.length) {
        grid.innerHTML = '<div class="form-error" style="grid-column:1/-1;">Geen huisgenoten gevonden. Controleer je internetverbinding.</div>';
        return;
      }
      var html = '';
      for (var i = 0; i < roster.length; i++) {
        var h = roster[i];
        var hasAcc = !!h.has_account;
        html +=
          '<button type="button" class="login-person-btn' + (hasAcc ? '' : ' is-no-account') + '"' +
          (hasAcc ? ' data-login-hg="' + SD.utils.escapeHtml(h.id) + '"' : ' disabled') + '>' +
            '<span class="login-person-head">' +
              '<span class="tablet-person-dot" style="background-color:' + SD.utils.escapeHtml(SD.utils.safeTileColor(h.kleur)) + ';"></span>' +
              '<span>' + SD.utils.escapeHtml(h.naam) + '</span>' +
            '</span>' +
            (!hasAcc ? '<span class="login-no-acc-label">nog geen account</span>' : '') +
          '</button>';
      }
      grid.innerHTML = html;

      grid.querySelectorAll('[data-login-hg]').forEach(function (btn) {
        btn.addEventListener('click', function () {
          var id = btn.getAttribute('data-login-hg');
          var found = roster.find(function (r) { return r.id === id; });
          if (found) renderLoginGateStep2(gate, found);
        });
      });
    });
  }

  function renderLoginGateStep2(gate, person) {
    gate.innerHTML =
      '<div class="login-card">' +
        '<div class="login-brand-row">' +
          '<h1 class="login-title">Hoi ' + SD.utils.escapeHtml(person.naam) + '</h1>' +
          '<button type="button" class="btn btn-sm" id="btn-login-back">Ander kiezen</button>' +
        '</div>' +
        '<p class="form-help" style="margin:0 0 16px 0;">Vul je wachtwoord in om in te loggen op dit toestel. Je hoeft geen e-mailadres in te vullen.</p>' +
        '<div id="login-step2-err"></div>' +
        '<form id="login-step2-form">' +
          '<div class="form-field">' +
            '<label class="form-label" for="login-hg-pw">Wachtwoord</label>' +
            '<input class="form-input" id="login-hg-pw" type="password" autocomplete="current-password" required placeholder="Wachtwoord">' +
          '</div>' +
          '<button type="submit" class="btn btn-primary btn-lg btn-full" id="login-step2-submit">Inloggen als ' + SD.utils.escapeHtml(person.naam) + '</button>' +
        '</form>' +
        '<div style="margin-top:12px;text-align:center;">' +
          '<button type="button" class="btn btn-sm" id="btn-login-forgot" style="background:transparent;border-color:transparent;color:var(--accent);">Wachtwoord vergeten?</button>' +
        '</div>' +
      '</div>';

    gate.querySelector('#btn-login-back').addEventListener('click', function () {
      renderLoginGateStep1(gate);
    });
    var pwEl = gate.querySelector('#login-hg-pw');
    if (pwEl) pwEl.focus();

    gate.querySelector('#btn-login-forgot').addEventListener('click', function () {
      var forgotBtn = gate.querySelector('#btn-login-forgot');
      var errBox = gate.querySelector('#login-step2-err');
      forgotBtn.disabled = true;
      forgotBtn.textContent = 'Herstellink versturen…';
      errBox.innerHTML = '';

      var redirectTo = window.location.origin + window.location.pathname;
      SD.api
        .requestHousematePasswordReset(person.id, redirectTo)
        .then(function (res) {
          forgotBtn.disabled = false;
          forgotBtn.textContent = 'Wachtwoord vergeten?';
          errBox.innerHTML = '<div class="form-success">' + SD.utils.escapeHtml((res && res.message) || 'Herstellink verstuurd naar je e-mailadres.') + '</div>';
        })
        .catch(function (err) {
          forgotBtn.disabled = false;
          forgotBtn.textContent = 'Wachtwoord vergeten?';
          errBox.innerHTML = '<div class="form-error">' + SD.utils.escapeHtml(err.message || 'Herstelmail versturen mislukt.') + '</div>';
        });
    });

    gate.querySelector('#login-step2-form').addEventListener('submit', function (e) {
      e.preventDefault();
      var pw = pwEl.value;
      var btn = gate.querySelector('#login-step2-submit');
      var errBox = gate.querySelector('#login-step2-err');
      btn.disabled = true;
      btn.textContent = 'Bezig met inloggen…';
      errBox.innerHTML = '';

      SD.api
        .signInByHuisgenootId(person.id, pw)
        .then(function () {
          return refreshAuthState();
        })
        .then(function () {
          showOrHideLoginGate();
          SD.utils.showToast('Welkom ' + person.naam + '!', 'success');
          if (SD.app && SD.app.onAuthChanged) SD.app.onAuthChanged();
        })
        .catch(function (err) {
          btn.disabled = false;
          btn.textContent = 'Inloggen als ' + person.naam;
          errBox.innerHTML = '<div class="form-error">' + SD.utils.escapeHtml(err.message || 'Inloggen mislukt.') + '</div>';
        });
    });
  }

  function renderLoginGateAdminForm(gate, purpose) {
    var isIpadSetup = purpose === 'ipad';
    gate.innerHTML =
      '<div class="login-card">' +
        '<div class="login-brand-row">' +
          '<h1 class="login-title">' + (isIpadSetup ? 'Huis-iPad instellen' : 'Admin inloggen') + '</h1>' +
          '<button type="button" class="btn btn-sm" id="btn-admin-gate-back">Terug</button>' +
        '</div>' +
        '<p class="form-help" style="margin:0 0 16px 0;">' +
          (isIpadSetup
            ? 'Log één keer in als admin (huizesimba1@gmail.com). Daarna wordt dit toestel ingesteld als huis-iPad en automatisch weer uitgelogd als admin.'
            : 'Log in met het admin-account van Huize Simba (huizesimba1@gmail.com) voor de MacBook-beheerweergave.') +
        '</p>' +
        '<div id="admin-gate-err"></div>' +
        '<form id="admin-gate-form">' +
          '<div class="form-field">' +
            '<label class="form-label" for="gate-admin-email">Admin e-mailadres</label>' +
            '<input class="form-input" id="gate-admin-email" type="email" autocomplete="username" required value="huizesimba1@gmail.com">' +
          '</div>' +
          '<div class="form-field">' +
            '<label class="form-label" for="gate-admin-pw">Wachtwoord</label>' +
            '<input class="form-input" id="gate-admin-pw" type="password" autocomplete="current-password" required>' +
          '</div>' +
          '<button type="submit" class="btn btn-primary btn-lg btn-full" id="gate-admin-submit">' +
            (isIpadSetup ? 'Instellen als huis-iPad' : 'Inloggen als admin') +
          '</button>' +
        '</form>' +
        '<div style="margin-top:12px;text-align:center;">' +
          '<button type="button" class="btn btn-sm" id="btn-admin-gate-forgot" style="background:transparent;border-color:transparent;color:var(--accent);">Wachtwoord vergeten?</button>' +
        '</div>' +
      '</div>';

    gate.querySelector('#btn-admin-gate-back').addEventListener('click', function () {
      renderLoginGateStep1(gate);
    });
    var pwInput = gate.querySelector('#gate-admin-pw');
    if (pwInput) pwInput.focus();

    gate.querySelector('#btn-admin-gate-forgot').addEventListener('click', function () {
      var email = gate.querySelector('#gate-admin-email').value.trim();
      var errBox = gate.querySelector('#admin-gate-err');
      var forgotBtn = gate.querySelector('#btn-admin-gate-forgot');
      if (!email || email.indexOf('@') === -1) {
        errBox.innerHTML = '<div class="form-error">Vul eerst een geldig e-mailadres in.</div>';
        return;
      }
      forgotBtn.disabled = true;
      forgotBtn.textContent = 'Herstellink versturen…';
      errBox.innerHTML = '';
      var redirectTo = window.location.origin + window.location.pathname;
      SD.api
        .requestEmailPasswordReset(email, redirectTo)
        .then(function (res) {
          forgotBtn.disabled = false;
          forgotBtn.textContent = 'Wachtwoord vergeten?';
          errBox.innerHTML = '<div class="form-success">' + SD.utils.escapeHtml((res && res.message) || 'Herstellink verstuurd.') + '</div>';
        })
        .catch(function (err) {
          forgotBtn.disabled = false;
          forgotBtn.textContent = 'Wachtwoord vergeten?';
          errBox.innerHTML = '<div class="form-error">' + SD.utils.escapeHtml(err.message || 'Herstelmail versturen mislukt.') + '</div>';
        });
    });

    gate.querySelector('#admin-gate-form').addEventListener('submit', function (e) {
      e.preventDefault();
      var email = gate.querySelector('#gate-admin-email').value.trim();
      var pw = pwInput.value;
      var btn = gate.querySelector('#gate-admin-submit');
      var errBox = gate.querySelector('#admin-gate-err');
      btn.disabled = true;
      btn.textContent = 'Controleren…';
      errBox.innerHTML = '';

      SD.api
        .signInAdmin(email, pw)
        .then(function () {
          if (isIpadSetup) {
            // Zet op iPad en log direct weer uit als admin
            deviceMode = 'ipad';
            try { localStorage.setItem(DEVICE_KEY, 'ipad'); } catch (e2) {}
            return SD.api.signOutAdmin().then(function () {
              return refreshAuthState();
            }).then(function () {
              showOrHideLoginGate();
              SD.utils.showToast('Huis-iPad ingesteld (admin uitgelogd).', 'success');
              if (SD.app && SD.app.onDeviceModeChanged) SD.app.onDeviceModeChanged('ipad');
            });
          } else {
            return refreshAuthState().then(function () {
              deviceMode = 'macbook';
              try { localStorage.setItem(DEVICE_KEY, 'macbook'); } catch (e2) {}
              applyDeviceClass();
              showOrHideLoginGate();
              SD.utils.showToast('Ingelogd als admin.', 'success');
              if (SD.app && SD.app.onAuthChanged) SD.app.onAuthChanged();
            });
          }
        })
        .catch(function (err) {
          btn.disabled = false;
          btn.textContent = isIpadSetup ? 'Instellen als huis-iPad' : 'Inloggen als admin';
          errBox.innerHTML = '<div class="form-error">' + SD.utils.escapeHtml(err.message || 'Inloggen mislukt.') + '</div>';
        });
    });
  }

  // --- Gezamenlijke Instellingen-pagina (Mobiel, iPad en MacBook) ---

  function renderDeviceChoicesHtml(effMode, isAdmin) {
    return (
      '<div class="device-choice-grid">' +
        '<button type="button" class="device-choice-btn' + (effMode === 'mobiel' ? ' is-active' : '') + '" data-set-device="mobiel">' +
          '<strong>Mobiel</strong><span>Standaard · Vandaag, turven, taken &amp; agenda</span>' +
        '</button>' +
        '<button type="button" class="device-choice-btn' + (effMode === 'ipad' ? ' is-active' : '') + '" data-set-device="ipad">' +
          '<strong>iPad</strong><span>Huis-iPad · gedeeld turven, huistaken &amp; activiteiten</span>' +
        '</button>' +
        (isAdmin
          ? '<button type="button" class="device-choice-btn' + (effMode === 'macbook' ? ' is-active' : '') + '" data-set-device="macbook">' +
              '<strong>MacBook</strong><span>Alleen admin · brede beheerweergave</span>' +
            '</button>'
          : '') +
      '</div>'
    );
  }

  function renderSettingsPage(container, huistakenState) {
    if (!container) return;

    var effMode = getEffectiveDeviceMode();
    var isAdmin = authState.isAdmin;
    var isLoggedInHg = !!authState.huisgenootId;
    var isLight = themeMode === 'light';

    if (effMode === 'mobiel') {
      var modeLabel = effMode === 'mobiel' ? 'Mobiel' : (effMode === 'ipad' ? 'iPad' : 'MacBook');

      var jouwAppHtml =
        '<div class="meer-group">' +
          '<div class="meer-group-title">Jouw app</div>' +
          '<section class="section-card meer-card">' +
            '<details class="meer-accordion">' +
              '<summary class="meer-row-summary">' +
                '<div><strong>Pushmeldingen</strong><span>Taakmeldingen, ruilverzoeken &amp; agenda</span></div>' +
                '<span class="meer-row-chevron" aria-hidden="true">' + SD.utils.ICONS.chevronRight + '</span>' +
              '</summary>' +
              '<div class="meer-accordion-body"><div id="settings-push-slot"></div></div>' +
            '</details>' +
            (isLoggedInHg
              ? '<details class="meer-accordion">' +
                  '<summary class="meer-row-summary">' +
                    '<div><strong>Agenda op je telefoon</strong><span>Koppel met iPhone of Google Agenda</span></div>' +
                    '<span class="meer-row-chevron" aria-hidden="true">' + SD.utils.ICONS.chevronRight + '</span>' +
                  '</summary>' +
                  '<div class="meer-accordion-body agenda-sync">' +
                    '<p class="form-help" style="margin:0 0 12px 0;">Kies zelf wat er in je eigen agenda komt (iPhone of Android). Je bestaande link past zich vanzelf aan.</p>' +
                    '<div id="ics-feed-box" style="color:var(--text-secondary);font-size:14px;">Link ophalen…</div>' +
                  '</div>' +
                '</details>'
              : '') +
            '<label class="meer-row-toggle" for="toggle-light-theme">' +
              '<div><strong>Lichte modus</strong><span>Donker is standaard op dit toestel</span></div>' +
              '<input type="checkbox" id="toggle-light-theme" class="theme-checkbox"' + (isLight ? ' checked' : '') + '>' +
            '</label>' +
            '<details class="meer-accordion">' +
              '<summary class="meer-row-summary">' +
                '<div><strong>Apparaatkeuze</strong><span>Nu: ' + SD.utils.escapeHtml(modeLabel) + '</span></div>' +
                '<span class="meer-row-chevron" aria-hidden="true">' + SD.utils.ICONS.chevronRight + '</span>' +
              '</summary>' +
              '<div class="meer-accordion-body">' +
                '<p class="form-help" style="margin:0 0 10px 0;">Kies welk type toestel dit is. De indeling past zich hierop aan en wordt op dit toestel onthouden.</p>' +
                renderDeviceChoicesHtml(effMode, isAdmin) +
              '</div>' +
            '</details>' +
          '</section>' +
        '</div>';

      var accountGroupHtml = '';
      if (isLoggedInHg) {
        accountGroupHtml =
          '<div class="meer-group">' +
            '<div class="meer-group-title">Account</div>' +
            '<section class="section-card meer-card">' +
              '<div class="meer-row-static">' +
                '<div><strong>' + SD.utils.escapeHtml(authState.huisgenootNaam || 'Huisgenoot') + '</strong>' +
                  (authState.email ? '<span>' + SD.utils.escapeHtml(authState.email) + '</span>' : '') +
                '</div>' +
                '<span class="tag tag-green">Ingelogd</span>' +
              '</div>' +
              '<details class="meer-accordion">' +
                '<summary class="meer-row-summary">' +
                  '<div><strong>Wachtwoord wijzigen</strong><span>Nieuw wachtwoord instellen</span></div>' +
                  '<span class="meer-row-chevron" aria-hidden="true">' + SD.utils.ICONS.chevronRight + '</span>' +
                '</summary>' +
                '<div class="meer-accordion-body">' +
                  '<form id="settings-pw-form">' +
                    '<div class="form-field">' +
                      '<label class="form-label" for="settings-new-pw">Nieuw wachtwoord</label>' +
                      '<input class="form-input" id="settings-new-pw" type="password" minlength="6" required placeholder="Minimaal 6 tekens">' +
                    '</div>' +
                    '<button type="submit" class="btn btn-sm btn-primary" id="settings-pw-btn">Wachtwoord wijzigen</button>' +
                  '</form>' +
                '</div>' +
              '</details>' +
              '<button type="button" class="meer-row-btn" id="settings-logout-btn">' +
                '<div><strong>Uitloggen</strong><span>Afmelden op deze telefoon</span></div>' +
                '<span class="meer-row-chevron" aria-hidden="true">' + SD.utils.ICONS.chevronRight + '</span>' +
              '</button>' +
            '</section>' +
          '</div>';
      }

      var r04State = SD.r04 && SD.r04.getState ? SD.r04.getState() : null;
      var openShopCount = (r04State && SD.r04Logica) ? SD.r04Logica.countOpenBoodschappen(r04State.boodschappen || []) : 0;
      var myBday = SD.r04 && SD.r04.getMyBirthday ? SD.r04.getMyBirthday() : null;
      var bdayLabel = (myBday && SD.r04Logica)
        ? SD.r04Logica.formatBirthdayDutch(myBday.dag, myBday.maand)
        : 'Nog niet ingevuld';

      var overzichtenHtml =
        '<div class="meer-group">' +
          '<div class="meer-group-title">Overzichten</div>' +
          '<section class="section-card meer-card">' +
            '<button type="button" class="meer-row-btn" id="meer-open-boodschappen">' +
              '<div><strong>Boodschappenlijst</strong><span>' + (openShopCount > 0 ? openShopCount + ' open ' + (openShopCount === 1 ? 'product' : 'producten') : 'Gezamenlijke boodschappenlijst') + '</span></div>' +
              '<span class="meer-row-chevron" aria-hidden="true">' + SD.utils.ICONS.chevronRight + '</span>' +
            '</button>' +
            (isLoggedInHg
              ? '<button type="button" class="meer-row-btn" id="meer-open-verjaardag">' +
                  '<div><strong>Mijn verjaardag</strong><span>' + SD.utils.escapeHtml(bdayLabel) + '</span></div>' +
                  '<span class="meer-row-chevron" aria-hidden="true">' + SD.utils.ICONS.chevronRight + '</span>' +
                '</button>'
              : '') +
            '<button type="button" class="meer-row-btn" id="meer-open-jaar">' +
              '<div><strong>Jaaroverzicht</strong><span>Maandtotalen van het hele huis</span></div>' +
              '<span class="meer-row-chevron" aria-hidden="true">' + SD.utils.ICONS.chevronRight + '</span>' +
            '</button>' +
            '<button type="button" class="meer-row-btn" id="meer-open-taakdesc">' +
              '<div><strong>Alle taakbeschrijvingen</strong><span>Volledige checklists per huistaak</span></div>' +
              '<span class="meer-row-chevron" aria-hidden="true">' + SD.utils.ICONS.chevronRight + '</span>' +
            '</button>' +
          '</section>' +
        '</div>';

      var beheerHtml =
        '<div class="meer-group">' +
          '<div class="meer-group-title">Beheer</div>' +
          '<section class="section-card meer-card">' +
            (isAdmin
              ? '<div class="meer-row-static">' +
                  '<div><strong>Admin actief</strong><span>' + SD.utils.escapeHtml(authState.email || 'huizesimba1@gmail.com') + '</span></div>' +
                  '<span class="tag tag-orange">Admin</span>' +
                '</div>' +
                '<button type="button" class="meer-row-btn" id="settings-open-admin-btn">' +
                  '<div><strong>Adminpaneel openen</strong><span>Huisgenoten, rooster &amp; standen</span></div>' +
                  '<span class="meer-row-chevron" aria-hidden="true">' + SD.utils.ICONS.chevronRight + '</span>' +
                '</button>' +
                '<button type="button" class="meer-row-btn" id="settings-admin-logout-btn">' +
                  '<div><strong>Uitloggen als admin</strong><span>Terug naar normale toegang</span></div>' +
                  '<span class="meer-row-chevron" aria-hidden="true">' + SD.utils.ICONS.chevronRight + '</span>' +
                '</button>'
              : '<details class="meer-accordion">' +
                  '<summary class="meer-row-summary">' +
                    '<div><strong>Admin-login</strong><span>Alleen voor huisbeheer</span></div>' +
                    '<span class="meer-row-chevron" aria-hidden="true">' + SD.utils.ICONS.chevronRight + '</span>' +
                  '</summary>' +
                  '<div class="meer-accordion-body">' +
                    '<p class="form-help" style="margin:0 0 12px 0;">Alleen voor het huisbeheer (<code>huizesimba1@gmail.com</code>). Na inloggen kun je ook de MacBook-weergave kiezen.</p>' +
                    '<div id="settings-admin-err"></div>' +
                    '<form id="settings-admin-login-form">' +
                      '<div class="form-field">' +
                        '<label class="form-label" for="settings-admin-email">E-mailadres</label>' +
                        '<input class="form-input" id="settings-admin-email" type="email" autocomplete="username" required value="huizesimba1@gmail.com">' +
                      '</div>' +
                      '<div class="form-field">' +
                        '<label class="form-label" for="settings-admin-pw">Wachtwoord</label>' +
                        '<input class="form-input" id="settings-admin-pw" type="password" autocomplete="current-password" required>' +
                      '</div>' +
                      '<button type="submit" class="btn btn-primary btn-full" id="settings-admin-submit">Inloggen als admin</button>' +
                    '</form>' +
                  '</div>' +
                '</details>') +
          '</section>' +
        '</div>';

      container.innerHTML =
        '<div class="settings-stack">' +
          '<h1 class="meer-page-title">Instellingen &amp; meer</h1>' +
          jouwAppHtml +
          accountGroupHtml +
          overzichtenHtml +
          beheerHtml +
        '</div>';

      var openShopBtn = container.querySelector('#meer-open-boodschappen');
      if (openShopBtn) {
        openShopBtn.addEventListener('click', function () {
          if (SD.app && SD.app.openPhoneBoodschappen) SD.app.openPhoneBoodschappen('meer');
        });
      }
      var openVerjaardagBtn = container.querySelector('#meer-open-verjaardag');
      if (openVerjaardagBtn) {
        openVerjaardagBtn.addEventListener('click', function () {
          if (SD.r04 && SD.r04.openMijnVerjaardagModal) SD.r04.openMijnVerjaardagModal();
        });
      }
      var openJaarBtn = container.querySelector('#meer-open-jaar');
      if (openJaarBtn) {
        openJaarBtn.addEventListener('click', function () {
          if (SD.jaaroverzicht && SD.jaaroverzicht.open) SD.jaaroverzicht.open();
        });
      }
      var openTaakDescBtn = container.querySelector('#meer-open-taakdesc');
      if (openTaakDescBtn) {
        openTaakDescBtn.addEventListener('click', function () {
          if (SD.huistaken && SD.huistaken.openAllDescriptionsModal) {
            SD.huistaken.openAllDescriptionsModal();
          }
        });
      }

      bindSettingsCommonEvents(container, huistakenState, isLoggedInHg);
      return;
    }

    var deviceHtml =
      '<section class="section-card">' +
        '<h2 class="section-card-title">Apparaat</h2>' +
        '<p class="form-help" style="margin:0 0 12px 0;">Kies welk type toestel dit is. De indeling past zich hierop aan en wordt op dit toestel onthouden.</p>' +
        renderDeviceChoicesHtml(effMode, isAdmin) +
      '</section>';

    var themeHtml =
      '<section class="section-card">' +
        '<h2 class="section-card-title">Weergave &amp; thema</h2>' +
        '<label class="theme-toggle-row" for="toggle-light-theme">' +
          '<div>' +
            '<div class="admin-item-title">Lichte modus gebruiken</div>' +
            '<div class="admin-item-meta">Donker is standaard; vink aan voor een licht thema op dit toestel.</div>' +
          '</div>' +
          '<input type="checkbox" id="toggle-light-theme" class="theme-checkbox"' + (isLight ? ' checked' : '') + '>' +
        '</label>' +
      '</section>';

    var pushPlaceholder = '';

    var icsHtml = '';
    if (isLoggedInHg) {
      icsHtml =
        '<section class="section-card agenda-sync">' +
          '<h2 class="section-card-title">Agenda op je telefoon</h2>' +
          '<p class="form-help" style="margin:0 0 12px 0;">Zet je huistaken en de huisactiviteiten waarvoor je bent uitgenodigd in je eigen agenda (iPhone of Android). Ruil je een taak of komt er een huisavond bij, dan past je agenda zich vanzelf aan.</p>' +
          '<div id="ics-feed-box" style="color:var(--text-secondary);font-size:14px;">Link ophalen…</div>' +
        '</section>';
    }

    var accountHtml = '';
    if (isLoggedInHg) {
      accountHtml =
        '<section class="section-card">' +
          '<h2 class="section-card-title">Jouw account</h2>' +
          '<div class="form-success" style="margin-bottom:12px;">Ingelogd als <strong>' + SD.utils.escapeHtml(authState.huisgenootNaam || 'Huisgenoot') + '</strong>' +
            (authState.email ? ' (' + SD.utils.escapeHtml(authState.email) + ')' : '') + '</div>' +
          '<form id="settings-pw-form">' +
            '<div class="form-field">' +
              '<label class="form-label" for="settings-new-pw">Nieuw wachtwoord instellen</label>' +
              '<input class="form-input" id="settings-new-pw" type="password" minlength="6" required placeholder="Minimaal 6 tekens">' +
            '</div>' +
            '<button type="submit" class="btn btn-sm btn-primary" id="settings-pw-btn">Wachtwoord wijzigen</button>' +
          '</form>' +
          '<div style="margin-top:14px;padding-top:12px;border-top:1px solid var(--border-subtle);">' +
            '<button type="button" class="btn btn-full" id="settings-logout-btn">Uitloggen</button>' +
          '</div>' +
        '</section>';
    }

    var adminHtml =
      '<section class="section-card">' +
        '<h2 class="section-card-title">Admin</h2>' +
        (isAdmin
          ? '<div class="form-success" style="margin-bottom:12px;">Ingelogd als admin (' + SD.utils.escapeHtml(authState.email || 'huizesimba1@gmail.com') + ').' +
              (effMode === 'ipad' ? ' Op de huis-iPad word je na 10 minuten zonder activiteit automatisch uitgelogd.' : '') +
            '</div>' +
            '<div class="task-actions-stack">' +
              (effMode !== 'macbook'
                ? '<button type="button" class="btn btn-primary btn-full" id="settings-open-admin-btn">Adminpaneel openen</button>'
                : '') +
              '<button type="button" class="btn btn-full" id="settings-admin-logout-btn">Uitloggen als admin</button>' +
            '</div>'
          : '<p class="form-help" style="margin:0 0 12px 0;">Alleen voor het huisbeheer (<code>huizesimba1@gmail.com</code>). Na inloggen kun je ook de MacBook-weergave kiezen.</p>' +
            '<div id="settings-admin-err"></div>' +
            '<form id="settings-admin-login-form">' +
              '<div class="form-field">' +
                '<label class="form-label" for="settings-admin-email">E-mailadres</label>' +
                '<input class="form-input" id="settings-admin-email" type="email" autocomplete="username" required value="huizesimba1@gmail.com">' +
              '</div>' +
              '<div class="form-field">' +
                '<label class="form-label" for="settings-admin-pw">Wachtwoord</label>' +
                '<input class="form-input" id="settings-admin-pw" type="password" autocomplete="current-password" required>' +
              '</div>' +
              '<button type="submit" class="btn btn-primary btn-full" id="settings-admin-submit">Inloggen als admin</button>' +
            '</form>') +
      '</section>';

    container.innerHTML =
      '<div class="settings-stack">' +
        deviceHtml +
        themeHtml +
        pushPlaceholder +
        icsHtml +
        accountHtml +
        adminHtml +
      '</div>';

    bindSettingsCommonEvents(container, huistakenState, isLoggedInHg);
  }

  function bindSettingsCommonEvents(container, huistakenState, isLoggedInHg) {

    // 1. Apparaatkeuze
    container.querySelectorAll('[data-set-device]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var nextMode = btn.getAttribute('data-set-device');
        setDeviceMode(nextMode);
      });
    });

    // 2. Thema
    var lightToggle = container.querySelector('#toggle-light-theme');
    if (lightToggle) {
      lightToggle.addEventListener('change', function () {
        applyTheme(lightToggle.checked ? 'light' : 'dark', true);
      });
    }

    // 3. Push-sectie op Mobiel
    var pushSlot = container.querySelector('#settings-push-slot');
    if (pushSlot && SD.pushUi && SD.pushUi.renderPushSection) {
      SD.pushUi.renderPushSection(pushSlot, huistakenState, authState.huisgenootId);
    }

    // 4. Agenda-koppeling (alle ingelogde huisgenoten)
    if (isLoggedInHg) {
      loadIcsFeedBox(container.querySelector('#ics-feed-box'), false);
    }

    // 5. Wachtwoord wijzigen & Uitloggen
    var pwForm = container.querySelector('#settings-pw-form');
    if (pwForm) {
      pwForm.addEventListener('submit', function (e) {
        e.preventDefault();
        var newPw = container.querySelector('#settings-new-pw').value;
        var btn = container.querySelector('#settings-pw-btn');
        btn.disabled = true;
        btn.textContent = 'Opslaan…';
        SD.api
          .updateMyPassword(newPw)
          .then(function () {
            container.querySelector('#settings-new-pw').value = '';
            btn.disabled = false;
            btn.textContent = 'Wachtwoord wijzigen';
            SD.utils.showToast('Wachtwoord gewijzigd.', 'success');
          })
          .catch(function (err) {
            btn.disabled = false;
            btn.textContent = 'Wachtwoord wijzigen';
            SD.utils.showToast(err.message || 'Wachtwoord wijzigen mislukt.', 'error');
          });
      });
    }

    var logoutBtn = container.querySelector('#settings-logout-btn');
    if (logoutBtn) {
      logoutBtn.addEventListener('click', function () {
        SD.api.signOutAdmin().then(function () {
          return refreshAuthState();
        }).then(function () {
          SD.utils.showToast('Uitgelogd.', 'info');
          showOrHideLoginGate();
          if (SD.app && SD.app.onAuthChanged) SD.app.onAuthChanged();
        });
      });
    }

    // 6. Admin login / open / logout
    var openAdminBtn = container.querySelector('#settings-open-admin-btn');
    if (openAdminBtn) {
      openAdminBtn.addEventListener('click', function () {
        if (SD.admin && SD.admin.open) SD.admin.open();
      });
    }

    var adminLogoutBtn = container.querySelector('#settings-admin-logout-btn');
    if (adminLogoutBtn) {
      adminLogoutBtn.addEventListener('click', function () {
        clearIpadAdminTimer();
        SD.api.signOutAdmin().then(function () {
          if (deviceMode === 'macbook') {
            deviceMode = 'mobiel';
            try { localStorage.setItem(DEVICE_KEY, 'mobiel'); } catch (e) {}
          }
          return refreshAuthState();
        }).then(function () {
          SD.utils.showToast('Uitgelogd als admin.', 'info');
          showOrHideLoginGate();
          if (SD.app && SD.app.onAuthChanged) SD.app.onAuthChanged();
        });
      });
    }

    var adminLoginForm = container.querySelector('#settings-admin-login-form');
    if (adminLoginForm) {
      adminLoginForm.addEventListener('submit', function (e) {
        e.preventDefault();
        var email = container.querySelector('#settings-admin-email').value.trim();
        var pw = container.querySelector('#settings-admin-pw').value;
        var btn = container.querySelector('#settings-admin-submit');
        var errBox = container.querySelector('#settings-admin-err');
        btn.disabled = true;
        btn.textContent = 'Bezig met inloggen…';
        errBox.innerHTML = '';

        SD.api
          .signInAdmin(email, pw)
          .then(function () {
            return refreshAuthState();
          })
          .then(function () {
            SD.utils.showToast('Ingelogd als admin.', 'success');
            if (SD.app && SD.app.onAuthChanged) SD.app.onAuthChanged();
          })
          .catch(function (err) {
            btn.disabled = false;
            btn.textContent = 'Inloggen als admin';
            errBox.innerHTML = '<div class="form-error">' + SD.utils.escapeHtml(err.message || 'Inloggen mislukt.') + '</div>';
          });
      });
    }
  }

  function detectPhoneOs() {
    var ua = (navigator.userAgent || '').toLowerCase();
    if (/android/.test(ua)) return 'android';
    // iPadOS meldt zich als Mac; het aanraakscherm verraadt het
    if (/iphone|ipad|ipod/.test(ua) || (/macintosh/.test(ua) && navigator.maxTouchPoints > 1)) return 'ios';
    return 'other';
  }

  function copyAgendaLink(text, inputEl) {
    function fallbackCopy() {
      if (!inputEl) return;
      inputEl.select();
      try { document.execCommand('copy'); } catch (e) { /* niets */ }
      SD.utils.showToast('Agenda-link gekopieerd!', 'success');
    }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(function () {
        SD.utils.showToast('Agenda-link gekopieerd!', 'success');
      }, fallbackCopy);
    } else {
      fallbackCopy();
    }
  }

  function renderAgendaPrefSwitchHtml(id, prefKey, title, subtitle, checked) {
    var esc = SD.utils.escapeHtml;
    return (
      '<label class="r05-switch-row" for="' + esc(id) + '">' +
        '<div class="r05-switch-text">' +
          '<strong>' + esc(title) + '</strong>' +
          '<span>' + esc(subtitle) + '</span>' +
        '</div>' +
        '<span class="r05-switch">' +
          '<input type="checkbox" id="' + esc(id) + '" data-ics-pref="' + esc(prefKey) + '"' + (checked ? ' checked' : '') + '>' +
          '<span class="r05-switch-slider" aria-hidden="true"></span>' +
        '</span>' +
      '</label>'
    );
  }

  function buildAgendaSyncHtml(httpsUrl, webcalUrl, googleUrl, os, voorkeuren) {
    var esc = SD.utils.escapeHtml;
    var prefs = SD.r05Logica
      ? SD.r05Logica.normalizeAgendaPrefs(voorkeuren)
      : { huisactiviteiten: true, samen_eten_woonkamer: false, verjaardagen: false, huistaak: true };

    var prefsHtml =
      '<div class="r05-ics-prefs">' +
        '<div class="r05-ics-group">' +
          '<div class="r05-ics-group-title">Huis</div>' +
          '<div class="r05-ics-card">' +
            renderAgendaPrefSwitchHtml('ics-pref-huisactiviteiten', 'huisactiviteiten', 'Huisactiviteiten', 'Uitgenodigde huisavonden en activiteiten', prefs.huisactiviteiten) +
            renderAgendaPrefSwitchHtml('ics-pref-samen-eten', 'samen_eten_woonkamer', 'Samen eten en woonkamer', 'Eetpolls en woonkamerreserveringen', prefs.samen_eten_woonkamer) +
            renderAgendaPrefSwitchHtml('ics-pref-verjaardagen', 'verjaardagen', 'Verjaardagen', 'Verjaardagen van huisgenoten', prefs.verjaardagen) +
          '</div>' +
        '</div>' +
        '<div class="r05-ics-group">' +
          '<div class="r05-ics-group-title">Persoonlijk</div>' +
          '<div class="r05-ics-card">' +
            renderAgendaPrefSwitchHtml('ics-pref-huistaak', 'huistaak', 'Mijn huistaak', 'Jouw huistaken op de uitvoerdagen', prefs.huistaak) +
          '</div>' +
        '</div>' +
        '<p class="form-help" style="margin:8px 0 12px 0;">Wijzigingen werken direct in je bestaande agenda-link; je hoeft geen nieuwe link toe te voegen. Agenda-apps verversen zelf met vertraging (iPhone meestal elk uur, Google Agenda soms na een paar uur tot een dag).</p>' +
      '</div>';

    var iosBtn =
      '<a class="btn' + (os !== 'android' ? ' btn-primary' : '') + ' agenda-sync-btn" id="btn-ics-apple" href="' + esc(webcalUrl) + '">' +
        'iPhone / Apple Agenda' +
      '</a>';
    var googleBtn =
      '<a class="btn' + (os === 'android' ? ' btn-primary' : '') + ' agenda-sync-btn" id="btn-ics-google" href="' + esc(googleUrl) + '" target="_blank" rel="noopener">' +
        'Android / Google Agenda' +
      '</a>';

    var iosSteps =
      '<div class="agenda-sync-steps">' +
        '<strong>iPhone</strong>' +
        '<ol>' +
          '<li>Tik hierboven op <b>iPhone / Apple Agenda</b> en kies <b>Abonneer</b>. Tik daarna op <b>Voeg toe</b> en dan op <b>Gereed</b>.</li>' +
          '<li>Krijg je een lijst met afspraken en de knop <b>Voeg alle toe</b>? Tik daar <b>niet</b> op: dan krijg je een kopie die nooit meer wordt bijgewerkt. Doe dan stap 3.</li>' +
          '<li>Tik op <b>Kopieer link</b>. Ga naar <b>Instellingen → Apps → Agenda → Agenda-accounts → Voeg account toe → Andere → Voeg agenda-abonnement toe</b>. Plak de link, tik op <b>Volgende</b> en dan op <b>Bewaar</b>.</li>' +
        '</ol>' +
        '<p class="form-help" style="margin:6px 0 0 0;">Je iPhone ververst meestal ongeveer elk uur.</p>' +
      '</div>';

    var androidSteps =
      '<div class="agenda-sync-steps">' +
        '<strong>Android (Google Agenda)</strong>' +
        '<ol>' +
          '<li>Tik hierboven op <b>Android / Google Agenda</b>. Kies het Google-account waarmee je Google Agenda gebruikt en tik op <b>Toevoegen</b>.</li>' +
          '<li>Lukt dat niet op je telefoon? De app Google Agenda kan zelf geen link toevoegen. Doe het dan één keer op een computer: tik op <b>Kopieer link</b> en stuur de link naar jezelf. Open op de computer <b>calendar.google.com</b>, klik links bij <b>Andere agenda\'s</b> op <b>+</b> en dan op <b>Via URL</b>. Plak de link en klik op <b>Agenda toevoegen</b>.</li>' +
          '<li>Zie je de agenda daarna niet op je telefoon? Open de app <b>Google Agenda</b>, tik op <b>☰ → Instellingen</b>, tik op <b>Huize Simba</b> en zet <b>Synchroniseren</b> aan.</li>' +
        '</ol>' +
        '<p class="form-help" style="margin:6px 0 0 0;">Google ververst traag: een wijziging kan een paar uur duren, soms tot een dag. Dat kun je niet sneller zetten.</p>' +
      '</div>';

    return (
      prefsHtml +
      '<div class="agenda-sync-actions">' +
        (os === 'android' ? googleBtn + iosBtn : iosBtn + googleBtn) +
      '</div>' +
      '<input type="text" class="form-input" id="ics-url-input" readonly value="' + esc(httpsUrl) + '" style="font-size:13px;margin:10px 0 8px 0;">' +
      '<div style="display:flex;gap:8px;flex-wrap:wrap;">' +
        '<button type="button" class="btn btn-sm" id="btn-copy-ics">Kopieer link</button>' +
        '<button type="button" class="btn btn-sm" id="btn-regen-ics">Nieuwe link maken</button>' +
      '</div>' +
      '<details class="agenda-sync-help">' +
        '<summary>Lukt het niet? Stap voor stap</summary>' +
        (os === 'android' ? androidSteps + iosSteps : iosSteps + androidSteps) +
        '<div class="agenda-sync-steps">' +
          '<strong>Goed om te weten</strong>' +
          '<ul>' +
            '<li>De agenda werkt één kant op: wat je in je eigen agenda verandert, komt niet terug in de app.</li>' +
            '<li>Deze link is alleen van jou. Deel hem niet: wie hem heeft, ziet jouw huistaken.</li>' +
            '<li><b>Nieuwe link maken</b> zet de oude link uit. Voeg daarna de nieuwe link opnieuw toe en verwijder de oude agenda.</li>' +
          '</ul>' +
        '</div>' +
      '</details>'
    );
  }

  function loadIcsFeedBox(box, regenerate) {
    if (!box) return;
    box.innerHTML = '<span style="color:var(--text-secondary);">Link ' + (regenerate ? 'vernieuwen' : 'ophalen') + '…</span>';
    SD.api
      .getOrCreateAgendaToken(regenerate)
      .then(function (res) {
        var token = res && res.token;
        if (!token) throw new Error('Geen token ontvangen.');
        var prefs = SD.r05Logica
          ? SD.r05Logica.normalizeAgendaPrefs(res && res.voorkeuren)
          : { huisactiviteiten: true, samen_eten_woonkamer: false, verjaardagen: false, huistaak: true };
        var path = '/api/agenda/' + token + '.ics';
        var httpsUrl = window.location.origin + path;
        var webcalUrl = 'webcal://' + window.location.host + path;
        var googleUrl = 'https://calendar.google.com/calendar/r?cid=' + encodeURIComponent(webcalUrl);
        box.innerHTML = buildAgendaSyncHtml(httpsUrl, webcalUrl, googleUrl, detectPhoneOs(), prefs);

        var prefInputs = box.querySelectorAll('[data-ics-pref]');
        function syncInputsToPrefs(targetPrefs) {
          prefInputs.forEach(function (inp) {
            var k = inp.getAttribute('data-ics-pref');
            if (k in targetPrefs) inp.checked = !!targetPrefs[k];
          });
        }

        prefInputs.forEach(function (inp) {
          inp.addEventListener('change', function () {
            if (SD.app && SD.app.isOnline && !SD.app.isOnline()) {
              syncInputsToPrefs(prefs);
              SD.utils.showToast('Geen internetverbinding. Voorkeuren niet opgeslagen.', 'error');
              return;
            }
            var nextPrefs = {
              huisactiviteiten: prefs.huisactiviteiten,
              samen_eten_woonkamer: prefs.samen_eten_woonkamer,
              verjaardagen: prefs.verjaardagen,
              huistaak: prefs.huistaak
            };
            prefInputs.forEach(function (el) {
              var k = el.getAttribute('data-ics-pref');
              if (k in nextPrefs) nextPrefs[k] = !!el.checked;
              el.disabled = true;
            });

            SD.api
              .setAgendaVoorkeuren(nextPrefs)
              .then(function (saveRes) {
                prefs = (SD.r05Logica && saveRes && saveRes.voorkeuren)
                  ? SD.r05Logica.normalizeAgendaPrefs(saveRes.voorkeuren)
                  : nextPrefs;
                syncInputsToPrefs(prefs);
                SD.utils.showToast('Agenda-voorkeuren opgeslagen.', 'success');
              })
              .catch(function (err) {
                syncInputsToPrefs(prefs);
                SD.utils.showToast((err && err.message) || 'Kon agenda-voorkeuren niet opslaan.', 'error');
              })
              .then(function () {
                prefInputs.forEach(function (el) { el.disabled = false; });
              });
          });
        });

        box.querySelector('#btn-copy-ics').addEventListener('click', function () {
          copyAgendaLink(httpsUrl, box.querySelector('#ics-url-input'));
        });

        box.querySelector('#btn-regen-ics').addEventListener('click', function () {
          var ok = window.confirm('Weet je het zeker? De huidige link stopt dan met werken. Je moet de nieuwe link daarna opnieuw aan je agenda toevoegen.');
          if (ok) loadIcsFeedBox(box, true);
        });
      })
      .catch(function (err) {
        box.innerHTML = '<div class="form-error" style="margin:0;">' + SD.utils.escapeHtml(err.message || 'Kon agenda-link niet ophalen.') + '</div>';
      });
  }

  loadStoredPreferences();
  bindIpadActivityListeners();
  bindRecoveryListener();

  SD.settings = {
    getDeviceMode: getEffectiveDeviceMode,
    setDeviceMode: setDeviceMode,
    getTheme: getTheme,
    applyTheme: applyTheme,
    getAuthState: function () { return authState; },
    refreshAuthState: refreshAuthState,
    needsLoginGate: needsLoginGate,
    showOrHideLoginGate: showOrHideLoginGate,
    renderSettingsPage: renderSettingsPage
  };

  global.SD = SD;
})(window);
