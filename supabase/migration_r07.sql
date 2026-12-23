-- ============================================================================
-- Ronde 07: wie drinkt mee op een huisavond
-- ----------------------------------------------------------------------------
-- Additief en idempotent: mag vaker draaien. Sluit zelf geen maand af.
-- Alleen sd_-objecten. Verandert geen bestaande rijen.
--
--   1. Tabel sd_activiteit_niet_drinkers en een kolom bij de genodigden
--   2. Interne hulpfuncties: wie betaalt mee, en ieders deel in centen
--   3. Bewaking: afgesloten maand op slot, altijd minstens één drinker bij bier
--   4. sd_r07_admin_zet_deelnemer: de enige weg om iets aan te passen
--   5. sd_close_month, sd_get_jaaroverzicht en sd_get_huistaken_state gebruiken 2
--
-- Draai je migration_r01.sql ooit opnieuw, draai dan daarna ook
-- migration_fix_close_month_rechten.sql en dit bestand.
-- ============================================================================

-- 1. OPSLAG
-- ----------------------------------------------------------------------------

-- Wie hier niet in staat, drinkt mee. Een nieuwe deelnemer drinkt dus vanzelf mee.
CREATE TABLE IF NOT EXISTS public.sd_activiteit_niet_drinkers (
  activiteit_id uuid NOT NULL REFERENCES public.sd_activiteiten(id) ON DELETE CASCADE,
  huisgenoot_id uuid NOT NULL REFERENCES public.sd_huisgenoten(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (activiteit_id, huisgenoot_id)
);

ALTER TABLE public.sd_activiteit_niet_drinkers ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS sd_activiteit_niet_drinkers_select_all ON public.sd_activiteit_niet_drinkers;
CREATE POLICY sd_activiteit_niet_drinkers_select_all ON public.sd_activiteit_niet_drinkers
  FOR SELECT TO anon, authenticated
  USING (true);

-- Geen schrijfregel: aanpassen gaat alleen via sd_r07_admin_zet_deelnemer.
REVOKE ALL ON public.sd_activiteit_niet_drinkers FROM anon, authenticated;
GRANT SELECT ON public.sd_activiteit_niet_drinkers TO anon, authenticated;
GRANT ALL ON public.sd_activiteit_niet_drinkers TO service_role;

-- Zet de beheerder iemand op "erbij" die niet was uitgenodigd, dan vervalt die
-- uitnodiging ook weer als de beheerder diegene weghaalt.
ALTER TABLE public.sd_activiteit_genodigden
  ADD COLUMN IF NOT EXISTS toegevoegd_door_beheer boolean NOT NULL DEFAULT false;

-- 2. WIE BETAALT MEE
-- ----------------------------------------------------------------------------

-- Wie meedrinkt, op huisvolgorde (die bepaalt ook wie een restcent krijgt):
-- iedereen op "erbij", anders alle genodigden, anders alle actieve huisgenoten,
-- telkens zonder wie niet meedrinkt.
-- p_vangnet: blijft er niemand over, geef dan toch de hele groep terug. De bewaking
-- in deel 3 voorkomt dat; zo kan bier bij het afsluiten nooit zomaar verdwijnen.
CREATE OR REPLACE FUNCTION public.sd_r07_drinkers(
  p_activiteit_id uuid,
  p_vangnet boolean DEFAULT false
)
RETURNS uuid[]
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_groep uuid[];
  v_drinkers uuid[];
BEGIN
  SELECT array_agg(aw.huisgenoot_id) INTO v_groep
  FROM public.sd_activiteit_aanwezigheid aw
  WHERE aw.activiteit_id = p_activiteit_id AND aw.status = 'ja';

  IF v_groep IS NULL THEN
    SELECT array_agg(g.huisgenoot_id) INTO v_groep
    FROM public.sd_activiteit_genodigden g
    WHERE g.activiteit_id = p_activiteit_id;
  END IF;

  IF v_groep IS NULL THEN
    SELECT array_agg(h.id) INTO v_groep
    FROM public.sd_huisgenoten h
    WHERE h.actief = true;
  END IF;

  SELECT array_agg(h.id ORDER BY h.volgorde ASC, h.naam ASC, h.id ASC) INTO v_drinkers
  FROM public.sd_huisgenoten h
  WHERE h.id = ANY(v_groep)
    AND NOT EXISTS (
      SELECT 1 FROM public.sd_activiteit_niet_drinkers nd
      WHERE nd.activiteit_id = p_activiteit_id AND nd.huisgenoot_id = h.id
    );

  IF v_drinkers IS NULL AND p_vangnet THEN
    SELECT array_agg(h.id ORDER BY h.volgorde ASC, h.naam ASC, h.id ASC) INTO v_drinkers
    FROM public.sd_huisgenoten h
    WHERE h.id = ANY(v_groep);
  END IF;

  RETURN COALESCE(v_drinkers, ARRAY[]::uuid[]);
END;
$$;

-- Ieders deel per activiteit over een periode, met dezelfde afronding als sd_close_month:
-- gelijk delen, en de restcenten naar de eersten op huisvolgorde.
CREATE OR REPLACE FUNCTION public.sd_r07_delen(
  p_start timestamptz,
  p_end timestamptz,
  p_activiteit_id uuid DEFAULT NULL
)
RETURNS TABLE (
  activiteit_id uuid,
  titel text,
  datum date,
  totaal_aantal integer,
  totaal_centen integer,
  deelnemers_aantal integer,
  huisgenoot_id uuid,
  mijn_centen integer
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  WITH bier AS (
    SELECT a.id, a.titel, a.datum,
      SUM(t.aantal)::integer AS aantal,
      SUM(t.aantal * t.prijs_centen)::integer AS centen
    FROM public.sd_turven t
    JOIN public.sd_activiteiten a ON a.id = t.activiteit_id
    WHERE t.ongedaan_op IS NULL
      AND t.created_at >= p_start
      AND t.created_at < p_end
      AND (p_activiteit_id IS NULL OR a.id = p_activiteit_id)
    GROUP BY a.id, a.titel, a.datum
    HAVING SUM(t.aantal) > 0
  ),
  groep AS (
    SELECT b.*, public.sd_r07_drinkers(b.id, true) AS ids FROM bier b
  )
  SELECT g.id, g.titel, g.datum, g.aantal, g.centen,
    cardinality(g.ids),
    d.hg_id,
    g.centen / cardinality(g.ids) + CASE WHEN d.nr <= g.centen % cardinality(g.ids) THEN 1 ELSE 0 END
  FROM groep g
  CROSS JOIN LATERAL unnest(g.ids) WITH ORDINALITY AS d(hg_id, nr);
$$;

-- De afgesloten maand waar deze activiteit in valt, of NULL als aanpassen nog mag.
-- Het bier telt mee in de maand waarin het is geturfd. Zonder bier telt de datum.
CREATE OR REPLACE FUNCTION public.sd_r07_afgesloten_maand(p_activiteit_id uuid)
RETURNS text
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  WITH bier AS (
    SELECT t.created_at
    FROM public.sd_turven t
    WHERE t.activiteit_id = p_activiteit_id AND t.ongedaan_op IS NULL
  )
  SELECT public.sd_dutch_month_name(m.maand) || ' ' || m.jaar
  FROM public.sd_maandoverzichten m
  WHERE EXISTS (
      SELECT 1 FROM bier b
      WHERE b.created_at >= m.periode_start AND b.created_at < m.periode_eind
    )
    OR (
      NOT EXISTS (SELECT 1 FROM bier)
      AND EXISTS (
        SELECT 1 FROM public.sd_activiteiten a
        WHERE a.id = p_activiteit_id
          AND extract(year FROM a.datum)::integer = m.jaar
          AND extract(month FROM a.datum)::integer = m.maand
      )
    )
  ORDER BY m.jaar, m.maand
  LIMIT 1;
$$;

-- Wat de schermen per activiteit nodig hebben. p_mijn_id = NULL: geen eigen deel (huis-iPad).
CREATE OR REPLACE FUNCTION public.sd_r07_activiteit_stand(
  p_activiteit_id uuid,
  p_mijn_id uuid
)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_centen integer;
  v_deel integer := 0;
  v_open integer;
  v_maand record;
BEGIN
  SELECT COALESCE(SUM(t.aantal * t.prijs_centen), 0)::integer INTO v_centen
  FROM public.sd_turven t
  WHERE t.activiteit_id = p_activiteit_id AND t.ongedaan_op IS NULL;

  IF p_mijn_id IS NOT NULL THEN
    -- Afgesloten: wat er echt is berekend.
    SELECT COALESCE(SUM((e->>'mijn_centen')::integer), 0)::integer INTO v_deel
    FROM public.sd_maandoverzicht_regels r
    CROSS JOIN LATERAL jsonb_array_elements(COALESCE(r.activiteiten_detail, '[]'::jsonb)) e
    WHERE r.huisgenoot_id = p_mijn_id
      AND e->>'activiteit_id' = p_activiteit_id::text;

    -- Nog open: per maand, want de afsluiting rondt ook per maand af.
    FOR v_maand IN
      SELECT DISTINCT date_trunc('month', t.created_at AT TIME ZONE 'Europe/Amsterdam') AS m
      FROM public.sd_turven t
      WHERE t.activiteit_id = p_activiteit_id
        AND t.ongedaan_op IS NULL
        AND NOT EXISTS (
          SELECT 1 FROM public.sd_maandoverzichten mo
          WHERE t.created_at >= mo.periode_start AND t.created_at < mo.periode_eind
        )
    LOOP
      SELECT COALESCE(SUM(d.mijn_centen), 0)::integer INTO v_open
      FROM public.sd_r07_delen(
        v_maand.m AT TIME ZONE 'Europe/Amsterdam',
        (v_maand.m + interval '1 month') AT TIME ZONE 'Europe/Amsterdam',
        p_activiteit_id
      ) d
      WHERE d.huisgenoot_id = p_mijn_id;
      v_deel := v_deel + v_open;
    END LOOP;
  END IF;

  RETURN jsonb_build_object(
    'niet_drinkers', COALESCE((
      SELECT jsonb_agg(nd.huisgenoot_id ORDER BY nd.created_at, nd.huisgenoot_id)
      FROM public.sd_activiteit_niet_drinkers nd
      WHERE nd.activiteit_id = p_activiteit_id
    ), '[]'::jsonb),
    'drinkers', to_jsonb(public.sd_r07_drinkers(p_activiteit_id)),
    'turf_centen', v_centen,
    'mijn_deel_centen', CASE WHEN p_mijn_id IS NULL THEN NULL ELSE v_deel END,
    'afgesloten_maand', public.sd_r07_afgesloten_maand(p_activiteit_id)
  );
END;
$$;

-- 3. BEWAKING (geldt voor elke weg waarlangs iets verandert)
-- ----------------------------------------------------------------------------

-- 3a. Na de maandafsluiting staan de lijst en de keuzes vast.
CREATE OR REPLACE FUNCTION public.sd_r07_bewaak_afgesloten()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_rij record;
  v_maand text;
BEGIN
  IF TG_OP = 'DELETE' THEN v_rij := OLD; ELSE v_rij := NEW; END IF;

  -- Wordt de activiteit of de huisgenoot zelf verwijderd, dan gaat dit gewoon mee.
  IF TG_OP = 'DELETE' AND (
    NOT EXISTS (SELECT 1 FROM public.sd_activiteiten a WHERE a.id = v_rij.activiteit_id)
    OR NOT EXISTS (SELECT 1 FROM public.sd_huisgenoten h WHERE h.id = v_rij.huisgenoot_id)
  ) THEN
    RETURN OLD;
  END IF;

  v_maand := public.sd_r07_afgesloten_maand(v_rij.activiteit_id);
  IF v_maand IS NOT NULL THEN
    RAISE EXCEPTION 'De maand % is afgesloten. Wie erbij was en wie meedronk staat nu vast.', v_maand;
  END IF;

  IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS sd_r07_afgesloten_aanwezigheid ON public.sd_activiteit_aanwezigheid;
CREATE TRIGGER sd_r07_afgesloten_aanwezigheid
  BEFORE INSERT OR UPDATE OR DELETE ON public.sd_activiteit_aanwezigheid
  FOR EACH ROW EXECUTE FUNCTION public.sd_r07_bewaak_afgesloten();

DROP TRIGGER IF EXISTS sd_r07_afgesloten_niet_drinkers ON public.sd_activiteit_niet_drinkers;
CREATE TRIGGER sd_r07_afgesloten_niet_drinkers
  BEFORE INSERT OR UPDATE OR DELETE ON public.sd_activiteit_niet_drinkers
  FOR EACH ROW EXECUTE FUNCTION public.sd_r07_bewaak_afgesloten();

-- 3b. Wie niet meer "erbij" is, verliest de keuze "drinkt niet". Komt diegene terug,
--     dan drinkt hij weer mee.
CREATE OR REPLACE FUNCTION public.sd_r07_vergeet_keuze()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF OLD.status = 'ja' AND (TG_OP = 'DELETE' OR NEW.status <> 'ja') THEN
    DELETE FROM public.sd_activiteit_niet_drinkers
    WHERE activiteit_id = OLD.activiteit_id AND huisgenoot_id = OLD.huisgenoot_id;
  END IF;
  RETURN NULL;
END;
$$;

DROP TRIGGER IF EXISTS sd_r07_vergeet_keuze ON public.sd_activiteit_aanwezigheid;
CREATE TRIGGER sd_r07_vergeet_keuze
  AFTER UPDATE OR DELETE ON public.sd_activiteit_aanwezigheid
  FOR EACH ROW EXECUTE FUNCTION public.sd_r07_vergeet_keuze();

-- 3c. Is er bier geturfd, dan moet er iemand meedrinken. De controle draait aan het eind
--     van de transactie, zodat tussenstappen (zoals een nieuwe lijst genodigden) mogen.
CREATE OR REPLACE FUNCTION public.sd_r07_bewaak_drinker()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_act_id uuid;
BEGIN
  IF TG_OP = 'DELETE' THEN v_act_id := OLD.activiteit_id; ELSE v_act_id := NEW.activiteit_id; END IF;

  -- Eén tegelijk per activiteit, zodat twee wijzigingen elkaar niet kunnen missen.
  -- NO KEY: een gewone FOR UPDATE botst met de verwijzing die elk antwoord en elke turf naar
  -- de activiteit legt. Twee huisgenoten tegelijk gaf dan "deadlock detected".
  PERFORM 1 FROM public.sd_activiteiten WHERE id = v_act_id FOR NO KEY UPDATE;
  IF NOT FOUND THEN RETURN NULL; END IF;

  IF COALESCE((
    SELECT SUM(t.aantal) FROM public.sd_turven t
    WHERE t.activiteit_id = v_act_id AND t.ongedaan_op IS NULL
  ), 0) > 0 AND cardinality(public.sd_r07_drinkers(v_act_id)) = 0 THEN
    IF TG_TABLE_NAME = 'sd_turven' THEN
      RAISE EXCEPTION 'Niemand drinkt mee op deze activiteit. Laat de beheerder eerst iemand laten meedrinken.';
    END IF;
    RAISE EXCEPTION 'Er is al bier geturfd op deze activiteit. Er moet minstens één huisgenoot meedrinken.';
  END IF;
  RETURN NULL;
END;
$$;

DROP TRIGGER IF EXISTS sd_r07_drinker_turven ON public.sd_turven;
CREATE CONSTRAINT TRIGGER sd_r07_drinker_turven
  AFTER INSERT ON public.sd_turven
  DEFERRABLE INITIALLY DEFERRED
  FOR EACH ROW WHEN (NEW.activiteit_id IS NOT NULL)
  EXECUTE FUNCTION public.sd_r07_bewaak_drinker();

DROP TRIGGER IF EXISTS sd_r07_drinker_aanwezigheid ON public.sd_activiteit_aanwezigheid;
CREATE CONSTRAINT TRIGGER sd_r07_drinker_aanwezigheid
  AFTER INSERT OR UPDATE OR DELETE ON public.sd_activiteit_aanwezigheid
  DEFERRABLE INITIALLY DEFERRED
  FOR EACH ROW EXECUTE FUNCTION public.sd_r07_bewaak_drinker();

DROP TRIGGER IF EXISTS sd_r07_drinker_genodigden ON public.sd_activiteit_genodigden;
CREATE CONSTRAINT TRIGGER sd_r07_drinker_genodigden
  AFTER DELETE ON public.sd_activiteit_genodigden
  DEFERRABLE INITIALLY DEFERRED
  FOR EACH ROW EXECUTE FUNCTION public.sd_r07_bewaak_drinker();

DROP TRIGGER IF EXISTS sd_r07_drinker_niet_drinkers ON public.sd_activiteit_niet_drinkers;
CREATE CONSTRAINT TRIGGER sd_r07_drinker_niet_drinkers
  AFTER INSERT ON public.sd_activiteit_niet_drinkers
  DEFERRABLE INITIALLY DEFERRED
  FOR EACH ROW EXECUTE FUNCTION public.sd_r07_bewaak_drinker();

-- 4. AANPASSEN DOOR DE BEHEERDER
-- ----------------------------------------------------------------------------

-- Past één huisgenoot aan. Wat je NULL laat, blijft zoals het is. Stuurt niets naar huisgenoten.
CREATE OR REPLACE FUNCTION public.sd_r07_admin_zet_deelnemer(
  p_activiteit_id uuid,
  p_huisgenoot_id uuid,
  p_erbij boolean DEFAULT NULL,
  p_drinkt boolean DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_maand text;
  v_was_erbij boolean;
  v_iemand_erbij boolean;
  v_bier integer;
  v_drinkers uuid[];
BEGIN
  IF NOT public.sd_is_admin() THEN
    RAISE EXCEPTION 'Alleen de beheerder kan aanpassen wie erbij was en wie meedronk.';
  END IF;

  PERFORM 1 FROM public.sd_activiteiten WHERE id = p_activiteit_id FOR NO KEY UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Huisactiviteit niet gevonden.';
  END IF;

  v_maand := public.sd_r07_afgesloten_maand(p_activiteit_id);
  IF v_maand IS NOT NULL THEN
    RAISE EXCEPTION 'De maand % is afgesloten. Wie erbij was en wie meedronk staat nu vast.', v_maand;
  END IF;

  SELECT EXISTS (
    SELECT 1 FROM public.sd_activiteit_aanwezigheid
    WHERE activiteit_id = p_activiteit_id AND huisgenoot_id = p_huisgenoot_id AND status = 'ja'
  ) INTO v_was_erbij;

  SELECT COALESCE(SUM(aantal), 0)::integer INTO v_bier
  FROM public.sd_turven
  WHERE activiteit_id = p_activiteit_id AND ongedaan_op IS NULL;
  v_drinkers := public.sd_r07_drinkers(p_activiteit_id);

  -- De laatste drinker kan niet weg of uit zolang er bier op staat.
  IF v_bier > 0
    AND v_drinkers = ARRAY[p_huisgenoot_id]
    AND ((p_erbij IS FALSE AND v_was_erbij) OR p_drinkt IS FALSE)
  THEN
    RAISE EXCEPTION 'Dit is de laatste die meedrinkt, en er is al bier geturfd. Laat eerst iemand anders meedrinken.';
  END IF;

  IF p_erbij IS TRUE AND NOT v_was_erbij THEN
    IF NOT EXISTS (SELECT 1 FROM public.sd_huisgenoten WHERE id = p_huisgenoot_id AND actief = true) THEN
      RAISE EXCEPTION 'Huisgenoot niet gevonden.';
    END IF;
    INSERT INTO public.sd_activiteit_genodigden (activiteit_id, huisgenoot_id, toegevoegd_door_beheer)
    VALUES (p_activiteit_id, p_huisgenoot_id, true)
    ON CONFLICT (activiteit_id, huisgenoot_id) DO NOTHING;
    INSERT INTO public.sd_activiteit_aanwezigheid (activiteit_id, huisgenoot_id, status)
    VALUES (p_activiteit_id, p_huisgenoot_id, 'ja')
    ON CONFLICT (activiteit_id, huisgenoot_id) DO UPDATE SET status = 'ja', geantwoord_op = now();
  ELSIF p_erbij IS FALSE AND v_was_erbij THEN
    -- "Nee" en niet leeg: anders krijgt diegene de vraag opnieuw als pop-up.
    UPDATE public.sd_activiteit_aanwezigheid
    SET status = 'nee', geantwoord_op = now()
    WHERE activiteit_id = p_activiteit_id AND huisgenoot_id = p_huisgenoot_id;
    DELETE FROM public.sd_activiteit_genodigden
    WHERE activiteit_id = p_activiteit_id AND huisgenoot_id = p_huisgenoot_id AND toegevoegd_door_beheer;
    IF FOUND THEN
      DELETE FROM public.sd_activiteit_aanwezigheid
      WHERE activiteit_id = p_activiteit_id AND huisgenoot_id = p_huisgenoot_id;
    END IF;
  END IF;

  IF p_drinkt IS TRUE THEN
    DELETE FROM public.sd_activiteit_niet_drinkers
    WHERE activiteit_id = p_activiteit_id AND huisgenoot_id = p_huisgenoot_id;
  ELSIF p_drinkt IS FALSE THEN
    -- Alleen voor wie erbij is, of voor een genodigde als niemand "erbij" heeft gezegd.
    SELECT EXISTS (
      SELECT 1 FROM public.sd_activiteit_aanwezigheid
      WHERE activiteit_id = p_activiteit_id AND status = 'ja'
    ) INTO v_iemand_erbij;
    IF (v_iemand_erbij AND NOT EXISTS (
        SELECT 1 FROM public.sd_activiteit_aanwezigheid
        WHERE activiteit_id = p_activiteit_id AND huisgenoot_id = p_huisgenoot_id AND status = 'ja'
      ))
      OR (NOT v_iemand_erbij AND NOT (
        p_huisgenoot_id = ANY(v_drinkers)
        OR EXISTS (
          SELECT 1 FROM public.sd_activiteit_niet_drinkers
          WHERE activiteit_id = p_activiteit_id AND huisgenoot_id = p_huisgenoot_id
        )
      ))
    THEN
      RAISE EXCEPTION 'Zet deze huisgenoot eerst op erbij.';
    END IF;
    INSERT INTO public.sd_activiteit_niet_drinkers (activiteit_id, huisgenoot_id)
    VALUES (p_activiteit_id, p_huisgenoot_id)
    ON CONFLICT DO NOTHING;
  END IF;

  -- Open schermen luisteren al naar sd_activiteiten en verversen hierdoor vanzelf.
  UPDATE public.sd_activiteiten SET updated_at = now() WHERE id = p_activiteit_id;

  RETURN public.sd_r07_activiteit_stand(p_activiteit_id, public.sd_current_huisgenoot_id());
END;
$$;

-- 5. BESTAANDE FUNCTIES
-- ----------------------------------------------------------------------------

-- 5a. Maandafsluiting: gelijk aan migration_r01.sql plus migration_fix_close_month_rechten.sql.
--     Alleen de keuze van de deelnemers is anders. Een al afgesloten maand verandert niet.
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
    OR COALESCE(current_setting('role', true), '') = 'service_role'
    OR session_user IN ('postgres', 'supabase_admin')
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
    -- Wie erbij is en meedrinkt (ronde 07)
    v_deelnemers := public.sd_r07_drinkers(v_act_rec.activiteit_id, true);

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

-- 5b. Jaaroverzicht: gelijk aan migration_r01.sql, maar de lopende maand verdeelt het bier nu ook.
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
  delen AS (
    SELECT * FROM public.sd_r07_delen(v_start, v_end)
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
      OR h.id IN (SELECT d.huisgenoot_id FROM delen d)
    GROUP BY h.id, h.naam, h.volgorde
  ),
  -- Ieders deel van het bier op huisactiviteiten, net als bij de afsluiting (ronde 07)
  eigen_delen AS (
    SELECT
      d.huisgenoot_id,
      SUM(d.mijn_centen)::integer AS centen,
      jsonb_agg(
        jsonb_build_object(
          'activiteit_id', d.activiteit_id,
          'titel', d.titel,
          'datum', d.datum,
          'totaal_aantal', d.totaal_aantal,
          'totaal_centen', d.totaal_centen,
          'deelnemers_aantal', d.deelnemers_aantal,
          'mijn_centen', d.mijn_centen
        ) ORDER BY d.datum ASC, d.titel ASC
      ) AS detail
    FROM delen d
    GROUP BY d.huisgenoot_id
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
          'totaal_centen', r.totaal_centen + COALESCE(ed.centen, 0),
          'per_product', r.per_product,
          'activiteiten_detail', COALESCE(ed.detail, '[]'::jsonb)
        ) ORDER BY r.volgorde ASC, r.huisgenoot_naam ASC
      )
      FROM regels r
      LEFT JOIN eigen_delen ed ON ed.huisgenoot_id = r.huisgenoot_id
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

-- 5c. Gelijk aan migration_r01.sql, met per activiteit de velden uit sd_r07_activiteit_stand.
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
    ) || public.sd_r07_activiteit_stand(act.id, v_mijn_id)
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

-- 6. RECHTEN
-- ----------------------------------------------------------------------------

REVOKE ALL ON FUNCTION public.sd_r07_drinkers(uuid, boolean) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.sd_r07_delen(timestamptz, timestamptz, uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.sd_r07_afgesloten_maand(uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.sd_r07_activiteit_stand(uuid, uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.sd_r07_bewaak_afgesloten() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.sd_r07_vergeet_keuze() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.sd_r07_bewaak_drinker() FROM PUBLIC, anon, authenticated;

REVOKE ALL ON FUNCTION public.sd_r07_admin_zet_deelnemer(uuid, uuid, boolean, boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.sd_r07_admin_zet_deelnemer(uuid, uuid, boolean, boolean) TO authenticated, service_role;

REVOKE ALL ON FUNCTION public.sd_close_month(integer, integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.sd_close_month(integer, integer) TO authenticated, service_role;
