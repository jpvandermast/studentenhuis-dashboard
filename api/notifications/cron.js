const { getEnv, supabaseFetch, sendPushToHousemate } = require('../_push-helper');
const { sendAgendaNotification } = require('../_notify-channel');
const engine = require('../../public/js/rooster-engine');
const r01Logic = require('../../public/js/activiteit-kosten');
const r04Logica = require('../../public/js/r04-logica');

function parseHHMM(str, fallbackHour) {
  const m = /^(\d{2}):(\d{2})$/.exec(String(str || ''));
  if (!m) return { hour: fallbackHour, minute: 0 };
  return { hour: parseInt(m[1], 10), minute: parseInt(m[2], 10) };
}

function isAtOrAfter(nowParts, targetHHMM, fallbackHour) {
  const t = parseHHMM(targetHHMM, fallbackHour);
  return nowParts.hour > t.hour || (nowParts.hour === t.hour && nowParts.minute >= t.minute);
}

module.exports = async function handler(req, res) {
  if (req.method !== 'GET' && req.method !== 'POST') {
    res.setHeader('Allow', 'GET, POST');
    return res.status(405).json({ error: 'Alleen GET en POST toegestaan.' });
  }

  try {
    const { cronSecret } = getEnv();
    const authHeader = req.headers.authorization || '';
    const bearer = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';

    if (!cronSecret || bearer !== cronSecret) {
      return res.status(401).json({ error: 'Niet geautoriseerd (CRON_SECRET ongeldig).' });
    }

    const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body || {});
    const dryRun = req.query.dry_run === '1' || body.dry_run === true;
    const simulatedDate = req.query.date || body.date || null; // bijv. '2026-11-30T09:05:00+01:00'

    const nowParts = engine.getAmsterdamDateParts(simulatedDate ? new Date(simulatedDate) : new Date());
    const weekMonday = engine.getTaskWeekMonday(nowParts.dateStr);

    const [cfgRows, taken, vasteRuilen, weekRuilen, overdrachten, statussen, huisgenoten] = await Promise.all([
      supabaseFetch('/rest/v1/sd_rooster_config?id=eq.1&select=*'),
      supabaseFetch('/rest/v1/sd_huistaken?select=*&order=volgorde.asc'),
      supabaseFetch('/rest/v1/sd_vaste_ruilen?select=*'),
      supabaseFetch(`/rest/v1/sd_taak_ruilen?week_maandag=eq.${weekMonday}&ongedaan_op=is.null&select=*`),
      supabaseFetch(`/rest/v1/sd_taak_overdrachten?week_maandag=eq.${weekMonday}&ongedaan_op=is.null&select=*`).catch(() => []),
      supabaseFetch(`/rest/v1/sd_taak_statussen?week_maandag=eq.${weekMonday}&select=*`),
      supabaseFetch('/rest/v1/sd_huisgenoten?actief=eq.true&select=id,naam,verjaardag_dag,verjaardag_maand')
    ]);

    const cfg = Array.isArray(cfgRows) && cfgRows[0] ? cfgRows[0] : null;
    if (!cfg) {
      return res.status(200).json({ ok: true, skipped: 'Geen sd_rooster_config gevonden.' });
    }

    if (cfg.meldingen_gepauzeerd && (!cfg.pauze_tot || nowParts.dateStr <= cfg.pauze_tot)) {
      return res.status(200).json({ ok: true, paused: true, pauze_tot: cfg.pauze_tot });
    }

    const weekData = engine.computeWeekAssignments({
      startMonday: cfg.start_maandag,
      orderIds: cfg.huisgenoot_volgorde || [],
      taken: taken || [],
      vasteRuilen: vasteRuilen || [],
      weekRuilen: weekRuilen || [],
      overdrachten: overdrachten || [],
      weekMonday
    });

    const statusMap = {};
    (statussen || []).forEach((s) => { statusMap[s.huisgenoot_id] = s; });
    const nameMap = {};
    const activeSet = new Set();
    (huisgenoten || []).forEach((h) => {
      nameMap[h.id] = h.naam;
      activeSet.add(h.id);
    });

    const dispatched = [];

    // 1. Maandag (weekday === 1): iedereen met een taak (geen VRIJ)
    if (nowParts.weekday === 1 && isAtOrAfter(nowParts, cfg.maandag_uur, 9)) {
      for (const a of weekData.assignments) {
        if (a.taak.is_vrij) continue;
        if (!activeSet.has(a.huisgenoot_id)) continue;
        const r = await sendPushToHousemate({
          huisgenootId: a.huisgenoot_id,
          soort: 'maandag',
          weekMaandag: weekMonday,
          dedupKey: `maandag:${weekMonday}:${a.huisgenoot_id}`,
          titel: `Huistaak vandaag: ${a.taak.naam}`,
          bericht: `Hoi ${nameMap[a.huisgenoot_id] || ''}, vandaag heb je ${a.taak.naam}. Open de app voor de beschrijving en om af te vinken.`,
          url: '/',
          dryRun
        });
        dispatched.push({ soort: 'maandag', naam: nameMap[a.huisgenoot_id], taak: a.taak.naam, ...r });
      }
    }

    // 2. Dinsdag (weekday === 2) vanaf 12:00: alleen wie nog open staat en niet vrijgesteld is
    if (nowParts.weekday === 2 && isAtOrAfter(nowParts, cfg.dinsdag_uur, 12)) {
      for (const a of weekData.assignments) {
        if (a.taak.is_vrij) continue;
        if (!activeSet.has(a.huisgenoot_id)) continue;
        const st = statusMap[a.huisgenoot_id];
        if (st && ['gedaan', 'vrijgesteld', 'gedaan_door_ander'].includes(st.status)) {
          continue;
        }
        const r = await sendPushToHousemate({
          huisgenootId: a.huisgenoot_id,
          soort: 'dinsdag_herinnering',
          weekMaandag: weekMonday,
          dedupKey: `dinsdag:${weekMonday}:${a.huisgenoot_id}`,
          titel: `Herinnering: ${a.taak.naam}`,
          bericht: `Je hebt ${a.taak.naam} nog niet afgevinkt. Doe de taak of vink hem af in de app.`,
          url: '/',
          dryRun
        });
        dispatched.push({ soort: 'dinsdag_herinnering', naam: nameMap[a.huisgenoot_id], taak: a.taak.naam, ...r });
      }
    }

    // 3. Vrijdag (weekday === 5): alleen de persoon met vuilnis
    if (nowParts.weekday === 5 && isAtOrAfter(nowParts, cfg.vrijdag_uur, 9) && weekData.vuilnisId && activeSet.has(weekData.vuilnisId)) {
      const st = statusMap[weekData.vuilnisId];
      if (!st || st.status !== 'vrijgesteld') {
        const r = await sendPushToHousemate({
          huisgenootId: weekData.vuilnisId,
          soort: 'vrijdag_vuilnis',
          weekMaandag: weekMonday,
          dedupKey: `vrijdag:${weekMonday}:${weekData.vuilnisId}`,
          titel: 'Vuilnis op vrijdag',
          bericht: `Hoi ${nameMap[weekData.vuilnisId] || ''}, vergeet vandaag niet de vuilniszakken nog een keer weg te brengen.`,
          url: '/',
          dryRun
        });
        dispatched.push({ soort: 'vrijdag_vuilnis', naam: nameMap[weekData.vuilnisId], taak: 'vuilnis', ...r });
      }
    }

    // 4. Dagelijks vanaf 10:00 Amsterdam: 7-dagenherinnering activiteiten (D5) & 1-dag-voor-deadline datumprikker (E7)
    const nowDateObj = simulatedDate ? new Date(simulatedDate) : new Date();
    if (nowParts.hour >= 10) {
      const activeIds = (huisgenoten || []).map((h) => h.id);
      const sevenDaysMs = 7 * 24 * 60 * 60 * 1000;

      // 4a. Huisactiviteiten (D5)
      const [activiteiten, actGenodigden, actAanwezigheid] = await Promise.all([
        supabaseFetch(`/rest/v1/sd_activiteiten?datum=gte.${encodeURIComponent(nowParts.dateStr)}&select=*`).catch(() => []),
        supabaseFetch('/rest/v1/sd_activiteit_genodigden?select=*').catch(() => []),
        supabaseFetch('/rest/v1/sd_activiteit_aanwezigheid?select=*').catch(() => [])
      ]);

      const genByAct = {};
      (actGenodigden || []).forEach((g) => {
        if (!genByAct[g.activiteit_id]) genByAct[g.activiteit_id] = [];
        genByAct[g.activiteit_id].push(g);
      });
      const ansByAct = {};
      (actAanwezigheid || []).forEach((a) => {
        if (!ansByAct[a.activiteit_id]) ansByAct[a.activiteit_id] = new Set();
        ansByAct[a.activiteit_id].add(a.huisgenoot_id);
      });

      for (const act of (activiteiten || [])) {
        if (r01Logic.isActivityStarted(act, nowDateObj)) continue;
        const explicitGen = genByAct[act.id] || [];
        const invitedEntries = explicitGen.length > 0
          ? explicitGen.map((g) => ({ huisgenoot_id: g.huisgenoot_id, uitgenodigd_op: g.uitgenodigd_op || act.uitgenodigd_op || act.created_at }))
          : activeIds.map((id) => ({ huisgenoot_id: id, uitgenodigd_op: act.uitgenodigd_op || act.created_at }));
        const answeredSet = ansByAct[act.id] || new Set();

        for (const inv of invitedEntries) {
          if (!activeIds.includes(inv.huisgenoot_id)) continue;
          if (answeredSet.has(inv.huisgenoot_id)) continue;

          const baseRef = act.datum_gewijzigd_op || inv.uitgenodigd_op || act.created_at;
          const baseMs = baseRef ? new Date(baseRef).getTime() : NaN;
          if (isNaN(baseMs) || (nowDateObj.getTime() - baseMs) < sevenDaysMs) continue;

          const refKey = String(act.datum_gewijzigd_op || act.uitgenodigd_op || act.created_at || act.datum);
          const dateLabel = engine.formatShortDutchDate(act.datum);
          const r = await sendAgendaNotification({
            huisgenootId: inv.huisgenoot_id,
            soort: 'activiteit_herinnering_7d',
            activiteitId: act.id,
            dedupKey: `act_7d:${act.id}:${refKey}:${inv.huisgenoot_id}`,
            titel: `Herinnering: ${act.titel}`,
            bericht: `Je hebt nog niet doorgegeven of je bij ${act.titel} op ${dateLabel} bent. Laat het even weten in de app!`,
            url: '/',
            dryRun
          });
          dispatched.push({ soort: 'activiteit_herinnering_7d', naam: nameMap[inv.huisgenoot_id], activiteit: act.titel, ...r });
        }
      }

      // 4b. Datumprikkers met deadline (E7: 1 dag vóór deadline)
      const [prikkers, prikkerGen, prikkerAntw] = await Promise.all([
        supabaseFetch('/rest/v1/sd_datumprikkers?status=eq.open&deadline=not.is.null&select=*').catch(() => []),
        supabaseFetch('/rest/v1/sd_datumprikker_genodigden?select=*').catch(() => []),
        supabaseFetch('/rest/v1/sd_datumprikker_antwoorden?select=prikker_id,huisgenoot_id').catch(() => [])
      ]);

      const pGenMap = {};
      (prikkerGen || []).forEach((g) => {
        if (!pGenMap[g.prikker_id]) pGenMap[g.prikker_id] = [];
        pGenMap[g.prikker_id].push(g.huisgenoot_id);
      });
      const pAnsMap = {};
      (prikkerAntw || []).forEach((a) => {
        if (!pAnsMap[a.prikker_id]) pAnsMap[a.prikker_id] = new Set();
        pAnsMap[a.prikker_id].add(a.huisgenoot_id);
      });

      for (const pr of (prikkers || [])) {
        if (!pr.deadline) continue;
        const remindDate = r01Logic.addDaysStr(pr.deadline, -1);
        if (nowParts.dateStr < remindDate || nowParts.dateStr > pr.deadline) continue;

        const invitedIds = (pGenMap[pr.id] && pGenMap[pr.id].length > 0) ? pGenMap[pr.id] : activeIds;
        const answeredSet = pAnsMap[pr.id] || new Set();
        const deadlineLabel = engine.formatShortDutchDate(pr.deadline);

        for (const hgId of invitedIds) {
          if (!activeIds.includes(hgId)) continue;
          if (answeredSet.has(hgId)) continue;

          const r = await sendAgendaNotification({
            huisgenootId: hgId,
            soort: 'prikker_herinnering_deadline',
            prikkerId: pr.id,
            dedupKey: `prikker_deadline:${pr.id}:${pr.deadline}:${hgId}`,
            titel: `Herinnering datumprikker: ${pr.titel}`,
            bericht: `Morgen (${deadlineLabel}) sluit de datumprikker "${pr.titel}". Geef je beschikbaarheid door in de app.`,
            url: '/',
            dryRun
          });
          dispatched.push({ soort: 'prikker_herinnering_deadline', naam: nameMap[hgId], prikker: pr.titel, ...r });
        }
      }

      // 4c. Verjaardagen (r04 C4, C5, H5): om 10:00 Amsterdam naar alle actieve huisgenoten behalve de jarige
      const jarigen = r04Logica.getBirthdaysOnDate(huisgenoten || [], nowParts.dateStr);
      for (const jarige of jarigen) {
        for (const ontvanger of (huisgenoten || [])) {
          if (!ontvanger || !ontvanger.id || ontvanger.id === jarige.id) continue;
          const r = await sendAgendaNotification({
            huisgenootId: ontvanger.id,
            soort: 'verjaardag',
            dedupKey: `verjaardag:${nowParts.year}:${jarige.id}:${ontvanger.id}`,
            titel: `Vandaag is ${jarige.naam} jarig`,
            bericht: `Vandaag is ${jarige.naam} jarig! Feliciteer ${jarige.naam}.`,
            url: '/',
            dryRun
          });
          dispatched.push({ soort: 'verjaardag', jarige: jarige.naam, naam: ontvanger.naam, ...r });
        }
      }
    }

    return res.status(200).json({
      ok: true,
      dry_run: dryRun,
      amsterdam: nowParts,
      week_maandag: weekMonday,
      dispatched
    });
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Cron-fout bij meldingen.' });
  }
};
