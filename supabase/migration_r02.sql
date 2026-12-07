-- ============================================================================
-- Huize Simba — Migratie Ronde 02
-- STRIKT ADDITIEF, IDEMPOTENT EN ACHTERWAARTS COMPATIBEL MET main:
-- - Alleen sd_-objecten, RLS aan op alle nieuwe tabellen
-- - Raakt geen tabellen van de studiewebsite en geen Auth-instellingen
-- - NIET uitvoeren door Antigravity; Claude Code voert dit uit na controle
-- ============================================================================

-- ============================================================================
-- DEEL A: VOORRAAD AAN OF UIT (Eisen D1–D6)
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.sd_instellingen (
  sleutel text PRIMARY KEY,
  waarde jsonb NOT NULL DEFAULT 'false'::jsonb,
  updated_at timestamptz NOT NULL DEFAULT now()
);

INSERT INTO public.sd_instellingen (sleutel, waarde)
VALUES ('voorraad_bijhouden', 'false'::jsonb)
ON CONFLICT (sleutel) DO NOTHING;

ALTER TABLE public.sd_instellingen ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS sd_instellingen_select_all ON public.sd_instellingen;
CREATE POLICY sd_instellingen_select_all ON public.sd_instellingen
  FOR SELECT TO anon, authenticated
  USING (true);

DROP POLICY IF EXISTS sd_instellingen_admin_write ON public.sd_instellingen;
CREATE POLICY sd_instellingen_admin_write ON public.sd_instellingen
  FOR ALL TO authenticated
  USING (public.sd_is_admin())
  WITH CHECK (public.sd_is_admin());

CREATE OR REPLACE FUNCTION public.sd_voorraad_is_actief()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT COALESCE(
    (
      SELECT CASE
        WHEN jsonb_typeof(waarde) = 'boolean' THEN (waarde)::boolean
        ELSE false
      END
      FROM public.sd_instellingen
      WHERE sleutel = 'voorraad_bijhouden'
      LIMIT 1
    ),
    false
  );
$$;

CREATE OR REPLACE FUNCTION public.sd_admin_set_voorraad_bijhouden(p_actief boolean)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_now timestamptz := now();
  v_val boolean := COALESCE(p_actief, false);
BEGIN
  IF NOT public.sd_is_admin() THEN
    RAISE EXCEPTION 'Alleen de admin mag deze instelling wijzigen.';
  END IF;

  INSERT INTO public.sd_instellingen (sleutel, waarde, updated_at)
  VALUES ('voorraad_bijhouden', to_jsonb(v_val), v_now)
  ON CONFLICT (sleutel)
  DO UPDATE SET waarde = EXCLUDED.waarde, updated_at = EXCLUDED.updated_at;

  RETURN jsonb_build_object(
    'voorraad_bijhouden', v_val,
    'updated_at', v_now
  );
END;
$$;

-- Achterwaarts compatibele uitbreiding van sd_get_dashboard_state (voegt voorraad_bijhouden toe)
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
  v_voorraad_actief boolean := public.sd_voorraad_is_actief();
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
    'voorraad_bijhouden', v_voorraad_actief,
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

-- sd_add_turf: trekt alleen voorraad af als sd_voorraad_is_actief() = true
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
  v_voorraad_actief boolean := public.sd_voorraad_is_actief();
BEGIN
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

  IF v_bron = 'offline' AND p_client_created_at IS NOT NULL THEN
    IF p_client_created_at >= (v_now - interval '7 days') AND p_client_created_at <= (v_now + interval '5 minutes') THEN
      v_created_at := LEAST(p_client_created_at, v_now);
    END IF;
  END IF;

  IF v_voorraad_actief THEN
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
  ELSE
    v_nieuwe_voorraad := v_product.voorraad;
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

-- sd_add_activiteit_turf: trekt alleen voorraad af als sd_voorraad_is_actief() = true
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
  v_voorraad_actief boolean := public.sd_voorraad_is_actief();
BEGIN
  IF p_aantal IS NULL OR p_aantal < 1 OR p_aantal > 200 THEN
    RAISE EXCEPTION 'Aantal biertjes moet tussen 1 en 200 liggen.';
  END IF;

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

  IF v_bron = 'offline' AND p_client_created_at IS NOT NULL THEN
    IF p_client_created_at >= (v_now - interval '7 days') AND p_client_created_at <= (v_now + interval '5 minutes') THEN
      v_created_at := LEAST(p_client_created_at, v_now);
    END IF;
  END IF;

  v_local := v_created_at AT TIME ZONE 'Europe/Amsterdam';
  v_local_date := v_local::date;
  v_local_hour := extract(hour FROM v_local)::integer;

  IF NOT (
    v_act.datum = v_local_date
    OR (v_act.datum = (v_local_date - 1) AND v_local_hour < 5)
  ) THEN
    RAISE EXCEPTION 'Voor deze huisactiviteit kan niet meer (of nog niet) worden geturfd (kan tot 05:00 de ochtend erna).';
  END IF;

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

  IF v_voorraad_actief THEN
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
  ELSE
    v_nieuwe_voorraad := v_product.voorraad;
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

-- sd_undo_last_turf: past voorraad alleen aan als sd_voorraad_is_actief() = true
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
  v_voorraad_actief boolean := public.sd_voorraad_is_actief();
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

  IF v_voorraad_actief AND v_turf.voorraad_afgetrokken AND v_turf.aantal > 0 THEN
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

-- sd_admin_undo_turf: past voorraad alleen aan als sd_voorraad_is_actief() = true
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

  IF public.sd_voorraad_is_actief() AND v_turf.voorraad_afgetrokken AND v_turf.aantal > 0 THEN
    UPDATE public.sd_producten
    SET voorraad = voorraad + v_turf.aantal, updated_at = v_now
    WHERE id = v_turf.product_id;
  END IF;

  RETURN jsonb_build_object('undone_id', v_turf.id);
END;
$$;

-- sd_admin_correctie_turf: past voorraad alleen aan als sd_voorraad_is_actief() = true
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
  v_do_voorraad boolean := COALESCE(p_pas_voorraad_aan, false) AND public.sd_voorraad_is_actief();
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
  IF v_do_voorraad THEN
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
    v_do_voorraad,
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

REVOKE ALL ON FUNCTION public.sd_voorraad_is_actief() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.sd_voorraad_is_actief() TO anon, authenticated, service_role;

REVOKE ALL ON FUNCTION public.sd_admin_set_voorraad_bijhouden(boolean) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.sd_admin_set_voorraad_bijhouden(boolean) TO authenticated, service_role;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime') THEN
    IF NOT EXISTS (
      SELECT 1 FROM pg_publication_tables
      WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'sd_instellingen'
    ) THEN
      ALTER PUBLICATION supabase_realtime ADD TABLE public.sd_instellingen;
    END IF;
  END IF;
END $$;

-- ============================================================================
-- DEEL B: AGENDA VOOR IEDEREEN & E-MAILVALIDATIE (Eisen E1–E8, F1, L6–L7)
-- ============================================================================

ALTER TABLE public.sd_activiteiten
  ADD COLUMN IF NOT EXISTS gemaakt_door_id uuid REFERENCES public.sd_huisgenoten(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS bron text NOT NULL DEFAULT 'app';

-- Activiteit aanmaken of wijzigen door ingelogde huisgenoot of admin (E1–E5)
CREATE OR REPLACE FUNCTION public.sd_save_activiteit(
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
  v_mijn_id uuid := public.sd_current_huisgenoot_id();
  v_is_admin boolean := public.sd_is_admin();
  v_existing public.sd_activiteiten%ROWTYPE;
  v_saved public.sd_activiteiten%ROWTYPE;
  v_is_new boolean := (p_id IS NULL);
  v_datum_changed boolean := false;
  v_old_genodigden uuid[] := ARRAY[]::uuid[];
  v_target_genodigden uuid[] := ARRAY[]::uuid[];
  v_new_genodigden uuid[] := ARRAY[]::uuid[];
  v_notify_genodigden uuid[] := ARRAY[]::uuid[];
  v_clean_titel text := trim(COALESCE(p_titel, ''));
  v_start text := CASE WHEN COALESCE(p_hele_dag, true) THEN NULL ELSE NULLIF(trim(COALESCE(p_start_tijd, '')), '') END;
  v_eind text := CASE WHEN COALESCE(p_hele_dag, true) THEN NULL ELSE NULLIF(trim(COALESCE(p_eind_tijd, '')), '') END;
BEGIN
  IF v_mijn_id IS NULL AND NOT v_is_admin THEN
    IF p_id IS NOT NULL THEN
      RAISE EXCEPTION 'Alleen de maker of de admin mag dit.';
    END IF;
    RAISE EXCEPTION 'Log eerst in als huisgenoot om een activiteit toe te voegen.';
  END IF;

  IF char_length(v_clean_titel) = 0 THEN
    RAISE EXCEPTION 'Titel is verplicht.';
  END IF;
  IF char_length(v_clean_titel) > 80 THEN
    RAISE EXCEPTION 'Titel mag maximaal 80 tekens zijn.';
  END IF;
  IF p_datum IS NULL THEN
    RAISE EXCEPTION 'Datum is verplicht.';
  END IF;
  IF v_start IS NOT NULL AND v_start !~ '^[0-2][0-9]:[0-5][0-9]$' THEN
    RAISE EXCEPTION 'Ongeldige begintijd (gebruik UU:MM).';
  END IF;
  IF v_eind IS NOT NULL AND v_eind !~ '^[0-2][0-9]:[0-5][0-9]$' THEN
    RAISE EXCEPTION 'Ongeldige eindtijd (gebruik UU:MM).';
  END IF;

  IF COALESCE(p_voor_iedereen, true) OR p_genodigden IS NULL OR array_length(p_genodigden, 1) IS NULL THEN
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

  IF array_length(v_target_genodigden, 1) IS NULL THEN
    RAISE EXCEPTION 'Kies minstens één actieve huisgenoot.';
  END IF;

  IF v_is_new THEN
    INSERT INTO public.sd_activiteiten (
      titel, datum, hele_dag, start_tijd, eind_tijd, locatie, omschrijving,
      voor_iedereen, gemaakt_door_id, bron, uitgenodigd_op, updated_at
    )
    VALUES (
      v_clean_titel, p_datum, COALESCE(p_hele_dag, true), v_start, v_eind,
      NULLIF(trim(COALESCE(p_locatie, '')), ''),
      NULLIF(trim(COALESCE(p_omschrijving, '')), ''),
      COALESCE(p_voor_iedereen, true), v_mijn_id, 'telefoon', v_now, v_now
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

    IF NOT v_is_admin AND (v_mijn_id IS NULL OR v_existing.gemaakt_door_id IS DISTINCT FROM v_mijn_id) THEN
      RAISE EXCEPTION 'Alleen de maker of de admin mag dit.';
    END IF;

    v_datum_changed := (
      v_existing.datum <> p_datum
      OR v_existing.hele_dag <> COALESCE(p_hele_dag, true)
      OR COALESCE(v_existing.start_tijd, '') <> COALESCE(v_start, '')
      OR COALESCE(v_existing.eind_tijd, '') <> COALESCE(v_eind, '')
    );

    SELECT COALESCE(array_agg(huisgenoot_id), ARRAY[]::uuid[])
    INTO v_old_genodigden
    FROM public.sd_activiteit_genodigden
    WHERE activiteit_id = p_id;

    IF array_length(v_old_genodigden, 1) IS NULL AND v_existing.voor_iedereen THEN
      SELECT COALESCE(array_agg(id), ARRAY[]::uuid[])
      INTO v_old_genodigden
      FROM public.sd_huisgenoten
      WHERE actief = true;
    END IF;

    UPDATE public.sd_activiteiten
    SET titel = v_clean_titel,
        datum = p_datum,
        hele_dag = COALESCE(p_hele_dag, true),
        start_tijd = v_start,
        eind_tijd = v_eind,
        locatie = NULLIF(trim(COALESCE(p_locatie, '')), ''),
        omschrijving = NULLIF(trim(COALESCE(p_omschrijving, '')), ''),
        voor_iedereen = COALESCE(p_voor_iedereen, true),
        datum_gewijzigd_op = CASE WHEN v_datum_changed THEN v_now ELSE datum_gewijzigd_op END,
        updated_at = v_now
    WHERE id = p_id
    RETURNING * INTO v_saved;

    DELETE FROM public.sd_activiteit_genodigden
    WHERE activiteit_id = p_id
      AND NOT (huisgenoot_id = ANY(v_target_genodigden));

    DELETE FROM public.sd_activiteit_aanwezigheid
    WHERE activiteit_id = p_id
      AND NOT (huisgenoot_id = ANY(v_target_genodigden));

    INSERT INTO public.sd_activiteit_genodigden (activiteit_id, huisgenoot_id, uitgenodigd_op)
    SELECT p_id, gid, v_now
    FROM unnest(v_target_genodigden) AS gid
    ON CONFLICT (activiteit_id, huisgenoot_id) DO NOTHING;

    SELECT COALESCE(array_agg(gid), ARRAY[]::uuid[])
    INTO v_new_genodigden
    FROM unnest(v_target_genodigden) AS gid
    WHERE NOT (gid = ANY(v_old_genodigden));

    IF v_datum_changed THEN
      DELETE FROM public.sd_activiteit_aanwezigheid
      WHERE activiteit_id = p_id;
    END IF;
  END IF;

  -- Maker krijgt zelf geen melding (E4)
  SELECT COALESCE(array_agg(gid), ARRAY[]::uuid[])
  INTO v_notify_genodigden
  FROM unnest(CASE WHEN v_is_new OR v_datum_changed THEN v_target_genodigden ELSE v_new_genodigden END) AS gid
  WHERE v_saved.gemaakt_door_id IS NULL OR gid <> v_saved.gemaakt_door_id;

  RETURN jsonb_build_object(
    'activiteit', to_jsonb(v_saved),
    'is_nieuw', v_is_new,
    'datum_gewijzigd', v_datum_changed,
    'nieuwe_genodigden', to_jsonb(v_new_genodigden),
    'alle_genodigden', to_jsonb(v_target_genodigden),
    'te_melden_genodigden', to_jsonb(v_notify_genodigden)
  );
END;
$$;

-- Activiteit verwijderen door maker of admin (E3)
CREATE OR REPLACE FUNCTION public.sd_delete_activiteit(p_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_mijn_id uuid := public.sd_current_huisgenoot_id();
  v_is_admin boolean := public.sd_is_admin();
  v_existing public.sd_activiteiten%ROWTYPE;
  v_turf_count integer := 0;
BEGIN
  IF v_mijn_id IS NULL AND NOT v_is_admin THEN
    RAISE EXCEPTION 'Alleen de maker of de admin mag dit.';
  END IF;

  SELECT * INTO v_existing FROM public.sd_activiteiten WHERE id = p_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Huisactiviteit niet gevonden.';
  END IF;

  IF NOT v_is_admin AND (v_mijn_id IS NULL OR v_existing.gemaakt_door_id IS DISTINCT FROM v_mijn_id) THEN
    RAISE EXCEPTION 'Alleen de maker of de admin mag dit.';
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

-- Huis-iPad: activiteit aanmaken zonder login (L6, L7)
CREATE OR REPLACE FUNCTION public.sd_ipad_create_activiteit(
  p_maker_id uuid,
  p_titel text,
  p_datum date,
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
  v_maker public.sd_huisgenoten%ROWTYPE;
  v_saved public.sd_activiteiten%ROWTYPE;
  v_target_genodigden uuid[] := ARRAY[]::uuid[];
  v_notify_genodigden uuid[] := ARRAY[]::uuid[];
  v_clean_titel text := trim(COALESCE(p_titel, ''));
  v_start text := CASE WHEN COALESCE(p_hele_dag, true) THEN NULL ELSE NULLIF(trim(COALESCE(p_start_tijd, '')), '') END;
  v_eind text := CASE WHEN COALESCE(p_hele_dag, true) THEN NULL ELSE NULLIF(trim(COALESCE(p_eind_tijd, '')), '') END;
BEGIN
  IF p_maker_id IS NULL THEN
    RAISE EXCEPTION 'Kies eerst wie je bent.';
  END IF;

  SELECT * INTO v_maker FROM public.sd_huisgenoten WHERE id = p_maker_id AND actief = true;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Huisgenoot niet gevonden of niet actief.';
  END IF;

  IF char_length(v_clean_titel) = 0 THEN
    RAISE EXCEPTION 'Titel is verplicht.';
  END IF;
  IF char_length(v_clean_titel) > 80 THEN
    RAISE EXCEPTION 'Titel mag maximaal 80 tekens zijn.';
  END IF;
  IF p_datum IS NULL THEN
    RAISE EXCEPTION 'Datum is verplicht.';
  END IF;
  IF v_start IS NOT NULL AND v_start !~ '^[0-2][0-9]:[0-5][0-9]$' THEN
    RAISE EXCEPTION 'Ongeldige begintijd (gebruik UU:MM).';
  END IF;
  IF v_eind IS NOT NULL AND v_eind !~ '^[0-2][0-9]:[0-5][0-9]$' THEN
    RAISE EXCEPTION 'Ongeldige eindtijd (gebruik UU:MM).';
  END IF;

  IF COALESCE(p_voor_iedereen, true) OR p_genodigden IS NULL OR array_length(p_genodigden, 1) IS NULL THEN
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

  IF array_length(v_target_genodigden, 1) IS NULL THEN
    RAISE EXCEPTION 'Kies minstens één actieve huisgenoot.';
  END IF;

  INSERT INTO public.sd_activiteiten (
    titel, datum, hele_dag, start_tijd, eind_tijd, locatie, omschrijving,
    voor_iedereen, gemaakt_door_id, bron, uitgenodigd_op, updated_at
  )
  VALUES (
    v_clean_titel, p_datum, COALESCE(p_hele_dag, true), v_start, v_eind,
    NULLIF(trim(COALESCE(p_locatie, '')), ''),
    NULLIF(trim(COALESCE(p_omschrijving, '')), ''),
    COALESCE(p_voor_iedereen, true), v_maker.id, 'ipad', v_now, v_now
  )
  RETURNING * INTO v_saved;

  INSERT INTO public.sd_activiteit_genodigden (activiteit_id, huisgenoot_id, uitgenodigd_op)
  SELECT v_saved.id, gid, v_now
  FROM unnest(v_target_genodigden) AS gid
  ON CONFLICT DO NOTHING;

  SELECT COALESCE(array_agg(gid), ARRAY[]::uuid[])
  INTO v_notify_genodigden
  FROM unnest(v_target_genodigden) AS gid
  WHERE gid <> v_maker.id;

  RETURN jsonb_build_object(
    'activiteit', to_jsonb(v_saved),
    'is_nieuw', true,
    'alle_genodigden', to_jsonb(v_target_genodigden),
    'te_melden_genodigden', to_jsonb(v_notify_genodigden)
  );
END;
$$;

-- Achterwaarts compatibele validatie-uitbreiding op sd_admin_set_huisgenoot_email (F1)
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

  IF v_clean IS NOT NULL AND v_clean !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' THEN
    RAISE EXCEPTION 'Vul een geldig e-mailadres in.';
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

REVOKE ALL ON FUNCTION public.sd_save_activiteit(uuid, text, date, boolean, text, text, text, text, boolean, uuid[]) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.sd_save_activiteit(uuid, text, date, boolean, text, text, text, text, boolean, uuid[]) TO anon, authenticated, service_role;

REVOKE ALL ON FUNCTION public.sd_delete_activiteit(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.sd_delete_activiteit(uuid) TO anon, authenticated, service_role;

REVOKE ALL ON FUNCTION public.sd_ipad_create_activiteit(uuid, text, date, boolean, text, text, text, text, boolean, uuid[]) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.sd_ipad_create_activiteit(uuid, text, date, boolean, text, text, text, text, boolean, uuid[]) TO anon, authenticated, service_role;

-- ============================================================================
-- DEEL C: ANYTIMERS & BAK-TIJDEN (Eisen I, J, K, L, M, Z1)
-- ============================================================================

-- 1. TABELLEN (ALLEMAAL PREFIX sd_, RLS AAN)
-- ----------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.sd_anytimers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  houder_id uuid NOT NULL REFERENCES public.sd_huisgenoten(id) ON DELETE RESTRICT,
  op_id uuid NOT NULL REFERENCES public.sd_huisgenoten(id) ON DELETE RESTRICT,
  status text NOT NULL DEFAULT 'beschikbaar' CHECK (status IN ('beschikbaar', 'ingezet', 'afgerond')),
  reden text CHECK (reden IS NULL OR char_length(reden) <= 60),
  aangemaakt_door uuid REFERENCES public.sd_huisgenoten(id) ON DELETE SET NULL,
  bron text NOT NULL DEFAULT 'telefoon' CHECK (bron IN ('telefoon', 'ipad', 'admin')),
  aangemaakt_op timestamptz NOT NULL DEFAULT now(),
  ingezet_op timestamptz,
  afgerond_op timestamptz,
  CONSTRAINT sd_anytimers_niet_op_jezelf CHECK (houder_id <> op_id)
);

CREATE INDEX IF NOT EXISTS sd_anytimers_houder_status_idx
  ON public.sd_anytimers (houder_id, status, aangemaakt_op ASC);

CREATE TABLE IF NOT EXISTS public.sd_anytimer_correcties (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  houder_id uuid NOT NULL REFERENCES public.sd_huisgenoten(id) ON DELETE RESTRICT,
  op_id uuid NOT NULL REFERENCES public.sd_huisgenoten(id) ON DELETE RESTRICT,
  oud_aantal integer NOT NULL CHECK (oud_aantal >= 0),
  nieuw_aantal integer NOT NULL CHECK (nieuw_aantal >= 0),
  aangepast_door_email text,
  notitie text,
  aangepast_op timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT sd_anytimer_correcties_niet_op_jezelf CHECK (houder_id <> op_id)
);

CREATE INDEX IF NOT EXISTS sd_anytimer_correcties_datum_idx
  ON public.sd_anytimer_correcties (aangepast_op DESC);

CREATE TABLE IF NOT EXISTS public.sd_bak_soorten (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  naam text NOT NULL CHECK (char_length(trim(naam)) BETWEEN 1 AND 30),
  invoertype text NOT NULL CHECK (invoertype IN ('seconden', 'minuten_seconden')),
  volgorde integer NOT NULL DEFAULT 0,
  actief boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS sd_bak_soorten_naam_lower_uidx
  ON public.sd_bak_soorten ((lower(trim(naam))));

CREATE TABLE IF NOT EXISTS public.sd_bak_tijden (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  soort_id uuid NOT NULL REFERENCES public.sd_bak_soorten(id) ON DELETE RESTRICT,
  huisgenoot_id uuid NOT NULL REFERENCES public.sd_huisgenoten(id) ON DELETE RESTRICT,
  tienden integer NOT NULL CHECK (tienden > 0 AND tienden < 36000),
  ingevoerd_door uuid REFERENCES public.sd_huisgenoten(id) ON DELETE SET NULL,
  bron text NOT NULL DEFAULT 'telefoon' CHECK (bron IN ('telefoon', 'ipad', 'admin')),
  aangemaakt_op timestamptz NOT NULL DEFAULT now(),
  verwijderd_op timestamptz
);

CREATE INDEX IF NOT EXISTS sd_bak_tijden_soort_actief_idx
  ON public.sd_bak_tijden (soort_id, aangemaakt_op ASC)
  WHERE verwijderd_op IS NULL;

CREATE INDEX IF NOT EXISTS sd_bak_tijden_huisgenoot_idx
  ON public.sd_bak_tijden (huisgenoot_id, aangemaakt_op DESC)
  WHERE verwijderd_op IS NULL;

-- Idempotente seed van de vier standaardsoorten (Eis J1)
INSERT INTO public.sd_bak_soorten (naam, invoertype, volgorde, actief)
SELECT v.naam, v.invoertype, v.volgorde, true
FROM (
  VALUES
    ('Rietbak', 'seconden', 1),
    ('Glas', 'seconden', 2),
    ('Ice fles', 'minuten_seconden', 3),
    ('Wijnfles', 'seconden', 4)
) AS v(naam, invoertype, volgorde)
WHERE NOT EXISTS (
  SELECT 1 FROM public.sd_bak_soorten s WHERE lower(trim(s.naam)) = lower(trim(v.naam))
);

-- 2. ROW LEVEL SECURITY (RLS)
-- ----------------------------------------------------------------------------

ALTER TABLE public.sd_anytimers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sd_anytimer_correcties ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sd_bak_soorten ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sd_bak_tijden ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS sd_anytimers_select_all ON public.sd_anytimers;
CREATE POLICY sd_anytimers_select_all ON public.sd_anytimers
  FOR SELECT TO anon, authenticated
  USING (true);

DROP POLICY IF EXISTS sd_anytimers_admin_write ON public.sd_anytimers;
CREATE POLICY sd_anytimers_admin_write ON public.sd_anytimers
  FOR ALL TO authenticated
  USING (public.sd_is_admin())
  WITH CHECK (public.sd_is_admin());

DROP POLICY IF EXISTS sd_anytimer_correcties_admin_all ON public.sd_anytimer_correcties;
CREATE POLICY sd_anytimer_correcties_admin_all ON public.sd_anytimer_correcties
  FOR ALL TO authenticated
  USING (public.sd_is_admin())
  WITH CHECK (public.sd_is_admin());

DROP POLICY IF EXISTS sd_bak_soorten_select_all ON public.sd_bak_soorten;
CREATE POLICY sd_bak_soorten_select_all ON public.sd_bak_soorten
  FOR SELECT TO anon, authenticated
  USING (true);

DROP POLICY IF EXISTS sd_bak_soorten_admin_write ON public.sd_bak_soorten;
CREATE POLICY sd_bak_soorten_admin_write ON public.sd_bak_soorten
  FOR ALL TO authenticated
  USING (public.sd_is_admin())
  WITH CHECK (public.sd_is_admin());

DROP POLICY IF EXISTS sd_bak_tijden_select_all ON public.sd_bak_tijden;
CREATE POLICY sd_bak_tijden_select_all ON public.sd_bak_tijden
  FOR SELECT TO anon, authenticated
  USING (true);

DROP POLICY IF EXISTS sd_bak_tijden_admin_write ON public.sd_bak_tijden;
CREATE POLICY sd_bak_tijden_admin_write ON public.sd_bak_tijden
  FOR ALL TO authenticated
  USING (public.sd_is_admin())
  WITH CHECK (public.sd_is_admin());

-- 3. RPC-FUNCTIES: ANYTIMERS (Telefoon, iPad & Admin)
-- ----------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.sd_get_anytimers_state()
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_huisgenoten jsonb;
  v_anytimers jsonb;
  v_correcties jsonb := '[]'::jsonb;
  v_is_admin boolean := public.sd_is_admin();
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
  FROM public.sd_huisgenoten h;

  SELECT COALESCE(jsonb_agg(
    to_jsonb(a) ORDER BY a.aangemaakt_op ASC, a.id ASC
  ), '[]'::jsonb)
  INTO v_anytimers
  FROM public.sd_anytimers a
  WHERE a.status IN ('beschikbaar', 'ingezet');

  IF v_is_admin THEN
    SELECT COALESCE(jsonb_agg(to_jsonb(c) ORDER BY c.aangepast_op DESC), '[]'::jsonb)
    INTO v_correcties
    FROM (
      SELECT * FROM public.sd_anytimer_correcties
      ORDER BY aangepast_op DESC
      LIMIT 40
    ) c;
  END IF;

  RETURN jsonb_build_object(
    'server_now', now(),
    'huisgenoten', v_huisgenoten,
    'anytimers', v_anytimers,
    'correcties', v_correcties
  );
END;
$$;

-- Telefoon: anytimer erbij (voor jezelf als houder)
CREATE OR REPLACE FUNCTION public.sd_anytimer_add(
  p_op_id uuid,
  p_reden text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_mijn_id uuid := public.sd_current_huisgenoot_id();
  v_op public.sd_huisgenoten%ROWTYPE;
  v_reden text := NULLIF(trim(COALESCE(p_reden, '')), '');
  v_row public.sd_anytimers%ROWTYPE;
BEGIN
  IF v_mijn_id IS NULL THEN
    RAISE EXCEPTION 'Log eerst in als huisgenoot om een anytimer toe te voegen.';
  END IF;

  IF p_op_id IS NULL THEN
    RAISE EXCEPTION 'Kies een huisgenoot.';
  END IF;

  IF p_op_id = v_mijn_id THEN
    RAISE EXCEPTION 'Je kunt geen anytimer op jezelf hebben.';
  END IF;

  SELECT * INTO v_op FROM public.sd_huisgenoten WHERE id = p_op_id AND actief = true;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Kies een actieve huisgenoot.';
  END IF;

  IF v_reden IS NOT NULL AND char_length(v_reden) > 60 THEN
    RAISE EXCEPTION 'Reden mag maximaal 60 tekens zijn.';
  END IF;

  INSERT INTO public.sd_anytimers (houder_id, op_id, status, reden, aangemaakt_door, bron)
  VALUES (v_mijn_id, p_op_id, 'beschikbaar', v_reden, v_mijn_id, 'telefoon')
  RETURNING * INTO v_row;

  RETURN to_jsonb(v_row);
END;
$$;

-- Telefoon / Admin: beschikbare anytimer verwijderen
CREATE OR REPLACE FUNCTION public.sd_anytimer_delete(p_anytimer_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_mijn_id uuid := public.sd_current_huisgenoot_id();
  v_is_admin boolean := public.sd_is_admin();
  v_row public.sd_anytimers%ROWTYPE;
BEGIN
  IF v_mijn_id IS NULL AND NOT v_is_admin THEN
    RAISE EXCEPTION 'Log eerst in om een anytimer te verwijderen.';
  END IF;

  SELECT * INTO v_row FROM public.sd_anytimers WHERE id = p_anytimer_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Anytimer niet gevonden.';
  END IF;

  IF NOT v_is_admin AND v_row.houder_id <> v_mijn_id THEN
    RAISE EXCEPTION 'Alleen de houder of de admin mag deze anytimer verwijderen.';
  END IF;

  IF v_row.status <> 'beschikbaar' THEN
    RAISE EXCEPTION 'Alleen een beschikbare anytimer kan worden verwijderd.';
  END IF;

  DELETE FROM public.sd_anytimers WHERE id = p_anytimer_id;
  RETURN jsonb_build_object('deleted_id', p_anytimer_id);
END;
$$;

-- Telefoon: één beschikbare anytimer op een persoon inzetten
CREATE OR REPLACE FUNCTION public.sd_anytimer_inzetten_op(p_op_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_mijn_id uuid := public.sd_current_huisgenoot_id();
  v_now timestamptz := now();
  v_row public.sd_anytimers%ROWTYPE;
BEGIN
  IF v_mijn_id IS NULL THEN
    RAISE EXCEPTION 'Log eerst in als huisgenoot om een anytimer in te zetten.';
  END IF;

  SELECT * INTO v_row
  FROM public.sd_anytimers
  WHERE houder_id = v_mijn_id
    AND op_id = p_op_id
    AND status = 'beschikbaar'
  ORDER BY aangemaakt_op ASC, id ASC
  LIMIT 1
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Geen beschikbare anytimer op deze huisgenoot gevonden.';
  END IF;

  UPDATE public.sd_anytimers
  SET status = 'ingezet', ingezet_op = v_now
  WHERE id = v_row.id
  RETURNING * INTO v_row;

  RETURN to_jsonb(v_row);
END;
$$;

-- Telefoon / Admin: ingezette anytimer afronden of annuleren
CREATE OR REPLACE FUNCTION public.sd_anytimer_set_status(
  p_anytimer_id uuid,
  p_actie text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_mijn_id uuid := public.sd_current_huisgenoot_id();
  v_is_admin boolean := public.sd_is_admin();
  v_now timestamptz := now();
  v_row public.sd_anytimers%ROWTYPE;
BEGIN
  IF v_mijn_id IS NULL AND NOT v_is_admin THEN
    RAISE EXCEPTION 'Log eerst in om een anytimer bij te werken.';
  END IF;

  IF p_actie NOT IN ('afronden', 'annuleren') THEN
    RAISE EXCEPTION 'Ongeldige actie (gebruik afronden of annuleren).';
  END IF;

  SELECT * INTO v_row FROM public.sd_anytimers WHERE id = p_anytimer_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Anytimer niet gevonden.';
  END IF;

  IF NOT v_is_admin AND v_row.houder_id <> v_mijn_id THEN
    RAISE EXCEPTION 'Alleen de houder of de admin mag deze anytimer aanpassen.';
  END IF;

  IF v_row.status <> 'ingezet' THEN
    RAISE EXCEPTION 'Alleen een ingezette anytimer kan worden afgerond of geannuleerd.';
  END IF;

  IF p_actie = 'afronden' THEN
    UPDATE public.sd_anytimers
    SET status = 'afgerond', afgerond_op = v_now
    WHERE id = p_anytimer_id
    RETURNING * INTO v_row;
  ELSE
    UPDATE public.sd_anytimers
    SET status = 'beschikbaar', ingezet_op = NULL
    WHERE id = p_anytimer_id
    RETURNING * INTO v_row;
  END IF;

  RETURN to_jsonb(v_row);
END;
$$;

-- Huis-iPad Anytimers (zonder login, met p_houder_id, bron = 'ipad') (L3, L7)
CREATE OR REPLACE FUNCTION public.sd_ipad_anytimer_add(
  p_houder_id uuid,
  p_op_id uuid,
  p_reden text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_houder public.sd_huisgenoten%ROWTYPE;
  v_op public.sd_huisgenoten%ROWTYPE;
  v_reden text := NULLIF(trim(COALESCE(p_reden, '')), '');
  v_row public.sd_anytimers%ROWTYPE;
BEGIN
  IF p_houder_id IS NULL OR p_op_id IS NULL THEN
    RAISE EXCEPTION 'Kies zowel jezelf als de andere huisgenoot.';
  END IF;
  IF p_houder_id = p_op_id THEN
    RAISE EXCEPTION 'Je kunt geen anytimer op jezelf hebben.';
  END IF;

  SELECT * INTO v_houder FROM public.sd_huisgenoten WHERE id = p_houder_id AND actief = true;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Houder niet gevonden of niet actief.';
  END IF;

  SELECT * INTO v_op FROM public.sd_huisgenoten WHERE id = p_op_id AND actief = true;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Kies een actieve huisgenoot.';
  END IF;

  IF v_reden IS NOT NULL AND char_length(v_reden) > 60 THEN
    RAISE EXCEPTION 'Reden mag maximaal 60 tekens zijn.';
  END IF;

  INSERT INTO public.sd_anytimers (houder_id, op_id, status, reden, aangemaakt_door, bron)
  VALUES (v_houder.id, v_op.id, 'beschikbaar', v_reden, v_houder.id, 'ipad')
  RETURNING * INTO v_row;

  RETURN to_jsonb(v_row);
END;
$$;

CREATE OR REPLACE FUNCTION public.sd_ipad_anytimer_delete(
  p_houder_id uuid,
  p_anytimer_id uuid
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_houder public.sd_huisgenoten%ROWTYPE;
  v_row public.sd_anytimers%ROWTYPE;
BEGIN
  SELECT * INTO v_houder FROM public.sd_huisgenoten WHERE id = p_houder_id AND actief = true;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Kies eerst wie je bent.';
  END IF;

  SELECT * INTO v_row FROM public.sd_anytimers WHERE id = p_anytimer_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Anytimer niet gevonden.';
  END IF;

  IF v_row.houder_id <> v_houder.id THEN
    RAISE EXCEPTION 'Alleen de houder mag deze anytimer verwijderen.';
  END IF;

  IF v_row.status <> 'beschikbaar' THEN
    RAISE EXCEPTION 'Alleen een beschikbare anytimer kan worden verwijderd.';
  END IF;

  DELETE FROM public.sd_anytimers WHERE id = p_anytimer_id;
  RETURN jsonb_build_object('deleted_id', p_anytimer_id);
END;
$$;

CREATE OR REPLACE FUNCTION public.sd_ipad_anytimer_inzetten_op(
  p_houder_id uuid,
  p_op_id uuid
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_houder public.sd_huisgenoten%ROWTYPE;
  v_now timestamptz := now();
  v_row public.sd_anytimers%ROWTYPE;
BEGIN
  SELECT * INTO v_houder FROM public.sd_huisgenoten WHERE id = p_houder_id AND actief = true;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Kies eerst wie je bent.';
  END IF;

  SELECT * INTO v_row
  FROM public.sd_anytimers
  WHERE houder_id = v_houder.id
    AND op_id = p_op_id
    AND status = 'beschikbaar'
  ORDER BY aangemaakt_op ASC, id ASC
  LIMIT 1
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Geen beschikbare anytimer op deze huisgenoot gevonden.';
  END IF;

  UPDATE public.sd_anytimers
  SET status = 'ingezet', ingezet_op = v_now
  WHERE id = v_row.id
  RETURNING * INTO v_row;

  RETURN to_jsonb(v_row);
END;
$$;

CREATE OR REPLACE FUNCTION public.sd_ipad_anytimer_set_status(
  p_houder_id uuid,
  p_anytimer_id uuid,
  p_actie text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_houder public.sd_huisgenoten%ROWTYPE;
  v_now timestamptz := now();
  v_row public.sd_anytimers%ROWTYPE;
BEGIN
  SELECT * INTO v_houder FROM public.sd_huisgenoten WHERE id = p_houder_id AND actief = true;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Kies eerst wie je bent.';
  END IF;

  IF p_actie NOT IN ('afronden', 'annuleren') THEN
    RAISE EXCEPTION 'Ongeldige actie.';
  END IF;

  SELECT * INTO v_row FROM public.sd_anytimers WHERE id = p_anytimer_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Anytimer niet gevonden.';
  END IF;

  IF v_row.houder_id <> v_houder.id THEN
    RAISE EXCEPTION 'Alleen de houder mag deze anytimer aanpassen.';
  END IF;

  IF v_row.status <> 'ingezet' THEN
    RAISE EXCEPTION 'Alleen een ingezette anytimer kan worden afgerond of geannuleerd.';
  END IF;

  IF p_actie = 'afronden' THEN
    UPDATE public.sd_anytimers
    SET status = 'afgerond', afgerond_op = v_now
    WHERE id = p_anytimer_id
    RETURNING * INTO v_row;
  ELSE
    UPDATE public.sd_anytimers
    SET status = 'beschikbaar', ingezet_op = NULL
    WHERE id = p_anytimer_id
    RETURNING * INTO v_row;
  END IF;

  RETURN to_jsonb(v_row);
END;
$$;

-- Admin: aantal beschikbare anytimers per paar instellen + loggen (M1, M2)
CREATE OR REPLACE FUNCTION public.sd_admin_set_anytimer_aantal(
  p_houder_id uuid,
  p_op_id uuid,
  p_nieuw_aantal integer,
  p_notitie text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_now timestamptz := now();
  v_oud_aantal integer := 0;
  v_diff integer := 0;
  v_email text;
  v_i integer;
BEGIN
  IF NOT public.sd_is_admin() THEN
    RAISE EXCEPTION 'Alleen de admin mag dit aanpassen.';
  END IF;

  IF p_houder_id IS NULL OR p_op_id IS NULL OR p_houder_id = p_op_id THEN
    RAISE EXCEPTION 'Ongeldig paar gekozen.';
  END IF;

  IF p_nieuw_aantal IS NULL OR p_nieuw_aantal < 0 OR p_nieuw_aantal > 200 THEN
    RAISE EXCEPTION 'Aantal moet tussen 0 en 200 liggen.';
  END IF;

  IF NOT EXISTS (SELECT 1 FROM public.sd_huisgenoten WHERE id = p_houder_id)
     OR NOT EXISTS (SELECT 1 FROM public.sd_huisgenoten WHERE id = p_op_id) THEN
    RAISE EXCEPTION 'Huisgenoot niet gevonden.';
  END IF;

  SELECT COUNT(*)::integer
  INTO v_oud_aantal
  FROM public.sd_anytimers
  WHERE houder_id = p_houder_id AND op_id = p_op_id AND status = 'beschikbaar';

  IF v_oud_aantal = p_nieuw_aantal THEN
    RETURN jsonb_build_object('oud_aantal', v_oud_aantal, 'nieuw_aantal', p_nieuw_aantal, 'gewijzigd', false);
  END IF;

  IF p_nieuw_aantal > v_oud_aantal THEN
    v_diff := p_nieuw_aantal - v_oud_aantal;
    FOR v_i IN 1..v_diff LOOP
      INSERT INTO public.sd_anytimers (houder_id, op_id, status, reden, aangemaakt_door, bron, aangemaakt_op)
      VALUES (p_houder_id, p_op_id, 'beschikbaar', NULLIF(left(trim(COALESCE(p_notitie, '')), 60), ''), NULL, 'admin', v_now);
    END LOOP;
  ELSE
    v_diff := v_oud_aantal - p_nieuw_aantal;
    DELETE FROM public.sd_anytimers
    WHERE id IN (
      SELECT id FROM public.sd_anytimers
      WHERE houder_id = p_houder_id AND op_id = p_op_id AND status = 'beschikbaar'
      ORDER BY aangemaakt_op DESC, id DESC
      LIMIT v_diff
    );
  END IF;

  SELECT email INTO v_email FROM public.sd_admins WHERE user_id = auth.uid() LIMIT 1;

  INSERT INTO public.sd_anytimer_correcties (
    houder_id, op_id, oud_aantal, nieuw_aantal, aangepast_door_email, notitie, aangepast_op
  )
  VALUES (
    p_houder_id, p_op_id, v_oud_aantal, p_nieuw_aantal,
    COALESCE(v_email, 'admin'),
    NULLIF(trim(COALESCE(p_notitie, '')), ''),
    v_now
  );

  RETURN jsonb_build_object(
    'oud_aantal', v_oud_aantal,
    'nieuw_aantal', p_nieuw_aantal,
    'gewijzigd', true
  );
END;
$$;

-- 4. RPC-FUNCTIES: BAK-TIJDEN & SOORTEN (Telefoon, iPad & Admin)
-- ----------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.sd_get_bak_state()
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_huisgenoten jsonb;
  v_soorten jsonb;
  v_tijden jsonb;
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
  FROM public.sd_huisgenoten h;

  SELECT COALESCE(jsonb_agg(
    to_jsonb(s) ORDER BY s.volgorde ASC, s.created_at ASC, s.naam ASC
  ), '[]'::jsonb)
  INTO v_soorten
  FROM public.sd_bak_soorten s;

  SELECT COALESCE(jsonb_agg(
    to_jsonb(t) ORDER BY t.aangemaakt_op ASC, t.id ASC
  ), '[]'::jsonb)
  INTO v_tijden
  FROM public.sd_bak_tijden t
  WHERE t.verwijderd_op IS NULL;

  RETURN jsonb_build_object(
    'server_now', now(),
    'huisgenoten', v_huisgenoten,
    'soorten', v_soorten,
    'tijden', v_tijden
  );
END;
$$;

-- Telefoon / Admin: bak-tijd toevoegen
CREATE OR REPLACE FUNCTION public.sd_bak_add_tijd(
  p_soort_id uuid,
  p_huisgenoot_id uuid,
  p_tienden integer
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_mijn_id uuid := public.sd_current_huisgenoot_id();
  v_is_admin boolean := public.sd_is_admin();
  v_soort public.sd_bak_soorten%ROWTYPE;
  v_hg public.sd_huisgenoten%ROWTYPE;
  v_row public.sd_bak_tijden%ROWTYPE;
BEGIN
  IF v_mijn_id IS NULL AND NOT v_is_admin THEN
    RAISE EXCEPTION 'Log eerst in om een bak-tijd op te slaan.';
  END IF;

  IF p_tienden IS NULL OR p_tienden <= 0 OR p_tienden >= 36000 THEN
    RAISE EXCEPTION 'Tijd moet groter dan 0 zijn en onder de 60 minuten blijven.';
  END IF;

  SELECT * INTO v_soort FROM public.sd_bak_soorten WHERE id = p_soort_id AND actief = true;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Bak-soort niet gevonden of verborgen.';
  END IF;

  SELECT * INTO v_hg FROM public.sd_huisgenoten WHERE id = p_huisgenoot_id AND actief = true;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Kies een actieve huisgenoot.';
  END IF;

  INSERT INTO public.sd_bak_tijden (
    soort_id, huisgenoot_id, tienden, ingevoerd_door, bron
  )
  VALUES (
    v_soort.id, v_hg.id, p_tienden, v_mijn_id,
    CASE WHEN v_mijn_id IS NULL AND v_is_admin THEN 'admin' ELSE 'telefoon' END
  )
  RETURNING * INTO v_row;

  RETURN to_jsonb(v_row);
END;
$$;

-- Telefoon / Admin: bak-tijd zacht verwijderen (Eis J6, M6)
CREATE OR REPLACE FUNCTION public.sd_bak_delete_tijd(p_tijd_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_mijn_id uuid := public.sd_current_huisgenoot_id();
  v_is_admin boolean := public.sd_is_admin();
  v_now timestamptz := now();
  v_row public.sd_bak_tijden%ROWTYPE;
BEGIN
  IF v_mijn_id IS NULL AND NOT v_is_admin THEN
    RAISE EXCEPTION 'Alleen wie de tijd invoerde of de admin mag deze verwijderen.';
  END IF;

  SELECT * INTO v_row FROM public.sd_bak_tijden WHERE id = p_tijd_id AND verwijderd_op IS NULL FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Bak-tijd niet gevonden of al verwijderd.';
  END IF;

  IF NOT v_is_admin AND (v_mijn_id IS NULL OR v_row.ingevoerd_door IS DISTINCT FROM v_mijn_id) THEN
    RAISE EXCEPTION 'Alleen wie de tijd invoerde of de admin mag deze verwijderen.';
  END IF;

  UPDATE public.sd_bak_tijden
  SET verwijderd_op = v_now
  WHERE id = p_tijd_id
  RETURNING * INTO v_row;

  RETURN to_jsonb(v_row);
END;
$$;

-- Huis-iPad: bak-tijd toevoegen zonder login (L4, L7)
CREATE OR REPLACE FUNCTION public.sd_ipad_bak_add_tijd(
  p_soort_id uuid,
  p_huisgenoot_id uuid,
  p_tienden integer
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_soort public.sd_bak_soorten%ROWTYPE;
  v_hg public.sd_huisgenoten%ROWTYPE;
  v_row public.sd_bak_tijden%ROWTYPE;
BEGIN
  IF p_tienden IS NULL OR p_tienden <= 0 OR p_tienden >= 36000 THEN
    RAISE EXCEPTION 'Tijd moet groter dan 0 zijn en onder de 60 minuten blijven.';
  END IF;

  SELECT * INTO v_soort FROM public.sd_bak_soorten WHERE id = p_soort_id AND actief = true;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Bak-soort niet gevonden of verborgen.';
  END IF;

  SELECT * INTO v_hg FROM public.sd_huisgenoten WHERE id = p_huisgenoot_id AND actief = true;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Kies een actieve huisgenoot.';
  END IF;

  INSERT INTO public.sd_bak_tijden (
    soort_id, huisgenoot_id, tienden, ingevoerd_door, bron
  )
  VALUES (
    v_soort.id, v_hg.id, p_tienden, NULL, 'ipad'
  )
  RETURNING * INTO v_row;

  RETURN to_jsonb(v_row);
END;
$$;

-- Huis-iPad: net ingevoerde tijd binnen 60 seconden ongedaan maken (L5)
CREATE OR REPLACE FUNCTION public.sd_ipad_bak_undo_tijd(p_tijd_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_now timestamptz := now();
  v_row public.sd_bak_tijden%ROWTYPE;
BEGIN
  SELECT * INTO v_row
  FROM public.sd_bak_tijden
  WHERE id = p_tijd_id AND verwijderd_op IS NULL
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Tijd niet gevonden of al ongedaan gemaakt.';
  END IF;

  IF v_row.bron <> 'ipad' THEN
    RAISE EXCEPTION 'Alleen een tijd van de huis-iPad kan hier ongedaan worden gemaakt.';
  END IF;

  IF (v_now - v_row.aangemaakt_op) > interval '60 seconds' THEN
    RAISE EXCEPTION 'Te laat: ongedaan maken op de iPad kan alleen binnen 60 seconden.';
  END IF;

  UPDATE public.sd_bak_tijden
  SET verwijderd_op = v_now
  WHERE id = p_tijd_id
  RETURNING * INTO v_row;

  RETURN to_jsonb(v_row);
END;
$$;

-- Admin: bak-soort toevoegen (M3, M5)
CREATE OR REPLACE FUNCTION public.sd_admin_add_bak_soort(
  p_naam text,
  p_invoertype text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_clean text := trim(COALESCE(p_naam, ''));
  v_max_order integer := 0;
  v_row public.sd_bak_soorten%ROWTYPE;
BEGIN
  IF NOT public.sd_is_admin() THEN
    RAISE EXCEPTION 'Alleen de admin mag bak-soorten toevoegen.';
  END IF;

  IF char_length(v_clean) = 0 THEN
    RAISE EXCEPTION 'Naam is verplicht.';
  END IF;

  IF char_length(v_clean) > 30 THEN
    RAISE EXCEPTION 'Naam mag maximaal 30 tekens zijn.';
  END IF;

  IF p_invoertype NOT IN ('seconden', 'minuten_seconden') THEN
    RAISE EXCEPTION 'Ongeldig invoertype.';
  END IF;

  IF EXISTS (SELECT 1 FROM public.sd_bak_soorten WHERE lower(trim(naam)) = lower(v_clean)) THEN
    RAISE EXCEPTION 'Er bestaat al een soort met deze naam.';
  END IF;

  SELECT COALESCE(MAX(volgorde), 0) INTO v_max_order FROM public.sd_bak_soorten;

  INSERT INTO public.sd_bak_soorten (naam, invoertype, volgorde, actief)
  VALUES (v_clean, p_invoertype, v_max_order + 1, true)
  RETURNING * INTO v_row;

  RETURN to_jsonb(v_row);
END;
$$;

-- Admin: bak-soort verbergen of herstellen (M4)
CREATE OR REPLACE FUNCTION public.sd_admin_set_bak_soort_actief(
  p_soort_id uuid,
  p_actief boolean
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_row public.sd_bak_soorten%ROWTYPE;
BEGIN
  IF NOT public.sd_is_admin() THEN
    RAISE EXCEPTION 'Alleen de admin mag bak-soorten wijzigen.';
  END IF;

  UPDATE public.sd_bak_soorten
  SET actief = COALESCE(p_actief, true), updated_at = now()
  WHERE id = p_soort_id
  RETURNING * INTO v_row;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Bak-soort niet gevonden.';
  END IF;

  RETURN to_jsonb(v_row);
END;
$$;

-- Admin: volgorde bak-soorten wijzigen (M5)
CREATE OR REPLACE FUNCTION public.sd_admin_reorder_bak_soorten(p_soort_ids uuid[])
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_idx integer := 0;
  v_id uuid;
BEGIN
  IF NOT public.sd_is_admin() THEN
    RAISE EXCEPTION 'Alleen de admin mag de volgorde wijzigen.';
  END IF;

  IF p_soort_ids IS NULL OR array_length(p_soort_ids, 1) IS NULL THEN
    RAISE EXCEPTION 'Geen soorten meegegeven.';
  END IF;

  FOREACH v_id IN ARRAY p_soort_ids LOOP
    v_idx := v_idx + 1;
    UPDATE public.sd_bak_soorten
    SET volgorde = v_idx, updated_at = now()
    WHERE id = v_id;
  END LOOP;

  RETURN jsonb_build_object('ok', true, 'count', v_idx);
END;
$$;

-- 5. GRANTS & REALTIME
-- ----------------------------------------------------------------------------

REVOKE ALL ON FUNCTION public.sd_get_anytimers_state() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.sd_get_anytimers_state() TO anon, authenticated, service_role;

REVOKE ALL ON FUNCTION public.sd_anytimer_add(uuid, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.sd_anytimer_add(uuid, text) TO anon, authenticated, service_role;

REVOKE ALL ON FUNCTION public.sd_anytimer_delete(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.sd_anytimer_delete(uuid) TO anon, authenticated, service_role;

REVOKE ALL ON FUNCTION public.sd_anytimer_inzetten_op(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.sd_anytimer_inzetten_op(uuid) TO anon, authenticated, service_role;

REVOKE ALL ON FUNCTION public.sd_anytimer_set_status(uuid, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.sd_anytimer_set_status(uuid, text) TO anon, authenticated, service_role;

REVOKE ALL ON FUNCTION public.sd_ipad_anytimer_add(uuid, uuid, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.sd_ipad_anytimer_add(uuid, uuid, text) TO anon, authenticated, service_role;

REVOKE ALL ON FUNCTION public.sd_ipad_anytimer_delete(uuid, uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.sd_ipad_anytimer_delete(uuid, uuid) TO anon, authenticated, service_role;

REVOKE ALL ON FUNCTION public.sd_ipad_anytimer_inzetten_op(uuid, uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.sd_ipad_anytimer_inzetten_op(uuid, uuid) TO anon, authenticated, service_role;

REVOKE ALL ON FUNCTION public.sd_ipad_anytimer_set_status(uuid, uuid, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.sd_ipad_anytimer_set_status(uuid, uuid, text) TO anon, authenticated, service_role;

REVOKE ALL ON FUNCTION public.sd_admin_set_anytimer_aantal(uuid, uuid, integer, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.sd_admin_set_anytimer_aantal(uuid, uuid, integer, text) TO authenticated, service_role;

REVOKE ALL ON FUNCTION public.sd_get_bak_state() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.sd_get_bak_state() TO anon, authenticated, service_role;

REVOKE ALL ON FUNCTION public.sd_bak_add_tijd(uuid, uuid, integer) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.sd_bak_add_tijd(uuid, uuid, integer) TO anon, authenticated, service_role;

REVOKE ALL ON FUNCTION public.sd_bak_delete_tijd(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.sd_bak_delete_tijd(uuid) TO anon, authenticated, service_role;

REVOKE ALL ON FUNCTION public.sd_ipad_bak_add_tijd(uuid, uuid, integer) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.sd_ipad_bak_add_tijd(uuid, uuid, integer) TO anon, authenticated, service_role;

REVOKE ALL ON FUNCTION public.sd_ipad_bak_undo_tijd(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.sd_ipad_bak_undo_tijd(uuid) TO anon, authenticated, service_role;

REVOKE ALL ON FUNCTION public.sd_admin_add_bak_soort(text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.sd_admin_add_bak_soort(text, text) TO authenticated, service_role;

REVOKE ALL ON FUNCTION public.sd_admin_set_bak_soort_actief(uuid, boolean) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.sd_admin_set_bak_soort_actief(uuid, boolean) TO authenticated, service_role;

REVOKE ALL ON FUNCTION public.sd_admin_reorder_bak_soorten(uuid[]) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.sd_admin_reorder_bak_soorten(uuid[]) TO authenticated, service_role;

DO $$
DECLARE
  v_tbl text;
BEGIN
  IF EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime') THEN
    FOREACH v_tbl IN ARRAY ARRAY[
      'sd_anytimers',
      'sd_anytimer_correcties',
      'sd_bak_soorten',
      'sd_bak_tijden'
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
