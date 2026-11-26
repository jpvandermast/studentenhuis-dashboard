(function (global) {
  'use strict';

  var SD = global.SD || {};
  var client = null;
  var realtimeChannel = null;

  function getClient() {
    if (!client) {
      if (!global.supabase || !global.supabase.createClient) {
        throw new Error('Supabase-client niet geladen.');
      }
      client = global.supabase.createClient(
        SD.CONFIG.SUPABASE_URL,
        SD.CONFIG.SUPABASE_ANON_KEY,
        {
          auth: {
            persistSession: true,
            autoRefreshToken: true,
            detectSessionInUrl: false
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
      prijs_centen: product.prijs_centen,
      lage_voorraad_drempel: product.lage_voorraad_drempel,
      standaard_verpakking: product.standaard_verpakking,
      volgorde: product.volgorde,
      actief: product.actief,
      updated_at: new Date().toISOString()
    };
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
      .select('id, aantal, prijs_centen, bron, notitie, created_at, ongedaan_op, sd_huisgenoten(naam), sd_producten(naam)')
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
      .select('*')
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

  function adminTriggerMonthlyClose(action, year, month) {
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
          month: month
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
    adminTriggerMonthlyClose: adminTriggerMonthlyClose
  };

  global.SD = SD;
})(window);
