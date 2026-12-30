(function (global) {
  'use strict';

  var SD = global.SD || {};
  var client = null;
  var realtimeChannel = null;
  var useKeepalive = false;

  function keepaliveFetch(input, init) {
    if (useKeepalive) {
      var opts = init ? Object.assign({}, init) : {};
      opts.keepalive = true;
      return fetch(input, opts);
    }
    return fetch(input, init);
  }

  function setKeepalive(val) {
    useKeepalive = !!val;
  }

  function getClient() {
    if (!client) {
      if (!global.supabase || !global.supabase.createClient) {
        throw new Error('Supabase-client niet geladen.');
      }
      client = global.supabase.createClient(
        SD.CONFIG.SUPABASE_URL,
        SD.CONFIG.SUPABASE_ANON_KEY,
        {
          global: {
            fetch: keepaliveFetch
          },
          auth: {
            persistSession: true,
            autoRefreshToken: true,
            detectSessionInUrl: true
          }
        }
      );
    }
    return client;
  }

  function unwrap(res) {
    if (res.error) {
      var err = new Error(res.error.message || 'Databasefout');
      err.code = res.error.code;
      err.details = res.error.details;
      throw err;
    }
    return res.data;
  }

  // --- Publieke dashboard-aanroepen ---

  function fetchDashboardState() {
    return getClient().rpc('sd_get_dashboard_state').then(unwrap);
  }

  function addTurf(huisgenootId, productId, clientId, clientCreatedAt, bron) {
    return getClient()
      .rpc('sd_add_turf', {
        p_huisgenoot_id: huisgenootId,
        p_product_id: productId,
        p_client_id: clientId || null,
        p_client_created_at: clientCreatedAt || null,
        p_bron: bron || 'tablet'
      })
      .then(unwrap);
  }

  function undoLastTurf(turfId) {
    return getClient()
      .rpc('sd_undo_last_turf', {
        p_turf_id: turfId || null
      })
      .then(unwrap);
  }

  function addVoorraad(productId, aantal, notitie) {
    return getClient()
      .rpc('sd_add_voorraad', {
        p_product_id: productId,
        p_aantal: aantal,
        p_notitie: notitie || null
      })
      .then(unwrap);
  }

  function fetchJaaroverzicht() {
    return getClient().rpc('sd_get_jaaroverzicht').then(unwrap);
  }

  // --- Realtime updates voor de tablet ---

  function subscribeRealtime(onChange) {
    try {
      var sb = getClient();
      if (realtimeChannel) {
        sb.removeChannel(realtimeChannel);
      }
      realtimeChannel = sb
        .channel('sd-dashboard-live')
        .on('postgres_changes', { event: '*', schema: 'public', table: 'sd_turven' }, onChange)
        .on('postgres_changes', { event: '*', schema: 'public', table: 'sd_producten' }, onChange)
        .on('postgres_changes', { event: '*', schema: 'public', table: 'sd_huisgenoten' }, onChange)
        .on('postgres_changes', { event: '*', schema: 'public', table: 'sd_taak_statussen' }, onChange)
        .on('postgres_changes', { event: '*', schema: 'public', table: 'sd_taak_beurt_statussen' }, onChange)
        .on('postgres_changes', { event: '*', schema: 'public', table: 'sd_taak_ruilen' }, onChange)
        .on('postgres_changes', { event: '*', schema: 'public', table: 'sd_taak_overdrachten' }, onChange)
        .on('postgres_changes', { event: '*', schema: 'public', table: 'sd_ruilverzoeken' }, onChange)
        .on('postgres_changes', { event: '*', schema: 'public', table: 'sd_activiteiten' }, onChange)
        .on('postgres_changes', { event: '*', schema: 'public', table: 'sd_activiteit_genodigden' }, onChange)
        .on('postgres_changes', { event: '*', schema: 'public', table: 'sd_activiteit_aanwezigheid' }, onChange)
        .on('postgres_changes', { event: '*', schema: 'public', table: 'sd_datumprikkers' }, onChange)
        .on('postgres_changes', { event: '*', schema: 'public', table: 'sd_datumprikker_opties' }, onChange)
        .on('postgres_changes', { event: '*', schema: 'public', table: 'sd_datumprikker_antwoorden' }, onChange)
        .on('postgres_changes', { event: '*', schema: 'public', table: 'sd_instellingen' }, onChange)
        .on('postgres_changes', { event: '*', schema: 'public', table: 'sd_anytimers' }, onChange)
        .on('postgres_changes', { event: '*', schema: 'public', table: 'sd_anytimer_correcties' }, onChange)
        .on('postgres_changes', { event: '*', schema: 'public', table: 'sd_bak_soorten' }, onChange)
        .on('postgres_changes', { event: '*', schema: 'public', table: 'sd_bak_tijden' }, onChange)
        .on('postgres_changes', { event: '*', schema: 'public', table: 'sd_eetpolls' }, onChange)
        .on('postgres_changes', { event: '*', schema: 'public', table: 'sd_eetpoll_antwoorden' }, onChange)
        .on('postgres_changes', { event: '*', schema: 'public', table: 'sd_woonkamer_reserveringen' }, onChange)
        .on('postgres_changes', { event: '*', schema: 'public', table: 'sd_boodschappen' }, onChange)
        .subscribe();
    } catch (e) {
      // Realtime is optioneel; periodieke verversing vangt updates op
    }
  }

  // --- Admin Auth & Admin CRUD ---

  function getSession() {
    return getClient().auth.getSession().then(function (res) {
      if (res.error) throw res.error;
      return res.data ? res.data.session : null;
    });
  }

  function signInAdmin(email, password) {
    return getClient()
      .auth.signInWithPassword({ email: email, password: password })
      .then(function (res) {
        if (res.error) throw new Error(res.error.message || 'Inloggen mislukt.');
        return res.data.session;
      })
      .then(function (session) {
        return checkIsAdmin().then(function (isAdmin) {
          if (!isAdmin) {
            return signOutAdmin().then(function () {
              throw new Error('Dit account heeft geen admin-rechten voor Huize Simba.');
            });
          }
          return session;
        });
      });
  }

  function signOutAdmin() {
    return getClient().auth.signOut().then(function (res) {
      if (res.error) throw res.error;
    });
  }

  function checkIsAdmin() {
    return getClient().rpc('sd_is_admin').then(unwrap);
  }

  function adminFetchAllProducten() {
    return getClient()
      .from('sd_producten')
      .select('*')
      .order('volgorde', { ascending: true })
      .order('naam', { ascending: true })
      .then(unwrap);
  }

  function adminSaveProduct(product) {
    var payload = {
      naam: product.naam,
      lage_voorraad_drempel: product.lage_voorraad_drempel,
      standaard_verpakking: product.standaard_verpakking,
      volgorde: product.volgorde,
      actief: product.actief,
      updated_at: new Date().toISOString()
    };
    if (product.prijs_centen !== undefined) {
      payload.prijs_centen = product.prijs_centen;
    }
    if (product.id) {
      return getClient()
        .from('sd_producten')
        .update(payload)
        .eq('id', product.id)
        .select()
        .single()
        .then(unwrap);
    }
    payload.voorraad = product.voorraad || 0;
    payload.is_standaard = !!product.is_standaard;
    return getClient()
      .from('sd_producten')
      .insert(payload)
      .select()
      .single()
      .then(unwrap);
  }

  function r08PreviewPrijswijziging(productId, nieuwePrijsCenten, geldtVanaf) {
    return getClient()
      .rpc('sd_r08_preview_prijswijziging', {
        p_product_id: productId,
        p_nieuwe_prijs_centen: nieuwePrijsCenten,
        p_geldt_vanaf: geldtVanaf || null
      })
      .then(unwrap);
  }

  function r08WijzigPrijs(productId, nieuwePrijsCenten, geldtVanaf) {
    return getClient()
      .rpc('sd_r08_wijzig_prijs', {
        p_product_id: productId,
        p_nieuwe_prijs_centen: nieuwePrijsCenten,
        p_geldt_vanaf: geldtVanaf || null
      })
      .then(unwrap);
  }

  function r08UndoPrijswijziging(wijzigingId) {
    return getClient()
      .rpc('sd_r08_undo_prijswijziging', {
        p_wijziging_id: wijzigingId
      })
      .then(unwrap);
  }

  function adminSetDefaultProduct(productId) {
    return getClient()
      .rpc('sd_admin_set_default_product', { p_product_id: productId })
      .then(unwrap);
  }

  function adminSetVoorraad(productId, nieuweVoorraad, notitie) {
    return getClient()
      .rpc('sd_admin_set_voorraad', {
        p_product_id: productId,
        p_nieuwe_voorraad: nieuweVoorraad,
        p_notitie: notitie || null
      })
      .then(unwrap);
  }

  function adminFetchAllHuisgenoten() {
    return getClient()
      .from('sd_huisgenoten')
      .select('*')
      .order('volgorde', { ascending: true })
      .order('naam', { ascending: true })
      .then(unwrap);
  }

  function adminSaveHuisgenoot(huisgenoot) {
    var payload = {
      naam: huisgenoot.naam,
      kleur: huisgenoot.kleur,
      volgorde: huisgenoot.volgorde,
      actief: huisgenoot.actief,
      updated_at: new Date().toISOString()
    };
    if (huisgenoot.id) {
      return getClient()
        .from('sd_huisgenoten')
        .update(payload)
        .eq('id', huisgenoot.id)
        .select()
        .single()
        .then(unwrap);
    }
    return getClient()
      .from('sd_huisgenoten')
      .insert(payload)
      .select()
      .single()
      .then(unwrap);
  }

  function adminCorrectieTurf(huisgenootId, productId, aantal, notitie, pasVoorraadAan) {
    return getClient()
      .rpc('sd_admin_correctie_turf', {
        p_huisgenoot_id: huisgenootId,
        p_product_id: productId,
        p_aantal: aantal,
        p_notitie: notitie || null,
        p_pas_voorraad_aan: !!pasVoorraadAan
      })
      .then(unwrap);
  }

  function adminUndoTurf(turfId) {
    return getClient()
      .rpc('sd_admin_undo_turf', { p_turf_id: turfId })
      .then(unwrap);
  }

  function adminFetchRecentTurven(limit) {
    return getClient()
      .from('sd_turven')
      .select('id, huisgenoot_id, activiteit_id, aantal, prijs_centen, bron, notitie, created_at, ongedaan_op, sd_huisgenoten!sd_turven_huisgenoot_id_fkey(naam), sd_producten(naam), sd_activiteiten(titel)')
      .order('created_at', { ascending: false })
      .limit(limit || 25)
      .then(unwrap);
  }

  function adminFetchRecentVoorraadMutaties(limit) {
    return getClient()
      .from('sd_voorraad_mutaties')
      .select('id, aantal_delta, nieuwe_voorraad, bron, notitie, created_at, sd_producten(naam)')
      .order('created_at', { ascending: false })
      .limit(limit || 20)
      .then(unwrap);
  }

  function adminFetchMaandoverzichten() {
    return getClient()
      .from('sd_maandoverzichten')
      .select('*, sd_maandoverzicht_regels(huisgenoot_id, huisgenoot_naam, totaal_aantal, totaal_centen, activiteiten_detail)')
      .order('jaar', { ascending: false })
      .order('maand', { ascending: false })
      .limit(24)
      .then(unwrap);
  }

  function adminFetchMaandafsluitingLogs(limit) {
    return getClient()
      .from('sd_maandafsluiting_logs')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(limit || 30)
      .then(unwrap);
  }

  function adminTriggerMonthlyClose(action, year, month, huisgenootId) {
    return getSession().then(function (session) {
      if (!session || !session.access_token) {
        throw new Error('Niet ingelogd als admin.');
      }
      return fetch('/api/monthly-close', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': 'Bearer ' + session.access_token
        },
        body: JSON.stringify({
          action: action || 'manual_close',
          year: year,
          month: month,
          huisgenoot_id: huisgenootId || null
        })
      }).then(function (resp) {
        return resp.json().catch(function () {
          return { error: 'Ongeldig antwoord van de server (HTTP ' + resp.status + ').' };
        }).then(function (data) {
          if (!resp.ok) {
            throw new Error(data.error || ('Fout bij maandafsluiting (HTTP ' + resp.status + ').'));
          }
          return data;
        });
      });
    });
  }

  // --- Huistaken, Rooster, Ruilen, Checker & Push ---

  function fetchHuistakenState(weekMaandag) {
    return getClient()
      .rpc('sd_get_huistaken_state', { p_week_maandag: weekMaandag || null })
      .then(unwrap);
  }

  function toggleTaakStatus(weekMaandag, huisgenootId, gedaan, bron) {
    return getClient()
      .rpc('sd_toggle_taak_status', {
        p_week_maandag: weekMaandag,
        p_huisgenoot_id: huisgenootId,
        p_gedaan: !!gedaan,
        p_bron: bron || 'telefoon'
      })
      .then(unwrap);
  }

  function r08ToggleTaakBeurt(weekMaandag, taakId, beurt, gedaan, bron, huisgenootId) {
    return getClient()
      .rpc('sd_r08_toggle_taak_beurt', {
        p_week_maandag: weekMaandag,
        p_taak_id: taakId,
        p_beurt: beurt || 'enkel',
        p_gedaan: !!gedaan,
        p_bron: bron || 'telefoon',
        p_huisgenoot_id: huisgenootId || null
      })
      .then(unwrap)
      .catch(function (err) {
        if (isMissingRpcError(err) && huisgenootId) {
          return toggleTaakStatus(weekMaandag, huisgenootId, gedaan, bron);
        }
        throw err;
      });
  }

  function createRuil(weekMaandag, huisgenootAId, huisgenootBId, doorId) {
    return getClient()
      .rpc('sd_create_ruil', {
        p_week_maandag: weekMaandag,
        p_huisgenoot_a_id: huisgenootAId,
        p_huisgenoot_b_id: huisgenootBId,
        p_door_id: doorId || null
      })
      .then(unwrap);
  }

  function undoRuil(ruilId) {
    return getClient()
      .rpc('sd_undo_ruil', { p_ruil_id: ruilId })
      .then(unwrap);
  }

  function checkerUpdateStatus(weekMaandag, huisgenootId, status, gedaanDoorId, notitie, bron) {
    return getClient()
      .rpc('sd_checker_update_status', {
        p_week_maandag: weekMaandag,
        p_huisgenoot_id: huisgenootId,
        p_status: status,
        p_gedaan_door_id: gedaanDoorId || null,
        p_notitie: notitie || null,
        p_bron: bron || 'checker'
      })
      .then(unwrap);
  }

  function r08CheckerUpdateBeurt(weekMaandag, taakId, beurt, status, gedaanDoorId, notitie, bron, fallbackHuisgenootId) {
    return getClient()
      .rpc('sd_r08_checker_update_beurt', {
        p_week_maandag: weekMaandag,
        p_taak_id: taakId,
        p_beurt: beurt || 'enkel',
        p_status: status,
        p_gedaan_door_id: gedaanDoorId || null,
        p_notitie: notitie || null,
        p_bron: bron || 'checker'
      })
      .then(unwrap)
      .catch(function (err) {
        if (isMissingRpcError(err) && fallbackHuisgenootId) {
          return checkerUpdateStatus(weekMaandag, fallbackHuisgenootId, status, gedaanDoorId, notitie, bron);
        }
        throw err;
      });
  }

  function signInHuisgenoot(email, password) {
    return getClient()
      .auth.signInWithPassword({ email: email, password: password })
      .then(function (res) {
        if (res.error) throw new Error(res.error.message || 'Inloggen mislukt.');
        return linkMyAccount().then(function (linkRes) {
          if (!linkRes || !linkRes.linked) {
            return signOutAdmin().then(function () {
              throw new Error('Dit e-mailadres is nog niet gekoppeld aan een huisgenoot van Huize Simba.');
            });
          }
          return { session: res.data.session, link: linkRes };
        });
      });
  }

  function linkMyAccount() {
    return getClient().rpc('sd_link_my_account').then(unwrap);
  }

  function savePushSubscription(huisgenootId, subscription) {
    var keys = (subscription && subscription.keys) || {};
    return getClient()
      .rpc('sd_save_push_subscription', {
        p_huisgenoot_id: huisgenootId,
        p_endpoint: subscription.endpoint,
        p_p256dh: keys.p256dh || '',
        p_auth: keys.auth || '',
        p_user_agent: navigator.userAgent || ''
      })
      .then(unwrap);
  }

  function deletePushSubscription(endpoint) {
    return getClient()
      .rpc('sd_delete_push_subscription', { p_endpoint: endpoint })
      .then(unwrap);
  }

  function triggerNotificationEvent(payload) {
    return fetch('/api/notifications/event', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload || {})
    })
      .then(function (r) { return r.json().catch(function () { return {}; }); })
      .catch(function () { return null; });
  }

  function sendTestNotification(huisgenootId, endpoint) {
    return getSession().then(function (session) {
      var headers = { 'Content-Type': 'application/json' };
      if (session && session.access_token) {
        headers['Authorization'] = 'Bearer ' + session.access_token;
      }
      return fetch('/api/notifications/test', {
        method: 'POST',
        headers: headers,
        body: JSON.stringify({ huisgenoot_id: huisgenootId, endpoint: endpoint || null })
      }).then(function (resp) {
        return resp.json().catch(function () {
          return { error: 'Ongeldig serverantwoord (HTTP ' + resp.status + ').' };
        }).then(function (data) {
          if (!resp.ok) throw new Error(data.error || 'Testmelding mislukt.');
          return data;
        });
      });
    });
  }

  function fetchPushConfig() {
    return fetch('/api/push-config')
      .then(function (r) { return r.json(); })
      .catch(function () { return { configured: false, publicKey: '' }; });
  }

  function adminFetchAccountsStatus() {
    return getClient().rpc('sd_admin_get_accounts_status').then(unwrap);
  }

  function adminSetHuisgenootEmail(huisgenootId, email) {
    return getClient()
      .rpc('sd_admin_set_huisgenoot_email', { p_huisgenoot_id: huisgenootId, p_email: email || '' })
      .then(unwrap);
  }

  function adminSaveRoosterConfig(patch) {
    var payload = Object.assign({}, patch, { updated_at: new Date().toISOString() });
    return getClient()
      .from('sd_rooster_config')
      .update(payload)
      .eq('id', 1)
      .select()
      .single()
      .then(unwrap);
  }

  function adminSaveHuistaak(id, patch) {
    var payload = Object.assign({}, patch, { updated_at: new Date().toISOString() });
    return getClient()
      .from('sd_huistaken')
      .update(payload)
      .eq('id', id)
      .select()
      .single()
      .then(unwrap);
  }

  function adminToggleVasteRuil(id, actief) {
    return getClient()
      .from('sd_vaste_ruilen')
      .update({ actief: !!actief })
      .eq('id', id)
      .select()
      .single()
      .then(unwrap);
  }

  function adminCreateVasteRuil(aId, bId, vanafWeek, notitie) {
    return getClient()
      .from('sd_vaste_ruilen')
      .insert({
        huisgenoot_a_id: aId,
        huisgenoot_b_id: bId,
        vanaf_week: vanafWeek,
        actief: true,
        notitie: notitie || null
      })
      .select()
      .single()
      .then(unwrap);
  }

  function adminFetchMeldingLogs(limit) {
    return getClient()
      .from('sd_melding_logs')
      .select('id, soort, week_maandag, titel, bericht, status, fout, created_at, sd_huisgenoten(naam)')
      .order('created_at', { ascending: false })
      .limit(limit || 40)
      .then(unwrap);
  }

  // --- Ronde 2: Login op naam, accounts aanmaken, ruilverzoeken, activiteiten, ICS & persoonlijke mails ---

  function fetchLoginRoster() {
    return getClient().rpc('sd_get_login_roster').then(unwrap);
  }

  function signInByHuisgenootId(huisgenootId, password) {
    return fetch('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ huisgenoot_id: huisgenootId, password: password })
    })
      .then(function (resp) {
        return resp.json().catch(function () {
          return { error: 'Inloggen mislukt (HTTP ' + resp.status + ').' };
        }).then(function (data) {
          if (!resp.ok || !data.access_token) {
            throw new Error(data.error || 'Onjuist wachtwoord.');
          }
          return data;
        });
      })
      .then(function (data) {
        return getClient()
          .auth.setSession({
            access_token: data.access_token,
            refresh_token: data.refresh_token
          })
          .then(function (res) {
            if (res.error) throw new Error(res.error.message || 'Sessie instellen mislukt.');
            return linkMyAccount().then(function (linkRes) {
              return { session: res.data.session, link: linkRes };
            });
          });
      });
  }

  function updateMyPassword(newPassword) {
    return getClient()
      .auth.updateUser({ password: newPassword })
      .then(function (res) {
        if (res.error) throw new Error(res.error.message || 'Wachtwoord wijzigen mislukt.');
        return res.data;
      });
  }

  function onAuthStateChange(callback) {
    try {
      return getClient().auth.onAuthStateChange(callback);
    } catch (e) {
      return null;
    }
  }

  function requestHousematePasswordReset(huisgenootId, redirectTo) {
    return fetch('/api/auth/reset-password', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        huisgenoot_id: huisgenootId,
        redirect_to: redirectTo || (window.location.origin + window.location.pathname)
      })
    }).then(function (resp) {
      return resp.json().catch(function () {
        return { error: 'Herstelmail versturen mislukt (HTTP ' + resp.status + ').' };
      }).then(function (data) {
        if (!resp.ok) throw new Error(data.error || 'Herstelmail versturen mislukt.');
        return data;
      });
    });
  }

  function requestEmailPasswordReset(email, redirectTo) {
    return getClient()
      .auth.resetPasswordForEmail(email, {
        redirectTo: redirectTo || (window.location.origin + window.location.pathname)
      })
      .then(function (res) {
        if (res.error) throw new Error(res.error.message || 'Herstelmail versturen mislukt.');
        return { ok: true, message: 'Er is een herstellink verstuurd naar ' + email + '. Controleer ook je spam.' };
      });
  }

  function adminResetPassword(huisgenootId, password) {
    return getSession().then(function (session) {
      if (!session || !session.access_token) {
        throw new Error('Niet ingelogd als admin.');
      }
      return fetch('/api/admin/reset-password', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': 'Bearer ' + session.access_token
        },
        body: JSON.stringify({
          huisgenoot_id: huisgenootId,
          password: password || 'huizesimba'
        })
      }).then(function (resp) {
        return resp.json().catch(function () {
          return { error: 'Wachtwoord terugzetten mislukt (HTTP ' + resp.status + ').' };
        }).then(function (data) {
          if (!resp.ok) throw new Error(data.error || 'Wachtwoord terugzetten mislukt.');
          return data;
        });
      });
    });
  }

  function adminCreateAccount(huisgenootId, email, password) {
    return getSession().then(function (session) {
      if (!session || !session.access_token) {
        throw new Error('Niet ingelogd als admin.');
      }
      return fetch('/api/admin/create-account', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': 'Bearer ' + session.access_token
        },
        body: JSON.stringify({
          huisgenoot_id: huisgenootId,
          email: email,
          password: password || 'huizesimba'
        })
      }).then(function (resp) {
        return resp.json().catch(function () {
          return { error: 'Account aanmaken mislukt (HTTP ' + resp.status + ').' };
        }).then(function (data) {
          if (!resp.ok) throw new Error(data.error || 'Account aanmaken mislukt.');
          return data;
        });
      });
    });
  }

  function createRuilverzoek(ontvangerId, items, notitie, aanvragerId, isAdmin) {
    return getClient()
      .rpc('sd_create_ruilverzoek', {
        p_ontvanger_id: ontvangerId,
        p_items: items,
        p_notitie: notitie || null,
        p_aanvrager_id: aanvragerId || null,
        p_is_admin: !!isAdmin
      })
      .then(unwrap);
  }

  function respondRuilverzoek(verzoekId, actie) {
    return getClient()
      .rpc('sd_respond_ruilverzoek', {
        p_verzoek_id: verzoekId,
        p_actie: actie
      })
      .then(unwrap);
  }

  function getOrCreateAgendaToken(regenerate) {
    return getClient()
      .rpc('sd_get_or_create_agenda_token', { p_regenerate: !!regenerate })
      .then(unwrap);
  }

  function saveActiviteit(act) {
    return getClient()
      .rpc('sd_save_activiteit', {
        p_id: act.id || null,
        p_titel: act.titel,
        p_datum: act.datum,
        p_hele_dag: !!act.hele_dag,
        p_start_tijd: act.hele_dag ? null : (act.start_tijd || null),
        p_eind_tijd: act.hele_dag ? null : (act.eind_tijd || null),
        p_locatie: act.locatie || null,
        p_omschrijving: act.omschrijving || null,
        p_voor_iedereen: act.voor_iedereen !== false,
        p_genodigden: Array.isArray(act.genodigden) ? act.genodigden : null
      })
      .then(unwrap);
  }

  function deleteActiviteit(id) {
    return getClient()
      .rpc('sd_delete_activiteit', { p_id: id })
      .then(unwrap);
  }

  function ipadCreateActiviteit(makerId, act) {
    return getClient()
      .rpc('sd_ipad_create_activiteit', {
        p_maker_id: makerId,
        p_titel: act.titel,
        p_datum: act.datum,
        p_hele_dag: !!act.hele_dag,
        p_start_tijd: act.hele_dag ? null : (act.start_tijd || null),
        p_eind_tijd: act.hele_dag ? null : (act.eind_tijd || null),
        p_locatie: act.locatie || null,
        p_omschrijving: act.omschrijving || null,
        p_voor_iedereen: act.voor_iedereen !== false,
        p_genodigden: Array.isArray(act.genodigden) ? act.genodigden : null
      })
      .then(unwrap);
  }

  function adminSaveActiviteit(act) {
    return getClient()
      .rpc('sd_admin_save_activiteit', {
        p_id: act.id || null,
        p_titel: act.titel,
        p_datum: act.datum,
        p_hele_dag: !!act.hele_dag,
        p_start_tijd: act.hele_dag ? null : (act.start_tijd || null),
        p_eind_tijd: act.hele_dag ? null : (act.eind_tijd || null),
        p_locatie: act.locatie || null,
        p_omschrijving: act.omschrijving || null,
        p_voor_iedereen: act.voor_iedereen !== false,
        p_genodigden: Array.isArray(act.genodigden) ? act.genodigden : null
      })
      .then(unwrap);
  }

  function adminDeleteActiviteit(id) {
    return getClient()
      .rpc('sd_admin_delete_activiteit', { p_id: id })
      .then(unwrap);
  }

  function setActiviteitAanwezigheid(activiteitId, status) {
    return getClient()
      .rpc('sd_set_activiteit_aanwezigheid', {
        p_activiteit_id: activiteitId,
        p_status: status
      })
      .then(unwrap);
  }

  // Ronde 07: alleen de beheerder. Wat je null laat, blijft zoals het is.
  function r07ZetDeelnemer(activiteitId, huisgenootId, erbij, drinkt) {
    return getClient()
      .rpc('sd_r07_admin_zet_deelnemer', {
        p_activiteit_id: activiteitId,
        p_huisgenoot_id: huisgenootId,
        p_erbij: erbij,
        p_drinkt: drinkt
      })
      .then(unwrap);
  }

  function createDatumprikker(payload) {
    return getClient()
      .rpc('sd_create_datumprikker', {
        p_titel: payload.titel,
        p_omschrijving: payload.omschrijving || null,
        p_locatie: payload.locatie || null,
        p_voor_iedereen: payload.voor_iedereen !== false,
        p_genodigden: Array.isArray(payload.genodigden) ? payload.genodigden : null,
        p_deadline: payload.deadline || null,
        p_opties: payload.opties || []
      })
      .then(unwrap);
  }

  function updateDatumprikker(payload) {
    return getClient()
      .rpc('sd_update_datumprikker', {
        p_prikker_id: payload.id,
        p_titel: payload.titel,
        p_omschrijving: payload.omschrijving || null,
        p_locatie: payload.locatie || null,
        p_voor_iedereen: payload.voor_iedereen !== false,
        p_genodigden: Array.isArray(payload.genodigden) ? payload.genodigden : null,
        p_deadline: payload.deadline || null,
        p_opties: payload.opties || []
      })
      .then(unwrap);
  }

  function respondDatumprikker(prikkerId, antwoorden, opmerking) {
    return getClient()
      .rpc('sd_respond_datumprikker', {
        p_prikker_id: prikkerId,
        p_antwoorden: antwoorden,
        p_opmerking: opmerking || null
      })
      .then(unwrap);
  }

  function closeDatumprikker(prikkerId, gekozenOptieId) {
    return getClient()
      .rpc('sd_close_datumprikker', {
        p_prikker_id: prikkerId,
        p_gekozen_optie_id: gekozenOptieId || null
      })
      .then(unwrap);
  }

  function deleteDatumprikker(prikkerId) {
    return getClient()
      .rpc('sd_delete_datumprikker', { p_prikker_id: prikkerId })
      .then(unwrap);
  }

  function prikkerToActiviteit(prikkerId) {
    return getClient()
      .rpc('sd_prikker_to_activiteit', { p_prikker_id: prikkerId })
      .then(unwrap);
  }

  function addActiviteitTurf(activiteitId, aantal, clientId, clientCreatedAt, bron, geturfdDoorId) {
    return getClient()
      .rpc('sd_add_activiteit_turf', {
        p_activiteit_id: activiteitId,
        p_aantal: aantal,
        p_client_id: clientId || null,
        p_client_created_at: clientCreatedAt || null,
        p_bron: bron || 'tablet',
        p_geturfd_door_id: geturfdDoorId || null
      })
      .then(unwrap);
  }

  function fetchVoorraadBijhouden() {
    return getClient()
      .rpc('sd_voorraad_is_actief')
      .then(unwrap)
      .then(function (val) { return val === true; });
  }

  function adminSetVoorraadBijhouden(actief) {
    return getClient()
      .rpc('sd_admin_set_voorraad_bijhouden', { p_actief: !!actief })
      .then(unwrap);
  }

  // --- Ronde 02: Anytimers & Bak-tijden ---

  function fetchAnytimersState() {
    return getClient().rpc('sd_get_anytimers_state').then(unwrap);
  }

  function anytimerAdd(opId, reden) {
    return getClient()
      .rpc('sd_anytimer_add', { p_op_id: opId, p_reden: reden || null })
      .then(unwrap);
  }

  function anytimerDelete(anytimerId) {
    return getClient()
      .rpc('sd_anytimer_delete', { p_anytimer_id: anytimerId })
      .then(unwrap);
  }

  function anytimerInzettenOp(opId) {
    return getClient()
      .rpc('sd_anytimer_inzetten_op', { p_op_id: opId })
      .then(unwrap);
  }

  function anytimerSetStatus(anytimerId, actie) {
    return getClient()
      .rpc('sd_anytimer_set_status', { p_anytimer_id: anytimerId, p_actie: actie })
      .then(unwrap);
  }

  function ipadAnytimerAdd(houderId, opId, reden) {
    return getClient()
      .rpc('sd_ipad_anytimer_add', { p_houder_id: houderId, p_op_id: opId, p_reden: reden || null })
      .then(unwrap);
  }

  function ipadAnytimerDelete(houderId, anytimerId) {
    return getClient()
      .rpc('sd_ipad_anytimer_delete', { p_houder_id: houderId, p_anytimer_id: anytimerId })
      .then(unwrap);
  }

  function ipadAnytimerInzettenOp(houderId, opId) {
    return getClient()
      .rpc('sd_ipad_anytimer_inzetten_op', { p_houder_id: houderId, p_op_id: opId })
      .then(unwrap);
  }

  function ipadAnytimerSetStatus(houderId, anytimerId, actie) {
    return getClient()
      .rpc('sd_ipad_anytimer_set_status', { p_houder_id: houderId, p_anytimer_id: anytimerId, p_actie: actie })
      .then(unwrap);
  }

  function adminSetAnytimerAantal(houderId, opId, nieuwAantal, notitie) {
    return getClient()
      .rpc('sd_admin_set_anytimer_aantal', {
        p_houder_id: houderId,
        p_op_id: opId,
        p_nieuw_aantal: nieuwAantal,
        p_notitie: notitie || null
      })
      .then(unwrap);
  }

  function fetchBakState() {
    return getClient().rpc('sd_get_bak_state').then(unwrap);
  }

  function bakAddTijd(soortId, huisgenootId, tienden) {
    return getClient()
      .rpc('sd_bak_add_tijd', { p_soort_id: soortId, p_huisgenoot_id: huisgenootId, p_tienden: tienden })
      .then(unwrap);
  }

  function bakDeleteTijd(tijdId) {
    return getClient()
      .rpc('sd_bak_delete_tijd', { p_tijd_id: tijdId })
      .then(unwrap);
  }

  function ipadBakAddTijd(soortId, huisgenootId, tienden) {
    return getClient()
      .rpc('sd_ipad_bak_add_tijd', { p_soort_id: soortId, p_huisgenoot_id: huisgenootId, p_tienden: tienden })
      .then(unwrap);
  }

  function ipadBakUndoTijd(tijdId) {
    return getClient()
      .rpc('sd_ipad_bak_undo_tijd', { p_tijd_id: tijdId })
      .then(unwrap);
  }

  function adminAddBakSoort(naam, invoertype) {
    return getClient()
      .rpc('sd_admin_add_bak_soort', { p_naam: naam, p_invoertype: invoertype })
      .then(unwrap);
  }

  function adminSetBakSoortActief(soortId, actief) {
    return getClient()
      .rpc('sd_admin_set_bak_soort_actief', { p_soort_id: soortId, p_actief: !!actief })
      .then(unwrap);
  }

  function adminReorderBakSoorten(soortIds) {
    return getClient()
      .rpc('sd_admin_reorder_bak_soorten', { p_soort_ids: soortIds })
      .then(unwrap);
  }

  function adminFetchPersoonlijkeMailLogs(limit) {
    return getClient()
      .from('sd_persoonlijke_mail_logs')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(limit || 50)
      .then(unwrap);
  }

  // --- Ronde 04: Verjaardagen, Samen eten, Woonkamer, Boodschappen ---

  function fetchR04State() {
    return getClient().rpc('sd_get_r04_state').then(unwrap);
  }

  function setMijnVerjaardag(dag, maand) {
    return getClient()
      .rpc('sd_set_mijn_verjaardag', { p_dag: dag, p_maand: maand })
      .then(unwrap);
  }

  function adminSetVerjaardag(huisgenootId, dag, maand) {
    return getClient()
      .rpc('sd_admin_set_verjaardag', {
        p_huisgenoot_id: huisgenootId,
        p_dag: dag != null ? dag : null,
        p_maand: maand != null ? maand : null
      })
      .then(unwrap);
  }

  function saveEetpoll(payload) {
    return getClient()
      .rpc('sd_save_eetpoll', {
        p_id: payload.id || null,
        p_datum: payload.datum,
        p_wat: payload.wat || null
      })
      .then(unwrap);
  }

  function ipadCreateEetpoll(makerId, datum, wat) {
    return getClient()
      .rpc('sd_ipad_create_eetpoll', {
        p_maker_id: makerId,
        p_datum: datum,
        p_wat: wat || null
      })
      .then(unwrap);
  }

  function respondEetpoll(pollId, status) {
    return getClient()
      .rpc('sd_respond_eetpoll', { p_poll_id: pollId, p_status: status })
      .then(unwrap);
  }

  function deleteEetpoll(pollId) {
    return getClient()
      .rpc('sd_delete_eetpoll', { p_poll_id: pollId })
      .then(unwrap);
  }

  function saveWoonkamerReservering(payload) {
    return getClient()
      .rpc('sd_save_woonkamer_reservering', {
        p_id: payload.id || null,
        p_datum: payload.datum,
        p_start_tijd: payload.start_tijd,
        p_eind_tijd: payload.eind_tijd,
        p_omschrijving: payload.omschrijving,
        p_eind_volgende_dag: typeof payload.eind_volgende_dag === 'boolean' ? payload.eind_volgende_dag : null
      })
      .then(unwrap);
  }

  function ipadCreateWoonkamerReservering(makerId, payload) {
    return getClient()
      .rpc('sd_ipad_create_woonkamer_reservering', {
        p_maker_id: makerId,
        p_datum: payload.datum,
        p_start_tijd: payload.start_tijd,
        p_eind_tijd: payload.eind_tijd,
        p_omschrijving: payload.omschrijving,
        p_eind_volgende_dag: typeof payload.eind_volgende_dag === 'boolean' ? payload.eind_volgende_dag : null
      })
      .then(unwrap);
  }

  function deleteWoonkamerReservering(id) {
    return getClient()
      .rpc('sd_delete_woonkamer_reservering', { p_id: id })
      .then(unwrap);
  }

  function addBoodschap(product, aantal) {
    return getClient()
      .rpc('sd_add_boodschap', {
        p_product: product,
        p_aantal: aantal != null ? aantal : null
      })
      .then(unwrap);
  }

  function ipadAddBoodschap(makerId, product, aantal) {
    return getClient()
      .rpc('sd_ipad_add_boodschap', {
        p_maker_id: makerId,
        p_product: product,
        p_aantal: aantal != null ? aantal : null
      })
      .then(unwrap);
  }

  function updateBoodschap(id, product, aantal) {
    return getClient()
      .rpc('sd_update_boodschap', {
        p_id: id,
        p_product: product,
        p_aantal: aantal != null ? aantal : null
      })
      .then(unwrap);
  }

  function toggleBoodschapGekocht(id, gekocht) {
    return getClient()
      .rpc('sd_toggle_boodschap_gekocht', {
        p_id: id,
        p_gekocht: !!gekocht
      })
      .then(unwrap);
  }

  function deleteBoodschap(id) {
    return getClient()
      .rpc('sd_delete_boodschap', { p_id: id })
      .then(unwrap);
  }

  // --- Ronde 05: Meldingenlijst & Agenda-voorkeuren ---

  function fetchMijnMeldingen(limit) {
    return getClient()
      .rpc('sd_get_mijn_meldingen', { p_limit: limit || 30 })
      .then(unwrap);
  }

  function markMeldingGelezen(bron, id) {
    return getClient()
      .rpc('sd_mark_melding_gelezen', { p_bron: bron, p_id: id })
      .then(unwrap);
  }

  function markAlleMeldingenGelezen() {
    return getClient()
      .rpc('sd_mark_alle_meldingen_gelezen')
      .then(unwrap);
  }

  function setAgendaVoorkeuren(prefs) {
    var p = prefs || {};
    return getClient()
      .rpc('sd_set_agenda_voorkeuren', {
        p_huisactiviteiten: !!p.huisactiviteiten,
        p_samen_eten_woonkamer: !!p.samen_eten_woonkamer,
        p_verjaardagen: !!p.verjaardagen,
        p_huistaak: !!p.huistaak
      })
      .then(unwrap);
  }

  // --- Ronde 06: nieuwe RPC's (bestaande functies blijven ongemoeid voor live app, eis I2) ---

  function isMissingRpcError(err) {
    if (!err) return false;
    var code = String(err.code || '');
    var msg = String(err.message || err).toLowerCase();
    return (
      code === '42883' ||
      code === 'PGRST202' ||
      msg.indexOf('could not find the function') !== -1 ||
      (msg.indexOf('function') !== -1 && msg.indexOf('does not exist') !== -1)
    );
  }

  function r06BakDeleteTijd(tijdId) {
    return getClient()
      .rpc('sd_r06_bak_delete_tijd', { p_tijd_id: tijdId })
      .then(unwrap);
  }

  function r06AdminGetDeletedBakTijden() {
    return getClient()
      .rpc('sd_r06_admin_get_deleted_bak_tijden')
      .then(unwrap);
  }

  function r06AdminRestoreBakTijd(tijdId) {
    return getClient()
      .rpc('sd_r06_admin_restore_bak_tijd', { p_tijd_id: tijdId })
      .then(unwrap);
  }

  function r06GetRuilAanpassingen() {
    return getClient()
      .rpc('sd_r06_get_ruil_aanpassingen')
      .then(unwrap);
  }

  function r06RequestRuilAanpassing(bronType, bronId, actie, nieuweItems) {
    return getClient()
      .rpc('sd_r06_request_ruil_aanpassing', {
        p_bron_type: bronType,
        p_bron_id: bronId,
        p_actie: actie,
        p_nieuwe_items: nieuweItems || null
      })
      .then(unwrap);
  }

  function r06RespondRuilAanpassing(aanpassingId, actie) {
    return getClient()
      .rpc('sd_r06_respond_ruil_aanpassing', {
        p_aanpassing_id: aanpassingId,
        p_actie: actie
      })
      .then(unwrap);
  }

  function r06AdminUndoRuil(bronType, bronId) {
    return getClient()
      .rpc('sd_r06_admin_undo_ruil', {
        p_bron_type: bronType,
        p_bron_id: bronId
      })
      .then(unwrap);
  }

  SD.api = {
    getClient: getClient,
    fetchDashboardState: fetchDashboardState,
    addTurf: addTurf,
    undoLastTurf: undoLastTurf,
    addVoorraad: addVoorraad,
    fetchJaaroverzicht: fetchJaaroverzicht,
    subscribeRealtime: subscribeRealtime,
    getSession: getSession,
    signInAdmin: signInAdmin,
    signOutAdmin: signOutAdmin,
    checkIsAdmin: checkIsAdmin,
    adminFetchAllProducten: adminFetchAllProducten,
    adminSaveProduct: adminSaveProduct,
    r08PreviewPrijswijziging: r08PreviewPrijswijziging,
    r08WijzigPrijs: r08WijzigPrijs,
    r08UndoPrijswijziging: r08UndoPrijswijziging,
    adminSetDefaultProduct: adminSetDefaultProduct,
    adminSetVoorraad: adminSetVoorraad,
    adminFetchAllHuisgenoten: adminFetchAllHuisgenoten,
    adminSaveHuisgenoot: adminSaveHuisgenoot,
    adminCorrectieTurf: adminCorrectieTurf,
    adminUndoTurf: adminUndoTurf,
    adminFetchRecentTurven: adminFetchRecentTurven,
    adminFetchRecentVoorraadMutaties: adminFetchRecentVoorraadMutaties,
    adminFetchMaandoverzichten: adminFetchMaandoverzichten,
    adminFetchMaandafsluitingLogs: adminFetchMaandafsluitingLogs,
    adminTriggerMonthlyClose: adminTriggerMonthlyClose,
    fetchHuistakenState: fetchHuistakenState,
    toggleTaakStatus: toggleTaakStatus,
    r08ToggleTaakBeurt: r08ToggleTaakBeurt,
    createRuil: createRuil,
    undoRuil: undoRuil,
    checkerUpdateStatus: checkerUpdateStatus,
    r08CheckerUpdateBeurt: r08CheckerUpdateBeurt,
    signInHuisgenoot: signInHuisgenoot,
    linkMyAccount: linkMyAccount,
    savePushSubscription: savePushSubscription,
    deletePushSubscription: deletePushSubscription,
    triggerNotificationEvent: triggerNotificationEvent,
    sendTestNotification: sendTestNotification,
    fetchPushConfig: fetchPushConfig,
    adminFetchAccountsStatus: adminFetchAccountsStatus,
    adminSetHuisgenootEmail: adminSetHuisgenootEmail,
    adminSaveRoosterConfig: adminSaveRoosterConfig,
    adminSaveHuistaak: adminSaveHuistaak,
    adminToggleVasteRuil: adminToggleVasteRuil,
    adminCreateVasteRuil: adminCreateVasteRuil,
    adminFetchMeldingLogs: adminFetchMeldingLogs,
    fetchLoginRoster: fetchLoginRoster,
    signInByHuisgenootId: signInByHuisgenootId,
    updateMyPassword: updateMyPassword,
    onAuthStateChange: onAuthStateChange,
    requestHousematePasswordReset: requestHousematePasswordReset,
    requestEmailPasswordReset: requestEmailPasswordReset,
    adminResetPassword: adminResetPassword,
    adminCreateAccount: adminCreateAccount,
    createRuilverzoek: createRuilverzoek,
    respondRuilverzoek: respondRuilverzoek,
    getOrCreateAgendaToken: getOrCreateAgendaToken,
    adminSaveActiviteit: adminSaveActiviteit,
    adminDeleteActiviteit: adminDeleteActiviteit,
    saveActiviteit: saveActiviteit,
    deleteActiviteit: deleteActiviteit,
    ipadCreateActiviteit: ipadCreateActiviteit,
    setActiviteitAanwezigheid: setActiviteitAanwezigheid,
    r07ZetDeelnemer: r07ZetDeelnemer,
    createDatumprikker: createDatumprikker,
    updateDatumprikker: updateDatumprikker,
    respondDatumprikker: respondDatumprikker,
    closeDatumprikker: closeDatumprikker,
    deleteDatumprikker: deleteDatumprikker,
    prikkerToActiviteit: prikkerToActiviteit,
    addActiviteitTurf: addActiviteitTurf,
    adminFetchPersoonlijkeMailLogs: adminFetchPersoonlijkeMailLogs,
    fetchVoorraadBijhouden: fetchVoorraadBijhouden,
    adminSetVoorraadBijhouden: adminSetVoorraadBijhouden,
    fetchAnytimersState: fetchAnytimersState,
    anytimerAdd: anytimerAdd,
    anytimerDelete: anytimerDelete,
    anytimerInzettenOp: anytimerInzettenOp,
    anytimerSetStatus: anytimerSetStatus,
    ipadAnytimerAdd: ipadAnytimerAdd,
    ipadAnytimerDelete: ipadAnytimerDelete,
    ipadAnytimerInzettenOp: ipadAnytimerInzettenOp,
    ipadAnytimerSetStatus: ipadAnytimerSetStatus,
    adminSetAnytimerAantal: adminSetAnytimerAantal,
    fetchBakState: fetchBakState,
    bakAddTijd: bakAddTijd,
    bakDeleteTijd: bakDeleteTijd,
    ipadBakAddTijd: ipadBakAddTijd,
    ipadBakUndoTijd: ipadBakUndoTijd,
    adminAddBakSoort: adminAddBakSoort,
    adminSetBakSoortActief: adminSetBakSoortActief,
    adminReorderBakSoorten: adminReorderBakSoorten,
    fetchR04State: fetchR04State,
    setMijnVerjaardag: setMijnVerjaardag,
    adminSetVerjaardag: adminSetVerjaardag,
    saveEetpoll: saveEetpoll,
    ipadCreateEetpoll: ipadCreateEetpoll,
    respondEetpoll: respondEetpoll,
    deleteEetpoll: deleteEetpoll,
    saveWoonkamerReservering: saveWoonkamerReservering,
    ipadCreateWoonkamerReservering: ipadCreateWoonkamerReservering,
    deleteWoonkamerReservering: deleteWoonkamerReservering,
    addBoodschap: addBoodschap,
    ipadAddBoodschap: ipadAddBoodschap,
    updateBoodschap: updateBoodschap,
    toggleBoodschapGekocht: toggleBoodschapGekocht,
    deleteBoodschap: deleteBoodschap,
    fetchMijnMeldingen: fetchMijnMeldingen,
    markMeldingGelezen: markMeldingGelezen,
    markAlleMeldingenGelezen: markAlleMeldingenGelezen,
    setAgendaVoorkeuren: setAgendaVoorkeuren,
    isMissingRpcError: isMissingRpcError,
    r06BakDeleteTijd: r06BakDeleteTijd,
    r06AdminGetDeletedBakTijden: r06AdminGetDeletedBakTijden,
    r06AdminRestoreBakTijd: r06AdminRestoreBakTijd,
    r06GetRuilAanpassingen: r06GetRuilAanpassingen,
    r06RequestRuilAanpassing: r06RequestRuilAanpassing,
    r06RespondRuilAanpassing: r06RespondRuilAanpassing,
    r06AdminUndoRuil: r06AdminUndoRuil,
    setKeepalive: setKeepalive
  };

  global.SD = SD;
})(window);
