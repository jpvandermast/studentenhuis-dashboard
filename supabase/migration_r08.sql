-- ============================================================================
-- Huize Simba — Migratie Ronde 08
-- Onderdelen:
--   A/B. Taken los van elkaar & vuilnis twee keer per week (maandag + vrijdag)
--   C.   Zaterdagmelding voor open vrijdagbeurt (soort 'zaterdag_vuilnis')
--   D.   Prijs met ingangsdatum, preview, undo en prijsgeschiedenis
--
-- STRIKT ADDITIEF, IDEMPOTENT EN ACHTERWAARTS COMPATIBEL:
-- - Alleen sd_-objecten, RLS aan op alle tabellen
-- - Raakt geen tabellen van de studiewebsite en geen Auth-instellingen
-- - Raakt sd_close_month niet aan
-- - NIET uitvoeren door Antigravity; Claude Code voert dit uit na controle
-- ============================================================================

BEGIN;

-- 1. NIEUWE TABELLEN & INDEXEN
-- ----------------------------------------------------------------------------

-- 1a. Status per taak én beurt (enkel | maandag | vrijdag)
CREATE TABLE IF NOT EXISTS public.sd_taak_beurt_statussen (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  week_maandag date NOT NULL,
  taak_id uuid NOT NULL REFERENCES public.sd_huistaken(id) ON DELETE CASCADE,
  beurt text NOT NULL CHECK (beurt IN ('enkel', 'maandag', 'vrijdag')),
  status text NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'gedaan', 'vrijgesteld', 'gedaan_door_ander')),
  gedaan_door_huisgenoot_id uuid REFERENCES public.sd_huisgenoten(id) ON DELETE SET NULL,
  bron text NOT NULL DEFAULT 'telefoon' CHECK (bron IN ('telefoon', 'tablet', 'checker', 'admin')),
  notitie text,
  afgevinkt_op timestamptz,
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (week_maandag, taak_id, beurt)
);

CREATE INDEX IF NOT EXISTS sd_taak_beurt_statussen_week_idx
  ON public.sd_taak_beurt_statussen (week_maandag, taak_id);

-- 1b. Prijswijzigingen met ingangsdatum en snapshot voor ongedaan maken
CREATE TABLE IF NOT EXISTS public.sd_prijswijzigingen (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  volgnummer bigint GENERATED ALWAYS AS IDENTITY NOT NULL,
  product_id uuid NOT NULL REFERENCES public.sd_producten(id) ON DELETE CASCADE,
  oude_prijs_centen integer NOT NULL CHECK (oude_prijs_centen >= 0 AND oude_prijs_centen <= 100000),
  nieuwe_prijs_centen integer NOT NULL CHECK (nieuwe_prijs_centen >= 0 AND nieuwe_prijs_centen <= 100000),
  geldt_vanaf timestamptz NOT NULL,
  oude_turf_prijzen jsonb NOT NULL DEFAULT '[]'::jsonb,
  aangemaakt_op timestamptz NOT NULL DEFAULT now(),
  ongedaan_op timestamptz
);

CREATE INDEX IF NOT EXISTS sd_prijswijzigingen_prod_idx
  ON public.sd_prijswijzigingen (product_id, volgnummer DESC);

-- 2. RLS & REALTIME
-- ----------------------------------------------------------------------------

ALTER TABLE public.sd_taak_beurt_statussen ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS sd_taak_beurt_statussen_select_all ON public.sd_taak_beurt_statussen;
CREATE POLICY sd_taak_beurt_statussen_select_all ON public.sd_taak_beurt_statussen
  FOR SELECT TO anon, authenticated
  USING (true);

DROP POLICY IF EXISTS sd_taak_beurt_statussen_admin_write ON public.sd_taak_beurt_statussen;
CREATE POLICY sd_taak_beurt_statussen_admin_write ON public.sd_taak_beurt_statussen
  FOR ALL TO authenticated
  USING (public.sd_is_admin())
  WITH CHECK (public.sd_is_admin());

ALTER TABLE public.sd_prijswijzigingen ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS sd_prijswijzigingen_admin_select ON public.sd_prijswijzigingen;
CREATE POLICY sd_prijswijzigingen_admin_select ON public.sd_prijswijzigingen
  FOR SELECT TO authenticated
  USING (public.sd_is_admin());

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime') THEN
    IF NOT EXISTS (
      SELECT 1 FROM pg_publication_tables
      WHERE pubname = 'supabase_realtime'
        AND schemaname = 'public'
        AND tablename = 'sd_taak_beurt_statussen'
    ) THEN
      ALTER PUBLICATION supabase_realtime ADD TABLE public.sd_taak_beurt_statussen;
    END IF;
  END IF;
END;
$$;

-- 3. MELDINGSOORT UITBREIDEN MET 'zaterdag_vuilnis'
-- ----------------------------------------------------------------------------

ALTER TABLE public.sd_melding_logs
  DROP CONSTRAINT IF EXISTS sd_melding_logs_soort_check;
ALTER TABLE public.sd_melding_logs
  ADD CONSTRAINT sd_melding_logs_soort_check
  CHECK (soort IN (
    'maandag', 'dinsdag_herinnering', 'vrijdag_vuilnis', 'zaterdag_vuilnis',
    'afgevinkt_checker', 'ruil', 'ruil_ongedaan',
    'ruilverzoek', 'ruil_goedgekeurd', 'ruil_afgewezen', 'ruil_admin', 'test'
  ));

-- 4. INTERNE HULPFUNCTIES (STARTWEEK, ROOSTER-EIGENAREN, DAGREGELS)
-- ----------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.sd_r08_startweek()
RETURNS date
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT NULLIF(waarde #>> '{}', '')::date
  FROM public.sd_instellingen
  WHERE sleutel = 'r08_startweek'
  LIMIT 1;
$$;

-- Berekent (taak_id, huisgenoot_id) exact gelijk aan computeWeekAssignments in rooster-engine.js
CREATE OR REPLACE FUNCTION public.sd_r08_taak_eigenaren(p_week_maandag date)
RETURNS TABLE(taak_id uuid, huisgenoot_id uuid)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_start_monday date;
  v_order_ids uuid[];
  v_taken_ids uuid[];
  v_assigned uuid[];
  v_n integer;
  v_w integer;
  v_r integer;
  v_person_idx integer;
  v_idx_a integer;
  v_idx_b integer;
  v_tmp uuid;
  v_vr record;
  v_wr record;
  v_ov record;
  v_row_idx integer;
BEGIN
  SELECT c.start_maandag, c.huisgenoot_volgorde
  INTO v_start_monday, v_order_ids
  FROM public.sd_rooster_config c
  WHERE c.id = 1;

  SELECT array_agg(t.id ORDER BY t.volgorde ASC)
  INTO v_taken_ids
  FROM public.sd_huistaken t;

  v_n := LEAST(
    COALESCE(array_length(v_order_ids, 1), 0),
    COALESCE(array_length(v_taken_ids, 1), 0)
  );

  IF v_n = 0 OR v_start_monday IS NULL OR p_week_maandag IS NULL THEN
    RETURN;
  END IF;

  v_w := ((p_week_maandag - v_start_monday) / 7)::integer;

  -- 1. Zuivere diagonaal
  v_assigned := ARRAY[]::uuid[];
  FOR v_r IN 0..(v_n - 1) LOOP
    v_person_idx := (((v_r - v_w) % v_n) + v_n) % v_n;
    v_assigned := array_append(v_assigned, v_order_ids[v_person_idx + 1]);
  END LOOP;

  -- 2. Vaste ruilen (actief en week >= vanaf_week, op created_at)
  FOR v_vr IN
    SELECT vr.huisgenoot_a_id, vr.huisgenoot_b_id
    FROM public.sd_vaste_ruilen vr
    WHERE vr.actief = true
      AND (vr.vanaf_week IS NULL OR p_week_maandag >= vr.vanaf_week)
    ORDER BY vr.created_at ASC
  LOOP
    v_idx_a := array_position(v_assigned, v_vr.huisgenoot_a_id);
    v_idx_b := array_position(v_assigned, v_vr.huisgenoot_b_id);
    IF v_idx_a IS NOT NULL AND v_idx_b IS NOT NULL AND v_idx_a <> v_idx_b THEN
      v_tmp := v_assigned[v_idx_a];
      v_assigned[v_idx_a] := v_assigned[v_idx_b];
      v_assigned[v_idx_b] := v_tmp;
    END IF;
  END LOOP;

  -- 3. Losse weekruilen (niet ongedaan, op created_at)
  FOR v_wr IN
    SELECT wr.huisgenoot_a_id, wr.huisgenoot_b_id
    FROM public.sd_taak_ruilen wr
    WHERE wr.ongedaan_op IS NULL
      AND wr.week_maandag = p_week_maandag
    ORDER BY wr.created_at ASC
  LOOP
    v_idx_a := array_position(v_assigned, v_wr.huisgenoot_a_id);
    v_idx_b := array_position(v_assigned, v_wr.huisgenoot_b_id);
    IF v_idx_a IS NOT NULL AND v_idx_b IS NOT NULL AND v_idx_a <> v_idx_b THEN
      v_tmp := v_assigned[v_idx_a];
      v_assigned[v_idx_a] := v_assigned[v_idx_b];
      v_assigned[v_idx_b] := v_tmp;
    END IF;
  END LOOP;

  -- 4. Goedgekeurde overdrachten (niet ongedaan, op created_at, met controle op van_huisgenoot_id)
  FOR v_ov IN
    SELECT ov.taak_id, ov.van_huisgenoot_id, ov.naar_huisgenoot_id
    FROM public.sd_taak_overdrachten ov
    WHERE ov.ongedaan_op IS NULL
      AND ov.week_maandag = p_week_maandag
    ORDER BY ov.created_at ASC
  LOOP
    FOR v_row_idx IN 1..v_n LOOP
      IF v_taken_ids[v_row_idx] = v_ov.taak_id
         AND v_assigned[v_row_idx] = v_ov.van_huisgenoot_id THEN
        v_assigned[v_row_idx] := v_ov.naar_huisgenoot_id;
        EXIT;
      END IF;
    END LOOP;
  END LOOP;

  -- 5. Resultaat teruggeven
  FOR v_row_idx IN 1..v_n LOOP
    taak_id := v_taken_ids[v_row_idx];
    huisgenoot_id := v_assigned[v_row_idx];
    RETURN NEXT;
  END LOOP;
END;
$$;

-- Dagregels in Amsterdamse tijd (admin mag altijd)
CREATE OR REPLACE FUNCTION public.sd_r08_check_beurt_dag(
  p_week_maandag date,
  p_beurt text,
  p_local_date date,
  p_is_admin boolean,
  p_allow_early boolean DEFAULT false
)
RETURNS void
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF p_is_admin THEN
    RETURN;
  END IF;

  IF p_beurt = 'enkel' THEN
    IF NOT p_allow_early AND p_local_date < (p_week_maandag - 1) THEN
      RAISE EXCEPTION 'Afvinken kan vanaf zondag van deze taakweek.';
    END IF;
  ELSIF p_beurt = 'maandag' THEN
    IF NOT p_allow_early AND p_local_date < (p_week_maandag - 1) THEN
      RAISE EXCEPTION 'Vuilnis van maandag kan vanaf zondag van deze taakweek.';
    END IF;
    IF p_local_date > (p_week_maandag + 4) THEN
      RAISE EXCEPTION 'Vuilnis van maandag kan t/m vrijdag van deze taakweek.';
    END IF;
  ELSIF p_beurt = 'vrijdag' THEN
    IF NOT p_allow_early AND p_local_date < (p_week_maandag + 3) THEN
      RAISE EXCEPTION 'Vuilnis van vrijdag kan vanaf donderdag.';
    END IF;
    IF p_local_date > (p_week_maandag + 6) THEN
      RAISE EXCEPTION 'Vuilnis van vrijdag kan t/m zondag.';
    END IF;
  ELSE
    RAISE EXCEPTION 'Ongeldige beurt.';
  END IF;
END;
$$;

-- 5. EENMALIGE STARTWEEK & OVERZETTEN VAN LOPENDE WEEK
-- ----------------------------------------------------------------------------

DO $$
DECLARE
  v_local_date date := (now() AT TIME ZONE 'Europe/Amsterdam')::date;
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
  v_inserted integer := 0;
  v_wk date;
  v_rec record;
BEGIN
  INSERT INTO public.sd_instellingen (sleutel, waarde)
  VALUES ('r08_startweek', to_jsonb(v_current_monday::text))
  ON CONFLICT (sleutel) DO NOTHING;

  GET DIAGNOSTICS v_inserted = ROW_COUNT;

  -- Alleen bij de allereerste run (die r08_startweek aanmaakt) statussen overzetten
  IF v_inserted = 1 THEN
    FOR v_wk IN
      SELECT DISTINCT s.week_maandag
      FROM public.sd_taak_statussen s
      WHERE s.week_maandag >= v_current_monday
      ORDER BY s.week_maandag ASC
    LOOP
      FOR v_rec IN
        SELECT
          s.week_maandag,
          t.id AS taak_id,
          t.is_vuilnis,
          s.status,
          s.gedaan_door_huisgenoot_id,
          s.bron,
          s.notitie,
          s.afgevinkt_op,
          s.updated_at
        FROM public.sd_taak_statussen s
        JOIN public.sd_r08_taak_eigenaren(v_wk) e ON e.huisgenoot_id = s.huisgenoot_id
        JOIN public.sd_huistaken t ON t.id = e.taak_id AND t.is_vrij = false
        WHERE s.week_maandag = v_wk
      LOOP
        IF v_rec.is_vuilnis THEN
          INSERT INTO public.sd_taak_beurt_statussen (
            week_maandag, taak_id, beurt, status, gedaan_door_huisgenoot_id,
            bron, notitie, afgevinkt_op, updated_at
          )
          VALUES (
            v_rec.week_maandag, v_rec.taak_id, 'maandag', v_rec.status,
            v_rec.gedaan_door_huisgenoot_id, v_rec.bron, v_rec.notitie,
            v_rec.afgevinkt_op, v_rec.updated_at
          )
          ON CONFLICT (week_maandag, taak_id, beurt) DO NOTHING;

          IF v_rec.status = 'vrijgesteld' THEN
            INSERT INTO public.sd_taak_beurt_statussen (
              week_maandag, taak_id, beurt, status, gedaan_door_huisgenoot_id,
              bron, notitie, afgevinkt_op, updated_at
            )
            VALUES (
              v_rec.week_maandag, v_rec.taak_id, 'vrijdag', 'vrijgesteld',
              NULL, v_rec.bron, v_rec.notitie, NULL, v_rec.updated_at
            )
            ON CONFLICT (week_maandag, taak_id, beurt) DO NOTHING;
          END IF;
        ELSE
          INSERT INTO public.sd_taak_beurt_statussen (
            week_maandag, taak_id, beurt, status, gedaan_door_huisgenoot_id,
            bron, notitie, afgevinkt_op, updated_at
          )
          VALUES (
            v_rec.week_maandag, v_rec.taak_id, 'enkel', v_rec.status,
            v_rec.gedaan_door_huisgenoot_id, v_rec.bron, v_rec.notitie,
            v_rec.afgevinkt_op, v_rec.updated_at
          )
          ON CONFLICT (week_maandag, taak_id, beurt) DO NOTHING;
        END IF;
      END LOOP;
    END LOOP;
  END IF;
END;
$$;

-- 6. AFVINKEN & CHECKEN PER TAAK EN BEURT
-- ----------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.sd_r08_toggle_taak_beurt(
  p_week_maandag date,
  p_taak_id uuid,
  p_beurt text,
  p_gedaan boolean,
  p_bron text DEFAULT 'telefoon',
  p_huisgenoot_id uuid DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_now timestamptz := now();
  v_local_date date := (v_now AT TIME ZONE 'Europe/Amsterdam')::date;
  v_is_admin boolean := public.sd_is_admin();
  v_bron text := CASE WHEN p_bron IN ('telefoon', 'tablet', 'checker', 'admin') THEN p_bron ELSE 'telefoon' END;
  v_status text := CASE WHEN p_gedaan THEN 'gedaan' ELSE 'open' END;
  v_taak public.sd_huistaken%ROWTYPE;
  v_eigenaar_id uuid;
  v_row public.sd_taak_beurt_statussen%ROWTYPE;
BEGIN
  SELECT * INTO v_taak FROM public.sd_huistaken WHERE id = p_taak_id;
  IF NOT FOUND OR v_taak.is_vrij THEN
    RAISE EXCEPTION 'Taak niet gevonden.';
  END IF;

  IF v_taak.is_vuilnis THEN
    IF p_beurt NOT IN ('maandag', 'vrijdag') THEN
      RAISE EXCEPTION 'Kies maandag of vrijdag voor vuilnis.';
    END IF;
  ELSE
    IF p_beurt <> 'enkel' THEN
      RAISE EXCEPTION 'Deze taak heeft geen aparte maandag- of vrijdagbeurt.';
    END IF;
  END IF;

  IF p_huisgenoot_id IS NOT NULL AND NOT v_is_admin THEN
    SELECT e.huisgenoot_id INTO v_eigenaar_id
    FROM public.sd_r08_taak_eigenaren(p_week_maandag) e
    WHERE e.taak_id = p_taak_id
    LIMIT 1;

    IF v_eigenaar_id IS DISTINCT FROM p_huisgenoot_id THEN
      RAISE EXCEPTION 'Deze taak is net geruild. Kijk nog een keer.';
    END IF;
  END IF;

  PERFORM public.sd_r08_check_beurt_dag(p_week_maandag, p_beurt, v_local_date, v_is_admin, false);

  INSERT INTO public.sd_taak_beurt_statussen (
    week_maandag, taak_id, beurt, status, gedaan_door_huisgenoot_id,
    bron, afgevinkt_op, updated_at
  )
  VALUES (
    p_week_maandag, p_taak_id, p_beurt, v_status, NULL,
    v_bron, CASE WHEN p_gedaan THEN v_now ELSE NULL END, v_now
  )
  ON CONFLICT (week_maandag, taak_id, beurt)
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

CREATE OR REPLACE FUNCTION public.sd_r08_checker_update_beurt(
  p_week_maandag date,
  p_taak_id uuid,
  p_beurt text,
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
  v_local_date date := (v_now AT TIME ZONE 'Europe/Amsterdam')::date;
  v_is_admin boolean := public.sd_is_admin();
  v_bron text := CASE WHEN v_is_admin AND p_bron = 'admin' THEN 'admin' ELSE 'checker' END;
  v_taak public.sd_huistaken%ROWTYPE;
  v_row public.sd_taak_beurt_statussen%ROWTYPE;
BEGIN
  IF p_status NOT IN ('open', 'gedaan', 'vrijgesteld', 'gedaan_door_ander') THEN
    RAISE EXCEPTION 'Ongeldige status.';
  END IF;

  IF p_status = 'gedaan_door_ander' AND p_gedaan_door_id IS NULL THEN
    RAISE EXCEPTION 'Kies welke huisgenoot de taak heeft gedaan.';
  END IF;

  SELECT * INTO v_taak FROM public.sd_huistaken WHERE id = p_taak_id;
  IF NOT FOUND OR v_taak.is_vrij THEN
    RAISE EXCEPTION 'Taak niet gevonden.';
  END IF;

  IF v_taak.is_vuilnis THEN
    IF p_beurt NOT IN ('maandag', 'vrijdag') THEN
      RAISE EXCEPTION 'Kies maandag of vrijdag voor vuilnis.';
    END IF;
  ELSE
    IF p_beurt <> 'enkel' THEN
      RAISE EXCEPTION 'Deze taak heeft geen aparte maandag- of vrijdagbeurt.';
    END IF;
  END IF;

  PERFORM public.sd_r08_check_beurt_dag(
    p_week_maandag,
    p_beurt,
    v_local_date,
    v_is_admin,
    p_status IN ('open', 'vrijgesteld')
  );

  INSERT INTO public.sd_taak_beurt_statussen (
    week_maandag, taak_id, beurt, status, gedaan_door_huisgenoot_id,
    bron, notitie, afgevinkt_op, updated_at
  )
  VALUES (
    p_week_maandag,
    p_taak_id,
    p_beurt,
    p_status,
    CASE WHEN p_status = 'gedaan_door_ander' THEN p_gedaan_door_id ELSE NULL END,
    v_bron,
    NULLIF(trim(COALESCE(p_notitie, '')), ''),
    CASE WHEN p_status IN ('gedaan', 'gedaan_door_ander') THEN v_now ELSE NULL END,
    v_now
  )
  ON CONFLICT (week_maandag, taak_id, beurt)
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

-- 7. ACHTERWAARTSE COMPATIBILITEIT VOOR TELEFOONS MET DE OUDE APP
-- ----------------------------------------------------------------------------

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
  v_startweek date := public.sd_r08_startweek();
  v_bron text := CASE WHEN p_bron IN ('telefoon', 'tablet', 'checker', 'admin') THEN p_bron ELSE 'telefoon' END;
  v_status text := CASE WHEN p_gedaan THEN 'gedaan' ELSE 'open' END;
  v_row public.sd_taak_statussen%ROWTYPE;
  v_cnt integer := 0;
  v_taak_id uuid;
  v_is_vuilnis boolean;
  v_beurt text;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.sd_huisgenoten WHERE id = p_huisgenoot_id AND actief = true) THEN
    RAISE EXCEPTION 'Huisgenoot niet gevonden.';
  END IF;

  IF v_startweek IS NULL OR p_week_maandag < v_startweek THEN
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
  END IF;

  SELECT COUNT(*), MIN(t.id::text)::uuid, BOOL_OR(t.is_vuilnis)
  INTO v_cnt, v_taak_id, v_is_vuilnis
  FROM public.sd_r08_taak_eigenaren(p_week_maandag) e
  JOIN public.sd_huistaken t ON t.id = e.taak_id AND t.is_vrij = false
  WHERE e.huisgenoot_id = p_huisgenoot_id;

  IF v_cnt = 0 THEN
    RAISE EXCEPTION 'Je hebt deze week geen taak.';
  END IF;

  IF v_cnt > 1 THEN
    RAISE EXCEPTION 'Je hebt meer dan één taak. Sluit de app en open hem opnieuw.';
  END IF;

  v_beurt := CASE WHEN v_is_vuilnis THEN 'maandag' ELSE 'enkel' END;
  RETURN public.sd_r08_toggle_taak_beurt(p_week_maandag, v_taak_id, v_beurt, p_gedaan, p_bron, p_huisgenoot_id);
END;
$$;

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
  v_startweek date := public.sd_r08_startweek();
  v_bron text := CASE WHEN public.sd_is_admin() AND p_bron = 'admin' THEN 'admin' ELSE 'checker' END;
  v_row public.sd_taak_statussen%ROWTYPE;
  v_cnt integer := 0;
  v_taak_id uuid;
  v_is_vuilnis boolean;
  v_beurt text;
BEGIN
  IF p_status NOT IN ('open', 'gedaan', 'vrijgesteld', 'gedaan_door_ander') THEN
    RAISE EXCEPTION 'Ongeldige status.';
  END IF;

  IF p_status = 'gedaan_door_ander' AND p_gedaan_door_id IS NULL THEN
    RAISE EXCEPTION 'Kies welke huisgenoot de taak heeft gedaan.';
  END IF;

  IF v_startweek IS NULL OR p_week_maandag < v_startweek THEN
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
  END IF;

  SELECT COUNT(*), MIN(t.id::text)::uuid, BOOL_OR(t.is_vuilnis)
  INTO v_cnt, v_taak_id, v_is_vuilnis
  FROM public.sd_r08_taak_eigenaren(p_week_maandag) e
  JOIN public.sd_huistaken t ON t.id = e.taak_id AND t.is_vrij = false
  WHERE e.huisgenoot_id = p_huisgenoot_id;

  IF v_cnt = 0 THEN
    RAISE EXCEPTION 'Je hebt deze week geen taak.';
  END IF;

  IF v_cnt > 1 THEN
    RAISE EXCEPTION 'Je hebt meer dan één taak. Sluit de app en open hem opnieuw.';
  END IF;

  v_beurt := CASE WHEN v_is_vuilnis THEN 'maandag' ELSE 'enkel' END;
  RETURN public.sd_r08_checker_update_beurt(
    p_week_maandag, v_taak_id, v_beurt, p_status, p_gedaan_door_id, p_notitie, p_bron
  );
END;
$$;

-- 8. sd_get_huistaken_state UITBREIDEN MET beurt_statussen, r08_startweek EN OUDE-APP-COMPATIBILITEIT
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
  v_startweek date := public.sd_r08_startweek();
  v_config jsonb;
  v_taken jsonb;
  v_vaste_ruilen jsonb;
  v_week_ruilen jsonb;
  v_overdrachten jsonb;
  v_ruilverzoeken jsonb;
  v_activiteiten jsonb;
  v_prikkers jsonb;
  v_statussen jsonb;
  v_beurt_statussen jsonb;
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
    ) || public.sd_r07_activiteit_stand(act.id, v_mijn_id)
    ORDER BY act.datum ASC, act.start_tijd ASC NULLS FIRST
  ), '[]'::jsonb)
  INTO v_activiteiten
  FROM public.sd_activiteiten act
  WHERE act.datum >= (v_local_date - 60);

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

  -- Nieuwe beurtstatussen voor de gekozen week én de week ervoor (voor B5)
  SELECT COALESCE(jsonb_agg(to_jsonb(bs)), '[]'::jsonb)
  INTO v_beurt_statussen
  FROM public.sd_taak_beurt_statussen bs
  WHERE bs.week_maandag IN (v_target_monday, v_target_monday - 7);

  -- Oude statussen: vóór startweek uit sd_taak_statussen, vanaf startweek afgeleid voor oude telefoons
  IF v_startweek IS NULL OR v_target_monday < v_startweek THEN
    SELECT COALESCE(jsonb_agg(to_jsonb(s)), '[]'::jsonb)
    INTO v_statussen
    FROM public.sd_taak_statussen s
    WHERE s.week_maandag = v_target_monday;
  ELSE
    WITH eigenaren AS (
      SELECT e.huisgenoot_id, t.id AS taak_id, t.is_vuilnis
      FROM public.sd_r08_taak_eigenaren(v_target_monday) e
      JOIN public.sd_huistaken t ON t.id = e.taak_id AND t.is_vrij = false
    ),
    per_persoon AS (
      SELECT huisgenoot_id, COUNT(*) AS aantal_taken
      FROM eigenaren
      GROUP BY huisgenoot_id
    ),
    enkel_persoon AS (
      SELECT
        v_target_monday AS week_maandag,
        eg.huisgenoot_id,
        COALESCE(bs.status, 'open') AS status,
        bs.gedaan_door_huisgenoot_id,
        COALESCE(bs.bron, 'telefoon') AS bron,
        bs.notitie,
        bs.afgevinkt_op,
        COALESCE(bs.updated_at, v_now) AS updated_at
      FROM eigenaren eg
      JOIN per_persoon pp ON pp.huisgenoot_id = eg.huisgenoot_id AND pp.aantal_taken = 1
      JOIN public.sd_taak_beurt_statussen bs
        ON bs.week_maandag = v_target_monday
       AND bs.taak_id = eg.taak_id
       AND bs.beurt = CASE WHEN eg.is_vuilnis THEN 'maandag' ELSE 'enkel' END
    ),
    meer_taken_beurten AS (
      SELECT
        eg.huisgenoot_id,
        eg.taak_id,
        b.beurt,
        COALESCE(bs.status, 'open') AS status,
        bs.afgevinkt_op,
        bs.updated_at
      FROM eigenaren eg
      JOIN per_persoon pp ON pp.huisgenoot_id = eg.huisgenoot_id AND pp.aantal_taken > 1
      CROSS JOIN LATERAL (
        SELECT unnest(CASE WHEN eg.is_vuilnis THEN ARRAY['maandag', 'vrijdag'] ELSE ARRAY['enkel'] END) AS beurt
      ) b
      LEFT JOIN public.sd_taak_beurt_statussen bs
        ON bs.week_maandag = v_target_monday
       AND bs.taak_id = eg.taak_id
       AND bs.beurt = b.beurt
    ),
    meer_taken_persoon AS (
      SELECT
        v_target_monday AS week_maandag,
        mt.huisgenoot_id,
        CASE
          WHEN BOOL_AND(mt.status IN ('gedaan', 'gedaan_door_ander', 'vrijgesteld')) THEN 'gedaan'
          ELSE 'open'
        END AS status,
        NULL::uuid AS gedaan_door_huisgenoot_id,
        'telefoon'::text AS bron,
        NULL::text AS notitie,
        CASE
          WHEN BOOL_AND(mt.status IN ('gedaan', 'gedaan_door_ander', 'vrijgesteld')) THEN MAX(mt.afgevinkt_op)
          ELSE NULL
        END AS afgevinkt_op,
        COALESCE(MAX(mt.updated_at), v_now) AS updated_at
      FROM meer_taken_beurten mt
      GROUP BY mt.huisgenoot_id
    )
    SELECT COALESCE(jsonb_agg(jsonb_build_object(
      'week_maandag', r.week_maandag,
      'huisgenoot_id', r.huisgenoot_id,
      'status', r.status,
      'gedaan_door_huisgenoot_id', r.gedaan_door_huisgenoot_id,
      'bron', r.bron,
      'notitie', r.notitie,
      'afgevinkt_op', r.afgevinkt_op,
      'updated_at', r.updated_at
    )), '[]'::jsonb)
    INTO v_statussen
    FROM (
      SELECT * FROM enkel_persoon
      UNION ALL
      SELECT * FROM meer_taken_persoon
    ) r;
  END IF;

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
    'r08_startweek', v_startweek,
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
    'statussen', v_statussen,
    'beurt_statussen', v_beurt_statussen
  );
END;
$$;

-- 9. RUIL AANPASSEN / TERUGDRAAIEN KIJKT VANAF STARTWEEK NAAR sd_taak_beurt_statussen
-- ----------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.sd_r08_overdracht_is_gedaan(
  p_week_maandag date,
  p_taak_id uuid,
  p_van_id uuid,
  p_naar_id uuid
)
RETURNS boolean
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_startweek date := public.sd_r08_startweek();
BEGIN
  IF v_startweek IS NULL OR p_week_maandag < v_startweek THEN
    RETURN EXISTS (
      SELECT 1 FROM public.sd_taak_statussen s
      WHERE s.week_maandag = p_week_maandag
        AND s.huisgenoot_id IN (p_van_id, p_naar_id)
        AND s.status IN ('gedaan', 'gedaan_door_ander')
    );
  END IF;

  RETURN EXISTS (
    SELECT 1 FROM public.sd_taak_beurt_statussen bs
    WHERE bs.week_maandag = p_week_maandag
      AND bs.taak_id = p_taak_id
      AND bs.status IN ('gedaan', 'gedaan_door_ander')
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.sd_r08_weekruil_is_gedaan(
  p_week_maandag date,
  p_party_a uuid,
  p_party_b uuid
)
RETURNS boolean
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_startweek date := public.sd_r08_startweek();
BEGIN
  IF v_startweek IS NULL OR p_week_maandag < v_startweek THEN
    RETURN EXISTS (
      SELECT 1 FROM public.sd_taak_statussen s
      WHERE s.week_maandag = p_week_maandag
        AND s.huisgenoot_id IN (p_party_a, p_party_b)
        AND s.status IN ('gedaan', 'gedaan_door_ander')
    );
  END IF;

  RETURN EXISTS (
    SELECT 1
    FROM public.sd_r08_taak_eigenaren(p_week_maandag) e
    JOIN public.sd_taak_beurt_statussen bs
      ON bs.week_maandag = p_week_maandag
     AND bs.taak_id = e.taak_id
    WHERE e.huisgenoot_id IN (p_party_a, p_party_b)
      AND bs.status IN ('gedaan', 'gedaan_door_ander')
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.sd_r06_request_ruil_aanpassing(
  p_bron_type text,
  p_bron_id uuid,
  p_actie text,
  p_nieuwe_items jsonb DEFAULT NULL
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
  v_mijn_id uuid := public.sd_current_huisgenoot_id();
  v_is_admin boolean := public.sd_is_admin();
  v_party_a uuid;
  v_party_b uuid;
  v_ontvanger_id uuid;
  v_rv public.sd_ruilverzoeken%ROWTYPE;
  v_tr public.sd_taak_ruilen%ROWTYPE;
  v_item jsonb;
  v_week date;
  v_taak_id uuid;
  v_van_id uuid;
  v_naar_id uuid;
  v_row public.sd_ruil_aanpassingen%ROWTYPE;
BEGIN
  IF v_mijn_id IS NULL AND NOT v_is_admin THEN
    RAISE EXCEPTION 'Log eerst in om een ruil te wijzigen of terug te draaien.';
  END IF;

  IF p_bron_type NOT IN ('ruilverzoek', 'taak_ruil') THEN
    RAISE EXCEPTION 'Ongeldig type ruil.';
  END IF;

  IF p_actie NOT IN ('terugdraaien', 'wijzigen') THEN
    RAISE EXCEPTION 'Ongeldige actie.';
  END IF;

  IF p_bron_type = 'ruilverzoek' THEN
    SELECT * INTO v_rv FROM public.sd_ruilverzoeken WHERE id = p_bron_id FOR UPDATE;
    IF NOT FOUND OR v_rv.status <> 'goedgekeurd' THEN
      RAISE EXCEPTION 'Goedgekeurde ruil niet gevonden.';
    END IF;
    v_party_a := v_rv.aanvrager_id;
    v_party_b := v_rv.ontvanger_id;

    IF NOT EXISTS (
      SELECT 1 FROM public.sd_taak_overdrachten
      WHERE ruilverzoek_id = p_bron_id AND ongedaan_op IS NULL
    ) THEN
      RAISE EXCEPTION 'Deze ruil is al teruggedraaid.';
    END IF;

    IF EXISTS (
      SELECT 1 FROM public.sd_taak_overdrachten
      WHERE ruilverzoek_id = p_bron_id AND ongedaan_op IS NULL AND week_maandag < v_current_monday
    ) THEN
      RAISE EXCEPTION 'Deze week is al voorbij. Die ruil kan niet meer terug.';
    END IF;

    IF EXISTS (
      SELECT 1 FROM public.sd_taak_overdrachten o
      WHERE o.ruilverzoek_id = p_bron_id
        AND o.ongedaan_op IS NULL
        AND public.sd_r08_overdracht_is_gedaan(o.week_maandag, o.taak_id, o.van_huisgenoot_id, o.naar_huisgenoot_id)
    ) THEN
      RAISE EXCEPTION 'Een taak in deze ruil is al gedaan. Die ruil kan niet meer terug.';
    END IF;
  ELSE
    SELECT * INTO v_tr FROM public.sd_taak_ruilen WHERE id = p_bron_id FOR UPDATE;
    IF NOT FOUND OR v_tr.ongedaan_op IS NOT NULL THEN
      RAISE EXCEPTION 'Ruil niet gevonden of al teruggedraaid.';
    END IF;
    v_party_a := v_tr.huisgenoot_a_id;
    v_party_b := v_tr.huisgenoot_b_id;

    IF v_tr.week_maandag < v_current_monday THEN
      RAISE EXCEPTION 'Deze week is al voorbij. Die ruil kan niet meer terug.';
    END IF;

    IF public.sd_r08_weekruil_is_gedaan(v_tr.week_maandag, v_party_a, v_party_b) THEN
      RAISE EXCEPTION 'Een taak in deze ruil is al gedaan. Die ruil kan niet meer terug.';
    END IF;
  END IF;

  IF NOT v_is_admin AND (v_mijn_id IS NULL OR (v_mijn_id <> v_party_a AND v_mijn_id <> v_party_b)) THEN
    RAISE EXCEPTION 'Alleen de twee ruilers of de admin kunnen deze ruil aanpassen of terugdraaien.';
  END IF;

  IF public.sd_r06_ruil_is_doorgeruild(p_bron_type, p_bron_id) THEN
    RAISE EXCEPTION 'Een taak uit deze ruil is daarna nog een keer geruild. Draai eerst die latere ruil terug.';
  END IF;

  IF v_is_admin AND p_actie = 'terugdraaien' THEN
    RETURN public.sd_r06_admin_undo_ruil(p_bron_type, p_bron_id);
  END IF;

  IF v_mijn_id IS NULL THEN
    RAISE EXCEPTION 'Kies een geldige ruiler om een wijziging aan te vragen.';
  END IF;

  IF p_actie = 'wijzigen' THEN
    IF p_nieuwe_items IS NULL OR jsonb_typeof(p_nieuwe_items) <> 'array' OR jsonb_array_length(p_nieuwe_items) = 0 THEN
      RAISE EXCEPTION 'Kies minstens één taak voor de gewijzigde ruil.';
    END IF;
    IF jsonb_array_length(p_nieuwe_items) > 24 THEN
      RAISE EXCEPTION 'Maximaal 24 taken per ruil.';
    END IF;
    FOR v_item IN SELECT * FROM jsonb_array_elements(p_nieuwe_items)
    LOOP
      v_week := (v_item->>'week_maandag')::date;
      v_taak_id := (v_item->>'taak_id')::uuid;
      v_van_id := (v_item->>'van_huisgenoot_id')::uuid;
      v_naar_id := (v_item->>'naar_huisgenoot_id')::uuid;

      IF v_week < v_current_monday OR v_week > v_max_monday THEN
        RAISE EXCEPTION 'Je kunt alleen ruilen voor weken in de komende 12 weken.';
      END IF;
      IF NOT ((v_van_id = v_party_a AND v_naar_id = v_party_b)
           OR (v_van_id = v_party_b AND v_naar_id = v_party_a)) THEN
        RAISE EXCEPTION 'Ongeldige ruilrichting in wijziging.';
      END IF;
      IF NOT EXISTS (SELECT 1 FROM public.sd_huistaken WHERE id = v_taak_id AND is_vrij = false) THEN
        RAISE EXCEPTION 'VRIJ kan niet als losse taak worden geruild.';
      END IF;
    END LOOP;
  END IF;

  v_ontvanger_id := CASE WHEN v_mijn_id = v_party_a THEN v_party_b ELSE v_party_a END;

  INSERT INTO public.sd_ruil_aanpassingen (
    bron_type, bron_id, actie, aanvrager_id, ontvanger_id, nieuwe_items, status
  )
  VALUES (
    p_bron_type, p_bron_id, p_actie, v_mijn_id, v_ontvanger_id,
    CASE WHEN p_actie = 'wijzigen' THEN p_nieuwe_items ELSE NULL END,
    'open'
  )
  RETURNING * INTO v_row;

  RETURN to_jsonb(v_row);
END;
$$;

CREATE OR REPLACE FUNCTION public.sd_r06_respond_ruil_aanpassing(
  p_aanpassing_id uuid,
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
  v_row public.sd_ruil_aanpassingen%ROWTYPE;
  v_rv public.sd_ruilverzoeken%ROWTYPE;
  v_tr public.sd_taak_ruilen%ROWTYPE;
  v_new_rv public.sd_ruilverzoeken%ROWTYPE;
  v_item jsonb;
  v_week date;
  v_taak_id uuid;
  v_van_id uuid;
  v_naar_id uuid;
  v_has_conflict boolean := false;
BEGIN
  IF p_actie NOT IN ('goedkeuren', 'afwijzen', 'intrekken') THEN
    RAISE EXCEPTION 'Ongeldige actie.';
  END IF;

  PERFORM pg_advisory_xact_lock(hashtext('sd_ruil_lock'));

  SELECT * INTO v_row
  FROM public.sd_ruil_aanpassingen
  WHERE id = p_aanpassing_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Verzoek niet gevonden.';
  END IF;

  IF v_row.status <> 'open' THEN
    RAISE EXCEPTION 'Dit verzoek is al afgehandeld (%).', v_row.status;
  END IF;

  IF p_actie = 'intrekken' THEN
    IF NOT v_is_admin AND (v_mijn_id IS NULL OR v_mijn_id <> v_row.aanvrager_id) THEN
      RAISE EXCEPTION 'Alleen de aanvrager kan dit verzoek intrekken.';
    END IF;
    UPDATE public.sd_ruil_aanpassingen
    SET status = 'ingetrokken', afgehandeld_door_id = v_mijn_id, afgehandeld_op = v_now
    WHERE id = v_row.id
    RETURNING * INTO v_row;
    RETURN to_jsonb(v_row);
  END IF;

  IF NOT v_is_admin AND (v_mijn_id IS NULL OR v_mijn_id <> v_row.ontvanger_id) THEN
    RAISE EXCEPTION 'Alleen de andere ruiler of de admin kan dit verzoek beantwoorden.';
  END IF;

  IF p_actie = 'afwijzen' THEN
    UPDATE public.sd_ruil_aanpassingen
    SET status = 'afgewezen', afgehandeld_door_id = v_mijn_id, afgehandeld_op = v_now
    WHERE id = v_row.id
    RETURNING * INTO v_row;
    RETURN to_jsonb(v_row);
  END IF;

  IF v_row.actie = 'wijzigen' AND v_row.nieuwe_items IS NOT NULL THEN
    FOR v_item IN SELECT * FROM jsonb_array_elements(v_row.nieuwe_items)
    LOOP
      v_week := (v_item->>'week_maandag')::date;
      v_taak_id := (v_item->>'taak_id')::uuid;
      v_van_id := (v_item->>'van_huisgenoot_id')::uuid;
      v_naar_id := (v_item->>'naar_huisgenoot_id')::uuid;

      IF v_week < v_current_monday THEN
        v_has_conflict := true;
        EXIT;
      END IF;

      IF public.sd_r08_overdracht_is_gedaan(v_week, v_taak_id, v_van_id, v_naar_id) THEN
        v_has_conflict := true;
        EXIT;
      END IF;

      IF EXISTS (
        SELECT 1 FROM public.sd_taak_overdrachten o
        WHERE o.ongedaan_op IS NULL
          AND o.week_maandag = v_week
          AND o.taak_id = v_taak_id
          AND o.created_at > v_row.created_at
          AND (v_row.bron_type <> 'ruilverzoek' OR o.ruilverzoek_id <> v_row.bron_id)
      ) OR EXISTS (
        SELECT 1 FROM public.sd_taak_ruilen r
        WHERE r.ongedaan_op IS NULL
          AND r.week_maandag = v_week
          AND r.created_at > v_row.created_at
          AND (v_row.bron_type <> 'taak_ruil' OR r.id <> v_row.bron_id)
      ) THEN
        v_has_conflict := true;
        EXIT;
      END IF;
    END LOOP;

    IF v_has_conflict THEN
      UPDATE public.sd_ruil_aanpassingen
      SET status = 'vervallen', afgehandeld_door_id = v_mijn_id, afgehandeld_op = v_now
      WHERE id = v_row.id
      RETURNING * INTO v_row;
      RETURN to_jsonb(v_row);
    END IF;
  END IF;

  IF public.sd_r06_ruil_is_doorgeruild(v_row.bron_type, v_row.bron_id) THEN
    UPDATE public.sd_ruil_aanpassingen
    SET status = 'vervallen', afgehandeld_door_id = v_mijn_id, afgehandeld_op = v_now
    WHERE id = v_row.id
    RETURNING * INTO v_row;
    RETURN to_jsonb(v_row);
  END IF;

  IF v_row.bron_type = 'ruilverzoek' THEN
    SELECT * INTO v_rv FROM public.sd_ruilverzoeken WHERE id = v_row.bron_id FOR UPDATE;
    IF NOT FOUND OR v_rv.status <> 'goedgekeurd' THEN
      UPDATE public.sd_ruil_aanpassingen
      SET status = 'vervallen', afgehandeld_door_id = v_mijn_id, afgehandeld_op = v_now
      WHERE id = v_row.id
      RETURNING * INTO v_row;
      RETURN to_jsonb(v_row);
    END IF;

    IF EXISTS (
      SELECT 1 FROM public.sd_taak_overdrachten
      WHERE ruilverzoek_id = v_row.bron_id AND ongedaan_op IS NULL AND week_maandag < v_current_monday
    ) OR EXISTS (
      SELECT 1 FROM public.sd_taak_overdrachten o
      WHERE o.ruilverzoek_id = v_row.bron_id
        AND o.ongedaan_op IS NULL
        AND public.sd_r08_overdracht_is_gedaan(o.week_maandag, o.taak_id, o.van_huisgenoot_id, o.naar_huisgenoot_id)
    ) THEN
      UPDATE public.sd_ruil_aanpassingen
      SET status = 'vervallen', afgehandeld_door_id = v_mijn_id, afgehandeld_op = v_now
      WHERE id = v_row.id
      RETURNING * INTO v_row;
      RETURN to_jsonb(v_row);
    END IF;

    UPDATE public.sd_taak_overdrachten
    SET ongedaan_op = v_now
    WHERE ruilverzoek_id = v_row.bron_id AND ongedaan_op IS NULL;
  ELSE
    SELECT * INTO v_tr FROM public.sd_taak_ruilen WHERE id = v_row.bron_id FOR UPDATE;
    IF NOT FOUND OR v_tr.ongedaan_op IS NOT NULL
       OR v_tr.week_maandag < v_current_monday
       OR public.sd_r08_weekruil_is_gedaan(v_tr.week_maandag, v_tr.huisgenoot_a_id, v_tr.huisgenoot_b_id) THEN
      UPDATE public.sd_ruil_aanpassingen
      SET status = 'vervallen', afgehandeld_door_id = v_mijn_id, afgehandeld_op = v_now
      WHERE id = v_row.id
      RETURNING * INTO v_row;
      RETURN to_jsonb(v_row);
    END IF;

    UPDATE public.sd_taak_ruilen
    SET ongedaan_op = v_now
    WHERE id = v_row.bron_id AND ongedaan_op IS NULL;
  END IF;

  IF v_row.actie = 'wijzigen' AND v_row.nieuwe_items IS NOT NULL THEN
    INSERT INTO public.sd_ruilverzoeken (
      aanvrager_id, ontvanger_id, items, status, is_admin_ruil, afgehandeld_door_id, afgehandeld_op
    )
    VALUES (
      v_row.aanvrager_id, v_row.ontvanger_id, v_row.nieuwe_items, 'goedgekeurd', false, v_mijn_id, v_now
    )
    RETURNING * INTO v_new_rv;

    FOR v_item IN SELECT * FROM jsonb_array_elements(v_row.nieuwe_items)
    LOOP
      INSERT INTO public.sd_taak_overdrachten (
        ruilverzoek_id, week_maandag, taak_id, van_huisgenoot_id, naar_huisgenoot_id
      )
      VALUES (
        v_new_rv.id,
        (v_item->>'week_maandag')::date,
        (v_item->>'taak_id')::uuid,
        (v_item->>'van_huisgenoot_id')::uuid,
        (v_item->>'naar_huisgenoot_id')::uuid
      );
    END LOOP;
  END IF;

  UPDATE public.sd_ruil_aanpassingen
  SET status = 'goedgekeurd', afgehandeld_door_id = v_mijn_id, afgehandeld_op = v_now
  WHERE id = v_row.id
  RETURNING * INTO v_row;

  RETURN to_jsonb(v_row);
END;
$$;

CREATE OR REPLACE FUNCTION public.sd_r06_admin_undo_ruil(
  p_bron_type text,
  p_bron_id uuid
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
  v_rv public.sd_ruilverzoeken%ROWTYPE;
  v_tr public.sd_taak_ruilen%ROWTYPE;
  v_count integer := 0;
BEGIN
  IF NOT public.sd_is_admin() THEN
    RAISE EXCEPTION 'Alleen de admin mag een ruil direct terugdraaien.';
  END IF;

  PERFORM pg_advisory_xact_lock(hashtext('sd_ruil_lock'));

  IF public.sd_r06_ruil_is_doorgeruild(p_bron_type, p_bron_id) THEN
    RAISE EXCEPTION 'Een taak uit deze ruil is daarna nog een keer geruild. Draai eerst die latere ruil terug.';
  END IF;

  IF p_bron_type = 'ruilverzoek' THEN
    SELECT * INTO v_rv FROM public.sd_ruilverzoeken WHERE id = p_bron_id FOR UPDATE;
    IF NOT FOUND OR v_rv.status <> 'goedgekeurd' THEN
      RAISE EXCEPTION 'Ruil niet gevonden of al teruggedraaid.';
    END IF;

    IF EXISTS (
      SELECT 1 FROM public.sd_taak_overdrachten
      WHERE ruilverzoek_id = p_bron_id AND ongedaan_op IS NULL AND week_maandag < v_current_monday
    ) OR EXISTS (
      SELECT 1 FROM public.sd_taak_overdrachten o
      WHERE o.ruilverzoek_id = p_bron_id
        AND o.ongedaan_op IS NULL
        AND public.sd_r08_overdracht_is_gedaan(o.week_maandag, o.taak_id, o.van_huisgenoot_id, o.naar_huisgenoot_id)
    ) THEN
      RAISE EXCEPTION 'Deze ruil kan niet meer worden teruggedraaid: een week is al voorbij of een taak is al gedaan.';
    END IF;

    UPDATE public.sd_taak_overdrachten
    SET ongedaan_op = v_now
    WHERE ruilverzoek_id = p_bron_id AND ongedaan_op IS NULL;
    GET DIAGNOSTICS v_count = ROW_COUNT;
    IF v_count = 0 THEN
      RAISE EXCEPTION 'Ruil niet gevonden of al teruggedraaid.';
    END IF;
    UPDATE public.sd_ruil_aanpassingen
    SET status = 'vervallen', afgehandeld_op = v_now
    WHERE bron_type = 'ruilverzoek' AND bron_id = p_bron_id AND status = 'open';
    RETURN jsonb_build_object('ok', true, 'bron_type', 'ruilverzoek', 'bron_id', p_bron_id, 'ongedaan_op', v_now);
  ELSIF p_bron_type = 'taak_ruil' THEN
    SELECT * INTO v_tr FROM public.sd_taak_ruilen WHERE id = p_bron_id FOR UPDATE;
    IF NOT FOUND OR v_tr.ongedaan_op IS NOT NULL THEN
      RAISE EXCEPTION 'Ruil niet gevonden of al teruggedraaid.';
    END IF;

    IF v_tr.week_maandag < v_current_monday
       OR public.sd_r08_weekruil_is_gedaan(v_tr.week_maandag, v_tr.huisgenoot_a_id, v_tr.huisgenoot_b_id) THEN
      RAISE EXCEPTION 'Deze ruil kan niet meer worden teruggedraaid: een week is al voorbij of een taak is al gedaan.';
    END IF;

    UPDATE public.sd_taak_ruilen
    SET ongedaan_op = v_now
    WHERE id = p_bron_id AND ongedaan_op IS NULL;
    GET DIAGNOSTICS v_count = ROW_COUNT;
    IF v_count = 0 THEN
      RAISE EXCEPTION 'Ruil niet gevonden of al teruggedraaid.';
    END IF;
    UPDATE public.sd_ruil_aanpassingen
    SET status = 'vervallen', afgehandeld_op = v_now
    WHERE bron_type = 'taak_ruil' AND bron_id = p_bron_id AND status = 'open';
    RETURN jsonb_build_object('ok', true, 'bron_type', 'taak_ruil', 'bron_id', p_bron_id, 'ongedaan_op', v_now);
  ELSE
    RAISE EXCEPTION 'Ongeldig type ruil.';
  END IF;
END;
$$;

-- 10. PRIJS MET INGANGSDATUM (D2–D9)
-- ----------------------------------------------------------------------------

-- Vroegste toegestane datum (Amsterdam): periode_eind van laatste afgesloten maand,
-- of 1e van de maand van oudste actieve turf, of 1e van deze maand.
CREATE OR REPLACE FUNCTION public.sd_r08_vroegste_prijsdag()
RETURNS date
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_max_eind timestamptz;
  v_min_turf timestamptz;
BEGIN
  SELECT MAX(periode_eind) INTO v_max_eind FROM public.sd_maandoverzichten;
  IF v_max_eind IS NOT NULL THEN
    RETURN (v_max_eind AT TIME ZONE 'Europe/Amsterdam')::date;
  END IF;

  SELECT MIN(created_at) INTO v_min_turf FROM public.sd_turven WHERE ongedaan_op IS NULL;
  IF v_min_turf IS NOT NULL THEN
    RETURN date_trunc('month', v_min_turf AT TIME ZONE 'Europe/Amsterdam')::date;
  END IF;

  RETURN date_trunc('month', now() AT TIME ZONE 'Europe/Amsterdam')::date;
END;
$$;

-- Welke prijs geldt op een gegeven moment (intern, geen directe rechten voor anon/authenticated)
CREATE OR REPLACE FUNCTION public.sd_r08_prijs_op_moment(
  p_product_id uuid,
  p_moment timestamptz
)
RETURNS integer
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_prijs integer;
BEGIN
  -- Laatst opgeslagen, niet ongedane wijziging met geldt_vanaf <= p_moment
  SELECT w.nieuwe_prijs_centen INTO v_prijs
  FROM public.sd_prijswijzigingen w
  WHERE w.product_id = p_product_id
    AND w.ongedaan_op IS NULL
    AND w.geldt_vanaf <= p_moment
  ORDER BY w.volgnummer DESC
  LIMIT 1;

  IF FOUND THEN
    RETURN v_prijs;
  END IF;

  -- Anders de oude prijs van de eerst opgeslagen, niet ongedane wijziging
  SELECT w.oude_prijs_centen INTO v_prijs
  FROM public.sd_prijswijzigingen w
  WHERE w.product_id = p_product_id
    AND w.ongedaan_op IS NULL
  ORDER BY w.volgnummer ASC
  LIMIT 1;

  IF FOUND THEN
    RETURN v_prijs;
  END IF;

  -- Geen wijzigingen: huidige productprijs
  SELECT p.prijs_centen INTO v_prijs
  FROM public.sd_producten p
  WHERE p.id = p_product_id;

  RETURN v_prijs;
END;
$$;

-- Trigger op sd_producten: legt ook een directe prijswijziging buiten de RPC vast
CREATE OR REPLACE FUNCTION public.sd_r08_trg_product_prijs_log()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF current_setting('sd.r08_skip_prijs_trigger', true) = '1' THEN
    RETURN NEW;
  END IF;

  IF OLD.prijs_centen IS DISTINCT FROM NEW.prijs_centen THEN
    INSERT INTO public.sd_prijswijzigingen (
      product_id, oude_prijs_centen, nieuwe_prijs_centen, geldt_vanaf, oude_turf_prijzen
    )
    VALUES (
      NEW.id, OLD.prijs_centen, NEW.prijs_centen, now(), '[]'::jsonb
    );
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS sd_r08_product_prijs_trigger ON public.sd_producten;
CREATE TRIGGER sd_r08_product_prijs_trigger
  AFTER UPDATE OF prijs_centen ON public.sd_producten
  FOR EACH ROW
  WHEN (OLD.prijs_centen IS DISTINCT FROM NEW.prijs_centen)
  EXECUTE FUNCTION public.sd_r08_trg_product_prijs_log();

-- Preview voor Beheer (D5)
CREATE OR REPLACE FUNCTION public.sd_r08_preview_prijswijziging(
  p_product_id uuid,
  p_nieuwe_prijs_centen integer,
  p_geldt_vanaf date DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_vandaag date := (now() AT TIME ZONE 'Europe/Amsterdam')::date;
  v_vroegste date := public.sd_r08_vroegste_prijsdag();
  v_vanaf_dag date := COALESCE(p_geldt_vanaf, v_vandaag);
  v_vanaf_ts timestamptz;
  v_product public.sd_producten%ROWTYPE;
  v_rijen integer := 0;
  v_aantal integer := 0;
  v_verschil integer := 0;
BEGIN
  IF NOT public.sd_is_admin() THEN
    RAISE EXCEPTION 'Alleen de beheerder mag prijzen bekijken of aanpassen.';
  END IF;

  IF p_nieuwe_prijs_centen IS NULL OR p_nieuwe_prijs_centen < 0 OR p_nieuwe_prijs_centen > 100000 THEN
    RAISE EXCEPTION 'Ongeldige prijs.';
  END IF;

  SELECT * INTO v_product FROM public.sd_producten WHERE id = p_product_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Drankje niet gevonden.';
  END IF;

  IF v_vanaf_dag > v_vandaag THEN
    RAISE EXCEPTION 'Kies vandaag of een eerdere dag.';
  END IF;

  IF v_vanaf_dag < v_vroegste THEN
    RAISE EXCEPTION 'Deze datum ligt in een afgesloten maand. Kies een datum vanaf %.', to_char(v_vroegste, 'DD-MM-YYYY');
  END IF;

  v_vanaf_ts := (v_vanaf_dag::timestamp AT TIME ZONE 'Europe/Amsterdam');

  SELECT
    COUNT(*)::integer,
    COALESCE(SUM(t.aantal), 0)::integer,
    COALESCE(SUM(t.aantal * (p_nieuwe_prijs_centen - t.prijs_centen)), 0)::integer
  INTO v_rijen, v_aantal, v_verschil
  FROM public.sd_turven t
  WHERE t.product_id = p_product_id
    AND t.ongedaan_op IS NULL
    AND t.created_at >= v_vanaf_ts
    AND t.prijs_centen <> p_nieuwe_prijs_centen;

  RETURN jsonb_build_object(
    'product_id', p_product_id,
    'oude_prijs_centen', v_product.prijs_centen,
    'nieuwe_prijs_centen', p_nieuwe_prijs_centen,
    'geldt_vanaf', v_vanaf_dag,
    'vroegste_dag', v_vroegste,
    'vandaag', v_vandaag,
    'aantal_rijen', v_rijen,
    'aantal_drankjes', v_aantal,
    'verschil_centen', v_verschil
  );
END;
$$;

-- Prijs opslaan met ingangsdatum (D2–D7, D9)
CREATE OR REPLACE FUNCTION public.sd_r08_wijzig_prijs(
  p_product_id uuid,
  p_nieuwe_prijs_centen integer,
  p_geldt_vanaf date DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_now timestamptz := now();
  v_vandaag date;
  v_vroegste date;
  v_vanaf_dag date;
  v_vanaf_ts timestamptz;
  v_product public.sd_producten%ROWTYPE;
  v_oude_turven jsonb := '[]'::jsonb;
  v_rijen integer := 0;
  v_aantal integer := 0;
  v_verschil integer := 0;
  v_wijziging public.sd_prijswijzigingen%ROWTYPE;
BEGIN
  IF NOT public.sd_is_admin() THEN
    RAISE EXCEPTION 'Alleen de beheerder mag prijzen aanpassen.';
  END IF;

  IF p_nieuwe_prijs_centen IS NULL OR p_nieuwe_prijs_centen < 0 OR p_nieuwe_prijs_centen > 100000 THEN
    RAISE EXCEPTION 'Ongeldige prijs.';
  END IF;

  -- Lockvolgorde: (1) sd_maandoverzichten (tegen gelijktijdig afsluiten), (2) product FOR UPDATE
  LOCK TABLE public.sd_maandoverzichten IN ACCESS EXCLUSIVE MODE;

  SELECT * INTO v_product
  FROM public.sd_producten
  WHERE id = p_product_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Drankje niet gevonden.';
  END IF;

  v_now := now();
  v_vandaag := (v_now AT TIME ZONE 'Europe/Amsterdam')::date;
  v_vroegste := public.sd_r08_vroegste_prijsdag();
  v_vanaf_dag := COALESCE(p_geldt_vanaf, v_vandaag);

  IF v_vanaf_dag > v_vandaag THEN
    RAISE EXCEPTION 'Kies vandaag of een eerdere dag.';
  END IF;

  IF v_vanaf_dag < v_vroegste THEN
    RAISE EXCEPTION 'Deze datum ligt in een afgesloten maand. Kies een datum vanaf %.', to_char(v_vroegste, 'DD-MM-YYYY');
  END IF;

  -- D7: prijs gelijk én datum vandaag → niets doen
  IF p_nieuwe_prijs_centen = v_product.prijs_centen AND v_vanaf_dag = v_vandaag THEN
    RETURN jsonb_build_object(
      'gewijzigd', false,
      'wijziging_id', NULL,
      'aantal_rijen', 0,
      'aantal_drankjes', 0,
      'verschil_centen', 0,
      'oude_prijs_centen', v_product.prijs_centen,
      'nieuwe_prijs_centen', p_nieuwe_prijs_centen,
      'geldt_vanaf', v_vanaf_dag
    );
  END IF;

  v_vanaf_ts := (v_vanaf_dag::timestamp AT TIME ZONE 'Europe/Amsterdam');

  -- Snapshot van alle actieve turven vanaf 00:00 Amsterdam, ook die de prijs al hadden: zo weet
  -- ongedaan maken welke turven er pas na het opslaan bijkwamen (ook laat verstuurde offline turven).
  WITH doel AS (
    SELECT t.id, t.aantal, t.prijs_centen
    FROM public.sd_turven t
    WHERE t.product_id = p_product_id
      AND t.ongedaan_op IS NULL
      AND t.created_at >= v_vanaf_ts
    FOR UPDATE
  ),
  upd AS (
    UPDATE public.sd_turven t
    SET prijs_centen = p_nieuwe_prijs_centen
    FROM doel d
    WHERE t.id = d.id
      AND d.prijs_centen <> p_nieuwe_prijs_centen
  )
  SELECT
    COALESCE(jsonb_agg(jsonb_build_object('id', d.id, 'prijs_centen', d.prijs_centen)), '[]'::jsonb),
    (COUNT(*) FILTER (WHERE d.prijs_centen <> p_nieuwe_prijs_centen))::integer,
    COALESCE(SUM(d.aantal) FILTER (WHERE d.prijs_centen <> p_nieuwe_prijs_centen), 0)::integer,
    COALESCE(SUM(d.aantal * (p_nieuwe_prijs_centen - d.prijs_centen)), 0)::integer
  INTO v_oude_turven, v_rijen, v_aantal, v_verschil
  FROM doel d;

  INSERT INTO public.sd_prijswijzigingen (
    product_id, oude_prijs_centen, nieuwe_prijs_centen, geldt_vanaf, oude_turf_prijzen, aangemaakt_op
  )
  VALUES (
    p_product_id, v_product.prijs_centen, p_nieuwe_prijs_centen, v_vanaf_ts, v_oude_turven, v_now
  )
  RETURNING * INTO v_wijziging;

  IF v_product.prijs_centen <> p_nieuwe_prijs_centen THEN
    PERFORM set_config('sd.r08_skip_prijs_trigger', '1', true);
    UPDATE public.sd_producten
    SET prijs_centen = p_nieuwe_prijs_centen, updated_at = v_now
    WHERE id = p_product_id;
    PERFORM set_config('sd.r08_skip_prijs_trigger', '0', true);
  END IF;

  RETURN jsonb_build_object(
    'gewijzigd', true,
    'wijziging_id', v_wijziging.id,
    'aantal_rijen', v_rijen,
    'aantal_drankjes', v_aantal,
    'verschil_centen', v_verschil,
    'oude_prijs_centen', v_product.prijs_centen,
    'nieuwe_prijs_centen', p_nieuwe_prijs_centen,
    'geldt_vanaf', v_vanaf_dag
  );
END;
$$;

-- Prijswijziging ongedaan maken (D8, D9)
CREATE OR REPLACE FUNCTION public.sd_r08_undo_prijswijziging(p_wijziging_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_now timestamptz;
  v_w public.sd_prijswijzigingen%ROWTYPE;
  v_product public.sd_producten%ROWTYPE;
  v_max_eind timestamptz;
  v_hersteld integer := 0;
BEGIN
  IF NOT public.sd_is_admin() THEN
    RAISE EXCEPTION 'Alleen de beheerder mag een prijswijziging ongedaan maken.';
  END IF;

  LOCK TABLE public.sd_maandoverzichten IN ACCESS EXCLUSIVE MODE;

  SELECT * INTO v_w
  FROM public.sd_prijswijzigingen
  WHERE id = p_wijziging_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Prijswijziging niet gevonden.';
  END IF;

  SELECT * INTO v_product
  FROM public.sd_producten
  WHERE id = v_w.product_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Drankje niet gevonden.';
  END IF;

  v_now := now();

  IF v_w.ongedaan_op IS NOT NULL THEN
    RAISE EXCEPTION 'Deze prijswijziging is al ongedaan gemaakt.';
  END IF;

  IF (v_now - v_w.aangemaakt_op) > interval '2 minutes' THEN
    RAISE EXCEPTION 'Ongedaan maken kan tot 2 minuten na opslaan.';
  END IF;

  IF EXISTS (
    SELECT 1 FROM public.sd_prijswijzigingen o
    WHERE o.product_id = v_w.product_id
      AND o.ongedaan_op IS NULL
      AND o.volgnummer > v_w.volgnummer
  ) THEN
    RAISE EXCEPTION 'Er is daarna al een nieuwere prijswijziging opgeslagen.';
  END IF;

  SELECT MAX(periode_eind) INTO v_max_eind FROM public.sd_maandoverzichten;
  IF v_max_eind IS NOT NULL AND v_max_eind > v_w.geldt_vanaf THEN
    RAISE EXCEPTION 'Er is inmiddels een maand afgesloten over deze periode. Ongedaan maken kan niet meer.';
  END IF;

  UPDATE public.sd_prijswijzigingen
  SET ongedaan_op = v_now
  WHERE id = v_w.id;

  PERFORM set_config('sd.r08_skip_prijs_trigger', '1', true);
  UPDATE public.sd_producten
  SET prijs_centen = v_w.oude_prijs_centen, updated_at = v_now
  WHERE id = v_w.product_id;
  PERFORM set_config('sd.r08_skip_prijs_trigger', '0', true);

  -- Exacte oude prijzen terugzetten voor alle turven uit de snapshot
  UPDATE public.sd_turven t
  SET prijs_centen = (item->>'prijs_centen')::integer
  FROM jsonb_array_elements(v_w.oude_turf_prijzen) item
  WHERE t.id = (item->>'id')::uuid
    AND t.ongedaan_op IS NULL;
  GET DIAGNOSTICS v_hersteld = ROW_COUNT;

  -- Turven die na het opslaan zijn binnengekomen krijgen de prijs die nu (na undo) geldt
  UPDATE public.sd_turven t
  SET prijs_centen = public.sd_r08_prijs_op_moment(v_w.product_id, t.created_at)
  WHERE t.product_id = v_w.product_id
    AND t.ongedaan_op IS NULL
    AND t.created_at >= v_w.geldt_vanaf
    AND NOT EXISTS (
      SELECT 1 FROM jsonb_array_elements(v_w.oude_turf_prijzen) item
      WHERE (item->>'id')::uuid = t.id
    );

  RETURN jsonb_build_object(
    'ok', true,
    'wijziging_id', v_w.id,
    'product_id', v_w.product_id,
    'herstelde_prijs_centen', v_w.oude_prijs_centen,
    'herstelde_turven', v_hersteld
  );
END;
$$;

-- 11. sd_add_turf EN sd_add_activiteit_turf: PRIJS OP MOMENT VAN TURVEN
-- Gebaseerd op migration_r02.sql; alleen de prijsregel gebruikt sd_r08_prijs_op_moment.
-- ----------------------------------------------------------------------------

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
  v_prijs_centen integer;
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

  v_now := now();
  v_created_at := v_now;
  IF v_bron = 'offline' AND p_client_created_at IS NOT NULL THEN
    IF p_client_created_at >= (v_now - interval '7 days') AND p_client_created_at <= (v_now + interval '5 minutes') THEN
      v_created_at := LEAST(p_client_created_at, v_now);
    END IF;
  END IF;

  v_prijs_centen := public.sd_r08_prijs_op_moment(v_product.id, v_created_at);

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
    v_prijs_centen,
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
  v_prijs_centen integer;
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

  v_now := now();
  v_created_at := v_now;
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

  v_prijs_centen := public.sd_r08_prijs_op_moment(v_product.id, v_created_at);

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
    v_prijs_centen,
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

-- 12. EXPLICIETE RECHTEN
-- ----------------------------------------------------------------------------

-- Interne hulpfuncties: geen rechten voor PUBLIC, anon of authenticated
REVOKE ALL ON FUNCTION public.sd_r08_startweek() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.sd_r08_taak_eigenaren(date) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.sd_r08_check_beurt_dag(date, text, date, boolean, boolean) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.sd_r08_overdracht_is_gedaan(date, uuid, uuid, uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.sd_r08_weekruil_is_gedaan(date, uuid, uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.sd_r08_vroegste_prijsdag() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.sd_r08_prijs_op_moment(uuid, timestamptz) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.sd_r08_trg_product_prijs_log() FROM PUBLIC, anon, authenticated;

-- Afvinken & checken (ook huis-iPad gebruikt anon)
REVOKE ALL ON FUNCTION public.sd_r08_toggle_taak_beurt(date, uuid, text, boolean, text, uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.sd_r08_toggle_taak_beurt(date, uuid, text, boolean, text, uuid) TO anon, authenticated, service_role;

REVOKE ALL ON FUNCTION public.sd_r08_checker_update_beurt(date, uuid, text, text, uuid, text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.sd_r08_checker_update_beurt(date, uuid, text, text, uuid, text, text) TO anon, authenticated, service_role;

-- Prijsbeheer: alleen ingelogde beheerder (functies controleren zelf sd_is_admin())
REVOKE ALL ON FUNCTION public.sd_r08_preview_prijswijziging(uuid, integer, date) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.sd_r08_preview_prijswijziging(uuid, integer, date) TO authenticated, service_role;

REVOKE ALL ON FUNCTION public.sd_r08_wijzig_prijs(uuid, integer, date) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.sd_r08_wijzig_prijs(uuid, integer, date) TO authenticated, service_role;

REVOKE ALL ON FUNCTION public.sd_r08_undo_prijswijziging(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.sd_r08_undo_prijswijziging(uuid) TO authenticated, service_role;

COMMIT;
