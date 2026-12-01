const { supabaseFetch, sendPushToHousemate } = require('../_push-helper');
const engine = require('../../public/js/rooster-engine');

module.exports = async function handler(req, res) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({ error: 'Alleen POST toegestaan.' });
  }

  try {
    const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body || {});
    const event = body.event;
    const weekMaandag = body.week_maandag;

    if (!event) {
      return res.status(400).json({ error: 'event is verplicht.' });
    }

    // Controleer of meldingen gepauzeerd zijn
    const cfgRows = await supabaseFetch('/rest/v1/sd_rooster_config?id=eq.1&select=*');
    const cfg = Array.isArray(cfgRows) && cfgRows[0] ? cfgRows[0] : null;
    if (cfg && cfg.meldingen_gepauzeerd) {
      const today = engine.getAmsterdamDateParts().dateStr;
      if (!cfg.pauze_tot || today <= cfg.pauze_tot) {
        return res.status(200).json({ ok: true, paused: true });
      }
    }

    const hgRows = await supabaseFetch('/rest/v1/sd_huisgenoten?select=id,naam');
    const nameMap = {};
    (hgRows || []).forEach((h) => { nameMap[h.id] = h.naam; });

    if (event === 'afgevinkt') {
      const checkerId = body.checker_id;
      const hgNaam = body.huisgenoot_naam || nameMap[body.huisgenoot_id] || 'Een huisgenoot';
      const taakNaam = body.taak_naam || 'de huistaak';
      if (!checkerId || checkerId === body.huisgenoot_id) {
        return res.status(200).json({ ok: true, skipped: true });
      }
      const r = await sendPushToHousemate({
        huisgenootId: checkerId,
        soort: 'afgevinkt_checker',
        weekMaandag,
        dedupKey: null,
        titel: 'Huistaak afgevinkt',
        bericht: `${hgNaam} is klaar met ${taakNaam}.`,
        url: '/'
      });
      return res.status(200).json({ ok: true, result: r });
    }

    if (event === 'ruil' || event === 'ruil_ongedaan') {
      const aId = body.huisgenoot_a_id;
      const bId = body.huisgenoot_b_id;
      const naamA = nameMap[aId] || 'Huisgenoot';
      const naamB = nameMap[bId] || 'Huisgenoot';
      const dateLabel = engine.formatShortDutchDate(weekMaandag);
      const titel = event === 'ruil' ? 'Huistaak geruild' : 'Ruil ongedaan gemaakt';
      const bericht = event === 'ruil'
        ? `${naamA} en ${naamB} hebben van huistaak geruild voor maandag ${dateLabel}.`
        : `De ruil tussen ${naamA} en ${naamB} voor maandag ${dateLabel} is ongedaan gemaakt.`;

      const results = [];
      for (const targetId of [aId, bId]) {
        if (!targetId) continue;
        results.push(await sendPushToHousemate({
          huisgenootId: targetId,
          soort: event,
          weekMaandag,
          dedupKey: null,
          titel,
          bericht,
          url: '/'
        }));
      }
      return res.status(200).json({ ok: true, results });
    }

    if (event === 'ruilverzoek') {
      const aanvragerId = body.aanvrager_id;
      const ontvangerId = body.ontvanger_id;
      const naamA = nameMap[aanvragerId] || 'Een huisgenoot';
      const samenvatting = body.samenvatting ? ` (${body.samenvatting})` : '';
      const r = await sendPushToHousemate({
        huisgenootId: ontvangerId,
        soort: 'ruilverzoek',
        weekMaandag: weekMaandag || null,
        dedupKey: null,
        titel: `Ruilverzoek van ${naamA}`,
        bericht: `${naamA} wil huistaken met je ruilen${samenvatting}. Open de app om goed te keuren of af te wijzen.`,
        url: '/'
      });
      return res.status(200).json({ ok: true, result: r });
    }

    if (event === 'ruil_goedgekeurd' || event === 'ruil_admin') {
      const aId = body.aanvrager_id || body.huisgenoot_a_id;
      const bId = body.ontvanger_id || body.huisgenoot_b_id;
      const naamA = nameMap[aId] || 'Huisgenoot';
      const naamB = nameMap[bId] || 'Huisgenoot';
      const isAdmin = event === 'ruil_admin';
      const titel = isAdmin ? 'Rooster aangepast door admin' : 'Ruil goedgekeurd';
      const bericht = isAdmin
        ? `De admin heeft een huistakenruil vastgelegd tussen ${naamA} en ${naamB}.`
        : `De huistakenruil tussen ${naamA} en ${naamB} is goedgekeurd en staat nu in het rooster.`;

      const results = [];
      for (const targetId of [aId, bId]) {
        if (!targetId) continue;
        results.push(await sendPushToHousemate({
          huisgenootId: targetId,
          soort: event,
          weekMaandag: weekMaandag || null,
          dedupKey: null,
          titel,
          bericht,
          url: '/'
        }));
      }
      return res.status(200).json({ ok: true, results });
    }

    if (event === 'ruil_afgewezen') {
      const aanvragerId = body.aanvrager_id;
      const ontvangerId = body.ontvanger_id;
      const naamB = nameMap[ontvangerId] || 'Huisgenoot';
      const r = await sendPushToHousemate({
        huisgenootId: aanvragerId,
        soort: 'ruil_afgewezen',
        weekMaandag: weekMaandag || null,
        dedupKey: null,
        titel: 'Ruilverzoek afgewezen',
        bericht: `${naamB} heeft je ruilverzoek afgewezen. Het rooster blijft ongewijzigd.`,
        url: '/'
      });
      return res.status(200).json({ ok: true, result: r });
    }

    return res.status(400).json({ error: 'Onbekend event.' });
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Fout bij versturen melding.' });
  }
};
