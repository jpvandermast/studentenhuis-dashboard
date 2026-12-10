-- ============================================================================
-- Huize Simba — Migratie Ronde 03 (Fase 1)
-- STRIKT ADDITIEF, IDEMPOTENT EN ZELF-BESCHERMD:
-- - Alleen sd_-objecten, RLS aan op alle tabellen
-- - Raakt geen tabellen van de studiewebsite en geen Auth-instellingen
-- - Eenmalige omwisseling van anytimers (houder_id <-> op_id voor bron='admin')
--   en het correctielog, beschermd via sd_instellingen zodat 2x draaien niets wijzigt
-- - NIET uitvoeren door Antigravity; Claude Code voert dit uit na controle
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.sd_instellingen (
  sleutel text PRIMARY KEY,
  waarde jsonb NOT NULL DEFAULT 'false'::jsonb,
  updated_at timestamptz NOT NULL DEFAULT now()
);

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

-- Eenmalige zelf-beschermde omwisseling van bestaande anytimers (A4, A5)
-- Alleen rijen met bron = 'admin' worden omgewisseld; nieuwe invoer via telefoon/ipad
-- staat al in de juiste richting. Het correctielog wordt volledig omgewisseld.
CREATE OR REPLACE FUNCTION public.sd_r03_swap_anytimers_once()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_now timestamptz := now();
  v_inserted integer := 0;
  v_anytimers_count integer := 0;
  v_correcties_count integer := 0;
BEGIN
  INSERT INTO public.sd_instellingen (sleutel, waarde, updated_at)
  VALUES (
    'r03_anytimers_richting_omgewisseld',
    jsonb_build_object('uitgevoerd', true, 'uitgevoerd_op', v_now),
    v_now
  )
  ON CONFLICT (sleutel) DO NOTHING;

  GET DIAGNOSTICS v_inserted = ROW_COUNT;

  IF v_inserted = 0 THEN
    RETURN jsonb_build_object(
      'uitgevoerd', false,
      'reden', 'already_swapped',
      'anytimers_omgewisseld', 0,
      'correcties_omgewisseld', 0
    );
  END IF;

  UPDATE public.sd_anytimers
  SET houder_id = op_id,
      op_id = houder_id
  WHERE bron = 'admin';

  GET DIAGNOSTICS v_anytimers_count = ROW_COUNT;

  UPDATE public.sd_anytimer_correcties
  SET houder_id = op_id,
      op_id = houder_id;

  GET DIAGNOSTICS v_correcties_count = ROW_COUNT;

  UPDATE public.sd_instellingen
  SET waarde = jsonb_build_object(
        'uitgevoerd', true,
        'uitgevoerd_op', v_now,
        'anytimers_omgewisseld', v_anytimers_count,
        'correcties_omgewisseld', v_correcties_count
      ),
      updated_at = v_now
  WHERE sleutel = 'r03_anytimers_richting_omgewisseld';

  RETURN jsonb_build_object(
    'uitgevoerd', true,
    'anytimers_omgewisseld', v_anytimers_count,
    'correcties_omgewisseld', v_correcties_count
  );
END;
$$;

REVOKE ALL ON FUNCTION public.sd_r03_swap_anytimers_once() FROM PUBLIC;
-- Supabase geeft anon/authenticated apart EXECUTE op nieuwe functies; die ook intrekken
REVOKE EXECUTE ON FUNCTION public.sd_r03_swap_anytimers_once() FROM anon, authenticated;
GRANT EXECUTE ON FUNCTION public.sd_r03_swap_anytimers_once() TO service_role;

SELECT public.sd_r03_swap_anytimers_once();
