-- ============================================================================
-- Huize Simba — Migratie Ronde 06 NA LIVEGANG (PAS uitvoeren na merge!)
-- Zet de oude functies sd_bak_delete_tijd (C4) en sd_undo_ruil (D7) dicht.
-- VOER DIT NIET UIT zolang de oude live app nog draait naast de preview (eis I2).
-- ============================================================================

-- 1. C4: oude sd_bak_delete_tijd gelijkzetten aan de r06-regel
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

REVOKE ALL ON FUNCTION public.sd_bak_delete_tijd(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.sd_bak_delete_tijd(uuid) TO authenticated, service_role;

-- 2. D7: oude sd_undo_ruil dichtzetten (alleen admin; huisgenoten gebruiken sd_r06_request_ruil_aanpassing)
CREATE OR REPLACE FUNCTION public.sd_undo_ruil(p_ruil_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_row public.sd_taak_ruilen%ROWTYPE;
BEGIN
  IF NOT public.sd_is_admin() THEN
    RAISE EXCEPTION 'Alleen de admin mag een ruil direct terugdraaien. Gebruik het ruilverzoek in de app.';
  END IF;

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

REVOKE ALL ON FUNCTION public.sd_undo_ruil(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.sd_undo_ruil(uuid) TO authenticated, service_role;
