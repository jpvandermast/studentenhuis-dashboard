const nodemailer = require('nodemailer');

const DUTCH_MONTHS = [
  'januari', 'februari', 'maart', 'april', 'mei', 'juni',
  'juli', 'augustus', 'september', 'oktober', 'november', 'december'
];

function pad2(n) {
  return String(n).padStart(2, '0');
}

function formatEuro(centen) {
  const val = Math.round(Number(centen) || 0);
  const sign = val < 0 ? '-' : '';
  const abs = Math.abs(val);
  return `${sign}\u20AC ${Math.floor(abs / 100)},${pad2(abs % 100)}`;
}

function escapeHtml(str) {
  return String(str == null ? '' : str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function getPreviousAmsterdamMonth(nowDate = new Date()) {
  const fmt = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Europe/Amsterdam',
    year: 'numeric',
    month: '2-digit'
  });
  const parts = fmt.formatToParts(nowDate);
  const year = parseInt(parts.find((p) => p.type === 'year').value, 10);
  const month = parseInt(parts.find((p) => p.type === 'month').value, 10);
  if (month === 1) {
    return { year: year - 1, month: 12 };
  }
  return { year, month: month - 1 };
}

function getEnvConfig() {
  const supabaseUrl = (process.env.SUPABASE_URL || 'https://tzqeokyogankvajfehul.supabase.co').replace(/\/$/, '');
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY || '';
  const cronSecret = process.env.CRON_SECRET || '';
  const mailTo = process.env.MAIL_TO || '';
  return { supabaseUrl, serviceKey, cronSecret, mailTo };
}

async function supabaseFetch(path, options = {}) {
  const { supabaseUrl, serviceKey } = getEnvConfig();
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
    throw new Error(msg);
  }
  return data;
}

async function verifyAdminFromJwt(token) {
  const { supabaseUrl, serviceKey } = getEnvConfig();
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
  if (!Array.isArray(admins) || admins.length === 0) {
    return null;
  }
  return user;
}

async function loadExistingOverzicht(maandSleutel) {
  const rows = await supabaseFetch(
    `/rest/v1/sd_maandoverzichten?maand_sleutel=eq.${encodeURIComponent(maandSleutel)}&select=*`
  );
  if (!Array.isArray(rows) || rows.length === 0) {
    return null;
  }
  const overzicht = rows[0];
  const regels = await supabaseFetch(
    `/rest/v1/sd_maandoverzicht_regels?maandoverzicht_id=eq.${encodeURIComponent(overzicht.id)}&select=*&order=huisgenoot_naam.asc`
  );
  // Sorteer op volgorde van huisgenoten indien beschikbaar
  const huisgenoten = await supabaseFetch(`/rest/v1/sd_huisgenoten?select=id,volgorde`);
  const orderMap = {};
  (huisgenoten || []).forEach((h) => {
    orderMap[h.id] = h.volgorde;
  });
  (regels || []).sort((a, b) => {
    const oa = orderMap[a.huisgenoot_id] != null ? orderMap[a.huisgenoot_id] : 999;
    const ob = orderMap[b.huisgenoot_id] != null ? orderMap[b.huisgenoot_id] : 999;
    if (oa !== ob) return oa - ob;
    return String(a.huisgenoot_naam).localeCompare(String(b.huisgenoot_naam), 'nl');
  });
  return { overzicht, regels: regels || [] };
}

function buildEmailContent(overzicht, regels) {
  const maandNaam = DUTCH_MONTHS[(overzicht.maand || 1) - 1] || String(overzicht.maand);
  const titleMonth = `${maandNaam} ${overzicht.jaar}`;
  const subject = `Huize Simba \u2013 Maandafrekening ${titleMonth} (${formatEuro(overzicht.totaal_centen)})`;

  const plainText = [
    `Hoi Lars,`,
    ``,
    `Hier is de automatische maandafrekening van Huize Simba voor ${titleMonth}.`,
    ``,
    `============================================================`,
    `1. OVERZICHT VOOR WIE BETAALT WAT`,
    `============================================================`,
    ``,
    overzicht.wbw_tekst || '',
    ``,
    `============================================================`,
    `2. KANT-EN-KLAAR BERICHT VOOR DE GROEPSAPP`,
    `============================================================`,
    `--- Kopieer vanaf hier ---`,
    overzicht.groepsapp_tekst || '',
    `--- Tot hier ---`,
    ``,
    `Groetjes,`,
    `Huize Simba Dashboard`
  ].join('\n');

  const rowsHtml = (regels || [])
    .map((r) => {
      const parts = [];
      if (Array.isArray(r.per_product) && r.per_product.length > 0) {
        parts.push(r.per_product.map((p) => `${p.aantal}x ${escapeHtml(p.product_naam)}`).join(', '));
      }
      if (Array.isArray(r.activiteiten_detail) && r.activiteiten_detail.length > 0) {
        const actStr = r.activiteiten_detail
          .map((a) => `${escapeHtml(a.titel)}: ${a.totaal_aantal} biertjes gedeeld (deel ${escapeHtml(formatEuro(a.mijn_centen))})`)
          .join('; ');
        parts.push(`<span style="color:#b85317;">Huisactiviteiten: ${actStr}</span>`);
      }
      const prodList = parts.length > 0 ? parts.join('<br>') : 'Niets geturfd';
      return `
        <tr>
          <td style="padding:8px 10px;border-bottom:1px solid #e5e7eb;font-weight:600;">${escapeHtml(r.huisgenoot_naam)}</td>
          <td style="padding:8px 10px;border-bottom:1px solid #e5e7eb;color:#4b5563;">${prodList}</td>
          <td style="padding:8px 10px;border-bottom:1px solid #e5e7eb;text-align:right;">${r.totaal_aantal}</td>
          <td style="padding:8px 10px;border-bottom:1px solid #e5e7eb;text-align:right;font-weight:700;">${escapeHtml(formatEuro(r.totaal_centen))}</td>
        </tr>`;
    })
    .join('');

  const html = `
    <div style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Arial,sans-serif;max-width:640px;margin:0 auto;color:#111827;line-height:1.5;">
      <div style="background:#171411;color:#fafaf9;padding:18px 22px;border-radius:10px 10px 0 0;border-bottom:4px solid #f97316;">
        <h1 style="margin:0;font-size:20px;">Huize Simba &ndash; Maandafrekening ${escapeHtml(titleMonth)}</h1>
        <p style="margin:4px 0 0 0;font-size:14px;color:#fb923c;">Totaal: ${escapeHtml(formatEuro(overzicht.totaal_centen))} (${overzicht.totaal_aantal} producten)</p>
      </div>
      <div style="border:1px solid #e5e7eb;border-top:none;padding:20px 22px;border-radius:0 0 10px 10px;background:#ffffff;">
        <p style="margin-top:0;">Hoi Lars,<br>Hieronder staat het overzicht van <strong>${escapeHtml(titleMonth)}</strong> om direct in Wie Betaalt Wat in te vullen, gevolgd door het kant-en-klare bericht voor de groepsapp.</p>

        <h2 style="font-size:16px;margin:22px 0 10px 0;color:#c2410c;">1. Overzicht voor Wie Betaalt Wat</h2>
        <table style="width:100%;border-collapse:collapse;font-size:14px;">
          <thead>
            <tr style="background:#fff7ed;">
              <th style="padding:8px 10px;text-align:left;border-bottom:2px solid #fdba74;">Huisgenoot</th>
              <th style="padding:8px 10px;text-align:left;border-bottom:2px solid #fdba74;">Producten</th>
              <th style="padding:8px 10px;text-align:right;border-bottom:2px solid #fdba74;">Stuks</th>
              <th style="padding:8px 10px;text-align:right;border-bottom:2px solid #fdba74;">Bedrag</th>
            </tr>
          </thead>
          <tbody>
            ${rowsHtml}
          </tbody>
          <tfoot>
            <tr style="background:#fff7ed;font-weight:800;">
              <td style="padding:10px;">Totaal</td>
              <td style="padding:10px;"></td>
              <td style="padding:10px;text-align:right;">${overzicht.totaal_aantal}</td>
              <td style="padding:10px;text-align:right;color:#c2410c;">${escapeHtml(formatEuro(overzicht.totaal_centen))}</td>
            </tr>
          </tfoot>
        </table>

        <h2 style="font-size:16px;margin:24px 0 10px 0;color:#c2410c;">2. Kant-en-klaar bericht voor de groepsapp</h2>
        <pre style="background:#f9fafb;border:1px solid #e5e7eb;border-radius:8px;padding:14px;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Arial,sans-serif;font-size:14px;white-space:pre-wrap;margin:0;">${escapeHtml(overzicht.groepsapp_tekst || '')}</pre>
      </div>
    </div>`;

  return { subject, plainText, html };
}

function buildPersonalEmailContent(overzicht, regel, ytd) {
  const maandNaam = DUTCH_MONTHS[(overzicht.maand || 1) - 1] || String(overzicht.maand);
  const titleMonth = `${maandNaam} ${overzicht.jaar}`;
  const naam = regel.huisgenoot_naam || 'Huisgenoot';
  const subject = `Huize Simba \u2013 Jouw overzicht ${titleMonth} (${formatEuro(regel.totaal_centen)})`;

  const perProduct = Array.isArray(regel.per_product) ? regel.per_product : [];
  const actDetail = Array.isArray(regel.activiteiten_detail) ? regel.activiteiten_detail : [];
  const prodTextLines = perProduct.length > 0
    ? perProduct.map((p) => `- ${p.aantal}x ${p.product_naam}: ${formatEuro(p.totaal_centen)}`)
    : (actDetail.length > 0 ? [] : ['- Niets geturfd deze maand']);
  const actTextLines = actDetail.length > 0
    ? ['', 'Huisactiviteiten (gedeelde biertjes):', ...actDetail.map((a) => `- ${a.titel}${a.datum ? ' (' + a.datum + ')' : ''}: ${a.totaal_aantal} biertjes gedeeld, jouw deel ${formatEuro(a.mijn_centen)}`)]
    : [];

  const ytdAantal = (ytd && ytd.totaal_aantal) || regel.totaal_aantal || 0;
  const ytdCenten = (ytd && ytd.totaal_centen) || regel.totaal_centen || 0;

  const plainText = [
    `Hoi ${naam},`,
    ``,
    `Hier is jouw persoonlijke drankoverzicht van Huize Simba over ${titleMonth}:`,
    ``,
    ...prodTextLines,
    ...actTextLines,
    ``,
    `Maandtotaal ${titleMonth}: ${regel.totaal_aantal || 0} eigen stuks (${formatEuro(regel.totaal_centen || 0)})`,
    `Jaartotaal ${overzicht.jaar} t/m ${maandNaam}: ${ytdAantal} stuks (${formatEuro(ytdCenten)})`,
    ``,
    `De betaling loopt zoals altijd via Wie Betaalt Wat.`,
    ``,
    `Groetjes,`,
    `Huize Simba`
  ].join('\n');

  const prodRowsHtml = (perProduct.length > 0 || actDetail.length > 0)
    ? [
        ...perProduct.map((p) => `
          <tr>
            <td style="padding:8px 10px;border-bottom:1px solid #e5e7eb;">${escapeHtml(p.product_naam)}</td>
            <td style="padding:8px 10px;border-bottom:1px solid #e5e7eb;text-align:right;">${p.aantal}</td>
            <td style="padding:8px 10px;border-bottom:1px solid #e5e7eb;text-align:right;font-weight:700;">${escapeHtml(formatEuro(p.totaal_centen))}</td>
          </tr>`),
        ...actDetail.map((a) => `
          <tr style="background:#fffaf5;">
            <td style="padding:8px 10px;border-bottom:1px solid #e5e7eb;"><strong>${escapeHtml(a.titel)}</strong><br><span style="font-size:12px;color:#6b7280;">${a.totaal_aantal} biertjes gedeeld over ${a.deelnemers_aantal || '?'} deelnemers</span></td>
            <td style="padding:8px 10px;border-bottom:1px solid #e5e7eb;text-align:right;color:#6b7280;">gedeeld</td>
            <td style="padding:8px 10px;border-bottom:1px solid #e5e7eb;text-align:right;font-weight:700;color:#b85317;">${escapeHtml(formatEuro(a.mijn_centen))}</td>
          </tr>`)
      ].join('')
    : `<tr><td colspan="3" style="padding:10px;color:#6b7280;">Niets geturfd in ${escapeHtml(titleMonth)}.</td></tr>`;

  const html = `
    <div style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Arial,sans-serif;max-width:560px;margin:0 auto;color:#111827;line-height:1.5;">
      <div style="background:#181512;color:#f5f0ea;padding:18px 22px;border-radius:10px 10px 0 0;border-bottom:4px solid #d96b27;">
        <h1 style="margin:0;font-size:19px;">Huize Simba &ndash; Jouw overzicht ${escapeHtml(titleMonth)}</h1>
        <p style="margin:4px 0 0 0;font-size:14px;color:#e67e3b;">${escapeHtml(naam)}: ${escapeHtml(formatEuro(regel.totaal_centen || 0))} (${regel.totaal_aantal || 0} stuks)</p>
      </div>
      <div style="border:1px solid #e5e7eb;border-top:none;padding:20px 22px;border-radius:0 0 10px 10px;background:#ffffff;">
        <p style="margin-top:0;">Hoi ${escapeHtml(naam)},<br>Hier is jouw persoonlijke overzicht van wat je in <strong>${escapeHtml(titleMonth)}</strong> hebt geturfd.</p>
        <table style="width:100%;border-collapse:collapse;font-size:14px;margin-bottom:16px;">
          <thead>
            <tr style="background:#faf6f1;">
              <th style="padding:8px 10px;text-align:left;border-bottom:2px solid #d96b27;">Product</th>
              <th style="padding:8px 10px;text-align:right;border-bottom:2px solid #d96b27;">Aantal</th>
              <th style="padding:8px 10px;text-align:right;border-bottom:2px solid #d96b27;">Bedrag</th>
            </tr>
          </thead>
          <tbody>${prodRowsHtml}</tbody>
          <tfoot>
            <tr style="background:#faf6f1;font-weight:700;">
              <td style="padding:10px;">Maandtotaal ${escapeHtml(titleMonth)}</td>
              <td style="padding:10px;text-align:right;">${regel.totaal_aantal || 0}</td>
              <td style="padding:10px;text-align:right;color:#b85317;">${escapeHtml(formatEuro(regel.totaal_centen || 0))}</td>
            </tr>
          </tfoot>
        </table>
        <div style="background:#f7f4ef;border:1px solid #e2dbd1;border-radius:8px;padding:12px 14px;font-size:14px;">
          <strong>Jaartotaal ${overzicht.jaar} t/m ${escapeHtml(maandNaam)}:</strong> ${ytdAantal} stuks &mdash; <strong>${escapeHtml(formatEuro(ytdCenten))}</strong>
        </div>
        <p style="font-size:13px;color:#6b7280;margin:14px 0 0 0;">De verrekening loopt zoals altijd via Wie Betaalt Wat.</p>
      </div>
    </div>`;

  return { subject, plainText, html };
}

async function computeYearToDateByHuisgenoot(jaar, totMaand) {
  const overzichten = await supabaseFetch(
    `/rest/v1/sd_maandoverzichten?jaar=eq.${jaar}&maand=lte.${totMaand}&select=id`
  );
  const map = {};
  if (!Array.isArray(overzichten) || overzichten.length === 0) return map;

  const ids = overzichten.map((o) => o.id).join(',');
  const regels = await supabaseFetch(
    `/rest/v1/sd_maandoverzicht_regels?maandoverzicht_id=in.(${ids})&select=huisgenoot_id,huisgenoot_naam,totaal_aantal,totaal_centen`
  );

  for (const r of (regels || [])) {
    const key = r.huisgenoot_id || r.huisgenoot_naam;
    if (!map[key]) map[key] = { totaal_aantal: 0, totaal_centen: 0 };
    map[key].totaal_aantal += Number(r.totaal_aantal) || 0;
    map[key].totaal_centen += Number(r.totaal_centen) || 0;
  }
  return map;
}

async function logPersonalMail(entry) {
  try {
    await supabaseFetch('/rest/v1/sd_persoonlijke_mail_logs', {
      method: 'POST',
      headers: { Prefer: 'return=minimal' },
      body: JSON.stringify(entry)
    });
  } catch (e) {
    // Log-tabel mogelijk nog niet gemigreerd; niet blokkeren
  }
}

async function sendPersonalMonthlyEmails(overzicht, regels, filterHuisgenootId = null) {
  const gmailUser = process.env.GMAIL_USER || '';
  const gmailPass = process.env.GMAIL_APP_PASSWORD || '';
  const resendKey = process.env.RESEND_API_KEY || '';
  const mailFrom = process.env.MAIL_FROM || gmailUser;

  if ((!gmailUser || !gmailPass) && (!resendKey || !mailFrom)) {
    return {
      status: 'skipped',
      sent: 0,
      failed: 0,
      skipped: (regels || []).length,
      detail: 'Persoonlijke mails overgeslagen (GMAIL_USER/GMAIL_APP_PASSWORD niet ingesteld).'
    };
  }

  let accounts = [];
  try {
    accounts = await supabaseFetch('/rest/v1/sd_huisgenoot_accounts?select=huisgenoot_id,email');
  } catch (e) {
    return { status: 'skipped', sent: 0, failed: 0, skipped: 0, detail: 'Geen huisgenoot-accounts gevonden.' };
  }

  const emailMap = {};
  (accounts || []).forEach((a) => {
    if (a.huisgenoot_id && a.email && String(a.email).trim()) {
      emailMap[a.huisgenoot_id] = String(a.email).trim().toLowerCase();
    }
  });

  const ytdMap = await computeYearToDateByHuisgenoot(overzicht.jaar, overzicht.maand).catch(() => ({}));

  const transporter = (gmailUser && gmailPass)
    ? nodemailer.createTransport({
        service: 'gmail',
        auth: { user: gmailUser, pass: gmailPass.replace(/\s+/g, '') }
      })
    : null;

  let sent = 0;
  let failed = 0;
  let skipped = 0;

  for (const r of (regels || [])) {
    if (filterHuisgenootId && r.huisgenoot_id !== filterHuisgenootId) continue;

    const toEmail = r.huisgenoot_id ? emailMap[r.huisgenoot_id] : null;
    if (!toEmail) {
      skipped++;
      await logPersonalMail({
        maand_sleutel: overzicht.maand_sleutel,
        huisgenoot_id: r.huisgenoot_id || null,
        huisgenoot_naam: r.huisgenoot_naam || 'Onbekend',
        email: null,
        status: 'skipped',
        fout: 'Geen e-mailadres ingevuld'
      });
      continue;
    }

    const ytd = ytdMap[r.huisgenoot_id || r.huisgenoot_naam] || {
      totaal_aantal: r.totaal_aantal || 0,
      totaal_centen: r.totaal_centen || 0
    };
    const { subject, plainText, html } = buildPersonalEmailContent(overzicht, r, ytd);

    try {
      if (transporter) {
        await transporter.sendMail({
          from: `Huize Simba <${gmailUser}>`,
          to: toEmail,
          subject,
          text: plainText,
          html
        });
      } else {
        const resp = await fetch('https://api.resend.com/emails', {
          method: 'POST',
          headers: { Authorization: `Bearer ${resendKey}`, 'Content-Type': 'application/json' },
          body: JSON.stringify({ from: mailFrom, to: [toEmail], subject, text: plainText, html })
        });
        if (!resp.ok) {
          const d = await resp.json().catch(() => ({}));
          throw new Error(d.message || `Resend fout (HTTP ${resp.status})`);
        }
      }
      sent++;
      await logPersonalMail({
        maand_sleutel: overzicht.maand_sleutel,
        huisgenoot_id: r.huisgenoot_id || null,
        huisgenoot_naam: r.huisgenoot_naam || 'Onbekend',
        email: toEmail,
        status: 'sent',
        fout: null
      });
    } catch (err) {
      failed++;
      await logPersonalMail({
        maand_sleutel: overzicht.maand_sleutel,
        huisgenoot_id: r.huisgenoot_id || null,
        huisgenoot_naam: r.huisgenoot_naam || 'Onbekend',
        email: toEmail,
        status: 'failed',
        fout: err.message || 'Versturen mislukt'
      });
    }
  }

  const status = failed === 0 && sent > 0 ? 'sent' : (sent > 0 ? 'partial' : (failed > 0 ? 'failed' : 'skipped'));
  return {
    status,
    sent,
    failed,
    skipped,
    detail: `Persoonlijke mails: ${sent} verstuurd, ${skipped} zonder e-mail${failed ? `, ${failed} mislukt` : ''}.`
  };
}

async function sendMonthlyEmail(overzicht, regels) {
  const { mailTo } = getEnvConfig();
  const gmailUser = process.env.GMAIL_USER || '';
  const gmailPass = process.env.GMAIL_APP_PASSWORD || '';
  const resendKey = process.env.RESEND_API_KEY || '';
  const mailFrom = process.env.MAIL_FROM || gmailUser;

  const { subject, plainText, html } = buildEmailContent(overzicht, regels);

  if (!mailTo) {
    return {
      status: 'skipped',
      detail: 'Geen fiscus-mailadres (MAIL_TO) ingesteld in Vercel.'
    };
  }

  if (gmailUser && gmailPass) {
    const transporter = nodemailer.createTransport({
      service: 'gmail',
      auth: {
        user: gmailUser,
        pass: gmailPass.replace(/\s+/g, '')
      }
    });
    await transporter.sendMail({
      from: `Huize Simba Dashboard <${gmailUser}>`,
      to: mailTo,
      subject,
      text: plainText,
      html
    });
    return { status: 'sent', detail: `Mail verstuurd via Gmail naar ${mailTo}` };
  }

  if (resendKey && mailFrom) {
    const resp = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${resendKey}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        from: mailFrom,
        to: [mailTo],
        subject,
        text: plainText,
        html
      })
    });
    const data = await resp.json().catch(() => ({}));
    if (!resp.ok) {
      throw new Error(data.message || `Resend fout (HTTP ${resp.status})`);
    }
    return { status: 'sent', detail: `Mail verstuurd via Resend naar ${mailTo}` };
  }

  return {
    status: 'skipped',
    detail: 'Geen mail-instellingen gevonden in Vercel (stel GMAIL_USER en GMAIL_APP_PASSWORD in).'
  };
}

async function syncToGoogleSheet(overzicht, regels) {
  const webhookUrl = process.env.GOOGLE_SHEET_WEBHOOK_URL || '';
  const webhookSecret = process.env.GOOGLE_SHEET_WEBHOOK_SECRET || '';

  if (!webhookUrl) {
    return {
      status: 'skipped',
      detail: 'Geen Google Sheet-koppeling ingesteld in Vercel (stel GOOGLE_SHEET_WEBHOOK_URL in).'
    };
  }

  const maandNaam = DUTCH_MONTHS[(overzicht.maand || 1) - 1] || String(overzicht.maand);
  const productSet = new Set();
  (regels || []).forEach((r) => {
    (r.per_product || []).forEach((p) => {
      if (p.product_naam) productSet.add(p.product_naam);
    });
  });

  const payload = {
    secret: webhookSecret,
    maand_sleutel: overzicht.maand_sleutel,
    jaar: overzicht.jaar,
    maand: overzicht.maand,
    maand_naam: maandNaam,
    afgesloten_op: overzicht.afgesloten_op,
    totaal_aantal: overzicht.totaal_aantal,
    totaal_centen: overzicht.totaal_centen,
    product_namen: Array.from(productSet),
    regels: (regels || []).map((r) => ({
      huisgenoot_naam: r.huisgenoot_naam,
      totaal_aantal: r.totaal_aantal,
      totaal_centen: r.totaal_centen,
      per_product: r.per_product || []
    }))
  };

  const resp = await fetch(webhookUrl, {
    method: 'POST',
    redirect: 'follow',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload)
  });

  const text = await resp.text();
  let data = null;
  try {
    data = JSON.parse(text);
  } catch (e) {
    // Google Apps Script geeft soms HTML terug bij onjuiste rechten
  }

  if (!resp.ok || !data || data.ok !== true) {
    const errMsg = (data && data.error) || `Google Sheet webhook fout (HTTP ${resp.status})`;
    throw new Error(errMsg);
  }

  return { status: 'synced', detail: `Google Sheet bijgewerkt (${data.rows_written || regels.length} regels).` };
}

async function updateOverzichtDelivery(overzichtId, patch) {
  await supabaseFetch(`/rest/v1/sd_maandoverzichten?id=eq.${encodeURIComponent(overzichtId)}`, {
    method: 'PATCH',
    body: JSON.stringify(patch)
  });
}

async function insertLog(maandSleutel, actie, status, details) {
  await supabaseFetch(`/rest/v1/sd_maandafsluiting_logs`, {
    method: 'POST',
    body: JSON.stringify({
      maand_sleutel: maandSleutel,
      actie,
      status,
      details
    })
  });
}

module.exports = async function handler(req, res) {
  try {
    const { cronSecret } = getEnvConfig();
    const authHeader = req.headers.authorization || '';
    const bearer = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';

    let action = 'cron_close';
    let targetYear;
    let targetMonth;

    if (req.method === 'GET') {
      // Automatische Vercel Cron-aanroep op de 1e van de maand
      if (!cronSecret || bearer !== cronSecret) {
        return res.status(401).json({ error: 'Niet geautoriseerd (CRON_SECRET ongeldig).' });
      }
      const prev = getPreviousAmsterdamMonth();
      targetYear = prev.year;
      targetMonth = prev.month;
      action = 'cron_close';
    } else if (req.method === 'POST') {
      // Handmatige admin-actie (of retry)
      const adminUser = await verifyAdminFromJwt(bearer);
      if (!adminUser) {
        return res.status(403).json({ error: 'Geen admin-rechten voor deze actie.' });
      }
      const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body || {});
      action = ['manual_close', 'resend_mail', 'resync_sheet', 'resend_personal_mails'].includes(body.action)
        ? body.action
        : 'manual_close';

      const prev = getPreviousAmsterdamMonth();
      targetYear = parseInt(body.year, 10) || prev.year;
      targetMonth = parseInt(body.month, 10) || prev.month;
      req._filterHuisgenootId = body.huisgenoot_id || null;
    } else {
      res.setHeader('Allow', 'GET, POST');
      return res.status(405).json({ error: 'Alleen GET en POST zijn toegestaan.' });
    }

    if (targetYear < 2020 || targetYear > 2100 || targetMonth < 1 || targetMonth > 12) {
      return res.status(400).json({ error: 'Ongeldige maand of jaar.' });
    }

    const maandSleutel = `${targetYear}-${pad2(targetMonth)}`;

    // --- ACTIE: Alleen mail opnieuw versturen ---
    if (action === 'resend_mail') {
      const existing = await loadExistingOverzicht(maandSleutel);
      if (!existing) {
        return res.status(404).json({ error: `Maand ${maandSleutel} is nog niet afgesloten.` });
      }
      try {
        const mailRes = await sendMonthlyEmail(existing.overzicht, existing.regels);
        await updateOverzichtDelivery(existing.overzicht.id, {
          mail_status: mailRes.status,
          mail_fout: mailRes.status === 'sent' ? null : mailRes.detail,
          mail_verstuurd_op: mailRes.status === 'sent' ? new Date().toISOString() : existing.overzicht.mail_verstuurd_op
        });
        const logStatus = mailRes.status === 'sent' ? 'success' : 'partial';
        await insertLog(maandSleutel, 'resend_mail', logStatus, mailRes.detail);
        return res.status(200).json({ ok: true, status: logStatus, message: mailRes.detail, maand_sleutel: maandSleutel });
      } catch (err) {
        await updateOverzichtDelivery(existing.overzicht.id, {
          mail_status: 'failed',
          mail_fout: err.message
        });
        await insertLog(maandSleutel, 'resend_mail', 'failed', err.message);
        return res.status(200).json({ ok: false, status: 'failed', message: `Mail mislukt: ${err.message}`, maand_sleutel: maandSleutel });
      }
    }

    // --- ACTIE: Alleen persoonlijke maandoverzichten opnieuw versturen ---
    if (action === 'resend_personal_mails') {
      const existing = await loadExistingOverzicht(maandSleutel);
      if (!existing) {
        return res.status(404).json({ error: `Maand ${maandSleutel} is nog niet afgesloten.` });
      }
      const pRes = await sendPersonalMonthlyEmails(existing.overzicht, existing.regels, req._filterHuisgenootId || null);
      const logStatus = pRes.status === 'sent' ? 'success' : (pRes.status === 'failed' ? 'failed' : 'partial');
      await insertLog(maandSleutel, 'resend_personal_mails', logStatus, pRes.detail);
      return res.status(200).json({
        ok: pRes.failed === 0,
        status: logStatus,
        message: pRes.detail,
        maand_sleutel: maandSleutel,
        ...pRes
      });
    }

    // --- ACTIE: Alleen Google Sheet opnieuw bijwerken ---
    if (action === 'resync_sheet') {
      const existing = await loadExistingOverzicht(maandSleutel);
      if (!existing) {
        return res.status(404).json({ error: `Maand ${maandSleutel} is nog niet afgesloten.` });
      }
      try {
        const sheetRes = await syncToGoogleSheet(existing.overzicht, existing.regels);
        await updateOverzichtDelivery(existing.overzicht.id, {
          sheet_status: sheetRes.status,
          sheet_fout: sheetRes.status === 'synced' ? null : sheetRes.detail,
          sheet_gesynct_op: sheetRes.status === 'synced' ? new Date().toISOString() : existing.overzicht.sheet_gesynct_op
        });
        const logStatus = sheetRes.status === 'synced' ? 'success' : 'partial';
        await insertLog(maandSleutel, 'resync_sheet', logStatus, sheetRes.detail);
        return res.status(200).json({ ok: true, status: logStatus, message: sheetRes.detail, maand_sleutel: maandSleutel });
      } catch (err) {
        await updateOverzichtDelivery(existing.overzicht.id, {
          sheet_status: 'failed',
          sheet_fout: err.message
        });
        await insertLog(maandSleutel, 'resync_sheet', 'failed', err.message);
        return res.status(200).json({ ok: false, status: 'failed', message: `Google Sheet mislukt: ${err.message}`, maand_sleutel: maandSleutel });
      }
    }

    // --- ACTIE: Volledige maandafsluiting (cron of handmatig) ---
    const closeResult = await supabaseFetch(`/rest/v1/rpc/sd_close_month`, {
      method: 'POST',
      body: JSON.stringify({ p_jaar: targetYear, p_maand: targetMonth })
    });

    if (closeResult && closeResult.already_closed) {
      const msg = `Maand ${maandSleutel} was al afgesloten; niets dubbel verstuurd.`;
      await insertLog(maandSleutel, action, 'already_closed', msg);
      return res.status(200).json({
        ok: true,
        already_closed: true,
        status: 'already_closed',
        maand_sleutel: maandSleutel,
        message: msg
      });
    }

    const overzicht = closeResult.overzicht;
    const regels = closeResult.regels || [];
    const details = [];
    const patch = {};

    // 1. Mail versturen (onafhankelijk van Google Sheet)
    let mailOk = false;
    try {
      const mailRes = await sendMonthlyEmail(overzicht, regels);
      patch.mail_status = mailRes.status;
      patch.mail_fout = mailRes.status === 'sent' ? null : mailRes.detail;
      if (mailRes.status === 'sent') {
        patch.mail_verstuurd_op = new Date().toISOString();
        mailOk = true;
      }
      details.push(`Mail: ${mailRes.detail}`);
    } catch (err) {
      patch.mail_status = 'failed';
      patch.mail_fout = err.message;
      details.push(`Mail mislukt: ${err.message}`);
    }

    // 1b. Persoonlijke maandoverzichten naar elke huisgenoot met een e-mailadres
    try {
      const pRes = await sendPersonalMonthlyEmails(overzicht, regels);
      details.push(pRes.detail);
    } catch (err) {
      details.push(`Persoonlijke mails mislukt: ${err.message}`);
    }

    // 2. Google Sheet bijwerken (onafhankelijk van Mail)
    let sheetOk = false;
    try {
      const sheetRes = await syncToGoogleSheet(overzicht, regels);
      patch.sheet_status = sheetRes.status;
      patch.sheet_fout = sheetRes.status === 'synced' ? null : sheetRes.detail;
      if (sheetRes.status === 'synced') {
        patch.sheet_gesynct_op = new Date().toISOString();
        sheetOk = true;
      }
      details.push(`Sheet: ${sheetRes.detail}`);
    } catch (err) {
      patch.sheet_status = 'failed';
      patch.sheet_fout = err.message;
      details.push(`Sheet mislukt: ${err.message}`);
    }

    await updateOverzichtDelivery(overzicht.id, patch);

    let overallStatus = 'partial';
    if (mailOk && sheetOk) {
      overallStatus = 'success';
    } else if (patch.mail_status === 'failed' && patch.sheet_status === 'failed') {
      overallStatus = 'failed';
    }

    const detailText = details.join(' | ');
    await insertLog(maandSleutel, action, overallStatus, detailText);

    return res.status(200).json({
      ok: overallStatus !== 'failed',
      already_closed: false,
      status: overallStatus,
      maand_sleutel: maandSleutel,
      totaal_aantal: overzicht.totaal_aantal,
      totaal_centen: overzicht.totaal_centen,
      mail_status: patch.mail_status,
      sheet_status: patch.sheet_status,
      message: `Maand ${maandSleutel} afgesloten. ${detailText}`
    });
  } catch (err) {
    return res.status(500).json({
      error: err.message || 'Onbekende fout bij maandafsluiting.'
    });
  }
};

module.exports._internal = {
  getPreviousAmsterdamMonth,
  buildEmailContent,
  buildPersonalEmailContent
};
