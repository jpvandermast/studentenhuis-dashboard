const { getEnv, supabaseFetch } = require('../_push-helper');

module.exports = async function handler(req, res) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({ error: 'Alleen POST toegestaan.' });
  }

  try {
    const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body || {});
    const huisgenootId = String(body.huisgenoot_id || '').trim();
    const password = String(body.password || '');

    if (!huisgenootId || !password) {
      return res.status(400).json({ error: 'Kies je naam en vul je wachtwoord in.' });
    }

    const { supabaseUrl, serviceKey } = getEnv();
    if (!serviceKey) {
      return res.status(500).json({ error: 'Server-configuratie incompleet (SUPABASE_SERVICE_ROLE_KEY).' });
    }

    const rows = await supabaseFetch(
      `/rest/v1/sd_huisgenoot_accounts?huisgenoot_id=eq.${encodeURIComponent(huisgenootId)}&select=huisgenoot_id,email,user_id`
    );

    const acc = Array.isArray(rows) && rows[0] ? rows[0] : null;
    if (!acc || !acc.email) {
      return res.status(400).json({ error: 'Voor deze huisgenoot is nog geen account aangemaakt.' });
    }

    const authResp = await fetch(`${supabaseUrl}/auth/v1/token?grant_type=password`, {
      method: 'POST',
      headers: {
        apikey: serviceKey,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        email: acc.email.trim().toLowerCase(),
        password
      })
    });

    const authData = await authResp.json().catch(() => ({}));
    if (!authResp.ok || !authData.access_token || !authData.refresh_token) {
      return res.status(401).json({ error: 'Onjuist wachtwoord. Probeer het opnieuw.' });
    }

    // Koppel user_id direct als die nog leeg stond
    if (authData.user && authData.user.id && acc.user_id !== authData.user.id) {
      await supabaseFetch(
        `/rest/v1/sd_huisgenoot_accounts?huisgenoot_id=eq.${encodeURIComponent(huisgenootId)}`,
        {
          method: 'PATCH',
          body: JSON.stringify({ user_id: authData.user.id, updated_at: new Date().toISOString() })
        }
      ).catch(() => {});
    }

    return res.status(200).json({
      ok: true,
      access_token: authData.access_token,
      refresh_token: authData.refresh_token,
      huisgenoot_id: huisgenootId
    });
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Inloggen mislukt.' });
  }
};
