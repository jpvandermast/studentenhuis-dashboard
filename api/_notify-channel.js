const nodemailer = require('nodemailer');
const { configureWebPush, supabaseFetch } = require('./_push-helper');
const r05Logica = require('../public/js/r05-logica');

function escapeHtml(str) {
  return String(str == null ? '' : str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

async function hasAgendaDedupLog(dedupKey) {
  if (!dedupKey) return false;
  try {
    const rows = await supabaseFetch(
      `/rest/v1/sd_agenda_melding_logs?dedup_key=eq.${encodeURIComponent(dedupKey)}&select=id&limit=1`
    );
    return Array.isArray(rows) && rows.length > 0;
  } catch (e) {
    return false;
  }
}

async function insertAgendaLog({ dedupKey, soort, activiteitId, prikkerId, eetpollId, huisgenootId, kanaal, titel, bericht, status, fout }) {
  try {
    const row = {
      dedup_key: dedupKey || null,
      soort,
      activiteit_id: activiteitId || null,
      prikker_id: prikkerId || null,
      huisgenoot_id: huisgenootId || null,
      kanaal: kanaal || 'none',
      titel,
      bericht,
      status,
      fout: fout || null
    };
    if (eetpollId) row.eetpoll_id = eetpollId;
    await supabaseFetch('/rest/v1/sd_agenda_melding_logs', {
      method: 'POST',
      headers: { Prefer: 'return=minimal' },
      body: JSON.stringify(row)
    });
  } catch (err) {
    // 409 conflict op dedup_key = al gelogd
    if (err.status !== 409) {
      console.error('Agenda log fout:', err.message);
    }
  }
}

async function sendFallbackEmail({ toEmail, titel, bericht }) {
  const gmailUser = process.env.GMAIL_USER || '';
  const gmailPass = process.env.GMAIL_APP_PASSWORD || '';
  if (!gmailUser || !gmailPass) {
    return { ok: false, status: 'skipped', error: 'GMAIL_USER of GMAIL_APP_PASSWORD niet ingesteld.' };
  }

  const transporter = nodemailer.createTransport({
    service: 'gmail',
    auth: {
      user: gmailUser,
      pass: gmailPass.replace(/\s+/g, '')
    }
  });

  const html = `
    <div style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Arial,sans-serif;max-width:520px;margin:0 auto;color:#111827;line-height:1.5;">
      <div style="background:#181512;color:#f5f0ea;padding:16px 20px;border-radius:10px 10px 0 0;border-bottom:4px solid #d96b27;">
        <h1 style="margin:0;font-size:18px;">Huize Simba</h1>
      </div>
      <div style="border:1px solid #e5e7eb;border-top:none;padding:18px 20px;border-radius:0 0 10px 10px;background:#ffffff;">
        <h2 style="margin:0 0 8px 0;font-size:16px;color:#b85317;">${escapeHtml(titel)}</h2>
        <p style="margin:0 0 14px 0;font-size:14px;">${escapeHtml(bericht)}</p>
        <p style="margin:0;font-size:13px;color:#6b7280;">Open de Huize Simba app om direct te reageren.</p>
      </div>
    </div>`;

  await transporter.sendMail({
    from: `Huize Simba <${gmailUser}>`,
    to: toEmail,
    subject: `Huize Simba – ${titel}`,
    text: `${titel}\n\n${bericht}\n\nOpen de Huize Simba app om direct te reageren.`,
    html
  });

  return { ok: true, status: 'sent', error: null };
}

/**
 * Eis D6 & D7:
 * - Nooit dubbel (dedupKey in sd_agenda_melding_logs)
 * - Niet naar inactieve huisgenoten
 * - Kanaal: eerst push; geen push-abonnement -> e-mail als adres bekend is; anders no_channel (alleen pop-up in app)
 */
async function sendAgendaNotification({
  huisgenootId,
  soort,
  activiteitId,
  prikkerId,
  eetpollId,
  dedupKey,
  titel,
  bericht,
  url,
  dryRun
}) {
  if (!huisgenootId) {
    return { status: 'skipped', kanaal: 'none' };
  }

  if (dedupKey && !dryRun) {
    const exists = await hasAgendaDedupLog(dedupKey);
    if (exists) {
      return { status: 'skipped_duplicate', kanaal: 'none' };
    }
  }

  // Controleer of huisgenoot actief is
  const hgRows = await supabaseFetch(
    `/rest/v1/sd_huisgenoten?id=eq.${encodeURIComponent(huisgenootId)}&select=id,naam,actief`
  );
  const hg = Array.isArray(hgRows) && hgRows[0] ? hgRows[0] : null;
  if (!hg || !hg.actief) {
    return { status: 'skipped_inactive', kanaal: 'none' };
  }

  const pushOptions = r05Logica.getPushOptionsForSoort(soort);

  if (dryRun) {
    return {
      status: 'dry_run',
      huisgenootId,
      naam: hg.naam,
      soort,
      dedupKey,
      titel,
      bericht,
      ttl: pushOptions.TTL,
      urgency: pushOptions.urgency
    };
  }

  // 1. Probeer push-abonnementen
  const subs = await supabaseFetch(
    `/rest/v1/sd_push_abonnementen?huisgenoot_id=eq.${encodeURIComponent(huisgenootId)}&select=*`
  );

  if (Array.isArray(subs) && subs.length > 0) {
    const webpush = await configureWebPush();
    if (webpush) {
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
            { endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } },
            payload,
            pushOptions
          );
          sentCount++;
        } catch (err) {
          lastErr = err.message || String(err);
          if (err.statusCode === 404 || err.statusCode === 410) {
            await supabaseFetch(`/rest/v1/sd_push_abonnementen?id=eq.${encodeURIComponent(sub.id)}`, {
              method: 'DELETE'
            }).catch(() => {});
          }
        }
      }
      if (sentCount > 0) {
        await insertAgendaLog({
          dedupKey, soort, activiteitId, prikkerId, eetpollId, huisgenootId,
          kanaal: 'push', titel, bericht, status: 'sent', fout: null
        });
        return { status: 'sent', kanaal: 'push', sent: sentCount };
      }
      // Push bestond maar mislukte op alle toestellen -> log en val eventueel terug op mail
      if (lastErr) {
        console.error('Push fallback naar e-mail:', lastErr);
      }
    }
  }

  // 2. Fallback: e-mail als huisgenoot een e-mailadres heeft
  const accRows = await supabaseFetch(
    `/rest/v1/sd_huisgenoot_accounts?huisgenoot_id=eq.${encodeURIComponent(huisgenootId)}&select=email`
  ).catch(() => []);
  const email = (Array.isArray(accRows) && accRows[0] && accRows[0].email)
    ? String(accRows[0].email).trim().toLowerCase()
    : '';

  if (email && email.includes('@')) {
    try {
      const mailRes = await sendFallbackEmail({ toEmail: email, titel, bericht });
      await insertAgendaLog({
        dedupKey, soort, activiteitId, prikkerId, eetpollId, huisgenootId,
        kanaal: 'email', titel, bericht, status: mailRes.status, fout: mailRes.error
      });
      return { status: mailRes.status, kanaal: 'email', error: mailRes.error };
    } catch (err) {
      await insertAgendaLog({
        dedupKey, soort, activiteitId, prikkerId, eetpollId, huisgenootId,
        kanaal: 'email', titel, bericht, status: 'failed', fout: err.message || String(err)
      });
      return { status: 'failed', kanaal: 'email', error: err.message || String(err) };
    }
  }

  // 3. Geen push en geen e-mail -> alleen pop-up in app (geen fout)
  await insertAgendaLog({
    dedupKey, soort, activiteitId, prikkerId, eetpollId, huisgenootId,
    kanaal: 'none', titel, bericht, status: 'no_channel', fout: 'Geen push-abonnement en geen e-mailadres.'
  });
  return { status: 'no_channel', kanaal: 'none' };
}

module.exports = {
  sendAgendaNotification,
  hasAgendaDedupLog,
  insertAgendaLog
};
