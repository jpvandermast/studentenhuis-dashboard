-- ============================================================================
-- Huize Simba — Migratie Ronde 05
-- Onderdelen: Meldingenlijst (G1), Agenda-koppeling met schakelaars (G2, G3)
--
-- STRIKT ADDITIEF, IDEMPOTENT EN ACHTERWAARTS COMPATIBEL:
-- - Alleen sd_-objecten, RLS aan op alle tabellen
-- - Raakt geen tabellen van de studiewebsite en geen Auth-instellingen
-- - NIET uitvoeren door Antigravity; Claude Code voert dit uit na controle
-- ============================================================================

-- 1. KOLOMMEN & INDEXEN VOOR MELDINGENLIJST (G1)
-- ----------------------------------------------------------------------------

ALTER TABLE public.sd_melding_logs
  ADD COLUMN IF NOT EXISTS gelezen_op timestamptz;

ALTER TABLE public.sd_agenda_melding_logs
  ADD COLUMN IF NOT EXISTS gelezen_op timestamptz;

CREATE INDEX IF NOT EXISTS sd_melding_logs_hg_created_idx
  ON public.sd_melding_logs (huisgenoot_id, created_at DESC)
  WHERE huisgenoot_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS sd_agenda_melding_logs_hg_created_idx
  ON public.sd_agenda_melding_logs (huisgenoot_id, created_at DESC)
  WHERE huisgenoot_id IS NOT NULL;

-- 2. KOLOMMEN VOOR AGENDA-VOORKEUREN (G2, G3)
-- Standaardwaarden gelijk aan huidige agenda-feed: huisactiviteiten + huistaak AAN,
-- samen eten/woonkamer + verjaardagen UIT.
-- ----------------------------------------------------------------------------

ALTER TABLE public.sd_agenda_tokens
  ADD COLUMN IF NOT EXISTS toon_huisactiviteiten boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS toon_samen_eten_woonkamer boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS toon_verjaardagen boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS toon_huistaak boolean NOT NULL DEFAULT true;

-- 3. RLS HERBEVESTIGEN (directe SELECT op meldinglogs blijft alleen voor admin)
-- ----------------------------------------------------------------------------

ALTER TABLE public.sd_melding_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sd_agenda_melding_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sd_agenda_tokens ENABLE ROW LEVEL SECURITY;

-- 4. RPC-FUNCTIES (SECURITY DEFINER + search_path + EXPLICIETE RECHTEN)
-- ----------------------------------------------------------------------------

-- 4a. Laatste max. 30 meldingen ophalen voor de ingelogde actieve huisgenoot (G1)
CREATE OR REPLACE FUNCTION public.sd_get_mijn_meldingen(p_limit integer DEFAULT 30)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_my_id uuid := public.sd_current_huisgenoot_id();
  v_limit integer := LEAST(GREATEST(COALESCE(p_limit, 30), 1), 30);
  v_items jsonb;
  v_unread integer;
BEGIN
  IF v_my_id IS NULL OR NOT EXISTS (
    SELECT 1 FROM public.sd_huisgenoten h WHERE h.id = v_my_id AND h.actief = true
  ) THEN
    RETURN jsonb_build_object(
      'actief', false,
      'mijn_huisgenoot_id', v_my_id,
      'items', '[]'::jsonb,
      'ongelezen_aantal', 0
    );
  END IF;

  WITH combined AS (
    SELECT
      'taak'::text AS bron,
      m.id,
      m.soort,
      m.titel,
      m.bericht,
      m.status,
      m.week_maandag,
      NULL::uuid AS activiteit_id,
      NULL::uuid AS prikker_id,
      NULL::uuid AS eetpoll_id,
      m.gelezen_op,
      m.created_at
    FROM public.sd_melding_logs m
    WHERE m.huisgenoot_id = v_my_id

    UNION ALL

    SELECT
      'agenda'::text AS bron,
      a.id,
      a.soort,
      a.titel,
      a.bericht,
      a.status,
      NULL::date AS week_maandag,
      a.activiteit_id,
      a.prikker_id,
      a.eetpoll_id,
      a.gelezen_op,
      a.created_at
    FROM public.sd_agenda_melding_logs a
    WHERE a.huisgenoot_id = v_my_id
  ),
  top_items AS (
    SELECT *
    FROM combined
    ORDER BY created_at DESC
    LIMIT v_limit
  )
  SELECT
    COALESCE(jsonb_agg(
      jsonb_build_object(
        'bron', t.bron,
        'id', t.id,
        'soort', t.soort,
        'titel', t.titel,
        'bericht', t.bericht,
        'status', t.status,
        'week_maandag', t.week_maandag,
        'activiteit_id', t.activiteit_id,
        'prikker_id', t.prikker_id,
        'eetpoll_id', t.eetpoll_id,
        'gelezen_op', t.gelezen_op,
        'created_at', t.created_at
      )
      ORDER BY t.created_at DESC
    ), '[]'::jsonb),
    COALESCE(count(*) FILTER (WHERE t.gelezen_op IS NULL), 0)::integer
  INTO v_items, v_unread
  FROM top_items t;

  RETURN jsonb_build_object(
    'actief', true,
    'mijn_huisgenoot_id', v_my_id,
    'items', v_items,
    'ongelezen_aantal', v_unread
  );
END;
$$;

REVOKE ALL ON FUNCTION public.sd_get_mijn_meldingen(integer) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.sd_get_mijn_meldingen(integer) FROM anon, authenticated;
GRANT EXECUTE ON FUNCTION public.sd_get_mijn_meldingen(integer) TO authenticated, service_role;

-- 4b. Eén eigen melding als gelezen markeren (G1)
CREATE OR REPLACE FUNCTION public.sd_mark_melding_gelezen(
  p_bron text,
  p_id uuid
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_my_id uuid := public.sd_current_huisgenoot_id();
BEGIN
  IF v_my_id IS NULL OR NOT EXISTS (
    SELECT 1 FROM public.sd_huisgenoten h WHERE h.id = v_my_id AND h.actief = true
  ) THEN
    RAISE EXCEPTION 'Alleen actieve huisgenoten kunnen meldingen lezen.';
  END IF;

  IF p_id IS NULL OR p_bron NOT IN ('taak', 'agenda') THEN
    RAISE EXCEPTION 'Ongeldige melding.';
  END IF;

  IF p_bron = 'taak' THEN
    UPDATE public.sd_melding_logs
    SET gelezen_op = COALESCE(gelezen_op, now())
    WHERE id = p_id AND huisgenoot_id = v_my_id;
  ELSE
    UPDATE public.sd_agenda_melding_logs
    SET gelezen_op = COALESCE(gelezen_op, now())
    WHERE id = p_id AND huisgenoot_id = v_my_id;
  END IF;

  RETURN jsonb_build_object('ok', true, 'bron', p_bron, 'id', p_id);
END;
$$;

REVOKE ALL ON FUNCTION public.sd_mark_melding_gelezen(text, uuid) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.sd_mark_melding_gelezen(text, uuid) FROM anon, authenticated;
GRANT EXECUTE ON FUNCTION public.sd_mark_melding_gelezen(text, uuid) TO authenticated, service_role;

-- 4c. Alle eigen meldingen als gelezen markeren (G1)
CREATE OR REPLACE FUNCTION public.sd_mark_alle_meldingen_gelezen()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_my_id uuid := public.sd_current_huisgenoot_id();
  v_now timestamptz := now();
BEGIN
  IF v_my_id IS NULL OR NOT EXISTS (
    SELECT 1 FROM public.sd_huisgenoten h WHERE h.id = v_my_id AND h.actief = true
  ) THEN
    RAISE EXCEPTION 'Alleen actieve huisgenoten kunnen meldingen lezen.';
  END IF;

  UPDATE public.sd_melding_logs
  SET gelezen_op = v_now
  WHERE huisgenoot_id = v_my_id AND gelezen_op IS NULL;

  UPDATE public.sd_agenda_melding_logs
  SET gelezen_op = v_now
  WHERE huisgenoot_id = v_my_id AND gelezen_op IS NULL;

  RETURN jsonb_build_object('ok', true);
END;
$$;

REVOKE ALL ON FUNCTION public.sd_mark_alle_meldingen_gelezen() FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.sd_mark_alle_meldingen_gelezen() FROM anon, authenticated;
GRANT EXECUTE ON FUNCTION public.sd_mark_alle_meldingen_gelezen() TO authenticated, service_role;

-- 4d. Agenda-token + huidige voorkeuren ophalen of vernieuwen (G2, G3)
CREATE OR REPLACE FUNCTION public.sd_get_or_create_agenda_token(p_regenerate boolean DEFAULT false)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_mijn_id uuid := public.sd_current_huisgenoot_id();
  v_token text;
  v_row public.sd_agenda_tokens%ROWTYPE;
BEGIN
  IF v_mijn_id IS NULL THEN
    RAISE EXCEPTION 'Niet ingelogd als huisgenoot.';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM public.sd_huisgenoten h WHERE h.id = v_mijn_id AND h.actief = true
  ) THEN
    RAISE EXCEPTION 'Huisgenoot niet gevonden of niet actief.';
  END IF;

  IF NOT p_regenerate THEN
    SELECT * INTO v_row
    FROM public.sd_agenda_tokens
    WHERE huisgenoot_id = v_mijn_id;
  END IF;

  IF NOT FOUND OR v_row.token IS NULL THEN
    v_token := encode(extensions.gen_random_bytes(20), 'hex');
    INSERT INTO public.sd_agenda_tokens (huisgenoot_id, token, updated_at)
    VALUES (v_mijn_id, v_token, now())
    ON CONFLICT (huisgenoot_id)
    DO UPDATE SET token = EXCLUDED.token, updated_at = now()
    RETURNING * INTO v_row;
  END IF;

  RETURN jsonb_build_object(
    'token', v_row.token,
    'voorkeuren', jsonb_build_object(
      'huisactiviteiten', v_row.toon_huisactiviteiten,
      'samen_eten_woonkamer', v_row.toon_samen_eten_woonkamer,
      'verjaardagen', v_row.toon_verjaardagen,
      'huistaak', v_row.toon_huistaak
    )
  );
END;
$$;

REVOKE ALL ON FUNCTION public.sd_get_or_create_agenda_token(boolean) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.sd_get_or_create_agenda_token(boolean) FROM anon, authenticated;
GRANT EXECUTE ON FUNCTION public.sd_get_or_create_agenda_token(boolean) TO authenticated, service_role;

-- 4e. Agenda-voorkeuren opslaan zonder het bestaande token te wijzigen (G2, G3)
CREATE OR REPLACE FUNCTION public.sd_set_agenda_voorkeuren(
  p_huisactiviteiten boolean DEFAULT true,
  p_samen_eten_woonkamer boolean DEFAULT false,
  p_verjaardagen boolean DEFAULT false,
  p_huistaak boolean DEFAULT true
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_mijn_id uuid := public.sd_current_huisgenoot_id();
  v_row public.sd_agenda_tokens%ROWTYPE;
BEGIN
  IF v_mijn_id IS NULL THEN
    RAISE EXCEPTION 'Niet ingelogd als huisgenoot.';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM public.sd_huisgenoten h WHERE h.id = v_mijn_id AND h.actief = true
  ) THEN
    RAISE EXCEPTION 'Huisgenoot niet gevonden of niet actief.';
  END IF;

  INSERT INTO public.sd_agenda_tokens (
    huisgenoot_id,
    token,
    toon_huisactiviteiten,
    toon_samen_eten_woonkamer,
    toon_verjaardagen,
    toon_huistaak,
    updated_at
  )
  VALUES (
    v_mijn_id,
    encode(extensions.gen_random_bytes(20), 'hex'),
    COALESCE(p_huisactiviteiten, true),
    COALESCE(p_samen_eten_woonkamer, false),
    COALESCE(p_verjaardagen, false),
    COALESCE(p_huistaak, true),
    now()
  )
  ON CONFLICT (huisgenoot_id)
  DO UPDATE SET
    toon_huisactiviteiten = EXCLUDED.toon_huisactiviteiten,
    toon_samen_eten_woonkamer = EXCLUDED.toon_samen_eten_woonkamer,
    toon_verjaardagen = EXCLUDED.toon_verjaardagen,
    toon_huistaak = EXCLUDED.toon_huistaak,
    updated_at = now()
  RETURNING * INTO v_row;

  RETURN jsonb_build_object(
    'ok', true,
    'voorkeuren', jsonb_build_object(
      'huisactiviteiten', v_row.toon_huisactiviteiten,
      'samen_eten_woonkamer', v_row.toon_samen_eten_woonkamer,
      'verjaardagen', v_row.toon_verjaardagen,
      'huistaak', v_row.toon_huistaak
    )
  );
END;
$$;

REVOKE ALL ON FUNCTION public.sd_set_agenda_voorkeuren(boolean, boolean, boolean, boolean) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.sd_set_agenda_voorkeuren(boolean, boolean, boolean, boolean) FROM anon, authenticated;
GRANT EXECUTE ON FUNCTION public.sd_set_agenda_voorkeuren(boolean, boolean, boolean, boolean) TO authenticated, service_role;
