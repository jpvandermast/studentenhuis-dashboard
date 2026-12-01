const { getEnv, supabaseFetch } = require('../_push-helper');

async function verifyAdminFromJwt(token) {
  const { supabaseUrl, serviceKey } = getEnv();
  if (!token || !serviceKey) return null;

  const userResp = await fetch(`${supabaseUrl}/auth/v1/user`, {
    headers: {
      apikey: serviceKey,
      Authorization: `Bearer ${token}`
    }
  });
  if (!userResp.ok) return null;
  const user = await userResp.json();
  if (!user || !user.id) return null;

  const admins = await supabaseFetch(
    `/rest/v1/sd_admins?user_id=eq.${encodeURIComponent(user.id)}&select=user_id,email`
  );
  if (!Array.isArray(admins) || admins.length === 0) return null;
  return user;
}

module.exports = async function handler(req, res) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({ error: 'Alleen POST toegestaan.' });
  }

  try {
    const authHeader = req.headers.authorization || '';
    const bearer = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
    const adminUser = await verifyAdminFromJwt(bearer);
    if (!adminUser) {
      return res.status(403).json({ error: 'Alleen de admin mag wachtwoorden terugzetten.' });
    }

    const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body || {});
    const huisgenootId = String(body.huisgenoot_id || '').trim();
    const password = String(body.password || 'huizesimba');

    if (!huisgenootId) {
      return res.status(400).json({ error: 'huisgenoot_id is verplicht.' });
    }
    if (password.length < 6) {
      return res.status(400).json({ error: 'Wachtwoord moet minimaal 6 tekens zijn.' });
    }

    const { supabaseUrl, serviceKey } = getEnv();

    const rows = await supabaseFetch(
      `/rest/v1/sd_huisgenoot_accounts?huisgenoot_id=eq.${encodeURIComponent(huisgenootId)}&select=huisgenoot_id,email,user_id`
    );
    const acc = Array.isArray(rows) && rows[0] ? rows[0] : null;
    if (!acc || (!acc.user_id && !acc.email)) {
      return res.status(404).json({ error: 'Deze huisgenoot heeft nog geen account.' });
    }

    let userId = acc.user_id || null;
    if (!userId && acc.email) {
      const listResp = await fetch(`${supabaseUrl}/auth/v1/admin/users?page=1&per_page=200`, {
        headers: {
          apikey: serviceKey,
          Authorization: `Bearer ${serviceKey}`
        }
      });
      const listData = await listResp.json().catch(() => ({}));
      const users = (listData && Array.isArray(listData.users)) ? listData.users : [];
      const found = users.find((u) => String(u.email || '').toLowerCase() === String(acc.email).trim().toLowerCase());
      if (found && found.id) {
        userId = found.id;
      }
    }

    if (!userId) {
      return res.status(404).json({ error: 'Geen gekoppeld Auth-account gevonden. Maak eerst een account aan.' });
    }

    const updateResp = await fetch(`${supabaseUrl}/auth/v1/admin/users/${encodeURIComponent(userId)}`, {
      method: 'PUT',
      headers: {
        apikey: serviceKey,
        Authorization: `Bearer ${serviceKey}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({ password })
    });

    const updateData = await updateResp.json().catch(() => ({}));
    if (!updateResp.ok) {
      const msg = (updateData && (updateData.msg || updateData.message || updateData.error_description)) ||
        `Wachtwoord terugzetten mislukt (HTTP ${updateResp.status}).`;
      return res.status(400).json({ error: msg });
    }

    // Zorg dat user_id ook in sd_huisgenoot_accounts staat
    if (!acc.user_id) {
      await supabaseFetch(
        `/rest/v1/sd_huisgenoot_accounts?huisgenoot_id=eq.${encodeURIComponent(huisgenootId)}`,
        {
          method: 'PATCH',
          body: JSON.stringify({ user_id: userId, updated_at: new Date().toISOString() })
        }
      ).catch(() => {});
    }

    return res.status(200).json({
      ok: true,
      huisgenoot_id: huisgenootId,
      message: 'Wachtwoord teruggezet naar het standaardwachtwoord (huizesimba).'
    });
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Wachtwoord terugzetten mislukt.' });
  }
};
