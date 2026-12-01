-- ============================================================================
-- Huize Simba — Migratie Ronde 01
-- STRIKT ADDITIEF EN IDEMPOTENT: alleen sd_-objecten, RLS aan op alle tabellen.
-- Raakt geen tabellen van de studiewebsite en verandert geen Supabase Auth-instellingen.
-- NIET uitvoeren door Antigravity; Claude Code voert dit uit na controle.
-- ============================================================================

-- 1. ADDITIEVE KOLOMMEN OP BESTAANDE TABELLEN
-- ----------------------------------------------------------------------------

-- 1a. sd_activiteiten uitbreiden voor genodigden, datumwijziging en datumprikker-koppeling
ALTER TABLE public.sd_activiteiten
  ADD COLUMN IF NOT EXISTS voor_iedereen boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS uitgenodigd_op timestamptz NOT NULL DEFAULT now(),
  ADD COLUMN IF NOT EXISTS datum_gewijzigd_op timestamptz,
  ADD COLUMN IF NOT EXISTS gemaakt_door_id uuid REFERENCES public.sd_huisgenoten(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS prikker_id uuid;

-- 1b. sd_turven uitbreiden voor turven op een huisactiviteit
-- Huisactiviteit-turfs hebben huisgenoot_id = NULL en activiteit_id = <uuid>,
-- zodat ze nooit op iemands eigen rekening worden opgeteld.
ALTER TABLE public.sd_turven
  ALTER COLUMN huisgenoot_id DROP NOT NULL;

ALTER TABLE public.sd_turven
  ADD COLUMN IF NOT EXISTS activiteit_id uuid REFERENCES public.sd_activiteiten(id) ON DELETE RESTRICT,
  ADD COLUMN IF NOT EXISTS geturfd_door_id uuid REFERENCES public.sd_huisgenoten(id) ON DELETE SET NULL;

ALTER TABLE public.sd_turven
  DROP CONSTRAINT IF EXISTS sd_turven_eigenaar_check;
ALTER TABLE public.sd_turven
  ADD CONSTRAINT sd_turven_eigenaar_check
  CHECK (huisgenoot_id IS NOT NULL OR activiteit_id IS NOT NULL);

-- 1c. sd_maandoverzichten & sd_maandoverzicht_regels uitbreiden voor aparte vermelding huisactiviteiten
ALTER TABLE public.sd_maandoverzichten
  ADD COLUMN IF NOT EXISTS activiteiten_overzicht jsonb NOT NULL DEFAULT '[]'::jsonb;

ALTER TABLE public.sd_maandoverzicht_regels
  ADD COLUMN IF NOT EXISTS activiteiten_detail jsonb NOT NULL DEFAULT '[]'::jsonb;

-- 2. NIEUWE TABELLEN (ALLEMAAL MET PREFIX sd_)
-- ----------------------------------------------------------------------------

-- 2a. Genodigden per huisactiviteit
CREATE TABLE IF NOT EXISTS public.sd_activiteit_genodigden (
  activiteit_id uuid NOT NULL REFERENCES public.sd_activiteiten(id) ON DELETE CASCADE,
  huisgenoot_id uuid NOT NULL REFERENCES public.sd_huisgenoten(id) ON DELETE CASCADE,
  uitgenodigd_op timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (activiteit_id, huisgenoot_id)
);

-- 2b. Aanwezigheid (Ja/Nee) per huisactiviteit
CREATE TABLE IF NOT EXISTS public.sd_activiteit_aanwezigheid (
  activiteit_id uuid NOT NULL REFERENCES public.sd_activiteiten(id) ON DELETE CASCADE,
  huisgenoot_id uuid NOT NULL REFERENCES public.sd_huisgenoten(id) ON DELETE CASCADE,
  status text NOT NULL CHECK (status IN ('ja', 'nee')),
  geantwoord_op timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (activiteit_id, huisgenoot_id)
);

-- 2c. Datumprikkers
CREATE TABLE IF NOT EXISTS public.sd_datumprikkers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  titel text NOT NULL CHECK (char_length(trim(titel)) BETWEEN 1 AND 120),
  omschrijving text,
  locatie text,
  maker_id uuid REFERENCES public.sd_huisgenoten(id) ON DELETE SET NULL,
  voor_iedereen boolean NOT NULL DEFAULT true,
  deadline date,
  status text NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'gesloten')),
  gekozen_optie_id uuid,
  activiteit_id uuid REFERENCES public.sd_activiteiten(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- 2d. Genodigden per datumprikker
CREATE TABLE IF NOT EXISTS public.sd_datumprikker_genodigden (
  prikker_id uuid NOT NULL REFERENCES public.sd_datumprikkers(id) ON DELETE CASCADE,
  huisgenoot_id uuid NOT NULL REFERENCES public.sd_huisgenoten(id) ON DELETE CASCADE,
  PRIMARY KEY (prikker_id, huisgenoot_id)
);

-- 2e. Datumopties per datumprikker
CREATE TABLE IF NOT EXISTS public.sd_datumprikker_opties (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  prikker_id uuid NOT NULL REFERENCES public.sd_datumprikkers(id) ON DELETE CASCADE,
  datum date NOT NULL,
  hele_dag boolean NOT NULL DEFAULT true,
  start_tijd text CHECK (start_tijd IS NULL OR start_tijd ~ '^[0-2][0-9]:[0-5][0-9]$'),
  eind_tijd text CHECK (eind_tijd IS NULL OR eind_tijd ~ '^[0-2][0-9]:[0-5][0-9]$'),
  volgorde integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- 2f. Antwoorden (ja/misschien/nee) per optie per huisgenoot
CREATE TABLE IF NOT EXISTS public.sd_datumprikker_antwoorden (
  optie_id uuid NOT NULL REFERENCES public.sd_datumprikker_opties(id) ON DELETE CASCADE,
  prikker_id uuid NOT NULL REFERENCES public.sd_datumprikkers(id) ON DELETE CASCADE,
  huisgenoot_id uuid NOT NULL REFERENCES public.sd_huisgenoten(id) ON DELETE CASCADE,
  status text NOT NULL CHECK (status IN ('ja', 'misschien', 'nee')),
  opmerking text,
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (optie_id, huisgenoot_id)
);

-- 2g. Logboek voor agenda- en datumprikkermeldingen (voorkomt dubbele meldingen)
CREATE TABLE IF NOT EXISTS public.sd_agenda_melding_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  dedup_key text UNIQUE,
  soort text NOT NULL CHECK (soort IN (
    'activiteit_nieuw',
    'activiteit_datum_gewijzigd',
    'activiteit_herinnering_7d',
    'activiteit_genodigde_toegevoegd',
    'prikker_nieuw',
    'prikker_herinnering_deadline',
    'prikker_datum_gekozen'
  )),
  activiteit_id uuid REFERENCES public.sd_activiteiten(id) ON DELETE SET NULL,
  prikker_id uuid REFERENCES public.sd_datumprikkers(id) ON DELETE SET NULL,
  huisgenoot_id uuid REFERENCES public.sd_huisgenoten(id) ON DELETE SET NULL,
  kanaal text NOT NULL DEFAULT 'none' CHECK (kanaal IN ('push', 'email', 'none')),
  titel text NOT NULL,
  bericht text NOT NULL,
  status text NOT NULL CHECK (status IN ('sent', 'failed', 'skipped', 'no_channel')),
  fout text,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- Indexen
CREATE INDEX IF NOT EXISTS sd_turven_activiteit_idx
  ON public.sd_turven (activiteit_id)
  WHERE ongedaan_op IS NULL AND activiteit_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS sd_activiteit_aanwezigheid_act_idx
  ON public.sd_activiteit_aanwezigheid (activiteit_id);

CREATE INDEX IF NOT EXISTS sd_datumprikkers_status_idx
  ON public.sd_datumprikkers (status, created_at DESC);

CREATE INDEX IF NOT EXISTS sd_datumprikker_opties_prikker_idx
  ON public.sd_datumprikker_opties (prikker_id, datum ASC, volgorde ASC);

CREATE INDEX IF NOT EXISTS sd_datumprikker_antwoorden_prikker_idx
  ON public.sd_datumprikker_antwoorden (prikker_id, huisgenoot_id);

CREATE INDEX IF NOT EXISTS sd_agenda_melding_logs_created_idx
  ON public.sd_agenda_melding_logs (created_at DESC);

-- 3. ROW LEVEL SECURITY (RLS) OP ALLE NIEUWE TABELLEN
-- ----------------------------------------------------------------------------

ALTER TABLE public.sd_activiteit_genodigden ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sd_activiteit_aanwezigheid ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sd_datumprikkers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sd_datumprikker_genodigden ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sd_datumprikker_opties ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sd_datumprikker_antwoorden ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sd_agenda_melding_logs ENABLE ROW LEVEL SECURITY;

-- sd_activiteit_genodigden: iedereen leest, alleen admin schrijft direct
DROP POLICY IF EXISTS sd_activiteit_genodigden_select_all ON public.sd_activiteit_genodigden;
CREATE POLICY sd_activiteit_genodigden_select_all ON public.sd_activiteit_genodigden
  FOR SELECT TO anon, authenticated
  USING (true);

DROP POLICY IF EXISTS sd_activiteit_genodigden_admin_write ON public.sd_activiteit_genodigden;
CREATE POLICY sd_activiteit_genodigden_admin_write ON public.sd_activiteit_genodigden
  FOR ALL TO authenticated
  USING (public.sd_is_admin())
  WITH CHECK (public.sd_is_admin());

-- sd_activiteit_aanwezigheid: iedereen leest (voor overzicht op mobiel/iPad); schrijven alleen eigen huisgenoot (via RPC) of admin
DROP POLICY IF EXISTS sd_activiteit_aanwezigheid_select_all ON public.sd_activiteit_aanwezigheid;
CREATE POLICY sd_activiteit_aanwezigheid_select_all ON public.sd_activiteit_aanwezigheid
  FOR SELECT TO anon, authenticated
  USING (true);

DROP POLICY IF EXISTS sd_activiteit_aanwezigheid_admin_write ON public.sd_activiteit_aanwezigheid;
CREATE POLICY sd_activiteit_aanwezigheid_admin_write ON public.sd_activiteit_aanwezigheid
  FOR ALL TO authenticated
  USING (public.sd_is_admin())
  WITH CHECK (public.sd_is_admin());

-- sd_datumprikkers: lezen voor genodigden, maker, admin of iPad (anon); direct schrijven alleen admin (huisgenoten via RPC)
DROP POLICY IF EXISTS sd_datumprikkers_select ON public.sd_datumprikkers;
CREATE POLICY sd_datumprikkers_select ON public.sd_datumprikkers
  FOR SELECT TO anon, authenticated
  USING (
    auth.role() = 'anon'
    OR public.sd_is_admin()
    OR voor_iedereen = true
    OR maker_id = public.sd_current_huisgenoot_id()
    OR EXISTS (
      SELECT 1 FROM public.sd_datumprikker_genodigden g
      WHERE g.prikker_id = id AND g.huisgenoot_id = public.sd_current_huisgenoot_id()
    )
  );

DROP POLICY IF EXISTS sd_datumprikkers_admin_write ON public.sd_datumprikkers;
CREATE POLICY sd_datumprikkers_admin_write ON public.sd_datumprikkers
  FOR ALL TO authenticated
  USING (public.sd_is_admin())
  WITH CHECK (public.sd_is_admin());

-- sd_datumprikker_genodigden
DROP POLICY IF EXISTS sd_datumprikker_genodigden_select ON public.sd_datumprikker_genodigden;
CREATE POLICY sd_datumprikker_genodigden_select ON public.sd_datumprikker_genodigden
  FOR SELECT TO anon, authenticated
  USING (true);

DROP POLICY IF EXISTS sd_datumprikker_genodigden_admin_write ON public.sd_datumprikker_genodigden;
CREATE POLICY sd_datumprikker_genodigden_admin_write ON public.sd_datumprikker_genodigden
  FOR ALL TO authenticated
  USING (public.sd_is_admin())
  WITH CHECK (public.sd_is_admin());

-- sd_datumprikker_opties
DROP POLICY IF EXISTS sd_datumprikker_opties_select ON public.sd_datumprikker_opties;
CREATE POLICY sd_datumprikker_opties_select ON public.sd_datumprikker_opties
  FOR SELECT TO anon, authenticated
  USING (true);

DROP POLICY IF EXISTS sd_datumprikker_opties_admin_write ON public.sd_datumprikker_opties;
CREATE POLICY sd_datumprikker_opties_admin_write ON public.sd_datumprikker_opties
  FOR ALL TO authenticated
  USING (public.sd_is_admin())
  WITH CHECK (public.sd_is_admin());

-- sd_datumprikker_antwoorden
DROP POLICY IF EXISTS sd_datumprikker_antwoorden_select ON public.sd_datumprikker_antwoorden;
CREATE POLICY sd_datumprikker_antwoorden_select ON public.sd_datumprikker_antwoorden
  FOR SELECT TO anon, authenticated
  USING (true);

DROP POLICY IF EXISTS sd_datumprikker_antwoorden_admin_write ON public.sd_datumprikker_antwoorden;
CREATE POLICY sd_datumprikker_antwoorden_admin_write ON public.sd_datumprikker_antwoorden
  FOR ALL TO authenticated
  USING (public.sd_is_admin())
  WITH CHECK (public.sd_is_admin());

-- sd_agenda_melding_logs: alleen admin
DROP POLICY IF EXISTS sd_agenda_melding_logs_admin_all ON public.sd_agenda_melding_logs;
CREATE POLICY sd_agenda_melding_logs_admin_all ON public.sd_agenda_melding_logs
  FOR ALL TO authenticated
  USING (public.sd_is_admin())
  WITH CHECK (public.sd_is_admin());

-- 4. RPC-FUNCTIES VOOR AGENDA, AANWEZIGHEID, DATUMPRIKKER & ACTIVITEIT-TURVEN
-- ----------------------------------------------------------------------------

-- 4a. Bijgewerkte sd_get_huistaken_state (zonder 365-dagengrens, met genodigden, aanwezigheid en datumprikkers)
CREATE OR REPLACE FUNCTION public.sd_get_huistaken_state(p_week_maandag date DEFAULT NULL)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_now timestamptz := now();
  v_local_date date := (v_now AT TIME ZONE 'Europe/Amsterdam')::date;
  v_dow integer := extract(dow FROM v_local_date)::integer;
  v_current_monday date := v_local_date + (CASE v_dow
    WHEN 6 THEN 2
    WHEN 0 THEN 1
    WHEN 1 THEN 0
    WHEN 2 THEN -1
    WHEN 3 THEN -2
    WHEN 4 THEN -3
    WHEN 5 THEN -4
  END);
  v_target_monday date := COALESCE(p_week_maandag, v_current_monday);
  v_config jsonb;
  v_taken jsonb;
  v_vaste_ruilen jsonb;
  v_week_ruilen jsonb;
  v_overdrachten jsonb;
  v_ruilverzoeken jsonb;
  v_activiteiten jsonb;
  v_prikkers jsonb;
  v_statussen jsonb;
  v_huisgenoten jsonb;
  v_mijn_id uuid := public.sd_current_huisgenoot_id();
  v_mijn_email text := NULL;
  v_is_admin boolean := public.sd_is_admin();
BEGIN
  IF v_mijn_id IS NOT NULL THEN
    SELECT lower(a.email) INTO v_mijn_email
    FROM public.sd_huisgenoot_accounts a
    WHERE a.huisgenoot_id = v_mijn_id
    LIMIT 1;
  END IF;

  SELECT to_jsonb(c) INTO v_config
  FROM public.sd_rooster_config c
  WHERE c.id = 1;

  SELECT COALESCE(jsonb_agg(to_jsonb(t) ORDER BY t.volgorde ASC), '[]'::jsonb)
  INTO v_taken
  FROM public.sd_huistaken t;

  SELECT COALESCE(jsonb_agg(to_jsonb(v) ORDER BY v.created_at ASC), '[]'::jsonb)
  INTO v_vaste_ruilen
  FROM public.sd_vaste_ruilen v;

  SELECT COALESCE(jsonb_agg(to_jsonb(r) ORDER BY r.created_at ASC), '[]'::jsonb)
  INTO v_week_ruilen
  FROM public.sd_taak_ruilen r
  WHERE r.ongedaan_op IS NULL
    AND r.week_maandag BETWEEN (v_target_monday - 84) AND (v_target_monday + 180);

  SELECT COALESCE(jsonb_agg(to_jsonb(o) ORDER BY o.created_at ASC), '[]'::jsonb)
  INTO v_overdrachten
  FROM public.sd_taak_overdrachten o
  WHERE o.ongedaan_op IS NULL
    AND o.week_maandag BETWEEN (v_target_monday - 84) AND (v_target_monday + 180);

  IF v_is_admin OR v_mijn_id IS NOT NULL THEN
    SELECT COALESCE(jsonb_agg(to_jsonb(rv) ORDER BY rv.created_at DESC), '[]'::jsonb)
    INTO v_ruilverzoeken
    FROM (
      SELECT *
      FROM public.sd_ruilverzoeken
      WHERE v_is_admin OR aanvrager_id = v_mijn_id OR ontvanger_id = v_mijn_id
      ORDER BY created_at DESC
      LIMIT 60
    ) rv;
  ELSE
    v_ruilverzoeken := '[]'::jsonb;
  END IF;

  -- Alle activiteiten vanaf 60 dagen geleden, ZONDER bovengrens in de toekomst (eis C1)
  SELECT COALESCE(jsonb_agg(
    to_jsonb(act) || jsonb_build_object(
      'genodigden', COALESCE((
        SELECT jsonb_agg(g.huisgenoot_id ORDER BY h.volgorde ASC, h.naam ASC)
        FROM public.sd_activiteit_genodigden g
        JOIN public.sd_huisgenoten h ON h.id = g.huisgenoot_id
        WHERE g.activiteit_id = act.id
      ), '[]'::jsonb),
      'aanwezigheid', COALESCE((
        SELECT jsonb_agg(
          jsonb_build_object(
            'huisgenoot_id', aw.huisgenoot_id,
            'status', aw.status,
            'geantwoord_op', aw.geantwoord_op
          ) ORDER BY aw.geantwoord_op ASC
        )
        FROM public.sd_activiteit_aanwezigheid aw
        WHERE aw.activiteit_id = act.id
      ), '[]'::jsonb),
      'turf_aantal', COALESCE((
        SELECT SUM(tr.aantal)::integer
        FROM public.sd_turven tr
        WHERE tr.activiteit_id = act.id AND tr.ongedaan_op IS NULL
      ), 0)
    )
    ORDER BY act.datum ASC, act.start_tijd ASC NULLS FIRST
  ), '[]'::jsonb)
  INTO v_activiteiten
  FROM public.sd_activiteiten act
  WHERE act.datum >= (v_local_date - 60);

  -- Datumprikkers (open + recent gesloten; gefilterd voor ingelogde huisgenoten op uitnodiging/maker)
  SELECT COALESCE(jsonb_agg(
    to_jsonb(p) || jsonb_build_object(
      'genodigden', COALESCE((
        SELECT jsonb_agg(pg.huisgenoot_id ORDER BY h.volgorde ASC, h.naam ASC)
        FROM public.sd_datumprikker_genodigden pg
        JOIN public.sd_huisgenoten h ON h.id = pg.huisgenoot_id
        WHERE pg.prikker_id = p.id
      ), '[]'::jsonb),
      'opties', COALESCE((
        SELECT jsonb_agg(to_jsonb(po) ORDER BY po.datum ASC, po.start_tijd ASC NULLS FIRST, po.volgorde ASC)
        FROM public.sd_datumprikker_opties po
        WHERE po.prikker_id = p.id
      ), '[]'::jsonb),
      'antwoorden', COALESCE((
        SELECT jsonb_agg(to_jsonb(pa) ORDER BY pa.updated_at ASC)
        FROM public.sd_datumprikker_antwoorden pa
        WHERE pa.prikker_id = p.id
      ), '[]'::jsonb)
    )
    ORDER BY CASE WHEN p.status = 'open' THEN 0 ELSE 1 END, p.created_at DESC
  ), '[]'::jsonb)
  INTO v_prikkers
  FROM public.sd_datumprikkers p
  WHERE v_is_admin
     OR v_mijn_id IS NULL
     OR p.voor_iedereen = true
     OR p.maker_id = v_mijn_id
     OR EXISTS (
       SELECT 1 FROM public.sd_datumprikker_genodigden pg
       WHERE pg.prikker_id = p.id AND pg.huisgenoot_id = v_mijn_id
     );

  SELECT COALESCE(jsonb_agg(to_jsonb(s)), '[]'::jsonb)
  INTO v_statussen
  FROM public.sd_taak_statussen s
  WHERE s.week_maandag = v_target_monday;

  SELECT COALESCE(jsonb_agg(
    jsonb_build_object(
      'id', h.id,
      'naam', h.naam,
      'kleur', h.kleur,
      'volgorde', h.volgorde,
      'actief', h.actief
    ) ORDER BY h.volgorde ASC, h.naam ASC
  ), '[]'::jsonb)
  INTO v_huisgenoten
  FROM public.sd_huisgenoten h
  WHERE h.actief = true;

  RETURN jsonb_build_object(
    'server_now', v_now,
    'amsterdam_date', v_local_date,
    'huidige_week_maandag', v_current_monday,
    'week_maandag', v_target_monday,
    'mijn_huisgenoot_id', v_mijn_id,
    'mijn_email', v_mijn_email,
    'is_admin', v_is_admin,
    'config', v_config,
    'taken', v_taken,
    'huisgenoten', v_huisgenoten,
    'vaste_ruilen', v_vaste_ruilen,
    'week_ruilen', v_week_ruilen,
    'overdrachten', v_overdrachten,
    'ruilverzoeken', v_ruilverzoeken,
    'activiteiten', v_activiteiten,
    'prikkers', v_prikkers,
    'statussen', v_statussen
  );
END;
$$;

-- 4b. Admin: huisactiviteit aanmaken of wijzigen (met genodigden en datumwijziging -> antwoorden vervallen)
CREATE OR REPLACE FUNCTION public.sd_admin_save_activiteit(
  p_id uuid DEFAULT NULL,
  p_titel text DEFAULT '',
  p_datum date DEFAULT NULL,
  p_hele_dag boolean DEFAULT true,
  p_start_tijd text DEFAULT NULL,
  p_eind_tijd text DEFAULT NULL,
  p_locatie text DEFAULT NULL,
  p_omschrijving text DEFAULT NULL,
  p_voor_iedereen boolean DEFAULT true,
  p_genodigden uuid[] DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_now timestamptz := now();
  v_existing public.sd_activiteiten%ROWTYPE;
  v_saved public.sd_activiteiten%ROWTYPE;
  v_is_new boolean := (p_id IS NULL);
  v_datum_changed boolean := false;
  v_old_genodigden uuid[] := ARRAY[]::uuid[];
  v_target_genodigden uuid[] := ARRAY[]::uuid[];
  v_new_genodigden uuid[] := ARRAY[]::uuid[];
  v_start text := CASE WHEN p_hele_dag THEN NULL ELSE NULLIF(trim(COALESCE(p_start_tijd, '')), '') END;
  v_eind text := CASE WHEN p_hele_dag THEN NULL ELSE NULLIF(trim(COALESCE(p_eind_tijd, '')), '') END;
BEGIN
  IF NOT public.sd_is_admin() THEN
    RAISE EXCEPTION 'Alleen de admin mag huisactiviteiten toevoegen of wijzigen.';
  END IF;

  IF p_titel IS NULL OR char_length(trim(p_titel)) = 0 THEN
    RAISE EXCEPTION 'Titel is verplicht.';
  END IF;
  IF p_datum IS NULL THEN
    RAISE EXCEPTION 'Datum is verplicht.';
  END IF;

  IF p_voor_iedereen OR p_genodigden IS NULL OR array_length(p_genodigden, 1) IS NULL THEN
    SELECT COALESCE(array_agg(id ORDER BY volgorde ASC), ARRAY[]::uuid[])
    INTO v_target_genodigden
    FROM public.sd_huisgenoten
    WHERE actief = true;
  ELSE
    SELECT COALESCE(array_agg(id ORDER BY volgorde ASC), ARRAY[]::uuid[])
    INTO v_target_genodigden
    FROM public.sd_huisgenoten
    WHERE actief = true AND id = ANY(p_genodigden);
  END IF;

  IF v_is_new THEN
    INSERT INTO public.sd_activiteiten (
      titel, datum, hele_dag, start_tijd, eind_tijd, locatie, omschrijving,
      voor_iedereen, uitgenodigd_op, updated_at
    )
    VALUES (
      trim(p_titel), p_datum, p_hele_dag, v_start, v_eind,
      NULLIF(trim(COALESCE(p_locatie, '')), ''),
      NULLIF(trim(COALESCE(p_omschrijving, '')), ''),
      p_voor_iedereen, v_now, v_now
    )
    RETURNING * INTO v_saved;

    INSERT INTO public.sd_activiteit_genodigden (activiteit_id, huisgenoot_id, uitgenodigd_op)
    SELECT v_saved.id, gid, v_now
    FROM unnest(v_target_genodigden) AS gid
    ON CONFLICT DO NOTHING;

    v_new_genodigden := v_target_genodigden;
  ELSE
    SELECT * INTO v_existing FROM public.sd_activiteiten WHERE id = p_id FOR UPDATE;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'Huisactiviteit niet gevonden.';
    END IF;

    v_datum_changed := (
      v_existing.datum <> p_datum
      OR v_existing.hele_dag <> p_hele_dag
      OR COALESCE(v_existing.start_tijd, '') <> COALESCE(v_start, '')
      OR COALESCE(v_existing.eind_tijd, '') <> COALESCE(v_eind, '')
    );

    SELECT COALESCE(array_agg(huisgenoot_id), ARRAY[]::uuid[])
    INTO v_old_genodigden
    FROM public.sd_activiteit_genodigden
    WHERE activiteit_id = p_id;

    -- Bestaande activiteiten van vóór r01 zonder genodigden-rijen golden voor iedereen
    IF array_length(v_old_genodigden, 1) IS NULL AND v_existing.voor_iedereen THEN
      SELECT COALESCE(array_agg(id), ARRAY[]::uuid[])
      INTO v_old_genodigden
      FROM public.sd_huisgenoten
      WHERE actief = true;
    END IF;

    UPDATE public.sd_activiteiten
    SET titel = trim(p_titel),
        datum = p_datum,
        hele_dag = p_hele_dag,
        start_tijd = v_start,
        eind_tijd = v_eind,
        locatie = NULLIF(trim(COALESCE(p_locatie, '')), ''),
        omschrijving = NULLIF(trim(COALESCE(p_omschrijving, '')), ''),
        voor_iedereen = p_voor_iedereen,
        datum_gewijzigd_op = CASE WHEN v_datum_changed THEN v_now ELSE datum_gewijzigd_op END,
        updated_at = v_now
    WHERE id = p_id
    RETURNING * INTO v_saved;

    -- Verwijderde genodigden opruimen (ook hun aanwezigheid)
    DELETE FROM public.sd_activiteit_genodigden
    WHERE activiteit_id = p_id
      AND NOT (huisgenoot_id = ANY(v_target_genodigden));

    DELETE FROM public.sd_activiteit_aanwezigheid
    WHERE activiteit_id = p_id
      AND NOT (huisgenoot_id = ANY(v_target_genodigden));

    -- Nieuwe genodigden toevoegen
    INSERT INTO public.sd_activiteit_genodigden (activiteit_id, huisgenoot_id, uitgenodigd_op)
    SELECT p_id, gid, v_now
    FROM unnest(v_target_genodigden) AS gid
    ON CONFLICT (activiteit_id, huisgenoot_id) DO NOTHING;

    SELECT COALESCE(array_agg(gid), ARRAY[]::uuid[])
    INTO v_new_genodigden
    FROM unnest(v_target_genodigden) AS gid
    WHERE NOT (gid = ANY(v_old_genodigden));

    -- Eis C5: bij datum/tijdwijziging vervallen alle antwoorden
    IF v_datum_changed THEN
      DELETE FROM public.sd_activiteit_aanwezigheid
      WHERE activiteit_id = p_id;
    END IF;
  END IF;

  RETURN jsonb_build_object(
    'activiteit', to_jsonb(v_saved),
    'is_nieuw', v_is_new,
    'datum_gewijzigd', v_datum_changed,
    'nieuwe_genodigden', to_jsonb(v_new_genodigden),
    'alle_genodigden', to_jsonb(v_target_genodigden)
  );
END;
$$;

-- 4c. Admin: huisactiviteit verwijderen (blokkeren als er al turfs aan hangen)
CREATE OR REPLACE FUNCTION public.sd_admin_delete_activiteit(p_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_turf_count integer := 0;
BEGIN
  IF NOT public.sd_is_admin() THEN
    RAISE EXCEPTION 'Alleen de admin mag huisactiviteiten verwijderen.';
  END IF;

  SELECT COALESCE(SUM(aantal), 0)::integer
  INTO v_turf_count
  FROM public.sd_turven
  WHERE activiteit_id = p_id AND ongedaan_op IS NULL;

  IF v_turf_count > 0 THEN
    RAISE EXCEPTION 'Deze activiteit kan niet worden verwijderd omdat er al % biertje(s) voor zijn geturfd.', v_turf_count;
  END IF;

  DELETE FROM public.sd_activiteiten WHERE id = p_id;
  RETURN jsonb_build_object('deleted_id', p_id);
END;
$$;

-- 4d. Huisgenoot: aanwezigheid (ja/nee) opgeven of wijzigen voor eigen huisgenoot
CREATE OR REPLACE FUNCTION public.sd_set_activiteit_aanwezigheid(
  p_activiteit_id uuid,
  p_status text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_now timestamptz := now();
  v_local timestamp := v_now AT TIME ZONE 'Europe/Amsterdam';
  v_local_date date := v_local::date;
  v_local_time time := v_local::time;
  v_mijn_id uuid := public.sd_current_huisgenoot_id();
  v_act public.sd_activiteiten%ROWTYPE;
  v_has_explicit_genodigden boolean;
  v_is_invited boolean;
  v_row public.sd_activiteit_aanwezigheid%ROWTYPE;
BEGIN
  IF v_mijn_id IS NULL THEN
    RAISE EXCEPTION 'Log eerst in als huisgenoot om je aanwezigheid door te geven.';
  END IF;

  IF p_status NOT IN ('ja', 'nee') THEN
    RAISE EXCEPTION 'Ongeldige status (gebruik ja of nee).';
  END IF;

  SELECT * INTO v_act FROM public.sd_activiteiten WHERE id = p_activiteit_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Huisactiviteit niet gevonden.';
  END IF;

  -- Controleer of activiteit nog niet begonnen/voorbij is
  IF v_act.datum < v_local_date THEN
    RAISE EXCEPTION 'Deze activiteit is al voorbij.';
  END IF;
  IF v_act.datum = v_local_date AND NOT v_act.hele_dag AND v_act.start_tijd IS NOT NULL THEN
    IF v_local_time >= v_act.start_tijd::time THEN
      RAISE EXCEPTION 'Deze activiteit is al begonnen.';
    END IF;
  END IF;

  -- Controleer of huisgenoot is uitgenodigd
  SELECT EXISTS (
    SELECT 1 FROM public.sd_activiteit_genodigden WHERE activiteit_id = p_activiteit_id
  ) INTO v_has_explicit_genodigden;

  IF v_act.voor_iedereen OR NOT v_has_explicit_genodigden THEN
    v_is_invited := true;
  ELSE
    SELECT EXISTS (
      SELECT 1 FROM public.sd_activiteit_genodigden
      WHERE activiteit_id = p_activiteit_id AND huisgenoot_id = v_mijn_id
    ) INTO v_is_invited;
  END IF;

  IF NOT v_is_invited THEN
    RAISE EXCEPTION 'Je bent niet uitgenodigd voor deze activiteit.';
  END IF;

  INSERT INTO public.sd_activiteit_aanwezigheid (activiteit_id, huisgenoot_id, status, geantwoord_op)
  VALUES (p_activiteit_id, v_mijn_id, p_status, v_now)
  ON CONFLICT (activiteit_id, huisgenoot_id)
  DO UPDATE SET status = EXCLUDED.status, geantwoord_op = EXCLUDED.geantwoord_op
  RETURNING * INTO v_row;

  RETURN to_jsonb(v_row);
END;
$$;

-- 4e. Datumprikker aanmaken (elke ingelogde huisgenoot of admin)
CREATE OR REPLACE FUNCTION public.sd_create_datumprikker(
  p_titel text,
  p_omschrijving text DEFAULT NULL,
  p_locatie text DEFAULT NULL,
  p_voor_iedereen boolean DEFAULT true,
  p_genodigden uuid[] DEFAULT NULL,
  p_deadline date DEFAULT NULL,
  p_opties jsonb DEFAULT '[]'::jsonb
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_now timestamptz := now();
  v_mijn_id uuid := public.sd_current_huisgenoot_id();
  v_is_admin boolean := public.sd_is_admin();
  v_prikker public.sd_datumprikkers%ROWTYPE;
  v_target_genodigden uuid[] := ARRAY[]::uuid[];
  v_opt jsonb;
  v_idx integer := 0;
BEGIN
  IF v_mijn_id IS NULL AND NOT v_is_admin THEN
    RAISE EXCEPTION 'Log eerst in als huisgenoot om een datumprikker te maken.';
  END IF;

  IF p_titel IS NULL OR char_length(trim(p_titel)) = 0 THEN
    RAISE EXCEPTION 'Titel is verplicht.';
  END IF;

  IF p_opties IS NULL OR jsonb_typeof(p_opties) <> 'array' OR jsonb_array_length(p_opties) < 2 THEN
    RAISE EXCEPTION 'Voeg minstens 2 datumopties toe.';
  END IF;

  IF p_voor_iedereen OR p_genodigden IS NULL OR array_length(p_genodigden, 1) IS NULL THEN
    SELECT COALESCE(array_agg(id ORDER BY volgorde ASC), ARRAY[]::uuid[])
    INTO v_target_genodigden
    FROM public.sd_huisgenoten
    WHERE actief = true;
  ELSE
    SELECT COALESCE(array_agg(id ORDER BY volgorde ASC), ARRAY[]::uuid[])
    INTO v_target_genodigden
    FROM public.sd_huisgenoten
    WHERE actief = true AND id = ANY(p_genodigden);
  END IF;

  INSERT INTO public.sd_datumprikkers (
    titel, omschrijving, locatie, maker_id, voor_iedereen, deadline, status, updated_at
  )
  VALUES (
    trim(p_titel),
    NULLIF(trim(COALESCE(p_omschrijving, '')), ''),
    NULLIF(trim(COALESCE(p_locatie, '')), ''),
    v_mijn_id,
    p_voor_iedereen,
    p_deadline,
    'open',
    v_now
  )
  RETURNING * INTO v_prikker;

  INSERT INTO public.sd_datumprikker_genodigden (prikker_id, huisgenoot_id)
  SELECT v_prikker.id, gid
  FROM unnest(v_target_genodigden) AS gid
  ON CONFLICT DO NOTHING;

  FOR v_opt IN SELECT * FROM jsonb_array_elements(p_opties)
  LOOP
    v_idx := v_idx + 1;
    INSERT INTO public.sd_datumprikker_opties (
      prikker_id, datum, hele_dag, start_tijd, eind_tijd, volgorde
    )
    VALUES (
      v_prikker.id,
      (v_opt->>'datum')::date,
      COALESCE((v_opt->>'hele_dag')::boolean, (NULLIF(trim(COALESCE(v_opt->>'start_tijd', '')), '') IS NULL)),
      NULLIF(trim(COALESCE(v_opt->>'start_tijd', '')), ''),
      NULLIF(trim(COALESCE(v_opt->>'eind_tijd', '')), ''),
      v_idx
    );
  END LOOP;

  RETURN jsonb_build_object(
    'prikker', to_jsonb(v_prikker),
    'genodigden', to_jsonb(v_target_genodigden)
  );
END;
$$;

-- 4f. Datumprikker bewerken (alleen maker)
CREATE OR REPLACE FUNCTION public.sd_update_datumprikker(
  p_prikker_id uuid,
  p_titel text,
  p_omschrijving text DEFAULT NULL,
  p_locatie text DEFAULT NULL,
  p_voor_iedereen boolean DEFAULT true,
  p_genodigden uuid[] DEFAULT NULL,
  p_deadline date DEFAULT NULL,
  p_opties jsonb DEFAULT '[]'::jsonb
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_now timestamptz := now();
  v_mijn_id uuid := public.sd_current_huisgenoot_id();
  v_prikker public.sd_datumprikkers%ROWTYPE;
  v_target_genodigden uuid[] := ARRAY[]::uuid[];
  v_keep_optie_ids uuid[] := ARRAY[]::uuid[];
  v_opt jsonb;
  v_opt_id uuid;
  v_idx integer := 0;
BEGIN
  SELECT * INTO v_prikker FROM public.sd_datumprikkers WHERE id = p_prikker_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Datumprikker niet gevonden.';
  END IF;

  IF v_mijn_id IS NULL OR v_prikker.maker_id <> v_mijn_id THEN
    RAISE EXCEPTION 'Alleen de maker kan deze datumprikker bewerken.';
  END IF;

  IF p_opties IS NULL OR jsonb_typeof(p_opties) <> 'array' OR jsonb_array_length(p_opties) < 2 THEN
    RAISE EXCEPTION 'Een datumprikker heeft minstens 2 datumopties nodig.';
  END IF;

  IF p_voor_iedereen OR p_genodigden IS NULL OR array_length(p_genodigden, 1) IS NULL THEN
    SELECT COALESCE(array_agg(id ORDER BY volgorde ASC), ARRAY[]::uuid[])
    INTO v_target_genodigden
    FROM public.sd_huisgenoten
    WHERE actief = true;
  ELSE
    SELECT COALESCE(array_agg(id ORDER BY volgorde ASC), ARRAY[]::uuid[])
    INTO v_target_genodigden
    FROM public.sd_huisgenoten
    WHERE actief = true AND id = ANY(p_genodigden);
  END IF;

  UPDATE public.sd_datumprikkers
  SET titel = trim(p_titel),
      omschrijving = NULLIF(trim(COALESCE(p_omschrijving, '')), ''),
      locatie = NULLIF(trim(COALESCE(p_locatie, '')), ''),
      voor_iedereen = p_voor_iedereen,
      deadline = p_deadline,
      updated_at = v_now
  WHERE id = p_prikker_id
  RETURNING * INTO v_prikker;

  -- Genodigden bijwerken
  DELETE FROM public.sd_datumprikker_genodigden
  WHERE prikker_id = p_prikker_id AND NOT (huisgenoot_id = ANY(v_target_genodigden));

  INSERT INTO public.sd_datumprikker_genodigden (prikker_id, huisgenoot_id)
  SELECT p_prikker_id, gid
  FROM unnest(v_target_genodigden) AS gid
  ON CONFLICT DO NOTHING;

  -- Opties bijwerken / toevoegen / verwijderen (bij verwijderen vervallen antwoorden door ON DELETE CASCADE)
  FOR v_opt IN SELECT * FROM jsonb_array_elements(p_opties)
  LOOP
    v_idx := v_idx + 1;
    v_opt_id := NULLIF(trim(COALESCE(v_opt->>'id', '')), '')::uuid;
    IF v_opt_id IS NOT NULL AND EXISTS (
      SELECT 1 FROM public.sd_datumprikker_opties WHERE id = v_opt_id AND prikker_id = p_prikker_id
    ) THEN
      UPDATE public.sd_datumprikker_opties
      SET datum = (v_opt->>'datum')::date,
          hele_dag = COALESCE((v_opt->>'hele_dag')::boolean, (NULLIF(trim(COALESCE(v_opt->>'start_tijd', '')), '') IS NULL)),
          start_tijd = NULLIF(trim(COALESCE(v_opt->>'start_tijd', '')), ''),
          eind_tijd = NULLIF(trim(COALESCE(v_opt->>'eind_tijd', '')), ''),
          volgorde = v_idx
      WHERE id = v_opt_id;
      v_keep_optie_ids := array_append(v_keep_optie_ids, v_opt_id);
    ELSE
      INSERT INTO public.sd_datumprikker_opties (
        prikker_id, datum, hele_dag, start_tijd, eind_tijd, volgorde
      )
      VALUES (
        p_prikker_id,
        (v_opt->>'datum')::date,
        COALESCE((v_opt->>'hele_dag')::boolean, (NULLIF(trim(COALESCE(v_opt->>'start_tijd', '')), '') IS NULL)),
        NULLIF(trim(COALESCE(v_opt->>'start_tijd', '')), ''),
        NULLIF(trim(COALESCE(v_opt->>'eind_tijd', '')), ''),
        v_idx
      )
      RETURNING id INTO v_opt_id;
      v_keep_optie_ids := array_append(v_keep_optie_ids, v_opt_id);
    END IF;
  END LOOP;

  DELETE FROM public.sd_datumprikker_opties
  WHERE prikker_id = p_prikker_id AND NOT (id = ANY(v_keep_optie_ids));

  RETURN to_jsonb(v_prikker);
END;
$$;

-- 4g. Datumprikker beantwoorden (alleen eigen uitgenodigde huisgenoot, zolang open en voor deadline)
CREATE OR REPLACE FUNCTION public.sd_respond_datumprikker(
  p_prikker_id uuid,
  p_antwoorden jsonb,
  p_opmerking text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_now timestamptz := now();
  v_local_date date := (v_now AT TIME ZONE 'Europe/Amsterdam')::date;
  v_mijn_id uuid := public.sd_current_huisgenoot_id();
  v_prikker public.sd_datumprikkers%ROWTYPE;
  v_is_invited boolean;
  v_item jsonb;
  v_opt_id uuid;
  v_status text;
BEGIN
  IF v_mijn_id IS NULL THEN
    RAISE EXCEPTION 'Log eerst in als huisgenoot om je beschikbaarheid door te geven.';
  END IF;

  SELECT * INTO v_prikker FROM public.sd_datumprikkers WHERE id = p_prikker_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Datumprikker niet gevonden.';
  END IF;

  IF v_prikker.status <> 'open' THEN
    RAISE EXCEPTION 'Deze datumprikker is al afgesloten.';
  END IF;

  IF v_prikker.deadline IS NOT NULL AND v_local_date > v_prikker.deadline THEN
    RAISE EXCEPTION 'De deadline van deze datumprikker is verstreken.';
  END IF;

  IF v_prikker.voor_iedereen OR v_prikker.maker_id = v_mijn_id THEN
    v_is_invited := true;
  ELSE
    SELECT EXISTS (
      SELECT 1 FROM public.sd_datumprikker_genodigden
      WHERE prikker_id = p_prikker_id AND huisgenoot_id = v_mijn_id
    ) INTO v_is_invited;
  END IF;

  IF NOT v_is_invited THEN
    RAISE EXCEPTION 'Je bent niet uitgenodigd voor deze datumprikker.';
  END IF;

  IF p_antwoorden IS NULL OR jsonb_typeof(p_antwoorden) <> 'array' THEN
    RAISE EXCEPTION 'Geef per datumoptie je beschikbaarheid op.';
  END IF;

  FOR v_item IN SELECT * FROM jsonb_array_elements(p_antwoorden)
  LOOP
    v_opt_id := (v_item->>'optie_id')::uuid;
    v_status := v_item->>'status';
    IF v_status NOT IN ('ja', 'misschien', 'nee') THEN
      RAISE EXCEPTION 'Ongeldige keuze: %', v_status;
    END IF;
    IF NOT EXISTS (SELECT 1 FROM public.sd_datumprikker_opties WHERE id = v_opt_id AND prikker_id = p_prikker_id) THEN
      RAISE EXCEPTION 'Datumoptie hoort niet bij deze datumprikker.';
    END IF;

    INSERT INTO public.sd_datumprikker_antwoorden (
      optie_id, prikker_id, huisgenoot_id, status, opmerking, updated_at
    )
    VALUES (
      v_opt_id, p_prikker_id, v_mijn_id, v_status,
      NULLIF(trim(COALESCE(p_opmerking, '')), ''), v_now
    )
    ON CONFLICT (optie_id, huisgenoot_id)
    DO UPDATE SET
      status = EXCLUDED.status,
      opmerking = EXCLUDED.opmerking,
      updated_at = EXCLUDED.updated_at;
  END LOOP;

  RETURN jsonb_build_object('ok', true, 'prikker_id', p_prikker_id, 'huisgenoot_id', v_mijn_id);
END;
$$;

-- 4h. Datumprikker sluiten / definitieve datum kiezen (alleen maker)
CREATE OR REPLACE FUNCTION public.sd_close_datumprikker(
  p_prikker_id uuid,
  p_gekozen_optie_id uuid DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_mijn_id uuid := public.sd_current_huisgenoot_id();
  v_prikker public.sd_datumprikkers%ROWTYPE;
  v_opt public.sd_datumprikker_opties%ROWTYPE;
BEGIN
  SELECT * INTO v_prikker FROM public.sd_datumprikkers WHERE id = p_prikker_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Datumprikker niet gevonden.';
  END IF;

  IF v_mijn_id IS NULL OR v_prikker.maker_id <> v_mijn_id THEN
    RAISE EXCEPTION 'Alleen de maker kan deze datumprikker sluiten of een definitieve datum kiezen.';
  END IF;

  IF p_gekozen_optie_id IS NOT NULL THEN
    SELECT * INTO v_opt FROM public.sd_datumprikker_opties WHERE id = p_gekozen_optie_id AND prikker_id = p_prikker_id;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'Gekozen datumoptie niet gevonden.';
    END IF;
  END IF;

  UPDATE public.sd_datumprikkers
  SET status = 'gesloten',
      gekozen_optie_id = COALESCE(p_gekozen_optie_id, gekozen_optie_id),
      updated_at = now()
  WHERE id = p_prikker_id
  RETURNING * INTO v_prikker;

  RETURN jsonb_build_object(
    'prikker', to_jsonb(v_prikker),
    'gekozen_optie', CASE WHEN p_gekozen_optie_id IS NOT NULL THEN to_jsonb(v_opt) ELSE NULL END
  );
END;
$$;

-- 4i. Datumprikker verwijderen (alleen maker of admin)
CREATE OR REPLACE FUNCTION public.sd_delete_datumprikker(p_prikker_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_mijn_id uuid := public.sd_current_huisgenoot_id();
  v_is_admin boolean := public.sd_is_admin();
  v_prikker public.sd_datumprikkers%ROWTYPE;
BEGIN
  SELECT * INTO v_prikker FROM public.sd_datumprikkers WHERE id = p_prikker_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Datumprikker niet gevonden.';
  END IF;

  IF NOT v_is_admin AND (v_mijn_id IS NULL OR v_prikker.maker_id <> v_mijn_id) THEN
    RAISE EXCEPTION 'Alleen de maker of de admin mag deze datumprikker verwijderen.';
  END IF;

  DELETE FROM public.sd_datumprikkers WHERE id = p_prikker_id;
  RETURN jsonb_build_object('deleted_id', p_prikker_id);
END;
$$;

-- 4j. Eis E9: Afgesloten prikker met gekozen datum in de agenda zetten als huisactiviteit (alleen maker of admin)
-- Antwoorden "Ja" uit de prikker worden NIET automatisch aanwezigheid.
CREATE OR REPLACE FUNCTION public.sd_prikker_to_activiteit(p_prikker_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_now timestamptz := now();
  v_mijn_id uuid := public.sd_current_huisgenoot_id();
  v_is_admin boolean := public.sd_is_admin();
  v_prikker public.sd_datumprikkers%ROWTYPE;
  v_opt public.sd_datumprikker_opties%ROWTYPE;
  v_act public.sd_activiteiten%ROWTYPE;
  v_genodigden uuid[] := ARRAY[]::uuid[];
BEGIN
  SELECT * INTO v_prikker FROM public.sd_datumprikkers WHERE id = p_prikker_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Datumprikker niet gevonden.';
  END IF;

  IF NOT v_is_admin AND (v_mijn_id IS NULL OR v_prikker.maker_id <> v_mijn_id) THEN
    RAISE EXCEPTION 'Alleen de maker of de admin kan deze datumprikker in de agenda zetten.';
  END IF;

  IF v_prikker.activiteit_id IS NOT NULL THEN
    RAISE EXCEPTION 'Deze datumprikker staat al in de agenda.';
  END IF;

  IF v_prikker.gekozen_optie_id IS NULL THEN
    RAISE EXCEPTION 'Kies eerst een definitieve datum voordat je hem in de agenda zet.';
  END IF;

  SELECT * INTO v_opt FROM public.sd_datumprikker_opties WHERE id = v_prikker.gekozen_optie_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Gekozen datumoptie niet gevonden.';
  END IF;

  INSERT INTO public.sd_activiteiten (
    titel, datum, hele_dag, start_tijd, eind_tijd, locatie, omschrijving,
    voor_iedereen, uitgenodigd_op, gemaakt_door_id, prikker_id, updated_at
  )
  VALUES (
    v_prikker.titel,
    v_opt.datum,
    v_opt.hele_dag,
    v_opt.start_tijd,
    v_opt.eind_tijd,
    v_prikker.locatie,
    v_prikker.omschrijving,
    v_prikker.voor_iedereen,
    v_now,
    v_prikker.maker_id,
    v_prikker.id,
    v_now
  )
  RETURNING * INTO v_act;

  IF v_prikker.voor_iedereen THEN
    SELECT COALESCE(array_agg(id ORDER BY volgorde ASC), ARRAY[]::uuid[])
    INTO v_genodigden
    FROM public.sd_huisgenoten
    WHERE actief = true;
  ELSE
    SELECT COALESCE(array_agg(pg.huisgenoot_id), ARRAY[]::uuid[])
    INTO v_genodigden
    FROM public.sd_datumprikker_genodigden pg
    JOIN public.sd_huisgenoten h ON h.id = pg.huisgenoot_id AND h.actief = true
    WHERE pg.prikker_id = v_prikker.id;
  END IF;

  INSERT INTO public.sd_activiteit_genodigden (activiteit_id, huisgenoot_id, uitgenodigd_op)
  SELECT v_act.id, gid, v_now
  FROM unnest(v_genodigden) AS gid
  ON CONFLICT DO NOTHING;

  UPDATE public.sd_datumprikkers
  SET activiteit_id = v_act.id, status = 'gesloten', updated_at = v_now
  WHERE id = v_prikker.id;

  RETURN jsonb_build_object(
    'activiteit', to_jsonb(v_act),
    'genodigden', to_jsonb(v_genodigden)
  );
END;
$$;

-- 4k. Eis F1–F2: Biertjes turven voor een huisactiviteit (venster tot 05:00 de volgende ochtend)
CREATE OR REPLACE FUNCTION public.sd_add_activiteit_turf(
  p_activiteit_id uuid,
  p_aantal integer,
  p_client_id uuid DEFAULT NULL,
  p_client_created_at timestamptz DEFAULT NULL,
  p_bron text DEFAULT 'tablet',
  p_geturfd_door_id uuid DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_now timestamptz := now();
  v_created_at timestamptz := v_now;
  v_local timestamp;
  v_local_date date;
  v_local_hour integer;
  v_bron text := CASE WHEN p_bron = 'offline' THEN 'offline' ELSE 'tablet' END;
  v_existing public.sd_turven%ROWTYPE;
  v_act public.sd_activiteiten%ROWTYPE;
  v_product public.sd_producten%ROWTYPE;
  v_afgetrokken boolean := false;
  v_nieuwe_voorraad integer;
  v_turf public.sd_turven%ROWTYPE;
  v_door_id uuid := COALESCE(p_geturfd_door_id, public.sd_current_huisgenoot_id());
BEGIN
  IF p_aantal IS NULL OR p_aantal < 1 OR p_aantal > 200 THEN
    RAISE EXCEPTION 'Aantal biertjes moet tussen 1 en 200 liggen.';
  END IF;

  -- Idempotentie bij offline sync
  IF p_client_id IS NOT NULL THEN
    SELECT * INTO v_existing FROM public.sd_turven WHERE client_id = p_client_id;
    IF FOUND THEN
      SELECT * INTO v_act FROM public.sd_activiteiten WHERE id = v_existing.activiteit_id;
      SELECT * INTO v_product FROM public.sd_producten WHERE id = v_existing.product_id;
      RETURN jsonb_build_object(
        'duplicate', true,
        'turf', jsonb_build_object(
          'id', v_existing.id,
          'activiteit_id', v_existing.activiteit_id,
          'activiteit_titel', COALESCE(v_act.titel, 'Huisactiviteit'),
          'huisgenoot_id', NULL,
          'huisgenoot_naam', 'Huisactiviteit: ' || COALESCE(v_act.titel, ''),
          'aantal', v_existing.aantal,
          'product_id', v_existing.product_id,
          'product_naam', v_product.naam,
          'prijs_centen', v_existing.prijs_centen,
          'created_at', v_existing.created_at,
          'seconden_over', GREATEST(0, floor(extract(epoch FROM ((v_existing.created_at + interval '10 minutes') - v_now)))::integer)
        ),
        'nieuwe_voorraad', v_product.voorraad
      );
    END IF;
  END IF;

  SELECT * INTO v_act FROM public.sd_activiteiten WHERE id = p_activiteit_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Huisactiviteit niet gevonden.';
  END IF;

  -- Bij offline turven originele tijdstip overnemen (max 7 dagen terug)
  IF v_bron = 'offline' AND p_client_created_at IS NOT NULL THEN
    IF p_client_created_at >= (v_now - interval '7 days') AND p_client_created_at <= (v_now + interval '5 minutes') THEN
      v_created_at := LEAST(p_client_created_at, v_now);
    END IF;
  END IF;

  -- Eis F2: activiteit van vandaag, of van gisteren zolang het vóór 05:00 Amsterdam is
  v_local := v_created_at AT TIME ZONE 'Europe/Amsterdam';
  v_local_date := v_local::date;
  v_local_hour := extract(hour FROM v_local)::integer;

  IF NOT (
    v_act.datum = v_local_date
    OR (v_act.datum = (v_local_date - 1) AND v_local_hour < 5)
  ) THEN
    RAISE EXCEPTION 'Voor deze huisactiviteit kan niet meer (of nog niet) worden geturfd (kan tot 05:00 de ochtend erna).';
  END IF;

  -- Zoek product Bier (anders standaardproduct)
  SELECT * INTO v_product
  FROM public.sd_producten
  WHERE actief = true AND lower(trim(naam)) = 'bier'
  ORDER BY volgorde ASC
  LIMIT 1
  FOR UPDATE;

  IF NOT FOUND THEN
    SELECT * INTO v_product
    FROM public.sd_producten
    WHERE actief = true AND is_standaard = true
    ORDER BY volgorde ASC
    LIMIT 1
    FOR UPDATE;
  END IF;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Product Bier niet gevonden of niet actief.';
  END IF;

  IF v_product.voorraad > 0 THEN
    v_nieuwe_voorraad := GREATEST(0, v_product.voorraad - p_aantal);
    v_afgetrokken := true;
    UPDATE public.sd_producten
    SET voorraad = v_nieuwe_voorraad, updated_at = v_now
    WHERE id = v_product.id;
  ELSE
    v_nieuwe_voorraad := 0;
    v_afgetrokken := false;
  END IF;

  INSERT INTO public.sd_turven (
    huisgenoot_id,
    activiteit_id,
    geturfd_door_id,
    product_id,
    aantal,
    prijs_centen,
    client_id,
    voorraad_afgetrokken,
    bron,
    notitie,
    created_at
  )
  VALUES (
    NULL,
    v_act.id,
    v_door_id,
    v_product.id,
    p_aantal,
    v_product.prijs_centen,
    p_client_id,
    v_afgetrokken,
    v_bron,
    'Huisactiviteit: ' || v_act.titel,
    v_created_at
  )
  RETURNING * INTO v_turf;

  RETURN jsonb_build_object(
    'duplicate', false,
    'turf', jsonb_build_object(
      'id', v_turf.id,
      'activiteit_id', v_turf.activiteit_id,
      'activiteit_titel', v_act.titel,
      'huisgenoot_id', NULL,
      'huisgenoot_naam', 'Huisactiviteit: ' || v_act.titel,
      'aantal', v_turf.aantal,
      'product_id', v_turf.product_id,
      'product_naam', v_product.naam,
      'prijs_centen', v_turf.prijs_centen,
      'created_at', v_turf.created_at,
      'seconden_over', GREATEST(0, floor(extract(epoch FROM ((v_turf.created_at + interval '10 minutes') - v_now)))::integer)
    ),
    'nieuwe_voorraad', v_nieuwe_voorraad
  );
END;
$$;

-- 4l. Bijgewerkte sd_undo_last_turf (ondersteunt ook activiteit-turfs met aantal >= 1)
CREATE OR REPLACE FUNCTION public.sd_undo_last_turf(p_turf_id uuid DEFAULT NULL)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_now timestamptz := now();
  v_turf public.sd_turven%ROWTYPE;
  v_huisgenoot_naam text;
  v_product_naam text;
  v_nieuwe_voorraad integer;
BEGIN
  SELECT *
  INTO v_turf
  FROM public.sd_turven
  WHERE ongedaan_op IS NULL
    AND bron IN ('tablet', 'offline')
  ORDER BY created_at DESC, id DESC
  LIMIT 1
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Geen turf gevonden om ongedaan te maken.';
  END IF;

  IF p_turf_id IS NOT NULL AND v_turf.id <> p_turf_id THEN
    RAISE EXCEPTION 'Alleen de laatste turf kan ongedaan worden gemaakt.';
  END IF;

  IF (v_now - v_turf.created_at) > interval '10 minutes' THEN
    RAISE EXCEPTION 'Te laat: ongedaan maken kan alleen binnen 10 minuten.';
  END IF;

  UPDATE public.sd_turven
  SET ongedaan_op = v_now
  WHERE id = v_turf.id;

  IF v_turf.voorraad_afgetrokken AND v_turf.aantal > 0 THEN
    UPDATE public.sd_producten
    SET voorraad = voorraad + v_turf.aantal, updated_at = v_now
    WHERE id = v_turf.product_id
    RETURNING naam, voorraad INTO v_product_naam, v_nieuwe_voorraad;
  ELSE
    SELECT naam, voorraad INTO v_product_naam, v_nieuwe_voorraad
    FROM public.sd_producten
    WHERE id = v_turf.product_id;
  END IF;

  IF v_turf.activiteit_id IS NOT NULL THEN
    SELECT 'Huisactiviteit: ' || titel INTO v_huisgenoot_naam
    FROM public.sd_activiteiten
    WHERE id = v_turf.activiteit_id;
  ELSE
    SELECT naam INTO v_huisgenoot_naam
    FROM public.sd_huisgenoten
    WHERE id = v_turf.huisgenoot_id;
  END IF;

  RETURN jsonb_build_object(
    'undone_id', v_turf.id,
    'huisgenoot_id', v_turf.huisgenoot_id,
    'activiteit_id', v_turf.activiteit_id,
    'huisgenoot_naam', COALESCE(v_huisgenoot_naam, 'Huisactiviteit'),
    'aantal', v_turf.aantal,
    'product_id', v_turf.product_id,
    'product_naam', v_product_naam,
    'prijs_centen', v_turf.prijs_centen,
    'nieuwe_voorraad', v_nieuwe_voorraad
  );
END;
$$;

-- 4m. Bijgewerkte sd_get_dashboard_state (activiteit-turfs niet op eigen teller, wel in maandtotaal en undo)
CREATE OR REPLACE FUNCTION public.sd_get_dashboard_state()
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_now timestamptz := now();
  v_local timestamp := v_now AT TIME ZONE 'Europe/Amsterdam';
  v_jaar integer := extract(year FROM v_local)::integer;
  v_maand integer := extract(month FROM v_local)::integer;
  v_start timestamptz := date_trunc('month', v_local) AT TIME ZONE 'Europe/Amsterdam';
  v_end timestamptz := (date_trunc('month', v_local) + interval '1 month') AT TIME ZONE 'Europe/Amsterdam';
  v_huisgenoten jsonb;
  v_producten jsonb;
  v_tellingen jsonb;
  v_maandtotaal jsonb;
  v_activiteit_totaal jsonb;
  v_laatste_turf jsonb;
BEGIN
  SELECT COALESCE(jsonb_agg(
    jsonb_build_object(
      'id', h.id,
      'naam', h.naam,
      'kleur', h.kleur,
      'volgorde', h.volgorde,
      'actief', h.actief
    ) ORDER BY h.volgorde ASC, h.naam ASC
  ), '[]'::jsonb)
  INTO v_huisgenoten
  FROM public.sd_huisgenoten h
  WHERE h.actief = true;

  SELECT COALESCE(jsonb_agg(
    jsonb_build_object(
      'id', p.id,
      'naam', p.naam,
      'prijs_centen', p.prijs_centen,
      'voorraad', p.voorraad,
      'lage_voorraad_drempel', p.lage_voorraad_drempel,
      'standaard_verpakking', p.standaard_verpakking,
      'is_standaard', p.is_standaard,
      'volgorde', p.volgorde,
      'actief', p.actief
    ) ORDER BY p.volgorde ASC, p.naam ASC
  ), '[]'::jsonb)
  INTO v_producten
  FROM public.sd_producten p
  WHERE p.actief = true;

  -- Persoonlijke turfs (exclusief huisactiviteiten)
  WITH per_prod AS (
    SELECT
      t.huisgenoot_id,
      t.product_id,
      p.naam AS product_naam,
      p.volgorde AS product_volgorde,
      SUM(t.aantal)::integer AS aantal,
      SUM(t.aantal * t.prijs_centen)::integer AS totaal_centen
    FROM public.sd_turven t
    JOIN public.sd_producten p ON p.id = t.product_id
    WHERE t.ongedaan_op IS NULL
      AND t.activiteit_id IS NULL
      AND t.huisgenoot_id IS NOT NULL
      AND t.created_at >= v_start
      AND t.created_at < v_end
    GROUP BY t.huisgenoot_id, t.product_id, p.naam, p.volgorde
    HAVING SUM(t.aantal) <> 0
  ),
  per_persoon AS (
    SELECT
      pp.huisgenoot_id,
      SUM(pp.aantal)::integer AS totaal_aantal,
      SUM(pp.totaal_centen)::integer AS totaal_centen,
      jsonb_agg(
        jsonb_build_object(
          'product_id', pp.product_id,
          'product_naam', pp.product_naam,
          'aantal', pp.aantal,
          'totaal_centen', pp.totaal_centen
        ) ORDER BY pp.product_volgorde ASC, pp.product_naam ASC
      ) AS per_product
    FROM per_prod pp
    GROUP BY pp.huisgenoot_id
  )
  SELECT COALESCE(jsonb_agg(
    jsonb_build_object(
      'huisgenoot_id', pp.huisgenoot_id,
      'totaal_aantal', pp.totaal_aantal,
      'totaal_centen', pp.totaal_centen,
      'per_product', pp.per_product
    )
  ), '[]'::jsonb)
  INTO v_tellingen
  FROM per_persoon pp;

  SELECT jsonb_build_object(
    'totaal_aantal', COALESCE(SUM(t.aantal), 0)::integer,
    'totaal_centen', COALESCE(SUM(t.aantal * t.prijs_centen), 0)::integer
  )
  INTO v_maandtotaal
  FROM public.sd_turven t
  WHERE t.ongedaan_op IS NULL
    AND t.created_at >= v_start
    AND t.created_at < v_end;

  SELECT jsonb_build_object(
    'totaal_aantal', COALESCE(SUM(t.aantal), 0)::integer,
    'totaal_centen', COALESCE(SUM(t.aantal * t.prijs_centen), 0)::integer
  )
  INTO v_activiteit_totaal
  FROM public.sd_turven t
  WHERE t.ongedaan_op IS NULL
    AND t.activiteit_id IS NOT NULL
    AND t.created_at >= v_start
    AND t.created_at < v_end;

  SELECT jsonb_build_object(
    'id', t.id,
    'huisgenoot_id', t.huisgenoot_id,
    'activiteit_id', t.activiteit_id,
    'huisgenoot_naam', CASE
      WHEN t.activiteit_id IS NOT NULL THEN 'Huisactiviteit: ' || COALESCE(a.titel, '')
      ELSE COALESCE(h.naam, 'Onbekend')
    END,
    'aantal', t.aantal,
    'product_id', t.product_id,
    'product_naam', p.naam,
    'prijs_centen', t.prijs_centen,
    'created_at', t.created_at,
    'seconden_over', GREATEST(0, floor(extract(epoch FROM ((t.created_at + interval '10 minutes') - v_now)))::integer)
  )
  INTO v_laatste_turf
  FROM public.sd_turven t
  LEFT JOIN public.sd_huisgenoten h ON h.id = t.huisgenoot_id
  LEFT JOIN public.sd_activiteiten a ON a.id = t.activiteit_id
  JOIN public.sd_producten p ON p.id = t.product_id
  WHERE t.ongedaan_op IS NULL
    AND t.bron IN ('tablet', 'offline')
    AND (v_now - t.created_at) <= interval '10 minutes'
  ORDER BY t.created_at DESC, t.id DESC
  LIMIT 1;

  RETURN jsonb_build_object(
    'server_now', v_now,
    'huidige_maand', jsonb_build_object(
      'jaar', v_jaar,
      'maand', v_maand,
      'maand_sleutel', format('%s-%s', v_jaar, lpad(v_maand::text, 2, '0')),
      'maand_naam', public.sd_dutch_month_name(v_maand),
      'periode_start', v_start,
      'periode_eind', v_end
    ),
    'huisgenoten', v_huisgenoten,
    'producten', v_producten,
    'tellingen', v_tellingen,
    'maandtotaal', v_maandtotaal,
    'activiteit_totaal', v_activiteit_totaal,
    'laatste_turf', v_laatste_turf
  );
END;
$$;

-- 4n. Bijgewerkte sd_get_jaaroverzicht (met aparte regel "Huisactiviteiten" per maand)
CREATE OR REPLACE FUNCTION public.sd_get_jaaroverzicht()
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_now timestamptz := now();
  v_local timestamp := v_now AT TIME ZONE 'Europe/Amsterdam';
  v_jaar integer := extract(year FROM v_local)::integer;
  v_maand integer := extract(month FROM v_local)::integer;
  v_start timestamptz := date_trunc('month', v_local) AT TIME ZONE 'Europe/Amsterdam';
  v_end timestamptz := (date_trunc('month', v_local) + interval '1 month') AT TIME ZONE 'Europe/Amsterdam';
  v_lopende_maand jsonb;
  v_afgesloten jsonb;
  v_lopend_act_aantal integer := 0;
  v_lopend_act_centen integer := 0;
BEGIN
  SELECT COALESCE(SUM(t.aantal), 0)::integer, COALESCE(SUM(t.aantal * t.prijs_centen), 0)::integer
  INTO v_lopend_act_aantal, v_lopend_act_centen
  FROM public.sd_turven t
  WHERE t.ongedaan_op IS NULL
    AND t.activiteit_id IS NOT NULL
    AND t.created_at >= v_start
    AND t.created_at < v_end;

  WITH per_prod AS (
    SELECT
      t.huisgenoot_id,
      t.product_id,
      p.naam AS product_naam,
      p.volgorde AS product_volgorde,
      SUM(t.aantal)::integer AS aantal,
      SUM(t.aantal * t.prijs_centen)::integer AS totaal_centen
    FROM public.sd_turven t
    JOIN public.sd_producten p ON p.id = t.product_id
    WHERE t.ongedaan_op IS NULL
      AND t.activiteit_id IS NULL
      AND t.huisgenoot_id IS NOT NULL
      AND t.created_at >= v_start
      AND t.created_at < v_end
    GROUP BY t.huisgenoot_id, t.product_id, p.naam, p.volgorde
    HAVING SUM(t.aantal) <> 0
  ),
  regels AS (
    SELECT
      h.id AS huisgenoot_id,
      h.naam AS huisgenoot_naam,
      h.volgorde,
      COALESCE(SUM(pp.aantal), 0)::integer AS totaal_aantal,
      COALESCE(SUM(pp.totaal_centen), 0)::integer AS totaal_centen,
      COALESCE(
        jsonb_agg(
          jsonb_build_object(
            'product_id', pp.product_id,
            'product_naam', pp.product_naam,
            'aantal', pp.aantal,
            'totaal_centen', pp.totaal_centen
          ) ORDER BY pp.product_volgorde ASC, pp.product_naam ASC
        ) FILTER (WHERE pp.product_id IS NOT NULL),
        '[]'::jsonb
      ) AS per_product
    FROM public.sd_huisgenoten h
    LEFT JOIN per_prod pp ON pp.huisgenoot_id = h.id
    WHERE h.actief = true OR pp.huisgenoot_id IS NOT NULL
    GROUP BY h.id, h.naam, h.volgorde
  )
  SELECT jsonb_build_object(
    'jaar', v_jaar,
    'maand', v_maand,
    'maand_sleutel', format('%s-%s', v_jaar, lpad(v_maand::text, 2, '0')),
    'maand_naam', public.sd_dutch_month_name(v_maand),
    'is_lopend', true,
    'totaal_aantal', COALESCE((SELECT SUM(totaal_aantal)::integer FROM regels), 0) + v_lopend_act_aantal,
    'totaal_centen', COALESCE((SELECT SUM(totaal_centen)::integer FROM regels), 0) + v_lopend_act_centen,
    'huisactiviteiten_totaal', jsonb_build_object(
      'totaal_aantal', v_lopend_act_aantal,
      'totaal_centen', v_lopend_act_centen
    ),
    'regels', COALESCE((
      SELECT jsonb_agg(
        jsonb_build_object(
          'huisgenoot_naam', r.huisgenoot_naam,
          'totaal_aantal', r.totaal_aantal,
          'totaal_centen', r.totaal_centen,
          'per_product', r.per_product,
          'activiteiten_detail', '[]'::jsonb
        ) ORDER BY r.volgorde ASC, r.huisgenoot_naam ASC
      )
      FROM regels r
    ), '[]'::jsonb)
  )
  INTO v_lopende_maand;

  SELECT COALESCE(jsonb_agg(m_obj ORDER BY jaar DESC, maand DESC), '[]'::jsonb)
  INTO v_afgesloten
  FROM (
    SELECT
      m.jaar,
      m.maand,
      jsonb_build_object(
        'id', m.id,
        'jaar', m.jaar,
        'maand', m.maand,
        'maand_sleutel', m.maand_sleutel,
        'maand_naam', public.sd_dutch_month_name(m.maand),
        'is_lopend', false,
        'afgesloten_op', m.afgesloten_op,
        'totaal_aantal', m.totaal_aantal,
        'totaal_centen', m.totaal_centen,
        'mail_status', m.mail_status,
        'sheet_status', m.sheet_status,
        'activiteiten_overzicht', COALESCE(m.activiteiten_overzicht, '[]'::jsonb),
        'huisactiviteiten_totaal', jsonb_build_object(
          'totaal_aantal', COALESCE((
            SELECT SUM((e->>'totaal_aantal')::integer)
            FROM jsonb_array_elements(COALESCE(m.activiteiten_overzicht, '[]'::jsonb)) e
          ), 0),
          'totaal_centen', COALESCE((
            SELECT SUM((e->>'totaal_centen')::integer)
            FROM jsonb_array_elements(COALESCE(m.activiteiten_overzicht, '[]'::jsonb)) e
          ), 0)
        ),
        'regels', COALESCE((
          SELECT jsonb_agg(
            jsonb_build_object(
              'huisgenoot_naam', r.huisgenoot_naam,
              'totaal_aantal', r.totaal_aantal,
              'totaal_centen', r.totaal_centen,
              'per_product', r.per_product,
              'activiteiten_detail', COALESCE(r.activiteiten_detail, '[]'::jsonb)
            ) ORDER BY COALESCE(h.volgorde, 999) ASC, r.huisgenoot_naam ASC
          )
          FROM public.sd_maandoverzicht_regels r
          LEFT JOIN public.sd_huisgenoten h ON h.id = r.huisgenoot_id
          WHERE r.maandoverzicht_id = m.id
        ), '[]'::jsonb)
      ) AS m_obj
    FROM public.sd_maandoverzichten m
    ORDER BY m.jaar DESC, m.maand DESC
    LIMIT 12
  ) sub;

  RETURN jsonb_build_object(
    'lopende_maand', v_lopende_maand,
    'afgesloten_maanden', v_afgesloten
  );
END;
$$;

-- 4o. Bijgewerkte sd_close_month (Eis F4–F5: eerlijke verdeling huisactiviteit-biertjes in centen)
CREATE OR REPLACE FUNCTION public.sd_close_month(
  p_jaar integer,
  p_maand integer
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_is_service boolean := (
    COALESCE(auth.role(), '') = 'service_role'
    OR current_user IN ('postgres', 'supabase_admin')
  );
  v_maand_sleutel text := format('%s-%s', p_jaar, lpad(p_maand::text, 2, '0'));
  v_maand_naam text := public.sd_dutch_month_name(p_maand);
  v_start timestamptz;
  v_end timestamptz;
  v_existing public.sd_maandoverzichten%ROWTYPE;
  v_overzicht_id uuid;
  v_totaal_aantal integer := 0;
  v_totaal_centen integer := 0;
  v_product_totalen jsonb := '[]'::jsonb;
  v_activiteiten_overzicht jsonb := '[]'::jsonb;
  v_wbw_tekst text := '';
  v_groepsapp_tekst text := '';
  v_heeft_prijswijziging boolean := false;
  v_nul_namen text := '';
  v_rec record;
  v_act_rec record;
  v_prod_txt text;
  v_act_txt text;
  v_regels_json jsonb;
  v_deelnemers uuid[];
  v_n integer;
  v_base integer;
  v_rest integer;
  v_idx integer;
  v_hg_id uuid;
  v_aandeel integer;
BEGIN
  IF NOT v_is_service AND NOT public.sd_is_admin() THEN
    RAISE EXCEPTION 'Geen rechten voor maandafsluiting.';
  END IF;

  IF p_jaar < 2020 OR p_jaar > 2100 OR p_maand < 1 OR p_maand > 12 THEN
    RAISE EXCEPTION 'Ongeldige maand: %-%', p_jaar, p_maand;
  END IF;

  SELECT * INTO v_existing
  FROM public.sd_maandoverzichten
  WHERE maand_sleutel = v_maand_sleutel;

  IF FOUND THEN
    SELECT COALESCE(jsonb_agg(
      jsonb_build_object(
        'huisgenoot_id', r.huisgenoot_id,
        'huisgenoot_naam', r.huisgenoot_naam,
        'totaal_aantal', r.totaal_aantal,
        'totaal_centen', r.totaal_centen,
        'per_product', r.per_product,
        'activiteiten_detail', COALESCE(r.activiteiten_detail, '[]'::jsonb)
      ) ORDER BY COALESCE(h.volgorde, 999) ASC, r.huisgenoot_naam ASC
    ), '[]'::jsonb)
    INTO v_regels_json
    FROM public.sd_maandoverzicht_regels r
    LEFT JOIN public.sd_huisgenoten h ON h.id = r.huisgenoot_id
    WHERE r.maandoverzicht_id = v_existing.id;

    RETURN jsonb_build_object(
      'already_closed', true,
      'overzicht', to_jsonb(v_existing),
      'regels', v_regels_json
    );
  END IF;

  v_start := make_timestamp(p_jaar, p_maand, 1, 0, 0, 0) AT TIME ZONE 'Europe/Amsterdam';
  v_end := (make_timestamp(p_jaar, p_maand, 1, 0, 0, 0) + interval '1 month') AT TIME ZONE 'Europe/Amsterdam';

  -- Producttotalen (inclusief huisactiviteit-turfs)
  WITH pt AS (
    SELECT
      p.id AS product_id,
      p.naam AS product_naam,
      p.volgorde,
      SUM(t.aantal)::integer AS totaal_aantal,
      SUM(t.aantal * t.prijs_centen)::integer AS totaal_centen,
      COUNT(DISTINCT t.prijs_centen)::integer AS aantal_prijzen,
      MIN(t.prijs_centen)::integer AS min_prijs_centen,
      MAX(t.prijs_centen)::integer AS max_prijs_centen
    FROM public.sd_turven t
    JOIN public.sd_producten p ON p.id = t.product_id
    WHERE t.ongedaan_op IS NULL
      AND t.created_at >= v_start
      AND t.created_at < v_end
    GROUP BY p.id, p.naam, p.volgorde
    HAVING SUM(t.aantal) <> 0
  )
  SELECT
    COALESCE(SUM(totaal_aantal), 0)::integer,
    COALESCE(SUM(totaal_centen), 0)::integer,
    COALESCE(bool_or(aantal_prijzen > 1), false),
    COALESCE(jsonb_agg(
      jsonb_build_object(
        'product_id', product_id,
        'product_naam', product_naam,
        'totaal_aantal', totaal_aantal,
        'totaal_centen', totaal_centen,
        'aantal_prijzen', aantal_prijzen,
        'min_prijs_centen', min_prijs_centen,
        'max_prijs_centen', max_prijs_centen
      ) ORDER BY volgorde ASC, product_naam ASC
    ), '[]'::jsonb)
  INTO v_totaal_aantal, v_totaal_centen, v_heeft_prijswijziging, v_product_totalen
  FROM pt;

  INSERT INTO public.sd_maandoverzichten (
    jaar, maand, maand_sleutel, periode_start, periode_eind,
    totaal_aantal, totaal_centen, product_totalen
  )
  VALUES (
    p_jaar, p_maand, v_maand_sleutel, v_start, v_end,
    v_totaal_aantal, v_totaal_centen, v_product_totalen
  )
  RETURNING id INTO v_overzicht_id;

  -- Persoonlijke regels (exclusief activiteit-turfs eerst)
  WITH per_prod AS (
    SELECT
      t.huisgenoot_id,
      t.product_id,
      p.naam AS product_naam,
      p.volgorde AS product_volgorde,
      SUM(t.aantal)::integer AS aantal,
      SUM(t.aantal * t.prijs_centen)::integer AS totaal_centen
    FROM public.sd_turven t
    JOIN public.sd_producten p ON p.id = t.product_id
    WHERE t.ongedaan_op IS NULL
      AND t.activiteit_id IS NULL
      AND t.huisgenoot_id IS NOT NULL
      AND t.created_at >= v_start
      AND t.created_at < v_end
    GROUP BY t.huisgenoot_id, t.product_id, p.naam, p.volgorde
    HAVING SUM(t.aantal) <> 0
  )
  INSERT INTO public.sd_maandoverzicht_regels (
    maandoverzicht_id, huisgenoot_id, huisgenoot_naam,
    totaal_aantal, totaal_centen, per_product, activiteiten_detail
  )
  SELECT
    v_overzicht_id,
    h.id,
    h.naam,
    COALESCE(SUM(pp.aantal), 0)::integer,
    COALESCE(SUM(pp.totaal_centen), 0)::integer,
    COALESCE(
      jsonb_agg(
        jsonb_build_object(
          'product_id', pp.product_id,
          'product_naam', pp.product_naam,
          'aantal', pp.aantal,
          'totaal_centen', pp.totaal_centen
        ) ORDER BY pp.product_volgorde ASC, pp.product_naam ASC
      ) FILTER (WHERE pp.product_id IS NOT NULL),
      '[]'::jsonb
    ),
    '[]'::jsonb
  FROM public.sd_huisgenoten h
  LEFT JOIN per_prod pp ON pp.huisgenoot_id = h.id
  WHERE h.actief = true OR pp.huisgenoot_id IS NOT NULL
  GROUP BY h.id, h.naam;

  -- Huisactiviteit-turfs verdelen per activiteit in centen (Eis F4)
  FOR v_act_rec IN
    SELECT
      a.id AS activiteit_id,
      a.titel,
      a.datum,
      a.voor_iedereen,
      SUM(t.aantal)::integer AS totaal_aantal,
      SUM(t.aantal * t.prijs_centen)::integer AS totaal_centen
    FROM public.sd_turven t
    JOIN public.sd_activiteiten a ON a.id = t.activiteit_id
    WHERE t.ongedaan_op IS NULL
      AND t.activiteit_id IS NOT NULL
      AND t.created_at >= v_start
      AND t.created_at < v_end
    GROUP BY a.id, a.titel, a.datum, a.voor_iedereen
    HAVING SUM(t.aantal) > 0
    ORDER BY a.datum ASC, a.titel ASC
  LOOP
    -- 1. Deelnemers met 'ja'
    SELECT COALESCE(array_agg(h.id ORDER BY h.volgorde ASC, h.naam ASC, h.id ASC), ARRAY[]::uuid[])
    INTO v_deelnemers
    FROM public.sd_activiteit_aanwezigheid aw
    JOIN public.sd_huisgenoten h ON h.id = aw.huisgenoot_id
    WHERE aw.activiteit_id = v_act_rec.activiteit_id
      AND aw.status = 'ja';

    -- 2. Niemand 'ja'? Dan alle genodigden
    IF array_length(v_deelnemers, 1) IS NULL THEN
      SELECT COALESCE(array_agg(h.id ORDER BY h.volgorde ASC, h.naam ASC, h.id ASC), ARRAY[]::uuid[])
      INTO v_deelnemers
      FROM public.sd_activiteit_genodigden g
      JOIN public.sd_huisgenoten h ON h.id = g.huisgenoot_id
      WHERE g.activiteit_id = v_act_rec.activiteit_id;
    END IF;

    -- 3. Geen genodigden-rijen (bijv. oudere activiteit met voor_iedereen)? Dan alle actieve huisgenoten
    IF array_length(v_deelnemers, 1) IS NULL THEN
      SELECT COALESCE(array_agg(h.id ORDER BY h.volgorde ASC, h.naam ASC, h.id ASC), ARRAY[]::uuid[])
      INTO v_deelnemers
      FROM public.sd_huisgenoten h
      WHERE h.actief = true;
    END IF;

    v_n := COALESCE(array_length(v_deelnemers, 1), 0);
    IF v_n > 0 THEN
      v_base := v_act_rec.totaal_centen / v_n;
      v_rest := v_act_rec.totaal_centen % v_n;

      v_activiteiten_overzicht := v_activiteiten_overzicht || jsonb_build_array(
        jsonb_build_object(
          'activiteit_id', v_act_rec.activiteit_id,
          'titel', v_act_rec.titel,
          'datum', v_act_rec.datum,
          'totaal_aantal', v_act_rec.totaal_aantal,
          'totaal_centen', v_act_rec.totaal_centen,
          'deelnemers_aantal', v_n
        )
      );

      FOR v_idx IN 1..v_n LOOP
        v_hg_id := v_deelnemers[v_idx];
        v_aandeel := v_base + CASE WHEN v_idx <= v_rest THEN 1 ELSE 0 END;

        -- Zorg dat regel bestaat ook als huisgenoot inactief werd
        IF NOT EXISTS (
          SELECT 1 FROM public.sd_maandoverzicht_regels
          WHERE maandoverzicht_id = v_overzicht_id AND huisgenoot_id = v_hg_id
        ) THEN
          INSERT INTO public.sd_maandoverzicht_regels (
            maandoverzicht_id, huisgenoot_id, huisgenoot_naam,
            totaal_aantal, totaal_centen, per_product, activiteiten_detail
          )
          SELECT v_overzicht_id, h.id, h.naam, 0, 0, '[]'::jsonb, '[]'::jsonb
          FROM public.sd_huisgenoten h WHERE h.id = v_hg_id;
        END IF;

        UPDATE public.sd_maandoverzicht_regels
        SET totaal_centen = totaal_centen + v_aandeel,
            activiteiten_detail = activiteiten_detail || jsonb_build_array(
              jsonb_build_object(
                'activiteit_id', v_act_rec.activiteit_id,
                'titel', v_act_rec.titel,
                'datum', v_act_rec.datum,
                'totaal_aantal', v_act_rec.totaal_aantal,
                'totaal_centen', v_act_rec.totaal_centen,
                'deelnemers_aantal', v_n,
                'mijn_centen', v_aandeel
              )
            )
        WHERE maandoverzicht_id = v_overzicht_id
          AND huisgenoot_id = v_hg_id;
      END LOOP;
    END IF;
  END LOOP;

  -- Teksten genereren voor Wie Betaalt Wat en Groepsapp
  v_wbw_tekst := 'OVERZICHT VOOR WIE BETAALT WAT — ' || upper(v_maand_naam) || ' ' || p_jaar::text || E'\n'
    || 'Huize Simba (verdeling op ongelijke bedragen)' || E'\n'
    || '------------------------------------------------------------' || E'\n';

  v_groepsapp_tekst := 'Hoi allemaal! De turflijst van ' || v_maand_naam || ' ' || p_jaar::text || ' is afgesloten:' || E'\n\n';

  FOR v_rec IN
    SELECT
      r.huisgenoot_naam,
      r.totaal_aantal,
      r.totaal_centen,
      r.per_product,
      r.activiteiten_detail
    FROM public.sd_maandoverzicht_regels r
    LEFT JOIN public.sd_huisgenoten h ON h.id = r.huisgenoot_id
    WHERE r.maandoverzicht_id = v_overzicht_id
    ORDER BY COALESCE(h.volgorde, 999) ASC, r.huisgenoot_naam ASC
  LOOP
    SELECT string_agg((elem->>'aantal') || 'x ' || (elem->>'product_naam'), ', ')
    INTO v_prod_txt
    FROM jsonb_array_elements(v_rec.per_product) AS elem;

    SELECT string_agg(
      (elem->>'titel') || ' (' || (elem->>'totaal_aantal') || ' biertjes gedeeld, jouw deel ' || public.sd_format_euro((elem->>'mijn_centen')::integer) || ')',
      '; '
    )
    INTO v_act_txt
    FROM jsonb_array_elements(COALESCE(v_rec.activiteiten_detail, '[]'::jsonb)) AS elem;

    IF v_rec.totaal_aantal = 0 AND v_rec.totaal_centen = 0 THEN
      IF v_nul_namen = '' THEN
        v_nul_namen := v_rec.huisgenoot_naam;
      ELSE
        v_nul_namen := v_nul_namen || ', ' || v_rec.huisgenoot_naam;
      END IF;
      v_groepsapp_tekst := v_groepsapp_tekst || '- ' || v_rec.huisgenoot_naam || ': € 0,00 (0 stuks)' || E'\n';
    ELSE
      v_wbw_tekst := v_wbw_tekst
        || rpad(v_rec.huisgenoot_naam, 14, ' ')
        || rpad(public.sd_format_euro(v_rec.totaal_centen), 12, ' ')
        || '('
        || COALESCE(v_prod_txt, '0 eigen')
        || CASE WHEN v_act_txt IS NOT NULL THEN ' + huisactiviteiten: ' || v_act_txt ELSE '' END
        || ')' || E'\n';

      v_groepsapp_tekst := v_groepsapp_tekst
        || '- ' || v_rec.huisgenoot_naam || ': ' || public.sd_format_euro(v_rec.totaal_centen)
        || ' (' || v_rec.totaal_aantal::text || ' eigen'
        || CASE WHEN v_prod_txt IS NOT NULL THEN ': ' || v_prod_txt ELSE '' END
        || CASE WHEN v_act_txt IS NOT NULL THEN ' + ' || v_act_txt ELSE '' END
        || ')' || E'\n';
    END IF;
  END LOOP;

  v_wbw_tekst := v_wbw_tekst
    || '------------------------------------------------------------' || E'\n'
    || rpad('TOTAAL', 14, ' ')
    || rpad(public.sd_format_euro(v_totaal_centen), 12, ' ')
    || '(' || v_totaal_aantal::text || ' stuks)' || E'\n';

  IF v_nul_namen <> '' THEN
    v_wbw_tekst := v_wbw_tekst || E'\n' || 'Niets geturfd (€ 0,00): ' || v_nul_namen || E'\n';
  END IF;

  IF v_heeft_prijswijziging THEN
    v_wbw_tekst := v_wbw_tekst || E'\n' || 'Let op: een productprijs is halverwege deze maand aangepast. Elke turf is berekend tegen de prijs van dat moment.' || E'\n';
  END IF;

  v_groepsapp_tekst := v_groepsapp_tekst
    || E'\n' || 'Totaal huis: ' || public.sd_format_euro(v_totaal_centen) || ' (' || v_totaal_aantal::text || ' stuks)' || E'\n'
    || 'Ik zet het in Wie Betaalt Wat!';

  UPDATE public.sd_maandoverzichten
  SET wbw_tekst = v_wbw_tekst,
      groepsapp_tekst = v_groepsapp_tekst,
      activiteiten_overzicht = v_activiteiten_overzicht
  WHERE id = v_overzicht_id
  RETURNING * INTO v_existing;

  SELECT COALESCE(jsonb_agg(
    jsonb_build_object(
      'huisgenoot_id', r.huisgenoot_id,
      'huisgenoot_naam', r.huisgenoot_naam,
      'totaal_aantal', r.totaal_aantal,
      'totaal_centen', r.totaal_centen,
      'per_product', r.per_product,
      'activiteiten_detail', COALESCE(r.activiteiten_detail, '[]'::jsonb)
    ) ORDER BY COALESCE(h.volgorde, 999) ASC, r.huisgenoot_naam ASC
  ), '[]'::jsonb)
  INTO v_regels_json
  FROM public.sd_maandoverzicht_regels r
  LEFT JOIN public.sd_huisgenoten h ON h.id = r.huisgenoot_id
  WHERE r.maandoverzicht_id = v_overzicht_id;

  RETURN jsonb_build_object(
    'already_closed', false,
    'overzicht', to_jsonb(v_existing),
    'regels', v_regels_json
  );
END;
$$;

-- 5. FUNCTIERECHTEN (GRANTS)
-- ----------------------------------------------------------------------------

REVOKE ALL ON FUNCTION public.sd_get_huistaken_state(date) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.sd_get_huistaken_state(date) TO anon, authenticated, service_role;

REVOKE ALL ON FUNCTION public.sd_admin_save_activiteit(uuid, text, date, boolean, text, text, text, text, boolean, uuid[]) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.sd_admin_save_activiteit(uuid, text, date, boolean, text, text, text, text, boolean, uuid[]) TO authenticated, service_role;

REVOKE ALL ON FUNCTION public.sd_admin_delete_activiteit(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.sd_admin_delete_activiteit(uuid) TO authenticated, service_role;

REVOKE ALL ON FUNCTION public.sd_set_activiteit_aanwezigheid(uuid, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.sd_set_activiteit_aanwezigheid(uuid, text) TO authenticated, service_role;

REVOKE ALL ON FUNCTION public.sd_create_datumprikker(text, text, text, boolean, uuid[], date, jsonb) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.sd_create_datumprikker(text, text, text, boolean, uuid[], date, jsonb) TO authenticated, service_role;

REVOKE ALL ON FUNCTION public.sd_update_datumprikker(uuid, text, text, text, boolean, uuid[], date, jsonb) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.sd_update_datumprikker(uuid, text, text, text, boolean, uuid[], date, jsonb) TO authenticated, service_role;

REVOKE ALL ON FUNCTION public.sd_respond_datumprikker(uuid, jsonb, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.sd_respond_datumprikker(uuid, jsonb, text) TO authenticated, service_role;

REVOKE ALL ON FUNCTION public.sd_close_datumprikker(uuid, uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.sd_close_datumprikker(uuid, uuid) TO authenticated, service_role;

REVOKE ALL ON FUNCTION public.sd_delete_datumprikker(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.sd_delete_datumprikker(uuid) TO authenticated, service_role;

REVOKE ALL ON FUNCTION public.sd_prikker_to_activiteit(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.sd_prikker_to_activiteit(uuid) TO authenticated, service_role;

REVOKE ALL ON FUNCTION public.sd_add_activiteit_turf(uuid, integer, uuid, timestamptz, text, uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.sd_add_activiteit_turf(uuid, integer, uuid, timestamptz, text, uuid) TO anon, authenticated, service_role;

REVOKE ALL ON FUNCTION public.sd_undo_last_turf(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.sd_undo_last_turf(uuid) TO anon, authenticated, service_role;

REVOKE ALL ON FUNCTION public.sd_get_dashboard_state() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.sd_get_dashboard_state() TO anon, authenticated, service_role;

REVOKE ALL ON FUNCTION public.sd_get_jaaroverzicht() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.sd_get_jaaroverzicht() TO anon, authenticated, service_role;

REVOKE ALL ON FUNCTION public.sd_close_month(integer, integer) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.sd_close_month(integer, integer) TO authenticated, service_role;

-- 6. REALTIME VOOR NIEUWE TABELLEN
-- ----------------------------------------------------------------------------

DO $$
DECLARE
  v_tbl text;
BEGIN
  IF EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime') THEN
    FOREACH v_tbl IN ARRAY ARRAY[
      'sd_activiteit_genodigden',
      'sd_activiteit_aanwezigheid',
      'sd_datumprikkers',
      'sd_datumprikker_opties',
      'sd_datumprikker_antwoorden'
    ]
    LOOP
      IF NOT EXISTS (
        SELECT 1 FROM pg_publication_tables
        WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = v_tbl
      ) THEN
        EXECUTE format('ALTER PUBLICATION supabase_realtime ADD TABLE public.%I', v_tbl);
      END IF;
    END LOOP;
  END IF;
END $$;
