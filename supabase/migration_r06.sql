-- ============================================================================
-- Huize Simba — Migratie Ronde 06 (VOOR livegang / preview)
-- STRIKT ADDITIEF EN IDEMPOTENT: alleen nieuwe sd_-objecten, RLS aan.
-- VERANDERT GEEN ENKELE BESTAANDE FUNCTIE zodat de live app en de preview
-- veilig dezelfde database delen (eis I1, I2).
-- Dichtzetten van oude functies staat apart in migration_r06_na_live.sql.
-- ============================================================================

-- 1. Nieuwe tabel voor voorgestelde wijzigingen/terugdraaien op goedgekeurde ruilen (D5, D6, D7)
CREATE TABLE IF NOT EXISTS public.sd_ruil_aanpassingen (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  bron_type text NOT NULL CHECK (bron_type IN ('ruilverzoek', 'taak_ruil')),
  bron_id uuid NOT NULL,
  actie text NOT NULL CHECK (actie IN ('terugdraaien', 'wijzigen')),
  aanvrager_id uuid NOT NULL REFERENCES public.sd_huisgenoten(id) ON DELETE CASCADE,
  ontvanger_id uuid NOT NULL REFERENCES public.sd_huisgenoten(id) ON DELETE CASCADE,
  nieuwe_items jsonb,
  status text NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'goedgekeurd', 'afgewezen', 'ingetrokken', 'vervallen')),
  afgehandeld_door_id uuid REFERENCES public.sd_huisgenoten(id) ON DELETE SET NULL,
  afgehandeld_op timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (aanvrager_id <> ontvanger_id)
);

CREATE UNIQUE INDEX IF NOT EXISTS sd_ruil_aanpassingen_een_open_per_bron_idx
  ON public.sd_ruil_aanpassingen (bron_type, bron_id)
  WHERE status = 'open';

CREATE INDEX IF NOT EXISTS sd_ruil_aanpassingen_status_idx
  ON public.sd_ruil_aanpassingen (status, created_at DESC);

ALTER TABLE public.sd_ruil_aanpassingen ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS sd_ruil_aanpassingen_select ON public.sd_ruil_aanpassingen;
CREATE POLICY sd_ruil_aanpassingen_select ON public.sd_ruil_aanpassingen
  FOR SELECT TO authenticated
  USING (
    aanvrager_id = public.sd_current_huisgenoot_id()
    OR ontvanger_id = public.sd_current_huisgenoot_id()
    OR public.sd_is_admin()
  );

DROP POLICY IF EXISTS sd_ruil_aanpassingen_admin_write ON public.sd_ruil_aanpassingen;
CREATE POLICY sd_ruil_aanpassingen_admin_write ON public.sd_ruil_aanpassingen
  FOR ALL TO authenticated
  USING (public.sd_is_admin())
  WITH CHECK (public.sd_is_admin());

-- 2. Bak-tijden: C4 — alleen eigenaar of admin (of invoerder binnen 60s voor directe undo)
CREATE OR REPLACE FUNCTION public.sd_r06_bak_delete_tijd(p_tijd_id uuid)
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
    RAISE EXCEPTION 'Log eerst in om een bak-tijd te verwijderen.';
  END IF;

  SELECT * INTO v_row
  FROM public.sd_bak_tijden
  WHERE id = p_tijd_id AND verwijderd_op IS NULL
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Bak-tijd niet gevonden of al verwijderd.';
  END IF;

  IF NOT v_is_admin
     AND v_row.huisgenoot_id IS DISTINCT FROM v_mijn_id
     AND NOT (
       v_row.ingevoerd_door IS NOT DISTINCT FROM v_mijn_id
       AND (v_now - v_row.aangemaakt_op) <= interval '60 seconds'
     ) THEN
    RAISE EXCEPTION 'Alleen degene van wie deze tijd is, of de admin, mag deze tijd verwijderen.';
  END IF;

  UPDATE public.sd_bak_tijden
  SET verwijderd_op = v_now
  WHERE id = p_tijd_id
  RETURNING * INTO v_row;

  RETURN to_jsonb(v_row);
END;
$$;

-- 3. Admin: verwijderde bak-tijden bekijken en herstellen (G4)
CREATE OR REPLACE FUNCTION public.sd_r06_admin_get_deleted_bak_tijden()
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT public.sd_is_admin() THEN
    RAISE EXCEPTION 'Alleen de admin mag verwijderde bak-tijden bekijken.';
  END IF;

  RETURN COALESCE((
    SELECT jsonb_agg(to_jsonb(t) ORDER BY t.verwijderd_op DESC)
    FROM (
      SELECT * FROM public.sd_bak_tijden
      WHERE verwijderd_op IS NOT NULL
      ORDER BY verwijderd_op DESC
      LIMIT 50
    ) t
  ), '[]'::jsonb);
END;
$$;

CREATE OR REPLACE FUNCTION public.sd_r06_admin_restore_bak_tijd(p_tijd_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_row public.sd_bak_tijden%ROWTYPE;
BEGIN
  IF NOT public.sd_is_admin() THEN
    RAISE EXCEPTION 'Alleen de admin mag een verwijderde bak-tijd herstellen.';
  END IF;

  UPDATE public.sd_bak_tijden
  SET verwijderd_op = NULL
  WHERE id = p_tijd_id AND verwijderd_op IS NOT NULL
  RETURNING * INTO v_row;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Verwijderde bak-tijd niet gevonden.';
  END IF;

  RETURN to_jsonb(v_row);
END;
$$;

-- 4. Ruil-aanpassingen ophalen (D5, D6)
CREATE OR REPLACE FUNCTION public.sd_r06_get_ruil_aanpassingen()
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_mijn_id uuid := public.sd_current_huisgenoot_id();
  v_is_admin boolean := public.sd_is_admin();
BEGIN
  IF v_mijn_id IS NULL AND NOT v_is_admin THEN
    RETURN '[]'::jsonb;
  END IF;

  RETURN COALESCE((
    SELECT jsonb_agg(to_jsonb(ra) ORDER BY ra.created_at DESC)
    FROM (
      SELECT * FROM public.sd_ruil_aanpassingen
      WHERE v_is_admin OR aanvrager_id = v_mijn_id OR ontvanger_id = v_mijn_id
      ORDER BY created_at DESC
      LIMIT 60
    ) ra
  ), '[]'::jsonb);
END;
$$;

-- 4b. Hulpfunctie: is een taak uit deze ruil daarna nog eens geruild? Dan zou terugdraaien
-- die latere ruil (met een derde) half ongeldig maken (D5). Alleen intern gebruikt.
CREATE OR REPLACE FUNCTION public.sd_r06_ruil_is_doorgeruild(p_bron_type text, p_bron_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT CASE p_bron_type
    WHEN 'ruilverzoek' THEN EXISTS (
      SELECT 1
      FROM public.sd_taak_overdrachten o
      JOIN public.sd_taak_overdrachten later
        ON later.week_maandag = o.week_maandag
       AND later.taak_id = o.taak_id
       AND later.ongedaan_op IS NULL
       AND later.created_at > o.created_at
       AND later.ruilverzoek_id IS DISTINCT FROM o.ruilverzoek_id
      WHERE o.ruilverzoek_id = p_bron_id AND o.ongedaan_op IS NULL
    )
    ELSE EXISTS (
      SELECT 1
      FROM public.sd_taak_ruilen r
      JOIN public.sd_taak_overdrachten later
        ON later.week_maandag = r.week_maandag
       AND later.ongedaan_op IS NULL
       AND later.created_at > r.created_at
       AND (later.van_huisgenoot_id IN (r.huisgenoot_a_id, r.huisgenoot_b_id)
         OR later.naar_huisgenoot_id IN (r.huisgenoot_a_id, r.huisgenoot_b_id))
      WHERE r.id = p_bron_id AND r.ongedaan_op IS NULL
    )
  END;
$$;

REVOKE ALL ON FUNCTION public.sd_r06_ruil_is_doorgeruild(text, uuid) FROM PUBLIC, anon, authenticated;

-- 5. Ruil-aanpassing aanvragen: terugdraaien of wijzigen (D5, D7)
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
      JOIN public.sd_taak_statussen s
        ON s.week_maandag = o.week_maandag
       AND (s.huisgenoot_id = o.van_huisgenoot_id OR s.huisgenoot_id = o.naar_huisgenoot_id)
      WHERE o.ruilverzoek_id = p_bron_id
        AND o.ongedaan_op IS NULL
        AND s.status IN ('gedaan', 'gedaan_door_ander')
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

    IF EXISTS (
      SELECT 1 FROM public.sd_taak_statussen s
      WHERE s.week_maandag = v_tr.week_maandag
        AND s.huisgenoot_id IN (v_party_a, v_party_b)
        AND s.status IN ('gedaan', 'gedaan_door_ander')
    ) THEN
      RAISE EXCEPTION 'Een taak in deze ruil is al gedaan. Die ruil kan niet meer terug.';
    END IF;
  END IF;

  IF NOT v_is_admin AND (v_mijn_id IS NULL OR (v_mijn_id <> v_party_a AND v_mijn_id <> v_party_b)) THEN
    RAISE EXCEPTION 'Alleen de twee ruilers of de admin kunnen deze ruil aanpassen of terugdraaien.';
  END IF;

  IF public.sd_r06_ruil_is_doorgeruild(p_bron_type, p_bron_id) THEN
    RAISE EXCEPTION 'Een taak uit deze ruil is daarna nog een keer geruild. Draai eerst die latere ruil terug.';
  END IF;

  -- Admin mag direct terugdraaien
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

-- 6. Ruil-aanpassing beantwoorden (atomair, zonder rijen te verwijderen) (D5, D7)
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

  -- Serialiseer gelijktijdige ruil-akkoorden zodat twee akkoorden na elkaar verwerkt worden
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

  -- Controleer bij wijzigen eerst alle nieuwe weken en taken VOORDAT de oude ruil wordt aangeraakt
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

      IF EXISTS (
        SELECT 1 FROM public.sd_taak_statussen s
        WHERE s.week_maandag = v_week
          AND s.huisgenoot_id IN (v_van_id, v_naar_id)
          AND s.status IN ('gedaan', 'gedaan_door_ander')
      ) THEN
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

  -- Atomair goedkeuren met lock op de bronrij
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
      JOIN public.sd_taak_statussen s
        ON s.week_maandag = o.week_maandag
       AND (s.huisgenoot_id = o.van_huisgenoot_id OR s.huisgenoot_id = o.naar_huisgenoot_id)
      WHERE o.ruilverzoek_id = v_row.bron_id
        AND o.ongedaan_op IS NULL
        AND s.status IN ('gedaan', 'gedaan_door_ander')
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
       OR EXISTS (
         SELECT 1 FROM public.sd_taak_statussen s
         WHERE s.week_maandag = v_tr.week_maandag
           AND s.huisgenoot_id IN (v_tr.huisgenoot_a_id, v_tr.huisgenoot_b_id)
           AND s.status IN ('gedaan', 'gedaan_door_ander')
       ) THEN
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

  -- Bij wijzigen: vervang direct in dezelfde transactie door de nieuwe goedgekeurde ruil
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

-- 7. Admin direct een ruil terugdraaien (werkt voor ruilverzoek én taak_ruil) (D7)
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
      JOIN public.sd_taak_statussen s
        ON s.week_maandag = o.week_maandag
       AND (s.huisgenoot_id = o.van_huisgenoot_id OR s.huisgenoot_id = o.naar_huisgenoot_id)
      WHERE o.ruilverzoek_id = p_bron_id
        AND o.ongedaan_op IS NULL
        AND s.status IN ('gedaan', 'gedaan_door_ander')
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
       OR EXISTS (
         SELECT 1 FROM public.sd_taak_statussen s
         WHERE s.week_maandag = v_tr.week_maandag
           AND s.huisgenoot_id IN (v_tr.huisgenoot_a_id, v_tr.huisgenoot_b_id)
           AND s.status IN ('gedaan', 'gedaan_door_ander')
       ) THEN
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

-- 8. Expliciete rechten: geen PUBLIC of anon
REVOKE ALL ON FUNCTION public.sd_r06_bak_delete_tijd(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.sd_r06_bak_delete_tijd(uuid) TO authenticated, service_role;

REVOKE ALL ON FUNCTION public.sd_r06_admin_get_deleted_bak_tijden() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.sd_r06_admin_get_deleted_bak_tijden() TO authenticated, service_role;

REVOKE ALL ON FUNCTION public.sd_r06_admin_restore_bak_tijd(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.sd_r06_admin_restore_bak_tijd(uuid) TO authenticated, service_role;

REVOKE ALL ON FUNCTION public.sd_r06_get_ruil_aanpassingen() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.sd_r06_get_ruil_aanpassingen() TO authenticated, service_role;

REVOKE ALL ON FUNCTION public.sd_r06_request_ruil_aanpassing(text, uuid, text, jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.sd_r06_request_ruil_aanpassing(text, uuid, text, jsonb) TO authenticated, service_role;

REVOKE ALL ON FUNCTION public.sd_r06_respond_ruil_aanpassing(uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.sd_r06_respond_ruil_aanpassing(uuid, text) TO authenticated, service_role;

REVOKE ALL ON FUNCTION public.sd_r06_admin_undo_ruil(text, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.sd_r06_admin_undo_ruil(text, uuid) TO authenticated, service_role;
