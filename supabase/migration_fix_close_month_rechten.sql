-- ============================================================================
-- Fix: sd_close_month was voor iedereen met de openbare sleutel aan te roepen
-- ----------------------------------------------------------------------------
-- Oorzaak: de functie is SECURITY DEFINER, dus current_user is altijd de
-- eigenaar (postgres). De controle "current_user IN ('postgres', ...)" was
-- daardoor altijd waar. Ook had anon nog uitvoerrechten.
-- Oplossing: kijk naar de rol van de aanroeper en trek de rechten van anon in.
-- Alleen de server (service_role), beheerders (sd_is_admin) en een directe
-- databaseverbinding als postgres mogen nog afsluiten.
--
-- Past alleen die ene voorwaarde aan; de rest van de functie blijft letterlijk
-- gelijk aan migration_r01.sql. Idempotent. Sluit zelf geen maand af.
-- Draai je migration_r01.sql ooit opnieuw, draai dan daarna ook dit bestand.
-- ============================================================================

DO $fix$
DECLARE
  v_oud constant text := 'OR current_user IN (''postgres'', ''supabase_admin'')';
  v_nieuw constant text := 'OR COALESCE(current_setting(''role'', true), '''') = ''service_role'''
    || E'\n    OR session_user IN (''postgres'', ''supabase_admin'')';
  v_def text := pg_get_functiondef('public.sd_close_month(integer,integer)'::regprocedure);
BEGIN
  IF position(v_oud IN v_def) > 0 THEN
    EXECUTE replace(v_def, v_oud, v_nieuw);
  ELSIF position(v_nieuw IN v_def) = 0 THEN
    RAISE EXCEPTION 'sd_close_month heeft een onverwachte rechtencontrole; niets aangepast.';
  END IF;
END;
$fix$;

REVOKE ALL ON FUNCTION public.sd_close_month(integer, integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.sd_close_month(integer, integer) TO authenticated, service_role;
