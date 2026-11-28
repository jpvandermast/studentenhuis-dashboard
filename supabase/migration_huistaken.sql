-- ============================================================================
-- Huize Simba — Migratie: Huistaken, schoonmaakrooster, ruilen, checker & push
-- STRIKT ADDITIEF: alleen nieuwe sd_-tabellen en sd_-functies, RLS aan.
-- Raakt geen bestaande tabellen van het dashboard of de gedeelde studiewebsite.
-- ============================================================================

-- 1. NIEUWE TABELLEN
-- ----------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.sd_huisgenoot_accounts (
  huisgenoot_id uuid PRIMARY KEY REFERENCES public.sd_huisgenoten(id) ON DELETE CASCADE,
  email text UNIQUE,
  user_id uuid UNIQUE REFERENCES auth.users(id) ON DELETE SET NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.sd_huistaken (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slug text NOT NULL UNIQUE,
  naam text NOT NULL CHECK (char_length(trim(naam)) BETWEEN 1 AND 80),
  is_vrij boolean NOT NULL DEFAULT false,
  is_checker boolean NOT NULL DEFAULT false,
  is_vuilnis boolean NOT NULL DEFAULT false,
  beschrijving jsonb NOT NULL DEFAULT '[]'::jsonb,
  volgorde integer NOT NULL DEFAULT 0,
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.sd_rooster_config (
  id integer PRIMARY KEY CHECK (id = 1),
  start_maandag date NOT NULL DEFAULT '2026-11-16',
  huisgenoot_volgorde uuid[] NOT NULL DEFAULT '{}'::uuid[],
  maandag_uur text NOT NULL DEFAULT '09:00' CHECK (maandag_uur ~ '^[0-2][0-9]:[0-5][0-9]$'),
  dinsdag_uur text NOT NULL DEFAULT '12:00' CHECK (dinsdag_uur ~ '^[0-2][0-9]:[0-5][0-9]$'),
  vrijdag_uur text NOT NULL DEFAULT '09:00' CHECK (vrijdag_uur ~ '^[0-2][0-9]:[0-5][0-9]$'),
  meldingen_gepauzeerd boolean NOT NULL DEFAULT false,
  pauze_tot date,
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.sd_vaste_ruilen (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  huisgenoot_a_id uuid NOT NULL REFERENCES public.sd_huisgenoten(id) ON DELETE CASCADE,
  huisgenoot_b_id uuid NOT NULL REFERENCES public.sd_huisgenoten(id) ON DELETE CASCADE,
  vanaf_week date NOT NULL DEFAULT '2026-11-23',
  actief boolean NOT NULL DEFAULT true,
  notitie text,
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (huisgenoot_a_id <> huisgenoot_b_id)
);

CREATE TABLE IF NOT EXISTS public.sd_taak_ruilen (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  week_maandag date NOT NULL,
  huisgenoot_a_id uuid NOT NULL REFERENCES public.sd_huisgenoten(id) ON DELETE CASCADE,
  huisgenoot_b_id uuid NOT NULL REFERENCES public.sd_huisgenoten(id) ON DELETE CASCADE,
  aangemaakt_door_huisgenoot_id uuid REFERENCES public.sd_huisgenoten(id) ON DELETE SET NULL,
  ongedaan_op timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (huisgenoot_a_id <> huisgenoot_b_id)
);

CREATE TABLE IF NOT EXISTS public.sd_taak_statussen (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  week_maandag date NOT NULL,
  huisgenoot_id uuid NOT NULL REFERENCES public.sd_huisgenoten(id) ON DELETE CASCADE,
  status text NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'gedaan', 'vrijgesteld', 'gedaan_door_ander')),
  gedaan_door_huisgenoot_id uuid REFERENCES public.sd_huisgenoten(id) ON DELETE SET NULL,
  bron text NOT NULL DEFAULT 'telefoon' CHECK (bron IN ('telefoon', 'tablet', 'checker', 'admin')),
  notitie text,
  afgevinkt_op timestamptz,
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (week_maandag, huisgenoot_id)
);

CREATE TABLE IF NOT EXISTS public.sd_push_abonnementen (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  huisgenoot_id uuid NOT NULL REFERENCES public.sd_huisgenoten(id) ON DELETE CASCADE,
  endpoint text NOT NULL UNIQUE,
  p256dh text NOT NULL,
  auth text NOT NULL,
  user_agent text,
  created_at timestamptz NOT NULL DEFAULT now(),
  laatst_gezien_op timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.sd_melding_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  dedup_key text UNIQUE,
  soort text NOT NULL CHECK (soort IN ('maandag', 'dinsdag_herinnering', 'vrijdag_vuilnis', 'afgevinkt_checker', 'ruil', 'ruil_ongedaan', 'test')),
  week_maandag date,
  huisgenoot_id uuid REFERENCES public.sd_huisgenoten(id) ON DELETE SET NULL,
  titel text NOT NULL,
  bericht text NOT NULL,
  status text NOT NULL CHECK (status IN ('sent', 'skipped', 'failed', 'no_subscription')),
  fout text,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- 2. INDEXEN
-- ----------------------------------------------------------------------------

CREATE INDEX IF NOT EXISTS sd_taak_ruilen_week_idx
  ON public.sd_taak_ruilen (week_maandag)
  WHERE ongedaan_op IS NULL;

CREATE INDEX IF NOT EXISTS sd_taak_statussen_week_idx
  ON public.sd_taak_statussen (week_maandag, huisgenoot_id);

CREATE INDEX IF NOT EXISTS sd_push_abonnementen_hg_idx
  ON public.sd_push_abonnementen (huisgenoot_id);

CREATE INDEX IF NOT EXISTS sd_melding_logs_created_idx
  ON public.sd_melding_logs (created_at DESC);

-- 3. HULPFUNCTIES VOOR HUISGENOOT-AUTH (NOOIT "IEDEREEN DIE IS INGELOGD")
-- ----------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.sd_current_huisgenoot_id()
RETURNS uuid
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT a.huisgenoot_id
  FROM public.sd_huisgenoot_accounts a
  WHERE a.user_id = auth.uid()
  LIMIT 1;
$$;

CREATE OR REPLACE FUNCTION public.sd_link_my_account()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_email text;
  v_acc public.sd_huisgenoot_accounts%ROWTYPE;
  v_naam text;
BEGIN
  IF v_uid IS NULL THEN
    RETURN jsonb_build_object('linked', false, 'huisgenoot_id', null);
  END IF;

  SELECT lower(u.email) INTO v_email
  FROM auth.users u
  WHERE u.id = v_uid;

  SELECT * INTO v_acc
  FROM public.sd_huisgenoot_accounts
  WHERE user_id = v_uid;

  IF NOT FOUND AND v_email IS NOT NULL THEN
    UPDATE public.sd_huisgenoot_accounts
    SET user_id = v_uid, updated_at = now()
    WHERE lower(email) = v_email
      AND (user_id IS NULL OR user_id = v_uid)
    RETURNING * INTO v_acc;
  END IF;

  IF v_acc.huisgenoot_id IS NULL THEN
    RETURN jsonb_build_object('linked', false, 'huisgenoot_id', null, 'email', v_email);
  END IF;

  SELECT naam INTO v_naam FROM public.sd_huisgenoten WHERE id = v_acc.huisgenoot_id;

  RETURN jsonb_build_object(
    'linked', true,
    'huisgenoot_id', v_acc.huisgenoot_id,
    'huisgenoot_naam', v_naam,
    'email', v_acc.email
  );
END;
$$;

-- 4. ROW LEVEL SECURITY (RLS) OP ALLE NIEUWE sd_-TABELLEN
-- ----------------------------------------------------------------------------

ALTER TABLE public.sd_huisgenoot_accounts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sd_huistaken ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sd_rooster_config ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sd_vaste_ruilen ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sd_taak_ruilen ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sd_taak_statussen ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sd_push_abonnementen ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sd_melding_logs ENABLE ROW LEVEL SECURITY;

-- sd_huisgenoot_accounts: eigen rij of admin lezen; alleen admin schrijft
DROP POLICY IF EXISTS sd_huisgenoot_accounts_select ON public.sd_huisgenoot_accounts;
CREATE POLICY sd_huisgenoot_accounts_select ON public.sd_huisgenoot_accounts
  FOR SELECT TO authenticated
  USING (user_id = auth.uid() OR public.sd_is_admin());

DROP POLICY IF EXISTS sd_huisgenoot_accounts_admin_write ON public.sd_huisgenoot_accounts;
CREATE POLICY sd_huisgenoot_accounts_admin_write ON public.sd_huisgenoot_accounts
  FOR ALL TO authenticated
  USING (public.sd_is_admin())
  WITH CHECK (public.sd_is_admin());

-- sd_huistaken: iedereen leest, alleen admin schrijft
DROP POLICY IF EXISTS sd_huistaken_select_all ON public.sd_huistaken;
CREATE POLICY sd_huistaken_select_all ON public.sd_huistaken
  FOR SELECT TO anon, authenticated
  USING (true);

DROP POLICY IF EXISTS sd_huistaken_admin_write ON public.sd_huistaken;
CREATE POLICY sd_huistaken_admin_write ON public.sd_huistaken
  FOR ALL TO authenticated
  USING (public.sd_is_admin())
  WITH CHECK (public.sd_is_admin());

-- sd_rooster_config: iedereen leest, alleen admin schrijft
DROP POLICY IF EXISTS sd_rooster_config_select_all ON public.sd_rooster_config;
CREATE POLICY sd_rooster_config_select_all ON public.sd_rooster_config
  FOR SELECT TO anon, authenticated
  USING (true);

DROP POLICY IF EXISTS sd_rooster_config_admin_write ON public.sd_rooster_config;
CREATE POLICY sd_rooster_config_admin_write ON public.sd_rooster_config
  FOR ALL TO authenticated
  USING (public.sd_is_admin())
  WITH CHECK (public.sd_is_admin());

-- sd_vaste_ruilen: iedereen leest, alleen admin schrijft
DROP POLICY IF EXISTS sd_vaste_ruilen_select_all ON public.sd_vaste_ruilen;
CREATE POLICY sd_vaste_ruilen_select_all ON public.sd_vaste_ruilen
  FOR SELECT TO anon, authenticated
  USING (true);

DROP POLICY IF EXISTS sd_vaste_ruilen_admin_write ON public.sd_vaste_ruilen;
CREATE POLICY sd_vaste_ruilen_admin_write ON public.sd_vaste_ruilen
  FOR ALL TO authenticated
  USING (public.sd_is_admin())
  WITH CHECK (public.sd_is_admin());

-- sd_taak_ruilen: iedereen leest, direct schrijven alleen admin (publiek via RPC)
DROP POLICY IF EXISTS sd_taak_ruilen_select_all ON public.sd_taak_ruilen;
CREATE POLICY sd_taak_ruilen_select_all ON public.sd_taak_ruilen
  FOR SELECT TO anon, authenticated
  USING (true);

DROP POLICY IF EXISTS sd_taak_ruilen_admin_write ON public.sd_taak_ruilen;
CREATE POLICY sd_taak_ruilen_admin_write ON public.sd_taak_ruilen
  FOR ALL TO authenticated
  USING (public.sd_is_admin())
  WITH CHECK (public.sd_is_admin());

-- sd_taak_statussen: iedereen leest, direct schrijven alleen admin (publiek via RPC)
DROP POLICY IF EXISTS sd_taak_statussen_select_all ON public.sd_taak_statussen;
CREATE POLICY sd_taak_statussen_select_all ON public.sd_taak_statussen
  FOR SELECT TO anon, authenticated
  USING (true);

DROP POLICY IF EXISTS sd_taak_statussen_admin_write ON public.sd_taak_statussen;
CREATE POLICY sd_taak_statussen_admin_write ON public.sd_taak_statussen
  FOR ALL TO authenticated
  USING (public.sd_is_admin())
  WITH CHECK (public.sd_is_admin());

-- sd_push_abonnementen: alleen eigen huisgenoot of admin
DROP POLICY IF EXISTS sd_push_abonnementen_select ON public.sd_push_abonnementen;
CREATE POLICY sd_push_abonnementen_select ON public.sd_push_abonnementen
  FOR SELECT TO authenticated
  USING (huisgenoot_id = public.sd_current_huisgenoot_id() OR public.sd_is_admin());

DROP POLICY IF EXISTS sd_push_abonnementen_admin_write ON public.sd_push_abonnementen;
CREATE POLICY sd_push_abonnementen_admin_write ON public.sd_push_abonnementen
  FOR ALL TO authenticated
  USING (public.sd_is_admin())
  WITH CHECK (public.sd_is_admin());

-- sd_melding_logs: alleen admin
DROP POLICY IF EXISTS sd_melding_logs_admin_all ON public.sd_melding_logs;
CREATE POLICY sd_melding_logs_admin_all ON public.sd_melding_logs
  FOR ALL TO authenticated
  USING (public.sd_is_admin())
  WITH CHECK (public.sd_is_admin());

-- 5. RPC-FUNCTIES VOOR HUISTAKEN, RUILEN, CHECKER, TABLET & PUSH
-- ----------------------------------------------------------------------------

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
  v_dow integer := extract(dow FROM v_local_date)::integer; -- 0=zo, 6=za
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
  v_statussen jsonb;
  v_huisgenoten jsonb;
  v_mijn_id uuid := public.sd_current_huisgenoot_id();
BEGIN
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
    AND r.week_maandag BETWEEN (v_target_monday - 84) AND (v_target_monday + 140);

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
    'is_admin', public.sd_is_admin(),
    'config', v_config,
    'taken', v_taken,
    'huisgenoten', v_huisgenoten,
    'vaste_ruilen', v_vaste_ruilen,
    'week_ruilen', v_week_ruilen,
    'statussen', v_statussen
  );
END;
$$;

-- Afvinken door huisgenoot (telefoon of tablet)
CREATE OR REPLACE FUNCTION public.sd_toggle_taak_status(
  p_week_maandag date,
  p_huisgenoot_id uuid,
  p_gedaan boolean,
  p_bron text DEFAULT 'telefoon'
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_now timestamptz := now();
  v_local_date date := (v_now AT TIME ZONE 'Europe/Amsterdam')::date;
  v_bron text := CASE WHEN p_bron IN ('telefoon', 'tablet', 'checker', 'admin') THEN p_bron ELSE 'telefoon' END;
  v_status text := CASE WHEN p_gedaan THEN 'gedaan' ELSE 'open' END;
  v_row public.sd_taak_statussen%ROWTYPE;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.sd_huisgenoten WHERE id = p_huisgenoot_id AND actief = true) THEN
    RAISE EXCEPTION 'Huisgenoot niet gevonden.';
  END IF;

  -- Afvinken mag pas vanaf zondag (1 dag voor de maandag), behalve voor admin
  IF p_gedaan AND NOT public.sd_is_admin() AND v_local_date < (p_week_maandag - 1) THEN
    RAISE EXCEPTION 'Afvinken kan vanaf zondag van deze taakweek.';
  END IF;

  INSERT INTO public.sd_taak_statussen (
    week_maandag, huisgenoot_id, status, gedaan_door_huisgenoot_id, bron, afgevinkt_op, updated_at
  )
  VALUES (
    p_week_maandag, p_huisgenoot_id, v_status, NULL, v_bron,
    CASE WHEN p_gedaan THEN v_now ELSE NULL END, v_now
  )
  ON CONFLICT (week_maandag, huisgenoot_id)
  DO UPDATE SET
    status = EXCLUDED.status,
    gedaan_door_huisgenoot_id = NULL,
    bron = EXCLUDED.bron,
    afgevinkt_op = EXCLUDED.afgevinkt_op,
    updated_at = v_now
  RETURNING * INTO v_row;

  RETURN to_jsonb(v_row);
END;
$$;

-- Ruilen voor één week (verandert weken erna niet)
CREATE OR REPLACE FUNCTION public.sd_create_ruil(
  p_week_maandag date,
  p_huisgenoot_a_id uuid,
  p_huisgenoot_b_id uuid,
  p_door_id uuid DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_row public.sd_taak_ruilen%ROWTYPE;
BEGIN
  IF p_huisgenoot_a_id = p_huisgenoot_b_id THEN
    RAISE EXCEPTION 'Kies twee verschillende huisgenoten om te ruilen.';
  END IF;

  IF NOT EXISTS (SELECT 1 FROM public.sd_huisgenoten WHERE id = p_huisgenoot_a_id AND actief = true)
     OR NOT EXISTS (SELECT 1 FROM public.sd_huisgenoten WHERE id = p_huisgenoot_b_id AND actief = true) THEN
    RAISE EXCEPTION 'Een van de huisgenoten is niet gevonden.';
  END IF;

  INSERT INTO public.sd_taak_ruilen (
    week_maandag, huisgenoot_a_id, huisgenoot_b_id, aangemaakt_door_huisgenoot_id
  )
  VALUES (
    p_week_maandag, p_huisgenoot_a_id, p_huisgenoot_b_id, COALESCE(public.sd_current_huisgenoot_id(), p_door_id)
  )
  RETURNING * INTO v_row;

  RETURN to_jsonb(v_row);
END;
$$;

-- Ruil ongedaan maken
CREATE OR REPLACE FUNCTION public.sd_undo_ruil(p_ruil_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_row public.sd_taak_ruilen%ROWTYPE;
BEGIN
  UPDATE public.sd_taak_ruilen
  SET ongedaan_op = now()
  WHERE id = p_ruil_id
    AND ongedaan_op IS NULL
  RETURNING * INTO v_row;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Ruil niet gevonden of al ongedaan gemaakt.';
  END IF;

  RETURN to_jsonb(v_row);
END;
$$;

-- Checker (of admin) past status aan: open, gedaan, vrijgesteld, gedaan_door_ander
CREATE OR REPLACE FUNCTION public.sd_checker_update_status(
  p_week_maandag date,
  p_huisgenoot_id uuid,
  p_status text,
  p_gedaan_door_id uuid DEFAULT NULL,
  p_notitie text DEFAULT NULL,
  p_bron text DEFAULT 'checker'
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_now timestamptz := now();
  v_bron text := CASE WHEN public.sd_is_admin() AND p_bron = 'admin' THEN 'admin' ELSE 'checker' END;
  v_row public.sd_taak_statussen%ROWTYPE;
BEGIN
  IF p_status NOT IN ('open', 'gedaan', 'vrijgesteld', 'gedaan_door_ander') THEN
    RAISE EXCEPTION 'Ongeldige status.';
  END IF;

  IF p_status = 'gedaan_door_ander' AND p_gedaan_door_id IS NULL THEN
    RAISE EXCEPTION 'Kies welke huisgenoot de taak heeft gedaan.';
  END IF;

  INSERT INTO public.sd_taak_statussen (
    week_maandag, huisgenoot_id, status, gedaan_door_huisgenoot_id, bron, notitie, afgevinkt_op, updated_at
  )
  VALUES (
    p_week_maandag,
    p_huisgenoot_id,
    p_status,
    CASE WHEN p_status = 'gedaan_door_ander' THEN p_gedaan_door_id ELSE NULL END,
    v_bron,
    NULLIF(trim(COALESCE(p_notitie, '')), ''),
    CASE WHEN p_status IN ('gedaan', 'gedaan_door_ander') THEN v_now ELSE NULL END,
    v_now
  )
  ON CONFLICT (week_maandag, huisgenoot_id)
  DO UPDATE SET
    status = EXCLUDED.status,
    gedaan_door_huisgenoot_id = EXCLUDED.gedaan_door_huisgenoot_id,
    bron = EXCLUDED.bron,
    notitie = EXCLUDED.notitie,
    afgevinkt_op = EXCLUDED.afgevinkt_op,
    updated_at = v_now
  RETURNING * INTO v_row;

  RETURN to_jsonb(v_row);
END;
$$;

-- Webpush-abonnement opslaan / verwijderen
CREATE OR REPLACE FUNCTION public.sd_save_push_subscription(
  p_huisgenoot_id uuid,
  p_endpoint text,
  p_p256dh text,
  p_auth text,
  p_user_agent text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_effective_hg uuid := COALESCE(public.sd_current_huisgenoot_id(), p_huisgenoot_id);
  v_row public.sd_push_abonnementen%ROWTYPE;
BEGIN
  IF v_effective_hg IS NULL THEN
    RAISE EXCEPTION 'Kies eerst wie je bent of log in.';
  END IF;

  IF NOT EXISTS (SELECT 1 FROM public.sd_huisgenoten WHERE id = v_effective_hg AND actief = true) THEN
    RAISE EXCEPTION 'Huisgenoot niet gevonden.';
  END IF;

  INSERT INTO public.sd_push_abonnementen (
    huisgenoot_id, endpoint, p256dh, auth, user_agent, laatst_gezien_op
  )
  VALUES (
    v_effective_hg, p_endpoint, p_p256dh, p_auth, left(COALESCE(p_user_agent, ''), 240), now()
  )
  ON CONFLICT (endpoint)
  DO UPDATE SET
    huisgenoot_id = EXCLUDED.huisgenoot_id,
    p256dh = EXCLUDED.p256dh,
    auth = EXCLUDED.auth,
    user_agent = EXCLUDED.user_agent,
    laatst_gezien_op = now()
  RETURNING * INTO v_row;

  RETURN jsonb_build_object('id', v_row.id, 'huisgenoot_id', v_row.huisgenoot_id);
END;
$$;

CREATE OR REPLACE FUNCTION public.sd_delete_push_subscription(p_endpoint text)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  DELETE FROM public.sd_push_abonnementen WHERE endpoint = p_endpoint;
  RETURN true;
END;
$$;

-- 6. ADMIN-RPC'S VOOR ACCOUNTS, ROOSTER, TAKEN & MELDINGEN
-- ----------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.sd_admin_get_accounts_status()
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT public.sd_is_admin() THEN
    RAISE EXCEPTION 'Geen admin-rechten.';
  END IF;

  RETURN COALESCE((
    SELECT jsonb_agg(
      jsonb_build_object(
        'huisgenoot_id', h.id,
        'naam', h.naam,
        'kleur', h.kleur,
        'volgorde', h.volgorde,
        'actief', h.actief,
        'email', a.email,
        'user_id', a.user_id,
        'has_auth_user', EXISTS (
          SELECT 1 FROM auth.users u
          WHERE u.id = a.user_id OR (a.email IS NOT NULL AND lower(u.email) = lower(a.email))
        ),
        'push_count', (
          SELECT count(*)::integer FROM public.sd_push_abonnementen p WHERE p.huisgenoot_id = h.id
        )
      ) ORDER BY h.volgorde ASC, h.naam ASC
    )
    FROM public.sd_huisgenoten h
    LEFT JOIN public.sd_huisgenoot_accounts a ON a.huisgenoot_id = h.id
  ), '[]'::jsonb);
END;
$$;

CREATE OR REPLACE FUNCTION public.sd_admin_set_huisgenoot_email(
  p_huisgenoot_id uuid,
  p_email text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_clean text := NULLIF(lower(trim(COALESCE(p_email, ''))), '');
  v_matched_uid uuid;
BEGIN
  IF NOT public.sd_is_admin() THEN
    RAISE EXCEPTION 'Geen admin-rechten.';
  END IF;

  IF v_clean IS NOT NULL THEN
    SELECT id INTO v_matched_uid FROM auth.users WHERE lower(email) = v_clean LIMIT 1;
  END IF;

  INSERT INTO public.sd_huisgenoot_accounts (huisgenoot_id, email, user_id, updated_at)
  VALUES (p_huisgenoot_id, v_clean, v_matched_uid, now())
  ON CONFLICT (huisgenoot_id)
  DO UPDATE SET
    email = EXCLUDED.email,
    user_id = EXCLUDED.user_id,
    updated_at = now();

  RETURN jsonb_build_object('ok', true, 'email', v_clean, 'linked', v_matched_uid IS NOT NULL);
END;
$$;

-- Grants op nieuwe RPC-functies
GRANT EXECUTE ON FUNCTION public.sd_current_huisgenoot_id() TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.sd_link_my_account() TO authenticated;
GRANT EXECUTE ON FUNCTION public.sd_get_huistaken_state(date) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.sd_toggle_taak_status(date, uuid, boolean, text) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.sd_create_ruil(date, uuid, uuid, uuid) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.sd_undo_ruil(uuid) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.sd_checker_update_status(date, uuid, text, uuid, text, text) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.sd_save_push_subscription(uuid, text, text, text, text) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.sd_delete_push_subscription(text) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.sd_admin_get_accounts_status() TO authenticated;
GRANT EXECUTE ON FUNCTION public.sd_admin_set_huisgenoot_email(uuid, text) TO authenticated;

-- 7. SEED-DATA (UIT bijlagen/rooster.jpg EN bijlagen/huistaken.jpg)
-- ----------------------------------------------------------------------------

INSERT INTO public.sd_huistaken (slug, naam, is_vrij, is_checker, is_vuilnis, beschrijving, volgorde)
VALUES
  (
    'keuken-1', 'keuken 1', false, false, false,
    '["aanrecht", "fornuis", "buitenkant keukenkastjes", "tegels boven aanrecht & fornuis", "bovenkant afzuigkap", "filter & buitenkant vaatwasser", "huiswas: alle handdoeken (keuken, wc''s, badkamer) vervangen met grote handdoeken", "wasmachine schoonmaken: buitenkant, rubberen rand, wasmiddelbakje & filter"]'::jsonb,
    0
  ),
  (
    'keuken-2', 'keuken 2', false, false, false,
    '["alle oppervlakken: koelkasten, tafels, stoelen en vensterbank", "verdwaalde afwas", "magnetron", "ovens + airfryer", "tosti-ijzer"]'::jsonb,
    1
  ),
  ('vrij-1', 'VRIJ', true, false, false, '[]'::jsonb, 2),
  (
    'woonkamer', 'woonkamer', false, false, false,
    '["woonkamervloer leegmaken", "woonkamervloer stofzuigen", "woonkamervloer dweilen", "stofzuigerbak legen", "banken stofzuigen/fatsoeneren"]'::jsonb,
    3
  ),
  (
    'wc', 'WC', false, false, false,
    '["wc potten schrobben", "wc-reiniger er in", "muren/deurklinken afnemen", "wc-borstelbakjes legen & wc-reiniger er in", "prullenzakjes vervangen", "nieuw wc papier", "alle wastafels", "alle spiegels met glassex"]'::jsonb,
    4
  ),
  ('vrij-2', 'VRIJ', true, false, false, '[]'::jsonb, 5),
  (
    'badkamer', 'badkamer', false, false, false,
    '["douchemuren, vloeren, cabine", "voegen met voegenborstel", "Haar uit doucheputje", "verdwaalde flessen in restbakje", "evt prullenbak legen"]'::jsonb,
    6
  ),
  (
    'gangen', 'gangen', false, false, false,
    '["gangen stofzuigen", "gangen dweilen", "vloer badkamer + wc stofzuigen", "vloer badkamer + wc dweilen", "verdwaalde zooi opruimen"]'::jsonb,
    7
  ),
  ('vrij-3', 'VRIJ', true, false, false, '[]'::jsonb, 8),
  (
    'vuilnis', 'vuilnis', false, false, true,
    '["vuilniszakken op vrijdag", "alle vuilnis op maandag", "vuilnistafel schoonmaken"]'::jsonb,
    9
  ),
  (
    'checker', 'checker', false, true, false,
    '["bijhouden of iedereen z''n taak heeft gedaan", "controleren of de taak goed en volledig is gedaan, niet gedaan = €10 boete in WBW", "vuilnis vrijdag niet gedaan = €5 boete WBW"]'::jsonb,
    10
  )
ON CONFLICT (slug) DO NOTHING;

-- Rooster-configuratie met startweek 16/11/2026 en exacte startvolgorde van rooster.jpg
INSERT INTO public.sd_rooster_config (id, start_maandag, huisgenoot_volgorde)
SELECT
  1,
  DATE '2026-11-16',
  ARRAY(
    SELECT h.id
    FROM unnest(ARRAY['Eline','Annabel','Aimee','Josse','Laurens','Lars','Melchior','Jesse','Bastiaan','Sophie','Dagmar']) WITH ORDINALITY AS ord(naam, pos)
    JOIN public.sd_huisgenoten h ON h.naam = ord.naam
    ORDER BY ord.pos
  )
ON CONFLICT (id) DO NOTHING;

-- Vaste ruil Aimee <-> Sophie vanaf 23/11/2026 (standaard aan, door admin aan/uit te zetten)
INSERT INTO public.sd_vaste_ruilen (huisgenoot_a_id, huisgenoot_b_id, vanaf_week, actief, notitie)
SELECT a.id, b.id, DATE '2026-11-23', true, 'Vaste afspraak op het bord vanaf 23/11'
FROM public.sd_huisgenoten a, public.sd_huisgenoten b
WHERE a.naam = 'Aimee' AND b.naam = 'Sophie'
  AND NOT EXISTS (
    SELECT 1 FROM public.sd_vaste_ruilen vr
    WHERE (vr.huisgenoot_a_id = a.id AND vr.huisgenoot_b_id = b.id)
       OR (vr.huisgenoot_a_id = b.id AND vr.huisgenoot_b_id = a.id)
  );

-- Losse weekruilen die al op rooster.jpg staan (zodat alle 121 vakjes exact kloppen)
DO $$
DECLARE
  v_aimee uuid;
  v_sophie uuid;
  v_lars uuid;
  v_jesse uuid;
  v_annabel uuid;
BEGIN
  SELECT id INTO v_aimee FROM public.sd_huisgenoten WHERE naam = 'Aimee' LIMIT 1;
  SELECT id INTO v_sophie FROM public.sd_huisgenoten WHERE naam = 'Sophie' LIMIT 1;
  SELECT id INTO v_lars FROM public.sd_huisgenoten WHERE naam = 'Lars' LIMIT 1;
  SELECT id INTO v_jesse FROM public.sd_huisgenoten WHERE naam = 'Jesse' LIMIT 1;
  SELECT id INTO v_annabel FROM public.sd_huisgenoten WHERE naam = 'Annabel' LIMIT 1;

  IF NOT EXISTS (SELECT 1 FROM public.sd_taak_ruilen WHERE week_maandag = '2026-11-30') AND v_sophie IS NOT NULL AND v_lars IS NOT NULL THEN
    INSERT INTO public.sd_taak_ruilen (week_maandag, huisgenoot_a_id, huisgenoot_b_id) VALUES ('2026-11-30', v_sophie, v_lars);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.sd_taak_ruilen WHERE week_maandag = '2026-12-14') AND v_aimee IS NOT NULL AND v_sophie IS NOT NULL AND v_lars IS NOT NULL AND v_jesse IS NOT NULL THEN
    INSERT INTO public.sd_taak_ruilen (week_maandag, huisgenoot_a_id, huisgenoot_b_id) VALUES ('2026-12-14', v_aimee, v_sophie);
    INSERT INTO public.sd_taak_ruilen (week_maandag, huisgenoot_a_id, huisgenoot_b_id) VALUES ('2026-12-14', v_lars, v_jesse);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.sd_taak_ruilen WHERE week_maandag = '2026-12-21') AND v_annabel IS NOT NULL AND v_lars IS NOT NULL THEN
    INSERT INTO public.sd_taak_ruilen (week_maandag, huisgenoot_a_id, huisgenoot_b_id) VALUES ('2026-12-21', v_annabel, v_lars);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.sd_taak_ruilen WHERE week_maandag = '2027-01-18') AND v_annabel IS NOT NULL AND v_lars IS NOT NULL THEN
    INSERT INTO public.sd_taak_ruilen (week_maandag, huisgenoot_a_id, huisgenoot_b_id) VALUES ('2027-01-18', v_annabel, v_lars);
  END IF;
END $$;

-- Lege accountrijen aanmaken voor alle huisgenoten (e-mail wordt later in admin ingevuld)
INSERT INTO public.sd_huisgenoot_accounts (huisgenoot_id)
SELECT id FROM public.sd_huisgenoten
ON CONFLICT (huisgenoot_id) DO NOTHING;
