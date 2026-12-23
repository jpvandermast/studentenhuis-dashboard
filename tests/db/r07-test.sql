-- Speelt alle gevallen van ronde 07 na. Draait alleen via r07-draaien.sh in een losse database.
\set VERBOSITY terse
DELETE FROM public.sd_huisgenoten;
INSERT INTO auth.users(id, email) VALUES ('00000000-0000-0000-0000-0000000000aa','beheer@test'), ('00000000-0000-0000-0000-0000000000b1','a@test');
INSERT INTO public.sd_admins(user_id, email) VALUES ('00000000-0000-0000-0000-0000000000aa','beheer@test');
INSERT INTO public.sd_huisgenoten(id, naam, kleur, volgorde, actief)
SELECT ('00000000-0000-0000-0000-00000000000' || n)::uuid, 'P' || n, '#888888', n, n < 6 FROM generate_series(1,6) n;
INSERT INTO public.sd_huisgenoot_accounts(huisgenoot_id, user_id, email)
VALUES ('00000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-0000000000b1','a@test');

CREATE FUNCTION p(n int) RETURNS uuid LANGUAGE sql IMMUTABLE AS $$ SELECT ('00000000-0000-0000-0000-00000000000' || n)::uuid $$;
CREATE FUNCTION act(n int) RETURNS uuid LANGUAGE sql IMMUTABLE AS $$ SELECT ('10000000-0000-0000-0000-0000000000' || lpad(n::text,2,'0'))::uuid $$;
CREATE FUNCTION wie(u text, r text DEFAULT 'authenticated') RETURNS void LANGUAGE sql AS $$
  SELECT set_config('request.jwt.claim.sub', u, false), set_config('request.jwt.claim.role', r, false); $$;
CREATE FUNCTION beheer() RETURNS void LANGUAGE sql AS $$ SELECT wie('00000000-0000-0000-0000-0000000000aa') $$;
CREATE FUNCTION klopt(naam text, a anyelement, b anyelement) RETURNS text LANGUAGE plpgsql AS $$
BEGIN IF a IS DISTINCT FROM b THEN RAISE EXCEPTION 'FOUT %: kreeg % maar verwachtte %', naam, a, b; END IF; RETURN 'OK ' || naam; END $$;
-- Voert iets uit, inclusief de controles aan het eind van de transactie, en geeft de foutzin terug.
CREATE FUNCTION fout(q text) RETURNS text LANGUAGE plpgsql AS $$
BEGIN
  BEGIN EXECUTE q; SET CONSTRAINTS ALL IMMEDIATE; EXCEPTION WHEN OTHERS THEN RETURN SQLERRM; END;
  SET CONSTRAINTS ALL DEFERRED; RETURN 'geen fout';
END $$;
CREATE FUNCTION zet(a int, h int, e boolean, d boolean) RETURNS text LANGUAGE sql AS $$
  SELECT fout(format('SELECT public.sd_r07_admin_zet_deelnemer(%L,%L,%L,%L)', act(a), p(h), e, d)) $$;
CREATE FUNCTION drinkers(a int) RETURNS text LANGUAGE sql AS $$
  SELECT COALESCE(string_agg(h.naam, ',' ORDER BY h.volgorde), '') FROM sd_huisgenoten h WHERE h.id = ANY(public.sd_r07_drinkers(act(a))) $$;
CREATE FUNCTION bier(a int, n int, op timestamptz DEFAULT now(), prijs int DEFAULT 52) RETURNS uuid LANGUAGE sql AS $$
  INSERT INTO sd_turven(activiteit_id, product_id, aantal, prijs_centen, created_at)
  SELECT act(a), (SELECT id FROM sd_producten WHERE naam = 'Bier' LIMIT 1), n, prijs, op RETURNING id $$;
CREATE FUNCTION maak(n int, d date, gen int[]) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  INSERT INTO sd_activiteiten(id, titel, datum, voor_iedereen) VALUES (act(n), 'Avond ' || n, d, cardinality(gen) = 5);
  INSERT INTO sd_activiteit_genodigden(activiteit_id, huisgenoot_id) SELECT act(n), p(x) FROM unnest(gen) x;
END $$;
INSERT INTO sd_producten(naam, prijs_centen, actief, volgorde) SELECT 'Bier', 52, true, 1 WHERE NOT EXISTS (SELECT 1 FROM sd_producten WHERE naam = 'Bier');

-- De avond is al voorbij: vorige week. Alles in de lopende maand of de maand ervoor.
SELECT maak(1, current_date - 3, ARRAY[1,2,3,4,5]);
INSERT INTO sd_activiteit_aanwezigheid(activiteit_id, huisgenoot_id, status) VALUES (act(1),p(1),'ja'),(act(1),p(2),'ja'),(act(1),p(3),'nee');

-- A4: alleen de beheerder
SELECT wie('00000000-0000-0000-0000-0000000000b1');
SELECT klopt('A4 huisgenoot geweigerd', zet(1,3,true,NULL), 'Alleen de beheerder kan aanpassen wie erbij was en wie meedronk.');
SELECT klopt('A4 anon mag de functie niet aanroepen', has_function_privilege('anon','public.sd_r07_admin_zet_deelnemer(uuid,uuid,boolean,boolean)','EXECUTE'), false);
SET ROLE authenticated;
SELECT fout(format('INSERT INTO public.sd_activiteit_niet_drinkers(activiteit_id, huisgenoot_id) VALUES (%L,%L)', '10000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000001')) AS r \gset
RESET ROLE;
SELECT klopt('A4 rechtstreeks schrijven geweigerd', :'r'::text, 'permission denied for table sd_activiteit_niet_drinkers');

-- A1/A2/A3
SELECT beheer();
SELECT klopt('A1 "nee" achteraf op erbij', zet(1,3,true,NULL), 'geen fout');
SELECT klopt('A1 niet geantwoord achteraf op erbij', zet(1,4,true,NULL), 'geen fout');
SELECT klopt('A2 nieuwe deelnemers drinken mee', drinkers(1), 'P1,P2,P3,P4');
SELECT klopt('A3 drinkt niet', zet(1,2,NULL,false), 'geen fout');
SELECT klopt('A3 drinkers', drinkers(1), 'P1,P3,P4');
SELECT klopt('A3 en weer terug', zet(1,2,NULL,true), 'geen fout');
SELECT klopt('A3 drinkers na terugzetten', drinkers(1), 'P1,P2,P3,P4');
SELECT zet(1,2,NULL,false);
SELECT klopt('Weggehaald', zet(1,2,false,NULL), 'geen fout');
SELECT klopt('Weghalen laat "nee" staan, dus geen nieuwe pop-up', (SELECT status FROM sd_activiteit_aanwezigheid WHERE activiteit_id=act(1) AND huisgenoot_id=p(2)), 'nee');
SELECT zet(1,2,true,NULL);
SELECT klopt('Later weer toegevoegd: drinkt weer mee', drinkers(1), 'P1,P2,P3,P4');
SELECT klopt('Niet erbij kan niet op drinkt niet', zet(1,5,NULL,false), 'Zet deze huisgenoot eerst op erbij.');

-- Niet uitgenodigd, toch erbij, en weer weg
SELECT maak(2, current_date - 3, ARRAY[1,2]);
SELECT zet(2,5,true,NULL);
SELECT klopt('A1 niet-genodigde erbij', drinkers(2), 'P5');
SELECT zet(2,5,false,NULL);
SELECT klopt('Weer weg: telt niet mee als genodigde', drinkers(2), 'P1,P2');

-- B1: afronding en keuze blijft na nieuw bier
SELECT zet(1,2,NULL,false);
SELECT bier(1, 4);
SELECT klopt('Bier na de keuze: die blijft', drinkers(1), 'P1,P3,P4');
SELECT klopt('B1 208 cent over 3', (SELECT string_agg(h.naam||':'||d.mijn_centen, ',' ORDER BY h.volgorde) FROM sd_r07_delen(now()-interval '1 day', now()+interval '1 day', act(1)) d JOIN sd_huisgenoten h ON h.id=d.huisgenoot_id), 'P1:70,P3:69,P4:69');

-- B2: niemand erbij
SELECT klopt('B2 genodigde op drinkt niet', zet(2,1,NULL,false), 'geen fout');
SELECT klopt('B2 alleen de andere genodigde', drinkers(2), 'P2');
SELECT klopt('B2 niet-genodigde kan niet', zet(2,4,NULL,false), 'Zet deze huisgenoot eerst op erbij.');

-- B3: laatste drinker
SELECT bier(2, 1);
SELECT klopt('B3 laatste drinker uitzetten', zet(2,2,NULL,false), 'Dit is de laatste die meedrinkt, en er is al bier geturfd. Laat eerst iemand anders meedrinken.');
SELECT zet(2,2,true,NULL);
SELECT klopt('B3 laatste drinker weghalen', zet(2,2,false,NULL), 'Dit is de laatste die meedrinkt, en er is al bier geturfd. Laat eerst iemand anders meedrinken.');
SELECT maak(3, current_date, ARRAY[1,2]);
SELECT klopt('Zonder bier mag iedereen uit (1)', zet(3,1,NULL,false), 'geen fout');
SELECT klopt('Zonder bier mag iedereen uit (2)', zet(3,2,NULL,false), 'geen fout');
SELECT klopt('B3 bier zonder drinkers geweigerd', fout('SELECT bier(3,1)'), 'Niemand drinkt mee op deze activiteit. Laat de beheerder eerst iemand laten meedrinken.');
SELECT klopt('B3 ongedaan gemaakt bier telt niet', (SELECT count(*)::int FROM sd_turven WHERE activiteit_id=act(3)), 0);

-- Huisgenoot verandert zelf zijn antwoord
SELECT maak(4, current_date + 1, ARRAY[1,2]);
SELECT zet(4,1,true,false);
SELECT klopt('Erbij en meteen drinkt niet', drinkers(4), '');
SELECT wie('00000000-0000-0000-0000-0000000000b1');
SELECT klopt('Zelf nog eens ja', fout(format('SELECT sd_set_activiteit_aanwezigheid(%L,''ja'')', act(4))), 'geen fout');
SELECT klopt('Keuze blijft zolang hij erbij is', (SELECT count(*)::int FROM sd_activiteit_niet_drinkers WHERE activiteit_id=act(4)), 1);
SELECT fout(format('SELECT sd_set_activiteit_aanwezigheid(%L,''nee'')', act(4)));
SELECT klopt('Zelf nee: keuze weg', (SELECT count(*)::int FROM sd_activiteit_niet_drinkers WHERE activiteit_id=act(4)), 0);

-- C1: eigen deel in de schermgegevens, niets persoonlijks voor de iPad
SELECT klopt('C1 eigen deel', (SELECT (a->>'mijn_deel_centen')::int FROM jsonb_array_elements(sd_get_huistaken_state()->'activiteiten') a WHERE a->>'id'=act(1)::text), 70);
SELECT wie('', 'anon');
SELECT klopt('C1 iPad zonder eigen deel', (SELECT a->>'mijn_deel_centen' FROM jsonb_array_elements(sd_get_huistaken_state()->'activiteiten') a WHERE a->>'id'=act(1)::text), NULL::text);
SELECT klopt('Lopend overzicht: eigen deel van P1', (SELECT (r->>'totaal_centen')::int FROM jsonb_array_elements(sd_get_jaaroverzicht()->'lopende_maand'->'regels') r WHERE r->>'huisgenoot_naam'='P1'), 70);
SELECT klopt('Lopend overzicht: P2 betaalt alleen avond 2', (SELECT (r->>'totaal_centen')::int FROM jsonb_array_elements(sd_get_jaaroverzicht()->'lopende_maand'->'regels') r WHERE r->>'huisgenoot_naam'='P2'), 52);

-- Rechten van de maandafsluiting blijven zoals ze waren
SELECT klopt('Afsluiten: anon mag niet', has_function_privilege('anon','public.sd_close_month(integer,integer)','EXECUTE'), false);
SET SESSION AUTHORIZATION authenticated;
SELECT set_config('request.jwt.claim.sub','00000000-0000-0000-0000-0000000000b1',false), set_config('request.jwt.claim.role','authenticated',false);
SELECT fout('SELECT public.sd_close_month(2026,11)') AS r \gset
RESET SESSION AUTHORIZATION;
SELECT klopt('Afsluiten: gewone huisgenoot mag niet', :'r'::text, 'Geen rechten voor maandafsluiting.');

-- B4: afsluiten geeft hetzelfde als het lopende overzicht. Oude maanden zonder niet-drinkers: gelijk aan r01.
SELECT beheer();
SELECT maak(5, '2025-03-10', ARRAY[1,2,3]);
INSERT INTO sd_activiteit_aanwezigheid(activiteit_id, huisgenoot_id, status) VALUES (act(5),p(1),'ja'),(act(5),p(2),'ja'),(act(5),p(3),'ja'),(act(5),p(6),'ja');
SELECT bier(5, 4, '2025-03-10 21:00+01');
SELECT bier(5, 9, '2025-03-10 22:00+01') AS t \gset
UPDATE sd_turven SET ongedaan_op = now() WHERE id = :'t';
SELECT zet(5,2,NULL,false);
CREATE TEMP TABLE vooraf AS SELECT * FROM sd_r07_delen('2025-03-01 00:00+01','2025-04-01 00:00+02');
SELECT sd_close_month(2025,3) IS NOT NULL AS gesloten;
SELECT klopt('B4 afsluiting = lopend overzicht', (SELECT count(*)::int FROM vooraf v JOIN sd_maandoverzicht_regels r ON r.huisgenoot_id=v.huisgenoot_id AND r.totaal_centen=v.mijn_centen AND (r.activiteiten_detail->0->>'mijn_centen')::int=v.mijn_centen), 3);
SELECT klopt('B1 som klopt op de cent, ongedaan telt niet mee', (SELECT string_agg(huisgenoot_naam||':'||r.totaal_centen, ',' ORDER BY huisgenoot_naam) FROM sd_maandoverzicht_regels r JOIN sd_maandoverzichten m ON m.id=r.maandoverzicht_id AND m.maand_sleutel='2025-03' WHERE r.totaal_centen>0), 'P1:70,P3:69,P6:69');
SELECT klopt('B1 niet-drinker betaalt niets', (SELECT totaal_centen::text||activiteiten_detail::text FROM sd_maandoverzicht_regels WHERE huisgenoot_naam='P2'), '0[]');

-- A5/B5: op slot na afsluiten
SELECT klopt('A5 aanpassen na afsluiten', zet(5,2,NULL,true), 'De maand maart 2025 is afgesloten. Wie erbij was en wie meedronk staat nu vast.');
SELECT klopt('A5 ook niet via een andere weg', fout(format('DELETE FROM sd_activiteit_aanwezigheid WHERE activiteit_id=%L', act(5))), 'De maand maart 2025 is afgesloten. Wie erbij was en wie meedronk staat nu vast.');
SELECT klopt('B5 nog eens afsluiten verandert niets', (sd_close_month(2025,3)->>'already_closed'), 'true');
SELECT klopt('Deel na afsluiten = wat er is berekend', (sd_r07_activiteit_stand(act(5),p(1))->>'mijn_deel_centen')::int, 70);

-- Zonder bier telt de datum; verwijderen van de activiteit zelf mag nog
SELECT maak(6, '2025-03-20', ARRAY[1,2]);
INSERT INTO sd_activiteiten(id,titel,datum) VALUES (act(7),'Leeg','2025-04-20');
SELECT klopt('A5 geen bier: datum telt', sd_r07_afgesloten_maand(act(6)), 'maart 2025');
SELECT klopt('Activiteit verwijderen kan nog', fout(format('DELETE FROM sd_activiteiten WHERE id=%L', act(6))), 'geen fout');

-- Over de maandgrens: per maand afgerond
SELECT maak(8, '2025-05-31', ARRAY[1,2,3]);
SELECT bier(8, 1, '2025-05-31 23:00+02', 100); SELECT bier(8, 1, '2025-06-01 01:00+02', 100);
SELECT klopt('Maandgrens: deel telt beide maanden', (sd_r07_activiteit_stand(act(8),p(1))->>'mijn_deel_centen')::int, 68);
SELECT sd_close_month(2025,5) IS NOT NULL AS gesloten;
SELECT klopt('Maandgrens: zelfde deel na afsluiten van de eerste', (sd_r07_activiteit_stand(act(8),p(1))->>'mijn_deel_centen')::int, 68);

-- Bestaande wegen blijven werken
SELECT klopt('Beheer bewaart een activiteit', fout(format('SELECT sd_admin_save_activiteit(%L,%L,current_date,true,NULL,NULL,NULL,NULL,true,NULL)', act(3), 'Nieuwe naam')), 'geen fout');
SELECT klopt('RLS aan', (SELECT relrowsecurity FROM pg_class WHERE relname='sd_activiteit_niet_drinkers'), true);
SELECT 'Alle controles geslaagd';
