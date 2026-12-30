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

function isMissingTableError(err) {
  const msg = String((err && err.message) || err || '');
  return /PGRST205|42P01|does not exist|Could not find the table|Onverwachte fetch/i.test(msg);
}

function formatTaskList(names) {
  if (!names || !names.length) return '';
  if (names.length === 1) return names[0];
  if (names.length === 2) return `${names[0]} en ${names[1]}`;
  return `${names.slice(0, -1).join(', ')} en ${names[names.length - 1]}`;
}

function isDoneOrExempt(status) {
  return status === 'gedaan' || status === 'vrijgesteld' || status === 'gedaan_door_ander';
}

// Tijdstip (Amsterdam) waarop de herinnering 'datumprikker sluit morgen' verstuurd wordt.
const PRIKKER_UUR = '17:00';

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

    let hasBeurtTable = true;
    const beurtStatusPromise = supabaseFetch(`/rest/v1/sd_taak_beurt_statussen?week_maandag=eq.${weekMonday}&select=*`)
      .catch((err) => {
        if (isMissingTableError(err)) {
          hasBeurtTable = false;
          return null;
        }
        throw err;
      });

    const startweekPromise = supabaseFetch('/rest/v1/sd_instellingen?sleutel=eq.r08_startweek&select=waarde')
      .catch(() => []);

    const [cfgRows, taken, vasteRuilen, weekRuilen, overdrachten, statussen, huisgenoten, beurtStatussen, startweekRows] = await Promise.all([
      supabaseFetch('/rest/v1/sd_rooster_config?id=eq.1&select=*'),
      supabaseFetch('/rest/v1/sd_huistaken?select=*&order=volgorde.asc'),
      supabaseFetch('/rest/v1/sd_vaste_ruilen?select=*&order=created_at.asc'),
      supabaseFetch(`/rest/v1/sd_taak_ruilen?week_maandag=eq.${weekMonday}&ongedaan_op=is.null&select=*`),
      supabaseFetch(`/rest/v1/sd_taak_overdrachten?week_maandag=eq.${weekMonday}&ongedaan_op=is.null&select=*`).catch(() => []),
      supabaseFetch(`/rest/v1/sd_taak_statussen?week_maandag=eq.${weekMonday}&select=*`),
      supabaseFetch('/rest/v1/sd_huisgenoten?actief=eq.true&select=id,naam,verjaardag_dag,verjaardag_maand'),
      beurtStatusPromise,
      startweekPromise
    ]);

    const r08Startweek = (Array.isArray(startweekRows) && startweekRows[0] && typeof startweekRows[0].waarde === 'string')
      ? startweekRows[0].waarde
      : null;
    const useBeurt = hasBeurtTable && Array.isArray(beurtStatussen) && (!r08Startweek || weekMonday >= r08Startweek);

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
    const beurtMap = {};
    (beurtStatussen || []).forEach((bs) => {
      beurtMap[`${bs.taak_id}:${bs.beurt}`] = bs;
    });

    const nameMap = {};
    const activeSet = new Set();
    (huisgenoten || []).forEach((h) => {
      nameMap[h.id] = h.naam;
      activeSet.add(h.id);
    });

    const dispatched = [];

    // 1. Maandag (weekday === 1): 1 melding per persoon met al diens taken (A5, C1)
    if (nowParts.weekday === 1 && isAtOrAfter(nowParts, cfg.maandag_uur, 9)) {
      const grouped = new Map();
      for (const a of weekData.assignments) {
        if (a.taak.is_vrij) continue;
        if (!activeSet.has(a.huisgenoot_id)) continue;
        if (!grouped.has(a.huisgenoot_id)) grouped.set(a.huisgenoot_id, []);
        grouped.get(a.huisgenoot_id).push(a.taak.naam);
      }
      for (const [hgId, taskNames] of grouped.entries()) {
        const taakTekst = formatTaskList(taskNames);
        const r = await sendPushToHousemate({
          huisgenootId: hgId,
          soort: 'maandag',
          weekMaandag: weekMonday,
          dedupKey: `maandag:${weekMonday}:${hgId}`,
          titel: `Huistaak vandaag: ${taakTekst}`,
          bericht: `Hoi ${nameMap[hgId] || ''}, vandaag heb je ${taakTekst}. Open de app voor de beschrijving en om af te vinken.`,
          url: '/',
          dryRun
        });
        dispatched.push({ soort: 'maandag', naam: nameMap[hgId], taak: taakTekst, ...r });
      }
    }

    // 2. Dinsdag (weekday === 2): 1 melding per persoon met alleen open taken; vuilnis kijkt naar maandagbeurt (A5, C2)
    if (nowParts.weekday === 2 && isAtOrAfter(nowParts, cfg.dinsdag_uur, 12)) {
      const groupedOpen = new Map();
      for (const a of weekData.assignments) {
        if (a.taak.is_vrij) continue;
        if (!activeSet.has(a.huisgenoot_id)) continue;
        if (useBeurt) {
          const beurt = a.taak.is_vuilnis ? 'maandag' : 'enkel';
          const bs = beurtMap[`${a.taak.id}:${beurt}`];
          if (bs && isDoneOrExempt(bs.status)) continue;
        } else {
          const st = statusMap[a.huisgenoot_id];
          if (st && isDoneOrExempt(st.status)) continue;
        }
        if (!groupedOpen.has(a.huisgenoot_id)) groupedOpen.set(a.huisgenoot_id, []);
        groupedOpen.get(a.huisgenoot_id).push(a.taak.naam);
      }
      for (const [hgId, openNames] of groupedOpen.entries()) {
        const taakTekst = formatTaskList(openNames);
        const plural = openNames.length > 1;
        const r = await sendPushToHousemate({
          huisgenootId: hgId,
          soort: 'dinsdag_herinnering',
          weekMaandag: weekMonday,
          dedupKey: `dinsdag:${weekMonday}:${hgId}`,
          titel: `Herinnering: ${taakTekst}`,
          bericht: plural
            ? `Je hebt ${taakTekst} nog niet afgevinkt. Doe de taken of vink ze af in de app.`
            : `Je hebt ${taakTekst} nog niet afgevinkt. Doe de taak of vink hem af in de app.`,
          url: '/',
          dryRun
        });
        dispatched.push({ soort: 'dinsdag_herinnering', naam: nameMap[hgId], taak: taakTekst, ...r });
      }
    }

    // 3. Vrijdag (weekday === 5): alleen de persoon met vuilnis, niet als vrijdagbeurt al gedaan of vrijgesteld is (C3)
    if (nowParts.weekday === 5 && isAtOrAfter(nowParts, cfg.vrijdag_uur, 9) && weekData.vuilnisId && activeSet.has(weekData.vuilnisId)) {
      const vuilnisTaak = (taken || []).find((t) => t.is_vuilnis);
      let skipFriday = false;
      if (useBeurt && vuilnisTaak) {
        const bs = beurtMap[`${vuilnisTaak.id}:vrijdag`];
        skipFriday = !!(bs && isDoneOrExempt(bs.status));
      } else {
        const st = statusMap[weekData.vuilnisId];
        skipFriday = !!(st && st.status === 'vrijgesteld');
      }
      if (!skipFriday) {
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

    // 3b. Zaterdag (weekday === 6): herinnering als de vrijdagbeurt van de vorige week nog open staat (C4, C5)
    if (nowParts.weekday === 6 && isAtOrAfter(nowParts, cfg.vrijdag_uur, 9) && hasBeurtTable) {
      const prevMonday = engine.addDays(weekMonday, -7);
      if (!r08Startweek || prevMonday >= r08Startweek) {
        const [prevWeekRuilen, prevOverdrachten, prevBeurtStatussen] = await Promise.all([
          supabaseFetch(`/rest/v1/sd_taak_ruilen?week_maandag=eq.${prevMonday}&ongedaan_op=is.null&select=*`),
          supabaseFetch(`/rest/v1/sd_taak_overdrachten?week_maandag=eq.${prevMonday}&ongedaan_op=is.null&select=*`).catch(() => []),
          supabaseFetch(`/rest/v1/sd_taak_beurt_statussen?week_maandag=eq.${prevMonday}&select=*`)
        ]);
        const prevWeekData = engine.computeWeekAssignments({
          startMonday: cfg.start_maandag,
          orderIds: cfg.huisgenoot_volgorde || [],
          taken: taken || [],
          vasteRuilen: vasteRuilen || [],
          weekRuilen: prevWeekRuilen || [],
          overdrachten: prevOverdrachten || [],
          weekMonday: prevMonday
        });
        const vuilnisTaak = (taken || []).find((t) => t.is_vuilnis);
        const prevVuilnisId = prevWeekData.vuilnisId;
        if (prevVuilnisId && activeSet.has(prevVuilnisId) && vuilnisTaak) {
          const prevVr = (prevBeurtStatussen || []).find(
            (bs) => bs.taak_id === vuilnisTaak.id && bs.beurt === 'vrijdag'
          );
          if (!prevVr || !isDoneOrExempt(prevVr.status)) {
            const r = await sendPushToHousemate({
              huisgenootId: prevVuilnisId,
              soort: 'zaterdag_vuilnis',
              weekMaandag: prevMonday,
              dedupKey: `zaterdag:${prevMonday}:${prevVuilnisId}`,
              titel: 'Herinnering: vuilnis van vrijdag',
              bericht: `Hoi ${nameMap[prevVuilnisId] || ''}, je hebt vuilnis van vrijdag nog niet afgevinkt. Dat kan nog t/m zondag in de app.`,
              url: '/',
              dryRun
            });
            dispatched.push({ soort: 'zaterdag_vuilnis', naam: nameMap[prevVuilnisId], taak: 'vuilnis', ...r });
          }
        }
      }
    }

    // 4. Dagelijkse meldingen (Josse, 10 dec 2026): de 7-dagenherinnering voor huisactiviteiten is vervallen.
    const activeIds = (huisgenoten || []).map((h) => h.id);

    // 4a. Datumprikkers met deadline (E7: 1 dag vóór deadline), vanaf 17:00 Amsterdam
    if (isAtOrAfter(nowParts, PRIKKER_UUR, 17)) {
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
    }

    // 4b. Verjaardagen (r04 C4, C5, H5), vanaf 10:00 Amsterdam
    if (nowParts.hour >= 10) {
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
