const { supabaseFetch } = require('../_push-helper');
const engine = require('../../public/js/rooster-engine');
const r01Logic = require('../../public/js/activiteit-kosten');
const r04Logica = require('../../public/js/r04-logica');
const r05Logica = require('../../public/js/r05-logica');

function icsEscape(str) {
  return String(str == null ? '' : str)
    .replace(/\\/g, '\\\\')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,')
    .replace(/\r?\n/g, '\\n');
}

function toIcsDate(dateStr) {
  return String(dateStr).replace(/-/g, '');
}

function toIcsDateTime(dateStr, hhmm) {
  const clean = String(hhmm || '09:00').replace(':', '');
  return `${toIcsDate(dateStr)}T${clean.padEnd(4, '0')}00`;
}

function formatUtcStamp(dateObj) {
  const d = dateObj || new Date();
  const p = (n) => String(n).padStart(2, '0');
  return (
    d.getUTCFullYear() +
    p(d.getUTCMonth() + 1) +
    p(d.getUTCDate()) +
    'T' +
    p(d.getUTCHours()) +
    p(d.getUTCMinutes()) +
    p(d.getUTCSeconds()) +
    'Z'
  );
}

// Vouwt regels op max. 75 bytes (RFC 5545), zonder een teken (bijv. é of een
// emoji) doormidden te knippen. Vervolgregels beginnen met een spatie.
function foldLine(line) {
  const parts = [];
  let current = '';
  let currentBytes = 0;
  const limit = 75;
  for (const ch of String(line)) {
    const chBytes = Buffer.byteLength(ch, 'utf8');
    if (currentBytes + chBytes > limit) {
      parts.push(current);
      current = ' ';
      currentBytes = 1;
    }
    current += ch;
    currentBytes += chBytes;
  }
  parts.push(current);
  return parts.join('\r\n');
}

function buildIcsCalendar({
  huisgenootId,
  prefs,
  currentMonday,
  actStart,
  actEnd,
  cfg,
  taken,
  vasteRuilen,
  weekRuilen,
  overdrachten,
  activiteiten,
  genodigden,
  huisgenoten,
  eetpolls,
  eetpollAntwoorden,
  woonkamerReserveringen,
  dtstamp
}) {
  const normalizedPrefs = r05Logica.normalizeAgendaPrefs(prefs);
  const stamp = dtstamp || formatUtcStamp(new Date());

  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Huize Simba//Dashboard Agenda//NL',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'X-WR-CALNAME:Huize Simba',
    'X-WR-TIMEZONE:Europe/Amsterdam',
    // Verzoek aan agenda-apps om elk uur te verversen (Apple volgt dit, Google niet)
    'REFRESH-INTERVAL;VALUE=DURATION:PT1H',
    'X-PUBLISHED-TTL:PT1H',
    'BEGIN:VTIMEZONE',
    'TZID:Europe/Amsterdam',
    'BEGIN:STANDARD',
    'DTSTART:19701025T030000',
    'RRULE:FREQ=YEARLY;BYMONTH=10;BYDAY=-1SU',
    'TZOFFSETFROM:+0200',
    'TZOFFSETTO:+0100',
    'TZNAME:CET',
    'END:STANDARD',
    'BEGIN:DAYLIGHT',
    'DTSTART:19700329T020000',
    'RRULE:FREQ=YEARLY;BYMONTH=3;BYDAY=-1SU',
    'TZOFFSETFROM:+0100',
    'TZOFFSETTO:+0200',
    'TZNAME:CEST',
    'END:DAYLIGHT',
    'END:VTIMEZONE'
  ];

  // 1. Persoonlijk: Eigen huistaken (-2 t/m +26 weken) op hun uitvoerdagen
  if (normalizedPrefs.huistaak && cfg && Array.isArray(taken) && taken.length > 0 && currentMonday) {
    for (let w = -2; w <= 26; w++) {
      const wm = engine.addDays(currentMonday, w * 7);
      const weekData = engine.computeWeekAssignments({
        startMonday: cfg.start_maandag,
        orderIds: cfg.huisgenoot_volgorde || [],
        taken,
        vasteRuilen: vasteRuilen || [],
        weekRuilen: weekRuilen || [],
        overdrachten: overdrachten || [],
        weekMonday: wm
      });

      const myTasks = (weekData.byPersonTasks && weekData.byPersonTasks[huisgenootId]) || [];
      for (const assign of myTasks) {
        const taak = assign.taak;
        if (!taak || taak.is_vrij) continue;
        const uitvoerdagen = Array.isArray(taak.uitvoerdagen) && taak.uitvoerdagen.length
          ? taak.uitvoerdagen
          : (taak.is_vuilnis ? [1, 5] : [1]);
        const dates = engine.getTaskDatesForWeek(wm, uitvoerdagen);

        const descLines = Array.isArray(taak.beschrijving)
          ? taak.beschrijving.map((l) => `- ${l}`).join('\n')
          : '';

        for (const d of dates) {
          const isFridayVuilnis = taak.is_vuilnis && d.weekday === 5;
          const summary = isFridayVuilnis
            ? 'Vuilnis wegbrengen (Huize Simba)'
            : `Huistaak: ${taak.naam}`;
          const nextDay = engine.addDays(d.dateStr, 1);

          lines.push('BEGIN:VEVENT');
          lines.push(foldLine(`UID:sd-taak-${wm}-${taak.slug || taak.id}-d${d.weekday}@huizesimba`));
          lines.push(`DTSTAMP:${stamp}`);
          lines.push(`DTSTART;VALUE=DATE:${toIcsDate(d.dateStr)}`);
          lines.push(`DTEND;VALUE=DATE:${toIcsDate(nextDay)}`);
          lines.push(foldLine(`SUMMARY:${icsEscape(summary)}`));
          if (descLines) {
            lines.push(foldLine(`DESCRIPTION:${icsEscape(descLines)}`));
          }
          lines.push('CATEGORIES:Huistaak');
          lines.push('END:VEVENT');
        }
      }
    }
  }

  // 2. Huis: Huisactiviteiten waarvoor deze huisgenoot is uitgenodigd
  if (normalizedPrefs.huisactiviteiten) {
    const genPerActiviteit = {};
    for (const g of (genodigden || [])) {
      (genPerActiviteit[g.activiteit_id] = genPerActiviteit[g.activiteit_id] || []).push(g.huisgenoot_id);
    }
    for (const act of (activiteiten || [])) {
      const actMetGenodigden = { ...act, genodigden: genPerActiviteit[act.id] || [] };
      if (!r01Logic.isInvitedToActivity(actMetGenodigden, huisgenootId)) continue;
      lines.push('BEGIN:VEVENT');
      lines.push(foldLine(`UID:sd-act-${act.id}@huizesimba`));
      lines.push(`DTSTAMP:${stamp}`);
      if (act.hele_dag || !act.start_tijd) {
        const nextDay = engine.addDays(act.datum, 1);
        lines.push(`DTSTART;VALUE=DATE:${toIcsDate(act.datum)}`);
        lines.push(`DTEND;VALUE=DATE:${toIcsDate(nextDay)}`);
      } else {
        const endTijd = act.eind_tijd || act.start_tijd;
        lines.push(`DTSTART;TZID=Europe/Amsterdam:${toIcsDateTime(act.datum, act.start_tijd)}`);
        lines.push(`DTEND;TZID=Europe/Amsterdam:${toIcsDateTime(act.datum, endTijd)}`);
      }
      lines.push(foldLine(`SUMMARY:${icsEscape(act.titel)}`));
      if (act.locatie) {
        lines.push(foldLine(`LOCATION:${icsEscape(act.locatie)}`));
      }
      if (act.omschrijving) {
        lines.push(foldLine(`DESCRIPTION:${icsEscape(act.omschrijving)}`));
      }
      lines.push('CATEGORIES:Huisactiviteit');
      lines.push('END:VEVENT');
    }
  }

  const hgMap = {};
  for (const h of (huisgenoten || [])) {
    if (h && h.id) hgMap[h.id] = h;
  }

  // 3. Huis: Samen eten en woonkamer
  if (normalizedPrefs.samen_eten_woonkamer) {
    const jaCountByPoll = {};
    for (const ans of (eetpollAntwoorden || [])) {
      if (ans && ans.poll_id && ans.status === 'ja') {
        jaCountByPoll[ans.poll_id] = (jaCountByPoll[ans.poll_id] || 0) + 1;
      }
    }

    for (const poll of (eetpolls || [])) {
      if (!poll || !poll.datum) continue;
      const nextDay = engine.addDays(poll.datum, 1);
      const makerNaam = (hgMap[poll.maker_id] && hgMap[poll.maker_id].naam) || 'Huisgenoot';
      const jaCount = typeof jaCountByPoll[poll.id] === 'number'
        ? jaCountByPoll[poll.id]
        : (Array.isArray(poll.antwoorden) ? poll.antwoorden.filter((a) => a && a.status === 'ja').length : 0);
      const watClean = String(poll.wat || '').trim();
      const summary = watClean ? `Samen eten: ${watClean}` : 'Samen eten (Huize Simba)';
      const desc = `Aangemaakt door ${makerNaam} · ${jaCount} eten mee.`;

      lines.push('BEGIN:VEVENT');
      lines.push(foldLine(`UID:sd-eetpoll-${poll.id}@huizesimba`));
      lines.push(`DTSTAMP:${stamp}`);
      lines.push(`DTSTART;VALUE=DATE:${toIcsDate(poll.datum)}`);
      lines.push(`DTEND;VALUE=DATE:${toIcsDate(nextDay)}`);
      lines.push(foldLine(`SUMMARY:${icsEscape(summary)}`));
      lines.push(foldLine(`DESCRIPTION:${icsEscape(desc)}`));
      lines.push('CATEGORIES:Samen eten');
      lines.push('END:VEVENT');
    }

    for (const res of (woonkamerReserveringen || [])) {
      if (!res || !res.datum || !res.start_tijd || !res.eind_tijd) continue;
      const makerNaam = (hgMap[res.maker_id] && hgMap[res.maker_id].naam) || 'Huisgenoot';
      const nextDay = r04Logica.resolveNextDay(res.start_tijd, res.eind_tijd, res.eind_volgende_dag);
      const endDate = nextDay ? engine.addDays(res.datum, 1) : res.datum;

      lines.push('BEGIN:VEVENT');
      lines.push(foldLine(`UID:sd-woonkamer-${res.id}@huizesimba`));
      lines.push(`DTSTAMP:${stamp}`);
      lines.push(`DTSTART;TZID=Europe/Amsterdam:${toIcsDateTime(res.datum, res.start_tijd)}`);
      lines.push(`DTEND;TZID=Europe/Amsterdam:${toIcsDateTime(endDate, res.eind_tijd)}`);
      lines.push(foldLine(`SUMMARY:${icsEscape(`Woonkamer: ${makerNaam}`)}`));
      lines.push('LOCATION:Woonkamer');
      if (res.omschrijving) {
        lines.push(foldLine(`DESCRIPTION:${icsEscape(res.omschrijving)}`));
      }
      lines.push('CATEGORIES:Woonkamer');
      lines.push('END:VEVENT');
    }
  }

  // 4. Huis: Verjaardagen (alle actieve huisgenoten, incl. 29 feb -> 28 feb buiten schrikkeljaar)
  if (normalizedPrefs.verjaardagen && actStart && actEnd) {
    const birthdays = r04Logica.getBirthdaysInRange(huisgenoten || [], actStart, actEnd);
    for (const item of birthdays) {
      const h = item.huisgenoot;
      if (!h || !h.id) continue;
      const nextDay = engine.addDays(item.datum, 1);
      const yr = item.datum.slice(0, 4);
      lines.push('BEGIN:VEVENT');
      lines.push(foldLine(`UID:sd-verjaardag-${yr}-${h.id}@huizesimba`));
      lines.push(`DTSTAMP:${stamp}`);
      lines.push(`DTSTART;VALUE=DATE:${toIcsDate(item.datum)}`);
      lines.push(`DTEND;VALUE=DATE:${toIcsDate(nextDay)}`);
      lines.push(foldLine(`SUMMARY:${icsEscape(`${h.naam} is jarig`)}`));
      lines.push(foldLine(`DESCRIPTION:${icsEscape(`Vandaag is ${h.naam} jarig! (Huize Simba)`)}`));
      lines.push('CATEGORIES:Verjaardag');
      lines.push('END:VEVENT');
    }
  }

  lines.push('END:VCALENDAR');
  return lines.join('\r\n') + '\r\n';
}

async function handler(req, res) {
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    return res.status(405).send('Method Not Allowed');
  }

  try {
    let rawToken = String((req.query && req.query.token) || '').trim();
    if (rawToken.toLowerCase().endsWith('.ics')) {
      rawToken = rawToken.slice(0, -4);
    }
    if (!rawToken || !/^[a-f0-9]{16,128}$/i.test(rawToken)) {
      return res.status(404).send('Agenda niet gevonden.');
    }

    const tokenRows = await supabaseFetch(
      `/rest/v1/sd_agenda_tokens?token=eq.${encodeURIComponent(rawToken)}&select=*`
    );
    if (!Array.isArray(tokenRows) || tokenRows.length === 0) {
      return res.status(404).send('Ongeldige agendaroute.');
    }

    const tokenRow = tokenRows[0];
    const huisgenootId = tokenRow.huisgenoot_id;
    const prefs = r05Logica.normalizeAgendaPrefs(tokenRow);

    const nowParts = engine.getAmsterdamDateParts();
    const currentMonday = engine.getTaskWeekMonday(nowParts.dateStr);
    const startRange = engine.addDays(currentMonday, -14);
    const endRange = engine.addDays(currentMonday, 26 * 7);
    const actStart = engine.addDays(nowParts.dateStr, -30);
    const actEnd = engine.addDays(nowParts.dateStr, 365);

    const empty = Promise.resolve([]);
    const [
      cfgRows,
      taken,
      vasteRuilen,
      weekRuilen,
      overdrachten,
      activiteiten,
      genodigden,
      huisgenoten,
      eetpolls,
      eetpollAntwoorden,
      woonkamerReserveringen
    ] = await Promise.all([
      prefs.huistaak ? supabaseFetch('/rest/v1/sd_rooster_config?id=eq.1&select=*') : empty,
      prefs.huistaak ? supabaseFetch('/rest/v1/sd_huistaken?select=*&order=volgorde.asc') : empty,
      prefs.huistaak ? supabaseFetch('/rest/v1/sd_vaste_ruilen?select=*') : empty,
      prefs.huistaak ? supabaseFetch(`/rest/v1/sd_taak_ruilen?ongedaan_op=is.null&week_maandag=gte.${startRange}&week_maandag=lte.${endRange}&select=*`) : empty,
      prefs.huistaak ? supabaseFetch(`/rest/v1/sd_taak_overdrachten?ongedaan_op=is.null&week_maandag=gte.${startRange}&week_maandag=lte.${endRange}&select=*`) : empty,
      prefs.huisactiviteiten ? supabaseFetch(`/rest/v1/sd_activiteiten?datum=gte.${actStart}&datum=lte.${actEnd}&select=*&order=datum.asc`) : empty,
      prefs.huisactiviteiten ? supabaseFetch('/rest/v1/sd_activiteit_genodigden?select=activiteit_id,huisgenoot_id') : empty,
      (prefs.samen_eten_woonkamer || prefs.verjaardagen)
        ? supabaseFetch('/rest/v1/sd_huisgenoten?actief=eq.true&select=id,naam,verjaardag_dag,verjaardag_maand')
        : empty,
      prefs.samen_eten_woonkamer
        ? supabaseFetch(`/rest/v1/sd_eetpolls?datum=gte.${actStart}&datum=lte.${actEnd}&select=*&order=datum.asc`)
        : empty,
      prefs.samen_eten_woonkamer
        ? supabaseFetch('/rest/v1/sd_eetpoll_antwoorden?select=poll_id,huisgenoot_id,status')
        : empty,
      prefs.samen_eten_woonkamer
        ? supabaseFetch(`/rest/v1/sd_woonkamer_reserveringen?datum=gte.${actStart}&datum=lte.${actEnd}&select=*&order=datum.asc,start_tijd.asc`)
        : empty
    ]);

    const cfg = Array.isArray(cfgRows) && cfgRows[0] ? cfgRows[0] : null;
    const body = buildIcsCalendar({
      huisgenootId,
      prefs,
      currentMonday,
      actStart,
      actEnd,
      cfg,
      taken,
      vasteRuilen,
      weekRuilen,
      overdrachten,
      activiteiten,
      genodigden,
      huisgenoten,
      eetpolls,
      eetpollAntwoorden,
      woonkamerReserveringen
    });

    res.setHeader('Content-Type', 'text/calendar; charset=utf-8');
    res.setHeader('Content-Disposition', 'inline; filename="huize-simba.ics"');
    res.setHeader('Cache-Control', 'no-cache, max-age=60');
    return res.status(200).send(body);
  } catch (err) {
    return res.status(500).send('Kon agenda niet opbouwen.');
  }
}

module.exports = handler;
module.exports.foldLine = foldLine;
module.exports.buildIcsCalendar = buildIcsCalendar;
