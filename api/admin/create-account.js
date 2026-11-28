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
      return res.status(403).json({ error: 'Alleen de admin mag accounts aanmaken.' });
    }

    const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body || {});
    const huisgenootId = String(body.huisgenoot_id || '').trim();
    const email = String(body.email || '').trim().toLowerCase();
    const password = String(body.password || 'huizesimba');

    if (!huisgenootId || !email || email.indexOf('@') === -1) {
      return res.status(400).json({ error: 'Vul eerst een geldig e-mailadres in.' });
    }

    const { supabaseUrl, serviceKey } = getEnv();

    // Probeer nieuwe Supabase Auth gebruiker aan te maken (zonder verificatiemail te sturen)
    let userId = null;
    let alreadyExisted = false;

    const createResp = await fetch(`${supabaseUrl}/auth/v1/admin/users`, {
      method: 'POST',
      headers: {
        apikey: serviceKey,
        Authorization: `Bearer ${serviceKey}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        email,
        password,
        email_confirm: true
      })
    });

    const createData = await createResp.json().catch(() => ({}));
    if (createResp.ok && createData && createData.id) {
      userId = createData.id;
    } else {
      // Bestaat al in Supabase Auth? Zoek het bestaande account op en koppel het netjes
      const listResp = await fetch(`${supabaseUrl}/auth/v1/admin/users?page=1&per_page=200`, {
        headers: {
          apikey: serviceKey,
          Authorization: `Bearer ${serviceKey}`
        }
      });
      const listData = await listResp.json().catch(() => ({}));
      const users = (listData && Array.isArray(listData.users)) ? listData.users : [];
      const found = users.find((u) => String(u.email || '').toLowerCase() === email);
      if (found && found.id) {
        userId = found.id;
        alreadyExisted = true;
      } else {
        const errMsg = (createData && (createData.msg || createData.message || createData.error_description)) ||
          `Account aanmaken mislukt (HTTP ${createResp.status}).`;
        return res.status(400).json({ error: errMsg });
      }
    }

    // Sla e-mail + user_id op in sd_huisgenoot_accounts
    await supabaseFetch('/rest/v1/sd_huisgenoot_accounts?on_conflict=huisgenoot_id', {
      method: 'POST',
      headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
      body: JSON.stringify({
        huisgenoot_id: huisgenootId,
        email,
        user_id: userId,
        updated_at: new Date().toISOString()
      })
    });

    return res.status(200).json({
      ok: true,
      user_id: userId,
      email,
      already_existed: alreadyExisted,
      message: alreadyExisted
        ? `Bestaand account (${email}) gekoppeld aan huisgenoot.`
        : `Account aangemaakt voor ${email} met wachtwoord huizesimba.`
    });
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Account aanmaken mislukt.' });
  }
};
