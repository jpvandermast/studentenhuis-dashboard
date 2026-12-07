-- ============================================================================
-- Agenda-koppeling voor alle huisgenoten
-- ----------------------------------------------------------------------------
-- sd_get_or_create_agenda_token was alleen voor Josse. Nu mag elke ingelogde
-- huisgenoot een eigen geheime agenda-link maken. Elke huisgenoot krijgt een
-- eigen token (sd_agenda_tokens heeft huisgenoot_id als sleutel), dus je ziet
-- alleen je eigen huistaken.
--
-- Additief en idempotent: alleen CREATE OR REPLACE van deze ene sd_-functie
-- plus dezelfde grants. Bouwt voort op migration_fix_agenda_token.sql
-- (extensions.gen_random_bytes). Mag vaker gedraaid worden.
-- ============================================================================

CREATE OR REPLACE FUNCTION public.sd_get_or_create_agenda_token(p_regenerate boolean DEFAULT false)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_mijn_id uuid := public.sd_current_huisgenoot_id();
  v_token text;
BEGIN
  IF v_mijn_id IS NULL THEN
    RAISE EXCEPTION 'Niet ingelogd als huisgenoot.';
  END IF;

  IF NOT p_regenerate THEN
    SELECT token INTO v_token
    FROM public.sd_agenda_tokens
    WHERE huisgenoot_id = v_mijn_id;
  END IF;

  IF v_token IS NULL THEN
    v_token := encode(extensions.gen_random_bytes(20), 'hex');
    INSERT INTO public.sd_agenda_tokens (huisgenoot_id, token, updated_at)
    VALUES (v_mijn_id, v_token, now())
    ON CONFLICT (huisgenoot_id)
    DO UPDATE SET token = EXCLUDED.token, updated_at = now();
  END IF;

  RETURN jsonb_build_object('token', v_token);
END;
$$;

REVOKE ALL ON FUNCTION public.sd_get_or_create_agenda_token(boolean) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.sd_get_or_create_agenda_token(boolean) TO authenticated, service_role;
