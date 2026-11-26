-- ============================================================================
-- Huize Simba — studentenhuis-dashboard
-- Supabase database schema (alleen sd_-objecten, raakt bestaande tabellen niet)
-- Tijdzone voor maandgrenzen: Europe/Amsterdam
-- ============================================================================

-- 1. TABELLEN
-- ----------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.sd_admins (
  user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.sd_huisgenoten (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  naam text NOT NULL CHECK (char_length(trim(naam)) BETWEEN 1 AND 60),
  kleur text NOT NULL DEFAULT '#F97316' CHECK (kleur ~ '^#[0-9A-Fa-f]{6}$'),
  volgorde integer NOT NULL DEFAULT 0,
  actief boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.sd_producten (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  naam text NOT NULL CHECK (char_length(trim(naam)) BETWEEN 1 AND 60),
  prijs_centen integer NOT NULL CHECK (prijs_centen >= 0 AND prijs_centen <= 100000),
  voorraad integer NOT NULL DEFAULT 0 CHECK (voorraad >= 0),
  lage_voorraad_drempel integer NOT NULL DEFAULT 12 CHECK (lage_voorraad_drempel >= 0),
  standaard_verpakking integer NOT NULL DEFAULT 24 CHECK (standaard_verpakking BETWEEN 1 AND 500),
  is_standaard boolean NOT NULL DEFAULT false,
  volgorde integer NOT NULL DEFAULT 0,
  actief boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.sd_turven (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  huisgenoot_id uuid NOT NULL REFERENCES public.sd_huisgenoten(id) ON DELETE RESTRICT,
  product_id uuid NOT NULL REFERENCES public.sd_producten(id) ON DELETE RESTRICT,
  aantal integer NOT NULL DEFAULT 1 CHECK (aantal <> 0 AND abs(aantal) <= 200),
  prijs_centen integer NOT NULL CHECK (prijs_centen >= 0),
  client_id uuid UNIQUE,
  voorraad_afgetrokken boolean NOT NULL DEFAULT true,
  bron text NOT NULL DEFAULT 'tablet' CHECK (bron IN ('tablet', 'offline', 'admin_correctie')),
  notitie text,
  created_at timestamptz NOT NULL DEFAULT now(),
  ongedaan_op timestamptz
);

CREATE TABLE IF NOT EXISTS public.sd_voorraad_mutaties (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  product_id uuid NOT NULL REFERENCES public.sd_producten(id) ON DELETE RESTRICT,
  aantal_delta integer NOT NULL,
  nieuwe_voorraad integer NOT NULL CHECK (nieuwe_voorraad >= 0),
  bron text NOT NULL CHECK (bron IN ('tablet', 'admin')),
  notitie text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.sd_maandoverzichten (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  jaar integer NOT NULL CHECK (jaar BETWEEN 2020 AND 2100),
  maand integer NOT NULL CHECK (maand BETWEEN 1 AND 12),
  maand_sleutel text NOT NULL UNIQUE CHECK (maand_sleutel ~ '^[0-9]{4}-[0-9]{2}$'),
  periode_start timestamptz NOT NULL,
  periode_eind timestamptz NOT NULL,
  totaal_aantal integer NOT NULL DEFAULT 0,
  totaal_centen integer NOT NULL DEFAULT 0,
  product_totalen jsonb NOT NULL DEFAULT '[]'::jsonb,
  wbw_tekst text NOT NULL DEFAULT '',
  groepsapp_tekst text NOT NULL DEFAULT '',
  afgesloten_op timestamptz NOT NULL DEFAULT now(),
  mail_status text NOT NULL DEFAULT 'pending' CHECK (mail_status IN ('pending', 'sent', 'failed', 'skipped')),
  mail_fout text,
  mail_verstuurd_op timestamptz,
  sheet_status text NOT NULL DEFAULT 'pending' CHECK (sheet_status IN ('pending', 'synced', 'failed', 'skipped')),
  sheet_fout text,
  sheet_gesynct_op timestamptz
);

CREATE TABLE IF NOT EXISTS public.sd_maandoverzicht_regels (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  maandoverzicht_id uuid NOT NULL REFERENCES public.sd_maandoverzichten(id) ON DELETE CASCADE,
  huisgenoot_id uuid REFERENCES public.sd_huisgenoten(id) ON DELETE SET NULL,
  huisgenoot_naam text NOT NULL,
  totaal_aantal integer NOT NULL DEFAULT 0,
  totaal_centen integer NOT NULL DEFAULT 0,
  per_product jsonb NOT NULL DEFAULT '[]'::jsonb,
  UNIQUE (maandoverzicht_id, huisgenoot_naam)
);

CREATE TABLE IF NOT EXISTS public.sd_maandafsluiting_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  maand_sleutel text NOT NULL,
  actie text NOT NULL CHECK (actie IN ('cron_close', 'manual_close', 'resend_mail', 'resync_sheet')),
  status text NOT NULL CHECK (status IN ('success', 'partial', 'failed', 'already_closed')),
  details text,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- 2. INDEXEN
-- ----------------------------------------------------------------------------

CREATE INDEX IF NOT EXISTS sd_turven_created_at_idx
  ON public.sd_turven (created_at DESC);

CREATE INDEX IF NOT EXISTS sd_turven_active_created_idx
  ON public.sd_turven (created_at DESC)
  WHERE ongedaan_op IS NULL;

CREATE INDEX IF NOT EXISTS sd_turven_huisgenoot_created_idx
  ON public.sd_turven (huisgenoot_id, created_at DESC)
  WHERE ongedaan_op IS NULL;

CREATE INDEX IF NOT EXISTS sd_voorraad_mutaties_created_idx
  ON public.sd_voorraad_mutaties (created_at DESC);

CREATE INDEX IF NOT EXISTS sd_maandoverzichten_jaar_maand_idx
  ON public.sd_maandoverzichten (jaar DESC, maand DESC);

CREATE INDEX IF NOT EXISTS sd_maandafsluiting_logs_created_idx
  ON public.sd_maandafsluiting_logs (created_at DESC);

-- 3. HULPFUNCTIES VOOR ADMIN-CHECK EN FORMATTERING
-- ----------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.sd_is_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.sd_admins
    WHERE user_id = auth.uid()
  );
$$;

CREATE OR REPLACE FUNCTION public.sd_format_euro(p_centen integer)
RETURNS text
LANGUAGE plpgsql
IMMUTABLE
AS $$
DECLARE
  v_abs integer;
  v_sign text;
BEGIN
  v_sign := CASE WHEN p_centen < 0 THEN '-' ELSE '' END;
  v_abs := abs(COALESCE(p_centen, 0));
  RETURN v_sign || '€ ' || (v_abs / 100)::text || ',' || lpad((v_abs % 100)::text, 2, '0');
END;
$$;

CREATE OR REPLACE FUNCTION public.sd_dutch_month_name(p_maand integer)
RETURNS text
LANGUAGE sql
IMMUTABLE
AS $$
  SELECT (ARRAY[
    'januari','februari','maart','april','mei','juni',
    'juli','augustus','september','oktober','november','december'
  ])[p_maand];
$$;

-- 4. ROW LEVEL SECURITY (RLS) OP ALLE sd_-TABELLEN
-- ----------------------------------------------------------------------------

ALTER TABLE public.sd_admins ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sd_huisgenoten ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sd_producten ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sd_turven ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sd_voorraad_mutaties ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sd_maandoverzichten ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sd_maandoverzicht_regels ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sd_maandafsluiting_logs ENABLE ROW LEVEL SECURITY;

-- sd_admins: alleen eigen rij lezen (anon ziet niets, niemand kan schrijven via API)
DROP POLICY IF EXISTS sd_admins_select_own ON public.sd_admins;
CREATE POLICY sd_admins_select_own ON public.sd_admins
  FOR SELECT TO authenticated
  USING (user_id = auth.uid());

-- sd_huisgenoten: iedereen leest, alleen admin schrijft
DROP POLICY IF EXISTS sd_huisgenoten_select_all ON public.sd_huisgenoten;
CREATE POLICY sd_huisgenoten_select_all ON public.sd_huisgenoten
  FOR SELECT TO anon, authenticated
  USING (true);

DROP POLICY IF EXISTS sd_huisgenoten_admin_write ON public.sd_huisgenoten;
CREATE POLICY sd_huisgenoten_admin_write ON public.sd_huisgenoten
  FOR ALL TO authenticated
  USING (public.sd_is_admin())
  WITH CHECK (public.sd_is_admin());

-- sd_producten: iedereen leest, alleen admin schrijft
DROP POLICY IF EXISTS sd_producten_select_all ON public.sd_producten;
CREATE POLICY sd_producten_select_all ON public.sd_producten
  FOR SELECT TO anon, authenticated
  USING (true);

DROP POLICY IF EXISTS sd_producten_admin_write ON public.sd_producten;
CREATE POLICY sd_producten_admin_write ON public.sd_producten
  FOR ALL TO authenticated
  USING (public.sd_is_admin())
  WITH CHECK (public.sd_is_admin());

-- sd_turven: iedereen leest, direct schrijven alleen door admin (publiek gaat via RPC)
DROP POLICY IF EXISTS sd_turven_select_all ON public.sd_turven;
CREATE POLICY sd_turven_select_all ON public.sd_turven
  FOR SELECT TO anon, authenticated
  USING (true);

DROP POLICY IF EXISTS sd_turven_admin_write ON public.sd_turven;
CREATE POLICY sd_turven_admin_write ON public.sd_turven
  FOR ALL TO authenticated
  USING (public.sd_is_admin())
  WITH CHECK (public.sd_is_admin());

-- sd_voorraad_mutaties: alleen admin leest en schrijft direct
DROP POLICY IF EXISTS sd_voorraad_mutaties_admin_all ON public.sd_voorraad_mutaties;
CREATE POLICY sd_voorraad_mutaties_admin_all ON public.sd_voorraad_mutaties
  FOR ALL TO authenticated
  USING (public.sd_is_admin())
  WITH CHECK (public.sd_is_admin());

-- sd_maandoverzichten: iedereen leest (voor jaaroverzicht), alleen admin schrijft
DROP POLICY IF EXISTS sd_maandoverzichten_select_all ON public.sd_maandoverzichten;
CREATE POLICY sd_maandoverzichten_select_all ON public.sd_maandoverzichten
  FOR SELECT TO anon, authenticated
  USING (true);

DROP POLICY IF EXISTS sd_maandoverzichten_admin_write ON public.sd_maandoverzichten;
CREATE POLICY sd_maandoverzichten_admin_write ON public.sd_maandoverzichten
  FOR ALL TO authenticated
  USING (public.sd_is_admin())
  WITH CHECK (public.sd_is_admin());

-- sd_maandoverzicht_regels: iedereen leest (voor jaaroverzicht), alleen admin schrijft
DROP POLICY IF EXISTS sd_maandoverzicht_regels_select_all ON public.sd_maandoverzicht_regels;
CREATE POLICY sd_maandoverzicht_regels_select_all ON public.sd_maandoverzicht_regels
  FOR SELECT TO anon, authenticated
  USING (true);

DROP POLICY IF EXISTS sd_maandoverzicht_regels_admin_write ON public.sd_maandoverzicht_regels;
CREATE POLICY sd_maandoverzicht_regels_admin_write ON public.sd_maandoverzicht_regels
  FOR ALL TO authenticated
  USING (public.sd_is_admin())
  WITH CHECK (public.sd_is_admin());

-- sd_maandafsluiting_logs: alleen admin
DROP POLICY IF EXISTS sd_maandafsluiting_logs_admin_all ON public.sd_maandafsluiting_logs;
CREATE POLICY sd_maandafsluiting_logs_admin_all ON public.sd_maandafsluiting_logs
  FOR ALL TO authenticated
  USING (public.sd_is_admin())
  WITH CHECK (public.sd_is_admin());

-- 5. PUBLIEKE RPC-FUNCTIES (TOEGESTAAN ZONDER LOGIN)
-- ----------------------------------------------------------------------------

-- 5a. Volledige dashboard-stand ophalen voor de lopende Nederlandse maand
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
    'id', t.id,
    'huisgenoot_id', t.huisgenoot_id,
    'huisgenoot_naam', h.naam,
    'product_id', t.product_id,
    'product_naam', p.naam,
    'prijs_centen', t.prijs_centen,
    'created_at', t.created_at,
    'seconden_over', GREATEST(0, floor(extract(epoch FROM ((t.created_at + interval '10 minutes') - v_now)))::integer)
  )
  INTO v_laatste_turf
  FROM public.sd_turven t
  JOIN public.sd_huisgenoten h ON h.id = t.huisgenoot_id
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
    'laatste_turf', v_laatste_turf
  );
END;
$$;

-- 5b. Turf toevoegen (+1, actuele prijs vastleggen, voorraad -1)
CREATE OR REPLACE FUNCTION public.sd_add_turf(
  p_huisgenoot_id uuid,
  p_product_id uuid,
  p_client_id uuid DEFAULT NULL,
  p_client_created_at timestamptz DEFAULT NULL,
  p_bron text DEFAULT 'tablet'
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_now timestamptz := now();
  v_created_at timestamptz := v_now;
  v_bron text := CASE WHEN p_bron = 'offline' THEN 'offline' ELSE 'tablet' END;
  v_existing public.sd_turven%ROWTYPE;
  v_huisgenoot public.sd_huisgenoten%ROWTYPE;
  v_product public.sd_producten%ROWTYPE;
  v_afgetrokken boolean := false;
  v_nieuwe_voorraad integer;
  v_turf public.sd_turven%ROWTYPE;
BEGIN
  -- Idempotentie bij offline sync
  IF p_client_id IS NOT NULL THEN
    SELECT * INTO v_existing FROM public.sd_turven WHERE client_id = p_client_id;
    IF FOUND THEN
      SELECT * INTO v_huisgenoot FROM public.sd_huisgenoten WHERE id = v_existing.huisgenoot_id;
      SELECT * INTO v_product FROM public.sd_producten WHERE id = v_existing.product_id;
      RETURN jsonb_build_object(
        'duplicate', true,
        'turf', jsonb_build_object(
          'id', v_existing.id,
          'huisgenoot_id', v_existing.huisgenoot_id,
          'huisgenoot_naam', v_huisgenoot.naam,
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

  SELECT * INTO v_huisgenoot
  FROM public.sd_huisgenoten
  WHERE id = p_huisgenoot_id AND actief = true;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Huisgenoot niet gevonden of niet actief.';
  END IF;

  SELECT * INTO v_product
  FROM public.sd_producten
  WHERE id = p_product_id AND actief = true
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Product niet gevonden of niet actief.';
  END IF;

  -- Bij offline turven originele tijdstip overnemen mits redelijk (max 7 dagen terug, niet in de toekomst)
  IF v_bron = 'offline' AND p_client_created_at IS NOT NULL THEN
    IF p_client_created_at >= (v_now - interval '7 days') AND p_client_created_at <= (v_now + interval '5 minutes') THEN
      v_created_at := LEAST(p_client_created_at, v_now);
    END IF;
  END IF;

  IF v_product.voorraad > 0 THEN
    v_nieuwe_voorraad := v_product.voorraad - 1;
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
    product_id,
    aantal,
    prijs_centen,
    client_id,
    voorraad_afgetrokken,
    bron,
    created_at
  )
  VALUES (
    v_huisgenoot.id,
    v_product.id,
    1,
    v_product.prijs_centen,
    p_client_id,
    v_afgetrokken,
    v_bron,
    v_created_at
  )
  RETURNING * INTO v_turf;

  RETURN jsonb_build_object(
    'duplicate', false,
    'turf', jsonb_build_object(
      'id', v_turf.id,
      'huisgenoot_id', v_turf.huisgenoot_id,
      'huisgenoot_naam', v_huisgenoot.naam,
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

-- 5c. Laatste turf ongedaan maken (strikt binnen 10 minuten op de server)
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

  IF v_turf.voorraad_afgetrokken THEN
    UPDATE public.sd_producten
    SET voorraad = voorraad + 1, updated_at = v_now
    WHERE id = v_turf.product_id
    RETURNING naam, voorraad INTO v_product_naam, v_nieuwe_voorraad;
  ELSE
    SELECT naam, voorraad INTO v_product_naam, v_nieuwe_voorraad
    FROM public.sd_producten
    WHERE id = v_turf.product_id;
  END IF;

  SELECT naam INTO v_huisgenoot_naam
  FROM public.sd_huisgenoten
  WHERE id = v_turf.huisgenoot_id;

  RETURN jsonb_build_object(
    'undone_id', v_turf.id,
    'huisgenoot_id', v_turf.huisgenoot_id,
    'huisgenoot_naam', v_huisgenoot_naam,
    'product_id', v_turf.product_id,
    'product_naam', v_product_naam,
    'prijs_centen', v_turf.prijs_centen,
    'nieuwe_voorraad', v_nieuwe_voorraad
  );
END;
$$;

-- 5d. Voorraad aanvullen vanaf de tablet (zonder admin-login, alleen positief)
CREATE OR REPLACE FUNCTION public.sd_add_voorraad(
  p_product_id uuid,
  p_aantal integer,
  p_notitie text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_now timestamptz := now();
  v_product public.sd_producten%ROWTYPE;
  v_nieuwe_voorraad integer;
BEGIN
  IF p_aantal IS NULL OR p_aantal < 1 OR p_aantal > 500 THEN
    RAISE EXCEPTION 'Aantal moet tussen 1 en 500 liggen.';
  END IF;

  SELECT * INTO v_product
  FROM public.sd_producten
  WHERE id = p_product_id AND actief = true
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Product niet gevonden of niet actief.';
  END IF;

  v_nieuwe_voorraad := v_product.voorraad + p_aantal;

  UPDATE public.sd_producten
  SET voorraad = v_nieuwe_voorraad, updated_at = v_now
  WHERE id = v_product.id;

  INSERT INTO public.sd_voorraad_mutaties (
    product_id,
    aantal_delta,
    nieuwe_voorraad,
    bron,
    notitie
  )
  VALUES (
    v_product.id,
    p_aantal,
    v_nieuwe_voorraad,
    'tablet',
    NULLIF(trim(COALESCE(p_notitie, '')), '')
  );

  RETURN jsonb_build_object(
    'product_id', v_product.id,
    'product_naam', v_product.naam,
    'aantal_toegevoegd', p_aantal,
    'nieuwe_voorraad', v_nieuwe_voorraad
  );
END;
$$;

-- 5e. Jaaroverzicht ophalen (laatste 12 afgesloten maanden + lopende maand)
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
BEGIN
  -- Lopende maand (live)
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
    'totaal_aantal', COALESCE((SELECT SUM(totaal_aantal)::integer FROM regels), 0),
    'totaal_centen', COALESCE((SELECT SUM(totaal_centen)::integer FROM regels), 0),
    'regels', COALESCE((
      SELECT jsonb_agg(
        jsonb_build_object(
          'huisgenoot_naam', r.huisgenoot_naam,
          'totaal_aantal', r.totaal_aantal,
          'totaal_centen', r.totaal_centen,
          'per_product', r.per_product
        ) ORDER BY r.volgorde ASC, r.huisgenoot_naam ASC
      )
      FROM regels r
    ), '[]'::jsonb)
  )
  INTO v_lopende_maand;

  -- Laatste 12 afgesloten maanden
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
        'regels', COALESCE((
          SELECT jsonb_agg(
            jsonb_build_object(
              'huisgenoot_naam', r.huisgenoot_naam,
              'totaal_aantal', r.totaal_aantal,
              'totaal_centen', r.totaal_centen,
              'per_product', r.per_product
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

-- 6. ADMIN-ALLEEN RPC-FUNCTIES
-- ----------------------------------------------------------------------------

-- 6a. Exacte voorraad instellen (bijv. na tellen)
CREATE OR REPLACE FUNCTION public.sd_admin_set_voorraad(
  p_product_id uuid,
  p_nieuwe_voorraad integer,
  p_notitie text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_now timestamptz := now();
  v_product public.sd_producten%ROWTYPE;
  v_delta integer;
BEGIN
  IF NOT public.sd_is_admin() THEN
    RAISE EXCEPTION 'Geen admin-rechten.';
  END IF;

  IF p_nieuwe_voorraad IS NULL OR p_nieuwe_voorraad < 0 OR p_nieuwe_voorraad > 10000 THEN
    RAISE EXCEPTION 'Voorraad moet tussen 0 en 10000 liggen.';
  END IF;

  SELECT * INTO v_product
  FROM public.sd_producten
  WHERE id = p_product_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Product niet gevonden.';
  END IF;

  v_delta := p_nieuwe_voorraad - v_product.voorraad;

  UPDATE public.sd_producten
  SET voorraad = p_nieuwe_voorraad, updated_at = v_now
  WHERE id = v_product.id;

  INSERT INTO public.sd_voorraad_mutaties (
    product_id,
    aantal_delta,
    nieuwe_voorraad,
    bron,
    notitie
  )
  VALUES (
    v_product.id,
    v_delta,
    p_nieuwe_voorraad,
    'admin',
    COALESCE(NULLIF(trim(COALESCE(p_notitie, '')), ''), 'Handmatig bijgesteld door admin')
  );

  RETURN jsonb_build_object(
    'product_id', v_product.id,
    'product_naam', v_product.naam,
    'oude_voorraad', v_product.voorraad,
    'nieuwe_voorraad', p_nieuwe_voorraad,
    'delta', v_delta
  );
END;
$$;

-- 6b. Admin-correctie op turven (+ of - aantal met reden)
CREATE OR REPLACE FUNCTION public.sd_admin_correctie_turf(
  p_huisgenoot_id uuid,
  p_product_id uuid,
  p_aantal integer,
  p_notitie text DEFAULT NULL,
  p_pas_voorraad_aan boolean DEFAULT false
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_now timestamptz := now();
  v_product public.sd_producten%ROWTYPE;
  v_huisgenoot public.sd_huisgenoten%ROWTYPE;
  v_nieuwe_voorraad integer;
  v_turf public.sd_turven%ROWTYPE;
BEGIN
  IF NOT public.sd_is_admin() THEN
    RAISE EXCEPTION 'Geen admin-rechten.';
  END IF;

  IF p_aantal IS NULL OR p_aantal = 0 OR abs(p_aantal) > 200 THEN
    RAISE EXCEPTION 'Correctie-aantal mag niet 0 zijn en maximaal 200.';
  END IF;

  SELECT * INTO v_huisgenoot FROM public.sd_huisgenoten WHERE id = p_huisgenoot_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Huisgenoot niet gevonden.';
  END IF;

  SELECT * INTO v_product FROM public.sd_producten WHERE id = p_product_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Product niet gevonden.';
  END IF;

  v_nieuwe_voorraad := v_product.voorraad;
  IF p_pas_voorraad_aan THEN
    v_nieuwe_voorraad := GREATEST(0, v_product.voorraad - p_aantal);
    UPDATE public.sd_producten
    SET voorraad = v_nieuwe_voorraad, updated_at = v_now
    WHERE id = v_product.id;

    INSERT INTO public.sd_voorraad_mutaties (product_id, aantal_delta, nieuwe_voorraad, bron, notitie)
    VALUES (
      v_product.id,
      v_nieuwe_voorraad - v_product.voorraad,
      v_nieuwe_voorraad,
      'admin',
      COALESCE(NULLIF(trim(COALESCE(p_notitie, '')), ''), 'Correctie voor ' || v_huisgenoot.naam)
    );
  END IF;

  INSERT INTO public.sd_turven (
    huisgenoot_id,
    product_id,
    aantal,
    prijs_centen,
    voorraad_afgetrokken,
    bron,
    notitie,
    created_at
  )
  VALUES (
    v_huisgenoot.id,
    v_product.id,
    p_aantal,
    v_product.prijs_centen,
    p_pas_voorraad_aan,
    'admin_correctie',
    COALESCE(NULLIF(trim(COALESCE(p_notitie, '')), ''), 'Admin-correctie'),
    v_now
  )
  RETURNING * INTO v_turf;

  RETURN jsonb_build_object(
    'id', v_turf.id,
    'huisgenoot_naam', v_huisgenoot.naam,
    'product_naam', v_product.naam,
    'aantal', v_turf.aantal,
    'prijs_centen', v_turf.prijs_centen,
    'nieuwe_voorraad', v_nieuwe_voorraad
  );
END;
$$;

-- 6c. Admin kan elke willekeurige turf ongedaan maken (ook na 10 minuten)
CREATE OR REPLACE FUNCTION public.sd_admin_undo_turf(p_turf_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_now timestamptz := now();
  v_turf public.sd_turven%ROWTYPE;
BEGIN
  IF NOT public.sd_is_admin() THEN
    RAISE EXCEPTION 'Geen admin-rechten.';
  END IF;

  SELECT * INTO v_turf
  FROM public.sd_turven
  WHERE id = p_turf_id AND ongedaan_op IS NULL
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Turf niet gevonden of al ongedaan gemaakt.';
  END IF;

  UPDATE public.sd_turven
  SET ongedaan_op = v_now
  WHERE id = v_turf.id;

  IF v_turf.voorraad_afgetrokken AND v_turf.aantal > 0 THEN
    UPDATE public.sd_producten
    SET voorraad = voorraad + v_turf.aantal, updated_at = v_now
    WHERE id = v_turf.product_id;
  END IF;

  RETURN jsonb_build_object('undone_id', v_turf.id);
END;
$$;

-- 6d. Standaardproduct instellen (precies één actief standaardproduct)
CREATE OR REPLACE FUNCTION public.sd_admin_set_default_product(p_product_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT public.sd_is_admin() THEN
    RAISE EXCEPTION 'Geen admin-rechten.';
  END IF;

  UPDATE public.sd_producten SET is_standaard = false, updated_at = now() WHERE is_standaard = true;
  UPDATE public.sd_producten SET is_standaard = true, updated_at = now() WHERE id = p_product_id;
END;
$$;

-- 6e. Maand afsluiten (idempotent op maand_sleutel; alleen service_role of admin)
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
  v_wbw_tekst text := '';
  v_groepsapp_tekst text := '';
  v_heeft_prijswijziging boolean := false;
  v_nul_namen text := '';
  v_rec record;
  v_prod_txt text;
  v_regels_json jsonb;
BEGIN
  IF NOT v_is_service AND NOT public.sd_is_admin() THEN
    RAISE EXCEPTION 'Geen rechten voor maandafsluiting.';
  END IF;

  IF p_jaar < 2020 OR p_jaar > 2100 OR p_maand < 1 OR p_maand > 12 THEN
    RAISE EXCEPTION 'Ongeldige maand: %-%', p_jaar, p_maand;
  END IF;

  -- Controleer of maand al is afgesloten (voorkomt dubbele afsluiting)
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
        'per_product', r.per_product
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

  -- Nederlandse maandgrenzen (Europe/Amsterdam)
  v_start := make_timestamp(p_jaar, p_maand, 1, 0, 0, 0) AT TIME ZONE 'Europe/Amsterdam';
  v_end := (make_timestamp(p_jaar, p_maand, 1, 0, 0, 0) + interval '1 month') AT TIME ZONE 'Europe/Amsterdam';

  -- Producttotalen voor deze maand + detectie prijswijziging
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

  -- Hoofdrecord aanmaken (UNIQUE op maand_sleutel voorkomt race conditions)
  INSERT INTO public.sd_maandoverzichten (
    jaar,
    maand,
    maand_sleutel,
    periode_start,
    periode_eind,
    totaal_aantal,
    totaal_centen,
    product_totalen
  )
  VALUES (
    p_jaar,
    p_maand,
    v_maand_sleutel,
    v_start,
    v_end,
    v_totaal_aantal,
    v_totaal_centen,
    v_product_totalen
  )
  RETURNING id INTO v_overzicht_id;

  -- Per huisgenoot regels opslaan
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
      AND t.created_at >= v_start
      AND t.created_at < v_end
    GROUP BY t.huisgenoot_id, t.product_id, p.naam, p.volgorde
    HAVING SUM(t.aantal) <> 0
  )
  INSERT INTO public.sd_maandoverzicht_regels (
    maandoverzicht_id,
    huisgenoot_id,
    huisgenoot_naam,
    totaal_aantal,
    totaal_centen,
    per_product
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
    )
  FROM public.sd_huisgenoten h
  LEFT JOIN per_prod pp ON pp.huisgenoot_id = h.id
  WHERE h.actief = true OR pp.huisgenoot_id IS NOT NULL
  GROUP BY h.id, h.naam;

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
      r.per_product
    FROM public.sd_maandoverzicht_regels r
    LEFT JOIN public.sd_huisgenoten h ON h.id = r.huisgenoot_id
    WHERE r.maandoverzicht_id = v_overzicht_id
    ORDER BY COALESCE(h.volgorde, 999) ASC, r.huisgenoot_naam ASC
  LOOP
    SELECT string_agg((elem->>'aantal') || 'x ' || (elem->>'product_naam'), ', ')
    INTO v_prod_txt
    FROM jsonb_array_elements(v_rec.per_product) AS elem;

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
        || '(' || COALESCE(v_prod_txt, v_rec.totaal_aantal::text || ' stuks') || ')' || E'\n';

      v_groepsapp_tekst := v_groepsapp_tekst
        || '- ' || v_rec.huisgenoot_naam || ': ' || public.sd_format_euro(v_rec.totaal_centen)
        || ' (' || v_rec.totaal_aantal::text || ' stuks'
        || CASE WHEN v_prod_txt IS NOT NULL THEN ': ' || v_prod_txt ELSE '' END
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
      groepsapp_tekst = v_groepsapp_tekst
  WHERE id = v_overzicht_id
  RETURNING * INTO v_existing;

  SELECT COALESCE(jsonb_agg(
    jsonb_build_object(
      'huisgenoot_id', r.huisgenoot_id,
      'huisgenoot_naam', r.huisgenoot_naam,
      'totaal_aantal', r.totaal_aantal,
      'totaal_centen', r.totaal_centen,
      'per_product', r.per_product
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

-- 7. FUNCTIERECHTEN (STRIKT BEPERKEN)
-- ----------------------------------------------------------------------------

REVOKE ALL ON FUNCTION public.sd_is_admin() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.sd_is_admin() TO anon, authenticated, service_role;

REVOKE ALL ON FUNCTION public.sd_get_dashboard_state() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.sd_get_dashboard_state() TO anon, authenticated, service_role;

REVOKE ALL ON FUNCTION public.sd_add_turf(uuid, uuid, uuid, timestamptz, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.sd_add_turf(uuid, uuid, uuid, timestamptz, text) TO anon, authenticated, service_role;

REVOKE ALL ON FUNCTION public.sd_undo_last_turf(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.sd_undo_last_turf(uuid) TO anon, authenticated, service_role;

REVOKE ALL ON FUNCTION public.sd_add_voorraad(uuid, integer, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.sd_add_voorraad(uuid, integer, text) TO anon, authenticated, service_role;

REVOKE ALL ON FUNCTION public.sd_get_jaaroverzicht() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.sd_get_jaaroverzicht() TO anon, authenticated, service_role;

REVOKE ALL ON FUNCTION public.sd_admin_set_voorraad(uuid, integer, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.sd_admin_set_voorraad(uuid, integer, text) TO authenticated, service_role;

REVOKE ALL ON FUNCTION public.sd_admin_correctie_turf(uuid, uuid, integer, text, boolean) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.sd_admin_correctie_turf(uuid, uuid, integer, text, boolean) TO authenticated, service_role;

REVOKE ALL ON FUNCTION public.sd_admin_undo_turf(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.sd_admin_undo_turf(uuid) TO authenticated, service_role;

REVOKE ALL ON FUNCTION public.sd_admin_set_default_product(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.sd_admin_set_default_product(uuid) TO authenticated, service_role;

REVOKE ALL ON FUNCTION public.sd_close_month(integer, integer) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.sd_close_month(integer, integer) TO authenticated, service_role;

-- 8. REALTIME AANZETTEN VOOR LIVE UPDATES OP DE TABLET
-- ----------------------------------------------------------------------------

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime') THEN
    IF NOT EXISTS (
      SELECT 1 FROM pg_publication_tables
      WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'sd_turven'
    ) THEN
      ALTER PUBLICATION supabase_realtime ADD TABLE public.sd_turven;
    END IF;
    IF NOT EXISTS (
      SELECT 1 FROM pg_publication_tables
      WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'sd_producten'
    ) THEN
      ALTER PUBLICATION supabase_realtime ADD TABLE public.sd_producten;
    END IF;
    IF NOT EXISTS (
      SELECT 1 FROM pg_publication_tables
      WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'sd_huisgenoten'
    ) THEN
      ALTER PUBLICATION supabase_realtime ADD TABLE public.sd_huisgenoten;
    END IF;
  END IF;
END;
$$;

-- 9. STARTDATA: 11 HUISGENOTEN EN 2 STARTPRODUCTEN (ALLEEN ALS NOG LEEG)
-- ----------------------------------------------------------------------------

INSERT INTO public.sd_huisgenoten (naam, kleur, volgorde, actief)
SELECT v.naam, v.kleur, v.volgorde, true
FROM (VALUES
  ('Josse',    '#F97316', 1),
  ('Annabel',  '#EC4899', 2),
  ('Sophie',   '#A855F7', 3),
  ('Melchior', '#3B82F6', 4),
  ('Bastiaan', '#10B981', 5),
  ('Dagmar',   '#EAB308', 6),
  ('Jesse',    '#06B6D4', 7),
  ('Aimee',    '#F43F5E', 8),
  ('Eline',    '#84CC16', 9),
  ('Lars',     '#6366F1', 10),
  ('Laurens',  '#14B8A6', 11)
) AS v(naam, kleur, volgorde)
WHERE NOT EXISTS (SELECT 1 FROM public.sd_huisgenoten);

INSERT INTO public.sd_producten (naam, prijs_centen, voorraad, lage_voorraad_drempel, standaard_verpakking, is_standaard, volgorde, actief)
SELECT v.naam, v.prijs_centen, v.voorraad, v.drempel, v.verpakking, v.is_standaard, v.volgorde, true
FROM (VALUES
  ('Bier',         52,  0, 12, 24, true,  1),
  ('Apple Bandit', 139, 0,  6, 12, false, 2)
) AS v(naam, prijs_centen, voorraad, drempel, verpakking, is_standaard, volgorde)
WHERE NOT EXISTS (SELECT 1 FROM public.sd_producten);
