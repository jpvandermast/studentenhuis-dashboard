const { supabaseFetch, sendPushToHousemate } = require('../_push-helper');
const { sendAgendaNotification, hasAgendaDedupLog } = require('../_notify-channel');
const engine = require('../../public/js/rooster-engine');

function formatDutchDateLabel(dateStr) {
  if (!dateStr) return '';
  return engine.formatShortDutchDate(dateStr);
}

// Deze route is openbaar (geen login nodig). Voor de agenda- en prikkermeldingen
// halen we titel, datum en genodigden daarom altijd uit de database, en nooit uit
// de aanvraag: zo kan niemand via deze route eigen tekst laten mailen of pushen.
function firstRow(rows) {
  return Array.isArray(rows) && rows[0] ? rows[0] : null;
}

function pickRecipients(requestedIds, dbIds) {
  const allowed = new Set(dbIds);
  if (!Array.isArray(requestedIds) || requestedIds.length === 0) return dbIds;
  return requestedIds.filter((id, i) => allowed.has(id) && requestedIds.indexOf(id) === i);
}

async function loadActiviteit(id) {
  if (!id) return null;
  const enc = encodeURIComponent(id);
  const act = firstRow(await supabaseFetch(`/rest/v1/sd_activiteiten?id=eq.${enc}&select=id,titel,datum,datum_gewijzigd_op,gemaakt_door_id`));
  if (!act) return null;
  const gen = await supabaseFetch(`/rest/v1/sd_activiteit_genodigden?activiteit_id=eq.${enc}&select=huisgenoot_id`);
  act.genodigden = (gen || []).map((g) => g.huisgenoot_id);
  return act;
}

async function loadPrikker(id) {
  if (!id) return null;
  const enc = encodeURIComponent(id);
  const pr = firstRow(await supabaseFetch(`/rest/v1/sd_datumprikkers?id=eq.${enc}&select=id,titel,maker_id,status,gekozen_optie_id`));
  if (!pr) return null;
  const gen = await supabaseFetch(`/rest/v1/sd_datumprikker_genodigden?prikker_id=eq.${enc}&select=huisgenoot_id`);
  pr.genodigden = (gen || []).map((g) => g.huisgenoot_id);
  return pr;
}

async function loadEetpoll(id) {
  if (!id) return null;
  const enc = encodeURIComponent(id);
  return firstRow(await supabaseFetch(`/rest/v1/sd_eetpolls?id=eq.${enc}&select=id,datum,wat,maker_id`));
}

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

    const hgRows = await supabaseFetch('/rest/v1/sd_huisgenoten?select=id,naam,actief');
    const nameMap = {};
    const inactiveSet = new Set();
    (hgRows || []).forEach((h) => {
      nameMap[h.id] = h.naam;
      if (h.actief === false) inactiveSet.add(h.id);
    });

    if (event === 'afgevinkt') {
      const checkerId = body.checker_id;
      const hgNaam = body.huisgenoot_naam || nameMap[body.huisgenoot_id] || 'Een huisgenoot';
      const taakNaam = body.taak_naam || 'de huistaak';
      if (!checkerId || checkerId === body.huisgenoot_id || inactiveSet.has(checkerId)) {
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
        if (!targetId || inactiveSet.has(targetId)) continue;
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
      if (!ontvangerId || inactiveSet.has(ontvangerId)) {
        return res.status(200).json({ ok: true, skipped: true });
      }
      const naamA = nameMap[aanvragerId] || 'Een huisgenoot';
      const samenvatting = body.samenvatting ? ` (${body.samenvatting})` : '';
      const actie = body.actie === 'terugdraaien' || body.actie === 'wijzigen' ? body.actie : null;
      const titel = actie === 'terugdraaien'
        ? `${naamA} wil een ruil terugdraaien`
        : actie === 'wijzigen'
          ? `${naamA} wil een ruil wijzigen`
          : `Ruilverzoek van ${naamA}`;
      const bericht = actie === 'terugdraaien'
        ? `${naamA} wil jullie goedgekeurde ruil terugdraaien${samenvatting}. Open de app om akkoord te geven of af te wijzen.`
        : actie === 'wijzigen'
          ? `${naamA} wil jullie goedgekeurde ruil wijzigen${samenvatting}. Open de app om akkoord te geven of af te wijzen.`
          : `${naamA} wil huistaken met je ruilen${samenvatting}. Open de app om goed te keuren of af te wijzen.`;
      const r = await sendPushToHousemate({
        huisgenootId: ontvangerId,
        soort: 'ruilverzoek',
        weekMaandag: weekMaandag || null,
        dedupKey: null,
        titel,
        bericht,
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
        if (!targetId || inactiveSet.has(targetId)) continue;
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
      if (!aanvragerId || inactiveSet.has(aanvragerId)) {
        return res.status(200).json({ ok: true, skipped: true });
      }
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

    // --- Ronde 01: Agenda-activiteiten & Datumprikker (push, anders e-mail) ---

    if (event === 'activiteit_nieuw' || event === 'activiteit_genodigde_toegevoegd') {
      const act = await loadActiviteit(body.activiteit_id);
      if (!act) return res.status(404).json({ error: 'Huisactiviteit niet gevonden.' });
      const actId = act.id;
      const titelAct = String(act.titel || 'Huisactiviteit').trim();
      const datumLabel = formatDutchDateLabel(act.datum);
      const genodigden = pickRecipients(body.genodigden, act.genodigden);
      const results = [];
      for (const hgId of genodigden) {
        if (!hgId) continue;
        if (act.gemaakt_door_id && hgId === act.gemaakt_door_id) continue;
        // Wie al een uitnodiging kreeg, krijgt geen tweede "nieuwe huisactiviteit"-melding.
        const otherEvent = event === 'activiteit_nieuw' ? 'activiteit_genodigde_toegevoegd' : 'activiteit_nieuw';
        if (await hasAgendaDedupLog(`${otherEvent}:${actId}:${hgId}`)) {
          results.push({ status: 'skipped_duplicate', kanaal: 'none' });
          continue;
        }
        results.push(await sendAgendaNotification({
          huisgenootId: hgId,
          soort: event,
          activiteitId: actId,
          dedupKey: `${event}:${actId}:${hgId}`,
          titel: `Nieuwe huisactiviteit: ${titelAct}`,
          bericht: `Nieuwe huisactiviteit: ${titelAct} op ${datumLabel}. Ben je erbij?`,
          url: '/',
          dryRun: body.dry_run === true
        }));
      }
      return res.status(200).json({ ok: true, results });
    }

    if (event === 'activiteit_datum_gewijzigd') {
      const act = await loadActiviteit(body.activiteit_id);
      if (!act) return res.status(404).json({ error: 'Huisactiviteit niet gevonden.' });
      if (!act.datum_gewijzigd_op) return res.status(200).json({ ok: true, skipped: 'Datum is niet gewijzigd.' });
      const actId = act.id;
      const titelAct = String(act.titel || 'Huisactiviteit').trim();
      const datumLabel = formatDutchDateLabel(act.datum);
      const changedAt = String(act.datum_gewijzigd_op);
      const genodigden = pickRecipients(body.genodigden, act.genodigden);
      const results = [];
      for (const hgId of genodigden) {
        if (!hgId) continue;
        if (act.gemaakt_door_id && hgId === act.gemaakt_door_id) continue;
        results.push(await sendAgendaNotification({
          huisgenootId: hgId,
          soort: 'activiteit_datum_gewijzigd',
          activiteitId: actId,
          dedupKey: `act_gewijzigd:${actId}:${changedAt}:${hgId}`,
          titel: `Datum gewijzigd: ${titelAct}`,
          bericht: `Datum gewijzigd: ${titelAct} is verplaatst naar ${datumLabel}. Geef opnieuw door of je erbij bent.`,
          url: '/',
          dryRun: body.dry_run === true
        }));
      }
      return res.status(200).json({ ok: true, results });
    }

    if (event === 'prikker_nieuw') {
      const pr = await loadPrikker(body.prikker_id);
      if (!pr) return res.status(404).json({ error: 'Datumprikker niet gevonden.' });
      const prikkerId = pr.id;
      const titelPrikker = String(pr.titel || 'Datumprikker').trim();
      const makerNaam = nameMap[pr.maker_id] || 'Een huisgenoot';
      const genodigden = pickRecipients(body.genodigden, pr.genodigden);
      const results = [];
      for (const hgId of genodigden) {
        if (!hgId) continue;
        results.push(await sendAgendaNotification({
          huisgenootId: hgId,
          soort: 'prikker_nieuw',
          prikkerId,
          dedupKey: `prikker_nieuw:${prikkerId}:${hgId}`,
          titel: `Nieuwe datumprikker: ${titelPrikker}`,
          bericht: `${makerNaam} heeft een datumprikker gemaakt: ${titelPrikker}. Geef je beschikbaarheid door.`,
          url: '/',
          dryRun: body.dry_run === true
        }));
      }
      return res.status(200).json({ ok: true, results });
    }

    if (event === 'prikker_datum_gekozen') {
      const pr = await loadPrikker(body.prikker_id);
      if (!pr) return res.status(404).json({ error: 'Datumprikker niet gevonden.' });
      if (!pr.gekozen_optie_id) return res.status(200).json({ ok: true, skipped: 'Nog geen datum gekozen.' });
      const opt = firstRow(await supabaseFetch(
        `/rest/v1/sd_datumprikker_opties?id=eq.${encodeURIComponent(pr.gekozen_optie_id)}&select=datum`
      ));
      if (!opt) return res.status(404).json({ error: 'Gekozen datumoptie niet gevonden.' });
      const prikkerId = pr.id;
      const titelPrikker = String(pr.titel || 'Datumprikker').trim();
      const datumLabel = formatDutchDateLabel(opt.datum);
      const genodigden = pickRecipients(body.genodigden, pr.genodigden);
      const results = [];
      for (const hgId of genodigden) {
        if (!hgId) continue;
        results.push(await sendAgendaNotification({
          huisgenootId: hgId,
          soort: 'prikker_datum_gekozen',
          prikkerId,
          dedupKey: `prikker_gekozen:${prikkerId}:${opt.datum}:${hgId}`,
          titel: `Datum gekozen: ${titelPrikker}`,
          bericht: `Datum gekozen voor ${titelPrikker}: ${datumLabel}.`,
          url: '/',
          dryRun: body.dry_run === true
        }));
      }
      return res.status(200).json({ ok: true, results });
    }

    if (event === 'eetpoll_nieuw') {
      const poll = await loadEetpoll(body.eetpoll_id);
      if (!poll) return res.status(404).json({ error: 'Eetpoll niet gevonden.' });
      const activeHgs = await supabaseFetch('/rest/v1/sd_huisgenoten?actief=eq.true&select=id,naam');
      const makerNaam = nameMap[poll.maker_id] || 'Een huisgenoot';
      const datumLabel = formatDutchDateLabel(poll.datum);
      const watPart = poll.wat ? ` (${String(poll.wat).trim()})` : '';
      const results = [];
      for (const hg of (activeHgs || [])) {
        if (!hg || !hg.id) continue;
        if (poll.maker_id && hg.id === poll.maker_id) continue;
        results.push(await sendAgendaNotification({
          huisgenootId: hg.id,
          soort: 'eetpoll_nieuw',
          eetpollId: poll.id,
          dedupKey: `eetpoll_nieuw:${poll.id}:${hg.id}`,
          titel: `Samen eten op ${datumLabel}`,
          bericht: `${makerNaam} vraagt wie er mee-eet op ${datumLabel}${watPart}. Geef je antwoord door in de app.`,
          url: '/',
          dryRun: body.dry_run === true
        }));
      }
      return res.status(200).json({ ok: true, results });
    }

    return res.status(400).json({ error: 'Onbekend event.' });
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Fout bij versturen melding.' });
  }
};
