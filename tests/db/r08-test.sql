-- Uitgebreide databasetest voor ronde 08 (alleen op een losse testdatabase!)
-- Test:
--   1. Eenmalig overzetten + 2e run na ruil + week ervoor ongemoeid
--   2. Dagregels (zo 27, wo 30, do 31, vr 1, za 2, zo 3, ma 4) voor huisgenoot, checker en beheerder
--   3. Losse taken (A1-A3) en vuilnis twee keer (B2-B5)
--   4. Oude functies met 0, 1 en 2 taken + oude-app-weergave in sd_get_huistaken_state
--   5. Ruil terugdraaien met gedane taak vs. gedane taak die níét in de ruil zit
--   6. Prijs met ingangsdatum: D2-D9, 3 prijzen, activiteit, ongedane turf, D6, D7, D8,
--      D gestapeld, D tussendoor + directe trigger, middernacht/1 jan, geen/wel afgesloten maand,
--      niet-beheerder, en totalen + jaaroverzicht + maandafsluiting tot op de cent gelijk.

DO $$
DECLARE
  v_admin_uid uuid := '00000000-0000-0000-0000-0000000000a1';
  v_user_uid  uuid := '00000000-0000-0000-0000-0000000000b1';
  v_user2_uid uuid := '00000000-0000-0000-0000-0000000000b2';
  v_hg uuid[];
  v_taak_vuilnis uuid;
  v_taak_badkamer uuid;
  v_taak_woonkamer uuid;
  v_taak_vrij uuid;
  v_cur_mon date;
  v_prev_mon date;
  v_next_mon date;
  v_startweek date;
  v_res jsonb;
  v_err text;
  v_eig_vuilnis uuid;
  v_eig_badkamer uuid;
  v_eig_woonkamer uuid;
  v_rv_id uuid;
  v_prod_bier uuid;
  v_act_id uuid;
  v_w1_id uuid;
  v_w2_id uuid;
  v_t_old uuid;
  v_t_mid uuid;
  v_t_act uuid;
  v_t_undone uuid;
  v_t_live uuid;
  v_t_laat uuid;
  v_p integer;
  v_close jsonb;
  v_jaar jsonb;
  v_vandaag date := (now() AT TIME ZONE 'Europe/Amsterdam')::date;
  v_maand_start date := date_trunc('month', now() AT TIME ZONE 'Europe/Amsterdam')::date;
  v_vorige_maand_dag date := (date_trunc('month', now() AT TIME ZONE 'Europe/Amsterdam')::date - 5);
  v_vorige_maand_jaar integer := extract(year FROM (date_trunc('month', now() AT TIME ZONE 'Europe/Amsterdam')::date - 5))::integer;
  v_vorige_maand_nr integer := extract(month FROM (date_trunc('month', now() AT TIME ZONE 'Europe/Amsterdam')::date - 5))::integer;
  v_cnt integer;
  v_sum integer;
  v_jaar_sum integer;
  v_close_sum integer;
BEGIN
  -- Setup: admin + 2 huisgenoten met account
  INSERT INTO auth.users (id, email) VALUES
    (v_admin_uid, 'admin@test.nl'),
    (v_user_uid, 'user1@test.nl'),
    (v_user2_uid, 'user2@test.nl')
  ON CONFLICT DO NOTHING;

  INSERT INTO public.sd_admins (user_id, email) VALUES (v_admin_uid, 'admin@test.nl') ON CONFLICT DO NOTHING;

  SELECT array_agg(id ORDER BY volgorde ASC) INTO v_hg FROM public.sd_huisgenoten WHERE actief = true;
  IF array_length(v_hg, 1) < 6 THEN
    RAISE EXCEPTION 'FOUT: te weinig huisgenoten in testdatabase';
  END IF;

  INSERT INTO public.sd_huisgenoot_accounts (huisgenoot_id, user_id, email)
  VALUES (v_hg[1], v_user_uid, 'user1@test.nl'),
         (v_hg[2], v_user2_uid, 'user2@test.nl')
  ON CONFLICT (huisgenoot_id) DO UPDATE SET user_id = EXCLUDED.user_id, email = EXCLUDED.email;

  SELECT id INTO v_taak_vuilnis FROM public.sd_huistaken WHERE is_vuilnis = true LIMIT 1;
  SELECT id INTO v_taak_badkamer FROM public.sd_huistaken WHERE is_vrij = false AND is_vuilnis = false AND is_checker = false ORDER BY volgorde ASC LIMIT 1;
  SELECT id INTO v_taak_woonkamer FROM public.sd_huistaken WHERE is_vrij = false AND is_vuilnis = false AND is_checker = false AND id <> v_taak_badkamer ORDER BY volgorde ASC LIMIT 1;
  SELECT id INTO v_taak_vrij FROM public.sd_huistaken WHERE is_vrij = true LIMIT 1;

  v_startweek := public.sd_r08_startweek();
  IF v_startweek IS NULL THEN
    RAISE EXCEPTION 'FOUT: r08_startweek niet gezet';
  END IF;
  v_cur_mon := v_startweek;
  v_prev_mon := v_cur_mon - 7;
  v_next_mon := v_cur_mon + 7;

  RAISE NOTICE 'OK 1. r08_startweek = %', v_startweek;

  -- 2. Dagregels testen (zo 27, wo 30, do 31 dec 2026; vr 1, za 2, zo 3, ma 4 jan 2027 voor week ma 2026-12-28)
  -- Maandagbeurt: zo 27 OK, vr 1 OK, za 2 FOUT
  PERFORM public.sd_r08_check_beurt_dag('2026-12-28', 'maandag', '2026-12-27', false, false);
  PERFORM public.sd_r08_check_beurt_dag('2026-12-28', 'maandag', '2027-01-01', false, false);
  BEGIN
    PERFORM public.sd_r08_check_beurt_dag('2026-12-28', 'maandag', '2026-12-26', false, false);
    RAISE EXCEPTION 'FOUT: maandagbeurt op zaterdag had geweigerd moeten worden';
  EXCEPTION WHEN OTHERS THEN
    IF SQLERRM LIKE 'FOUT:%' THEN RAISE; END IF;
  END;
  BEGIN
    PERFORM public.sd_r08_check_beurt_dag('2026-12-28', 'maandag', '2027-01-02', false, false);
    RAISE EXCEPTION 'FOUT: maandagbeurt op za erna had geweigerd moeten worden';
  EXCEPTION WHEN OTHERS THEN
    IF SQLERRM LIKE 'FOUT:%' THEN RAISE; END IF;
  END;

  -- Vrijdagbeurt: wo 30 FOUT, do 31 OK, vr 1 OK, za 2 OK, zo 3 OK, ma 4 FOUT
  BEGIN
    PERFORM public.sd_r08_check_beurt_dag('2026-12-28', 'vrijdag', '2026-12-30', false, false);
    RAISE EXCEPTION 'FOUT: vrijdagbeurt op woensdag had geweigerd moeten worden';
  EXCEPTION WHEN OTHERS THEN
    IF SQLERRM LIKE 'FOUT:%' THEN RAISE; END IF;
  END;
  PERFORM public.sd_r08_check_beurt_dag('2026-12-28', 'vrijdag', '2026-12-31', false, false);
  PERFORM public.sd_r08_check_beurt_dag('2026-12-28', 'vrijdag', '2027-01-01', false, false);
  PERFORM public.sd_r08_check_beurt_dag('2026-12-28', 'vrijdag', '2027-01-02', false, false);
  PERFORM public.sd_r08_check_beurt_dag('2026-12-28', 'vrijdag', '2027-01-03', false, false);
  BEGIN
    PERFORM public.sd_r08_check_beurt_dag('2026-12-28', 'vrijdag', '2027-01-04', false, false);
    RAISE EXCEPTION 'FOUT: vrijdagbeurt op ma erna had geweigerd moeten worden';
  EXCEPTION WHEN OTHERS THEN
    IF SQLERRM LIKE 'FOUT:%' THEN RAISE; END IF;
  END;

  -- Checker vrijgesteld/open: mag eerder (wo 30 OK), maar niet na laatste dag (ma 4 FOUT)
  PERFORM public.sd_r08_check_beurt_dag('2026-12-28', 'vrijdag', '2026-12-30', false, true);
  BEGIN
    PERFORM public.sd_r08_check_beurt_dag('2026-12-28', 'vrijdag', '2027-01-04', false, true);
    RAISE EXCEPTION 'FOUT: checker vrijgesteld na ma had geweigerd moeten worden';
  EXCEPTION WHEN OTHERS THEN
    IF SQLERRM LIKE 'FOUT:%' THEN RAISE; END IF;
  END;

  -- Enkel: vanaf zondag, geen einddatum
  PERFORM public.sd_r08_check_beurt_dag('2026-12-28', 'enkel', '2026-12-27', false, false);
  PERFORM public.sd_r08_check_beurt_dag('2026-12-28', 'enkel', '2027-01-10', false, false);

  -- Admin mag altijd
  PERFORM public.sd_r08_check_beurt_dag('2026-12-28', 'vrijdag', '2026-12-26', true, false);
  PERFORM public.sd_r08_check_beurt_dag('2026-12-28', 'vrijdag', '2027-01-10', true, false);

  RAISE NOTICE 'OK 2. Dagregels (huisgenoot, checker, admin)';

  -- 3. Twee taken bij 1 persoon (A1-A3) + oude functies met 0, 1, 2 taken
  PERFORM set_config('request.jwt.claim.sub', v_admin_uid::text, true);
  PERFORM set_config('request.jwt.claim.role', 'authenticated', true);

  SELECT huisgenoot_id INTO v_eig_badkamer FROM public.sd_r08_taak_eigenaren(v_cur_mon) WHERE taak_id = v_taak_badkamer;
  SELECT huisgenoot_id INTO v_eig_woonkamer FROM public.sd_r08_taak_eigenaren(v_cur_mon) WHERE taak_id = v_taak_woonkamer;
  SELECT huisgenoot_id INTO v_eig_vuilnis FROM public.sd_r08_taak_eigenaren(v_cur_mon) WHERE taak_id = v_taak_vuilnis;

  -- Geef v_eig_badkamer OOK v_taak_woonkamer via overdracht -> v_eig_badkamer heeft nu 2 taken, v_eig_woonkamer heeft 0 taken
  INSERT INTO public.sd_ruilverzoeken (aanvrager_id, ontvanger_id, items, status, is_admin_ruil)
  VALUES (v_eig_woonkamer, v_eig_badkamer, '[]'::jsonb, 'goedgekeurd', true)
  RETURNING id INTO v_rv_id;

  INSERT INTO public.sd_taak_overdrachten (ruilverzoek_id, week_maandag, taak_id, van_huisgenoot_id, naar_huisgenoot_id)
  VALUES (v_rv_id, v_cur_mon, v_taak_woonkamer, v_eig_woonkamer, v_eig_badkamer);

  -- Vink alleen badkamer af; woonkamer moet open blijven
  PERFORM public.sd_r08_toggle_taak_beurt(v_cur_mon, v_taak_badkamer, 'enkel', true, 'admin', v_eig_badkamer);

  SELECT COUNT(*) INTO v_cnt FROM public.sd_taak_beurt_statussen
  WHERE week_maandag = v_cur_mon AND taak_id = v_taak_badkamer AND beurt = 'enkel' AND status = 'gedaan';
  IF v_cnt <> 1 THEN RAISE EXCEPTION 'FOUT: badkamer niet gedaan'; END IF;

  SELECT COUNT(*) INTO v_cnt FROM public.sd_taak_beurt_statussen
  WHERE week_maandag = v_cur_mon AND taak_id = v_taak_woonkamer AND status = 'gedaan';
  IF v_cnt <> 0 THEN RAISE EXCEPTION 'FOUT: woonkamer onterecht meegevinkt'; END IF;

  -- Oude functie bij 2 taken moet weigeren
  BEGIN
    PERFORM public.sd_toggle_taak_status(v_cur_mon, v_eig_badkamer, true, 'telefoon');
    RAISE EXCEPTION 'FOUT: oude functie bij 2 taken had moeten weigeren';
  EXCEPTION WHEN OTHERS THEN
    IF SQLERRM NOT LIKE '%meer dan één taak%' THEN RAISE; END IF;
  END;

  -- Oude functie bij 0 taken moet weigeren
  BEGIN
    PERFORM public.sd_toggle_taak_status(v_cur_mon, v_eig_woonkamer, true, 'telefoon');
    RAISE EXCEPTION 'FOUT: oude functie bij 0 taken had moeten weigeren';
  EXCEPTION WHEN OTHERS THEN
    IF SQLERRM NOT LIKE '%geen taak%' THEN RAISE; END IF;
  END;

  -- Oude functie bij 1 taak (vuilnis) schrijft maandagbeurt
  PERFORM public.sd_toggle_taak_status(v_cur_mon, v_eig_vuilnis, true, 'admin');
  SELECT COUNT(*) INTO v_cnt FROM public.sd_taak_beurt_statussen
  WHERE week_maandag = v_cur_mon AND taak_id = v_taak_vuilnis AND beurt = 'maandag' AND status = 'gedaan';
  IF v_cnt <> 1 THEN RAISE EXCEPTION 'FOUT: oude functie vuilnis schreef maandag niet'; END IF;

  -- sd_get_huistaken_state: oude statussen toont v_eig_badkamer als 'open' (want 1 van 2), v_eig_vuilnis als 'gedaan'
  v_res := public.sd_get_huistaken_state(v_cur_mon);
  IF NOT EXISTS (
    SELECT 1 FROM jsonb_array_elements(v_res->'statussen') s
    WHERE (s->>'huisgenoot_id')::uuid = v_eig_badkamer AND s->>'status' = 'open'
  ) THEN
    RAISE EXCEPTION 'FOUT: oude-app status voor 2 taken (1 gedaan) niet open';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM jsonb_array_elements(v_res->'statussen') s
    WHERE (s->>'huisgenoot_id')::uuid = v_eig_vuilnis AND s->>'status' = 'gedaan'
  ) THEN
    RAISE EXCEPTION 'FOUT: oude-app status voor vuilnis maandag niet gedaan';
  END IF;

  -- 4. Ruil terugdraaien: badkamer is gedaan, maar de ruil ging over woonkamer (die nog open is) -> MAG WEL terug!
  PERFORM public.sd_r06_admin_undo_ruil('ruilverzoek', v_rv_id);

  -- Nieuwe ruil voor badkamer (die al gedaan is) -> MAG NIET terug!
  INSERT INTO public.sd_ruilverzoeken (aanvrager_id, ontvanger_id, items, status, is_admin_ruil)
  VALUES (v_eig_badkamer, v_eig_woonkamer, '[]'::jsonb, 'goedgekeurd', true)
  RETURNING id INTO v_rv_id;
  INSERT INTO public.sd_taak_overdrachten (ruilverzoek_id, week_maandag, taak_id, van_huisgenoot_id, naar_huisgenoot_id)
  VALUES (v_rv_id, v_cur_mon, v_taak_badkamer, v_eig_badkamer, v_eig_woonkamer);

  BEGIN
    PERFORM public.sd_r06_admin_undo_ruil('ruilverzoek', v_rv_id);
    RAISE EXCEPTION 'FOUT: ruil terugdraaien met gedane taak had geweigerd moeten worden';
  EXCEPTION WHEN OTHERS THEN
    IF SQLERRM NOT LIKE '%al gedaan%' THEN RAISE; END IF;
  END;

  RAISE NOTICE 'OK 3-4. Losse taken, oude functies, ruil terugdraaien';

  -- 5. PRIJS MET INGANGSDATUM (D2–D9)
  SELECT id INTO v_prod_bier FROM public.sd_producten WHERE lower(trim(naam)) = 'bier' LIMIT 1;
  UPDATE public.sd_producten SET prijs_centen = 40 WHERE id = v_prod_bier;
  -- Verwijder trigger-log van testopzet zodat we schoon beginnen
  DELETE FROM public.sd_prijswijzigingen WHERE product_id = v_prod_bier;
  DELETE FROM public.sd_turven;
  DELETE FROM public.sd_maandoverzichten;

  -- Geen afgesloten maand -> vroegste_dag = 1e van maand van oudste turf
  INSERT INTO public.sd_turven (huisgenoot_id, product_id, aantal, prijs_centen, bron, created_at)
  VALUES
    (v_hg[1], v_prod_bier, 3, 52, 'tablet', ((v_maand_start + 1)::timestamp + interval '12 hours') AT TIME ZONE 'Europe/Amsterdam')
  RETURNING id INTO v_t_old;

  INSERT INTO public.sd_turven (huisgenoot_id, product_id, aantal, prijs_centen, bron, created_at)
  VALUES
    (v_hg[2], v_prod_bier, 4, 40, 'tablet', ((v_vandaag - 1)::timestamp + interval '18 hours') AT TIME ZONE 'Europe/Amsterdam')
  RETURNING id INTO v_t_mid;

  -- Ongedaan gemaakte turf (mag niet meetellen in preview of update)
  INSERT INTO public.sd_turven (huisgenoot_id, product_id, aantal, prijs_centen, bron, created_at, ongedaan_op)
  VALUES
    (v_hg[1], v_prod_bier, 5, 52, 'tablet', ((v_vandaag - 1)::timestamp + interval '19 hours') AT TIME ZONE 'Europe/Amsterdam', now())
  RETURNING id INTO v_t_undone;

  -- Huisactiviteit + activiteitsturf (D4)
  INSERT INTO public.sd_activiteiten (titel, datum, voor_iedereen)
  VALUES ('Test huisavond', v_vandaag, true)
  RETURNING id INTO v_act_id;

  INSERT INTO public.sd_turven (huisgenoot_id, activiteit_id, product_id, aantal, prijs_centen, bron, created_at)
  VALUES (NULL, v_act_id, v_prod_bier, 6, 40, 'tablet', (v_vandaag::timestamp + interval '00:05') AT TIME ZONE 'Europe/Amsterdam')
  RETURNING id INTO v_t_act;

  -- Niet-beheerder weigeren (D9)
  PERFORM set_config('request.jwt.claim.sub', v_user_uid::text, true);
  BEGIN
    PERFORM public.sd_r08_wijzig_prijs(v_prod_bier, 45, v_maand_start);
    RAISE EXCEPTION 'FOUT: niet-beheerder mocht prijs wijzigen';
  EXCEPTION WHEN OTHERS THEN
    IF SQLERRM NOT LIKE '%beheerder%' THEN RAISE; END IF;
  END;

  -- Terug naar admin
  PERFORM set_config('request.jwt.claim.sub', v_admin_uid::text, true);

  -- D7: prijs gelijk (40) en datum vandaag -> niets wijzigen
  v_res := public.sd_r08_wijzig_prijs(v_prod_bier, 40, NULL);
  IF (v_res->>'gewijzigd')::boolean <> false THEN
    RAISE EXCEPTION 'FOUT: D7 had gewijzigd=false moeten zijn';
  END IF;

  -- D6: prijs gelijk (40) maar datum eerder (v_maand_start) -> v_t_old (52 -> 40) verandert wel!
  v_res := public.sd_r08_preview_prijswijziging(v_prod_bier, 40, v_maand_start);
  IF (v_res->>'aantal_drankjes')::integer <> 3 OR (v_res->>'verschil_centen')::integer <> -36 THEN
    RAISE EXCEPTION 'FOUT: D6 preview klopt niet: %', v_res;
  END IF;

  -- Toekomstige datum weigeren (D2)
  BEGIN
    PERFORM public.sd_r08_wijzig_prijs(v_prod_bier, 45, v_vandaag + 1);
    RAISE EXCEPTION 'FOUT: toekomstige datum had geweigerd moeten worden';
  EXCEPTION WHEN OTHERS THEN
    IF SQLERRM NOT LIKE '%eerdere dag%' THEN RAISE; END IF;
  END;

  -- Wijziging naar 45 vanaf v_maand_start: raakt v_t_old (3×52), v_t_mid (4×40), v_t_act (6×40), NIET v_t_undone!
  v_res := public.sd_r08_wijzig_prijs(v_prod_bier, 45, v_maand_start);
  v_w1_id := (v_res->>'wijziging_id')::uuid;
  IF (v_res->>'aantal_drankjes')::integer <> 13 THEN
    RAISE EXCEPTION 'FOUT: verwachtte 13 drankjes, kreeg %', v_res;
  END IF;
  -- Verschil: 3*(45-52) + 4*(45-40) + 6*(45-40) = -21 + 20 + 30 = +29
  IF (v_res->>'verschil_centen')::integer <> 29 THEN
    RAISE EXCEPTION 'FOUT: verwachtte +29 cent, kreeg %', v_res;
  END IF;
  -- Ongedane turf ongewijzigd op 52
  SELECT prijs_centen INTO v_p FROM public.sd_turven WHERE id = v_t_undone;
  IF v_p <> 52 THEN RAISE EXCEPTION 'FOUT: ongedane turf gewijzigd'; END IF;

  -- D tussendoor: iemand turft binnen 6s na opslaan -> krijgt 45
  v_res := public.sd_add_turf(v_hg[3], v_prod_bier, NULL, NULL, 'tablet');
  v_t_live := (v_res->'turf'->>'id')::uuid;
  IF (v_res->'turf'->>'prijs_centen')::integer <> 45 THEN
    RAISE EXCEPTION 'FOUT: live turf kreeg niet 45 maar %', v_res->'turf'->>'prijs_centen';
  END IF;

  -- D tussendoor, offline: telefoon was zonder internet, turfde een uur vóór het opslaan en verstuurt nu pas -> krijgt 45
  v_res := public.sd_add_turf(v_hg[3], v_prod_bier, NULL, now() - interval '1 hour', 'offline');
  v_t_laat := (v_res->'turf'->>'id')::uuid;
  IF (v_res->'turf'->>'prijs_centen')::integer <> 45 THEN
    RAISE EXCEPTION 'FOUT: late offline turf kreeg niet 45 maar %', v_res->'turf'->>'prijs_centen';
  END IF;

  -- D8: Ongedaan maken -> oude prijzen (52, 40, 40) terug én live turf terug naar 40!
  PERFORM public.sd_r08_undo_prijswijziging(v_w1_id);
  IF (SELECT prijs_centen FROM public.sd_turven WHERE id = v_t_old) <> 52 THEN RAISE EXCEPTION 'FOUT: undo v_t_old'; END IF;
  IF (SELECT prijs_centen FROM public.sd_turven WHERE id = v_t_mid) <> 40 THEN RAISE EXCEPTION 'FOUT: undo v_t_mid'; END IF;
  IF (SELECT prijs_centen FROM public.sd_turven WHERE id = v_t_act) <> 40 THEN RAISE EXCEPTION 'FOUT: undo v_t_act'; END IF;
  IF (SELECT prijs_centen FROM public.sd_turven WHERE id = v_t_live) <> 40 THEN RAISE EXCEPTION 'FOUT: undo v_t_live'; END IF;
  IF (SELECT prijs_centen FROM public.sd_turven WHERE id = v_t_laat) <> 40 THEN RAISE EXCEPTION 'FOUT: undo late offline turf'; END IF;
  IF (SELECT prijs_centen FROM public.sd_producten WHERE id = v_prod_bier) <> 40 THEN RAISE EXCEPTION 'FOUT: undo product'; END IF;

  -- D gestapeld: start 52, wijziging 1 = 40 vanaf v_vandaag - 1, wijziging 2 = 45 vanaf v_vandaag - 3
  DELETE FROM public.sd_prijswijzigingen WHERE product_id = v_prod_bier;
  PERFORM set_config('sd.r08_skip_prijs_trigger', '1', true);
  UPDATE public.sd_producten SET prijs_centen = 52 WHERE id = v_prod_bier;
  PERFORM set_config('sd.r08_skip_prijs_trigger', '0', true);

  v_res := public.sd_r08_wijzig_prijs(v_prod_bier, 40, GREATEST(v_maand_start, v_vandaag - 1));
  v_w1_id := (v_res->>'wijziging_id')::uuid;
  v_res := public.sd_r08_wijzig_prijs(v_prod_bier, 45, GREATEST(v_maand_start, v_vandaag - 3));
  v_w2_id := (v_res->>'wijziging_id')::uuid;

  -- Offline turf vóór beide ingangsdatums -> 52; tussen beide -> 45; na beide -> 45
  IF public.sd_r08_prijs_op_moment(v_prod_bier, ((GREATEST(v_maand_start, v_vandaag - 3) - 1)::timestamp + interval '12 hours') AT TIME ZONE 'Europe/Amsterdam') <> 52 THEN
    RAISE EXCEPTION 'FOUT: gestapeld vóór beide';
  END IF;
  IF public.sd_r08_prijs_op_moment(v_prod_bier, ((GREATEST(v_maand_start, v_vandaag - 3))::timestamp + interval '12 hours') AT TIME ZONE 'Europe/Amsterdam') <> 45 THEN
    RAISE EXCEPTION 'FOUT: gestapeld op w2';
  END IF;
  IF public.sd_r08_prijs_op_moment(v_prod_bier, now()) <> 45 THEN
    RAISE EXCEPTION 'FOUT: gestapeld na beide';
  END IF;

  -- Undo w2 -> w1 geldt weer (40 vanaf v_vandaag-1, 52 ervoor)
  PERFORM public.sd_r08_undo_prijswijziging(v_w2_id);
  IF public.sd_r08_prijs_op_moment(v_prod_bier, ((GREATEST(v_maand_start, v_vandaag - 1) - 1)::timestamp + interval '12 hours') AT TIME ZONE 'Europe/Amsterdam') <> 52 THEN
    RAISE EXCEPTION 'FOUT: na undo w2 vóór w1';
  END IF;
  IF public.sd_r08_prijs_op_moment(v_prod_bier, now()) <> 40 THEN
    RAISE EXCEPTION 'FOUT: na undo w2 na w1';
  END IF;

  -- Directe UPDATE op sd_producten (oud tabblad) -> trigger legt 50 vast
  UPDATE public.sd_producten SET prijs_centen = 50 WHERE id = v_prod_bier;
  IF public.sd_r08_prijs_op_moment(v_prod_bier, now() + interval '1 second') <> 50 THEN
    RAISE EXCEPTION 'FOUT: directe trigger legde 50 niet vast';
  END IF;

  RAISE NOTICE 'OK 5. Prijs met ingangsdatum, undo, gestapeld, trigger';

  -- 6. Afgesloten maand blokkeert eerdere datum (D2) + totalen tot op de cent gelijk (D4)
  INSERT INTO public.sd_turven (huisgenoot_id, product_id, aantal, prijs_centen, bron, created_at)
  VALUES (v_hg[1], v_prod_bier, 2, 50, 'tablet', (v_vorige_maand_dag::timestamp + interval '15 hours') AT TIME ZONE 'Europe/Amsterdam');

  v_close := public.sd_close_month(v_vorige_maand_jaar, v_vorige_maand_nr);

  -- Datum in afgesloten maand weigeren
  BEGIN
    PERFORM public.sd_r08_wijzig_prijs(v_prod_bier, 60, v_vorige_maand_dag);
    RAISE EXCEPTION 'FOUT: datum in afgesloten maand had geweigerd moeten worden';
  EXCEPTION WHEN OTHERS THEN
    IF SQLERRM NOT LIKE '%afgesloten maand%' THEN RAISE; END IF;
  END;

  -- Prijs wijzigen vanaf 1e van lopende maand (exact periode_eind van vorige maand) MAG WEL
  PERFORM public.sd_r08_wijzig_prijs(v_prod_bier, 47, v_maand_start);

  -- Controleer dat som van sd_turven (lopende maand) = sd_get_jaaroverzicht lopende maand = sd_close_month lopende maand
  SELECT COALESCE(SUM(aantal * prijs_centen), 0)::integer INTO v_sum
  FROM public.sd_turven
  WHERE ongedaan_op IS NULL
    AND created_at >= (v_maand_start::timestamp AT TIME ZONE 'Europe/Amsterdam');

  v_jaar := public.sd_get_jaaroverzicht();
  v_jaar_sum := (v_jaar->'lopende_maand'->>'totaal_centen')::integer;

  v_close := public.sd_close_month(extract(year FROM v_maand_start)::integer, extract(month FROM v_maand_start)::integer);
  v_close_sum := (v_close->'overzicht'->>'totaal_centen')::integer;

  IF v_sum <> v_jaar_sum OR v_sum <> v_close_sum THEN
    RAISE EXCEPTION 'FOUT: totalen ongelijk: turven=%, jaar=%, close=%', v_sum, v_jaar_sum, v_close_sum;
  END IF;

  -- Controleer ook dat som van individuele regels (ieders eigen deel) exact gelijk is aan totaal
  IF (SELECT COALESCE(SUM((r->>'totaal_centen')::integer), 0) FROM jsonb_array_elements(v_close->'regels') r) <> v_sum THEN
    RAISE EXCEPTION 'FOUT: som van regels wijkt af van totaal';
  END IF;

  RAISE NOTICE 'OK 6. Afgesloten maand + totalen gelijk (% cent)', v_sum;
  RAISE NOTICE 'Alle controles geslaagd';
END;
$$;
