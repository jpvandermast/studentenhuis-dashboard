-- ============================================================================
-- Huize Simba — Migratie Ronde 04
-- Onderdelen: Verjaardagen (C1–C5), Samen eten (D1–D6), Woonkamer reserveren
-- (E1–E5), Boodschappenlijst (F1–F5), iPad-acties (B14–B16), Meldingen (H5)
--
-- STRIKT ADDITIEF, IDEMPOTENT EN ACHTERWAARTS COMPATIBEL:
-- - Alleen sd_-objecten, RLS aan op alle tabellen
-- - Raakt geen tabellen van de studiewebsite en geen Auth-instellingen
-- - NIET uitvoeren door Antigravity; Claude Code voert dit uit na controle
-- ============================================================================

-- 1. VERJAARDAGSKOLOMMEN OP sd_huisgenoten (C1–C5)
-- ----------------------------------------------------------------------------

ALTER TABLE public.sd_huisgenoten
  ADD COLUMN IF NOT EXISTS verjaardag_dag smallint,
  ADD COLUMN IF NOT EXISTS verjaardag_maand smallint;

ALTER TABLE public.sd_huisgenoten
  DROP CONSTRAINT IF EXISTS sd_huisgenoten_verjaardag_check;

ALTER TABLE public.sd_huisgenoten
  ADD CONSTRAINT sd_huisgenoten_verjaardag_check
  CHECK (
    (verjaardag_dag IS NULL AND verjaardag_maand IS NULL)
    OR (
      verjaardag_maand BETWEEN 1 AND 12
      AND verjaardag_dag >= 1
      AND (
        (verjaardag_maand IN (1, 3, 5, 7, 8, 10, 12) AND verjaardag_dag <= 31)
        OR (verjaardag_maand IN (4, 6, 9, 11) AND verjaardag_dag <= 30)
        OR (verjaardag_maand = 2 AND verjaardag_dag <= 29)
      )
    )
  );

-- 2. NIEUWE TABELLEN (ALLEMAAL MET PREFIX sd_, RLS AAN)
-- ----------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.sd_eetpolls (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  datum date NOT NULL,
  wat text CHECK (wat IS NULL OR char_length(trim(wat)) <= 80),
  maker_id uuid NOT NULL REFERENCES public.sd_huisgenoten(id) ON DELETE RESTRICT,
  bron text NOT NULL DEFAULT 'telefoon' CHECK (bron IN ('telefoon', 'ipad', 'admin')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS sd_eetpolls_datum_idx
  ON public.sd_eetpolls (datum ASC, created_at ASC);

CREATE TABLE IF NOT EXISTS public.sd_eetpoll_antwoorden (
  poll_id uuid NOT NULL REFERENCES public.sd_eetpolls(id) ON DELETE CASCADE,
  huisgenoot_id uuid NOT NULL REFERENCES public.sd_huisgenoten(id) ON DELETE CASCADE,
  status text NOT NULL CHECK (status IN ('ja', 'nee', 'misschien')),
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (poll_id, huisgenoot_id)
);

CREATE INDEX IF NOT EXISTS sd_eetpoll_antwoorden_poll_idx
  ON public.sd_eetpoll_antwoorden (poll_id);

CREATE TABLE IF NOT EXISTS public.sd_woonkamer_reserveringen (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  datum date NOT NULL,
  start_tijd text NOT NULL CHECK (start_tijd ~ '^[0-2][0-9]:[0-5][0-9]$'),
  eind_tijd text NOT NULL CHECK (eind_tijd ~ '^[0-2][0-9]:[0-5][0-9]$'),
  eind_volgende_dag boolean NOT NULL DEFAULT false,
  omschrijving text NOT NULL CHECK (char_length(trim(omschrijving)) BETWEEN 1 AND 200),
  maker_id uuid NOT NULL REFERENCES public.sd_huisgenoten(id) ON DELETE RESTRICT,
  bron text NOT NULL DEFAULT 'telefoon' CHECK (bron IN ('telefoon', 'ipad', 'admin')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS sd_woonkamer_reserveringen_datum_idx
  ON public.sd_woonkamer_reserveringen (datum ASC, start_tijd ASC);

CREATE TABLE IF NOT EXISTS public.sd_boodschappen (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  product text NOT NULL CHECK (char_length(trim(product)) BETWEEN 1 AND 60),
  aantal smallint CHECK (aantal IS NULL OR (aantal >= 1 AND aantal <= 99)),
  toegevoegd_door_id uuid NOT NULL REFERENCES public.sd_huisgenoten(id) ON DELETE RESTRICT,
  bron text NOT NULL DEFAULT 'telefoon' CHECK (bron IN ('telefoon', 'ipad', 'admin')),
  gekocht_op timestamptz,
  gekocht_door_id uuid REFERENCES public.sd_huisgenoten(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS sd_boodschappen_open_idx
  ON public.sd_boodschappen (gekocht_op NULLS FIRST, created_at DESC);

-- 3. UITBREIDING MELDINGLOGS (H5)
-- ----------------------------------------------------------------------------

ALTER TABLE public.sd_agenda_melding_logs
  ADD COLUMN IF NOT EXISTS eetpoll_id uuid REFERENCES public.sd_eetpolls(id) ON DELETE SET NULL;

ALTER TABLE public.sd_agenda_melding_logs
  DROP CONSTRAINT IF EXISTS sd_agenda_melding_logs_soort_check;

ALTER TABLE public.sd_agenda_melding_logs
  ADD CONSTRAINT sd_agenda_melding_logs_soort_check
  CHECK (soort IN (
    'activiteit_nieuw',
    'activiteit_datum_gewijzigd',
    'activiteit_herinnering_7d',
    'activiteit_genodigde_toegevoegd',
    'prikker_nieuw',
    'prikker_herinnering_deadline',
    'prikker_datum_gekozen',
    'verjaardag',
    'eetpoll_nieuw'
  ));

-- 4. RLS & POLICIES
-- ----------------------------------------------------------------------------

ALTER TABLE public.sd_eetpolls ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sd_eetpoll_antwoorden ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sd_woonkamer_reserveringen ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sd_boodschappen ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS sd_eetpolls_select_all ON public.sd_eetpolls;
CREATE POLICY sd_eetpolls_select_all ON public.sd_eetpolls
  FOR SELECT TO anon, authenticated
  USING (true);

DROP POLICY IF EXISTS sd_eetpolls_admin_all ON public.sd_eetpolls;
CREATE POLICY sd_eetpolls_admin_all ON public.sd_eetpolls
  FOR ALL TO authenticated
  USING (public.sd_is_admin())
  WITH CHECK (public.sd_is_admin());

DROP POLICY IF EXISTS sd_eetpoll_antwoorden_select_all ON public.sd_eetpoll_antwoorden;
CREATE POLICY sd_eetpoll_antwoorden_select_all ON public.sd_eetpoll_antwoorden
  FOR SELECT TO anon, authenticated
  USING (true);

DROP POLICY IF EXISTS sd_eetpoll_antwoorden_admin_all ON public.sd_eetpoll_antwoorden;
CREATE POLICY sd_eetpoll_antwoorden_admin_all ON public.sd_eetpoll_antwoorden
  FOR ALL TO authenticated
  USING (public.sd_is_admin())
  WITH CHECK (public.sd_is_admin());

DROP POLICY IF EXISTS sd_woonkamer_reserveringen_select_all ON public.sd_woonkamer_reserveringen;
CREATE POLICY sd_woonkamer_reserveringen_select_all ON public.sd_woonkamer_reserveringen
  FOR SELECT TO anon, authenticated
  USING (true);

DROP POLICY IF EXISTS sd_woonkamer_reserveringen_admin_all ON public.sd_woonkamer_reserveringen;
CREATE POLICY sd_woonkamer_reserveringen_admin_all ON public.sd_woonkamer_reserveringen
  FOR ALL TO authenticated
  USING (public.sd_is_admin())
  WITH CHECK (public.sd_is_admin());

DROP POLICY IF EXISTS sd_boodschappen_select_all ON public.sd_boodschappen;
CREATE POLICY sd_boodschappen_select_all ON public.sd_boodschappen
  FOR SELECT TO anon, authenticated
  USING (true);

DROP POLICY IF EXISTS sd_boodschappen_admin_all ON public.sd_boodschappen;
CREATE POLICY sd_boodschappen_admin_all ON public.sd_boodschappen
  FOR ALL TO authenticated
  USING (public.sd_is_admin())
  WITH CHECK (public.sd_is_admin());

-- 5. REALTIME PUBLICATIE (IDEMPOTENT)
-- ----------------------------------------------------------------------------

DO $$
DECLARE
  v_tbl text;
BEGIN
  IF EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime') THEN
    FOREACH v_tbl IN ARRAY ARRAY[
      'sd_eetpolls',
      'sd_eetpoll_antwoorden',
      'sd_woonkamer_reserveringen',
      'sd_boodschappen'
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

-- 6. HELPERS & RPC-FUNCTIES (SECURITY DEFINER + search_path + EXPLICIETE RECHTEN)
-- ----------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.sd_is_valid_verjaardag(
  p_dag smallint,
  p_maand smallint
)
RETURNS boolean
LANGUAGE sql
IMMUTABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT p_dag IS NOT NULL
    AND p_maand IS NOT NULL
    AND p_maand BETWEEN 1 AND 12
    AND p_dag >= 1
    AND (
      (p_maand IN (1, 3, 5, 7, 8, 10, 12) AND p_dag <= 31)
      OR (p_maand IN (4, 6, 9, 11) AND p_dag <= 30)
      OR (p_maand = 2 AND p_dag <= 29)
    );
$$;

REVOKE ALL ON FUNCTION public.sd_is_valid_verjaardag(smallint, smallint) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.sd_is_valid_verjaardag(smallint, smallint) FROM anon, authenticated;
GRANT EXECUTE ON FUNCTION public.sd_is_valid_verjaardag(smallint, smallint) TO authenticated, service_role;

-- Centrale state-functie voor ronde 04 (C, D, E, F)
CREATE OR REPLACE FUNCTION public.sd_get_r04_state()
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_now timestamptz := now();
  v_local_date date := (v_now AT TIME ZONE 'Europe/Amsterdam')::date;
  v_mijn_id uuid := public.sd_current_huisgenoot_id();
  v_is_admin boolean := public.sd_is_admin();
  v_huisgenoten jsonb;
  v_eetpolls jsonb;
  v_woonkamer jsonb;
  v_boodschappen jsonb;
BEGIN
  SELECT COALESCE(jsonb_agg(
    jsonb_build_object(
      'id', h.id,
      'naam', h.naam,
      'kleur', h.kleur,
      'volgorde', h.volgorde,
      'actief', h.actief,
      'verjaardag_dag', h.verjaardag_dag,
      'verjaardag_maand', h.verjaardag_maand
    ) ORDER BY h.volgorde ASC, h.naam ASC
  ), '[]'::jsonb)
  INTO v_huisgenoten
  FROM public.sd_huisgenoten h
  WHERE h.actief = true;

  SELECT COALESCE(jsonb_agg(
    to_jsonb(p) || jsonb_build_object(
      'antwoorden', COALESCE((
        SELECT jsonb_agg(
          jsonb_build_object(
            'huisgenoot_id', ea.huisgenoot_id,
            'status', ea.status,
            'updated_at', ea.updated_at
          ) ORDER BY h.volgorde ASC, h.naam ASC
        )
        FROM public.sd_eetpoll_antwoorden ea
        JOIN public.sd_huisgenoten h ON h.id = ea.huisgenoot_id
        WHERE ea.poll_id = p.id AND h.actief = true
      ), '[]'::jsonb)
    )
    ORDER BY p.datum ASC, p.created_at ASC
  ), '[]'::jsonb)
  INTO v_eetpolls
  FROM public.sd_eetpolls p
  WHERE p.datum >= (v_local_date - 60);

  SELECT COALESCE(jsonb_agg(
    to_jsonb(w)
    ORDER BY w.datum ASC, w.start_tijd ASC, w.created_at ASC
  ), '[]'::jsonb)
  INTO v_woonkamer
  FROM public.sd_woonkamer_reserveringen w
  WHERE w.datum >= (v_local_date - 60);

  SELECT COALESCE(jsonb_agg(
    to_jsonb(b)
    ORDER BY (b.gekocht_op IS NOT NULL) ASC, COALESCE(b.gekocht_op, b.created_at) DESC, b.created_at DESC
  ), '[]'::jsonb)
  INTO v_boodschappen
  FROM public.sd_boodschappen b
  WHERE b.gekocht_op IS NULL
     OR b.gekocht_op >= (v_now - interval '24 hours');

  RETURN jsonb_build_object(
    'server_now', v_now,
    'amsterdam_date', v_local_date,
    'mijn_huisgenoot_id', v_mijn_id,
    'is_admin', v_is_admin,
    'huisgenoten', v_huisgenoten,
    'eetpolls', v_eetpolls,
    'woonkamer_reserveringen', v_woonkamer,
    'boodschappen', v_boodschappen
  );
END;
$$;

REVOKE ALL ON FUNCTION public.sd_get_r04_state() FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.sd_get_r04_state() FROM anon, authenticated;
GRANT EXECUTE ON FUNCTION public.sd_get_r04_state() TO anon, authenticated, service_role;

-- Verjaardag invullen of wijzigen door ingelogde huisgenoot (C1, C2, C5)
CREATE OR REPLACE FUNCTION public.sd_set_mijn_verjaardag(
  p_dag smallint,
  p_maand smallint
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_my_id uuid := public.sd_current_huisgenoot_id();
  v_hg public.sd_huisgenoten%ROWTYPE;
BEGIN
  IF v_my_id IS NULL THEN
    RAISE EXCEPTION 'Log eerst in als huisgenoot.';
  END IF;

  SELECT * INTO v_hg FROM public.sd_huisgenoten WHERE id = v_my_id AND actief = true;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Alleen actieve huisgenoten kunnen hun verjaardag instellen.';
  END IF;

  IF NOT public.sd_is_valid_verjaardag(p_dag, p_maand) THEN
    RAISE EXCEPTION 'Ongeldige verjaardagsdatum. Kies een bestaande dag en maand.';
  END IF;

  UPDATE public.sd_huisgenoten
  SET verjaardag_dag = p_dag,
      verjaardag_maand = p_maand,
      updated_at = now()
  WHERE id = v_my_id
  RETURNING * INTO v_hg;

  RETURN jsonb_build_object(
    'ok', true,
    'huisgenoot_id', v_hg.id,
    'verjaardag_dag', v_hg.verjaardag_dag,
    'verjaardag_maand', v_hg.verjaardag_maand
  );
END;
$$;

REVOKE ALL ON FUNCTION public.sd_set_mijn_verjaardag(smallint, smallint) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.sd_set_mijn_verjaardag(smallint, smallint) FROM anon, authenticated;
GRANT EXECUTE ON FUNCTION public.sd_set_mijn_verjaardag(smallint, smallint) TO authenticated, service_role;

-- Admin: verjaardag van huisgenoot invullen, wijzigen of wissen (B13, C5)
CREATE OR REPLACE FUNCTION public.sd_admin_set_verjaardag(
  p_huisgenoot_id uuid,
  p_dag smallint DEFAULT NULL,
  p_maand smallint DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_hg public.sd_huisgenoten%ROWTYPE;
BEGIN
  IF NOT public.sd_is_admin() THEN
    RAISE EXCEPTION 'Alleen de admin mag dit.';
  END IF;

  IF p_huisgenoot_id IS NULL THEN
    RAISE EXCEPTION 'Kies een huisgenoot.';
  END IF;

  IF (p_dag IS NULL) <> (p_maand IS NULL) THEN
    RAISE EXCEPTION 'Vul zowel dag als maand in, of laat beide leeg.';
  END IF;

  IF p_dag IS NOT NULL AND NOT public.sd_is_valid_verjaardag(p_dag, p_maand) THEN
    RAISE EXCEPTION 'Ongeldige verjaardagsdatum. Kies een bestaande dag en maand.';
  END IF;

  UPDATE public.sd_huisgenoten
  SET verjaardag_dag = p_dag,
      verjaardag_maand = p_maand,
      updated_at = now()
  WHERE id = p_huisgenoot_id
  RETURNING * INTO v_hg;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Huisgenoot niet gevonden.';
  END IF;

  RETURN jsonb_build_object(
    'ok', true,
    'huisgenoot_id', v_hg.id,
    'verjaardag_dag', v_hg.verjaardag_dag,
    'verjaardag_maand', v_hg.verjaardag_maand
  );
END;
$$;

REVOKE ALL ON FUNCTION public.sd_admin_set_verjaardag(uuid, smallint, smallint) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.sd_admin_set_verjaardag(uuid, smallint, smallint) FROM anon, authenticated;
GRANT EXECUTE ON FUNCTION public.sd_admin_set_verjaardag(uuid, smallint, smallint) TO authenticated, service_role;

-- Samen eten: aanmaken of wijzigen (D1, D2, D6)
CREATE OR REPLACE FUNCTION public.sd_save_eetpoll(
  p_id uuid DEFAULT NULL,
  p_datum date DEFAULT NULL,
  p_wat text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_now timestamptz := now();
  v_local_date date := (v_now AT TIME ZONE 'Europe/Amsterdam')::date;
  v_my_id uuid := public.sd_current_huisgenoot_id();
  v_is_admin boolean := public.sd_is_admin();
  v_clean_wat text := NULLIF(trim(COALESCE(p_wat, '')), '');
  v_existing public.sd_eetpolls%ROWTYPE;
  v_saved public.sd_eetpolls%ROWTYPE;
  v_hg public.sd_huisgenoten%ROWTYPE;
BEGIN
  IF p_datum IS NULL THEN
    RAISE EXCEPTION 'Datum is verplicht.';
  END IF;
  IF p_datum < v_local_date THEN
    RAISE EXCEPTION 'Datum mag niet in het verleden liggen.';
  END IF;
  IF v_clean_wat IS NOT NULL AND char_length(v_clean_wat) > 80 THEN
    RAISE EXCEPTION 'Omschrijving mag maximaal 80 tekens zijn.';
  END IF;

  IF p_id IS NULL THEN
    IF v_my_id IS NULL THEN
      RAISE EXCEPTION 'Log eerst in als huisgenoot.';
    END IF;
    SELECT * INTO v_hg FROM public.sd_huisgenoten WHERE id = v_my_id AND actief = true;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'Huisgenoot niet gevonden of niet actief.';
    END IF;

    INSERT INTO public.sd_eetpolls (datum, wat, maker_id, bron, updated_at)
    VALUES (p_datum, v_clean_wat, v_my_id, 'telefoon', v_now)
    RETURNING * INTO v_saved;

    -- Maker staat standaard op Ja (D2)
    INSERT INTO public.sd_eetpoll_antwoorden (poll_id, huisgenoot_id, status, updated_at)
    VALUES (v_saved.id, v_my_id, 'ja', v_now)
    ON CONFLICT (poll_id, huisgenoot_id)
    DO UPDATE SET status = EXCLUDED.status, updated_at = EXCLUDED.updated_at;

    RETURN jsonb_build_object('poll', to_jsonb(v_saved), 'is_nieuw', true);
  END IF;

  SELECT * INTO v_existing FROM public.sd_eetpolls WHERE id = p_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Eetpoll niet gevonden.';
  END IF;

  IF NOT v_is_admin AND (v_my_id IS NULL OR v_existing.maker_id <> v_my_id) THEN
    RAISE EXCEPTION 'Alleen de maker of de admin mag dit.';
  END IF;

  UPDATE public.sd_eetpolls
  SET datum = p_datum,
      wat = v_clean_wat,
      updated_at = v_now
  WHERE id = p_id
  RETURNING * INTO v_saved;

  RETURN jsonb_build_object('poll', to_jsonb(v_saved), 'is_nieuw', false);
END;
$$;

REVOKE ALL ON FUNCTION public.sd_save_eetpoll(uuid, date, text) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.sd_save_eetpoll(uuid, date, text) FROM anon, authenticated;
GRANT EXECUTE ON FUNCTION public.sd_save_eetpoll(uuid, date, text) TO authenticated, service_role;

-- Huis-iPad: samen eten poll aanmaken via "Wie ben je?" (B14, B16)
CREATE OR REPLACE FUNCTION public.sd_ipad_create_eetpoll(
  p_maker_id uuid,
  p_datum date,
  p_wat text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_now timestamptz := now();
  v_local_date date := (v_now AT TIME ZONE 'Europe/Amsterdam')::date;
  v_maker public.sd_huisgenoten%ROWTYPE;
  v_clean_wat text := NULLIF(trim(COALESCE(p_wat, '')), '');
  v_saved public.sd_eetpolls%ROWTYPE;
BEGIN
  IF p_maker_id IS NULL THEN
    RAISE EXCEPTION 'Kies eerst wie je bent.';
  END IF;

  SELECT * INTO v_maker FROM public.sd_huisgenoten WHERE id = p_maker_id AND actief = true;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Huisgenoot niet gevonden of niet actief.';
  END IF;

  IF p_datum IS NULL THEN
    RAISE EXCEPTION 'Datum is verplicht.';
  END IF;
  IF p_datum < v_local_date THEN
    RAISE EXCEPTION 'Datum mag niet in het verleden liggen.';
  END IF;
  IF v_clean_wat IS NOT NULL AND char_length(v_clean_wat) > 80 THEN
    RAISE EXCEPTION 'Omschrijving mag maximaal 80 tekens zijn.';
  END IF;

  INSERT INTO public.sd_eetpolls (datum, wat, maker_id, bron, updated_at)
  VALUES (p_datum, v_clean_wat, v_maker.id, 'ipad', v_now)
  RETURNING * INTO v_saved;

  INSERT INTO public.sd_eetpoll_antwoorden (poll_id, huisgenoot_id, status, updated_at)
  VALUES (v_saved.id, v_maker.id, 'ja', v_now)
  ON CONFLICT (poll_id, huisgenoot_id)
  DO UPDATE SET status = EXCLUDED.status, updated_at = EXCLUDED.updated_at;

  RETURN jsonb_build_object('poll', to_jsonb(v_saved), 'is_nieuw', true);
END;
$$;

REVOKE ALL ON FUNCTION public.sd_ipad_create_eetpoll(uuid, date, text) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.sd_ipad_create_eetpoll(uuid, date, text) FROM anon, authenticated;
GRANT EXECUTE ON FUNCTION public.sd_ipad_create_eetpoll(uuid, date, text) TO anon, authenticated, service_role;

-- Samen eten: antwoorden met Ja / Misschien / Nee t/m de dag zelf (D2)
CREATE OR REPLACE FUNCTION public.sd_respond_eetpoll(
  p_poll_id uuid,
  p_status text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_now timestamptz := now();
  v_local_date date := (v_now AT TIME ZONE 'Europe/Amsterdam')::date;
  v_my_id uuid := public.sd_current_huisgenoot_id();
  v_hg public.sd_huisgenoten%ROWTYPE;
  v_poll public.sd_eetpolls%ROWTYPE;
  v_clean_status text := lower(trim(COALESCE(p_status, '')));
BEGIN
  IF v_my_id IS NULL THEN
    RAISE EXCEPTION 'Log eerst in als huisgenoot.';
  END IF;

  SELECT * INTO v_hg FROM public.sd_huisgenoten WHERE id = v_my_id AND actief = true;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Alleen actieve huisgenoten kunnen reageren.';
  END IF;

  IF v_clean_status NOT IN ('ja', 'nee', 'misschien') THEN
    RAISE EXCEPTION 'Kies Ja, Nee of Misschien.';
  END IF;

  SELECT * INTO v_poll FROM public.sd_eetpolls WHERE id = p_poll_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Eetpoll niet gevonden.';
  END IF;

  IF v_poll.datum < v_local_date THEN
    RAISE EXCEPTION 'Deze eetpoll is al geweest en kan niet meer worden aangepast.';
  END IF;

  INSERT INTO public.sd_eetpoll_antwoorden (poll_id, huisgenoot_id, status, updated_at)
  VALUES (p_poll_id, v_my_id, v_clean_status, v_now)
  ON CONFLICT (poll_id, huisgenoot_id)
  DO UPDATE SET status = EXCLUDED.status, updated_at = EXCLUDED.updated_at;

  RETURN jsonb_build_object(
    'ok', true,
    'poll_id', p_poll_id,
    'huisgenoot_id', v_my_id,
    'status', v_clean_status
  );
END;
$$;

REVOKE ALL ON FUNCTION public.sd_respond_eetpoll(uuid, text) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.sd_respond_eetpoll(uuid, text) FROM anon, authenticated;
GRANT EXECUTE ON FUNCTION public.sd_respond_eetpoll(uuid, text) TO authenticated, service_role;

-- Samen eten: verwijderen door maker of admin (D6, B13)
CREATE OR REPLACE FUNCTION public.sd_delete_eetpoll(p_poll_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_my_id uuid := public.sd_current_huisgenoot_id();
  v_is_admin boolean := public.sd_is_admin();
  v_existing public.sd_eetpolls%ROWTYPE;
BEGIN
  SELECT * INTO v_existing FROM public.sd_eetpolls WHERE id = p_poll_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Eetpoll niet gevonden.';
  END IF;

  IF NOT v_is_admin AND (v_my_id IS NULL OR v_existing.maker_id <> v_my_id) THEN
    RAISE EXCEPTION 'Alleen de maker of de admin mag dit.';
  END IF;

  DELETE FROM public.sd_eetpolls WHERE id = p_poll_id;

  RETURN jsonb_build_object('ok', true, 'id', p_poll_id);
END;
$$;

REVOKE ALL ON FUNCTION public.sd_delete_eetpoll(uuid) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.sd_delete_eetpoll(uuid) FROM anon, authenticated;
GRANT EXECUTE ON FUNCTION public.sd_delete_eetpoll(uuid) TO authenticated, service_role;

-- Woonkamer reserveren: aanmaken of wijzigen (E1, E2, E5)
CREATE OR REPLACE FUNCTION public.sd_save_woonkamer_reservering(
  p_id uuid DEFAULT NULL,
  p_datum date DEFAULT NULL,
  p_start_tijd text DEFAULT NULL,
  p_eind_tijd text DEFAULT NULL,
  p_omschrijving text DEFAULT NULL,
  p_eind_volgende_dag boolean DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_now timestamptz := now();
  v_local_ts timestamp := (v_now AT TIME ZONE 'Europe/Amsterdam');
  v_local_date date := v_local_ts::date;
  v_my_id uuid := public.sd_current_huisgenoot_id();
  v_is_admin boolean := public.sd_is_admin();
  v_start text := trim(COALESCE(p_start_tijd, ''));
  v_eind text := trim(COALESCE(p_eind_tijd, ''));
  v_omschr text := trim(COALESCE(p_omschrijving, ''));
  v_start_min integer;
  v_eind_min integer;
  v_next_day boolean;
  v_duur integer;
  v_start_ts timestamp;
  v_existing public.sd_woonkamer_reserveringen%ROWTYPE;
  v_saved public.sd_woonkamer_reserveringen%ROWTYPE;
  v_hg public.sd_huisgenoten%ROWTYPE;
BEGIN
  IF p_datum IS NULL THEN
    RAISE EXCEPTION 'Datum is verplicht.';
  END IF;
  IF v_start !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$' THEN
    RAISE EXCEPTION 'Ongeldige begintijd (gebruik UU:MM).';
  END IF;
  IF v_eind !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$' THEN
    RAISE EXCEPTION 'Ongeldige eindtijd (gebruik UU:MM).';
  END IF;
  IF char_length(v_omschr) = 0 THEN
    RAISE EXCEPTION 'Omschrijving is verplicht.';
  END IF;
  IF char_length(v_omschr) > 200 THEN
    RAISE EXCEPTION 'Omschrijving mag maximaal 200 tekens zijn.';
  END IF;

  v_start_min := split_part(v_start, ':', 1)::integer * 60 + split_part(v_start, ':', 2)::integer;
  v_eind_min := split_part(v_eind, ':', 1)::integer * 60 + split_part(v_eind, ':', 2)::integer;

  IF p_eind_volgende_dag IS NOT NULL THEN
    v_next_day := p_eind_volgende_dag;
  ELSE
    v_next_day := (v_eind_min < v_start_min AND v_eind_min <= 360);
  END IF;

  IF v_start_min = v_eind_min THEN
    RAISE EXCEPTION 'Eindtijd moet na de begintijd liggen.';
  END IF;
  IF v_eind_min < v_start_min AND NOT v_next_day THEN
    RAISE EXCEPTION 'Eindtijd ligt voor de begintijd op dezelfde dag.';
  END IF;

  v_duur := CASE WHEN v_next_day THEN (1440 - v_start_min + v_eind_min) ELSE (v_eind_min - v_start_min) END;
  IF v_duur <= 0 OR v_duur > 1440 THEN
    RAISE EXCEPTION 'Een reservering duurt maximaal 24 uur.';
  END IF;

  v_start_ts := p_datum::timestamp + (v_start_min || ' minutes')::interval;
  IF v_start_ts < date_trunc('minute', v_local_ts) THEN
    RAISE EXCEPTION 'Een reservering in het verleden is niet mogelijk.';
  END IF;

  IF p_id IS NULL THEN
    IF v_my_id IS NULL THEN
      RAISE EXCEPTION 'Log eerst in als huisgenoot.';
    END IF;
    SELECT * INTO v_hg FROM public.sd_huisgenoten WHERE id = v_my_id AND actief = true;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'Huisgenoot niet gevonden of niet actief.';
    END IF;

    INSERT INTO public.sd_woonkamer_reserveringen (
      datum, start_tijd, eind_tijd, eind_volgende_dag, omschrijving, maker_id, bron, updated_at
    )
    VALUES (
      p_datum, v_start, v_eind, v_next_day, v_omschr, v_my_id, 'telefoon', v_now
    )
    RETURNING * INTO v_saved;

    RETURN jsonb_build_object('reservering', to_jsonb(v_saved), 'is_nieuw', true);
  END IF;

  SELECT * INTO v_existing FROM public.sd_woonkamer_reserveringen WHERE id = p_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Reservering niet gevonden.';
  END IF;

  IF NOT v_is_admin AND (v_my_id IS NULL OR v_existing.maker_id <> v_my_id) THEN
    RAISE EXCEPTION 'Alleen de maker of de admin mag dit.';
  END IF;

  UPDATE public.sd_woonkamer_reserveringen
  SET datum = p_datum,
      start_tijd = v_start,
      eind_tijd = v_eind,
      eind_volgende_dag = v_next_day,
      omschrijving = v_omschr,
      updated_at = v_now
  WHERE id = p_id
  RETURNING * INTO v_saved;

  RETURN jsonb_build_object('reservering', to_jsonb(v_saved), 'is_nieuw', false);
END;
$$;

REVOKE ALL ON FUNCTION public.sd_save_woonkamer_reservering(uuid, date, text, text, text, boolean) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.sd_save_woonkamer_reservering(uuid, date, text, text, text, boolean) FROM anon, authenticated;
GRANT EXECUTE ON FUNCTION public.sd_save_woonkamer_reservering(uuid, date, text, text, text, boolean) TO authenticated, service_role;

-- Huis-iPad: woonkamer reserveren via "Wie ben je?" (B14, B16)
CREATE OR REPLACE FUNCTION public.sd_ipad_create_woonkamer_reservering(
  p_maker_id uuid,
  p_datum date,
  p_start_tijd text,
  p_eind_tijd text,
  p_omschrijving text,
  p_eind_volgende_dag boolean DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_now timestamptz := now();
  v_local_ts timestamp := (v_now AT TIME ZONE 'Europe/Amsterdam');
  v_maker public.sd_huisgenoten%ROWTYPE;
  v_start text := trim(COALESCE(p_start_tijd, ''));
  v_eind text := trim(COALESCE(p_eind_tijd, ''));
  v_omschr text := trim(COALESCE(p_omschrijving, ''));
  v_start_min integer;
  v_eind_min integer;
  v_next_day boolean;
  v_duur integer;
  v_start_ts timestamp;
  v_saved public.sd_woonkamer_reserveringen%ROWTYPE;
BEGIN
  IF p_maker_id IS NULL THEN
    RAISE EXCEPTION 'Kies eerst wie je bent.';
  END IF;

  SELECT * INTO v_maker FROM public.sd_huisgenoten WHERE id = p_maker_id AND actief = true;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Huisgenoot niet gevonden of niet actief.';
  END IF;

  IF p_datum IS NULL THEN
    RAISE EXCEPTION 'Datum is verplicht.';
  END IF;
  IF v_start !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$' THEN
    RAISE EXCEPTION 'Ongeldige begintijd (gebruik UU:MM).';
  END IF;
  IF v_eind !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$' THEN
    RAISE EXCEPTION 'Ongeldige eindtijd (gebruik UU:MM).';
  END IF;
  IF char_length(v_omschr) = 0 THEN
    RAISE EXCEPTION 'Omschrijving is verplicht.';
  END IF;
  IF char_length(v_omschr) > 200 THEN
    RAISE EXCEPTION 'Omschrijving mag maximaal 200 tekens zijn.';
  END IF;

  v_start_min := split_part(v_start, ':', 1)::integer * 60 + split_part(v_start, ':', 2)::integer;
  v_eind_min := split_part(v_eind, ':', 1)::integer * 60 + split_part(v_eind, ':', 2)::integer;

  IF p_eind_volgende_dag IS NOT NULL THEN
    v_next_day := p_eind_volgende_dag;
  ELSE
    v_next_day := (v_eind_min < v_start_min AND v_eind_min <= 360);
  END IF;

  IF v_start_min = v_eind_min THEN
    RAISE EXCEPTION 'Eindtijd moet na de begintijd liggen.';
  END IF;
  IF v_eind_min < v_start_min AND NOT v_next_day THEN
    RAISE EXCEPTION 'Eindtijd ligt voor de begintijd op dezelfde dag.';
  END IF;

  v_duur := CASE WHEN v_next_day THEN (1440 - v_start_min + v_eind_min) ELSE (v_eind_min - v_start_min) END;
  IF v_duur <= 0 OR v_duur > 1440 THEN
    RAISE EXCEPTION 'Een reservering duurt maximaal 24 uur.';
  END IF;

  v_start_ts := p_datum::timestamp + (v_start_min || ' minutes')::interval;
  IF v_start_ts < date_trunc('minute', v_local_ts) THEN
    RAISE EXCEPTION 'Een reservering in het verleden is niet mogelijk.';
  END IF;

  INSERT INTO public.sd_woonkamer_reserveringen (
    datum, start_tijd, eind_tijd, eind_volgende_dag, omschrijving, maker_id, bron, updated_at
  )
  VALUES (
    p_datum, v_start, v_eind, v_next_day, v_omschr, v_maker.id, 'ipad', v_now
  )
  RETURNING * INTO v_saved;

  RETURN jsonb_build_object('reservering', to_jsonb(v_saved), 'is_nieuw', true);
END;
$$;

REVOKE ALL ON FUNCTION public.sd_ipad_create_woonkamer_reservering(uuid, date, text, text, text, boolean) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.sd_ipad_create_woonkamer_reservering(uuid, date, text, text, text, boolean) FROM anon, authenticated;
GRANT EXECUTE ON FUNCTION public.sd_ipad_create_woonkamer_reservering(uuid, date, text, text, text, boolean) TO anon, authenticated, service_role;

-- Woonkamer reservering verwijderen door maker of admin (E5, B13)
CREATE OR REPLACE FUNCTION public.sd_delete_woonkamer_reservering(p_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_my_id uuid := public.sd_current_huisgenoot_id();
  v_is_admin boolean := public.sd_is_admin();
  v_existing public.sd_woonkamer_reserveringen%ROWTYPE;
BEGIN
  SELECT * INTO v_existing FROM public.sd_woonkamer_reserveringen WHERE id = p_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Reservering niet gevonden.';
  END IF;

  IF NOT v_is_admin AND (v_my_id IS NULL OR v_existing.maker_id <> v_my_id) THEN
    RAISE EXCEPTION 'Alleen de maker of de admin mag dit.';
  END IF;

  DELETE FROM public.sd_woonkamer_reserveringen WHERE id = p_id;

  RETURN jsonb_build_object('ok', true, 'id', p_id);
END;
$$;

REVOKE ALL ON FUNCTION public.sd_delete_woonkamer_reservering(uuid) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.sd_delete_woonkamer_reservering(uuid) FROM anon, authenticated;
GRANT EXECUTE ON FUNCTION public.sd_delete_woonkamer_reservering(uuid) TO authenticated, service_role;

-- Boodschappen: toevoegen vanaf telefoon (F1, F4)
CREATE OR REPLACE FUNCTION public.sd_add_boodschap(
  p_product text,
  p_aantal smallint DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_now timestamptz := now();
  v_my_id uuid := public.sd_current_huisgenoot_id();
  v_hg public.sd_huisgenoten%ROWTYPE;
  v_clean text := trim(COALESCE(p_product, ''));
  v_saved public.sd_boodschappen%ROWTYPE;
BEGIN
  IF v_my_id IS NULL THEN
    RAISE EXCEPTION 'Log eerst in als huisgenoot.';
  END IF;

  SELECT * INTO v_hg FROM public.sd_huisgenoten WHERE id = v_my_id AND actief = true;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Huisgenoot niet gevonden of niet actief.';
  END IF;

  IF char_length(v_clean) = 0 THEN
    RAISE EXCEPTION 'Vul een product in.';
  END IF;
  IF char_length(v_clean) > 60 THEN
    RAISE EXCEPTION 'Productnaam mag maximaal 60 tekens zijn.';
  END IF;
  IF p_aantal IS NOT NULL AND (p_aantal < 1 OR p_aantal > 99) THEN
    RAISE EXCEPTION 'Aantal moet tussen 1 en 99 liggen.';
  END IF;

  INSERT INTO public.sd_boodschappen (product, aantal, toegevoegd_door_id, bron, updated_at)
  VALUES (v_clean, p_aantal, v_my_id, 'telefoon', v_now)
  RETURNING * INTO v_saved;

  RETURN to_jsonb(v_saved);
END;
$$;

REVOKE ALL ON FUNCTION public.sd_add_boodschap(text, smallint) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.sd_add_boodschap(text, smallint) FROM anon, authenticated;
GRANT EXECUTE ON FUNCTION public.sd_add_boodschap(text, smallint) TO authenticated, service_role;

-- Huis-iPad: boodschap toevoegen via "Wie ben je?" (B15, B16)
CREATE OR REPLACE FUNCTION public.sd_ipad_add_boodschap(
  p_maker_id uuid,
  p_product text,
  p_aantal smallint DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_now timestamptz := now();
  v_maker public.sd_huisgenoten%ROWTYPE;
  v_clean text := trim(COALESCE(p_product, ''));
  v_saved public.sd_boodschappen%ROWTYPE;
BEGIN
  IF p_maker_id IS NULL THEN
    RAISE EXCEPTION 'Kies eerst wie je bent.';
  END IF;

  SELECT * INTO v_maker FROM public.sd_huisgenoten WHERE id = p_maker_id AND actief = true;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Huisgenoot niet gevonden of niet actief.';
  END IF;

  IF char_length(v_clean) = 0 THEN
    RAISE EXCEPTION 'Vul een product in.';
  END IF;
  IF char_length(v_clean) > 60 THEN
    RAISE EXCEPTION 'Productnaam mag maximaal 60 tekens zijn.';
  END IF;
  IF p_aantal IS NOT NULL AND (p_aantal < 1 OR p_aantal > 99) THEN
    RAISE EXCEPTION 'Aantal moet tussen 1 en 99 liggen.';
  END IF;

  INSERT INTO public.sd_boodschappen (product, aantal, toegevoegd_door_id, bron, updated_at)
  VALUES (v_clean, p_aantal, v_maker.id, 'ipad', v_now)
  RETURNING * INTO v_saved;

  RETURN to_jsonb(v_saved);
END;
$$;

REVOKE ALL ON FUNCTION public.sd_ipad_add_boodschap(uuid, text, smallint) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.sd_ipad_add_boodschap(uuid, text, smallint) FROM anon, authenticated;
GRANT EXECUTE ON FUNCTION public.sd_ipad_add_boodschap(uuid, text, smallint) TO anon, authenticated, service_role;

-- Boodschap wijzigen door maker of admin (F3)
CREATE OR REPLACE FUNCTION public.sd_update_boodschap(
  p_id uuid,
  p_product text,
  p_aantal smallint DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_my_id uuid := public.sd_current_huisgenoot_id();
  v_is_admin boolean := public.sd_is_admin();
  v_existing public.sd_boodschappen%ROWTYPE;
  v_clean text := trim(COALESCE(p_product, ''));
  v_saved public.sd_boodschappen%ROWTYPE;
BEGIN
  SELECT * INTO v_existing FROM public.sd_boodschappen WHERE id = p_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Product niet gevonden.';
  END IF;

  IF NOT v_is_admin AND (v_my_id IS NULL OR v_existing.toegevoegd_door_id <> v_my_id) THEN
    RAISE EXCEPTION 'Alleen de maker of de admin mag dit.';
  END IF;

  IF char_length(v_clean) = 0 THEN
    RAISE EXCEPTION 'Vul een product in.';
  END IF;
  IF char_length(v_clean) > 60 THEN
    RAISE EXCEPTION 'Productnaam mag maximaal 60 tekens zijn.';
  END IF;
  IF p_aantal IS NOT NULL AND (p_aantal < 1 OR p_aantal > 99) THEN
    RAISE EXCEPTION 'Aantal moet tussen 1 en 99 liggen.';
  END IF;

  UPDATE public.sd_boodschappen
  SET product = v_clean,
      aantal = p_aantal,
      updated_at = now()
  WHERE id = p_id
  RETURNING * INTO v_saved;

  RETURN to_jsonb(v_saved);
END;
$$;

REVOKE ALL ON FUNCTION public.sd_update_boodschap(uuid, text, smallint) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.sd_update_boodschap(uuid, text, smallint) FROM anon, authenticated;
GRANT EXECUTE ON FUNCTION public.sd_update_boodschap(uuid, text, smallint) TO authenticated, service_role;

-- Boodschap afvinken of binnen 24 uur ongedaan maken (F2)
CREATE OR REPLACE FUNCTION public.sd_toggle_boodschap_gekocht(
  p_id uuid,
  p_gekocht boolean
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_now timestamptz := now();
  v_my_id uuid := public.sd_current_huisgenoot_id();
  v_is_admin boolean := public.sd_is_admin();
  v_hg public.sd_huisgenoten%ROWTYPE;
  v_existing public.sd_boodschappen%ROWTYPE;
  v_saved public.sd_boodschappen%ROWTYPE;
BEGIN
  IF NOT v_is_admin THEN
    IF v_my_id IS NULL THEN
      RAISE EXCEPTION 'Log eerst in als huisgenoot.';
    END IF;
    SELECT * INTO v_hg FROM public.sd_huisgenoten WHERE id = v_my_id AND actief = true;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'Alleen actieve huisgenoten kunnen boodschappen afvinken.';
    END IF;
  END IF;

  SELECT * INTO v_existing FROM public.sd_boodschappen WHERE id = p_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Product niet gevonden.';
  END IF;

  IF COALESCE(p_gekocht, true) THEN
    UPDATE public.sd_boodschappen
    SET gekocht_op = v_now,
        gekocht_door_id = v_my_id,
        updated_at = v_now
    WHERE id = p_id
    RETURNING * INTO v_saved;
  ELSE
    IF v_existing.gekocht_op IS NOT NULL AND v_existing.gekocht_op < (v_now - interval '24 hours') THEN
      RAISE EXCEPTION 'Afvinken kan alleen binnen 24 uur ongedaan worden gemaakt.';
    END IF;
    UPDATE public.sd_boodschappen
    SET gekocht_op = NULL,
        gekocht_door_id = NULL,
        updated_at = v_now
    WHERE id = p_id
    RETURNING * INTO v_saved;
  END IF;

  RETURN to_jsonb(v_saved);
END;
$$;

REVOKE ALL ON FUNCTION public.sd_toggle_boodschap_gekocht(uuid, boolean) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.sd_toggle_boodschap_gekocht(uuid, boolean) FROM anon, authenticated;
GRANT EXECUTE ON FUNCTION public.sd_toggle_boodschap_gekocht(uuid, boolean) TO authenticated, service_role;

-- Boodschap verwijderen door maker of admin (F3, B13)
CREATE OR REPLACE FUNCTION public.sd_delete_boodschap(p_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_my_id uuid := public.sd_current_huisgenoot_id();
  v_is_admin boolean := public.sd_is_admin();
  v_existing public.sd_boodschappen%ROWTYPE;
BEGIN
  SELECT * INTO v_existing FROM public.sd_boodschappen WHERE id = p_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Product niet gevonden.';
  END IF;

  IF NOT v_is_admin AND (v_my_id IS NULL OR v_existing.toegevoegd_door_id <> v_my_id) THEN
    RAISE EXCEPTION 'Alleen de maker of de admin mag dit.';
  END IF;

  DELETE FROM public.sd_boodschappen WHERE id = p_id;

  RETURN jsonb_build_object('ok', true, 'id', p_id);
END;
$$;

REVOKE ALL ON FUNCTION public.sd_delete_boodschap(uuid) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.sd_delete_boodschap(uuid) FROM anon, authenticated;
GRANT EXECUTE ON FUNCTION public.sd_delete_boodschap(uuid) TO authenticated, service_role;
