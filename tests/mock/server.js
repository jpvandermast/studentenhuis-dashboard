'use strict';

/**
 * Lokale mock-server voor studentenhuis-dashboard (Huize Simba) — zonder externe dependencies.
 * Starten: node tests/mock/server.js (standaard poort 4173, of MOCK_PORT=xxxx)
 *
 * Rollen via queryparameter:
 * - ?mock_role=huisgenoot          (Josse, mobiel, verjaardag ingevuld)
 * - ?mock_role=huisgenoot_nieuw    (Eline, mobiel, zonder verjaardag -> C1-popup)
 * - ?mock_role=huisgenoot_inactief (Inactieve huisgenoot, mobiel -> geen belletje/meldingen)
 * - ?mock_role=ipad                (gedeelde huis-iPad, geen persoonlijke login)
 * - ?mock_role=admin               (admin op MacBook-beheerweergave)
 * Thema via queryparameter: ?theme=dark | ?theme=light
 * Reset seed-data via POST /__mock/reset
 */

const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const engine = require('../../public/js/rooster-engine');
const kosten = require('../../public/js/activiteit-kosten');
const { buildIcsCalendar } = require('../../api/agenda/[token].js');

const PORT = parseInt(process.env.MOCK_PORT || '4173', 10);
const PUBLIC_DIR = path.join(__dirname, '..', '..', 'public');

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.woff2': 'font/woff2',
  '.ico': 'image/x-icon'
};

function amsterdamDateStr(offsetDays = 0) {
  const d = new Date(Date.now() + offsetDays * 86400 * 1000);
  const fmt = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Europe/Amsterdam',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  });
  return fmt.format(d);
}

function getMondayOf(dateStr) {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  const dow = dt.getUTCDay();
  const diff = dow === 0 ? -6 : (1 - dow);
  dt.setUTCDate(dt.getUTCDate() + diff);
  return dt.toISOString().slice(0, 10);
}

function createInitialDb() {
  const today = amsterdamDateStr(0);
  const tomorrow = amsterdamDateStr(1);
  const dayAfter = amsterdamDateStr(2);
  const nextWeek = amsterdamDateStr(7);
  const currentMonday = getMondayOf(today);
  const nowIso = new Date().toISOString();
  const twoHoursAgoIso = new Date(Date.now() - 2 * 3600 * 1000).toISOString();
  const thirtyHoursAgoIso = new Date(Date.now() - 30 * 3600 * 1000).toISOString();

  const huisgenoten = [
    { id: 'hg-eline', naam: 'Eline', kleur: '#D96B27', volgorde: 1, actief: true, verjaardag_dag: null, verjaardag_maand: null },
    { id: 'hg-annabel', naam: 'Annabel', kleur: '#C85A7C', volgorde: 2, actief: true, verjaardag_dag: 29, verjaardag_maand: 2 },
    { id: 'hg-aimee', naam: 'Aimee', kleur: '#4CAF72', volgorde: 3, actief: true, verjaardag_dag: 12, verjaardag_maand: 4 },
    { id: 'hg-josse', naam: 'Josse', kleur: '#3F83A8', volgorde: 4, actief: true, verjaardag_dag: 14, verjaardag_maand: 5 },
    { id: 'hg-laurens', naam: 'Laurens', kleur: '#D99B26', volgorde: 5, actief: true, verjaardag_dag: 22, verjaardag_maand: 7 },
    { id: 'hg-lars', naam: 'Lars', kleur: '#2F9E8F', volgorde: 6, actief: true, verjaardag_dag: 3, verjaardag_maand: 9 },
    { id: 'hg-melchior', naam: 'Melchior', kleur: '#5D9B59', volgorde: 7, actief: true, verjaardag_dag: 18, verjaardag_maand: 11 },
    { id: 'hg-jesse', naam: 'Jesse', kleur: '#C98A3A', volgorde: 8, actief: true, verjaardag_dag: 7, verjaardag_maand: 1 },
    { id: 'hg-bastiaan', naam: 'Bastiaan', kleur: '#B5633F', volgorde: 9, actief: true, verjaardag_dag: 25, verjaardag_maand: 6 },
    { id: 'hg-sophie', naam: 'Sophie', kleur: '#6B8E7A', volgorde: 10, actief: true, verjaardag_dag: 19, verjaardag_maand: 8 },
    { id: 'hg-dagmar', naam: 'Dagmar', kleur: '#A67C52', volgorde: 11, actief: true, verjaardag_dag: 30, verjaardag_maand: 10 },
    { id: 'hg-inactief', naam: 'Inactief', kleur: '#8C8277', volgorde: 99, actief: false, verjaardag_dag: null, verjaardag_maand: null }
  ];

  // Zet 1 jarige vandaag zodat Maand & Lijst direct een verjaardag tonen op vandaag
  const [, tMon, tDay] = today.split('-').map(Number);
  huisgenoten[2].verjaardag_dag = tDay;
  huisgenoten[2].verjaardag_maand = tMon;

  const accounts = huisgenoten.map((h) => ({
    huisgenoot_id: h.id,
    email: h.naam.toLowerCase() + '@huizesimba.nl',
    user_id: 'uid-' + h.id,
    has_auth_user: true,
    push_count: 1
  }));

  const producten = [
    { id: 'prod-bier', naam: 'Bier', prijs_centen: 75, voorraad: 48, lage_voorraad_drempel: 12, standaard_verpakking: 24, is_standaard: true, volgorde: 1, actief: true },
    { id: 'prod-fris', naam: 'Fris', prijs_centen: 100, voorraad: 24, lage_voorraad_drempel: 8, standaard_verpakking: 12, is_standaard: false, volgorde: 2, actief: true }
  ];

  const taken = [
    { slug: 'keuken-1', naam: 'keuken 1', is_vrij: false, is_checker: false, is_vuilnis: false, volgorde: 0, uitvoerdagen: [1], beschrijving: ['aanrecht', 'fornuis'] },
    { slug: 'keuken-2', naam: 'keuken 2', is_vrij: false, is_checker: false, is_vuilnis: false, volgorde: 1, uitvoerdagen: [1], beschrijving: ['koelkast', 'tafels'] },
    { slug: 'vrij-1', naam: 'VRIJ', is_vrij: true, is_checker: false, is_vuilnis: false, volgorde: 2, uitvoerdagen: [1], beschrijving: [] },
    { slug: 'woonkamer', naam: 'woonkamer', is_vrij: false, is_checker: false, is_vuilnis: false, volgorde: 3, uitvoerdagen: [1], beschrijving: ['stofzuigen', 'dweilen'] },
    { slug: 'wc', naam: 'WC', is_vrij: false, is_checker: false, is_vuilnis: false, volgorde: 4, uitvoerdagen: [1], beschrijving: ['wc potten schrobben'] },
    { slug: 'vrij-2', naam: 'VRIJ', is_vrij: true, is_checker: false, is_vuilnis: false, volgorde: 5, uitvoerdagen: [1], beschrijving: [] },
    { slug: 'badkamer', naam: 'badkamer', is_vrij: false, is_checker: false, is_vuilnis: false, volgorde: 6, uitvoerdagen: [1], beschrijving: ['douche', 'vloer'] },
    { slug: 'gangen', naam: 'gangen', is_vrij: false, is_checker: false, is_vuilnis: false, volgorde: 7, uitvoerdagen: [1], beschrijving: ['gangen stofzuigen'] },
    { slug: 'vrij-3', naam: 'VRIJ', is_vrij: true, is_checker: false, is_vuilnis: false, volgorde: 8, uitvoerdagen: [1], beschrijving: [] },
    { slug: 'vuilnis', naam: 'vuilnis', is_vrij: false, is_checker: false, is_vuilnis: true, volgorde: 9, uitvoerdagen: [1, 5], beschrijving: ['vuilniszakken op vrijdag', 'alle vuilnis op maandag'] },
    { slug: 'checker', naam: 'checker', is_vrij: false, is_checker: true, is_vuilnis: false, volgorde: 10, uitvoerdagen: [1], beschrijving: ['controleren'] }
  ];

  const activiteiten = [
    {
      id: 'act-1',
      titel: 'Huisavond',
      datum: nextWeek,
      hele_dag: false,
      start_tijd: '20:30',
      eind_tijd: '23:30',
      locatie: 'Woonkamer',
      omschrijving: 'Gezellige huisavond met spelletjes.',
      voor_iedereen: true,
      gemaakt_door_id: 'hg-aimee',
      genodigden: huisgenoten.map((h) => h.id),
      aanwezigheid: [{ huisgenoot_id: 'hg-aimee', status: 'ja', geantwoord_op: nowIso }],
      niet_drinkers: []
    },
    {
      // Al begonnen en nog open: hier past de beheerder achteraf aan (ronde 07).
      id: 'act-2',
      titel: 'Borrel',
      datum: amsterdamDateStr(-1),
      hele_dag: false,
      start_tijd: '21:00',
      eind_tijd: null,
      locatie: 'Woonkamer',
      omschrijving: null,
      voor_iedereen: false,
      gemaakt_door_id: 'hg-lars',
      genodigden: ['hg-aimee', 'hg-josse', 'hg-lars', 'hg-jesse', 'hg-sophie'],
      aanwezigheid: [
        { huisgenoot_id: 'hg-aimee', status: 'nee', geantwoord_op: nowIso },
        { huisgenoot_id: 'hg-josse', status: 'ja', geantwoord_op: nowIso },
        { huisgenoot_id: 'hg-lars', status: 'ja', geantwoord_op: nowIso },
        { huisgenoot_id: 'hg-jesse', status: 'ja', geantwoord_op: nowIso }
      ],
      niet_drinkers: []
    },
    {
      // In een afgesloten maand: alleen lezen.
      id: 'act-3',
      titel: 'Novemberborrel',
      datum: '2026-11-14',
      hele_dag: false,
      start_tijd: '20:00',
      eind_tijd: null,
      locatie: null,
      omschrijving: null,
      voor_iedereen: true,
      gemaakt_door_id: 'hg-lars',
      genodigden: huisgenoten.filter((h) => h.actief).map((h) => h.id),
      aanwezigheid: ['hg-josse', 'hg-lars'].map((id) => ({ huisgenoot_id: id, status: 'ja', geantwoord_op: nowIso })),
      niet_drinkers: []
    },
    {
      id: 'act-4',
      titel: 'Filmavond',
      datum: dayAfter,
      hele_dag: false,
      start_tijd: '19:00',
      eind_tijd: null,
      locatie: null,
      omschrijving: null,
      voor_iedereen: true,
      gemaakt_door_id: 'hg-sophie',
      genodigden: huisgenoten.filter((h) => h.actief).map((h) => h.id),
      aanwezigheid: [{ huisgenoot_id: 'hg-josse', status: 'ja', geantwoord_op: nowIso }],
      niet_drinkers: []
    }
  ];

  const eetpolls = [
    {
      id: 'poll-1',
      datum: tomorrow,
      wat: 'Pasta pesto',
      maker_id: 'hg-aimee',
      bron: 'telefoon',
      created_at: nowIso,
      antwoorden: [
        { huisgenoot_id: 'hg-aimee', status: 'ja', updated_at: nowIso },
        { huisgenoot_id: 'hg-lars', status: 'misschien', updated_at: nowIso }
      ]
    },
    {
      id: 'poll-2',
      datum: dayAfter,
      wat: 'Curry',
      maker_id: 'hg-sophie',
      bron: 'telefoon',
      created_at: nowIso,
      antwoorden: [{ huisgenoot_id: 'hg-josse', status: 'ja', updated_at: nowIso }]
    }
  ];

  const woonkamerReserveringen = [
    {
      id: 'wk-1',
      datum: dayAfter,
      start_tijd: '20:00',
      eind_tijd: '23:00',
      eind_volgende_dag: false,
      omschrijving: 'Studiegroepje met 5 mensen, daarna vrij',
      maker_id: 'hg-lars',
      bron: 'telefoon',
      created_at: nowIso
    }
  ];

  const boodschappen = [
    { id: 'shop-1', product: 'Afwasmiddel', aantal: 2, toegevoegd_door_id: 'hg-aimee', bron: 'telefoon', gekocht_op: null, gekocht_door_id: null, created_at: nowIso },
    { id: 'shop-2', product: 'Toiletpapier', aantal: 1, toegevoegd_door_id: 'hg-josse', bron: 'ipad', gekocht_op: null, gekocht_door_id: null, created_at: nowIso },
    { id: 'shop-3', product: 'Vuilniszakken', aantal: null, toegevoegd_door_id: 'hg-lars', bron: 'telefoon', gekocht_op: null, gekocht_door_id: null, created_at: nowIso },
    { id: 'shop-recent', product: 'Handzeep', aantal: 1, toegevoegd_door_id: 'hg-sophie', bron: 'telefoon', gekocht_op: twoHoursAgoIso, gekocht_door_id: 'hg-josse', created_at: twoHoursAgoIso },
    { id: 'shop-old', product: 'Oud item (>24u)', aantal: 1, toegevoegd_door_id: 'hg-lars', bron: 'telefoon', gekocht_op: thirtyHoursAgoIso, gekocht_door_id: 'hg-lars', created_at: thirtyHoursAgoIso }
  ];

  const meldingen = [
    {
      bron: 'taak',
      id: 'mel-1',
      huisgenoot_id: 'hg-josse',
      soort: 'maandag',
      titel: 'Huistaak vandaag: woonkamer',
      bericht: 'Hoi Josse, vandaag heb je woonkamer. Open de app voor de beschrijving en om af te vinken.',
      status: 'no_subscription',
      week_maandag: currentMonday,
      activiteit_id: null,
      prikker_id: null,
      eetpoll_id: null,
      gelezen_op: null,
      created_at: new Date(Date.now() - 8 * 60 * 1000).toISOString()
    },
    {
      bron: 'agenda',
      id: 'mel-2',
      huisgenoot_id: 'hg-josse',
      soort: 'eetpoll_nieuw',
      titel: 'Samen eten op morgen',
      bericht: 'Aimee vraagt wie er mee-eet (Pasta pesto). Geef je antwoord door in de app.',
      status: 'sent',
      week_maandag: null,
      activiteit_id: null,
      prikker_id: null,
      eetpoll_id: 'poll-1',
      gelezen_op: null,
      created_at: new Date(Date.now() - 45 * 60 * 1000).toISOString()
    },
    {
      bron: 'agenda',
      id: 'mel-3',
      huisgenoot_id: 'hg-josse',
      soort: 'verjaardag',
      titel: 'Vandaag is Aimee jarig',
      bericht: 'Vandaag is Aimee jarig! Feliciteer Aimee.',
      status: 'no_channel',
      week_maandag: null,
      activiteit_id: null,
      prikker_id: null,
      eetpoll_id: null,
      gelezen_op: null,
      created_at: new Date(Date.now() - 2 * 3600 * 1000).toISOString()
    },
    {
      bron: 'agenda',
      id: 'mel-4',
      huisgenoot_id: 'hg-josse',
      soort: 'activiteit_nieuw',
      titel: 'Nieuwe huisactiviteit: Huisavond',
      bericht: 'Nieuwe huisactiviteit: Huisavond. Ben je erbij?',
      status: 'sent',
      week_maandag: null,
      activiteit_id: 'act-1',
      prikker_id: null,
      eetpoll_id: null,
      gelezen_op: twoHoursAgoIso,
      created_at: new Date(Date.now() - 18 * 3600 * 1000).toISOString()
    },
    {
      bron: 'agenda',
      id: 'mel-5',
      huisgenoot_id: 'hg-josse',
      soort: 'prikker_nieuw',
      titel: 'Nieuwe datumprikker: Kerstdiner',
      bericht: 'Aimee heeft een datumprikker gemaakt: Kerstdiner. Geef je beschikbaarheid door.',
      status: 'sent',
      week_maandag: null,
      activiteit_id: null,
      prikker_id: 'pr-1',
      eetpoll_id: null,
      gelezen_op: twoHoursAgoIso,
      created_at: thirtyHoursAgoIso
    },
    {
      bron: 'taak',
      id: 'mel-6',
      huisgenoot_id: 'hg-josse',
      soort: 'ruilverzoek',
      titel: 'Ruilverzoek van Lars',
      bericht: 'Lars wil huistaken met je ruilen. Open de app om goed te keuren of af te wijzen.',
      status: 'sent',
      week_maandag: currentMonday,
      activiteit_id: null,
      prikker_id: null,
      eetpoll_id: null,
      gelezen_op: twoHoursAgoIso,
      created_at: new Date(Date.now() - 48 * 3600 * 1000).toISOString()
    },
    {
      bron: 'taak',
      id: 'mel-lars-1',
      huisgenoot_id: 'hg-lars',
      soort: 'maandag',
      titel: 'Huistaak vandaag: WC',
      bericht: 'Alleen voor Lars zichtbaar.',
      status: 'sent',
      week_maandag: currentMonday,
      activiteit_id: null,
      prikker_id: null,
      eetpoll_id: null,
      gelezen_op: null,
      created_at: nowIso
    }
  ];

  const agendaTokens = {
    'hg-josse': '0123456789abcdef0123456789abcdef'
  };
  const agendaVoorkeuren = {
    'hg-josse': {
      huisactiviteiten: true,
      samen_eten_woonkamer: false,
      verjaardagen: false,
      huistaak: true
    }
  };

  const bakSoorten = [
    { id: 'bs-riet', naam: 'Rietbak', invoertype: 'seconden', volgorde: 1, actief: true, created_at: nowIso },
    { id: 'bs-glas', naam: 'Glas', invoertype: 'seconden', volgorde: 2, actief: true, created_at: nowIso },
    { id: 'bs-ice', naam: 'Ice fles', invoertype: 'minuten_seconden', volgorde: 3, actief: true, created_at: nowIso },
    { id: 'bs-wijn', naam: 'Wijnfles', invoertype: 'minuten_seconden', volgorde: 4, actief: true, created_at: nowIso }
  ];

  const bakTijden = [
    { id: 'bt-1', soort_id: 'bs-riet', huisgenoot_id: 'hg-bastiaan', tienden: 31, ingevoerd_door: 'hg-bastiaan', bron: 'telefoon', aangemaakt_op: thirtyHoursAgoIso, verwijderd_op: null },
    { id: 'bt-2', soort_id: 'bs-riet', huisgenoot_id: 'hg-lars', tienden: 34, ingevoerd_door: 'hg-lars', bron: 'telefoon', aangemaakt_op: thirtyHoursAgoIso, verwijderd_op: null },
    { id: 'bt-3', soort_id: 'bs-riet', huisgenoot_id: 'hg-josse', tienden: 42, ingevoerd_door: 'hg-josse', bron: 'telefoon', aangemaakt_op: twoHoursAgoIso, verwijderd_op: null },
    { id: 'bt-4', soort_id: 'bs-riet', huisgenoot_id: 'hg-jesse', tienden: 58, ingevoerd_door: 'hg-jesse', bron: 'telefoon', aangemaakt_op: thirtyHoursAgoIso, verwijderd_op: null },
    { id: 'bt-5', soort_id: 'bs-riet', huisgenoot_id: 'hg-sophie', tienden: 61, ingevoerd_door: 'hg-sophie', bron: 'telefoon', aangemaakt_op: thirtyHoursAgoIso, verwijderd_op: null },
    { id: 'bt-6', soort_id: 'bs-glas', huisgenoot_id: 'hg-jesse', tienden: 19, ingevoerd_door: 'hg-jesse', bron: 'telefoon', aangemaakt_op: twoHoursAgoIso, verwijderd_op: null },
    { id: 'bt-7', soort_id: 'bs-glas', huisgenoot_id: 'hg-josse', tienden: 24, ingevoerd_door: 'hg-josse', bron: 'telefoon', aangemaakt_op: thirtyHoursAgoIso, verwijderd_op: null },
    { id: 'bt-8', soort_id: 'bs-ice', huisgenoot_id: 'hg-laurens', tienden: 684, ingevoerd_door: 'hg-laurens', bron: 'telefoon', aangemaakt_op: thirtyHoursAgoIso, verwijderd_op: null },
    { id: 'bt-del', soort_id: 'bs-riet', huisgenoot_id: 'hg-josse', tienden: 49, ingevoerd_door: 'hg-josse', bron: 'telefoon', aangemaakt_op: thirtyHoursAgoIso, verwijderd_op: twoHoursAgoIso }
  ];

  const anytimers = [
    { id: 'any-1', houder_id: 'hg-josse', op_id: 'hg-jesse', status: 'beschikbaar', reden: 'Gewonnen met pokeren', bron: 'telefoon', aangemaakt_op: thirtyHoursAgoIso, ingezet_op: null, afgerond_op: null },
    { id: 'any-2', houder_id: 'hg-josse', op_id: 'hg-jesse', status: 'beschikbaar', reden: 'Vaatwasser vergeten', bron: 'telefoon', aangemaakt_op: twoHoursAgoIso, ingezet_op: null, afgerond_op: null },
    { id: 'any-3', houder_id: 'hg-josse', op_id: 'hg-lars', status: 'beschikbaar', reden: null, bron: 'telefoon', aangemaakt_op: twoHoursAgoIso, ingezet_op: null, afgerond_op: null },
    { id: 'any-4', houder_id: 'hg-annabel', op_id: 'hg-josse', status: 'beschikbaar', reden: 'Te laat', bron: 'telefoon', aangemaakt_op: twoHoursAgoIso, ingezet_op: null, afgerond_op: null },
    { id: 'any-5', houder_id: 'hg-bastiaan', op_id: 'hg-josse', status: 'beschikbaar', reden: null, bron: 'telefoon', aangemaakt_op: twoHoursAgoIso, ingezet_op: null, afgerond_op: null },
    { id: 'any-6', houder_id: 'hg-josse', op_id: 'hg-laurens', status: 'ingezet', reden: 'Verloren met darten', bron: 'telefoon', aangemaakt_op: thirtyHoursAgoIso, ingezet_op: nowIso, afgerond_op: null },
    { id: 'any-7', houder_id: 'hg-josse', op_id: 'hg-dagmar', status: 'afgerond', reden: 'Oude afgeronde anytimer', bron: 'telefoon', aangemaakt_op: thirtyHoursAgoIso, ingezet_op: twoHoursAgoIso, afgerond_op: twoHoursAgoIso }
  ];

  const takenWithId = taken.map((t, idx) => Object.assign({ id: 'taak-' + idx }, t));
  const nextMonday = engine.addDays(currentMonday, 7);
  const week3Monday = engine.addDays(currentMonday, 21);

  const ruilverzoeken = [
    {
      id: 'rv-approved-1',
      aanvrager_id: 'hg-josse',
      ontvanger_id: 'hg-sophie',
      items: [
        { week_maandag: nextMonday, taak_id: 'taak-7', taak_naam: 'gangen', van_huisgenoot_id: 'hg-josse', naar_huisgenoot_id: 'hg-sophie' },
        { week_maandag: week3Monday, taak_id: 'taak-4', taak_naam: 'WC', van_huisgenoot_id: 'hg-sophie', naar_huisgenoot_id: 'hg-josse' }
      ],
      status: 'goedgekeurd',
      is_admin_ruil: false,
      created_at: thirtyHoursAgoIso,
      afgehandeld_op: twoHoursAgoIso
    },
    {
      id: 'rv-open-1',
      aanvrager_id: 'hg-lars',
      ontvanger_id: 'hg-josse',
      items: [
        { week_maandag: week3Monday, taak_id: 'taak-0', taak_naam: 'keuken 1', van_huisgenoot_id: 'hg-josse', naar_huisgenoot_id: 'hg-lars' },
        { week_maandag: week3Monday, taak_id: 'taak-9', taak_naam: 'vuilnis', van_huisgenoot_id: 'hg-lars', naar_huisgenoot_id: 'hg-josse' }
      ],
      status: 'open',
      is_admin_ruil: false,
      created_at: nowIso,
      afgehandeld_op: null
    }
  ];

  const overdrachten = [
    { id: 'ov-1', ruilverzoek_id: 'rv-approved-1', week_maandag: nextMonday, taak_id: 'taak-7', van_huisgenoot_id: 'hg-josse', naar_huisgenoot_id: 'hg-sophie', ongedaan_op: null, created_at: twoHoursAgoIso },
    { id: 'ov-2', ruilverzoek_id: 'rv-approved-1', week_maandag: week3Monday, taak_id: 'taak-4', van_huisgenoot_id: 'hg-sophie', naar_huisgenoot_id: 'hg-josse', ongedaan_op: null, created_at: twoHoursAgoIso }
  ];

  const prikkers = [
    {
      id: 'pr-1',
      titel: 'Kerstdiner',
      omschrijving: 'Samen kerstdiner plannen',
      maker_id: 'hg-aimee',
      deadline: dayAfter,
      status: 'open',
      voor_iedereen: true,
      gekozen_optie_id: null,
      genodigden: huisgenoten.filter((h) => h.actief).map((h) => h.id),
      opties: [
        { id: 'opt-1', datum: amsterdamDateStr(5), hele_dag: false, start_tijd: '19:00', eind_tijd: null, volgorde: 1 },
        { id: 'opt-2', datum: amsterdamDateStr(7), hele_dag: true, start_tijd: null, eind_tijd: null, volgorde: 2 }
      ],
      antwoorden: [
        { optie_id: 'opt-1', huisgenoot_id: 'hg-aimee', status: 'ja' },
        { optie_id: 'opt-2', huisgenoot_id: 'hg-aimee', status: 'misschien' },
        { optie_id: 'opt-1', huisgenoot_id: 'hg-lars', status: 'ja' }
      ]
    }
  ];

  const maandoverzichten = [
    {
      id: 'mo-2026-11',
      jaar: 2026,
      maand: 11,
      maand_sleutel: '2026-11',
      periode_start: '2026-10-31T23:00:00.000Z',
      periode_eind: '2026-11-30T23:00:00.000Z',
      totaal_aantal: 82,
      totaal_centen: 7790,
      product_totalen: [],
      wbw_tekst: 'OVERZICHT VOOR WIE BETAALT WAT — NOVEMBER 2026',
      groepsapp_tekst: 'Hoi allemaal! De turflijst van november 2026 is afgesloten:',
      afgesloten_op: thirtyHoursAgoIso,
      mail_status: 'sent',
      sheet_status: 'synced',
      activiteiten_overzicht: []
    }
  ];

  const maandoverzichtRegels = [
    ['hg-josse', 'Josse', 22, 2090],
    ['hg-lars', 'Lars', 28, 2660],
    ['hg-sophie', 'Sophie', 18, 1710],
    ['hg-aimee', 'Aimee', 14, 1330]
  ].map(([huisgenoot_id, huisgenoot_naam, totaal_aantal, totaal_centen], i) => ({
    id: 'mr-' + i, maandoverzicht_id: 'mo-2026-11', huisgenoot_id, huisgenoot_naam, totaal_aantal, totaal_centen, per_product: [],
    activiteiten_detail: i < 2 ? [{ activiteit_id: 'act-3', titel: 'Novemberborrel', datum: '2026-11-14', totaal_aantal: 10, totaal_centen: 750, deelnemers_aantal: 2, mijn_centen: 375 }] : []
  }));

  const voorraadMutaties = [
    { id: 'vm-1', product_id: 'prod-bier', aantal_delta: 24, nieuwe_voorraad: 48, bron: 'tablet', notitie: 'Krat erbij', created_at: twoHoursAgoIso },
    { id: 'vm-2', product_id: 'prod-fris', aantal_delta: -3, nieuwe_voorraad: 24, bron: 'admin', notitie: 'Geteld', created_at: thirtyHoursAgoIso }
  ];

  const maandafsluitingLogs = [
    { id: 'ml-1', maand_sleutel: '2026-11', actie: 'cron_close', status: 'success', details: 'Mail en sheet verstuurd.', created_at: thirtyHoursAgoIso }
  ];

  const persoonlijkeMailLogs = [
    { id: 'pml-1', maand_sleutel: '2026-11', huisgenoot_naam: 'Josse', status: 'sent', created_at: thirtyHoursAgoIso },
    { id: 'pml-2', maand_sleutel: '2026-11', huisgenoot_naam: 'Lars', status: 'sent', created_at: thirtyHoursAgoIso }
  ];

  return {
    today,
    currentMonday,
    huisgenoten,
    accounts,
    producten,
    maandoverzichten,
    maandoverzichtRegels,
    voorraadBijhouden: false,
    voorraadMutaties,
    maandafsluitingLogs,
    persoonlijkeMailLogs,
    taken: takenWithId,
    activiteiten,
    eetpolls,
    woonkamerReserveringen,
    boodschappen,
    meldingen,
    agendaTokens,
    agendaVoorkeuren,
    bakSoorten,
    bakTijden,
    anytimers,
    anytimerCorrecties: [],
    ruilverzoeken,
    overdrachten,
    weekRuilen: [],
    ruilAanpassingen: [],
    prikkers,
    statussen: [],
    r08Startweek: engine.addDays(currentMonday, -7),
    beurtStatussen: [],
    prijswijzigingen: [],
    prijsVolgnummer: 0,
    turven: [
      { id: 't-ongedaan', huisgenoot_id: 'hg-sophie', product_id: 'prod-bier', aantal: 2, prijs_centen: 75, bron: 'tablet', created_at: twoHoursAgoIso, ongedaan_op: nowIso },
      { id: 't-november', huisgenoot_id: null, activiteit_id: 'act-3', geturfd_door_id: 'hg-lars', product_id: 'prod-bier', aantal: 10, prijs_centen: 75, bron: 'tablet', created_at: '2026-11-14T20:00:00.000Z', ongedaan_op: null },
      { id: 't-borrel', huisgenoot_id: null, activiteit_id: 'act-2', geturfd_door_id: 'hg-lars', product_id: 'prod-bier', aantal: 7, prijs_centen: 75, bron: 'tablet', created_at: thirtyHoursAgoIso, ongedaan_op: null },
      { id: 't-activiteit', huisgenoot_id: null, activiteit_id: 'act-1', geturfd_door_id: 'hg-aimee', product_id: 'prod-bier', aantal: 4, prijs_centen: 75, bron: 'tablet', created_at: twoHoursAgoIso, ongedaan_op: null },
      { id: 't-1', huisgenoot_id: 'hg-josse', product_id: 'prod-bier', aantal: 6, prijs_centen: 75, bron: 'tablet', created_at: nowIso, ongedaan_op: null },
      { id: 't-2', huisgenoot_id: 'hg-josse', product_id: 'prod-fris', aantal: 1, prijs_centen: 100, bron: 'tablet', created_at: twoHoursAgoIso, ongedaan_op: null },
      { id: 't-3', huisgenoot_id: 'hg-eline', product_id: 'prod-bier', aantal: 12, prijs_centen: 75, bron: 'tablet', created_at: twoHoursAgoIso, ongedaan_op: null },
      { id: 't-4', huisgenoot_id: 'hg-laurens', product_id: 'prod-bier', aantal: 15, prijs_centen: 75, bron: 'offline', created_at: twoHoursAgoIso, ongedaan_op: null },
      { id: 't-correctie', huisgenoot_id: 'hg-lars', product_id: 'prod-bier', aantal: -1, prijs_centen: 75, bron: 'admin_correctie', notitie: 'Dubbel geturfd', created_at: twoHoursAgoIso, ongedaan_op: null },
      { id: 't-5', huisgenoot_id: 'hg-lars', product_id: 'prod-bier', aantal: 9, prijs_centen: 75, bron: 'tablet', created_at: twoHoursAgoIso, ongedaan_op: null }
    ],
    notificationEvents: []
  };
}

let db = createInitialDb();

function makeToken(role, hgId) {
  return 'mock-' + role + (hgId ? '-' + hgId : '');
}

function parseToken(authHeader) {
  const raw = String(authHeader || '').replace(/^Bearer\s+/i, '').trim();
  if (raw === 'mock-admin') return { isAdmin: true, userId: 'uid-admin', email: 'huizesimba1@gmail.com', huisgenootId: null };
  if (raw.startsWith('mock-hg-')) {
    const hgId = raw.slice('mock-'.length);
    const acc = db.accounts.find((a) => a.huisgenoot_id === hgId);
    return { isAdmin: false, userId: acc ? acc.user_id : 'uid-' + hgId, email: acc ? acc.email : '', huisgenootId: hgId };
  }
  return { isAdmin: false, userId: null, email: null, huisgenootId: null };
}

function buildUserSession(role) {
  if (role === 'admin') {
    const token = makeToken('admin');
    return {
      deviceMode: 'macbook',
      session: {
        access_token: token,
        refresh_token: token,
        expires_in: 36000,
        expires_at: Math.floor(Date.now() / 1000) + 36000,
        token_type: 'bearer',
        user: { id: 'uid-admin', email: 'huizesimba1@gmail.com', aud: 'authenticated', role: 'authenticated' }
      }
    };
  }
  if (role === 'huisgenoot' || role === 'huisgenoot_nieuw' || role === 'huisgenoot_inactief') {
    const hgId = role === 'huisgenoot_nieuw'
      ? 'hg-eline'
      : (role === 'huisgenoot_inactief' ? 'hg-inactief' : 'hg-josse');
    const acc = db.accounts.find((a) => a.huisgenoot_id === hgId);
    const token = makeToken(hgId);
    return {
      deviceMode: 'mobiel',
      session: {
        access_token: token,
        refresh_token: token,
        expires_in: 36000,
        expires_at: Math.floor(Date.now() / 1000) + 36000,
        token_type: 'bearer',
        user: { id: acc.user_id, email: acc.email, aud: 'authenticated', role: 'authenticated' }
      }
    };
  }
  if (role === 'logged_out' || role === 'uitgelogd') {
    return { deviceMode: 'mobiel', session: null };
  }
  return { deviceMode: 'ipad', session: null };
}

function readBody(req) {
  return new Promise((resolve) => {
    const chunks = [];
    req.on('data', (c) => chunks.push(c));
    req.on('end', () => {
      const txt = Buffer.concat(chunks).toString('utf8');
      if (!txt) return resolve({});
      try { resolve(JSON.parse(txt)); } catch (e) { resolve({}); }
    });
  });
}

function sendJson(res, status, data) {
  const payload = JSON.stringify(data === undefined ? null : data);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Access-Control-Allow-Origin': '*'
  });
  res.end(payload);
}

function buildDashboardState() {
  const activeHgs = db.huisgenoten.filter((h) => h.actief);
  const activeProds = db.producten.filter((p) => p.actief);
  const tellingen = activeHgs.map((h) => {
    const myTurven = db.turven.filter((t) => t.huisgenoot_id === h.id && !t.ongedaan_op);
    let totaalAantal = 0;
    let totaalCenten = 0;
    const perMap = {};
    myTurven.forEach((t) => {
      const prod = db.producten.find((p) => p.id === t.product_id) || { naam: 'Bier' };
      totaalAantal += t.aantal;
      totaalCenten += t.aantal * t.prijs_centen;
      if (!perMap[t.product_id]) perMap[t.product_id] = { product_id: t.product_id, product_naam: prod.naam, aantal: 0, totaal_centen: 0 };
      perMap[t.product_id].aantal += t.aantal;
      perMap[t.product_id].totaal_centen += t.aantal * t.prijs_centen;
    });
    return {
      huisgenoot_id: h.id,
      totaal_aantal: totaalAantal,
      totaal_centen: totaalCenten,
      per_product: Object.values(perMap)
    };
  });
  const totaalAantal = tellingen.reduce((s, t) => s + t.totaal_aantal, 0);
  const totaalCenten = tellingen.reduce((s, t) => s + t.totaal_centen, 0);
  const actiefTurven = (db.turven || []).filter((t) => !t.ongedaan_op && t.created_at);
  const newestTurf = actiefTurven.length ? actiefTurven[actiefTurven.length - 1] : null;
  let laatsteTurf = null;
  if (newestTurf) {
    const ageSec = Math.floor((Date.now() - new Date(newestTurf.created_at).getTime()) / 1000);
    if (ageSec <= 600) {
      const hgObj = activeHgs.find((h) => h.id === newestTurf.huisgenoot_id);
      const prObj = activeProds.find((p) => p.id === newestTurf.product_id);
      laatsteTurf = {
        id: newestTurf.id,
        huisgenoot_id: newestTurf.huisgenoot_id || null,
        activiteit_id: newestTurf.activiteit_id || null,
        huisgenoot_naam: hgObj ? hgObj.naam : (newestTurf.activiteit_id ? 'Huisactiviteit' : '?'),
        product_id: newestTurf.product_id,
        product_naam: prObj ? prObj.naam : 'Bier',
        aantal: newestTurf.aantal || 1,
        prijs_centen: newestTurf.prijs_centen,
        created_at: newestTurf.created_at,
        seconden_over: Math.max(0, 600 - ageSec)
      };
    }
  }
  return {
    server_now: new Date().toISOString(),
    voorraad_bijhouden: db.voorraadBijhouden,
    huidige_maand: { jaar: 2026, maand: 12, maand_sleutel: '2026-12', maand_naam: 'december' },
    huisgenoten: activeHgs,
    producten: activeProds,
    tellingen,
    maandtotaal: { totaal_aantal: totaalAantal, totaal_centen: totaalCenten },
    activiteit_totaal: { totaal_aantal: 0, totaal_centen: 0 },
    laatste_turf: laatsteTurf
  };
}

// Ronde 07: zelfde regels als supabase/migration_r07.sql.
const MAANDEN = ['januari', 'februari', 'maart', 'april', 'mei', 'juni', 'juli', 'augustus', 'september', 'oktober', 'november', 'december'];

function actieveIds() { return db.huisgenoten.filter((h) => h.actief).map((h) => h.id); }

function deelVan(centen, drinkers, hgId) {
  const rij = kosten.splitActivityCostCents(centen, drinkers).find((r) => r.huisgenoot_id === hgId);
  return rij ? rij.centen : 0;
}

function bierVan(act) { return db.turven.filter((t) => t.activiteit_id === act.id && !t.ongedaan_op); }

function afgeslotenMaand(act) {
  const bier = bierVan(act);
  const mo = db.maandoverzichten.find((m) => (bier.length
    ? bier.some((t) => t.created_at >= m.periode_start && t.created_at < m.periode_eind)
    : act.datum.slice(0, 7) === m.maand_sleutel));
  return mo ? MAANDEN[mo.maand - 1] + ' ' + mo.jaar : null;
}

function activiteitStand(act, mijnId) {
  const bier = bierVan(act);
  const centen = bier.reduce((s, t) => s + t.aantal * t.prijs_centen, 0);
  const drinkers = kosten.getActivityDrinkers(act, actieveIds()).drinkers;
  const dicht = afgeslotenMaand(act);
  let deel = null;
  if (mijnId && dicht) {
    deel = db.maandoverzichtRegels.filter((r) => r.huisgenoot_id === mijnId)
      .flatMap((r) => r.activiteiten_detail).filter((d) => d.activiteit_id === act.id)
      .reduce((s, d) => s + d.mijn_centen, 0);
  } else if (mijnId) {
    deel = deelVan(centen, drinkers, mijnId);
  }
  return {
    turf_aantal: bier.reduce((s, t) => s + t.aantal, 0),
    niet_drinkers: act.niet_drinkers.slice(),
    drinkers,
    turf_centen: centen,
    mijn_deel_centen: deel,
    afgesloten_maand: dicht
  };
}

function zetAanwezigheid(act, hgId, status) {
  act.aanwezigheid = act.aanwezigheid.filter((a) => a.huisgenoot_id !== hgId);
  if (status) act.aanwezigheid.push({ huisgenoot_id: hgId, status, geantwoord_op: new Date().toISOString() });
  if (status !== 'ja') act.niet_drinkers = act.niet_drinkers.filter((id) => id !== hgId);
}

// Geeft een foutzin terug, of null als het gelukt is.
function adminZetDeelnemer(body, auth) {
  if (!auth.isAdmin) return 'Alleen de beheerder kan aanpassen wie erbij was en wie meedronk.';
  const act = db.activiteiten.find((a) => a.id === body.p_activiteit_id);
  if (!act) return 'Huisactiviteit niet gevonden.';
  const stand = activiteitStand(act, null);
  if (stand.afgesloten_maand) return `De maand ${stand.afgesloten_maand} is afgesloten. Wie erbij was en wie meedronk staat nu vast.`;
  const id = body.p_huisgenoot_id;
  const wasErbij = act.aanwezigheid.some((a) => a.huisgenoot_id === id && a.status === 'ja');
  if (stand.turf_aantal > 0 && stand.drinkers.length === 1 && stand.drinkers[0] === id
    && ((body.p_erbij === false && wasErbij) || body.p_drinkt === false)) {
    return 'Dit is de laatste die meedrinkt, en er is al bier geturfd. Laat eerst iemand anders meedrinken.';
  }
  act.door_beheer = act.door_beheer || [];
  if (body.p_erbij === true && !wasErbij) {
    if (!actieveIds().includes(id)) return 'Huisgenoot niet gevonden.';
    if (!act.genodigden.includes(id)) { act.genodigden.push(id); act.door_beheer.push(id); }
    zetAanwezigheid(act, id, 'ja');
  } else if (body.p_erbij === false && wasErbij) {
    const viaBeheer = act.door_beheer.includes(id);
    if (viaBeheer) {
      act.genodigden = act.genodigden.filter((x) => x !== id);
      act.door_beheer = act.door_beheer.filter((x) => x !== id);
    }
    zetAanwezigheid(act, id, viaBeheer ? null : 'nee');
  }
  if (body.p_drinkt === true) {
    act.niet_drinkers = act.niet_drinkers.filter((x) => x !== id);
  } else if (body.p_drinkt === false) {
    if (!kosten.getActivityDrinkers(act, actieveIds()).groep.includes(id)) return 'Zet deze huisgenoot eerst op erbij.';
    if (!act.niet_drinkers.includes(id)) act.niet_drinkers.push(id);
  }
  return null;
}

function buildJaaroverzicht() {
  const [jaar, maand] = amsterdamDateStr(0).split('-').map(Number);
  const dash = buildDashboardState();
  const open = db.activiteiten.map((a) => ({ a, s: activiteitStand(a, null) })).filter((x) => x.s.turf_aantal && !x.s.afgesloten_maand);
  const regels = dash.huisgenoten.map((h) => {
    const t = dash.tellingen.find((x) => x.huisgenoot_id === h.id);
    const detail = open.filter((x) => x.s.drinkers.includes(h.id)).map((x) => ({
      activiteit_id: x.a.id, titel: x.a.titel, datum: x.a.datum, totaal_aantal: x.s.turf_aantal, totaal_centen: x.s.turf_centen,
      deelnemers_aantal: x.s.drinkers.length, mijn_centen: deelVan(x.s.turf_centen, x.s.drinkers, h.id)
    }));
    return {
      huisgenoot_id: h.id, huisgenoot_naam: h.naam, totaal_aantal: t.totaal_aantal,
      totaal_centen: t.totaal_centen + detail.reduce((s, d) => s + d.mijn_centen, 0), per_product: t.per_product, activiteiten_detail: detail
    };
  });
  const huis = {
    totaal_aantal: open.reduce((s, x) => s + x.s.turf_aantal, 0),
    totaal_centen: open.reduce((s, x) => s + x.s.turf_centen, 0)
  };
  return {
    jaar,
    lopende_maand: {
      jaar, maand, maand_sleutel: `${jaar}-${String(maand).padStart(2, '0')}`, maand_naam: MAANDEN[maand - 1], is_lopend: true,
      totaal_aantal: dash.maandtotaal.totaal_aantal + huis.totaal_aantal, totaal_centen: dash.maandtotaal.totaal_centen + huis.totaal_centen,
      huisactiviteiten_totaal: huis, regels
    },
    afgesloten_maanden: db.maandoverzichten.map((m) => Object.assign({}, m, {
      maand_naam: MAANDEN[m.maand - 1], is_lopend: false, regels: db.maandoverzichtRegels.filter((r) => r.maandoverzicht_id === m.id)
    }))
  };
}

function buildHuistakenState(auth, pWeekMaandag) {
  const targetWeek = (pWeekMaandag && /^\d{4}-\d{2}-\d{2}$/.test(String(pWeekMaandag)))
    ? String(pWeekMaandag)
    : db.currentMonday;
  const prevWeek = engine.addDays(targetWeek, -7);
  return {
    server_now: new Date().toISOString(),
    amsterdam_date: amsterdamDateStr(0),
    huidige_week_maandag: db.currentMonday,
    week_maandag: targetWeek,
    r08_startweek: db.r08Startweek || null,
    mijn_huisgenoot_id: auth.huisgenootId,
    is_admin: auth.isAdmin,
    config: {
      start_maandag: '2026-11-16',
      huisgenoot_volgorde: db.huisgenoten.filter((h) => h.actief).map((h) => h.id),
      maandag_uur: '09:00',
      dinsdag_uur: '12:00',
      vrijdag_uur: '09:00',
      meldingen_gepauzeerd: false,
      pauze_tot: null
    },
    taken: db.taken,
    huisgenoten: db.huisgenoten.filter((h) => h.actief),
    vaste_ruilen: [],
    week_ruilen: db.weekRuilen || [],
    overdrachten: db.overdrachten || [],
    ruilverzoeken: db.ruilverzoeken || [],
    activiteiten: db.activiteiten.map((a) => Object.assign({}, a, activiteitStand(a, auth.huisgenootId))),
    prikkers: db.prikkers || [],
    statussen: (db.statussen || []).filter((s) => s.week_maandag === targetWeek),
    beurt_statussen: (db.beurtStatussen || []).filter((s) => s.week_maandag === targetWeek || s.week_maandag === prevWeek)
  };
}

function r08VroegstePrijsdag() {
  if (db.maandoverzichten && db.maandoverzichten.length) {
    const maxEind = db.maandoverzichten.map((m) => m.periode_eind).sort().pop();
    return new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Amsterdam' }).format(new Date(maxEind));
  }
  const active = (db.turven || []).filter((t) => !t.ongedaan_op);
  if (active.length) {
    const minTs = active.map((t) => t.created_at).sort()[0];
    const d = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Amsterdam' }).format(new Date(minTs));
    return d.slice(0, 7) + '-01';
  }
  return amsterdamDateStr(0).slice(0, 7) + '-01';
}

function r08AmsterdamMidnightIso(dateStr) {
  // Bereken 00:00 Europe/Amsterdam voor dateStr (YYYY-MM-DD)
  const probe = new Date(dateStr + 'T12:00:00Z');
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Europe/Amsterdam',
    timeZoneName: 'shortOffset',
    hour: '2-digit'
  }).formatToParts(probe);
  const tz = (parts.find((p) => p.type === 'timeZoneName') || { value: 'GMT+1' }).value;
  const m = tz.match(/GMT([+-])(\d+)(?::(\d+))?/);
  const sign = m ? (m[1] === '+' ? 1 : -1) : 1;
  const hrs = m ? parseInt(m[2], 10) : 1;
  const mins = m && m[3] ? parseInt(m[3], 10) : 0;
  const offsetMs = sign * (hrs * 60 + mins) * 60 * 1000;
  const [y, mo, d] = dateStr.split('-').map(Number);
  return new Date(Date.UTC(y, mo - 1, d) - offsetMs).toISOString();
}

function r08CheckBeurtDag(weekMonday, beurt, localDate, isAdmin, allowEarly) {
  if (isAdmin) return null;
  if (beurt === 'enkel') {
    if (!allowEarly && localDate < engine.addDays(weekMonday, -1)) return 'Afvinken kan vanaf zondag van deze taakweek.';
    return null;
  }
  if (beurt === 'maandag') {
    if (!allowEarly && localDate < engine.addDays(weekMonday, -1)) return 'Vuilnis van maandag kan vanaf zondag van deze taakweek.';
    if (localDate > engine.addDays(weekMonday, 4)) return 'Vuilnis van maandag kan t/m vrijdag van deze taakweek.';
    return null;
  }
  if (beurt === 'vrijdag') {
    if (!allowEarly && localDate < engine.addDays(weekMonday, 3)) return 'Vuilnis van vrijdag kan vanaf donderdag.';
    if (localDate > engine.addDays(weekMonday, 6)) return 'Vuilnis van vrijdag kan t/m zondag.';
    return null;
  }
  return 'Ongeldige beurt.';
}

function buildR04State(auth) {
  const cutoffMs = Date.now() - 24 * 3600 * 1000;
  return {
    server_now: new Date().toISOString(),
    amsterdam_date: amsterdamDateStr(0),
    mijn_huisgenoot_id: auth.huisgenootId,
    is_admin: auth.isAdmin,
    huisgenoten: db.huisgenoten.filter((h) => h.actief),
    eetpolls: db.eetpolls,
    woonkamer_reserveringen: db.woonkamerReserveringen,
    boodschappen: db.boodschappen.filter((b) => !b.gekocht_op || new Date(b.gekocht_op).getTime() >= cutoffMs)
  };
}

async function handleRpc(name, body, auth, res) {
  const today = amsterdamDateStr(0);

  if (name === 'sd_get_dashboard_state') return sendJson(res, 200, buildDashboardState());
  if (name === 'sd_get_huistaken_state') return sendJson(res, 200, buildHuistakenState(auth, body.p_week_maandag));
  if (name === 'sd_get_jaaroverzicht') return sendJson(res, 200, buildJaaroverzicht());
  if (name === 'sd_r07_admin_zet_deelnemer') {
    const fout = adminZetDeelnemer(body, auth);
    if (fout) return sendJson(res, 400, { message: fout });
    return sendJson(res, 200, activiteitStand(db.activiteiten.find((a) => a.id === body.p_activiteit_id), auth.huisgenootId));
  }
  if (name === 'sd_set_activiteit_aanwezigheid') {
    const act = db.activiteiten.find((a) => a.id === body.p_activiteit_id);
    if (!act || !auth.huisgenootId) return sendJson(res, 400, { message: 'Log eerst in.' });
    const dicht = afgeslotenMaand(act);
    if (dicht) return sendJson(res, 400, { message: `De maand ${dicht} is afgesloten. Wie erbij was en wie meedronk staat nu vast.` });
    const oud = { aanwezigheid: act.aanwezigheid, niet_drinkers: act.niet_drinkers };
    zetAanwezigheid(act, auth.huisgenootId, body.p_status);
    const na = activiteitStand(act, null);
    if (na.turf_aantal && !na.drinkers.length) {
      Object.assign(act, oud);
      return sendJson(res, 400, { message: 'Er is al bier geturfd op deze activiteit. Er moet minstens één huisgenoot meedrinken.' });
    }
    return sendJson(res, 200, { ok: true });
  }
  if (name === 'sd_get_r04_state') return sendJson(res, 200, buildR04State(auth));
  if (name === 'sd_voorraad_is_actief') return sendJson(res, 200, db.voorraadBijhouden);
  if (name === 'sd_is_admin') return sendJson(res, 200, auth.isAdmin);
  if (name === 'sd_get_login_roster') {
    return sendJson(res, 200, db.huisgenoten.filter((h) => h.actief).map((h) => ({
      id: h.id, naam: h.naam, kleur: h.kleur, volgorde: h.volgorde, has_account: true
    })));
  }
  if (name === 'sd_link_my_account') {
    if (!auth.huisgenootId) return sendJson(res, 200, { linked: false });
    const hg = db.huisgenoten.find((h) => h.id === auth.huisgenootId);
    return sendJson(res, 200, { linked: true, huisgenoot_id: hg.id, huisgenoot_naam: hg.naam, email: auth.email });
  }
  if (name === 'sd_admin_get_accounts_status') return sendJson(res, 200, db.accounts);
  if (name === 'sd_get_anytimers_state') return sendJson(res, 200, {
    huisgenoten: db.huisgenoten.filter((h) => h.actief),
    anytimers: db.anytimers || [],
    correcties: db.anytimerCorrecties || []
  });
  if (name === 'sd_get_bak_state') return sendJson(res, 200, {
    huisgenoten: db.huisgenoten.filter((h) => h.actief),
    soorten: db.bakSoorten || [],
    tijden: (db.bakTijden || []).filter((t) => !t.verwijderd_op)
  });
  if (name === 'sd_add_turf') {
    if (body.p_client_created_at !== null && body.p_client_created_at !== undefined) {
      const ts = Date.parse(String(body.p_client_created_at));
      if (isNaN(ts)) return sendJson(res, 400, { message: 'Ongeldige p_client_created_at' });
    }
    if (body.p_bron !== null && body.p_bron !== undefined && !['tablet', 'telefoon', 'offline'].includes(body.p_bron)) {
      return sendJson(res, 400, { message: 'Onbekende p_bron' });
    }
    if (body.p_client_id) {
      const existing = db.turven.find((t) => t.client_id === body.p_client_id);
      if (existing) {
        const exProd = db.producten.find((p) => p.id === existing.product_id) || db.producten[0];
        const exHg = db.huisgenoten.find((h) => h.id === existing.huisgenoot_id);
        return sendJson(res, 200, {
          duplicate: true,
          turf: {
            id: existing.id,
            huisgenoot_id: existing.huisgenoot_id,
            huisgenoot_naam: exHg ? exHg.naam : '?',
            product_id: existing.product_id,
            product_naam: exProd ? exProd.naam : 'Bier',
            prijs_centen: existing.prijs_centen,
            created_at: existing.created_at,
            seconden_over: 600
          },
          nieuwe_voorraad: exProd ? exProd.voorraad : 0
        });
      }
    }
    const hg = db.huisgenoten.find((h) => h.id === body.p_huisgenoot_id);
    if (!hg) return sendJson(res, 400, { message: 'Huisgenoot niet gevonden of niet actief.' });
    const prod = db.producten.find((p) => p.id === body.p_product_id);
    if (!prod) return sendJson(res, 400, { message: 'Product niet gevonden of niet actief.' });
    const createdAt = (body.p_bron === 'offline' && body.p_client_created_at)
      ? new Date(body.p_client_created_at).toISOString()
      : new Date().toISOString();
    const row = {
      id: 't-' + crypto.randomUUID().slice(0, 8),
      client_id: body.p_client_id || null,
      huisgenoot_id: hg.id,
      product_id: prod.id,
      aantal: 1,
      prijs_centen: prod.prijs_centen,
      bron: body.p_bron === 'offline' ? 'offline' : 'tablet',
      created_at: createdAt,
      ongedaan_op: null
    };
    db.turven.push(row);
    return sendJson(res, 200, {
      duplicate: false,
      turf: {
        id: row.id,
        huisgenoot_id: row.huisgenoot_id,
        huisgenoot_naam: hg.naam,
        product_id: row.product_id,
        product_naam: prod.naam,
        prijs_centen: row.prijs_centen,
        created_at: row.created_at,
        seconden_over: 600
      },
      nieuwe_voorraad: prod.voorraad
    });
  }
  if (name === 'sd_add_activiteit_turf') {
    const qty = Number(body.p_aantal);
    if (body.p_aantal === null || body.p_aantal === undefined || (typeof body.p_aantal === 'string' && !/^\d+$/.test(body.p_aantal)) || !Number.isInteger(qty) || qty < 1 || qty > 200) {
      return sendJson(res, 400, { message: 'Ongeldig p_aantal' });
    }
    if (body.p_client_created_at !== null && body.p_client_created_at !== undefined) {
      const ts = Date.parse(String(body.p_client_created_at));
      if (isNaN(ts)) return sendJson(res, 400, { message: 'Ongeldige p_client_created_at' });
    }
    if (body.p_bron !== null && body.p_bron !== undefined && !['tablet', 'telefoon', 'offline'].includes(body.p_bron)) {
      return sendJson(res, 400, { message: 'Onbekende p_bron' });
    }
    if (body.p_client_id) {
      const existing = db.turven.find((t) => t.client_id === body.p_client_id);
      if (existing) {
        const exAct = db.activiteiten.find((a) => a.id === existing.activiteit_id);
        const exProd = db.producten.find((p) => p.id === existing.product_id) || db.producten[0];
        return sendJson(res, 200, {
          duplicate: true,
          turf: {
            id: existing.id,
            activiteit_id: existing.activiteit_id,
            activiteit_titel: exAct ? exAct.titel : 'Huisactiviteit',
            huisgenoot_id: null,
            huisgenoot_naam: 'Huisactiviteit: ' + (exAct ? exAct.titel : ''),
            aantal: existing.aantal,
            product_id: existing.product_id,
            product_naam: exProd ? exProd.naam : 'Bier',
            prijs_centen: existing.prijs_centen,
            created_at: existing.created_at,
            seconden_over: 600
          },
          nieuwe_voorraad: exProd ? exProd.voorraad : 0
        });
      }
    }
    const act = db.activiteiten.find((a) => a.id === body.p_activiteit_id);
    if (!act) return sendJson(res, 400, { message: 'Activiteit niet gevonden.' });
    if (!activiteitStand(act, null).drinkers.length) {
      return sendJson(res, 400, { message: 'Niemand drinkt mee op deze activiteit. Laat de beheerder eerst iemand laten meedrinken.' });
    }
    const prod = db.producten.find((p) => p.is_default) || db.producten[0];
    const createdAt = (body.p_bron === 'offline' && body.p_client_created_at)
      ? new Date(body.p_client_created_at).toISOString()
      : new Date().toISOString();
    const row = {
      id: 'ta-' + crypto.randomUUID().slice(0, 8),
      client_id: body.p_client_id || null,
      huisgenoot_id: null,
      activiteit_id: act.id,
      product_id: prod.id,
      aantal: qty,
      prijs_centen: prod.prijs_centen,
      bron: body.p_bron === 'offline' ? 'offline' : 'tablet',
      created_at: createdAt,
      ongedaan_op: null
    };
    db.turven.push(row);
    return sendJson(res, 200, {
      duplicate: false,
      turf: {
        id: row.id,
        activiteit_id: act.id,
        activiteit_titel: act.titel,
        huisgenoot_id: null,
        huisgenoot_naam: 'Huisactiviteit: ' + act.titel,
        aantal: qty,
        product_id: prod.id,
        product_naam: prod.naam,
        prijs_centen: prod.prijs_centen,
        created_at: row.created_at,
        seconden_over: 600
      },
      nieuwe_voorraad: prod.voorraad
    });
  }
  if (name === 'sd_undo_last_turf') {
    const last = [...db.turven].reverse().find((t) => !t.ongedaan_op);
    if (!last) return sendJson(res, 400, { message: 'Geen turf gevonden om ongedaan te maken.' });
    if (body.p_turf_id && last.id !== body.p_turf_id) {
      return sendJson(res, 400, { message: 'Alleen de laatste turf kan ongedaan worden gemaakt.' });
    }
    last.ongedaan_op = new Date().toISOString();
    const hg = db.huisgenoten.find((h) => h.id === last.huisgenoot_id);
    const prod = db.producten.find((p) => p.id === last.product_id);
    return sendJson(res, 200, {
      undone_id: last.id,
      huisgenoot_id: last.huisgenoot_id || null,
      activiteit_id: last.activiteit_id || null,
      huisgenoot_naam: hg ? hg.naam : 'Huisactiviteit',
      aantal: last.aantal || 1,
      product_id: last.product_id,
      product_naam: prod ? prod.naam : 'Bier',
      prijs_centen: last.prijs_centen,
      nieuwe_voorraad: prod ? prod.voorraad : 0
    });
  }
  if (name === 'sd_anytimer_inzetten_op' || name === 'sd_ipad_anytimer_inzetten_op') {
    const houderId = name === 'sd_ipad_anytimer_inzetten_op' ? body.p_houder_id : auth.huisgenootId;
    const item = (db.anytimers || []).find((a) => a.houder_id === houderId && a.op_id === body.p_op_id && a.status === 'beschikbaar');
    if (!item) return sendJson(res, 404, { message: 'Geen beschikbare anytimer gevonden.' });
    item.status = 'ingezet';
    item.ingezet_op = new Date().toISOString();
    return sendJson(res, 200, item);
  }
  if (name === 'sd_anytimer_set_status' || name === 'sd_ipad_anytimer_set_status') {
    const item = (db.anytimers || []).find((a) => a.id === body.p_anytimer_id);
    if (!item) return sendJson(res, 404, { message: 'Anytimer niet gevonden.' });
    if (body.p_actie === 'annuleren') {
      item.status = 'beschikbaar';
      item.ingezet_op = null;
    } else if (body.p_actie === 'afronden') {
      item.status = 'afgerond';
      item.afgerond_op = new Date().toISOString();
    }
    return sendJson(res, 200, item);
  }
  if (name === 'sd_anytimer_add' || name === 'sd_ipad_anytimer_add') {
    const item = {
      id: 'any-' + Date.now(),
      houder_id: name === 'sd_ipad_anytimer_add' ? body.p_houder_id : auth.huisgenootId,
      op_id: body.p_op_id,
      status: 'beschikbaar',
      reden: body.p_reden || null,
      bron: name === 'sd_ipad_anytimer_add' ? 'ipad' : 'telefoon',
      aangemaakt_op: new Date().toISOString(),
      ingezet_op: null
    };
    db.anytimers.push(item);
    return sendJson(res, 200, item);
  }
  if (name === 'sd_admin_set_voorraad_bijhouden') {
    if (!auth.isAdmin) return sendJson(res, 403, { message: 'Geen admin-rechten.' });
    db.voorraadBijhouden = !!body.p_actief;
    return sendJson(res, 200, db.voorraadBijhouden);
  }
  if (name === 'sd_admin_set_voorraad') {
    if (!auth.isAdmin) return sendJson(res, 403, { message: 'Geen admin-rechten.' });
    const prod = db.producten.find((p) => p.id === body.p_product_id);
    if (!prod) return sendJson(res, 400, { message: 'Product niet gevonden.' });
    const delta = body.p_nieuwe_voorraad - prod.voorraad;
    prod.voorraad = body.p_nieuwe_voorraad;
    db.voorraadMutaties.push({
      id: 'vm-' + crypto.randomUUID().slice(0, 8), product_id: prod.id, aantal_delta: delta,
      nieuwe_voorraad: prod.voorraad, bron: 'admin', notitie: body.p_notitie || null, created_at: new Date().toISOString()
    });
    return sendJson(res, 200, { product_id: prod.id, product_naam: prod.naam, nieuwe_voorraad: prod.voorraad });
  }
  if (name === 'sd_admin_undo_turf') {
    if (!auth.isAdmin) return sendJson(res, 403, { message: 'Geen admin-rechten.' });
    const turf = db.turven.find((t) => t.id === body.p_turf_id && !t.ongedaan_op);
    if (!turf) return sendJson(res, 400, { message: 'Turf niet gevonden of al ongedaan gemaakt.' });
    turf.ongedaan_op = new Date().toISOString();
    return sendJson(res, 200, { undone_id: turf.id });
  }
  if (name === 'sd_admin_set_anytimer_aantal') {
    if (!auth.isAdmin) return sendJson(res, 403, { message: 'Alleen de admin mag dit.' });
    const hId = body.p_houder_id;
    const opId = body.p_op_id;
    const nieuw = Math.max(0, Number(body.p_nieuw_aantal) || 0);
    const active = (db.anytimers || []).filter((a) => a.houder_id === hId && a.op_id === opId && a.status === 'beschikbaar');
    const oud = active.length;
    if (nieuw > oud) {
      for (let i = 0; i < nieuw - oud; i++) {
        db.anytimers.push({
          id: 'any-adm-' + Date.now() + '-' + i,
          houder_id: hId,
          op_id: opId,
          status: 'beschikbaar',
          reden: body.p_notitie || null,
          bron: 'admin',
          aangemaakt_op: new Date().toISOString(),
          ingezet_op: null
        });
      }
    } else if (nieuw < oud) {
      let toRemove = oud - nieuw;
      db.anytimers = db.anytimers.filter((a) => {
        if (toRemove > 0 && a.houder_id === hId && a.op_id === opId && a.status === 'beschikbaar') {
          toRemove--;
          return false;
        }
        return true;
      });
    }
    if (!db.anytimerCorrecties) db.anytimerCorrecties = [];
    db.anytimerCorrecties.unshift({
      id: 'ac-' + Date.now(),
      houder_id: hId,
      op_id: opId,
      oud_aantal: oud,
      nieuw_aantal: nieuw,
      notitie: body.p_notitie || null,
      aangepast_op: new Date().toISOString()
    });
    return sendJson(res, 200, { ok: true, oud_aantal: oud, nieuw_aantal: nieuw });
  }

  if (name === 'sd_bak_add_tijd' || name === 'sd_ipad_bak_add_tijd') {
    const item = {
      id: 'bt-' + Date.now(),
      soort_id: body.p_soort_id,
      huisgenoot_id: body.p_huisgenoot_id,
      tienden: Number(body.p_tienden),
      ingevoerd_door: name === 'sd_ipad_bak_add_tijd' ? null : auth.huisgenootId,
      bron: name === 'sd_ipad_bak_add_tijd' ? 'ipad' : 'telefoon',
      aangemaakt_op: new Date().toISOString(),
      verwijderd_op: null
    };
    db.bakTijden.push(item);
    return sendJson(res, 200, item);
  }

  if (name === 'sd_get_mijn_meldingen') {
    const hg = db.huisgenoten.find((h) => h.id === auth.huisgenootId);
    if (!hg || !hg.actief) {
      return sendJson(res, 200, { actief: false, mijn_huisgenoot_id: auth.huisgenootId, items: [], ongelezen_aantal: 0 });
    }
    const items = db.meldingen
      .filter((m) => m.huisgenoot_id === hg.id)
      .slice()
      .sort((a, b) => new Date(b.created_at) - new Date(a.created_at))
      .slice(0, 30);
    const unread = items.filter((m) => !m.gelezen_op).length;
    return sendJson(res, 200, { actief: true, mijn_huisgenoot_id: hg.id, items, ongelezen_aantal: unread });
  }

  if (name === 'sd_mark_melding_gelezen') {
    const hg = db.huisgenoten.find((h) => h.id === auth.huisgenootId && h.actief);
    if (!hg) return sendJson(res, 403, { message: 'Alleen actieve huisgenoten kunnen meldingen lezen.' });
    const found = db.meldingen.find((m) => m.id === body.p_id && m.bron === body.p_bron && m.huisgenoot_id === hg.id);
    if (found && !found.gelezen_op) found.gelezen_op = new Date().toISOString();
    return sendJson(res, 200, { ok: true, bron: body.p_bron, id: body.p_id });
  }

  if (name === 'sd_mark_alle_meldingen_gelezen') {
    const hg = db.huisgenoten.find((h) => h.id === auth.huisgenootId && h.actief);
    if (!hg) return sendJson(res, 403, { message: 'Alleen actieve huisgenoten kunnen meldingen lezen.' });
    const nowIso = new Date().toISOString();
    db.meldingen.forEach((m) => {
      if (m.huisgenoot_id === hg.id && !m.gelezen_op) m.gelezen_op = nowIso;
    });
    return sendJson(res, 200, { ok: true });
  }

  if (name === 'sd_get_or_create_agenda_token') {
    if (!auth.huisgenootId) return sendJson(res, 401, { message: 'Niet ingelogd als huisgenoot.' });
    if (body.p_regenerate || !db.agendaTokens[auth.huisgenootId]) {
      db.agendaTokens[auth.huisgenootId] = crypto.randomBytes(20).toString('hex');
    }
    if (!db.agendaVoorkeuren[auth.huisgenootId]) {
      db.agendaVoorkeuren[auth.huisgenootId] = {
        huisactiviteiten: true,
        samen_eten_woonkamer: false,
        verjaardagen: false,
        huistaak: true
      };
    }
    return sendJson(res, 200, {
      token: db.agendaTokens[auth.huisgenootId],
      voorkeuren: db.agendaVoorkeuren[auth.huisgenootId]
    });
  }

  if (name === 'sd_set_agenda_voorkeuren') {
    if (!auth.huisgenootId) return sendJson(res, 401, { message: 'Niet ingelogd als huisgenoot.' });
    const prefs = {
      huisactiviteiten: body.p_huisactiviteiten !== false,
      samen_eten_woonkamer: !!body.p_samen_eten_woonkamer,
      verjaardagen: !!body.p_verjaardagen,
      huistaak: body.p_huistaak !== false
    };
    db.agendaVoorkeuren[auth.huisgenootId] = prefs;
    return sendJson(res, 200, { ok: true, voorkeuren: prefs });
  }

  if (name === 'sd_set_mijn_verjaardag') {
    if (!auth.huisgenootId) return sendJson(res, 400, { message: 'Log eerst in.' });
    const hg = db.huisgenoten.find((h) => h.id === auth.huisgenootId);
    hg.verjaardag_dag = Number(body.p_dag);
    hg.verjaardag_maand = Number(body.p_maand);
    return sendJson(res, 200, { ok: true, huisgenoot_id: hg.id, verjaardag_dag: hg.verjaardag_dag, verjaardag_maand: hg.verjaardag_maand });
  }

  if (name === 'sd_admin_set_verjaardag') {
    if (!auth.isAdmin) return sendJson(res, 403, { message: 'Alleen de admin mag dit.' });
    const hg = db.huisgenoten.find((h) => h.id === body.p_huisgenoot_id);
    if (!hg) return sendJson(res, 404, { message: 'Huisgenoot niet gevonden.' });
    hg.verjaardag_dag = body.p_dag != null ? Number(body.p_dag) : null;
    hg.verjaardag_maand = body.p_maand != null ? Number(body.p_maand) : null;
    return sendJson(res, 200, { ok: true, huisgenoot_id: hg.id });
  }

  if (name === 'sd_save_eetpoll' || name === 'sd_ipad_create_eetpoll') {
    if (!body.p_datum || !/^\d{4}-\d{2}-\d{2}$/.test(String(body.p_datum))) {
      return sendJson(res, 400, { message: 'Verplicht veld p_datum ontbreekt' });
    }
    if (body.p_datum < today) return sendJson(res, 400, { message: 'Datum mag niet in het verleden liggen.' });
    if (body.p_id) {
      const existing = db.eetpolls.find((p) => p.id === body.p_id);
      if (!existing) return sendJson(res, 404, { message: 'Eetpoll niet gevonden.' });
      if (!auth.isAdmin && existing.maker_id !== auth.huisgenootId) return sendJson(res, 403, { message: 'Alleen de maker of de admin mag dit.' });
      existing.datum = body.p_datum;
      existing.wat = body.p_wat || null;
      return sendJson(res, 200, { poll: existing, is_nieuw: false });
    }
    const makerId = name === 'sd_ipad_create_eetpoll' ? body.p_maker_id : auth.huisgenootId;
    if (!makerId) return sendJson(res, 400, { message: 'Geen maker.' });
    const poll = {
      id: 'poll-' + crypto.randomUUID().slice(0, 8),
      datum: body.p_datum,
      wat: body.p_wat || null,
      maker_id: makerId,
      bron: name === 'sd_ipad_create_eetpoll' ? 'ipad' : 'telefoon',
      created_at: new Date().toISOString(),
      antwoorden: [{ huisgenoot_id: makerId, status: 'ja', updated_at: new Date().toISOString() }]
    };
    db.eetpolls.push(poll);
    return sendJson(res, 200, { poll, is_nieuw: true });
  }

  if (name === 'sd_respond_eetpoll') {
    if (!auth.huisgenootId) return sendJson(res, 400, { message: 'Log eerst in.' });
    const poll = db.eetpolls.find((p) => p.id === body.p_poll_id);
    if (!poll) return sendJson(res, 404, { message: 'Eetpoll niet gevonden.' });
    poll.antwoorden = poll.antwoorden.filter((a) => a.huisgenoot_id !== auth.huisgenootId);
    poll.antwoorden.push({ huisgenoot_id: auth.huisgenootId, status: body.p_status, updated_at: new Date().toISOString() });
    return sendJson(res, 200, { ok: true });
  }

  if (name === 'sd_delete_eetpoll') {
    const idx = db.eetpolls.findIndex((p) => p.id === body.p_poll_id);
    if (idx === -1) return sendJson(res, 404, { message: 'Eetpoll niet gevonden.' });
    if (!auth.isAdmin && db.eetpolls[idx].maker_id !== auth.huisgenootId) return sendJson(res, 403, { message: 'Alleen de maker of de admin mag dit.' });
    db.eetpolls.splice(idx, 1);
    return sendJson(res, 200, { ok: true });
  }

  if (name === 'sd_save_woonkamer_reservering' || name === 'sd_ipad_create_woonkamer_reservering') {
    if (!body.p_datum || !/^\d{4}-\d{2}-\d{2}$/.test(String(body.p_datum))) {
      return sendJson(res, 400, { message: 'Verplicht veld p_datum ontbreekt' });
    }
    if (!body.p_start_tijd || !body.p_eind_tijd || !body.p_omschrijving) {
      return sendJson(res, 400, { message: 'Verplichte velden p_start_tijd, p_eind_tijd of p_omschrijving ontbreken' });
    }
    if (body.p_id) {
      const ex = db.woonkamerReserveringen.find((w) => w.id === body.p_id);
      if (!ex) return sendJson(res, 404, { message: 'Reservering niet gevonden.' });
      if (!auth.isAdmin && ex.maker_id !== auth.huisgenootId) return sendJson(res, 403, { message: 'Alleen de maker of de admin mag dit.' });
      ex.datum = body.p_datum;
      ex.start_tijd = body.p_start_tijd;
      ex.eind_tijd = body.p_eind_tijd;
      ex.eind_volgende_dag = !!body.p_eind_volgende_dag;
      ex.omschrijving = body.p_omschrijving;
      return sendJson(res, 200, { reservering: ex, is_nieuw: false });
    }
    const makerId = name === 'sd_ipad_create_woonkamer_reservering' ? body.p_maker_id : auth.huisgenootId;
    if (!makerId) return sendJson(res, 400, { message: 'Geen maker.' });
    const row = {
      id: 'wk-' + crypto.randomUUID().slice(0, 8),
      datum: body.p_datum,
      start_tijd: body.p_start_tijd,
      eind_tijd: body.p_eind_tijd,
      eind_volgende_dag: !!body.p_eind_volgende_dag,
      omschrijving: body.p_omschrijving,
      maker_id: makerId,
      bron: name === 'sd_ipad_create_woonkamer_reservering' ? 'ipad' : 'telefoon',
      created_at: new Date().toISOString()
    };
    db.woonkamerReserveringen.push(row);
    return sendJson(res, 200, { reservering: row, is_nieuw: true });
  }

  if (name === 'sd_delete_woonkamer_reservering') {
    const idx = db.woonkamerReserveringen.findIndex((w) => w.id === body.p_id);
    if (idx === -1) return sendJson(res, 404, { message: 'Reservering niet gevonden.' });
    if (!auth.isAdmin && db.woonkamerReserveringen[idx].maker_id !== auth.huisgenootId) return sendJson(res, 403, { message: 'Alleen de maker of de admin mag dit.' });
    db.woonkamerReserveringen.splice(idx, 1);
    return sendJson(res, 200, { ok: true });
  }

  if (name === 'sd_add_boodschap' || name === 'sd_ipad_add_boodschap') {
    const makerId = name === 'sd_ipad_add_boodschap' ? body.p_maker_id : auth.huisgenootId;
    if (!makerId) return sendJson(res, 400, { message: 'Geen maker.' });
    const clean = String(body.p_product || '').trim();
    if (!clean) return sendJson(res, 400, { message: 'Vul een product in.' });
    const row = {
      id: 'shop-' + crypto.randomUUID().slice(0, 8),
      product: clean,
      aantal: body.p_aantal != null ? Number(body.p_aantal) : null,
      toegevoegd_door_id: makerId,
      bron: name === 'sd_ipad_add_boodschap' ? 'ipad' : 'telefoon',
      gekocht_op: null,
      gekocht_door_id: null,
      created_at: new Date().toISOString()
    };
    db.boodschappen.unshift(row);
    return sendJson(res, 200, row);
  }

  if (name === 'sd_update_boodschap') {
    const row = db.boodschappen.find((b) => b.id === body.p_id);
    if (!row) return sendJson(res, 404, { message: 'Product niet gevonden.' });
    if (!auth.isAdmin && row.toegevoegd_door_id !== auth.huisgenootId) return sendJson(res, 403, { message: 'Alleen de maker of de admin mag dit.' });
    row.product = String(body.p_product || '').trim();
    row.aantal = body.p_aantal != null ? Number(body.p_aantal) : null;
    return sendJson(res, 200, row);
  }

  if (name === 'sd_toggle_boodschap_gekocht') {
    const row = db.boodschappen.find((b) => b.id === body.p_id);
    if (!row) return sendJson(res, 404, { message: 'Product niet gevonden.' });
    if (body.p_gekocht) {
      row.gekocht_op = new Date().toISOString();
      row.gekocht_door_id = auth.huisgenootId;
    } else {
      row.gekocht_op = null;
      row.gekocht_door_id = null;
    }
    return sendJson(res, 200, row);
  }

  if (name === 'sd_delete_boodschap') {
    const idx = db.boodschappen.findIndex((b) => b.id === body.p_id);
    if (idx === -1) return sendJson(res, 404, { message: 'Product niet gevonden.' });
    if (!auth.isAdmin && db.boodschappen[idx].toegevoegd_door_id !== auth.huisgenootId) return sendJson(res, 403, { message: 'Alleen de maker of de admin mag dit.' });
    db.boodschappen.splice(idx, 1);
    return sendJson(res, 200, { ok: true });
  }

  // --- Ronde 06 mock RPC's ---
  if (name === 'sd_r06_bak_delete_tijd') {
    if (!auth.isAdmin && !auth.huisgenootId) {
      return sendJson(res, 401, { message: 'Log eerst in om een bak-tijd te verwijderen.' });
    }
    const row = db.bakTijden.find((t) => t.id === body.p_tijd_id && !t.verwijderd_op);
    if (!row) return sendJson(res, 404, { message: 'Bak-tijd niet gevonden of al verwijderd.' });
    const ageMs = Date.now() - new Date(row.aangemaakt_op || 0).getTime();
    const isOwner = row.huisgenoot_id === auth.huisgenootId;
    const isRecentCreator = row.ingevoerd_door === auth.huisgenootId && ageMs <= 60000;
    if (!auth.isAdmin && !isOwner && !isRecentCreator) {
      return sendJson(res, 403, { message: 'Alleen degene van wie deze tijd is, of de admin, mag deze tijd verwijderen.' });
    }
    row.verwijderd_op = new Date().toISOString();
    return sendJson(res, 200, row);
  }

  if (name === 'sd_r06_admin_get_deleted_bak_tijden') {
    if (!auth.isAdmin) return sendJson(res, 403, { message: 'Alleen de admin mag verwijderde bak-tijden bekijken.' });
    const deleted = db.bakTijden.filter((t) => !!t.verwijderd_op).sort((a, b) => String(b.verwijderd_op).localeCompare(String(a.verwijderd_op)));
    return sendJson(res, 200, deleted);
  }

  if (name === 'sd_r06_admin_restore_bak_tijd') {
    if (!auth.isAdmin) return sendJson(res, 403, { message: 'Alleen de admin mag een verwijderde bak-tijd herstellen.' });
    const row = db.bakTijden.find((t) => t.id === body.p_tijd_id && !!t.verwijderd_op);
    if (!row) return sendJson(res, 404, { message: 'Verwijderde bak-tijd niet gevonden.' });
    row.verwijderd_op = null;
    return sendJson(res, 200, row);
  }

  if (name === 'sd_r06_get_ruil_aanpassingen') {
    if (!db.ruilAanpassingen) db.ruilAanpassingen = [];
    if (!auth.isAdmin && !auth.huisgenootId) return sendJson(res, 200, []);
    const list = auth.isAdmin
      ? db.ruilAanpassingen
      : db.ruilAanpassingen.filter((r) => r.aanvrager_id === auth.huisgenootId || r.ontvanger_id === auth.huisgenootId);
    return sendJson(res, 200, list);
  }

  if (name === 'sd_r06_request_ruil_aanpassing') {
    if (!db.ruilAanpassingen) db.ruilAanpassingen = [];
    if (!auth.isAdmin && !auth.huisgenootId) {
      return sendJson(res, 401, { message: 'Log eerst in om een ruil te wijzigen of terug te draaien.' });
    }
    const bronType = body.p_bron_type;
    const bronId = body.p_bron_id;
    const actie = body.p_actie;
    const rv = bronType === 'ruilverzoek' ? (db.ruilverzoeken || []).find((r) => r.id === bronId) : null;
    const tr = bronType === 'taak_ruil' ? (db.weekRuilen || []).find((r) => r.id === bronId) : null;
    const src = rv || tr;
    if (!src) return sendJson(res, 404, { message: 'Ruil niet gevonden.' });
    const pA = rv ? rv.aanvrager_id : tr.huisgenoot_a_id;
    const pB = rv ? rv.ontvanger_id : tr.huisgenoot_b_id;
    if (!auth.isAdmin && auth.huisgenootId !== pA && auth.huisgenootId !== pB) {
      return sendJson(res, 403, { message: 'Alleen de twee ruilers of de admin kunnen deze ruil aanpassen of terugdraaien.' });
    }
    if (auth.isAdmin && actie === 'terugdraaien') {
      const nowIso = new Date().toISOString();
      if (rv) (db.overdrachten || []).forEach((o) => { if (o.ruilverzoek_id === bronId) o.ongedaan_op = nowIso; });
      if (tr) tr.ongedaan_op = nowIso;
      return sendJson(res, 200, { ok: true, bron_type: bronType, bron_id: bronId, ongedaan_op: nowIso });
    }
    const ontvanger = auth.huisgenootId === pA ? pB : pA;
    const existing = db.ruilAanpassingen.find((a) => a.bron_type === bronType && a.bron_id === bronId && a.status === 'open');
    if (existing) return sendJson(res, 409, { message: 'Er staat al een open aanvraag voor deze ruil.' });
    const rec = {
      id: 'ra-' + Date.now(),
      bron_type: bronType,
      bron_id: bronId,
      actie,
      aanvrager_id: auth.huisgenootId,
      ontvanger_id: ontvanger,
      nieuwe_items: actie === 'wijzigen' ? (body.p_nieuwe_items || null) : null,
      status: 'open',
      created_at: new Date().toISOString()
    };
    db.ruilAanpassingen.unshift(rec);
    return sendJson(res, 200, rec);
  }

  if (name === 'sd_r06_respond_ruil_aanpassing') {
    if (!db.ruilAanpassingen) db.ruilAanpassingen = [];
    const rec = db.ruilAanpassingen.find((a) => a.id === body.p_aanpassing_id);
    if (!rec || rec.status !== 'open') return sendJson(res, 404, { message: 'Verzoek niet gevonden of al afgehandeld.' });
    const nowIso = new Date().toISOString();
    if (body.p_actie === 'intrekken') {
      if (!auth.isAdmin && auth.huisgenootId !== rec.aanvrager_id) return sendJson(res, 403, { message: 'Alleen de aanvrager kan intrekken.' });
      rec.status = 'ingetrokken';
      rec.afgehandeld_op = nowIso;
      return sendJson(res, 200, rec);
    }
    if (!auth.isAdmin && auth.huisgenootId !== rec.ontvanger_id) {
      return sendJson(res, 403, { message: 'Alleen de andere ruiler of admin mag antwoorden.' });
    }
    if (body.p_actie === 'afwijzen') {
      rec.status = 'afgewezen';
      rec.afgehandeld_op = nowIso;
      return sendJson(res, 200, rec);
    }
    if (rec.bron_type === 'ruilverzoek') {
      (db.overdrachten || []).forEach((o) => { if (o.ruilverzoek_id === rec.bron_id) o.ongedaan_op = nowIso; });
    } else {
      const tr = (db.weekRuilen || []).find((r) => r.id === rec.bron_id);
      if (tr) tr.ongedaan_op = nowIso;
    }
    if (rec.actie === 'wijzigen' && Array.isArray(rec.nieuwe_items)) {
      const newRvId = 'rv-' + Date.now();
      db.ruilverzoeken.unshift({
        id: newRvId,
        aanvrager_id: rec.aanvrager_id,
        ontvanger_id: rec.ontvanger_id,
        items: rec.nieuwe_items,
        status: 'goedgekeurd',
        is_admin_ruil: false,
        created_at: nowIso,
        afgehandeld_op: nowIso
      });
      rec.nieuwe_items.forEach((it, idx) => {
        db.overdrachten.push({
          id: 'ov-' + Date.now() + '-' + idx,
          ruilverzoek_id: newRvId,
          week_maandag: it.week_maandag,
          taak_id: it.taak_id,
          van_huisgenoot_id: it.van_huisgenoot_id,
          naar_huisgenoot_id: it.naar_huisgenoot_id,
          ongedaan_op: null
        });
      });
    }
    rec.status = 'goedgekeurd';
    rec.afgehandeld_op = nowIso;
    return sendJson(res, 200, rec);
  }

  if (name === 'sd_r06_admin_undo_ruil') {
    if (!auth.isAdmin) return sendJson(res, 403, { message: 'Alleen de admin mag direct terugdraaien.' });
    const nowIso = new Date().toISOString();
    if (body.p_bron_type === 'ruilverzoek') {
      (db.overdrachten || []).forEach((o) => { if (o.ruilverzoek_id === body.p_bron_id) o.ongedaan_op = nowIso; });
    } else {
      const tr = (db.weekRuilen || []).find((r) => r.id === body.p_bron_id);
      if (tr) tr.ongedaan_op = nowIso;
    }
    return sendJson(res, 200, { ok: true, ongedaan_op: nowIso });
  }

  // --- Ronde 08 mock RPC's ---
  if (name === 'sd_r08_toggle_taak_beurt') {
    const tk = db.taken.find((t) => t.id === body.p_taak_id);
    if (!tk || tk.is_vrij) return sendJson(res, 400, { message: 'Taak niet gevonden.' });
    if (tk.is_vuilnis && !['maandag', 'vrijdag'].includes(body.p_beurt)) {
      return sendJson(res, 400, { message: 'Kies maandag of vrijdag voor vuilnis.' });
    }
    if (!tk.is_vuilnis && body.p_beurt !== 'enkel') {
      return sendJson(res, 400, { message: 'Deze taak heeft geen aparte maandag- of vrijdagbeurt.' });
    }
    const errDag = r08CheckBeurtDag(body.p_week_maandag, body.p_beurt, today, auth.isAdmin, false);
    if (errDag) return sendJson(res, 400, { message: errDag });
    const nowIso = new Date().toISOString();
    let row = (db.beurtStatussen || []).find(
      (s) => s.week_maandag === body.p_week_maandag && s.taak_id === body.p_taak_id && s.beurt === body.p_beurt
    );
    if (!row) {
      row = { id: 'bs-' + crypto.randomUUID().slice(0, 8), week_maandag: body.p_week_maandag, taak_id: body.p_taak_id, beurt: body.p_beurt };
      db.beurtStatussen.push(row);
    }
    row.status = body.p_gedaan ? 'gedaan' : 'open';
    row.gedaan_door_huisgenoot_id = null;
    row.bron = body.p_bron || 'telefoon';
    row.afgevinkt_op = body.p_gedaan ? nowIso : null;
    row.updated_at = nowIso;
    return sendJson(res, 200, row);
  }

  if (name === 'sd_r08_checker_update_beurt') {
    if (!['open', 'gedaan', 'vrijgesteld', 'gedaan_door_ander'].includes(body.p_status)) {
      return sendJson(res, 400, { message: 'Ongeldige status.' });
    }
    if (body.p_status === 'gedaan_door_ander' && !body.p_gedaan_door_id) {
      return sendJson(res, 400, { message: 'Kies welke huisgenoot de taak heeft gedaan.' });
    }
    const tk = db.taken.find((t) => t.id === body.p_taak_id);
    if (!tk || tk.is_vrij) return sendJson(res, 400, { message: 'Taak niet gevonden.' });
    const errDag = r08CheckBeurtDag(body.p_week_maandag, body.p_beurt, today, auth.isAdmin, ['open', 'vrijgesteld'].includes(body.p_status));
    if (errDag) return sendJson(res, 400, { message: errDag });
    const nowIso = new Date().toISOString();
    let row = (db.beurtStatussen || []).find(
      (s) => s.week_maandag === body.p_week_maandag && s.taak_id === body.p_taak_id && s.beurt === body.p_beurt
    );
    if (!row) {
      row = { id: 'bs-' + crypto.randomUUID().slice(0, 8), week_maandag: body.p_week_maandag, taak_id: body.p_taak_id, beurt: body.p_beurt };
      db.beurtStatussen.push(row);
    }
    row.status = body.p_status;
    row.gedaan_door_huisgenoot_id = body.p_status === 'gedaan_door_ander' ? body.p_gedaan_door_id : null;
    row.notitie = body.p_notitie || null;
    row.bron = auth.isAdmin && body.p_bron === 'admin' ? 'admin' : 'checker';
    row.afgevinkt_op = ['gedaan', 'gedaan_door_ander'].includes(body.p_status) ? nowIso : null;
    row.updated_at = nowIso;
    return sendJson(res, 200, row);
  }

  if (name === 'sd_r08_preview_prijswijziging') {
    if (!auth.isAdmin) return sendJson(res, 403, { message: 'Alleen de beheerder mag prijzen bekijken of aanpassen.' });
    const prod = db.producten.find((p) => p.id === body.p_product_id);
    if (!prod) return sendJson(res, 404, { message: 'Drankje niet gevonden.' });
    const nieuw = Number(body.p_nieuwe_prijs_centen);
    if (!Number.isInteger(nieuw) || nieuw < 0 || nieuw > 100000) return sendJson(res, 400, { message: 'Ongeldige prijs.' });
    const vroegste = r08VroegstePrijsdag();
    const vanafDag = body.p_geldt_vanaf || today;
    if (vanafDag > today) return sendJson(res, 400, { message: 'Kies vandaag of een eerdere dag.' });
    if (vanafDag < vroegste) return sendJson(res, 400, { message: `Deze datum ligt in een afgesloten maand. Kies een datum vanaf ${vroegste}.` });
    const vanafIso = r08AmsterdamMidnightIso(vanafDag);
    const doel = db.turven.filter((t) => t.product_id === prod.id && !t.ongedaan_op && t.created_at >= vanafIso && t.prijs_centen !== nieuw);
    return sendJson(res, 200, {
      product_id: prod.id,
      oude_prijs_centen: prod.prijs_centen,
      nieuwe_prijs_centen: nieuw,
      geldt_vanaf: vanafDag,
      vroegste_dag: vroegste,
      vandaag: today,
      aantal_rijen: doel.length,
      aantal_drankjes: doel.reduce((s, t) => s + t.aantal, 0),
      verschil_centen: doel.reduce((s, t) => s + t.aantal * (nieuw - t.prijs_centen), 0)
    });
  }

  if (name === 'sd_r08_wijzig_prijs') {
    if (!auth.isAdmin) return sendJson(res, 403, { message: 'Alleen de beheerder mag prijzen aanpassen.' });
    const prod = db.producten.find((p) => p.id === body.p_product_id);
    if (!prod) return sendJson(res, 404, { message: 'Drankje niet gevonden.' });
    const nieuw = Number(body.p_nieuwe_prijs_centen);
    if (!Number.isInteger(nieuw) || nieuw < 0 || nieuw > 100000) return sendJson(res, 400, { message: 'Ongeldige prijs.' });
    const vroegste = r08VroegstePrijsdag();
    const vanafDag = body.p_geldt_vanaf || today;
    if (vanafDag > today) return sendJson(res, 400, { message: 'Kies vandaag of een eerdere dag.' });
    if (vanafDag < vroegste) return sendJson(res, 400, { message: `Deze datum ligt in een afgesloten maand. Kies een datum vanaf ${vroegste}.` });
    if (nieuw === prod.prijs_centen && vanafDag === today) {
      return sendJson(res, 200, { gewijzigd: false, wijziging_id: null, aantal_rijen: 0, aantal_drankjes: 0, verschil_centen: 0, oude_prijs_centen: prod.prijs_centen, nieuwe_prijs_centen: nieuw, geldt_vanaf: vanafDag });
    }
    const vanafIso = r08AmsterdamMidnightIso(vanafDag);
    const nowIso = new Date().toISOString();
    const doel = db.turven.filter((t) => t.product_id === prod.id && !t.ongedaan_op && t.created_at >= vanafIso && t.prijs_centen !== nieuw);
    const oudeTurven = doel.map((t) => ({ id: t.id, prijs_centen: t.prijs_centen }));
    const aantal = doel.reduce((s, t) => s + t.aantal, 0);
    const verschil = doel.reduce((s, t) => s + t.aantal * (nieuw - t.prijs_centen), 0);
    doel.forEach((t) => { t.prijs_centen = nieuw; });
    const oudPrijs = prod.prijs_centen;
    prod.prijs_centen = nieuw;
    const w = {
      id: 'pw-' + crypto.randomUUID().slice(0, 8),
      volgnummer: ++db.prijsVolgnummer,
      product_id: prod.id,
      oude_prijs_centen: oudPrijs,
      nieuwe_prijs_centen: nieuw,
      geldt_vanaf: vanafIso,
      oude_turf_prijzen: oudeTurven,
      aangemaakt_op: nowIso,
      ongedaan_op: null
    };
    db.prijswijzigingen.push(w);
    return sendJson(res, 200, {
      gewijzigd: true,
      wijziging_id: w.id,
      aantal_rijen: doel.length,
      aantal_drankjes: aantal,
      verschil_centen: verschil,
      oude_prijs_centen: oudPrijs,
      nieuwe_prijs_centen: nieuw,
      geldt_vanaf: vanafDag
    });
  }

  if (name === 'sd_r08_undo_prijswijziging') {
    if (!auth.isAdmin) return sendJson(res, 403, { message: 'Alleen de beheerder mag een prijswijziging ongedaan maken.' });
    const w = (db.prijswijzigingen || []).find((x) => x.id === body.p_wijziging_id);
    if (!w) return sendJson(res, 404, { message: 'Prijswijziging niet gevonden.' });
    if (w.ongedaan_op) return sendJson(res, 400, { message: 'Deze prijswijziging is al ongedaan gemaakt.' });
    w.ongedaan_op = new Date().toISOString();
    const prod = db.producten.find((p) => p.id === w.product_id);
    if (prod) prod.prijs_centen = w.oude_prijs_centen;
    (w.oude_turf_prijzen || []).forEach((it) => {
      const t = db.turven.find((x) => x.id === it.id && !x.ongedaan_op);
      if (t) t.prijs_centen = it.prijs_centen;
    });
    return sendJson(res, 200, { ok: true, wijziging_id: w.id, product_id: w.product_id, herstelde_prijs_centen: w.oude_prijs_centen });
  }

  return sendJson(res, 200, { ok: true });
}

// Kolommen zoals in de echte database (nagekeken op 23 december 2026). De mock geeft
// alleen deze velden terug en weigert onbekende kolommen, net als Supabase.
const TABELLEN = {
  sd_producten: { rijen: () => db.producten, kolommen: 'id naam prijs_centen voorraad lage_voorraad_drempel standaard_verpakking is_standaard volgorde actief created_at updated_at' },
  sd_huisgenoten: { rijen: () => db.huisgenoten, kolommen: 'id naam kleur volgorde actief created_at updated_at verjaardag_dag verjaardag_maand' },
  sd_activiteiten: { rijen: () => db.activiteiten, kolommen: 'id titel datum hele_dag start_tijd eind_tijd locatie omschrijving created_at updated_at voor_iedereen uitgenodigd_op datum_gewijzigd_op gemaakt_door_id prikker_id bron' },
  sd_turven: {
    rijen: () => db.turven,
    kolommen: 'id huisgenoot_id product_id aantal prijs_centen client_id voorraad_afgetrokken bron notitie created_at ongedaan_op activiteit_id geturfd_door_id',
    // Twee koppelingen naar sd_huisgenoten: zonder "!sleutel" weigert Supabase de query.
    koppelingen: { 'sd_huisgenoten!sd_turven_huisgenoot_id_fkey': 'huisgenoot_id', 'sd_huisgenoten!sd_turven_geturfd_door_id_fkey': 'geturfd_door_id', sd_producten: 'product_id', sd_activiteiten: 'activiteit_id' }
  },
  sd_voorraad_mutaties: { rijen: () => db.voorraadMutaties, kolommen: 'id product_id aantal_delta nieuwe_voorraad bron notitie created_at', koppelingen: { sd_producten: 'product_id' } },
  sd_maandoverzichten: {
    rijen: () => db.maandoverzichten,
    kolommen: 'id jaar maand maand_sleutel periode_start periode_eind totaal_aantal totaal_centen product_totalen wbw_tekst groepsapp_tekst afgesloten_op mail_status mail_fout mail_verstuurd_op sheet_status sheet_fout sheet_gesynct_op activiteiten_overzicht',
    lijsten: { sd_maandoverzicht_regels: 'maandoverzicht_id' }
  },
  sd_maandoverzicht_regels: { rijen: () => db.maandoverzichtRegels, kolommen: 'id maandoverzicht_id huisgenoot_id huisgenoot_naam totaal_aantal totaal_centen per_product activiteiten_detail' },
  sd_maandafsluiting_logs: { rijen: () => db.maandafsluitingLogs, kolommen: 'id maand_sleutel actie status details created_at' },
  sd_persoonlijke_mail_logs: { rijen: () => db.persoonlijkeMailLogs, kolommen: 'id maand_sleutel huisgenoot_id huisgenoot_naam email status fout created_at' },
  // Agendameldingen staan in een andere tabel (sd_agenda_melding_logs).
  sd_melding_logs: {
    rijen: () => db.meldingen.filter((m) => m.bron === 'taak'),
    kolommen: 'id dedup_key soort week_maandag huisgenoot_id titel bericht status fout created_at gelezen_op',
    koppelingen: { sd_huisgenoten: 'huisgenoot_id' }
  },
  sd_taak_beurt_statussen: {
    rijen: () => db.beurtStatussen || [],
    kolommen: 'id week_maandag taak_id beurt status gedaan_door_huisgenoot_id bron notitie afgevinkt_op updated_at'
  },
  sd_prijswijzigingen: {
    rijen: () => db.prijswijzigingen || [],
    kolommen: 'id volgnummer product_id oude_prijs_centen nieuwe_prijs_centen geldt_vanaf oude_turf_prijzen aangemaakt_op ongedaan_op'
  }
};

function kiesVelden(tabel, rij, select) {
  const def = TABELLEN[tabel];
  const kolommen = def.kolommen.split(' ');
  const uit = {};
  (select.match(/[^,(]+(\([^)]*\))?/g) || []).map((d) => d.trim()).forEach((deel) => {
    const embed = deel.match(/^([^(]+)\((.*)\)$/);
    if (!embed) {
      if (deel !== '*' && !kolommen.includes(deel)) throw new Error(`column ${tabel}.${deel} does not exist`);
      (deel === '*' ? kolommen : [deel]).forEach((k) => { uit[k] = rij[k] === undefined ? null : rij[k]; });
      return;
    }
    const doel = embed[1].split('!')[0];
    const viaId = def.koppelingen && def.koppelingen[embed[1]];
    const viaLijst = def.lijsten && def.lijsten[embed[1]];
    if (viaId) {
      const ander = TABELLEN[doel].rijen().find((x) => x.id === rij[viaId]);
      uit[doel] = ander ? kiesVelden(doel, ander, embed[2]) : null;
    } else if (viaLijst) {
      uit[doel] = TABELLEN[doel].rijen().filter((x) => x[viaLijst] === rij.id).map((x) => kiesVelden(doel, x, embed[2]));
    } else {
      throw new Error(`Could not find a relationship between '${tabel}' and '${embed[1]}'`);
    }
  });
  return uit;
}

function leesTabel(tabel, query) {
  const volgorde = (query.get('order') || '').split(',').filter(Boolean).map((o) => o.split('.'));
  const rijen = TABELLEN[tabel].rijen().slice().sort((a, b) => {
    for (const [kolom, richting] of volgorde) {
      if (a[kolom] === b[kolom]) continue;
      return (a[kolom] > b[kolom] ? 1 : -1) * (richting === 'desc' ? -1 : 1);
    }
    return 0;
  });
  const limiet = query.get('limit') === null ? rijen.length : Number(query.get('limit'));
  return rijen.slice(0, limiet).map((r) => kiesVelden(tabel, r, query.get('select') || '*'));
}

function handleTableRest(req, pathname, query, body, res) {
  const table = pathname.replace('/rest/v1/', '').split('/')[0];
  if (req.method === 'GET') {
    if (!TABELLEN[table]) return sendJson(res, 404, { message: `Could not find the table 'public.${table}'` });
    try {
      return sendJson(res, 200, leesTabel(table, query));
    } catch (err) {
      return sendJson(res, 400, { message: err.message });
    }
  }
  if (req.method === 'PATCH' && table === 'sd_huisgenoten') {
    const id = String(query.get('id') || '').replace(/^eq\./, '');
    const hg = db.huisgenoten.find((h) => h.id === id);
    if (hg) Object.assign(hg, body);
    return sendJson(res, 200, hg || null);
  }
  if (req.method === 'PATCH' && table === 'sd_producten') {
    const id = String(query.get('id') || '').replace(/^eq\./, '');
    const pr = db.producten.find((p) => p.id === id);
    if (pr) Object.assign(pr, body);
    return sendJson(res, 200, pr || null);
  }
  return sendJson(res, 200, body || {});
}

function injectMockBootstrap(html, reqUrl) {
  const role = reqUrl.searchParams.get('mock_role');
  const theme = reqUrl.searchParams.get('theme');
  if (!role && !theme) return html;

  const authInfo = role ? buildUserSession(role) : null;
  const snippet = `<script>
(function(){
  try {
    ${theme ? `localStorage.setItem('sd_theme_v2', ${JSON.stringify(theme)});localStorage.setItem('sd_ipad_auto_dark_v1', '0');` : ''}
    ${authInfo ? `localStorage.setItem('sd_device_mode_v2', ${JSON.stringify(authInfo.deviceMode)});` : ''}
    ${authInfo ? `var sbKey = 'sb-' + window.location.hostname.split('.')[0] + '-auth-token';` : ''}
    ${authInfo && authInfo.session ? `localStorage.setItem(sbKey, ${JSON.stringify(JSON.stringify(authInfo.session))});` : ''}
    ${authInfo && !authInfo.session ? `localStorage.removeItem(sbKey);` : ''}
  } catch (e) {}
})();
</script>`;
  return html.replace('<script src="/vendor/supabase.min.js">', snippet + '\n  <script src="/vendor/supabase.min.js">');
}

const server = http.createServer(async (req, res) => {
  if (req.method === 'OPTIONS') {
    res.writeHead(204, {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET, POST, PATCH, DELETE, OPTIONS',
      'Access-Control-Allow-Headers': '*'
    });
    return res.end();
  }

  const reqUrl = new URL(req.url, `http://${req.headers.host || '127.0.0.1'}`);
  const pathname = reqUrl.pathname;

  if (pathname === '/__mock/reset' && req.method === 'POST') {
    db = createInitialDb();
    return sendJson(res, 200, { ok: true });
  }

  if (pathname === '/api/push-config') {
    return sendJson(res, 200, { configured: false, publicKey: '' });
  }

  if (pathname.startsWith('/api/agenda/') && req.method === 'GET') {
    let rawToken = pathname.replace('/api/agenda/', '').trim();
    if (rawToken.toLowerCase().endsWith('.ics')) rawToken = rawToken.slice(0, -4);
    const hgEntry = Object.entries(db.agendaTokens).find(([, tok]) => tok === rawToken);
    if (!hgEntry) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      return res.end('Ongeldige agendaroute.');
    }
    const hgId = hgEntry[0];
    const activeHgs = db.huisgenoten.filter((h) => h.actief);
    const nowParts = engine.getAmsterdamDateParts();
    const currentMonday = engine.getTaskWeekMonday(nowParts.dateStr);
    const actStart = engine.addDays(nowParts.dateStr, -30);
    const actEnd = engine.addDays(nowParts.dateStr, 365);
    const ics = buildIcsCalendar({
      huisgenootId: hgId,
      prefs: db.agendaVoorkeuren[hgId] || null,
      currentMonday,
      actStart,
      actEnd,
      cfg: { id: 1, start_maandag: '2026-11-16', huisgenoot_volgorde: activeHgs.map((h) => h.id) },
      taken: db.taken,
      vasteRuilen: [],
      weekRuilen: [],
      overdrachten: [],
      activiteiten: db.activiteiten,
      genodigden: [],
      huisgenoten: activeHgs,
      eetpolls: db.eetpolls,
      eetpollAntwoorden: [],
      woonkamerReserveringen: db.woonkamerReserveringen
    });
    res.writeHead(200, {
      'Content-Type': 'text/calendar; charset=utf-8',
      'Cache-Control': 'no-cache, max-age=60'
    });
    return res.end(ics);
  }

  if (pathname === '/api/notifications/event' && req.method === 'POST') {
    const body = await readBody(req);
    db.notificationEvents.push(body);
    return sendJson(res, 200, { ok: true, dry_run: true, logged: true });
  }

  if (pathname === '/api/notifications/test' && req.method === 'POST') {
    return sendJson(res, 200, { ok: true, dry_run: true, message: 'Testmelding (mock)' });
  }

  if (pathname === '/api/monthly-close' && req.method === 'POST') {
    const body = await readBody(req);
    return sendJson(res, 200, { ok: true, status: 'success', message: `Mock maandafsluiting (${body.action || 'manual_close'}).` });
  }

  if (pathname === '/api/admin/create-account' && req.method === 'POST') {
    const body = await readBody(req);
    const acc = (db.accounts || []).find((a) => a.huisgenoot_id === body.huisgenoot_id);
    if (acc) { acc.email = body.email; acc.has_auth_user = true; }
    else db.accounts.push({ huisgenoot_id: body.huisgenoot_id, email: body.email, has_auth_user: true });
    return sendJson(res, 200, { ok: true, message: 'Mock account gemaakt.' });
  }

  if (pathname === '/api/admin/reset-password' && req.method === 'POST') {
    return sendJson(res, 200, { ok: true, message: 'Mock wachtwoord teruggezet.' });
  }

  if (pathname === '/api/auth/login' && req.method === 'POST') {
    const body = await readBody(req);
    const hg = db.huisgenoten.find((h) => h.id === body.huisgenoot_id);
    if (!hg) return sendJson(res, 404, { error: 'Huisgenoot niet gevonden.' });
    const built = buildUserSession(hg.id === 'hg-eline' ? 'huisgenoot_nieuw' : 'huisgenoot');
    return sendJson(res, 200, built.session);
  }

  if (pathname.startsWith('/auth/v1/')) {
    const auth = parseToken(req.headers.authorization);
    if (pathname === '/auth/v1/user') {
      if (!auth.userId) return sendJson(res, 401, { message: 'Not authenticated' });
      return sendJson(res, 200, { id: auth.userId, email: auth.email, role: 'authenticated' });
    }
    if (pathname === '/auth/v1/logout') {
      return sendJson(res, 200, {});
    }
    if (pathname === '/auth/v1/token') {
      const body = await readBody(req);
      if (String(body.email || '').toLowerCase() === 'huizesimba1@gmail.com') {
        return sendJson(res, 200, buildUserSession('admin').session);
      }
      return sendJson(res, 200, buildUserSession('huisgenoot').session);
    }
    return sendJson(res, 200, {});
  }

  if (pathname.startsWith('/rest/v1/rpc/')) {
    const rpcName = pathname.replace('/rest/v1/rpc/', '').trim();
    const body = await readBody(req);
    const auth = parseToken(req.headers.authorization);
    return handleRpc(rpcName, body, auth, res);
  }

  if (pathname.startsWith('/rest/v1/')) {
    const body = await readBody(req);
    return handleTableRest(req, pathname, reqUrl.searchParams, body, res);
  }

  // Statische bestanden uit public/
  let relPath = pathname === '/' ? '/index.html' : pathname;
  const safePath = path.normalize(relPath).replace(/^(\.\.[/\\])+/, '');
  const filePath = path.join(PUBLIC_DIR, safePath);

  if (!filePath.startsWith(PUBLIC_DIR) || !fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
    res.writeHead(404);
    return res.end('Niet gevonden');
  }

  const ext = path.extname(filePath).toLowerCase();
  const mime = MIME_TYPES[ext] || 'application/octet-stream';

  if (safePath === '/js/config.js') {
    const raw = fs.readFileSync(filePath, 'utf8');
    const rewritten = raw.replace(
      "SUPABASE_URL: 'https://tzqeokyogankvajfehul.supabase.co'",
      'SUPABASE_URL: window.location.origin'
    );
    res.writeHead(200, { 'Content-Type': mime });
    return res.end(rewritten);
  }

  if (safePath === '/index.html') {
    const raw = fs.readFileSync(filePath, 'utf8');
    const modified = injectMockBootstrap(raw, reqUrl);
    res.writeHead(200, { 'Content-Type': mime });
    return res.end(modified);
  }

  res.writeHead(200, { 'Content-Type': mime });
  fs.createReadStream(filePath).pipe(res);
});

// Minimale WebSocket-handshake voor Supabase Realtime zodat er 0 console-errors zijn
server.on('upgrade', (req, socket) => {
  const key = req.headers['sec-websocket-key'];
  if (!key) {
    socket.destroy();
    return;
  }
  const accept = crypto
    .createHash('sha1')
    .update(key + '258EAFA5-E914-47DA-95CA-C5AB0DC85B11')
    .digest('base64');

  socket.write(
    'HTTP/1.1 101 Switching Protocols\r\n' +
    'Upgrade: websocket\r\n' +
    'Connection: Upgrade\r\n' +
    `Sec-WebSocket-Accept: ${accept}\r\n\r\n`
  );

  function sendWsText(text) {
    const payload = Buffer.from(text, 'utf8');
    const len = payload.length;
    let header;
    if (len < 126) {
      header = Buffer.from([0x81, len]);
    } else {
      header = Buffer.alloc(4);
      header[0] = 0x81;
      header[1] = 126;
      header.writeUInt16BE(len, 2);
    }
    try { socket.write(Buffer.concat([header, payload])); } catch (e) {}
  }

  socket.on('data', (buf) => {
    try {
      if (buf.length < 2) return;
      const opcode = buf[0] & 0x0f;
      if (opcode === 0x08) { socket.end(); return; }
      let len = buf[1] & 0x7f;
      let offset = 2;
      if (len === 126) { len = buf.readUInt16BE(2); offset = 4; }
      const masked = (buf[1] & 0x80) !== 0;
      const mask = masked ? buf.subarray(offset, offset + 4) : null;
      if (masked) offset += 4;
      const payload = Buffer.alloc(len);
      for (let i = 0; i < len && (offset + i) < buf.length; i++) {
        payload[i] = masked ? (buf[offset + i] ^ mask[i % 4]) : buf[offset + i];
      }
      const msg = JSON.parse(payload.toString('utf8'));
      if (msg && msg.event) {
        sendWsText(JSON.stringify({
          topic: msg.topic,
          event: 'phx_reply',
          payload: { status: 'ok', response: {} },
          ref: msg.ref
        }));
      }
    } catch (e) {}
  });
});

server.listen(PORT, '127.0.0.1', () => {
  console.log(`Huize Simba mock-server actief op http://127.0.0.1:${PORT}`);
});
