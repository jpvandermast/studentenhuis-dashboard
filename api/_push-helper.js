const r05Logica = require('../public/js/r05-logica');

// web-push 4.x is een ES-module. Met require() crasht de functie op Vercel al bij het laden
// (ERR_REQUIRE_ESM), waardoor ook routes die geen push gebruiken (zoals inloggen) HTTP 500 gaven.
// Daarom laden we web-push pas wanneer er echt een melding verstuurd wordt, met import().
let webpushPromise = null;
function loadWebPush() {
  if (!webpushPromise) {
    webpushPromise = import('web-push').catch((err) => {
      webpushPromise = null;
      throw err;
    });
  }
  return webpushPromise;
}

function getEnv() {
  return {
    supabaseUrl: (process.env.SUPABASE_URL || 'https://tzqeokyogankvajfehul.supabase.co').replace(/\/$/, ''),
    serviceKey: process.env.SUPABASE_SERVICE_ROLE_KEY || '',
    cronSecret: process.env.CRON_SECRET || '',
    vapidPublicKey: process.env.VAPID_PUBLIC_KEY || '',
    vapidPrivateKey: process.env.VAPID_PRIVATE_KEY || '',
    vapidSubject: process.env.VAPID_SUBJECT || 'mailto:huizesimba2@gmail.com'
  };
}

async function configureWebPush() {
  const { vapidPublicKey, vapidPrivateKey, vapidSubject } = getEnv();
  if (!vapidPublicKey || !vapidPrivateKey) {
    return null;
  }
  const webpush = await loadWebPush();
  webpush.setVapidDetails(vapidSubject, vapidPublicKey, vapidPrivateKey);
  return webpush;
}

async function supabaseFetch(path, options = {}) {
  const { supabaseUrl, serviceKey } = getEnv();
  if (!serviceKey) {
    throw new Error('SUPABASE_SERVICE_ROLE_KEY ontbreekt in Vercel Environment Variables.');
  }
  const resp = await fetch(`${supabaseUrl}${path}`, {
    ...options,
    headers: {
      apikey: serviceKey,
      Authorization: `Bearer ${serviceKey}`,
      'Content-Type': 'application/json',
      ...(options.headers || {})
    }
  });
  const text = await resp.text();
  let data = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch (e) {
    data = text;
  }
  if (!resp.ok) {
    const msg = (data && (data.message || data.error_description || data.error)) || `Supabase fout (HTTP ${resp.status})`;
    const err = new Error(msg);
    err.status = resp.status;
    err.code = data && data.code;
    throw err;
  }
  return data;
}

async function hasDedupLog(dedupKey) {
  if (!dedupKey) return false;
  const rows = await supabaseFetch(
    `/rest/v1/sd_melding_logs?dedup_key=eq.${encodeURIComponent(dedupKey)}&select=id&limit=1`
  );
  return Array.isArray(rows) && rows.length > 0;
}

async function insertLog({ dedupKey, soort, weekMaandag, huisgenootId, titel, bericht, status, fout }) {
  try {
    await supabaseFetch('/rest/v1/sd_melding_logs', {
      method: 'POST',
      headers: { Prefer: 'return=minimal' },
      body: JSON.stringify({
        dedup_key: dedupKey || null,
        soort,
        week_maandag: weekMaandag || null,
        huisgenoot_id: huisgenootId || null,
        titel,
        bericht,
        status,
        fout: fout || null
      })
    });
  } catch (err) {
    // 409 conflict op dedup_key betekent al gelogd
    if (err.status !== 409) {
      console.error('Log fout:', err.message);
    }
  }
}

async function removeSubscriptionById(id) {
  try {
    await supabaseFetch(`/rest/v1/sd_push_abonnementen?id=eq.${encodeURIComponent(id)}`, {
      method: 'DELETE'
    });
  } catch (e) {
    // Negeer opruimfout
  }
}

async function sendPushToHousemate({
  huisgenootId,
  endpointFilter,
  soort,
  weekMaandag,
  dedupKey,
  titel,
  bericht,
  url,
  dryRun
}) {
  const pushOptions = r05Logica.getPushOptionsForSoort(soort);

  if (dedupKey && !dryRun) {
    const exists = await hasDedupLog(dedupKey);
    if (exists) {
      return { status: 'skipped_duplicate', sent: 0 };
    }
  }

  if (dryRun) {
    return {
      status: 'dry_run',
      huisgenootId,
      soort,
      dedupKey,
      titel,
      bericht,
      ttl: pushOptions.TTL,
      urgency: pushOptions.urgency
    };
  }

  const webpush = await configureWebPush();
  if (!webpush) {
    await insertLog({
      dedupKey,
      soort,
      weekMaandag,
      huisgenootId,
      titel,
      bericht,
      status: 'skipped',
      fout: 'VAPID-sleutels niet ingesteld in Vercel.'
    });
    return { status: 'skipped_no_vapid', sent: 0 };
  }

  let query = `/rest/v1/sd_push_abonnementen?huisgenoot_id=eq.${encodeURIComponent(huisgenootId)}&select=*`;
  if (endpointFilter) {
    query += `&endpoint=eq.${encodeURIComponent(endpointFilter)}`;
  }

  const subs = await supabaseFetch(query);
  if (!Array.isArray(subs) || subs.length === 0) {
    await insertLog({
      dedupKey,
      soort,
      weekMaandag,
      huisgenootId,
      titel,
      bericht,
      status: 'no_subscription',
      fout: 'Geen aangemeld toestel.'
    });
    return { status: 'no_subscription', sent: 0 };
  }

  const payload = JSON.stringify({
    title: titel,
    body: bericht,
    tag: dedupKey || soort,
    url: url || '/'
  });

  let sentCount = 0;
  let lastErr = null;

  for (const sub of subs) {
    try {
      await webpush.sendNotification(
        {
          endpoint: sub.endpoint,
          keys: { p256dh: sub.p256dh, auth: sub.auth }
        },
        payload,
        pushOptions
      );
      sentCount++;
    } catch (err) {
      lastErr = err.message || String(err);
      // 404 of 410 betekent verlopen/ingetrokken abonnement: direct opruimen
      if (err.statusCode === 404 || err.statusCode === 410) {
        await removeSubscriptionById(sub.id);
      }
    }
  }

  const finalStatus = sentCount > 0 ? 'sent' : 'failed';
  await insertLog({
    dedupKey,
    soort,
    weekMaandag,
    huisgenootId,
    titel,
    bericht,
    status: finalStatus,
    fout: sentCount > 0 ? null : lastErr
  });

  return { status: finalStatus, sent: sentCount, error: lastErr };
}

module.exports = {
  getEnv,
  configureWebPush,
  loadWebPush,
  supabaseFetch,
  sendPushToHousemate
};
