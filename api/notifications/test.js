const { sendPushToHousemate } = require('../_push-helper');

module.exports = async function handler(req, res) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({ error: 'Alleen POST toegestaan.' });
  }

  try {
    const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body || {});
    if (!body.huisgenoot_id) {
      return res.status(400).json({ error: 'huisgenoot_id is verplicht.' });
    }

    const result = await sendPushToHousemate({
      huisgenootId: body.huisgenoot_id,
      endpointFilter: body.endpoint || null,
      soort: 'test',
      weekMaandag: null,
      dedupKey: null,
      titel: 'Testmelding Huize Simba',
      bericht: 'Meldingen werken op dit toestel.',
      url: '/'
    });

    if (result.status === 'skipped_no_vapid') {
      return res.status(400).json({ error: 'VAPID-sleutels zijn nog niet ingesteld in Vercel.' });
    }
    if (result.status === 'no_subscription') {
      return res.status(404).json({ error: 'Geen aangemeld toestel gevonden voor deze huisgenoot.' });
    }
    if (result.status === 'failed') {
      return res.status(502).json({ error: result.error || 'Versturen mislukt.' });
    }

    return res.status(200).json({ ok: true, sent: result.sent });
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Testmelding mislukt.' });
  }
};
