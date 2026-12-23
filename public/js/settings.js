/* ============================================================================
   Huize Simba — Toestel, Thema (incl. iPad auto-donker 20:00–08:00),
                 Inlogscherm (E4) & Meer/Instellingen (E3, F8, G1)
   ============================================================================ */

(function (global) {
  'use strict';

  var SD = global.SD || {};

  var DEVICE_KEY = 'sd_device_mode_v2';
  var THEME_KEY = 'sd_theme_v2';
  var IPAD_AUTO_DARK_KEY = 'sd_ipad_auto_dark_v1';
  var LEGACY_HG_KEY = 'sd_selected_huisgenoot_v1';
  var IPAD_ADMIN_TIMEOUT_MS = 10 * 60 * 1000;

  var deviceMode = 'mobiel';
  var themeMode = 'dark';
  var ipadAutoDark = true;
  var ipadThemeTimer = null;
  var ipadThemeInterval = null;
  var ipadAdminTimer = null;
  var authState = {
    checked: false,
    session: null,
    isAdmin: false,
    huisgenootId: null,
    huisgenootNaam: null,
    email: null
  };
  var loginRosterCache = null;
  var isPasswordRecoveryMode = false;
  var pickedLoginPerson = null;
  var showLoginAdmin = false;
  var showLoginIpad = false;
  var ipadBeheerReturn = false;

  function esc(str) { return SD.utils.escapeHtml(str); }
  function ic(name) { return SD.dsIcons ? SD.dsIcons.icon(name) : ''; }
  function tile(name, cat, extra) { return SD.dsIcons ? SD.dsIcons.tile(name, cat, extra) : ''; }
  function person(naam, kleur, extra) { return SD.dsIcons ? SD.dsIcons.person(naam, kleur, extra) : ''; }

  function urlIndicatesRecovery() {
    try {
      var hash = String(window.location.hash || '');
      var search = String(window.location.search || '');
      return hash.indexOf('type=recovery') !== -1 || search.indexOf('type=recovery') !== -1;
    } catch (e) { return false; }
  }

  function clearRecoveryUrlParams() {
    try {
      if (window.history && window.history.replaceState) {
        window.history.replaceState(null, document.title, window.location.pathname);
      }
    } catch (e) {}
  }

  function bindRecoveryListener() {
    if (urlIndicatesRecovery()) isPasswordRecoveryMode = true;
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
      deviceMode = (d === 'mobiel' || d === 'ipad' || d === 'macbook') ? d : 'mobiel';
      var t = localStorage.getItem(THEME_KEY);
      themeMode = t === 'light' ? 'light' : 'dark';
      var ad = localStorage.getItem(IPAD_AUTO_DARK_KEY);
      ipadAutoDark = ad !== '0';
    } catch (e) {
      deviceMode = 'mobiel';
      themeMode = 'dark';
      ipadAutoDark = true;
    }
    applyDeviceClass();
    applyEffectiveTheme();
    scheduleIpadAutoTheme();
  }

  function getEffectiveDeviceMode() {
    if (deviceMode === 'macbook' && !authState.isAdmin) return 'mobiel';
    return deviceMode;
  }

  function applyTheme(theme, persist) {
    themeMode = theme === 'light' ? 'light' : 'dark';
    var root = document.documentElement;
    root.classList.toggle('dark', themeMode === 'dark');
    root.setAttribute('data-theme', themeMode);
    if (persist !== false) {
      try { localStorage.setItem(THEME_KEY, themeMode); } catch (e) {}
    }
  }

  function applyEffectiveTheme() {
    if (getEffectiveDeviceMode() === 'ipad' && ipadAutoDark && SD.r06Logica) {
      var autoDark = SD.r06Logica.shouldIpadBeDark(new Date());
      applyTheme(autoDark ? 'dark' : 'light', false);
    } else {
      applyTheme(themeMode, false);
    }
  }

  // F8: Live wisselen op 20:00 en 08:00 NL-tijd zonder verversen
  function scheduleIpadAutoTheme() {
    if (ipadThemeTimer) { clearTimeout(ipadThemeTimer); ipadThemeTimer = null; }
    if (ipadThemeInterval) { clearInterval(ipadThemeInterval); ipadThemeInterval = null; }
    if (getEffectiveDeviceMode() !== 'ipad' || !ipadAutoDark || !SD.r06Logica) return;

    var ms = SD.r06Logica.msUntilNextIpadThemeBoundary(new Date());
    ipadThemeTimer = setTimeout(function () {
      applyEffectiveTheme();
      scheduleIpadAutoTheme();
    }, ms);
    if (ipadThemeTimer && typeof ipadThemeTimer.unref === 'function') ipadThemeTimer.unref();

    // Backup-check elke 30s (bijv. als iPad uit slaap komt)
    ipadThemeInterval = setInterval(function () {
      applyEffectiveTheme();
    }, 30000);
    if (ipadThemeInterval && typeof ipadThemeInterval.unref === 'function') ipadThemeInterval.unref();
  }

  function setIpadAutoDark(enabled) {
    ipadAutoDark = !!enabled;
    try { localStorage.setItem(IPAD_AUTO_DARK_KEY, ipadAutoDark ? '1' : '0'); } catch (e) {}
    applyEffectiveTheme();
    scheduleIpadAutoTheme();
  }

  function getTheme() { return themeMode; }
  function isIpadAutoDark() { return ipadAutoDark; }

  function applyDeviceClass() {
    var eff = getEffectiveDeviceMode();
    var root = document.documentElement;
    root.classList.remove('ds-wall', 'ds-desk');
    if (eff === 'ipad') root.classList.add('ds-wall');
    if (eff === 'macbook') root.classList.add('ds-desk');
    document.body.classList.remove('device-mobiel', 'device-ipad', 'device-macbook');
    document.body.classList.add('device-' + eff);
  }

  function setDeviceMode(mode) {
    if (mode !== 'mobiel' && mode !== 'ipad' && mode !== 'macbook') return;
    if (mode === 'macbook' && !authState.isAdmin) {
      SD.dsUi.showToast('De MacBook-versie is alleen beschikbaar na admin login.', { isError: true });
      return;
    }
    if (mode !== 'macbook') ipadBeheerReturn = false;
    deviceMode = mode;
    try { localStorage.setItem(DEVICE_KEY, mode); } catch (e) {}
    applyDeviceClass();
    applyEffectiveTheme();
    scheduleIpadAutoTheme();
    if (SD.app && SD.app.onDeviceModeChanged) {
      SD.app.onDeviceModeChanged(getEffectiveDeviceMode());
    }
  }

  function openBeheerFromIpad() {
    if (!authState.isAdmin) {
      SD.dsUi.showToast('Beheer is alleen beschikbaar na admin login.', { isError: true });
      return;
    }
    ipadBeheerReturn = true;
    deviceMode = 'macbook';
    applyDeviceClass();
    applyEffectiveTheme();
    resetIpadAdminTimer();
    if (SD.app && SD.app.onDeviceModeChanged) {
      SD.app.onDeviceModeChanged(getEffectiveDeviceMode());
    }
  }

  function closeBeheerToIpad() {
    ipadBeheerReturn = false;
    clearIpadAdminTimer();
    deviceMode = 'ipad';
    try { localStorage.setItem(DEVICE_KEY, 'ipad'); } catch (e) {}
    applyDeviceClass();
    applyEffectiveTheme();
    scheduleIpadAutoTheme();
    if (SD.app && SD.app.onDeviceModeChanged) {
      SD.app.onDeviceModeChanged(getEffectiveDeviceMode());
    }
  }

  // --- iPad Admin 10-minuten auto-uitloggen (F7) ---

  function isIpadAdminActive() {
    return authState.isAdmin && (getEffectiveDeviceMode() === 'ipad' || ipadBeheerReturn);
  }

  function clearIpadAdminTimer() {
    if (ipadAdminTimer) { clearTimeout(ipadAdminTimer); ipadAdminTimer = null; }
  }

  function resetIpadAdminTimer() {
    clearIpadAdminTimer();
    if (!isIpadAdminActive()) return;
    ipadAdminTimer = setTimeout(function () {
      ipadAdminTimer = null;
      if (isIpadAdminActive()) {
        var wasInBeheer = ipadBeheerReturn;
        SD.api.signOutAdmin().then(function () {
          authState.session = null;
          authState.isAdmin = false;
          ipadBeheerReturn = false;
          if (wasInBeheer) {
            deviceMode = 'ipad';
            try { localStorage.setItem(DEVICE_KEY, 'ipad'); } catch (e) {}
            applyDeviceClass();
            applyEffectiveTheme();
            scheduleIpadAutoTheme();
          }
          SD.dsUi.showToast('Beheer op de huis-iPad is na 10 minuten gesloten.');
          if (SD.app && SD.app.onAuthChanged) SD.app.onAuthChanged();
        }).catch(function () {});
      }
    }, IPAD_ADMIN_TIMEOUT_MS);
  }

  function bindIpadActivityListeners() {
    ['pointerdown', 'keydown'].forEach(function (ev) {
      document.addEventListener(ev, function () {
        if (isIpadAdminActive()) resetIpadAdminTimer();
      }, { passive: true });
    });
  }

  // --- Auth state ---

  function refreshAuthState() {
    return SD.api.getSession()
      .then(function (session) {
        if (!session) {
          try { localStorage.removeItem(LEGACY_HG_KEY); } catch (e) {}
          authState = { checked: true, session: null, isAdmin: false, huisgenootId: null, huisgenootNaam: null, email: null };
          applyDeviceClass();
          applyEffectiveTheme();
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
          applyEffectiveTheme();
          if (isIpadAdminActive()) resetIpadAdminTimer();
          else clearIpadAdminTimer();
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
    if (authState.huisgenootId || authState.isAdmin) return false;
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
    renderLoginGate(gate);
  }

  function renderPasswordRecoveryScreen(gate) {
    gate.innerHTML =
      '<div class="login-inner">' +
        '<h1 class="ds-title">Nieuw wachtwoord</h1>' +
        '<div class="ds-card big mt">' +
          '<div class="ds-field"><label for="rec-pw">Nieuw wachtwoord</label><input id="rec-pw" type="password" autocomplete="new-password" placeholder="Minstens 6 tekens"></div>' +
          '<div id="rec-err"></div>' +
          '<button type="button" class="ds-btn main wide knop" id="rec-save">Wachtwoord opslaan</button>' +
          '<button type="button" class="meer" id="rec-back">Terug naar inloggen</button>' +
        '</div>' +
      '</div>';
    gate.querySelector('#rec-back').addEventListener('click', function () {
      isPasswordRecoveryMode = false;
      clearRecoveryUrlParams();
      showOrHideLoginGate();
    });
    gate.querySelector('#rec-save').addEventListener('click', function () {
      var pw = gate.querySelector('#rec-pw').value;
      if (pw.length < 6) {
        gate.querySelector('#rec-err').innerHTML = '<p class="ds-error">Gebruik minstens 6 tekens.</p>';
        return;
      }
      SD.api.updateMyPassword(pw)
        .then(function () {
          isPasswordRecoveryMode = false;
          clearRecoveryUrlParams();
          SD.dsUi.showToast('Wachtwoord gewijzigd');
          return refreshAuthState();
        })
        .then(function () {
          showOrHideLoginGate();
          if (SD.app && SD.app.onAuthChanged) SD.app.onAuthChanged();
        })
        .catch(function (err) {
          gate.querySelector('#rec-err').innerHTML = '<p class="ds-error">' + esc((err && err.message) || 'Opslaan mislukt.') + '</p>';
        });
    });
  }

  function loadLoginRoster() {
    if (loginRosterCache) return Promise.resolve(loginRosterCache);
    return SD.api.fetchLoginRoster().then(function (list) {
      loginRosterCache = Array.isArray(list) ? list : [];
      return loginRosterCache;
    });
  }

  // --- E4: Inlogscherm (namen in 2 kolommen, daarna wachtwoord, Beheer & Huis-iPad) ---

  function renderLoginGate(gate) {
    if (showLoginAdmin || showLoginIpad) {
      var isIpadSetup = showLoginIpad;
      gate.innerHTML =
        '<div class="login-inner">' +
          '<h1 class="ds-title">' + (isIpadSetup ? 'Huis-iPad instellen' : 'Beheer') + '</h1>' +
          '<div class="ds-card big mt">' +
            '<p class="ds-sub">' + (isIpadSetup ? 'Log één keer in als admin om dit toestel als huis-iPad in te stellen.' : 'Log in met het beheeraccount.') + '</p>' +
            '<div class="ds-field"><label for="lg-adm-email">E-mail</label><input id="lg-adm-email" type="email" value="huizesimba1@gmail.com" autocomplete="username"></div>' +
            '<div class="ds-field"><label for="lg-adm-pw">Wachtwoord</label><input id="lg-adm-pw" type="password" autocomplete="current-password"></div>' +
            '<div id="lg-adm-err"></div>' +
            '<button type="button" class="ds-btn main wide knop" id="lg-adm-submit">Inloggen</button>' +
            '<button type="button" class="meer" id="lg-adm-back">Terug</button>' +
          '</div>' +
        '</div>';
      gate.querySelector('#lg-adm-back').addEventListener('click', function () {
        showLoginAdmin = false;
        showLoginIpad = false;
        renderLoginGate(gate);
      });
      gate.querySelector('#lg-adm-submit').addEventListener('click', function () {
        var em = gate.querySelector('#lg-adm-email').value.trim();
        var pw = gate.querySelector('#lg-adm-pw').value;
        SD.api.signInAdmin(em, pw)
          .then(function () { return refreshAuthState(); })
          .then(function () {
            if (isIpadSetup) {
              setDeviceMode('ipad');
              return SD.api.signOutAdmin().then(function () { return refreshAuthState(); });
            }
            setDeviceMode('macbook');
          })
          .then(function () {
            showLoginAdmin = false;
            showLoginIpad = false;
            showOrHideLoginGate();
            if (SD.app && SD.app.onAuthChanged) SD.app.onAuthChanged();
          })
          .catch(function (err) {
            gate.querySelector('#lg-adm-err').innerHTML = '<p class="ds-error">' + esc((err && err.message) || 'Inloggen mislukt.') + '</p>';
          });
      });
      return;
    }

    if (pickedLoginPerson) {
      var p = pickedLoginPerson;
      gate.innerHTML =
        '<div class="login-inner">' +
          '<h1 class="ds-title">Huize Simba</h1>' +
          '<div class="ds-card big mt" style="margin-top:20px">' +
            '<div class="kop">' + person(p.naam, p.kleur) + '<div class="grow ds-item">Hoi ' + esc(p.naam) + '</div><button type="button" class="ds-btn calm" id="lg-switch">Wissel</button></div>' +
            '<form id="lg-pw-form">' +
              '<div class="ds-field"><label for="lg-pw">Wachtwoord</label><input id="lg-pw" type="password" autocomplete="current-password"></div>' +
              '<div id="lg-err"></div>' +
              '<button type="submit" class="ds-btn main wide knop" id="lg-submit">Inloggen</button>' +
            '</form>' +
            '<button type="button" class="meer" style="margin:6px 0 -8px" id="lg-forgot">Wachtwoord vergeten</button>' +
          '</div>' +
        '</div>';
      gate.querySelector('#lg-switch').addEventListener('click', function () {
        pickedLoginPerson = null;
        renderLoginGate(gate);
      });
      gate.querySelector('#lg-forgot').addEventListener('click', function () {
        SD.api.requestHousematePasswordReset(p.id)
          .then(function () { SD.dsUi.showToast('Je krijgt een mail met een link'); })
          .catch(function (err) { SD.dsUi.showToast((err && err.message) || 'Kon resetmail niet sturen.', { isError: true }); });
      });
      gate.querySelector('#lg-pw-form').addEventListener('submit', function (e) {
        e.preventDefault();
        var pw = gate.querySelector('#lg-pw').value;
        var btn = gate.querySelector('#lg-submit');
        btn.disabled = true;
        SD.api.signInByHuisgenootId(p.id, pw)
          .then(function () { return refreshAuthState(); })
          .then(function () {
            pickedLoginPerson = null;
            showOrHideLoginGate();
            if (SD.app && SD.app.onAuthChanged) SD.app.onAuthChanged();
          })
          .catch(function (err) {
            btn.disabled = false;
            gate.querySelector('#lg-err').innerHTML = '<p class="ds-error">' + esc((err && err.message) || 'Wachtwoord klopt niet.') + '</p>';
          });
      });
      return;
    }

    gate.innerHTML =
      '<div class="login-inner">' +
        '<h1 class="ds-title">Huize Simba</h1>' +
        '<p class="ds-sub" style="margin:4px 0 20px">Wie ben je?</p>' +
        '<div id="lg-roster"><div class="ds-skel" style="height:260px"></div></div>' +
        '<div class="half" style="margin-top:20px">' +
          '<button type="button" class="ds-btn calm" id="lg-beheer">Beheer</button>' +
          '<button type="button" class="ds-btn calm" id="lg-ipad">Huis-iPad</button>' +
        '</div>' +
      '</div>';

    gate.querySelector('#lg-beheer').addEventListener('click', function () { showLoginAdmin = true; renderLoginGate(gate); });
    gate.querySelector('#lg-ipad').addEventListener('click', function () { showLoginIpad = true; renderLoginGate(gate); });

    loadLoginRoster().then(function (list) {
      var box = gate.querySelector('#lg-roster');
      if (!box) return;
      box.innerHTML = '<div class="namen">' +
        list.map(function (h) {
          return '<button type="button" class="ds-card" data-lg-id="' + esc(h.id) + '">' +
            person(h.naam, h.kleur) + '<span class="ds-item lijn">' + esc(h.naam) + '</span>' +
          '</button>';
        }).join('') +
      '</div>';
      box.querySelectorAll('[data-lg-id]').forEach(function (btn) {
        btn.addEventListener('click', function () {
          var id = btn.getAttribute('data-lg-id');
          pickedLoginPerson = list.find(function (x) { return x.id === id; }) || null;
          renderLoginGate(gate);
        });
      });
    }).catch(function () {
      var box = gate.querySelector('#lg-roster');
      if (box) box.innerHTML = '<p class="ds-error">Kon namenlijst niet laden.</p>';
    });
  }

  // --- Subpanelen voor Meer ---

  function openMeldingenInstellingenPanel() {
    var showHelp = false;
    var status = {
      loading: true,
      supported: true,
      iosNotInstalled: false,
      permission: 'default',
      configured: false,
      publicKey: '',
      subscribed: (SD.pushUi && SD.pushUi.isSubscribed) ? SD.pushUi.isSubscribed() : false,
      reason: ''
    };
    var busy = false;

    function buildHtml() {
      var enabled = !!status.subscribed;
      var canToggle = !status.loading && !status.iosNotInstalled && status.supported && status.configured && status.permission !== 'denied';
      var subText = status.loading
        ? 'Stand controleren…'
        : (status.reason || 'Je taak, ruilen, eten en activiteiten');
      return (
        '<button type="button" class="i-btn" id="mi-info" aria-expanded="' + (showHelp ? 'true' : 'false') + '" aria-label="Uitleg" style="margin:0 0 8px">' + ic('info') + '</button>' +
        (showHelp ? '<p class="uitleg">Op een iPhone werken meldingen alleen als de app op je beginscherm staat. Open hem in Safari, tik op het deelicoon en kies Zet op beginscherm. Op Android: open Chrome, tik op de drie puntjes en kies App installeren.</p>' : '') +
        '<div>' +
          '<button type="button" class="ds-row" role="switch" aria-checked="' + (enabled ? 'true' : 'false') + '" id="mi-tog"' + (busy ? ' disabled' : '') + '>' +
            '<span class="grow"><span class="ds-item lijn">Meldingen op dit toestel</span><span class="ds-sub">' + esc(subText) + '</span></span>' +
            '<span class="ds-toggle"></span>' +
          '</button>' +
        '</div>' +
        (!status.loading && status.reason
          ? '<p class="ds-sub" style="margin:10px 4px 0">' + esc(status.reason) + '</p>'
          : '') +
        (enabled && !status.loading
          ? '<button type="button" class="ds-btn calm wide mt" id="mi-test">Stuur een testmelding</button>'
          : '')
      );
    }

    function refreshStatus() {
      if (!SD.pushUi || typeof SD.pushUi.getStatus !== 'function') {
        status.loading = false;
        status.supported = false;
        status.reason = 'Meldingen zijn op dit toestel nog niet beschikbaar.';
        if (SD.dsUi.isPanelOpen()) SD.dsUi.updatePanelContent(buildHtml(), bind);
        return;
      }
      SD.pushUi.getStatus().then(function (st) {
        status = Object.assign({ loading: false }, st);
        if (st.iosNotInstalled || !st.supported || st.permission === 'denied') showHelp = true;
        if (SD.dsUi.isPanelOpen()) SD.dsUi.updatePanelContent(buildHtml(), bind);
      }).catch(function () {
        status.loading = false;
        status.reason = 'Kon de status van meldingen niet ophalen.';
        if (SD.dsUi.isPanelOpen()) SD.dsUi.updatePanelContent(buildHtml(), bind);
      });
    }

    function bind(body) {
      body.querySelector('#mi-info').addEventListener('click', function () {
        showHelp = !showHelp;
        SD.dsUi.updatePanelContent(buildHtml(), bind);
      });
      body.querySelector('#mi-tog').addEventListener('click', function () {
        if (busy) return;
        if (!SD.pushUi) { SD.dsUi.showToast('Meldingen zijn op dit toestel nog niet beschikbaar.'); return; }
        if (status.loading) return;
        if (status.subscribed) {
          busy = true;
          SD.dsUi.updatePanelContent(buildHtml(), bind);
          SD.pushUi.unsubscribe().then(function () {
            busy = false;
            SD.dsUi.showToast('Meldingen uitgezet op dit toestel');
            refreshStatus();
          }).catch(function (err) {
            busy = false;
            SD.dsUi.showToast((err && err.message) || 'Uitzetten mislukt.', { isError: true });
            SD.dsUi.updatePanelContent(buildHtml(), bind);
          });
          return;
        }
        if (status.iosNotInstalled || !status.supported || !status.configured || status.permission === 'denied') {
          showHelp = true;
          SD.dsUi.showToast(status.reason || 'Meldingen kunnen op dit toestel niet aan.', { isError: true });
          SD.dsUi.updatePanelContent(buildHtml(), bind);
          return;
        }
        // Belangrijk: roep subscribe() direct in de tik-handler aan zodat iOS Safari de toestemmingsvraag toont
        busy = true;
        var prom = SD.pushUi.subscribe(authState.huisgenootId, status.publicKey);
        prom.then(function () {
          busy = false;
          SD.dsUi.showToast('Meldingen staan aan');
          refreshStatus();
        }).catch(function (err) {
          busy = false;
          showHelp = true;
          SD.dsUi.showToast((err && err.message) || 'Meldingen aanzetten lukt nog niet.', { isError: true });
          refreshStatus();
        });
      });
      var testBtn = body.querySelector('#mi-test');
      if (testBtn) {
        testBtn.addEventListener('click', function () {
          testBtn.disabled = true;
          var sendFn = (SD.pushUi && SD.pushUi.sendTest)
            ? SD.pushUi.sendTest(authState.huisgenootId)
            : SD.api.sendTestNotification(authState.huisgenootId);
          sendFn
            .then(function () { testBtn.disabled = false; SD.dsUi.showToast('Testmelding verstuurd'); })
            .catch(function (err) { testBtn.disabled = false; SD.dsUi.showToast((err && err.message) || 'Testmelding mislukt.', { isError: true }); });
        });
      }
    }

    SD.dsUi.openPanel({ title: 'Meldingen', html: buildHtml(), onRender: bind });
    refreshStatus();
  }

  function openAgendaSyncPanel() {
    var showHelp = false;
    var loaded = null;
    var errMsg = '';

    function buildHtml() {
      if (errMsg) return '<p class="ds-error">' + esc(errMsg) + '</p>';
      if (!loaded) return '<div class="ds-skel" style="height:220px"></div>';
      var p = loaded.prefs;
      var togRow = function (key, label) {
        return '<button type="button" class="ds-row" role="switch" aria-checked="' + (p[key] ? 'true' : 'false') + '" data-sync-k="' + key + '">' +
          '<span class="grow"><span class="ds-item lijn">' + label + '</span></span>' +
          '<span class="ds-toggle"></span>' +
        '</button>';
      };
      return (
        '<button type="button" class="i-btn" id="sy-info" aria-expanded="' + (showHelp ? 'true' : 'false') + '" aria-label="Uitleg" style="margin:0 0 6px">' + ic('info') + '</button>' +
        (showHelp ? '<p class="uitleg">iPhone: tik op Zet in Apple Agenda en kies Abonneer. Android: kies je Google-account en tik op Toevoegen. Agenda-apps verversen zelf met vertraging (iPhone meestal elk uur, Google soms na een dag). Wijzigingen werken direct in je bestaande link.</p>' : '') +
        '<p class="ds-sub">Huis</p>' +
        '<div>' +
          togRow('huisactiviteiten', 'Huisactiviteiten') +
          togRow('samen_eten_woonkamer', 'Samen eten en woonkamer') +
          togRow('verjaardagen', 'Verjaardagen') +
        '</div>' +
        '<p class="ds-sub mt">Persoonlijk</p>' +
        '<div>' + togRow('huistaak', 'Mijn huistaak') + '</div>' +
        '<a class="ds-btn main wide knop" href="' + esc(loaded.webcalUrl) + '">Zet in Apple Agenda</a>' +
        '<div class="half">' +
          '<a class="ds-btn calm" href="' + esc(loaded.googleUrl) + '" target="_blank" rel="noopener">Google Agenda</a>' +
          '<button type="button" class="ds-btn calm" id="sy-copy">Kopieer link</button>' +
        '</div>' +
        '<button type="button" class="meer" style="margin:8px 0 -12px" id="sy-regen">Nieuwe link maken</button>'
      );
    }

    function fetchToken(regen) {
      loaded = null;
      errMsg = '';
      SD.api.getOrCreateAgendaToken(regen).then(function (res) {
        var token = res && res.token;
        if (!token) throw new Error('Geen token ontvangen.');
        var path = '/api/agenda/' + token + '.ics';
        var httpsUrl = window.location.origin + path;
        var webcalUrl = 'webcal://' + window.location.host + path;
        var googleUrl = 'https://calendar.google.com/calendar/r?cid=' + encodeURIComponent(webcalUrl);
        var prefs = SD.r05Logica ? SD.r05Logica.normalizeAgendaPrefs(res && res.voorkeuren) : { huisactiviteiten: true, samen_eten_woonkamer: false, verjaardagen: false, huistaak: true };
        loaded = { httpsUrl: httpsUrl, webcalUrl: webcalUrl, googleUrl: googleUrl, prefs: prefs };
        if (SD.dsUi.isPanelOpen()) SD.dsUi.updatePanelContent(buildHtml(), bind);
      }).catch(function (err) {
        errMsg = (err && err.message) || 'Kon agenda-link niet ophalen.';
        if (SD.dsUi.isPanelOpen()) SD.dsUi.updatePanelContent(buildHtml(), bind);
      });
    }

    function bind(body) {
      var infoBtn = body.querySelector('#sy-info');
      if (infoBtn) infoBtn.addEventListener('click', function () { showHelp = !showHelp; SD.dsUi.updatePanelContent(buildHtml(), bind); });
      body.querySelectorAll('[data-sync-k]').forEach(function (btn) {
        btn.addEventListener('click', function () {
          var k = btn.getAttribute('data-sync-k');
          var next = Object.assign({}, loaded.prefs);
          next[k] = !next[k];
          loaded.prefs = next;
          btn.setAttribute('aria-checked', next[k] ? 'true' : 'false');
          SD.api.setAgendaVoorkeuren(next).catch(function (err) {
            loaded.prefs[k] = !next[k];
            btn.setAttribute('aria-checked', loaded.prefs[k] ? 'true' : 'false');
            SD.dsUi.showToast((err && err.message) || 'Opslaan mislukt.', { isError: true });
          });
        });
      });
      var copyBtn = body.querySelector('#sy-copy');
      if (copyBtn) copyBtn.addEventListener('click', function () {
        if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(loaded.httpsUrl).then(function () { SD.dsUi.showToast('Link gekopieerd'); });
        } else {
          SD.dsUi.showToast(loaded.httpsUrl);
        }
      });
      var regenBtn = body.querySelector('#sy-regen');
      if (regenBtn) regenBtn.addEventListener('click', function () {
        // H3: bevestiging vooraf bij onomkeerbare actie
        SD.dsUi.confirmIrreversible({
          title: 'Nieuwe link maken?',
          body: 'Je oude link stopt dan. Je moet de nieuwe zelf weer in je agenda zetten.',
          confirmLabel: 'Nieuwe link maken',
          danger: true,
          onConfirm: function () {
            fetchToken(true);
            SD.dsUi.showToast('Nieuwe link gemaakt');
          }
        });
      });
    }

    SD.dsUi.openPanel({ title: 'Agenda op je telefoon', html: buildHtml(), onRender: bind });
    fetchToken(false);
  }

  function openDevicePanel() {
    var eff = getEffectiveDeviceMode();
    var choices = [
      ['mobiel', 'Telefoon', 'device-mobile'],
      ['ipad', 'Huis-iPad', 'device-tablet']
    ];
    if (authState.isAdmin) choices.push(['macbook', 'MacBook, beheer', 'laptop']);
    SD.dsUi.openPanel({
      title: 'Dit toestel',
      html: '<div class="vakjes">' +
        choices.map(function (c) {
          return '<button type="button" class="ds-row" role="radio" aria-checked="' + (eff === c[0] ? 'true' : 'false') + '" data-dev-pick="' + c[0] + '">' +
            tile(c[2], '') + '<span class="grow ds-item">' + c[1] + '</span><span class="vink">' + ic('check') + '</span>' +
          '</button>';
        }).join('') +
      '</div>',
      onRender: function (body) {
        body.querySelectorAll('[data-dev-pick]').forEach(function (btn) {
          btn.addEventListener('click', function () {
            setDeviceMode(btn.getAttribute('data-dev-pick'));
            SD.dsUi.closePanel();
          });
        });
      }
    });
  }

  function openPasswordPanel() {
    SD.dsUi.openPanel({
      title: 'Wachtwoord wijzigen',
      html:
        '<div class="ds-field"><label for="pw-new">Nieuw wachtwoord</label><input id="pw-new" type="password" autocomplete="new-password"></div>' +
        '<div id="pw-err"></div>' +
        '<button type="button" class="ds-btn main wide knop" id="pw-save">Opslaan</button>',
      onRender: function (body) {
        body.querySelector('#pw-save').addEventListener('click', function () {
          var val = body.querySelector('#pw-new').value;
          if (val.length < 6) {
            body.querySelector('#pw-err').innerHTML = '<p class="ds-error">Gebruik minstens 6 tekens</p>';
            return;
          }
          SD.api.updateMyPassword(val).then(function () {
            SD.dsUi.closePanel();
            SD.dsUi.showToast('Wachtwoord gewijzigd');
          }).catch(function (err) {
            body.querySelector('#pw-err').innerHTML = '<p class="ds-error">' + esc((err && err.message) || 'Opslaan mislukt.') + '</p>';
          });
        });
      }
    });
  }

  function openBeheerLoginPanel() {
    if (authState.isAdmin) {
      if (getEffectiveDeviceMode() === 'ipad') {
        openBeheerFromIpad();
      } else {
        setDeviceMode('macbook');
      }
      return;
    }
    SD.dsUi.openPanel({
      title: 'Beheer openen',
      html:
        '<p class="ds-sub">Alleen met de beheerlogin.</p>' +
        '<div class="ds-field"><label for="bh-email">E-mail</label><input id="bh-email" type="email" value="huizesimba1@gmail.com"></div>' +
        '<div class="ds-field"><label for="bh-pw">Wachtwoord</label><input id="bh-pw" type="password" autocomplete="current-password"></div>' +
        '<div id="bh-err"></div>' +
        '<button type="button" class="ds-btn main wide knop" id="bh-submit">Inloggen</button>',
      onRender: function (body) {
        body.querySelector('#bh-submit').addEventListener('click', function () {
          SD.api.signInAdmin(body.querySelector('#bh-email').value.trim(), body.querySelector('#bh-pw').value)
            .then(function () { return refreshAuthState(); })
            .then(function () {
              SD.dsUi.closePanel();
              if (getEffectiveDeviceMode() === 'ipad') {
                openBeheerFromIpad();
              } else {
                setDeviceMode('macbook');
              }
            })
            .catch(function (err) {
              body.querySelector('#bh-err').innerHTML = '<p class="ds-error">' + esc((err && err.message) || 'Inloggen mislukt.') + '</p>';
            });
        });
      }
    });
  }

  // --- E3 / F / G1: Meer / Instellingen renderen ---

  function renderSettingsPage(container) {
    if (!container) return;
    var eff = getEffectiveDeviceMode();
    var isDark = document.documentElement.classList.contains('dark');
    var devLabel = eff === 'ipad' ? 'Huis-iPad' : (eff === 'macbook' ? 'MacBook, beheer' : 'Telefoon');

    if (eff === 'macbook') {
      container.innerHTML =
        '<header class="ds-top"><h1 class="ds-title">Instellingen</h1></header>' +
        '<div style="max-width:560px"><div class="ds-list">' +
          (ipadBeheerReturn
            ? '<button type="button" class="ds-row" id="st-back-ipad">' +
                tile('device-tablet', 'a') + '<span class="grow"><span class="ds-item lijn">Terug naar Huis-iPad</span><span class="ds-sub">Beheer sluiten en terug naar turven</span></span>' + ic('caret-right') +
              '</button>'
            : '') +
          '<button type="button" class="ds-row" role="switch" aria-checked="' + (isDark ? 'true' : 'false') + '" id="st-dark">' +
            tile('moon', '') + '<span class="grow"><span class="ds-item lijn">Donker</span></span><span class="ds-toggle"></span>' +
          '</button>' +
          '<button type="button" class="ds-row" id="st-device">' +
            tile('laptop', '') + '<span class="grow"><span class="ds-item lijn">Dit toestel</span><span class="ds-sub">' + esc(devLabel) + '</span></span>' + ic('caret-right') +
          '</button>' +
          '<button type="button" class="ds-row" id="st-logout">' +
            tile('sign-out', '') + '<span class="grow"><span class="ds-item lijn">Uitloggen</span><span class="ds-sub">' + esc(authState.email || 'Admin') + '</span></span>' + ic('caret-right') +
          '</button>' +
        '</div></div>';
    } else if (eff === 'ipad') {
      container.innerHTML =
        '<header class="ds-top"><h1 class="ds-title">Meer</h1></header>' +
        '<div style="max-width:640px"><div class="ds-list">' +
          '<button type="button" class="ds-row" id="st-jaar">' +
            tile('chart-bar', 'a') + '<span class="grow"><span class="ds-item lijn">Jaaroverzicht</span></span>' + ic('caret-right') +
          '</button>' +
          '<button type="button" class="ds-row" role="switch" aria-checked="' + (ipadAutoDark ? 'true' : 'false') + '" id="st-autodark">' +
            tile('moon', '') + '<span class="grow"><span class="ds-item lijn">\'s Avonds donker</span><span class="ds-sub">Van 20:00 tot 08:00</span></span><span class="ds-toggle"></span>' +
          '</button>' +
          (!ipadAutoDark
            ? '<button type="button" class="ds-row" role="switch" aria-checked="' + (isDark ? 'true' : 'false') + '" id="st-dark">' +
                tile('moon', '') + '<span class="grow"><span class="ds-item lijn">Donker</span></span><span class="ds-toggle"></span>' +
              '</button>'
            : '') +
          '<button type="button" class="ds-row" id="st-device">' +
            tile('device-tablet', '') + '<span class="grow"><span class="ds-item lijn">Dit toestel</span><span class="ds-sub">Huis-iPad</span></span>' + ic('caret-right') +
          '</button>' +
          '<button type="button" class="ds-row" id="st-beheer">' +
            tile('shield', '') + '<span class="grow"><span class="ds-item lijn">Beheer openen</span><span class="ds-sub">Gaat na 10 minuten vanzelf dicht</span></span>' + ic('caret-right') +
          '</button>' +
        '</div></div>';
    } else {
      // Telefoon (E3)
      var r04 = SD.r04 && SD.r04.getState ? SD.r04.getState() : null;
      var shopCount = r04 ? (r04.boodschappen || []).filter(function (b) { return !b.gekocht_op; }).length : 0;
      var bday = SD.r04 && SD.r04.getMyBirthday ? SD.r04.getMyBirthday() : null;
      var bdayLabel = bday && SD.r04Logica ? SD.r04Logica.formatBirthdayDutch(bday.dag, bday.maand) : 'Nog niet ingevuld';
      var meColor = '#3F83A8';
      var ht = SD.huistaken && SD.huistaken.getState ? SD.huistaken.getState() : null;
      var meRow = ht && (ht.huisgenoten || []).find(function (h) { return h.id === authState.huisgenootId; });
      if (meRow && meRow.kleur) meColor = meRow.kleur;

      container.innerHTML =
        '<header class="ds-top"><h1 class="ds-title">Meer</h1></header>' +
        '<div class="ds-list">' +
          '<div class="ds-row">' + person(authState.huisgenootNaam || '?', meColor) +
            '<span class="grow"><span class="ds-item lijn">' + esc(authState.huisgenootNaam || 'Huisgenoot') + '</span>' +
            (authState.email ? '<span class="ds-sub wrap-anywhere">' + esc(authState.email) + '</span>' : '') + '</span>' +
          '</div>' +
        '</div>' +
        '<h2 class="ds-section">Van het huis</h2><div class="ds-list">' +
          '<button type="button" class="ds-row" id="st-shop">' + tile('basket', 'a') + '<span class="grow"><span class="ds-item lijn">Boodschappen</span><span class="ds-sub">' + (shopCount ? (shopCount + ' op de lijst') : 'Alles in huis') + '</span></span>' + ic('caret-right') + '</button>' +
          '<button type="button" class="ds-row" id="st-jaar">' + tile('chart-bar', 'a') + '<span class="grow"><span class="ds-item lijn">Jaaroverzicht</span></span>' + ic('caret-right') + '</button>' +
        '</div>' +
        '<h2 class="ds-section">Deze app</h2><div class="ds-list">' +
          '<button type="button" class="ds-row" id="st-meld">' + tile('bell-f', '') + '<span class="grow"><span class="ds-item lijn">Meldingen</span></span>' + ic('caret-right') + '</button>' +
          '<button type="button" class="ds-row" id="st-sync">' + tile('calendar-blank', '') + '<span class="grow"><span class="ds-item lijn">Agenda op je telefoon</span></span>' + ic('caret-right') + '</button>' +
          '<button type="button" class="ds-row" role="switch" aria-checked="' + (isDark ? 'true' : 'false') + '" id="st-dark">' + tile('moon', '') + '<span class="grow"><span class="ds-item lijn">Donker</span></span><span class="ds-toggle"></span></button>' +
          '<button type="button" class="ds-row" id="st-device">' + tile('device-mobile', '') + '<span class="grow"><span class="ds-item lijn">Dit toestel</span><span class="ds-sub">' + esc(devLabel) + '</span></span>' + ic('caret-right') + '</button>' +
        '</div>' +
        '<h2 class="ds-section">Account</h2><div class="ds-list">' +
          '<button type="button" class="ds-row" id="st-bday">' + tile('cake', 'c') + '<span class="grow"><span class="ds-item lijn">Jouw verjaardag</span><span class="ds-sub">' + esc(bdayLabel) + '</span></span>' + ic('caret-right') + '</button>' +
          '<button type="button" class="ds-row" id="st-pw">' + tile('lock', '') + '<span class="grow"><span class="ds-item lijn">Wachtwoord wijzigen</span></span>' + ic('caret-right') + '</button>' +
          '<button type="button" class="ds-row" id="st-logout">' + tile('sign-out', '') + '<span class="grow"><span class="ds-item lijn">Uitloggen</span></span>' + ic('caret-right') + '</button>' +
        '</div>' +
        '<h2 class="ds-section">Beheer</h2><div class="ds-list">' +
          '<button type="button" class="ds-row" id="st-beheer">' + tile('shield', '') + '<span class="grow"><span class="ds-item lijn">Beheer openen</span><span class="ds-sub">Alleen met de beheerlogin</span></span>' + ic('caret-right') + '</button>' +
        '</div>';
    }

    var backIpadBtn = container.querySelector('#st-back-ipad');
    if (backIpadBtn) backIpadBtn.addEventListener('click', closeBeheerToIpad);
    var darkBtn = container.querySelector('#st-dark');
    if (darkBtn) darkBtn.addEventListener('click', function () {
      var next = document.documentElement.classList.contains('dark') ? 'light' : 'dark';
      applyTheme(next, true);
      renderSettingsPage(container);
    });
    var autoDarkBtn = container.querySelector('#st-autodark');
    if (autoDarkBtn) autoDarkBtn.addEventListener('click', function () {
      setIpadAutoDark(!ipadAutoDark);
      renderSettingsPage(container);
    });
    var devBtn = container.querySelector('#st-device');
    if (devBtn) devBtn.addEventListener('click', openDevicePanel);
    var jaarBtn = container.querySelector('#st-jaar');
    if (jaarBtn) jaarBtn.addEventListener('click', function () { SD.jaaroverzicht.open(); });
    var shopBtn = container.querySelector('#st-shop');
    if (shopBtn) shopBtn.addEventListener('click', function () { SD.r04.openBoodschappenPanel(); });
    var meldBtn = container.querySelector('#st-meld');
    if (meldBtn) meldBtn.addEventListener('click', openMeldingenInstellingenPanel);
    var syncBtn = container.querySelector('#st-sync');
    if (syncBtn) syncBtn.addEventListener('click', openAgendaSyncPanel);
    var bdayBtn = container.querySelector('#st-bday');
    if (bdayBtn) bdayBtn.addEventListener('click', function () {
      SD.r04.openMijnVerjaardagModal(function () { if (SD.app && SD.app.renderAll) SD.app.renderAll(); });
    });
    var pwBtn = container.querySelector('#st-pw');
    if (pwBtn) pwBtn.addEventListener('click', openPasswordPanel);
    var beheerBtn = container.querySelector('#st-beheer');
    if (beheerBtn) beheerBtn.addEventListener('click', openBeheerLoginPanel);
    var logoutBtn = container.querySelector('#st-logout');
    if (logoutBtn) logoutBtn.addEventListener('click', function () {
      clearIpadAdminTimer();
      SD.api.signOutAdmin().then(function () {
        if (deviceMode === 'macbook') {
          deviceMode = 'mobiel';
          try { localStorage.setItem(DEVICE_KEY, 'mobiel'); } catch (e) {}
        }
        return refreshAuthState();
      }).then(function () {
        if (SD.vandaag && SD.vandaag.resetPopupCheck) SD.vandaag.resetPopupCheck();
        showOrHideLoginGate();
        if (SD.app && SD.app.onAuthChanged) SD.app.onAuthChanged();
      });
    });
  }

  loadStoredPreferences();
  bindIpadActivityListeners();
  bindRecoveryListener();

  SD.settings = {
    getDeviceMode: getEffectiveDeviceMode,
    setDeviceMode: setDeviceMode,
    openBeheerFromIpad: openBeheerFromIpad,
    closeBeheerToIpad: closeBeheerToIpad,
    getTheme: getTheme,
    applyTheme: applyTheme,
    isIpadAutoDark: isIpadAutoDark,
    setIpadAutoDark: setIpadAutoDark,
    getAuthState: function () { return authState; },
    refreshAuthState: refreshAuthState,
    needsLoginGate: needsLoginGate,
    showOrHideLoginGate: showOrHideLoginGate,
    renderSettingsPage: renderSettingsPage
  };

  global.SD = SD;
})(window);
