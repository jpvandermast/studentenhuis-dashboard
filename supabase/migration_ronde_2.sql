-- ============================================================================
-- Huize Simba — Migratie Ronde 2
-- STRIKT ADDITIEF EN IDEMPOTENT: alleen sd_-objecten, RLS aan op alle tabellen.
-- Raakt geen tabellen van de studiewebsite en verandert geen Supabase Auth-instellingen.
-- ============================================================================

-- 1. KOLOM UITVOERDAGEN OP sd_huistaken (1 = maandag ... 7 = zondag, standaard [1], vuilnis [1, 5])
-- ----------------------------------------------------------------------------

ALTER TABLE public.sd_huistaken
  ADD COLUMN IF NOT EXISTS uitvoerdagen integer[] NOT NULL DEFAULT ARRAY[1];

UPDATE public.sd_huistaken
SET uitvoerdagen = ARRAY[1, 5]
WHERE slug = 'vuilnis' AND uitvoerdagen = ARRAY[1];

-- Uitbreiden van toegestane logsoorten (idempotent)
ALTER TABLE public.sd_melding_logs
  DROP CONSTRAINT IF EXISTS sd_melding_logs_soort_check;
ALTER TABLE public.sd_melding_logs
  ADD CONSTRAINT sd_melding_logs_soort_check
  CHECK (soort IN (
    'maandag', 'dinsdag_herinnering', 'vrijdag_vuilnis',
    'afgevinkt_checker', 'ruil', 'ruil_ongedaan',
    'ruilverzoek', 'ruil_goedgekeurd', 'ruil_afgewezen', 'ruil_admin', 'test'
  ));

ALTER TABLE public.sd_maandafsluiting_logs
  DROP CONSTRAINT IF EXISTS sd_maandafsluiting_logs_actie_check;
ALTER TABLE public.sd_maandafsluiting_logs
  ADD CONSTRAINT sd_maandafsluiting_logs_actie_check
  CHECK (actie IN ('cron_close', 'manual_close', 'resend_mail', 'resync_sheet', 'resend_personal_mails'));

-- 2. NIEUWE TABELLEN (ALLEMAAL MET PREFIX sd_)
-- ----------------------------------------------------------------------------

-- 2a. Ruilverzoeken over de komende 12 weken (met goedkeuring of directe admin-ruil)
CREATE TABLE IF NOT EXISTS public.sd_ruilverzoeken (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  aanvrager_id uuid NOT NULL REFERENCES public.sd_huisgenoten(id) ON DELETE CASCADE,
  ontvanger_id uuid NOT NULL REFERENCES public.sd_huisgenoten(id) ON DELETE CASCADE,
  items jsonb NOT NULL DEFAULT '[]'::jsonb,
  status text NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'goedgekeurd', 'afgewezen', 'ingetrokken', 'vervallen')),
  is_admin_ruil boolean NOT NULL DEFAULT false,
  notitie text,
  afgehandeld_door_id uuid REFERENCES public.sd_huisgenoten(id) ON DELETE SET NULL,
  afgehandeld_op timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (aanvrager_id <> ontvanger_id)
);

-- 2b. Goedgekeurde taak-overdrachten per week (naast de basis-rekenregel en sd_taak_ruilen)
CREATE TABLE IF NOT EXISTS public.sd_taak_overdrachten (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  ruilverzoek_id uuid REFERENCES public.sd_ruilverzoeken(id) ON DELETE CASCADE,
  week_maandag date NOT NULL,
  taak_id uuid NOT NULL REFERENCES public.sd_huistaken(id) ON DELETE CASCADE,
  van_huisgenoot_id uuid NOT NULL REFERENCES public.sd_huisgenoten(id) ON DELETE CASCADE,
  naar_huisgenoot_id uuid NOT NULL REFERENCES public.sd_huisgenoten(id) ON DELETE CASCADE,
  ongedaan_op timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (van_huisgenoot_id <> naar_huisgenoot_id)
);

-- 2c. Huisactiviteiten voor de Agenda (mobiel + iPad, beheer alleen door admin)
CREATE TABLE IF NOT EXISTS public.sd_activiteiten (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  titel text NOT NULL CHECK (char_length(trim(titel)) BETWEEN 1 AND 120),
  datum date NOT NULL,
  hele_dag boolean NOT NULL DEFAULT true,
  start_tijd text CHECK (start_tijd IS NULL OR start_tijd ~ '^[0-2][0-9]:[0-5][0-9]$'),
  eind_tijd text CHECK (eind_tijd IS NULL OR eind_tijd ~ '^[0-2][0-9]:[0-5][0-9]$'),
  locatie text,
  omschrijving text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- 2d. Geheim ICS-feed token (één kant op synchroniseren voor Josse)
CREATE TABLE IF NOT EXISTS public.sd_agenda_tokens (
  huisgenoot_id uuid PRIMARY KEY REFERENCES public.sd_huisgenoten(id) ON DELETE CASCADE,
  token text NOT NULL UNIQUE,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- 2e. Logboek van persoonlijke maandoverzicht-mails per huisgenoot
CREATE TABLE IF NOT EXISTS public.sd_persoonlijke_mail_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  maand_sleutel text NOT NULL,
  huisgenoot_id uuid REFERENCES public.sd_huisgenoten(id) ON DELETE SET NULL,
  huisgenoot_naam text NOT NULL,
  email text,
  status text NOT NULL CHECK (status IN ('sent', 'failed', 'skipped')),
  fout text,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- Indexen
CREATE INDEX IF NOT EXISTS sd_ruilverzoeken_status_idx
  ON public.sd_ruilverzoeken (status, created_at DESC);

CREATE INDEX IF NOT EXISTS sd_taak_overdrachten_week_idx
  ON public.sd_taak_overdrachten (week_maandag)
  WHERE ongedaan_op IS NULL;

CREATE INDEX IF NOT EXISTS sd_activiteiten_datum_idx
  ON public.sd_activiteiten (datum ASC);

CREATE INDEX IF NOT EXISTS sd_persoonlijke_mail_logs_maand_idx
  ON public.sd_persoonlijke_mail_logs (maand_sleutel, created_at DESC);

-- 3. ROW LEVEL SECURITY (RLS) OP ALLE NIEUWE TABELLEN
-- ----------------------------------------------------------------------------

ALTER TABLE public.sd_ruilverzoeken ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sd_taak_overdrachten ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sd_activiteiten ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sd_agenda_tokens ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sd_persoonlijke_mail_logs ENABLE ROW LEVEL SECURITY;

-- sd_ruilverzoeken: eigen verzoeken of admin lezen; direct schrijven alleen admin (huisgenoten via RPC)
DROP POLICY IF EXISTS sd_ruilverzoeken_select ON public.sd_ruilverzoeken;
CREATE POLICY sd_ruilverzoeken_select ON public.sd_ruilverzoeken
  FOR SELECT TO authenticated
  USING (
    aanvrager_id = public.sd_current_huisgenoot_id()
    OR ontvanger_id = public.sd_current_huisgenoot_id()
    OR public.sd_is_admin()
  );

DROP POLICY IF EXISTS sd_ruilverzoeken_admin_write ON public.sd_ruilverzoeken;
CREATE POLICY sd_ruilverzoeken_admin_write ON public.sd_ruilverzoeken
  FOR ALL TO authenticated
  USING (public.sd_is_admin())
  WITH CHECK (public.sd_is_admin());

-- sd_taak_overdrachten: iedereen leest (voor rooster op mobiel en iPad), direct schrijven alleen admin
DROP POLICY IF EXISTS sd_taak_overdrachten_select_all ON public.sd_taak_overdrachten;
CREATE POLICY sd_taak_overdrachten_select_all ON public.sd_taak_overdrachten
  FOR SELECT TO anon, authenticated
  USING (true);

DROP POLICY IF EXISTS sd_taak_overdrachten_admin_write ON public.sd_taak_overdrachten;
CREATE POLICY sd_taak_overdrachten_admin_write ON public.sd_taak_overdrachten
  FOR ALL TO authenticated
  USING (public.sd_is_admin())
  WITH CHECK (public.sd_is_admin());

-- sd_activiteiten: iedereen leest (mobiel + iPad), alleen admin schrijft
DROP POLICY IF EXISTS sd_activiteiten_select_all ON public.sd_activiteiten;
CREATE POLICY sd_activiteiten_select_all ON public.sd_activiteiten
  FOR SELECT TO anon, authenticated
  USING (true);

DROP POLICY IF EXISTS sd_activiteiten_admin_write ON public.sd_activiteiten;
CREATE POLICY sd_activiteiten_admin_write ON public.sd_activiteiten
  FOR ALL TO authenticated
  USING (public.sd_is_admin())
  WITH CHECK (public.sd_is_admin());

-- sd_agenda_tokens: alleen eigen huisgenoot of admin
DROP POLICY IF EXISTS sd_agenda_tokens_select ON public.sd_agenda_tokens;
CREATE POLICY sd_agenda_tokens_select ON public.sd_agenda_tokens
  FOR SELECT TO authenticated
  USING (huisgenoot_id = public.sd_current_huisgenoot_id() OR public.sd_is_admin());

DROP POLICY IF EXISTS sd_agenda_tokens_admin_write ON public.sd_agenda_tokens;
CREATE POLICY sd_agenda_tokens_admin_write ON public.sd_agenda_tokens
  FOR ALL TO authenticated
  USING (public.sd_is_admin())
  WITH CHECK (public.sd_is_admin());

-- sd_persoonlijke_mail_logs: alleen admin
DROP POLICY IF EXISTS sd_persoonlijke_mail_logs_admin_all ON public.sd_persoonlijke_mail_logs;
CREATE POLICY sd_persoonlijke_mail_logs_admin_all ON public.sd_persoonlijke_mail_logs
  FOR ALL TO authenticated
  USING (public.sd_is_admin())
  WITH CHECK (public.sd_is_admin());

-- 4. RPC-FUNCTIES VOOR INLOGGEN, RUILVERZOEKEN, AGENDA & ICS-TOKEN
-- ----------------------------------------------------------------------------

-- 4a. Publieke namenlijst voor het inlogscherm (zonder e-mailadressen te lekken)
CREATE OR REPLACE FUNCTION public.sd_get_login_roster()
RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT COALESCE(jsonb_agg(
    jsonb_build_object(
      'id', h.id,
      'naam', h.naam,
      'kleur', h.kleur,
      'volgorde', h.volgorde,
      'has_account', (
        a.email IS NOT NULL
        AND trim(a.email) <> ''
        AND (
          a.user_id IS NOT NULL
          OR EXISTS (SELECT 1 FROM auth.users u WHERE lower(u.email) = lower(a.email))
        )
      )
    ) ORDER BY h.volgorde ASC, h.naam ASC
  ), '[]'::jsonb)
  FROM public.sd_huisgenoten h
  LEFT JOIN public.sd_huisgenoot_accounts a ON a.huisgenoot_id = h.id
  WHERE h.actief = true;
$$;

-- 4b. Uitgebreide sd_get_huistaken_state (inclusief overdrachten, ruilverzoeken en activiteiten)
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

  SELECT COALESCE(jsonb_agg(to_jsonb(act) ORDER BY act.datum ASC, act.start_tijd ASC NULLS FIRST), '[]'::jsonb)
  INTO v_activiteiten
  FROM public.sd_activiteiten act
  WHERE act.datum BETWEEN (v_local_date - 60) AND (v_local_date + 365);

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
    'statussen', v_statussen
  );
END;
$$;

-- 4c. Ruilverzoek aanmaken (huisgenoot = open verzoek; admin = direct vastgelegd)
CREATE OR REPLACE FUNCTION public.sd_create_ruilverzoek(
  p_ontvanger_id uuid,
  p_items jsonb,
  p_notitie text DEFAULT NULL,
  p_aanvrager_id uuid DEFAULT NULL,
  p_is_admin boolean DEFAULT false
)
RETURNS jsonb
LANGUAGE plpgsql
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
  v_max_monday date := v_current_monday + 84;
  v_is_admin boolean := public.sd_is_admin();
  v_aanvrager_id uuid;
  v_item jsonb;
  v_week date;
  v_taak_id uuid;
  v_van_id uuid;
  v_naar_id uuid;
  v_row public.sd_ruilverzoeken%ROWTYPE;
BEGIN
  IF p_is_admin THEN
    IF NOT v_is_admin THEN
      RAISE EXCEPTION 'Alleen de admin kan een directe admin-ruil uitvoeren.';
    END IF;
    v_aanvrager_id := p_aanvrager_id;
  ELSE
    v_aanvrager_id := public.sd_current_huisgenoot_id();
    IF v_aanvrager_id IS NULL THEN
      RAISE EXCEPTION 'Log eerst in als huisgenoot om een ruilverzoek te sturen.';
    END IF;
  END IF;

  IF v_aanvrager_id IS NULL OR p_ontvanger_id IS NULL OR v_aanvrager_id = p_ontvanger_id THEN
    RAISE EXCEPTION 'Kies twee verschillende huisgenoten om te ruilen.';
  END IF;

  IF p_items IS NULL OR jsonb_typeof(p_items) <> 'array' OR jsonb_array_length(p_items) = 0 THEN
    RAISE EXCEPTION 'Kies minstens één taak om weg te geven of over te nemen.';
  END IF;

  IF jsonb_array_length(p_items) > 24 THEN
    RAISE EXCEPTION 'Maximaal 24 taken per ruilverzoek.';
  END IF;

  FOR v_item IN SELECT * FROM jsonb_array_elements(p_items)
  LOOP
    v_week := (v_item->>'week_maandag')::date;
    v_taak_id := (v_item->>'taak_id')::uuid;
    v_van_id := (v_item->>'van_huisgenoot_id')::uuid;
    v_naar_id := (v_item->>'naar_huisgenoot_id')::uuid;

    IF v_week < v_current_monday OR v_week > v_max_monday THEN
      RAISE EXCEPTION 'Je kunt alleen ruilen voor weken in de komende 12 weken.';
    END IF;

    IF NOT ((v_van_id = v_aanvrager_id AND v_naar_id = p_ontvanger_id)
         OR (v_van_id = p_ontvanger_id AND v_naar_id = v_aanvrager_id)) THEN
      RAISE EXCEPTION 'Ongeldige ruilrichting in verzoek.';
    END IF;

    IF NOT EXISTS (SELECT 1 FROM public.sd_huistaken WHERE id = v_taak_id AND is_vrij = false) THEN
      RAISE EXCEPTION 'VRIJ kan niet als losse taak worden geruild.';
    END IF;
  END LOOP;

  INSERT INTO public.sd_ruilverzoeken (
    aanvrager_id,
    ontvanger_id,
    items,
    status,
    is_admin_ruil,
    notitie,
    afgehandeld_op
  )
  VALUES (
    v_aanvrager_id,
    p_ontvanger_id,
    p_items,
    CASE WHEN p_is_admin THEN 'goedgekeurd' ELSE 'open' END,
    p_is_admin,
    NULLIF(trim(COALESCE(p_notitie, '')), ''),
    CASE WHEN p_is_admin THEN v_now ELSE NULL END
  )
  RETURNING * INTO v_row;

  IF p_is_admin THEN
    FOR v_item IN SELECT * FROM jsonb_array_elements(p_items)
    LOOP
      INSERT INTO public.sd_taak_overdrachten (
        ruilverzoek_id, week_maandag, taak_id, van_huisgenoot_id, naar_huisgenoot_id
      )
      VALUES (
        v_row.id,
        (v_item->>'week_maandag')::date,
        (v_item->>'taak_id')::uuid,
        (v_item->>'van_huisgenoot_id')::uuid,
        (v_item->>'naar_huisgenoot_id')::uuid
      );
    END LOOP;
  END IF;

  RETURN to_jsonb(v_row);
END;
$$;

-- 4d. Ruilverzoek beantwoorden (goedkeuren, afwijzen, intrekken; met verval-check)
CREATE OR REPLACE FUNCTION public.sd_respond_ruilverzoek(
  p_verzoek_id uuid,
  p_actie text
)
RETURNS jsonb
LANGUAGE plpgsql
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
  v_mijn_id uuid := public.sd_current_huisgenoot_id();
  v_is_admin boolean := public.sd_is_admin();
  v_row public.sd_ruilverzoeken%ROWTYPE;
  v_item jsonb;
  v_week date;
  v_taak_id uuid;
  v_has_expired boolean := false;
  v_has_conflict boolean := false;
BEGIN
  IF p_actie NOT IN ('goedkeuren', 'afwijzen', 'intrekken') THEN
    RAISE EXCEPTION 'Ongeldige actie.';
  END IF;

  SELECT * INTO v_row
  FROM public.sd_ruilverzoeken
  WHERE id = p_verzoek_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Ruilverzoek niet gevonden.';
  END IF;

  IF v_row.status <> 'open' THEN
    RAISE EXCEPTION 'Dit ruilverzoek is al afgehandeld (%).', v_row.status;
  END IF;

  IF p_actie = 'intrekken' THEN
    IF NOT v_is_admin AND (v_mijn_id IS NULL OR v_mijn_id <> v_row.aanvrager_id) THEN
      RAISE EXCEPTION 'Alleen de aanvrager kan dit verzoek intrekken.';
    END IF;
    UPDATE public.sd_ruilverzoeken
    SET status = 'ingetrokken', afgehandeld_door_id = v_mijn_id, afgehandeld_op = v_now
    WHERE id = v_row.id
    RETURNING * INTO v_row;
    RETURN to_jsonb(v_row);
  END IF;

  -- Goedkeuren of afwijzen: alleen ontvanger of admin
  IF NOT v_is_admin AND (v_mijn_id IS NULL OR v_mijn_id <> v_row.ontvanger_id) THEN
    RAISE EXCEPTION 'Alleen de ontvanger kan dit ruilverzoek goedkeuren of afwijzen.';
  END IF;

  IF p_actie = 'afwijzen' THEN
    UPDATE public.sd_ruilverzoeken
    SET status = 'afgewezen', afgehandeld_door_id = v_mijn_id, afgehandeld_op = v_now
    WHERE id = v_row.id
    RETURNING * INTO v_row;
    RETURN to_jsonb(v_row);
  END IF;

  -- Goedkeuren: controleer of een week voorbij is of het rooster intussen veranderd is
  FOR v_item IN SELECT * FROM jsonb_array_elements(v_row.items)
  LOOP
    v_week := (v_item->>'week_maandag')::date;
    v_taak_id := (v_item->>'taak_id')::uuid;

    IF v_week < v_current_monday THEN
      v_has_expired := true;
      EXIT;
    END IF;

    IF EXISTS (
      SELECT 1 FROM public.sd_taak_overdrachten o
      WHERE o.ongedaan_op IS NULL
        AND o.week_maandag = v_week
        AND o.taak_id = v_taak_id
        AND o.created_at > v_row.created_at
    ) OR EXISTS (
      SELECT 1 FROM public.sd_taak_ruilen r
      WHERE r.ongedaan_op IS NULL
        AND r.week_maandag = v_week
        AND r.created_at > v_row.created_at
    ) THEN
      v_has_conflict := true;
      EXIT;
    END IF;
  END LOOP;

  IF v_has_expired OR v_has_conflict THEN
    UPDATE public.sd_ruilverzoeken
    SET status = 'vervallen', afgehandeld_door_id = v_mijn_id, afgehandeld_op = v_now
    WHERE id = v_row.id
    RETURNING * INTO v_row;
    RETURN to_jsonb(v_row);
  END IF;

  UPDATE public.sd_ruilverzoeken
  SET status = 'goedgekeurd', afgehandeld_door_id = v_mijn_id, afgehandeld_op = v_now
  WHERE id = v_row.id
  RETURNING * INTO v_row;

  FOR v_item IN SELECT * FROM jsonb_array_elements(v_row.items)
  LOOP
    INSERT INTO public.sd_taak_overdrachten (
      ruilverzoek_id, week_maandag, taak_id, van_huisgenoot_id, naar_huisgenoot_id
    )
    VALUES (
      v_row.id,
      (v_item->>'week_maandag')::date,
      (v_item->>'taak_id')::uuid,
      (v_item->>'van_huisgenoot_id')::uuid,
      (v_item->>'naar_huisgenoot_id')::uuid
    );
  END LOOP;

  RETURN to_jsonb(v_row);
END;
$$;

-- 4e. Geheim ICS-agenda token ophalen of vernieuwen (alleen voor Josse: josse.mast@gmail.com)
CREATE OR REPLACE FUNCTION public.sd_get_or_create_agenda_token(p_regenerate boolean DEFAULT false)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_mijn_id uuid := public.sd_current_huisgenoot_id();
  v_email text;
  v_token text;
BEGIN
  IF v_mijn_id IS NULL THEN
    RAISE EXCEPTION 'Niet ingelogd als huisgenoot.';
  END IF;

  SELECT lower(email) INTO v_email
  FROM public.sd_huisgenoot_accounts
  WHERE huisgenoot_id = v_mijn_id;

  IF v_email IS NULL OR v_email <> 'josse.mast@gmail.com' THEN
    RAISE EXCEPTION 'Agenda-koppeling is alleen beschikbaar voor Josse.';
  END IF;

  IF NOT p_regenerate THEN
    SELECT token INTO v_token
    FROM public.sd_agenda_tokens
    WHERE huisgenoot_id = v_mijn_id;
  END IF;

  IF v_token IS NULL THEN
    v_token := encode(gen_random_bytes(20), 'hex');
    INSERT INTO public.sd_agenda_tokens (huisgenoot_id, token, updated_at)
    VALUES (v_mijn_id, v_token, now())
    ON CONFLICT (huisgenoot_id)
    DO UPDATE SET token = EXCLUDED.token, updated_at = now();
  END IF;

  RETURN jsonb_build_object('token', v_token);
END;
$$;

-- Grants op nieuwe/bijgewerkte RPC-functies
REVOKE ALL ON FUNCTION public.sd_get_login_roster() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.sd_get_login_roster() TO anon, authenticated, service_role;

REVOKE ALL ON FUNCTION public.sd_get_huistaken_state(date) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.sd_get_huistaken_state(date) TO anon, authenticated, service_role;

REVOKE ALL ON FUNCTION public.sd_create_ruilverzoek(uuid, jsonb, text, uuid, boolean) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.sd_create_ruilverzoek(uuid, jsonb, text, uuid, boolean) TO authenticated, service_role;

REVOKE ALL ON FUNCTION public.sd_respond_ruilverzoek(uuid, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.sd_respond_ruilverzoek(uuid, text) TO authenticated, service_role;

REVOKE ALL ON FUNCTION public.sd_get_or_create_agenda_token(boolean) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.sd_get_or_create_agenda_token(boolean) TO authenticated, service_role;

-- 5. ADMIN-OVERDRACHT: huizesimba1@gmail.com = ENIGE ADMIN, josse.mast@gmail.com = HUISGENOOT JOSSE
-- ----------------------------------------------------------------------------

-- Koppel josse.mast@gmail.com aan huisgenoot Josse (ook al bestaat user_id al in auth.users)
DO $$
DECLARE
  v_josse_hg uuid;
  v_josse_uid uuid;
BEGIN
  SELECT id INTO v_josse_hg FROM public.sd_huisgenoten WHERE lower(naam) = 'josse' LIMIT 1;
  SELECT id INTO v_josse_uid FROM auth.users WHERE lower(email) = 'josse.mast@gmail.com' LIMIT 1;

  IF v_josse_hg IS NOT NULL THEN
    INSERT INTO public.sd_huisgenoot_accounts (huisgenoot_id, email, user_id, updated_at)
    VALUES (v_josse_hg, 'josse.mast@gmail.com', v_josse_uid, now())
    ON CONFLICT (huisgenoot_id)
    DO UPDATE SET
      email = 'josse.mast@gmail.com',
      user_id = COALESCE(EXCLUDED.user_id, public.sd_huisgenoot_accounts.user_id),
      updated_at = now();
  END IF;
END $$;

-- Zet huizesimba1@gmail.com in sd_admins (als het Auth-account al bestaat)
INSERT INTO public.sd_admins (user_id, email)
SELECT u.id, lower(u.email)
FROM auth.users u
WHERE lower(u.email) = 'huizesimba1@gmail.com'
ON CONFLICT (user_id) DO NOTHING;

-- Haal persoonlijk adres josse.mast@gmail.com uit sd_admins
DELETE FROM public.sd_admins
WHERE lower(email) = 'josse.mast@gmail.com';

-- 6. REALTIME VOOR NIEUWE TABELLEN
-- ----------------------------------------------------------------------------

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime') THEN
    IF NOT EXISTS (
      SELECT 1 FROM pg_publication_tables
      WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'sd_activiteiten'
    ) THEN
      ALTER PUBLICATION supabase_realtime ADD TABLE public.sd_activiteiten;
    END IF;
    IF NOT EXISTS (
      SELECT 1 FROM pg_publication_tables
      WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'sd_ruilverzoeken'
    ) THEN
      ALTER PUBLICATION supabase_realtime ADD TABLE public.sd_ruilverzoeken;
    END IF;
    IF NOT EXISTS (
      SELECT 1 FROM pg_publication_tables
      WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'sd_taak_overdrachten'
    ) THEN
      ALTER PUBLICATION supabase_realtime ADD TABLE public.sd_taak_overdrachten;
    END IF;
  END IF;
END $$;
