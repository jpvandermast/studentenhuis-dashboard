(function (global) {
  'use strict';

  var SD = global.SD || {};
  var STATE_KEY = 'sd_simba_state_v1';
  var QUEUE_KEY = 'sd_simba_queue_v1';

  var cachedServerState = null;
  var pendingQueue = [];
  var inFlightQueue = [];
  var isSyncing = false;
  var serverTimeOffsetMs = 0;

  function loadFromStorage() {
    try {
      var rawState = localStorage.getItem(STATE_KEY);
      if (rawState) {
        cachedServerState = JSON.parse(rawState);
      }
    } catch (e) {
      cachedServerState = null;
    }
    try {
      var rawQueue = localStorage.getItem(QUEUE_KEY);
      if (rawQueue) {
        var parsed = JSON.parse(rawQueue);
        if (Array.isArray(parsed)) {
          pendingQueue = parsed;
        }
      }
    } catch (e) {
      pendingQueue = [];
    }
  }

  function saveStateToStorage() {
    try {
      if (cachedServerState) {
        localStorage.setItem(STATE_KEY, JSON.stringify(cachedServerState));
      }
    } catch (e) {
      // Storage kan vol of geblokkeerd zijn in privémodus
    }
  }

  function saveQueueToStorage() {
    try {
      localStorage.setItem(QUEUE_KEY, JSON.stringify(pendingQueue));
    } catch (e) {
      // Storage fout negeren
    }
  }

  function setServerState(state) {
    cachedServerState = state;
    if (state && state.server_now) {
      var srv = new Date(state.server_now).getTime();
      if (!isNaN(srv)) {
        serverTimeOffsetMs = srv - Date.now();
      }
    }
    saveStateToStorage();
  }

  function getServerState() {
    return cachedServerState;
  }

  function getEstimatedServerNowMs() {
    return Date.now() + serverTimeOffsetMs;
  }

  function getPendingQueue() {
    return pendingQueue.slice();
  }

  function getPendingTurfCount() {
    var count = 0;
    for (var i = 0; i < pendingQueue.length; i++) {
      if (pendingQueue[i].type === 'turf' || pendingQueue[i].type === 'activiteit_turf') count++;
    }
    return count;
  }

  function getPendingTotalCount() {
    return pendingQueue.length;
  }

  function addInFlight(item) {
    inFlightQueue.push(item);
  }

  function removeInFlight(clientId) {
    inFlightQueue = inFlightQueue.filter(function (it) {
      return it.client_id !== clientId;
    });
  }

  function enqueuePending(item) {
    for (var i = 0; i < pendingQueue.length; i++) {
      if (pendingQueue[i].client_id === item.client_id) {
        return;
      }
    }
    pendingQueue.push(item);
    saveQueueToStorage();
  }

  function removePendingByClientId(clientId) {
    var before = pendingQueue.length;
    pendingQueue = pendingQueue.filter(function (it) {
      return it.client_id !== clientId;
    });
    if (pendingQueue.length !== before) {
      saveQueueToStorage();
      return true;
    }
    return false;
  }

  // Haalt de meest recente lokale (nog niet verzonden) turf op als die nog binnen 10 minuten is
  function getLatestPendingTurf() {
    var nowMs = Date.now();
    for (var i = pendingQueue.length - 1; i >= 0; i--) {
      var item = pendingQueue[i];
      if (item.type === 'turf' || item.type === 'activiteit_turf') {
        var ageSec = Math.floor((nowMs - new Date(item.created_at).getTime()) / 1000);
        if (ageSec <= SD.CONFIG.UNDO_WINDOW_SECONDS) {
          return item;
        }
        return null;
      }
    }
    return null;
  }

  function deepClone(obj) {
    return JSON.parse(JSON.stringify(obj));
  }

  // Berekent de actuele weergavestand: laatste serverstand + wachtrij + lopende verzoeken
  function getEffectiveState() {
    if (!cachedServerState) return null;

    var state = deepClone(cachedServerState);
    var combined = pendingQueue.concat(inFlightQueue);
    var currentMonthKey = SD.utils.getAmsterdamParts().monthKey;

    // Als de maand intussen lokaal is versprongen maar we offline zijn, start visueel op 0
    if (state.huidige_maand && state.huidige_maand.maand_sleutel !== currentMonthKey) {
      var parts = SD.utils.getAmsterdamParts();
      state.huidige_maand = {
        jaar: parts.year,
        maand: parts.month,
        maand_sleutel: parts.monthKey,
        maand_naam: parts.monthName
      };
      state.tellingen = [];
      state.maandtotaal = { totaal_aantal: 0, totaal_centen: 0 };
    }

    var tellingenMap = {};
    var i;
    for (i = 0; i < (state.tellingen || []).length; i++) {
      tellingenMap[state.tellingen[i].huisgenoot_id] = state.tellingen[i];
    }

    var productenMap = {};
    for (i = 0; i < (state.producten || []).length; i++) {
      productenMap[state.producten[i].id] = state.producten[i];
    }

    var latestLocalTurf = null;

    var voorraadActief = !!(state.voorraad_bijhouden === true);

    for (i = 0; i < combined.length; i++) {
      var act = combined[i];
      if (act.type === 'turf') {
        var prod = productenMap[act.product_id];
        if (voorraadActief && prod && prod.voorraad > 0) {
          prod.voorraad = Math.max(0, prod.voorraad - 1);
        }

        // Alleen optellen in lopende maand als deze turf in de lopende maand valt
        var actMonthKey = SD.utils.getAmsterdamParts(new Date(act.created_at)).monthKey;
        if (!state.huidige_maand || actMonthKey === state.huidige_maand.maand_sleutel) {
          var row = tellingenMap[act.huisgenoot_id];
          if (!row) {
            row = {
              huisgenoot_id: act.huisgenoot_id,
              totaal_aantal: 0,
              totaal_centen: 0,
              per_product: []
            };
            tellingenMap[act.huisgenoot_id] = row;
            state.tellingen.push(row);
          }
          row.totaal_aantal += 1;
          row.totaal_centen += act.prijs_centen;

          var foundProd = null;
          for (var j = 0; j < row.per_product.length; j++) {
            if (row.per_product[j].product_id === act.product_id) {
              foundProd = row.per_product[j];
              break;
            }
          }
          if (foundProd) {
            foundProd.aantal += 1;
            foundProd.totaal_centen += act.prijs_centen;
          } else {
            row.per_product.push({
              product_id: act.product_id,
              product_naam: act.product_naam,
              aantal: 1,
              totaal_centen: act.prijs_centen
            });
          }

          state.maandtotaal.totaal_aantal += 1;
          state.maandtotaal.totaal_centen += act.prijs_centen;
        }

        latestLocalTurf = act;
      } else if (act.type === 'activiteit_turf') {
        var aProd = productenMap[act.product_id];
        var qty = Number(act.aantal) || 1;
        if (voorraadActief && aProd && aProd.voorraad > 0) {
          aProd.voorraad = Math.max(0, aProd.voorraad - qty);
        }
        var aMonthKey = SD.utils.getAmsterdamParts(new Date(act.created_at)).monthKey;
        if (!state.huidige_maand || aMonthKey === state.huidige_maand.maand_sleutel) {
          state.maandtotaal.totaal_aantal += qty;
          state.maandtotaal.totaal_centen += qty * act.prijs_centen;
          if (!state.activiteit_totaal) state.activiteit_totaal = { totaal_aantal: 0, totaal_centen: 0 };
          state.activiteit_totaal.totaal_aantal += qty;
          state.activiteit_totaal.totaal_centen += qty * act.prijs_centen;
        }
        latestLocalTurf = act;
      } else if (act.type === 'voorraad') {
        var vProd = productenMap[act.product_id];
        if (vProd) {
          vProd.voorraad = (vProd.voorraad || 0) + act.aantal;
        }
      }
    }

    // Bereken actuele laatste_turf (lokaal heeft voorrang als recenter)
    var nowServerMs = getEstimatedServerNowMs();
    if (latestLocalTurf) {
      var localAgeSec = Math.floor((Date.now() - new Date(latestLocalTurf.created_at).getTime()) / 1000);
      var localRem = SD.CONFIG.UNDO_WINDOW_SECONDS - localAgeSec;
      if (localRem > 0) {
        state.laatste_turf = {
          id: null,
          client_id: latestLocalTurf.client_id,
          is_local: true,
          huisgenoot_id: latestLocalTurf.huisgenoot_id || null,
          activiteit_id: latestLocalTurf.activiteit_id || null,
          huisgenoot_naam: latestLocalTurf.type === 'activiteit_turf'
            ? ('Huisactiviteit: ' + (latestLocalTurf.activiteit_titel || ''))
            : latestLocalTurf.huisgenoot_naam,
          aantal: latestLocalTurf.aantal || 1,
          product_id: latestLocalTurf.product_id,
          product_naam: latestLocalTurf.product_naam,
          prijs_centen: latestLocalTurf.prijs_centen,
          created_at: latestLocalTurf.created_at,
          seconden_over: localRem
        };
      }
    } else if (state.laatste_turf && state.laatste_turf.created_at) {
      var srvCreatedMs = new Date(state.laatste_turf.created_at).getTime();
      var srvRem = Math.floor((srvCreatedMs + SD.CONFIG.UNDO_WINDOW_SECONDS * 1000 - nowServerMs) / 1000);
      if (srvRem <= 0) {
        state.laatste_turf = null;
      } else {
        state.laatste_turf.seconden_over = srvRem;
        state.laatste_turf.is_local = false;
      }
    }

    return state;
  }

  function isCurrentlySyncing() {
    return isSyncing;
  }

  function setSyncing(val) {
    isSyncing = !!val;
  }

  loadFromStorage();

  SD.offline = {
    setServerState: setServerState,
    getServerState: getServerState,
    getEffectiveState: getEffectiveState,
    getPendingQueue: getPendingQueue,
    getPendingTurfCount: getPendingTurfCount,
    getPendingTotalCount: getPendingTotalCount,
    addInFlight: addInFlight,
    removeInFlight: removeInFlight,
    enqueuePending: enqueuePending,
    removePendingByClientId: removePendingByClientId,
    getLatestPendingTurf: getLatestPendingTurf,
    isCurrentlySyncing: isCurrentlySyncing,
    setSyncing: setSyncing
  };

  global.SD = SD;
})(window);
