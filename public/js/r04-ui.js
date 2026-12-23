/* ============================================================================
   Huize Simba — Ronde 04/06 UI (Boodschappen, Samen eten, Woonkamer, Verjaardag, Wie ben je?)
   - Gebruikt uitsluitend eigen kalender en tijdwiel (A3, behoudt bijv. 20:03!)
   - Verwijderen met 6s uitgesteld "Ongedaan maken" (H1, H2)
   - iPad "Wie ben je?" vervalt bij sluiten venster en na 60s (F6)
   - Geen grap bij verjaardagen (B5)
   ============================================================================ */

(function (global) {
  'use strict';

  var SD = global.SD || {};
  var r04State = null;
  var loadPromise = null;
  var ipadIdentity = (SD.r06Logica && SD.r06Logica.createIpadIdentityManager)
    ? SD.r06Logica.createIpadIdentityManager({
        timeoutMs: 60000,
        onExpire: function (reason) {
          if (reason === 'timeout' && SD.settings && SD.settings.getDeviceMode() === 'ipad' && SD.dsUi && SD.dsUi.isPanelOpen()) {
            SD.dsUi.closePanel();
            SD.dsUi.showToast('Kies opnieuw wie je bent');
          }
        }
      })
    : null;

  function touchIpadIdentity() {
    if (ipadIdentity && typeof ipadIdentity.touch === 'function') ipadIdentity.touch();
  }

  function esc(str) { return SD.utils.escapeHtml(str); }
  function ic(name) { return SD.dsIcons.icon(name); }
  function tile(name, cat, extra) { return SD.dsIcons.tile(name, cat, extra); }
  function person(naam, kleur, extra) { return SD.dsIcons.person(naam, kleur, extra); }
  function todayIso() {
    return (r04State && r04State.amsterdam_date) ||
      (SD.r06Logica ? SD.r06Logica.getAmsterdamDateParts().dateStr : '2026-12-22');
  }
  function shortDate(iso) { return SD.dsUi.formatShortDate(iso); }

  function getActiveHuisgenoten() {
    var list = (r04State && r04State.huisgenoten) ||
      (SD.huistaken && SD.huistaken.getState && SD.huistaken.getState() && SD.huistaken.getState().huisgenoten) || [];
    return list.filter(function (h) { return h && h.actief !== false; });
  }

  function buildHgMap() {
    var map = {};
    getActiveHuisgenoten().forEach(function (h) { map[h.id] = h; });
    return map;
  }

  function loadState(force) {
    if (loadPromise && !force) return loadPromise;
    loadPromise = SD.api.fetchR04State()
      .then(function (data) {
        loadPromise = null;
        r04State = data;
        if (SD.app && SD.app.renderAll) SD.app.renderAll();
        return data;
      })
      .catch(function (err) {
        loadPromise = null;
        throw err;
      });
    return loadPromise;
  }

  function getState() { return r04State; }

  function getMyBirthday() {
    var auth = SD.settings ? SD.settings.getAuthState() : {};
    if (!auth.huisgenootId || !r04State) return null;
    var me = (r04State.huisgenoten || []).find(function (h) { return h.id === auth.huisgenootId; });
    if (!me || me.verjaardag_dag == null || me.verjaardag_maand == null) return null;
    return { dag: me.verjaardag_dag, maand: me.verjaardag_maand };
  }

  function clearIpadState() {
    if (ipadIdentity) ipadIdentity.onWindowClose();
  }

  function getIpadPickedPerson() {
    return ipadIdentity ? ipadIdentity.get() : null;
  }

  // --- F6: Wie ben je? (alleen voor toevoegen aan Agenda en Boodschappen op iPad) ---

  function openWieBenJeModal(onPick) {
    var hgs = getActiveHuisgenoten();
    SD.dsUi.openPanel({
      title: 'Wie ben je?',
      html:
        '<div class="namen drie3">' +
          hgs.map(function (h) {
            return '<button type="button" class="ds-card" data-wb-id="' + esc(h.id) + '">' +
              person(h.naam, h.kleur) +
              '<span class="ds-item lijn">' + esc(h.naam) + '</span>' +
            '</button>';
          }).join('') +
        '</div>',
      onRender: function (body) {
        body.querySelectorAll('[data-wb-id]').forEach(function (btn) {
          btn.addEventListener('click', function () {
            var id = btn.getAttribute('data-wb-id');
            var picked = hgs.find(function (h) { return h.id === id; });
            if (!picked) return;
            if (ipadIdentity) ipadIdentity.select(picked);
            if (typeof onPick === 'function') onPick(picked);
          });
        });
      }
    });
  }

  // --- Boodschappen (Telefoon & iPad) ---

  function openBoodschapEditPanel(item, onUpdated) {
    var state = { naam: item.product || '', aantal: item.aantal || 1 };

    function buildHtml() {
      return (
        '<div class="ds-field"><label for="bw-naam">Wat</label><input id="bw-naam" maxlength="60" value="' + esc(state.naam) + '" autocomplete="off"></div>' +
        '<div class="ds-field"><label>Aantal</label>' +
          '<div class="stap">' +
            '<button type="button" id="bw-min" aria-label="Eén minder">' + ic('minus') + '</button>' +
            '<output class="num" id="bw-out">' + state.aantal + '</output>' +
            '<button type="button" id="bw-plus" aria-label="Eén meer">' + ic('plus') + '</button>' +
          '</div>' +
        '</div>' +
        '<button type="button" class="ds-btn main wide knop" id="bw-save">Opslaan</button>' +
        '<button type="button" class="ds-btn danger wide mt" id="bw-del">Van de lijst halen</button>'
      );
    }

    function bind(body) {
      var nEl = body.querySelector('#bw-naam');
      body.querySelector('#bw-min').addEventListener('click', function () {
        state.naam = nEl.value;
        state.aantal = Math.max(1, state.aantal - 1);
        body.querySelector('#bw-out').textContent = state.aantal;
      });
      body.querySelector('#bw-plus').addEventListener('click', function () {
        state.naam = nEl.value;
        state.aantal = Math.min(99, state.aantal + 1);
        body.querySelector('#bw-out').textContent = state.aantal;
      });
      body.querySelector('#bw-save').addEventListener('click', function () {
        var check = SD.r04Logica.validateBoodschap(nEl.value, state.aantal);
        if (!check.ok) {
          SD.dsUi.showToast(check.error, { isError: true });
          return;
        }
        SD.api.updateBoodschap(item.id, check.product, check.aantal)
          .then(function () { return loadState(true); })
          .then(function () {
            SD.dsUi.popPanel();
            if (typeof onUpdated === 'function') onUpdated();
            SD.dsUi.showToast('Boodschap opgeslagen');
          })
          .catch(function (err) { SD.dsUi.showToast((err && err.message) || 'Opslaan mislukt.', { isError: true }); });
      });
      body.querySelector('#bw-del').addEventListener('click', function () {
        var list = (r04State && r04State.boodschappen) || [];
        var idx = list.findIndex(function (b) { return b.id === item.id; });
        if (idx === -1) return;
        var removed = list.splice(idx, 1)[0];
        SD.dsUi.popPanel();
        if (typeof onUpdated === 'function') onUpdated();
        SD.dsUi.showToast(removed.product + ' is van de lijst', {
          onUndo: function () {
            list.splice(idx, 0, removed);
            if (typeof onUpdated === 'function') onUpdated();
          },
          onCommit: function () { return SD.api.deleteBoodschap(removed.id); },
          onRollback: function () {
            list.splice(idx, 0, removed);
            if (typeof onUpdated === 'function') onUpdated();
          }
        });
      });
    }

    SD.dsUi.pushPanel({ title: 'Boodschap wijzigen', html: buildHtml(), onRender: bind });
  }

  function openBoodschappenPanel() {
    var auth = SD.settings ? SD.settings.getAuthState() : {};
    var hgMap = buildHgMap();

    function buildHtml() {
      var list = SD.r04Logica
        ? SD.r04Logica.getVisibleBoodschappen((r04State && r04State.boodschappen) || [])
        : ((r04State && r04State.boodschappen) || []);

      var rows = list.length
        ? list.map(function (b) {
            var bought = !!b.gekocht_op;
            var owner = hgMap[b.toegevoegd_door_id];
            var whoLabel = bought ? 'Gekocht' : (owner ? (owner.id === auth.huisgenootId ? 'Jij' : owner.naam) : '');
            var canEdit = !bought && (auth.isAdmin || b.toegevoegd_door_id === auth.huisgenootId);
            return (
              '<div class="ds-row">' +
                '<button type="button" class="vk" role="checkbox" aria-checked="' + (bought ? 'true' : 'false') + '" data-shop-tog="' + esc(b.id) + '">' +
                  '<span class="vink">' + ic('check') + '</span>' +
                  '<span class="ds-item lijn">' + esc(b.product) + '</span>' +
                  (b.aantal > 1 ? '<span class="ds-count num" style="margin:0">' + b.aantal + '</span>' : '') +
                '</button>' +
                '<span class="ds-sub">' + esc(whoLabel) + '</span>' +
                (canEdit ? '<button type="button" class="ds-icon-btn" style="margin-right:-10px" data-shop-edit="' + esc(b.id) + '" aria-label="' + esc(b.product) + ' wijzigen">' + ic('dots') + '</button>' : '') +
              '</div>'
            );
          }).join('')
        : '<p class="ds-sub" style="padding:18px 0">Alles in huis.</p>';

      return (
        '<form class="shop" id="r04-shop-form" style="padding:8px 0 4px">' +
          '<input id="r04-shop-inp" maxlength="60" placeholder="Wat is er op?" aria-label="Boodschap toevoegen" autocomplete="off" enterkeyhint="done">' +
          '<button type="submit" aria-label="Zet op de lijst">' + ic('plus') + '</button>' +
        '</form>' +
        '<div>' + rows + '</div>'
      );
    }

    function bind(body) {
      var form = body.querySelector('#r04-shop-form');
      if (form) {
        form.addEventListener('submit', function (e) {
          e.preventDefault();
          var inp = body.querySelector('#r04-shop-inp');
          var check = SD.r04Logica.validateBoodschap(inp.value, null);
          if (!check.ok) { inp.focus({ preventScroll: true }); return; }
          inp.value = '';
          SD.api.addBoodschap(check.product, null)
            .then(function () { return loadState(true); })
            .then(function () {
              SD.dsUi.updatePanelContent(buildHtml(), bind);
              if (SD.app && SD.app.renderAll) SD.app.renderAll();
            })
            .catch(function (err) { SD.dsUi.showToast((err && err.message) || 'Toevoegen mislukt.', { isError: true }); });
        });
      }
      body.querySelectorAll('[data-shop-tog]').forEach(function (btn) {
        btn.addEventListener('click', function () {
          var id = btn.getAttribute('data-shop-tog');
          var item = (r04State.boodschappen || []).find(function (b) { return b.id === id; });
          if (!item) return;
          var nextBought = !item.gekocht_op;
          item.gekocht_op = nextBought ? new Date().toISOString() : null;
          SD.dsUi.updatePanelContent(buildHtml(), bind);
          SD.api.toggleBoodschapGekocht(id, nextBought)
            .then(function () { return loadState(true); })
            .then(function () {
              if (SD.app && SD.app.renderAll) SD.app.renderAll();
            })
            .catch(function (err) {
              item.gekocht_op = nextBought ? null : new Date().toISOString();
              SD.dsUi.updatePanelContent(buildHtml(), bind);
              SD.dsUi.showToast((err && err.message) || 'Bijwerken mislukt.', { isError: true });
            });
        });
      });
      body.querySelectorAll('[data-shop-edit]').forEach(function (btn) {
        btn.addEventListener('click', function () {
          var id = btn.getAttribute('data-shop-edit');
          var item = (r04State.boodschappen || []).find(function (b) { return b.id === id; });
          if (item) {
            openBoodschapEditPanel(item, function () {
              SD.dsUi.updatePanelContent(buildHtml(), bind);
              if (SD.app && SD.app.renderAll) SD.app.renderAll();
            });
          }
        });
      });
    }

    SD.dsUi.openPanel({ title: 'Boodschappen', html: buildHtml(), onRender: bind });
    if (!r04State) {
      loadState(true).then(function () {
        if (SD.dsUi.isPanelOpen()) SD.dsUi.updatePanelContent(buildHtml(), bind);
      });
    }
  }

  function openIpadBoodschappenModal(pickedInitial) {
    var picked = pickedInitial || null;
    if (picked && ipadIdentity) ipadIdentity.select(picked);
    var hgMap = buildHgMap();

    function buildHtml() {
      var list = ((r04State && r04State.boodschappen) || []).filter(function (b) { return b && !b.gekocht_op; });
      var rows = list.length
        ? list.map(function (b) {
            var owner = hgMap[b.toegevoegd_door_id];
            return '<div class="ds-row">' +
              '<span class="grow ds-item lijn">' + esc(b.product) + (b.aantal > 1 ? '<span class="ds-count num">' + b.aantal + '</span>' : '') + '</span>' +
              '<span class="ds-sub">' + esc(owner ? owner.naam : '') + '</span>' +
            '</div>';
          }).join('')
        : '<p class="ds-sub" style="padding:18px 0">Alles in huis.</p>';

      return (
        (picked
          ? '<form class="shop" id="ipad-shop-form" style="padding:10px 0 4px">' +
              '<input id="ipad-shop-inp" maxlength="60" placeholder="Wat is er op, ' + esc(picked.naam) + '?" aria-label="Boodschap toevoegen" autocomplete="off" enterkeyhint="done">' +
              '<button type="submit" aria-label="Zet op de lijst">' + ic('plus') + '</button>' +
            '</form>'
          : '') +
        '<div>' + rows + '</div>' +
        (!picked ? '<button type="button" class="ds-btn main wide knop" id="ipad-shop-add">Iets toevoegen</button>' : '')
      );
    }

    function bind(body) {
      var addBtn = body.querySelector('#ipad-shop-add');
      if (addBtn) {
        addBtn.addEventListener('click', function () {
          openWieBenJeModal(function (personObj) {
            openIpadBoodschappenModal(personObj);
          });
        });
      }
      var form = body.querySelector('#ipad-shop-form');
      if (form && picked) {
        body.addEventListener('pointerdown', touchIpadIdentity, { passive: true });
        var shopInp = body.querySelector('#ipad-shop-inp');
        if (shopInp) shopInp.addEventListener('input', touchIpadIdentity);
        form.addEventListener('submit', function (e) {
          e.preventDefault();
          var curActor = getIpadPickedPerson();
          if (!curActor) {
            SD.dsUi.closePanel();
            SD.dsUi.showToast('Kies opnieuw wie je bent');
            return;
          }
          var inp = body.querySelector('#ipad-shop-inp');
          var check = SD.r04Logica.validateBoodschap(inp.value, null);
          if (!check.ok) return;
          inp.value = '';
          SD.api.ipadAddBoodschap(curActor.id, check.product, null)
            .then(function () { return loadState(true); })
            .then(function () {
              SD.dsUi.updatePanelContent(buildHtml(), bind);
              if (SD.app && SD.app.renderAll) SD.app.renderAll();
              SD.dsUi.showToast(check.product + ' staat op de lijst');
            })
            .catch(function (err) { SD.dsUi.showToast((err && err.message) || 'Toevoegen mislukt.', { isError: true }); });
        });
      }
    }

    SD.dsUi.openPanel({
      title: 'Boodschappen',
      html: buildHtml(),
      onRender: bind,
      onClose: function () { if (ipadIdentity) ipadIdentity.onWindowClose(); }
    });
  }

  // --- Verjaardag wiel (geen grap! B5) ---

  function openMijnVerjaardagModal(onSaved) {
    var existing = getMyBirthday() || { dag: 14, maand: 5 };
    var sel = { dag: existing.dag, maand: existing.maand };
    var errText = '';

    function buildHtml() {
      return '<div id="mv-wheel"></div>' +
        (errText ? '<p class="ds-error" role="alert">' + esc(errText) + '</p>' : '') +
        '<button type="button" class="ds-btn main wide knop" id="mv-save">Opslaan</button>';
    }

    function bind(body) {
      var wheel = SD.dsUi.mountBirthdayWheel(body.querySelector('#mv-wheel'), sel.dag, sel.maand, function (d, m) {
        sel = { dag: d, maand: m };
      });
      body.querySelector('#mv-save').addEventListener('click', function () {
        var val = wheel ? wheel.getValue() : sel;
        var check = SD.r04Logica.isValidBirthday(val.dag, val.maand);
        if (!check.ok) {
          errText = 'Die dag bestaat niet';
          SD.dsUi.updatePanelContent(buildHtml(), bind);
          return;
        }
        SD.api.setMijnVerjaardag(val.dag, val.maand)
          .then(function () { return loadState(true); })
          .then(function () {
            SD.dsUi.closePanel();
            SD.dsUi.showToast('Verjaardag opgeslagen');
            if (typeof onSaved === 'function') onSaved();
          })
          .catch(function (err) {
            errText = (err && err.message) || 'Opslaan mislukt.';
            SD.dsUi.updatePanelContent(buildHtml(), bind);
          });
      });
    }

    SD.dsUi.openPanel({ title: 'Jouw verjaardag', html: buildHtml(), onRender: bind });
  }

  // --- Samen eten formulier (A3 eigen kalender) ---

  function openEetpollFormFlow(opts) {
    var o = opts || {};
    var isIpad = o.mode === 'ipad';
    var existing = o.existing || null;
    var actor = o.actor || null;
    var auth = SD.settings ? SD.settings.getAuthState() : {};
    var needsActor = !existing && (isIpad || (o.mode === 'macbook' && !auth.huisgenootId));
    if (needsActor && !actor) {
      openWieBenJeModal(function (p) {
        openEetpollFormFlow(Object.assign({}, o, { actor: p }));
      });
      return;
    }

    var state = {
      datum: existing ? existing.datum : (o.initialDate || todayIso()),
      wat: existing ? (existing.wat || '') : '',
      openCal: false,
      err: ''
    };

    function buildHtml() {
      return (
        (isIpad && actor ? '<p class="ds-sub">Als ' + esc(actor.naam) + '</p>' : '') +
        '<div class="ds-field"><label>Datum</label>' +
          '<button type="button" class="ds-pick" id="ep-pick-d" aria-expanded="' + (state.openCal ? 'true' : 'false') + '">' +
            ic('calendar-r') + '<span>' + (state.datum ? esc(shortDate(state.datum)) : 'Kies een dag') + '</span>' +
          '</button>' +
          (state.openCal ? '<div class="ds-drop" id="ep-cal-drop"></div>' : '') +
        '</div>' +
        '<div class="ds-field"><label for="ep-wat">Wat eten we <span>hoeft niet</span></label>' +
          '<input id="ep-wat" maxlength="80" value="' + esc(state.wat) + '" placeholder="Pasta pesto" autocomplete="off">' +
        '</div>' +
        (state.err ? '<p class="ds-error" role="alert">' + esc(state.err) + '</p>' : '') +
        '<button type="button" class="ds-btn main wide knop" id="ep-save">' + (existing ? 'Opslaan' : 'Vraag het huis') + '</button>'
      );
    }

    function bind(body) {
      var watEl = body.querySelector('#ep-wat');
      if (isIpad) {
        body.addEventListener('pointerdown', touchIpadIdentity, { passive: true });
        if (watEl) watEl.addEventListener('input', touchIpadIdentity);
      }
      body.querySelector('#ep-pick-d').addEventListener('click', function () {
        if (watEl) state.wat = watEl.value;
        state.openCal = !state.openCal;
        SD.dsUi.updatePanelContent(buildHtml(), bind);
      });
      if (state.openCal) {
        SD.dsUi.mountCalendar(body.querySelector('#ep-cal-drop'), {
          selected: state.datum,
          minIso: todayIso(),
          todayIso: todayIso(),
          onChange: function (iso) {
            state.datum = iso;
            state.openCal = false;
            state.err = '';
            SD.dsUi.updatePanelContent(buildHtml(), bind);
          }
        });
      }
      body.querySelector('#ep-save').addEventListener('click', function () {
        var curActor = isIpad ? getIpadPickedPerson() : null;
        if (isIpad && !curActor) {
          SD.dsUi.closePanel();
          SD.dsUi.showToast('Kies opnieuw wie je bent');
          return;
        }
        state.wat = watEl ? watEl.value.trim() : '';
        var check = SD.r04Logica.validateEetpoll(state.datum, state.wat, todayIso());
        if (!check.ok) {
          state.err = check.error;
          SD.dsUi.updatePanelContent(buildHtml(), bind);
          return;
        }
        var btn = body.querySelector('#ep-save');
        btn.disabled = true;
        var req;
        try {
          req = (isIpad || (needsActor && actor))
            ? SD.api.ipadCreateEetpoll((isIpad ? curActor : actor).id, check.datum, check.wat)
            : SD.api.saveEetpoll({ id: existing ? existing.id : null, datum: check.datum, wat: check.wat });
        } catch (syncErr) {
          req = Promise.reject(syncErr);
        }
        Promise.resolve(req).then(function (row) {
          var rowId = (row && row.poll && row.poll.id) || (row && row.id);
          if (!existing && rowId && SD.api.triggerNotificationEvent) {
            SD.api.triggerNotificationEvent({ event: 'eetpoll_nieuw', eetpoll_id: rowId }).catch(function () {});
          }
          return loadState(true);
        }).then(function () {
          SD.dsUi.closePanel();
          if (typeof o.onSaved === 'function') o.onSaved();
          SD.dsUi.showToast(existing ? 'Opgeslagen' : ('Samen eten staat op ' + shortDate(check.datum)));
        }).catch(function (err) {
          btn.disabled = false;
          state.err = (err && err.message) || 'Opslaan mislukt.';
          SD.dsUi.updatePanelContent(buildHtml(), bind);
        });
      });
    }

    var optsPanel = {
      title: existing ? 'Samen eten wijzigen' : 'Samen eten',
      html: buildHtml(),
      onRender: bind,
      onClose: function () { if (isIpad && ipadIdentity) ipadIdentity.onWindowClose(); }
    };
    if (existing) SD.dsUi.pushPanel(optsPanel);
    else SD.dsUi.openPanel(optsPanel);
  }

  // --- Woonkamer reserveren (A3 eigen kalender & tijdwiel, E2 overlapwaarschuwing) ---

  function openWoonkamerFormFlow(opts) {
    var o = opts || {};
    var isIpad = o.mode === 'ipad';
    var existing = o.existing || null;
    var actor = o.actor || null;
    var auth = SD.settings ? SD.settings.getAuthState() : {};
    var needsActor = !existing && (isIpad || (o.mode === 'macbook' && !auth.huisgenootId));
    if (needsActor && !actor) {
      openWieBenJeModal(function (p) {
        openWoonkamerFormFlow(Object.assign({}, o, { actor: p }));
      });
      return;
    }

    var state = {
      datum: existing ? existing.datum : (o.initialDate || todayIso()),
      van: existing ? existing.start_tijd : '20:00',
      tot: existing ? existing.eind_tijd : '23:00',
      om: existing ? (existing.omschrijving || '') : '',
      open: '', // 'datum' | 'van' | 'tot'
      err: ''
    };

    function getOverlaps() {
      var list = (r04State && r04State.woonkamer_reserveringen) || [];
      if (!state.datum || !state.van || !state.tot || state.van === state.tot) return [];
      return SD.r04Logica.findOverlappingReserveringen(list, {
        datum: state.datum,
        start_tijd: state.van,
        eind_tijd: state.tot
      }, existing ? existing.id : null);
    }

    function buildHtml() {
      var overlaps = getOverlaps();
      var hgMap = buildHgMap();
      var warnHtml = overlaps.length
        ? '<p class="ds-banner let">' + esc((hgMap[overlaps[0].maker_id] ? hgMap[overlaps[0].maker_id].naam : 'Iemand') + ' heeft de woonkamer dan van ' + overlaps[0].start_tijd + ' tot ' + overlaps[0].eind_tijd + '.') + '</p>'
        : '';

      return (
        (isIpad && actor ? '<p class="ds-sub">Als ' + esc(actor.naam) + '</p>' : '') +
        '<div class="ds-field"><label>Datum</label>' +
          '<button type="button" class="ds-pick" data-wk-open="datum" aria-expanded="' + (state.open === 'datum' ? 'true' : 'false') + '">' +
            ic('calendar-r') + '<span>' + esc(shortDate(state.datum)) + '</span>' +
          '</button>' +
          (state.open === 'datum' ? '<div class="ds-drop" id="wk-cal-drop"></div>' : '') +
        '</div>' +
        '<div class="twee">' +
          '<div class="ds-field"><label>Van</label><button type="button" class="ds-pick" data-wk-open="van" aria-expanded="' + (state.open === 'van' ? 'true' : 'false') + '"><span class="num" id="wk-lab-van">' + esc(state.van) + '</span></button></div>' +
          '<div class="ds-field"><label>Tot</label><button type="button" class="ds-pick" data-wk-open="tot" aria-expanded="' + (state.open === 'tot' ? 'true' : 'false') + '"><span class="num" id="wk-lab-tot">' + esc(state.tot) + '</span></button></div>' +
        '</div>' +
        ((state.open === 'van' || state.open === 'tot') ? '<div class="ds-drop" id="wk-wheel-drop"></div>' : '') +
        '<div class="ds-field"><label for="wk-om">Waarvoor</label>' +
          '<input id="wk-om" maxlength="200" value="' + esc(state.om) + '" placeholder="Hoeveel mensen komen er?" autocomplete="off">' +
        '</div>' +
        (state.err ? '<p class="ds-error" role="alert">' + esc(state.err) + '</p>' : '') +
        warnHtml +
        '<button type="button" class="ds-btn main wide knop" id="wk-save">' + (overlaps.length ? 'Toch reserveren' : (existing ? 'Opslaan' : 'Reserveren')) + '</button>'
      );
    }

    function bind(body) {
      var omEl = body.querySelector('#wk-om');
      if (isIpad) {
        body.addEventListener('pointerdown', touchIpadIdentity, { passive: true });
        if (omEl) omEl.addEventListener('input', touchIpadIdentity);
      }
      body.querySelectorAll('[data-wk-open]').forEach(function (btn) {
        btn.addEventListener('click', function () {
          if (omEl) state.om = omEl.value;
          var target = btn.getAttribute('data-wk-open');
          state.open = state.open === target ? '' : target;
          SD.dsUi.updatePanelContent(buildHtml(), bind);
        });
      });

      if (state.open === 'datum') {
        SD.dsUi.mountCalendar(body.querySelector('#wk-cal-drop'), {
          selected: state.datum,
          minIso: todayIso(),
          todayIso: todayIso(),
          onChange: function (iso) {
            state.datum = iso;
            state.open = '';
            state.err = '';
            SD.dsUi.updatePanelContent(buildHtml(), bind);
          }
        });
      }

      if (state.open === 'van' || state.open === 'tot') {
        var key = state.open;
        SD.dsUi.mountTimeWheel(body.querySelector('#wk-wheel-drop'), state[key], function (newVal) {
          state[key] = newVal;
          var lab = body.querySelector('#wk-lab-' + key);
          if (lab) lab.textContent = newVal;
        });
      }

      body.querySelector('#wk-save').addEventListener('click', function () {
        var curActor = isIpad ? getIpadPickedPerson() : null;
        if (isIpad && !curActor) {
          SD.dsUi.closePanel();
          SD.dsUi.showToast('Kies opnieuw wie je bent');
          return;
        }
        state.om = omEl ? omEl.value.trim() : '';
        var check = SD.r04Logica.validateWoonkamerReservering({
          datum: state.datum,
          start_tijd: state.van,
          eind_tijd: state.tot,
          omschrijving: state.om
        });
        if (!check.ok) {
          state.err = check.error;
          SD.dsUi.updatePanelContent(buildHtml(), bind);
          return;
        }
        var btn = body.querySelector('#wk-save');
        btn.disabled = true;
        var wkPayload = {
          id: existing ? existing.id : null,
          datum: check.datum,
          start_tijd: check.start_tijd,
          eind_tijd: check.eind_tijd,
          eind_volgende_dag: check.eind_volgende_dag,
          omschrijving: check.omschrijving
        };
        var req;
        try {
          req = (isIpad || (needsActor && actor))
            ? SD.api.ipadCreateWoonkamerReservering((isIpad ? curActor : actor).id, wkPayload)
            : SD.api.saveWoonkamerReservering(wkPayload);
        } catch (syncErr) {
          req = Promise.reject(syncErr);
        }
        Promise.resolve(req).then(function () { return loadState(true); })
          .then(function () {
            SD.dsUi.closePanel();
            if (typeof o.onSaved === 'function') o.onSaved();
            SD.dsUi.showToast(existing ? 'Opgeslagen' : ('Woonkamer gereserveerd op ' + shortDate(check.datum)));
          })
          .catch(function (err) {
            btn.disabled = false;
            state.err = (err && err.message) || 'Opslaan mislukt.';
            SD.dsUi.updatePanelContent(buildHtml(), bind);
          });
      });
    }

    var optsPanel = {
      title: existing ? 'Reservering wijzigen' : 'Woonkamer',
      html: buildHtml(),
      onRender: bind,
      onClose: function () { if (isIpad && ipadIdentity) ipadIdentity.onWindowClose(); }
    };
    if (existing) SD.dsUi.pushPanel(optsPanel);
    else SD.dsUi.openPanel(optsPanel);
  }

  SD.r04 = {
    loadState: loadState,
    getState: getState,
    getMyBirthday: getMyBirthday,
    getIpadPickedPerson: getIpadPickedPerson,
    openWieBenJeModal: openWieBenJeModal,
    openBoodschappenPanel: openBoodschappenPanel,
    renderMobileBoodschappenView: openBoodschappenPanel,
    openIpadBoodschappenModal: openIpadBoodschappenModal,
    openMijnVerjaardagModal: openMijnVerjaardagModal,
    openEetpollFormFlow: openEetpollFormFlow,
    openWoonkamerFormFlow: openWoonkamerFormFlow,
    touchIpadIdentity: touchIpadIdentity,
    clearIpadState: clearIpadState
  };

  global.SD = SD;
})(window);
