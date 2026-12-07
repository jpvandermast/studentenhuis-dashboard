-- ============================================================================
-- Fix: "Agenda synchroniseren" gaf "function gen_random_bytes(integer) does not exist"
-- ----------------------------------------------------------------------------
-- Oorzaak: sd_get_or_create_agenda_token (migration_ronde_2.sql) heeft
-- SET search_path = public, maar pgcrypto staat in Supabase in het schema
-- "extensions". Daardoor werd gen_random_bytes niet gevonden.
-- Oplossing: de functie roept nu extensions.gen_random_bytes aan (volledig
-- schema), verder ongewijzigd.
--
-- Additief en idempotent: alleen CREATE OR REPLACE van deze ene sd_-functie
-- plus dezelfde grants als in migration_ronde_2.sql. Mag vaker gedraaid worden.
-- ============================================================================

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
