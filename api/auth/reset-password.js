const { getEnv, supabaseFetch } = require('../_push-helper');

function isSafeRedirectUrl(url) {
  if (!url || typeof url !== 'string') return false;
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch (e) {
    return false;
  }
}

module.exports = async function handler(req, res) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({ error: 'Alleen POST toegestaan.' });
  }

  try {
    const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body || {});
    const huisgenootId = String(body.huisgenoot_id || '').trim();
    const redirectTo = String(body.redirect_to || '').trim();

    if (!huisgenootId) {
      return res.status(400).json({ error: 'Kies eerst je naam.' });
    }
    if (!isSafeRedirectUrl(redirectTo)) {
      return res.status(400).json({ error: 'Ongeldige redirect-URL.' });
    }

    const { supabaseUrl, serviceKey } = getEnv();
    if (!serviceKey) {
      return res.status(500).json({ error: 'Server-configuratie incompleet (SUPABASE_SERVICE_ROLE_KEY).' });
    }

    const rows = await supabaseFetch(
      `/rest/v1/sd_huisgenoot_accounts?huisgenoot_id=eq.${encodeURIComponent(huisgenootId)}&select=huisgenoot_id,email`
    );

    const acc = Array.isArray(rows) && rows[0] ? rows[0] : null;
    if (!acc || !acc.email || !String(acc.email).trim()) {
      return res.status(400).json({ error: 'Voor deze huisgenoot is geen e-mailadres bekend. Vraag de admin om je wachtwoord terug te zetten.' });
    }

    const email = String(acc.email).trim().toLowerCase();
    const recoverResp = await fetch(
      `${supabaseUrl}/auth/v1/recover?redirect_to=${encodeURIComponent(redirectTo)}`,
      {
        method: 'POST',
        headers: {
          apikey: serviceKey,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          email,
          redirect_to: redirectTo
        })
      }
    );

    if (!recoverResp.ok) {
      const errData = await recoverResp.json().catch(() => ({}));
      const msg = (errData && (errData.msg || errData.message || errData.error_description)) ||
        `Herstelmail versturen mislukt (HTTP ${recoverResp.status}).`;
      return res.status(400).json({ error: msg });
    }

    // Nooit het e-mailadres teruggeven aan de browser
    return res.status(200).json({
      ok: true,
      message: 'Er is een herstellink verstuurd naar het gekoppelde e-mailadres. Controleer ook je spam.'
    });
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Herstelmail versturen mislukt.' });
  }
};
